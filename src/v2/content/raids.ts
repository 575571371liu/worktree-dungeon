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
  noPotion?: number
}

export type RaidDropEntry = {
  weaponId: string
  weight: number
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
  hpTriggers: { hpPct: number; omen: OmenDef }[]
  chargeOmen: OmenDef
  drops: { weaponId: string; chance: number; material: string; amount: number }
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
    hp: 3000,
    attack: 160,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('training', 'hits', 6, 300, '重锤测试', 'Hammer check'),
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
    hp: 12000,
    attack: 400,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_charge', 'hits', 6, 900, '烈焰重斩', 'Flame cleave'),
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
    xp: 80,
    gold: 60
  },
  {
    id: 'lord_water_t1',
    name: '深潮巨蛇',
    opsName: 'Water lord node',
    tier: 1,
    stage: 1,
    element: 'water',
    hp: 12500,
    attack: 410,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_water_t1_charge', 'hits', 6, 920, '寒潮吐息', 'Frost surge'),
    drops: { weaponId: 'water_lord_spear', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('water_lord_spear', 'water_lord_staff'),
    summonDropId: 'lord_water',
    summonDropChance: 0.08,
    xp: 85,
    gold: 65
  },
  {
    id: 'lord_earth_t1',
    name: '岩核魔像',
    opsName: 'Earth lord node',
    tier: 1,
    stage: 1,
    element: 'earth',
    hp: 13500,
    attack: 395,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_earth_t1_charge', 'damage', 2400, 950, '晶岩重锤', 'Stone slam'),
    drops: { weaponId: 'earth_lord_axe', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('earth_lord_axe', 'earth_lord_fist'),
    summonDropId: 'lord_earth',
    summonDropChance: 0.08,
    xp: 85,
    gold: 65
  },
  {
    id: 'lord_wind_t1',
    name: '苍风魔狼',
    opsName: 'Wind lord node',
    tier: 1,
    stage: 1,
    element: 'wind',
    hp: 12000,
    attack: 420,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_wind_t1_charge', 'hits', 7, 880, '疾风连爪', 'Gale flurry', 2),
    drops: { weaponId: 'wind_lord_bow', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('wind_lord_bow', 'wind_lord_spear'),
    summonDropId: 'lord_wind',
    summonDropChance: 0.08,
    xp: 85,
    gold: 65
  },
  {
    id: 'lord_light_t1',
    name: '圣光装甲骑士',
    opsName: 'Light lord node',
    tier: 1,
    stage: 1,
    element: 'light',
    hp: 13000,
    attack: 415,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_light_t1_charge', 'dispel', 1, 930, '光戟裁决', 'Solar judgment'),
    drops: { weaponId: 'light_lord_sword', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('light_lord_sword', 'light_lord_staff'),
    summonDropId: 'lord_light',
    summonDropChance: 0.08,
    xp: 90,
    gold: 70
  },
  {
    id: 'lord_dark_t1',
    name: '暗影骸骨领主',
    opsName: 'Dark lord node',
    tier: 1,
    stage: 1,
    element: 'dark',
    hp: 13200,
    attack: 430,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_dark_t1_charge', 'hits', 6, 960, '冥刃横扫', 'Shadow sweep'),
    drops: { weaponId: 'dark_lord_fist', chance: 0.5, material: 'lord_core', amount: 2 },
    dropPool: T1_POOL('dark_lord_fist', 'dark_lord_bow'),
    summonDropId: 'lord_dark',
    summonDropChance: 0.08,
    xp: 90,
    gold: 70
  },

  // === T2 元素试炼 & 巨龙降临 (5) ===
  {
    id: 'trial_fire',
    name: '熔核守卫',
    opsName: 'Fire trial node',
    tier: 2,
    stage: 2,
    element: 'fire',
    hp: 21000,
    attack: 620,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('trial_fire_half', 'hits', 7, 1050, '熔炉爆裂', 'Core burst') }],
    chargeOmen: omen('trial_fire_charge', 'damage', 4000, 1100, '赤铜重压', 'Molten press'),
    drops: { weaponId: 'fire_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'fire_bane', weight: 3 },
      { weaponId: 'dragon_sword', weight: 3 },
      { weaponId: 'fire_lord_sword', weight: 2 },
      { weaponId: 'fire_lord_axe', weight: 2 }
    ],
    xp: 125,
    gold: 100
  },
  {
    id: 'trial_water',
    name: '霜晶水灵',
    opsName: 'Water trial node',
    tier: 2,
    stage: 2,
    element: 'water',
    hp: 21000,
    attack: 610,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('trial_water_half', 'dispel', 1, 1020, '冰镜反制', 'Frost mirror') }],
    chargeOmen: omen('trial_water_charge', 'hits', 7, 1080, '寒晶漩涡', 'Ice vortex'),
    drops: { weaponId: 'water_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'water_bane', weight: 3 },
      { weaponId: 'dragon_staff', weight: 3 },
      { weaponId: 'water_lord_spear', weight: 2 },
      { weaponId: 'water_lord_staff', weight: 2 }
    ],
    xp: 125,
    gold: 100
  },
  {
    id: 'trial_earth',
    name: '砂岩狮鹫',
    opsName: 'Earth trial node',
    tier: 2,
    stage: 2,
    element: 'earth',
    hp: 22500,
    attack: 600,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('trial_earth_half', 'damage', 4500, 1120, '沙暴俯冲', 'Sand dive') }],
    chargeOmen: omen('trial_earth_charge', 'hits', 7, 1080, '碎岩利爪', 'Rock talon'),
    drops: { weaponId: 'earth_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'earth_bane', weight: 3 },
      { weaponId: 'dragon_axe', weight: 3 },
      { weaponId: 'earth_lord_axe', weight: 2 },
      { weaponId: 'earth_lord_fist', weight: 2 }
    ],
    xp: 130,
    gold: 105
  },
  {
    id: 'trial_wind',
    name: '雷云鹰身女妖',
    opsName: 'Wind trial node',
    tier: 2,
    stage: 2,
    element: 'wind',
    hp: 20500,
    attack: 640,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('trial_wind_half', 'hits', 8, 1060, '疾电俯击', 'Storm dive', 2) }],
    chargeOmen: omen('trial_wind_charge', 'hits', 7, 1100, '雷羽风暴', 'Thunder gale'),
    drops: { weaponId: 'wind_bane', chance: 0.4, material: 'dragon_core', amount: 1 },
    dropPool: [
      { weaponId: 'wind_bane', weight: 3 },
      { weaponId: 'dragon_bow', weight: 3 },
      { weaponId: 'wind_lord_bow', weight: 2 },
      { weaponId: 'wind_lord_spear', weight: 2 }
    ],
    xp: 130,
    gold: 105
  },
  {
    id: 'dragon',
    name: '大地巨龙',
    opsName: 'Dragon node',
    tier: 2,
    stage: 2,
    element: 'earth',
    hp: 25000,
    attack: 700,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('dragon_half', 'damage', 5000, 1200, '龙息轰击', 'Dragon breath') }],
    chargeOmen: omen('dragon_charge', 'hits', 8, 1300, '巨尾横扫', 'Tail sweep'),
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
    xp: 150,
    gold: 120
  },

  // === T3 六属中阶领主 (6) ===
  {
    id: 'lord2_fire',
    name: '焚城炎魔',
    opsName: 'Inferno lord node',
    tier: 3,
    stage: 3,
    element: 'fire',
    hp: 49000,
    attack: 1020,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('lord2_fire_half', 'hits', 8, 2050, '焦土烈环', 'Scorch ring', 2) }],
    chargeOmen: omen('lord2_fire_charge', 'dispel', 1, 1850, '炎魔鞭击', 'Ember lash'),
    drops: { weaponId: 'lord2_sword', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_sword', 'lord2_fire_staff'),
    xp: 250,
    gold: 200
  },
  {
    id: 'lord2_water',
    name: '深渊海皇',
    opsName: 'Abyss emperor node',
    tier: 3,
    stage: 3,
    element: 'water',
    hp: 52000,
    attack: 980,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('lord2_water_half', 'dispel', 1, 1950, '冰铠护体', 'Rime shell', 1, 1) }],
    chargeOmen: omen('lord2_water_charge', 'damage', 8000, 1820, '三叉怒涛', 'Tidal trident'),
    drops: { weaponId: 'lord2_water_bow', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_water_bow', 'lord2_water_sword'),
    xp: 255,
    gold: 205
  },
  {
    id: 'lord2_earth',
    name: '晶界地王',
    opsName: 'Crystal monarch node',
    tier: 3,
    stage: 3,
    element: 'earth',
    hp: 54000,
    attack: 970,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('lord2_earth_half', 'damage', 9000, 2100, '晶盾崩裂', 'Crystal crash') }],
    chargeOmen: omen('lord2_earth_charge', 'hits', 8, 1780, '岩脉震荡', 'Quake pulse'),
    drops: { weaponId: 'lord2_earth_axe', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_earth_axe', 'lord2_earth_spear'),
    xp: 255,
    gold: 205
  },
  {
    id: 'lord_advanced',
    name: '风暴领主',
    opsName: 'Advanced node',
    tier: 3,
    stage: 3,
    element: 'wind',
    hp: 50000,
    attack: 1000,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('advanced_half', 'dispel', 1, 2000, '风暴障壁', 'Storm veil') }],
    chargeOmen: omen('advanced_charge', 'hits', 8, 1800, '旋风斩击', 'Cyclone slash'),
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
    xp: 250,
    gold: 200
  },
  {
    id: 'lord2_light',
    name: '审判炽天使',
    opsName: 'Judgment seraph node',
    tier: 3,
    stage: 3,
    element: 'light',
    hp: 51000,
    attack: 1010,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('lord2_light_half', 'dispel', 1, 2020, '天平圣律', 'Solar edict') }],
    chargeOmen: omen('lord2_light_charge', 'hits', 8, 1850, '圣羽裁刃', 'Winged verdict'),
    drops: { weaponId: 'lord2_light_sword', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_light_sword', 'lord2_light_staff'),
    xp: 260,
    gold: 210
  },
  {
    id: 'lord2_dark',
    name: '冥府黑骑士',
    opsName: 'Dread knight node',
    tier: 3,
    stage: 3,
    element: 'dark',
    hp: 53000,
    attack: 1040,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('lord2_dark_half', 'burstChain', 2, 2150, '冥骑冲锋', 'Dread charge', 1, 2) }],
    chargeOmen: omen('lord2_dark_charge', 'hits', 8, 1900, '幽枪突刺', 'Void thrust'),
    drops: { weaponId: 'lord2_dark_fist', chance: 0.45, material: 'soul', amount: 2 },
    dropPool: T3_POOL('lord2_dark_fist', 'lord2_dark_spear'),
    xp: 265,
    gold: 215
  },

  // === T4 六大古龙 (6) ===
  {
    id: 'ancient_fire',
    name: '炽阳古龙',
    opsName: 'Solar dragon node',
    tier: 4,
    stage: 4,
    element: 'fire',
    hp: 102000,
    attack: 1620,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_fire_half', 'hits', 9, 3450, '日冕龙炎', 'Solar flare', 2) }],
    chargeOmen: omen('ancient_fire_charge', 'damage', 12000, 3050, '熔金吐息', 'Corona breath'),
    drops: { weaponId: 'ancient_fire_sword', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_fire_sword', 'lord3_fire_axe'),
    xp: 410,
    gold: 360
  },
  {
    id: 'ancient_water',
    name: '极渊古龙',
    opsName: 'Frost dragon node',
    tier: 4,
    stage: 4,
    element: 'water',
    hp: 104000,
    attack: 1580,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_water_half', 'dispel', 1, 3400, '极光冰壁', 'Aurora wall') }],
    chargeOmen: omen('ancient_water_charge', 'hits', 8, 2980, '渊潮寒啸', 'Abyss howl'),
    drops: { weaponId: 'ancient_water_staff', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_water_staff', 'lord3_staff'),
    xp: 410,
    gold: 360
  },
  {
    id: 'ancient',
    name: '磐岩古龙',
    opsName: 'Ancient node',
    tier: 4,
    stage: 4,
    element: 'earth',
    hp: 100000,
    attack: 1600,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_half', 'burstChain', 2, 3500, '太古震鸣', 'Elder tremor') }],
    chargeOmen: omen('ancient_charge', 'hits', 6, 3000, '岩翼横扫', 'Stone wing'),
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
    xp: 400,
    gold: 350
  },
  {
    id: 'ancient_wind',
    name: '天穹古龙',
    opsName: 'Sky dragon node',
    tier: 4,
    stage: 4,
    element: 'wind',
    hp: 98000,
    attack: 1650,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_wind_half', 'hits', 10, 3380, '穹顶疾刃', 'Sky volley', 2) }],
    chargeOmen: omen('ancient_wind_charge', 'hits', 8, 2950, '飓风龙息', 'Gale breath'),
    drops: { weaponId: 'ancient_wind_bow', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_wind_bow', 'lord3_wind_bow'),
    xp: 410,
    gold: 360
  },
  {
    id: 'ancient_light',
    name: '圣煌古龙',
    opsName: 'Radiant dragon node',
    tier: 4,
    stage: 4,
    element: 'light',
    hp: 106000,
    attack: 1640,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_light_half', 'burstChain', 2, 3600, '圣轮天罚', 'Halo edict') }],
    chargeOmen: omen('ancient_light_charge', 'dispel', 1, 3100, '耀翼斩击', 'Bright wing'),
    drops: { weaponId: 'ancient_light_spear', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_light_spear', 'lord3_light_sword'),
    xp: 420,
    gold: 370
  },
  {
    id: 'ancient_dark',
    name: '蚀月古龙',
    opsName: 'Eclipse dragon node',
    tier: 4,
    stage: 4,
    element: 'dark',
    hp: 108000,
    attack: 1680,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_dark_half', 'damage', 16000, 3650, '蚀月裂波', 'Eclipse wave') }],
    chargeOmen: omen('ancient_dark_charge', 'dispel', 1, 3150, '暗星吐息', 'Void breath'),
    drops: { weaponId: 'ancient_dark_fist', chance: 0.45, material: 'ancient_core', amount: 2 },
    dropPool: T4_POOL('ancient_dark_fist', 'lord3_dark_spear'),
    xp: 425,
    gold: 375
  },

  // === T5 觉醒 & 极高难 (4) ===
  {
    id: 'awakened_sovereign',
    name: '觉醒圣王',
    opsName: 'Awakened sovereign node',
    tier: 5,
    stage: 5,
    element: 'light',
    hp: 185000,
    attack: 2450,
    chargeMax: 2,
    hpTriggers: [
      { hpPct: 75, omen: omen('sovereign_75', 'dispel', 1, 4300, '双翼圣律', 'Twin decree') },
      { hpPct: 50, omen: omen('sovereign_50', 'hits', 10, 4700, '光暗交锋', 'Dual edge', 2) },
      { hpPct: 25, omen: omen('sovereign_25', 'burstChain', 2, 5000, '王座裁决', 'Throne edict', 1, 2) }
    ],
    chargeOmen: omen('sovereign_charge', 'damage', 22000, 4200, '圣王重斩', 'Royal cleave'),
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
    xp: 620,
    gold: 520
  },
  {
    id: 'ultimate',
    name: '终末巨兽',
    opsName: 'Ultimate node',
    tier: 5,
    stage: 5,
    element: 'dark',
    hp: 200000,
    attack: 2600,
    chargeMax: 2,
    hpTriggers: [75, 50, 25].map((p) => ({
      hpPct: p,
      omen: omen(`ultimate_${p}`, 'hits', 10, 5000, '终末裁决', 'Doomsday pulse')
    })),
    chargeOmen: omen('ultimate_charge', 'damage', 25000, 4500, '裂隙冲击', 'Rift strike', 1, 2),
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
    xp: 650,
    gold: 550
  },
  {
    id: 'chaos_calamity',
    name: '混沌灾厄',
    opsName: 'Chaos calamity node',
    tier: 5,
    stage: 5,
    element: 'dark',
    hp: 225000,
    attack: 2750,
    chargeMax: 2,
    hpTriggers: [
      { hpPct: 75, omen: omen('chaos_75', 'hits', 10, 5200, '锁链崩解', 'Chain break', 2) },
      { hpPct: 50, omen: omen('chaos_50', 'dispel', 1, 5400, '混沌屏障', 'Chaos shell', 1, 2) },
      { hpPct: 25, omen: omen('chaos_25', 'damage', 30000, 5600, '虚空涡流', 'Void spiral') }
    ],
    chargeOmen: omen('chaos_charge', 'damage', 26000, 4800, '灾厄射线', 'Calamity beam'),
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
    xp: 700,
    gold: 600
  },
  {
    id: 'apex_dragon',
    name: '究极龙王',
    opsName: 'Apex dragon node',
    tier: 5,
    stage: 5,
    element: 'light',
    hp: 260000,
    attack: 2950,
    chargeMax: 2,
    hpTriggers: [
      { hpPct: 75, omen: omen('apex_75', 'burstChain', 2, 5400, '棱镜龙威', 'Prism roar') },
      { hpPct: 50, omen: omen('apex_50', 'damage', 36000, 5800, '六翼天灾', 'Apex sweep', 1, 2) },
      { hpPct: 25, omen: omen('apex_25', 'hits', 12, 6200, '龙王终裁', 'Sovereign ray', 2) }
    ],
    chargeOmen: omen('apex_charge', 'dispel', 1, 5100, '星冠龙炎', 'Crown flare'),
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
    xp: 780,
    gold: 680
  },

  // === T6 终局 & 纯色试炼塔 & 无尽地牢 & 彩蛋 (4) ===
  {
    id: 'genesis',
    name: '创世零号',
    opsName: 'Genesis node',
    tier: 6,
    stage: 6,
    element: 'light',
    hp: 400000,
    attack: 4000,
    chargeMax: 2,
    hpTriggers: [75, 50, 25, 10].map((p) => ({
      hpPct: p,
      omen: omen(`genesis_${p}`, 'burstChain', 2, 7000, '星环终律', 'Zero decree')
    })),
    chargeOmen: omen('genesis_charge', 'dispel', 1, 6000, '创世光束', 'Genesis beam'),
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
    xp: 1000,
    gold: 900
  },
  {
    id: 'trial_tower_guardian',
    name: '纯色试炼塔圣像',
    opsName: 'Mono trial tower',
    tier: 6,
    stage: 6,
    element: 'light',
    hp: 280000,
    attack: 3200,
    chargeMax: 2,
    monoElement: true,
    hpTriggers: [
      { hpPct: 60, omen: omen('tower_60', 'burstChain', 2, 5600, '棱晶共鸣', 'Prism lock') },
      { hpPct: 30, omen: omen('tower_30', 'hits', 10, 6200, '石柱轰击', 'Pillar slam', 2) }
    ],
    chargeOmen: omen('tower_charge', 'damage', 30000, 5200, '纯色试炼光束', 'Pure check beam'),
    drops: { weaponId: 'mastery_sword', chance: 0.65, material: 'genesis_core', amount: 2 },
    dropPool: [
      { weaponId: 'mastery_sword', weight: 3 },
      { weaponId: 'mastery_staff', weight: 3 },
      { weaponId: 'mastery_bow', weight: 3 },
      { weaponId: 'mastery_axe', weight: 3 },
      { weaponId: 'mastery_spear', weight: 3 },
      { weaponId: 'mastery_fist', weight: 3 }
    ],
    xp: 900,
    gold: 800
  },
  {
    id: 'endless',
    name: '无尽地牢',
    opsName: 'Endless node',
    tier: 6,
    stage: 6,
    element: 'dark',
    hp: 500000,
    attack: 4500,
    chargeMax: 2,
    endless: true,
    hpTriggers: [{ hpPct: 50, omen: omen('endless_half', 'damage', 50000, 8000, '深渊裁决', 'Abyss verdict') }],
    chargeOmen: omen('endless_charge', 'hits', 10, 7000, '王座重压', 'Throne crush'),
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
    xp: 1200,
    gold: 1000
  },
  {
    id: 'abyss_mimic',
    name: '虚空宝箱怪',
    opsName: 'Bonus cache node',
    tier: 6,
    stage: 2,
    element: 'dark',
    hp: 18000,
    attack: 420,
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
    xp: 220,
    gold: 450
  }
]

export const RAID_BY_ID = Object.fromEntries(RAIDS.map((x) => [x.id, x])) as Record<string, RaidDef>
