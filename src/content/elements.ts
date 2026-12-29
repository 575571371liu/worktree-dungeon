export type ElementType = 'fire' | 'water' | 'earth' | 'wind' | 'light' | 'dark'
export type WeaponKind = 'sword' | 'staff' | 'bow' | 'axe' | 'spear' | 'fist'

export const ELEMENTS: readonly ElementType[] = ['fire', 'water', 'earth', 'wind', 'light', 'dark']
export const WEAPON_KINDS: readonly WeaponKind[] = ['sword', 'staff', 'bow', 'axe', 'spear', 'fist']
export const ELEMENT_META: Record<ElementType, { zh: string; en: string }> = {
  fire: { zh: '火', en: 'Fire' }, water: { zh: '水', en: 'Water' },
  earth: { zh: '土', en: 'Earth' }, wind: { zh: '风', en: 'Wind' },
  light: { zh: '光', en: 'Light' }, dark: { zh: '暗', en: 'Dark' }
}
export const WEAPON_KIND_META: Record<WeaponKind, { zh: string; en: string }> = {
  sword: { zh: '剑', en: 'Sword' }, staff: { zh: '杖', en: 'Staff' },
  bow: { zh: '弓', en: 'Bow' }, axe: { zh: '斧', en: 'Axe' },
  spear: { zh: '枪', en: 'Spear' }, fist: { zh: '格斗', en: 'Fist' }
}
export const TERMS = {
  normal: { zh: '常规', en: 'Normal' }, lord: { zh: '领主', en: 'Lord' },
  relic: { zh: '遗物', en: 'Relic' }, crit: { zh: '暴击率', en: 'Critical rate' },
  cap: { zh: '伤害上限', en: 'Damage cap' }, trueDamage: { zh: '附加真伤', en: 'Supplemental damage' }
} as const
const ADVANTAGE: Record<ElementType, ElementType> = {
  fire: 'wind', wind: 'earth', earth: 'water', water: 'fire', light: 'dark', dark: 'light'
}
export function elementMultiplier(attacker: ElementType, defender: ElementType): number {
  if (ADVANTAGE[attacker] === defender) return 1.5
  if (ADVANTAGE[defender] === attacker) return 0.75
  return 1
}
