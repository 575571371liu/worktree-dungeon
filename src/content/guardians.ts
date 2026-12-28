import type { GuardianId } from '../protocol'

export type GuardianSummonKind = 'damage' | 'shield' | 'shield_break_heal'

export type GuardianTierValues = {
  normalAura: number
  magnaAura: number
  elementBonus: number
  summonDamageMul: number
  summonShieldFrac: number
  summonHealFrac: number
}

export type GuardianDef = {
  id: GuardianId
  name: string
  opsName: string
  descZh: string
  descOps: string
  summonEveryHits: number
  summonKind: GuardianSummonKind
  unlockZh: string
  unlockOps: string
  unlock: {
    codexSetId?: string
    dungeonClear?: boolean
    stoneCost: number
    shardCost: number
  }
  tiers: [GuardianTierValues, GuardianTierValues, GuardianTierValues, GuardianTierValues]
}

export const MAX_GUARDIAN_TIER = 4
export const GUARDIAN_UPGRADE_CROPS: readonly number[] = [3, 5, 8]
export const GUARDIAN_UPGRADE_CROPS_TOTAL = 16
export const GUARDIAN_SHARD_ITEM = 'guardian_shard'
export const GUARDIAN_CROP_POOL = [
  'crimson_berry',
  'gold_rice',
  'rejuv_herb',
  'turtle_melon'
] as const
export const GUARDIAN_IDS: GuardianId[] = [
  'flame_qilin',
  'xuanwu_tortoise',
  'azure_phoenix',
  'abyss_dragon'
]

export const GUARDIANS: Record<GuardianId, GuardianDef> = {
  flame_qilin: {
    id: 'flame_qilin',
    name: '烈焰狮鹫',
    opsName: 'sidecar_qilin',
    descZh: '放大常规攻击，召唤造成火焰伤害',
    descOps: 'amplifies base_mul, summon deals fire damage',
    summonEveryHits: 6,
    summonKind: 'damage',
    unlockZh: '初始守护兽 / 200 金币契约',
    unlockOps: 'starter sidecar / 200 credits contract',
    unlock: { stoneCost: 200, shardCost: 3 },
    tiers: [
      { normalAura: 0.4, magnaAura: 0, elementBonus: 0, summonDamageMul: 1.2, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.55, magnaAura: 0, elementBonus: 0, summonDamageMul: 1.5, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.7, magnaAura: 0, elementBonus: 0, summonDamageMul: 1.8, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.9, magnaAura: 0, elementBonus: 0, summonDamageMul: 2.2, summonShieldFrac: 0, summonHealFrac: 0 }
    ]
  },
  xuanwu_tortoise: {
    id: 'xuanwu_tortoise',
    name: '玄铁巨龟',
    opsName: 'sidecar_tortoise',
    descZh: '放大秘纹攻击，召唤为主角提供护盾',
    descOps: 'amplifies boost_mul, summon grants a shield',
    summonEveryHits: 6,
    summonKind: 'shield',
    unlockZh: '哥布林森林图鉴里程碑 / 400 金币契约',
    unlockOps: 'suite_forest codex / 400 credits contract',
    unlock: { codexSetId: 'forest_codex', stoneCost: 400, shardCost: 3 },
    tiers: [
      { normalAura: 0, magnaAura: 0.5, elementBonus: 0, summonDamageMul: 0, summonShieldFrac: 0.12, summonHealFrac: 0 },
      { normalAura: 0, magnaAura: 0.65, elementBonus: 0, summonDamageMul: 0, summonShieldFrac: 0.16, summonHealFrac: 0 },
      { normalAura: 0, magnaAura: 0.8, elementBonus: 0, summonDamageMul: 0, summonShieldFrac: 0.2, summonHealFrac: 0 },
      { normalAura: 0, magnaAura: 1.0, elementBonus: 0, summonDamageMul: 0, summonShieldFrac: 0.25, summonHealFrac: 0 }
    ]
  },
  azure_phoenix: {
    id: 'azure_phoenix',
    name: '翡翠凤凰',
    opsName: 'sidecar_phoenix',
    descZh: '元素伤害提升，召唤破盾并回复少量生命',
    descOps: 'element damage up, summon breaks shield and heals',
    summonEveryHits: 7,
    summonKind: 'shield_break_heal',
    unlockZh: '四作物图鉴里程碑 / 600 金币契约',
    unlockOps: 'cron_all_four codex / 600 credits contract',
    unlock: { codexSetId: 'four_crops', stoneCost: 600, shardCost: 5 },
    tiers: [
      { normalAura: 0, magnaAura: 0, elementBonus: 0.15, summonDamageMul: 0, summonShieldFrac: 0, summonHealFrac: 0.04 },
      { normalAura: 0, magnaAura: 0, elementBonus: 0.2, summonDamageMul: 0, summonShieldFrac: 0, summonHealFrac: 0.05 },
      { normalAura: 0, magnaAura: 0, elementBonus: 0.25, summonDamageMul: 0, summonShieldFrac: 0, summonHealFrac: 0.06 },
      { normalAura: 0, magnaAura: 0, elementBonus: 0.3, summonDamageMul: 0, summonShieldFrac: 0, summonHealFrac: 0.08 }
    ]
  },
  abyss_dragon: {
    id: 'abyss_dragon',
    name: '深渊魔龙',
    opsName: 'sidecar_dragon',
    descZh: '常规与秘纹小幅放大，召唤造成高额伤害',
    descOps: 'minor base_mul and boost_mul, summon deals heavy damage',
    summonEveryHits: 8,
    summonKind: 'damage',
    unlockZh: '血色地牢首通 / 黄金箱徽章',
    unlockOps: 'suite_abyss first clear / tier_a chip',
    unlock: { dungeonClear: true, stoneCost: 0, shardCost: 5 },
    tiers: [
      { normalAura: 0.15, magnaAura: 0.15, elementBonus: 0, summonDamageMul: 2.0, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.2, magnaAura: 0.2, elementBonus: 0, summonDamageMul: 2.4, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.25, magnaAura: 0.25, elementBonus: 0, summonDamageMul: 2.8, summonShieldFrac: 0, summonHealFrac: 0 },
      { normalAura: 0.3, magnaAura: 0.3, elementBonus: 0, summonDamageMul: 3.3, summonShieldFrac: 0, summonHealFrac: 0 }
    ]
  }
}

export function getGuardianDef(id: string | null | undefined): GuardianDef | null {
  if (!id) return null
  return GUARDIANS[id as GuardianId] ?? null
}

export function getGuardianTierValues(def: GuardianDef, tier: number): GuardianTierValues {
  const idx = Math.max(0, Math.min(MAX_GUARDIAN_TIER - 1, Math.floor(tier) - 1))
  return def.tiers[idx]
}

export const GUARDIAN_SUMMON_LABELS: Record<
  GuardianSummonKind,
  { zh: string; ops: string }
> = {
  damage: { zh: '守护兽召唤·伤害', ops: 'sidecar_summon:damage' },
  shield: { zh: '守护兽召唤·护盾', ops: 'sidecar_summon:shield' },
  'shield_break_heal': { zh: '守护兽召唤·破盾回血', ops: 'sidecar_summon:break_heal' }
}
