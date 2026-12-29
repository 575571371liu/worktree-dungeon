import {
  AREA_BY_ID,
  MONSTERS,
  TRIBULATION_TOTAL_WAVES,
  getCombatClassHitMultiplier,
  getCombatClassMultiplier,
  getElementMultiplier,
  getTribulationMonsterDef,
  getTribulationRewards,
  rollCombatQualityTier,
  type CombatAreaDef,
  type MonsterDef
} from '../content/combat'
import { AUX_VARIANTS } from '../content/grid'
import { ITEMS, getItemDef, makeItemVariant } from '../content/items'
import { ALL_RECIPES } from '../content/skills'
import type {
  ArmoryState,
  CombatState,
  OfflineReport,
  PlayerState
} from '../protocol'
import { addGearToArmory } from './armory'
import {
  AUTO_EAT_EFFICIENCY,
  MAX_PENDING_DUNGEON_CHESTS,
  RESPAWN_MS,
  WAVE_TIMEOUT_MS,
  awardCombatXp,
  calcHitChance
} from './combat'
import { advanceFarmGrowth, NATURAL_GROWTH_PER_MIN } from './farm'
import { evaluateGrid } from './grid'
import { syncGuardianUnlocks } from './guardians'
import { computeStats, getEffectiveSkillSpeedMul, getMasteryBonuses } from './modifiers'
import { addItem, getOrInitRockState, grantMasteryXp, removeItem } from './skill-loop'
import { levelFromXp } from './xp'

export const MAX_OFFLINE_MS = 12 * 60 * 60 * 1000 // 12 hours

type OfflineMonsterMetrics = {
  def: MonsterDef
  killTimeMs: number
  damagePerKill: number
  foodPerKill: number
  maxSingleHit: number
}

function getFoodHealPerUnit(player: PlayerState): number {
  if (!player.foodSlot) return 0
  if ((player.inventory[player.foodSlot] ?? 0) <= 0) return 0
  const def = getItemDef(player.foodSlot)
  if (!def || !def.healAmount) return 0
  return Math.max(1, Math.floor(def.healAmount * AUTO_EAT_EFFICIENCY))
}

function getMonsterListForArea(combat: CombatState, area: CombatAreaDef): MonsterDef[] {
  if (area.tribulation) {
    const layer = Math.max(1, Math.floor(combat.tribulationLayer || 1))
    return Array.from({ length: TRIBULATION_TOTAL_WAVES }, (_, wave) =>
      getTribulationMonsterDef(layer, wave)
    )
  }
  return area.monsterIds
    .map((id) => MONSTERS[id])
    .filter((def): def is MonsterDef => Boolean(def))
}

function computeOfflineMonsterMetrics(
  player: PlayerState,
  combat: CombatState,
  armory: ArmoryState | undefined,
  def: MonsterDef
): OfflineMonsterMetrics {
  const targetStats = computeStats(player, combat.style, 0, armory, {
    element: def.element,
    combatClass: def.combatClass
  })
  const grid = targetStats.gridSummary
  const hitChance = calcHitChance(targetStats.accuracyRating, def.evasion)
  const avgRaw =
    ((1 + targetStats.maxHit) / 2) * (1 + Math.min(0.75, grid.critChance) * 0.5)

  let shieldBase = 0
  let heavyBase = 1
  if (def.isBoss) {
    const mechanic = def.bossMechanic ?? 'shield_heavy'
    shieldBase =
      mechanic === 'flame_burst'
        ? 0.22
        : mechanic === 'frost_prison'
          ? 0.35
          : mechanic === 'star_shield'
            ? 0.42
            : 0.52
    heavyBase =
      mechanic === 'flame_burst'
        ? 1.9
        : mechanic === 'frost_prison'
          ? 1.8
          : mechanic === 'star_shield'
            ? 2.0
            : 1.75
  }
  const avgDmgMult = def.isBoss ? (0.5 + heavyBase + 1) / 3 : 1
  const maxDmgMult = def.isBoss ? heavyBase : 1
  const avgEnemyDr = Math.min(
    0.75,
    def.dr + (def.isBoss ? (shieldBase / 3) * (1 - Math.min(1, grid.shieldBreak)) : 0)
  )
  const dmgPerAttack = Math.max(0.01, avgRaw * hitChance * (1 - avgEnemyDr))
  const attacksPerKill = Math.max(1, Math.ceil(def.maxHp / dmgPerAttack))
  const killTimeMs = attacksPerKill * targetStats.attackIntervalMs

  const enemyHitMul = getCombatClassHitMultiplier(def.combatClass, targetStats.playerCombatClass)
  const enemyHitChance = calcHitChance(def.accuracy * enemyHitMul, targetStats.evasionRating)
  const enemyElemMul = getElementMultiplier(def.element, targetStats.playerElement)
  const enemyClassMul = getCombatClassMultiplier(def.combatClass, targetStats.playerCombatClass)
  const enemyAvgHitAfterDr = Math.max(
    1,
    Math.floor(def.maxHit * avgDmgMult * enemyElemMul * enemyClassMul * (1 - targetStats.dr))
  )
  const maxSingleHit = Math.max(
    1,
    Math.floor(def.maxHit * maxDmgMult * enemyElemMul * enemyClassMul * (1 - targetStats.dr))
  )
  const hitsDuringKill = (killTimeMs / Math.max(1, def.attackIntervalMs)) * enemyHitChance
  let damagePerKill = hitsDuringKill * enemyAvgHitAfterDr
  if (def.isBoss && def.bossMechanic === 'flame_burst') {
    const heavyHits = hitsDuringKill / 3
    const burnTickTotal = Math.max(
      1,
      Math.floor(def.maxHit * 0.12 * enemyElemMul * enemyClassMul * (1 - targetStats.dr) * 6)
    )
    damagePerKill += heavyHits * burnTickTotal
  }
  const regenPerKill = Math.min(damagePerKill, (grid.regenPerSec * killTimeMs) / 1000)
  const netDamage = Math.max(0, damagePerKill - regenPerKill)
  const healPerFood = getFoodHealPerUnit(player)
  const foodPerKill =
    healPerFood > 0 ? netDamage / healPerFood : netDamage > 0 ? Infinity : 0

  return { def, killTimeMs, damagePerKill, foodPerKill, maxSingleHit }
}

function awardOfflineKill(
  player: PlayerState,
  combat: CombatState,
  armory: ArmoryState | undefined,
  area: CombatAreaDef,
  def: MonsterDef,
  report: OfflineReport,
  rng: () => number,
  now: number,
  lootBonus: number
): void {
  report.combatXpGained =
    (report.combatXpGained ?? 0) + awardCombatXp(player, combat, def.xpReward, armory)
  const stones = def.stoneMin + Math.floor(rng() * (def.stoneMax - def.stoneMin + 1))
  player.spiritStones += stones
  report.stonesGained = (report.stonesGained ?? 0) + stones

  for (const drop of def.drops) {
    const chance = Math.min(0.95, drop.chance * (1 + lootBonus))
    if (rng() < chance) {
      const qty = drop.min + Math.floor(rng() * (drop.max - drop.min + 1))
      if (qty > 0) {
        addItem(player.inventory, drop.itemId, qty)
        report.itemsGained[drop.itemId] = (report.itemsGained[drop.itemId] ?? 0) + qty
      }
    }
  }
  for (const gearDrop of def.gearDrops ?? []) {
    const chance = Math.min(1, gearDrop.chance * (1 + lootBonus))
    if (rng() < chance) {
      const qty = gearDrop.min + Math.floor(rng() * (gearDrop.max - gearDrop.min + 1))
      for (let n = 0; n < qty; n++) {
        const quality = rollCombatQualityTier(
          def.level,
          Boolean(def.isBoss),
          area.tribulation ? combat.tribulationLayer : 0,
          rng
        )
        report.gearFound = (report.gearFound ?? 0) + 1
        if (armory) {
          const added = addGearToArmory(
            armory,
            player,
            { defId: gearDrop.itemId, quality, variantId: null },
            now,
            { applyAutoSalvage: true }
          )
          if (added.autoSalvaged) {
            report.gearAutoSalvaged = (report.gearAutoSalvaged ?? 0) + 1
          }
        } else {
          addItem(player.inventory, makeItemVariant(gearDrop.itemId, quality), 1)
        }
      }
    }
  }
}

function settleOfflineCombat(
  player: PlayerState,
  combat: CombatState,
  armory: ArmoryState | undefined,
  cappedMs: number,
  rng: () => number,
  report: OfflineReport,
  now: number
): void {
  if (player.action.kind !== 'combat' || !combat.areaId) return
  const area = AREA_BY_ID[combat.areaId]
  if (!area) {
    player.action = { kind: 'idle' }
    return
  }
  const monsters = getMonsterListForArea(combat, area)
  if (monsters.length === 0) return

  const isDungeon = Boolean(combat.isDungeon || area.isDungeon)
  const baseStats = computeStats(player, combat.style, 0, armory)
  const metrics = monsters.map((def) => computeOfflineMonsterMetrics(player, combat, armory, def))
  const lootBonus = armory ? evaluateGrid(armory).lootBonus : 0
  const foodStock = player.foodSlot ? Math.max(0, player.inventory[player.foodSlot] ?? 0) : 0

  report.combatAreaId = area.id
  report.combatKills = 0
  report.dungeonClears = 0
  report.combatXpGained = 0
  report.stonesGained = 0
  report.gearFound = 0
  report.gearAutoSalvaged = 0
  report.combatStoppedReason = null

  const maxKillTime = Math.max(...metrics.map((m) => m.killTimeMs))
  const maxSingleHit = Math.max(...metrics.map((m) => m.maxSingleHit))
  const lowPower =
    maxKillTime > WAVE_TIMEOUT_MS || (foodStock <= 0 && maxSingleHit >= baseStats.maxHp)
  if (lowPower) {
    report.combatKills = 0
    report.dungeonClears = 0
    report.combatStoppedReason = 'low_power'
    player.action = { kind: 'idle' }
    combat.enemy = null
    combat.respawnMs = 0
    combat.playerAttackMs = 0
    combat.playerChillMs = 0
    combat.bossBurnMs = 0
    combat.bossBurnDps = 0
    combat.currentHp = baseStats.maxHp
    return
  }

  let kills = 0
  let clears = 0
  let foodUsedEstimate = 0
  let foodLimited = false
  let dungeonClearsSettled = 0

  if (isDungeon) {
    const cycleTimeMs = metrics.reduce((sum, m) => sum + m.killTimeMs + RESPAWN_MS, 0)
    const foodPerCycle = metrics.reduce((sum, m) => sum + m.foodPerKill, 0)
    const maxClearsByTime = Math.floor(cappedMs / Math.max(1, cycleTimeMs))
    const maxClearsByFood = foodPerCycle > 0 ? Math.floor(foodStock / foodPerCycle) : Infinity
    clears = Math.min(maxClearsByTime, maxClearsByFood)
    foodLimited = maxClearsByFood < maxClearsByTime
    if (clears <= 0) {
      if (foodLimited) {
        report.combatStoppedReason = 'out_of_food'
        player.action = { kind: 'idle' }
        combat.enemy = null
        combat.respawnMs = 0
        combat.playerAttackMs = 0
        combat.playerChillMs = 0
        combat.bossBurnMs = 0
        combat.bossBurnDps = 0
      }
      return
    }
    for (let c = 0; c < clears; c++) {
      for (const m of metrics) {
        awardOfflineKill(player, combat, armory, area, m.def, report, rng, now, lootBonus)
      }
      if (area.tribulation) {
        const layer = Math.max(1, Math.floor(combat.tribulationLayer || 1))
        const rewards = getTribulationRewards(layer)
        player.sourceCrystals += rewards.crystals
        player.spiritStones += rewards.stones
        report.stonesGained = (report.stonesGained ?? 0) + rewards.stones
        player.tribulationBestLayer = Math.max(player.tribulationBestLayer ?? 0, layer)
        player.tribulationLayer = Math.max(player.tribulationLayer ?? 1, layer + 1)
        combat.tribulationLayer = player.tribulationLayer
      } else {
        player.sourceCrystals += area.clearCrystals ?? 3
      }
      player.dungeonClears += 1
      dungeonClearsSettled += 1
      if (combat.pendingChests.length < MAX_PENDING_DUNGEON_CHESTS) {
        combat.pendingChests.push({
          id: `dng_off_${now}_${c}`,
          kind: 'dungeon',
          createdAt: now,
          source: area.name
        })
      }
    }
    kills = clears * metrics.length
    report.dungeonClears = dungeonClearsSettled
    foodUsedEstimate = clears * foodPerCycle
    if (armory) syncGuardianUnlocks(armory, player)
  } else {
    const avgKillTime = metrics.reduce((s, m) => s + m.killTimeMs, 0) / metrics.length
    const avgFoodPerKill = metrics.reduce((s, m) => s + m.foodPerKill, 0) / metrics.length
    const cycleTimeMs = avgKillTime + RESPAWN_MS
    const maxKillsByTime = Math.floor(cappedMs / Math.max(1, cycleTimeMs))
    const maxKillsByFood = avgFoodPerKill > 0 ? Math.floor(foodStock / avgFoodPerKill) : Infinity
    kills = Math.min(maxKillsByTime, maxKillsByFood)
    foodLimited = maxKillsByFood < maxKillsByTime
    if (kills <= 0) {
      if (foodLimited) {
        report.combatStoppedReason = 'out_of_food'
        player.action = { kind: 'idle' }
        combat.enemy = null
        combat.respawnMs = 0
        combat.playerAttackMs = 0
        combat.playerChillMs = 0
        combat.bossBurnMs = 0
        combat.bossBurnDps = 0
      }
      return
    }
    for (let i = 0; i < kills; i++) {
      const pick = metrics[Math.floor(rng() * metrics.length)] ?? metrics[0]
      awardOfflineKill(player, combat, armory, area, pick.def, report, rng, now, lootBonus)
    }
    foodUsedEstimate = kills * avgFoodPerKill
    if (armory) syncGuardianUnlocks(armory, player)
  }

  report.combatKills = kills
  if (foodUsedEstimate > 0 && player.foodSlot) {
    const consume = Math.min(foodStock, Math.max(0, Math.ceil(foodUsedEstimate)))
    if (consume > 0) {
      removeItem(player.inventory, player.foodSlot, consume)
      report.itemsConsumed[player.foodSlot] =
        (report.itemsConsumed[player.foodSlot] ?? 0) + consume
    }
  }
  if (foodLimited) {
    report.combatStoppedReason = 'out_of_food'
    player.action = { kind: 'idle' }
  }

  combat.enemy = null
  combat.respawnMs = 0
  combat.playerAttackMs = 0
  combat.playerChillMs = 0
  combat.bossBurnMs = 0
  combat.bossBurnDps = 0
  combat.currentHp = baseStats.maxHp
}

export function applyOfflineProgress(
  player: PlayerState,
  now: number,
  combat?: CombatState,
  armory?: ArmoryState,
  rng: () => number = Math.random
): OfflineReport | null {
  if (player.sleeping) return null
  const lastSaved = typeof player.lastSavedAt === 'number' ? player.lastSavedAt : now
  const rawElapsed = now - lastSaved
  if (rawElapsed < 10_000) return null // Ignore tiny restarts (<10s)

  const cappedMs = Math.min(MAX_OFFLINE_MS, Math.max(0, rawElapsed))

  // Backward-compatible tolerance for legacy callers passing armory as the 3rd argument.
  let combatState = combat
  let armoryState = armory
  if (
    combat &&
    typeof combat === 'object' &&
    'presets' in (combat as unknown as ArmoryState) &&
    'items' in (combat as unknown as ArmoryState)
  ) {
    armoryState = combat as unknown as ArmoryState
    combatState = undefined
  }

  // 1. Natural farm growth (excludes focus rain & tool hooks)
  const farmGrowth = (cappedMs / 60_000) * NATURAL_GROWTH_PER_MIN
  const farmProgressGained = advanceFarmGrowth(player, farmGrowth, armoryState)
  const farmReadyCount = player.farm.filter((p) => p.ready).length

  const report: OfflineReport = {
    elapsedMs: rawElapsed,
    cappedMs,
    skillId: null,
    recipeId: null,
    runs: 0,
    xpGained: 0,
    masteryXpGained: 0,
    itemsGained: {},
    itemsConsumed: {},
    farmProgressGained: Math.round(farmProgressGained * 10) / 10,
    farmReadyCount,
    at: now
  }

  // 2. Active living skill (combat is settled below with explicit safety guards)
  if (player.action.kind === 'skill') {
    const { skill, recipeId } = player.action
    const recipe = ALL_RECIPES[recipeId]
    if (recipe && recipe.skill === skill && levelFromXp(player.skills[skill].xp) >= recipe.levelReq) {
      const bonuses = getMasteryBonuses(player, skill, recipeId, armoryState)
      const pKeep = bonuses.preserveChance
      const pDouble = bonuses.doubleChance
      const gridHaste = armoryState ? evaluateGrid(armoryState).gridHaste : 0
      const speedMul = getEffectiveSkillSpeedMul(player, skill, 0, gridHaste, armoryState)
      const baseStepMs = Math.max(400, recipe.durationMs / speedMul)

      // Account for average rock respawn cycle in mining
      let effectiveStepMs = baseStepMs
      if (skill === 'mining') {
        const rock = getOrInitRockState(player, recipeId)
        const avgRespawnShare = (recipe.respawnMs ?? 3000) / Math.max(1, rock.maxHp)
        effectiveStepMs = baseStepMs + avgRespawnShare
      }

      const elapsedSteps = Math.floor(cappedMs / effectiveStepMs)
      let effectiveRuns = elapsedSteps
      const outDef = ITEMS[recipe.outputItemId]
      const auxId =
        outDef?.category === 'gear' &&
        player.action.kind === 'skill' &&
        player.action.auxItemId &&
        AUX_VARIANTS[player.action.auxItemId]
          ? player.action.auxItemId
          : null

      if (skill !== 'mining') {
        let effLimit = Infinity
        for (const [id, cost] of Object.entries(recipe.inputs)) {
          if (cost <= 0) continue
          const stock = player.inventory[id] ?? 0
          const effectiveCost = cost * Math.max(0.01, 1 - pKeep)
          effLimit = Math.min(effLimit, Math.floor(stock / effectiveCost))
        }
        if (auxId) {
          effLimit = Math.min(effLimit, Math.max(0, player.inventory[auxId] ?? 0))
        }
        if (Number.isFinite(effLimit)) {
          effectiveRuns = Math.min(elapsedSteps, Math.max(0, effLimit))
        }
      }

      if (effectiveRuns > 0) {
        // Consume expected inputs (ceil prevents small batches from costing 0)
        if (skill !== 'mining') {
          for (const [id, cost] of Object.entries(recipe.inputs)) {
            const stock = player.inventory[id] ?? 0
            const totalCost = Math.ceil(effectiveRuns * cost * (1 - pKeep))
            const actual = Math.min(stock, totalCost)
            if (actual > 0) {
              removeItem(player.inventory, id, actual)
              report.itemsConsumed[id] = actual
            }
          }
          // If trimmed by missing inputs, return to idle
          if (effectiveRuns < elapsedSteps) {
            player.action = { kind: 'idle' }
          }
          if (auxId && effectiveRuns > 0) {
            const auxStock = player.inventory[auxId] ?? 0
            const auxUse = Math.min(auxStock, effectiveRuns)
            if (auxUse > 0) {
              removeItem(player.inventory, auxId, auxUse)
              report.itemsConsumed[auxId] = auxUse
            }
          }
        }

        // Produce expected outputs (manual forging never triggers auto-salvage)
        const totalOut =
          Math.floor(effectiveRuns * recipe.outputQty * (1 + pDouble)) +
          (skill === 'mining' ? effectiveRuns * bonuses.miningExtraOre : 0) +
          (skill === 'woodcutting' || skill === 'fishing'
            ? effectiveRuns * bonuses.gatheringExtra
            : 0)
        if (totalOut > 0) {
          if (outDef?.category === 'gear' && armoryState) {
            for (let i = 0; i < totalOut; i++) {
              addGearToArmory(armoryState, player, {
                defId: recipe.outputItemId,
                quality: 'common',
                variantId:
                  player.action.kind === 'skill' ? (player.action.auxItemId ?? null) : null
              })
            }
          } else {
            addItem(player.inventory, recipe.outputItemId, totalOut)
          }
          report.itemsGained[recipe.outputItemId] = totalOut
        }

        // Award XP & mastery XP once
        const xpGain = effectiveRuns * recipe.xp
        player.skills[skill].xp += xpGain
        let masteryGain = 0
        // Batch mastery XP smoothly without huge loops
        const batchSteps = Math.min(effectiveRuns, 50)
        const perBatch = effectiveRuns / batchSteps
        for (let i = 0; i < batchSteps; i++) {
          masteryGain += grantMasteryXp(player, skill, recipeId, recipe.durationMs * perBatch)
        }

        report.skillId = skill
        report.recipeId = recipeId
        report.runs = effectiveRuns
        report.xpGained = xpGain
        report.masteryXpGained = masteryGain
      }
    }
  } else if (player.action.kind === 'combat' && combatState) {
    settleOfflineCombat(player, combatState, armoryState, cappedMs, rng, report, now)
  }

  player.lastOfflineReport = report
  player.lastSavedAt = now
  return report
}
