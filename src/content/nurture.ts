import type { ElementType } from '../protocol'

export const MAX_NURTURE_STAGE = 5
export const NURTURE_ELEMENT_UNLOCK_STAGE = 2

export const NURTURE_ELEMENTS: readonly ElementType[] = [
  'metal',
  'wood',
  'water',
  'fire',
  'earth'
] as const

export type NurtureStageDef = {
  stage: number
  nameZh: string
  nameOps: string
  descZh: string
  descOps: string
  items: Record<string, number>
  reqDaoHeart: number
}

export const NURTURE_STAGES: readonly NurtureStageDef[] = [
  {
    stage: 1,
    nameZh: '一阶·精炼初成',
    nameOps: 'tier_1_init',
    descZh: '主武器必杀伤害 +15%',
    descOps: 'main_flush dmg +15%',
    items: {
      amethyst_shard: 2,
      crimson_berry: 4,
      iron_ingot: 2,
      pine_wood: 4
    },
    reqDaoHeart: 1
  },
  {
    stage: 2,
    nameZh: '二阶·元素通明',
    nameOps: 'tier_2_element',
    descZh: '解锁主武器元素自由切换',
    descOps: 'unlock main_job element switching',
    items: {
      amethyst_shard: 4,
      gold_rice: 4,
      amethyst_ingot: 2,
      blue_scale_fish: 4
    },
    reqDaoHeart: 2
  },
  {
    stage: 3,
    nameZh: '三阶·破盾护心',
    nameOps: 'tier_3_shield',
    descZh: '主武器必杀附带破盾与 10% 生命护盾强化',
    descOps: 'main_flush adds shield break and +10% hp shield',
    items: {
      star_dust: 2,
      rejuv_herb: 4,
      rejuvenate_pill: 2,
      iron_birch: 6,
      silver_carp: 4
    },
    reqDaoHeart: 4
  },
  {
    stage: 4,
    nameZh: '四阶·锋芒毕露',
    nameOps: 'tier_4_power',
    descZh: '主武器总攻击倍率 +10%',
    descOps: 'main_job total atk +10%',
    items: {
      star_dust: 4,
      turtle_melon: 4,
      turtle_guard_pill: 2,
      star_core: 2,
      purple_sandal: 6,
      dragon_carp: 4
    },
    reqDaoHeart: 6
  },
  {
    stage: 5,
    nameZh: '五阶·传奇圆满',
    nameOps: 'tier_5_apex',
    descZh: '主武器必杀伤害总计 +50%，全局属性额外 +10%',
    descOps: 'main_flush dmg +50% total and global stats +10%',
    items: {
      star_dust: 6,
      furnace_core: 2,
      frost_marrow: 2,
      astral_meteor: 2,
      turtle_guard_pill: 3,
      star_core: 4,
      fusang_divine: 4,
      kun_scale: 4
    },
    reqDaoHeart: 10
  }
] as const

export type NurtureEffects = {
  stage: number
  burstDmgBonus: number
  canSwitchElement: boolean
  shieldBreakAndBonus: boolean
  atkMulBonus: number
  globalBonus: number
}

export function getNurtureStageDef(stage: number): NurtureStageDef | null {
  const safe = Math.floor(Number(stage))
  if (!Number.isFinite(safe) || safe < 1 || safe > MAX_NURTURE_STAGE) return null
  return NURTURE_STAGES[safe - 1] ?? null
}

export function clampNurtureStage(stage: unknown): number {
  const n = Math.floor(Number(stage) || 0)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(MAX_NURTURE_STAGE, n)
}

export function getNurtureEffects(stage: number): NurtureEffects {
  const s = clampNurtureStage(stage)
  return {
    stage: s,
    burstDmgBonus: s >= 5 ? 0.5 : s >= 1 ? 0.15 : 0,
    canSwitchElement: s >= NURTURE_ELEMENT_UNLOCK_STAGE,
    shieldBreakAndBonus: s >= 3,
    atkMulBonus: s >= 4 ? 0.1 : 0,
    globalBonus: s >= 5 ? 0.1 : 0
  }
}
