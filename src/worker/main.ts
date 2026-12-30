import type { JsonValue, OrcaWorkerApi } from 'orca/worker'
import { ELEMENT_META, ELEMENTS, TERMS, WEAPON_KIND_META, WEAPON_KINDS } from '../content/elements'
import { WEAPON_SERIES_META, WEAPONS } from '../content/weapons'
import { getProgression } from '../engine/progression'
import { buildGridV2 } from '../engine/grid-v2'
import { createSeededRng, DEFAULT_RNG_SEED } from '../engine/rng'
import { ALLIES, getAllyCombatKit, getMainhandOugiBonus } from '../v2/content/allies'
import { CLASSES } from '../v2/content/classes'
import { CROPS } from '../v2/content/farm'
import { GACHA_RATES, MEDAL_SHOP, PICK_IDS } from '../v2/content/gacha'
import { ENDLESS_AFFIXES, getRaidMaterialChance, getRaidStaminaCost, RAID_BY_ID, RAIDS } from '../v2/content/raids'
import { countProgressFacts } from '../v2/engine/progression'
import { SUMMONS } from '../v2/content/summons'
import { V2Error } from '../v2/engine/errors'
import { ALLY_UNCAP_COSTS, LEGENDARY_STAGES } from '../v2/engine/forge'
import { createV2State } from '../v2/engine/initial'
import { resolveOffline } from '../v2/engine/offline'
import { buildParty } from '../v2/engine/party'
import { dispatchV2Action, stepV2Tick, syncCodex } from '../v2/engine/reducer'
import { restoreStamina } from '../v2/engine/battle'
import { addFocusMinutes, archiveFocus, awardAgentChest, workAura } from '../v2/engine/work-aura'
import type { V2Action, V2State } from '../v2/protocol'
import {
  loadV2Shards,
  parseSaveImportInput,
  SCHEMA_VERSION_V2,
  V2PersistenceManager,
  validateV2Save
} from './persistence'
import { WorkspaceKeyResolver } from './workspace-resolver'

const TICK_INTERVAL_COMBAT_MS = 200
const TICK_INTERVAL_IDLE_MS = 1000
const OFFLINE_MIN_MS = 5000
const TOOL_HOOK_COOLDOWN_MS = 5000
const FOCUS_MINUTE_MS = 60_000

const STAGE_INFO = [
  { stage: 0, zh: '基础战斗、4人初始队、祈愿与仓库', ops: 'Base loop, 4-unit squad, queue and vault' },
  { stage: 1, zh: '完整武器盘、自动分解、6套预设与初阶领主', ops: 'Full grid, auto-salvage, 6 presets and tier 1 lords' },
  { stage: 2, zh: '工坊强化、主召唤与补给园', ops: 'Build forge, main summons and supply garden' },
  { stage: 3, zh: '进阶职业、状态详情与连锁控制', ops: 'Advanced classes, status details and burst control' },
  { stage: 4, zh: '古龙武器、副召唤、伤害上限', ops: 'Ancient assets, sub summons and damage cap' },
  { stage: 5, zh: '武器觉醒、词条镶嵌与传说队友', ops: 'Tuning, slot modules and legend nodes' },
  { stage: 6, zh: '创世试炼与无尽地牢', ops: 'Genesis trial and endless bench' }
] as const

let activeRuntime: V2WorkerRuntime | null = null

export class V2WorkerRuntime {
  state: V2State
  private readonly persistence: V2PersistenceManager
  private readonly resolver = new WorkspaceKeyResolver()
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private tickIntervalMs = 0
  private lastTickAt = Date.now()
  private lastBroadcastAt = 0
  private lastBroadcastSig = ''
  private lastStatusBarSig = ''
  private focusAccumMs = 0
  private lastToolAt = 0
  private disposed = false

  constructor(private readonly orca: OrcaWorkerApi) {
    this.persistence = new V2PersistenceManager(orca.storage)
    this.state = createV2State(Date.now(), DEFAULT_RNG_SEED)
  }

  private getActiveWorktrees() {
    return this.resolver.allWorktrees()
  }

  private getActiveWorktreeCount(): number {
    return this.resolver.allWorktrees().length
  }

  private getAuraBonus(): number {
    return workAura(this.getActiveWorktreeCount())
  }

  private computeGridSummary() {
    try {
      const { grid, aura } = buildParty(this.state.player, this.state.roster)
      return {
        attack: Math.round(grid.attack),
        normal: Number(grid.normal.toFixed(3)),
        lord: Number(grid.lord.toFixed(3)),
        relic: Number(grid.relic.toFixed(3)),
        highHp: Number(grid.highHp.toFixed(3)),
        lowHp: Number(grid.lowHp.toFixed(3)),
        lowHpDefense: Number(grid.lowHpDefense.toFixed(3)),
        elemental: Number(grid.elemental.toFixed(3)),
        perTurn: Number(grid.perTurn.toFixed(3)),
        crit: Number(grid.crit.toFixed(3)),
        hp: Number(grid.hp.toFixed(3)),
        cap: Number(grid.cap.toFixed(3)),
        trueDamage: Math.round(grid.trueDamage),
        double: Number(grid.double.toFixed(3)),
        triple: Number(grid.triple.toFixed(3)),
        echo: Number(grid.echo.toFixed(3)),
        seraphicElements: grid.seraphicElements,
        synergy: grid.synergy ?? { masteryMatches: 0, typeBoostMatches: 0, extraCap: 0, extraMulti: 0 },
        aura
      }
    } catch {
      const pre = this.state.roster.presets[this.state.roster.activePresetIndex]
      const aura = { normal: 0, lord: 0, elemental: 0 }
      const subWeapons = pre
        ? pre.gridUids
            .filter((u): u is string => typeof u === 'string' && u.length > 0)
            .map((u) => this.state.roster.weapons.find((w) => w[0] === u))
            .filter((w): w is typeof this.state.roster.weapons[number] => Boolean(w))
        : []
      try {
        const grid = buildGridV2(subWeapons, aura)
        return {
          attack: Math.round(grid.attack),
          normal: Number(grid.normal.toFixed(3)),
          lord: Number(grid.lord.toFixed(3)),
          relic: Number(grid.relic.toFixed(3)),
          highHp: Number(grid.highHp.toFixed(3)),
          lowHp: Number(grid.lowHp.toFixed(3)),
          lowHpDefense: Number(grid.lowHpDefense.toFixed(3)),
          elemental: Number(grid.elemental.toFixed(3)),
          perTurn: Number(grid.perTurn.toFixed(3)),
          crit: Number(grid.crit.toFixed(3)),
          hp: Number(grid.hp.toFixed(3)),
          cap: Number(grid.cap.toFixed(3)),
          trueDamage: Math.round(grid.trueDamage),
          double: Number(grid.double.toFixed(3)),
          triple: Number(grid.triple.toFixed(3)),
          echo: Number(grid.echo.toFixed(3)),
          seraphicElements: grid.seraphicElements,
          synergy: grid.synergy ?? { masteryMatches: 0, typeBoostMatches: 0, extraCap: 0, extraMulti: 0 },
          aura
        }
      } catch {
        return {
          attack: 0, normal: 0, lord: 0, relic: 0, highHp: 0, lowHp: 0,
          lowHpDefense: 0, elemental: 0, perTurn: 0, crit: 0, hp: 0, cap: 0,
          trueDamage: 0, double: 0, triple: 0, echo: 0,
          seraphicElements: [],
          synergy: { masteryMatches: 0, typeBoostMatches: 0, extraCap: 0, extraMulti: 0 },
          aura
        }
      }
    }
  }

  buildStatePayload(now: number = Date.now()) {
    const worktrees = this.getActiveWorktrees().map((w) => ({
      id: w.workspaceListId,
      name: w.name,
      branch: w.branch,
      focusMin: Math.floor(w.focusMs / FOCUS_MINUTE_MS)
    }))
    const auraBonus = workAura(worktrees.length)
    const clears = this.state.battle.raidClears
    const progression = getProgression(countProgressFacts(this.state.player, clears))

    // Compact payload keeps state.sync/state.get strictly < 32 KiB even at 300 weapons.
    return {
      schemaVersion: SCHEMA_VERSION_V2,
      now,
      aura: auraBonus,
      activeWorktreeCount: worktrees.length,
      activeWorktrees: worktrees,
      gridSummary: this.computeGridSummary(),
      nextStageHint: progression.next,
      player: this.state.player,
      roster: this.state.roster,
      battle: this.state.battle,
      history: {
        schemaVersion: 2,
        records: this.state.history.records.slice(-15),
        codex: this.state.history.codex
      }
    }
  }

  buildCatalogPayload() {
    return {
      elements: ELEMENTS.map((id) => ({
        id,
        name: ELEMENT_META[id].zh,
        opsName: ELEMENT_META[id].en
      })),
      weaponKinds: WEAPON_KINDS.map((id) => ({
        id,
        name: WEAPON_KIND_META[id].zh,
        opsName: WEAPON_KIND_META[id].en
      })),
      terms: TERMS,
      weaponSeries: Object.entries(WEAPON_SERIES_META).map(([id, meta]) => ({
        id,
        name: meta.zh,
        opsName: meta.en
      })),
      weapons: WEAPONS.map((w) => ({
        id: w.id,
        name: w.name,
        opsName: w.opsName,
        element: w.element,
        kind: w.kind,
        series: w.series,
        rarity: w.rarity,
        attack: w.attack,
        stats: w.stats,
        ...(w.craftRecipe ? { craftRecipe: w.craftRecipe } : {})
      })),
      classes: CLASSES,
      allies: ALLIES.map((a) => ({
        ...a,
        kit: getAllyCombatKit(a.id)
      })),
      mainhandOugi: Object.fromEntries(
        WEAPON_KINDS.map((k) => [k, { base: getMainhandOugiBonus(k, 'lord1'), upgraded: getMainhandOugiBonus(k, 'ultimate') }])
      ),
      allyUncapCosts: ALLY_UNCAP_COSTS,
      legendaryStages: LEGENDARY_STAGES,
      summons: SUMMONS,
      raids: RAIDS.map((r) => ({ ...r, staminaCost: getRaidStaminaCost(r), drops: { ...r.drops, materialChance: getRaidMaterialChance(r) } })),
      endlessAffixes: ENDLESS_AFFIXES,
      gachaRates: GACHA_RATES,
      pickIds: PICK_IDS,
      medalShop: MEDAL_SHOP,
      crops: CROPS,
      stages: STAGE_INFO
    }
  }

  formatStatusBarText(): string {
    if (this.state.player.sleeping) return ''
    const auraPct = Math.round(this.getAuraBonus() * 100)
    const chests = this.state.player.focusChests
    const raid = this.state.battle.activeRaidId ? RAID_BY_ID[this.state.battle.activeRaidId] : null
    if (this.state.player.settings.opsDisguise) {
      const label = raid ? `bench:${raid.opsName.toLowerCase()} t${this.state.battle.turn}` : 'idle'
      return `${label} · +${auraPct}% · ${chests}q`
    }
    const label = raid ? `${raid.name} T${this.state.battle.turn}` : '待命'
    return `${label} · 专注+${auraPct}% · ${chests}匣`
  }

  private computeVisibleSig(): string {
    const p = this.state.player
    const b = this.state.battle
    const boss = b.boss
    return [
      p.rank, p.gold, p.stardust, p.focusChests, p.unlockedStage, p.sleeping ? 1 : 0,
      p.potionPool.green, p.potionPool.blue,
      Math.floor(p.stamina?.current ?? 0), p.materials.stamina_tonic ?? 0,
      this.state.roster.weapons.length, this.state.roster.allies.length, this.state.roster.summons.length,
      b.activeRaidId || '', b.turn, b.result || '',
      b.result ? Math.ceil((b.respawnMs || 0) / 1000) : 0,
      b.lastAction?.at || 0, b.logs?.length || 0,
      boss ? `${boss.hp}:${boss.charge}:${boss.hitShield || 0}:${boss.defenseDown}:${boss.attackDown}:${boss.vulnerable}:${boss.noPotion}:${boss.buffs.length}` : '',
      (b.subParts || []).map((sp) => `${sp.hp}:${sp.charge}`).join(','),
      b.targetIndex || 0,
      b.lastVictoryLoot?.at || 0,
      b.pendingOmen ? `${b.pendingOmen.id}:${Math.round(b.pendingOmen.progress)}` : '',
      b.units.map((u) => `${u.hp}:${u.charge}:${u.shield}:${u.invincible || 0}:${u.elemShield?.turns || 0}:${u.debuffs.length}:${u.skillCds.join(',')}`).join(';'),
      this.getActiveWorktreeCount()
    ].join('|')
  }

  async updateStatusBar(force = true): Promise<void> {
    const text = this.formatStatusBarText()
    const visible = !this.state.player.sleeping
    const tooltip = this.state.player.settings.opsDisguise
      ? 'Worktree Bench'
      : 'Worktree Dungeon'
    const sig = `${visible ? 1 : 0}|${text}|${tooltip}`
    if (!force && sig === this.lastStatusBarSig) return
    this.lastStatusBarSig = sig
    try {
      const host = this.orca.host as unknown as {
        has?: (method: string) => boolean
        call?: (method: string, params: Record<string, unknown>) => Promise<unknown>
        ui?: { statusBar?: { update?: (id: string, data: { text: string; tooltip: string }) => Promise<unknown> } }
      }
      if (typeof host.call === 'function' && (!host.has || host.has('statusBar.update'))) {
        await host.call('statusBar.update', { id: 'summary', visible, text, tooltip })
      }
      if (host.ui?.statusBar?.update) {
        await host.ui.statusBar.update('summary', { text, tooltip })
      }
    } catch {
      // Ignore status bar errors in headless/test hosts.
    }
  }

  private broadcastState(): void {
    try {
      this.lastBroadcastSig = this.computeVisibleSig()
      this.lastBroadcastAt = Date.now()
      this.orca.panels.post('state.sync', this.buildStatePayload() as unknown as JsonValue)
    } catch {
      // Ignore post errors if no panels are open.
    }
  }

  private desiredTickIntervalMs(): number {
    if (this.state.battle.activeRaidId && this.state.battle.faEnabled) {
      return TICK_INTERVAL_COMBAT_MS
    }
    return TICK_INTERVAL_IDLE_MS
  }

  private restartTimer(): void {
    const nextMs = this.desiredTickIntervalMs()
    if (this.tickTimer && this.tickIntervalMs === nextMs && !this.disposed && !this.state.player.sleeping) {
      return
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
      this.tickIntervalMs = 0
    }
    if (this.disposed || this.state.player.sleeping) return
    this.tickIntervalMs = nextMs
    this.tickTimer = setInterval(() => {
      void this.onTick()
    }, nextMs)
  }

  async onTick(now: number = Date.now()): Promise<void> {
    if (this.disposed || this.state.player.sleeping) return
    const dtMs = Math.max(0, Math.min(now - this.lastTickAt, 10_000))
    this.lastTickAt = now
    if (dtMs <= 0) return

    const activeCount = this.getActiveWorktreeCount()
    if (activeCount > 0) {
      this.focusAccumMs += dtMs
      for (const wt of this.getActiveWorktrees()) wt.focusMs += dtMs
      if (this.focusAccumMs >= FOCUS_MINUTE_MS) {
        const mins = Math.floor(this.focusAccumMs / FOCUS_MINUTE_MS)
        this.focusAccumMs -= mins * FOCUS_MINUTE_MS
        this.state.player = restoreStamina(addFocusMinutes(this.state.player, mins), mins * 2)
        this.persistence.markDirty()
      }
    }

    const aura = workAura(activeCount)
    this.state = stepV2Tick(this.state, dtMs, aura, now)
    this.persistence.markDirty()
    await this.persistence.flushIfDue(this.state, now)
    await this.updateStatusBar(false)
    const sig = this.computeVisibleSig()
    if (sig !== this.lastBroadcastSig || now - this.lastBroadcastAt >= 2000) {
      this.broadcastState()
    }
  }

  private async reconcileWorkspaces(now: number): Promise<void> {
    try {
      const res = await this.orca.host.workspaces.list()
      const list = Array.isArray(res?.workspaces) ? res.workspaces : []
      const truncated = Boolean(res?.truncated)
      const archived = this.resolver.reconcileList(list, truncated, now)
      for (const ws of archived) {
        const mins = Math.floor(ws.focusMs / FOCUS_MINUTE_MS)
        if (mins > 0) {
          ;({ player: this.state.player, history: this.state.history } = archiveFocus(
            this.state.player,
            this.state.history,
            ws.name || ws.workspaceListId,
            mins,
            now
          ))
          this.persistence.markDirty()
        }
      }
    } catch {
      // Host workspace API may be unavailable in minimal test harnesses.
    }
  }

  async init(): Promise<void> {
    const now = Date.now()
    const loaded = await loadV2Shards(this.orca.storage, now, DEFAULT_RNG_SEED)
    this.state = loaded.state
    if (loaded.recovered.length > 0) {
      this.orca.log(`Recovered corrupt v2 shards: ${loaded.recovered.join(', ')}`)
      this.persistence.markDirty()
    }

    await this.reconcileWorkspaces(now)

    const elapsedMs = now - this.state.player.lastSavedAt
    if (!this.state.player.sleeping && elapsedMs >= OFFLINE_MIN_MS) {
      const seed = { rngSeed: this.state.battle.rngSeed }
      const rng = createSeededRng(seed)
      this.state = resolveOffline(this.state, elapsedMs, this.getAuraBonus(), rng, now)
      this.state.battle.rngSeed = seed.rngSeed
      syncCodex(this.state)
      this.persistence.markDirty()
    }

    this.lastTickAt = now
    this.registerListeners()
    this.registerHandlers()
    this.restartTimer()
    await this.updateStatusBar()
    this.broadcastState()
  }

  private registerListeners(): void {
    this.orca.events.on('workspace.created', (payload) => {
      const p = payload as unknown as { workspaceId?: string; id?: string; kind?: string; name?: string; branch?: string | null; path?: string }
      const id = p?.id ?? p?.workspaceId ?? ''
      if (!id) return
      this.resolver.registerWorkspace({
        workspaceListId: id,
        eventWorkspaceId: p?.workspaceId,
        kind: p?.kind === 'folder' ? 'folder' : 'worktree',
        name: p?.name ?? id,
        branch: p?.branch ?? null,
        path: p?.path ?? '',
        now: Date.now()
      })
      void this.updateStatusBar()
      this.broadcastState()
    })

    this.orca.events.on('workspace.removed', (payload) => {
      const p = payload as unknown as { workspaceId?: string; id?: string; path?: string }
      const removed = this.resolver.remove({
        workspaceListId: p?.id,
        workspaceId: p?.workspaceId,
        path: p?.path
      })
      if (removed) {
        const mins = Math.floor(removed.focusMs / FOCUS_MINUTE_MS)
        if (mins > 0) {
          ;({ player: this.state.player, history: this.state.history } = archiveFocus(
            this.state.player,
            this.state.history,
            removed.name || removed.workspaceListId,
            mins,
            Date.now()
          ))
          this.persistence.markDirty()
        }
      }
      void this.updateStatusBar()
      this.broadcastState()
    })

    this.orca.events.on('workspace.changed', () => {
      void this.reconcileWorkspaces(Date.now()).then(async () => {
        await this.updateStatusBar()
        this.broadcastState()
      })
    })

    this.orca.events.on('agent.status.changed', (payload) => {
      const p = payload as unknown as {
        workspaceId?: string
        paneId?: string
        status?: string
        outcome?: string
        durationMs?: number
      }
      const status = String(p?.status ?? '')
      const outcome = String(p?.outcome ?? (status === 'done' ? 'success' : ''))
      const now = Date.now()
      const ws = this.resolver.resolve({ workspaceId: p?.workspaceId })
      const paneKey = p?.paneId ?? '__default__'
      let durationMs = typeof p?.durationMs === 'number' ? p.durationMs : 0

      if (ws) {
        const prev = ws.panes.get(paneKey)
        if (status === 'working') {
          ws.panes.set(paneKey, { state: 'working', stateStartedAt: now })
          ws.lastWorkingAt = now
        } else if (status === 'done') {
          if (durationMs <= 0 && prev && prev.state === 'working') {
            durationMs = Math.max(0, now - prev.stateStartedAt)
          }
          ws.panes.set(paneKey, { state: 'done', stateStartedAt: now })
        }
      }

      if (status === 'done' && outcome === 'success' && durationMs >= 30_000) {
        const before = this.state.player.focusChests
        this.state.player = restoreStamina(awardAgentChest(this.state.player, outcome, durationMs), 10)
        if (this.state.player.focusChests > before) {
          if (ws) ws.chestsEarned++
          this.persistence.markDirty()
          void this.updateStatusBar()
          this.broadcastState()
        }
      }
    })

    this.orca.hooks.on('agent.tool.after', (_event, next) => {
      const now = Date.now()
      if (!this.state.player.sleeping && now - this.lastToolAt >= TOOL_HOOK_COOLDOWN_MS) {
        this.lastToolAt = now
        this.focusAccumMs += 10_000
        if (this.focusAccumMs >= FOCUS_MINUTE_MS) {
          const mins = Math.floor(this.focusAccumMs / FOCUS_MINUTE_MS)
          this.focusAccumMs -= mins * FOCUS_MINUTE_MS
          this.state.player = restoreStamina(addFocusMinutes(this.state.player, mins), mins * 2)
          this.persistence.markDirty()
        }
      }
      return next()
    })
  }

  private registerHandlers(): void {
    this.orca.panels.handle('state.get', async () => {
      return this.buildStatePayload() as unknown as JsonValue
    })

    this.orca.panels.handle('catalog.get', async () => {
      return this.buildCatalogPayload() as unknown as JsonValue
    })

    this.orca.panels.handle('action.dispatch', async (input) => {
      const action = input as unknown as V2Action
      const opsMode = this.state.player.settings.opsDisguise
      if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
        return {
          ok: false,
          message: opsMode ? 'Invalid action.' : '操作指令无效。'
        } as unknown as JsonValue
      }
      const now = Date.now()
      const wasSleeping = this.state.player.sleeping
      try {
        const result = dispatchV2Action(this.state, action, now)
        this.state = result.state
        if (action.type === 'sleep.set') {
          if (this.state.player.sleeping && !wasSleeping) {
            if (this.tickTimer) {
              clearInterval(this.tickTimer)
              this.tickTimer = null
            }
          } else if (!this.state.player.sleeping && wasSleeping) {
            this.lastTickAt = now
            this.resolver.resetPaneBaselines(now)
            this.restartTimer()
          }
        }
        await this.persistence.flushNow(this.state, now)
        this.restartTimer()
        await this.updateStatusBar()
        this.broadcastState()
        const msg = this.state.player.settings.opsDisguise ? result.message.ops : result.message.zh
        return {
          ok: true,
          message: msg,
          state: this.buildStatePayload(now)
        } as unknown as JsonValue
      } catch (err) {
        const msg = err instanceof V2Error
          ? (opsMode ? err.ops : err.zh)
          : (opsMode ? 'Action failed.' : '操作失败。')
        return { ok: false, message: msg } as unknown as JsonValue
      }
    })

    this.orca.panels.handle('save.export', async () => {
      return {
        schemaVersion: SCHEMA_VERSION_V2,
        exportedAt: Date.now(),
        player: this.state.player,
        roster: this.state.roster,
        battle: this.state.battle,
        history: this.state.history
      } as unknown as JsonValue
    })

    this.orca.panels.handle('save.import', async (input) => {
      const opsMode = this.state.player.settings.opsDisguise
      const parsed = parseSaveImportInput(input)
      if (!parsed.ok) {
        return {
          ok: false,
          message: opsMode ? parsed.ops : parsed.zh
        } as unknown as JsonValue
      }
      const now = Date.now()
      const validated = validateV2Save(parsed.value, now)
      if (!validated.ok) {
        const first = validated.issues[0]
        return {
          ok: false,
          message: opsMode ? `${first.path}: ${first.ops}` : `${first.path}：${first.zh}`,
          issues: validated.issues.slice(0, 8)
        } as unknown as JsonValue
      }
      this.state = validated.state
      this.lastTickAt = now
      this.restartTimer()
      await this.persistence.flushNow(this.state, now)
      await this.updateStatusBar()
      this.broadcastState()
      return {
        ok: true,
        message: this.state.player.settings.opsDisguise ? 'Save imported.' : '存档已导入。',
        state: this.buildStatePayload(now)
      } as unknown as JsonValue
    })

    this.orca.panels.handle('save.reset', async () => {
      const now = Date.now()
      const keepOps = this.state.player.settings.opsDisguise
      this.state = createV2State(now, DEFAULT_RNG_SEED)
      this.state.player.settings.opsDisguise = keepOps
      this.lastTickAt = now
      this.focusAccumMs = 0
      this.restartTimer()
      await this.persistence.flushNow(this.state, now)
      await this.updateStatusBar()
      this.broadcastState()
      return {
        ok: true,
        message: keepOps ? 'Save reset.' : '已重置为初始存档。',
        state: this.buildStatePayload(now)
      } as unknown as JsonValue
    })
  }

  async deactivate(): Promise<void> {
    this.disposed = true
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    await this.persistence.flushNow(this.state, Date.now())
  }
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const runtime = new V2WorkerRuntime(orca)
  activeRuntime = runtime
  await runtime.init()
}

export async function deactivate(): Promise<void> {
  if (!activeRuntime) return
  const rt = activeRuntime
  activeRuntime = null
  await rt.deactivate()
}
