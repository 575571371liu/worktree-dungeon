import type { CombatClass, ElementType, QualityTier } from '../protocol'

export type DropEntry = {
  itemId: string
  min: number
  max: number
  chance: number
}

export type BossMechanic = 'shield_heavy' | 'flame_burst' | 'frost_prison' | 'star_shield'

export type MonsterDef = {
  id: string
  name: string
  opsName: string
  level: number
  maxHp: number // x10 scale
  attackIntervalMs: number
  maxHit: number // x10 scale
  accuracy: number
  evasion: number
  dr: number
  xpReward: number
  stoneMin: number
  stoneMax: number
  drops: DropEntry[]
  gearDrops?: DropEntry[]
  isBoss?: boolean
  element: ElementType
  combatClass: CombatClass
  bossMechanic?: BossMechanic
}

export type BossMechanicHint = {
  zh: string
  ops: string
}

export const BOSS_MECHANIC_HINTS: Record<BossMechanic, BossMechanicHint> = {
  shield_heavy: {
    zh: '暗影护盾+裂地重击：需破盾/必杀连锁破盾，并以高减伤/护盾/铁壁药水承伤',
    ops: 'shield_up + burst_hit: counter with break/batch_flush, high dr/shield/buf_guard'
  },
  flame_burst: {
    zh: '烈焰喷发+灼烧：需恢复盘技/护盾/水元素抗火，避免脆皮',
    ops: 'flame burst + burn: counter with regen/shield/water element, avoid glass cannon'
  },
  frost_prison: {
    zh: '冰霜禁锢减速+寒冰护甲：需必杀连锁/守护兽/坦克续航',
    ops: 'frost prison slow + frost armor: counter with batch_flush/sidecar/tank sustain'
  },
  star_shield: {
    zh: '星辉屏障+星陨审判：需连击/必杀连锁破障，并以高减伤抗审判',
    ops: 'star barrier + judgment slam: counter with dbl_chain/batch_flush + high dr'
  }
}

export type CombatAreaDef = {
  id: string
  name: string
  opsName: string
  levelRange: string
  isDungeon: boolean
  monsterIds: string[]
  element?: ElementType
  clearCrystals?: number
  tribulation?: boolean
}

export const ELEMENT_CYCLE: readonly ElementType[] = ['metal', 'wood', 'earth', 'water', 'fire']

export const ELEMENT_META: Record<ElementType, { zh: string; ops: string; beats: ElementType }> = {
  metal: { zh: '钢', ops: 'metal', beats: 'wood' },
  wood: { zh: '森', ops: 'wood', beats: 'earth' },
  earth: { zh: '岩', ops: 'earth', beats: 'water' },
  water: { zh: '水', ops: 'water', beats: 'fire' },
  fire: { zh: '火', ops: 'fire', beats: 'metal' }
}

export const COMBAT_CLASS_META: Record<CombatClass, { zh: string; ops: string; beats: CombatClass }> = {
  melee: { zh: '近战', ops: 'melee', beats: 'ranged' },
  ranged: { zh: '远程', ops: 'ranged', beats: 'magic' },
  magic: { zh: '魔法', ops: 'magic', beats: 'melee' }
}

export const ELEMENT_ADVANTAGE_MUL = 1.15
export const ELEMENT_DISADVANTAGE_MUL = 0.85
export const TRIANGLE_ADVANTAGE_MUL = 1.1
export const TRIANGLE_DISADVANTAGE_MUL = 0.9

export function getElementMultiplier(
  attacker: ElementType | null | undefined,
  defender: ElementType | null | undefined
): number {
  if (!attacker || !defender) return 1
  if (attacker === defender) return 1
  if (ELEMENT_META[attacker]?.beats === defender) return ELEMENT_ADVANTAGE_MUL
  if (ELEMENT_META[defender]?.beats === attacker) return ELEMENT_DISADVANTAGE_MUL
  return 1
}

export function getCombatClassMultiplier(
  attacker: CombatClass | null | undefined,
  defender: CombatClass | null | undefined
): number {
  if (!attacker || !defender) return 1
  if (attacker === defender) return 1
  if (COMBAT_CLASS_META[attacker]?.beats === defender) return TRIANGLE_ADVANTAGE_MUL
  if (COMBAT_CLASS_META[defender]?.beats === attacker) return TRIANGLE_DISADVANTAGE_MUL
  return 1
}

export function getCombatClassHitMultiplier(
  attacker: CombatClass | null | undefined,
  defender: CombatClass | null | undefined
): number {
  if (!attacker || !defender || attacker === defender) return 1
  if (COMBAT_CLASS_META[attacker]?.beats === defender) return TRIANGLE_ADVANTAGE_MUL
  if (COMBAT_CLASS_META[defender]?.beats === attacker) return TRIANGLE_DISADVANTAGE_MUL
  return 1
}

/**
 * Pure combat gear quality roll by monster level, boss flag and tribulation depth.
 * Low wilderness stays common-heavy; mid wilderness/blood dungeon bends toward spirit/treasure;
 * high dungeons and deep tribulation layers push treasure/immortal.
 */
export function rollCombatQualityTier(
  monsterLevel: number,
  isBoss: boolean,
  tribulationLayer: number,
  rng: () => number
): QualityTier {
  const lv = Math.max(1, Number.isFinite(monsterLevel) ? monsterLevel : 1)
  const layer = Math.max(0, Number.isFinite(tribulationLayer) ? Math.floor(tribulationLayer) : 0)
  const boss = Boolean(isBoss)
  let spirit = 0.12
  let treasure = 0.03
  let immortal = 0
  if (layer > 0) {
    const t = Math.min(1, (layer - 1) / 24)
    spirit = 0.34 + 0.1 * t
    treasure = 0.22 + 0.25 * t
    immortal = 0.06 + 0.18 * t
    if (boss) {
      spirit += 0.04
      treasure += 0.12
      immortal += 0.1
    }
  } else if (lv <= 10) {
    spirit = boss ? 0.2 : 0.13
    treasure = boss ? 0.05 : 0.025
    immortal = boss ? 0.004 : 0
  } else if (lv <= 34) {
    spirit = boss ? 0.28 : 0.21
    treasure = boss ? 0.13 : 0.065
    immortal = boss ? 0.04 : 0.006
  } else {
    spirit = boss ? 0.28 : 0.24
    treasure = boss ? 0.2 : 0.14
    immortal = boss ? 0.12 : 0.03
  }
  spirit = Math.min(0.75, Math.max(0, spirit))
  treasure = Math.min(0.7, Math.max(0, treasure))
  immortal = Math.min(0.45, Math.max(0, immortal))
  const total = spirit + treasure + immortal
  if (total > 0.95) {
    const scale = 0.95 / total
    spirit *= scale
    treasure *= scale
    immortal *= scale
  }
  const roll = rng()
  if (roll < immortal) return 'immortal'
  if (roll < immortal + treasure) return 'treasure'
  if (roll < immortal + treasure + spirit) return 'spirit'
  return 'common'
}

export const MONSTERS: Record<string, MonsterDef> = {
  // 哥布林森林 (Lv1~10)
  slime: {
    id: 'slime',
    name: '史莱姆',
    opsName: 'mob_slime',
    level: 2,
    maxHp: 45,
    attackIntervalMs: 2800,
    maxHit: 12,
    accuracy: 520,
    evasion: 450,
    dr: 0,
    xpReward: 24,
    stoneMin: 4,
    stoneMax: 9,
    drops: [
      { itemId: 'crimson_berry', min: 1, max: 2, chance: 0.45 },
      { itemId: 'seed_crimson_berry', min: 1, max: 1, chance: 0.25 },
      { itemId: 'copper_ore', min: 1, max: 3, chance: 0.5 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.12 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.08 }
    ],
    gearDrops: [
      { itemId: 'bronze_helmet', min: 1, max: 1, chance: 0.11 },
      { itemId: 'bronze_armor', min: 1, max: 1, chance: 0.12 },
      { itemId: 'bronze_shield', min: 1, max: 1, chance: 0.1 }
    ],
    element: 'water',
    combatClass: 'magic'
  },
  wolf: {
    id: 'wolf',
    name: '森林狼',
    opsName: 'mob_wolf',
    level: 6,
    maxHp: 75,
    attackIntervalMs: 2600,
    maxHit: 18,
    accuracy: 780,
    evasion: 680,
    dr: 0.02,
    xpReward: 42,
    stoneMin: 8,
    stoneMax: 15,
    drops: [
      { itemId: 'seed_gold_rice', min: 1, max: 1, chance: 0.24 },
      { itemId: 'bronze_jade', min: 1, max: 1, chance: 0.06 },
      { itemId: 'crimson_berry', min: 1, max: 2, chance: 0.35 },
      { itemId: 'copper_ore', min: 1, max: 3, chance: 0.45 },
      { itemId: 'iron_ore', min: 1, max: 2, chance: 0.16 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.12 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.09 }
    ],
    gearDrops: [
      { itemId: 'bronze_boots', min: 1, max: 1, chance: 0.12 },
      { itemId: 'bronze_sword', min: 1, max: 1, chance: 0.1 },
      { itemId: 'bronze_bow', min: 1, max: 1, chance: 0.08 }
    ],
    element: 'wood',
    combatClass: 'melee'
  },
  spider: {
    id: 'spider',
    name: '剧毒蜘蛛',
    opsName: 'mob_spider',
    level: 10,
    maxHp: 100,
    attackIntervalMs: 2700,
    maxHit: 24,
    accuracy: 1020,
    evasion: 900,
    dr: 0.03,
    xpReward: 62,
    stoneMin: 12,
    stoneMax: 22,
    drops: [
      { itemId: 'seed_rejuv_herb', min: 1, max: 1, chance: 0.2 },
      { itemId: 'copper_ore', min: 2, max: 4, chance: 0.55 },
      { itemId: 'iron_ore', min: 1, max: 2, chance: 0.28 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.15 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.11 }
    ],
    gearDrops: [
      { itemId: 'bronze_jade', min: 1, max: 1, chance: 0.12 },
      { itemId: 'bronze_helmet', min: 1, max: 1, chance: 0.1 },
      { itemId: 'bronze_bow', min: 1, max: 1, chance: 0.08 },
      { itemId: 'thunder_talisman', min: 1, max: 1, chance: 0.06 }
    ],
    element: 'earth',
    combatClass: 'ranged'
  },

  // 熔岩矿洞 (Lv12~25)
  fire_bat: {
    id: 'fire_bat',
    name: '熔岩蝙蝠',
    opsName: 'mob_bat',
    level: 14,
    maxHp: 135,
    attackIntervalMs: 2600,
    maxHit: 32,
    accuracy: 1350,
    evasion: 1180,
    dr: 0.04,
    xpReward: 95,
    stoneMin: 18,
    stoneMax: 32,
    drops: [
      { itemId: 'iron_ore', min: 2, max: 4, chance: 0.6 },
      { itemId: 'copper_ore', min: 1, max: 3, chance: 0.4 },
      { itemId: 'seed_rejuv_herb', min: 1, max: 1, chance: 0.2 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.16 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.12 },
      { itemId: 'amethyst_ore', min: 1, max: 1, chance: 0.1 }
    ],
    gearDrops: [
      { itemId: 'iron_helmet', min: 1, max: 1, chance: 0.12 },
      { itemId: 'iron_shield', min: 1, max: 1, chance: 0.12 },
      { itemId: 'thunder_talisman', min: 1, max: 1, chance: 0.1 }
    ],
    element: 'fire',
    combatClass: 'magic'
  },
  stone_golem: {
    id: 'stone_golem',
    name: '石像鬼',
    opsName: 'mob_golem',
    level: 18,
    maxHp: 185,
    attackIntervalMs: 3100,
    maxHit: 40,
    accuracy: 1620,
    evasion: 1450,
    dr: 0.08,
    xpReward: 130,
    stoneMin: 24,
    stoneMax: 42,
    drops: [
      { itemId: 'iron_ore', min: 2, max: 5, chance: 0.65 },
      { itemId: 'seed_turtle_melon', min: 1, max: 1, chance: 0.16 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.2 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.15 },
      { itemId: 'amethyst_ore', min: 1, max: 2, chance: 0.16 },
      { itemId: 'amethyst_shard', min: 1, max: 1, chance: 0.08 }
    ],
    gearDrops: [
      { itemId: 'iron_armor', min: 1, max: 1, chance: 0.14 },
      { itemId: 'iron_boots', min: 1, max: 1, chance: 0.12 },
      { itemId: 'iron_sword', min: 1, max: 1, chance: 0.12 }
    ],
    element: 'earth',
    combatClass: 'melee'
  },
  corpse_puppet: {
    id: 'corpse_puppet',
    name: '骷髅战士',
    opsName: 'mob_puppet',
    level: 24,
    maxHp: 225,
    attackIntervalMs: 2800,
    maxHit: 48,
    accuracy: 1980,
    evasion: 1750,
    dr: 0.08,
    xpReward: 175,
    stoneMin: 32,
    stoneMax: 56,
    drops: [
      { itemId: 'iron_ore', min: 2, max: 4, chance: 0.55 },
      { itemId: 'amethyst_ore', min: 1, max: 3, chance: 0.3 },
      { itemId: 'seed_turtle_melon', min: 1, max: 1, chance: 0.2 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.2 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.18 },
      { itemId: 'amethyst_shard', min: 1, max: 1, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'iron_jade', min: 1, max: 1, chance: 0.12 },
      { itemId: 'iron_bow', min: 1, max: 1, chance: 0.12 },
      { itemId: 'iron_sword', min: 1, max: 1, chance: 0.1 }
    ],
    element: 'metal',
    combatClass: 'ranged'
  },

  // 血色地牢 (5-wave dungeon)
  blood_guard_1: {
    id: 'blood_guard_1',
    name: '血色卫兵',
    opsName: 'dng_w1',
    level: 16,
    maxHp: 160,
    attackIntervalMs: 2700,
    maxHit: 36,
    accuracy: 1500,
    evasion: 1300,
    dr: 0.05,
    xpReward: 110,
    stoneMin: 20,
    stoneMax: 35,
    drops: [
      { itemId: 'iron_ore', min: 2, max: 4, chance: 0.55 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.18 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.14 }
    ],
    gearDrops: [
      { itemId: 'iron_shield', min: 1, max: 1, chance: 0.2 },
      { itemId: 'iron_helmet', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_armor', min: 1, max: 1, chance: 0.15 }
    ],
    element: 'fire',
    combatClass: 'melee'
  },
  blood_guard_2: {
    id: 'blood_guard_2',
    name: '血色骑士',
    opsName: 'dng_w2',
    level: 20,
    maxHp: 200,
    attackIntervalMs: 2700,
    maxHit: 44,
    accuracy: 1800,
    evasion: 1550,
    dr: 0.07,
    xpReward: 145,
    stoneMin: 28,
    stoneMax: 45,
    drops: [
      { itemId: 'iron_ore', min: 2, max: 4, chance: 0.55 },
      { itemId: 'amethyst_ore', min: 1, max: 2, chance: 0.22 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.2 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'iron_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'iron_armor', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_boots', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'fire',
    combatClass: 'melee'
  },
  blood_guard_3: {
    id: 'blood_guard_3',
    name: '亡灵法师',
    opsName: 'dng_w3',
    level: 24,
    maxHp: 235,
    attackIntervalMs: 2600,
    maxHit: 52,
    accuracy: 2100,
    evasion: 1800,
    dr: 0.08,
    xpReward: 180,
    stoneMin: 35,
    stoneMax: 58,
    drops: [
      { itemId: 'amethyst_ore', min: 1, max: 3, chance: 0.4 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.22 },
      { itemId: 'rune_stone', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_shard', min: 1, max: 1, chance: 0.12 }
    ],
    gearDrops: [
      { itemId: 'iron_bow', min: 1, max: 1, chance: 0.2 },
      { itemId: 'thunder_talisman', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_jade', min: 1, max: 1, chance: 0.2 }
    ],
    element: 'earth',
    combatClass: 'magic'
  },
  blood_guard_4: {
    id: 'blood_guard_4',
    name: '暗影骑士',
    opsName: 'dng_w4',
    level: 28,
    maxHp: 270,
    attackIntervalMs: 2600,
    maxHit: 58,
    accuracy: 2400,
    evasion: 2050,
    dr: 0.1,
    xpReward: 220,
    stoneMin: 45,
    stoneMax: 72,
    drops: [
      { itemId: 'amethyst_shard', min: 1, max: 2, chance: 0.45 },
      { itemId: 'amethyst_ore', min: 1, max: 3, chance: 0.35 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.24 },
      { itemId: 'star_dust', min: 1, max: 1, chance: 0.1 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_shield', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_helmet', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'metal',
    combatClass: 'ranged'
  },
  abyss_boss: {
    id: 'abyss_boss',
    name: '深渊领主',
    opsName: 'dng_boss',
    level: 34,
    maxHp: 420,
    attackIntervalMs: 3000,
    maxHit: 72, // normal; heavy hit is 1.75x (~126), mitigated by DR% (26% -> ~93)
    accuracy: 2900,
    evasion: 2500,
    dr: 0.12,
    xpReward: 420,
    stoneMin: 120,
    stoneMax: 180,
    isBoss: true,
    bossMechanic: 'shield_heavy',
    drops: [
      { itemId: 'amethyst_shard', min: 2, max: 4, chance: 0.95 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.45 },
      { itemId: 'rune_stone', min: 2, max: 3, chance: 0.85 },
      { itemId: 'amethyst_ore', min: 2, max: 4, chance: 0.75 },
      { itemId: 'seed_turtle_melon', min: 1, max: 2, chance: 0.45 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 1 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.65 }
    ],
    element: 'earth',
    combatClass: 'melee'
  },

  // 烈焰要塞 (Lv 42~58, fire)
  furnace_imp: {
    id: 'furnace_imp',
    name: '火焰小鬼',
    opsName: 'dng_f_w1',
    level: 42,
    maxHp: 520,
    attackIntervalMs: 2700,
    maxHit: 92,
    accuracy: 3600,
    evasion: 3000,
    dr: 0.08,
    xpReward: 250,
    stoneMin: 60,
    stoneMax: 100,
    drops: [
      { itemId: 'amethyst_shard', min: 1, max: 3, chance: 0.45 },
      { itemId: 'amethyst_ore', min: 2, max: 4, chance: 0.45 },
      { itemId: 'star_dust', min: 1, max: 1, chance: 0.15 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'iron_sword', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_bow', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_helmet', min: 1, max: 1, chance: 0.16 }
    ],
    element: 'fire',
    combatClass: 'magic'
  },
  furnace_guard: {
    id: 'furnace_guard',
    name: '烈焰守卫',
    opsName: 'dng_f_w2',
    level: 46,
    maxHp: 680,
    attackIntervalMs: 2800,
    maxHit: 108,
    accuracy: 4100,
    evasion: 3400,
    dr: 0.12,
    xpReward: 320,
    stoneMin: 75,
    stoneMax: 120,
    drops: [
      { itemId: 'amethyst_shard', min: 1, max: 3, chance: 0.5 },
      { itemId: 'star_core', min: 1, max: 1, chance: 0.16 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.18 }
    ],
    gearDrops: [
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_shield', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_helmet', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'fire',
    combatClass: 'melee'
  },
  furnace_witch: {
    id: 'furnace_witch',
    name: '火焰女巫',
    opsName: 'dng_f_w3',
    level: 50,
    maxHp: 800,
    attackIntervalMs: 2600,
    maxHit: 122,
    accuracy: 4500,
    evasion: 3700,
    dr: 0.1,
    xpReward: 400,
    stoneMin: 90,
    stoneMax: 145,
    drops: [
      { itemId: 'amethyst_shard', min: 2, max: 4, chance: 0.5 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.2 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.18 }
    ],
    gearDrops: [
      { itemId: 'amethyst_talisman', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_jade', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_boots', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'fire',
    combatClass: 'magic'
  },
  furnace_golem: {
    id: 'furnace_golem',
    name: '熔岩巨人',
    opsName: 'dng_f_w4',
    level: 54,
    maxHp: 980,
    attackIntervalMs: 3200,
    maxHit: 138,
    accuracy: 4900,
    evasion: 4000,
    dr: 0.16,
    xpReward: 480,
    stoneMin: 110,
    stoneMax: 170,
    drops: [
      { itemId: 'rune_stone', min: 1, max: 3, chance: 0.28 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.24 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.24 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_bow', min: 1, max: 1, chance: 0.2 }
    ],
    element: 'fire',
    combatClass: 'melee'
  },
  sky_furnace_boss: {
    id: 'sky_furnace_boss',
    name: '烈焰领主',
    opsName: 'dng_f_boss',
    level: 58,
    maxHp: 1500,
    attackIntervalMs: 3000,
    maxHit: 164,
    accuracy: 5400,
    evasion: 4300,
    dr: 0.18,
    xpReward: 900,
    stoneMin: 240,
    stoneMax: 360,
    isBoss: true,
    bossMechanic: 'flame_burst',
    drops: [
      { itemId: 'furnace_core', min: 1, max: 2, chance: 0.95 },
      { itemId: 'star_dust', min: 2, max: 3, chance: 0.8 },
      { itemId: 'star_core', min: 2, max: 4, chance: 0.8 },
      { itemId: 'guardian_shard', min: 1, max: 2, chance: 0.35 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 1 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.7 }
    ],
    element: 'fire',
    combatClass: 'magic'
  },

  // 霜渊神殿 (Lv 48~64, water)
  frost_wraith: {
    id: 'frost_wraith',
    name: '冰霜幽魂',
    opsName: 'dng_i_w1',
    level: 48,
    maxHp: 620,
    attackIntervalMs: 2700,
    maxHit: 106,
    accuracy: 4300,
    evasion: 3600,
    dr: 0.09,
    xpReward: 300,
    stoneMin: 70,
    stoneMax: 115,
    drops: [
      { itemId: 'amethyst_shard', min: 1, max: 3, chance: 0.45 },
      { itemId: 'amethyst_ore', min: 2, max: 4, chance: 0.45 },
      { itemId: 'star_dust', min: 1, max: 1, chance: 0.15 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'iron_bow', min: 1, max: 1, chance: 0.18 },
      { itemId: 'thunder_talisman', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_jade', min: 1, max: 1, chance: 0.16 }
    ],
    element: 'water',
    combatClass: 'magic'
  },
  frost_knight: {
    id: 'frost_knight',
    name: '寒冰骑士',
    opsName: 'dng_i_w2',
    level: 52,
    maxHp: 820,
    attackIntervalMs: 2900,
    maxHit: 122,
    accuracy: 4700,
    evasion: 3900,
    dr: 0.14,
    xpReward: 380,
    stoneMin: 85,
    stoneMax: 135,
    drops: [
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.2 },
      { itemId: 'amethyst_shard', min: 1, max: 3, chance: 0.5 },
      { itemId: 'star_core', min: 1, max: 1, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_shield', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_helmet', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'water',
    combatClass: 'melee'
  },
  frost_serpent: {
    id: 'frost_serpent',
    name: '冰霜巨蟒',
    opsName: 'dng_i_w3',
    level: 56,
    maxHp: 940,
    attackIntervalMs: 2600,
    maxHit: 136,
    accuracy: 5100,
    evasion: 4200,
    dr: 0.12,
    xpReward: 470,
    stoneMin: 100,
    stoneMax: 160,
    drops: [
      { itemId: 'amethyst_shard', min: 2, max: 4, chance: 0.5 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.22 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.18 }
    ],
    gearDrops: [
      { itemId: 'amethyst_bow', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_jade', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_boots', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'water',
    combatClass: 'ranged'
  },
  frost_sentinel: {
    id: 'frost_sentinel',
    name: '寒冰哨兵',
    opsName: 'dng_i_w4',
    level: 60,
    maxHp: 1120,
    attackIntervalMs: 3200,
    maxHit: 152,
    accuracy: 5500,
    evasion: 4500,
    dr: 0.18,
    xpReward: 560,
    stoneMin: 120,
    stoneMax: 190,
    drops: [
      { itemId: 'rune_stone', min: 2, max: 3, chance: 0.3 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.26 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.26 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_talisman', min: 1, max: 1, chance: 0.2 }
    ],
    element: 'water',
    combatClass: 'melee'
  },
  frost_abyss_boss: {
    id: 'frost_abyss_boss',
    name: '冰霜女王',
    opsName: 'dng_i_boss',
    level: 64,
    maxHp: 1700,
    attackIntervalMs: 3000,
    maxHit: 180,
    accuracy: 6000,
    evasion: 4800,
    dr: 0.2,
    xpReward: 1100,
    stoneMin: 280,
    stoneMax: 420,
    isBoss: true,
    bossMechanic: 'frost_prison',
    drops: [
      { itemId: 'frost_marrow', min: 1, max: 2, chance: 0.95 },
      { itemId: 'star_dust', min: 2, max: 3, chance: 0.8 },
      { itemId: 'star_core', min: 2, max: 4, chance: 0.8 },
      { itemId: 'guardian_shard', min: 1, max: 2, chance: 0.35 }
    ],
    gearDrops: [
      { itemId: 'amethyst_bow', min: 1, max: 1, chance: 1 },
      { itemId: 'amethyst_shield', min: 1, max: 1, chance: 0.7 }
    ],
    element: 'water',
    combatClass: 'magic'
  },

  // 星界圣殿 (Lv 55~72, metal)
  astral_wisp: {
    id: 'astral_wisp',
    name: '星界幽灵',
    opsName: 'dng_a_w1',
    level: 55,
    maxHp: 760,
    attackIntervalMs: 2600,
    maxHit: 128,
    accuracy: 5200,
    evasion: 4400,
    dr: 0.1,
    xpReward: 380,
    stoneMin: 90,
    stoneMax: 150,
    drops: [
      { itemId: 'amethyst_shard', min: 2, max: 3, chance: 0.45 },
      { itemId: 'amethyst_ore', min: 2, max: 4, chance: 0.45 },
      { itemId: 'star_dust', min: 1, max: 1, chance: 0.16 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.16 }
    ],
    gearDrops: [
      { itemId: 'amethyst_talisman', min: 1, max: 1, chance: 0.18 },
      { itemId: 'iron_bow', min: 1, max: 1, chance: 0.18 },
      { itemId: 'amethyst_helmet', min: 1, max: 1, chance: 0.16 }
    ],
    element: 'metal',
    combatClass: 'magic'
  },
  astral_blade: {
    id: 'astral_blade',
    name: '星界利刃',
    opsName: 'dng_a_w2',
    level: 60,
    maxHp: 960,
    attackIntervalMs: 2800,
    maxHit: 148,
    accuracy: 5700,
    evasion: 4700,
    dr: 0.14,
    xpReward: 480,
    stoneMin: 110,
    stoneMax: 175,
    drops: [
      { itemId: 'rune_stone', min: 1, max: 3, chance: 0.24 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.2 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.18 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_boots', min: 1, max: 1, chance: 0.18 }
    ],
    element: 'metal',
    combatClass: 'ranged'
  },
  astral_beast: {
    id: 'astral_beast',
    name: '星界巨兽',
    opsName: 'dng_a_w3',
    level: 64,
    maxHp: 1120,
    attackIntervalMs: 2900,
    maxHit: 164,
    accuracy: 6100,
    evasion: 5000,
    dr: 0.13,
    xpReward: 580,
    stoneMin: 130,
    stoneMax: 200,
    drops: [
      { itemId: 'amethyst_shard', min: 2, max: 4, chance: 0.5 },
      { itemId: 'star_dust', min: 1, max: 2, chance: 0.24 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.22 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_shield', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_jade', min: 1, max: 1, chance: 0.2 }
    ],
    element: 'metal',
    combatClass: 'melee'
  },
  astral_guardian: {
    id: 'astral_guardian',
    name: '星界守卫',
    opsName: 'dng_a_w4',
    level: 68,
    maxHp: 1300,
    attackIntervalMs: 3100,
    maxHit: 182,
    accuracy: 6500,
    evasion: 5300,
    dr: 0.2,
    xpReward: 680,
    stoneMin: 150,
    stoneMax: 230,
    drops: [
      { itemId: 'rune_stone', min: 2, max: 4, chance: 0.32 },
      { itemId: 'star_dust', min: 2, max: 3, chance: 0.3 },
      { itemId: 'star_core', min: 2, max: 3, chance: 0.28 }
    ],
    gearDrops: [
      { itemId: 'amethyst_sword', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_armor', min: 1, max: 1, chance: 0.2 },
      { itemId: 'amethyst_talisman', min: 1, max: 1, chance: 0.2 }
    ],
    element: 'metal',
    combatClass: 'melee'
  },
  astral_domain_boss: {
    id: 'astral_domain_boss',
    name: '星界之主',
    opsName: 'dng_a_boss',
    level: 72,
    maxHp: 2000,
    attackIntervalMs: 3100,
    maxHit: 212,
    accuracy: 7000,
    evasion: 5600,
    dr: 0.22,
    xpReward: 1400,
    stoneMin: 360,
    stoneMax: 520,
    isBoss: true,
    bossMechanic: 'star_shield',
    drops: [
      { itemId: 'astral_meteor', min: 1, max: 2, chance: 0.95 },
      { itemId: 'star_dust', min: 2, max: 4, chance: 0.85 },
      { itemId: 'star_core', min: 2, max: 4, chance: 0.85 },
      { itemId: 'guardian_shard', min: 1, max: 2, chance: 0.4 }
    ],
    gearDrops: [
      { itemId: 'amethyst_talisman', min: 1, max: 1, chance: 1 },
      { itemId: 'ex_chaos_sword', min: 1, max: 1, chance: 0.6 }
    ],
    element: 'metal',
    combatClass: 'magic'
  }
}

export const COMBAT_AREAS: CombatAreaDef[] = [
  {
    id: 'forest',
    name: '哥布林森林',
    opsName: 'suite_forest',
    levelRange: 'Lv 1-10',
    isDungeon: false,
    monsterIds: ['slime', 'wolf', 'spider']
  },
  {
    id: 'mine_ruins',
    name: '熔岩矿洞',
    opsName: 'suite_mine',
    levelRange: 'Lv 12-25',
    isDungeon: false,
    monsterIds: ['fire_bat', 'stone_golem', 'corpse_puppet']
  },
  {
    id: 'blood_realm',
    name: '血色地牢',
    opsName: 'suite_abyss',
    levelRange: '5 层地牢',
    isDungeon: true,
    monsterIds: ['blood_guard_1', 'blood_guard_2', 'blood_guard_3', 'blood_guard_4', 'abyss_boss'],
    clearCrystals: 3
  }
]

export const M3_AREAS: CombatAreaDef[] = [
  {
    id: 'sky_furnace',
    name: '烈焰要塞',
    opsName: 'suite_furnace',
    levelRange: 'Lv 42-58 · 火元素',
    isDungeon: true,
    element: 'fire',
    clearCrystals: 12,
    monsterIds: ['furnace_imp', 'furnace_guard', 'furnace_witch', 'furnace_golem', 'sky_furnace_boss']
  },
  {
    id: 'frost_abyss',
    name: '霜渊神殿',
    opsName: 'suite_frost',
    levelRange: 'Lv 48-64 · 水元素',
    isDungeon: true,
    element: 'water',
    clearCrystals: 16,
    monsterIds: ['frost_wraith', 'frost_knight', 'frost_serpent', 'frost_sentinel', 'frost_abyss_boss']
  },
  {
    id: 'astral_domain',
    name: '星界圣殿',
    opsName: 'suite_astral',
    levelRange: 'Lv 55-72 · 钢元素',
    isDungeon: true,
    element: 'metal',
    clearCrystals: 20,
    monsterIds: ['astral_wisp', 'astral_blade', 'astral_beast', 'astral_guardian', 'astral_domain_boss']
  },
  {
    id: 'tribulation',
    name: '大秘境（词缀层）',
    opsName: 'suite_chaos',
    levelRange: '无限层 · 词缀',
    isDungeon: true,
    tribulation: true,
    clearCrystals: 4,
    monsterIds: []
  }
]

export const ALL_COMBAT_AREAS: CombatAreaDef[] = [...COMBAT_AREAS, ...M3_AREAS]

export const AREA_BY_ID: Record<string, CombatAreaDef> = Object.fromEntries(
  ALL_COMBAT_AREAS.map((a) => [a.id, a])
)

export const REALM_TIERS = [
  { minLevel: 1, title: '新兵', ops: 'tier_1' },
  { minLevel: 15, title: '冒险者', ops: 'tier_2' },
  { minLevel: 30, title: '精锐', ops: 'tier_3' },
  { minLevel: 50, title: '领主', ops: 'tier_4' },
  { minLevel: 75, title: '传奇', ops: 'tier_5' }
] as const

export function getRealmInfo(combatLevel: number): { title: string; ops: string } {
  let result: { title: string; ops: string } = { title: REALM_TIERS[0].title, ops: REALM_TIERS[0].ops }
  for (const tier of REALM_TIERS) {
    if (combatLevel >= tier.minLevel) {
      result = { title: tier.title, ops: tier.ops }
    }
  }
  return result
}

export type TribulationAffixId = 'enemy_regen' | 'no_potion' | 'haste_20' | 'thick_shield'

export type TribulationAffixDef = {
  id: TribulationAffixId
  nameZh: string
  nameOps: string
  descZh: string
  descOps: string
}

export const TRIBULATION_AFFIX_ORDER: TribulationAffixId[] = [
  'enemy_regen',
  'no_potion',
  'haste_20',
  'thick_shield'
]

export const TRIBULATION_AFFIXES: Record<TribulationAffixId, TribulationAffixDef> = {
  enemy_regen: {
    id: 'enemy_regen',
    nameZh: '怪物回血',
    nameOps: 'mob_regen',
    descZh: '怪物每秒回复 1.5% 生命',
    descOps: 'mob regenerates 1.5% hp/s'
  },
  no_potion: {
    id: 'no_potion',
    nameZh: '禁药水',
    nameOps: 'no_buf',
    descZh: '本层无法使用药水',
    descOps: 'buffers disabled'
  },
  haste_20: {
    id: 'haste_20',
    nameZh: '怪物攻速+20%',
    nameOps: 'mob_haste',
    descZh: '怪物攻击速度 +20%',
    descOps: 'mob attack speed +20%'
  },
  thick_shield: {
    id: 'thick_shield',
    nameZh: '强化护盾',
    nameOps: 'thick_shield',
    descZh: '护盾效果强化',
    descOps: 'shield_up reinforced'
  }
}

export const TRIBULATION_TOTAL_WAVES = 5
export const TRIBULATION_NO_POTION_REGEN_PER_SEC = 0.015

export function getTribulationAffixes(layer: number): TribulationAffixId[] {
  const safeLayer = Math.max(1, Math.floor(Number.isFinite(layer) ? layer : 1))
  const first = TRIBULATION_AFFIX_ORDER[(safeLayer - 1) % TRIBULATION_AFFIX_ORDER.length]
  if (safeLayer >= 2 && safeLayer % 2 === 0) {
    const second = TRIBULATION_AFFIX_ORDER[safeLayer % TRIBULATION_AFFIX_ORDER.length]
    return first === second ? [first] : [first, second]
  }
  return [first]
}

export function getTribulationRewards(layer: number): { crystals: number; stones: number } {
  const safeLayer = Math.max(1, Math.floor(Number.isFinite(layer) ? layer : 1))
  return {
    crystals: 4 + safeLayer * 2,
    stones: 100 + safeLayer * 60
  }
}

export function getTribulationMonsterDef(layer: number, waveIndex: number): MonsterDef {
  const safeLayer = Math.max(1, Math.floor(Number.isFinite(layer) ? layer : 1))
  const wave = Math.max(0, Math.min(TRIBULATION_TOTAL_WAVES - 1, Math.floor(waveIndex)))
  const isBoss = wave === TRIBULATION_TOTAL_WAVES - 1
  const l = safeLayer - 1
  const hpScale = 1 + 0.3 * l + 0.02 * l * l
  const atkScale = 1 + 0.18 * l + 0.008 * l * l
  const waveHpMul = isBoss ? 1.85 : 1 + wave * 0.18
  const waveAtkMul = isBoss ? 1.4 : 1 + wave * 0.08
  const elements: ElementType[] = ['fire', 'water', 'metal', 'wood', 'earth']
  const classes: CombatClass[] = ['melee', 'ranged', 'magic']
  const element = elements[(wave + l) % elements.length]
  const combatClass = classes[(wave + safeLayer) % classes.length]
  const gearPool = [
    'amethyst_sword',
    'amethyst_armor',
    'amethyst_shield',
    'amethyst_bow',
    'amethyst_talisman',
    'amethyst_helmet',
    'amethyst_boots',
    'amethyst_jade'
  ]
  const primaryGear = gearPool[(wave + l) % gearPool.length]
  const secondaryGear = gearPool[(wave + l + 3) % gearPool.length]
  const gearDrops: DropEntry[] = isBoss
    ? [
        { itemId: primaryGear, min: 1, max: 1, chance: 1 },
        { itemId: secondaryGear, min: 1, max: 1, chance: 0.7 }
      ]
    : [{ itemId: primaryGear, min: 1, max: 1, chance: 0.45 }]
  return {
    id: `chaos_l${safeLayer}_w${wave}`,
    name: isBoss ? `大秘境·第${safeLayer}层 首领` : `大秘境·第${safeLayer}层 怪物 ${wave + 1}`,
    opsName: `chaos_l${safeLayer}_w${wave}`,
    level: 30 + safeLayer * 4 + wave * 2,
    maxHp: Math.max(180, Math.floor(180 * hpScale * waveHpMul)),
    attackIntervalMs: Math.max(2200, 2800 - Math.min(600, safeLayer * 10)),
    maxHit: Math.max(40, Math.floor(40 * atkScale * waveAtkMul)),
    accuracy: Math.floor(1600 * (1 + 0.12 * l + wave * 0.04)),
    evasion: Math.floor(1400 * (1 + 0.1 * l + wave * 0.035)),
    dr: Math.min(0.4, 0.05 + wave * 0.02 + safeLayer * 0.002),
    xpReward: Math.floor(120 * (1 + 0.25 * l) + safeLayer * safeLayer * 4 + wave * 40),
    stoneMin: Math.floor(30 * (1 + 0.5 * l) + wave * 12),
    stoneMax: Math.floor(55 * (1 + 0.6 * l) + wave * 18),
    isBoss,
    bossMechanic: isBoss ? 'star_shield' : undefined,
    drops: [
      { itemId: 'star_dust', min: 1, max: 1 + Math.min(2, Math.floor(safeLayer / 10)), chance: 0.24 },
      { itemId: 'amethyst_shard', min: 1, max: 2, chance: 0.3 },
      { itemId: 'star_core', min: 1, max: 2, chance: 0.2 },
      { itemId: 'rune_stone', min: 1, max: 2, chance: 0.2 },
      { itemId: 'spirit_gem', min: 1, max: 1, chance: 0.16 }
    ],
    gearDrops,
    element,
    combatClass
  }
}

export function getRealmTierIndex(combatLevel: number): number {
  let idx = 0
  REALM_TIERS.forEach((tier, i) => {
    if (combatLevel >= tier.minLevel) idx = i
  })
  return idx
}
