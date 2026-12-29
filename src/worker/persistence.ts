import type { JsonValue, StorageApi } from 'orca/worker'
import { AREA_BY_ID, MONSTERS } from '../content/combat'
import { CROP_BY_ID, FARM_PLOT_COUNT } from '../content/crops'
import { MAX_GUARDIAN_TIER, GUARDIAN_IDS } from '../content/guardians'
import { AUX_VARIANTS } from '../content/grid'
import { ITEMS, getItemDef } from '../content/items'
import { clampNurtureStage, MAX_NURTURE_STAGE, NURTURE_ELEMENTS } from '../content/nurture'
import { ALL_RECIPES } from '../content/skills'
import { TECHNIQUE_BY_ID } from '../content/techniques'
import {
  ARMORY_CAPACITY,
  ARMORY_SCHEMA_VERSION,
  createInitialArmoryState,
  GRID_SLOT_COUNT,
  MAX_PRESET_COUNT,
  migrateLegacyGearIntoArmory,
  sanitizeArmoryIndex
} from '../engine/armory'
import { ASCENSION_PATH_LIST } from '../engine/ascension'
import { normalizeCodex } from '../engine/codex'
import { normalizeFarmPlots } from '../engine/farm'
import { normalizeGuardians } from '../engine/guardians'
import {
  MAX_SKILL_LEVEL,
  MAX_STAR,
  getInitialSkillLevel
} from '../engine/grid'
import {
  KIN_PATH_LIST,
  KIN_ROLE_LIST,
  MAX_KIN_MEMBERS,
  normalizeKinList
} from '../engine/kin'
import {
  createInitialCombatState,
  createInitialHistoryState,
  createInitialPlayerState,
  SCHEMA_VERSION
} from '../engine/reducer'
import { DEFAULT_RNG_SEED } from '../engine/rng'
import { MAX_HISTORY_RECORDS } from '../engine/work-aura'
import type {
  ArmoryItem,
  ArmoryState,
  AscensionPath,
  CombatState,
  ElementType,
  HistoryState,
  KinPath,
  KinRole,
  LoadoutPreset,
  PlayerState,
  QualityTier
} from '../protocol'

export const KEY_PLAYER = 'player:v1'
export const KEY_COMBAT = 'combat:v1'
export const KEY_HISTORY = 'history:v1'
export const KEY_ARMORY = 'armory:v1'
export const CORRUPT_BACKUP_PREFIX = 'backup:corrupt:'
export const MAX_CORRUPT_BACKUPS = 3
export const SAVE_DEBOUNCE_MS = 2000
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [SCHEMA_VERSION]

function finiteNonNegative(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

type SkillState = { xp: number; poolXp: number }

function migrateSkillState(raw: unknown, fallback: SkillState): SkillState {
  if (!isPlainObject(raw)) return { ...fallback }
  return {
    xp: finiteNonNegative(raw.xp, fallback.xp),
    poolXp: finiteNonNegative(raw.poolXp, fallback.poolXp)
  }
}

function migrateTechniques(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string' || !TECHNIQUE_BY_ID[entry] || seen.has(entry)) continue
    seen.add(entry)
    result.push(entry)
    if (result.length >= 4) break
  }
  return result
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function migratePlayer(raw: Record<string, unknown>, now: number): PlayerState {
  const base = createInitialPlayerState(now)
  const settingsRaw = isPlainObject(raw.settings) ? raw.settings : {}
  const skillsRaw = isPlainObject(raw.skills) ? raw.skills : {}
  const combatSkillsRaw = isPlainObject(raw.combatSkills) ? raw.combatSkills : {}
  const equipRaw = isPlainObject(raw.equipment) ? raw.equipment : {}

  return {
    ...base,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    sleeping: typeof raw.sleeping === 'boolean' ? raw.sleeping : base.sleeping,
    settings: {
      ...base.settings,
      ...settingsRaw,
      opsDisguise: typeof settingsRaw.opsDisguise === 'boolean' ? settingsRaw.opsDisguise : base.settings.opsDisguise,
      uiMode: settingsRaw.uiMode === 'leisure' ? 'leisure' : 'work',
      waitForChain:
        typeof settingsRaw.waitForChain === 'boolean'
          ? settingsRaw.waitForChain
          : base.settings.waitForChain,
      autoSalvageTier:
        settingsRaw.autoSalvageTier === 'common' || settingsRaw.autoSalvageTier === 'spirit'
          ? settingsRaw.autoSalvageTier
          : 'off'
    },
    skills: {
      mining: migrateSkillState(skillsRaw.mining, base.skills.mining),
      smithing: migrateSkillState(skillsRaw.smithing, base.skills.smithing),
      alchemy: migrateSkillState(skillsRaw.alchemy, base.skills.alchemy),
      farming: migrateSkillState(skillsRaw.farming, base.skills.farming),
      woodcutting: migrateSkillState(skillsRaw.woodcutting, base.skills.woodcutting),
      fishing: migrateSkillState(skillsRaw.fishing, base.skills.fishing)
    },
    combatSkills: {
      attack: isPlainObject(combatSkillsRaw.attack)
        ? { xp: finiteNonNegative(combatSkillsRaw.attack.xp, base.combatSkills.attack.xp) }
        : base.combatSkills.attack,
      strength: isPlainObject(combatSkillsRaw.strength)
        ? { xp: finiteNonNegative(combatSkillsRaw.strength.xp, base.combatSkills.strength.xp) }
        : base.combatSkills.strength,
      defense: isPlainObject(combatSkillsRaw.defense)
        ? { xp: finiteNonNegative(combatSkillsRaw.defense.xp, base.combatSkills.defense.xp) }
        : base.combatSkills.defense,
      hitpoints: isPlainObject(combatSkillsRaw.hitpoints)
        ? { xp: finiteNonNegative(combatSkillsRaw.hitpoints.xp, base.combatSkills.hitpoints.xp) }
        : base.combatSkills.hitpoints
    },
    equipment: {
      weapon: typeof equipRaw.weapon === 'string' ? equipRaw.weapon : null,
      armor: typeof equipRaw.armor === 'string' ? equipRaw.armor : null,
      shield: typeof equipRaw.shield === 'string' ? equipRaw.shield : null,
      accessory: typeof equipRaw.accessory === 'string' ? equipRaw.accessory : null,
      helmet: typeof equipRaw.helmet === 'string' ? equipRaw.helmet : null,
      boots: typeof equipRaw.boots === 'string' ? equipRaw.boots : null
    },
    inventory: isPlainObject(raw.inventory) ? (raw.inventory as Record<string, number>) : base.inventory,
    mastery: isPlainObject(raw.mastery) ? (raw.mastery as Record<string, number>) : {},
    farm: Array.isArray(raw.farm) ? normalizeFarmPlots(raw.farm) : base.farm,
    farmGolemUnlocked:
      typeof raw.farmGolemUnlocked === 'boolean' ? raw.farmGolemUnlocked : base.farmGolemUnlocked,
    farmGolemEnabled:
      typeof raw.farmGolemEnabled === 'boolean' ? raw.farmGolemEnabled : base.farmGolemEnabled,
    rocks: isPlainObject(raw.rocks) ? (raw.rocks as PlayerState['rocks']) : {},
    daoHeart: finiteNonNegative(raw.daoHeart, base.daoHeart),
    spiritPower: finiteNonNegative(raw.spiritPower, base.spiritPower),
    tribulationBestLayer: finiteNonNegative(raw.tribulationBestLayer, base.tribulationBestLayer),
    tribulationLayer: Math.max(
      1,
      Math.floor(finiteNonNegative(raw.tribulationLayer, base.tribulationLayer))
    ),
    ascensionCount: Math.floor(finiteNonNegative(raw.ascensionCount, base.ascensionCount)),
    ascensionPath:
      typeof raw.ascensionPath === 'string' &&
      ASCENSION_PATH_LIST.includes(raw.ascensionPath as AscensionPath)
        ? (raw.ascensionPath as AscensionPath)
        : null,
    codex: normalizeCodex(raw.codex),
    techniques: migrateTechniques(raw.techniques),
    lastSavedAt: finiteNonNegative(raw.lastSavedAt, now)
  } as PlayerState
}

export function migrateCombat(raw: Record<string, unknown>): CombatState {
  const base = createInitialCombatState()
  const disciples = Array.isArray(raw.disciples)
    ? raw.disciples
        .filter((d): d is Record<string, unknown> => isPlainObject(d))
        .map((d): CombatState['disciples'][number] => ({
          id: String(d.id ?? ''),
          path: KIN_PATH_LIST.includes(d.path as KinPath) ? (d.path as KinPath) : 'atk',
          attackMs: finiteNonNegative(d.attackMs, 0),
          burst: Math.min(100, finiteNonNegative(d.burst, 0)),
          waitMs: finiteNonNegative(d.waitMs, 0)
        }))
        .filter((d) => d.id.length > 0)
        .slice(0, 3)
    : base.disciples
  const affixes = Array.isArray(raw.tribulationAffixes)
    ? raw.tribulationAffixes.filter((a): a is string => typeof a === 'string')
    : []
  return {
    ...base,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    rngSeed: typeof raw.rngSeed === 'number' && Number.isFinite(raw.rngSeed) ? raw.rngSeed >>> 0 : DEFAULT_RNG_SEED,
    pendingChests: Array.isArray(raw.pendingChests) ? (raw.pendingChests as CombatState['pendingChests']) : [],
    combatClockMs: finiteNonNegative(raw.combatClockMs, base.combatClockMs),
    playerBurst: Math.min(100, finiteNonNegative(raw.playerBurst, base.playerBurst)),
    playerBurstWaitMs: finiteNonNegative(raw.playerBurstWaitMs, base.playerBurstWaitMs),
    disciples,
    chainCount: Math.floor(finiteNonNegative(raw.chainCount, base.chainCount)),
    chainExpireMs: finiteNonNegative(raw.chainExpireMs, base.chainExpireMs),
    chainDamageSum: finiteNonNegative(raw.chainDamageSum, base.chainDamageSum),
    guardianCharge: Math.floor(finiteNonNegative(raw.guardianCharge, base.guardianCharge)),
    guardianSummons: Math.floor(finiteNonNegative(raw.guardianSummons, base.guardianSummons)),
    shieldHp: finiteNonNegative(raw.shieldHp, base.shieldHp),
    playerChillMs: finiteNonNegative(raw.playerChillMs, base.playerChillMs),
    bossBurnMs: finiteNonNegative(raw.bossBurnMs, base.bossBurnMs),
    bossBurnDps: finiteNonNegative(raw.bossBurnDps, base.bossBurnDps),
    tribulationLayer: Math.max(
      1,
      Math.floor(finiteNonNegative(raw.tribulationLayer, base.tribulationLayer))
    ),
    tribulationAffixes: affixes
  } as CombatState
}

export function migrateHistory(raw: Record<string, unknown>): HistoryState {
  const records = Array.isArray(raw.records) ? (raw.records as HistoryState['records']) : []
  return {
    schemaVersion: SCHEMA_VERSION,
    records: records.slice(0, MAX_HISTORY_RECORDS)
  }
}

export type ArmoryCompactItem =
  | [string, string, QualityTier, number, number, number, string | null]
  | [string, string, QualityTier, number, number, number, string | null, number, ElementType | null]
export type ArmoryCompactKin = [string, string, string, number, number, KinPath, KinRole, number]

export type ArmoryShard = {
  schemaVersion: number
  items: ArmoryCompactItem[]
  presets: LoadoutPreset[]
  activePresetIndex: 0 | 1 | 2
  goldPityCount: number
  guardians: Record<string, [number, number]>
  kin: ArmoryCompactKin[]
}

const QUALITY_SET: QualityTier[] = ['common', 'spirit', 'treasure', 'immortal']

export function encodeArmory(armory: ArmoryState): ArmoryShard {
  return {
    schemaVersion: ARMORY_SCHEMA_VERSION,
    items: armory.items.map((it): ArmoryCompactItem => {
      const stage = clampNurtureStage(it.nurtureStage)
      const elem = it.nurtureElement ?? null
      if (stage > 0 || elem !== null) {
        return [it.uid, it.defId, it.quality, it.star, it.skillLv, it.skillXp, it.variantId, stage, elem]
      }
      return [it.uid, it.defId, it.quality, it.star, it.skillLv, it.skillXp, it.variantId]
    }),
    presets: armory.presets.map((p) => ({
      name: p.name,
      coreWeaponUid: p.coreWeaponUid,
      gridUids: p.gridUids.slice(0, GRID_SLOT_COUNT),
      guardianId: p.guardianId,
      assistKinId: p.assistKinId,
      discipleIds: Array.isArray(p.discipleIds) ? p.discipleIds.slice() : []
    })),
    activePresetIndex: armory.activePresetIndex,
    goldPityCount: Math.max(0, Math.floor(armory.goldPityCount || 0)),
    guardians: Object.fromEntries(
      GUARDIAN_IDS.map((id) => {
        const g = armory.guardians?.[id]
        return [id, [g?.unlocked ? 1 : 0, Math.max(1, Math.min(MAX_GUARDIAN_TIER, Math.floor(g?.tier || 1)))]]
      })
    ),
    kin: (armory.kin ?? []).map(
      (k): ArmoryCompactKin => [
        k.id,
        k.name,
        k.opsName,
        k.focusMinutes,
        k.chestsEarned,
        k.path,
        k.role,
        k.auraStrength
      ]
    )
  }
}

function decodeArmoryItem(raw: unknown): ArmoryItem | null {
  let uid = ''
  let defId = ''
  let qualityRaw: unknown = 'common'
  let starRaw: unknown = 0
  let skillLvRaw: unknown = 1
  let skillXpRaw: unknown = 0
  let variantRaw: unknown = null
  let nurtureStageRaw: unknown = 0
  let nurtureElementRaw: unknown = null

  if (Array.isArray(raw)) {
    if (raw.length < 2) return null
    uid = String(raw[0] ?? '')
    defId = String(raw[1] ?? '')
    qualityRaw = raw[2] ?? 'common'
    starRaw = raw[3] ?? 0
    skillLvRaw = raw[4] ?? 1
    skillXpRaw = raw[5] ?? 0
    variantRaw = raw[6] ?? null
    nurtureStageRaw = raw[7] ?? 0
    nurtureElementRaw = raw[8] ?? null
  } else if (isPlainObject(raw)) {
    uid = String(raw.uid ?? '')
    defId = String(raw.defId ?? '')
    qualityRaw = raw.quality ?? 'common'
    starRaw = raw.star ?? 0
    skillLvRaw = raw.skillLv ?? 1
    skillXpRaw = raw.skillXp ?? 0
    variantRaw = raw.variantId ?? null
    nurtureStageRaw = raw.nurtureStage ?? 0
    nurtureElementRaw = raw.nurtureElement ?? null
  } else {
    return null
  }
  if (!uid || !defId) return null
  const quality = QUALITY_SET.includes(qualityRaw as QualityTier) ? (qualityRaw as QualityTier) : 'common'
  const star = Math.max(0, Math.min(MAX_STAR, Math.floor(Number(starRaw) || 0)))
  const skillLv = Math.max(
    1,
    Math.min(MAX_SKILL_LEVEL, Math.floor(Number(skillLvRaw) || getInitialSkillLevel(quality)))
  )
  const skillXp = Math.max(0, Math.floor(Number(skillXpRaw) || 0))
  const variantId = typeof variantRaw === 'string' && variantRaw.length > 0 ? variantRaw : null
  const nurtureStage = clampNurtureStage(nurtureStageRaw)
  const nurtureElement =
    typeof nurtureElementRaw === 'string' &&
    NURTURE_ELEMENTS.includes(nurtureElementRaw as ElementType)
      ? (nurtureElementRaw as ElementType)
      : null
  const item: ArmoryItem = { uid, defId, quality, star, skillLv, skillXp, variantId }
  if (nurtureStage > 0) item.nurtureStage = nurtureStage
  if (nurtureElement !== null) item.nurtureElement = nurtureElement
  return item
}

function decodePreset(raw: unknown, fallback: LoadoutPreset): LoadoutPreset {
  if (!isPlainObject(raw)) return fallback
  const gridRaw = Array.isArray(raw.gridUids) ? raw.gridUids : []
  const gridUids = Array.from({ length: GRID_SLOT_COUNT }, (_, i) =>
    typeof gridRaw[i] === 'string' ? (gridRaw[i] as string) : null
  )
  return {
    name: typeof raw.name === 'string' && raw.name.length > 0 ? raw.name : fallback.name,
    coreWeaponUid: typeof raw.coreWeaponUid === 'string' ? raw.coreWeaponUid : null,
    gridUids,
    guardianId: typeof raw.guardianId === 'string' ? raw.guardianId : null,
    assistKinId: typeof raw.assistKinId === 'string' ? raw.assistKinId : null,
    discipleIds: Array.isArray(raw.discipleIds)
      ? raw.discipleIds.filter((v): v is string => typeof v === 'string')
      : []
  }
}

export function decodeArmory(raw: Record<string, unknown>): ArmoryState {
  const base = createInitialArmoryState()
  const itemsRaw = Array.isArray(raw.items) ? raw.items : []
  const items = itemsRaw
    .map((entry) => decodeArmoryItem(entry))
    .filter((it): it is ArmoryItem => it !== null)
    .slice(0, ARMORY_CAPACITY)
  const presetsRaw = Array.isArray(raw.presets) ? raw.presets : []
  const presets = Array.from({ length: MAX_PRESET_COUNT }, (_, i) =>
    decodePreset(presetsRaw[i], base.presets[i])
  )
  const activeRaw = Number(raw.activePresetIndex)
  const activePresetIndex = (activeRaw === 1 || activeRaw === 2 ? activeRaw : 0) as 0 | 1 | 2
  const armory: ArmoryState = {
    schemaVersion: ARMORY_SCHEMA_VERSION,
    items,
    presets,
    activePresetIndex,
    goldPityCount: Math.max(0, Math.floor(Number(raw.goldPityCount) || 0)),
    guardians: normalizeGuardians(raw.guardians),
    kin: normalizeKinList(raw.kin)
  }
  sanitizeArmoryIndex(armory)
  return armory
}

export type SaveImportIssue = {
  path: string
  zh: string
  en: string
}

export type SaveImportPayload = {
  player: Record<string, unknown>
  combat: Record<string, unknown>
  history: Record<string, unknown>
  armory?: Record<string, unknown>
}

export type SaveImportValidation =
  | { ok: true; payload: SaveImportPayload }
  | { ok: false; issues: SaveImportIssue[] }

const SKILL_KEYS = ['mining', 'smithing', 'alchemy', 'farming', 'woodcutting', 'fishing'] as const
const ACTIVE_SKILL_KEYS = ['mining', 'smithing', 'alchemy', 'woodcutting', 'fishing'] as const
const COMBAT_SKILL_KEYS = ['attack', 'strength', 'defense', 'hitpoints'] as const
const COMBAT_STYLES = ['attack', 'strength', 'defense'] as const
const EQUIP_SLOTS = ['weapon', 'armor', 'shield', 'accessory', 'helmet', 'boots'] as const
const QUALITY_KEYS = ['common', 'spirit', 'treasure', 'immortal'] as const
const MAX_IMPORT_PENDING_CHESTS = 100
const MAX_IMPORT_CODEX_GEAR = 300
const MAX_IMPORT_CODEX_CROPS = 100
const MAX_IMPORT_CODEX_MONSTERS = 300

function pushIssue(
  issues: SaveImportIssue[],
  path: string,
  zh: string,
  en: string
): void {
  issues.push({ path, zh, en })
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return typeof value === 'number' && SUPPORTED_SCHEMA_VERSIONS.includes(value)
}

function checkFiniteNonNegative(
  issues: SaveImportIssue[],
  path: string,
  value: unknown,
  required: boolean = true
): boolean {
  if (value === undefined && !required) return true
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    pushIssue(issues, path, '必须为有限的非负数', 'must be a finite non-negative number')
    return false
  }
  return true
}

function checkBoolean(
  issues: SaveImportIssue[],
  path: string,
  value: unknown,
  required: boolean = true
): boolean {
  if (value === undefined && !required) return true
  if (typeof value !== 'boolean') {
    pushIssue(issues, path, '必须为布尔值', 'must be a boolean')
    return false
  }
  return true
}

function checkPlainObject(
  issues: SaveImportIssue[],
  path: string,
  value: unknown,
  required: boolean = true
): value is Record<string, unknown> {
  if (value === undefined && !required) return false
  if (!isPlainObject(value)) {
    pushIssue(issues, path, '必须为对象', 'must be an object')
    return false
  }
  return true
}

function isKnownItemKey(key: string): boolean {
  return getItemDef(key) !== null
}

function validatePlayerShard(
  issues: SaveImportIssue[],
  raw: Record<string, unknown>
): void {
  if (!isSupportedSchemaVersion(raw.schemaVersion)) {
    pushIssue(
      issues,
      'player.schemaVersion',
      `不受支持的存档版本（支持：${SUPPORTED_SCHEMA_VERSIONS.join(', ')}）`,
      `unsupported save schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')})`
    )
  }

  checkBoolean(issues, 'player.sleeping', raw.sleeping)

  if (checkPlainObject(issues, 'player.skills', raw.skills)) {
    for (const key of Object.keys(raw.skills)) {
      if (!(SKILL_KEYS as readonly string[]).includes(key)) {
        pushIssue(issues, `player.skills.${key}`, '未知技能', 'unknown skill')
      }
    }
    for (const key of SKILL_KEYS) {
      const skill = raw.skills[key]
      if (skill === undefined) continue
      if (!checkPlainObject(issues, `player.skills.${key}`, skill)) continue
      checkFiniteNonNegative(issues, `player.skills.${key}.xp`, skill.xp)
      checkFiniteNonNegative(issues, `player.skills.${key}.poolXp`, skill.poolXp)
    }
  }

  if (checkPlainObject(issues, 'player.combatSkills', raw.combatSkills)) {
    for (const key of Object.keys(raw.combatSkills)) {
      if (!(COMBAT_SKILL_KEYS as readonly string[]).includes(key)) {
        pushIssue(issues, `player.combatSkills.${key}`, '未知战斗属性', 'unknown combat skill')
      }
    }
    for (const key of COMBAT_SKILL_KEYS) {
      const skill = raw.combatSkills[key]
      if (skill === undefined) continue
      if (!checkPlainObject(issues, `player.combatSkills.${key}`, skill)) continue
      checkFiniteNonNegative(issues, `player.combatSkills.${key}.xp`, skill.xp)
    }
  }

  if (checkPlainObject(issues, 'player.inventory', raw.inventory)) {
    for (const [key, qty] of Object.entries(raw.inventory)) {
      if (!isKnownItemKey(key)) {
        pushIssue(issues, `player.inventory.${key}`, '未知物品引用', 'unknown item reference')
      }
      checkFiniteNonNegative(issues, `player.inventory.${key}`, qty)
    }
  }

  if (checkPlainObject(issues, 'player.mastery', raw.mastery)) {
    for (const [key, xp] of Object.entries(raw.mastery)) {
      if (!ALL_RECIPES[key] && !CROP_BY_ID[key]) {
        pushIssue(issues, `player.mastery.${key}`, '未知配方或作物引用', 'unknown recipe/crop reference')
      }
      checkFiniteNonNegative(issues, `player.mastery.${key}`, xp)
    }
  }

  if (checkPlainObject(issues, 'player.equipment', raw.equipment)) {
    for (const key of Object.keys(raw.equipment)) {
      if (!(EQUIP_SLOTS as readonly string[]).includes(key)) {
        pushIssue(issues, `player.equipment.${key}`, '未知装备槽位', 'unknown equipment slot')
      }
    }
    for (const slot of EQUIP_SLOTS) {
      const itemId = raw.equipment[slot]
      if (itemId === undefined || itemId === null) continue
      if (typeof itemId !== 'string') {
        pushIssue(issues, `player.equipment.${slot}`, '必须为字符串或 null', 'must be a string or null')
        continue
      }
      const def = getItemDef(itemId)
      if (!def || def.category !== 'gear' || def.slot !== slot) {
        pushIssue(
          issues,
          `player.equipment.${slot}`,
          '装备引用非法或槽位不匹配',
          'invalid gear reference or slot mismatch'
        )
      }
    }
  }

  if (!Array.isArray(raw.farm)) {
    pushIssue(issues, 'player.farm', '必须为数组', 'must be an array')
  } else if (raw.farm.length > FARM_PLOT_COUNT) {
    pushIssue(
      issues,
      'player.farm',
      `农田数量不得超过 ${FARM_PLOT_COUNT}`,
      `farm plot count must not exceed ${FARM_PLOT_COUNT}`
    )
  } else {
    raw.farm.forEach((entry, index) => {
      const path = `player.farm[${index}]`
      if (!checkPlainObject(issues, path, entry)) return
      if (entry.cropId !== null && (typeof entry.cropId !== 'string' || !CROP_BY_ID[entry.cropId])) {
        pushIssue(issues, `${path}.cropId`, '未知作物引用', 'unknown crop reference')
      }
      if (
        entry.lastCropId !== null &&
        entry.lastCropId !== undefined &&
        (typeof entry.lastCropId !== 'string' || !CROP_BY_ID[entry.lastCropId])
      ) {
        pushIssue(issues, `${path}.lastCropId`, '未知作物引用', 'unknown crop reference')
      }
      checkFiniteNonNegative(issues, `${path}.progress`, entry.progress)
      checkFiniteNonNegative(issues, `${path}.target`, entry.target)
      checkBoolean(issues, `${path}.ready`, entry.ready)
    })
  }

  if (checkPlainObject(issues, 'player.rocks', raw.rocks)) {
    for (const [key, rock] of Object.entries(raw.rocks)) {
      if (ALL_RECIPES[key]?.skill !== 'mining') {
        pushIssue(issues, `player.rocks.${key}`, '未知矿点引用', 'unknown mining node reference')
      }
      if (!checkPlainObject(issues, `player.rocks.${key}`, rock)) continue
      checkFiniteNonNegative(issues, `player.rocks.${key}.hp`, rock.hp)
      checkFiniteNonNegative(issues, `player.rocks.${key}.maxHp`, rock.maxHp)
      checkFiniteNonNegative(issues, `player.rocks.${key}.respawnMs`, rock.respawnMs)
    }
  }

  if (checkPlainObject(issues, 'player.action', raw.action)) {
    const action = raw.action
    if (action.kind === 'idle') {
      // valid
    } else if (action.kind === 'skill') {
      if (
        typeof action.skill !== 'string' ||
        !(ACTIVE_SKILL_KEYS as readonly string[]).includes(action.skill)
      ) {
        pushIssue(issues, 'player.action.skill', '未知生活技能引用', 'unknown living skill reference')
      }
      if (typeof action.recipeId !== 'string' || !ALL_RECIPES[action.recipeId]) {
        pushIssue(issues, 'player.action.recipeId', '未知配方引用', 'unknown recipe reference')
      } else if (ALL_RECIPES[action.recipeId].skill !== action.skill) {
        pushIssue(issues, 'player.action.recipeId', '配方与技能不匹配', 'recipe does not match skill')
      }
      checkFiniteNonNegative(issues, 'player.action.progressMs', action.progressMs)
      if (
        action.auxItemId !== undefined &&
        action.auxItemId !== null &&
        (typeof action.auxItemId !== 'string' || !AUX_VARIANTS[action.auxItemId])
      ) {
        pushIssue(issues, 'player.action.auxItemId', '未知辅材引用', 'unknown aux material reference')
      }
    } else if (action.kind === 'combat') {
      if (typeof action.areaId !== 'string' || !AREA_BY_ID[action.areaId]) {
        pushIssue(issues, 'player.action.areaId', '未知战斗区域引用', 'unknown suite reference')
      }
      checkBoolean(issues, 'player.action.isDungeon', action.isDungeon)
    } else {
      pushIssue(issues, 'player.action.kind', '未知动作类型', 'unknown action kind')
    }
  }

  if (checkPlainObject(issues, 'player.settings', raw.settings)) {
    const settings = raw.settings
    checkBoolean(issues, 'player.settings.opsDisguise', settings.opsDisguise)
    checkBoolean(issues, 'player.settings.waitForChain', settings.waitForChain, false)
    if (settings.uiMode !== 'work' && settings.uiMode !== 'leisure') {
      pushIssue(issues, 'player.settings.uiMode', '界面模式非法', 'invalid uiMode')
    }
    if (
      settings.autoSalvageTier !== undefined &&
      settings.autoSalvageTier !== 'off' &&
      settings.autoSalvageTier !== 'common' &&
      settings.autoSalvageTier !== 'spirit'
    ) {
      pushIssue(
        issues,
        'player.settings.autoSalvageTier',
        '自动分解档位非法',
        'invalid autoSalvageTier'
      )
    }
    for (const key of ['autoEatThreshold', 'autoEatTarget'] as const) {
      if (
        typeof settings[key] !== 'number' ||
        !Number.isFinite(settings[key]) ||
        settings[key] < 0 ||
        settings[key] > 1
      ) {
        pushIssue(issues, `player.settings.${key}`, '必须在 0 到 1 之间', 'must be between 0 and 1')
      }
    }
  }

  checkBoolean(issues, 'player.farmGolemUnlocked', raw.farmGolemUnlocked, false)
  checkBoolean(issues, 'player.farmGolemEnabled', raw.farmGolemEnabled, false)

  for (const key of [
    'spiritStones',
    'sourceCrystals',
    'focusBar',
    'lastToolAt',
    'totalWorkChests',
    'dungeonClears',
    'lastSavedAt'
  ] as const) {
    checkFiniteNonNegative(issues, `player.${key}`, raw[key])
  }
  for (const key of [
    'daoHeart',
    'spiritPower',
    'tribulationBestLayer',
    'tribulationLayer',
    'ascensionCount'
  ] as const) {
    checkFiniteNonNegative(issues, `player.${key}`, raw[key], false)
  }
  if (raw.ascensionPath !== undefined && raw.ascensionPath !== null) {
    if (
      typeof raw.ascensionPath !== 'string' ||
      !ASCENSION_PATH_LIST.includes(raw.ascensionPath as AscensionPath)
    ) {
      pushIssue(issues, 'player.ascensionPath', '无效职业路线引用', 'invalid ascension path')
    }
  }

  if (raw.foodSlot === undefined) {
    pushIssue(issues, 'player.foodSlot', '必须为字符串或 null', 'must be a string or null')
  } else if (raw.foodSlot !== null) {
    if (typeof raw.foodSlot !== 'string' || getItemDef(raw.foodSlot)?.category !== 'food') {
      pushIssue(issues, 'player.foodSlot', '未知食物引用', 'unknown ration reference')
    }
  }

  if (raw.activePotion === undefined) {
    pushIssue(issues, 'player.activePotion', '必须为对象或 null', 'must be an object or null')
  } else if (raw.activePotion !== null) {
    if (checkPlainObject(issues, 'player.activePotion', raw.activePotion)) {
      const potion = raw.activePotion
      if (typeof potion.itemId !== 'string' || getItemDef(potion.itemId)?.category !== 'potion') {
        pushIssue(issues, 'player.activePotion.itemId', '未知药水引用', 'unknown buffer reference')
      }
      checkFiniteNonNegative(issues, 'player.activePotion.charges', potion.charges)
    }
  }

  if (raw.codex !== undefined && checkPlainObject(issues, 'player.codex', raw.codex)) {
    const codex = raw.codex
    const limits: Record<'gear' | 'crops' | 'monsters', number> = {
      gear: MAX_IMPORT_CODEX_GEAR,
      crops: MAX_IMPORT_CODEX_CROPS,
      monsters: MAX_IMPORT_CODEX_MONSTERS
    }
    for (const kind of ['gear', 'crops', 'monsters'] as const) {
      const list = codex[kind]
      if (list === undefined) continue
      if (!Array.isArray(list)) {
        pushIssue(issues, `player.codex.${kind}`, '必须为数组', 'must be an array')
        continue
      }
      if (list.length > limits[kind]) {
        pushIssue(
          issues,
          `player.codex.${kind}`,
          `图鉴数组不得超过 ${limits[kind]} 项`,
          `codex array must not exceed ${limits[kind]}`
        )
      }
      for (let i = 0; i < list.length; i++) {
        const entry = list[i]
        const path = `player.codex.${kind}[${i}]`
        if (typeof entry !== 'string') {
          pushIssue(issues, path, '图鉴条目必须为字符串', 'codex entry must be a string')
          continue
        }
        const valid =
          kind === 'gear'
            ? ITEMS[entry]?.category === 'gear'
            : kind === 'crops'
              ? Boolean(CROP_BY_ID[entry])
              : Boolean(MONSTERS[entry])
        if (!valid) {
          pushIssue(issues, path, '未知图鉴条目引用', 'unknown codex entry reference')
        }
      }
    }
  }

  if (raw.techniques !== undefined) {
    if (!Array.isArray(raw.techniques)) {
      pushIssue(issues, 'player.techniques', '必须为数组', 'must be an array')
    } else if (raw.techniques.length > 4) {
      pushIssue(issues, 'player.techniques', '天赋数量不得超过 4', 'technique count must not exceed 4')
    } else {
      const seen = new Set<string>()
      for (let i = 0; i < raw.techniques.length; i++) {
        const id = raw.techniques[i]
        const path = `player.techniques[${i}]`
        if (typeof id !== 'string' || !TECHNIQUE_BY_ID[id]) {
          pushIssue(issues, path, '未知天赋引用', 'unknown technique reference')
        } else if (seen.has(id)) {
          pushIssue(issues, path, '天赋不可重复装配', 'duplicate technique')
        } else {
          seen.add(id)
        }
      }
    }
  }

  if (raw.lastOfflineReport === undefined) {
    pushIssue(issues, 'player.lastOfflineReport', '必须为对象或 null', 'must be an object or null')
  } else if (raw.lastOfflineReport !== null) {
    if (checkPlainObject(issues, 'player.lastOfflineReport', raw.lastOfflineReport)) {
      const report = raw.lastOfflineReport
      for (const key of [
        'elapsedMs',
        'cappedMs',
        'runs',
        'xpGained',
        'masteryXpGained',
        'farmProgressGained',
        'farmReadyCount',
        'combatKills',
        'dungeonClears',
        'combatXpGained',
        'stonesGained',
        'gearFound',
        'gearAutoSalvaged',
        'at'
      ] as const) {
        checkFiniteNonNegative(issues, `player.lastOfflineReport.${key}`, report[key], false)
      }
      if (
        report.skillId !== undefined &&
        report.skillId !== null &&
        (typeof report.skillId !== 'string' ||
          !(ACTIVE_SKILL_KEYS as readonly string[]).includes(report.skillId))
      ) {
        pushIssue(issues, 'player.lastOfflineReport.skillId', '未知技能引用', 'unknown skill reference')
      }
      if (
        report.combatAreaId !== undefined &&
        report.combatAreaId !== null &&
        (typeof report.combatAreaId !== 'string' || !AREA_BY_ID[report.combatAreaId])
      ) {
        pushIssue(
          issues,
          'player.lastOfflineReport.combatAreaId',
          '未知离线战斗区域引用',
          'unknown offline combat suite reference'
        )
      }
      if (
        report.combatStoppedReason !== undefined &&
        report.combatStoppedReason !== null &&
        report.combatStoppedReason !== 'low_power' &&
        report.combatStoppedReason !== 'out_of_food'
      ) {
        pushIssue(
          issues,
          'player.lastOfflineReport.combatStoppedReason',
          '离线战斗停止原因非法',
          'invalid offline combat stop reason'
        )
      }
    }
  }
}

function validateCombatShard(
  issues: SaveImportIssue[],
  raw: Record<string, unknown>
): void {
  if (!isSupportedSchemaVersion(raw.schemaVersion)) {
    pushIssue(
      issues,
      'combat.schemaVersion',
      `不受支持的存档版本（支持：${SUPPORTED_SCHEMA_VERSIONS.join(', ')}）`,
      `unsupported save schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')})`
    )
  }

  if (raw.areaId === undefined) {
    pushIssue(issues, 'combat.areaId', '必须为字符串或 null', 'must be a string or null')
  } else if (raw.areaId !== null) {
    if (typeof raw.areaId !== 'string' || !AREA_BY_ID[raw.areaId]) {
      pushIssue(issues, 'combat.areaId', '未知战斗区域引用', 'unknown suite reference')
    }
  }
  checkBoolean(issues, 'combat.isDungeon', raw.isDungeon)
  for (const key of [
    'waveIndex',
    'totalWaves',
    'playerAttackMs',
    'respawnMs',
    'waveElapsedMs',
    'currentHp',
    'rngSeed',
    'defeatCount',
    'timeoutCount'
  ] as const) {
    checkFiniteNonNegative(issues, `combat.${key}`, raw[key])
  }
  for (const key of [
    'combatClockMs',
    'playerBurst',
    'playerBurstWaitMs',
    'chainCount',
    'chainExpireMs',
    'chainDamageSum',
    'guardianCharge',
    'guardianSummons',
    'shieldHp',
    'playerChillMs',
    'bossBurnMs',
    'bossBurnDps',
    'tribulationLayer'
  ] as const) {
    checkFiniteNonNegative(issues, `combat.${key}`, raw[key], false)
  }
  if (raw.disciples !== undefined) {
    if (!Array.isArray(raw.disciples)) {
      pushIssue(issues, 'combat.disciples', '必须为数组', 'must be an array')
    } else if (raw.disciples.length > 3) {
      pushIssue(issues, 'combat.disciples', '出战队友不得超过 3', 'disciples must not exceed 3')
    } else {
      raw.disciples.forEach((entry, index) => {
        const path = `combat.disciples[${index}]`
        if (!checkPlainObject(issues, path, entry)) return
        if (typeof entry.id !== 'string' || entry.id.length === 0) {
          pushIssue(issues, `${path}.id`, '必须为非空字符串', 'must be a non-empty string')
        }
        if (!KIN_PATH_LIST.includes(entry.path as KinPath)) {
          pushIssue(issues, `${path}.path`, '职业路线非法', 'invalid path')
        }
        checkFiniteNonNegative(issues, `${path}.attackMs`, entry.attackMs)
        checkFiniteNonNegative(issues, `${path}.burst`, entry.burst)
        checkFiniteNonNegative(issues, `${path}.waitMs`, entry.waitMs)
      })
    }
  }
  if (raw.tribulationAffixes !== undefined) {
    if (!Array.isArray(raw.tribulationAffixes)) {
      pushIssue(issues, 'combat.tribulationAffixes', '必须为数组', 'must be an array')
    } else {
      raw.tribulationAffixes.forEach((affix, index) => {
        if (typeof affix !== 'string') {
          pushIssue(
            issues,
            `combat.tribulationAffixes[${index}]`,
            '词缀必须为字符串',
            'affix must be a string'
          )
        }
      })
    }
  }
  if (!(COMBAT_STYLES as readonly string[]).includes(String(raw.style))) {
    pushIssue(issues, 'combat.style', '未知战斗风格', 'unknown combat style')
  }

  if (raw.enemy === undefined) {
    pushIssue(issues, 'combat.enemy', '必须为对象或 null', 'must be an object or null')
  } else if (raw.enemy !== null) {
    if (checkPlainObject(issues, 'combat.enemy', raw.enemy)) {
      const enemy = raw.enemy
      if (typeof enemy.monsterId !== 'string' || !MONSTERS[enemy.monsterId]) {
        pushIssue(issues, 'combat.enemy.monsterId', '未知怪物引用', 'unknown monster reference')
      }
      for (const key of ['name', 'opsName'] as const) {
        if (typeof enemy[key] !== 'string') {
          pushIssue(issues, `combat.enemy.${key}`, '必须为字符串', 'must be a string')
        }
      }
      for (const key of [
        'hp',
        'maxHp',
        'attackMs',
        'attackIntervalMs',
        'maxHit',
        'accuracy',
        'evasion',
        'dr',
        'step',
        'shieldBonusDr'
      ] as const) {
        checkFiniteNonNegative(issues, `combat.enemy.${key}`, enemy[key])
      }
    }
  }

  if (!Array.isArray(raw.pendingChests)) {
    pushIssue(issues, 'combat.pendingChests', '必须为数组', 'must be an array')
  } else if (raw.pendingChests.length > MAX_IMPORT_PENDING_CHESTS) {
    pushIssue(
      issues,
      'combat.pendingChests',
      `待开宝箱不得超过 ${MAX_IMPORT_PENDING_CHESTS}`,
      `pending chests must not exceed ${MAX_IMPORT_PENDING_CHESTS}`
    )
  } else {
    raw.pendingChests.forEach((entry, index) => {
      const path = `combat.pendingChests[${index}]`
      if (!checkPlainObject(issues, path, entry)) return
      if (typeof entry.id !== 'string' || entry.id.length === 0) {
        pushIssue(issues, `${path}.id`, '必须为非空字符串', 'must be a non-empty string')
      }
      if (entry.kind !== 'focus' && entry.kind !== 'dungeon') {
        pushIssue(issues, `${path}.kind`, '宝箱类型非法', 'invalid chest kind')
      }
      checkFiniteNonNegative(issues, `${path}.createdAt`, entry.createdAt)
      if (entry.source !== undefined && typeof entry.source !== 'string') {
        pushIssue(issues, `${path}.source`, '必须为字符串', 'must be a string')
      }
    })
  }
}

function validateHistoryShard(
  issues: SaveImportIssue[],
  raw: Record<string, unknown>
): void {
  if (!isSupportedSchemaVersion(raw.schemaVersion)) {
    pushIssue(
      issues,
      'history.schemaVersion',
      `不受支持的存档版本（支持：${SUPPORTED_SCHEMA_VERSIONS.join(', ')}）`,
      `unsupported save schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')})`
    )
  }
  if (!Array.isArray(raw.records)) {
    pushIssue(issues, 'history.records', '必须为数组', 'must be an array')
    return
  }
  if (raw.records.length > MAX_HISTORY_RECORDS) {
    pushIssue(
      issues,
      'history.records',
      `编年史记录不得超过 ${MAX_HISTORY_RECORDS}`,
      `history records must not exceed ${MAX_HISTORY_RECORDS}`
    )
  }
  raw.records.slice(0, MAX_HISTORY_RECORDS + 1).forEach((entry, index) => {
    const path = `history.records[${index}]`
    if (!checkPlainObject(issues, path, entry)) return
    for (const key of ['workspaceListId', 'name', 'path'] as const) {
      if (typeof entry[key] !== 'string') {
        pushIssue(issues, `${path}.${key}`, '必须为字符串', 'must be a string')
      }
    }
    if (entry.branch !== null && entry.branch !== undefined && typeof entry.branch !== 'string') {
      pushIssue(issues, `${path}.branch`, '必须为字符串或 null', 'must be a string or null')
    }
    for (const key of ['focusMinutes', 'chestsEarned', 'crystalsEarned', 'archivedAt'] as const) {
      checkFiniteNonNegative(issues, `${path}.${key}`, entry[key])
    }
  })
}

function validateArmoryShard(
  issues: SaveImportIssue[],
  raw: Record<string, unknown>
): void {
  if (raw.schemaVersion !== undefined && !isSupportedSchemaVersion(raw.schemaVersion)) {
    pushIssue(
      issues,
      'armory.schemaVersion',
      `不受支持的存档版本（支持：${SUPPORTED_SCHEMA_VERSIONS.join(', ')}）`,
      `unsupported save schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')})`
    )
  }
  if (!Array.isArray(raw.items)) {
    pushIssue(issues, 'armory.items', '必须为数组', 'must be an array')
    return
  }
  if (raw.items.length > ARMORY_CAPACITY) {
    pushIssue(
      issues,
      'armory.items',
      `武器库不得超过 ${ARMORY_CAPACITY} 件`,
      `armory items must not exceed ${ARMORY_CAPACITY}`
    )
  }
  const itemUids = new Set<string>()
  raw.items.slice(0, ARMORY_CAPACITY + 1).forEach((entry, index) => {
    const path = `armory.items[${index}]`
    let uid: unknown
    let defId: unknown
    let quality: unknown = 'common'
    let star: unknown = 0
    let skillLv: unknown = 1
    let skillXp: unknown = 0
    let variantId: unknown = null
    let nurtureStage: unknown = 0
    let nurtureElement: unknown = null

    if (Array.isArray(entry)) {
      if (entry.length < 2) {
        pushIssue(issues, path, '紧凑武器条目长度不足', 'compact armory entry too short')
        return
      }
      ;[
        uid,
        defId,
        quality = 'common',
        star = 0,
        skillLv = 1,
        skillXp = 0,
        variantId = null,
        nurtureStage = 0,
        nurtureElement = null
      ] = entry
    } else if (isPlainObject(entry)) {
      uid = entry.uid
      defId = entry.defId
      quality = entry.quality ?? 'common'
      star = entry.star ?? 0
      skillLv = entry.skillLv ?? 1
      skillXp = entry.skillXp ?? 0
      variantId = entry.variantId ?? null
      nurtureStage = entry.nurtureStage ?? 0
      nurtureElement = entry.nurtureElement ?? null
    } else {
      pushIssue(issues, path, '武器条目必须为对象或数组', 'armory entry must be an object or array')
      return
    }

    if (typeof uid !== 'string' || uid.length === 0) {
      pushIssue(issues, `${path}.uid`, '必须为非空字符串', 'must be a non-empty string')
    } else if (itemUids.has(uid)) {
      pushIssue(issues, `${path}.uid`, '武器 uid 重复', 'duplicate armory uid')
    } else {
      itemUids.add(uid)
    }
    if (typeof defId !== 'string' || ITEMS[defId]?.category !== 'gear') {
      pushIssue(issues, `${path}.defId`, '未知武器引用', 'unknown gear reference')
    }
    if (typeof quality !== 'string' || !(QUALITY_KEYS as readonly string[]).includes(quality)) {
      pushIssue(issues, `${path}.quality`, '品质等级非法', 'invalid quality tier')
    }
    if (typeof star !== 'number' || !Number.isInteger(star) || star < 0 || star > MAX_STAR) {
      pushIssue(issues, `${path}.star`, `星级必须为 0-${MAX_STAR} 的整数`, `star must be an integer 0-${MAX_STAR}`)
    }
    if (
      typeof skillLv !== 'number' ||
      !Number.isInteger(skillLv) ||
      skillLv < 1 ||
      skillLv > MAX_SKILL_LEVEL
    ) {
      pushIssue(
        issues,
        `${path}.skillLv`,
        `盘技等级必须为 1-${MAX_SKILL_LEVEL} 的整数`,
        `skill level must be an integer 1-${MAX_SKILL_LEVEL}`
      )
    }
    checkFiniteNonNegative(issues, `${path}.skillXp`, skillXp)
    if (
      variantId !== null &&
      variantId !== undefined &&
      (typeof variantId !== 'string' || !AUX_VARIANTS[variantId])
    ) {
      pushIssue(issues, `${path}.variantId`, '未知辅材变体引用', 'unknown aux variant reference')
    }
    if (nurtureStage !== undefined && nurtureStage !== null) {
      if (
        typeof nurtureStage !== 'number' ||
        !Number.isInteger(nurtureStage) ||
        nurtureStage < 0 ||
        nurtureStage > MAX_NURTURE_STAGE
      ) {
        pushIssue(
          issues,
          `${path}.nurtureStage`,
          `精炼阶数必须为 0-${MAX_NURTURE_STAGE} 的整数`,
          `nurtureStage must be an integer 0-${MAX_NURTURE_STAGE}`
        )
      }
    }
    if (
      nurtureElement !== null &&
      nurtureElement !== undefined &&
      (typeof nurtureElement !== 'string' ||
        !NURTURE_ELEMENTS.includes(nurtureElement as ElementType))
    ) {
      pushIssue(issues, `${path}.nurtureElement`, '无效精炼元素属性', 'invalid nurture element')
    }
  })

  if (raw.presets !== undefined) {
    if (!Array.isArray(raw.presets)) {
      pushIssue(issues, 'armory.presets', '必须为数组', 'must be an array')
    } else if (raw.presets.length > MAX_PRESET_COUNT) {
      pushIssue(
        issues,
        'armory.presets',
        `预设数量不得超过 ${MAX_PRESET_COUNT}`,
        `presets must not exceed ${MAX_PRESET_COUNT}`
      )
    } else {
      raw.presets.forEach((preset, index) => {
        const path = `armory.presets[${index}]`
        if (!checkPlainObject(issues, path, preset)) return
        if (preset.coreWeaponUid !== null && preset.coreWeaponUid !== undefined) {
          if (typeof preset.coreWeaponUid !== 'string' || !itemUids.has(preset.coreWeaponUid)) {
            pushIssue(issues, `${path}.coreWeaponUid`, '主武器引用非法', 'invalid main_job reference')
          }
        }
        if (preset.gridUids !== undefined) {
          if (!Array.isArray(preset.gridUids)) {
            pushIssue(issues, `${path}.gridUids`, '必须为数组', 'must be an array')
          } else if (preset.gridUids.length > GRID_SLOT_COUNT) {
            pushIssue(
              issues,
              `${path}.gridUids`,
              `盘位数量不得超过 ${GRID_SLOT_COUNT}`,
              `grid slots must not exceed ${GRID_SLOT_COUNT}`
            )
          } else {
            preset.gridUids.forEach((uid, slotIndex) => {
              if (uid === null || uid === undefined) return
              if (typeof uid !== 'string' || !itemUids.has(uid)) {
                pushIssue(
                  issues,
                  `${path}.gridUids[${slotIndex}]`,
                  '盘位武器引用非法',
                  'invalid grid item reference'
                )
              }
            })
          }
        }
      })
    }
  }
  if (raw.activePresetIndex !== undefined) {
    if (
      typeof raw.activePresetIndex !== 'number' ||
      !Number.isInteger(raw.activePresetIndex) ||
      raw.activePresetIndex < 0 ||
      raw.activePresetIndex > 2
    ) {
      pushIssue(issues, 'armory.activePresetIndex', '预设索引必须为 0-2', 'activePresetIndex must be 0-2')
    }
  }
  checkFiniteNonNegative(issues, 'armory.goldPityCount', raw.goldPityCount, false)
  if (raw.guardians !== undefined) {
    if (checkPlainObject(issues, 'armory.guardians', raw.guardians)) {
      for (const id of GUARDIAN_IDS) {
        const entry = raw.guardians[id]
        const path = `armory.guardians.${id}`
        if (entry === undefined) continue
        if (Array.isArray(entry)) {
          if (entry.length < 2 || (entry[0] !== 0 && entry[0] !== 1 && typeof entry[0] !== 'boolean')) {
            pushIssue(issues, path, '守护兽条目非法', 'invalid sidecar entry')
            continue
          }
          if (
            typeof entry[1] !== 'number' ||
            !Number.isInteger(entry[1]) ||
            entry[1] < 1 ||
            entry[1] > MAX_GUARDIAN_TIER
          ) {
            pushIssue(
              issues,
              `${path}[1]`,
              `守护兽阶数必须为 1-${MAX_GUARDIAN_TIER}`,
              `sidecar tier must be 1-${MAX_GUARDIAN_TIER}`
            )
          }
        } else if (isPlainObject(entry)) {
          if (typeof entry.unlocked !== 'boolean') {
            pushIssue(issues, `${path}.unlocked`, '必须为布尔值', 'must be a boolean')
          }
          if (
            typeof entry.tier !== 'number' ||
            !Number.isInteger(entry.tier) ||
            entry.tier < 1 ||
            entry.tier > MAX_GUARDIAN_TIER
          ) {
            pushIssue(
              issues,
              `${path}.tier`,
              `守护兽阶数必须为 1-${MAX_GUARDIAN_TIER}`,
              `sidecar tier must be 1-${MAX_GUARDIAN_TIER}`
            )
          }
        } else {
          pushIssue(issues, path, '守护兽条目必须为对象或数组', 'sidecar entry must be object or array')
        }
      }
    }
  }
  if (raw.kin !== undefined) {
    if (!Array.isArray(raw.kin)) {
      pushIssue(issues, 'armory.kin', '必须为数组', 'must be an array')
    } else if (raw.kin.length > MAX_KIN_MEMBERS) {
      pushIssue(
        issues,
        'armory.kin',
        `伙伴数不得超过 ${MAX_KIN_MEMBERS}`,
        `kin count must not exceed ${MAX_KIN_MEMBERS}`
      )
    } else {
      const kinIds = new Set<string>()
      raw.kin.forEach((entry, index) => {
        const path = `armory.kin[${index}]`
        const obj: Record<string, unknown> | null = isPlainObject(entry)
          ? entry
          : Array.isArray(entry)
            ? {
                id: entry[0],
                name: entry[1],
                opsName: entry[2],
                focusMinutes: entry[3],
                chestsEarned: entry[4],
                path: entry[5],
                role: entry[6],
                auraStrength: entry[7]
              }
            : null
        if (!obj) {
          pushIssue(issues, path, '伙伴条目必须为对象或数组', 'kin entry must be object or array')
          return
        }
        if (typeof obj.id !== 'string' || obj.id.length === 0) {
          pushIssue(issues, `${path}.id`, '必须为非空字符串', 'must be a non-empty string')
        } else if (kinIds.has(obj.id)) {
          pushIssue(issues, `${path}.id`, '伙伴 id 重复', 'duplicate kin id')
        } else {
          kinIds.add(obj.id)
        }
        for (const key of ['name', 'opsName'] as const) {
          if (typeof obj[key] !== 'string' || obj[key].length === 0) {
            pushIssue(issues, `${path}.${key}`, '必须为非空字符串', 'must be a non-empty string')
          }
        }
        checkFiniteNonNegative(issues, `${path}.focusMinutes`, obj.focusMinutes)
        checkFiniteNonNegative(issues, `${path}.chestsEarned`, obj.chestsEarned)
        checkFiniteNonNegative(issues, `${path}.auraStrength`, obj.auraStrength)
        if (!KIN_PATH_LIST.includes(obj.path as KinPath)) {
          pushIssue(issues, `${path}.path`, '职业路线非法', 'invalid path')
        }
        if (!KIN_ROLE_LIST.includes(obj.role as KinRole)) {
          pushIssue(issues, `${path}.role`, '职责非法', 'invalid role')
        }
      })
    }
  }
}

export function validateSavePayload(raw: unknown): SaveImportValidation {
  const issues: SaveImportIssue[] = []
  if (!isPlainObject(raw)) {
    pushIssue(issues, '$', '存档必须为 JSON 对象', 'save must be a JSON object')
    return { ok: false, issues }
  }
  if (raw.schemaVersion !== undefined && !isSupportedSchemaVersion(raw.schemaVersion)) {
    pushIssue(
      issues,
      'schemaVersion',
      `不受支持的存档版本（支持：${SUPPORTED_SCHEMA_VERSIONS.join(', ')}）`,
      `unsupported save schemaVersion (supported: ${SUPPORTED_SCHEMA_VERSIONS.join(', ')})`
    )
  }
  if (!checkPlainObject(issues, 'player', raw.player)) {
    return { ok: false, issues }
  }
  if (!checkPlainObject(issues, 'combat', raw.combat)) return { ok: false, issues }
  if (!checkPlainObject(issues, 'history', raw.history)) return { ok: false, issues }

  validatePlayerShard(issues, raw.player)
  validateCombatShard(issues, raw.combat)
  validateHistoryShard(issues, raw.history)
  if (raw.armory !== undefined) {
    if (checkPlainObject(issues, 'armory', raw.armory)) {
      validateArmoryShard(issues, raw.armory)
    }
  }

  if (issues.length > 0) return { ok: false, issues }
  return {
    ok: true,
    payload: {
      player: raw.player,
      combat: raw.combat,
      history: raw.history,
      armory: raw.armory as Record<string, unknown> | undefined
    }
  }
}

export function parseSaveImportInput(
  input: unknown
): { ok: true; value: unknown } | { ok: false; zh: string; en: string } {
  let value: unknown = input
  try {
    if (typeof input === 'string') {
      value = JSON.parse(input)
    } else if (
      isPlainObject(input) &&
      typeof input.json === 'string'
    ) {
      value = JSON.parse(input.json)
    } else if (isPlainObject(input) && typeof input.data === 'string') {
      value = JSON.parse(input.data)
    } else if (isPlainObject(input) && typeof input.save === 'string') {
      value = JSON.parse(input.save)
    } else if (isPlainObject(input) && typeof input.payload === 'string') {
      value = JSON.parse(input.payload)
    }
  } catch {
    return {
      ok: false,
      zh: 'JSON 格式无效，无法解析',
      en: 'invalid JSON payload'
    }
  }
  return { ok: true, value }
}

export function normalizeImportedSave(payload: SaveImportPayload, now: number): LoadedState {
  const player = migratePlayer(payload.player, now)
  const combat = migrateCombat(payload.combat)
  const history = migrateHistory(payload.history)
  const armory = payload.armory ? decodeArmory(payload.armory) : createInitialArmoryState()
  const armoryMigrated = migrateLegacyGearIntoArmory(player, armory, now)
  return { player, combat, history, armory, playerMigrated: false, armoryMigrated, recoveredKeys: [] }
}

async function backupCorrupt(storage: StorageApi, key: string, raw: unknown, now: number): Promise<void> {
  const backupKey = `${CORRUPT_BACKUP_PREFIX}${now}`
  await storage.set(backupKey, {
    corruptedKey: key,
    at: now,
    value: (raw === undefined ? null : raw) as JsonValue
  })

  // Keep only the latest MAX_CORRUPT_BACKUPS copies
  const allKeys = await storage.keys()
  const backups = allKeys.filter((k) => k.startsWith(CORRUPT_BACKUP_PREFIX)).sort()
  while (backups.length > MAX_CORRUPT_BACKUPS) {
    const oldest = backups.shift()
    if (oldest) {
      await storage.delete(oldest)
    }
  }
}

export type LoadedState = {
  player: PlayerState
  combat: CombatState
  history: HistoryState
  armory: ArmoryState
  playerMigrated: boolean
  armoryMigrated: boolean
  recoveredKeys: string[]
}

function needsPlayerMigration(raw: Record<string, unknown>): boolean {
  const skills = isPlainObject(raw.skills) ? raw.skills : {}
  if (!isPlainObject(skills.woodcutting) || !isPlainObject(skills.fishing)) return true
  const equipment = isPlainObject(raw.equipment) ? raw.equipment : {}
  if (!('helmet' in equipment) || !('boots' in equipment)) return true
  if (!Array.isArray(raw.farm) || raw.farm.length !== FARM_PLOT_COUNT) return true
  if (typeof raw.farmGolemUnlocked !== 'boolean' || typeof raw.farmGolemEnabled !== 'boolean') return true
  if (typeof raw.daoHeart !== 'number' || typeof raw.spiritPower !== 'number') return true
  if (!isPlainObject(raw.codex) || !Array.isArray(raw.techniques)) return true
  const settings = isPlainObject(raw.settings) ? raw.settings : null
  if (!settings || typeof settings.waitForChain !== 'boolean') return true
  if (
    settings.autoSalvageTier !== 'off' &&
    settings.autoSalvageTier !== 'common' &&
    settings.autoSalvageTier !== 'spirit'
  ) {
    return true
  }
  if (typeof raw.tribulationBestLayer !== 'number' || typeof raw.tribulationLayer !== 'number') {
    return true
  }
  if (typeof raw.ascensionCount !== 'number' || !('ascensionPath' in raw)) {
    return true
  }
  return false
}

export async function loadAllShards(storage: StorageApi, now: number): Promise<LoadedState> {
  const recoveredKeys: string[] = []

  const rawPlayer = await storage.get(KEY_PLAYER)
  let player: PlayerState
  let playerMigrated = false
  if (rawPlayer === null || rawPlayer === undefined) {
    player = createInitialPlayerState(now)
  } else if (isPlainObject(rawPlayer) && typeof rawPlayer.schemaVersion === 'number') {
    player = migratePlayer(rawPlayer, now)
    playerMigrated = needsPlayerMigration(rawPlayer)
  } else {
    await backupCorrupt(storage, KEY_PLAYER, rawPlayer, now)
    player = createInitialPlayerState(now)
    recoveredKeys.push(KEY_PLAYER)
  }

  const rawCombat = await storage.get(KEY_COMBAT)
  let combat: CombatState
  if (rawCombat === null || rawCombat === undefined) {
    combat = createInitialCombatState()
  } else if (isPlainObject(rawCombat) && typeof rawCombat.schemaVersion === 'number') {
    combat = migrateCombat(rawCombat)
  } else {
    await backupCorrupt(storage, KEY_COMBAT, rawCombat, now)
    combat = createInitialCombatState()
    recoveredKeys.push(KEY_COMBAT)
  }

  const rawHistory = await storage.get(KEY_HISTORY)
  let history: HistoryState
  if (rawHistory === null || rawHistory === undefined) {
    history = createInitialHistoryState()
  } else if (isPlainObject(rawHistory) && typeof rawHistory.schemaVersion === 'number') {
    history = migrateHistory(rawHistory)
  } else {
    await backupCorrupt(storage, KEY_HISTORY, rawHistory, now)
    history = createInitialHistoryState()
    recoveredKeys.push(KEY_HISTORY)
  }

  const rawArmory = await storage.get(KEY_ARMORY)
  let armory: ArmoryState
  if (rawArmory === null || rawArmory === undefined) {
    armory = createInitialArmoryState()
  } else if (isPlainObject(rawArmory) && typeof rawArmory.schemaVersion === 'number') {
    armory = decodeArmory(rawArmory)
  } else {
    await backupCorrupt(storage, KEY_ARMORY, rawArmory, now)
    armory = createInitialArmoryState()
    recoveredKeys.push(KEY_ARMORY)
  }

  const armoryMigrated = migrateLegacyGearIntoArmory(player, armory, now)

  return { player, combat, history, armory, playerMigrated, armoryMigrated, recoveredKeys }
}

export class PersistenceManager {
  private readonly storage: StorageApi
  private dirty = false
  private debounceTimer: ReturnType<typeof setTimeout> | null = null
  private inFlight: Promise<void> | null = null
  private disposed = false

  constructor(storage: StorageApi) {
    this.storage = storage
  }

  markDirty(
    getState: () => {
      player: PlayerState
      combat: CombatState
      history: HistoryState
      armory: ArmoryState
    }
  ): void {
    if (this.disposed) return
    this.dirty = true
    if (this.debounceTimer) return
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      void this.flushNow(getState)
    }, SAVE_DEBOUNCE_MS)
  }

  async flushNow(
    getState: () => { player: PlayerState; combat: CombatState; history: HistoryState; armory: ArmoryState },
    now: number = Date.now()
  ): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
    if (this.inFlight) {
      await this.inFlight
    }
    const { player, combat, history, armory } = getState()
    player.lastSavedAt = now
    // Enforce history cap before persisting
    if (history.records.length > MAX_HISTORY_RECORDS) {
      history.records = history.records.slice(0, MAX_HISTORY_RECORDS)
    }

    const work = (async () => {
      await Promise.all([
        this.storage.set(KEY_PLAYER, player as unknown as JsonValue),
        this.storage.set(KEY_COMBAT, combat as unknown as JsonValue),
        this.storage.set(KEY_HISTORY, history as unknown as JsonValue),
        this.storage.set(KEY_ARMORY, encodeArmory(armory) as unknown as JsonValue)
      ])
      this.dirty = false
    })()
    this.inFlight = work
    try {
      await work
    } finally {
      this.inFlight = null
    }
  }

  isDirty(): boolean {
    return this.dirty
  }

  dispose(): void {
    this.disposed = true
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
  }
}
