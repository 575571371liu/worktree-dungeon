export type CodexKind = 'gear' | 'crops' | 'monsters'

export type CodexSetBonus = {
  combatAtkMul?: number
  drBonus?: number
  maxHpBonus?: number
  farmGrowthBonus?: number
  farmYieldBonus?: number
  combatXpBonus?: number
  preserveBonus?: number
}

export type CodexSetDef = {
  id: string
  name: string
  opsName: string
  kind: CodexKind
  requiredIds: string[]
  titleZh: string
  titleOps: string
  bonusZh: string
  bonusOps: string
  bonus: CodexSetBonus
}

export const CODEX_SETS: CodexSetDef[] = [
  {
    id: 'bronze_full',
    name: '青铜套全收集',
    opsName: 'bronze_kit_full',
    kind: 'gear',
    requiredIds: ['bronze_sword', 'bronze_armor', 'bronze_shield', 'bronze_helmet', 'bronze_boots'],
    titleZh: '青铜套装',
    titleOps: 'bronze_kit',
    bonusZh: '伤害减免 +2%，攻击 +2%',
    bonusOps: 'dr +2%, atk +2%',
    bonus: { drBonus: 0.02, combatAtkMul: 0.02 }
  },
  {
    id: 'iron_full',
    name: '精铁套全收集',
    opsName: 'iron_kit_full',
    kind: 'gear',
    requiredIds: ['iron_sword', 'iron_armor', 'iron_shield', 'iron_helmet', 'iron_boots'],
    titleZh: '精铁套装',
    titleOps: 'iron_kit',
    bonusZh: '攻击 +4%，最大生命 +3%',
    bonusOps: 'atk +4%, max hp +3%',
    bonus: { combatAtkMul: 0.04, maxHpBonus: 0.03 }
  },
  {
    id: 'four_crops',
    name: '四作物全收集',
    opsName: 'cron_all_four',
    kind: 'crops',
    requiredIds: ['crimson_berry', 'gold_rice', 'rejuv_herb', 'turtle_melon'],
    titleZh: '四季农田',
    titleOps: 'four_crop_cycle',
    bonusZh: '农场生长 +10%，收获产量 +10%',
    bonusOps: 'farm growth +10%, harvest yield +10%',
    bonus: { farmGrowthBonus: 0.1, farmYieldBonus: 0.1 }
  },
  {
    id: 'forest_codex',
    name: '哥布林森林全图鉴',
    opsName: 'suite_forest_codex',
    kind: 'monsters',
    requiredIds: ['slime', 'wolf', 'spider'],
    titleZh: '森林行者',
    titleOps: 'forest_runner',
    bonusZh: '战斗攻击 +3%，战斗经验 +5%',
    bonusOps: 'dungeon atk +3%, dungeon xp +5%',
    bonus: { combatAtkMul: 0.03, combatXpBonus: 0.05 }
  },
  {
    id: 'mine_codex',
    name: '熔岩矿洞全图鉴',
    opsName: 'suite_mine_codex',
    kind: 'monsters',
    requiredIds: ['fire_bat', 'stone_golem', 'corpse_puppet'],
    titleZh: '矿洞探险者',
    titleOps: 'mine_runner',
    bonusZh: '伤害减免 +2%，材料保留 +2%',
    bonusOps: 'dr +2%, input preserve +2%',
    bonus: { drBonus: 0.02, preserveBonus: 0.02 }
  }
]

export const CODEX_SET_BY_ID: Record<string, CodexSetDef> = Object.fromEntries(
  CODEX_SETS.map((s) => [s.id, s])
)
