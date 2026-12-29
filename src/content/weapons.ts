import type { ElementType, WeaponKind } from './elements'
export type WeaponSeries = 'lord1' | 'dragonkin' | 'seraphic' | 'lord2' | 'ancient_dragon' | 'relic' | 'primal' | 'lord3' | 'ultimate' | 'type_boost' | 'mastery_relic'
export type WeaponStats = {
  normal?: number; lord?: number; relic?: number; highHp?: number; lowHp?: number
  lowHpDefense?: number; elemental?: number; perTurn?: number; crit?: number
  hp?: number; cap?: number; trueDamage?: number; double?: number; triple?: number
  echo?: number; seraphic?: boolean; lordAmplify?: number
}
export type WeaponDefinition = {
  id: string; name: string; element: ElementType; kind: WeaponKind; series: WeaponSeries
  attack: number; stats: WeaponStats
}
export const WEAPONS: readonly WeaponDefinition[] = [
  { id: 'starter_sword', name: '练习剑', element: 'fire', kind: 'sword', series: 'primal', attack: 100, stats: { normal: .10 } },
  { id: 'fire_lord_sword', name: '烈焰领主剑', element: 'fire', kind: 'sword', series: 'lord1', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'water_lord_spear', name: '潮汐领主枪', element: 'water', kind: 'spear', series: 'lord1', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'earth_lord_axe', name: '岩石领主斧', element: 'earth', kind: 'axe', series: 'lord1', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'wind_lord_bow', name: '疾风领主弓', element: 'wind', kind: 'bow', series: 'lord1', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'light_lord_staff', name: '曙光领主杖', element: 'light', kind: 'staff', series: 'lord1', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'dark_lord_fist', name: '暮影领主拳', element: 'dark', kind: 'fist', series: 'lord1', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'dragon_sword', name: '龙裔长剑', element: 'fire', kind: 'sword', series: 'dragonkin', attack: 155, stats: { normal: .18, hp: .18 } },
  { id: 'dragon_staff', name: '龙裔法杖', element: 'water', kind: 'staff', series: 'dragonkin', attack: 150, stats: { normal: .16, hp: .20 } },
  { id: 'fire_bane', name: '烈焰克制神器', element: 'fire', kind: 'sword', series: 'seraphic', attack: 145, stats: { hp: .10, seraphic: true } },
  { id: 'water_bane', name: '潮汐克制神器', element: 'water', kind: 'spear', series: 'seraphic', attack: 145, stats: { hp: .10, seraphic: true } },
  { id: 'lord2_sword', name: '进阶领主剑', element: 'fire', kind: 'sword', series: 'lord2', attack: 160, stats: { lord: .12, crit: .20, highHp: .10 } },
  { id: 'lord2_bow', name: '进阶领主弓', element: 'wind', kind: 'bow', series: 'lord2', attack: 160, stats: { lord: .12, crit: .20, cap: .05 } },
  { id: 'ancient_axe', name: '古龙战斧', element: 'earth', kind: 'axe', series: 'ancient_dragon', attack: 180, stats: { trueDamage: 30, lowHpDefense: .20, perTurn: .03 } },
  { id: 'relic_fist', name: '遗物拳套', element: 'dark', kind: 'fist', series: 'relic', attack: 170, stats: { relic: .20, double: .10, triple: .05, echo: .20 } },
  { id: 'primal_spear', name: '传说长枪', element: 'light', kind: 'spear', series: 'primal', attack: 175, stats: { normal: .15, highHp: .12 } },
  { id: 'lord3_staff', name: '觉醒领主杖', element: 'water', kind: 'staff', series: 'lord3', attack: 185, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'ultimate_sword', name: '终极神剑', element: 'fire', kind: 'sword', series: 'ultimate', attack: 200, stats: { normal: .16, cap: .10 } },
  { id: 'type_bow', name: '同类强化弓', element: 'wind', kind: 'bow', series: 'type_boost', attack: 180, stats: { triple: .08, cap: .05 } },
  { id: 'mastery_staff', name: '精通法杖', element: 'dark', kind: 'staff', series: 'mastery_relic', attack: 180, stats: { relic: .16, elemental: .08 } }
]
export const WEAPON_BY_ID: Readonly<Record<string, WeaponDefinition>> = Object.fromEntries(WEAPONS.map(w => [w.id, w]))
