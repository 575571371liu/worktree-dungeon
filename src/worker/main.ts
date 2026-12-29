import type { JsonValue, OrcaWorkerApi } from 'orca/worker'
import {
  BOSS_MECHANIC_HINTS,
  AREA_BY_ID,
  COMBAT_AREAS,
  COMBAT_CLASS_META,
  ELEMENT_META,
  M3_AREAS,
  MONSTERS,
  TRIBULATION_AFFIXES,
  TRIBULATION_AFFIX_ORDER,
  TRIBULATION_TOTAL_WAVES
} from '../content/combat'
import { CODEX_SETS } from '../content/codex'
import { CROPS, FARM_GOLEM_COST, FARM_PLOT_COUNT } from '../content/crops'
import {
  GUARDIANS,
  GUARDIAN_IDS,
  GUARDIAN_UPGRADE_CROPS,
  MAX_GUARDIAN_TIER
} from '../content/guardians'
import {
  AUX_VARIANT_ORDER,
  AUX_VARIANTS,
  getDefaultGridKind,
  getGearZone,
  GRID_KIND_LABELS,
  GRID_SKILLS,
  GRID_ZONES
} from '../content/grid'
import {
  CHEST_TIER_META,
  GOLD_CHEST_BASE_CHANCE,
  GOLD_PITY_THRESHOLD,
  ITEMS,
  PURPLE_CHEST_BASE_CHANCE,
  QUALITY_TIERS,
  getGearMetalTier
} from '../content/items'
import {
  MAX_NURTURE_STAGE,
  NURTURE_ELEMENT_UNLOCK_STAGE,
  NURTURE_ELEMENTS,
  NURTURE_STAGES
} from '../content/nurture'
import { ALL_RECIPES, getMasteryPoolCap, RECIPES_BY_SKILL } from '../content/skills'
import { TECHNIQUES, TECHNIQUE_SLOT_RULES } from '../content/techniques'
import {
  ARMORY_CAPACITY,
  createInitialArmoryState,
  getQualityUpgradeCost,
  getTemperMaterialCost
} from '../engine/armory'
import {
  ASCENSION_LEVEL_REQ,
  ASCENSION_PATH_LIST,
  ASCENSION_PATHS,
  IMMORTAL_BONE_CAP,
  immortalBoneXpBonus
} from '../engine/ascension'
import {
  BURST_HIT_GAIN,
  BURST_MAX,
  CHAIN_WAIT_MS,
  CHAIN_WINDOW_MS,
  DISCIPLE_ATTACK_INTERVAL_MS
} from '../engine/burst'
import { computeFarmAdjacency } from '../engine/farm'
import { MAX_SKILL_LEVEL, MAX_STAR, SKILL_LEVEL_BY_QUALITY } from '../engine/grid'
import {
  KIN_MAX_DISCIPLES,
  KIN_PATH_META,
  KIN_RECRUIT_COST,
  KIN_ROLE_LIST,
  KIN_ROLE_META,
  MAX_KIN_MEMBERS,
  MAX_KIN_RECRUITS,
  STATION_CAPS_BY_REALM
} from '../engine/kin'
import { computeStats } from '../engine/modifiers'
import { applyOfflineProgress } from '../engine/offline'
import {
  applyGameAction,
  createInitialCombatState,
  createInitialHistoryState,
  createInitialPlayerState,
  SCHEMA_VERSION,
  stepGameTick
} from '../engine/reducer'
import { createSeededRng } from '../engine/rng'
import {
  accrueSpiritPower,
  applyToolHookAura,
  awardDaoHeart,
  archiveWorktreeRecord,
  awardFocusChest,
  computeAuraSpeedBonus,
  MIN_DONE_DURATION_MS
} from '../engine/work-aura'
import { levelFromXp } from '../engine/xp'
import type {
  ActiveWorktreeSummary,
  ArmoryState,
  CombatLogEntry,
  CombatState,
  ExportPayload,
  GameAction,
  HistoryState,
  PlayerState,
  StateSnapshot,
  TelemetrySnapshot,
  TelemetryWorktreeEntry
} from '../protocol'
import {
  loadAllShards,
  normalizeImportedSave,
  parseSaveImportInput,
  PersistenceManager,
  validateSavePayload
} from './persistence'
import { WorkspaceKeyResolver } from './workspace-resolver'

const PANEL_TICK_MS = 1000
const BACKGROUND_TICK_MS = 5000
const BROADCAST_MIN_INTERVAL_MS = 250 // <= 4/s
const MAX_COMBAT_LOG = 20
const MAX_STATUS_TEXT = 64
const MAX_STATUS_TOOLTIP = 256
const MAX_SNAPSHOT_BYTES = 32 * 1024
const JSON_ENCODER = new TextEncoder()

let activeRuntime: WorkerRuntime | null = null

function truncate(str: string, max: number): string {
  if (str.length <= max) return str
  return `${str.slice(0, max - 1)}…`
}

function jsonBytes(value: unknown): number {
  return JSON_ENCODER.encode(JSON.stringify(value)).length
}

class WorkerRuntime {
  private readonly orca: OrcaWorkerApi
  private readonly resolver = new WorkspaceKeyResolver()
  private readonly persistence: PersistenceManager
  private player: PlayerState = createInitialPlayerState(Date.now())
  private combat: CombatState = createInitialCombatState()
  private history: HistoryState = createInitialHistoryState()
  private armory: ArmoryState = createInitialArmoryState()
  private combatLog: CombatLogEntry[] = []
  private logSeq = 1
  private rainTimerMs = { value: 0 }
  private lastTickAt = Date.now()
  private lastBroadcastAt = 0
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private currentTickMs = BACKGROUND_TICK_MS
  private panelOpenCount = 0
  private lastPanelPingAt = 0
  private disposed = false

  constructor(orca: OrcaWorkerApi) {
    this.orca = orca
    this.persistence = new PersistenceManager(orca.storage)
  }

  private getStateRef = () => ({
    player: this.player,
    combat: this.combat,
    history: this.history,
    armory: this.armory
  })

  private appendLogs(entries: Omit<CombatLogEntry, 'id'>[]): void {
    if (entries.length === 0) return
    for (const e of entries) {
      this.combatLog.unshift({ ...e, id: this.logSeq++ })
    }
    if (this.combatLog.length > MAX_COMBAT_LOG) {
      this.combatLog.length = MAX_COMBAT_LOG
    }
  }

  private getAuraSpeedBonus(): number {
    if (this.player.sleeping) return 0
    return computeAuraSpeedBonus(this.resolver.countWorkingWorktrees())
  }

  private getRng(): () => number {
    return createSeededRng(this.combat)
  }

  private getActiveWorktreeSummaries(): ActiveWorktreeSummary[] {
    return this.resolver.allWorktrees().map((ws) => {
      let workingPanes = 0
      for (const pane of ws.panes.values()) {
        if (pane.state === 'working') workingPanes += 1
      }
      return {
        id: ws.workspaceListId,
        name: ws.name,
        branch: ws.branch,
        working: workingPanes > 0,
        workingPanes
      }
    })
  }

  private buildTelemetry(): TelemetrySnapshot {
    const activeEntries: TelemetryWorktreeEntry[] = this.resolver.allWorktrees().map((ws) => {
      let working = false
      for (const pane of ws.panes.values()) {
        if (pane.state === 'working') {
          working = true
          break
        }
      }
      return {
        name: ws.name,
        branch: ws.branch,
        focusMinutes: Math.round(ws.focusMs / 60_000),
        chestsEarned: ws.chestsEarned,
        active: working
      }
    })
    const activeFocusMinutes = activeEntries.reduce((sum, entry) => sum + entry.focusMinutes, 0)
    const archivedEntries: TelemetryWorktreeEntry[] = this.history.records.map((rec) => ({
      name: rec.name,
      branch: rec.branch,
      focusMinutes: rec.focusMinutes,
      chestsEarned: rec.chestsEarned,
      active: false
    }))
    const archivedFocusMinutes = archivedEntries.reduce((sum, entry) => sum + entry.focusMinutes, 0)
    const topWorktrees = [...activeEntries, ...archivedEntries]
      .sort((a, b) => b.focusMinutes - a.focusMinutes || b.chestsEarned - a.chestsEarned)
      .slice(0, 8)
    return {
      totalFocusMinutes: activeFocusMinutes + archivedFocusMinutes,
      activeFocusMinutes,
      archivedFocusMinutes,
      totalWorkChests: this.player.totalWorkChests ?? 0,
      dungeonClears: this.player.dungeonClears ?? 0,
      tribulationBestLayer: this.player.tribulationBestLayer ?? 0,
      ascensionCount: this.player.ascensionCount ?? 0,
      ascensionPath: this.player.ascensionPath ?? null,
      immortalBoneBonus: immortalBoneXpBonus(this.player.ascensionCount ?? 0),
      daoHeart: this.player.daoHeart ?? 0,
      spiritPower: this.player.spiritPower ?? 0,
      topWorktrees
    }
  }

  buildSnapshot(now: number = Date.now()): StateSnapshot {
    const auraBonus = this.getAuraSpeedBonus()
    const stats = computeStats(this.player, this.combat.style, auraBonus, this.armory)
    const activeWorktrees = this.getActiveWorktreeSummaries()
    const telemetry = this.buildTelemetry()
    const snapshot: StateSnapshot = {
      player: this.player,
      combat: this.combat,
      history: this.history,
      armory: this.armory,
      armoryItemTotal: this.armory.items.length,
      armoryKinTotal: this.armory.kin.length,
      aura: {
        activeWorktrees: activeWorktrees.filter((w) => w.working).length,
        speedBonus: auraBonus,
        rainTimerMs: this.rainTimerMs.value,
        focusBar: this.player.focusBar
      },
      stats,
      farmAdjacency: computeFarmAdjacency(this.player.farm),
      activeWorktrees,
      combatLog: this.combatLog.slice(0, MAX_COMBAT_LOG),
      telemetry,
      serverTime: now
    }

    // Keep broadcast packet strictly under 32 KiB
    if (jsonBytes(snapshot) >= MAX_SNAPSHOT_BYTES) {
      snapshot.combatLog = snapshot.combatLog.slice(0, 8)
      snapshot.history = {
        ...snapshot.history,
        records: snapshot.history.records.slice(0, 20)
      }
    }
    if (jsonBytes(snapshot) >= MAX_SNAPSHOT_BYTES) {
      for (const kinLimit of [30, 15, 8, 0]) {
        snapshot.armory = {
          ...this.armory,
          kin: this.armory.kin.slice(0, kinLimit)
        }
        if (jsonBytes(snapshot) < MAX_SNAPSHOT_BYTES) break
      }
    }
    if (jsonBytes(snapshot) >= MAX_SNAPSHOT_BYTES) {
      const activePreset = this.armory.presets[this.armory.activePresetIndex]
      const activeUids = new Set<string>()
      if (activePreset) {
        if (activePreset.coreWeaponUid) activeUids.add(activePreset.coreWeaponUid)
        for (const uid of activePreset.gridUids) {
          if (uid) activeUids.add(uid)
        }
      }
      const kinSnapshot = snapshot.armory.kin
      for (const limit of [120, 80, 50, 30, 15, 0]) {
        const active = this.armory.items.filter((it) => activeUids.has(it.uid))
        const rest = this.armory.items.filter((it) => !activeUids.has(it.uid))
        const keepCount = Math.max(limit, active.length)
        snapshot.armory = {
          ...this.armory,
          kin: kinSnapshot,
          items: [...active, ...rest].slice(0, keepCount)
        }
        if (jsonBytes(snapshot) < MAX_SNAPSHOT_BYTES) break
      }
    }
    if (jsonBytes(snapshot) >= MAX_SNAPSHOT_BYTES) {
      snapshot.combatLog = []
      snapshot.history = { ...snapshot.history, records: snapshot.history.records.slice(0, 5) }
      if (snapshot.telemetry) {
        snapshot.telemetry = {
          ...snapshot.telemetry,
          topWorktrees: snapshot.telemetry.topWorktrees.slice(0, 5)
        }
      }
    }
    if (jsonBytes(snapshot) >= MAX_SNAPSHOT_BYTES) {
      snapshot.player = {
        ...this.player,
        inventory: Object.fromEntries(Object.entries(this.player.inventory).slice(0, 60))
      }
    }
    return snapshot
  }

  private broadcastState(force: boolean = false): void {
    const now = Date.now()
    if (!force && now - this.lastBroadcastAt < BROADCAST_MIN_INTERVAL_MS) return
    this.lastBroadcastAt = now
    try {
      this.orca.panels.post('state.sync', this.buildSnapshot(now) as unknown as JsonValue)
    } catch {
      // Ignore if no panels are open
    }
  }

  private async updateStatusBar(): Promise<void> {
    if (!this.orca.host.has('statusBar.update')) return

    if (this.player.sleeping) {
      await this.orca.host.call('statusBar.update', { id: 'summary', visible: false }).catch(() => {})
      return
    }

    const ops = this.player.settings.opsDisguise
    const auraBonus = this.getAuraSpeedBonus()
    const auraPct = Math.round(auraBonus * 100)
    const chestCount = this.combat.pendingChests.length

    let actionText = ops ? 'idle' : '待命'
    if (this.player.action.kind === 'skill') {
      const recipe = ALL_RECIPES[this.player.action.recipeId]
      const lvl = levelFromXp(this.player.skills[this.player.action.skill].xp)
      if (recipe) {
        actionText = ops ? `${recipe.opsName} t${lvl}` : `${recipe.name} Lv${lvl}`
      }
    } else if (this.player.action.kind === 'combat') {
      const area = AREA_BY_ID[this.player.action.areaId]
      if (area) {
        actionText = ops ? area.opsName : area.name
      }
    }

    const prefix = ops ? 'WT' : 'WD'
    const parts = [prefix, actionText]
    if (auraPct > 0) parts.push(`+${auraPct}%`)
    if (chestCount > 0) parts.push(ops ? `${chestCount}q` : `${chestCount}箱`)

    const text = truncate(parts.join(' · '), MAX_STATUS_TEXT)
    const tooltip = truncate(
      ops
        ? `Worktree Telemetry | ${actionText} | aura +${auraPct}% | queue ${chestCount}`
        : `Worktree Dungeon | ${actionText} | 专注 +${auraPct}% | 宝箱 ${chestCount}`,
      MAX_STATUS_TOOLTIP
    )

    await this.orca.host
      .call('statusBar.update', {
        id: 'summary',
        visible: true,
        text,
        tooltip,
        tone: auraPct > 0 ? 'accent' : 'neutral'
      })
      .catch(() => {})
  }

  private restartTimer(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    if (this.disposed || this.player.sleeping) return

    const panelFresh = this.panelOpenCount > 0 && Date.now() - this.lastPanelPingAt < 30_000
    const nextMs = panelFresh ? PANEL_TICK_MS : BACKGROUND_TICK_MS
    this.currentTickMs = nextMs
    this.tickTimer = setInterval(() => {
      void this.onTick()
    }, nextMs)
  }

  private async onTick(): Promise<void> {
    if (this.disposed || this.player.sleeping) return
    const now = Date.now()
    const dtMs = Math.max(0, Math.min(60_000, now - this.lastTickAt))
    this.lastTickAt = now

    // Accumulate focus time for active working worktrees
    const focusMsDelta = dtMs
    let anyWorking = false
    for (const ws of this.resolver.allWorktrees()) {
      let isWorking = false
      for (const pane of ws.panes.values()) {
        if (pane.state === 'working') {
          isWorking = true
          break
        }
      }
      if (isWorking) {
        anyWorking = true
        ws.focusMs += focusMsDelta
        ws.lastWorkingAt = now
      }
    }
    let spiritPowerAccrued = false
    if (anyWorking && !this.player.sleeping) {
      spiritPowerAccrued = accrueSpiritPower(this.player, dtMs) > 0
    }

    const auraBonus = this.getAuraSpeedBonus()
    const rng = createSeededRng(this.combat)
    const step = stepGameTick(
      this.player,
      this.combat,
      dtMs,
      auraBonus,
      this.rainTimerMs,
      now,
      rng,
      this.armory
    )
    this.appendLogs(step.logs)

    if (step.immediateSave) {
      await this.persistence.flushNow(this.getStateRef, now)
    } else if (step.dirty || spiritPowerAccrued) {
      this.persistence.markDirty(this.getStateRef)
    }

    // Downgrade polling frequency if panel stopped pinging
    if (this.currentTickMs === PANEL_TICK_MS && Date.now() - this.lastPanelPingAt >= 30_000) {
      this.panelOpenCount = 0
      this.restartTimer()
    }

    this.broadcastState(false)
    await this.updateStatusBar()
  }

  async init(): Promise<void> {
    const now = Date.now()
    const loaded = await loadAllShards(this.orca.storage, now)
    this.player = loaded.player
    this.combat = loaded.combat
    this.history = loaded.history
    this.armory = loaded.armory

    if (loaded.recoveredKeys.length > 0) {
      this.orca.log(`Recovered corrupted shards: ${loaded.recoveredKeys.join(', ')}`)
    }

    // Sleep check takes priority: hide status bar immediately and skip offline settlement
    if (this.player.sleeping) {
      await this.updateStatusBar()
    } else {
      const report = applyOfflineProgress(
        this.player,
        now,
        this.combat,
        this.armory,
        this.getRng()
      )
      if (report || loaded.armoryMigrated || loaded.playerMigrated) {
        await this.persistence.flushNow(this.getStateRef, now)
      }
    }
    if ((loaded.armoryMigrated || loaded.playerMigrated) && this.player.sleeping) {
      await this.persistence.flushNow(this.getStateRef, now)
    }

    // Reconcile active worktrees (respecting truncated: true)
    if (this.orca.host.has('workspace.list')) {
      try {
        const list = await this.orca.host.call('workspace.list', { includeStatus: true })
        const archived = this.resolver.reconcileList(list.workspaces, list.truncated, now)
        for (const ws of archived) {
          if (ws.focusMs > 0 || ws.chestsEarned > 0) {
            archiveWorktreeRecord(
              this.player,
              this.history,
              {
                workspaceListId: ws.workspaceListId,
                name: ws.name,
                branch: ws.branch,
                path: ws.path,
                focusMinutes: Math.round(ws.focusMs / 60_000),
                chestsEarned: ws.chestsEarned
              },
              now,
              this.armory
            )
          }
        }
        if (archived.length > 0) {
          await this.persistence.flushNow(this.getStateRef, now)
        }
      } catch (err) {
        this.orca.log(`workspace.list reconcile skipped: ${String(err)}`)
      }
    }

    this.registerEventsAndHooks()
    this.registerPanelHandlers()

    this.lastTickAt = Date.now()
    this.restartTimer()
    await this.updateStatusBar()
    this.broadcastState(true)
  }

  private registerEventsAndHooks(): void {
    this.orca.events.on('workspace.created', (payload) => {
      this.resolver.registerWorkspace({
        workspaceListId: payload.workspaceListId ?? payload.workspaceId,
        eventWorkspaceId: payload.workspaceId,
        kind: payload.kind,
        name: payload.branch || payload.path.split('/').pop() || 'worktree',
        branch: payload.branch,
        path: payload.path,
        now: Date.now()
      })
      this.broadcastState(false)
    })

    this.orca.events.on('workspace.removed', async (payload) => {
      const removed = this.resolver.remove({
        workspaceListId: payload.workspaceListId,
        workspaceId: payload.workspaceId,
        path: payload.path
      })
      if (removed && (removed.focusMs > 0 || removed.chestsEarned > 0)) {
        const now = Date.now()
        const rec = archiveWorktreeRecord(
          this.player,
          this.history,
          {
            workspaceListId: removed.workspaceListId,
            name: removed.name,
            branch: removed.branch,
            path: removed.path,
            focusMinutes: Math.round(removed.focusMs / 60_000),
            chestsEarned: removed.chestsEarned
          },
          now,
          this.armory
        )
        this.appendLogs([
          {
            at: now,
            kind: 'system',
            text: `归档 ${rec.name}：星尘 +${rec.crystalsEarned}`,
            opsText: `archived ${rec.name}: tok+${rec.crystalsEarned}`
          }
        ])
        await this.persistence.flushNow(this.getStateRef, now)
      }
      this.broadcastState(false)
      await this.updateStatusBar()
    })

    this.orca.events.on('workspace.changed', (payload) => {
      if (payload.context?.workspaceId) {
        this.resolver.linkAlias(payload.context.workspaceId, payload.context.workspaceId)
      }
    })

    this.orca.events.on('agent.status.changed', async (payload) => {
      const now = payload.receivedAt || Date.now()
      const ws = this.resolver.resolve({
        workspaceListId: payload.workspaceListId,
        workspaceId: payload.workspaceId
      })

      if (!ws) return

      const prevPane = ws.panes.get(payload.paneKey)
      const startedAt = payload.mainAgent?.stateStartedAt ?? prevPane?.stateStartedAt ?? now
      ws.panes.set(payload.paneKey, { state: payload.state, stateStartedAt: startedAt })

      if (payload.state === 'working') {
        ws.lastWorkingAt = now
      } else if (payload.state === 'done') {
        const durationMs = now - startedAt
        const isSuccess = payload.mainAgent?.outcome === 'success'
        if (isSuccess && durationMs >= MIN_DONE_DURATION_MS && !this.player.sleeping) {
          const rng = createSeededRng(this.combat)
          const daoAwarded = awardDaoHeart(this.player)
          const awarded = awardFocusChest(this.player, this.combat, now, ws.name, rng)
          if (awarded) {
            ws.chestsEarned += 1
            this.appendLogs([
              {
                at: now,
                kind: 'loot',
                text: `${ws.name} 完工，获得专注宝箱×1`,
                opsText: `${ws.name} done, queue_job+1`
              }
            ])
          }
          if (daoAwarded || awarded) {
            await this.persistence.flushNow(this.getStateRef, now)
          }
        }
      }

      this.broadcastState(false)
      await this.updateStatusBar()
    })

    this.orca.hooks.on('agent.tool.after', (event) => {
      if (this.player.sleeping) return
      // Only local terminals fire agent.tool.after; safely ignore unresolved workspace
      const ws = event.workspaceId
        ? this.resolver.resolve({ workspaceId: event.workspaceId })
        : null
      if (event.workspaceId && !ws) return

      const rng = createSeededRng(this.combat)
      const res = applyToolHookAura(this.player, Date.now(), rng, this.armory)
      if (res.accepted) {
        if (res.reward?.kind === 'seed') {
          this.appendLogs([
            {
              at: Date.now(),
              kind: 'loot',
              text: `专注满溢，获种子×1`,
              opsText: `focus_bar full, seed+1`
            }
          ])
        } else if (res.reward?.kind === 'mastery') {
          this.appendLogs([
            {
              at: Date.now(),
              kind: 'loot',
              text: `专注满溢，专精池+${res.reward.xp}`,
              opsText: `focus_bar full, pool+${res.reward.xp}`
            }
          ])
        }
        this.persistence.markDirty(this.getStateRef)
        this.broadcastState(false)
      }
    })
  }

  private registerPanelHandlers(): void {
    this.orca.panels.handle('state.get', async () => {
      this.panelOpenCount = 1
      this.lastPanelPingAt = Date.now()
      if (this.currentTickMs !== PANEL_TICK_MS && !this.player.sleeping) {
        this.restartTimer()
      }
      return this.buildSnapshot(Date.now()) as unknown as JsonValue
    })

    this.orca.panels.handle('panel.ping', async () => {
      this.panelOpenCount = 1
      this.lastPanelPingAt = Date.now()
      if (this.currentTickMs !== PANEL_TICK_MS && !this.player.sleeping) {
        this.restartTimer()
      }
      return { ok: true }
    })

    this.orca.panels.handle('catalog.get', async () => {
      const items = Object.fromEntries(
        Object.entries(ITEMS).map(([id, def]) => [
          id,
          {
            name: def.name,
            ops: def.opsName,
            cat: def.category,
            sell: def.sellPrice,
            slot: def.slot,
            atk: def.atkBonus,
            str: def.strBonus,
            def: def.defBonus,
            dr: def.dr ? Math.round(def.dr * 100) : undefined,
            heal: def.healAmount,
            gz: def.category === 'gear' ? getGearZone(id) : undefined,
            gk: def.category === 'gear' ? getDefaultGridKind(id) : undefined,
            metal: def.category === 'gear' ? getGearMetalTier(id) : undefined,
            element: def.element,
            cc: def.combatClass
          }
        ])
      )
      const recipes = Object.fromEntries(
        Object.entries(RECIPES_BY_SKILL).map(([skill, list]) => [
          skill,
          list.map((r) => ({
            id: r.id,
            name: r.name,
            ops: r.opsName,
            lv: r.levelReq,
            ms: r.durationMs,
            out: r.outputItemId,
            inputs: r.inputs
          }))
        ])
      )
      const crops = CROPS.map((c) => ({
        id: c.id,
        name: c.name,
        ops: c.opsName,
        seedId: c.seedItemId,
        price: c.seedPrice,
        target: c.growTarget
      }))
      const areas = COMBAT_AREAS.map((a) => ({
        id: a.id,
        name: a.name,
        ops: a.opsName,
        range: a.levelRange,
        isDungeon: a.isDungeon
      }))
      const m3Areas = M3_AREAS.map((a) => ({
        id: a.id,
        name: a.name,
        ops: a.opsName,
        range: a.levelRange,
        isDungeon: a.isDungeon,
        element: a.element ?? null,
        tribulation: Boolean(a.tribulation),
        clearCrystals: a.clearCrystals ?? 3
      }))
      const poolCaps = {
        mining: getMasteryPoolCap('mining'),
        smithing: getMasteryPoolCap('smithing'),
        alchemy: getMasteryPoolCap('alchemy'),
        farming: getMasteryPoolCap('farming'),
        woodcutting: getMasteryPoolCap('woodcutting'),
        fishing: getMasteryPoolCap('fishing')
      }
      const qualities = Object.fromEntries(
        Object.entries(QUALITY_TIERS).map(([tier, m]) => [
          tier,
          { label: m.label, ops: m.opsLabel, mult: m.gearMult, dr: m.drBonus }
        ])
      )
      const forgeMetals = ['bronze', 'iron', 'amethyst'] as const
      const representativeGear: Record<(typeof forgeMetals)[number], string> = {
        bronze: 'bronze_sword',
        iron: 'iron_sword',
        amethyst: 'amethyst_sword'
      }
      const forgeQualityCosts = Object.fromEntries(
        forgeMetals.map((metal) => [
          metal,
          {
            spirit: getQualityUpgradeCost(representativeGear[metal], 'common'),
            treasure: getQualityUpgradeCost(representativeGear[metal], 'spirit'),
            immortal: getQualityUpgradeCost(representativeGear[metal], 'treasure')
          }
        ])
      )
      const forgeTemperCosts = Object.fromEntries(
        forgeMetals.map((metal) => [
          metal,
          [0, 1, 2, 3].map((star) => getTemperMaterialCost(representativeGear[metal], star))
        ])
      )
      const bossReadiness = Object.fromEntries(
        Object.values(MONSTERS)
          .filter((m) => m.isBoss)
          .map((m) => {
            const mechanic = m.bossMechanic ?? 'shield_heavy'
            const heavyMul =
              mechanic === 'flame_burst'
                ? 1.9
                : mechanic === 'frost_prison'
                  ? 1.8
                  : mechanic === 'star_shield'
                    ? 2.0
                    : 1.75
            const hint = BOSS_MECHANIC_HINTS[mechanic]
            const bossArea = [...COMBAT_AREAS, ...M3_AREAS].find((a) =>
              a.monsterIds.includes(m.id)
            )
            return [
              m.id,
              {
                id: m.id,
                name: m.name,
                ops: m.opsName,
                level: m.level,
                maxHit: m.maxHit,
                heavyMul,
                mechanic,
                areaId: bossArea?.id ?? null,
                areaName: bossArea?.name ?? '',
                areaOps: bossArea?.opsName ?? '',
                hintZh: hint.zh,
                hintOps: hint.ops
              }
            ]
          })
      )
      const auxVariants = AUX_VARIANT_ORDER.map((itemId) => {
        const variant = AUX_VARIANTS[itemId]
        const label = GRID_KIND_LABELS[variant.kind]
        return {
          itemId,
          kind: variant.kind,
          itemName: ITEMS[itemId]?.name ?? itemId,
          itemOps: ITEMS[itemId]?.opsName ?? itemId,
          skillZh: label.zh,
          skillOps: label.ops
        }
      })
      const gridSkills = Object.fromEntries(
        Object.entries(GRID_SKILLS).map(([id, s]) => [
          id,
          { name: s.name, ops: s.opsName, zone: s.zone, kind: s.kind, perLevel: s.perLevel, cap: s.cap ?? null }
        ])
      )
      const techniques = TECHNIQUES.map((t) => ({
        id: t.id,
        name: t.name,
        ops: t.opsName,
        roleZh: t.roleZh,
        roleOps: t.roleOps,
        descZh: t.descZh,
        descOps: t.descOps,
        effect: t.effect
      }))
      const codexSets = CODEX_SETS.map((s) => ({
        id: s.id,
        name: s.name,
        ops: s.opsName,
        kind: s.kind,
        requiredIds: s.requiredIds,
        title: s.titleZh,
        titleOps: s.titleOps,
        bonusZh: s.bonusZh,
        bonusOps: s.bonusOps
      }))
      const guardians = GUARDIAN_IDS.map((id) => {
        const def = GUARDIANS[id]
        return {
          id: def.id,
          name: def.name,
          ops: def.opsName,
          descZh: def.descZh,
          descOps: def.descOps,
          summonEveryHits: def.summonEveryHits,
          summonKind: def.summonKind,
          unlockZh: def.unlockZh,
          unlockOps: def.unlockOps,
          unlock: def.unlock,
          tiers: def.tiers
        }
      })
      const tribulationAffixes = TRIBULATION_AFFIX_ORDER.map((id) => TRIBULATION_AFFIXES[id])
      return {
        items,
        recipes,
        crops,
        areas,
        poolCaps,
        qualities,
        forgeQualityCosts,
        forgeTemperCosts,
        bossReadiness,
        auxVariants,
        gridSkills,
        gridZones: GRID_ZONES,
        techniques,
        techniqueSlotRules: TECHNIQUE_SLOT_RULES,
        codexSets,
        m3Areas,
        guardians,
        guardianMaxTier: MAX_GUARDIAN_TIER,
        guardianUpgradeCrops: GUARDIAN_UPGRADE_CROPS,
        guardianIds: GUARDIAN_IDS,
        kinRoles: KIN_ROLE_META,
        kinRoleList: KIN_ROLE_LIST,
        kinPaths: KIN_PATH_META,
        kinRecruitCost: KIN_RECRUIT_COST,
        kinMaxRecruits: MAX_KIN_RECRUITS,
        kinMaxDisciples: KIN_MAX_DISCIPLES,
        maxKinMembers: MAX_KIN_MEMBERS,
        stationCaps: STATION_CAPS_BY_REALM,
        elements: ELEMENT_META,
        combatClasses: COMBAT_CLASS_META,
        tribulationAffixes,
        tribulationTotalWaves: TRIBULATION_TOTAL_WAVES,
        chestTiers: CHEST_TIER_META,
        goldChestBaseChance: GOLD_CHEST_BASE_CHANCE,
        purpleChestBaseChance: PURPLE_CHEST_BASE_CHANCE,
        goldPityThreshold: GOLD_PITY_THRESHOLD,
        burst: {
          max: BURST_MAX,
          hitGain: BURST_HIT_GAIN,
          chainWindowMs: CHAIN_WINDOW_MS,
          chainWaitMs: CHAIN_WAIT_MS,
          discipleIntervalMs: DISCIPLE_ATTACK_INTERVAL_MS
        },
        farmPlotCount: FARM_PLOT_COUNT,
        farmGolemCost: FARM_GOLEM_COST,
        armoryCapacity: ARMORY_CAPACITY,
        gridSkillLevelByQuality: SKILL_LEVEL_BY_QUALITY,
        gridMaxStar: MAX_STAR,
        gridMaxSkillLevel: MAX_SKILL_LEVEL,
        nurtureStages: NURTURE_STAGES,
        nurtureMaxStage: MAX_NURTURE_STAGE,
        nurtureElementUnlockStage: NURTURE_ELEMENT_UNLOCK_STAGE,
        nurtureElements: NURTURE_ELEMENTS,
        ascensionLevelReq: ASCENSION_LEVEL_REQ,
        ascensionPathList: ASCENSION_PATH_LIST,
        ascensionPaths: ASCENSION_PATHS,
        immortalBoneCap: IMMORTAL_BONE_CAP
      } as unknown as JsonValue
    })

    this.orca.panels.handle('game.action', async (input) => {
      const action = input as unknown as GameAction
      if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
        throw Object.assign(new Error('Invalid game action'), { code: 'invalid_params' })
      }

      const now = Date.now()
      const wasSleeping = this.player.sleeping
      const rng = createSeededRng(this.combat)
      const result = applyGameAction(
        this.player,
        this.combat,
        action,
        this.getAuraSpeedBonus(),
        now,
        rng,
        this.armory
      )
      this.appendLogs(result.logs)

      // Handle sleep transitions carefully: reset baselines on wake
      if (action.type === 'sleep.set') {
        if (this.player.sleeping && !wasSleeping) {
          if (this.tickTimer) {
            clearInterval(this.tickTimer)
            this.tickTimer = null
          }
        } else if (!this.player.sleeping && wasSleeping) {
          this.lastTickAt = now
          this.resolver.resetPaneBaselines(now)
          this.restartTimer()
        }
      }

      if (result.immediateSave) {
        await this.persistence.flushNow(this.getStateRef, now)
      }

      await this.updateStatusBar()
      this.broadcastState(true)
      return {
        ok: result.ok,
        message: result.message ?? null,
        snapshot: this.buildSnapshot(now)
      } as unknown as JsonValue
    })

    this.orca.panels.handle('save.export', async () => {
      const payload: ExportPayload = {
        exportedAt: Date.now(),
        version: '0.1.0',
        schemaVersion: SCHEMA_VERSION,
        player: this.player,
        combat: this.combat,
        history: this.history,
        armory: this.armory
      }
      return payload as unknown as JsonValue
    })

    this.orca.panels.handle('save.import', async (input) => {
      const rejectImport = (zh: string, en: string, issues?: unknown[]) => ({
        ok: false,
        code: 'invalid_save',
        message: this.player.settings.opsDisguise ? en : zh,
        messageZh: zh,
        messageEn: en,
        error: { zh, en },
        issues: issues ?? [],
        errors: issues ?? []
      })

      const parsed = parseSaveImportInput(input)
      if (!parsed.ok) {
        return rejectImport(`导入失败：${parsed.zh}`, `import failed: ${parsed.en}`) as unknown as JsonValue
      }

      const validation = validateSavePayload(parsed.value)
      if (!validation.ok) {
        const first = validation.issues[0]
        const zh = `导入失败：${first.path}：${first.zh}`
        const en = `import failed: ${first.path}: ${first.en}`
        return rejectImport(zh, en, validation.issues.slice(0, 8)) as unknown as JsonValue
      }

      const now = Date.now()
      let normalized: ReturnType<typeof normalizeImportedSave>
      try {
        normalized = normalizeImportedSave(validation.payload, now)
      } catch {
        return rejectImport(
          '导入失败：存档归一化失败',
          'import failed: save normalization failed'
        ) as unknown as JsonValue
      }

      this.player = normalized.player
      this.combat = normalized.combat
      this.history = normalized.history
      this.armory = normalized.armory
      this.rainTimerMs = { value: 0 }
      this.lastTickAt = now
      this.combatLog = []

      if (this.player.sleeping) {
        if (this.tickTimer) {
          clearInterval(this.tickTimer)
          this.tickTimer = null
        }
      } else {
        this.resolver.resetPaneBaselines(now)
        this.restartTimer()
      }

      await this.persistence.flushNow(this.getStateRef, now)
      await this.updateStatusBar()
      this.broadcastState(true)
      return {
        ok: true,
        code: 'imported',
        message: this.player.settings.opsDisguise ? 'save imported' : '存档已导入',
        messageZh: '存档已导入',
        messageEn: 'save imported',
        snapshot: this.buildSnapshot(now)
      } as unknown as JsonValue
    })
  }

  async deactivate(): Promise<void> {
    this.disposed = true
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    this.persistence.dispose()
    // Fast flush within the 2s deactivate budget
    await this.persistence.flushNow(this.getStateRef, Date.now())
  }
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const runtime = new WorkerRuntime(orca)
  activeRuntime = runtime
  await runtime.init()
}

export async function deactivate(): Promise<void> {
  if (!activeRuntime) return
  const rt = activeRuntime
  activeRuntime = null
  await rt.deactivate()
}
