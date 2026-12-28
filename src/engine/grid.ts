import { getGridSkillForGear } from '../content/grid'
import type { ArmoryState, GridSummary, QualityTier } from '../protocol'

export const MAX_STAR = 4
export const MAX_SKILL_LEVEL = 15
export const SKILL_LEVEL_BY_QUALITY: Record<QualityTier, number> = {
  common: 1,
  spirit: 3,
  treasure: 5,
  immortal: 7
}

export const SOFT_CAP_THRESHOLD = 1.5
export const GRID_DR_CAP = 0.15
export const GRID_HASTE_CAP = 0.3
export const GRID_CRIT_CAP = 0.75
export const GRID_REGEN_CAP = 20
export const GRID_SHIELD_BREAK_CAP = 1
export const GRID_DOUBLE_STRIKE_CAP = 0.5
export const GRID_LOOT_CAP = 0.5

export type GridAuras = {
  normalAura?: number
  magnaAura?: number
  elementMul?: number
}

export function getInitialSkillLevel(quality: QualityTier): number {
  return SKILL_LEVEL_BY_QUALITY[quality] ?? 1
}

export function getSkillLevelCap(quality: QualityTier, star: number): number {
  const initLv = getInitialSkillLevel(quality)
  const safeStar = Math.max(0, Math.min(MAX_STAR, Math.floor(star)))
  return Math.min(MAX_SKILL_LEVEL, Math.max(initLv, 3 + safeStar * 3))
}

export function applySoftCap(x: number): number {
  const safe = Math.max(0, x)
  return safe <= SOFT_CAP_THRESHOLD ? safe : SOFT_CAP_THRESHOLD + (safe - SOFT_CAP_THRESHOLD) * 0.5
}

export function createEmptyGridSummary(): GridSummary {
  return {
    normalAtkMul: 1,
    magnaAtkMul: 1,
    exAtkMul: 1,
    elementMul: 1,
    totalAtkMul: 1,
    gridDr: 0,
    gridHaste: 0,
    critChance: 0,
    regenPerSec: 0,
    shieldBreak: 0,
    doubleStrikeChance: 0,
    lootBonus: 0
  }
}

export function evaluatePresetGrid(armory: ArmoryState, presetIndex: number, auras: GridAuras = {}): GridSummary {
  const preset = armory.presets[presetIndex] ?? armory.presets[0]
  if (!preset) return createEmptyGridSummary()

  const normalAura = Math.max(-0.9, auras.normalAura ?? 0)
  const magnaAura = Math.max(-0.9, auras.magnaAura ?? 0)
  const elementMul = Math.max(0, auras.elementMul ?? 1)

  const byUid = new Map(armory.items.map((it) => [it.uid, it]))
  const seen = new Set<string>()
  const uids: string[] = []
  if (preset.coreWeaponUid) uids.push(preset.coreWeaponUid)
  for (const uid of preset.gridUids) {
    if (uid) uids.push(uid)
  }

  let sumNormalAtk = 0
  let sumMagnaAtk = 0
  let sumExAtk = 0
  let sumDr = 0
  let sumHaste = 0
  let sumCrit = 0
  let sumRegen = 0
  let sumBreak = 0
  let sumChain = 0
  let sumLoot = 0

  for (const uid of uids) {
    if (seen.has(uid)) continue
    seen.add(uid)
    const item = byUid.get(uid)
    if (!item) continue
    const skill = getGridSkillForGear(item.defId, item.variantId)
    const cap = getSkillLevelCap(item.quality, item.star)
    const level = Math.max(1, Math.min(MAX_SKILL_LEVEL, cap, Math.floor(item.skillLv)))
    const raw = level * skill.perLevel
    const value = skill.cap !== undefined ? Math.min(skill.cap, raw) : raw

    switch (skill.kind) {
      case 'atk':
        if (skill.zone === 'normal') sumNormalAtk += value
        else if (skill.zone === 'magna') sumMagnaAtk += value
        else sumExAtk += value
        break
      case 'dr':
        sumDr += value
        break
      case 'crit':
        sumCrit += value
        break
      case 'regen':
        sumRegen += value
        break
      case 'haste':
        sumHaste += value
        break
      case 'shieldBreak':
        sumBreak += value
        break
      case 'doubleStrike':
        sumChain += value
        break
      case 'loot':
        sumLoot += value
        break
    }
  }

  const normalAtkMul = 1 + applySoftCap(sumNormalAtk * (1 + normalAura))
  const magnaAtkMul = 1 + applySoftCap(sumMagnaAtk * (1 + magnaAura))
  const exAtkMul = 1 + Math.max(0, sumExAtk)
  const totalAtkMul = normalAtkMul * magnaAtkMul * exAtkMul * elementMul

  return {
    normalAtkMul,
    magnaAtkMul,
    exAtkMul,
    elementMul,
    totalAtkMul,
    gridDr: Math.min(GRID_DR_CAP, Math.max(0, sumDr)),
    gridHaste: Math.min(GRID_HASTE_CAP, Math.max(0, sumHaste)),
    critChance: Math.min(GRID_CRIT_CAP, Math.max(0, sumCrit)),
    regenPerSec: Math.min(GRID_REGEN_CAP, Math.max(0, sumRegen)),
    shieldBreak: Math.min(GRID_SHIELD_BREAK_CAP, Math.max(0, sumBreak)),
    doubleStrikeChance: Math.min(GRID_DOUBLE_STRIKE_CAP, Math.max(0, sumChain)),
    lootBonus: Math.min(GRID_LOOT_CAP, Math.max(0, sumLoot))
  }
}

export function evaluateGrid(armory: ArmoryState, auras: GridAuras = {}): GridSummary {
  return evaluatePresetGrid(armory, armory.activePresetIndex, auras)
}
