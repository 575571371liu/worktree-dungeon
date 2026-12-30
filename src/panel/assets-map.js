// Pixel asset mapping for the Worktree Dungeon panel.
// Pure ESM: no Node / DOM dependency. Every function returns a path relative to
// `src/panel/` (for example `assets/mobs/mob_slime_fire.png`) that points to a real PNG.

const A = 'assets/'

const mob = (n) => `${A}mobs/${n}.png`
const boss = (n) => `${A}bosses/${n}.png`
const ally = (n) => `${A}allies/${n}.png`
const cls = (n) => `${A}classes/${n}.png`
const summon = (n) => `${A}summons/${n}.png`
const gear = (n) => `${A}gear/${n}.png`
const relic = (n) => `${A}relics/${n}.png`
const item = (n) => `${A}items/${n}.png`
const skill = (n) => `${A}skills/${n}.png`
const camp = (n) => `${A}camp/${n}.png`
const badge = (n) => `${A}badges/${n}.png`

// ---------------------------------------------------------------------------
// Raid bosses (32 raids). Low tiers and elemental trials use common monsters,
// T3 uses elites, T4~T6 use the large event bosses and the remaining elites.
// ---------------------------------------------------------------------------
const RAID_SPRITES = {
  // T0
  tutorial: mob('mob_wisp_forest'),
  // T1
  lord: mob('mob_slime_fire'),
  lord_water_t1: mob('mob_slime_water'),
  lord_earth_t1: mob('mob_golem_mini'),
  lord_wind_t1: mob('mob_bat_wind'),
  lord_light_t1: mob('mob_armor_animated'),
  lord_dark_t1: mob('mob_imp_void'),
  // T2
  trial_fire: mob('mob_goblin_raider'),
  trial_water: mob('mob_crab_armored'),
  trial_earth: mob('mob_boar_iron'),
  trial_wind: mob('mob_gargoyle'),
  dragon: boss('event_11_clockwork_dragon'),
  // T3
  lord2_fire: mob('elite_magma_hound'),
  lord2_water: mob('elite_merfolk_guard'),
  lord2_earth: mob('elite_stone_lion'),
  lord_advanced: mob('elite_storm_griffin'),
  lord2_light: mob('elite_crystal_scorpion'),
  lord2_dark: mob('elite_shadow_wraith'),
  // T4
  ancient_fire: boss('event_07_inferno_cerberus'),
  ancient_water: boss('event_01_glacial_bear'),
  ancient: boss('event_03_world_tree'),
  ancient_wind: boss('event_04_tempest_tengu'),
  ancient_light: boss('event_08_astral_unicorn'),
  ancient_dark: boss('event_09_ghost_captain'),
  // T5
  awakened_sovereign: boss('event_12_winter_queen'),
  ultimate: boss('event_10_pumpkin_reaper'),
  chaos_calamity: boss('event_06_abyssal_kraken'),
  apex_dragon: boss('event_02_rose_wyvern'),
  // T6
  genesis: boss('event_05_pharaoh_sphinx'),
  trial_tower_guardian: mob('elite_obsidian_minotaur'),
  endless: mob('elite_necromancer'),
  abyss_mimic: mob('elite_tomb_mummy')
}

const BOSS_ELEMENT_FALLBACK = {
  fire: mob('mob_slime_fire'),
  water: mob('mob_slime_water'),
  earth: mob('mob_golem_mini'),
  wind: mob('mob_bat_wind'),
  light: mob('mob_armor_animated'),
  dark: mob('mob_imp_void')
}

export function getBossSprite(raidId, element) {
  return RAID_SPRITES[raidId] || BOSS_ELEMENT_FALLBACK[element] || mob('mob_golem_mini')
}

// ---------------------------------------------------------------------------
// Sub parts of multi-target bosses.
// ---------------------------------------------------------------------------
const SUBPART_SPRITES = {
  earth_core_bit: mob('mob_golem_mini'),
  dragon_crystal_core: relic('relic_star_core'),
  solar_wing_l: relic('relic_sun_compass'),
  solar_wing_r: relic('relic_dragon_claw'),
  radiant_wing_l: relic('relic_justice_scales'),
  radiant_wing_r: relic('relic_phoenix_feather'),
  sov_wing_heal: relic('relic_holy_grail'),
  sov_wing_atk: relic('relic_thunder_charm'),
  ult_wing_shield: relic('relic_void_cube'),
  ult_eye_atk: relic('relic_cracked_mirror'),
  gen_halo: relic('relic_royal_crown'),
  gen_wings: relic('relic_world_seed')
}

const SUBPART_ROLE_FALLBACK = {
  shield: mob('mob_armor_animated'),
  heal: relic('relic_phoenix_feather'),
  atk: relic('relic_dragon_claw')
}

export function getSubPartSprite(subPartId, role) {
  return SUBPART_SPRITES[subPartId] || SUBPART_ROLE_FALLBACK[role] || SUBPART_ROLE_FALLBACK.atk
}

// ---------------------------------------------------------------------------
// Hero classes (12, one to one) and allies (36).
// ---------------------------------------------------------------------------
const CLASS_SPRITES = {
  novice: ally('yr_04_blossom_blade'),
  apprentice_mage: ally('yr_10_pumpkin_witch'),
  scout: ally('yr_09_maple_ranger'),
  paladin: ally('yr_01_frost_knight'),
  shadow: cls('eclipse_assassin'),
  sage: cls('celestial_bard'),
  berserker: cls('dragon_knight'),
  ranger: ally('yr_06_summer_corsair'),
  warlock: cls('abyss_walker'),
  grand_crusader: cls('valkyrie_lord'),
  blade_sovereign: cls('runesmith'),
  arch_chronomancer: ally('yr_11_clockwork_knight')
}

export function getClassSprite(classId) {
  return CLASS_SPRITES[classId] || cls('dragon_knight')
}

const ALLY_SPRITES = {
  // fire
  aria: ally('yr_02_rose_duelist'),
  gwen: ally('yr_10_pumpkin_witch'),
  kain: cls('dragon_knight'),
  valeria: ally('yr_07_solar_gladiator'),
  ignis_bard: cls('celestial_bard'),
  // water
  celia: ally('yr_12_snow_saintess'),
  marcus: ally('yr_01_frost_knight'),
  lyra: ally('yr_06_summer_corsair'),
  seraphina: cls('valkyrie_lord'),
  corvus: cls('abyss_walker'),
  // earth
  borin: ally('yr_11_clockwork_knight'),
  tessa: ally('yr_03_verdant_druid'),
  garrick: cls('runesmith'),
  aurelia: ally('yr_05_gold_alchemist'),
  magnus: cls('dragon_knight'),
  // wind
  darin: ally('yr_09_maple_ranger'),
  pip: ally('yr_04_blossom_blade'),
  sylvi: ally('yr_03_verdant_druid'),
  zephyr_knight: cls('valkyrie_lord'),
  freya: ally('yr_06_summer_corsair'),
  // light
  hugo: ally('yr_07_solar_gladiator'),
  claire: ally('yr_12_snow_saintess'),
  cedric: ally('yr_01_frost_knight'),
  elena: cls('valkyrie_lord'),
  solomon: ally('yr_08_astral_stargazer'),
  // dark
  finn: cls('eclipse_assassin'),
  vex: ally('yr_02_rose_duelist'),
  mordred: cls('abyss_walker'),
  lilith: ally('yr_10_pumpkin_witch'),
  noctis: cls('eclipse_assassin'),
  // legendary
  leg_fire: cls('dragon_knight'),
  leg_water: ally('yr_12_snow_saintess'),
  leg_earth: cls('runesmith'),
  leg_wind: ally('yr_09_maple_ranger'),
  leg_light: cls('celestial_bard'),
  leg_dark: cls('abyss_walker')
}

const ALLY_ELEMENT_FALLBACK = {
  fire: ally('yr_07_solar_gladiator'),
  water: ally('yr_01_frost_knight'),
  earth: ally('yr_03_verdant_druid'),
  wind: ally('yr_09_maple_ranger'),
  light: ally('yr_12_snow_saintess'),
  dark: ally('yr_10_pumpkin_witch')
}

export function getAllySprite(allyId, element) {
  return ALLY_SPRITES[allyId] || ALLY_ELEMENT_FALLBACK[element] || ally('yr_01_frost_knight')
}

// ---------------------------------------------------------------------------
// Summons (14): zodiac set plus a few large bosses with a close theme.
// ---------------------------------------------------------------------------
const SUMMON_SPRITES = {
  lord_fire: summon('zodiac_leo'),
  lord_water: summon('zodiac_cancer'),
  lord_earth: summon('zodiac_taurus'),
  lord_wind: summon('zodiac_gemini'),
  lord_light: summon('zodiac_virgo'),
  lord_dark: summon('zodiac_scorpio'),
  common: summon('zodiac_libra'),
  advantage: summon('zodiac_sagittarius'),
  sub_phoenix: summon('zodiac_aries'),
  sub_leviathan: summon('zodiac_pisces'),
  sub_titan: summon('zodiac_capricorn'),
  sub_griffin: summon('zodiac_aquarius'),
  sub_archangel: boss('event_08_astral_unicorn'),
  sub_abyss_lord: boss('event_06_abyssal_kraken')
}

const SUMMON_ELEMENT_FALLBACK = {
  fire: summon('zodiac_leo'),
  water: summon('zodiac_cancer'),
  earth: summon('zodiac_taurus'),
  wind: summon('zodiac_gemini'),
  light: summon('zodiac_virgo'),
  dark: summon('zodiac_scorpio')
}

export function getSummonSprite(summonId, element) {
  return SUMMON_SPRITES[summonId] || SUMMON_ELEMENT_FALLBACK[element] || summon('zodiac_libra')
}

// ---------------------------------------------------------------------------
// Weapons (73). There is no dedicated weapon art, so the gear pieces stand in:
// the series picks the material tier, the weapon kind picks the piece.
// ---------------------------------------------------------------------------
const KIND_PIECE = {
  sword: 'shield',
  axe: 'helm',
  spear: 'armor',
  bow: 'boots',
  staff: 'amulet',
  fist: 'ring'
}

const SERIES_TIER = {
  lord1: 'iron',
  type_boost: 'iron',
  dragonkin: 'ancient',
  ancient_dragon: 'ancient',
  lord2: 'lord',
  lord3: 'lord',
  ultimate: 'ultimate'
}

const RARITY_TIER = { r: 'iron', sr: 'ancient', ssr: 'lord' }

// Series that map onto relic art, keyed by weapon kind.
const SERIES_RELIC = {
  seraphic: {
    sword: 'relic_justice_scales',
    staff: 'relic_holy_grail',
    bow: 'relic_thunder_charm',
    axe: 'relic_dragon_claw',
    spear: 'relic_astrolabe',
    fist: 'relic_dragon_heart'
  },
  mastery_relic: {
    sword: 'relic_royal_crown',
    staff: 'relic_philosopher_stone',
    bow: 'relic_elven_harp',
    axe: 'relic_dwarf_key',
    spear: 'relic_sun_compass',
    fist: 'relic_fate_die'
  },
  relic: {
    sword: 'relic_moon_watch',
    staff: 'relic_chained_grimoire',
    bow: 'relic_sea_conch',
    axe: 'relic_world_seed',
    spear: 'relic_frost_heart',
    fist: 'relic_void_cube'
  }
}

export function getWeaponSprite(weaponId, series, kind, rarity) {
  const relicSet = SERIES_RELIC[series]
  if (relicSet) return relic(relicSet[kind] || 'relic_star_core')
  const piece = KIND_PIECE[kind] || 'shield'
  const tier = SERIES_TIER[series] || RARITY_TIER[rarity] || 'iron'
  void weaponId
  return gear(`${piece}_${tier}`)
}

// ---------------------------------------------------------------------------
// Skills: pick by the most meaningful effect, then fall back to the color.
// ---------------------------------------------------------------------------
const SKILL_COLOR_FALLBACK = {
  red: skill('skill_slash'),
  blue: skill('skill_arcane_missiles'),
  green: skill('skill_heal_ray'),
  yellow: skill('skill_berserk')
}

export function getSkillSprite(sk) {
  const effects = Array.isArray(sk?.effects) ? sk.effects : []
  const kinds = new Set(effects.map((e) => e?.kind))
  const has = (...ks) => ks.some((k) => kinds.has(k))
  if (has('revive')) return skill('skill_revive')
  if (has('heal')) return skill('skill_heal_ray')
  if (has('cleanse', 'dispel')) return skill('skill_reflect_prism')
  if (has('taunt', 'endure', 'invincible')) return skill('skill_taunt_fortress')
  if (has('shield', 'elemShield')) return skill('skill_holy_dome')
  if (has('delay', 'extend')) return skill('skill_time_stop')
  if (has('charge')) return skill('skill_berserk')
  if (has('evade')) return skill('skill_shadow_dash')
  const hits = effects.filter((e) => e?.kind === 'damage')
  if (hits.length >= 3) return skill('skill_whirlwind')
  if (hits.length === 2) return skill('skill_fire_tornado')
  if (has('defenseDown')) return skill('skill_void_rift')
  if (has('attackDown')) return skill('skill_poison_cloud')
  if (hits.length === 1) {
    const amount = Number(hits[0].amount) || 0
    if (amount >= 2.5) return skill('skill_meteor')
    if (amount >= 1.8) return skill('skill_arcane_missiles')
    return skill('skill_slash')
  }
  return SKILL_COLOR_FALLBACK[sk?.color] || skill('skill_slash')
}

// ---------------------------------------------------------------------------
// Consumables, farm, rank badges and camp icons.
// ---------------------------------------------------------------------------
const CONSUMABLE_SPRITES = {
  green: item('elixir_holy_water'),
  blue: item('elixir_invis_vial'),
  tonic: item('elixir_berserk_brew'),
  chest: relic('relic_dwarf_key'),
  gold: relic('relic_philosopher_stone'),
  stardust: relic('relic_star_core')
}

export function getConsumableSprite(kind) {
  return CONSUMABLE_SPRITES[kind] || item('elixir_holy_water')
}

const CROP_SPRITES = {
  green_herb: camp('farm_berry_bush'),
  blue_herb: camp('farm_moon_flower'),
  awake_flower: camp('farm_crystal_tree')
}

const CROP_DURATION_MS = {
  green_herb: 600000,
  blue_herb: 1200000,
  awake_flower: 1800000
}

// plot: { cropId, progressMs, durationMs? } or { cropId, progress (0..1) }.
export function getFarmPlotSprite(plot) {
  const cropId = plot?.cropId
  const mature = CROP_SPRITES[cropId]
  if (!mature) return camp('farm_soil_empty')
  let ratio = Number(plot.progress)
  if (!Number.isFinite(ratio)) {
    const total = Number(plot.durationMs) || CROP_DURATION_MS[cropId] || 1
    ratio = (Number(plot.progressMs) || 0) / total
  }
  return ratio >= 0.5 ? mature : camp('farm_sprout')
}

const RANK_BADGES = [
  'rank_bronze',
  'rank_silver',
  'rank_gold',
  'rank_platinum',
  'rank_diamond',
  'rank_master',
  'rank_mythic'
]

export function getRankBadgeSprite(unlockedStage) {
  const idx = Math.max(0, Math.min(RANK_BADGES.length - 1, Math.floor(Number(unlockedStage) || 0)))
  return badge(RANK_BADGES[idx])
}

const CAMP_ICONS = {
  forge: camp('camp_forge'),
  vault: camp('camp_vault'),
  gacha: camp('camp_altar'),
  farm: camp('farm_scarecrow'),
  codex: badge('ach_full_codex'),
  alchemy: camp('camp_alchemy_lab'),
  tavern: camp('camp_tavern'),
  guild: camp('camp_guild_hall')
}

export function getCampIconSprite(area) {
  return CAMP_ICONS[area] || camp('camp_guild_hall')
}
