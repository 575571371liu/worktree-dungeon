import type { ElementType, WeaponKind } from './elements'

export type WeaponSeries =
  | 'lord1'
  | 'dragonkin'
  | 'seraphic'
  | 'lord2'
  | 'ancient_dragon'
  | 'relic'
  | 'primal'
  | 'lord3'
  | 'ultimate'
  | 'type_boost'
  | 'mastery_relic'

export type WeaponRarity = 'r' | 'sr' | 'ssr'

export type CraftRecipe = {
  stage: number
  gold: number
  materials: Record<string, number>
}

export type WeaponStats = {
  normal?: number; lord?: number; relic?: number; highHp?: number; lowHp?: number
  lowHpDefense?: number; elemental?: number; perTurn?: number; crit?: number
  hp?: number; cap?: number; trueDamage?: number; double?: number; triple?: number
  echo?: number; seraphic?: boolean; lordAmplify?: number
}

export type WeaponDefinition = {
  id: string
  name: string
  opsName: string
  element: ElementType
  kind: WeaponKind
  series: WeaponSeries
  rarity: WeaponRarity
  attack: number
  stats: WeaponStats
  craftRecipe?: CraftRecipe
}

export const WEAPON_SERIES_META: Record<WeaponSeries, { zh: string; en: string }> = {
  lord1: { zh: '初阶领主', en: 'Lord T1' },
  dragonkin: { zh: '龙裔', en: 'Dragonkin' },
  seraphic: { zh: '克制神器', en: 'Bane' },
  lord2: { zh: '高阶领主', en: 'Lord T2' },
  ancient_dragon: { zh: '古龙共鸣', en: 'Ancient' },
  relic: { zh: '遗物', en: 'Relic' },
  primal: { zh: '传说', en: 'Legend' },
  lord3: { zh: '觉醒领主', en: 'Lord T3' },
  ultimate: { zh: '终末核心', en: 'Ultimate' },
  type_boost: { zh: '类型特化', en: 'Type' },
  mastery_relic: { zh: '武器精通', en: 'Mastery' }
}

export const WEAPONS: readonly WeaponDefinition[] = [
  // === 1. 初始与常规/传说系列 (primal: 6, incl. starter weapons) ===
  { id: 'starter_sword', name: '练习剑', opsName: 'Training Sword', element: 'fire', kind: 'sword', series: 'primal', rarity: 'r', attack: 100, stats: { normal: .10 } },
  { id: 'starter_staff', name: '练习法杖', opsName: 'Training Staff', element: 'water', kind: 'staff', series: 'primal', rarity: 'r', attack: 100, stats: { normal: .10 } },
  { id: 'starter_bow', name: '练习短弓', opsName: 'Training Bow', element: 'wind', kind: 'bow', series: 'primal', rarity: 'r', attack: 100, stats: { normal: .10 } },
  { id: 'primal_spear', name: '传说长枪', opsName: 'Legend Spear', element: 'light', kind: 'spear', series: 'primal', rarity: 'ssr', attack: 175, stats: { normal: .15, highHp: .12 } },
  { id: 'primal_blade', name: '圣耀长剑', opsName: 'Radiant Blade', element: 'fire', kind: 'sword', series: 'primal', rarity: 'ssr', attack: 176, stats: { normal: .16, lowHp: .10, crit: .08 } },
  { id: 'primal_bow', name: '翠风长弓', opsName: 'Gale Legend Bow', element: 'wind', kind: 'bow', series: 'primal', rarity: 'ssr', attack: 174, stats: { normal: .15, double: .08, cap: .04 } },

  // === 2. 初阶领主系列 (lord1: 12 = 6 elements x 2) ===
  { id: 'fire_lord_sword', name: '烈焰领主剑', opsName: 'Fire Lord Sword', element: 'fire', kind: 'sword', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'fire_lord_axe', name: '烈焰领主斧', opsName: 'Fire Lord Axe', element: 'fire', kind: 'axe', series: 'lord1', rarity: 'sr', attack: 128, stats: { lord: .12, lowHp: .08 } },
  { id: 'water_lord_spear', name: '潮汐领主枪', opsName: 'Water Lord Spear', element: 'water', kind: 'spear', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'water_lord_staff', name: '潮汐领主杖', opsName: 'Water Lord Staff', element: 'water', kind: 'staff', series: 'lord1', rarity: 'sr', attack: 122, stats: { lord: .12, hp: .06 } },
  { id: 'earth_lord_axe', name: '岩石领主斧', opsName: 'Earth Lord Axe', element: 'earth', kind: 'axe', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'earth_lord_fist', name: '岩石领主拳', opsName: 'Earth Lord Fist', element: 'earth', kind: 'fist', series: 'lord1', rarity: 'sr', attack: 126, stats: { lord: .12, lowHp: .08 } },
  { id: 'wind_lord_bow', name: '疾风领主弓', opsName: 'Wind Lord Bow', element: 'wind', kind: 'bow', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'wind_lord_spear', name: '疾风领主枪', opsName: 'Wind Lord Spear', element: 'wind', kind: 'spear', series: 'lord1', rarity: 'sr', attack: 124, stats: { lord: .12, hp: .05 } },
  { id: 'light_lord_staff', name: '曙光领主杖', opsName: 'Light Lord Staff', element: 'light', kind: 'staff', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, hp: .05 } },
  { id: 'light_lord_sword', name: '曙光领主剑', opsName: 'Light Lord Sword', element: 'light', kind: 'sword', series: 'lord1', rarity: 'sr', attack: 127, stats: { lord: .12, highHp: .06 } },
  { id: 'dark_lord_fist', name: '暮影领主拳', opsName: 'Dark Lord Fist', element: 'dark', kind: 'fist', series: 'lord1', rarity: 'sr', attack: 125, stats: { lord: .12, lowHp: .08 } },
  { id: 'dark_lord_bow', name: '暮影领主弓', opsName: 'Dark Lord Bow', element: 'dark', kind: 'bow', series: 'lord1', rarity: 'sr', attack: 126, stats: { lord: .12, hp: .05 } },

  // === 3. 龙裔系列 (dragonkin: 6 = 6 elements x 1) ===
  { id: 'dragon_sword', name: '龙裔长剑', opsName: 'Dragonkin Sword', element: 'fire', kind: 'sword', series: 'dragonkin', rarity: 'ssr', attack: 155, stats: { normal: .18, hp: .18 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },
  { id: 'dragon_staff', name: '龙裔法杖', opsName: 'Dragonkin Staff', element: 'water', kind: 'staff', series: 'dragonkin', rarity: 'ssr', attack: 150, stats: { normal: .16, hp: .20 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },
  { id: 'dragon_axe', name: '龙裔重斧', opsName: 'Dragonkin Axe', element: 'earth', kind: 'axe', series: 'dragonkin', rarity: 'ssr', attack: 158, stats: { normal: .18, hp: .16 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },
  { id: 'dragon_bow', name: '龙裔猎弓', opsName: 'Dragonkin Bow', element: 'wind', kind: 'bow', series: 'dragonkin', rarity: 'ssr', attack: 154, stats: { normal: .17, hp: .18 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },
  { id: 'dragon_spear', name: '龙裔圣枪', opsName: 'Dragonkin Spear', element: 'light', kind: 'spear', series: 'dragonkin', rarity: 'ssr', attack: 156, stats: { normal: .17, hp: .19 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },
  { id: 'dragon_fist', name: '龙裔重拳', opsName: 'Dragonkin Fist', element: 'dark', kind: 'fist', series: 'dragonkin', rarity: 'ssr', attack: 157, stats: { normal: .18, hp: .17 }, craftRecipe: { stage: 2, gold: 300, materials: { dragon_core: 3, basic: 5 } } },

  // === 4. 克制神器系列 (seraphic: 6 = 6 elements x 1) ===
  { id: 'fire_bane', name: '烈焰克制神器', opsName: 'Fire Bane Blade', element: 'fire', kind: 'sword', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },
  { id: 'water_bane', name: '潮汐克制神器', opsName: 'Water Bane Spear', element: 'water', kind: 'spear', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },
  { id: 'earth_bane', name: '岩石克制神器', opsName: 'Earth Bane Fist', element: 'earth', kind: 'fist', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },
  { id: 'wind_bane', name: '疾风克制神器', opsName: 'Wind Bane Bow', element: 'wind', kind: 'bow', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },
  { id: 'light_bane', name: '曙光克制神器', opsName: 'Light Bane Staff', element: 'light', kind: 'staff', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },
  { id: 'dark_bane', name: '暮影克制神器', opsName: 'Dark Bane Axe', element: 'dark', kind: 'axe', series: 'seraphic', rarity: 'ssr', attack: 145, stats: { hp: .10, seraphic: true }, craftRecipe: { stage: 2, gold: 250, materials: { lord_core: 3, dragon_core: 2 } } },

  // === 5. 高阶领主系列 (lord2: 12 = 6 elements x 2) ===
  { id: 'lord2_sword', name: '进阶领主剑', opsName: 'Fire Lord T2 Sword', element: 'fire', kind: 'sword', series: 'lord2', rarity: 'ssr', attack: 160, stats: { lord: .12, crit: .20, highHp: .10 } },
  { id: 'lord2_fire_staff', name: '炽炎领主杖', opsName: 'Fire Lord T2 Staff', element: 'fire', kind: 'staff', series: 'lord2', rarity: 'ssr', attack: 158, stats: { lord: .14, lowHp: .10, cap: .04 } },
  { id: 'lord2_water_bow', name: '深潮领主弓', opsName: 'Water Lord T2 Bow', element: 'water', kind: 'bow', series: 'lord2', rarity: 'ssr', attack: 160, stats: { lord: .12, crit: .20, hp: .08 } },
  { id: 'lord2_water_sword', name: '寒浪领主剑', opsName: 'Water Lord T2 Sword', element: 'water', kind: 'sword', series: 'lord2', rarity: 'ssr', attack: 162, stats: { lord: .14, highHp: .10, double: .06 } },
  { id: 'lord2_earth_axe', name: '山岳领主斧', opsName: 'Earth Lord T2 Axe', element: 'earth', kind: 'axe', series: 'lord2', rarity: 'ssr', attack: 162, stats: { lord: .12, crit: .20, hp: .10 } },
  { id: 'lord2_earth_spear', name: '玄岩领主枪', opsName: 'Earth Lord T2 Spear', element: 'earth', kind: 'spear', series: 'lord2', rarity: 'ssr', attack: 160, stats: { lord: .14, highHp: .08, lowHpDefense: .08 } },
  { id: 'lord2_bow', name: '进阶领主弓', opsName: 'Wind Lord T2 Bow', element: 'wind', kind: 'bow', series: 'lord2', rarity: 'ssr', attack: 160, stats: { lord: .12, crit: .20, cap: .05 } },
  { id: 'lord2_wind_fist', name: '岚影领主拳', opsName: 'Wind Lord T2 Fist', element: 'wind', kind: 'fist', series: 'lord2', rarity: 'ssr', attack: 159, stats: { lord: .14, triple: .06, echo: .08 } },
  { id: 'lord2_light_sword', name: '圣辉领主剑', opsName: 'Light Lord T2 Sword', element: 'light', kind: 'sword', series: 'lord2', rarity: 'ssr', attack: 162, stats: { lord: .12, crit: .20, highHp: .09 } },
  { id: 'lord2_light_staff', name: '晨曦领主杖', opsName: 'Light Lord T2 Staff', element: 'light', kind: 'staff', series: 'lord2', rarity: 'ssr', attack: 158, stats: { lord: .14, hp: .12, cap: .04 } },
  { id: 'lord2_dark_fist', name: '幽夜领主拳', opsName: 'Dark Lord T2 Fist', element: 'dark', kind: 'fist', series: 'lord2', rarity: 'ssr', attack: 162, stats: { lord: .12, crit: .18, lowHp: .12 } },
  { id: 'lord2_dark_spear', name: '暗陨领主枪', opsName: 'Dark Lord T2 Spear', element: 'dark', kind: 'spear', series: 'lord2', rarity: 'ssr', attack: 161, stats: { lord: .14, lowHpDefense: .10, cap: .04 } },

  // === 6. 古龙共鸣系列 (ancient_dragon: 6 = 6 elements x 1) ===
  { id: 'ancient_fire_sword', name: '炎古龙巨剑', opsName: 'Ancient Fire Sword', element: 'fire', kind: 'sword', series: 'ancient_dragon', rarity: 'ssr', attack: 180, stats: { trueDamage: 35, lowHpDefense: .15, perTurn: .03 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },
  { id: 'ancient_water_staff', name: '水古龙权杖', opsName: 'Ancient Water Staff', element: 'water', kind: 'staff', series: 'ancient_dragon', rarity: 'ssr', attack: 178, stats: { trueDamage: 32, lowHpDefense: .20, perTurn: .03 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },
  { id: 'ancient_axe', name: '古龙战斧', opsName: 'Ancient Earth Axe', element: 'earth', kind: 'axe', series: 'ancient_dragon', rarity: 'ssr', attack: 180, stats: { trueDamage: 30, lowHpDefense: .20, perTurn: .03 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },
  { id: 'ancient_wind_bow', name: '风古龙长弓', opsName: 'Ancient Wind Bow', element: 'wind', kind: 'bow', series: 'ancient_dragon', rarity: 'ssr', attack: 179, stats: { trueDamage: 34, double: .08, perTurn: .03 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },
  { id: 'ancient_light_spear', name: '光古龙圣枪', opsName: 'Ancient Light Spear', element: 'light', kind: 'spear', series: 'ancient_dragon', rarity: 'ssr', attack: 181, stats: { trueDamage: 32, highHp: .10, perTurn: .03 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },
  { id: 'ancient_dark_fist', name: '暗古龙重拳', opsName: 'Ancient Dark Fist', element: 'dark', kind: 'fist', series: 'ancient_dragon', rarity: 'ssr', attack: 182, stats: { trueDamage: 36, lowHp: .10, lowHpDefense: .18 }, craftRecipe: { stage: 4, gold: 800, materials: { ancient_core: 4, dragon_core: 3 } } },

  // === 7. 觉醒领主系列 (lord3: 6 = 6 elements x 1) ===
  { id: 'lord3_fire_axe', name: '觉醒烈焰斧', opsName: 'Awakened Fire Axe', element: 'fire', kind: 'axe', series: 'lord3', rarity: 'ssr', attack: 186, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'lord3_staff', name: '觉醒领主杖', opsName: 'Awakened Water Staff', element: 'water', kind: 'staff', series: 'lord3', rarity: 'ssr', attack: 185, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'lord3_earth_fist', name: '觉醒岩石拳', opsName: 'Awakened Earth Fist', element: 'earth', kind: 'fist', series: 'lord3', rarity: 'ssr', attack: 185, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'lord3_wind_bow', name: '觉醒疾风弓', opsName: 'Awakened Wind Bow', element: 'wind', kind: 'bow', series: 'lord3', rarity: 'ssr', attack: 184, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'lord3_light_sword', name: '觉醒曙光剑', opsName: 'Awakened Light Sword', element: 'light', kind: 'sword', series: 'lord3', rarity: 'ssr', attack: 186, stats: { lord: .15, lordAmplify: .20 } },
  { id: 'lord3_dark_spear', name: '觉醒暮影枪', opsName: 'Awakened Dark Spear', element: 'dark', kind: 'spear', series: 'lord3', rarity: 'ssr', attack: 186, stats: { lord: .15, lordAmplify: .20 } },

  // === 8. 终末核心系列 (ultimate: 6 = 6 elements x 1, supports gem2 & gem3) ===
  { id: 'ultimate_sword', name: '终极神剑', opsName: 'Ultimate Fire Sword', element: 'fire', kind: 'sword', series: 'ultimate', rarity: 'ssr', attack: 200, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },
  { id: 'ultimate_water_spear', name: '终末寒渊枪', opsName: 'Ultimate Water Spear', element: 'water', kind: 'spear', series: 'ultimate', rarity: 'ssr', attack: 200, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },
  { id: 'ultimate_earth_axe', name: '终末岩核斧', opsName: 'Ultimate Earth Axe', element: 'earth', kind: 'axe', series: 'ultimate', rarity: 'ssr', attack: 202, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },
  { id: 'ultimate_wind_bow', name: '终末疾风弓', opsName: 'Ultimate Wind Bow', element: 'wind', kind: 'bow', series: 'ultimate', rarity: 'ssr', attack: 199, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },
  { id: 'ultimate_light_staff', name: '终末圣辉杖', opsName: 'Ultimate Light Staff', element: 'light', kind: 'staff', series: 'ultimate', rarity: 'ssr', attack: 200, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },
  { id: 'ultimate_dark_fist', name: '终末暮影拳', opsName: 'Ultimate Dark Fist', element: 'dark', kind: 'fist', series: 'ultimate', rarity: 'ssr', attack: 202, stats: { normal: .16, cap: .10 }, craftRecipe: { stage: 5, gold: 1500, materials: { awakening_stone: 5, ancient_core: 3, gem_core: 1 } } },

  // === 9. 武器精通系列 (mastery_relic: 6 = 6 weapon kinds x 1) ===
  { id: 'mastery_sword', name: '精通圣剑', opsName: 'Mastery Sword', element: 'fire', kind: 'sword', series: 'mastery_relic', rarity: 'ssr', attack: 184, stats: { relic: .16, elemental: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },
  { id: 'mastery_staff', name: '精通法杖', opsName: 'Mastery Staff', element: 'dark', kind: 'staff', series: 'mastery_relic', rarity: 'ssr', attack: 180, stats: { relic: .16, elemental: .08 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },
  { id: 'mastery_bow', name: '精通猎弓', opsName: 'Mastery Bow', element: 'wind', kind: 'bow', series: 'mastery_relic', rarity: 'ssr', attack: 182, stats: { relic: .16, elemental: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },
  { id: 'mastery_axe', name: '精通战斧', opsName: 'Mastery Axe', element: 'earth', kind: 'axe', series: 'mastery_relic', rarity: 'ssr', attack: 186, stats: { relic: .16, elemental: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },
  { id: 'mastery_spear', name: '精通长枪', opsName: 'Mastery Spear', element: 'light', kind: 'spear', series: 'mastery_relic', rarity: 'ssr', attack: 184, stats: { relic: .16, elemental: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },
  { id: 'mastery_fist', name: '精通重拳', opsName: 'Mastery Fist', element: 'water', kind: 'fist', series: 'mastery_relic', rarity: 'ssr', attack: 183, stats: { relic: .16, elemental: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1200, materials: { genesis_core: 3, weapon_scrap: 20 } } },

  // === 10. 类型特化系列 (type_boost: 6 = 6 weapon kinds x 1) ===
  { id: 'type_sword', name: '剑道特化剑', opsName: 'Type Sword', element: 'fire', kind: 'sword', series: 'type_boost', rarity: 'ssr', attack: 182, stats: { triple: .07, echo: .12, cap: .05 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },
  { id: 'type_staff', name: '秘法特化杖', opsName: 'Type Staff', element: 'water', kind: 'staff', series: 'type_boost', rarity: 'ssr', attack: 178, stats: { cap: .08, elemental: .08, lowHpDefense: .10 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },
  { id: 'type_bow', name: '同类强化弓', opsName: 'Type Bow', element: 'wind', kind: 'bow', series: 'type_boost', rarity: 'ssr', attack: 180, stats: { triple: .08, cap: .05 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },
  { id: 'type_axe', name: '重斩特化斧', opsName: 'Type Axe', element: 'earth', kind: 'axe', series: 'type_boost', rarity: 'ssr', attack: 185, stats: { trueDamage: 25, lowHpDefense: .15, cap: .05 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },
  { id: 'type_spear', name: '突刺特化枪', opsName: 'Type Spear', element: 'light', kind: 'spear', series: 'type_boost', rarity: 'ssr', attack: 181, stats: { double: .12, triple: .06, cap: .04 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },
  { id: 'type_fist', name: '连环特化拳', opsName: 'Type Fist', element: 'dark', kind: 'fist', series: 'type_boost', rarity: 'ssr', attack: 182, stats: { triple: .09, echo: .15 }, craftRecipe: { stage: 5, gold: 1000, materials: { endless_core: 3, soul: 4 } } },

  // === 11. 遗物限定系列 (relic: 3) ===
  { id: 'relic_fist', name: '遗物拳套', opsName: 'Relic Fist', element: 'dark', kind: 'fist', series: 'relic', rarity: 'ssr', attack: 170, stats: { relic: .20, double: .10, triple: .05, echo: .20 } },
  { id: 'relic_sword', name: '遗物圣剑', opsName: 'Relic Sword', element: 'light', kind: 'sword', series: 'relic', rarity: 'ssr', attack: 172, stats: { relic: .22, double: .08, cap: .04 } },
  { id: 'relic_axe', name: '遗物巨斧', opsName: 'Relic Axe', element: 'earth', kind: 'axe', series: 'relic', rarity: 'ssr', attack: 174, stats: { relic: .22, lowHp: .10, trueDamage: 20 } }
]

export const WEAPON_BY_ID: Readonly<Record<string, WeaponDefinition>> = Object.fromEntries(WEAPONS.map(w => [w.id, w]))
