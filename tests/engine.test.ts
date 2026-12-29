import { assert, describe, test } from 'orca/testing'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ArmoryState, PlayerState } from '../src/protocol'
import { calcHitChance, enterCombatArea, openChest, RESPAWN_MS, spawnEnemy, tickCombat, WAVE_TIMEOUT_MS } from '../src/engine/combat'
import {
  addGearToArmory,
  ARMORY_CAPACITY,
  autoBuildGrid,
  createInitialArmoryState,
  equipBestGear,
  equipSlotGear,
  findTemperFodder,
  getQualityUpgradeCost,
  getTemperMaterialCost,
  reforgeGearVariant,
  salvageArmoryGear,
  setCoreWeapon,
  setGridSlot,
  switchPreset,
  temperGear,
  temperGearWithMaterials,
  upgradeGearSkill,
  upgradeGearQuality
} from '../src/engine/armory'
import {
  advanceFarmGrowth,
  computeFarmAdjacency,
  FARM_ADJACENCY_MIN_GROWTH_MUL,
  harvestAllPlots,
  plantPlot,
  replantAllPlots,
  tickFarmNatural
} from '../src/engine/farm'
import {
  applySoftCap,
  createEmptyGridSummary,
  evaluateGrid,
  getInitialSkillLevel,
  getSkillLevelCap,
  GRID_DR_CAP,
  GRID_HASTE_CAP
} from '../src/engine/grid'
import {
  composeAtkMultiplier,
  computeDaoHeartBonus,
  computeSpiritPowerBonus,
  computeStats,
  DAO_HEART_BONUS_CAP,
  getMasteryBonuses,
  getPassiveBonuses,
  MODIFIER_STAGE_ORDER,
  SPIRIT_POWER_BONUS_CAP
} from '../src/engine/modifiers'
import { spendMasteryPoolXp } from '../src/engine/mastery'
import { applyOfflineProgress, MAX_OFFLINE_MS } from '../src/engine/offline'
import {
  applyGameAction,
  createInitialCombatState,
  createInitialHistoryState,
  createInitialPlayerState,
  stepGameTick
} from '../src/engine/reducer'
import { registerCodexEntry } from '../src/engine/codex'
import { createSeededRng, DEFAULT_RNG_SEED, nextRandom } from '../src/engine/rng'
import { getOrInitRockState, tickSkillLoop } from '../src/engine/skill-loop'
import {
  accrueSpiritPower,
  applyToolHookAura,
  archiveWorktreeRecord,
  awardDaoHeart,
  awardFocusChest,
  computeAuraSpeedBonus
} from '../src/engine/work-aura'
import {
  createInitialGuardians,
  getGuardianAuras,
  setMainGuardian,
  unlockGuardian,
  upgradeGuardian
} from '../src/engine/guardians'
import {
  computeKinAuraStrength,
  getActiveDisciples,
  getKinBonuses,
  getStationCapByCombatLevel,
  KIN_PATH_META,
  KIN_ROLE_META,
  KIN_RECRUIT_COST,
  MAX_KIN_RECRUITS,
  recruitKin,
  setKinRole
} from '../src/engine/kin'
import {
  BURST_MAX,
  CHAIN_WINDOW_MS,
  CHAIN_WAIT_MS,
  computeDiscipleBurstEffect,
  computePlayerBurstEffect,
  getChainBonus,
  registerBurstRelease
} from '../src/engine/burst'
import {
  ASCENSION_LEVEL_REQ,
  ASCENSION_PATH_LIST,
  ASCENSION_PATHS,
  ascendPlayer,
  getAscensionPathBonuses,
  IMMORTAL_BONE_CAP,
  immortalBoneXpBonus
} from '../src/engine/ascension'
import {
  advanceNurture,
  getCoreNurtureEffects,
  setNurtureElement
} from '../src/engine/nurture'
import { MAX_NURTURE_STAGE, NURTURE_STAGES } from '../src/content/nurture'
import {
  AREA_BY_ID,
  BOSS_MECHANIC_HINTS,
  COMBAT_CLASS_META,
  ELEMENT_ADVANTAGE_MUL,
  ELEMENT_DISADVANTAGE_MUL,
  ELEMENT_META,
  M3_AREAS,
  MONSTERS,
  TRIBULATION_AFFIXES,
  getCombatClassHitMultiplier,
  getCombatClassMultiplier,
  getElementMultiplier,
  getTribulationAffixes,
  getTribulationMonsterDef,
  getTribulationRewards,
  rollCombatQualityTier
} from '../src/content/combat'
import {
  CHEST_TIER_META,
  GOLD_PITY_THRESHOLD,
  rollChestTier
} from '../src/content/items'
import {
  GUARDIANS,
  GUARDIAN_IDS,
  MAX_GUARDIAN_TIER as ENGINE_GUARDIAN_MAX_TIER
} from '../src/content/guardians'
import { fmt, fmtTime, levelFromXp, xpForLevel, XP_TABLE } from '../src/engine/xp'
import {
  getGearDropDisplayName,
  getGearMetalTier,
  getItemDef,
  getItemDisplayName,
  getQualityProbabilities,
  getSalvageOutput,
  makeItemVariant,
  QUALITY_ORDER,
  rollQualityTier
} from '../src/content/items'
import {
  getMasteryPoolCap,
  MASTERY_POOL_MILESTONES,
  MINING_RECIPES,
  SMITHING_RECIPES,
  ALCHEMY_RECIPES,
  WOODCUTTING_RECIPES,
  FISHING_RECIPES
} from '../src/content/skills'
import { CROPS, FARM_GOLEM_COST, FARM_PLOT_COUNT } from '../src/content/crops'
import {
  GRID_KIND_LABELS,
  GRID_SKILLS,
  GRID_ZONES,
  getGearZone,
  getGridSkillForGear
} from '../src/content/grid'
import { CODEX_SETS } from '../src/content/codex'
import { getTechniqueSlotCount, TECHNIQUES } from '../src/content/techniques'

describe('xp table', () => {
  test('matches Melvor/RuneScape curve landmarks', () => {
    assert.equal(XP_TABLE[1], 0)
    assert.equal(XP_TABLE[2], 83)
    assert.ok(XP_TABLE[99] > 13_000_000 && XP_TABLE[99] < 13_100_000)
    assert.equal(levelFromXp(0), 1)
    assert.equal(levelFromXp(82), 1)
    assert.equal(levelFromXp(83), 2)
    assert.equal(levelFromXp(XP_TABLE[40]), 40)
    assert.equal(levelFromXp(99_999_999), 99)
    assert.equal(fmt(12500), '12.5k')
    assert.equal(fmtTime(65000), '1m 5s')
  })
})

describe('Stage 3 M2b woodcutting, fishing & mastery pool allocation', () => {
  test('woodcutting and fishing loops, seed drops, alchemy processing, selling and offline settlement', () => {
    const player = createInitialPlayerState(0)
    player.skills.woodcutting.xp = XP_TABLE[42]
    player.action = { kind: 'skill', skill: 'woodcutting', recipeId: 'fusang_divine', progressMs: 0 }
    const res = tickSkillLoop(player, 6200, 0, () => 0)
    assert.equal(res.completions, 1)
    assert.equal(player.inventory.fusang_divine, 1)
    assert.equal(player.inventory.seed_turtle_melon, 1)
    assert.equal(player.skills.woodcutting.xp, XP_TABLE[42] + 140)
    assert.ok(player.skills.woodcutting.poolXp > 0)
    assert.ok((player.mastery.fusang_divine ?? 0) > 0)

    const fisher = createInitialPlayerState(0)
    fisher.action = { kind: 'skill', skill: 'fishing', recipeId: 'blue_scale_fish', progressMs: 0 }
    const report = applyOfflineProgress(fisher, 60_000)
    assert.ok(report !== null)
    assert.equal(report.skillId, 'fishing')
    assert.ok(report.runs > 0)
    assert.equal(fisher.inventory.blue_scale_fish, report.itemsGained.blue_scale_fish)
    assert.ok((fisher.inventory.blue_scale_fish ?? 0) > 0)

    // Spirit fish can be processed into rations in alchemy or sold for credits directly.
    fisher.skills.alchemy.xp = XP_TABLE[3]
    fisher.inventory.blue_scale_fish = 1
    fisher.action = { kind: 'skill', skill: 'alchemy', recipeId: 'fish_soup', progressMs: 0 }
    const cook = tickSkillLoop(fisher, 2200, 0, () => 0.99)
    assert.equal(cook.completions, 1)
    assert.equal(fisher.inventory.fish_soup, 1)
    assert.equal(fisher.inventory.blue_scale_fish ?? 0, 0)

    const seller = createInitialPlayerState(0)
    seller.inventory.blue_scale_fish = 2
    const before = seller.spiritStones
    const sold = applyGameAction(
      seller,
      createInitialCombatState(),
      { type: 'shop.sellItem', itemId: 'blue_scale_fish', qty: 2 },
      0,
      1000
    )
    assert.equal(sold.ok, true)
    assert.equal(seller.spiritStones, before + 12)
  })

  test('mastery pool allocation: +1 level, explicit xp, cross-skill reject, insufficient pool, Lv99 cap', () => {
    const player = createInitialPlayerState(0)
    player.skills.mining.poolXp = 1000
    const first = spendMasteryPoolXp(player, 'mining', 'copper_ore', { levels: 1 })
    assert.equal(first.ok, true)
    assert.equal(first.spent, XP_TABLE[2])
    assert.equal(player.mastery.copper_ore, XP_TABLE[2])
    assert.equal(levelFromXp(player.mastery.copper_ore), 2)
    assert.equal(player.skills.mining.poolXp, 1000 - XP_TABLE[2])

    const explicit = spendMasteryPoolXp(player, 'mining', 'iron_ore', { xp: 100 })
    assert.equal(explicit.ok, true)
    assert.equal(player.mastery.iron_ore, 100)
    assert.equal(player.skills.mining.poolXp, 1000 - XP_TABLE[2] - 100)

    const poolBefore = player.skills.mining.poolXp
    const masteryBefore = player.mastery.copper_ore
    const crossSkill = applyGameAction(
      player,
      createInitialCombatState(),
      { type: 'mastery.spendPool', skill: 'smithing', targetId: 'copper_ore', levels: 1 },
      0,
      1000
    )
    assert.equal(crossSkill.ok, false)
    assert.equal(player.skills.mining.poolXp, poolBefore)
    assert.equal(player.mastery.copper_ore, masteryBefore)

    player.skills.mining.poolXp = 10
    const insufficient = applyGameAction(
      player,
      createInitialCombatState(),
      { type: 'mastery.spendPool', skill: 'mining', targetId: 'copper_ore', xp: 100 },
      0,
      1000
    )
    assert.equal(insufficient.ok, false)
    assert.equal(player.skills.mining.poolXp, 10)
    assert.equal(player.mastery.copper_ore, masteryBefore)

    const capped = createInitialPlayerState(0)
    capped.mastery.bronze_ingot = XP_TABLE[98]
    capped.skills.smithing.poolXp = 2_000_000
    const toCap = spendMasteryPoolXp(capped, 'smithing', 'bronze_ingot', { levels: 5 })
    assert.equal(toCap.ok, true)
    assert.equal(capped.mastery.bronze_ingot, XP_TABLE[99])
    assert.equal(levelFromXp(capped.mastery.bronze_ingot), 99)
    assert.ok(capped.skills.smithing.poolXp > 0)
    const atCap = spendMasteryPoolXp(capped, 'smithing', 'bronze_ingot', { levels: 1 })
    assert.equal(atCap.ok, false)
    assert.equal(capped.mastery.bronze_ingot, XP_TABLE[99])
  })
})

describe('Stage 3 M2b 3x3 farm adjacency, never-wither floor & golem', () => {
  test('cyclic harmony grants yield, opposite crops slow growth with floor and never wither', () => {
    assert.equal(FARM_PLOT_COUNT, 9)
    assert.equal(FARM_ADJACENCY_MIN_GROWTH_MUL, 0.5)

    const harmonious = createInitialPlayerState(0)
    harmonious.inventory.seed_crimson_berry = 20
    harmonious.inventory.seed_gold_rice = 20
    assert.equal(plantPlot(harmonious, 4, 'crimson_berry'), true)
    for (const idx of [1, 3, 5, 7]) assert.equal(plantPlot(harmonious, idx, 'gold_rice'), true)
    const hAdj = computeFarmAdjacency(harmonious.farm)
    assert.equal(hAdj[4].harmoniousNeighbors, 4)
    assert.equal(hAdj[4].yieldBonus, 0.4)
    assert.equal(hAdj[4].yieldMultiplier, 1.4)
    assert.equal(hAdj[4].growthSpeedMul, 1)

    const conflicted = createInitialPlayerState(0)
    conflicted.inventory.seed_crimson_berry = 20
    conflicted.inventory.seed_rejuv_herb = 20
    assert.equal(plantPlot(conflicted, 4, 'crimson_berry'), true)
    for (const idx of [1, 3, 5, 7]) assert.equal(plantPlot(conflicted, idx, 'rejuv_herb'), true)
    const cAdj = computeFarmAdjacency(conflicted.farm)
    assert.equal(cAdj[4].conflictingNeighbors, 4)
    assert.equal(cAdj[4].growthSpeedMul, 0.6)
    assert.ok(cAdj[4].growthSpeedMul >= FARM_ADJACENCY_MIN_GROWTH_MUL)

    // Two harmonious neighbors: 3 base yield * 1.2 = 3.6 -> rounded to 4.
    const harvest = createInitialPlayerState(0)
    harvest.inventory.seed_crimson_berry = 2
    harvest.inventory.seed_gold_rice = 2
    assert.equal(plantPlot(harvest, 4, 'crimson_berry'), true)
    assert.equal(plantPlot(harvest, 1, 'gold_rice'), true)
    assert.equal(plantPlot(harvest, 3, 'gold_rice'), true)
    harvest.farm[4].progress = harvest.farm[4].target
    harvest.farm[4].ready = true
    const result = harvestAllPlots(harvest, () => 0.99)
    assert.equal(result.count, 1)
    assert.equal(harvest.inventory.crimson_berry, 4)

    // One conflicting neighbor halves? No: -10% speed, never below 0.5x and never withers.
    const growth = createInitialPlayerState(0)
    growth.inventory.seed_crimson_berry = 2
    growth.inventory.seed_rejuv_herb = 2
    assert.equal(plantPlot(growth, 4, 'crimson_berry'), true)
    assert.equal(plantPlot(growth, 1, 'rejuv_herb'), true)
    tickFarmNatural(growth, 60_000)
    assert.ok(Math.abs(growth.farm[4].progress - 1.8) < 1e-6)
    assert.ok(Math.abs(growth.farm[1].progress - 1.8) < 1e-6)
    advanceFarmGrowth(growth, 10_000)
    assert.equal(growth.farm[4].ready, true)
    assert.equal(growth.farm[4].progress, growth.farm[4].target)
  })

  test('golem unlock 300 credits, toggle, auto-harvest/replant and safe no-seed empty state', () => {
    const poor = createInitialPlayerState(0)
    const poorUnlock = applyGameAction(poor, createInitialCombatState(), { type: 'farm.unlockGolem' }, 0, 1000)
    assert.equal(poorUnlock.ok, false)
    assert.equal(poor.farmGolemUnlocked, false)

    const player = createInitialPlayerState(0)
    player.spiritStones = 1000
    player.inventory.seed_crimson_berry = 2
    const unlock = applyGameAction(player, createInitialCombatState(), { type: 'farm.unlockGolem' }, 0, 1000)
    assert.equal(unlock.ok, true)
    assert.equal(player.spiritStones, 1000 - FARM_GOLEM_COST)
    assert.equal(player.farmGolemUnlocked, true)
    assert.equal(player.farmGolemEnabled, true)

    assert.equal(plantPlot(player, 0, 'crimson_berry'), true)
    player.farm[0].progress = player.farm[0].target
    player.farm[0].ready = true
    const off = applyGameAction(player, createInitialCombatState(), { type: 'farm.toggleGolem' }, 0, 1100)
    assert.equal(off.ok, true)
    assert.equal(player.farmGolemEnabled, false)
    stepGameTick(player, createInitialCombatState(), 1000, 0, { value: 0 }, 2000, () => 0.99)
    assert.equal(player.farm[0].ready, true)
    assert.equal(player.inventory.crimson_berry ?? 0, 0)

    const on = applyGameAction(player, createInitialCombatState(), { type: 'farm.toggleGolem' }, 0, 1200)
    assert.equal(on.ok, true)
    assert.equal(player.farmGolemEnabled, true)
    stepGameTick(player, createInitialCombatState(), 1000, 0, { value: 0 }, 3000, () => 0.99)
    assert.ok((player.inventory.crimson_berry ?? 0) >= 3)
    assert.equal(player.farm[0].cropId, 'crimson_berry')
    assert.equal(player.farm[0].ready, false)

    // No matching seed -> harvest succeeds, plot is safely left empty.
    delete player.inventory.seed_crimson_berry
    player.farm[0].progress = player.farm[0].target
    player.farm[0].ready = true
    const before = player.inventory.crimson_berry ?? 0
    stepGameTick(player, createInitialCombatState(), 1000, 0, { value: 0 }, 4000, () => 0.99)
    assert.ok((player.inventory.crimson_berry ?? 0) > before)
    assert.equal(player.farm[0].cropId, null)
    assert.equal(player.farm[0].lastCropId, 'crimson_berry')
  })
})

describe('Stage 3 M2b 6-slot gear, techniques, codex sets & work spirit split', () => {
  test('helmet/boots extend loadout speed and DR with 75% cap', () => {
    const player = createInitialPlayerState(0)
    assert.equal(player.equipment.helmet, null)
    assert.equal(player.equipment.boots, null)
    assert.equal(
      SMITHING_RECIPES.filter(
        (r) => r.id.endsWith('_helmet') || r.id.endsWith('_boots')
      ).length,
      6
    )

    const base = computeStats(createInitialPlayerState(0), 'attack', 0)
    const geared = createInitialPlayerState(0)
    geared.equipment.helmet = 'amethyst_helmet'
    geared.equipment.boots = 'amethyst_boots'
    const withGear = computeStats(geared, 'attack', 0)
    assert.ok(withGear.attackIntervalMs < base.attackIntervalMs)
    assert.ok(withGear.dr > base.dr)

    geared.equipment.weapon = 'amethyst_sword'
    geared.equipment.armor = 'amethyst_armor'
    geared.equipment.shield = 'amethyst_shield'
    geared.equipment.accessory = 'amethyst_jade'
    const fullSet = computeStats(geared, 'attack', 0)
    assert.ok(fullSet.dr > 0.26)
    assert.ok(fullSet.dr <= 0.75)
  })

  test('realm technique slots 0/1/2/3/4, free switching, no duplicates and modifier effects', () => {
    assert.equal(TECHNIQUES.length, 8)
    assert.equal(getTechniqueSlotCount(14), 0)
    assert.equal(getTechniqueSlotCount(15), 1)
    assert.equal(getTechniqueSlotCount(30), 2)
    assert.equal(getTechniqueSlotCount(50), 3)
    assert.equal(getTechniqueSlotCount(75), 4)

    const low = createInitialPlayerState(0)
    const rejected = applyGameAction(
      low,
      createInitialCombatState(),
      { type: 'technique.equip', techniqueId: 'sword_heart' },
      0,
      1000
    )
    assert.equal(rejected.ok, false)

    const player = createInitialPlayerState(0)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = XP_TABLE[15]
    }
    const combat = createInitialCombatState()
    const before = computeStats(player, 'attack', 0)
    assert.ok(before.combatLevel >= 15 && before.combatLevel < 30)
    const stonesBefore = player.spiritStones

    const equip = applyGameAction(
      player,
      combat,
      { type: 'technique.equip', techniqueId: 'sword_heart' },
      0,
      1000
    )
    assert.equal(equip.ok, true)
    assert.deepEqual(player.techniques, ['sword_heart'])
    const after = computeStats(player, 'attack', 0)
    assert.ok(after.combatAtkMul >= 0.08)
    assert.ok(after.maxHit > before.maxHit)

    const duplicate = applyGameAction(
      player,
      combat,
      { type: 'technique.equip', techniqueId: 'sword_heart' },
      0,
      1000
    )
    assert.equal(duplicate.ok, false)
    const full = applyGameAction(
      player,
      combat,
      { type: 'technique.equip', techniqueId: 'all_trades_breath' },
      0,
      1000
    )
    assert.equal(full.ok, false)

    const unequip = applyGameAction(
      player,
      combat,
      { type: 'technique.unequip', techniqueId: 'sword_heart' },
      0,
      1100
    )
    assert.equal(unequip.ok, true)
    assert.equal(player.techniques.length, 0)
    const switchTo = applyGameAction(
      player,
      combat,
      { type: 'technique.equip', techniqueId: 'all_trades_breath' },
      0,
      1200
    )
    assert.equal(switchTo.ok, true)
    assert.ok(computeStats(player, 'attack', 0).woodcuttingSpeedMul > before.woodcuttingSpeedMul)
    assert.equal(player.spiritStones, stonesBefore)

    const high = createInitialPlayerState(0)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      high.combatSkills[key].xp = XP_TABLE[75]
    }
    assert.equal(computeStats(high, 'attack', 0).techniqueSlots, 4)
    for (const id of TECHNIQUES.slice(0, 4).map((t) => t.id)) {
      const r = applyGameAction(
        high,
        createInitialCombatState(),
        { type: 'technique.equip', techniqueId: id },
        0,
        2000
      )
      assert.equal(r.ok, true)
    }
    assert.equal(high.techniques.length, 4)
    const fifth = applyGameAction(
      high,
      createInitialCombatState(),
      { type: 'technique.equip', techniqueId: TECHNIQUES[4].id },
      0,
      2000
    )
    assert.equal(fifth.ok, false)
  })

  test('codex auto-registers gear/crops/monsters once and codex sets feed modifiers', () => {
    const player = createInitialPlayerState(0)
    const armory = createInitialArmoryState()
    for (const defId of CODEX_SETS.find((s) => s.id === 'bronze_full')!.requiredIds) {
      addGearToArmory(armory, player, { defId, quality: 'common' })
    }
    assert.equal(player.codex.gear.length, 5)
    addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'common' })
    assert.equal(player.codex.gear.length, 5)
    const bronzeStats = computeStats(player, 'attack', 0, armory)
    assert.ok(bronzeStats.dr >= 0.02)
    assert.ok(bronzeStats.combatAtkMul >= 0.02)
    assert.ok(bronzeStats.codexTitles.some((t) => t.zh === '青铜套装'))

    const farmer = createInitialPlayerState(0)
    for (const crop of CROPS) farmer.inventory[crop.seedItemId] = 1
    CROPS.forEach((crop, idx) => assert.equal(plantPlot(farmer, idx, crop.id), true))
    farmer.farm.forEach((plot) => {
      plot.progress = plot.target
      plot.ready = true
    })
    harvestAllPlots(farmer, () => 0.99)
    assert.equal(farmer.codex.crops.length, 4)
    assert.ok(getPassiveBonuses(farmer).farmGrowthBonus >= 0.1)
    assert.ok(getPassiveBonuses(farmer).farmYieldBonus >= 0.1)

    const hunter = createInitialPlayerState(0)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      hunter.combatSkills[key].xp = XP_TABLE[99]
    }
    const combat = createInitialCombatState()
    combat.currentHp = 990
    enterCombatArea(hunter, combat, 'forest', false, () => 0)
    combat.enemy!.hp = 1
    tickCombat(hunter, combat, 2500, 0, 5000, () => 0)
    assert.ok(hunter.codex.monsters.includes('slime'))
    registerCodexEntry(hunter, 'monsters', 'wolf')
    registerCodexEntry(hunter, 'monsters', 'spider')
    assert.ok(getPassiveBonuses(hunter).combatAtkMul >= 0.03)
    registerCodexEntry(hunter, 'monsters', 'fire_bat')
    registerCodexEntry(hunter, 'monsters', 'stone_golem')
    registerCodexEntry(hunter, 'monsters', 'corpse_puppet')
    assert.ok(getPassiveBonuses(hunter).drBonus >= 0.02)
  })

  test('dao heart and spirit power accumulate, only buff, and diminish to 12% caps', () => {
    assert.equal(computeDaoHeartBonus(0), 0)
    assert.equal(computeSpiritPowerBonus(0), 0)
    assert.ok(computeDaoHeartBonus(5) > 0)
    assert.ok(computeDaoHeartBonus(20) > computeDaoHeartBonus(5))
    assert.equal(computeDaoHeartBonus(100_000), DAO_HEART_BONUS_CAP)
    assert.equal(computeSpiritPowerBonus(100_000), SPIRIT_POWER_BONUS_CAP)
    assert.equal(DAO_HEART_BONUS_CAP, 0.12)
    assert.equal(SPIRIT_POWER_BONUS_CAP, 0.12)

    const player = createInitialPlayerState(0)
    assert.equal(awardDaoHeart(player), true)
    assert.equal(player.daoHeart, 1)
    assert.equal(accrueSpiritPower(player, 60_000), 1)
    assert.equal(player.spiritPower, 1)

    const base = createInitialPlayerState(0)
    const boosted = createInitialPlayerState(0)
    boosted.daoHeart = 100_000
    boosted.spiritPower = 100_000
    const baseStats = computeStats(base, 'attack', 0)
    const boostedStats = computeStats(boosted, 'attack', 0)
    assert.equal(boostedStats.daoHeartBonus, DAO_HEART_BONUS_CAP)
    assert.equal(boostedStats.spiritPowerBonus, SPIRIT_POWER_BONUS_CAP)
    assert.ok(boostedStats.maxHit > baseStats.maxHit)
    assert.ok(boostedStats.woodcuttingSpeedMul > baseStats.woodcuttingSpeedMul)
    assert.ok(boostedStats.farmYieldBonus > baseStats.farmYieldBonus)
  })

  test('M2b opsDisguise content and actions leak zero cultivation characters', () => {
    const cjk = /[\u4e00-\u9fff]/
    for (const recipe of [...WOODCUTTING_RECIPES, ...FISHING_RECIPES]) {
      assert.equal(cjk.test(recipe.opsName), false, `CJK in recipe opsName: ${recipe.opsName}`)
    }
    for (const itemId of [
      'pine_wood',
      'iron_birch',
      'purple_sandal',
      'fusang_divine',
      'blue_scale_fish',
      'silver_carp',
      'dragon_carp',
      'kun_scale',
      'fish_soup',
      'silver_fish_slice',
      'dragon_carp_feast',
      'kun_feast',
      'bronze_helmet',
      'bronze_boots',
      'iron_helmet',
      'iron_boots',
      'amethyst_helmet',
      'amethyst_boots'
    ]) {
      assert.equal(cjk.test(getItemDisplayName(itemId, true)), false, `CJK in item ops: ${itemId}`)
    }
    for (const tech of TECHNIQUES) {
      assert.equal(cjk.test(tech.opsName), false)
      assert.equal(cjk.test(tech.roleOps), false)
      assert.equal(cjk.test(tech.descOps), false)
    }
    for (const set of CODEX_SETS) {
      assert.equal(cjk.test(set.opsName), false)
      assert.equal(cjk.test(set.titleOps), false)
      assert.equal(cjk.test(set.bonusOps), false)
    }
    for (const milestones of Object.values(MASTERY_POOL_MILESTONES)) {
      for (const milestone of milestones) assert.equal(cjk.test(milestone.opsLabel), false)
    }

    const player = createInitialPlayerState(0)
    player.settings.opsDisguise = true
    player.spiritStones = 1000
    player.skills.mining.poolXp = 1000
    player.inventory.seed_crimson_berry = 1
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = XP_TABLE[15]
    }
    const combat = createInitialCombatState()
    const actions = [
      { type: 'farm.unlockGolem' },
      { type: 'farm.toggleGolem' },
      { type: 'farm.toggleGolem' },
      { type: 'mastery.spendPool', skill: 'mining', targetId: 'copper_ore', levels: 1 },
      { type: 'technique.equip', techniqueId: 'sword_heart' },
      { type: 'technique.unequip', techniqueId: 'sword_heart' },
      { type: 'action.startSkill', skill: 'woodcutting', recipeId: 'pine_wood' },
      { type: 'action.stop' }
    ]
    for (const action of actions) {
      const res = applyGameAction(player, combat, action as never, 0, 2000, () => 0.5)
      assert.equal(cjk.test(res.message ?? ''), false, `CJK leaked in M2b toast: ${res.message}`)
      for (const log of res.logs) {
        assert.equal(cjk.test(log.opsText), false, `CJK leaked in M2b log: ${log.opsText}`)
      }
    }

    assert.equal(plantPlot(player, 0, 'crimson_berry'), true)
    player.farm[0].progress = player.farm[0].target
    player.farm[0].ready = true
    const tick = stepGameTick(player, combat, 1000, 0, { value: 0 }, 3000, () => 0.99)
    for (const log of tick.logs) {
      assert.equal(cjk.test(log.opsText), false, `CJK leaked in golem log: ${log.opsText}`)
    }
  })
})

function addTestArmoryItem(
  armory: ReturnType<typeof createInitialArmoryState>,
  defId: string,
  opts: { quality?: 'common' | 'spirit' | 'treasure' | 'immortal'; star?: number; skillLv?: number; variantId?: string | null } = {}
) {
  const item = {
    uid: `test_${armory.items.length + 1}_${defId}`,
    defId,
    quality: opts.quality ?? 'common',
    star: opts.star ?? 0,
    skillLv: opts.skillLv ?? 1,
    skillXp: 0,
    variantId: opts.variantId ?? null
  }
  armory.items.push(item)
  return item
}

function placeInGrid(armory: ReturnType<typeof createInitialArmoryState>, items: ReturnType<typeof addTestArmoryItem>[]) {
  armory.presets[armory.activePresetIndex].gridUids = Array.from({ length: 9 }, (_, i) => items[i]?.uid ?? null)
}

describe('Stage 2 M2a armory grid, tempering, aux variants & capacity', () => {
  test('three-zone formula: additive same-zone, multiplicative zones, soft cap, DR/haste caps, stage order', () => {
    assert.deepEqual([...MODIFIER_STAGE_ORDER], ['base', 'normal', 'magna', 'ex', 'element', 'focus'])
    assert.equal(applySoftCap(1.5), 1.5)
    assert.equal(applySoftCap(3), 2.25)
    assert.ok(
      Math.abs(
        composeAtkMultiplier({ base: 1, normal: 1.2, magna: 1.1, ex: 1.05, element: 1, focus: 1 }) - 1.386
      ) < 1e-9
    )

    // Same-zone additive
    const additiveArmory = createInitialArmoryState()
    const a1 = addTestArmoryItem(additiveArmory, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 })
    const a2 = addTestArmoryItem(additiveArmory, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 })
    placeInGrid(additiveArmory, [a1, a2])
    const added = evaluateGrid(additiveArmory)
    const expectedNormal = 1 + 2 * 10 * GRID_SKILLS.normal_atk.perLevel
    assert.ok(Math.abs(added.normalAtkMul - expectedNormal) < 1e-9)

    // Balanced three zones beats single-zone stacking
    const balanced = createInitialArmoryState()
    placeInGrid(balanced, [
      addTestArmoryItem(balanced, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 }),
      addTestArmoryItem(balanced, 'amethyst_sword', { quality: 'immortal', star: 4, skillLv: 10 }),
      addTestArmoryItem(balanced, 'ex_chaos_sword', { quality: 'immortal', star: 4, skillLv: 10 })
    ])
    const bSummary = evaluateGrid(balanced)
    const single = createInitialArmoryState()
    placeInGrid(single, [
      addTestArmoryItem(single, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 }),
      addTestArmoryItem(single, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 }),
      addTestArmoryItem(single, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 10 })
    ])
    const sSummary = evaluateGrid(single)
    assert.ok(bSummary.totalAtkMul > sSummary.totalAtkMul)
    assert.ok(
      Math.abs(bSummary.totalAtkMul - bSummary.normalAtkMul * bSummary.magnaAtkMul * bSummary.exAtkMul) < 1e-9
    )

    // Normal and magna single-zone soft cap halves gains beyond +150%
    const cappedNormal = createInitialArmoryState()
    placeInGrid(
      cappedNormal,
      Array.from({ length: 9 }, () =>
        addTestArmoryItem(cappedNormal, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 15 })
      )
    )
    const rawNormal = 9 * 15 * GRID_SKILLS.normal_atk.perLevel * 2 // normalAura = 100%
    const nSummary = evaluateGrid(cappedNormal, { normalAura: 1 })
    assert.ok(Math.abs(nSummary.normalAtkMul - (1 + applySoftCap(rawNormal))) < 1e-9)
    assert.ok(nSummary.normalAtkMul < 1 + rawNormal)

    const cappedMagna = createInitialArmoryState()
    placeInGrid(
      cappedMagna,
      Array.from({ length: 9 }, () =>
        addTestArmoryItem(cappedMagna, 'amethyst_sword', { quality: 'immortal', star: 4, skillLv: 15 })
      )
    )
    const rawMagna = 9 * 15 * GRID_SKILLS.magna_atk.perLevel * 2
    const mSummary = evaluateGrid(cappedMagna, { magnaAura: 1 })
    assert.ok(Math.abs(mSummary.magnaAtkMul - (1 + applySoftCap(rawMagna))) < 1e-9)
    assert.ok(mSummary.magnaAtkMul < 1 + rawMagna)

    // Grid DR strictly capped at +15%
    const drArmory = createInitialArmoryState()
    placeInGrid(
      drArmory,
      Array.from({ length: 4 }, () =>
        addTestArmoryItem(drArmory, 'bronze_armor', { quality: 'immortal', star: 4, skillLv: 15 })
      )
    )
    const drSummary = evaluateGrid(drArmory)
    assert.equal(drSummary.gridDr, GRID_DR_CAP)
    assert.equal(drSummary.gridDr, 0.15)

    // Grid haste strictly capped at +30% and never speeds combat attack interval
    const hasteArmory = createInitialArmoryState()
    placeInGrid(
      hasteArmory,
      Array.from({ length: 4 }, () =>
        addTestArmoryItem(hasteArmory, 'bronze_sword', {
          quality: 'immortal',
          star: 4,
          skillLv: 15,
          variantId: 'crimson_berry'
        })
      )
    )
    const hasteSummary = evaluateGrid(hasteArmory)
    assert.equal(hasteSummary.gridHaste, GRID_HASTE_CAP)
    assert.equal(hasteSummary.gridHaste, 0.3)
    const player = createInitialPlayerState(1000)
    const baseStats = computeStats(player, 'attack', 0)
    const gridStats = computeStats(player, 'attack', 0, hasteArmory)
    assert.equal(gridStats.attackIntervalMs, baseStats.attackIntervalMs)
    assert.ok(Math.abs(gridStats.smithingSpeedMul - baseStats.smithingSpeedMul * 1.3) < 1e-9)
    assert.deepEqual(computeStats(player, 'attack', 0).gridSummary, createEmptyGridSummary())
  })

  test('tempering stars, skill level caps, rune/fodder upgrade, equipped protection & salvage', () => {
    assert.equal(getInitialSkillLevel('common'), 1)
    assert.equal(getInitialSkillLevel('spirit'), 3)
    assert.equal(getInitialSkillLevel('treasure'), 5)
    assert.equal(getInitialSkillLevel('immortal'), 7)
    assert.equal(getSkillLevelCap('common', 0), 3)
    assert.equal(getSkillLevelCap('common', 1), 6)
    assert.equal(getSkillLevelCap('common', 4), 15)
    assert.equal(getSkillLevelCap('immortal', 0), 7)
    assert.equal(getSkillLevelCap('immortal', 4), 15)

    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    const target = addGearToArmory(armory, player, { defId: 'iron_sword', quality: 'common' }).item!
    for (let i = 0; i < 4; i++) addGearToArmory(armory, player, { defId: 'iron_sword', quality: 'common' })

    // Core weapon may be tempered, but equipped fodder is rejected
    assert.equal(setCoreWeapon(armory, target.uid).ok, true)
    const fodderEquipped = findTemperFodder(armory, target.uid)!
    assert.equal(setGridSlot(armory, 0, fodderEquipped.uid).ok, true)
    assert.equal(temperGear(armory, target.uid, fodderEquipped.uid).ok, false)
    assert.equal(setGridSlot(armory, 0, null).ok, true)

    while (target.star < 4) {
      const fodder = findTemperFodder(armory, target.uid)!
      assert.ok(fodder)
      const res = temperGear(armory, target.uid, fodder.uid)
      assert.equal(res.ok, true)
    }
    assert.equal(target.star, 4)
    addGearToArmory(armory, player, { defId: 'iron_sword', quality: 'common' })
    const extraFodder = findTemperFodder(armory, target.uid)!
    assert.equal(temperGear(armory, target.uid, extraFodder.uid).ok, false)

    // Rune stone upgrades to cap 15 at 4★
    player.inventory.rune_stone = 500
    let runeResult = upgradeGearSkill(armory, player, target.uid, true)
    assert.equal(runeResult.ok, true)
    assert.equal(target.skillLv, 2)
    while (target.skillLv < 15) {
      const res = upgradeGearSkill(armory, player, target.uid, true)
      if (!res.ok) break
    }
    assert.equal(target.skillLv, 15)
    assert.equal(target.skillXp, 0)
    const runesAtCap = player.inventory.rune_stone ?? 0
    assert.equal(upgradeGearSkill(armory, player, target.uid, true).ok, false)
    assert.equal(player.inventory.rune_stone, runesAtCap)

    // 0★ common item caps at Lv3 and stops consuming rune stones
    const capArmory = createInitialArmoryState()
    const capGear = addGearToArmory(capArmory, player, { defId: 'bronze_sword', quality: 'common' }).item!
    player.inventory.rune_stone = 10
    upgradeGearSkill(capArmory, player, capGear.uid, true) // lv1 -> lv2 (100 xp)
    upgradeGearSkill(capArmory, player, capGear.uid, true) // xp 100
    upgradeGearSkill(capArmory, player, capGear.uid, true) // lv2 -> lv3 (200 xp)
    assert.equal(capGear.skillLv, 3)
    assert.equal(player.inventory.rune_stone, 7)
    assert.equal(upgradeGearSkill(capArmory, player, capGear.uid, true).ok, false)
    assert.equal(player.inventory.rune_stone, 7)

    // Same-class fodder upgrade path
    const fodderArmory = createInitialArmoryState()
    const fodderTarget = addGearToArmory(fodderArmory, player, { defId: 'bronze_sword', quality: 'common' }).item!
    addGearToArmory(fodderArmory, player, { defId: 'bronze_sword', quality: 'common' })
    const fodderUp = upgradeGearSkill(fodderArmory, player, fodderTarget.uid, false)
    assert.equal(fodderUp.ok, true)
    assert.equal(fodderArmory.items.length, 1)

    // Equipped item cannot be salvaged; unequipped salvage yields mats + crystals + rune stones
    assert.equal(salvageArmoryGear(armory, player, target.uid).ok, false)
    const crystalsBefore = player.sourceCrystals
    const ingotsBefore = player.inventory.iron_ingot ?? 0
    const runesBefore = player.inventory.rune_stone ?? 0
    assert.equal(setCoreWeapon(armory, null).ok, true)
    const salvaged = salvageArmoryGear(armory, player, target.uid)
    assert.equal(salvaged.ok, true)
    assert.equal(armory.items.some((it) => it.uid === target.uid), false)
    assert.equal(player.inventory.iron_ingot, ingotsBefore + 1)
    assert.equal(player.sourceCrystals, crystalsBefore + 1)
    assert.equal(player.inventory.rune_stone, runesBefore + 1)

    // Preset uniqueness: core and grid cannot share a uid; grid slots cannot duplicate
    const presetArmory = createInitialArmoryState()
    const w1 = addGearToArmory(presetArmory, player, { defId: 'bronze_sword', quality: 'common' }).item!
    const w2 = addGearToArmory(presetArmory, player, { defId: 'iron_sword', quality: 'common' }).item!
    assert.equal(setCoreWeapon(presetArmory, w1.uid).ok, true)
    assert.equal(setGridSlot(presetArmory, 0, w1.uid).ok, false)
    assert.equal(setGridSlot(presetArmory, 0, w2.uid).ok, true)
    assert.equal(setGridSlot(presetArmory, 1, w2.uid).ok, false)
    assert.equal(switchPreset(presetArmory, 1).ok, true)
    assert.equal(presetArmory.activePresetIndex, 1)
    assert.equal(presetArmory.presets[1].coreWeaponUid, null)
  })

  test('aux material crafting produces the chosen grid variant directly in armory', () => {
    const cases: [string, string][] = [
      ['spirit_gem', 'dr'],
      ['iron_ore', 'atk'],
      ['amethyst_shard', 'atk'],
      ['rejuv_herb', 'regen'],
      ['crimson_berry', 'haste']
    ]
    for (const [aux, expectedKind] of cases) {
      const player = createInitialPlayerState(1000)
      player.skills.smithing.xp = XP_TABLE[10]
      player.inventory.bronze_ingot = 2
      player.inventory[aux] = 1
      const combat = createInitialCombatState()
      const armory = createInitialArmoryState()
      const start = applyGameAction(
        player,
        combat,
        { type: 'action.startSkill', skill: 'smithing', recipeId: 'bronze_sword', auxItemId: aux },
        0,
        1000,
        () => 0.99,
        armory
      )
      assert.equal(start.ok, true)
      const res = tickSkillLoop(player, 3000, 0, () => 0.99, armory)
      assert.equal(res.completions, 1)
      assert.equal(armory.items.length, 1)
      const item = armory.items[0]
      assert.equal(item.defId, 'bronze_sword')
      assert.equal(item.variantId, aux)
      assert.equal(item.skillLv, 1)
      assert.equal(getGridSkillForGear(item.defId, item.variantId).kind, expectedKind)
      assert.equal(player.inventory[aux] ?? 0, 0)
      assert.equal(player.inventory.bronze_sword ?? 0, 0)
    }

    // No aux -> default skill by gear type (weapon -> atk)
    const player = createInitialPlayerState(1000)
    player.skills.smithing.xp = XP_TABLE[10]
    player.inventory.bronze_ingot = 2
    const armory = createInitialArmoryState()
    applyGameAction(
      player,
      createInitialCombatState(),
      { type: 'action.startSkill', skill: 'smithing', recipeId: 'bronze_sword' },
      0,
      1000,
      () => 0.99,
      armory
    )
    tickSkillLoop(player, 3000, 0, () => 0.99, armory)
    assert.equal(armory.items[0].variantId, null)
    assert.equal(getGridSkillForGear(armory.items[0].defId, null).kind, 'atk')

    // Invalid aux rejected
    const badPlayer = createInitialPlayerState(1000)
    badPlayer.inventory.bronze_ingot = 2
    const bad = applyGameAction(
      badPlayer,
      createInitialCombatState(),
      { type: 'action.startSkill', skill: 'smithing', recipeId: 'bronze_sword', auxItemId: 'nope' },
      0,
      1000,
      () => 0.99,
      createInitialArmoryState()
    )
    assert.equal(bad.ok, false)
  })

  test('armory capacity 300 auto-salvages the 301st item into materials, crystals and rune stones', () => {
    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    for (let i = 0; i < ARMORY_CAPACITY; i++) {
      const added = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'common' })
      assert.equal(added.overflowed, false)
    }
    assert.equal(armory.items.length, 300)

    const crystalsBefore = player.sourceCrystals
    const ingotsBefore = player.inventory.bronze_ingot ?? 0
    const sealed = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'common' })
    assert.equal(sealed.overflowed, true)
    assert.equal(sealed.item, null)
    assert.equal(armory.items.length, 300)
    assert.equal(player.inventory.bronze_ingot, ingotsBefore + 1)
    assert.equal(player.sourceCrystals, crystalsBefore + 1)
    assert.equal(player.inventory.rune_stone, 1)
    assert.equal(sealed.logs.length, 1)
    assert.match(sealed.logs[0].text, /自动分解/)
    assert.equal(/[\u4e00-\u9fff]/.test(sealed.logs[0].opsText), false)
    assert.ok(sealed.logs[0].opsText.includes('armory full'))
  })

  test('dungeon chest gear drops enter armory directly instead of inventory', () => {
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()
    combat.pendingChests.push({ id: 'dng_test', kind: 'dungeon', createdAt: 1000 })
    const opened = openChest(player, combat, 'dng_test', () => 0.99, armory)
    assert.ok(opened)
    assert.ok(armory.items.length >= 1)
    assert.ok(armory.items.every((it) => getItemDef(it.defId)?.category === 'gear'))
    assert.equal(
      Object.keys(player.inventory).some((id) => getItemDef(id)?.category === 'gear'),
      false
    )
  })

  test('combat applies exotic shield break, crit, regen and double strike via seeded rng', () => {
    const makeCombat = () => {
      const player = createInitialPlayerState(1000)
      const combat = createInitialCombatState()
      player.action = { kind: 'combat', areaId: 'blood_realm', isDungeon: true }
      combat.areaId = 'blood_realm'
      combat.isDungeon = true
      combat.enemy = spawnEnemy('abyss_boss')!
      combat.enemy.hp = 1000
      combat.enemy.shieldBonusDr = 0.25
      combat.enemy.attackIntervalMs = 999_999
      combat.playerAttackMs = 2400
      combat.currentHp = 100
      return { player, combat }
    }
    const hitDamage = (rng: () => number, armory?: ReturnType<typeof createInitialArmoryState>) => {
      const { player, combat } = makeCombat()
      const res = tickCombat(player, combat, 1000, 0, 5000, rng, armory)
      const hit = res.logs.find((l) => l.opsText.startsWith('hit ') || l.opsText.startsWith('crit '))
      assert.ok(hit)
      return { dmg: Number(hit!.opsText.match(/-(\d+)$/)![1]), logs: res.logs }
    }

    const noBreak = hitDamage(() => 0.1)
    const breakArmory = createInitialArmoryState()
    placeInGrid(breakArmory, [
      addTestArmoryItem(breakArmory, 'ex_breaker_spear', { quality: 'immortal', star: 4, skillLv: 15 })
    ])
    const withBreak = hitDamage(() => 0.1, breakArmory)
    assert.ok(withBreak.dmg > noBreak.dmg)

    const critArmory = createInitialArmoryState()
    placeInGrid(critArmory, [
      addTestArmoryItem(critArmory, 'bronze_shield', { quality: 'immortal', star: 4, skillLv: 15 })
    ])
    const seq = [0.1, 0.5, 0.05]
    let idx = 0
    const critRng = () => seq[Math.min(idx++, seq.length - 1)]
    const critResult = hitDamage(critRng, critArmory)
    assert.ok(critResult.logs.some((l) => l.opsText.startsWith('crit ')))

    const chainArmory = createInitialArmoryState()
    placeInGrid(chainArmory, [
      addTestArmoryItem(chainArmory, 'ex_twin_blades', { quality: 'immortal', star: 4, skillLv: 15 })
    ])
    const cseq = [0.1, 0.5, 0.05, 0.1, 0.5]
    let cidx = 0
    const chainRng = () => cseq[Math.min(cidx++, cseq.length - 1)]
    const chainResult = hitDamage(chainRng, chainArmory)
    assert.ok(chainResult.logs.filter((l) => l.opsText.startsWith('hit ') || l.opsText.startsWith('miss ')).length >= 2)

    const regenArmory = createInitialArmoryState()
    placeInGrid(regenArmory, [
      addTestArmoryItem(regenArmory, 'bronze_jade', { quality: 'immortal', star: 4, skillLv: 15 })
    ])
    const { player: regenPlayer, combat: regenCombat } = makeCombat()
    regenCombat.currentHp = 50
    tickCombat(regenPlayer, regenCombat, 5000, 0, 5000, () => 0.99, regenArmory)
    assert.ok(regenCombat.currentHp > 50)
  })

  test('opsDisguise armory actions, grid definitions and overflow logs leak zero cultivation characters', () => {
    const cjk = /[\u4e00-\u9fff]/
    for (const skill of Object.values(GRID_SKILLS)) {
      assert.equal(cjk.test(skill.opsName), false, `CJK in grid opsName: ${skill.opsName}`)
    }
    for (const zone of Object.values(GRID_ZONES)) {
      assert.equal(cjk.test(zone.opsName), false)
      assert.equal(cjk.test(zone.tagOps), false)
    }
    for (const label of Object.values(GRID_KIND_LABELS)) {
      assert.equal(cjk.test(label.ops), false)
    }
    for (const id of [
      'rune_stone',
      'spirit_gem',
      'iron_ore',
      'amethyst_shard',
      'rejuv_herb',
      'crimson_berry',
      'ex_breaker_spear',
      'ex_twin_blades',
      'ex_void_charm',
      'ex_chaos_sword'
    ]) {
      assert.equal(cjk.test(getItemDisplayName(id, true)), false)
    }

    const player = createInitialPlayerState(1000)
    player.settings.opsDisguise = true
    player.inventory.rune_stone = 5
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()
    const a = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'spirit' }).item!
    const b = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'spirit' }).item!

    const actions = [
      { type: 'armory.setCore', uid: a.uid },
      { type: 'armory.setGridSlot', slotIndex: 0, uid: b.uid },
      { type: 'armory.switchPreset', index: 1 },
      { type: 'armory.switchPreset', index: 0 },
      { type: 'armory.temper', targetUid: a.uid },
      { type: 'armory.setGridSlot', slotIndex: 0, uid: null },
      { type: 'armory.temper', targetUid: a.uid },
      { type: 'armory.upgradeSkill', targetUid: a.uid, useRuneStones: true },
      { type: 'armory.salvage', uid: b.uid },
      { type: 'armory.setCore', uid: null },
      { type: 'armory.salvage', uid: a.uid }
    ]
    for (const action of actions) {
      const res = applyGameAction(player, combat, action as never, 0, 2000, () => 0.5, armory)
      assert.equal(cjk.test(res.message ?? ''), false, `CJK leaked in armory toast: ${res.message}`)
      for (const log of res.logs) {
        assert.equal(cjk.test(log.opsText), false, `CJK leaked in armory log: ${log.opsText}`)
      }
    }
  })
})

describe('skill loop & mastery pool milestones', () => {
  test('mining rock durability, respawn, and 25%/95% pool milestones', () => {
    const player = createInitialPlayerState(1000)
    const poolCap = getMasteryPoolCap('mining')
    // Unlock 95% pool milestone: +1 rock HP, +5% gem chance, +1 extra ore
    player.skills.mining.poolXp = Math.floor(poolCap * 0.96)
    const rock = getOrInitRockState(player, 'copper_ore')
    assert.equal(rock.maxHp, 5 + 1 + 1) // 5 + masteryLv1 + pool(+1)

    player.action = { kind: 'skill', skill: 'mining', recipeId: 'copper_ore', progressMs: 0 }
    // Mine through full durability (7 hits * 2500ms)
    const res = tickSkillLoop(player, 7 * 2500, 0, () => 0.99)
    assert.equal(res.completions, 7)
    // With 95% pool milestone, each mine grants 1 base + 1 extra = 2 ores
    assert.equal(player.inventory.copper_ore, 14)
    assert.equal(player.rocks.copper_ore.hp, 0)
    assert.equal(player.rocks.copper_ore.respawnMs, 3000)

    // Waiting during respawn yields 0 completions
    const duringRespawn = tickSkillLoop(player, 2000, 0, () => 0.99)
    assert.equal(duringRespawn.completions, 0)
    assert.equal(player.rocks.copper_ore.respawnMs, 1000)

    // Finishing respawn restores full HP
    tickSkillLoop(player, 1000, 0, () => 0.99)
    assert.equal(player.rocks.copper_ore.respawnMs, 0)
    assert.equal(player.rocks.copper_ore.hp, player.rocks.copper_ore.maxHp)
  })

  test('crafting trims inputs and stops cleanly at idle when depleted', () => {
    const player = createInitialPlayerState(1000)
    player.inventory.copper_ore = 4 // enough for 2 bronze ingots
    player.action = { kind: 'skill', skill: 'smithing', recipeId: 'bronze_ingot', progressMs: 0 }
    const res = tickSkillLoop(player, 10_000, 0, () => 0.99)
    assert.equal(res.completions, 2)
    assert.equal(res.stopped, true)
    assert.equal(res.reason, 'out_of_inputs')
    assert.equal(player.action.kind, 'idle')
    assert.equal(player.inventory.copper_ore ?? 0, 0)
    assert.equal(player.inventory.bronze_ingot, 2)
  })

  test('smithing mastery pool milestones boost preserve/speed/double', () => {
    const player = createInitialPlayerState(1000)
    const poolCap = getMasteryPoolCap('smithing')
    player.skills.smithing.poolXp = Math.floor(poolCap * 0.96)
    const bonuses = getMasteryBonuses(player, 'smithing', 'bronze_ingot')
    assert.equal(bonuses.poolMasteryXpBonus, 0.05)
    assert.equal(bonuses.poolPreserveBonus, 0.05)
    assert.equal(bonuses.poolSpeedBonus, 0.1)
    assert.equal(bonuses.poolDoubleBonus, 0.1)
  })
})

describe('farm 3x3', () => {
  test('natural growth, focus rain, never withers, harvest and replant', () => {
    const player = createInitialPlayerState(1000)
    assert.equal(player.farm.length, 9)
    assert.equal(plantPlot(player, 0, 'crimson_berry'), true)
    assert.equal(plantPlot(player, 1, 'gold_rice'), true)

    // 3 minutes natural growth = +6
    tickFarmNatural(player, 3 * 60_000)
    assert.ok(Math.abs(player.farm[0].progress - 6) < 0.01)

    // Massive rain growth caps at target and never withers
    advanceFarmGrowth(player, 200)
    assert.equal(player.farm[0].ready, true)
    assert.equal(player.farm[0].progress, player.farm[0].target)
    assert.equal(player.farm[1].ready, true)

    const h = harvestAllPlots(player, () => 0.99)
    assert.equal(h.count, 2)
    assert.ok((player.inventory.crimson_berry ?? 0) >= 3)
    assert.ok((player.inventory.gold_rice ?? 0) >= 3)

    const replanted = replantAllPlots(player)
    assert.equal(replanted, 2)
    assert.equal(player.farm[0].cropId, 'crimson_berry')
    assert.equal(player.farm[1].cropId, 'gold_rice')
  })
})

describe('combat & blood_realm dungeon', () => {
  test('hit chance clamps between 5% and 95% and DR sets match design', () => {
    assert.equal(calcHitChance(1, 10000), 0.05)
    assert.equal(calcHitChance(10000, 1), 0.95)

    const player = createInitialPlayerState(1000)
    player.equipment.armor = 'bronze_armor'
    player.equipment.shield = 'bronze_shield'
    assert.ok(Math.abs(computeStats(player, 'attack', 0).dr - 0.08) < 0.001)

    player.equipment.armor = 'iron_armor'
    player.equipment.shield = 'iron_shield'
    assert.ok(Math.abs(computeStats(player, 'attack', 0).dr - 0.16) < 0.001)

    player.equipment.armor = 'amethyst_armor'
    player.equipment.shield = 'amethyst_shield'
    assert.ok(Math.abs(computeStats(player, 'attack', 0).dr - 0.26) < 0.001)
  })

  test('auto-eat uses 80% efficiency while manual eat uses 100% and rejects full HP', () => {
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    const beforeFood = player.inventory.spirit_fruit_cake
    const fullEat = applyGameAction(player, combat, { type: 'combat.eatManual' }, 0, 1000)
    assert.equal(fullEat.ok, false)
    assert.equal(player.inventory.spirit_fruit_cake, beforeFood)

    combat.currentHp = 60
    const manual = applyGameAction(player, combat, { type: 'combat.eatManual' }, 0, 1000)
    assert.equal(manual.ok, true)
    assert.equal(combat.currentHp, 80) // +20 (100% of spirit_fruit_cake)
  })

  test('90s wave timeout flees safely without losing gear', () => {
    const player = createInitialPlayerState(1000)
    player.equipment.weapon = 'bronze_sword'
    const combat = createInitialCombatState()
    enterCombatArea(player, combat, 'blood_realm', true, () => 0.5)
    const res = tickCombat(player, combat, WAVE_TIMEOUT_MS, 0, 5000, () => 0.99)
    assert.equal(res.timedOut, true)
    assert.equal(player.action.kind, 'idle')
    assert.equal(player.equipment.weapon, 'bronze_sword')
  })

  test('defeat restores full HP and never drops equipment', () => {
    const player = createInitialPlayerState(1000)
    player.equipment.armor = 'iron_armor'
    player.foodSlot = null
    const combat = createInitialCombatState()
    combat.currentHp = 1
    enterCombatArea(player, combat, 'blood_realm', true, () => 0)
    // Force enemy hit
    const res = tickCombat(player, combat, 3000, 0, 5000, () => 0.01)
    assert.equal(res.defeated, true)
    assert.equal(combat.currentHp, 100)
    assert.equal(player.equipment.armor, 'iron_armor')
    assert.equal(player.action.kind, 'idle')
  })

  test('lightweight progression simulation: clears blood_realm 5 waves with amethyst gear', () => {
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    player.combatSkills.attack.xp = XP_TABLE[28]
    player.combatSkills.strength.xp = XP_TABLE[28]
    player.combatSkills.defense.xp = XP_TABLE[28]
    player.combatSkills.hitpoints.xp = XP_TABLE[30] // 300 MaxHP
    player.equipment.weapon = 'amethyst_sword'
    player.equipment.armor = 'amethyst_armor'
    player.equipment.shield = 'amethyst_shield'
    player.equipment.accessory = 'amethyst_jade'
    player.inventory.fasting_cake = 40
    player.foodSlot = 'fasting_cake'
    combat.currentHp = 300

    enterCombatArea(player, combat, 'blood_realm', true, () => 0.3)
    let cleared = false
    for (let step = 0; step < 300; step++) {
      const r = tickCombat(player, combat, 500, 0.25, 1000 + step * 500, () => 0.3)
      if (r.dungeonCleared) {
        cleared = true
        break
      }
      if (r.defeated || r.timedOut) break
    }
    assert.equal(cleared, true)
    assert.equal(player.dungeonClears, 1)
    assert.ok(player.sourceCrystals >= 3)
    assert.equal(combat.pendingChests.length, 1)

    const opened = openChest(player, combat, undefined, () => 0.2)
    assert.ok(opened !== null)
    assert.equal(combat.pendingChests.length, 0)
    assert.ok(RESPAWN_MS === 2000)
  })
})

describe('offline settlement & work aura', () => {
  test('offline caps at 12h, settles living skill + farm and deterministically settles combat', () => {
    const player = createInitialPlayerState(0)
    player.action = { kind: 'skill', skill: 'mining', recipeId: 'copper_ore', progressMs: 0 }
    plantPlot(player, 0, 'crimson_berry')
    // 20 hours elapsed -> should cap at 12h
    const report = applyOfflineProgress(player, 20 * 60 * 60 * 1000)
    assert.ok(report !== null)
    assert.equal(report.cappedMs, MAX_OFFLINE_MS)
    assert.ok(report.runs > 0)
    assert.ok((player.inventory.copper_ore ?? 0) > 0)
    assert.equal(player.farm[0].ready, true)

    // Combat offline now settles deterministically with explicit safety guards (no free rewards).
    const combatPlayer = createInitialPlayerState(0)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      combatPlayer.combatSkills[key].xp = XP_TABLE[80]
    }
    combatPlayer.action = { kind: 'combat', areaId: 'forest', isDungeon: false }
    combatPlayer.foodSlot = 'kun_feast'
    combatPlayer.inventory.kun_feast = 3000
    const combat = createInitialCombatState()
    combat.areaId = 'forest'
    combat.isDungeon = false
    const armory = createInitialArmoryState()
    const weapon = addGearToArmory(armory, combatPlayer, {
      defId: 'amethyst_sword',
      quality: 'immortal'
    }).item!
    for (const defId of [
      'amethyst_armor',
      'amethyst_shield',
      'amethyst_helmet',
      'amethyst_boots',
      'amethyst_jade'
    ]) {
      addGearToArmory(armory, combatPlayer, { defId, quality: 'immortal' })
    }
    setCoreWeapon(armory, weapon.uid)
    equipBestGear(armory, combatPlayer)
    const combatReport = applyOfflineProgress(
      combatPlayer,
      3 * 60 * 60 * 1000,
      combat,
      armory,
      createSeededRng({ rngSeed: 42 })
    )
    assert.ok(combatReport !== null)
    assert.equal(combatReport.runs, 0)
    assert.equal(combatReport.xpGained, 0)
    assert.equal(combatReport.combatAreaId, 'forest')
    assert.ok((combatReport.combatKills ?? 0) > 0)
    assert.ok((combatReport.combatXpGained ?? 0) > 0)
    assert.ok((combatReport.stonesGained ?? 0) > 0)
    assert.ok((combatReport.gearFound ?? 0) > 0)
    assert.ok(combatPlayer.combatSkills.attack.xp > XP_TABLE[80])
  })

  test('work aura bonuses, tool hook 5s cooldown, and chest cap', () => {
    assert.equal(computeAuraSpeedBonus(0), 0)
    assert.equal(computeAuraSpeedBonus(1), 0.25)
    assert.equal(computeAuraSpeedBonus(2), 0.35)
    assert.equal(computeAuraSpeedBonus(4), 0.4)

    const player = createInitialPlayerState(0)
    const combat = createInitialCombatState()
    const history = createInitialHistoryState()
    plantPlot(player, 0, 'crimson_berry')

    const first = applyToolHookAura(player, 10_000)
    assert.equal(first.accepted, true)
    assert.equal(player.farm[0].progress, 2)
    assert.equal(player.focusBar, 10)

    // Within 5s cooldown -> ignored
    const cooled = applyToolHookAura(player, 12_000)
    assert.equal(cooled.accepted, false)
    assert.equal(player.focusBar, 10)

    // Cap focus chests at 10
    for (let i = 0; i < 15; i++) {
      awardFocusChest(player, combat, 20_000 + i)
    }
    assert.equal(combat.pendingChests.length, 10)

    // History cap at 100
    for (let i = 0; i < 110; i++) {
      archiveWorktreeRecord(
        player,
        history,
        { workspaceListId: `wt-${i}`, name: `wt-${i}`, branch: 'main', path: `/tmp/${i}`, focusMinutes: 15, chestsEarned: 1 },
        30_000 + i
      )
    }
    assert.equal(history.records.length, 100)
  })
})

describe('Stage 1 precision, PRNG, quality, salvage & disguise', () => {
  test('offline ceil input consumption prevents 0-cost free crafting and handles multi-input min', () => {
    const player = createInitialPlayerState(0)
    // High mastery gives ~20% preserve chance; small batch of 1 craft with cost=1 must still consume 1
    player.mastery.spirit_fruit_cake = XP_TABLE[99]
    player.inventory.crimson_berry = 1
    player.action = { kind: 'skill', skill: 'alchemy', recipeId: 'spirit_fruit_cake', progressMs: 0 }
    const report = applyOfflineProgress(player, 2500) // <10s ignored
    assert.equal(report, null)

    const report2 = applyOfflineProgress(player, 15_000)
    assert.ok(report2 !== null)
    assert.equal(report2.runs, 1)
    assert.equal(report2.itemsConsumed.crimson_berry, 1)
    assert.equal(player.inventory.crimson_berry ?? 0, 0)

    // Multi-input recipe: iron_ingot needs iron_ore:2, copper_ore:1
    const multi = createInitialPlayerState(0)
    multi.skills.smithing.xp = XP_TABLE[15]
    multi.inventory.iron_ore = 5
    multi.inventory.copper_ore = 1 // bottleneck!
    multi.action = { kind: 'skill', skill: 'smithing', recipeId: 'iron_ingot', progressMs: 0 }
    const mr = applyOfflineProgress(multi, 60_000)
    assert.ok(mr !== null)
    assert.equal(mr.runs, 1)
    assert.equal(multi.inventory.copper_ore ?? 0, 0)
    assert.ok((multi.inventory.iron_ore ?? 0) >= 0)
  })

  test('5s tick splits combat events chronologically and carries over remaining dtMs after respawn', () => {
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    combat.respawnMs = 2000 // respawn ends at t=2000ms, leaving 3000ms in a 5000ms tick!
    enterCombatArea(player, combat, 'forest', false, () => 0)
    combat.respawnMs = 2000
    combat.enemy = null

    const res = tickCombat(player, combat, 5000, 0, 10_000, () => 0.1)
    // After 2000ms respawn, 3000ms remain: player (2400ms) and enemy (2800ms) should BOTH have acted!
    assert.ok(combat.enemy !== null || res.killed)
    const playerHits = res.logs.filter((l) => l.text.startsWith('击中') || l.text.startsWith('攻击未命中'))
    const enemyHits = res.logs.filter((l) => l.opsText.includes('mob_') && !l.opsText.startsWith('hit ') && !l.opsText.startsWith('miss '))
    assert.ok(playerHits.length >= 1)
    assert.ok(enemyHits.length >= 1)
    // Strictly ordered: player (2400ms) acts before enemy (2800ms)
    const firstPlayerIdx = res.logs.findIndex((l) => l.opsText.startsWith('hit ') || l.opsText.startsWith('miss '))
    const firstEnemyIdx = res.logs.findIndex((l) => l.opsText.startsWith('evaded ') || (l.opsText.startsWith('mob_') && l.kind === 'hit'))
    assert.ok(firstPlayerIdx >= 0 && firstEnemyIdx >= 0 && firstPlayerIdx < firstEnemyIdx)
  })

  test('5s mining tick consumes respawnMs and resumes mining within the same tick', () => {
    const player = createInitialPlayerState(1000)
    // copper_ore: duration 2500ms, respawn 3000ms
    const rock = getOrInitRockState(player, 'copper_ore')
    rock.hp = 1
    rock.respawnMs = 0
    player.action = { kind: 'skill', skill: 'mining', recipeId: 'copper_ore', progressMs: 0 }

    // 5500ms: mine 1 (2500ms -> hp=0, respawn=3000ms), wait respawn 3000ms (hp restored!)
    const res1 = tickSkillLoop(player, 5500, 0, () => 0.99)
    assert.equal(res1.completions, 1)
    assert.equal(rock.respawnMs, 0)
    assert.equal(rock.hp, rock.maxHp)

    // 5000ms with respawn=1000ms remaining: waits 1000ms, mines 1 (2500ms), 1500ms progress carried
    rock.respawnMs = 1000
    player.action.progressMs = 0
    const res2 = tickSkillLoop(player, 5000, 0, () => 0.99)
    assert.equal(res2.completions, 1)
    assert.equal(rock.respawnMs, 0)
    assert.equal(player.action.progressMs, 1500)
  })

  test('mulberry32 PRNG is reproducible with persisted combat.rngSeed', () => {
    const a = { rngSeed: DEFAULT_RNG_SEED }
    const b = { rngSeed: DEFAULT_RNG_SEED }
    const seqA = [nextRandom(a), nextRandom(a), nextRandom(a), nextRandom(a)]
    const seqB = [nextRandom(b), nextRandom(b), nextRandom(b), nextRandom(b)]
    assert.deepEqual(seqA, seqB)
    assert.ok(seqA.every((n) => n >= 0 && n < 1))
    assert.equal(a.rngSeed, b.rngSeed)
    assert.notEqual(a.rngSeed, DEFAULT_RNG_SEED)

    const rng = createSeededRng({ rngSeed: 12345 })
    const r = rng()
    assert.ok(r >= 0 && r < 1)
  })

  test('four-tier quality scaling, crafting roll, and gear salvage', () => {
    const low = getQualityProbabilities(1)
    const high = getQualityProbabilities(99)
    assert.ok(low.common > high.common)
    assert.ok(high.immortal > low.immortal)
    assert.ok(high.treasure > low.treasure)
    assert.ok(Math.abs(low.common + low.spirit + low.treasure + low.immortal - 1) < 1e-9)
    assert.ok(Math.abs(high.common + high.spirit + high.treasure + high.immortal - 1) < 1e-9)
    assert.equal(rollQualityTier(1, () => 0.001), 'immortal')
    assert.equal(rollQualityTier(1, () => 0.999), 'common')

    // Verify equipment stat scaling (1.00 / 1.08 / 1.16 / 1.25)
    const commonDef = getItemDef('iron_sword')
    const spiritDef = getItemDef(makeItemVariant('iron_sword', 'spirit'))
    const treasureDef = getItemDef(makeItemVariant('iron_sword', 'treasure'))
    const immortalDef = getItemDef(makeItemVariant('iron_sword', 'immortal'))
    assert.ok(commonDef && spiritDef && treasureDef && immortalDef)
    assert.equal(commonDef.atkBonus, 26)
    assert.equal(spiritDef.atkBonus, Math.round(26 * 1.08))
    assert.equal(treasureDef.atkBonus, Math.round(26 * 1.16))
    assert.equal(immortalDef.atkBonus, Math.round(26 * 1.25))
    assert.equal(getItemDisplayName(makeItemVariant('iron_sword', 'immortal'), false), '精铁剑·史诗')
    assert.equal(getItemDisplayName(makeItemVariant('iron_sword', 'immortal'), true), 'wpn_iron[t3]')

    // Verify salvage action refunds materials + sourceCrystals
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    const key = makeItemVariant('iron_sword', 'treasure')
    player.inventory[key] = 1
    const salvageDef = getSalvageOutput(key)
    assert.ok(salvageDef !== null)
    const res = applyGameAction(player, combat, { type: 'item.salvage', itemId: key, qty: 1 }, 0, 2000)
    assert.equal(res.ok, true)
    assert.equal(player.inventory[key] ?? 0, 0)
    assert.equal(player.inventory.iron_ingot, 1)
    assert.equal(player.sourceCrystals, 2)
  })

  test('opsDisguise logs and action messages leak zero cultivation characters', () => {
    const cjk = /[\u4e00-\u9fff]/
    const player = createInitialPlayerState(1000)
    player.settings.opsDisguise = true
    const combat = createInitialCombatState()

    const enter = applyGameAction(player, combat, { type: 'action.startCombat', areaId: 'blood_realm', isDungeon: true }, 0, 1000, () => 0.2)
    assert.equal(enter.ok, true)
    for (const l of enter.logs) {
      assert.equal(cjk.test(l.opsText), false, `CJK leaked in opsText: ${l.opsText}`)
    }

    const tick = tickCombat(player, combat, 5000, 0.25, 2000, () => 0.2)
    for (const l of tick.logs) {
      assert.equal(cjk.test(l.opsText), false, `CJK leaked in opsText: ${l.opsText}`)
    }

    const bad = applyGameAction(player, combat, { type: 'item.salvage', itemId: 'nonexistent' }, 0, 3000)
    assert.equal(bad.ok, false)
    assert.equal(cjk.test(bad.message ?? ''), false, `CJK leaked in toast: ${bad.message}`)

    const salvKey = makeItemVariant('bronze_sword', 'spirit')
    player.inventory[salvKey] = 1
    const salv = applyGameAction(player, combat, { type: 'item.salvage', itemId: salvKey }, 0, 4000)
    assert.equal(salv.ok, true)
    assert.equal(cjk.test(salv.message ?? ''), false, `CJK leaked in salvage msg: ${salv.message}`)
    for (const l of salv.logs) {
      assert.equal(cjk.test(l.opsText), false, `CJK leaked in salvage log: ${l.opsText}`)
    }
  })

  test('M1 unlock timeline simulation (8h/day primary living skill pacing)', () => {
    const DAILY_MS = 8 * 60 * 60 * 1000
    // Estimate average days to reach target level assuming optimal unlocked recipe & 0% aura
    const estimateSkillDays = (
      recipes: { id: string; levelReq: number; durationMs: number; xp: number; respawnMs?: number }[],
      targetLevel: number,
      isMining: boolean
    ): number => {
      let xp = 0
      const targetXp = xpForLevel(targetLevel)
      let totalMs = 0
      while (xp < targetXp) {
        const lv = levelFromXp(xp)
        const avail = recipes.filter((r) => r.levelReq <= lv)
        const best = avail.sort((a, b) => b.xp / b.durationMs - a.xp / a.durationMs)[0] ?? recipes[0]
        const cycleMs = isMining
          ? best.durationMs + (best.respawnMs ?? 3000) / 8
          : best.durationMs
        xp += best.xp
        totalMs += cycleMs
      }
      return totalMs / DAILY_MS
    }

    const milestones: { name: string; days: number }[] = [
      { name: '采矿: 铁矿 (Lv10)', days: estimateSkillDays(MINING_RECIPES, 10, true) },
      { name: '采矿: 秘银矿 (Lv25)', days: estimateSkillDays(MINING_RECIPES, 25, true) },
      { name: '采矿: 星铁矿 (Lv40)', days: estimateSkillDays(MINING_RECIPES, 40, true) },
      { name: '锻造: 精铁剑 (Lv12)', days: estimateSkillDays(SMITHING_RECIPES, 12, false) },
      { name: '锻造: 铁板甲 (Lv15)', days: estimateSkillDays(SMITHING_RECIPES, 15, false) },
      { name: '锻造: 秘银剑 (Lv26)', days: estimateSkillDays(SMITHING_RECIPES, 26, false) },
      { name: '锻造: 秘银甲 (Lv30)', days: estimateSkillDays(SMITHING_RECIPES, 30, false) },
      { name: '炼金: 麦香面包 (Lv8)', days: estimateSkillDays(ALCHEMY_RECIPES, 8, false) },
      { name: '炼金: 急救药水 (Lv12)', days: estimateSkillDays(ALCHEMY_RECIPES, 12, false) },
      { name: '炼金: 铁壁药水 (Lv18)', days: estimateSkillDays(ALCHEMY_RECIPES, 18, false) }
    ]

    // Farm passive milestones (4 plots growing continuously at 2 growth/min)
    const farmRows = CROPS.slice(1).map((c) => {
      const targetXp = xpForLevel(c.levelReq)
      // Approx XP per hour across 4 plots of crimson_berry/best unlocked crop
      const avgXpPerHour = 4 * (60 / (c.growTarget / 2)) * (c.xp * 0.6)
      return { name: `农场: ${c.name} (Lv${c.levelReq})`, days: targetXp / Math.max(1, avgXpPerHour) / 8 }
    })

    const all = [...milestones, ...farmRows].sort((a, b) => a.days - b.days)
    const tableLines = all.map((m) => `  Day ${m.days.toFixed(2).padStart(5, ' ')} | ${m.name}`)
    console.log(`[M1 Unlock Timeline @ 8h/day]\n${tableLines.join('\n')}`)

    // Verify all milestones reachable in reasonable pacing and no > 3 day gap between adjacent unlocks
    for (let i = 1; i < all.length; i++) {
      const gap = all[i].days - all[i - 1].days
      assert.ok(gap <= 3.0, `Gap too large (${gap.toFixed(2)}d) between ${all[i - 1].name} and ${all[i].name}`)
    }
    assert.ok(all[all.length - 1].days > 0.1 && all[all.length - 1].days < 14)
  })
})

describe('Stage 4 M3 guardians, lineage, burst chain, chest tiers, elements & tribulation', () => {
  test('guardian unlock paths, 4-tier crop upgrades with aura jumps and auto summon in combat', () => {
    const player = createInitialPlayerState(1000)
    player.spiritStones = 20000
    player.inventory.crimson_berry = 100
    player.inventory.guardian_shard = 10
    const armory = createInitialArmoryState()
    assert.equal(armory.guardians.flame_qilin.unlocked, true)
    assert.equal(armory.guardians.xuanwu_tortoise.unlocked, false)
    assert.equal(createInitialGuardians().abyss_dragon.unlocked, false)
    assert.equal(ENGINE_GUARDIAN_MAX_TIER, 4)

    assert.equal(unlockGuardian(armory, player, 'xuanwu_tortoise').ok, true)
    assert.equal(armory.guardians.xuanwu_tortoise.unlocked, true)
    assert.equal(unlockGuardian(armory, player, 'xuanwu_tortoise').ok, false)

    // Set main guardian and verify tier 1 -> 4 aura jump into evaluateGrid
    assert.equal(setMainGuardian(armory, 'xuanwu_tortoise').ok, true)
    const gridItem = addTestArmoryItem(armory, 'amethyst_sword', {
      quality: 'immortal',
      star: 4,
      skillLv: 15
    })
    placeInGrid(armory, [gridItem])
    const tier1Aura = getGuardianAuras(armory)
    const tier1Grid = evaluateGrid(armory, tier1Aura)
    assert.ok(Math.abs(tier1Aura.magnaAura - 0.5) < 1e-9)
    for (let i = 0; i < 3; i++) {
      assert.equal(upgradeGuardian(armory, player, 'xuanwu_tortoise').ok, true)
    }
    assert.equal(armory.guardians.xuanwu_tortoise.tier, 4)
    const tier4Aura = getGuardianAuras(armory)
    const tier4Grid = evaluateGrid(armory, tier4Aura)
    assert.ok(Math.abs(tier4Aura.magnaAura - 1.0) < 1e-9)
    assert.ok(tier4Grid.magnaAtkMul > tier1Grid.magnaAtkMul)
    assert.equal(upgradeGuardian(armory, player, 'xuanwu_tortoise').ok, false)

    // Flame qilin normal aura jumps 40% -> 90%
    assert.equal(setMainGuardian(armory, 'flame_qilin').ok, true)
    assert.ok(Math.abs(getGuardianAuras(armory).normalAura - 0.4) < 1e-9)
    for (let i = 0; i < 3; i++) {
      assert.equal(upgradeGuardian(armory, player, 'flame_qilin').ok, true)
    }
    assert.ok(Math.abs(getGuardianAuras(armory).normalAura - 0.9) < 1e-9)
    const normalGrid = evaluateGrid(armory, getGuardianAuras(armory))
    placeInGrid(armory, [addTestArmoryItem(armory, 'bronze_sword', { quality: 'immortal', star: 4, skillLv: 15 })])
    const normalTier4 = evaluateGrid(armory, { normalAura: 0.9 })
    const normalNoAura = evaluateGrid(armory, { normalAura: 0 })
    assert.ok(normalTier4.normalAtkMul > normalNoAura.normalAtkMul)
    assert.ok(normalGrid)

    // Azure phoenix: element bonus 15% -> 30% via 4 tiers
    assert.equal(unlockGuardian(armory, player, 'azure_phoenix').ok, true)
    assert.equal(setMainGuardian(armory, 'azure_phoenix').ok, true)
    assert.ok(Math.abs(getGuardianAuras(armory).elementBonus - 0.15) < 1e-9)
    for (let i = 0; i < 3; i++) {
      assert.equal(upgradeGuardian(armory, player, 'azure_phoenix').ok, true)
    }
    assert.ok(Math.abs(getGuardianAuras(armory).elementBonus - 0.3) < 1e-9)
    const phoenixGrid = evaluateGrid(armory, { elementMul: 1.3 })
    assert.ok(phoenixGrid.totalAtkMul > phoenixGrid.normalAtkMul * phoenixGrid.magnaAtkMul * phoenixGrid.exAtkMul)

    // Abyss dragon unlocks via blood realm first clear
    assert.equal(unlockGuardian(armory, player, 'abyss_dragon').ok, false)
    player.dungeonClears = 1
    assert.equal(unlockGuardian(armory, player, 'abyss_dragon').ok, true)

    // Auto summon every summonEveryHits landed hits (flame qilin = 6 hits)
    assert.equal(setMainGuardian(armory, 'flame_qilin').ok, true)
    const fighter = createInitialPlayerState(2000)
    const combat = createInitialCombatState()
    assert.equal(enterCombatArea(fighter, combat, 'forest', false, () => 0, armory), true)
    combat.enemy!.hp = 100000
    combat.enemy!.maxHp = 100000
    combat.enemy!.attackIntervalMs = 999999
    combat.playerAttackMs = 0
    const summonTick = tickCombat(fighter, combat, 6 * 2400 + 100, 0, 5000, () => 0.01, armory)
    assert.ok(combat.guardianSummons >= 1)
    assert.ok(summonTick.logs.some((l) => l.opsText.includes('sidecar_qilin_summon')))

    // Xuanwu summon gives shield
    assert.equal(setMainGuardian(armory, 'xuanwu_tortoise').ok, true)
    const fighter2 = createInitialPlayerState(3000)
    const combat2 = createInitialCombatState()
    enterCombatArea(fighter2, combat2, 'forest', false, () => 0, armory)
    combat2.enemy!.hp = 100000
    combat2.enemy!.maxHp = 100000
    combat2.enemy!.attackIntervalMs = 999999
    combat2.playerAttackMs = 0
    tickCombat(fighter2, combat2, 6 * 2400 + 100, 0, 6000, () => 0.01, armory)
    assert.ok(combat2.shieldHp > 0)
  })

  test('kin lineage from archived worktrees, recruit cap and single-role mutual exclusion', () => {
    const player = createInitialPlayerState(4000)
    player.spiritStones = 10000
    const armory = createInitialArmoryState()
    const history = createInitialHistoryState()
    const combat = createInitialCombatState()

    archiveWorktreeRecord(
      player,
      history,
      {
        workspaceListId: 'ws-alpha',
        name: 'alpha-feature',
        branch: 'main',
        path: '/repo/alpha',
        focusMinutes: 600,
        chestsEarned: 8
      },
      1000,
      armory
    )
    assert.equal(armory.kin.length, 1)
    const first = armory.kin[0]
    assert.ok(first.id.startsWith('kin_arch_'))
    assert.equal(first.name, 'alpha-feature')
    assert.ok(/^[a-z0-9_]+$/.test(first.opsName))
    assert.equal(first.focusMinutes, 600)
    assert.equal(first.chestsEarned, 8)
    assert.ok(first.auraStrength > 0.02 && first.auraStrength <= 0.3)
    assert.equal(first.role, 'idle')
    assert.ok(['atk', 'shield', 'heal', 'break'].includes(first.path))

    archiveWorktreeRecord(
      player,
      history,
      {
        workspaceListId: 'ws-cn',
        name: '中文分支',
        branch: 'main',
        path: '/repo/cn',
        focusMinutes: 60,
        chestsEarned: 1
      },
      1100,
      armory
    )
    assert.equal(armory.kin.length, 2)
    assert.equal(/[\u4e00-\u9fff]/.test(armory.kin[1].opsName), false)
    assert.ok(armory.kin[0].auraStrength > armory.kin[1].auraStrength)
    assert.ok(computeKinAuraStrength(1_000_000, 100_000) <= 0.3)

    // Recruit 3 base replicas with spirit stones; 4th is rejected
    const stonesBefore = player.spiritStones
    for (let i = 0; i < MAX_KIN_RECRUITS; i++) {
      const res = recruitKin(armory, player)
      assert.equal(res.ok, true)
    }
    assert.equal(player.spiritStones, stonesBefore - MAX_KIN_RECRUITS * KIN_RECRUIT_COST)
    const capped = recruitKin(armory, player)
    assert.equal(capped.ok, false)
    assert.equal(armory.kin.length, 5)
    const recruitCount = armory.kin.filter((k) => k.id.startsWith('kin_recruit_')).length
    assert.equal(recruitCount, MAX_KIN_RECRUITS)

    const [k0, k1, k2, k3, k4] = armory.kin
    // Single assist: assigning a new assist demotes the previous one
    assert.equal(setKinRole(armory, k0.id, 'assist', 1).ok, true)
    assert.equal(armory.presets[0].assistKinId, k0.id)
    assert.equal(setKinRole(armory, k1.id, 'assist', 1).ok, true)
    assert.equal(k0.role, 'idle')
    assert.equal(k1.role, 'assist')
    assert.equal(armory.presets[0].assistKinId, k1.id)
    assert.equal(armory.kin.filter((k) => k.role === 'assist').length, 1)

    // Max 3 disciples per preset and single role exclusion
    assert.equal(setKinRole(armory, k2.id, 'disciple', 1).ok, true)
    assert.equal(setKinRole(armory, k3.id, 'disciple', 1).ok, true)
    assert.equal(setKinRole(armory, k4.id, 'disciple', 1).ok, true)
    assert.equal(armory.presets[0].discipleIds.length, 3)
    assert.equal(setKinRole(armory, k0.id, 'disciple', 1).ok, false)
    assert.equal(getActiveDisciples(armory).length, 3)

    // Station cap 1 at 新兵; 5 at 传奇
    assert.equal(setKinRole(armory, k2.id, 'station_farm', 1).ok, true)
    assert.equal(k2.role, 'station_farm')
    assert.equal(armory.presets[0].discipleIds.includes(k2.id), false)
    assert.equal(armory.presets[0].discipleIds.length, 2)
    assert.equal(setKinRole(armory, k3.id, 'station_smithing', 1).ok, false)
    assert.equal(setKinRole(armory, k3.id, 'station_smithing', 75).ok, true)
    assert.equal(getStationCapByCombatLevel(1), 1)
    assert.equal(getStationCapByCombatLevel(75), 5)

    // Switching a stationed kin to assist frees its station slot and demotes prior assist
    assert.equal(setKinRole(armory, k3.id, 'assist', 1).ok, true)
    assert.equal(k3.role, 'assist')
    assert.equal(k1.role, 'idle')
    assert.equal(armory.presets[0].assistKinId, k3.id)
    assert.equal(armory.kin.filter((k) => k.role === 'assist').length, 1)

    // Production & assist bonuses flow into modifiers
    const bonuses = getKinBonuses(armory)
    assert.ok(bonuses.farmGrowthBonus > 0)
    assert.ok(bonuses.assistAtkBonus > 0)
    const statsWithAssist = computeStats(player, 'attack', 0, armory)
    const noAssistArmory = createInitialArmoryState()
    noAssistArmory.kin = armory.kin.map((k) => ({ ...k, role: 'idle' }))
    const statsNoAssist = computeStats(player, 'attack', 0, noAssistArmory)
    assert.ok(statsWithAssist.combatAtkMul > statsNoAssist.combatAtkMul)
    // Stationed farm bonus raises farm growth multiplier
    assert.ok(statsWithAssist.farmGrowthMul >= statsNoAssist.farmGrowthMul)

    // Recruit path determinism & no CJK leaks in actions under opsDisguise
    player.settings.opsDisguise = true
    const opsKinds = [
      { type: 'kin.recruit' },
      { type: 'kin.setRole', kinId: k0.id, role: 'station_alchemy' },
      { type: 'kin.setRole', kinId: k0.id, role: 'idle' }
    ]
    const cjk = /[\u4e00-\u9fff]/
    for (const action of opsKinds) {
      const res = applyGameAction(player, combat, action as never, 0, 2000, () => 0.5, armory)
      assert.equal(cjk.test(res.message ?? ''), false)
      for (const log of res.logs) assert.equal(cjk.test(log.opsText), false)
    }
  })

  test('disciples x3, burst gauges, 2s window chain +25/+50/+100, wait-for-chain and boss break/absorb', () => {
    assert.equal(getChainBonus(1), 0)
    assert.equal(getChainBonus(2), 0.25)
    assert.equal(getChainBonus(3), 0.5)
    assert.equal(getChainBonus(4), 1)
    assert.equal(getChainBonus(5), 1)
    assert.equal(BURST_MAX, 100)
    assert.equal(CHAIN_WINDOW_MS, 2000)
    assert.equal(CHAIN_WAIT_MS, 3000)

    const meleeBurst = computePlayerBurstEffect('melee', 100, 200)
    const rangedBurst = computePlayerBurstEffect('ranged', 100, 200)
    const magicBurst = computePlayerBurstEffect('magic', 100, 200)
    assert.ok(meleeBurst.damage > 0)
    assert.equal(rangedBurst.breakShield, true)
    assert.ok(magicBurst.shield > 0)
    assert.ok(computeDiscipleBurstEffect('atk', 100, 200).damage > 0)
    assert.ok(computeDiscipleBurstEffect('shield', 100, 200).shield > 0)
    assert.ok(computeDiscipleBurstEffect('heal', 100, 200).heal > 0)
    assert.equal(computeDiscipleBurstEffect('break', 100, 200).breakShield, true)

    // 2s chain window deterministic pure check
    const chainCombat = createInitialCombatState()
    chainCombat.combatClockMs = 0
    const c1 = registerBurstRelease(chainCombat, 100)
    assert.equal(c1.chainCount, 1)
    assert.equal(c1.bonusDamage, 0)
    chainCombat.combatClockMs = 1500
    const c2 = registerBurstRelease(chainCombat, 100)
    assert.equal(c2.chainCount, 2)
    assert.equal(c2.bonusRate, 0.25)
    assert.equal(c2.bonusDamage, 50)
    chainCombat.combatClockMs = 3000
    const c3 = registerBurstRelease(chainCombat, 100)
    assert.equal(c3.chainCount, 3)
    assert.equal(c3.bonusRate, 0.5)
    assert.equal(c3.bonusDamage, 150)
    chainCombat.combatClockMs = 4000
    const c4 = registerBurstRelease(chainCombat, 100)
    assert.equal(c4.chainCount, 4)
    assert.equal(c4.bonusRate, 1)
    assert.equal(c4.bonusDamage, 400)
    chainCombat.combatClockMs = 7001
    const c5 = registerBurstRelease(chainCombat, 100)
    assert.equal(c5.chainCount, 1)
    assert.equal(c5.bonusDamage, 0)

    // Party of player + 3 disciples
    const player = createInitialPlayerState(5000)
    player.spiritStones = 5000
    const armory = createInitialArmoryState()
    for (let i = 0; i < 3; i++) assert.equal(recruitKin(armory, player).ok, true)
    armory.kin.forEach((k) => assert.equal(setKinRole(armory, k.id, 'disciple', 75).ok, true))
    assert.equal(armory.presets[0].discipleIds.length, 3)

    const combat = createInitialCombatState()
    assert.equal(enterCombatArea(player, combat, 'forest', false, () => 0, armory), true)
    assert.equal(combat.disciples.length, 3)
    assert.equal('hp' in combat.disciples[0], false)
    const stats = computeStats(player, 'attack', 0, armory)
    combat.playerBurst = 90
    combat.disciples.forEach((d) => {
      d.burst = 90
      d.attackMs = 2600 - 200
    })
    combat.playerAttackMs = stats.attackIntervalMs - 100
    combat.enemy!.hp = 1_000_000
    combat.enemy!.maxHp = 1_000_000
    combat.enemy!.attackIntervalMs = 999_999
    const chainTick = tickCombat(player, combat, 1000, 0, 7000, () => 0.01, armory)
    const opsLogs = chainTick.logs.map((l) => l.opsText).join(' | ')
    assert.ok(opsLogs.includes('batch_flush x2 +25%'))
    assert.ok(opsLogs.includes('batch_flush x3 +50%'))
    assert.ok(opsLogs.includes('batch_flush x4 +100%'))
    assert.ok(combat.enemy!.hp < 1_000_000)

    // waitForChain holds full gauge up to 3s before releasing
    const captain = createInitialPlayerState(6000)
    captain.settings.waitForChain = true
    const soloArmory = createInitialArmoryState()
    const soloCombat = createInitialCombatState()
    enterCombatArea(captain, soloCombat, 'forest', false, () => 0, soloArmory)
    const soloStats = computeStats(captain, 'attack', 0, soloArmory)
    soloCombat.enemy!.hp = 1_000_000
    soloCombat.enemy!.maxHp = 1_000_000
    soloCombat.enemy!.attackIntervalMs = 999_999
    soloCombat.playerBurst = 90
    soloCombat.playerAttackMs = soloStats.attackIntervalMs - 100
    const holdTick = tickCombat(captain, soloCombat, 1000, 0, 8000, () => 0.01, soloArmory)
    assert.equal(soloCombat.playerBurst, 100)
    assert.ok(soloCombat.playerBurstWaitMs > 0)
    assert.equal(holdTick.logs.some((l) => l.opsText.includes('main_flush')), false)
    const stillHeld = tickCombat(captain, soloCombat, 2000, 0, 9000, () => 0.01, soloArmory)
    assert.equal(stillHeld.logs.some((l) => l.opsText.includes('main_flush')), false)
    const released = tickCombat(captain, soloCombat, 200, 0, 10000, () => 0.01, soloArmory)
    assert.ok(released.logs.some((l) => l.opsText.includes('main_flush')))
    assert.equal(soloCombat.playerBurst, 0)
    const toggleOff = applyGameAction(
      captain,
      soloCombat,
      { type: 'settings.update', patch: { waitForChain: false } },
      0,
      11000
    )
    assert.equal(toggleOff.ok, true)
    assert.equal(captain.settings.waitForChain, false)

    // Ranged main weapon burst directly breaks boss shield
    const archer = createInitialPlayerState(7000)
    const archerArmory = createInitialArmoryState()
    const bow = addGearToArmory(archerArmory, archer, { defId: 'bronze_bow', quality: 'common' }).item!
    assert.equal(setCoreWeapon(archerArmory, bow.uid).ok, true)
    const shieldCombat = createInitialCombatState()
    enterCombatArea(archer, shieldCombat, 'forest', false, () => 0, archerArmory)
    const archerStats = computeStats(archer, 'attack', 0, archerArmory)
    shieldCombat.enemy!.hp = 1_000_000
    shieldCombat.enemy!.maxHp = 1_000_000
    shieldCombat.enemy!.attackIntervalMs = 999_999
    shieldCombat.enemy!.shieldBonusDr = 0.5
    shieldCombat.playerBurst = 90
    shieldCombat.playerAttackMs = archerStats.attackIntervalMs - 100
    const breakTick = tickCombat(archer, shieldCombat, 500, 0, 12000, () => 0.01, archerArmory)
    assert.equal(shieldCombat.enemy!.shieldBonusDr, 0)
    assert.ok(breakTick.logs.some((l) => l.opsText.includes('break_shield')))

    // Disciple 'break' path also breaks the boss shield
    const breaker = createInitialPlayerState(7500)
    const breakerArmory = createInitialArmoryState()
    breakerArmory.kin.push({
      id: 'kin_break_1',
      name: '破盾队友',
      opsName: 'replica_break',
      focusMinutes: 100,
      chestsEarned: 3,
      path: 'break',
      role: 'disciple',
      auraStrength: 0.1
    })
    breakerArmory.presets[0].discipleIds = ['kin_break_1']
    const breakCombat = createInitialCombatState()
    enterCombatArea(breaker, breakCombat, 'forest', false, () => 0, breakerArmory)
    breakCombat.enemy!.hp = 1_000_000
    breakCombat.enemy!.maxHp = 1_000_000
    breakCombat.enemy!.attackIntervalMs = 999_999
    breakCombat.enemy!.shieldBonusDr = 0.5
    breakCombat.playerAttackMs = 0
    breakCombat.disciples[0].burst = 90
    breakCombat.disciples[0].attackMs = 2600 - 100
    tickCombat(breaker, breakCombat, 300, 0, 13000, () => 0.01, breakerArmory)
    assert.equal(breakCombat.enemy!.shieldBonusDr, 0)

    // Temporary shield absorbs enemy damage before HP
    const tank = createInitialPlayerState(8000)
    const tankCombat = createInitialCombatState()
    enterCombatArea(tank, tankCombat, 'forest', false, () => 0, createInitialArmoryState())
    const tankStats = computeStats(tank, 'attack', 0)
    tankCombat.currentHp = tankStats.maxHp
    tankCombat.shieldHp = 50
    tankCombat.enemy!.attackIntervalMs = 500
    tankCombat.enemy!.attackMs = 400
    tankCombat.enemy!.maxHit = 12
    tickCombat(tank, tankCombat, 200, 0, 14000, () => 0.01)
    assert.equal(tankCombat.currentHp, tankStats.maxHp)
    assert.ok(tankCombat.shieldHp < 50)
  })

  test('chest blue/purple/gold tiers and deterministic 20-pity guarantee', () => {
    assert.equal(CHEST_TIER_META.blue.labelOps, 'tier_c')
    assert.equal(CHEST_TIER_META.purple.labelOps, 'tier_b')
    assert.equal(CHEST_TIER_META.gold.labelOps, 'tier_a')
    assert.equal(GOLD_PITY_THRESHOLD, 20)
    assert.equal(rollChestTier(0, () => 0.01).tier, 'gold')
    assert.equal(rollChestTier(0, () => 0.1).tier, 'purple')
    assert.equal(rollChestTier(0, () => 0.99).tier, 'blue')
    const forced = rollChestTier(20, () => 0.99)
    assert.equal(forced.tier, 'gold')
    assert.equal(forced.pityTriggered, true)

    const player = createInitialPlayerState(9000)
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()

    // 20 non-gold opens increment pity to 20; the 21st is guaranteed gold
    for (let i = 0; i < 20; i++) {
      combat.pendingChests.push({ id: `c${i}`, kind: 'dungeon', createdAt: i })
      const opened = openChest(player, combat, `c${i}`, () => 0.99, armory)
      assert.ok(opened)
      assert.equal(opened!.tier, 'blue')
      assert.equal(armory.goldPityCount, i + 1)
      const opsText = opened!.logs.map((l) => l.opsText).join(' ')
      assert.ok(opsText.includes('tier_c'))
      assert.equal(/[\u4e00-\u9fff]/.test(opsText), false)
    }
    assert.equal(armory.goldPityCount, 20)
    combat.pendingChests.push({ id: 'pity', kind: 'dungeon', createdAt: 99 })
    const pityOpen = openChest(player, combat, 'pity', () => 0.99, armory)
    assert.ok(pityOpen)
    assert.equal(pityOpen!.tier, 'gold')
    assert.equal(pityOpen!.pityTriggered, true)
    assert.equal(armory.goldPityCount, 0)
    assert.ok(pityOpen!.logs.some((l) => l.opsText.includes('tier_a')))
    assert.equal(/[\u4e00-\u9fff]/.test(pityOpen!.logs.map((l) => l.opsText).join(' ')), false)

    // Purple tier drops stage tokens and ext gear
    const pCombat = createInitialCombatState()
    const pArmory = createInitialArmoryState()
    pCombat.pendingChests.push({ id: 'purple', kind: 'focus', createdAt: 1 })
    const purple = openChest(player, pCombat, 'purple', () => 0.1, pArmory)
    assert.ok(purple)
    assert.equal(purple!.tier, 'purple')
    assert.ok((purple!.items.rune_stone ?? 0) > 0)
    assert.ok(purple!.logs.some((l) => l.opsText.includes('tier_b')))
    assert.equal(/[\u4e00-\u9fff]/.test(purple!.logs.map((l) => l.opsText).join(' ')), false)
    assert.equal(pArmory.goldPityCount, 1)

    // Gold tier drops star dust and unlocks a sidecar (or grants chips)
    const gCombat = createInitialCombatState()
    const gArmory = createInitialArmoryState()
    gCombat.pendingChests.push({ id: 'gold', kind: 'focus', createdAt: 1 })
    const gold = openChest(player, gCombat, 'gold', () => 0.01, gArmory)
    assert.ok(gold)
    assert.equal(gold!.tier, 'gold')
    assert.ok((gold!.items.star_dust ?? 0) > 0)
    assert.ok(gold!.guardianUnlocked)
    assert.equal(gArmory.guardians[gold!.guardianUnlocked!].unlocked, true)
    assert.equal(gArmory.goldPityCount, 0)
  })

  test('five-element +-15%, combat triangle +-10% and bow/talisman crafting lines', () => {
    assert.equal(ELEMENT_ADVANTAGE_MUL, 1.15)
    assert.equal(ELEMENT_DISADVANTAGE_MUL, 0.85)
    assert.equal(getElementMultiplier('metal', 'wood'), 1.15)
    assert.equal(getElementMultiplier('wood', 'metal'), 0.85)
    assert.equal(getElementMultiplier('wood', 'earth'), 1.15)
    assert.equal(getElementMultiplier('earth', 'water'), 1.15)
    assert.equal(getElementMultiplier('water', 'fire'), 1.15)
    assert.equal(getElementMultiplier('fire', 'metal'), 1.15)
    assert.equal(getElementMultiplier('metal', 'metal'), 1)
    assert.equal(getElementMultiplier(null, 'wood'), 1)
    assert.equal(ELEMENT_META.metal.beats, 'wood')
    assert.equal(ELEMENT_META.fire.beats, 'metal')

    assert.equal(getCombatClassMultiplier('melee', 'ranged'), 1.1)
    assert.equal(getCombatClassMultiplier('ranged', 'magic'), 1.1)
    assert.equal(getCombatClassMultiplier('magic', 'melee'), 1.1)
    assert.equal(getCombatClassMultiplier('ranged', 'melee'), 0.9)
    assert.equal(getCombatClassHitMultiplier('melee', 'ranged'), 1.1)
    assert.equal(getCombatClassHitMultiplier('ranged', 'melee'), 0.9)
    assert.equal(COMBAT_CLASS_META.melee.beats, 'ranged')

    // Crafting lines: bows (smithing, wood + ingot) & talismans (alchemy, herb/wood + crystal)
    assert.ok(SMITHING_RECIPES.some((r) => r.id === 'bronze_bow' && r.inputs.pine_wood === 2 && r.inputs.bronze_ingot === 1))
    assert.ok(SMITHING_RECIPES.some((r) => r.id === 'iron_bow' && r.inputs.iron_birch === 2))
    assert.ok(SMITHING_RECIPES.some((r) => r.id === 'amethyst_bow' && r.inputs.purple_sandal === 2))
    assert.ok(ALCHEMY_RECIPES.some((r) => r.id === 'thunder_talisman' && r.inputs.spirit_gem === 1))
    assert.ok(ALCHEMY_RECIPES.some((r) => r.id === 'amethyst_talisman' && r.inputs.amethyst_shard === 2))

    const smith = createInitialPlayerState(10000)
    smith.skills.smithing.xp = XP_TABLE[10]
    smith.inventory.bronze_ingot = 1
    smith.inventory.pine_wood = 2
    const smithArmory = createInitialArmoryState()
    const startBow = applyGameAction(
      smith,
      createInitialCombatState(),
      { type: 'action.startSkill', skill: 'smithing', recipeId: 'bronze_bow' },
      0,
      1000,
      () => 0.99,
      smithArmory
    )
    assert.equal(startBow.ok, true)
    const bowTick = tickSkillLoop(smith, 3200, 0, () => 0.99, smithArmory)
    assert.equal(bowTick.completions, 1)
    const bowItem = smithArmory.items.find((it) => it.defId === 'bronze_bow')!
    assert.ok(bowItem)
    assert.equal(getItemDef('bronze_bow')?.combatClass, 'ranged')
    assert.equal(getItemDef('bronze_bow')?.element, 'wood')

    const alch = createInitialPlayerState(11000)
    alch.skills.alchemy.xp = XP_TABLE[16]
    alch.inventory.rejuv_herb = 2
    alch.inventory.pine_wood = 1
    alch.inventory.spirit_gem = 1
    const alchArmory = createInitialArmoryState()
    applyGameAction(
      alch,
      createInitialCombatState(),
      { type: 'action.startSkill', skill: 'alchemy', recipeId: 'thunder_talisman' },
      0,
      1000,
      () => 0.99,
      alchArmory
    )
    const talTick = tickSkillLoop(alch, 3400, 0, () => 0.99, alchArmory)
    assert.equal(talTick.completions, 1)
    assert.ok(alchArmory.items.some((it) => it.defId === 'thunder_talisman'))
    assert.equal(getItemDef('thunder_talisman')?.combatClass, 'magic')
    assert.equal(getItemDef('thunder_talisman')?.element, 'metal')

    // Main weapon determines player element & combat class and feeds modifiers element stage
    assert.equal(setCoreWeapon(smithArmory, bowItem.uid).ok, true)
    const neutral = computeStats(smith, 'attack', 0, smithArmory)
    assert.equal(neutral.playerCombatClass, 'ranged')
    assert.equal(neutral.playerElement, 'wood')
    assert.equal(neutral.elementMul, 1)
    const advantaged = computeStats(smith, 'attack', 0, smithArmory, {
      element: 'earth',
      combatClass: 'magic'
    })
    const disadvantaged = computeStats(smith, 'attack', 0, smithArmory, {
      element: 'metal',
      combatClass: 'melee'
    })
    assert.ok(Math.abs(advantaged.elementMul - 1.15 * 1.1) < 1e-9)
    assert.ok(Math.abs(disadvantaged.elementMul - 0.85 * 0.9) < 1e-9)
    assert.ok(advantaged.maxHit > neutral.maxHit)
    assert.ok(advantaged.accuracyRating > neutral.accuracyRating)
    assert.ok(disadvantaged.maxHit < neutral.maxHit)
    assert.ok(disadvantaged.accuracyRating < neutral.accuracyRating)
  })

  test('3 high dungeons + infinite tribulation layers with deterministic affixes, scaling and no defeat penalty', () => {
    const high = M3_AREAS.filter((a) => !a.tribulation)
    assert.equal(high.length, 3)
    assert.equal(AREA_BY_ID.sky_furnace.opsName, 'suite_furnace')
    assert.equal(AREA_BY_ID.frost_abyss.opsName, 'suite_frost')
    assert.equal(AREA_BY_ID.astral_domain.opsName, 'suite_astral')
    assert.equal(AREA_BY_ID.tribulation.opsName, 'suite_chaos')
    for (const area of high) {
      assert.equal(area.isDungeon, true)
      assert.equal(area.monsterIds.length, 5)
      const boss = MONSTERS[area.monsterIds[4]]
      assert.equal(boss.isBoss, true)
      assert.ok(boss.bossMechanic)
    }
    const mechanics = new Set(
      high.map((a) => MONSTERS[a.monsterIds[4]].bossMechanic)
    )
    assert.equal(mechanics.size, 3)
    assert.equal(AREA_BY_ID.sky_furnace.element, 'fire')
    assert.equal(AREA_BY_ID.frost_abyss.element, 'water')
    assert.equal(AREA_BY_ID.astral_domain.element, 'metal')

    // Deterministic 1~2 affixes per layer
    assert.deepEqual(getTribulationAffixes(1), ['enemy_regen'])
    assert.deepEqual(getTribulationAffixes(2), ['no_potion', 'haste_20'])
    assert.deepEqual(getTribulationAffixes(4), ['thick_shield', 'enemy_regen'])
    for (let layer = 1; layer <= 60; layer++) {
      const affixes = getTribulationAffixes(layer)
      assert.ok(affixes.length >= 1 && affixes.length <= 2)
      assert.equal(new Set(affixes).size, affixes.length)
      for (const id of affixes) assert.ok(TRIBULATION_AFFIXES[id])
    }

    // Smooth unbounded monster & reward scaling
    const m1 = getTribulationMonsterDef(1, 0)
    const m2 = getTribulationMonsterDef(2, 0)
    const m10 = getTribulationMonsterDef(10, 0)
    const m50 = getTribulationMonsterDef(50, 0)
    assert.ok(m2.maxHp > m1.maxHp)
    assert.ok(m10.maxHp > m2.maxHp)
    assert.ok(m2.maxHit > m1.maxHit)
    assert.ok(m10.maxHit > m2.maxHit)
    assert.ok(m10.xpReward > m1.xpReward)
    assert.ok(m50.maxHp > m10.maxHp)
    assert.ok(m50.maxHit > m10.maxHit)
    const r1 = getTribulationRewards(1)
    const r5 = getTribulationRewards(5)
    const r100 = getTribulationRewards(100)
    assert.ok(r5.crystals > r1.crystals && r5.stones > r1.stones)
    assert.ok(r100.crystals > r5.crystals && r100.stones > r5.stones)

    // Locked before blood realm clear
    const player = createInitialPlayerState(12000)
    const armory = createInitialArmoryState()
    const lockCombat = createInitialCombatState()
    assert.equal(enterCombatArea(player, lockCombat, 'tribulation', true, () => 0, armory), false)
    player.dungeonClears = 1
    player.tribulationLayer = 1

    // Layer 1 enemy_regen affix heals enemy over time
    const regenCombat = createInitialCombatState()
    assert.equal(enterCombatArea(player, regenCombat, 'tribulation', true, () => 0, armory), true)
    assert.deepEqual(regenCombat.tribulationAffixes, ['enemy_regen'])
    regenCombat.enemy!.hp = Math.floor(regenCombat.enemy!.maxHp / 2)
    regenCombat.enemy!.attackIntervalMs = 999_999
    regenCombat.playerAttackMs = 0
    const hpBefore = regenCombat.enemy!.hp
    tickCombat(player, regenCombat, 1000, 0, 13000, () => 0.99, armory)
    assert.ok(regenCombat.enemy!.hp > hpBefore)
    assert.ok(
      Math.abs(regenCombat.enemy!.hp - (hpBefore + regenCombat.enemy!.maxHp * 0.015)) < 1
    )

    // Layer 2: no_potion blocks potion auto-heal and haste_20 speeds the enemy by 20%
    player.tribulationLayer = 2
    const layer2Combat = createInitialCombatState()
    assert.equal(enterCombatArea(player, layer2Combat, 'tribulation', true, () => 0, armory), true)
    assert.deepEqual(layer2Combat.tribulationAffixes, ['no_potion', 'haste_20'])
    const baseDef = getTribulationMonsterDef(2, 0)
    assert.equal(
      layer2Combat.enemy!.attackIntervalMs,
      Math.max(1200, Math.round(baseDef.attackIntervalMs * 0.8))
    )
    const potPlayer = createInitialPlayerState(14000)
    potPlayer.dungeonClears = 1
    potPlayer.tribulationLayer = 2
    potPlayer.activePotion = { itemId: 'rejuvenate_pill', charges: 5 }
    potPlayer.foodSlot = null
    const potCombat = createInitialCombatState()
    assert.equal(enterCombatArea(potPlayer, potCombat, 'tribulation', true, () => 0, armory), true)
    potCombat.currentHp = 30
    potCombat.enemy!.attackIntervalMs = 500
    potCombat.enemy!.attackMs = 400
    potCombat.enemy!.maxHit = 1
    potCombat.enemy!.accuracy = 999999
    tickCombat(potPlayer, potCombat, 200, 0, 15000, () => 0.01, armory)
    assert.equal(potPlayer.activePotion?.charges, 5)

    // Layer 4 thick_shield reinforces shield
    player.tribulationLayer = 4
    const layer4Combat = createInitialCombatState()
    assert.equal(enterCombatArea(player, layer4Combat, 'tribulation', true, () => 0, armory), true)
    assert.ok(layer4Combat.tribulationAffixes.includes('thick_shield'))
    assert.ok(layer4Combat.enemy!.shieldBonusDr >= 0.1)

    // Defeat has no penalty: current layer & best layer remain unchanged
    player.tribulationLayer = 3
    player.tribulationBestLayer = 2
    player.foodSlot = null
    const loseCombat = createInitialCombatState()
    assert.equal(enterCombatArea(player, loseCombat, 'tribulation', true, () => 0, armory), true)
    loseCombat.currentHp = 1
    loseCombat.enemy!.attackIntervalMs = 500
    loseCombat.enemy!.attackMs = 400
    loseCombat.enemy!.accuracy = 999999
    loseCombat.enemy!.maxHit = 9999
    const lost = tickCombat(player, loseCombat, 200, 0, 16000, () => 0.01, armory)
    assert.equal(lost.defeated, true)
    assert.equal(player.tribulationLayer, 3)
    assert.equal(player.tribulationBestLayer, 2)

    // Clear 5 waves: best layer updates, current layer advances, rewards scale unbounded
    player.tribulationLayer = 3
    const winCombat = createInitialCombatState()
    assert.equal(enterCombatArea(player, winCombat, 'tribulation', true, () => 0, armory), true)
    assert.equal(winCombat.tribulationLayer, 3)
    const crystalsBefore = player.sourceCrystals
    const stonesBefore = player.spiritStones
    let cleared = false
    for (let wave = 0; wave < 5; wave++) {
      if (!winCombat.enemy) {
        tickCombat(player, winCombat, 2100, 0, 17000 + wave * 100, () => 0.01, armory)
      }
      assert.ok(winCombat.enemy)
      winCombat.enemy!.hp = 1
      winCombat.playerAttackMs = 999_999
      const res = tickCombat(player, winCombat, 10, 0, 18000 + wave * 100, () => 0.01, armory)
      if (res.dungeonCleared) cleared = true
    }
    assert.equal(cleared, true)
    assert.equal(player.tribulationBestLayer, 3)
    assert.equal(player.tribulationLayer, 4)
    const expectedRewards = getTribulationRewards(3)
    assert.equal(player.sourceCrystals, crystalsBefore + expectedRewards.crystals)
    assert.ok(player.spiritStones >= stonesBefore + expectedRewards.stones)
  })

  test('M3 opsDisguise content/actions/complex combat logs leak zero CJK characters', () => {
    const cjk = /[\u4e00-\u9fff]/
    for (const g of Object.values(GUARDIANS)) {
      assert.equal(cjk.test(g.opsName), false)
      assert.equal(cjk.test(g.descOps), false)
      assert.equal(cjk.test(g.unlockOps), false)
    }
    for (const a of Object.values(TRIBULATION_AFFIXES)) {
      assert.equal(cjk.test(a.nameOps), false)
      assert.equal(cjk.test(a.descOps), false)
    }
    for (const tier of Object.values(CHEST_TIER_META)) {
      assert.equal(cjk.test(tier.labelOps), false)
      assert.equal(cjk.test(tier.descOps), false)
    }
    for (const id of [
      'star_dust',
      'guardian_shard',
      'furnace_core',
      'frost_marrow',
      'astral_meteor',
      'bronze_bow',
      'iron_bow',
      'amethyst_bow',
      'thunder_talisman',
      'amethyst_talisman'
    ]) {
      assert.equal(cjk.test(getItemDisplayName(id, true)), false)
    }
    for (const recipe of [...SMITHING_RECIPES, ...ALCHEMY_RECIPES]) {
      assert.equal(cjk.test(recipe.opsName), false)
    }
    for (const role of Object.values(KIN_ROLE_META)) assert.equal(cjk.test(role.ops), false)
    for (const path of Object.values(KIN_PATH_META)) assert.equal(cjk.test(path.ops), false)

    const player = createInitialPlayerState(20000)
    player.settings.opsDisguise = true
    player.spiritStones = 10000
    player.inventory.crimson_berry = 100
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()
    const actions = [
      { type: 'guardian.setMain', guardianId: 'flame_qilin' },
      { type: 'guardian.unlock', guardianId: 'xuanwu_tortoise' },
      { type: 'guardian.upgrade', guardianId: 'flame_qilin' },
      { type: 'kin.recruit' },
      { type: 'kin.setRole', kinId: 'kin_recruit_1', role: 'disciple' },
      { type: 'kin.setRole', kinId: 'kin_recruit_1', role: 'assist' },
      { type: 'tribulation.setLayer', layer: 5 }
    ]
    for (const action of actions) {
      const res = applyGameAction(player, combat, action as never, 0, 21000, () => 0.5, armory)
      assert.equal(cjk.test(res.message ?? ''), false, `CJK in toast: ${res.message}`)
      for (const log of res.logs) {
        assert.equal(cjk.test(log.opsText), false, `CJK in log: ${log.opsText}`)
      }
    }

    // Gold chest open message/logs under disguise
    combat.pendingChests.push({ id: 'ops_gold', kind: 'dungeon', createdAt: 21000 })
    const chest = applyGameAction(player, combat, { type: 'chest.open', chestId: 'ops_gold' }, 0, 22000, () => 0.01, armory)
    assert.equal(cjk.test(chest.message ?? ''), false)
    for (const log of chest.logs) assert.equal(cjk.test(log.opsText), false)

    // Combat with guardian + disciple + chain + tribulation affixes logs
    player.dungeonClears = 1
    player.tribulationLayer = 4
    const warCombat = createInitialCombatState()
    applyGameAction(
      player,
      warCombat,
      { type: 'action.startCombat', areaId: 'tribulation', isDungeon: true },
      0,
      23000,
      () => 0.01,
      armory
    )
    armory.presets[0].discipleIds.forEach(() => {})
    const st = computeStats(player, warCombat.style, 0, armory)
    warCombat.enemy!.attackIntervalMs = 999_999
    warCombat.playerAttackMs = st.attackIntervalMs
    warCombat.playerBurst = 90
    warCombat.disciples.forEach((d) => {
      d.burst = 90
      d.attackMs = 2600
    })
    const warTick = tickCombat(player, warCombat, 5000, 0, 24000, () => 0.01, armory)
    for (const log of warTick.logs) {
      assert.equal(cjk.test(log.opsText), false, `CJK in combat log: ${log.opsText}`)
    }
    assert.equal(cjk.test(warCombat.tribulationAffixes.join(' ')), false)
  })
})

describe('Stage 5 M4 nurture, ascension, immortal bone & disguise', () => {
  test('core weapon 5-stage nurture checks cross-system inputs, daoHeart threshold, element switch and bonuses', () => {
    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    const added = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'immortal' })
    const weapon = added.item!
    assert.equal(setCoreWeapon(armory, weapon.uid).ok, true)

    // Missing daoHeart blocks stage 1
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, false)

    // Grant all materials + daoHeart threshold
    for (const def of NURTURE_STAGES) {
      for (const [matId, qty] of Object.entries(def.items)) {
        player.inventory[matId] = (player.inventory[matId] ?? 0) + qty
      }
    }
    player.daoHeart = 10

    // Before stage 2, element switching is locked
    assert.equal(setNurtureElement(armory, weapon.uid, 'fire').ok, false)

    // Stage 0 -> 1: burst +15%, daoHeart NOT deducted
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, true)
    assert.equal(weapon.nurtureStage, 1)
    assert.equal(player.daoHeart, 10)
    assert.equal(getCoreNurtureEffects(armory).burstDmgBonus, 0.15)

    // Stage 1 -> 2: unlock element switching
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, true)
    assert.equal(weapon.nurtureStage, 2)
    assert.equal(setNurtureElement(armory, weapon.uid, 'fire').ok, true)
    assert.equal(weapon.nurtureElement, 'fire')
    assert.equal(computeStats(player, 'attack', 0, armory).playerElement, 'fire')

    // Stage 2 -> 3: burst shield break + 10% hp shield
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, true)
    assert.equal(weapon.nurtureStage, 3)
    const b3 = computePlayerBurstEffect('melee', 100, 200, {
      burstDmgBonus: getCoreNurtureEffects(armory).burstDmgBonus,
      shieldBreakAndBonus: getCoreNurtureEffects(armory).shieldBreakAndBonus
    })
    assert.equal(b3.breakShield, true)
    assert.equal(b3.shield, 20)

    // Stage 3 -> 4: +10% total attack mul
    const before4 = computeStats(player, 'attack', 0, armory)
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, true)
    assert.equal(weapon.nurtureStage, 4)
    const after4 = computeStats(player, 'attack', 0, armory)
    assert.equal(after4.nurtureAtkBonus, 0.1)
    assert.ok(after4.maxHit >= before4.maxHit)

    // Stage 4 -> 5: burst +50% total & global +10%
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, true)
    assert.equal(weapon.nurtureStage, MAX_NURTURE_STAGE)
    const after5 = computeStats(player, 'attack', 0, armory)
    assert.equal(after5.nurtureBurstBonus, 0.5)
    assert.equal(after5.nurtureGlobalBonus, 0.1)
    assert.ok(after5.dr > after4.dr)
    assert.ok(after5.miningSpeedMul > after4.miningSpeedMul)
    // daoHeart still untouched after all 5 stages
    assert.equal(player.daoHeart, 10)
    // Cannot advance beyond stage 5
    assert.equal(advanceNurture(armory, player, weapon.uid).ok, false)
  })

  test('ascension rejects below Lv75 and preserves all permanent systems on prestige', () => {
    const player = createInitialPlayerState(1000)
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()
    const history = createInitialHistoryState()

    // Rejected below Lv75
    assert.equal(ascendPlayer(player, combat, 'sword', 2000).ok, false)

    // Setup maxed player state
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = xpForLevel(80)
    }
    player.skills.mining = { xp: 50000, poolXp: 1000 }
    player.skills.smithing = { xp: 40000, poolXp: 800 }
    player.mastery.copper_ore = 9999
    player.inventory.amethyst_ore = 50
    player.spiritStones = 99999
    player.sourceCrystals = 42
    player.daoHeart = 12
    player.spiritPower = 300
    player.dungeonClears = 5
    player.tribulationBestLayer = 7
    player.totalWorkChests = 15
    player.farmGolemUnlocked = true
    player.farm[0] = { cropId: 'crimson_berry', progress: 10, target: 16, ready: false, lastCropId: 'crimson_berry' }
    player.techniques = ['sword_heart']
    player.codex.gear.push('bronze_sword')
    player.action = { kind: 'combat', areaId: 'forest', isDungeon: false }
    combat.areaId = 'forest'
    combat.currentHp = 250

    const sword = addGearToArmory(armory, player, { defId: 'amethyst_sword', quality: 'immortal', star: 4 } as never).item!
    sword.star = 4
    sword.nurtureStage = 5
    sword.nurtureElement = 'water'
    armory.goldPityCount = 17
    armory.guardians.xuanwu_tortoise = { unlocked: true, tier: 4 }
    history.records.push({
      workspaceListId: 'ws-1',
      name: 'wt-1',
      branch: 'main',
      path: '/repo/1',
      focusMinutes: 120,
      chestsEarned: 3,
      crystalsEarned: 6,
      archivedAt: 1000
    })
    archiveWorktreeRecord(player, history, {
      workspaceListId: 'ws-2',
      name: 'wt-2',
      branch: 'main',
      path: '/repo/2',
      focusMinutes: 60,
      chestsEarned: 1
    }, 1500, armory)
    const crystalsBeforeAscend = player.sourceCrystals

    const res = applyGameAction(player, combat, { type: 'ascension.ascend', path: 'sword' }, 0, 5000, () => 0.5, armory)
    assert.equal(res.ok, true)

    // Cleared fields
    assert.equal(player.skills.mining.xp, 0)
    assert.equal(player.skills.mining.poolXp, 0)
    assert.equal(player.skills.smithing.xp, 0)
    assert.equal(player.combatSkills.attack.xp, 0)
    assert.equal(player.combatSkills.hitpoints.xp, xpForLevel(10))
    assert.equal(combat.currentHp, 100)
    assert.equal(Object.keys(player.mastery).length, 0)
    assert.equal(player.inventory.amethyst_ore, undefined)
    assert.equal(player.inventory.seed_crimson_berry, 4)
    assert.equal(player.inventory.seed_gold_rice, 2)
    assert.equal(player.inventory.spirit_fruit_cake, 8)
    assert.equal(player.spiritStones, 50)
    assert.equal(player.farm[0].cropId, null)
    assert.equal(player.farmGolemUnlocked, true)
    assert.equal(player.action.kind, 'idle')
    assert.equal(player.techniques.length, 0)

    // Preserved fields (zero loss)
    assert.equal(player.ascensionCount, 1)
    assert.equal(player.ascensionPath, 'sword')
    assert.equal(player.sourceCrystals, crystalsBeforeAscend)
    assert.equal(player.daoHeart, 12)
    assert.equal(player.spiritPower, 300)
    assert.equal(player.dungeonClears, 5)
    assert.equal(player.tribulationBestLayer, 7)
    assert.equal(player.totalWorkChests, 15)
    assert.ok(player.codex.gear.includes('bronze_sword'))
    assert.equal(armory.items[0].star, 4)
    assert.equal(armory.items[0].nurtureStage, 5)
    assert.equal(armory.items[0].nurtureElement, 'water')
    assert.equal(armory.guardians.xuanwu_tortoise.tier, 4)
    assert.equal(armory.goldPityCount, 17)
    assert.equal(armory.kin.length, 1)
    assert.equal(history.records.length, 2)

    // Immortal bone diminishing cap
    assert.equal(immortalBoneXpBonus(0), 0)
    assert.equal(immortalBoneXpBonus(1), 0.05)
    assert.equal(immortalBoneXpBonus(2), 0.1)
    assert.equal(immortalBoneXpBonus(3), 0.15)
    assert.ok(immortalBoneXpBonus(10) > 0.15 && immortalBoneXpBonus(10) < IMMORTAL_BONE_CAP)
    assert.ok(immortalBoneXpBonus(1000) <= IMMORTAL_BONE_CAP)

    // 4 ascension paths bonuses
    assert.equal(ASCENSION_PATH_LIST.length, 4)
    assert.equal(getAscensionPathBonuses('sword').combatAtkMul, 0.12)
    assert.equal(getAscensionPathBonuses('alchemy').alchemySpeedBonus, 0.12)
    assert.equal(getAscensionPathBonuses('craft').preserveBonus, 0.05)
    assert.equal(getAscensionPathBonuses('array').normalAuraBonus, 0.15)
    assert.equal(getAscensionPathBonuses('array').magnaAuraBonus, 0.15)
  })

  test('M4 nurture/ascension opsDisguise leaks zero CJK characters', () => {
    const cjk = /[\u4e00-\u9fff]/
    for (const st of NURTURE_STAGES) {
      assert.equal(cjk.test(st.nameOps), false)
      assert.equal(cjk.test(st.descOps), false)
    }
    for (const p of Object.values(ASCENSION_PATHS)) {
      assert.equal(cjk.test(p.nameOps), false)
      assert.equal(cjk.test(p.descOps), false)
    }
    const player = createInitialPlayerState(1000)
    player.settings.opsDisguise = true
    const combat = createInitialCombatState()
    const armory = createInitialArmoryState()
    const w = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'common' }).item!
    const r1 = applyGameAction(player, combat, { type: 'nurture.advance', uid: w.uid }, 0, 1000, () => 0.5, armory)
    const r2 = applyGameAction(player, combat, { type: 'nurture.setElement', uid: w.uid, element: 'fire' }, 0, 1000, () => 0.5, armory)
    const r3 = applyGameAction(player, combat, { type: 'ascension.ascend', path: 'sword' }, 0, 1000, () => 0.5, armory)
    assert.equal(cjk.test(r1.message ?? ''), false)
    assert.equal(cjk.test(r2.message ?? ''), false)
    assert.equal(cjk.test(r3.message ?? ''), false)
    assert.equal(ASCENSION_LEVEL_REQ, 75)
  })
})

describe('Core loop: combat loot, quality tiers & auto salvage', () => {
  test('every monster drops gear and enhancement materials at generous rates', () => {
    const requiredMaterials = [
      'copper_ore',
      'iron_ore',
      'amethyst_ore',
      'star_core',
      'spirit_gem',
      'rune_stone',
      'amethyst_shard',
      'star_dust'
    ]
    const allMaterialDrops = new Set<string>()
    const gearSlots = new Set<string>()
    const weaponClasses = new Set<string>()
    const wildIds = new Set<string>([
      ...AREA_BY_ID.forest.monsterIds,
      ...AREA_BY_ID.mine_ruins.monsterIds
    ])
    const guardIds = new Set<string>([
      ...AREA_BY_ID.blood_realm.monsterIds,
      ...AREA_BY_ID.sky_furnace.monsterIds,
      ...AREA_BY_ID.frost_abyss.monsterIds,
      ...AREA_BY_ID.astral_domain.monsterIds
    ].filter((id) => !MONSTERS[id].isBoss))

    for (const def of Object.values(MONSTERS)) {
      assert.ok((def.gearDrops ?? []).length >= 1, `${def.id} missing gearDrops`)
      const gearChance = (def.gearDrops ?? []).reduce((sum, d) => sum + d.chance, 0)
      if (wildIds.has(def.id)) {
        assert.ok(
          gearChance >= 0.25 && gearChance <= 0.45,
          `${def.id} wild gear chance ${gearChance}`
        )
      } else if (guardIds.has(def.id)) {
        assert.ok(
          gearChance >= 0.5 && gearChance <= 0.66,
          `${def.id} guard gear chance ${gearChance}`
        )
      }
      if (def.isBoss) {
        assert.equal(def.gearDrops![0].chance, 1, `${def.id} boss must guarantee gear`)
        assert.ok(def.gearDrops!.length <= 2, `${def.id} boss drops 1-2 gear`)
      }
      for (const drop of def.gearDrops ?? []) {
        const gdef = getItemDef(drop.itemId)
        assert.equal(gdef?.category, 'gear', `${def.id} drop ${drop.itemId} is not gear`)
        if (gdef?.slot) gearSlots.add(gdef.slot)
        if (gdef?.slot === 'weapon' && gdef.combatClass) weaponClasses.add(gdef.combatClass)
      }
      for (const drop of def.drops) {
        const itemDef = getItemDef(drop.itemId)
        assert.ok(itemDef, `${def.id} unknown drop ${drop.itemId}`)
        if (
          itemDef?.category === 'ore' ||
          itemDef?.category === 'gem' ||
          itemDef?.category === 'material'
        ) {
          allMaterialDrops.add(drop.itemId)
        }
      }
    }
    for (const slot of ['weapon', 'helmet', 'armor', 'shield', 'boots', 'accessory']) {
      assert.ok(gearSlots.has(slot), `missing gear slot drop: ${slot}`)
    }
    for (const cc of ['melee', 'ranged', 'magic']) {
      assert.ok(weaponClasses.has(cc), `missing weapon class drop: ${cc}`)
    }
    for (const mat of requiredMaterials) {
      assert.ok(allMaterialDrops.has(mat), `missing material drop: ${mat}`)
    }
    for (const isBoss of [false, true]) {
      const tdef = getTribulationMonsterDef(8, isBoss ? 4 : 0)
      assert.ok((tdef.gearDrops ?? []).length >= 1)
      if (isBoss) assert.equal(tdef.gearDrops![0].chance, 1)
      const ids = tdef.drops.map((d) => d.itemId)
      assert.ok(ids.includes('star_dust'))
      assert.ok(ids.includes('rune_stone'))
      assert.ok(ids.includes('star_core'))
    }
  })

  test('rollCombatQualityTier scales by level, boss flag and tribulation layer', () => {
    const sample = (level: number, boss: boolean, layer: number, seed: number) => {
      const rng = createSeededRng({ rngSeed: seed })
      const counts: Record<string, number> = { common: 0, spirit: 0, treasure: 0, immortal: 0 }
      const n = 6000
      for (let i = 0; i < n; i++) {
        counts[rollCombatQualityTier(level, boss, layer, rng)] += 1
      }
      return {
        common: counts.common / n,
        spirit: counts.spirit / n,
        treasure: counts.treasure / n,
        immortal: counts.immortal / n
      }
    }
    const low = sample(5, false, 0, 11)
    const mid = sample(20, false, 0, 11)
    const midBoss = sample(34, true, 0, 11)
    const high = sample(55, false, 0, 11)
    const highBoss = sample(72, true, 0, 11)
    const deep = sample(60, false, 30, 11)
    assert.ok(low.common > 0.78 && low.spirit > 0.05 && low.treasure < 0.05)
    assert.equal(low.immortal, 0)
    assert.ok(mid.spirit > low.spirit && mid.treasure > low.treasure)
    assert.ok(midBoss.immortal > 0.02)
    assert.ok(high.treasure + high.immortal > mid.treasure + mid.immortal)
    assert.ok(highBoss.immortal > midBoss.immortal)
    assert.ok(deep.treasure + deep.immortal > high.treasure + high.immortal)
  })

  test('combat kill drops quality gear into armory, registers codex and logs bilingually', () => {
    const player = createInitialPlayerState(1000)
    player.settings.opsDisguise = true
    const armory = createInitialArmoryState()
    const combat = createInitialCombatState()
    assert.equal(enterCombatArea(player, combat, 'forest', false, () => 0, armory), true)
    combat.enemy!.hp = 1
    combat.enemy!.attackMs = 0
    combat.enemy!.attackIntervalMs = 999_999
    combat.playerAttackMs = 999_999
    const res = tickCombat(player, combat, 10, 0, 2000, () => 0, armory)
    assert.equal(res.killed, true)
    assert.ok(armory.items.length >= 3)
    assert.ok(armory.items.every((it) => it.quality === 'treasure'))
    for (const it of armory.items) {
      assert.ok(player.codex.gear.includes(it.defId), `codex missing ${it.defId}`)
    }
    const lootLogs = res.logs.filter((l) => l.kind === 'loot')
    assert.ok(lootLogs.some((l) => /击败/.test(l.text) && /\[稀有\]/.test(l.text)))
    assert.ok(lootLogs.some((l) => /^cleared mob_slime:/.test(l.opsText) && /\[t2\]/.test(l.opsText)))
    for (const log of lootLogs) {
      assert.equal(/[\u4e00-\u9fff]/.test(log.opsText), false, `CJK in ops log: ${log.opsText}`)
    }
    assert.equal(getGearDropDisplayName('iron_sword', 'spirit', false), '[精良]精铁剑')
    assert.equal(getGearDropDisplayName('iron_sword', 'spirit', true), '[t1]wpn_iron')
    assert.equal(getGearDropDisplayName('bronze_sword', 'common', false), '[普通]青铜剑')
    assert.equal(getGearDropDisplayName('bronze_sword', 'common', true), '[t0]wpn_bronze')
  })

  test('autoSalvageTier off/common/spirit filters drops & chests while manual forge stays intact', () => {
    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    player.settings.autoSalvageTier = 'off'
    let res = addGearToArmory(
      armory,
      player,
      { defId: 'bronze_sword', quality: 'common' },
      1000,
      { applyAutoSalvage: true }
    )
    assert.ok(res.item)
    assert.equal(res.autoSalvaged, undefined)

    player.settings.autoSalvageTier = 'common'
    const ingotsBefore = player.inventory.bronze_ingot ?? 0
    const runesBefore = player.inventory.rune_stone ?? 0
    const crystalsBefore = player.sourceCrystals
    res = addGearToArmory(
      armory,
      player,
      { defId: 'bronze_sword', quality: 'common' },
      1000,
      { applyAutoSalvage: true }
    )
    assert.equal(res.item, null)
    assert.equal(res.autoSalvaged, true)
    assert.equal(armory.items.length, 1)
    assert.equal(player.inventory.bronze_ingot, ingotsBefore + 1)
    assert.equal(player.inventory.rune_stone, runesBefore + 1)
    assert.equal(player.sourceCrystals, crystalsBefore + 1)
    assert.match(res.logs[0].text, /自动分解/)
    assert.equal(/[\u4e00-\u9fff]/.test(res.logs[0].opsText), false)

    res = addGearToArmory(
      armory,
      player,
      { defId: 'bronze_sword', quality: 'spirit' },
      1000,
      { applyAutoSalvage: true }
    )
    assert.ok(res.item)

    player.settings.autoSalvageTier = 'spirit'
    const runesBeforeSpirit = player.inventory.rune_stone ?? 0
    res = addGearToArmory(
      armory,
      player,
      { defId: 'bronze_sword', quality: 'spirit' },
      1000,
      { applyAutoSalvage: true }
    )
    assert.equal(res.item, null)
    assert.equal(res.autoSalvaged, true)
    assert.equal(player.inventory.rune_stone, runesBeforeSpirit + 2)
    res = addGearToArmory(
      armory,
      player,
      { defId: 'bronze_sword', quality: 'treasure' },
      1000,
      { applyAutoSalvage: true }
    )
    assert.ok(res.item)

    // Direct forge outputs must never trigger auto-salvage.
    const forgePlayer = createInitialPlayerState(1000)
    forgePlayer.settings.autoSalvageTier = 'common'
    forgePlayer.skills.smithing.xp = XP_TABLE[10]
    forgePlayer.inventory.bronze_ingot = 2
    const forgeArmory = createInitialArmoryState()
    applyGameAction(
      forgePlayer,
      createInitialCombatState(),
      { type: 'action.startSkill', skill: 'smithing', recipeId: 'bronze_sword' },
      0,
      1000,
      () => 0.99,
      forgeArmory
    )
    tickSkillLoop(forgePlayer, 3000, 0, () => 0.5, forgeArmory)
    assert.equal(forgeArmory.items.length, 1)
    assert.equal(forgeArmory.items[0].quality, 'common')

    // Combat drops of common gear auto-salvage into materials, rune stones and stardust.
    const battlePlayer = createInitialPlayerState(1000)
    battlePlayer.settings.autoSalvageTier = 'common'
    const battleArmory = createInitialArmoryState()
    const battleCombat = createInitialCombatState()
    assert.equal(enterCombatArea(battlePlayer, battleCombat, 'forest', false, () => 0, battleArmory), true)
    battleCombat.enemy!.hp = 1
    battleCombat.enemy!.attackIntervalMs = 999_999
    battleCombat.playerAttackMs = 999_999
    let seqCall = 0
    const seqRng = () => {
      const i = seqCall++
      // calls: hit, damage, stones, 10 material rolls, then (chance, qty, quality)*3
      if (i >= 13 && (i - 13) % 3 === 2) return 0.99
      return 0
    }
    const battleRes = tickCombat(battlePlayer, battleCombat, 10, 0, 2000, seqRng, battleArmory)
    assert.equal(battleRes.killed, true)
    assert.equal(battleArmory.items.length, 0)
    assert.ok((battlePlayer.inventory.bronze_ingot ?? 0) > 0)
    assert.ok((battlePlayer.inventory.rune_stone ?? 0) > 0)
    assert.ok(battlePlayer.sourceCrystals > 0)
    assert.ok(battleRes.logs.some((l) => /auto-salvaged/.test(l.opsText)))
    for (const log of battleRes.logs) {
      assert.equal(/[\u4e00-\u9fff]/.test(log.opsText), false, `CJK in combat ops log: ${log.opsText}`)
    }

    // Chest gear also respects auto-salvage.
    const chestPlayer = createInitialPlayerState(1000)
    chestPlayer.settings.autoSalvageTier = 'common'
    const chestCombat = createInitialCombatState()
    chestCombat.pendingChests.push({ id: 'dng_auto', kind: 'dungeon', createdAt: 1000 })
    const chestArmory = createInitialArmoryState()
    const opened = openChest(chestPlayer, chestCombat, 'dng_auto', () => 0.99, chestArmory)
    assert.ok(opened)
    assert.equal(chestArmory.items.length, 0)
    assert.ok((chestPlayer.inventory.amethyst_ingot ?? 0) > 0)
    assert.ok((chestPlayer.inventory.rune_stone ?? 0) > 0)
    assert.ok(opened.logs.some((l) => /auto-salvaged/.test(l.opsText)))
    for (const log of opened.logs) {
      assert.equal(/[\u4e00-\u9fff]/.test(log.opsText), false)
    }
  })
})

describe('Forge workshop: rarity up, material breakthrough & reforge', () => {
  test('upgradeQuality steps common->spirit->treasure->immortal, preserves stars and raises stage_hook floor', () => {
    assert.deepEqual(QUALITY_ORDER, ['common', 'spirit', 'treasure', 'immortal'])
    const bronzeMid = getQualityUpgradeCost('bronze_sword', 'spirit')!
    const ironMid = getQualityUpgradeCost('iron_sword', 'spirit')!
    const amethystMid = getQualityUpgradeCost('amethyst_sword', 'spirit')!
    assert.ok(amethystMid.gold > ironMid.gold && ironMid.gold > bronzeMid.gold)
    const immortalCost = getQualityUpgradeCost('amethyst_sword', 'treasure')!
    assert.ok(immortalCost.materials.amethyst_shard > 0)
    assert.ok(immortalCost.materials.star_dust > 0)
    assert.ok(immortalCost.gold > getQualityUpgradeCost('amethyst_sword', 'spirit')!.gold)
    assert.equal(getQualityUpgradeCost('iron_sword', 'immortal'), null)
    assert.equal(getGearMetalTier('bronze_sword'), 'bronze')
    assert.equal(getGearMetalTier('iron_bow'), 'iron')
    assert.equal(getGearMetalTier('amethyst_talisman'), 'amethyst')

    const player = createInitialPlayerState(1000)
    player.spiritStones = 100_000
    player.inventory = {
      iron_ingot: 30,
      spirit_gem: 10,
      rune_stone: 30,
      amethyst_shard: 10,
      star_dust: 10
    }
    const armory = createInitialArmoryState()
    const item = addGearToArmory(armory, player, {
      defId: 'iron_sword',
      quality: 'common',
      variantId: 'spirit_gem'
    }).item!
    item.star = 2
    item.skillLv = 1
    assert.equal(setCoreWeapon(armory, item.uid).ok, true)
    const xpBefore = player.skills.smithing.xp
    const poolBefore = player.skills.smithing.poolXp

    let res = upgradeGearQuality(armory, player, item.uid)
    assert.equal(res.ok, true)
    assert.equal(item.quality, 'spirit')
    assert.equal(item.star, 2)
    assert.equal(item.variantId, 'spirit_gem')
    assert.equal(item.skillLv, 3)
    assert.equal(armory.presets[0].coreWeaponUid, item.uid)
    assert.equal(player.equipment.weapon, makeItemVariant('iron_sword', 'spirit'))
    assert.equal(player.inventory.iron_ingot, 28)
    assert.equal(player.inventory.spirit_gem, 9)
    assert.equal(player.inventory.rune_stone, 29)
    assert.equal(player.spiritStones, 100_000 - 80)

    res = upgradeGearQuality(armory, player, item.uid)
    assert.equal(res.ok, true)
    assert.equal(item.quality, 'treasure')
    assert.equal(item.star, 2)
    assert.equal(item.skillLv, 5)
    assert.equal(player.inventory.iron_ingot, 24)
    assert.equal(player.inventory.rune_stone, 27)
    assert.equal(player.spiritStones, 100_000 - 80 - 280)

    res = upgradeGearQuality(armory, player, item.uid)
    assert.equal(res.ok, true)
    assert.equal(item.quality, 'immortal')
    assert.equal(item.star, 2)
    assert.equal(item.skillLv, 7)
    assert.equal(player.inventory.iron_ingot, 18)
    assert.equal(player.inventory.spirit_gem, 4)
    assert.equal(player.inventory.rune_stone, 23)
    assert.equal(player.inventory.amethyst_shard, 8)
    assert.equal(player.inventory.star_dust, 9)
    assert.equal(player.spiritStones, 100_000 - 80 - 280 - 900)
    assert.ok(player.skills.smithing.xp > xpBefore)
    assert.ok(player.skills.smithing.poolXp > poolBefore)
    assert.ok(res.zhMessage.includes('升品成功'))
    assert.equal(/[\u4e00-\u9fff]/.test(res.opsMessage), false)

    const maxed = upgradeGearQuality(armory, player, item.uid)
    assert.equal(maxed.ok, false)
    assert.equal(item.quality, 'immortal')

    // Worn non-weapon slots follow the upgraded variant key too.
    const armorItem = addGearToArmory(armory, player, {
      defId: 'iron_armor',
      quality: 'common'
    }).item!
    player.equipment.armor = 'iron_armor'
    const armorUp = upgradeGearQuality(armory, player, armorItem.uid)
    assert.equal(armorUp.ok, true)
    assert.equal(player.equipment.armor, makeItemVariant('iron_armor', 'spirit'))

    const poor = createInitialPlayerState(1000)
    poor.settings.opsDisguise = true
    poor.inventory.iron_ingot = 1
    const poorArmory = createInitialArmoryState()
    const poorItem = addGearToArmory(poorArmory, poor, {
      defId: 'iron_sword',
      quality: 'common'
    }).item!
    const actionRes = applyGameAction(
      poor,
      createInitialCombatState(),
      { type: 'armory.upgradeQuality', uid: poorItem.uid },
      0,
      1000,
      () => 0.5,
      poorArmory
    )
    assert.equal(actionRes.ok, false)
    assert.equal(poorItem.quality, 'common')
    assert.equal(/[\u4e00-\u9fff]/.test(actionRes.message ?? ''), false)
  })

  test('material breakthrough tempers 0* -> 4* with escalating ingot/rune/stardust/shard costs', () => {
    const player = createInitialPlayerState(1000)
    player.inventory = {
      iron_ingot: 100,
      rune_stone: 100,
      star_dust: 100,
      spirit_gem: 100,
      amethyst_shard: 100
    }
    const armory = createInitialArmoryState()
    const item = addGearToArmory(armory, player, {
      defId: 'iron_sword',
      quality: 'spirit'
    }).item!
    const xpBefore = player.skills.smithing.xp
    for (let star = 0; star < 4; star++) {
      const cost = getTemperMaterialCost(item.defId, star)!
      const before = { ...player.inventory }
      const res = temperGearWithMaterials(armory, player, item.uid)
      assert.equal(res.ok, true)
      assert.equal(item.star, star + 1)
      for (const [id, qty] of Object.entries(cost.materials)) {
        assert.equal(player.inventory[id] ?? 0, (before[id] ?? 0) - qty, `cost ${id}`)
      }
      assert.equal(/[\u4e00-\u9fff]/.test(res.opsMessage), false)
    }
    assert.ok((player.inventory.spirit_gem ?? 0) < 100)
    assert.ok((player.inventory.amethyst_shard ?? 0) < 100)
    assert.ok(player.skills.smithing.xp > xpBefore)
    assert.equal(temperGearWithMaterials(armory, player, item.uid).ok, false)

    // Reducer falls back to materials when no same-name fodder exists, and honors explicit useMaterials.
    const p2 = createInitialPlayerState(1000)
    p2.settings.opsDisguise = true
    p2.inventory = {
      iron_ingot: 20,
      rune_stone: 20,
      star_dust: 20,
      spirit_gem: 20,
      amethyst_shard: 20
    }
    const a2 = createInitialArmoryState()
    const target = addGearToArmory(a2, p2, { defId: 'iron_sword', quality: 'common' }).item!
    const fallback = applyGameAction(
      p2,
      createInitialCombatState(),
      { type: 'armory.temper', targetUid: target.uid },
      0,
      1000,
      () => 0.5,
      a2
    )
    assert.equal(fallback.ok, true)
    assert.equal(target.star, 1)
    assert.equal(/[\u4e00-\u9fff]/.test(fallback.message ?? ''), false)

    const fodder = addGearToArmory(a2, p2, { defId: 'iron_sword', quality: 'common' }).item!
    const explicit = applyGameAction(
      p2,
      createInitialCombatState(),
      { type: 'armory.temper', targetUid: target.uid, useMaterials: true },
      0,
      1000,
      () => 0.5,
      a2
    )
    assert.equal(explicit.ok, true)
    assert.equal(target.star, 2)
    assert.equal(a2.items.some((it) => it.uid === fodder.uid), true)
  })

  test('reforgeVariant maps aux materials to grid kinds, resets with null, rejects exotic gear', () => {
    const player = createInitialPlayerState(1000)
    player.inventory = {
      rune_stone: 20,
      spirit_gem: 1,
      iron_ore: 2,
      amethyst_shard: 1,
      rejuv_herb: 1,
      crimson_berry: 1
    }
    const armory = createInitialArmoryState()
    const sword = addGearToArmory(armory, player, { defId: 'iron_sword', quality: 'common' }).item!
    const cases: [string, string][] = [
      ['spirit_gem', 'dr'],
      ['iron_ore', 'atk'],
      ['amethyst_shard', 'atk'],
      ['rejuv_herb', 'regen'],
      ['crimson_berry', 'haste']
    ]
    const xpBefore = player.skills.smithing.xp
    let runes = 20
    for (const [aux, expectedKind] of cases) {
      const res = reforgeGearVariant(armory, player, sword.uid, aux)
      assert.equal(res.ok, true)
      assert.equal(sword.variantId, aux)
      assert.equal(getGridSkillForGear(sword.defId, sword.variantId).kind, expectedKind)
      runes -= 2
      assert.equal(player.inventory.rune_stone, runes)
      assert.equal(/[\u4e00-\u9fff]/.test(res.opsMessage), false)
    }
    const reset = reforgeGearVariant(armory, player, sword.uid, null)
    assert.equal(reset.ok, true)
    assert.equal(sword.variantId, null)
    assert.equal(getGridSkillForGear(sword.defId, null).kind, 'atk')
    assert.equal(player.inventory.rune_stone, runes - 2)
    assert.ok(player.skills.smithing.xp > xpBefore)

    const missingAux = reforgeGearVariant(armory, player, sword.uid, 'spirit_gem')
    assert.equal(missingAux.ok, false)
    const ex = addGearToArmory(armory, player, { defId: 'ex_chaos_sword', quality: 'common' }).item!
    const exRes = reforgeGearVariant(armory, player, ex.uid, 'iron_ore')
    assert.equal(exRes.ok, false)
    assert.equal(ex.variantId, null)
    assert.equal(/[\u4e00-\u9fff]/.test(exRes.opsMessage), false)

    player.settings.opsDisguise = true
    const action = applyGameAction(
      player,
      createInitialCombatState(),
      { type: 'armory.reforgeVariant', uid: sword.uid, auxItemId: 'iron_ore' },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(action.ok, true)
    assert.equal(sword.variantId, 'iron_ore')
    assert.equal(/[\u4e00-\u9fff]/.test(action.message ?? ''), false)
  })
})

describe('Hero loadout: equip best, slot equip, auto grid & boss readiness', () => {
  test('equipBest chars all 6 slots (including legacy inventory gear) and equipSlot switches slots safely', () => {
    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    const weakSword = addGearToArmory(armory, player, { defId: 'bronze_sword', quality: 'common' }).item!
    const bestSword = addGearToArmory(armory, player, { defId: 'iron_sword', quality: 'spirit' }).item!
    assert.equal(setGridSlot(armory, 0, bestSword.uid).ok, true)
    const amethystArmor = addGearToArmory(armory, player, { defId: 'amethyst_armor', quality: 'common' }).item!
    addGearToArmory(armory, player, { defId: 'iron_armor', quality: 'common' })
    addGearToArmory(armory, player, { defId: 'iron_helmet', quality: 'common' })
    const amethystHelmet = addGearToArmory(armory, player, { defId: 'amethyst_helmet', quality: 'spirit' }).item!
    addGearToArmory(armory, player, { defId: 'amethyst_shield', quality: 'common' })
    addGearToArmory(armory, player, { defId: 'amethyst_boots', quality: 'common' })
    addGearToArmory(armory, player, { defId: 'amethyst_jade', quality: 'common' })
    player.inventory.bronze_jade__immortal = 1

    const res = equipBestGear(armory, player)
    assert.equal(res.ok, true)
    assert.match(res.zhMessage, /已一键换装 6 个槽位/)
    assert.equal(armory.presets[0].coreWeaponUid, bestSword.uid)
    assert.equal(armory.presets[0].gridUids[0], null)
    assert.equal(player.equipment.weapon, makeItemVariant('iron_sword', 'spirit'))
    assert.equal(player.equipment.armor, makeItemVariant('amethyst_armor', 'common'))
    assert.equal(player.equipment.helmet, makeItemVariant('amethyst_helmet', 'spirit'))
    assert.equal(player.equipment.shield, makeItemVariant('amethyst_shield', 'common'))
    assert.equal(player.equipment.boots, makeItemVariant('amethyst_boots', 'common'))
    assert.equal(player.equipment.accessory, 'bronze_jade__immortal')
    assert.equal(/[\u4e00-\u9fff]/.test(res.opsMessage), false)

    const stable = equipBestGear(armory, player)
    assert.equal(stable.ok, true)
    assert.equal(stable.zhMessage, '当前已是最佳配装')
    assert.equal(/[\u4e00-\u9fff]/.test(stable.opsMessage), false)

    const combat = createInitialCombatState()
    const clearedArmor = applyGameAction(
      player,
      combat,
      { type: 'armory.equipSlot', slot: 'armor', uid: null },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(clearedArmor.ok, true)
    assert.equal(player.equipment.armor, null)

    const equippedArmor = applyGameAction(
      player,
      combat,
      { type: 'armory.equipSlot', slot: 'armor', uid: amethystArmor.uid },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(equippedArmor.ok, true)
    assert.equal(player.equipment.armor, makeItemVariant('amethyst_armor', 'common'))

    const wrongSlot = equipSlotGear(armory, player, 'weapon', amethystArmor.uid)
    assert.equal(wrongSlot.ok, false)

    const weaponSwitch = applyGameAction(
      player,
      combat,
      { type: 'armory.equipSlot', slot: 'weapon', uid: weakSword.uid },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(weaponSwitch.ok, true)
    assert.equal(armory.presets[0].coreWeaponUid, weakSword.uid)
    assert.equal(player.equipment.weapon, 'bronze_sword')

    const helmetSwitch = applyGameAction(
      player,
      combat,
      { type: 'armory.equipSlot', slot: 'helmet', uid: amethystHelmet.uid },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(helmetSwitch.ok, true)
    assert.equal(player.equipment.helmet, makeItemVariant('amethyst_helmet', 'spirit'))

    player.settings.opsDisguise = true
    const opsClear = applyGameAction(
      player,
      combat,
      { type: 'armory.equipSlot', slot: 'weapon', uid: null },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(opsClear.ok, true)
    assert.equal(armory.presets[0].coreWeaponUid, null)
    assert.equal(player.equipment.weapon, null)
    assert.equal(/[\u4e00-\u9fff]/.test(opsClear.message ?? ''), false)
  })

  test('autoBuildGrid fills 9 slots by strategy without duplicating core weapon', () => {
    const player = createInitialPlayerState(1000)
    const armory = createInitialArmoryState()
    const defs = [
      'bronze_sword',
      'bronze_armor',
      'bronze_shield',
      'bronze_boots',
      'bronze_jade',
      'bronze_helmet',
      'amethyst_sword',
      'amethyst_armor',
      'amethyst_boots',
      'amethyst_jade',
      'ex_chaos_sword',
      'ex_breaker_spear',
      'ex_twin_blades',
      'ex_void_charm'
    ]
    for (const defId of defs) {
      addGearToArmory(armory, player, { defId, quality: 'spirit' })
    }
    const core = armory.items.find((it) => it.defId === 'bronze_sword')!
    assert.equal(setCoreWeapon(armory, core.uid).ok, true)
    player.settings.opsDisguise = true

    const dps = applyGameAction(
      player,
      createInitialCombatState(),
      { type: 'armory.autoBuildGrid', strategy: 'dps' },
      0,
      1000,
      () => 0.5,
      armory
    )
    assert.equal(dps.ok, true)
    assert.equal(/[\u4e00-\u9fff]/.test(dps.message ?? ''), false)
    const dpsGrid = armory.presets[0].gridUids.slice()
    assert.equal(dpsGrid.length, 9)
    assert.ok(dpsGrid.every((uid) => uid !== null))
    assert.equal(dpsGrid.includes(core.uid), false)
    assert.equal(new Set(dpsGrid).size, 9)
    const dpsItems = dpsGrid.map((uid) => armory.items.find((it) => it.uid === uid)!)
    const dpsZones = new Set(dpsItems.map((it) => getGearZone(it.defId)))
    assert.ok(dpsZones.has('normal') && dpsZones.has('magna') && dpsZones.has('ex'))

    const tank = autoBuildGrid(armory, 'tank')
    assert.equal(tank.ok, true)
    const tankItems = armory.presets[0].gridUids
      .filter((uid): uid is string => Boolean(uid))
      .map((uid) => armory.items.find((it) => it.uid === uid)!)
    const tankKinds = new Set(tankItems.map((it) => getGridSkillForGear(it.defId, it.variantId).kind))
    assert.ok(tankKinds.has('dr') && tankKinds.has('regen') && tankKinds.has('shieldBreak'))
    assert.equal(armory.presets[0].gridUids.includes(core.uid), false)

    const speed = autoBuildGrid(armory, 'speed')
    assert.equal(speed.ok, true)
    const speedItems = armory.presets[0].gridUids
      .filter((uid): uid is string => Boolean(uid))
      .map((uid) => armory.items.find((it) => it.uid === uid)!)
    const speedKinds = new Set(
      speedItems.map((it) => getGridSkillForGear(it.defId, it.variantId).kind)
    )
    assert.ok(speedKinds.has('haste') && speedKinds.has('loot'))
    assert.equal(/[\u4e00-\u9fff]/.test(speed.opsMessage), false)

    assert.equal(autoBuildGrid(armory, 'nope' as never).ok, false)
  })

  test('boss mechanics counter builds: shield DR, flame burn, frost chill and star judgment', () => {
    for (const hint of Object.values(BOSS_MECHANIC_HINTS)) {
      assert.equal(/[\u4e00-\u9fff]/.test(hint.ops), false)
      assert.ok(hint.zh.length > 0)
    }
    const makeBossPlayer = (withGear: boolean) => {
      const player = createInitialPlayerState(1000)
      player.combatSkills.hitpoints.xp = XP_TABLE[80]
      player.combatSkills.defense.xp = XP_TABLE[80]
      player.combatSkills.attack.xp = XP_TABLE[1]
      player.combatSkills.strength.xp = XP_TABLE[1]
      player.foodSlot = null
      const armory = createInitialArmoryState()
      if (withGear) {
        for (const defId of [
          'amethyst_armor',
          'amethyst_shield',
          'amethyst_helmet',
          'amethyst_boots',
          'amethyst_jade'
        ]) {
          const it = addGearToArmory(armory, player, { defId, quality: 'common' }).item!
          player.equipment[getItemDef(it.defId)!.slot!] = makeItemVariant(defId, 'common')
        }
      }
      return { player, armory }
    }
    const startBoss = (
      player: PlayerState,
      armory: ArmoryState,
      areaId: string,
      bossId: string,
      step: number
    ) => {
      const combat = createInitialCombatState()
      combat.areaId = areaId
      combat.isDungeon = true
      combat.waveIndex = 4
      combat.totalWaves = 5
      combat.enemy = spawnEnemy(bossId)
      combat.enemy!.attackIntervalMs = 1000
      combat.enemy!.attackMs = 999
      combat.enemy!.step = step
      player.action = { kind: 'combat', areaId, isDungeon: true }
      combat.currentHp = computeStats(player, 'attack', 0, armory).maxHp
      return combat
    }

    // shield_heavy: 52% shield DR + heavy slam.
    {
      const { player, armory } = makeBossPlayer(true)
      const combat = startBoss(player, armory, 'blood_realm', 'abyss_boss', 1)
      const shieldRes = tickCombat(player, combat, 10, 0, 1000, () => 0.01, armory)
      assert.ok(combat.enemy!.shieldBonusDr >= 0.5)
      assert.ok(shieldRes.logs.some((l) => /shield_up/.test(l.opsText)))
      combat.enemy!.step = 2
      combat.enemy!.attackMs = 999
      combat.currentHp = computeStats(player, 'attack', 0, armory).maxHp
      const heavyRes = tickCombat(player, combat, 10, 0, 1100, () => 0.01, armory)
      assert.ok(heavyRes.logs.some((l) => /burst_hit/.test(l.opsText)))
      assert.ok(combat.currentHp < computeStats(player, 'attack', 0, armory).maxHp)
    }

    // flame_burst: heavy hit applies burn DoT; shield absorbs it.
    {
      const { player, armory } = makeBossPlayer(true)
      const combat = startBoss(player, armory, 'sky_furnace', 'sky_furnace_boss', 2)
      tickCombat(player, combat, 10, 0, 1000, () => 0.01, armory)
      assert.ok(combat.bossBurnMs > 0)
      assert.ok(combat.bossBurnDps > 0)
      combat.enemy!.attackIntervalMs = 999_999
      combat.enemy!.attackMs = 0
      const hpBefore = combat.currentHp
      const burnRes = tickCombat(player, combat, 1000, 0, 2000, () => 0.01, armory)
      assert.ok(combat.currentHp < hpBefore)
      assert.ok(burnRes.logs.some((l) => /flame_burn/.test(l.opsText)))
      combat.shieldHp = 9999
      const hpBeforeShield = combat.currentHp
      combat.bossBurnMs = 3000
      combat.bossBurnDps = 50
      tickCombat(player, combat, 1000, 0, 4000, () => 0.01, armory)
      assert.equal(combat.currentHp, hpBeforeShield)
      assert.ok(combat.shieldHp < 9999)
    }

    // frost_prison: applies chill slow (burst chain/guardians are not slowed).
    {
      const { player, armory } = makeBossPlayer(true)
      const combat = startBoss(player, armory, 'frost_abyss', 'frost_abyss_boss', 2)
      const res = tickCombat(player, combat, 10, 0, 1000, () => 0.01, armory)
      assert.ok(combat.playerChillMs > 0)
      assert.ok(res.logs.some((l) => /burst_hit/.test(l.opsText)))
      combat.enemy!.attackIntervalMs = 999_999
      combat.enemy!.attackMs = 0
      combat.playerAttackMs = 2300
      combat.waveElapsedMs = 0
      const slowRes = tickCombat(player, combat, 200, 0, 2000, () => 0.01, armory)
      assert.equal(slowRes.logs.some((l) => /^hit /.test(l.opsText) || /^crit /.test(l.opsText)), false)
      const resumeRes = tickCombat(player, combat, 1000, 0, 3000, () => 0.01, armory)
      assert.ok(resumeRes.logs.some((l) => /^hit /.test(l.opsText) || /^crit /.test(l.opsText)))
    }

    // star_shield: judgment slam punishes low DR and rewards high DR.
    {
      const low = makeBossPlayer(false)
      const lowCombat = startBoss(low.player, low.armory, 'astral_domain', 'astral_domain_boss', 2)
      const lowMax = computeStats(low.player, 'attack', 0, low.armory).maxHp
      tickCombat(low.player, lowCombat, 10, 0, 1000, () => 0.01, low.armory)
      const lowLoss = lowMax - lowCombat.currentHp

      const high = makeBossPlayer(true)
      const highCombat = startBoss(high.player, high.armory, 'astral_domain', 'astral_domain_boss', 2)
      const highMax = computeStats(high.player, 'attack', 0, high.armory).maxHp
      tickCombat(high.player, highCombat, 10, 0, 1000, () => 0.01, high.armory)
      const highLoss = highMax - highCombat.currentHp
      assert.ok(lowLoss > 0)
      assert.ok(highLoss > 0)
      assert.ok(lowLoss > highLoss, `lowDR loss ${lowLoss} should exceed highDR loss ${highLoss}`)
    }
  })
})

describe('Offline combat settlement: cap, food guard, low power & dungeon clears', () => {
  const makeStrongOffline = (
    now: number,
    areaId: string,
    isDungeon: boolean,
    foodQty: number
  ) => {
    const player = createInitialPlayerState(now)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = XP_TABLE[80]
    }
    player.action = { kind: 'combat', areaId, isDungeon }
    player.foodSlot = 'kun_feast'
    player.inventory.kun_feast = foodQty
    player.settings.autoSalvageTier = 'spirit'
    const armory = createInitialArmoryState()
    for (const defId of [
      'amethyst_sword',
      'amethyst_armor',
      'amethyst_shield',
      'amethyst_helmet',
      'amethyst_boots',
      'amethyst_jade'
    ]) {
      addGearToArmory(armory, player, { defId, quality: 'immortal' })
    }
    equipBestGear(armory, player)
    const combat = createInitialCombatState()
    combat.areaId = areaId
    combat.isDungeon = isDungeon
    return { player, combat, armory }
  }

  test('12h cap settles xp/gold/materials/gear with auto-salvage deterministically', () => {
    const a = makeStrongOffline(0, 'forest', false, 3000)
    const reportA = applyOfflineProgress(
      a.player,
      20 * 60 * 60 * 1000,
      a.combat,
      a.armory,
      createSeededRng({ rngSeed: 7 })
    )
    assert.ok(reportA)
    assert.equal(reportA.cappedMs, MAX_OFFLINE_MS)
    assert.equal(reportA.elapsedMs, 20 * 60 * 60 * 1000)
    assert.ok((reportA.combatKills ?? 0) > 100)
    assert.ok((reportA.combatXpGained ?? 0) > 0)
    assert.ok((reportA.stonesGained ?? 0) > 0)
    assert.ok((reportA.gearFound ?? 0) > 0)
    assert.ok((reportA.gearAutoSalvaged ?? 0) > 0)
    assert.equal(reportA.dungeonClears, 0)
    assert.equal(reportA.combatStoppedReason, null)
    assert.ok(a.player.spiritStones > 50)
    assert.ok(a.player.combatSkills.attack.xp > XP_TABLE[80])
    assert.ok((a.player.inventory.kun_feast ?? 0) <= 3000)

    const b = makeStrongOffline(0, 'forest', false, 3000)
    const reportB = applyOfflineProgress(
      b.player,
      18 * 60 * 60 * 1000,
      b.combat,
      b.armory,
      createSeededRng({ rngSeed: 7 })
    )
    assert.ok(reportB)
    assert.equal(reportB.cappedMs, MAX_OFFLINE_MS)
    assert.equal(reportB.combatKills, reportA.combatKills)
    assert.equal(reportB.gearFound, reportA.gearFound)
    assert.deepEqual(reportB.itemsGained, reportA.itemsGained)
    assert.equal(b.player.spiritStones, a.player.spiritStones)
  })

  test('food stock trims kills, never goes negative and stops combat in idle', () => {
    const player = createInitialPlayerState(0)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = XP_TABLE[30]
    }
    player.action = { kind: 'combat', areaId: 'forest', isDungeon: false }
    player.foodSlot = 'spirit_fruit_cake'
    player.inventory.spirit_fruit_cake = 20
    const armory = createInitialArmoryState()
    for (const defId of [
      'amethyst_sword',
      'amethyst_armor',
      'amethyst_shield',
      'amethyst_helmet',
      'amethyst_boots',
      'amethyst_jade'
    ]) {
      addGearToArmory(armory, player, { defId, quality: 'common' })
    }
    equipBestGear(armory, player)
    const combat = createInitialCombatState()
    combat.areaId = 'forest'
    combat.isDungeon = false
    const report = applyOfflineProgress(
      player,
      12 * 60 * 60 * 1000,
      combat,
      armory,
      createSeededRng({ rngSeed: 3 })
    )
    assert.ok(report)
    assert.equal(report.combatStoppedReason, 'out_of_food')
    assert.equal(player.action.kind, 'idle')
    assert.ok((report.combatKills ?? 0) > 0)
    assert.ok((player.inventory.spirit_fruit_cake ?? 0) >= 0)
    assert.ok((player.inventory.spirit_fruit_cake ?? 0) < 20)
  })

  test('low power or unfeedable one-shot returns 0 kills with no free rewards', () => {
    const oneShot = createInitialPlayerState(0)
    oneShot.action = { kind: 'combat', areaId: 'blood_realm', isDungeon: true }
    oneShot.foodSlot = null
    const combat1 = createInitialCombatState()
    combat1.areaId = 'blood_realm'
    combat1.isDungeon = true
    const armory1 = createInitialArmoryState()
    const report1 = applyOfflineProgress(
      oneShot,
      3 * 60 * 60 * 1000,
      combat1,
      armory1,
      createSeededRng({ rngSeed: 1 })
    )
    assert.ok(report1)
    assert.equal(report1.combatStoppedReason, 'low_power')
    assert.equal(report1.combatKills, 0)
    assert.equal(report1.dungeonClears, 0)
    assert.equal(report1.combatXpGained, 0)
    assert.equal(report1.stonesGained, 0)
    assert.equal(report1.gearFound, 0)
    assert.equal(report1.gearAutoSalvaged, 0)
    assert.equal(oneShot.spiritStones, 50)
    assert.equal(armory1.items.length, 0)
    assert.equal(oneShot.action.kind, 'idle')
    assert.equal(combat1.pendingChests.length, 0)

    const slow = createInitialPlayerState(0)
    slow.action = { kind: 'combat', areaId: 'astral_domain', isDungeon: true }
    slow.foodSlot = 'kun_feast'
    slow.inventory.kun_feast = 100
    const combat2 = createInitialCombatState()
    combat2.areaId = 'astral_domain'
    combat2.isDungeon = true
    const armory2 = createInitialArmoryState()
    const report2 = applyOfflineProgress(
      slow,
      3 * 60 * 60 * 1000,
      combat2,
      armory2,
      createSeededRng({ rngSeed: 1 })
    )
    assert.ok(report2)
    assert.equal(report2.combatStoppedReason, 'low_power')
    assert.equal(report2.combatKills, 0)
    assert.equal(report2.combatXpGained, 0)
    assert.equal(slow.action.kind, 'idle')
  })

  test('dungeon offline awards complete 5-wave clears, chests and star dust only', () => {
    const setup = makeStrongOffline(0, 'blood_realm', true, 5000)
    const report = applyOfflineProgress(
      setup.player,
      8 * 60 * 60 * 1000,
      setup.combat,
      setup.armory,
      createSeededRng({ rngSeed: 5 })
    )
    assert.ok(report)
    assert.equal(report.combatAreaId, 'blood_realm')
    assert.ok((report.dungeonClears ?? 0) > 0)
    assert.equal(report.combatKills, (report.dungeonClears ?? 0) * 5)
    assert.equal(setup.player.dungeonClears, report.dungeonClears)
    assert.ok(setup.combat.pendingChests.length > 0)
    assert.ok(setup.combat.pendingChests.length <= 100)
    assert.ok(setup.player.sourceCrystals > 0)
  })
})

describe('Western fantasy default copy regression', () => {
  test('default copy contains no legacy cultivation jargon', () => {
    const banned = /练气|筑基|金丹|元婴|化神|灵矿开采|丹鼎炼丹|道果池|聚灵光环|机缘宝匣|渡劫飞升|仙骨|血色禁地|仙族玉简/
    const root = fileURLToPath(new URL('../', import.meta.url))
    const contentDir = join(root, 'src/content')
    const files = [
      ...readdirSync(contentDir)
        .filter((name) => name.endsWith('.ts'))
        .sort()
        .map((name) => join(contentDir, name)),
      join(root, 'src/panel/app.js'),
      join(root, 'src/worker/main.ts')
    ]
    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      const match = source.match(banned)
      assert.equal(match, null, `legacy jargon "${match?.[0] ?? ''}" found in ${file}`)
    }
  })
})
