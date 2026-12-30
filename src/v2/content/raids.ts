import type { ElementType } from '../../content/elements'
import type { V2CancelRule } from '../protocol'

export type RaidTier = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type EndlessAffixId = 'iron_skin' | 'frenzy' | 'ward' | 'surge'

export type EndlessAffixDef = {
  id: EndlessAffixId
  name: string
  opsName: string
  hpMult: number
  atkMult: number
  startCharge: number
  buff?: string
}

export const ENDLESS_AFFIXES: readonly EndlessAffixDef[] = [
  { id: 'iron_skin', name: '铁壁护甲', opsName: 'Iron shell', hpMult: 1, atkMult: 1, startCharge: 0, buff: 'shield_buff' },
  { id: 'frenzy', name: '狂暴增幅', opsName: 'Surge load', hpMult: 1, atkMult: 1, startCharge: 0, buff: 'atk_up' },
  { id: 'ward', name: '坚固屏障', opsName: 'Dense ward', hpMult: 1.15, atkMult: 1, startCharge: 0 },
  { id: 'surge', name: '高频充能', opsName: 'Fast cycle', hpMult: 1, atkMult: 1.1, startCharge: 1 }
]

export function getEndlessAffix(layer: number): EndlessAffixDef {
  const safe = Math.max(1, Math.floor(layer || 1))
  return ENDLESS_AFFIXES[(safe - 1) % ENDLESS_AFFIXES.length]
}

export function getEndlessScaling(layer: number): {
  layer: number
  hpMult: number
  atkMult: number
  affix: EndlessAffixDef
} {
  const safe = Math.max(1, Math.floor(layer || 1))
  const affix = getEndlessAffix(safe)
  return {
    layer: safe,
    hpMult: (1 + 0.22 * (safe - 1)) * affix.hpMult,
    atkMult: (1 + 0.14 * (safe - 1)) * affix.atkMult,
    affix
  }
}

export type OmenDef = {
  id: string
  name: string
  opsName: string
  cancelRule: V2CancelRule
  damage: number
  hits: number
  aoe?: boolean
  noPotion?: number
  hitShield?: number
}

export type RaidDropEntry = {
  weaponId: string
  weight: number
}

export type RaidSubPartDef = {
  id: string
  name: string
  opsName: string
  element: ElementType
  hpRatio: number
  attackRatio: number
  chargeMax: number
  role: 'shield' | 'heal' | 'atk'
}

export type RaidDef = {
  id: string
  name: string
  opsName: string
  tier: RaidTier
  stage: number
  element: ElementType
  hp: number
  attack: number
  chargeMax: number
  hitShield?: number
  subParts?: RaidSubPartDef[]
  hpTriggers: { hpPct: number; omen: OmenDef }[]
  chargeOmen: OmenDef
  drops: { weaponId: string; chance: number; material: string; amount: number; materialChance?: number }
  staminaCost?: number
  dropPool?: RaidDropEntry[]
  summonDropId?: string
  summonDropChance?: number
  monoElement?: boolean
  endless?: boolean
  xp: number
  gold: number
}

const omen = (
  id: string,
  kind: V2CancelRule['kind'],
  target: number,
  damage: number,
  name = '猛烈攻击',
  opsName = 'Heavy load',
  hits = 1,
  noPotion?: number
): OmenDef => ({
  id,
  name,
  opsName,
  cancelRule: { kind, target },
  damage,
  hits,
  ...(noPotion ? { noPotion } : {})
})

const T1_COMMON_POOL: RaidDropEntry[] = [
  { weaponId: 'fire_lord_sword', weight: 1 },
  { weaponId: 'fire_lord_axe', weight: 1 },
  { weaponId: 'water_lord_spear', weight: 1 },
  { weaponId: 'water_lord_staff', weight: 1 },
  { weaponId: 'earth_lord_axe', weight: 1 },
  { weaponId: 'earth_lord_fist', weight: 1 },
  { weaponId: 'wind_lord_bow', weight: 1 },
  { weaponId: 'wind_lord_spear', weight: 1 },
  { weaponId: 'light_lord_staff', weight: 1 },
  { weaponId: 'light_lord_sword', weight: 1 },
  { weaponId: 'dark_lord_fist', weight: 1 },
  { weaponId: 'dark_lord_bow', weight: 1 }
]

const T1_POOL = (a: string, b: string): RaidDropEntry[] => [
  { weaponId: a, weight: 4 },
  { weaponId: b, weight: 4 },
  ...T1_COMMON_POOL.filter((e) => e.weaponId !== a && e.weaponId !== b)
]

const T3_COMMON_POOL: RaidDropEntry[] = [
  { weaponId: 'lord2_sword', weight: 1 },
  { weaponId: 'lord2_fire_staff', weight: 1 },
  { weaponId: 'lord2_water_bow', weight: 1 },
  { weaponId: 'lord2_water_sword', weight: 1 },
  { weaponId: 'lord2_earth_axe', weight: 1 },
  { weaponId: 'lord2_earth_spear', weight: 1 },
  { weaponId: 'lord2_bow', weight: 1 },
  { weaponId: 'lord2_wind_fist', weight: 1 },
  { weaponId: 'lord2_light_sword', weight: 1 },
  { weaponId: 'lord2_light_staff', weight: 1 },
  { weaponId: 'lord2_dark_fist', weight: 1 },
  { weaponId: 'lord2_dark_spear', weight: 1 }
]

const T3_POOL = (a: string, b: string): RaidDropEntry[] => [
  { weaponId: a, weight: 4 },
  { weaponId: b, weight: 4 },
  ...T3_COMMON_POOL.filter((e) => e.weaponId !== a && e.weaponId !== b)
]

const T4_COMMON_POOL: RaidDropEntry[] = [
  { weaponId: 'ancient_fire_sword', weight: 1 },
  { weaponId: 'ancient_water_staff', weight: 1 },
  { weaponId: 'ancient_axe', weight: 1 },
  { weaponId: 'ancient_wind_bow', weight: 1 },
  { weaponId: 'ancient_light_spear', weight: 1 },
  { weaponId: 'ancient_dark_fist', weight: 1 },
  { weaponId: 'lord3_fire_axe', weight: 1 },
  { weaponId: 'lord3_staff', weight: 1 },
  { weaponId: 'lord3_earth_fist', weight: 1 },
  { weaponId: 'lord3_wind_bow', weight: 1 },
  { weaponId: 'lord3_light_sword', weight: 1 },
  { weaponId: 'lord3_dark_spear', weight: 1 }
]

const T4_POOL = (anc: string, l3: string): RaidDropEntry[] => [
  { weaponId: anc, weight: 4 },
  { weaponId: l3, weight: 2 },
  ...T4_COMMON_POOL.filter((e) => e.weaponId !== anc && e.weaponId !== l3)
]

export const RAIDS: readonly RaidDef[] = [
  // === T0 入门教学 (1) ===
  {
    id: 'tutorial',
    name: '训练石像',
    opsName: 'Training node',
    tier: 0,
    stage: 0,
    element: 'wind',
    hp: 16000,
    attack: 260,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('training', 'hits', 6, 680, '重锤测试', 'Hammer check'),
    drops: { weaponId: 'starter_sword', chance: 0.5, material: 'basic', amount: 1 },
    dropPool: [
      { weaponId: 'starter_sword', weight: 6 },
      { weaponId: 'fire_lord_sword', weight: 2 },
      { weaponId: 'wind_lord_bow', weight: 2 }
    ],
    xp: 25,
    gold: 20
  },

  // === T1 六属初阶领主 (6) ===
  {
    id: 'lord',
    name: '烈焰领主',
    opsName: 'Fire lord node',
    tier: 1,
    stage: 0,
    element: 'fire',
    hp: 180000,
    attack: 620,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_half', 'damage', 12000, 1300, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_charge', 'hits', 6, 1450, '烈焰重斩', 'Flame cleave'), aoe: true },
    drops: { weaponId: 'fire_lord_sword', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: [
      { weaponId: 'fire_lord_sword', weight: 3 },
      { weaponId: 'fire_lord_axe', weight: 3 },
      { weaponId: 'water_lord_spear', weight: 2 },
      { weaponId: 'water_lord_staff', weight: 2 },
      { weaponId: 'earth_lord_axe', weight: 2 },
      { weaponId: 'earth_lord_fist', weight: 2 },
      { weaponId: 'wind_lord_bow', weight: 2 },
      { weaponId: 'wind_lord_spear', weight: 2 },
      { weaponId: 'light_lord_staff', weight: 2 },
      { weaponId: 'light_lord_sword', weight: 2 },
      { weaponId: 'dark_lord_fist', weight: 2 },
      { weaponId: 'dark_lord_bow', weight: 2 }
    ],
    summonDropId: 'lord_fire',
    summonDropChance: 0.08,
    xp: 90,
    gold: 65
  },
  {
    id: 'lord_water_t1',
    name: '深潮巨蛇',
    opsName: 'Water lord node',
    tier: 1,
    stage: 1,
    element: 'water',
    hp: 188000,
    attack: 640,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_water_t1_half', 'damage', 12000, 1360, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_water_t1_charge', 'hits', 6, 1520, '寒潮吐息', 'Frost surge'), aoe: true },
    drops: { weaponId: 'water_lord_spear', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('water_lord_spear', 'water_lord_staff'),
    summonDropId: 'lord_water',
    summonDropChance: 0.08,
    xp: 94,
    gold: 68
  },
  {
    id: 'lord_earth_t1',
    name: '岩核魔像',
    opsName: 'Earth lord node',
    tier: 1,
    stage: 1,
    element: 'earth',
    hp: 196000,
    attack: 660,
    chargeMax: 3,
    subParts: [
      { id: 'earth_core_bit', name: '晶石护卫核', opsName: 'Crystal guard bit', element: 'earth', hpRatio: 0.25, attackRatio: 0.35, chargeMax: 3, role: 'shield' }
    ],
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_earth_t1_half', 'damage', 12000, 1420, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_earth_t1_charge', 'damage', 2400, 1590, '晶岩重锤', 'Stone slam'), aoe: true },
    drops: { weaponId: 'earth_lord_axe', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('earth_lord_axe', 'earth_lord_fist'),
    summonDropId: 'lord_earth',
    summonDropChance: 0.08,
    xp: 98,
    gold: 72
  },
  {
    id: 'lord_wind_t1',
    name: '苍风魔狼',
    opsName: 'Wind lord node',
    tier: 1,
    stage: 1,
    element: 'wind',
    hp: 204000,
    attack: 680,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_wind_t1_half', 'damage', 12000, 1480, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_wind_t1_charge', 'hits', 7, 1660, '疾风连爪', 'Gale flurry'), aoe: true },
    drops: { weaponId: 'wind_lord_bow', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('wind_lord_bow', 'wind_lord_spear'),
    summonDropId: 'lord_wind',
    summonDropChance: 0.08,
    xp: 102,
    gold: 76
  },
  {
    id: 'lord_light_t1',
    name: '圣光装甲骑士',
    opsName: 'Light lord node',
    tier: 1,
    stage: 1,
    element: 'light',
    hp: 212000,
    attack: 720,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_light_t1_half', 'damage', 12000, 1540, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_light_t1_charge', 'dispel', 1, 1730, '光戟裁决', 'Solar judgment'), aoe: true },
    drops: { weaponId: 'light_lord_sword', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('light_lord_sword', 'light_lord_staff'),
    summonDropId: 'lord_light',
    summonDropChance: 0.08,
    xp: 106,
    gold: 80
  },
  {
    id: 'lord_dark_t1',
    name: '暗影骸骨领主',
    opsName: 'Dark lord node',
    tier: 1,
    stage: 1,
    element: 'dark',
    hp: 220000,
    attack: 760,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord_dark_t1_half', 'damage', 12000, 1600, '领主冲击', 'Lord impact'), aoe: true } }],
    chargeOmen: { ...omen('lord_dark_t1_charge', 'hits', 6, 1800, '冥刃横扫', 'Shadow sweep'), aoe: true },
    drops: { weaponId: 'dark_lord_fist', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('dark_lord_fist', 'dark_lord_bow'),
    summonDropId: 'lord_dark',
    summonDropChance: 0.08,
    xp: 110,
    gold: 85
  },

  // === T2 元素试炼 & 巨龙降临 (5) ===
  {
    id: 'trial_fire',
    name: '熔核守卫',
    opsName: 'Fire trial node',
    tier: 2,
    stage: 2,
    element: 'fire',
    hp: 340000,
    attack: 1050,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('trial_fire_half', 'hits', 7, 2400, '熔炉爆裂', 'Core burst'), aoe: true } }],
    chargeOmen: omen('trial_fire_charge', 'damage', 4000, 1100, '赤铜重压', 'Molten press'),
    drops: { weaponId: 'fire_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'fire_bane', weight: 3 },
      { weaponId: 'dragon_sword', weight: 3 },
      { weaponId: 'fire_lord_sword', weight: 2 },
      { weaponId: 'fire_lord_axe', weight: 2 }
    ],
    xp: 220,
    gold: 160
  },
  {
    id: 'trial_water',
    name: '霜晶水灵',
    opsName: 'Water trial node',
    tier: 2,
    stage: 2,
    element: 'water',
    hp: 360000,
    attack: 1100,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('trial_water_half', 'dispel', 1, 2530, '冰镜反制', 'Frost mirror'), aoe: true } }],
    chargeOmen: omen('trial_water_charge', 'hits', 7, 1080, '寒晶漩涡', 'Ice vortex'),
    drops: { weaponId: 'water_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'water_bane', weight: 3 },
      { weaponId: 'dragon_staff', weight: 3 },
      { weaponId: 'water_lord_spear', weight: 2 },
      { weaponId: 'water_lord_staff', weight: 2 }
    ],
    xp: 220,
    gold: 160
  },
  {
    id: 'trial_earth',
    name: '砂岩狮鹫',
    opsName: 'Earth trial node',
    tier: 2,
    stage: 2,
    element: 'earth',
    hp: 380000,
    attack: 1200,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('trial_earth_half', 'damage', 4500, 2660, '沙暴俯冲', 'Sand dive'), aoe: true } }],
    chargeOmen: omen('trial_earth_charge', 'hits', 7, 1080, '碎岩利爪', 'Rock talon'),
    drops: { weaponId: 'earth_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'earth_bane', weight: 3 },
      { weaponId: 'dragon_axe', weight: 3 },
      { weaponId: 'earth_lord_axe', weight: 2 },
      { weaponId: 'earth_lord_fist', weight: 2 }
    ],
    xp: 220,
    gold: 160
  },
  {
    id: 'trial_wind',
    name: '雷云鹰身女妖',
    opsName: 'Wind trial node',
    tier: 2,
    stage: 2,
    element: 'wind',
    hp: 400000,
    attack: 1250,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('trial_wind_half', 'hits', 8, 2790, '疾电俯击', 'Storm dive', 2), aoe: true } }],
    chargeOmen: omen('trial_wind_charge', 'hits', 7, 1100, '雷羽风暴', 'Thunder gale'),
    drops: { weaponId: 'wind_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'wind_bane', weight: 3 },
      { weaponId: 'dragon_bow', weight: 3 },
      { weaponId: 'wind_lord_bow', weight: 2 },
      { weaponId: 'wind_lord_spear', weight: 2 }
    ],
    xp: 220,
    gold: 160
  },
  {
    id: 'dragon',
    name: '大地巨龙',
    opsName: 'Dragon node',
    tier: 2,
    stage: 2,
    element: 'earth',
    hp: 550000,
    attack: 1400,
    chargeMax: 3,
    subParts: [
      { id: 'dragon_crystal_core', name: '晶岩龙核', opsName: 'Crystal core bit', element: 'earth', hpRatio: 0.28, attackRatio: 0.35, chargeMax: 3, role: 'shield' }
    ],
    hpTriggers: [{ hpPct: 50, omen: { ...omen('dragon_half', 'damage', 5000, 3200, '龙息轰击', 'Dragon breath'), aoe: true } }],
    chargeOmen: { ...omen('dragon_charge', 'hits', 8, 3000, '巨尾横扫', 'Tail sweep'), aoe: true },
    drops: { weaponId: 'dragon_sword', chance: 0.45, material: 'dragon_core', amount: 2 },
    dropPool: [
      { weaponId: 'dragon_sword', weight: 2 },
      { weaponId: 'dragon_staff', weight: 2 },
      { weaponId: 'dragon_axe', weight: 2 },
      { weaponId: 'dragon_bow', weight: 2 },
      { weaponId: 'dragon_spear', weight: 2 },
      { weaponId: 'dragon_fist', weight: 2 },
      { weaponId: 'fire_bane', weight: 1 },
      { weaponId: 'water_bane', weight: 1 },
      { weaponId: 'earth_bane', weight: 1 },
      { weaponId: 'wind_bane', weight: 1 },
      { weaponId: 'light_bane', weight: 1 },
      { weaponId: 'dark_bane', weight: 1 }
    ],
    xp: 300,
    gold: 220
  },

  // === T3 六属中阶领主 (6) ===
  {
    id: 'lord2_fire',
    name: '焚城炎魔',
    opsName: 'Inferno lord node',
    tier: 3,
    stage: 3,
    element: 'fire',
    hp: 1300000,
    attack: 1800,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord2_fire_half', 'hits', 8, 4000, '焦土烈环', 'Scorch ring', 2), aoe: true } }],
    chargeOmen: { ...omen('lord2_fire_charge', 'dispel', 1, 4000, '炎魔鞭击', 'Ember lash'), aoe: true },
    drops: { weaponId: 'lord2_sword', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_sword', 'lord2_fire_staff'),
    xp: 600,
    gold: 380
  },
  {
    id: 'lord2_water',
    name: '深渊海皇',
    opsName: 'Abyss emperor node',
    tier: 3,
    stage: 3,
    element: 'water',
    hp: 1400000,
    attack: 1900,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord2_water_half', 'dispel', 1, 4280, '冰铠护体', 'Rime shell', 1, 1), aoe: true } }],
    chargeOmen: { ...omen('lord2_water_charge', 'damage', 8000, 4280, '三叉怒涛', 'Tidal trident'), aoe: true },
    drops: { weaponId: 'lord2_water_bow', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_water_bow', 'lord2_water_sword'),
    xp: 630,
    gold: 400
  },
  {
    id: 'lord2_earth',
    name: '晶界地王',
    opsName: 'Crystal monarch node',
    tier: 3,
    stage: 3,
    element: 'earth',
    hp: 1500000,
    attack: 2000,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord2_earth_half', 'damage', 9000, 4560, '晶盾崩裂', 'Crystal crash'), aoe: true } }],
    chargeOmen: { ...omen('lord2_earth_charge', 'hits', 8, 4560, '岩脉震荡', 'Quake pulse'), aoe: true },
    drops: { weaponId: 'lord2_earth_axe', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_earth_axe', 'lord2_earth_spear'),
    xp: 660,
    gold: 420
  },
  {
    id: 'lord_advanced',
    name: '风暴领主',
    opsName: 'Advanced node',
    tier: 3,
    stage: 3,
    element: 'wind',
    hp: 1600000,
    attack: 2100,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('advanced_half', 'dispel', 1, 4840, '风暴障壁', 'Storm veil'), aoe: true } }],
    chargeOmen: { ...omen('advanced_charge', 'hits', 8, 4840, '旋风斩击', 'Cyclone slash'), aoe: true },
    drops: { weaponId: 'lord2_sword', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: [
      { weaponId: 'lord2_sword', weight: 2 },
      { weaponId: 'lord2_fire_staff', weight: 2 },
      { weaponId: 'lord2_water_bow', weight: 2 },
      { weaponId: 'lord2_water_sword', weight: 2 },
      { weaponId: 'lord2_earth_axe', weight: 2 },
      { weaponId: 'lord2_earth_spear', weight: 2 },
      { weaponId: 'lord2_bow', weight: 2 },
      { weaponId: 'lord2_wind_fist', weight: 2 },
      { weaponId: 'lord2_light_sword', weight: 2 },
      { weaponId: 'lord2_light_staff', weight: 2 },
      { weaponId: 'lord2_dark_fist', weight: 2 },
      { weaponId: 'lord2_dark_spear', weight: 2 }
    ],
    xp: 690,
    gold: 440
  },
  {
    id: 'lord2_light',
    name: '审判炽天使',
    opsName: 'Judgment seraph node',
    tier: 3,
    stage: 3,
    element: 'light',
    hp: 1700000,
    attack: 2200,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord2_light_half', 'dispel', 1, 5120, '天平圣律', 'Solar edict'), aoe: true } }],
    chargeOmen: { ...omen('lord2_light_charge', 'hits', 8, 5120, '圣羽裁刃', 'Winged verdict'), aoe: true },
    drops: { weaponId: 'lord2_light_sword', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_light_sword', 'lord2_light_staff'),
    xp: 720,
    gold: 460
  },
  {
    id: 'lord2_dark',
    name: '冥府黑骑士',
    opsName: 'Dread knight node',
    tier: 3,
    stage: 3,
    element: 'dark',
    hp: 1800000,
    attack: 2300,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('lord2_dark_half', 'burstChain', 2, 5400, '冥骑冲锋', 'Dread charge', 1, 2), aoe: true } }],
    chargeOmen: { ...omen('lord2_dark_charge', 'hits', 8, 5400, '幽枪突刺', 'Void thrust'), aoe: true },
    drops: { weaponId: 'lord2_dark_fist', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_dark_fist', 'lord2_dark_spear'),
    xp: 750,
    gold: 480
  },

  // === T4 六大古龙 (6) ===
  {
    id: 'ancient_fire',
    name: '炽阳古龙',
    opsName: 'Solar dragon node',
    tier: 4,
    stage: 4,
    element: 'fire',
    hp: 4800000,
    attack: 2800,
    chargeMax: 3,
    subParts: [
      { id: 'solar_wing_l', name: '熔岩护翼', opsName: 'Magma shield wing', element: 'fire', hpRatio: 0.25, attackRatio: 0.3, chargeMax: 3, role: 'shield' },
      { id: 'solar_wing_r', name: '日冕炎爪', opsName: 'Corona strike claw', element: 'fire', hpRatio: 0.22, attackRatio: 0.45, chargeMax: 2, role: 'atk' }
    ],
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_fire_half', 'hits', 9, 6800, '日冕龙炎', 'Solar flare', 2), aoe: true } }],
    chargeOmen: { ...omen('ancient_fire_charge', 'damage', 350000, 6800, '熔金吐息', 'Corona breath'), aoe: true },
    drops: { weaponId: 'ancient_fire_sword', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_fire_sword', 'lord3_fire_axe'),
    xp: 1500,
    gold: 800
  },
  {
    id: 'ancient_water',
    name: '极渊古龙',
    opsName: 'Frost dragon node',
    tier: 4,
    stage: 4,
    element: 'water',
    hp: 5200000,
    attack: 2960,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_water_half', 'dispel', 1, 7240, '极光冰壁', 'Aurora wall'), aoe: true } }],
    chargeOmen: { ...omen('ancient_water_charge', 'hits', 8, 7240, '渊潮寒啸', 'Abyss howl'), aoe: true },
    drops: { weaponId: 'ancient_water_staff', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_water_staff', 'lord3_staff'),
    xp: 1560,
    gold: 840
  },
  {
    id: 'ancient',
    name: '磐岩古龙',
    opsName: 'Ancient node',
    tier: 4,
    stage: 4,
    element: 'earth',
    hp: 5600000,
    attack: 3120,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_half', 'burstChain', 2, 7680, '太古震鸣', 'Elder tremor'), aoe: true } }],
    chargeOmen: { ...omen('ancient_charge', 'hits', 6, 7680, '岩翼横扫', 'Stone wing'), aoe: true },
    drops: { weaponId: 'ancient_axe', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: [
      { weaponId: 'ancient_fire_sword', weight: 2 },
      { weaponId: 'ancient_water_staff', weight: 2 },
      { weaponId: 'ancient_axe', weight: 2 },
      { weaponId: 'ancient_wind_bow', weight: 2 },
      { weaponId: 'ancient_light_spear', weight: 2 },
      { weaponId: 'ancient_dark_fist', weight: 2 },
      { weaponId: 'lord3_fire_axe', weight: 1 },
      { weaponId: 'lord3_staff', weight: 1 },
      { weaponId: 'lord3_earth_fist', weight: 1 },
      { weaponId: 'lord3_wind_bow', weight: 1 },
      { weaponId: 'lord3_light_sword', weight: 1 },
      { weaponId: 'lord3_dark_spear', weight: 1 }
    ],
    xp: 1620,
    gold: 880
  },
  {
    id: 'ancient_wind',
    name: '天穹古龙',
    opsName: 'Sky dragon node',
    tier: 4,
    stage: 4,
    element: 'wind',
    hp: 6000000,
    attack: 3280,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_wind_half', 'hits', 10, 8120, '穹顶疾刃', 'Sky volley', 2), aoe: true } }],
    chargeOmen: { ...omen('ancient_wind_charge', 'hits', 8, 8120, '飓风龙息', 'Gale breath'), aoe: true },
    drops: { weaponId: 'ancient_wind_bow', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_wind_bow', 'lord3_wind_bow'),
    xp: 1680,
    gold: 920
  },
  {
    id: 'ancient_light',
    name: '圣煌古龙',
    opsName: 'Radiant dragon node',
    tier: 4,
    stage: 4,
    element: 'light',
    hp: 6400000,
    attack: 3440,
    chargeMax: 3,
    subParts: [
      { id: 'radiant_wing_l', name: '圣晶屏障', opsName: 'Prism barrier bit', element: 'light', hpRatio: 0.25, attackRatio: 0.3, chargeMax: 3, role: 'shield' },
      { id: 'radiant_wing_r', name: '光耀愈翼', opsName: 'Radiant mend wing', element: 'light', hpRatio: 0.22, attackRatio: 0.3, chargeMax: 3, role: 'heal' }
    ],
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_light_half', 'burstChain', 2, 8560, '圣轮天罚', 'Halo edict'), aoe: true } }],
    chargeOmen: { ...omen('ancient_light_charge', 'dispel', 1, 8560, '耀翼斩击', 'Bright wing'), aoe: true },
    drops: { weaponId: 'ancient_light_spear', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_light_spear', 'lord3_light_sword'),
    xp: 1740,
    gold: 960
  },
  {
    id: 'ancient_dark',
    name: '蚀月古龙',
    opsName: 'Eclipse dragon node',
    tier: 4,
    stage: 4,
    element: 'dark',
    hp: 6800000,
    attack: 3600,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('ancient_dark_half', 'damage', 350000, 9000, '蚀月裂波', 'Eclipse wave'), aoe: true } }],
    chargeOmen: { ...omen('ancient_dark_charge', 'dispel', 1, 9000, '暗星吐息', 'Void breath'), aoe: true },
    drops: { weaponId: 'ancient_dark_fist', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_dark_fist', 'lord3_dark_spear'),
    xp: 1800,
    gold: 1000
  },

  // === T5 觉醒 & 极高难 (4) ===
  {
    id: 'awakened_sovereign',
    name: '觉醒圣王',
    opsName: 'Awakened sovereign node',
    tier: 5,
    stage: 5,
    element: 'light',
    hp: 16000000,
    attack: 4200,
    chargeMax: 2,
    subParts: [
      { id: 'sov_wing_heal', name: '圣辉之翼', opsName: 'Mend wing node', element: 'light', hpRatio: 0.25, attackRatio: 0.3, chargeMax: 3, role: 'heal' },
      { id: 'sov_wing_atk', name: '裁决之翼', opsName: 'Verdict wing node', element: 'dark', hpRatio: 0.25, attackRatio: 0.45, chargeMax: 2, role: 'atk' }
    ],
    hpTriggers: [
      { hpPct: 75, omen: { ...omen('sovereign_75', 'dispel', 1, 9800, '双翼圣律', 'Twin decree'), aoe: true, noPotion: 2 } },
      { hpPct: 50, omen: { ...omen('sovereign_50', 'hits', 10, 9800, '光暗交锋', 'Dual edge', 2), aoe: true, noPotion: 2 } },
      { hpPct: 25, omen: { ...omen('sovereign_25', 'burstChain', 2, 9800, '王座裁决', 'Throne edict'), aoe: true, noPotion: 2 } }
    ],
    chargeOmen: { ...omen('sovereign_charge', 'damage', 22000, 9800, '圣王重斩', 'Royal cleave'), aoe: true },
    drops: { weaponId: 'lord3_light_sword', chance: 0.45, material: 'awakening_stone', amount: 2 },
    dropPool: [
      { weaponId: 'lord3_light_sword', weight: 3 },
      { weaponId: 'lord3_fire_axe', weight: 2 },
      { weaponId: 'lord3_staff', weight: 2 },
      { weaponId: 'lord3_earth_fist', weight: 2 },
      { weaponId: 'lord3_wind_bow', weight: 2 },
      { weaponId: 'lord3_dark_spear', weight: 2 },
      { weaponId: 'ultimate_light_staff', weight: 1 }
    ],
    xp: 3600,
    gold: 1600
  },
  {
    id: 'ultimate',
    name: '终末巨兽',
    opsName: 'Ultimate node',
    tier: 5,
    stage: 5,
    element: 'dark',
    hp: 20000000,
    attack: 4600,
    chargeMax: 2,
    hitShield: 10,
    subParts: [
      { id: 'ult_wing_shield', name: '虚空魔翼', opsName: 'Void ward wing', element: 'dark', hpRatio: 0.24, attackRatio: 0.35, chargeMax: 3, role: 'shield' },
      { id: 'ult_eye_atk', name: '终末之眼', opsName: 'Doomsday eye bit', element: 'dark', hpRatio: 0.2, attackRatio: 0.5, chargeMax: 2, role: 'atk' }
    ],
    hpTriggers: [75, 50, 25].map((p) => ({
      hpPct: p,
      omen: { ...omen(`ultimate_${p}`, 'hits', 10, 11000, '终末裁决', 'Doomsday pulse'), aoe: true, noPotion: 2, ...(p === 50 ? { hitShield: 10 } : {}) }
    })),
    chargeOmen: { ...omen('ultimate_charge', 'damage', 25000, 11000, '裂隙冲击', 'Rift strike', 1, 2), aoe: true },
    drops: { weaponId: 'ultimate_sword', chance: 0.45, material: 'awakening_stone', amount: 2 },
    dropPool: [
      { weaponId: 'ultimate_sword', weight: 2 },
      { weaponId: 'ultimate_water_spear', weight: 2 },
      { weaponId: 'ultimate_earth_axe', weight: 2 },
      { weaponId: 'ultimate_wind_bow', weight: 2 },
      { weaponId: 'ultimate_light_staff', weight: 2 },
      { weaponId: 'ultimate_dark_fist', weight: 2 },
      { weaponId: 'lord3_fire_axe', weight: 1 },
      { weaponId: 'lord3_staff', weight: 1 },
      { weaponId: 'lord3_earth_fist', weight: 1 },
      { weaponId: 'lord3_wind_bow', weight: 1 },
      { weaponId: 'lord3_light_sword', weight: 1 },
      { weaponId: 'lord3_dark_spear', weight: 1 }
    ],
    xp: 3900,
    gold: 1800
  },
  {
    id: 'chaos_calamity',
    name: '混沌灾厄',
    opsName: 'Chaos calamity node',
    tier: 5,
    stage: 5,
    element: 'dark',
    hp: 24000000,
    attack: 5100,
    chargeMax: 2,
    hitShield: 10,
    hpTriggers: [
      { hpPct: 75, omen: { ...omen('chaos_75', 'hits', 10, 12200, '锁链崩解', 'Chain break', 2), aoe: true, noPotion: 2 } },
      { hpPct: 50, omen: { ...omen('chaos_50', 'dispel', 1, 12200, '混沌屏障', 'Chaos shell'), aoe: true, noPotion: 2, hitShield: 10 } },
      { hpPct: 25, omen: { ...omen('chaos_25', 'damage', 30000, 12200, '虚空涡流', 'Void spiral'), aoe: true, noPotion: 2 } }
    ],
    chargeOmen: { ...omen('chaos_charge', 'damage', 26000, 12200, '灾厄射线', 'Calamity beam'), aoe: true },
    drops: { weaponId: 'type_fist', chance: 0.45, material: 'gem_core', amount: 1 },
    dropPool: [
      { weaponId: 'type_sword', weight: 2 },
      { weaponId: 'type_staff', weight: 2 },
      { weaponId: 'type_bow', weight: 2 },
      { weaponId: 'type_axe', weight: 2 },
      { weaponId: 'type_spear', weight: 2 },
      { weaponId: 'type_fist', weight: 2 },
      { weaponId: 'ultimate_dark_fist', weight: 1 }
    ],
    xp: 4200,
    gold: 2000
  },
  {
    id: 'apex_dragon',
    name: '究极龙王',
    opsName: 'Apex dragon node',
    tier: 5,
    stage: 5,
    element: 'light',
    hp: 28000000,
    attack: 5600,
    chargeMax: 2,
    hitShield: 10,
    hpTriggers: [
      { hpPct: 75, omen: { ...omen('apex_75', 'burstChain', 2, 13400, '棱镜龙威', 'Prism roar'), aoe: true, noPotion: 2 } },
      { hpPct: 50, omen: { ...omen('apex_50', 'damage', 36000, 13400, '六翼天灾', 'Apex sweep'), aoe: true, noPotion: 2, hitShield: 10 } },
      { hpPct: 25, omen: { ...omen('apex_25', 'hits', 12, 13400, '龙王终裁', 'Sovereign ray', 2), aoe: true, noPotion: 2 } }
    ],
    chargeOmen: { ...omen('apex_charge', 'dispel', 1, 13400, '星冠龙炎', 'Crown flare'), aoe: true },
    drops: { weaponId: 'ultimate_light_staff', chance: 0.5, material: 'awakening_stone', amount: 3 },
    dropPool: [
      { weaponId: 'ultimate_sword', weight: 2 },
      { weaponId: 'ultimate_water_spear', weight: 2 },
      { weaponId: 'ultimate_earth_axe', weight: 2 },
      { weaponId: 'ultimate_wind_bow', weight: 2 },
      { weaponId: 'ultimate_light_staff', weight: 2 },
      { weaponId: 'ultimate_dark_fist', weight: 2 },
      { weaponId: 'relic_sword', weight: 1 },
      { weaponId: 'relic_axe', weight: 1 },
      { weaponId: 'relic_fist', weight: 1 }
    ],
    xp: 4500,
    gold: 2200
  },

  // === T6 终局 & 纯色试炼塔 & 无尽地牢 & 彩蛋 (4) ===
  {
    id: 'genesis',
    name: '创世零号',
    opsName: 'Genesis node',
    tier: 6,
    stage: 6,
    element: 'light',
    hp: 80000000,
    attack: 7200,
    chargeMax: 2,
    hitShield: 12,
    subParts: [
      { id: 'gen_halo', name: '创世光环', opsName: 'Genesis halo bit', element: 'light', hpRatio: 0.22, attackRatio: 0.35, chargeMax: 3, role: 'shield' },
      { id: 'gen_wings', name: '秩序双翼', opsName: 'Order wings bit', element: 'dark', hpRatio: 0.22, attackRatio: 0.4, chargeMax: 2, role: 'heal' }
    ],
    hpTriggers: [75, 50, 25, 10].map((p) => ({
      hpPct: p,
      omen: { ...omen(`genesis_${p}`, 'burstChain', 2, 16000, '星环终律', 'Zero decree'), aoe: true, ...(p === 50 ? { hitShield: 12 } : {}) }
    })),
    chargeOmen: { ...omen('genesis_charge', 'dispel', 1, 16000, '创世光束', 'Genesis beam'), aoe: true },
    drops: { weaponId: 'mastery_staff', chance: 0.45, material: 'genesis_core', amount: 2 },
    dropPool: [
      { weaponId: 'mastery_sword', weight: 2 },
      { weaponId: 'mastery_staff', weight: 2 },
      { weaponId: 'mastery_bow', weight: 2 },
      { weaponId: 'mastery_axe', weight: 2 },
      { weaponId: 'mastery_spear', weight: 2 },
      { weaponId: 'mastery_fist', weight: 2 },
      { weaponId: 'relic_fist', weight: 1 },
      { weaponId: 'relic_sword', weight: 1 },
      { weaponId: 'relic_axe', weight: 1 }
    ],
    xp: 10000,
    gold: 5000
  },
  {
    id: 'trial_tower_guardian',
    name: '纯色试炼塔圣像',
    opsName: 'Mono trial tower',
    tier: 6,
    stage: 6,
    element: 'light',
    hp: 45000000,
    attack: 5800,
    chargeMax: 2,
    monoElement: true,
    hpTriggers: [
      { hpPct: 60, omen: { ...omen('tower_60', 'burstChain', 2, 12000, '棱晶共鸣', 'Prism lock'), aoe: true } },
      { hpPct: 30, omen: { ...omen('tower_30', 'hits', 10, 12000, '石柱轰击', 'Pillar slam', 2), aoe: true } }
    ],
    chargeOmen: { ...omen('tower_charge', 'damage', 30000, 12000, '纯色试炼光束', 'Pure check beam'), aoe: true },
    drops: { weaponId: 'mastery_sword', chance: 0.65, material: 'genesis_core', amount: 2 },
    dropPool: [
      { weaponId: 'mastery_sword', weight: 3 },
      { weaponId: 'mastery_staff', weight: 3 },
      { weaponId: 'mastery_bow', weight: 3 },
      { weaponId: 'mastery_axe', weight: 3 },
      { weaponId: 'mastery_spear', weight: 3 },
      { weaponId: 'mastery_fist', weight: 3 }
    ],
    xp: 6500,
    gold: 3000
  },
  {
    id: 'endless',
    name: '无尽地牢',
    opsName: 'Endless node',
    tier: 6,
    stage: 6,
    element: 'dark',
    hp: 55000000,
    attack: 6200,
    chargeMax: 2,
    endless: true,
    hpTriggers: [{ hpPct: 50, omen: { ...omen('endless_half', 'damage', 50000, 13500, '深渊裁决', 'Abyss verdict'), aoe: true } }],
    chargeOmen: { ...omen('endless_charge', 'hits', 10, 13500, '王座重压', 'Throne crush'), aoe: true },
    drops: { weaponId: 'type_bow', chance: 0.45, material: 'endless_core', amount: 2 },
    dropPool: [
      { weaponId: 'type_sword', weight: 2 },
      { weaponId: 'type_staff', weight: 2 },
      { weaponId: 'type_bow', weight: 2 },
      { weaponId: 'type_axe', weight: 2 },
      { weaponId: 'type_spear', weight: 2 },
      { weaponId: 'type_fist', weight: 2 },
      { weaponId: 'primal_spear', weight: 1 },
      { weaponId: 'primal_blade', weight: 1 },
      { weaponId: 'primal_bow', weight: 1 }
    ],
    xp: 7500,
    gold: 3500
  },
  {
    id: 'abyss_mimic',
    name: '虚空宝箱怪',
    opsName: 'Bonus cache node',
    tier: 6,
    stage: 2,
    element: 'dark',
    hp: 260000,
    attack: 950,
    chargeMax: 4,
    hpTriggers: [],
    chargeOmen: omen('mimic_charge', 'hits', 5, 700, '金币喷射', 'Coin burst'),
    drops: { weaponId: 'primal_blade', chance: 0.75, material: 'weapon_scrap', amount: 12 },
    dropPool: [
      { weaponId: 'primal_spear', weight: 2 },
      { weaponId: 'primal_blade', weight: 2 },
      { weaponId: 'primal_bow', weight: 2 },
      { weaponId: 'relic_sword', weight: 1 },
      { weaponId: 'relic_axe', weight: 1 },
      { weaponId: 'relic_fist', weight: 1 }
    ],
    xp: 180,
    gold: 650
  }
]

export const RAID_BY_ID = Object.fromEntries(RAIDS.map((x) => [x.id, x])) as Record<string, RaidDef>

const STAMINA_COST_BY_TIER: Record<RaidTier, number> = { 0: 0, 1: 4, 2: 6, 3: 8, 4: 10, 5: 12, 6: 15 }
const MATERIAL_CHANCE_BY_TIER: Record<RaidTier, number> = { 0: 0.85, 1: 0.75, 2: 0.68, 3: 0.6, 4: 0.52, 5: 0.45, 6: 0.4 }

export function getRaidStaminaCost(raid: RaidDef): number {
  if (typeof raid.staminaCost === 'number' && Number.isFinite(raid.staminaCost)) return Math.max(0, Math.floor(raid.staminaCost))
  return STAMINA_COST_BY_TIER[raid.tier] ?? 0
}

export function getRaidMaterialChance(raid: RaidDef): number {
  const o = raid.drops.materialChance
  if (typeof o === 'number' && Number.isFinite(o)) return Math.min(1, Math.max(0, o))
  return MATERIAL_CHANCE_BY_TIER[raid.tier] ?? 0.5
}
