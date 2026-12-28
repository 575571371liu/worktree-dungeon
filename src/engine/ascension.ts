import type { AscensionPath, CombatState, PlayerState } from '../protocol'
import { resetBurstRuntimeForCombat } from './burst'
import { createInitialFarm } from './farm'
import { XP_TABLE, levelFromXp } from './xp'

export const ASCENSION_LEVEL_REQ = 75
export const IMMORTAL_BONE_CAP = 0.5
export const ASCENSION_PATH_LIST: readonly AscensionPath[] = [
  'sword',
  'alchemy',
  'craft',
  'array'
] as const

export type AscensionPathDef = {
  id: AscensionPath
  nameZh: string
  nameOps: string
  descZh: string
  descOps: string
}

export const ASCENSION_PATHS: Record<AscensionPath, AscensionPathDef> = {
  sword: {
    id: 'sword',
    nameZh: '战士',
    nameOps: 'path_combat',
    descZh: '战斗攻击 +12%、战斗 XP +10%',
    descOps: 'stress atk +12%, combat xp +10%'
  },
  alchemy: {
    id: 'alchemy',
    nameZh: '炼金师',
    nameOps: 'path_compile',
    descZh: '炼金速度 +12%、农场产量 +12%',
    descOps: 'compile speed +12%, cron yield +12%'
  },
  craft: {
    id: 'craft',
    nameZh: '工匠',
    nameOps: 'path_build',
    descZh: '采矿/锻造速度 +12%、材料保留 +5%',
    descOps: 'io/build speed +12%, preserve +5%'
  },
  array: {
    id: 'array',
    nameZh: '符文师',
    nameOps: 'path_pipeline',
    descZh: '常规与秘纹光环各 +15%',
    descOps: 'base_mul and boost_mul aura +15% each'
  }
}

export type AscensionPathBonuses = {
  combatAtkMul: number
  combatXpBonus: number
  alchemySpeedBonus: number
  farmYieldBonus: number
  miningSpeedBonus: number
  smithingSpeedBonus: number
  preserveBonus: number
  normalAuraBonus: number
  magnaAuraBonus: number
}

export function getAscensionPathBonuses(path: AscensionPath | null | undefined): AscensionPathBonuses {
  const empty: AscensionPathBonuses = {
    combatAtkMul: 0,
    combatXpBonus: 0,
    alchemySpeedBonus: 0,
    farmYieldBonus: 0,
    miningSpeedBonus: 0,
    smithingSpeedBonus: 0,
    preserveBonus: 0,
    normalAuraBonus: 0,
    magnaAuraBonus: 0
  }
  switch (path) {
    case 'sword':
      return { ...empty, combatAtkMul: 0.12, combatXpBonus: 0.1 }
    case 'alchemy':
      return { ...empty, alchemySpeedBonus: 0.12, farmYieldBonus: 0.12 }
    case 'craft':
      return { ...empty, miningSpeedBonus: 0.12, smithingSpeedBonus: 0.12, preserveBonus: 0.05 }
    case 'array':
      return { ...empty, normalAuraBonus: 0.15, magnaAuraBonus: 0.15 }
    default:
      return empty
  }
}

/**
 * Permanent immortal bone XP bonus:
 * +5% per ascension for the first 3 lives (5%, 10%, 15%), then smoothly diminishes up to +50% cap.
 */
export function immortalBoneXpBonus(count: number): number {
  const n = Math.max(0, Math.floor(Number(count) || 0))
  if (n <= 0) return 0
  if (n <= 3) return Number((n * 0.05).toFixed(4))
  const extra = n - 3
  return Math.min(IMMORTAL_BONE_CAP, 0.15 + 0.35 * (extra / (extra + 7)))
}

function combatLevelOf(player: PlayerState): number {
  const attackLevel = levelFromXp(player.combatSkills.attack.xp)
  const strengthLevel = levelFromXp(player.combatSkills.strength.xp)
  const defenseLevel = levelFromXp(player.combatSkills.defense.xp)
  const hitpointsLevel = levelFromXp(player.combatSkills.hitpoints.xp)
  return Math.max(
    1,
    Math.floor(0.25 * (defenseLevel + hitpointsLevel) + 0.325 * (attackLevel + strengthLevel))
  )
}

export type AscensionResult = {
  ok: boolean
  zhMessage: string
  opsMessage: string
}

export function ascendPlayer(
  player: PlayerState,
  combat: CombatState,
  path: AscensionPath,
  now: number
): AscensionResult {
  if (!ASCENSION_PATH_LIST.includes(path)) {
    return {
      ok: false,
      zhMessage: '无效职业路线',
      opsMessage: 'invalid ascension path'
    }
  }
  const combatLevel = combatLevelOf(player)
  if (combatLevel < ASCENSION_LEVEL_REQ) {
    return {
      ok: false,
      zhMessage: `需传奇等级（战斗 Lv${ASCENSION_LEVEL_REQ}）方可转生，当前 Lv${combatLevel}`,
      opsMessage: `requires combat lv${ASCENSION_LEVEL_REQ} to prestige, current lv${combatLevel}`
    }
  }

  // Clear progression fields while preserving all permanent collections & Orca lineage.
  player.skills = {
    mining: { xp: 0, poolXp: 0 },
    smithing: { xp: 0, poolXp: 0 },
    alchemy: { xp: 0, poolXp: 0 },
    farming: { xp: 0, poolXp: 0 },
    woodcutting: { xp: 0, poolXp: 0 },
    fishing: { xp: 0, poolXp: 0 }
  }
  player.combatSkills = {
    attack: { xp: 0 },
    strength: { xp: 0 },
    defense: { xp: 0 },
    hitpoints: { xp: XP_TABLE[10] } // Restore Lv10 = 100 HP
  }
  player.mastery = {}
  player.inventory = {
    seed_crimson_berry: 4,
    seed_gold_rice: 2,
    spirit_fruit_cake: 8
  }
  player.spiritStones = 50
  player.foodSlot = 'spirit_fruit_cake'
  player.activePotion = null
  player.farm = createInitialFarm() // Preserves farmGolemUnlocked & farmGolemEnabled
  player.rocks = {}
  player.action = { kind: 'idle' }
  player.techniques = [] // Slots reset with realm; technique library itself is static/permanent

  combat.areaId = null
  combat.isDungeon = false
  combat.waveIndex = 0
  combat.totalWaves = 1
  combat.playerAttackMs = 0
  combat.respawnMs = 0
  combat.waveElapsedMs = 0
  combat.enemy = null
  combat.currentHp = 100
  resetBurstRuntimeForCombat(combat, [])

  player.ascensionCount = Math.max(0, Math.floor(player.ascensionCount || 0)) + 1
  player.ascensionPath = path
  player.lastSavedAt = now

  const pathDef = ASCENSION_PATHS[path]
  const bonePct = Math.round(immortalBoneXpBonus(player.ascensionCount) * 100)
  return {
    ok: true,
    zhMessage: `转生成功（第${player.ascensionCount}次 · ${pathDef.nameZh}），传承加成 XP +${bonePct}%`,
    opsMessage: `prestige ok (cycle ${player.ascensionCount} · ${pathDef.nameOps}), xp_bonus +${bonePct}%`
  }
}
