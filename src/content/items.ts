import type { ChestTier, CombatClass, ElementType, EquipSlot, QualityTier } from '../protocol'

export type ItemCategory =
  | 'ore'
  | 'ingot'
  | 'gem'
  | 'crop'
  | 'seed'
  | 'food'
  | 'potion'
  | 'gear'
  | 'material'
  | 'wood'
  | 'fish'

export type ItemDef = {
  id: string
  name: string
  opsName: string
  category: ItemCategory
  sellPrice: number
  healAmount?: number
  potionKind?: 'rejuvenate' | 'turtle_guard'
  potionCharges?: number
  slot?: EquipSlot
  atkBonus?: number
  strBonus?: number
  defBonus?: number
  dr?: number // 0..1
  speedDeltaMs?: number
  cropId?: string
  element?: ElementType
  combatClass?: CombatClass
}

export const ITEMS: Record<string, ItemDef> = {
  // Ores & raw materials
  copper_ore: { id: 'copper_ore', name: '铜矿', opsName: 'raw_copper', category: 'ore', sellPrice: 4 },
  iron_ore: { id: 'iron_ore', name: '铁矿', opsName: 'raw_iron', category: 'ore', sellPrice: 12 },
  amethyst_ore: { id: 'amethyst_ore', name: '秘银矿', opsName: 'raw_amethyst', category: 'ore', sellPrice: 28 },
  star_core: { id: 'star_core', name: '星铁矿', opsName: 'raw_starcore', category: 'ore', sellPrice: 120 },
  spirit_gem: { id: 'spirit_gem', name: '原石宝石', opsName: 'aux_gem', category: 'gem', sellPrice: 35 },
  amethyst_shard: { id: 'amethyst_shard', name: '秘银碎片', opsName: 'aux_shard', category: 'material', sellPrice: 45 },
  rune_stone: { id: 'rune_stone', name: '符文石', opsName: 'stage_token', category: 'material', sellPrice: 25 },
  star_dust: { id: 'star_dust', name: '星辰粉末', opsName: 'mat_startdust', category: 'material', sellPrice: 180 },
  guardian_shard: { id: 'guardian_shard', name: '守护徽章', opsName: 'sidecar_chip', category: 'material', sellPrice: 90 },
  furnace_core: { id: 'furnace_core', name: '熔火核心', opsName: 'mat_furnacecore', category: 'material', sellPrice: 260 },
  frost_marrow: { id: 'frost_marrow', name: '霜渊骨髓', opsName: 'mat_frostmarrow', category: 'material', sellPrice: 300 },
  astral_meteor: { id: 'astral_meteor', name: '星界陨石', opsName: 'mat_astralmeteor', category: 'material', sellPrice: 360 },

  // Ingots
  bronze_ingot: { id: 'bronze_ingot', name: '青铜锭', opsName: 'ing_bronze', category: 'ingot', sellPrice: 12 },
  iron_ingot: { id: 'iron_ingot', name: '铁锭', opsName: 'ing_iron', category: 'ingot', sellPrice: 34 },
  amethyst_ingot: { id: 'amethyst_ingot', name: '秘银锭', opsName: 'ing_amethyst', category: 'ingot', sellPrice: 82 },

  // Crops
  crimson_berry: { id: 'crimson_berry', name: '浆果', opsName: 'res_berry', category: 'crop', sellPrice: 4 },
  gold_rice: { id: 'gold_rice', name: '黄金小麦', opsName: 'res_rice', category: 'crop', sellPrice: 8 },
  rejuv_herb: { id: 'rejuv_herb', name: '治疗草药', opsName: 'res_herb', category: 'crop', sellPrice: 14 },
  turtle_melon: { id: 'turtle_melon', name: '铁皮南瓜', opsName: 'res_melon', category: 'crop', sellPrice: 24 },

  // Wood (woodcutting)
  pine_wood: { id: 'pine_wood', name: '橡木', opsName: 'log_pine', category: 'wood', sellPrice: 5 },
  iron_birch: { id: 'iron_birch', name: '铁杉木', opsName: 'log_birch', category: 'wood', sellPrice: 16 },
  purple_sandal: { id: 'purple_sandal', name: '秘银木', opsName: 'log_sandal', category: 'wood', sellPrice: 38 },
  fusang_divine: { id: 'fusang_divine', name: '世界树枝', opsName: 'log_fusang', category: 'wood', sellPrice: 110 },

  // Fish (fishing)
  blue_scale_fish: { id: 'blue_scale_fish', name: '鳟鱼', opsName: 'fish_blue', category: 'fish', sellPrice: 6 },
  silver_carp: { id: 'silver_carp', name: '银鳕鱼', opsName: 'fish_silver', category: 'fish', sellPrice: 18 },
  dragon_carp: { id: 'dragon_carp', name: '黄金鲤', opsName: 'fish_dragon', category: 'fish', sellPrice: 42 },
  kun_scale: { id: 'kun_scale', name: '深海龙鱼', opsName: 'fish_kun', category: 'fish', sellPrice: 125 },

  // Seeds
  seed_crimson_berry: { id: 'seed_crimson_berry', name: '浆果种子', opsName: 'seed_berry', category: 'seed', sellPrice: 2, cropId: 'crimson_berry' },
  seed_gold_rice: { id: 'seed_gold_rice', name: '黄金麦种', opsName: 'seed_rice', category: 'seed', sellPrice: 5, cropId: 'gold_rice' },
  seed_rejuv_herb: { id: 'seed_rejuv_herb', name: '草药种子', opsName: 'seed_herb', category: 'seed', sellPrice: 10, cropId: 'rejuv_herb' },
  seed_turtle_melon: { id: 'seed_turtle_melon', name: '南瓜种子', opsName: 'seed_melon', category: 'seed', sellPrice: 18, cropId: 'turtle_melon' },

  // Foods
  spirit_fruit_cake: { id: 'spirit_fruit_cake', name: '浆果派', opsName: 'ration_t1', category: 'food', sellPrice: 8, healAmount: 20 },
  fasting_cake: { id: 'fasting_cake', name: '麦香面包', opsName: 'ration_t2', category: 'food', sellPrice: 20, healAmount: 50 },
  fish_soup: { id: 'fish_soup', name: '烤鳟鱼', opsName: 'ration_fish_t1', category: 'food', sellPrice: 12, healAmount: 28 },
  silver_fish_slice: {
    id: 'silver_fish_slice',
    name: '煎鳕鱼',
    opsName: 'ration_fish_t2',
    category: 'food',
    sellPrice: 36,
    healAmount: 65
  },
  dragon_carp_feast: {
    id: 'dragon_carp_feast',
    name: '秘制鱼排',
    opsName: 'ration_fish_t3',
    category: 'food',
    sellPrice: 80,
    healAmount: 110
  },
  kun_feast: { id: 'kun_feast', name: '深海鱼宴', opsName: 'ration_fish_t4', category: 'food', sellPrice: 220, healAmount: 180 },

  // Potions
  rejuvenate_pill: {
    id: 'rejuvenate_pill',
    name: '急救药水',
    opsName: 'buf_rejuv',
    category: 'potion',
    sellPrice: 36,
    potionKind: 'rejuvenate',
    potionCharges: 10
  },
  turtle_guard_pill: {
    id: 'turtle_guard_pill',
    name: '铁壁药水',
    opsName: 'buf_guard',
    category: 'potion',
    sellPrice: 54,
    potionKind: 'turtle_guard',
    potionCharges: 15
  },

  // Bronze gear (set DR = 8%)
  bronze_sword: {
    id: 'bronze_sword',
    name: '青铜剑',
    opsName: 'wpn_bronze',
    category: 'gear',
    sellPrice: 40,
    slot: 'weapon',
    atkBonus: 12,
    strBonus: 10,
    element: 'metal',
    combatClass: 'melee'
  },
  bronze_armor: {
    id: 'bronze_armor',
    name: '青铜甲',
    opsName: 'arm_bronze',
    category: 'gear',
    sellPrice: 55,
    slot: 'armor',
    defBonus: 12,
    dr: 0.05
  },
  bronze_shield: {
    id: 'bronze_shield',
    name: '青铜盾',
    opsName: 'shd_bronze',
    category: 'gear',
    sellPrice: 35,
    slot: 'shield',
    defBonus: 8,
    dr: 0.03
  },
  bronze_helmet: {
    id: 'bronze_helmet',
    name: '青铜头盔',
    opsName: 'hdr_bronze',
    category: 'gear',
    sellPrice: 45,
    slot: 'helmet',
    defBonus: 7,
    dr: 0.015,
    speedDeltaMs: -20
  },
  bronze_boots: {
    id: 'bronze_boots',
    name: '青铜战靴',
    opsName: 'foot_bronze',
    category: 'gear',
    sellPrice: 40,
    slot: 'boots',
    defBonus: 5,
    dr: 0.01,
    speedDeltaMs: -45
  },

  // Iron gear (set DR = 16%)
  iron_sword: {
    id: 'iron_sword',
    name: '精铁剑',
    opsName: 'wpn_iron',
    category: 'gear',
    sellPrice: 120,
    slot: 'weapon',
    atkBonus: 26,
    strBonus: 24,
    element: 'metal',
    combatClass: 'melee'
  },
  iron_armor: {
    id: 'iron_armor',
    name: '铁板甲',
    opsName: 'arm_iron',
    category: 'gear',
    sellPrice: 165,
    slot: 'armor',
    defBonus: 26,
    dr: 0.10
  },
  iron_shield: {
    id: 'iron_shield',
    name: '铁塔盾',
    opsName: 'shd_iron',
    category: 'gear',
    sellPrice: 110,
    slot: 'shield',
    defBonus: 18,
    dr: 0.06
  },
  iron_helmet: {
    id: 'iron_helmet',
    name: '铁盔',
    opsName: 'hdr_iron',
    category: 'gear',
    sellPrice: 130,
    slot: 'helmet',
    defBonus: 16,
    dr: 0.025,
    speedDeltaMs: -30
  },
  iron_boots: {
    id: 'iron_boots',
    name: '铁靴',
    opsName: 'foot_iron',
    category: 'gear',
    sellPrice: 120,
    slot: 'boots',
    defBonus: 12,
    dr: 0.02,
    speedDeltaMs: -70
  },

  // Amethyst gear (set DR = 26%)
  amethyst_sword: {
    id: 'amethyst_sword',
    name: '秘银剑',
    opsName: 'wpn_amethyst',
    category: 'gear',
    sellPrice: 280,
    slot: 'weapon',
    atkBonus: 46,
    strBonus: 44,
    element: 'water',
    combatClass: 'melee'
  },
  amethyst_armor: {
    id: 'amethyst_armor',
    name: '秘银甲',
    opsName: 'arm_amethyst',
    category: 'gear',
    sellPrice: 380,
    slot: 'armor',
    defBonus: 46,
    dr: 0.16
  },
  amethyst_shield: {
    id: 'amethyst_shield',
    name: '秘银盾',
    opsName: 'shd_amethyst',
    category: 'gear',
    sellPrice: 260,
    slot: 'shield',
    defBonus: 32,
    dr: 0.10
  },
  amethyst_helmet: {
    id: 'amethyst_helmet',
    name: '秘银头盔',
    opsName: 'hdr_amethyst',
    category: 'gear',
    sellPrice: 300,
    slot: 'helmet',
    defBonus: 28,
    dr: 0.035,
    speedDeltaMs: -45
  },
  amethyst_boots: {
    id: 'amethyst_boots',
    name: '秘银战靴',
    opsName: 'foot_amethyst',
    category: 'gear',
    sellPrice: 280,
    slot: 'boots',
    defBonus: 22,
    dr: 0.03,
    speedDeltaMs: -100
  },

  // Accessories (dropped from monsters / chests)
  bronze_jade: {
    id: 'bronze_jade',
    name: '青铜护符',
    opsName: 'acc_bronze',
    category: 'gear',
    sellPrice: 60,
    slot: 'accessory',
    atkBonus: 4,
    strBonus: 4,
    defBonus: 6,
    dr: 0.02
  },
  iron_jade: {
    id: 'iron_jade',
    name: '精铁护符',
    opsName: 'acc_iron',
    category: 'gear',
    sellPrice: 150,
    slot: 'accessory',
    atkBonus: 10,
    strBonus: 10,
    defBonus: 14,
    dr: 0.04
  },
  amethyst_jade: {
    id: 'amethyst_jade',
    name: '秘银护符',
    opsName: 'acc_amethyst',
    category: 'gear',
    sellPrice: 320,
    slot: 'accessory',
    atkBonus: 18,
    strBonus: 18,
    defBonus: 24,
    dr: 0.06
  },

  // Exotic (遗物) gear — dropped only from dungeon chests
  ex_breaker_spear: {
    id: 'ex_breaker_spear',
    name: '破盾长枪',
    opsName: 'ext_wpn_break',
    category: 'gear',
    sellPrice: 420,
    slot: 'weapon',
    atkBonus: 40,
    strBonus: 38,
    element: 'metal',
    combatClass: 'melee'
  },
  ex_twin_blades: {
    id: 'ex_twin_blades',
    name: '双生利刃',
    opsName: 'ext_wpn_twin',
    category: 'gear',
    sellPrice: 440,
    slot: 'weapon',
    atkBonus: 42,
    strBonus: 40,
    element: 'fire',
    combatClass: 'melee'
  },
  ex_void_charm: {
    id: 'ex_void_charm',
    name: '寻宝护符',
    opsName: 'ext_acc_loot',
    category: 'gear',
    sellPrice: 430,
    slot: 'accessory',
    atkBonus: 12,
    strBonus: 12,
    defBonus: 16,
    dr: 0.04
  },
  ex_chaos_sword: {
    id: 'ex_chaos_sword',
    name: '混沌魔剑',
    opsName: 'ext_wpn_chaos',
    category: 'gear',
    sellPrice: 520,
    slot: 'weapon',
    atkBonus: 50,
    strBonus: 48,
    element: 'earth',
    combatClass: 'melee'
  },

  // M3 weapons: bows (ranged) & staves (magic)
  bronze_bow: {
    id: 'bronze_bow',
    name: '青铜猎弓',
    opsName: 'wpn_bronze_bow',
    category: 'gear',
    sellPrice: 120,
    slot: 'weapon',
    atkBonus: 16,
    strBonus: 14,
    element: 'wood',
    combatClass: 'ranged'
  },
  iron_bow: {
    id: 'iron_bow',
    name: '精铁长弓',
    opsName: 'wpn_iron_bow',
    category: 'gear',
    sellPrice: 280,
    slot: 'weapon',
    atkBonus: 32,
    strBonus: 28,
    element: 'metal',
    combatClass: 'ranged'
  },
  amethyst_bow: {
    id: 'amethyst_bow',
    name: '秘银神弓',
    opsName: 'wpn_amethyst_bow',
    category: 'gear',
    sellPrice: 620,
    slot: 'weapon',
    atkBonus: 52,
    strBonus: 48,
    element: 'water',
    combatClass: 'ranged'
  },
  thunder_talisman: {
    id: 'thunder_talisman',
    name: '学徒法杖',
    opsName: 'wpn_thunder_talisman',
    category: 'gear',
    sellPrice: 260,
    slot: 'weapon',
    atkBonus: 30,
    strBonus: 30,
    element: 'metal',
    combatClass: 'magic'
  },
  amethyst_talisman: {
    id: 'amethyst_talisman',
    name: '星界法杖',
    opsName: 'wpn_amethyst_talisman',
    category: 'gear',
    sellPrice: 640,
    slot: 'weapon',
    atkBonus: 50,
    strBonus: 52,
    element: 'fire',
    combatClass: 'magic'
  }
}

export type ChestTierMeta = {
  tier: ChestTier
  labelZh: string
  labelOps: string
  descZh: string
  descOps: string
}

export const CHEST_TIER_META: Record<ChestTier, ChestTierMeta> = {
  blue: {
    tier: 'blue',
    labelZh: '青铜箱',
    labelOps: 'tier_c',
    descZh: '常规材料与低阶武器',
    descOps: 'standard materials and low gear'
  },
  purple: {
    tier: 'purple',
    labelZh: '秘银箱',
    labelOps: 'tier_b',
    descZh: '遗物武器与符文石',
    descOps: 'ext gear and stage tokens'
  },
  gold: {
    tier: 'gold',
    labelZh: '黄金箱',
    labelOps: 'tier_a',
    descZh: '守护兽、高品质遗物武器与星辰粉末',
    descOps: 'sidecar unlock, high ext gear and star dust'
  }
}

export const GOLD_CHEST_BASE_CHANCE = 0.04
export const PURPLE_CHEST_BASE_CHANCE = 0.26
export const GOLD_PITY_THRESHOLD = 20

export function rollChestTier(
  goldPityCount: number,
  rng: () => number
): { tier: ChestTier; pityTriggered: boolean } {
  const count = Math.max(0, Math.floor(Number.isFinite(goldPityCount) ? goldPityCount : 0))
  if (count >= GOLD_PITY_THRESHOLD) {
    return { tier: 'gold', pityTriggered: true }
  }
  const roll = rng()
  if (roll < GOLD_CHEST_BASE_CHANCE) return { tier: 'gold', pityTriggered: false }
  if (roll < GOLD_CHEST_BASE_CHANCE + PURPLE_CHEST_BASE_CHANCE) {
    return { tier: 'purple', pityTriggered: false }
  }
  return { tier: 'blue', pityTriggered: false }
}

export type ChestTableEntry = {
  itemId: string
  min: number
  max: number
  weight: number
  quality?: QualityTier
}

export const CHEST_DROP_TABLES = {
  focus: [
    { itemId: 'seed_crimson_berry', min: 1, max: 3, weight: 25 },
    { itemId: 'seed_gold_rice', min: 1, max: 2, weight: 20 },
    { itemId: 'seed_rejuv_herb', min: 1, max: 2, weight: 14 },
    { itemId: 'iron_ore', min: 2, max: 5, weight: 18 },
    { itemId: 'spirit_gem', min: 1, max: 2, weight: 12 },
    { itemId: 'bronze_jade', min: 1, max: 1, weight: 6 },
    { itemId: 'iron_jade', min: 1, max: 1, weight: 3 },
    { itemId: 'amethyst_shard', min: 1, max: 2, weight: 2 }
  ],
  dungeon: [
    { itemId: 'amethyst_shard', min: 2, max: 4, weight: 26 },
    { itemId: 'amethyst_ore', min: 2, max: 5, weight: 20 },
    { itemId: 'seed_turtle_melon', min: 1, max: 2, weight: 16 },
    { itemId: 'seed_rejuv_herb', min: 2, max: 3, weight: 12 },
    { itemId: 'iron_jade', min: 1, max: 1, weight: 10 },
    { itemId: 'amethyst_jade', min: 1, max: 1, weight: 6 },
    { itemId: 'amethyst_sword', min: 1, max: 1, weight: 4 },
    { itemId: 'amethyst_armor', min: 1, max: 1, weight: 3 },
    { itemId: 'amethyst_shield', min: 1, max: 1, weight: 3 },
    { itemId: 'ex_breaker_spear', min: 1, max: 1, weight: 4 },
    { itemId: 'ex_twin_blades', min: 1, max: 1, weight: 4 },
    { itemId: 'ex_void_charm', min: 1, max: 1, weight: 5 },
    { itemId: 'ex_chaos_sword', min: 1, max: 1, weight: 3 }
  ]
} as const

// M3 three-tier chest tables. Blue (tier_c) = standard materials, purple (tier_b) = ext gear
// + stage tokens, gold (tier_a) = sidecar unlock/chips + high-quality ext gear + star dust.
export const CHEST_TIER_TABLES: Record<
  ChestTier,
  { focus: readonly ChestTableEntry[]; dungeon: readonly ChestTableEntry[] }
> = {
  blue: {
    focus: [
      { itemId: 'seed_crimson_berry', min: 1, max: 3, weight: 24 },
      { itemId: 'seed_gold_rice', min: 1, max: 2, weight: 20 },
      { itemId: 'seed_rejuv_herb', min: 1, max: 2, weight: 14 },
      { itemId: 'iron_ore', min: 2, max: 5, weight: 18 },
      { itemId: 'spirit_gem', min: 1, max: 2, weight: 12 },
      { itemId: 'iron_jade', min: 1, max: 1, weight: 5 },
      { itemId: 'bronze_jade', min: 1, max: 1, weight: 6 },
      { itemId: 'bronze_sword', min: 1, max: 1, weight: 1 }
    ],
    dungeon: [
      { itemId: 'amethyst_shard', min: 2, max: 4, weight: 24 },
      { itemId: 'amethyst_ore', min: 2, max: 5, weight: 20 },
      { itemId: 'seed_turtle_melon', min: 1, max: 2, weight: 16 },
      { itemId: 'seed_rejuv_herb', min: 2, max: 3, weight: 12 },
      { itemId: 'iron_jade', min: 1, max: 1, weight: 10 },
      { itemId: 'spirit_gem', min: 1, max: 2, weight: 8 },
      { itemId: 'iron_sword', min: 1, max: 1, weight: 3 },
      { itemId: 'iron_armor', min: 1, max: 1, weight: 3 },
      { itemId: 'iron_shield', min: 1, max: 1, weight: 2 },
      { itemId: 'amethyst_sword', min: 1, max: 1, weight: 1 }
    ]
  },
  purple: {
    focus: [
      { itemId: 'rune_stone', min: 1, max: 2, weight: 20 },
      { itemId: 'amethyst_shard', min: 2, max: 4, weight: 22 },
      { itemId: 'amethyst_ore', min: 2, max: 4, weight: 18 },
      { itemId: 'iron_jade', min: 1, max: 1, weight: 10, quality: 'spirit' },
      { itemId: 'ex_void_charm', min: 1, max: 1, weight: 4, quality: 'spirit' },
      { itemId: 'ex_breaker_spear', min: 1, max: 1, weight: 2, quality: 'spirit' }
    ],
    dungeon: [
      { itemId: 'rune_stone', min: 2, max: 3, weight: 22 },
      { itemId: 'amethyst_shard', min: 3, max: 5, weight: 20 },
      { itemId: 'amethyst_jade', min: 1, max: 1, weight: 10, quality: 'spirit' },
      { itemId: 'ex_void_charm', min: 1, max: 1, weight: 8, quality: 'spirit' },
      { itemId: 'ex_breaker_spear', min: 1, max: 1, weight: 7, quality: 'spirit' },
      { itemId: 'ex_twin_blades', min: 1, max: 1, weight: 7, quality: 'treasure' },
      { itemId: 'ex_chaos_sword', min: 1, max: 1, weight: 5, quality: 'treasure' }
    ]
  },
  gold: {
    focus: [
      { itemId: 'star_dust', min: 1, max: 2, weight: 28 },
      { itemId: 'guardian_shard', min: 1, max: 2, weight: 24 },
      { itemId: 'rune_stone', min: 2, max: 4, weight: 18 },
      { itemId: 'ex_breaker_spear', min: 1, max: 1, weight: 6, quality: 'treasure' },
      { itemId: 'ex_twin_blades', min: 1, max: 1, weight: 6, quality: 'immortal' },
      { itemId: 'ex_chaos_sword', min: 1, max: 1, weight: 4, quality: 'immortal' }
    ],
    dungeon: [
      { itemId: 'star_dust', min: 2, max: 3, weight: 26 },
      { itemId: 'guardian_shard', min: 2, max: 3, weight: 22 },
      { itemId: 'rune_stone', min: 3, max: 5, weight: 16 },
      { itemId: 'ex_breaker_spear', min: 1, max: 1, weight: 8, quality: 'treasure' },
      { itemId: 'ex_twin_blades', min: 1, max: 1, weight: 8, quality: 'immortal' },
      { itemId: 'ex_void_charm', min: 1, max: 1, weight: 7, quality: 'immortal' },
      { itemId: 'ex_chaos_sword', min: 1, max: 1, weight: 6, quality: 'immortal' },
      { itemId: 'amethyst_bow', min: 1, max: 1, weight: 4, quality: 'treasure' },
      { itemId: 'amethyst_talisman', min: 1, max: 1, weight: 3, quality: 'treasure' }
    ]
  }
}

export type QualityMeta = {
  tier: QualityTier
  label: string
  opsLabel: string
  gearMult: number
  foodMult: number
  drBonus: number
  potionBonusCharges: number
  salvageCrystals: number
}

export const QUALITY_TIERS: Record<QualityTier, QualityMeta> = {
  common: {
    tier: 'common',
    label: '普通',
    opsLabel: 't0',
    gearMult: 1.0,
    foodMult: 1.0,
    drBonus: 0,
    potionBonusCharges: 0,
    salvageCrystals: 1
  },
  spirit: {
    tier: 'spirit',
    label: '精良',
    opsLabel: 't1',
    gearMult: 1.08,
    foodMult: 1.1,
    drBonus: 0.005,
    potionBonusCharges: 1,
    salvageCrystals: 1
  },
  treasure: {
    tier: 'treasure',
    label: '稀有',
    opsLabel: 't2',
    gearMult: 1.16,
    foodMult: 1.2,
    drBonus: 0.01,
    potionBonusCharges: 2,
    salvageCrystals: 2
  },
  immortal: {
    tier: 'immortal',
    label: '史诗',
    opsLabel: 't3',
    gearMult: 1.25,
    foodMult: 1.35,
    drBonus: 0.02,
    potionBonusCharges: 3,
    salvageCrystals: 4
  }
}

export const QUALITY_ORDER: readonly QualityTier[] = ['common', 'spirit', 'treasure', 'immortal']
const VARIANT_SEP = '__'

export function parseItemVariant(itemKey: string): { baseId: string; quality: QualityTier } {
  const idx = itemKey.indexOf(VARIANT_SEP)
  if (idx < 0) {
    return { baseId: itemKey, quality: 'common' }
  }
  const baseId = itemKey.slice(0, idx)
  const suffix = itemKey.slice(idx + VARIANT_SEP.length) as QualityTier
  if (QUALITY_ORDER.includes(suffix) && suffix !== 'common') {
    return { baseId, quality: suffix }
  }
  return { baseId: itemKey, quality: 'common' }
}

export function makeItemVariant(baseId: string, quality: QualityTier): string {
  if (quality === 'common') return baseId
  return `${baseId}${VARIANT_SEP}${quality}`
}

export type ResolvedItemDef = ItemDef & {
  baseId: string
  quality: QualityTier
  qualityMeta: QualityMeta
}

export function getItemDef(itemKey: string): ResolvedItemDef | null {
  const { baseId, quality } = parseItemVariant(itemKey)
  const base = ITEMS[baseId]
  if (!base) return null
  const qualityMeta = QUALITY_TIERS[quality]
  return {
    ...base,
    id: itemKey,
    baseId,
    quality,
    qualityMeta,
    sellPrice: Math.round(base.sellPrice * qualityMeta.gearMult),
    healAmount: base.healAmount ? Math.round(base.healAmount * qualityMeta.foodMult) : undefined,
    potionCharges: base.potionCharges ? base.potionCharges + qualityMeta.potionBonusCharges : undefined,
    atkBonus: base.atkBonus ? Math.round(base.atkBonus * qualityMeta.gearMult) : undefined,
    strBonus: base.strBonus ? Math.round(base.strBonus * qualityMeta.gearMult) : undefined,
    defBonus: base.defBonus ? Math.round(base.defBonus * qualityMeta.gearMult) : undefined,
    dr: base.dr !== undefined ? Math.min(0.75, base.dr + qualityMeta.drBonus) : undefined
  }
}

export function getItemDisplayName(itemKey: string, ops: boolean): string {
  const { baseId, quality } = parseItemVariant(itemKey)
  const base = ITEMS[baseId]
  if (!base) return itemKey
  const name = ops ? base.opsName : base.name
  if (quality === 'common') return name
  const meta = QUALITY_TIERS[quality]
  return ops ? `${name}[${meta.opsLabel}]` : `${name}·${meta.label}`
}

/**
 * Combat / drop log friendly prefix tag, e.g. `[精良]精铁剑` / `[t1]wpn_iron`.
 */
export function getGearDropDisplayName(
  baseId: string,
  quality: QualityTier,
  ops: boolean
): string {
  const base = ITEMS[baseId]
  if (!base) return baseId
  const meta = QUALITY_TIERS[quality]
  return ops ? `[${meta.opsLabel}]${base.opsName}` : `[${meta.label}]${base.name}`
}

export type GearMetalTier = 'bronze' | 'iron' | 'amethyst'

export function getGearMetalTier(defId: string): GearMetalTier {
  if (defId.startsWith('bronze_')) return 'bronze'
  if (defId.startsWith('amethyst_') || defId.startsWith('star_') || defId.startsWith('ex_')) {
    return 'amethyst'
  }
  if (defId.startsWith('iron_') || defId === 'thunder_talisman') return 'iron'
  return 'bronze'
}

/**
 * Restrained four-tier quality probabilities based on single-recipe mastery level (1..99).
 * Lv1:  common 78%, spirit 18%, treasure 3.5%, immortal 0.5%
 * Lv99: common 30%, spirit 38%, treasure 22%,  immortal 10%
 */
export function getQualityProbabilities(masteryLevel: number): Record<QualityTier, number> {
  const t = Math.min(1, Math.max(0, (masteryLevel - 1) / 98))
  const immortal = 0.005 + 0.095 * t
  const treasure = 0.035 + 0.185 * t
  const spirit = 0.18 + 0.2 * t
  const common = Math.max(0, 1 - immortal - treasure - spirit)
  return { common, spirit, treasure, immortal }
}

export function rollQualityTier(masteryLevel: number, rng: () => number): QualityTier {
  const p = getQualityProbabilities(masteryLevel)
  const r = rng()
  if (r < p.immortal) return 'immortal'
  if (r < p.immortal + p.treasure) return 'treasure'
  if (r < p.immortal + p.treasure + p.spirit) return 'spirit'
  return 'common'
}

const SALVAGE_MATERIALS: Record<string, Record<string, number>> = {
  bronze_sword: { bronze_ingot: 1 },
  bronze_armor: { bronze_ingot: 2 },
  bronze_shield: { bronze_ingot: 1 },
  bronze_helmet: { bronze_ingot: 1 },
  bronze_boots: { bronze_ingot: 1 },
  iron_sword: { iron_ingot: 1 },
  iron_armor: { iron_ingot: 2 },
  iron_shield: { iron_ingot: 1 },
  iron_helmet: { iron_ingot: 1 },
  iron_boots: { iron_ingot: 1 },
  amethyst_sword: { amethyst_ingot: 1 },
  amethyst_armor: { amethyst_ingot: 2 },
  amethyst_shield: { amethyst_ingot: 1 },
  amethyst_helmet: { amethyst_ingot: 1 },
  amethyst_boots: { amethyst_ingot: 1 },
  bronze_jade: { copper_ore: 2 },
  iron_jade: { iron_ore: 2, spirit_gem: 1 },
  amethyst_jade: { amethyst_ore: 2, amethyst_shard: 1 },
  ex_breaker_spear: { amethyst_ingot: 2, amethyst_shard: 1 },
  ex_twin_blades: { amethyst_ingot: 2, iron_ingot: 2 },
  ex_void_charm: { amethyst_shard: 2, spirit_gem: 1 },
  ex_chaos_sword: { amethyst_ingot: 3, star_core: 1 },
  bronze_bow: { bronze_ingot: 1, pine_wood: 2 },
  iron_bow: { iron_ingot: 2, iron_birch: 2 },
  amethyst_bow: { amethyst_ingot: 2, purple_sandal: 2 },
  thunder_talisman: { rejuv_herb: 1, pine_wood: 1, spirit_gem: 1 },
  amethyst_talisman: { rejuv_herb: 2, purple_sandal: 1, amethyst_shard: 2 }
}

export const RUNE_STONES_BY_QUALITY: Record<QualityTier, number> = {
  common: 1,
  spirit: 2,
  treasure: 3,
  immortal: 4
}

export function getSalvageOutput(
  itemKey: string
): { materials: Record<string, number>; crystals: number; runeStones: number } | null {
  const def = getItemDef(itemKey)
  if (!def || def.category !== 'gear') return null
  const mats = SALVAGE_MATERIALS[def.baseId]
  if (!mats) return null
  return {
    materials: { ...mats },
    crystals: def.qualityMeta.salvageCrystals,
    runeStones: RUNE_STONES_BY_QUALITY[def.quality]
  }
}
