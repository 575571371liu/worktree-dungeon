// Inspired by BInBilibili/juchang-idle (MIT)
// Unified modifier aggregator: gear + potions + mastery pool milestones + work aura -> final stats.

import {
  getCombatClassHitMultiplier,
  getCombatClassMultiplier,
  getElementMultiplier,
  getRealmInfo
} from '../content/combat'
import { getCodexBonuses, getCodexTitles } from './codex'
import { getItemDef, makeItemVariant } from '../content/items'
import { getMasteryPoolCap } from '../content/skills'
import {
  getTechniqueSlotCount,
  TECHNIQUE_BY_ID,
  type TechniqueEffect
} from '../content/techniques'
import type {
  ActiveSkillId,
  ArmoryState,
  CombatClass,
  CombatStyle,
  ComputedStats,
  ElementType,
  EquipSlot,
  GridSummary,
  PlayerState,
  SkillId
} from '../protocol'
import { getAscensionPathBonuses, immortalBoneXpBonus } from './ascension'
import { createEmptyGridSummary, evaluateGrid } from './grid'
import { getGuardianAuras } from './guardians'
import { getKinBonuses, getStationCapByCombatLevel } from './kin'
import { getCoreNurtureEffects, getCoreWeaponItem, getEffectiveCoreElement } from './nurture'
import { levelFromXp } from './xp'

export const BASE_PLAYER_ATTACK_INTERVAL_MS = 2400
export const DAO_HEART_BONUS_CAP = 0.12
export const SPIRIT_POWER_BONUS_CAP = 0.12
export const DAO_HEART_SCALE = 10
export const SPIRIT_POWER_SCALE = 300

// Fixed modifier pipeline stage order (locked by unit test):
// base -> normal(常规) -> magna(秘纹) -> ex(遗物) -> element(元素) -> focus(专注)
export const MODIFIER_STAGE_ORDER = ['base', 'normal', 'magna', 'ex', 'element', 'focus'] as const
export type ModifierStage = (typeof MODIFIER_STAGE_ORDER)[number]

export function composeAtkMultiplier(stages: Record<ModifierStage, number>): number {
  let mul = 1
  for (const stage of MODIFIER_STAGE_ORDER) {
    const value = stages[stage]
    if (Number.isFinite(value)) mul *= value
  }
  return mul
}

export function computeDiminishingBonus(value: number, scale: number, cap: number): number {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(scale) || scale <= 0) return 0
  if (value >= scale * 100) return cap
  return Math.min(cap, (cap * value) / (value + scale))
}

export function computeDaoHeartBonus(daoHeart: number): number {
  return computeDiminishingBonus(daoHeart, DAO_HEART_SCALE, DAO_HEART_BONUS_CAP)
}

export function computeSpiritPowerBonus(spiritPowerMinutes: number): number {
  return computeDiminishingBonus(spiritPowerMinutes, SPIRIT_POWER_SCALE, SPIRIT_POWER_BONUS_CAP)
}

export function computeCombatLevel(player: PlayerState): number {
  const attackLevel = levelFromXp(player.combatSkills.attack.xp)
  const strengthLevel = levelFromXp(player.combatSkills.strength.xp)
  const defenseLevel = levelFromXp(player.combatSkills.defense.xp)
  const hitpointsLevel = levelFromXp(player.combatSkills.hitpoints.xp)
  return Math.max(
    1,
    Math.floor(0.25 * (defenseLevel + hitpointsLevel) + 0.325 * (attackLevel + strengthLevel))
  )
}

export const getCombatLevel = computeCombatLevel

export type PassiveBonuses = {
  gatherSpeedBonus: number
  smithingSpeedBonus: number
  alchemySpeedBonus: number
  farmGrowthBonus: number
  farmYieldBonus: number
  auraBoost: number
  combatAtkMul: number
  drBonus: number
  maxHpBonus: number
  preserveBonus: number
  doubleBonus: number
  combatXpBonus: number
  daoHeartBonus: number
  spiritPowerBonus: number
  activeTechniques: string[]
}

export type CombatTargetInfo = {
  element?: ElementType | null
  combatClass?: CombatClass | null
  disablePotion?: boolean
}

function applyTechniqueEffect(target: PassiveBonuses, effect: TechniqueEffect): void {
  target.gatherSpeedBonus += effect.gatherSpeed ?? 0
  target.smithingSpeedBonus += effect.smithingSpeed ?? 0
  target.alchemySpeedBonus += effect.alchemySpeed ?? 0
  target.farmGrowthBonus += effect.farmGrowth ?? 0
  target.farmYieldBonus += effect.farmYield ?? 0
  target.auraBoost += effect.auraBoost ?? 0
  target.combatAtkMul += effect.combatAtkMul ?? 0
  target.drBonus += effect.drBonus ?? 0
  target.maxHpBonus += effect.maxHpBonus ?? 0
  target.preserveBonus += effect.preserveBonus ?? 0
  target.doubleBonus += effect.doubleBonus ?? 0
  target.combatXpBonus += effect.combatXpBonus ?? 0
}

export function getTechniqueBonuses(player: PlayerState): PassiveBonuses {
  const bonuses: PassiveBonuses = {
    gatherSpeedBonus: 0,
    smithingSpeedBonus: 0,
    alchemySpeedBonus: 0,
    farmGrowthBonus: 0,
    farmYieldBonus: 0,
    auraBoost: 0,
    combatAtkMul: 0,
    drBonus: 0,
    maxHpBonus: 0,
    preserveBonus: 0,
    doubleBonus: 0,
    combatXpBonus: 0,
    daoHeartBonus: 0,
    spiritPowerBonus: 0,
    activeTechniques: []
  }
  for (const id of player.techniques ?? []) {
    const def = TECHNIQUE_BY_ID[id]
    if (!def) continue
    bonuses.activeTechniques.push(id)
    applyTechniqueEffect(bonuses, def.effect)
  }
  return bonuses
}

export function getPassiveBonuses(player: PlayerState, armory?: ArmoryState): PassiveBonuses {
  const bonuses = getTechniqueBonuses(player)
  const codex = getCodexBonuses(player)
  bonuses.combatAtkMul += codex.combatAtkMul
  bonuses.drBonus += codex.drBonus
  bonuses.maxHpBonus += codex.maxHpBonus
  bonuses.farmGrowthBonus += codex.farmGrowthBonus
  bonuses.farmYieldBonus += codex.farmYieldBonus
  bonuses.combatXpBonus += codex.combatXpBonus
  bonuses.preserveBonus += codex.preserveBonus

  const kin = getKinBonuses(armory)
  bonuses.farmGrowthBonus += kin.farmGrowthBonus
  bonuses.farmYieldBonus += kin.farmYieldBonus
  bonuses.smithingSpeedBonus += kin.smithingSpeedBonus
  bonuses.alchemySpeedBonus += kin.alchemySpeedBonus
  bonuses.preserveBonus += kin.preserveBonus
  bonuses.combatAtkMul += kin.assistAtkBonus

  const pathBonus = getAscensionPathBonuses(player.ascensionPath)
  bonuses.combatAtkMul += pathBonus.combatAtkMul
  bonuses.combatXpBonus += pathBonus.combatXpBonus
  bonuses.alchemySpeedBonus += pathBonus.alchemySpeedBonus
  bonuses.farmYieldBonus += pathBonus.farmYieldBonus
  bonuses.smithingSpeedBonus += pathBonus.smithingSpeedBonus
  bonuses.preserveBonus += pathBonus.preserveBonus

  const nurture = getCoreNurtureEffects(armory)
  if (nurture.globalBonus > 0) {
    bonuses.gatherSpeedBonus += nurture.globalBonus
    bonuses.smithingSpeedBonus += nurture.globalBonus
    bonuses.alchemySpeedBonus += nurture.globalBonus
    bonuses.farmGrowthBonus += nurture.globalBonus
    bonuses.combatAtkMul += nurture.globalBonus
    bonuses.drBonus += nurture.globalBonus
  }

  bonuses.daoHeartBonus = computeDaoHeartBonus(player.daoHeart ?? 0)
  bonuses.spiritPowerBonus = computeSpiritPowerBonus(player.spiritPower ?? 0)
  bonuses.combatAtkMul += bonuses.daoHeartBonus
  bonuses.combatXpBonus += bonuses.daoHeartBonus
  return bonuses
}

export function getPoolRatio(player: PlayerState, skill: SkillId): number {
  const cap = getMasteryPoolCap(skill)
  if (cap <= 0) return 0
  return Math.min(1, Math.max(0, (player.skills[skill]?.poolXp ?? 0) / cap))
}

export function getMasteryBonuses(
  player: PlayerState,
  skill: SkillId,
  recipeId?: string,
  armory?: ArmoryState
) {
  const poolRatio = getPoolRatio(player, skill)
  const masteryLevel = recipeId ? levelFromXp(player.mastery[recipeId] ?? 0) : 1
  const passive = getPassiveBonuses(player, armory)

  const poolMasteryXpBonus = poolRatio >= 0.1 ? 0.05 : 0
  const poolPreserveBonus = (skill === 'smithing' || skill === 'alchemy') && poolRatio >= 0.25 ? 0.05 : 0
  const poolSpeedBonus =
    (skill === 'smithing' ||
      skill === 'alchemy' ||
      skill === 'farming' ||
      skill === 'woodcutting' ||
      skill === 'fishing') &&
    poolRatio >= 0.5
      ? 0.1
      : 0
  const poolDoubleBonus =
    (skill === 'smithing' || skill === 'alchemy' || skill === 'farming') && poolRatio >= 0.95 ? 0.1 : 0

  const rockBonusHp = skill === 'mining' && poolRatio >= 0.25 ? 1 : 0
  const gemChanceBonus =
    (skill === 'mining' && poolRatio >= 0.5) || (skill === 'fishing' && poolRatio >= 0.25) ? 0.05 : 0
  const miningExtraOre = skill === 'mining' && poolRatio >= 0.95 ? 1 : 0
  const gatheringExtra =
    (skill === 'woodcutting' || skill === 'fishing') && poolRatio >= 0.95 ? 1 : 0
  const farmSeedBonus = skill === 'farming' && poolRatio >= 0.25 ? 0.05 : 0
  const seedDropBonus = skill === 'woodcutting' && poolRatio >= 0.25 ? 0.05 : 0

  const preserveChance =
    skill === 'smithing' || skill === 'alchemy'
      ? Math.min(0.8, masteryLevel * 0.002 + poolPreserveBonus + passive.preserveBonus)
      : 0
  const doubleChance = Math.min(
    0.8,
    Math.floor(masteryLevel / 10) * 0.02 + poolDoubleBonus + passive.doubleBonus
  )

  return {
    poolRatio,
    masteryLevel,
    poolMasteryXpBonus,
    poolPreserveBonus,
    poolSpeedBonus,
    poolDoubleBonus,
    rockBonusHp,
    gemChanceBonus,
    miningExtraOre,
    gatheringExtra,
    farmSeedBonus,
    seedDropBonus,
    preserveChance,
    doubleChance
  }
}

export function getEffectiveAuraSpeedBonus(player: PlayerState, auraSpeedBonus: number): number {
  const aura = Math.max(0, Math.min(0.4, Number.isFinite(auraSpeedBonus) ? auraSpeedBonus : 0))
  if (aura <= 0) return 0
  const passive = getPassiveBonuses(player)
  return aura * (1 + Math.max(0, passive.auraBoost))
}

export function getEffectiveSkillSpeedMul(
  player: PlayerState,
  skill: ActiveSkillId,
  auraSpeedBonus: number,
  gridHaste: number = 0,
  armory?: ArmoryState
): number {
  const passive = getPassiveBonuses(player, armory)
  const mastery = getMasteryBonuses(player, skill, undefined, armory)
  const aura = getEffectiveAuraSpeedBonus(player, auraSpeedBonus)
  let skillBonus = passive.spiritPowerBonus
  const pathBonus = getAscensionPathBonuses(player.ascensionPath)
  if (skill === 'mining' || skill === 'woodcutting' || skill === 'fishing') {
    skillBonus += passive.gatherSpeedBonus + (skill === 'mining' ? pathBonus.miningSpeedBonus : 0)
  } else if (skill === 'smithing') {
    skillBonus += passive.smithingSpeedBonus
  } else if (skill === 'alchemy') {
    skillBonus += passive.alchemySpeedBonus
  }
  return (
    (1 + aura) *
    (1 + mastery.poolSpeedBonus) *
    (1 + Math.max(0, gridHaste)) *
    (1 + skillBonus)
  )
}

export function computeStats(
  player: PlayerState,
  combatStyle: CombatStyle,
  auraSpeedBonus: number,
  armory?: ArmoryState,
  target?: CombatTargetInfo
): ComputedStats {
  const attackLevel = levelFromXp(player.combatSkills.attack.xp)
  const strengthLevel = levelFromXp(player.combatSkills.strength.xp)
  const defenseLevel = levelFromXp(player.combatSkills.defense.xp)
  const hitpointsLevel = levelFromXp(player.combatSkills.hitpoints.xp)
  const combatLevel = computeCombatLevel(player)
  const realm = getRealmInfo(combatLevel)
  const passive = getPassiveBonuses(player, armory)
  const maxHp = Math.floor(hitpointsLevel * 10 * (1 + passive.maxHpBonus))

  let atkBonus = 0
  let strBonus = 0
  let defBonus = 0
  let dr = 0
  let speedDeltaMs = 0

  const slots: EquipSlot[] = ['weapon', 'armor', 'shield', 'accessory', 'helmet', 'boots']
  const activePresetCoreUid = armory ? (armory.presets[armory.activePresetIndex]?.coreWeaponUid ?? null) : null
  const coreWeaponItem = activePresetCoreUid
    ? armory!.items.find((it) => it.uid === activePresetCoreUid) ?? null
    : null
  let weaponDefId: string | null = null
  if (coreWeaponItem) {
    weaponDefId = coreWeaponItem.defId
  } else if (player.equipment.weapon) {
    const parsed = getItemDef(player.equipment.weapon)
    weaponDefId = parsed?.baseId ?? null
  }
  const weaponBaseDef = weaponDefId ? getItemDef(weaponDefId) : null
  const coreNurture = getCoreNurtureEffects(armory)
  const playerElement: ElementType | null = getEffectiveCoreElement(
    getCoreWeaponItem(armory),
    weaponBaseDef?.element ?? null
  )
  const playerCombatClass: CombatClass = weaponBaseDef?.combatClass ?? 'melee'

  for (const slot of slots) {
    // When armory is present and a core weapon is assigned, the core weapon overrides the
    // legacy weapon slot (which is kept synced for display).
    let itemId = player.equipment[slot]
    if (slot === 'weapon' && armory) {
      itemId = coreWeaponItem
        ? makeItemVariant(coreWeaponItem.defId, coreWeaponItem.quality)
        : (player.equipment.weapon ?? null)
    }
    if (!itemId) continue
    const def = getItemDef(itemId)
    if (!def) continue
    atkBonus += def.atkBonus ?? 0
    strBonus += def.strBonus ?? 0
    defBonus += def.defBonus ?? 0
    dr += def.dr ?? 0
    speedDeltaMs += def.speedDeltaMs ?? 0
  }

  // Active guard pill grants +5% DR while charges remain
  if (player.activePotion && player.activePotion.charges > 0) {
    const potDef = getItemDef(player.activePotion.itemId)
    if (potDef?.potionKind === 'turtle_guard' && !target?.disablePotion) {
      dr += 0.05
    }
  }
  const pathBonus = getAscensionPathBonuses(player.ascensionPath)
  const guardianAuras = armory
    ? getGuardianAuras(armory)
    : { normalAura: 0, magnaAura: 0, elementBonus: 0 }
  const kinBonuses = getKinBonuses(armory)
  const gridSummary: GridSummary = armory
    ? evaluateGrid(armory, {
        normalAura: guardianAuras.normalAura + kinBonuses.assistNormalAura + pathBonus.normalAuraBonus,
        magnaAura: guardianAuras.magnaAura + kinBonuses.assistMagnaAura + pathBonus.magnaAuraBonus,
        elementMul: 1 + guardianAuras.elementBonus
      })
    : createEmptyGridSummary()
  dr = Math.min(0.75, Math.max(0, dr) + gridSummary.gridDr + passive.drBonus)

  // Combat style grants +3 effective stat
  const effAtk = attackLevel + (combatStyle === 'attack' ? 3 : 0) + 8
  const effStr = strengthLevel + (combatStyle === 'strength' ? 3 : 0) + 8
  const effDef = defenseLevel + (combatStyle === 'defense' ? 3 : 0) + 8

  const elemMatchupMul = getElementMultiplier(playerElement, target?.element ?? null)
  const classMatchupMul = getCombatClassMultiplier(playerCombatClass, target?.combatClass ?? null)
  const classHitMul = getCombatClassHitMultiplier(playerCombatClass, target?.combatClass ?? null)
  const elementStageMul = elemMatchupMul * classMatchupMul * gridSummary.elementMul
  const totalAtkMul = composeAtkMultiplier({
    base: 1,
    normal: gridSummary.normalAtkMul,
    magna: gridSummary.magnaAtkMul,
    ex: gridSummary.exAtkMul,
    element: elementStageMul,
    focus: 1
  })
  const combatAtkMul = 1 + Math.max(0, passive.combatAtkMul) + coreNurture.atkMulBonus
  const effAtkHit = effAtk * combatAtkMul
  const effStrHit = effStr * totalAtkMul * combatAtkMul
  const strBonusHit = strBonus * totalAtkMul * combatAtkMul

  // Melvor Idle Max Hit & Accuracy/Evasion formulas (x10 HP scale)
  const maxHit = Math.max(
    1,
    Math.floor((2.2 + effStrHit / 10 + ((effStrHit + 17) * strBonusHit) / 640) * 10)
  )
  const accuracyRating = effAtkHit * (atkBonus + 64) * classHitMul
  const evasionRating = effDef * (defBonus + 64)

  const aura = Math.max(0, Math.min(0.4, Number.isFinite(auraSpeedBonus) ? auraSpeedBonus : 0))
  const speedMul = 1 + aura * (1 + Math.max(0, passive.auraBoost))
  const livingSpeedMul = speedMul * (1 + gridSummary.gridHaste)
  const attackIntervalMs = Math.max(800, Math.round((BASE_PLAYER_ATTACK_INTERVAL_MS + speedDeltaMs) / speedMul))

  const miningMod = getMasteryBonuses(player, 'mining', undefined, armory)
  const smithMod = getMasteryBonuses(player, 'smithing', undefined, armory)
  const alcMod = getMasteryBonuses(player, 'alchemy', undefined, armory)
  const woodMod = getMasteryBonuses(player, 'woodcutting', undefined, armory)
  const fishMod = getMasteryBonuses(player, 'fishing', undefined, armory)
  const farmMod = getMasteryBonuses(player, 'farming', undefined, armory)
  const gatherPassive = (1 + passive.spiritPowerBonus) * (1 + passive.gatherSpeedBonus)
  const farmingPassive = 1 + passive.farmGrowthBonus + passive.spiritPowerBonus

  return {
    combatLevel,
    realmTitle: realm.title,
    realmOps: realm.ops,
    maxHp,
    attackLevel,
    strengthLevel,
    defenseLevel,
    hitpointsLevel,
    attackIntervalMs,
    accuracyRating,
    evasionRating,
    maxHit,
    dr,
    speedMul,
    preserveBonus: smithMod.poolPreserveBonus + passive.preserveBonus,
    doubleBonus: smithMod.poolDoubleBonus + passive.doubleBonus,
    miningSpeedMul: livingSpeedMul * gatherPassive * (1 + pathBonus.miningSpeedBonus),
    smithingSpeedMul: livingSpeedMul * (1 + smithMod.poolSpeedBonus) * (1 + passive.spiritPowerBonus + passive.smithingSpeedBonus),
    alchemySpeedMul: livingSpeedMul * (1 + alcMod.poolSpeedBonus) * (1 + passive.spiritPowerBonus + passive.alchemySpeedBonus),
    woodcuttingSpeedMul: livingSpeedMul * (1 + woodMod.poolSpeedBonus) * gatherPassive,
    fishingSpeedMul: livingSpeedMul * (1 + fishMod.poolSpeedBonus) * gatherPassive,
    farmGrowthMul: (1 + farmMod.poolSpeedBonus) * farmingPassive,
    farmYieldBonus: passive.farmYieldBonus + passive.spiritPowerBonus,
    miningExtraOre: miningMod.miningExtraOre,
    rockBonusHp: miningMod.rockBonusHp,
    gemChanceBonus: miningMod.gemChanceBonus,
    combatAtkMul: Math.max(0, passive.combatAtkMul),
    maxHpBonus: passive.maxHpBonus,
    drBonus: passive.drBonus,
    daoHeartBonus: passive.daoHeartBonus,
    spiritPowerBonus: passive.spiritPowerBonus,
    techniqueSlots: getTechniqueSlotCount(combatLevel),
    codexTitles: getCodexTitles(player),
    gridSummary,
    playerElement,
    playerCombatClass,
    elementMul: elementStageMul,
    stationCap: getStationCapByCombatLevel(combatLevel),
    nurtureBurstBonus: coreNurture.burstDmgBonus,
    nurtureAtkBonus: coreNurture.atkMulBonus,
    nurtureGlobalBonus: coreNurture.globalBonus,
    nurtureShieldBonus: coreNurture.shieldBreakAndBonus,
    immortalBoneBonus: immortalBoneXpBonus(player.ascensionCount ?? 0),
    ascensionPath: player.ascensionPath ?? null,
    ascensionCount: player.ascensionCount ?? 0
  }
}
