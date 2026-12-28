export type TechniqueEffect = {
  gatherSpeed?: number
  smithingSpeed?: number
  alchemySpeed?: number
  farmGrowth?: number
  farmYield?: number
  auraBoost?: number
  combatAtkMul?: number
  drBonus?: number
  maxHpBonus?: number
  preserveBonus?: number
  doubleBonus?: number
  combatXpBonus?: number
}

export type TechniqueDef = {
  id: string
  name: string
  opsName: string
  roleZh: string
  roleOps: string
  descZh: string
  descOps: string
  effect: TechniqueEffect
}

export const TECHNIQUES: TechniqueDef[] = [
  {
    id: 'all_trades_breath',
    name: '采矿学徒',
    opsName: 'io_pipeline',
    roleZh: '生产',
    roleOps: 'io',
    descZh: '采矿 / 伐木 / 钓鱼速度 +10%',
    descOps: 'mining / woodcutting / fishing speed +10%',
    effect: { gatherSpeed: 0.1 }
  },
  {
    id: 'forge_heart',
    name: '锻造大师',
    opsName: 'build_cache',
    roleZh: '生产',
    roleOps: 'build',
    descZh: '锻造速度 +10%，材料保留 +5%',
    descOps: 'smithing speed +10%, input preserve +5%',
    effect: { smithingSpeed: 0.1, preserveBonus: 0.05 }
  },
  {
    id: 'flame_meridian',
    name: '炼金心得',
    opsName: 'compile_boost',
    roleZh: '炼金',
    roleOps: 'compile',
    descZh: '炼金速度 +10%，双倍产出 +5%',
    descOps: 'alchemy speed +10%, double output +5%',
    effect: { alchemySpeed: 0.1, doubleBonus: 0.05 }
  },
  {
    id: 'verdant_soil',
    name: '农学专家',
    opsName: 'cron_tune',
    roleZh: '农场',
    roleOps: 'cron',
    descZh: '农场生长 +10%，收获产量 +10%',
    descOps: 'farm growth +10%, harvest yield +10%',
    effect: { farmGrowth: 0.1, farmYield: 0.1 }
  },
  {
    id: 'spirit_gathering',
    name: '专注冥想',
    opsName: 'focus_router',
    roleZh: '专注',
    roleOps: 'focus',
    descZh: '专注光环效率 +15%',
    descOps: 'work focus aura efficiency +15%',
    effect: { auraBoost: 0.15 }
  },
  {
    id: 'sword_heart',
    name: '狂战士之怒',
    opsName: 'latency_tune',
    roleZh: '战斗',
    roleOps: 'stress',
    descZh: '战斗攻击 +8%',
    descOps: 'dungeon attack power +8%',
    effect: { combatAtkMul: 0.08 }
  },
  {
    id: 'turtle_body',
    name: '铁壁守卫',
    opsName: 'resilience_tune',
    roleZh: '战斗',
    roleOps: 'stress',
    descZh: '最大生命 +5%，伤害减免 +3%',
    descOps: 'max hp +5%, damage reduction +3%',
    effect: { maxHpBonus: 0.05, drBonus: 0.03 }
  },
  {
    id: 'void_nurture',
    name: '寻宝猎人',
    opsName: 'xp_router',
    roleZh: '战斗',
    roleOps: 'stress',
    descZh: '战斗经验 +10%',
    descOps: 'dungeon xp +10%',
    effect: { combatXpBonus: 0.1 }
  }
]

export const TECHNIQUE_BY_ID: Record<string, TechniqueDef> = Object.fromEntries(
  TECHNIQUES.map((t) => [t.id, t])
)

export const TECHNIQUE_SLOT_RULES = [
  { minLevel: 1, slots: 0 },
  { minLevel: 15, slots: 1 },
  { minLevel: 30, slots: 2 },
  { minLevel: 50, slots: 3 },
  { minLevel: 75, slots: 4 }
] as const

export const TECHNIQUE_SLOTS = TECHNIQUE_SLOT_RULES

export function getTechniqueSlotCount(combatLevel: number): number {
  let slots = 0
  for (const rule of TECHNIQUE_SLOT_RULES) {
    if (combatLevel >= rule.minLevel) slots = rule.slots
  }
  return slots
}

export const getTechniqueSlots = getTechniqueSlotCount
export const getUnlockedTechniqueSlots = getTechniqueSlotCount
