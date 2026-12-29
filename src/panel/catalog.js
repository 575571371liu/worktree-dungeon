// Lightweight UI catalog mirror for zero-build sandboxed ESM panel.

export const XP_TABLE = (() => {
  const t = new Array(100).fill(0)
  let pts = 0
  for (let lv = 1; lv < 99; lv++) {
    pts += Math.floor(lv + 300 * Math.pow(2, lv / 7))
    t[lv + 1] = Math.floor(pts / 4)
  }
  return t
})()

export function levelFromXp(xp) {
  const s = Number.isFinite(xp) && xp > 0 ? xp : 0
  let lo = 1
  let hi = 99
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (XP_TABLE[mid] <= s) lo = mid
    else hi = mid - 1
  }
  return lo
}

export function fmt(n) {
  if (!Number.isFinite(n)) return '0'
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}k`
  return Math.floor(n).toLocaleString('en-US')
}

export function fmtTime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h${m}m`
  if (m > 0) return `${m}m${s}s`
  return `${s}s`
}

export let ITEMS = {
  copper_ore: { name: '铜矿', ops: 'raw_copper', cat: 'ore', sell: 4 },
  iron_ore: { name: '铁矿', ops: 'raw_iron', cat: 'ore', sell: 12 },
  amethyst_ore: { name: '秘银矿', ops: 'raw_amethyst', cat: 'ore', sell: 28 },
  star_core: { name: '星铁矿', ops: 'raw_starcore', cat: 'ore', sell: 120 },
  spirit_gem: { name: '原石宝石', ops: 'aux_gem', cat: 'gem', sell: 35 },
  amethyst_shard: { name: '秘银碎片', ops: 'aux_shard', cat: 'mat', sell: 45 },
  rune_stone: { name: '符文石', ops: 'stage_token', cat: 'mat', sell: 25 },
  star_dust: { name: '星辰粉末', ops: 'mat_startdust', cat: 'mat', sell: 180 },
  guardian_shard: { name: '守护徽章', ops: 'sidecar_chip', cat: 'mat', sell: 90 },
  furnace_core: { name: '熔火核心', ops: 'mat_furnacecore', cat: 'mat', sell: 260 },
  frost_marrow: { name: '霜渊骨髓', ops: 'mat_frostmarrow', cat: 'mat', sell: 300 },
  astral_meteor: { name: '星界陨石', ops: 'mat_astralmeteor', cat: 'mat', sell: 360 },
  bronze_ingot: { name: '青铜锭', ops: 'ing_bronze', cat: 'ingot', sell: 12 },
  iron_ingot: { name: '铁锭', ops: 'ing_iron', cat: 'ingot', sell: 34 },
  amethyst_ingot: { name: '秘银锭', ops: 'ing_amethyst', cat: 'ingot', sell: 82 },
  crimson_berry: { name: '浆果', ops: 'res_berry', cat: 'crop', sell: 4 },
  gold_rice: { name: '黄金小麦', ops: 'res_rice', cat: 'crop', sell: 8 },
  rejuv_herb: { name: '治疗草药', ops: 'res_herb', cat: 'crop', sell: 14 },
  turtle_melon: { name: '铁皮南瓜', ops: 'res_melon', cat: 'crop', sell: 24 },
  pine_wood: { name: '橡木', ops: 'log_pine', cat: 'wood', sell: 5 },
  iron_birch: { name: '铁杉木', ops: 'log_birch', cat: 'wood', sell: 16 },
  purple_sandal: { name: '秘银木', ops: 'log_sandal', cat: 'wood', sell: 38 },
  fusang_divine: { name: '世界树枝', ops: 'log_fusang', cat: 'wood', sell: 110 },
  blue_scale_fish: { name: '鳟鱼', ops: 'fish_blue', cat: 'fish', sell: 6 },
  silver_carp: { name: '银鳕鱼', ops: 'fish_silver', cat: 'fish', sell: 18 },
  dragon_carp: { name: '黄金鲤', ops: 'fish_dragon', cat: 'fish', sell: 42 },
  kun_scale: { name: '深海龙鱼', ops: 'fish_kun', cat: 'fish', sell: 125 },
  seed_crimson_berry: { name: '浆果种子', ops: 'seed_berry', cat: 'seed', sell: 2 },
  seed_gold_rice: { name: '黄金麦种', ops: 'seed_rice', cat: 'seed', sell: 5 },
  seed_rejuv_herb: { name: '草药种子', ops: 'seed_herb', cat: 'seed', sell: 10 },
  seed_turtle_melon: { name: '南瓜种子', ops: 'seed_melon', cat: 'seed', sell: 18 },
  spirit_fruit_cake: { name: '浆果派', ops: 'ration_t1', cat: 'food', sell: 8, heal: 20 },
  fasting_cake: { name: '麦香面包', ops: 'ration_t2', cat: 'food', sell: 20, heal: 50 },
  fish_soup: { name: '烤鳟鱼', ops: 'ration_fish_t1', cat: 'food', sell: 12, heal: 28 },
  silver_fish_slice: { name: '煎鳕鱼', ops: 'ration_fish_t2', cat: 'food', sell: 36, heal: 65 },
  dragon_carp_feast: { name: '秘制鱼排', ops: 'ration_fish_t3', cat: 'food', sell: 80, heal: 110 },
  kun_feast: { name: '深海鱼宴', ops: 'ration_fish_t4', cat: 'food', sell: 220, heal: 180 },
  rejuvenate_pill: { name: '急救药水', ops: 'buf_rejuv', cat: 'potion', sell: 36 },
  turtle_guard_pill: { name: '铁壁药水', ops: 'buf_guard', cat: 'potion', sell: 54 },
  bronze_sword: { name: '青铜剑', ops: 'wpn_bronze', cat: 'gear', sell: 40, slot: 'weapon' },
  bronze_armor: { name: '青铜甲', ops: 'arm_bronze', cat: 'gear', sell: 55, slot: 'armor', dr: 5 },
  bronze_shield: { name: '青铜盾', ops: 'shd_bronze', cat: 'gear', sell: 35, slot: 'shield', dr: 3 },
  bronze_helmet: { name: '青铜头盔', ops: 'hdr_bronze', cat: 'gear', sell: 45, slot: 'helmet', dr: 1.5 },
  bronze_boots: { name: '青铜战靴', ops: 'foot_bronze', cat: 'gear', sell: 40, slot: 'boots', dr: 1 },
  iron_sword: { name: '精铁剑', ops: 'wpn_iron', cat: 'gear', sell: 120, slot: 'weapon' },
  iron_armor: { name: '铁板甲', ops: 'arm_iron', cat: 'gear', sell: 165, slot: 'armor', dr: 10 },
  iron_shield: { name: '铁塔盾', ops: 'shd_iron', cat: 'gear', sell: 110, slot: 'shield', dr: 6 },
  iron_helmet: { name: '铁盔', ops: 'hdr_iron', cat: 'gear', sell: 130, slot: 'helmet', dr: 2.5 },
  iron_boots: { name: '铁靴', ops: 'foot_iron', cat: 'gear', sell: 120, slot: 'boots', dr: 2 },
  amethyst_sword: { name: '秘银剑', ops: 'wpn_amethyst', cat: 'gear', sell: 280, slot: 'weapon' },
  amethyst_armor: { name: '秘银甲', ops: 'arm_amethyst', cat: 'gear', sell: 380, slot: 'armor', dr: 16 },
  amethyst_shield: { name: '秘银盾', ops: 'shd_amethyst', cat: 'gear', sell: 260, slot: 'shield', dr: 10 },
  amethyst_helmet: { name: '秘银头盔', ops: 'hdr_amethyst', cat: 'gear', sell: 300, slot: 'helmet', dr: 3.5 },
  amethyst_boots: { name: '秘银战靴', ops: 'foot_amethyst', cat: 'gear', sell: 280, slot: 'boots', dr: 3 },
  bronze_jade: { name: '青铜护符', ops: 'acc_bronze', cat: 'gear', sell: 60, slot: 'accessory', dr: 2 },
  iron_jade: { name: '精铁护符', ops: 'acc_iron', cat: 'gear', sell: 150, slot: 'accessory', dr: 4 },
  amethyst_jade: { name: '秘银护符', ops: 'acc_amethyst', cat: 'gear', sell: 320, slot: 'accessory', dr: 6 },
  ex_breaker_spear: { name: '破盾长枪', ops: 'ext_wpn_break', cat: 'gear', sell: 420, slot: 'weapon', gz: 'ex', gk: 'shieldBreak' },
  ex_twin_blades: { name: '双生利刃', ops: 'ext_wpn_twin', cat: 'gear', sell: 440, slot: 'weapon', gz: 'ex', gk: 'doubleStrike' },
  ex_void_charm: { name: '寻宝护符', ops: 'ext_acc_loot', cat: 'gear', sell: 430, slot: 'accessory', gz: 'ex', gk: 'loot' },
  ex_chaos_sword: { name: '混沌魔剑', ops: 'ext_wpn_chaos', cat: 'gear', sell: 520, slot: 'weapon', gz: 'ex', gk: 'atk' }
  ,
  bronze_bow: { name: '青铜猎弓', ops: 'wpn_bronze_bow', cat: 'gear', sell: 120, slot: 'weapon', gz: 'normal', gk: 'atk', element: 'wood', cc: 'ranged' },
  iron_bow: { name: '精铁长弓', ops: 'wpn_iron_bow', cat: 'gear', sell: 280, slot: 'weapon', gz: 'normal', gk: 'atk', element: 'metal', cc: 'ranged' },
  amethyst_bow: { name: '秘银神弓', ops: 'wpn_amethyst_bow', cat: 'gear', sell: 620, slot: 'weapon', gz: 'magna', gk: 'atk', element: 'water', cc: 'ranged' },
  thunder_talisman: { name: '学徒法杖', ops: 'wpn_thunder_talisman', cat: 'gear', sell: 260, slot: 'weapon', gz: 'normal', gk: 'atk', element: 'metal', cc: 'magic' },
  amethyst_talisman: { name: '星界法杖', ops: 'wpn_amethyst_talisman', cat: 'gear', sell: 640, slot: 'weapon', gz: 'magna', gk: 'atk', element: 'fire', cc: 'magic' }
}

export let RECIPES = {
  mining: [
    { id: 'copper_ore', name: '铜矿', ops: 'io_bronze', lv: 1, ms: 2500, out: 'copper_ore', inputs: {} },
    { id: 'iron_ore', name: '铁矿', ops: 'io_iron', lv: 10, ms: 3500, out: 'iron_ore', inputs: {} },
    { id: 'amethyst_ore', name: '秘银矿', ops: 'io_amethyst', lv: 25, ms: 4500, out: 'amethyst_ore', inputs: {} },
    { id: 'star_core', name: '星铁矿', ops: 'io_star', lv: 40, ms: 6000, out: 'star_core', inputs: {} }
  ],
  smithing: [
    { id: 'bronze_ingot', name: '青铜锭', ops: 'bld_bronze_ing', lv: 1, ms: 2000, out: 'bronze_ingot', inputs: { copper_ore: 2 } },
    { id: 'iron_ingot', name: '铁锭', ops: 'bld_iron_ing', lv: 10, ms: 2800, out: 'iron_ingot', inputs: { iron_ore: 2, copper_ore: 1 } },
    { id: 'amethyst_ingot', name: '秘银锭', ops: 'bld_amethyst_ing', lv: 25, ms: 3800, out: 'amethyst_ingot', inputs: { amethyst_ore: 2, iron_ore: 1 } },
    { id: 'bronze_sword', name: '青铜剑', ops: 'bld_bronze_wpn', lv: 2, ms: 3000, out: 'bronze_sword', inputs: { bronze_ingot: 2 } },
    { id: 'bronze_armor', name: '青铜甲', ops: 'bld_bronze_arm', lv: 4, ms: 3500, out: 'bronze_armor', inputs: { bronze_ingot: 3 } },
    { id: 'bronze_shield', name: '青铜盾', ops: 'bld_bronze_shd', lv: 3, ms: 3000, out: 'bronze_shield', inputs: { bronze_ingot: 2 } },
    { id: 'bronze_helmet', name: '青铜头盔', ops: 'bld_bronze_hdr', lv: 5, ms: 3200, out: 'bronze_helmet', inputs: { bronze_ingot: 2 } },
    { id: 'bronze_boots', name: '青铜战靴', ops: 'bld_bronze_foot', lv: 6, ms: 3200, out: 'bronze_boots', inputs: { bronze_ingot: 2 } },
    { id: 'iron_sword', name: '精铁剑', ops: 'bld_iron_wpn', lv: 12, ms: 3600, out: 'iron_sword', inputs: { iron_ingot: 2 } },
    { id: 'iron_armor', name: '铁板甲', ops: 'bld_iron_arm', lv: 15, ms: 4200, out: 'iron_armor', inputs: { iron_ingot: 3 } },
    { id: 'iron_shield', name: '铁塔盾', ops: 'bld_iron_shd', lv: 14, ms: 3600, out: 'iron_shield', inputs: { iron_ingot: 2 } },
    { id: 'iron_helmet', name: '铁盔', ops: 'bld_iron_hdr', lv: 16, ms: 4200, out: 'iron_helmet', inputs: { iron_ingot: 2 } },
    { id: 'iron_boots', name: '铁靴', ops: 'bld_iron_foot', lv: 17, ms: 4200, out: 'iron_boots', inputs: { iron_ingot: 2 } },
    { id: 'amethyst_sword', name: '秘银剑', ops: 'bld_amethyst_wpn', lv: 26, ms: 4500, out: 'amethyst_sword', inputs: { amethyst_ingot: 2 } },
    { id: 'amethyst_armor', name: '秘银甲', ops: 'bld_amethyst_arm', lv: 30, ms: 5200, out: 'amethyst_armor', inputs: { amethyst_ingot: 3 } },
    { id: 'amethyst_shield', name: '秘银盾', ops: 'bld_amethyst_shd', lv: 28, ms: 4500, out: 'amethyst_shield', inputs: { amethyst_ingot: 2 } },
    { id: 'amethyst_helmet', name: '秘银头盔', ops: 'bld_amethyst_hdr', lv: 31, ms: 5200, out: 'amethyst_helmet', inputs: { amethyst_ingot: 2 } },
    { id: 'amethyst_boots', name: '秘银战靴', ops: 'bld_amethyst_foot', lv: 32, ms: 5200, out: 'amethyst_boots', inputs: { amethyst_ingot: 2 } }
    ,
    { id: 'bronze_bow', name: '青铜猎弓', ops: 'bld_bronze_bow', lv: 7, ms: 3200, out: 'bronze_bow', inputs: { bronze_ingot: 1, pine_wood: 2 } },
    { id: 'iron_bow', name: '精铁长弓', ops: 'bld_iron_bow', lv: 18, ms: 4200, out: 'iron_bow', inputs: { iron_ingot: 2, iron_birch: 2 } },
    { id: 'amethyst_bow', name: '秘银神弓', ops: 'bld_amethyst_bow', lv: 34, ms: 5400, out: 'amethyst_bow', inputs: { amethyst_ingot: 2, purple_sandal: 2 } }
  ],
  alchemy: [
    { id: 'spirit_fruit_cake', name: '浆果派', ops: 'alc_ration_t1', lv: 1, ms: 2000, out: 'spirit_fruit_cake', inputs: { crimson_berry: 1 } },
    { id: 'fasting_cake', name: '麦香面包', ops: 'alc_ration_t2', lv: 8, ms: 2500, out: 'fasting_cake', inputs: { gold_rice: 1 } },
    { id: 'rejuvenate_pill', name: '急救药水', ops: 'alc_rejuv', lv: 12, ms: 3000, out: 'rejuvenate_pill', inputs: { rejuv_herb: 1, crimson_berry: 1 } },
    { id: 'turtle_guard_pill', name: '铁壁药水', ops: 'alc_guard', lv: 18, ms: 3500, out: 'turtle_guard_pill', inputs: { turtle_melon: 1, iron_ore: 1 } },
    { id: 'fish_soup', name: '烤鳟鱼', ops: 'alc_fish_t1', lv: 3, ms: 2200, out: 'fish_soup', inputs: { blue_scale_fish: 1 } },
    { id: 'silver_fish_slice', name: '煎鳕鱼', ops: 'alc_fish_t2', lv: 13, ms: 2800, out: 'silver_fish_slice', inputs: { silver_carp: 1 } },
    { id: 'dragon_carp_feast', name: '秘制鱼排', ops: 'alc_fish_t3', lv: 27, ms: 3200, out: 'dragon_carp_feast', inputs: { dragon_carp: 1 } },
    { id: 'kun_feast', name: '深海鱼宴', ops: 'alc_fish_t4', lv: 41, ms: 4200, out: 'kun_feast', inputs: { kun_scale: 1 } }
    ,
    { id: 'thunder_talisman', name: '学徒法杖', ops: 'alc_thunder_talisman', lv: 16, ms: 3400, out: 'thunder_talisman', inputs: { rejuv_herb: 2, pine_wood: 1, spirit_gem: 1 } },
    { id: 'amethyst_talisman', name: '星界法杖', ops: 'alc_amethyst_talisman', lv: 32, ms: 4400, out: 'amethyst_talisman', inputs: { rejuv_herb: 3, purple_sandal: 1, amethyst_shard: 2 } }
  ],
  woodcutting: [
    { id: 'pine_wood', name: '橡木', ops: 'fs_pine', lv: 1, ms: 2800, out: 'pine_wood', inputs: {} },
    { id: 'iron_birch', name: '铁杉木', ops: 'fs_birch', lv: 12, ms: 3600, out: 'iron_birch', inputs: {} },
    { id: 'purple_sandal', name: '秘银木', ops: 'fs_sandal', lv: 26, ms: 4700, out: 'purple_sandal', inputs: {} },
    { id: 'fusang_divine', name: '世界树枝', ops: 'fs_fusang', lv: 42, ms: 6200, out: 'fusang_divine', inputs: {} }
  ],
  fishing: [
    { id: 'blue_scale_fish', name: '鳟鱼', ops: 'net_blue', lv: 1, ms: 3000, out: 'blue_scale_fish', inputs: {} },
    { id: 'silver_carp', name: '银鳕鱼', ops: 'net_silver', lv: 10, ms: 3800, out: 'silver_carp', inputs: {} },
    { id: 'dragon_carp', name: '黄金鲤', ops: 'net_dragon', lv: 24, ms: 5000, out: 'dragon_carp', inputs: {} },
    { id: 'kun_scale', name: '深海龙鱼', ops: 'net_kun', lv: 38, ms: 6500, out: 'kun_scale', inputs: {} }
  ]
}

export let POOL_CAPS = {
  mining: 4 * 500_000,
  smithing: 21 * 500_000,
  alchemy: 10 * 500_000,
  farming: 4 * 500_000,
  woodcutting: 4 * 500_000,
  fishing: 4 * 500_000
}

export let CROPS = [
  { id: 'crimson_berry', name: '浆果', ops: 'cron_berry', seedId: 'seed_crimson_berry', price: 5, target: 16 },
  { id: 'gold_rice', name: '黄金小麦', ops: 'cron_rice', seedId: 'seed_gold_rice', price: 12, target: 28 },
  { id: 'rejuv_herb', name: '治疗草药', ops: 'cron_herb', seedId: 'seed_rejuv_herb', price: 22, target: 36 },
  { id: 'turtle_melon', name: '铁皮南瓜', ops: 'cron_melon', seedId: 'seed_turtle_melon', price: 40, target: 52 }
]

export let AREAS = [
  { id: 'forest', name: '哥布林森林', ops: 'suite_forest', range: 'Lv 1-10', isDungeon: false },
  { id: 'mine_ruins', name: '熔岩矿洞', ops: 'suite_mine', range: 'Lv 12-25', isDungeon: false },
  { id: 'blood_realm', name: '血色地牢', ops: 'suite_abyss', range: '5层地牢', isDungeon: true }
]

export let M3_AREAS = [
  { id: 'sky_furnace', name: '烈焰要塞', ops: 'suite_furnace', range: 'Lv 42-58 · 火元素', isDungeon: true, element: 'fire', tribulation: false },
  { id: 'frost_abyss', name: '霜渊神殿', ops: 'suite_frost', range: 'Lv 48-64 · 水元素', isDungeon: true, element: 'water', tribulation: false },
  { id: 'astral_domain', name: '星界圣殿', ops: 'suite_astral', range: 'Lv 55-72 · 钢元素', isDungeon: true, element: 'metal', tribulation: false },
  { id: 'tribulation', name: '大秘境（词缀层）', ops: 'suite_chaos', range: '无限层 · 词缀', isDungeon: true, element: null, tribulation: true }
]

export let GUARDIANS = []
export let GUARDIAN_MAX_TIER = 4
export let GUARDIAN_UPGRADE_CROPS = [3, 5, 8]
export let GUARDIAN_IDS = ['flame_qilin', 'xuanwu_tortoise', 'azure_phoenix', 'abyss_dragon']
export let KIN_ROLES = {
  idle: { zh: '待命', ops: 'idle' },
  station_farm: { zh: '派驻农场', ops: 'station_cron' },
  station_smithing: { zh: '派驻锻造', ops: 'station_build' },
  station_alchemy: { zh: '派驻炼金', ops: 'station_compile' },
  assist: { zh: '副手光环', ops: 'assist' },
  disciple: { zh: '出战队友', ops: 'worker_pod' }
}
export let KIN_ROLE_LIST = ['idle', 'station_farm', 'station_smithing', 'station_alchemy', 'assist', 'disciple']
export let KIN_PATHS = {
  atk: { zh: '攻击', ops: 'atk' },
  shield: { zh: '护盾', ops: 'shield' },
  heal: { zh: '治疗', ops: 'heal' },
  break: { zh: '破盾', ops: 'break' }
}
export let KIN_RECRUIT_COST = 150
export let KIN_MAX_RECRUITS = 3
export let KIN_MAX_DISCIPLES = 3
export let MAX_KIN_MEMBERS = 60
export let STATION_CAPS = [1, 2, 3, 4, 5]
export let ELEMENTS = {
  metal: { zh: '钢', ops: 'metal', beats: 'wood' },
  wood: { zh: '森', ops: 'wood', beats: 'earth' },
  earth: { zh: '岩', ops: 'earth', beats: 'water' },
  water: { zh: '水', ops: 'water', beats: 'fire' },
  fire: { zh: '火', ops: 'fire', beats: 'metal' }
}
export let COMBAT_CLASSES = {
  melee: { zh: '近战', ops: 'melee', beats: 'ranged' },
  ranged: { zh: '远程', ops: 'ranged', beats: 'magic' },
  magic: { zh: '魔法', ops: 'magic', beats: 'melee' }
}
export let TRIBULATION_AFFIXES = [
  { id: 'enemy_regen', nameZh: '怪物回血', nameOps: 'mob_regen', descZh: '怪物每秒回复 1.5% 生命', descOps: 'mob regenerates 1.5% hp/s' },
  { id: 'no_potion', nameZh: '禁药水', nameOps: 'no_buf', descZh: '本层无法使用药水', descOps: 'buffers disabled' },
  { id: 'haste_20', nameZh: '怪物攻速+20%', nameOps: 'mob_haste', descZh: '怪物攻击速度 +20%', descOps: 'mob attack speed +20%' },
  { id: 'thick_shield', nameZh: '强化护盾', nameOps: 'thick_shield', descZh: '护盾效果强化', descOps: 'shield_up reinforced' }
]
export let CHEST_TIERS = {
  blue: { tier: 'blue', labelZh: '青铜箱', labelOps: 'tier_c' },
  purple: { tier: 'purple', labelZh: '秘银箱', labelOps: 'tier_b' },
  gold: { tier: 'gold', labelZh: '黄金箱', labelOps: 'tier_a' }
}
export let GOLD_PITY_THRESHOLD = 20
export let BURST = { max: 100, hitGain: 10, chainWindowMs: 2000, chainWaitMs: 3000 }

export let QUALITIES = {
  common: { label: '普通', ops: 't0' },
  spirit: { label: '精良', ops: 't1' },
  treasure: { label: '稀有', ops: 't2' },
  immortal: { label: '史诗', ops: 't3' }
}

export let FORGE_QUALITY_COSTS = {
  bronze: {},
  iron: {},
  amethyst: {}
}

export let FORGE_TEMPER_COSTS = {
  bronze: [],
  iron: [],
  amethyst: []
}

export let BOSS_READINESS = {}

export let AUX_VARIANTS = [
  { itemId: 'spirit_gem', kind: 'dr', itemName: '原石宝石', itemOps: 'aux_gem', skillZh: '防护', skillOps: 'dr' },
  { itemId: 'iron_ore', kind: 'atk', itemName: '铁矿', itemOps: 'raw_iron', skillZh: '攻击', skillOps: 'atk' },
  { itemId: 'amethyst_shard', kind: 'atk', itemName: '秘银碎片', itemOps: 'aux_shard', skillZh: '攻击', skillOps: 'atk' },
  { itemId: 'rejuv_herb', kind: 'regen', itemName: '治疗草药', itemOps: 'res_herb', skillZh: '恢复', skillOps: 'regen' },
  { itemId: 'crimson_berry', kind: 'haste', itemName: '浆果', itemOps: 'res_berry', skillZh: '急速', skillOps: 'haste' }
]

export let GRID_ZONES = {
  normal: { id: 'normal', name: '常规', opsName: 'base_mul', tagZh: '常', tagOps: 'base' },
  magna: { id: 'magna', name: '秘纹', opsName: 'boost_mul', tagZh: '秘', tagOps: 'boost' },
  ex: { id: 'ex', name: '遗物', opsName: 'ext_mul', tagZh: '遗', tagOps: 'ext' }
}

export let GRID_SKILLS = {
  normal_atk: { name: '攻击', ops: 'base_atk', zone: 'normal', kind: 'atk' },
  normal_dr: { name: '防护', ops: 'base_dr', zone: 'normal', kind: 'dr' },
  normal_crit: { name: '暴击', ops: 'base_crit', zone: 'normal', kind: 'crit' },
  normal_regen: { name: '恢复', ops: 'base_regen', zone: 'normal', kind: 'regen' },
  normal_haste: { name: '急速', ops: 'base_haste', zone: 'normal', kind: 'haste' },
  magna_atk: { name: '秘纹·攻击', ops: 'boost_atk', zone: 'magna', kind: 'atk' },
  magna_dr: { name: '秘纹·防护', ops: 'boost_dr', zone: 'magna', kind: 'dr' },
  magna_crit: { name: '秘纹·暴击', ops: 'boost_crit', zone: 'magna', kind: 'crit' },
  magna_regen: { name: '秘纹·恢复', ops: 'boost_regen', zone: 'magna', kind: 'regen' },
  magna_haste: { name: '秘纹·急速', ops: 'boost_haste', zone: 'magna', kind: 'haste' },
  ex_shieldBreak: { name: '遗物·破盾', ops: 'ext_break', zone: 'ex', kind: 'shieldBreak' },
  ex_doubleStrike: { name: '遗物·连击', ops: 'ext_chain', zone: 'ex', kind: 'doubleStrike' },
  ex_loot: { name: '遗物·寻宝', ops: 'ext_loot', zone: 'ex', kind: 'loot' },
  ex_atk: { name: '遗物·攻击', ops: 'ext_atk', zone: 'ex', kind: 'atk' }
}

export let ARMORY_CAPACITY = 300
export let GRID_SKILL_INIT = { common: 1, spirit: 3, treasure: 5, immortal: 7 }
export let GRID_MAX_STAR = 4
export let GRID_MAX_SKILL = 15
export let FARM_PLOT_COUNT = 9
export let FARM_GOLEM_COST = 300

export let TECHNIQUES = [
  { id: 'all_trades_breath', name: '采矿学徒', ops: 'io_pipeline', roleZh: '生产', roleOps: 'io', descZh: '采矿 / 伐木 / 钓鱼速度 +10%', descOps: 'mining / woodcutting / fishing speed +10%' },
  { id: 'forge_heart', name: '锻造大师', ops: 'build_cache', roleZh: '生产', roleOps: 'build', descZh: '锻造速度 +10%，材料保留 +5%', descOps: 'smithing speed +10%, input preserve +5%' },
  { id: 'flame_meridian', name: '炼金心得', ops: 'compile_boost', roleZh: '炼金', roleOps: 'compile', descZh: '炼金速度 +10%，双倍产出 +5%', descOps: 'alchemy speed +10%, double output +5%' },
  { id: 'verdant_soil', name: '农学专家', ops: 'cron_tune', roleZh: '农场', roleOps: 'cron', descZh: '农场生长 +10%，收获产量 +10%', descOps: 'farm growth +10%, harvest yield +10%' },
  { id: 'spirit_gathering', name: '专注冥想', ops: 'focus_router', roleZh: '专注', roleOps: 'focus', descZh: '专注光环效率 +15%', descOps: 'work focus aura efficiency +15%' },
  { id: 'sword_heart', name: '狂战士之怒', ops: 'latency_tune', roleZh: '战斗', roleOps: 'stress', descZh: '战斗攻击 +8%', descOps: 'dungeon attack power +8%' },
  { id: 'turtle_body', name: '铁壁守卫', ops: 'resilience_tune', roleZh: '战斗', roleOps: 'stress', descZh: '最大生命 +5%，伤害减免 +3%', descOps: 'max hp +5%, damage reduction +3%' },
  { id: 'void_nurture', name: '寻宝猎人', ops: 'xp_router', roleZh: '战斗', roleOps: 'stress', descZh: '战斗经验 +10%', descOps: 'dungeon xp +10%' }
]

export let CODEX_SETS = [
  { id: 'bronze_full', name: '青铜套全收集', ops: 'bronze_kit_full', kind: 'gear', requiredIds: ['bronze_sword', 'bronze_armor', 'bronze_shield', 'bronze_helmet', 'bronze_boots'], title: '青铜套装', titleOps: 'bronze_kit', bonusZh: '伤害减免 +2%，攻击 +2%', bonusOps: 'dr +2%, atk +2%' },
  { id: 'iron_full', name: '精铁套全收集', ops: 'iron_kit_full', kind: 'gear', requiredIds: ['iron_sword', 'iron_armor', 'iron_shield', 'iron_helmet', 'iron_boots'], title: '精铁套装', titleOps: 'iron_kit', bonusZh: '攻击 +4%，最大生命 +3%', bonusOps: 'atk +4%, max hp +3%' },
  { id: 'four_crops', name: '四作物全收集', ops: 'cron_all_four', kind: 'crops', requiredIds: ['crimson_berry', 'gold_rice', 'rejuv_herb', 'turtle_melon'], title: '四季农田', titleOps: 'four_crop_cycle', bonusZh: '农场生长 +10%，收获产量 +10%', bonusOps: 'farm growth +10%, harvest yield +10%' },
  { id: 'forest_codex', name: '哥布林森林全图鉴', ops: 'suite_forest_codex', kind: 'monsters', requiredIds: ['slime', 'wolf', 'spider'], title: '森林行者', titleOps: 'forest_runner', bonusZh: '战斗攻击 +3%，战斗经验 +5%', bonusOps: 'dungeon atk +3%, dungeon xp +5%' },
  { id: 'mine_codex', name: '熔岩矿洞全图鉴', ops: 'suite_mine_codex', kind: 'monsters', requiredIds: ['fire_bat', 'stone_golem', 'corpse_puppet'], title: '矿洞探险者', titleOps: 'mine_runner', bonusZh: '伤害减免 +2%，材料保留 +2%', bonusOps: 'dr +2%, input preserve +2%' }
]

export let NURTURE_STAGES = []
export let NURTURE_MAX_STAGE = 5
export let NURTURE_ELEMENT_UNLOCK_STAGE = 2
export let NURTURE_ELEMENTS = ['metal', 'wood', 'water', 'fire', 'earth']
export let ASCENSION_LEVEL_REQ = 75
export let ASCENSION_PATH_LIST = ['sword', 'alchemy', 'craft', 'array']
export let ASCENSION_PATHS = {
  sword: { id: 'sword', nameZh: '战士', nameOps: 'path_combat', descZh: '战斗攻击 +12%、战斗 XP +10%', descOps: 'stress atk +12%, combat xp +10%' },
  alchemy: { id: 'alchemy', nameZh: '炼金师', nameOps: 'path_compile', descZh: '炼金速度 +12%、农场产量 +12%', descOps: 'compile speed +12%, cron yield +12%' },
  craft: { id: 'craft', nameZh: '工匠', nameOps: 'path_build', descZh: '采矿/锻造速度 +12%、材料保留 +5%', descOps: 'io/build speed +12%, preserve +5%' },
  array: { id: 'array', nameZh: '符文师', nameOps: 'path_pipeline', descZh: '常规与秘纹光环各 +15%', descOps: 'base_mul and boost_mul aura +15% each' }
}

export function applyCatalog(remote) {
  if (!remote || typeof remote !== 'object') return
  if (remote.items) ITEMS = remote.items
  if (remote.recipes) RECIPES = remote.recipes
  if (remote.crops) CROPS = remote.crops
  if (remote.areas) AREAS = remote.areas
  if (remote.poolCaps) POOL_CAPS = remote.poolCaps
  if (remote.qualities) QUALITIES = remote.qualities
  if (remote.forgeQualityCosts) FORGE_QUALITY_COSTS = remote.forgeQualityCosts
  if (remote.forgeTemperCosts) FORGE_TEMPER_COSTS = remote.forgeTemperCosts
  if (remote.bossReadiness) BOSS_READINESS = remote.bossReadiness
  if (remote.auxVariants) AUX_VARIANTS = remote.auxVariants
  if (remote.gridSkills) GRID_SKILLS = remote.gridSkills
  if (remote.gridZones) GRID_ZONES = remote.gridZones
  if (typeof remote.armoryCapacity === 'number') ARMORY_CAPACITY = remote.armoryCapacity
  if (remote.gridSkillLevelByQuality) GRID_SKILL_INIT = remote.gridSkillLevelByQuality
  if (typeof remote.gridMaxStar === 'number') GRID_MAX_STAR = remote.gridMaxStar
  if (typeof remote.gridMaxSkillLevel === 'number') GRID_MAX_SKILL = remote.gridMaxSkillLevel
  if (typeof remote.farmPlotCount === 'number') FARM_PLOT_COUNT = remote.farmPlotCount
  if (typeof remote.farmGolemCost === 'number') FARM_GOLEM_COST = remote.farmGolemCost
  if (Array.isArray(remote.techniques)) TECHNIQUES = remote.techniques
  if (Array.isArray(remote.codexSets)) CODEX_SETS = remote.codexSets
  if (Array.isArray(remote.m3Areas)) M3_AREAS = remote.m3Areas
  if (Array.isArray(remote.guardians)) GUARDIANS = remote.guardians
  if (typeof remote.guardianMaxTier === 'number') GUARDIAN_MAX_TIER = remote.guardianMaxTier
  if (Array.isArray(remote.guardianUpgradeCrops)) GUARDIAN_UPGRADE_CROPS = remote.guardianUpgradeCrops
  if (Array.isArray(remote.guardianIds)) GUARDIAN_IDS = remote.guardianIds
  if (remote.kinRoles) KIN_ROLES = remote.kinRoles
  if (Array.isArray(remote.kinRoleList)) KIN_ROLE_LIST = remote.kinRoleList
  if (remote.kinPaths) KIN_PATHS = remote.kinPaths
  if (typeof remote.kinRecruitCost === 'number') KIN_RECRUIT_COST = remote.kinRecruitCost
  if (typeof remote.kinMaxRecruits === 'number') KIN_MAX_RECRUITS = remote.kinMaxRecruits
  if (typeof remote.kinMaxDisciples === 'number') KIN_MAX_DISCIPLES = remote.kinMaxDisciples
  if (typeof remote.maxKinMembers === 'number') MAX_KIN_MEMBERS = remote.maxKinMembers
  if (Array.isArray(remote.stationCaps)) STATION_CAPS = remote.stationCaps
  if (remote.elements) ELEMENTS = remote.elements
  if (remote.combatClasses) COMBAT_CLASSES = remote.combatClasses
  if (Array.isArray(remote.tribulationAffixes)) TRIBULATION_AFFIXES = remote.tribulationAffixes
  if (remote.chestTiers) CHEST_TIERS = remote.chestTiers
  if (typeof remote.goldPityThreshold === 'number') GOLD_PITY_THRESHOLD = remote.goldPityThreshold
  if (remote.burst) BURST = { ...BURST, ...remote.burst }
  if (Array.isArray(remote.nurtureStages)) NURTURE_STAGES = remote.nurtureStages
  if (typeof remote.nurtureMaxStage === 'number') NURTURE_MAX_STAGE = remote.nurtureMaxStage
  if (typeof remote.nurtureElementUnlockStage === 'number') NURTURE_ELEMENT_UNLOCK_STAGE = remote.nurtureElementUnlockStage
  if (Array.isArray(remote.nurtureElements)) NURTURE_ELEMENTS = remote.nurtureElements
  if (typeof remote.ascensionLevelReq === 'number') ASCENSION_LEVEL_REQ = remote.ascensionLevelReq
  if (Array.isArray(remote.ascensionPathList)) ASCENSION_PATH_LIST = remote.ascensionPathList
  if (remote.ascensionPaths) ASCENSION_PATHS = remote.ascensionPaths
}

export function parseItemKey(itemKey) {
  const idx = String(itemKey).indexOf('__')
  if (idx < 0) return { baseId: itemKey, quality: 'common' }
  const baseId = itemKey.slice(0, idx)
  const suffix = itemKey.slice(idx + 2)
  if (suffix !== 'common' && QUALITIES[suffix]) return { baseId, quality: suffix }
  return { baseId: itemKey, quality: 'common' }
}

export function itemDefOf(itemKey) {
  const { baseId, quality } = parseItemKey(itemKey)
  const def = ITEMS[baseId]
  return def ? { ...def, baseId, quality } : null
}

export function itemLabel(id, ops) {
  const { baseId, quality } = parseItemKey(id)
  const def = ITEMS[baseId]
  if (!def) return id
  const name = ops ? def.ops : def.name
  if (quality === 'common') return name
  const q = QUALITIES[quality]
  if (!q) return name
  return ops ? `${name}[${q.ops}]` : `${name}·${q.label}`
}

export function recipeById(id) {
  for (const list of Object.values(RECIPES)) {
    const found = list.find((r) => r.id === id)
    if (found) return found
  }
  return null
}

export function cropById(id) {
  return CROPS.find((c) => c.id === id) || null
}

export function areaById(id) {
  return AREAS.find((a) => a.id === id) || M3_AREAS.find((a) => a.id === id) || null
}

export function guardianById(id) {
  return GUARDIANS.find((g) => g.id === id) || null
}

export function affixById(id) {
  return TRIBULATION_AFFIXES.find((a) => a.id === id) || null
}

export function chestTierMeta(tier) {
  return CHEST_TIERS[tier] || { labelZh: tier, labelOps: tier }
}

export function gridSkillCapOf(quality, star) {
  const init = GRID_SKILL_INIT[quality] || 1
  const safeStar = Math.max(0, Math.min(GRID_MAX_STAR, Math.floor(star || 0)))
  return Math.min(GRID_MAX_SKILL, Math.max(init, 3 + safeStar * 3))
}

export function gridZoneOf(item) {
  if (!item) return 'normal'
  const def = ITEMS[item.defId]
  if (def && def.gz) return def.gz
  const id = String(item.defId || '')
  if (id.startsWith('ex_')) return 'ex'
  if (id.startsWith('amethyst_') || id.startsWith('star_')) return 'magna'
  return 'normal'
}

export function gridSkillOf(item) {
  if (!item) return GRID_SKILLS.normal_atk
  const def = ITEMS[item.defId] || {}
  let kind = def.gk || 'atk'
  if (item.variantId) {
    const variant = AUX_VARIANTS.find((v) => v.itemId === item.variantId)
    if (variant) kind = variant.kind
  }
  const zone = gridZoneOf(item)
  if (zone === 'ex') {
    return GRID_SKILLS[`ex_${kind}`] || GRID_SKILLS.ex_atk
  }
  return GRID_SKILLS[`${zone}_${kind}`] || GRID_SKILLS.normal_atk
}

export function gridSkillLabel(item, ops) {
  const skill = gridSkillOf(item)
  return ops ? skill.ops : skill.name
}

export function armoryItemLabel(item, ops) {
  if (!item) return ''
  const def = ITEMS[item.defId]
  if (!def) return item.defId
  const name = ops ? def.ops : def.name
  const q = QUALITIES[item.quality]
  if (!q || item.quality === 'common') return name
  return ops ? `${name}[${q.ops}]` : `${name}·${q.label}`
}

export function starLabel(star) {
  const n = Math.max(0, Math.min(GRID_MAX_STAR, Math.floor(star || 0)))
  return n > 0 ? '★'.repeat(n) : ''
}
