import type { ElementType, WeaponKind } from '../../content/elements'
import type { Skill } from './classes'

export type AllyDef = {
  id: string
  name: string
  opsName: string
  rarity: 'r' | 'sr' | 'ssr'
  element: ElementType
  weaponKind: WeaponKind
  hp: number
  attack: number
  chargeMax: number
  skills: Skill[]
  weaponId?: string
  legendary?: boolean
}

const skill = (
  id: string,
  name: string,
  opsName: string,
  color: Skill['color'],
  effects: Skill['effects'],
  cd = 5
): Skill => ({ id, name, opsName, color, cd, effects })

export const ALLIES: readonly AllyDef[] = [
  // ======================== FIRE (5 pool) ========================
  {
    id: 'aria',
    name: '阿莉娅',
    opsName: 'Node Aria',
    rarity: 'r',
    element: 'fire',
    weaponKind: 'sword',
    hp: 2200,
    attack: 350,
    chargeMax: 100,
    skills: [
      skill('cut', '破甲', 'Reduce armor', 'blue', [{ kind: 'defenseDown', amount: 0.25 }]),
      skill('hit', '斩击', 'Request', 'red', [{ kind: 'damage', amount: 1.5 }]),
      skill('charge', '蓄力', 'Queue', 'yellow', [{ kind: 'charge', amount: 20 }])
    ]
  },
  {
    id: 'gwen',
    name: '格温',
    opsName: 'Node Gwen',
    rarity: 'sr',
    element: 'fire',
    weaponKind: 'staff',
    hp: 2000,
    attack: 330,
    chargeMax: 100,
    skills: [
      skill('dispel', '驱散', 'Clear boost', 'blue', [{ kind: 'dispel', amount: 1 }]),
      skill('weaken', '降攻', 'Reduce load', 'blue', [{ kind: 'attackDown', amount: 0.25 }]),
      skill('hit', '火球', 'Fire request', 'red', [{ kind: 'damage', amount: 2 }])
    ]
  },
  {
    id: 'kain',
    name: '凯恩',
    opsName: 'Node Kain',
    rarity: 'sr',
    element: 'fire',
    weaponKind: 'axe',
    hp: 2550,
    attack: 380,
    chargeMax: 100,
    skills: [
      skill('cleave', '熔炉重斩', 'Forge cleave', 'red', [{ kind: 'damage', amount: 2.3 }]),
      skill('charge', '蓄势待发', 'Prime load', 'yellow', [{ kind: 'charge', amount: 35 }]),
      skill('brace', '赤铜护壁', 'Bronze buffer', 'yellow', [{ kind: 'shield', amount: 450 }])
    ]
  },
  {
    id: 'valeria',
    name: '瓦莱丽娅',
    opsName: 'Node Valeria',
    rarity: 'ssr',
    element: 'fire',
    weaponKind: 'spear',
    hp: 2500,
    attack: 455,
    chargeMax: 100,
    skills: [
      skill('multi', '龙枪三连', 'Dragon flurry', 'red', [
        { kind: 'damage', amount: 1.1 },
        { kind: 'damage', amount: 1.1 },
        { kind: 'damage', amount: 1.1 }
      ]),
      skill('break', '赤炎破防', 'Flame break', 'blue', [{ kind: 'defenseDown', amount: 0.3 }]),
      skill('charge', '龙血激昂', 'Ignite queue', 'yellow', [{ kind: 'charge', amount: 35 }])
    ]
  },
  {
    id: 'ignis_bard',
    name: '罗兰',
    opsName: 'Node Roland',
    rarity: 'ssr',
    element: 'fire',
    weaponKind: 'sword',
    hp: 2400,
    attack: 420,
    chargeMax: 100,
    skills: [
      skill('anthem', '炽焰序曲', 'Squad boost', 'yellow', [
        { kind: 'charge', amount: 25, target: 'all' },
        { kind: 'shield', amount: 400, target: 'all' }
      ]),
      skill('encore', '火韵连斩', 'Blade encore', 'red', [
        { kind: 'damage', amount: 1.2 },
        { kind: 'damage', amount: 1.2 }
      ]),
      skill('dispel', '断音驱散', 'Cancel buff', 'blue', [{ kind: 'dispel', amount: 1 }])
    ]
  },

  // ======================== WATER (5 pool) ========================
  {
    id: 'celia',
    name: '赛莉娅',
    opsName: 'Node Celia',
    rarity: 'sr',
    element: 'water',
    weaponKind: 'staff',
    hp: 2000,
    attack: 300,
    chargeMax: 100,
    skills: [
      skill('heal', '回复', 'Restore', 'green', [{ kind: 'heal', amount: 0.35, target: 'all' }]),
      skill('clean', '净化', 'Clear alerts', 'green', [{ kind: 'cleanse', amount: 1, target: 'all' }]),
      skill('revive', '复活', 'Restart node', 'green', [{ kind: 'revive', amount: 0.4 }])
    ]
  },
  {
    id: 'marcus',
    name: '马库斯',
    opsName: 'Node Marcus',
    rarity: 'r',
    element: 'water',
    weaponKind: 'spear',
    hp: 2700,
    attack: 270,
    chargeMax: 100,
    skills: [
      skill('wall', '港卫铁盾', 'Port shield', 'yellow', [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 450 }
      ]),
      skill('thrust', '潮汐突刺', 'Tide thrust', 'red', [{ kind: 'damage', amount: 1.5 }]),
      skill('weaken', '压制', 'Trim load', 'blue', [{ kind: 'attackDown', amount: 0.2 }])
    ]
  },
  {
    id: 'lyra',
    name: '莱拉',
    opsName: 'Node Lyra',
    rarity: 'sr',
    element: 'water',
    weaponKind: 'bow',
    hp: 2150,
    attack: 350,
    chargeMax: 100,
    skills: [
      skill('frost', '寒霜箭', 'Frost delay', 'blue', [{ kind: 'delay', amount: 1 }]),
      skill('volley', '双冰矢', 'Twin arrows', 'red', [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ]),
      skill('evade', '雪幕闪避', 'Mist evade', 'yellow', [{ kind: 'evade', amount: 1 }])
    ]
  },
  {
    id: 'seraphina',
    name: '塞拉菲娜',
    opsName: 'Node Seraphina',
    rarity: 'ssr',
    element: 'water',
    weaponKind: 'staff',
    hp: 2550,
    attack: 430,
    chargeMax: 100,
    skills: [
      skill('aegis', '冰晶护罩', 'Crystal veil', 'yellow', [
        { kind: 'shield', amount: 700, target: 'all' }
      ]),
      skill('nova', '极冰新星', 'Frost nova', 'red', [
        { kind: 'damage', amount: 1.5 },
        { kind: 'damage', amount: 1.5 }
      ]),
      skill('mend', '霜露甘霖', 'Restore all', 'green', [
        { kind: 'heal', amount: 0.3, target: 'all' },
        { kind: 'cleanse', amount: 1, target: 'all' }
      ])
    ]
  },
  {
    id: 'corvus',
    name: '科尔武斯',
    opsName: 'Node Corvus',
    rarity: 'ssr',
    element: 'water',
    weaponKind: 'spear',
    hp: 2450,
    attack: 450,
    chargeMax: 100,
    skills: [
      skill('tide_charge', '怒海蓄能', 'Charge surge', 'yellow', [
        { kind: 'charge', amount: 30, target: 'all' }
      ]),
      skill('trident', '海王连刺', 'Trident hits', 'red', [
        { kind: 'damage', amount: 1.1 },
        { kind: 'damage', amount: 1.1 },
        { kind: 'damage', amount: 1.1 }
      ]),
      skill('break', '破浪击', 'Break hull', 'blue', [{ kind: 'defenseDown', amount: 0.3 }])
    ]
  },

  // ======================== EARTH (5 pool) ========================
  {
    id: 'borin',
    name: '博林',
    opsName: 'Node Borin',
    rarity: 'r',
    element: 'earth',
    weaponKind: 'axe',
    hp: 3000,
    attack: 260,
    chargeMax: 100,
    skills: [
      skill('taunt', '嘲讽护卫', 'Route requests', 'yellow', [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 500 }
      ]),
      skill('last', '免死', 'Failover', 'yellow', [{ kind: 'endure', amount: 1 }]),
      skill('weaken', '降攻', 'Reduce load', 'blue', [{ kind: 'attackDown', amount: 0.25 }])
    ]
  },
  {
    id: 'tessa',
    name: '泰莎',
    opsName: 'Node Tessa',
    rarity: 'sr',
    element: 'earth',
    weaponKind: 'axe',
    hp: 2300,
    attack: 345,
    chargeMax: 100,
    skills: [
      skill('acid', '炼金破甲', 'Etch armor', 'blue', [{ kind: 'defenseDown', amount: 0.25 }]),
      skill('hammer', '黄铜重锤', 'Brass impact', 'red', [{ kind: 'damage', amount: 2.1 }]),
      skill('tonic', '工匠药剂', 'Patch squad', 'green', [{ kind: 'heal', amount: 0.25, target: 'all' }])
    ]
  },
  {
    id: 'garrick',
    name: '加里克',
    opsName: 'Node Garrick',
    rarity: 'sr',
    element: 'earth',
    weaponKind: 'sword',
    hp: 2800,
    attack: 330,
    chargeMax: 100,
    skills: [
      skill('bastion', '岩铠壁垒', 'Stone shield', 'yellow', [
        { kind: 'shield', amount: 550, target: 'all' }
      ]),
      skill('smash', '重剑劈砍', 'Heavy slash', 'red', [{ kind: 'damage', amount: 2 }]),
      skill('taunt', '磐石站位', 'Hold line', 'yellow', [{ kind: 'taunt', amount: 2 }])
    ]
  },
  {
    id: 'aurelia',
    name: '奥蕾莉娅',
    opsName: 'Node Aurelia',
    rarity: 'ssr',
    element: 'earth',
    weaponKind: 'staff',
    hp: 2600,
    attack: 430,
    chargeMax: 100,
    skills: [
      skill('crystal_ward', '晶石穹顶', 'Crystal dome', 'yellow', [
        { kind: 'shield', amount: 650, target: 'all' },
        { kind: 'charge', amount: 20, target: 'all' }
      ]),
      skill('amber_ray', '琥珀射线', 'Amber beam', 'red', [
        { kind: 'damage', amount: 1.6 },
        { kind: 'damage', amount: 1.6 }
      ]),
      skill('dispel', '沙尘净化', 'Dispel buff', 'blue', [{ kind: 'dispel', amount: 1 }])
    ]
  },
  {
    id: 'magnus',
    name: '马格努斯',
    opsName: 'Node Magnus',
    rarity: 'ssr',
    element: 'earth',
    weaponKind: 'axe',
    hp: 3200,
    attack: 435,
    chargeMax: 100,
    skills: [
      skill('lion_guard', '雄狮战阵', 'Iron wall', 'yellow', [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 800, target: 'all' }
      ]),
      skill('endure', '泰山不移', 'Hold ground', 'yellow', [{ kind: 'endure', amount: 1 }]),
      skill('quake', '地裂重斧', 'Quake smash', 'red', [
        { kind: 'damage', amount: 2.8 },
        { kind: 'attackDown', amount: 0.25 }
      ])
    ]
  },

  // ======================== WIND (5 pool) ========================
  {
    id: 'darin',
    name: '达林',
    opsName: 'Node Darin',
    rarity: 'sr',
    element: 'wind',
    weaponKind: 'bow',
    hp: 2100,
    attack: 360,
    chargeMax: 100,
    skills: [
      skill('delay', '推迟大招', 'Defer job', 'blue', [{ kind: 'delay', amount: 1 }]),
      skill('extend', '延长充能', 'Extend queue', 'blue', [{ kind: 'extend', amount: 1 }]),
      skill('evade', '闪避护罩', 'Avoid request', 'yellow', [{ kind: 'evade', amount: 1 }])
    ]
  },
  {
    id: 'pip',
    name: '皮普',
    opsName: 'Node Pip',
    rarity: 'r',
    element: 'wind',
    weaponKind: 'sword',
    hp: 2050,
    attack: 330,
    chargeMax: 100,
    skills: [
      skill('twin', '双刃突袭', 'Quick twin', 'red', [
        { kind: 'damage', amount: 0.9 },
        { kind: 'damage', amount: 0.9 }
      ]),
      skill('evade', '灵巧闪身', 'Quick dodge', 'yellow', [{ kind: 'evade', amount: 1 }]),
      skill('charge', '偷闲蓄能', 'Quick queue', 'yellow', [{ kind: 'charge', amount: 25 }])
    ]
  },
  {
    id: 'sylvi',
    name: '希尔薇',
    opsName: 'Node Sylvi',
    rarity: 'sr',
    element: 'wind',
    weaponKind: 'staff',
    hp: 2200,
    attack: 315,
    chargeMax: 100,
    skills: [
      skill('breeze', '林风治愈', 'Wind restore', 'green', [
        { kind: 'heal', amount: 0.3, target: 'all' }
      ]),
      skill('dispel', '清风驱散', 'Clear buff', 'blue', [{ kind: 'dispel', amount: 1 }]),
      skill('cleanse', '藤蔓净化', 'Clear alerts', 'green', [
        { kind: 'cleanse', amount: 1, target: 'all' }
      ])
    ]
  },
  {
    id: 'zephyr_knight',
    name: '维克托',
    opsName: 'Node Viktor',
    rarity: 'ssr',
    element: 'wind',
    weaponKind: 'sword',
    hp: 2400,
    attack: 460,
    chargeMax: 100,
    skills: [
      skill('gale', '旋风四连', 'Gale flurry', 'red', [
        { kind: 'damage', amount: 0.9 },
        { kind: 'damage', amount: 0.9 },
        { kind: 'damage', amount: 0.9 },
        { kind: 'damage', amount: 0.9 }
      ]),
      skill('evade', '风影护身', 'Wind dodge', 'yellow', [
        { kind: 'evade', amount: 1 },
        { kind: 'charge', amount: 30 }
      ]),
      skill('break', '疾风削甲', 'Armor slice', 'blue', [{ kind: 'defenseDown', amount: 0.25 }])
    ]
  },
  {
    id: 'freya',
    name: '芙蕾雅',
    opsName: 'Node Freya',
    rarity: 'ssr',
    element: 'wind',
    weaponKind: 'spear',
    hp: 2550,
    attack: 440,
    chargeMax: 100,
    skills: [
      skill('valkyrie', '英灵护罩', 'Evade veil', 'yellow', [
        { kind: 'evade', amount: 1 },
        { kind: 'shield', amount: 500, target: 'all' }
      ]),
      skill('storm_lance', '风暴枪雨', 'Storm burst', 'red', [
        { kind: 'damage', amount: 1.2 },
        { kind: 'damage', amount: 1.2 },
        { kind: 'damage', amount: 1.2 }
      ]),
      skill('charge', '羽翼鼓舞', 'Squad tempo', 'yellow', [
        { kind: 'charge', amount: 25, target: 'all' }
      ])
    ]
  },

  // ======================== LIGHT (5 pool) ========================
  {
    id: 'hugo',
    name: '雨果',
    opsName: 'Node Hugo',
    rarity: 'r',
    element: 'light',
    weaponKind: 'spear',
    hp: 2600,
    attack: 280,
    chargeMax: 100,
    skills: [
      skill('shield', '护盾', 'Buffer', 'yellow', [{ kind: 'shield', amount: 400, target: 'all' }]),
      skill('heal', '回复', 'Restore', 'green', [{ kind: 'heal', amount: 0.25, target: 'all' }]),
      skill('hit', '突刺', 'Request', 'red', [{ kind: 'damage', amount: 1.5 }])
    ]
  },
  {
    id: 'claire',
    name: '克莱尔',
    opsName: 'Node Claire',
    rarity: 'sr',
    element: 'light',
    weaponKind: 'staff',
    hp: 2250,
    attack: 300,
    chargeMax: 100,
    skills: [
      skill('heal', '圣光疗愈', 'Light restore', 'green', [
        { kind: 'heal', amount: 0.35, target: 'all' }
      ]),
      skill('cleanse', '圣洁净化', 'Purify squad', 'green', [
        { kind: 'cleanse', amount: 1, target: 'all' }
      ]),
      skill('revive', '苏生祷言', 'Restart node', 'green', [{ kind: 'revive', amount: 0.45 }])
    ]
  },
  {
    id: 'cedric',
    name: '塞德里克',
    opsName: 'Node Cedric',
    rarity: 'sr',
    element: 'light',
    weaponKind: 'sword',
    hp: 2400,
    attack: 365,
    chargeMax: 100,
    skills: [
      skill('verdict', '裁决斩', 'Verdict cut', 'red', [{ kind: 'damage', amount: 2.2 }]),
      skill('dispel', '驱散圣印', 'Clear boost', 'blue', [{ kind: 'dispel', amount: 1 }]),
      skill('break', '破甲审讯', 'Break armor', 'blue', [{ kind: 'defenseDown', amount: 0.25 }])
    ]
  },
  {
    id: 'elena',
    name: '艾琳娜',
    opsName: 'Node Elena',
    rarity: 'ssr',
    element: 'light',
    weaponKind: 'spear',
    hp: 2500,
    attack: 440,
    chargeMax: 200,
    weaponId: 'primal_spear',
    skills: [
      skill('multi', '多段连击', 'Batch requests', 'red', [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ]),
      skill('charge', '全队充能', 'Queue all', 'yellow', [
        { kind: 'charge', amount: 30, target: 'all' }
      ]),
      skill('dispel', '驱散', 'Clear boost', 'blue', [{ kind: 'dispel', amount: 1 }])
    ]
  },
  {
    id: 'solomon',
    name: '所罗门',
    opsName: 'Node Solomon',
    rarity: 'ssr',
    element: 'light',
    weaponKind: 'staff',
    hp: 2700,
    attack: 400,
    chargeMax: 100,
    skills: [
      skill('sun_charge', '圣阳注能', 'Solar charge', 'yellow', [
        { kind: 'charge', amount: 35, target: 'all' }
      ]),
      skill('sanctuary', '黄金圣盾', 'Solar buffer', 'yellow', [
        { kind: 'shield', amount: 750, target: 'all' }
      ]),
      skill('grace', '免死庇佑', 'Failover ward', 'yellow', [{ kind: 'endure', amount: 1 }], 7)
    ]
  },

  // ======================== DARK (5 pool) ========================
  {
    id: 'finn',
    name: '芬恩',
    opsName: 'Node Finn',
    rarity: 'ssr',
    element: 'dark',
    weaponKind: 'fist',
    hp: 2200,
    attack: 480,
    chargeMax: 100,
    weaponId: 'relic_fist',
    skills: [
      skill('multi', '连击', 'Batch requests', 'red', [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ]),
      skill('evade', '闪避护罩', 'Avoid request', 'yellow', [{ kind: 'evade', amount: 1 }]),
      skill('break', '破甲', 'Reduce armor', 'blue', [{ kind: 'defenseDown', amount: 0.3 }])
    ]
  },
  {
    id: 'vex',
    name: '薇克丝',
    opsName: 'Node Vex',
    rarity: 'r',
    element: 'dark',
    weaponKind: 'sword',
    hp: 2100,
    attack: 340,
    chargeMax: 100,
    skills: [
      skill('jab', '暗刃突刺', 'Shade jab', 'red', [{ kind: 'damage', amount: 1.7 }]),
      skill('weaken', '致弱毒刃', 'Reduce load', 'blue', [{ kind: 'attackDown', amount: 0.25 }]),
      skill('evade', '夜幕匿形', 'Quick evade', 'yellow', [{ kind: 'evade', amount: 1 }])
    ]
  },
  {
    id: 'mordred',
    name: '莫德雷德',
    opsName: 'Node Mordred',
    rarity: 'sr',
    element: 'dark',
    weaponKind: 'sword',
    hp: 2750,
    attack: 350,
    chargeMax: 100,
    skills: [
      skill('endure', '不屈黑甲', 'Failover plate', 'yellow', [{ kind: 'endure', amount: 1 }], 7),
      skill('slash', '黑铁重斩', 'Dark cleave', 'red', [{ kind: 'damage', amount: 2.2 }]),
      skill('taunt', '战线挑衅', 'Draw threat', 'yellow', [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 450 }
      ])
    ]
  },
  {
    id: 'lilith',
    name: '莉莉丝',
    opsName: 'Node Lilith',
    rarity: 'sr',
    element: 'dark',
    weaponKind: 'staff',
    hp: 2150,
    attack: 345,
    chargeMax: 100,
    skills: [
      skill('dispel', '血晶驱散', 'Clear boost', 'blue', [{ kind: 'dispel', amount: 1 }]),
      skill('delay', '夜咒迟缓', 'Defer job', 'blue', [{ kind: 'delay', amount: 1 }]),
      skill('drain', '猩红回流', 'Minor patch', 'green', [{ kind: 'heal', amount: 0.25, target: 'all' }])
    ]
  },
  {
    id: 'noctis',
    name: '诺克提斯',
    opsName: 'Node Noctis',
    rarity: 'ssr',
    element: 'dark',
    weaponKind: 'sword',
    hp: 2450,
    attack: 475,
    chargeMax: 100,
    skills: [
      skill('eclipse', '蚀月连斩', 'Eclipse burst', 'red', [
        { kind: 'damage', amount: 1.3 },
        { kind: 'damage', amount: 1.3 },
        { kind: 'damage', amount: 1.3 }
      ]),
      skill('charge', '星夜共振', 'Night charge', 'yellow', [
        { kind: 'charge', amount: 30, target: 'all' }
      ]),
      skill('break', '虚空破甲', 'Void break', 'blue', [
        { kind: 'defenseDown', amount: 0.3 },
        { kind: 'attackDown', amount: 0.2 }
      ])
    ]
  },

  // ======================== 6 LEGENDARY (craft only, NOT in gacha) ========================
  {
    id: 'leg_fire',
    name: '薪王·阿斯兰',
    opsName: 'Legend Aslan',
    rarity: 'ssr',
    element: 'fire',
    weaponKind: 'sword',
    hp: 3000,
    attack: 560,
    chargeMax: 200,
    legendary: true,
    skills: [
      skill('ember_nova', '薪火四连', 'Ember quad', 'red', [
        { kind: 'damage', amount: 1.3 },
        { kind: 'damage', amount: 1.3 },
        { kind: 'damage', amount: 1.3 },
        { kind: 'damage', amount: 1.3 }
      ], 4),
      skill('crown_surge', '王权蓄能', 'Royal surge', 'yellow', [
        { kind: 'charge', amount: 50, target: 'all' }
      ]),
      skill('melt_armor', '熔炉碎甲', 'Melt defense', 'blue', [
        { kind: 'defenseDown', amount: 0.4 },
        { kind: 'dispel', amount: 1 }
      ])
    ]
  },
  {
    id: 'leg_water',
    name: '沧溟圣贤·梅林娜',
    opsName: 'Legend Merlina',
    rarity: 'ssr',
    element: 'water',
    weaponKind: 'staff',
    hp: 3200,
    attack: 510,
    chargeMax: 100,
    legendary: true,
    skills: [
      skill('abyss_mend', '沧溟甘霖', 'Full restore', 'green', [
        { kind: 'heal', amount: 0.5, target: 'all' },
        { kind: 'cleanse', amount: 2, target: 'all' }
      ]),
      skill('astrolabe', '星盘屏障', 'Astral buffer', 'yellow', [
        { kind: 'shield', amount: 1000, target: 'all' },
        { kind: 'charge', amount: 30, target: 'all' }
      ]),
      skill('tide_halt', '潮汐封滞', 'Tide lock', 'blue', [
        { kind: 'delay', amount: 1 },
        { kind: 'dispel', amount: 1 }
      ])
    ]
  },
  {
    id: 'leg_earth',
    name: '泰坦匠皇·布罗克',
    opsName: 'Legend Brokk',
    rarity: 'ssr',
    element: 'earth',
    weaponKind: 'axe',
    hp: 3800,
    attack: 500,
    chargeMax: 100,
    legendary: true,
    skills: [
      skill('titan_wall', '泰坦神壁', 'Titan wall', 'yellow', [
        { kind: 'taunt', amount: 2 },
        { kind: 'shield', amount: 1100, target: 'all' }
      ]),
      skill('god_hammer', '神匠裂地', 'Forge quake', 'red', [
        { kind: 'damage', amount: 3.8 },
        { kind: 'defenseDown', amount: 0.35 }
      ]),
      skill('titan_will', '磐石免死', 'Failover core', 'yellow', [{ kind: 'endure', amount: 2 }], 7)
    ]
  },
  {
    id: 'leg_wind',
    name: '苍穹剑尊·艾尔文',
    opsName: 'Legend Elwin',
    rarity: 'ssr',
    element: 'wind',
    weaponKind: 'sword',
    hp: 2950,
    attack: 550,
    chargeMax: 100,
    legendary: true,
    skills: [
      skill('tempest', '苍穹五连', 'Tempest five', 'red', [
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 },
        { kind: 'damage', amount: 1 }
      ], 4),
      skill('sky_step', '凌空残影', 'Sky evade', 'yellow', [
        { kind: 'evade', amount: 2 },
        { kind: 'charge', amount: 35, target: 'all' }
      ]),
      skill('gale_break', '断空风刃', 'Gale delay', 'blue', [
        { kind: 'delay', amount: 1 },
        { kind: 'extend', amount: 1 }
      ])
    ]
  },
  {
    id: 'leg_light',
    name: '晨曦圣王·亚瑟',
    opsName: 'Legend Arthur',
    rarity: 'ssr',
    element: 'light',
    weaponKind: 'sword',
    hp: 3300,
    attack: 545,
    chargeMax: 200,
    legendary: true,
    skills: [
      skill('excalibur', '晨曦圣斩', 'Dawn strike', 'red', [
        { kind: 'damage', amount: 2 },
        { kind: 'damage', amount: 2 },
        { kind: 'dispel', amount: 1 }
      ], 4),
      skill('dawn_oath', '圣王旗帜', 'Dawn banner', 'yellow', [
        { kind: 'charge', amount: 50, target: 'all' },
        { kind: 'shield', amount: 800, target: 'all' }
      ]),
      skill('royal_mend', '光辉苏生', 'Royal revive', 'green', [
        { kind: 'revive', amount: 0.6 },
        { kind: 'heal', amount: 0.3, target: 'all' }
      ])
    ]
  },
  {
    id: 'leg_dark',
    name: '虚空死神·赫卡忒',
    opsName: 'Legend Hecate',
    rarity: 'ssr',
    element: 'dark',
    weaponKind: 'staff',
    hp: 2900,
    attack: 570,
    chargeMax: 100,
    legendary: true,
    skills: [
      skill('reaper', '虚空收割', 'Void reap', 'red', [
        { kind: 'damage', amount: 1.8 },
        { kind: 'damage', amount: 1.8 },
        { kind: 'damage', amount: 1.8 }
      ], 4),
      skill('void_hex', '暗星诅咒', 'Void debuff', 'blue', [
        { kind: 'defenseDown', amount: 0.35 },
        { kind: 'attackDown', amount: 0.35 },
        { kind: 'dispel', amount: 1 }
      ]),
      skill('astral_veil', '鸦羽庇护', 'Raven veil', 'yellow', [
        { kind: 'evade', amount: 1 },
        { kind: 'endure', amount: 1 }
      ], 7)
    ]
  }
]

export const POOL_ALLIES: readonly AllyDef[] = ALLIES.filter((a) => !a.legendary)
export const LEGENDARY_ALLIES: readonly AllyDef[] = ALLIES.filter((a) => a.legendary === true)
export const ALLY_BY_ID = Object.fromEntries(ALLIES.map((x) => [x.id, x])) as Record<string, AllyDef>

export type AllyPassiveDef = {
  zh: string
  ops: string
  atkPct?: number
  hpPct?: number
  startCharge?: number
  ougiDmgPct?: number
  partyAtkPct?: number
  regenPct?: number
  extraHitChance?: number
}

export type OugiBonusDef = {
  zh: string
  ops: string
  effects: Skill['effects']
}

export type AllyCombatKit = {
  passives: [AllyPassiveDef, AllyPassiveDef]
  ougiBonus: OugiBonusDef
}

const ELEMENT_PASSIVE: Record<ElementType, AllyPassiveDef> = {
  fire: { zh: '炽炎斗志：攻击 +8%', ops: 'Flame drive: ATK +8%', atkPct: 0.08 },
  water: { zh: '潮汐护体：最大生命 +10%，每回合回血 3%', ops: 'Tide ward: HP +10%, regen 3%/T', hpPct: 0.1, regenPct: 0.03 },
  earth: { zh: '磐石意志：最大生命 +12%', ops: 'Stone wall: HP +12%', hpPct: 0.12 },
  wind: { zh: '疾风迅影：普攻 25% 追加一段打击', ops: 'Gale step: 25% bonus hit', extraHitChance: 0.25 },
  light: { zh: '圣辉共鸣：全队攻击 +5%', ops: 'Light aura: Squad ATK +5%', partyAtkPct: 0.05 },
  dark: { zh: '深渊蓄势：必杀伤害 +15%', ops: 'Void surge: Burst dmg +15%', ougiDmgPct: 0.15 }
}

const KIND_OUGI_BONUS: Record<WeaponKind, OugiBonusDef> = {
  sword: { zh: '必杀附带：全队护盾 +300', ops: 'Burst bonus: Squad shield +300', effects: [{ kind: 'shield', amount: 300, target: 'all' }] },
  axe: { zh: '必杀附带：敌方破甲 10%', ops: 'Burst bonus: Boss DEF -10%', effects: [{ kind: 'defenseDown', amount: 0.1 }] },
  staff: { zh: '必杀附带：全队回血 10%', ops: 'Burst bonus: Squad heal 10%', effects: [{ kind: 'heal', amount: 0.1, target: 'all' }] },
  bow: { zh: '必杀附带：全队必杀充能 +10%', ops: 'Burst bonus: Squad burst +10%', effects: [{ kind: 'charge', amount: 10, target: 'all' }] },
  spear: { zh: '必杀附带：自身闪避护罩 +1', ops: 'Burst bonus: Self evade +1', effects: [{ kind: 'evade', amount: 1 }] },
  fist: { zh: '必杀附带：追加 1 段 1.2 倍打击', ops: 'Burst bonus: Bonus 1.2x hit', effects: [{ kind: 'damage', amount: 1.2 }] }
}

export function getAllyCombatKit(allyId: string): AllyCombatKit {
  const def = ALLY_BY_ID[allyId]
  if (!def) {
    return {
      passives: [ELEMENT_PASSIVE.fire, { zh: '协同作战：攻击 +5%', ops: 'Sync: ATK +5%', atkPct: 0.05 }],
      ougiBonus: KIND_OUGI_BONUS.sword
    }
  }
  const p1 = ELEMENT_PASSIVE[def.element]
  let p2: AllyPassiveDef
  if (def.legendary) {
    p2 = { zh: '传奇领域：开场必杀 +50%，全队攻击 +8%', ops: 'Elite field: Start burst +50%, Squad ATK +8%', startCharge: 50, partyAtkPct: 0.08 }
  } else if (def.chargeMax >= 200) {
    p2 = { zh: '双发充能：开场必杀 +30%，必杀伤害 +12%', ops: 'Dual gauge: Start burst +30%, Burst dmg +12%', startCharge: 30, ougiDmgPct: 0.12 }
  } else if (def.rarity === 'ssr') {
    p2 = { zh: '精锐素养：开场必杀 +20%，普攻 20% 追加一段', ops: 'Elite trait: Start burst +20%, 20% bonus hit', startCharge: 20, extraHitChance: 0.2 }
  } else if (def.rarity === 'sr') {
    p2 = { zh: '熟练协作：攻击 +6%，最大生命 +6%', ops: 'Trained sync: ATK +6%, HP +6%', atkPct: 0.06, hpPct: 0.06 }
  } else {
    p2 = { zh: '见习干劲：开场必杀 +15%', ops: 'Rookie drive: Start burst +15%', startCharge: 15 }
  }
  const baseOugi = KIND_OUGI_BONUS[def.weaponKind]
  if (def.legendary) {
    return {
      passives: [p1, p2],
      ougiBonus: {
        zh: `${baseOugi.zh}、驱散敌方增益×1`,
        ops: `${baseOugi.ops}, Dispel x1`,
        effects: [...baseOugi.effects, { kind: 'dispel', amount: 1 }]
      }
    }
  }
  return { passives: [p1, p2], ougiBonus: baseOugi }
}

export function getMainhandOugiBonus(weaponKind: WeaponKind, series: string): OugiBonusDef {
  const base = KIND_OUGI_BONUS[weaponKind] ?? KIND_OUGI_BONUS.sword
  const upgraded = series === 'ultimate' || series === 'primal' || series === 'ancient_dragon' || series === 'mastery_relic'
  if (!upgraded) return base
  return {
    zh: `${base.zh}、全队必杀 +10%`,
    ops: `${base.ops}, Squad burst +10%`,
    effects: [...base.effects, { kind: 'charge', amount: 10, target: 'all' }]
  }
}
