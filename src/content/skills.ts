import type { ActiveSkillId, SkillId } from '../protocol'

export type SkillRecipe = {
  id: string
  skill: ActiveSkillId
  name: string
  opsName: string
  levelReq: number
  durationMs: number
  xp: number
  outputItemId: string
  outputQty: number
  inputs: Record<string, number>
  // Mining-specific fields
  respawnMs?: number
  gemChance?: number
  seedDropChance?: number
  seedDropPool?: string[]
}

export const MINING_RECIPES: SkillRecipe[] = [
  {
    id: 'copper_ore',
    skill: 'mining',
    name: '铜矿',
    opsName: 'io_bronze',
    levelReq: 1,
    durationMs: 2500,
    xp: 12,
    outputItemId: 'copper_ore',
    outputQty: 1,
    inputs: {},
    respawnMs: 3000,
    gemChance: 0.04,
    seedDropChance: 0.08,
    seedDropPool: ['seed_crimson_berry', 'seed_gold_rice']
  },
  {
    id: 'iron_ore',
    skill: 'mining',
    name: '铁矿',
    opsName: 'io_iron',
    levelReq: 10,
    durationMs: 3500,
    xp: 26,
    outputItemId: 'iron_ore',
    outputQty: 1,
    inputs: {},
    respawnMs: 5000,
    gemChance: 0.06,
    seedDropChance: 0.07,
    seedDropPool: ['seed_gold_rice', 'seed_rejuv_herb']
  },
  {
    id: 'amethyst_ore',
    skill: 'mining',
    name: '秘银矿',
    opsName: 'io_amethyst',
    levelReq: 25,
    durationMs: 4500,
    xp: 56,
    outputItemId: 'amethyst_ore',
    outputQty: 1,
    inputs: {},
    respawnMs: 8000,
    gemChance: 0.09,
    seedDropChance: 0.06,
    seedDropPool: ['seed_rejuv_herb', 'seed_turtle_melon']
  },
  {
    id: 'star_core',
    skill: 'mining',
    name: '星铁矿',
    opsName: 'io_star',
    levelReq: 40,
    durationMs: 6000,
    xp: 112,
    outputItemId: 'star_core',
    outputQty: 1,
    inputs: {},
    respawnMs: 12000,
    gemChance: 0.14,
    seedDropChance: 0.05,
    seedDropPool: ['seed_turtle_melon']
  }
]

export const SMITHING_RECIPES: SkillRecipe[] = [
  // Ingots
  {
    id: 'bronze_ingot',
    skill: 'smithing',
    name: '青铜锭',
    opsName: 'bld_bronze_ing',
    levelReq: 1,
    durationMs: 2000,
    xp: 14,
    outputItemId: 'bronze_ingot',
    outputQty: 1,
    inputs: { copper_ore: 2 }
  },
  {
    id: 'iron_ingot',
    skill: 'smithing',
    name: '铁锭',
    opsName: 'bld_iron_ing',
    levelReq: 10,
    durationMs: 2800,
    xp: 30,
    outputItemId: 'iron_ingot',
    outputQty: 1,
    inputs: { iron_ore: 2, copper_ore: 1 }
  },
  {
    id: 'amethyst_ingot',
    skill: 'smithing',
    name: '秘银锭',
    opsName: 'bld_amethyst_ing',
    levelReq: 25,
    durationMs: 3800,
    xp: 68,
    outputItemId: 'amethyst_ingot',
    outputQty: 1,
    inputs: { amethyst_ore: 2, iron_ore: 1 }
  },
  // Bronze gear
  {
    id: 'bronze_sword',
    skill: 'smithing',
    name: '青铜剑',
    opsName: 'bld_bronze_wpn',
    levelReq: 2,
    durationMs: 3000,
    xp: 28,
    outputItemId: 'bronze_sword',
    outputQty: 1,
    inputs: { bronze_ingot: 2 }
  },
  {
    id: 'bronze_armor',
    skill: 'smithing',
    name: '青铜甲',
    opsName: 'bld_bronze_arm',
    levelReq: 4,
    durationMs: 3500,
    xp: 40,
    outputItemId: 'bronze_armor',
    outputQty: 1,
    inputs: { bronze_ingot: 3 }
  },
  {
    id: 'bronze_shield',
    skill: 'smithing',
    name: '青铜盾',
    opsName: 'bld_bronze_shd',
    levelReq: 3,
    durationMs: 3000,
    xp: 30,
    outputItemId: 'bronze_shield',
    outputQty: 1,
    inputs: { bronze_ingot: 2 }
  },
  {
    id: 'bronze_helmet',
    skill: 'smithing',
    name: '青铜头盔',
    opsName: 'bld_bronze_hdr',
    levelReq: 5,
    durationMs: 3200,
    xp: 36,
    outputItemId: 'bronze_helmet',
    outputQty: 1,
    inputs: { bronze_ingot: 2 }
  },
  {
    id: 'bronze_boots',
    skill: 'smithing',
    name: '青铜战靴',
    opsName: 'bld_bronze_foot',
    levelReq: 6,
    durationMs: 3200,
    xp: 38,
    outputItemId: 'bronze_boots',
    outputQty: 1,
    inputs: { bronze_ingot: 2 }
  },
  // Iron gear
  {
    id: 'iron_sword',
    skill: 'smithing',
    name: '精铁剑',
    opsName: 'bld_iron_wpn',
    levelReq: 12,
    durationMs: 3600,
    xp: 56,
    outputItemId: 'iron_sword',
    outputQty: 1,
    inputs: { iron_ingot: 2 }
  },
  {
    id: 'iron_armor',
    skill: 'smithing',
    name: '铁板甲',
    opsName: 'bld_iron_arm',
    levelReq: 15,
    durationMs: 4200,
    xp: 82,
    outputItemId: 'iron_armor',
    outputQty: 1,
    inputs: { iron_ingot: 3 }
  },
  {
    id: 'iron_shield',
    skill: 'smithing',
    name: '铁塔盾',
    opsName: 'bld_iron_shd',
    levelReq: 14,
    durationMs: 3600,
    xp: 60,
    outputItemId: 'iron_shield',
    outputQty: 1,
    inputs: { iron_ingot: 2 }
  },
  {
    id: 'iron_helmet',
    skill: 'smithing',
    name: '铁盔',
    opsName: 'bld_iron_hdr',
    levelReq: 16,
    durationMs: 4200,
    xp: 86,
    outputItemId: 'iron_helmet',
    outputQty: 1,
    inputs: { iron_ingot: 2 }
  },
  {
    id: 'iron_boots',
    skill: 'smithing',
    name: '铁靴',
    opsName: 'bld_iron_foot',
    levelReq: 17,
    durationMs: 4200,
    xp: 90,
    outputItemId: 'iron_boots',
    outputQty: 1,
    inputs: { iron_ingot: 2 }
  },
  // Amethyst gear
  {
    id: 'amethyst_sword',
    skill: 'smithing',
    name: '秘银剑',
    opsName: 'bld_amethyst_wpn',
    levelReq: 26,
    durationMs: 4500,
    xp: 120,
    outputItemId: 'amethyst_sword',
    outputQty: 1,
    inputs: { amethyst_ingot: 2 }
  },
  {
    id: 'amethyst_armor',
    skill: 'smithing',
    name: '秘银甲',
    opsName: 'bld_amethyst_arm',
    levelReq: 30,
    durationMs: 5200,
    xp: 175,
    outputItemId: 'amethyst_armor',
    outputQty: 1,
    inputs: { amethyst_ingot: 3 }
  },
  {
    id: 'amethyst_shield',
    skill: 'smithing',
    name: '秘银盾',
    opsName: 'bld_amethyst_shd',
    levelReq: 28,
    durationMs: 4500,
    xp: 130,
    outputItemId: 'amethyst_shield',
    outputQty: 1,
    inputs: { amethyst_ingot: 2 }
  },
  {
    id: 'amethyst_helmet',
    skill: 'smithing',
    name: '秘银头盔',
    opsName: 'bld_amethyst_hdr',
    levelReq: 31,
    durationMs: 5200,
    xp: 180,
    outputItemId: 'amethyst_helmet',
    outputQty: 1,
    inputs: { amethyst_ingot: 2 }
  },
  {
    id: 'amethyst_boots',
    skill: 'smithing',
    name: '秘银战靴',
    opsName: 'bld_amethyst_foot',
    levelReq: 32,
    durationMs: 5200,
    xp: 190,
    outputItemId: 'amethyst_boots',
    outputQty: 1,
    inputs: { amethyst_ingot: 2 }
  },
  // M3 bows (ranged) — wood + ingots
  {
    id: 'bronze_bow',
    skill: 'smithing',
    name: '青铜猎弓',
    opsName: 'bld_bronze_bow',
    levelReq: 7,
    durationMs: 3200,
    xp: 44,
    outputItemId: 'bronze_bow',
    outputQty: 1,
    inputs: { bronze_ingot: 1, pine_wood: 2 }
  },
  {
    id: 'iron_bow',
    skill: 'smithing',
    name: '精铁长弓',
    opsName: 'bld_iron_bow',
    levelReq: 18,
    durationMs: 4200,
    xp: 92,
    outputItemId: 'iron_bow',
    outputQty: 1,
    inputs: { iron_ingot: 2, iron_birch: 2 }
  },
  {
    id: 'amethyst_bow',
    skill: 'smithing',
    name: '秘银神弓',
    opsName: 'bld_amethyst_bow',
    levelReq: 34,
    durationMs: 5400,
    xp: 196,
    outputItemId: 'amethyst_bow',
    outputQty: 1,
    inputs: { amethyst_ingot: 2, purple_sandal: 2 }
  }
]

export const ALCHEMY_RECIPES: SkillRecipe[] = [
  {
    id: 'spirit_fruit_cake',
    skill: 'alchemy',
    name: '浆果派',
    opsName: 'alc_ration_t1',
    levelReq: 1,
    durationMs: 2000,
    xp: 15,
    outputItemId: 'spirit_fruit_cake',
    outputQty: 1,
    inputs: { crimson_berry: 1 }
  },
  {
    id: 'fasting_cake',
    skill: 'alchemy',
    name: '麦香面包',
    opsName: 'alc_ration_t2',
    levelReq: 8,
    durationMs: 2500,
    xp: 30,
    outputItemId: 'fasting_cake',
    outputQty: 1,
    inputs: { gold_rice: 1 }
  },
  {
    id: 'rejuvenate_pill',
    skill: 'alchemy',
    name: '急救药水',
    opsName: 'alc_rejuv',
    levelReq: 12,
    durationMs: 3000,
    xp: 44,
    outputItemId: 'rejuvenate_pill',
    outputQty: 1,
    inputs: { rejuv_herb: 1, crimson_berry: 1 }
  },
  {
    id: 'turtle_guard_pill',
    skill: 'alchemy',
    name: '铁壁药水',
    opsName: 'alc_guard',
    levelReq: 18,
    durationMs: 3500,
    xp: 62,
    outputItemId: 'turtle_guard_pill',
    outputQty: 1,
    inputs: { turtle_melon: 1, iron_ore: 1 }
  },
  {
    id: 'fish_soup',
    skill: 'alchemy',
    name: '烤鳟鱼',
    opsName: 'alc_fish_t1',
    levelReq: 3,
    durationMs: 2200,
    xp: 18,
    outputItemId: 'fish_soup',
    outputQty: 1,
    inputs: { blue_scale_fish: 1 }
  },
  {
    id: 'silver_fish_slice',
    skill: 'alchemy',
    name: '煎鳕鱼',
    opsName: 'alc_fish_t2',
    levelReq: 13,
    durationMs: 2800,
    xp: 42,
    outputItemId: 'silver_fish_slice',
    outputQty: 1,
    inputs: { silver_carp: 1 }
  },
  {
    id: 'dragon_carp_feast',
    skill: 'alchemy',
    name: '秘制鱼排',
    opsName: 'alc_fish_t3',
    levelReq: 27,
    durationMs: 3200,
    xp: 85,
    outputItemId: 'dragon_carp_feast',
    outputQty: 1,
    inputs: { dragon_carp: 1 }
  },
  {
    id: 'kun_feast',
    skill: 'alchemy',
    name: '深海鱼宴',
    opsName: 'alc_fish_t4',
    levelReq: 41,
    durationMs: 4200,
    xp: 160,
    outputItemId: 'kun_feast',
    outputQty: 1,
    inputs: { kun_scale: 1 }
  },
  // M3 staves (magic) — herbs/wood + gems
  {
    id: 'thunder_talisman',
    skill: 'alchemy',
    name: '学徒法杖',
    opsName: 'alc_thunder_talisman',
    levelReq: 16,
    durationMs: 3400,
    xp: 64,
    outputItemId: 'thunder_talisman',
    outputQty: 1,
    inputs: { rejuv_herb: 2, pine_wood: 1, spirit_gem: 1 }
  },
  {
    id: 'amethyst_talisman',
    skill: 'alchemy',
    name: '星界法杖',
    opsName: 'alc_amethyst_talisman',
    levelReq: 32,
    durationMs: 4400,
    xp: 168,
    outputItemId: 'amethyst_talisman',
    outputQty: 1,
    inputs: { rejuv_herb: 3, purple_sandal: 1, amethyst_shard: 2 }
  }
]

export const WOODCUTTING_RECIPES: SkillRecipe[] = [
  {
    id: 'pine_wood',
    skill: 'woodcutting',
    name: '橡木',
    opsName: 'fs_pine',
    levelReq: 1,
    durationMs: 2800,
    xp: 14,
    outputItemId: 'pine_wood',
    outputQty: 1,
    inputs: {},
    seedDropChance: 0.06,
    seedDropPool: ['seed_crimson_berry', 'seed_gold_rice']
  },
  {
    id: 'iron_birch',
    skill: 'woodcutting',
    name: '铁杉木',
    opsName: 'fs_birch',
    levelReq: 12,
    durationMs: 3600,
    xp: 34,
    outputItemId: 'iron_birch',
    outputQty: 1,
    inputs: {},
    seedDropChance: 0.07,
    seedDropPool: ['seed_gold_rice', 'seed_rejuv_herb']
  },
  {
    id: 'purple_sandal',
    skill: 'woodcutting',
    name: '秘银木',
    opsName: 'fs_sandal',
    levelReq: 26,
    durationMs: 4700,
    xp: 72,
    outputItemId: 'purple_sandal',
    outputQty: 1,
    inputs: {},
    seedDropChance: 0.06,
    seedDropPool: ['seed_rejuv_herb', 'seed_turtle_melon']
  },
  {
    id: 'fusang_divine',
    skill: 'woodcutting',
    name: '世界树枝',
    opsName: 'fs_fusang',
    levelReq: 42,
    durationMs: 6200,
    xp: 140,
    outputItemId: 'fusang_divine',
    outputQty: 1,
    inputs: {},
    seedDropChance: 0.08,
    seedDropPool: ['seed_turtle_melon']
  }
]

export const FISHING_RECIPES: SkillRecipe[] = [
  {
    id: 'blue_scale_fish',
    skill: 'fishing',
    name: '鳟鱼',
    opsName: 'net_blue',
    levelReq: 1,
    durationMs: 3000,
    xp: 15,
    outputItemId: 'blue_scale_fish',
    outputQty: 1,
    inputs: {},
    gemChance: 0.02
  },
  {
    id: 'silver_carp',
    skill: 'fishing',
    name: '银鳕鱼',
    opsName: 'net_silver',
    levelReq: 10,
    durationMs: 3800,
    xp: 32,
    outputItemId: 'silver_carp',
    outputQty: 1,
    inputs: {},
    gemChance: 0.035
  },
  {
    id: 'dragon_carp',
    skill: 'fishing',
    name: '黄金鲤',
    opsName: 'net_dragon',
    levelReq: 24,
    durationMs: 5000,
    xp: 68,
    outputItemId: 'dragon_carp',
    outputQty: 1,
    inputs: {},
    gemChance: 0.05
  },
  {
    id: 'kun_scale',
    skill: 'fishing',
    name: '深海龙鱼',
    opsName: 'net_kun',
    levelReq: 38,
    durationMs: 6500,
    xp: 132,
    outputItemId: 'kun_scale',
    outputQty: 1,
    inputs: {},
    gemChance: 0.08
  }
]

export const RECIPES_BY_SKILL: Record<ActiveSkillId, SkillRecipe[]> = {
  mining: MINING_RECIPES,
  smithing: SMITHING_RECIPES,
  alchemy: ALCHEMY_RECIPES,
  woodcutting: WOODCUTTING_RECIPES,
  fishing: FISHING_RECIPES
}

export const ALL_RECIPES: Record<string, SkillRecipe> = Object.fromEntries(
  [
    ...MINING_RECIPES,
    ...SMITHING_RECIPES,
    ...ALCHEMY_RECIPES,
    ...WOODCUTTING_RECIPES,
    ...FISHING_RECIPES
  ].map((r) => [r.id, r])
)

// Mastery Pool milestones: 10% / 25% / 50% / 95%
export const MASTERY_POOL_CAP_FACTOR = 500_000 // XP per recipe in skill pool cap

export function getMasteryPoolCap(skill: SkillId): number {
  if (skill === 'farming') return 4 * MASTERY_POOL_CAP_FACTOR
  return (RECIPES_BY_SKILL[skill]?.length ?? 0) * MASTERY_POOL_CAP_FACTOR
}

export type PoolMilestone = {
  pct: number
  label: string
  opsLabel: string
}

export const MASTERY_POOL_MILESTONES: Record<SkillId, PoolMilestone[]> = {
  mining: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '矿点耐久 +1', opsLabel: 'node_hp +1' },
    { pct: 0.5, label: '宝石掉率 +5%', opsLabel: 'gem +5%' },
    { pct: 0.95, label: '额外矿石 +1', opsLabel: 'yield +1' }
  ],
  smithing: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '材料保留 +5%', opsLabel: 'keep +5%' },
    { pct: 0.5, label: '锻造提速 +10%', opsLabel: 'spd +10%' },
    { pct: 0.95, label: '双倍产出 +10%', opsLabel: 'dbl +10%' }
  ],
  alchemy: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '材料保留 +5%', opsLabel: 'keep +5%' },
    { pct: 0.5, label: '炼金提速 +10%', opsLabel: 'spd +10%' },
    { pct: 0.95, label: '双倍产出 +10%', opsLabel: 'dbl +10%' }
  ],
  farming: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '返种率 +5%', opsLabel: 'seed +5%' },
    { pct: 0.5, label: '生长提速 +10%', opsLabel: 'grow +10%' },
    { pct: 0.95, label: '双倍收获 +10%', opsLabel: 'dbl +10%' }
  ],
  woodcutting: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '伴生种子 +5%', opsLabel: 'seed +5%' },
    { pct: 0.5, label: '伐木提速 +10%', opsLabel: 'spd +10%' },
    { pct: 0.95, label: '额外木材 +1', opsLabel: 'yield +1' }
  ],
  fishing: [
    { pct: 0.1, label: '专精 XP +5%', opsLabel: 'm_xp +5%' },
    { pct: 0.25, label: '宝石伴生 +5%', opsLabel: 'gem +5%' },
    { pct: 0.5, label: '钓鱼提速 +10%', opsLabel: 'spd +10%' },
    { pct: 0.95, label: '额外鱼获 +1', opsLabel: 'yield +1' }
  ]
}
