import type { JsonValue, StorageApi } from 'orca/worker'
import { WEAPON_BY_ID } from '../content/weapons'
import { ALLY_BY_ID } from '../v2/content/allies'
import { CLASS_BY_ID } from '../v2/content/classes'
import { CROP_BY_ID } from '../v2/content/farm'
import { RAID_BY_ID } from '../v2/content/raids'
import { SUMMON_BY_ID } from '../v2/content/summons'
import { createV2State } from '../v2/engine/initial'
import { syncCodex } from '../v2/engine/reducer'
import { DEFAULT_RNG_SEED } from '../engine/rng'
import { getMaxStamina } from '../v2/protocol'
import type {
  V2BattleState,
  V2HistoryState,
  V2PlayerState,
  V2RosterState,
  V2State
} from '../v2/protocol'

export const KEY_PLAYER = 'v2:player'
export const KEY_ROSTER = 'v2:roster'
export const KEY_BATTLE = 'v2:battle'
export const KEY_HISTORY = 'v2:history'
export const BACKUP_PREFIX = 'v2:backup:'
export const MAX_BACKUPS = 3
export const SCHEMA_VERSION_V2 = 2
export const MAX_WEAPONS = 300
export const MAX_FOCUS_CHESTS = 999
export const MAX_PRESETS = 6
export const MAX_FARM_PLOTS = 4

export type ShardName = 'player' | 'roster' | 'battle' | 'history'

const SHARD_KEYS: Record<ShardName, string> = {
  player: KEY_PLAYER,
  roster: KEY_ROSTER,
  battle: KEY_BATTLE,
  history: KEY_HISTORY
}

export type SaveIssue = { path: string; zh: string; ops: string }

export type SaveValidationResult =
  | { ok: true; state: V2State }
  | { ok: false; issues: SaveIssue[] }

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isFiniteNonNegative(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

function toJson(v: unknown): JsonValue {
  return JSON.parse(JSON.stringify(v)) as JsonValue
}

async function backupCorruptShard(
  storage: StorageApi,
  shard: ShardName,
  raw: unknown,
  now: number
): Promise<void> {
  const key = `${BACKUP_PREFIX}${shard}:${now}`
  try {
    await storage.set(key, toJson(raw ?? 'null'))
    const listed = await storage.list(BACKUP_PREFIX)
    const keys = listed.map((item) => item.key).sort()
    while (keys.length > MAX_BACKUPS) {
      const oldest = keys.shift()
      if (oldest) await storage.delete(oldest)
    }
  } catch {
    // Best-effort backup; never crash worker startup.
  }
}

function parseShardValue(raw: unknown): Record<string, unknown> | null {
  if (raw === undefined || raw === null) return null
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return isPlainObject(parsed) && parsed.schemaVersion === SCHEMA_VERSION_V2 ? parsed : null
    } catch {
      return null
    }
  }
  return isPlainObject(raw) && raw.schemaVersion === SCHEMA_VERSION_V2 ? raw : null
}

function normalizePlayer(raw: Record<string, unknown>, base: V2PlayerState, now: number): V2PlayerState {
  const settingsRaw = isPlainObject(raw.settings) ? raw.settings : {}
  const medalsRaw = isPlainObject(raw.medals) ? raw.medals : {}
  const potionRaw = isPlainObject(raw.potionPool) ? raw.potionPool : {}
  const farmRaw = Array.isArray(raw.farm) ? raw.farm : base.farm
  const materials: Record<string, number> = {}
  if (isPlainObject(raw.materials)) {
    for (const [k, v] of Object.entries(raw.materials)) {
      if (isFiniteNonNegative(v)) materials[k] = Math.floor(v)
    }
  }
  const classLevels: Record<string, number> = {}
  if (isPlainObject(raw.classLevels)) {
    for (const [k, v] of Object.entries(raw.classLevels)) {
      if (CLASS_BY_ID[k] && isFiniteNonNegative(v)) classLevels[k] = Math.max(1, Math.floor(v))
    }
  }
  if (!Object.keys(classLevels).length) classLevels.novice = 1
  const classXp: Record<string, number> = {}
  if (isPlainObject(raw.classXp)) {
    for (const [k, v] of Object.entries(raw.classXp)) {
      if (CLASS_BY_ID[k] && isFiniteNonNegative(v)) classXp[k] = (classLevels[k] ?? 1) >= 20 ? 0 : Math.floor(v)
    }
  }
  const allyXp: Record<string, number> = {}
  if (isPlainObject(raw.allyXp)) {
    for (const [k, v] of Object.entries(raw.allyXp)) {
      if (ALLY_BY_ID[k] && isFiniteNonNegative(v)) allyXp[k] = Math.floor(v)
    }
  }

  const farm = Array.from({ length: MAX_FARM_PLOTS }, (_, i) => {
    const entry = farmRaw[i]
    if (isPlainObject(entry) && typeof entry.cropId === 'string' && CROP_BY_ID[entry.cropId]) {
      return { cropId: entry.cropId, progressMs: isFiniteNonNegative(entry.progressMs) ? entry.progressMs : 0 }
    }
    return { ...base.farm[i] }
  })

  const rank = isFiniteNonNegative(raw.rank) ? Math.max(1, Math.floor(raw.rank)) : base.rank
  return {
    schemaVersion: 2,
    rank,
    xp: isFiniteNonNegative(raw.xp) ? raw.xp : base.xp,
    classLevels,
    classXp,
    ...(Object.keys(allyXp).length > 0 ? { allyXp } : {}),
    materials,
    gold: isFiniteNonNegative(raw.gold) ? Math.floor(raw.gold) : base.gold,
    stardust: isFiniteNonNegative(raw.stardust) ? Math.floor(raw.stardust) : base.stardust,
    medals: {
      bronze: isFiniteNonNegative(medalsRaw.bronze) ? Math.floor(medalsRaw.bronze) : 0,
      silver: isFiniteNonNegative(medalsRaw.silver) ? Math.floor(medalsRaw.silver) : 0,
      gold: isFiniteNonNegative(medalsRaw.gold) ? Math.floor(medalsRaw.gold) : 0
    },
    focusChests: isFiniteNonNegative(raw.focusChests) ? Math.min(MAX_FOCUS_CHESTS, Math.floor(raw.focusChests)) : 0,
    doubleRateCharge: isFiniteNonNegative(raw.doubleRateCharge) ? Math.floor(raw.doubleRateCharge) : 0,
    doubleRatePullsLeft: isFiniteNonNegative(raw.doubleRatePullsLeft) ? Math.floor(raw.doubleRatePullsLeft) : 0,
    pityPickCount: isFiniteNonNegative(raw.pityPickCount) ? Math.floor(raw.pityPickCount) : 0,
    potionPool: {
      green: isFiniteNonNegative(potionRaw.green) ? Math.floor(potionRaw.green) : base.potionPool.green,
      blue: isFiniteNonNegative(potionRaw.blue) ? Math.floor(potionRaw.blue) : base.potionPool.blue
    },
    farm,
    settings: {
      opsDisguise: typeof settingsRaw.opsDisguise === 'boolean' ? settingsRaw.opsDisguise : base.settings.opsDisguise,
      autoSalvageTier:
        settingsRaw.autoSalvageTier === 'r' || settingsRaw.autoSalvageTier === 'sr'
          ? settingsRaw.autoSalvageTier
          : 'off',
      holdOugi: typeof settingsRaw.holdOugi === 'boolean' ? settingsRaw.holdOugi : base.settings.holdOugi,
      faEnabled: typeof settingsRaw.faEnabled === 'boolean' ? settingsRaw.faEnabled : base.settings.faEnabled,
      battleSpeed:
        settingsRaw.battleSpeed === 0.25 || settingsRaw.battleSpeed === 0.5 || settingsRaw.battleSpeed === 2 || settingsRaw.battleSpeed === 3
          ? settingsRaw.battleSpeed
          : 1
    },
    sleeping: typeof raw.sleeping === 'boolean' ? raw.sleeping : false,
    unlockedStage: isFiniteNonNegative(raw.unlockedStage) ? Math.min(6, Math.floor(raw.unlockedStage)) : 0,
    lastOfflineReport: isPlainObject(raw.lastOfflineReport)
      ? (raw.lastOfflineReport as V2PlayerState['lastOfflineReport'])
      : null,
    lastSavedAt: isFiniteNonNegative(raw.lastSavedAt) ? raw.lastSavedAt : now,
    stamina: normalizeStamina(raw.stamina, rank)
  }
}

function normalizeStamina(raw: unknown, rank: number): NonNullable<V2PlayerState['stamina']> {
  const max = getMaxStamina(rank)
  if (!isPlainObject(raw) || !isFiniteNonNegative(raw.current)) return { current: max, max, regenCarryMs: 0 }
  const carry = isFiniteNonNegative(raw.regenCarryMs) ? Math.min(180_000, Math.floor(raw.regenCarryMs)) : 0
  return { current: Math.min(max + 50, Math.floor(raw.current)), max, regenCarryMs: carry }
}

function normalizeRoster(raw: Record<string, unknown>, base: V2RosterState): V2RosterState {
  const weapons = Array.isArray(raw.weapons)
    ? (raw.weapons as V2RosterState['weapons']).slice(0, MAX_WEAPONS)
    : base.weapons
  const presets = Array.isArray(raw.presets) && raw.presets.length === MAX_PRESETS
    ? (JSON.parse(JSON.stringify(raw.presets)) as V2RosterState['presets'])
    : base.presets
  const activePresetIndex =
    typeof raw.activePresetIndex === 'number' &&
    Number.isInteger(raw.activePresetIndex) &&
    raw.activePresetIndex >= 0 &&
    raw.activePresetIndex < MAX_PRESETS
      ? raw.activePresetIndex
      : 0
  const allies = Array.isArray(raw.allies)
    ? (raw.allies as V2RosterState['allies'])
    : base.allies
  const summons = Array.isArray(raw.summons)
    ? (raw.summons as V2RosterState['summons'])
    : base.summons
  const legendaryProgress: Record<string, number> = {}
  if (isPlainObject(raw.legendaryProgress)) {
    for (const [k, v] of Object.entries(raw.legendaryProgress)) {
      if (isFiniteNonNegative(v)) legendaryProgress[k] = v
    }
  }
  return {
    schemaVersion: 2,
    weapons: weapons.length > 0 ? weapons : base.weapons,
    presets,
    activePresetIndex,
    allies: allies.length >= 3 ? allies : base.allies,
    summons,
    legendaryProgress
  }
}

function normalizeBattle(raw: Record<string, unknown>, base: V2BattleState): V2BattleState {
  const raidClears: Record<string, number> = {}
  if (isPlainObject(raw.raidClears)) {
    for (const [k, v] of Object.entries(raw.raidClears)) {
      if (isFiniteNonNegative(v)) raidClears[k] = Math.floor(v)
    }
  }
  const potionsRaw = isPlainObject(raw.potionsLeft) ? raw.potionsLeft : {}
  const activeRaidId =
    typeof raw.activeRaidId === 'string' && RAID_BY_ID[raw.activeRaidId] ? raw.activeRaidId : null
  return {
    schemaVersion: 2,
    activeRaidId,
    tribulationLayer: isFiniteNonNegative(raw.tribulationLayer) ? Math.floor(raw.tribulationLayer) : 0,
    tribulationBestLayer: isFiniteNonNegative(raw.tribulationBestLayer) ? Math.floor(raw.tribulationBestLayer) : 0,
    raidClears,
    rngSeed: typeof raw.rngSeed === 'number' && Number.isFinite(raw.rngSeed) ? raw.rngSeed >>> 0 : base.rngSeed,
    turn: isFiniteNonNegative(raw.turn) ? Math.floor(raw.turn) : 0,
    turnTimerMs: isFiniteNonNegative(raw.turnTimerMs) ? raw.turnTimerMs : 0,
    respawnMs: isFiniteNonNegative(raw.respawnMs) ? raw.respawnMs : 0,
    faEnabled: typeof raw.faEnabled === 'boolean' ? raw.faEnabled : base.faEnabled,
    holdOugi: typeof raw.holdOugi === 'boolean' ? raw.holdOugi : base.holdOugi,
    guardAllQueued: typeof raw.guardAllQueued === 'boolean' ? raw.guardAllQueued : false,
    potionsLeft: {
      green: isFiniteNonNegative(potionsRaw.green) ? Math.floor(potionsRaw.green) : 0,
      blue: isFiniteNonNegative(potionsRaw.blue) ? Math.floor(potionsRaw.blue) : 0
    },
    boss: isPlainObject(raw.boss) ? (raw.boss as V2BattleState['boss']) : null,
    subParts: Array.isArray(raw.subParts) ? (raw.subParts as V2BattleState['subParts']) : [],
    targetIndex: isFiniteNonNegative(raw.targetIndex) ? Math.floor(raw.targetIndex) : 0,
    units: Array.isArray(raw.units) ? (raw.units as V2BattleState['units']) : [],
    summonCds: Array.isArray(raw.summonCds) && raw.summonCds.length === 6 ? (raw.summonCds as number[]) : Array(6).fill(0),
    pendingOmen: isPlainObject(raw.pendingOmen) ? (raw.pendingOmen as V2BattleState['pendingOmen']) : null,
    triggeredHpMarks: Array.isArray(raw.triggeredHpMarks) ? (raw.triggeredHpMarks as number[]) : [],
    result: raw.result === 'won' || raw.result === 'lost' ? raw.result : null,
    logs: Array.isArray(raw.logs) ? (raw.logs as V2BattleState['logs']).slice(-20) : [],
    lastVictoryLoot: isPlainObject(raw.lastVictoryLoot) ? (raw.lastVictoryLoot as V2BattleState['lastVictoryLoot']) : null
  }
}

function normalizeHistory(raw: Record<string, unknown>, base: V2HistoryState): V2HistoryState {
  const codexRaw = isPlainObject(raw.codex) ? raw.codex : {}
  const strList = (v: unknown) =>
    Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string'))) : []
  const records = Array.isArray(raw.records)
    ? raw.records
        .filter(
          (r): r is { worktree: string; minutes: number; at: number } =>
            isPlainObject(r) &&
            typeof r.worktree === 'string' &&
            isFiniteNonNegative(r.minutes) &&
            isFiniteNonNegative(r.at)
        )
        .slice(-100)
    : base.records
  return {
    schemaVersion: 2,
    records,
    codex: {
      weapons: strList(codexRaw.weapons),
      allies: strList(codexRaw.allies),
      summons: strList(codexRaw.summons),
      bosses: strList(codexRaw.bosses)
    }
  }
}

export async function loadV2Shards(
  storage: StorageApi,
  now: number,
  seed: number = DEFAULT_RNG_SEED
): Promise<{ state: V2State; recovered: ShardName[] }> {
  const defaults = createV2State(now, seed)
  const recovered: ShardName[] = []

  const rawPlayer = await storage.get(KEY_PLAYER)
  const rawRoster = await storage.get(KEY_ROSTER)
  const rawBattle = await storage.get(KEY_BATTLE)
  const rawHistory = await storage.get(KEY_HISTORY)

  const check = async (name: ShardName, raw: unknown): Promise<Record<string, unknown> | null> => {
    if (raw === undefined || raw === null) return null
    const parsed = parseShardValue(raw)
    if (!parsed) {
      recovered.push(name)
      await backupCorruptShard(storage, name, raw, now)
      return null
    }
    return parsed
  }

  const pObj = await check('player', rawPlayer)
  const rObj = await check('roster', rawRoster)
  const bObj = await check('battle', rawBattle)
  const hObj = await check('history', rawHistory)

  const state: V2State = {
    player: pObj ? normalizePlayer(pObj, defaults.player, now) : defaults.player,
    roster: rObj ? normalizeRoster(rObj, defaults.roster) : defaults.roster,
    battle: bObj ? normalizeBattle(bObj, defaults.battle) : defaults.battle,
    history: hObj ? normalizeHistory(hObj, defaults.history) : defaults.history
  }
  syncCodex(state)
  return { state, recovered }
}

export async function saveV2Shards(
  storage: StorageApi,
  state: V2State,
  now: number
): Promise<void> {
  state.player.lastSavedAt = now
  await Promise.all([
    storage.set(SHARD_KEYS.player, toJson(state.player)),
    storage.set(SHARD_KEYS.roster, toJson(state.roster)),
    storage.set(SHARD_KEYS.battle, toJson(state.battle)),
    storage.set(SHARD_KEYS.history, toJson(state.history))
  ])
}

export function parseSaveImportInput(
  input: unknown
): { ok: true; value: Record<string, unknown> } | { ok: false; zh: string; ops: string } {
  let obj: unknown = input
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input)
    } catch {
      return { ok: false, zh: 'JSON 格式错误', ops: 'Invalid JSON syntax' }
    }
  } else if (isPlainObject(input) && typeof input.raw === 'string') {
    try {
      obj = JSON.parse(input.raw)
    } catch {
      return { ok: false, zh: 'JSON 格式错误', ops: 'Invalid JSON syntax' }
    }
  }
  if (!isPlainObject(obj)) {
    return { ok: false, zh: '存档根节点必须为对象', ops: 'Save root must be an object' }
  }
  if (isPlainObject(obj.state)) obj = obj.state
  return { ok: true, value: obj as Record<string, unknown> }
}

export function validateV2Save(raw: Record<string, unknown>, now: number): SaveValidationResult {
  const issues: SaveIssue[] = []
  const push = (path: string, zh: string, ops: string) => issues.push({ path, zh, ops })

  if (raw.schemaVersion !== undefined && raw.schemaVersion !== SCHEMA_VERSION_V2) {
    push('schemaVersion', '仅支持 v2 存档（schemaVersion: 2）', 'Only schemaVersion 2 is supported')
  }

  for (const shard of ['player', 'roster', 'battle', 'history'] as const) {
    const s = raw[shard]
    if (!isPlainObject(s)) {
      push(shard, `缺少分片 ${shard}`, `Missing shard ${shard}`)
    } else if (s.schemaVersion !== SCHEMA_VERSION_V2) {
      push(`${shard}.schemaVersion`, '分片版本必须为 2', 'Shard schemaVersion must be 2')
    }
  }
  if (issues.length > 0) return { ok: false, issues }

  const p = raw.player as Record<string, unknown>
  const r = raw.roster as Record<string, unknown>
  const b = raw.battle as Record<string, unknown>
  const h = raw.history as Record<string, unknown>

  const checkNum = (path: string, v: unknown, max?: number) => {
    if (!isFiniteNonNegative(v)) {
      push(path, '必须为非负有限数值', 'Must be a finite non-negative number')
    } else if (max !== undefined && v > max) {
      push(path, `超过上限 ${max}`, `Exceeds cap ${max}`)
    }
  }

  checkNum('player.rank', p.rank)
  checkNum('player.xp', p.xp)
  checkNum('player.gold', p.gold)
  checkNum('player.stardust', p.stardust)
  checkNum('player.focusChests', p.focusChests, MAX_FOCUS_CHESTS)
  checkNum('player.doubleRateCharge', p.doubleRateCharge)
  checkNum('player.doubleRatePullsLeft', p.doubleRatePullsLeft)
  checkNum('player.pityPickCount', p.pityPickCount)
  checkNum('player.unlockedStage', p.unlockedStage, 6)
  checkNum('player.lastSavedAt', p.lastSavedAt)
  if (p.stamina !== undefined) {
    if (isPlainObject(p.stamina)) {
      checkNum('player.stamina.current', p.stamina.current)
      checkNum('player.stamina.max', p.stamina.max)
    } else {
      push('player.stamina', '体力字段必须为对象', 'stamina must be an object')
    }
  }

  if (isPlainObject(p.materials)) {
    for (const [k, v] of Object.entries(p.materials)) {
      checkNum(`player.materials.${k}`, v)
    }
  } else {
    push('player.materials', '材料字段必须为对象', 'materials must be an object')
  }

  if (isPlainObject(p.medals)) {
    checkNum('player.medals.bronze', p.medals.bronze)
    checkNum('player.medals.silver', p.medals.silver)
    checkNum('player.medals.gold', p.medals.gold)
  } else {
    push('player.medals', '徽章字段必须为对象', 'medals must be an object')
  }

  if (isPlainObject(p.potionPool)) {
    checkNum('player.potionPool.green', p.potionPool.green)
    checkNum('player.potionPool.blue', p.potionPool.blue)
  } else {
    push('player.potionPool', '药水池必须为对象', 'potionPool must be an object')
  }

  if (isPlainObject(p.classLevels)) {
    for (const [k, v] of Object.entries(p.classLevels)) {
      if (!CLASS_BY_ID[k]) push(`player.classLevels.${k}`, '未知职业', 'Unknown class ID')
      checkNum(`player.classLevels.${k}`, v)
    }
  } else {
    push('player.classLevels', '职业等级必须为对象', 'classLevels must be an object')
  }

  if (p.classXp !== undefined) {
    if (isPlainObject(p.classXp)) {
      for (const [k, v] of Object.entries(p.classXp)) {
        if (!CLASS_BY_ID[k]) push(`player.classXp.${k}`, '未知职业', 'Unknown class ID')
        checkNum(`player.classXp.${k}`, v)
      }
    } else {
      push('player.classXp', '职业经验必须为对象', 'classXp must be an object')
    }
  }

  if (p.allyXp !== undefined) {
    if (isPlainObject(p.allyXp)) {
      for (const [k, v] of Object.entries(p.allyXp)) {
        if (!ALLY_BY_ID[k]) push(`player.allyXp.${k}`, '未知队友', 'Unknown ally ID')
        checkNum(`player.allyXp.${k}`, v)
      }
    } else {
      push('player.allyXp', '队友经验必须为对象', 'allyXp must be an object')
    }
  }

  if (!Array.isArray(p.farm) || p.farm.length > MAX_FARM_PLOTS) {
    push('player.farm', `地块数量不能超过 ${MAX_FARM_PLOTS}`, `Farm plots cannot exceed ${MAX_FARM_PLOTS}`)
  } else {
    p.farm.forEach((plot, i) => {
      if (!isPlainObject(plot) || typeof plot.cropId !== 'string' || !CROP_BY_ID[plot.cropId]) {
        push(`player.farm[${i}].cropId`, '未知作物', 'Unknown crop ID')
      } else {
        checkNum(`player.farm[${i}].progressMs`, plot.progressMs)
      }
    })
  }

  if (!Array.isArray(r.weapons) || r.weapons.length === 0 || r.weapons.length > MAX_WEAPONS) {
    push('roster.weapons', `武器数量须在 1 到 ${MAX_WEAPONS} 之间`, `Weapons count must be 1..${MAX_WEAPONS}`)
  } else {
    const seenUids = new Set<string>()
    r.weapons.forEach((w, i) => {
      if (!Array.isArray(w) || w.length < 8) {
        push(`roster.weapons[${i}]`, '武器实例格式无效', 'Invalid weapon tuple')
        return
      }
      const [uid, defId, star, skillLv, , awakeLv] = w
      if (typeof uid !== 'string' || !uid || seenUids.has(uid)) {
        push(`roster.weapons[${i}][0]`, '武器 UID 重复或为空', 'Duplicate or empty weapon UID')
      } else {
        seenUids.add(uid)
      }
      if (typeof defId !== 'string' || !WEAPON_BY_ID[defId]) {
        push(`roster.weapons[${i}][1]`, '未知武器定义', 'Unknown weapon defId')
      }
      if (!Number.isInteger(star) || star < 0 || star > 5) {
        push(`roster.weapons[${i}][2]`, '星级须在 0..5', 'Star must be 0..5')
      }
      if (!Number.isInteger(skillLv) || skillLv < 1 || skillLv > 20) {
        push(`roster.weapons[${i}][3]`, '技级须在 1..20', 'Skill level must be 1..20')
      }
      if (!Number.isInteger(awakeLv) || awakeLv < 0 || awakeLv > 10) {
        push(`roster.weapons[${i}][5]`, '觉醒等级须在 0..10', 'Awakening level must be 0..10')
      }
    })
  }

  if (!Array.isArray(r.allies) || r.allies.length < 3) {
    push('roster.allies', '至少需要 3 名队友', 'At least 3 allies are required')
  } else {
    r.allies.forEach((a, i) => {
      if (!Array.isArray(a) || typeof a[0] !== 'string' || !ALLY_BY_ID[a[0]]) {
        push(`roster.allies[${i}]`, '未知队友 ID', 'Unknown ally ID')
      }
    })
  }

  if (!Array.isArray(r.summons)) {
    push('roster.summons', '召唤列表必须为数组', 'summons must be an array')
  } else {
    r.summons.forEach((s, i) => {
      if (!Array.isArray(s) || typeof s[0] !== 'string' || !SUMMON_BY_ID[s[0]]) {
        push(`roster.summons[${i}]`, '未知召唤 ID', 'Unknown summon ID')
      }
    })
  }

  if (!Array.isArray(r.presets) || r.presets.length !== MAX_PRESETS) {
    push('roster.presets', `预设数量必须为 ${MAX_PRESETS}`, `Presets length must be ${MAX_PRESETS}`)
  }

  if (b.activeRaidId !== null && (typeof b.activeRaidId !== 'string' || !RAID_BY_ID[b.activeRaidId])) {
    push('battle.activeRaidId', '未知副本 ID', 'Unknown raid ID')
  }
  checkNum('battle.rngSeed', b.rngSeed)
  checkNum('battle.turn', b.turn)

  if (!isPlainObject(h.codex)) {
    push('history.codex', '图鉴字段必须为对象', 'codex must be an object')
  }
  if (!Array.isArray(h.records)) {
    push('history.records', '记录必须为数组', 'records must be an array')
  }

  if (issues.length > 0) return { ok: false, issues }

  const defaults = createV2State(now, DEFAULT_RNG_SEED)
  const state: V2State = {
    player: normalizePlayer(p, defaults.player, now),
    roster: normalizeRoster(r, defaults.roster),
    battle: normalizeBattle(b, defaults.battle),
    history: normalizeHistory(h, defaults.history)
  }
  syncCodex(state)
  return { ok: true, state }
}

export class V2PersistenceManager {
  private dirty = false
  private lastFlushAt = 0
  private readonly flushIntervalMs = 15000

  constructor(private readonly storage: StorageApi) {}

  markDirty(): void {
    this.dirty = true
  }

  async flushIfDue(state: V2State, now: number): Promise<boolean> {
    if (!this.dirty && now - this.lastFlushAt < this.flushIntervalMs) return false
    if (!this.dirty) return false
    await this.flushNow(state, now)
    return true
  }

  async flushNow(state: V2State, now: number): Promise<void> {
    this.dirty = false
    this.lastFlushAt = now
    await saveV2Shards(this.storage, state, now)
  }
}
