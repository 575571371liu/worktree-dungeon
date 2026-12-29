import type { ElementType } from '../../content/elements'
import type { V2CancelRule } from '../protocol'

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
  stage: number
  element: ElementType
  hp: number
  attack: number
  chargeMax: number
  hpTriggers: { hpPct: number; omen: OmenDef }[]
  chargeOmen: OmenDef
  drops: { weaponId: string; chance: number; material: string; amount: number }
  dropPool?: RaidDropEntry[]
  xp: number
  gold: number
}

const omen = (id: string, kind: V2CancelRule['kind'], target: number, damage: number): OmenDef => ({
  id,
  name: '猛烈攻击',
  opsName: 'Heavy load',
  cancelRule: { kind, target },
  damage,
  hits: 1
})

export const RAIDS: readonly RaidDef[] = [
  {
    id: 'tutorial',
    name: '训练石像',
    opsName: 'Training node',
    stage: 0,
    element: 'wind',
    hp: 3000,
    attack: 160,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('training', 'hits', 6, 300),
    drops: { weaponId: 'starter_sword', chance: .5, material: 'basic', amount: 1 },
    dropPool: [
      { weaponId: 'starter_sword', weight: 6 },
      { weaponId: 'fire_lord_sword', weight: 2 },
      { weaponId: 'wind_lord_bow', weight: 2 }
    ],
    xp: 25,
    gold: 20
  },
  {
    id: 'lord',
    name: '烈焰领主',
    opsName: 'Lord node',
    stage: 0,
    element: 'fire',
    hp: 12000,
    attack: 400,
    chargeMax: 3,
    hpTriggers: [],
    chargeOmen: omen('lord_charge', 'hits', 6, 900),
    drops: { weaponId: 'fire_lord_sword', chance: .5, material: 'lord_core', amount: 2 },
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
    xp: 80,
    gold: 60
  },
  {
    id: 'dragon',
    name: '巨龙',
    opsName: 'Dragon node',
    stage: 2,
    element: 'earth',
    hp: 25000,
    attack: 700,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('dragon_half', 'damage', 5000, 1200) }],
    chargeOmen: omen('dragon_charge', 'hits', 8, 1300),
    drops: { weaponId: 'dragon_sword', chance: .45, material: 'dragon_core', amount: 2 },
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
  {
    id: 'lord_advanced',
    name: '风暴领主',
    opsName: 'Advanced node',
    stage: 3,
    element: 'wind',
    hp: 50000,
    attack: 1000,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('advanced_half', 'dispel', 1, 2000) }],
    chargeOmen: omen('advanced_charge', 'hits', 8, 1800),
    drops: { weaponId: 'lord2_sword', chance: .45, material: 'soul', amount: 2 },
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
    id: 'ancient',
    name: '古龙',
    opsName: 'Ancient node',
    stage: 4,
    element: 'earth',
    hp: 100000,
    attack: 1600,
    chargeMax: 3,
    hpTriggers: [{ hpPct: 50, omen: omen('ancient_half', 'burstChain', 2, 3500) }],
    chargeOmen: omen('ancient_charge', 'hits', 6, 3000),
    drops: { weaponId: 'ancient_axe', chance: .45, material: 'ancient_core', amount: 2 },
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
    id: 'ultimate',
    name: '终末巨兽',
    opsName: 'Ultimate node',
    stage: 5,
    element: 'dark',
    hp: 200000,
    attack: 2600,
    chargeMax: 2,
    hpTriggers: [75, 50, 25].map((p) => ({ hpPct: p, omen: omen(`ultimate_${p}`, 'hits', 10, 5000) })),
    chargeOmen: { ...omen('ultimate_charge', 'damage', 25000, 4500), noPotion: 2 },
    drops: { weaponId: 'ultimate_sword', chance: .45, material: 'awakening_stone', amount: 2 },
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
    id: 'genesis',
    name: '创世零号',
    opsName: 'Genesis node',
    stage: 6,
    element: 'light',
    hp: 400000,
    attack: 4000,
    chargeMax: 2,
    hpTriggers: [75, 50, 25, 10].map((p) => ({ hpPct: p, omen: omen(`genesis_${p}`, 'burstChain', 2, 7000) })),
    chargeOmen: omen('genesis_charge', 'dispel', 1, 6000),
    drops: { weaponId: 'mastery_staff', chance: .45, material: 'genesis_core', amount: 2 },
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
    id: 'endless',
    name: '无尽地牢',
    opsName: 'Endless node',
    stage: 6,
    element: 'dark',
    hp: 500000,
    attack: 4500,
    chargeMax: 2,
    hpTriggers: [{ hpPct: 50, omen: omen('endless_half', 'damage', 50000, 8000) }],
    chargeOmen: omen('endless_charge', 'hits', 10, 7000),
    drops: { weaponId: 'type_bow', chance: .45, material: 'endless_core', amount: 2 },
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
  }
]

export const RAID_BY_ID = Object.fromEntries(RAIDS.map((x) => [x.id, x])) as Record<string, RaidDef>
