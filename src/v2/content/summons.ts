import type { ElementType } from '../../content/elements'
import type { SkillEffect } from './classes'

export type SummonDef = {
  id: string
  name: string
  opsName: string
  element: ElementType
  aura: { normal?: number; lord?: number; elemental?: number }
  sub: { cap?: number; hp?: number; attack?: number }
  cooldown: number
  effects: SkillEffect[]
}

export const SUMMONS: readonly SummonDef[] = [
  ...(['fire', 'water', 'earth', 'wind', 'light', 'dark'] as const).map((element, i) => ({
    id: `lord_${element}`,
    name: ['火焰领主', '潮汐领主', '山岩领主', '疾风领主', '曙光领主', '暮影领主'][i],
    opsName: `Lord node ${element}`,
    element,
    aura: { lord: 1.4 },
    sub: { attack: 0.03 },
    cooldown: 7,
    effects: [{ kind: 'damage' as const, amount: 3 }]
  })),
  {
    id: 'common',
    name: '星辰巨兽',
    opsName: 'Common node',
    element: 'light',
    aura: { normal: 1.5 },
    sub: { hp: 0.1 },
    cooldown: 8,
    effects: [{ kind: 'shield', amount: 500, target: 'all' }]
  },
  {
    id: 'advantage',
    name: '破晓巨兽',
    opsName: 'Advantage node',
    element: 'dark',
    aura: { elemental: 1.4 },
    sub: { cap: 0.1 },
    cooldown: 8,
    effects: [{ kind: 'dispel', amount: 1 }]
  },
  // 6 Functional Sub SSR Summons (strictly matching ART_BRIEF.md §7)
  {
    id: 'sub_phoenix',
    name: '炽焰凤凰',
    opsName: 'Sub Phoenix',
    element: 'fire',
    aura: { elemental: 1.0 },
    sub: { attack: 0.08 },
    cooldown: 9,
    effects: [
      { kind: 'revive', amount: 0.45 },
      { kind: 'heal', amount: 0.3, target: 'all' }
    ]
  },
  {
    id: 'sub_leviathan',
    name: '沧海巨鲲',
    opsName: 'Sub Leviathan',
    element: 'water',
    aura: { elemental: 1.0 },
    sub: { hp: 0.12 },
    cooldown: 8,
    effects: [{ kind: 'shield', amount: 900, target: 'all' }]
  },
  {
    id: 'sub_titan',
    name: '黄金巨像',
    opsName: 'Sub Titan',
    element: 'earth',
    aura: { normal: 1.0 },
    sub: { hp: 0.15 },
    cooldown: 8,
    effects: [
      { kind: 'shield', amount: 650, target: 'all' },
      { kind: 'taunt', amount: 2 }
    ]
  },
  {
    id: 'sub_griffin',
    name: '苍穹狮鹫',
    opsName: 'Sub Griffin',
    element: 'wind',
    aura: { elemental: 1.0 },
    sub: { attack: 0.06 },
    cooldown: 7,
    effects: [
      { kind: 'charge', amount: 25, target: 'all' },
      { kind: 'evade', amount: 1 }
    ]
  },
  {
    id: 'sub_archangel',
    name: '圣辉炽天使',
    opsName: 'Sub Archangel',
    element: 'light',
    aura: { normal: 1.1 },
    sub: { cap: 0.1 },
    cooldown: 8,
    effects: [
      { kind: 'cleanse', amount: 1, target: 'all' },
      { kind: 'shield', amount: 550, target: 'all' }
    ]
  },
  {
    id: 'sub_abyss_lord',
    name: '深渊魔神',
    opsName: 'Sub Abyss Lord',
    element: 'dark',
    aura: { elemental: 1.1 },
    sub: { attack: 0.1 },
    cooldown: 8,
    effects: [
      { kind: 'defenseDown', amount: 0.25 },
      { kind: 'damage', amount: 2 },
      { kind: 'damage', amount: 2 }
    ]
  }
]

export const SUMMON_BY_ID = Object.fromEntries(SUMMONS.map((x) => [x.id, x])) as Record<string, SummonDef>
