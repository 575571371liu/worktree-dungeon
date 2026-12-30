import type { WeaponKind } from '../../content/elements'

export type SkillEffect = {
  kind:
    | 'damage'
    | 'defenseDown'
    | 'attackDown'
    | 'delay'
    | 'extend'
    | 'dispel'
    | 'cleanse'
    | 'taunt'
    | 'endure'
    | 'evade'
    | 'shield'
    | 'elemShield'
    | 'invincible'
    | 'heal'
    | 'revive'
    | 'charge'
  amount: number
  target?: 'self' | 'all'
}

export type Skill = {
  id: string
  name: string
  opsName: string
  color: 'red' | 'yellow' | 'blue' | 'green'
  cd: number
  effects: SkillEffect[]
}

export type ClassDef = {
  id: string
  name: string
  opsName: string
  tier: 1 | 2 | 3
  unlockStage: number
  weaponKinds: WeaponKind[]
  skills: Skill[]
  shared: { attack?: number; hp?: number; cap?: number; drop?: number }
}

const s = (
  id: string,
  name: string,
  opsName: string,
  color: Skill['color'],
  cd: number,
  effects: SkillEffect[]
): Skill => ({ id, name, opsName, color, cd, effects })

export const CLASSES: readonly ClassDef[] = [
  // T1 (Stage 0)
  {
    id: 'novice',
    name: '见习战士',
    opsName: 'Junior operator',
    tier: 1,
    unlockStage: 0,
    weaponKinds: ['sword', 'axe'],
    shared: { attack: 0.02 },
    skills: [
      s('strike', '重击', 'Heavy request', 'red', 3, [
        { kind: 'damage', amount: 2 },
        { kind: 'defenseDown', amount: 0.2 }
      ]),
      s('rally', '鼓舞', 'Boost', 'yellow', 5, [{ kind: 'charge', amount: 20, target: 'all' }]),
      s('brace', '护盾', 'Buffer', 'yellow', 5, [
        { kind: 'shield', amount: 300, target: 'all' },
        { kind: 'elemShield', amount: 0.25, target: 'all' }
      ])
    ]
  },
  {
    id: 'apprentice_mage',
    name: '见习法师',
    opsName: 'Apprentice caster',
    tier: 1,
    unlockStage: 0,
    weaponKinds: ['staff'],
    shared: { attack: 0.02 },
    skills: [
      s('arcane_bolt', '奥术飞弹', 'Arcane packet', 'red', 3, [
        { kind: 'damage', amount: 1.8 },
        { kind: 'damage', amount: 0.6 }
      ]),
      s('focus_mind', '凝神聚能', 'Channel queue', 'yellow', 5, [
        { kind: 'charge', amount: 30 }
      ]),
      s('mana_mend', '微光治疗', 'Minor patch', 'green', 5, [
        { kind: 'heal', amount: 0.25, target: 'all' }
      ])
    ]
  },
  {
    id: 'scout',
    name: '见习斥候',
    opsName: 'Junior scout',
    tier: 1,
    unlockStage: 0,
    weaponKinds: ['bow', 'sword'],
    shared: { drop: 0.02 },
    skills: [
      s('quick_shot', '疾风矢', 'Quick probe', 'red', 3, [
        { kind: 'damage', amount: 1.2 },
        { kind: 'damage', amount: 1.2 }
      ]),
      s('sidestep', '闪避步伐', 'Evade hop', 'yellow', 5, [{ kind: 'evade', amount: 1 }]),
      s('mark', '弱点标记', 'Tag target', 'blue', 5, [{ kind: 'defenseDown', amount: 0.2 }])
    ]
  },

  // T2 (Stage 3)
  {
    id: 'paladin',
    name: '圣骑士',
    opsName: 'Security operator',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['sword', 'spear'],
    shared: { hp: 0.03 },
    skills: [
      s('guard', '嘲讽护卫', 'Route requests', 'yellow', 5, [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 600 }
      ]),
      s('last', '无敌壁垒', 'Failover', 'yellow', 7, [
        { kind: 'endure', amount: 1 },
        { kind: 'invincible', amount: 1 }
      ]),
      s('barrier', '全队属性盾', 'Shared buffer', 'yellow', 6, [
        { kind: 'shield', amount: 400, target: 'all' },
        { kind: 'elemShield', amount: 0.5, target: 'all' }
      ])
    ]
  },
  {
    id: 'shadow',
    name: '暗影剑士',
    opsName: 'Latency operator',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['sword'],
    shared: { cap: 0.02 },
    skills: [
      s('delay', '推迟大招', 'Defer job', 'blue', 4, [{ kind: 'delay', amount: 1 }]),
      s('extend', '延长充能', 'Extend queue', 'blue', 8, [{ kind: 'extend', amount: 1 }]),
      s('break', '破甲', 'Reduce capacity', 'blue', 5, [
        { kind: 'defenseDown', amount: 0.3 },
        { kind: 'attackDown', amount: 0.2 }
      ])
    ]
  },
  {
    id: 'sage',
    name: '大贤者',
    opsName: 'Recovery operator',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['staff'],
    shared: { drop: 0.02 },
    skills: [
      s('heal', '全队回复', 'Restore nodes', 'green', 5, [
        { kind: 'heal', amount: 0.35, target: 'all' }
      ]),
      s('cleanse', '净化', 'Clear alerts', 'green', 5, [
        { kind: 'cleanse', amount: 1, target: 'all' }
      ]),
      s('dispel', '驱散', 'Clear boost', 'blue', 5, [{ kind: 'dispel', amount: 1 }])
    ]
  },
  {
    id: 'berserker',
    name: '狂战士',
    opsName: 'Load operator',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['axe', 'sword'],
    shared: { attack: 0.04 },
    skills: [
      s('cleave', '裂甲猛击', 'Sunder burst', 'red', 4, [
        { kind: 'damage', amount: 2.8 },
        { kind: 'defenseDown', amount: 0.25 }
      ]),
      s('rage', '战意涌动', 'Surge charge', 'yellow', 5, [
        { kind: 'charge', amount: 40 },
        { kind: 'shield', amount: 300 }
      ]),
      s('rampage', '连续重斩', 'Multi cleave', 'red', 5, [
        { kind: 'damage', amount: 1.4 },
        { kind: 'damage', amount: 1.4 }
      ])
    ]
  },
  {
    id: 'ranger',
    name: '游侠神射手',
    opsName: 'Edge archer',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['bow'],
    shared: { cap: 0.03 },
    skills: [
      s('volley', '箭雨连射', 'Burst volley', 'red', 4, [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ]),
      s('wind_step', '风步闪避', 'Edge evade', 'yellow', 5, [
        { kind: 'evade', amount: 1 },
        { kind: 'charge', amount: 20, target: 'all' }
      ]),
      s('pin_shot', '牵制射击', 'Throttle shot', 'blue', 5, [
        { kind: 'delay', amount: 1 },
        { kind: 'attackDown', amount: 0.2 }
      ])
    ]
  },
  {
    id: 'warlock',
    name: '秘术术士',
    opsName: 'Cipher operator',
    tier: 2,
    unlockStage: 3,
    weaponKinds: ['staff'],
    shared: { hp: 0.03 },
    skills: [
      s('hex_blast', '秘术爆裂', 'Cipher blast', 'red', 4, [
        { kind: 'damage', amount: 2.6 },
        { kind: 'dispel', amount: 1 }
      ]),
      s('siphon', '魔力汲取', 'Drain queue', 'blue', 5, [
        { kind: 'attackDown', amount: 0.25 },
        { kind: 'defenseDown', amount: 0.25 }
      ]),
      s('dark_ward', '暗幕护罩', 'Veil buffer', 'yellow', 6, [
        { kind: 'shield', amount: 450, target: 'all' }
      ])
    ]
  },

  // T3 (Stage 5)
  {
    id: 'grand_crusader',
    name: '圣殿大统领',
    opsName: 'Citadel commander',
    tier: 3,
    unlockStage: 5,
    weaponKinds: ['sword', 'spear'],
    shared: { hp: 0.05 },
    skills: [
      s('citadel_wall', '圣殿壁垒', 'Citadel buffer', 'yellow', 5, [
        { kind: 'shield', amount: 900, target: 'all' },
        { kind: 'taunt', amount: 2 }
      ]),
      s('aegis_oath', '圣殿无敌', 'Failover oath', 'yellow', 7, [
        { kind: 'invincible', amount: 1, target: 'all' },
        { kind: 'endure', amount: 1 },
        { kind: 'cleanse', amount: 1, target: 'all' }
      ]),
      s('holy_lance', '审判枪刺', 'Verdict strike', 'red', 4, [
        { kind: 'damage', amount: 3.2 },
        { kind: 'dispel', amount: 1 }
      ])
    ]
  },
  {
    id: 'blade_sovereign',
    name: '星界剑圣',
    opsName: 'Astral blade',
    tier: 3,
    unlockStage: 5,
    weaponKinds: ['sword'],
    shared: { cap: 0.05 },
    skills: [
      s('star_flurry', '星界四连', 'Quad burst', 'red', 4, [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ]),
      s('blade_tempo', '剑意共振', 'Sync charge', 'yellow', 5, [
        { kind: 'charge', amount: 35, target: 'all' },
        { kind: 'evade', amount: 1 }
      ]),
      s('sever_line', '断界斩', 'Cut armor', 'blue', 5, [
        { kind: 'defenseDown', amount: 0.35 },
        { kind: 'delay', amount: 1 }
      ])
    ]
  },
  {
    id: 'arch_chronomancer',
    name: '时空大魔导',
    opsName: 'Chrono archmage',
    tier: 3,
    unlockStage: 5,
    weaponKinds: ['staff'],
    shared: { attack: 0.04, drop: 0.03 },
    skills: [
      s('time_stop', '时滞锚点', 'Freeze queue', 'blue', 5, [
        { kind: 'delay', amount: 1 },
        { kind: 'extend', amount: 1 },
        { kind: 'dispel', amount: 1 }
      ]),
      s('rewind', '时空回溯', 'Rollback state', 'green', 6, [
        { kind: 'heal', amount: 0.45, target: 'all' },
        { kind: 'cleanse', amount: 2, target: 'all' }
      ]),
      s('chrono_surge', '星环洪流', 'Clockwork surge', 'yellow', 5, [
        { kind: 'charge', amount: 40, target: 'all' },
        { kind: 'shield', amount: 500, target: 'all' }
      ])
    ]
  }
]

export const CLASS_BY_ID = Object.fromEntries(CLASSES.map((x) => [x.id, x])) as Record<string, ClassDef>
