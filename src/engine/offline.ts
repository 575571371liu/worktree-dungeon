import { AUX_VARIANTS } from '../content/grid'
import { ITEMS } from '../content/items'
import { ALL_RECIPES } from '../content/skills'
import type { ArmoryState, OfflineReport, PlayerState } from '../protocol'
import { addGearToArmory } from './armory'
import { advanceFarmGrowth, NATURAL_GROWTH_PER_MIN } from './farm'
import { evaluateGrid } from './grid'
import { getEffectiveSkillSpeedMul, getMasteryBonuses } from './modifiers'
import { addItem, getOrInitRockState, grantMasteryXp, removeItem } from './skill-loop'
import { levelFromXp } from './xp'

export const MAX_OFFLINE_MS = 12 * 60 * 60 * 1000 // 12 hours

export function applyOfflineProgress(player: PlayerState, now: number, armory?: ArmoryState): OfflineReport | null {
  if (player.sleeping) return null
  const lastSaved = typeof player.lastSavedAt === 'number' ? player.lastSavedAt : now
  const rawElapsed = now - lastSaved
  if (rawElapsed < 10_000) return null // Ignore tiny restarts (<10s)

  const cappedMs = Math.min(MAX_OFFLINE_MS, Math.max(0, rawElapsed))

  // 1. Natural farm growth (excludes focus rain & tool hooks)
  const farmGrowth = (cappedMs / 60_000) * NATURAL_GROWTH_PER_MIN
  const farmProgressGained = advanceFarmGrowth(player, farmGrowth, armory)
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

  // 2. Active living skill ONLY (combat & work events are explicitly excluded)
  if (player.action.kind === 'skill') {
    const { skill, recipeId } = player.action
    const recipe = ALL_RECIPES[recipeId]
    if (recipe && recipe.skill === skill && levelFromXp(player.skills[skill].xp) >= recipe.levelReq) {
      const bonuses = getMasteryBonuses(player, skill, recipeId, armory)
      const pKeep = bonuses.preserveChance
      const pDouble = bonuses.doubleChance
      const gridHaste = armory ? evaluateGrid(armory).gridHaste : 0
      const speedMul = getEffectiveSkillSpeedMul(player, skill, 0, gridHaste, armory)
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

        // Produce expected outputs
        const totalOut = Math.floor(effectiveRuns * recipe.outputQty * (1 + pDouble)) +
          (skill === 'mining' ? effectiveRuns * bonuses.miningExtraOre : 0) +
          (skill === 'woodcutting' || skill === 'fishing'
            ? effectiveRuns * bonuses.gatheringExtra
            : 0)
        if (totalOut > 0) {
          if (outDef?.category === 'gear' && armory) {
            for (let i = 0; i < totalOut; i++) {
              addGearToArmory(armory, player, {
                defId: recipe.outputItemId,
                quality: 'common',
                variantId: player.action.kind === 'skill' ? (player.action.auxItemId ?? null) : null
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
  }

  player.lastOfflineReport = report
  player.lastSavedAt = now
  return report
}
