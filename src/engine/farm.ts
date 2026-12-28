import { CROP_ADJACENCY_CYCLE, CROP_BY_ID, FARM_PLOT_COUNT } from '../content/crops'
import type { ArmoryState, FarmAdjacency, FarmPlot, PlayerState } from '../protocol'
import { registerCodexEntry } from './codex'
import { getMasteryBonuses, getPassiveBonuses } from './modifiers'
import { addItem, grantMasteryXp, removeItem } from './skill-loop'

export const NATURAL_GROWTH_PER_MIN = 2
export const RAIN_GROWTH_AMOUNT = 6
export const TOOL_GROWTH_AMOUNT = 2
export const FARM_ADJACENCY_YIELD_BONUS = 0.1
export const FARM_ADJACENCY_GROWTH_PENALTY = 0.1
export const FARM_ADJACENCY_MIN_GROWTH_MUL = 0.5
export const FARM_COLS = 3

export function createEmptyFarmPlot(): FarmPlot {
  return {
    cropId: null,
    progress: 0,
    target: 0,
    ready: false,
    lastCropId: null
  }
}

export function createInitialFarm(): FarmPlot[] {
  return Array.from({ length: FARM_PLOT_COUNT }, () => createEmptyFarmPlot())
}

export function normalizeFarmPlots(raw: unknown): FarmPlot[] {
  const result = createInitialFarm()
  if (!Array.isArray(raw)) return result
  for (let i = 0; i < Math.min(FARM_PLOT_COUNT, raw.length); i++) {
    const entry = raw[i]
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue
    const source = entry as Record<string, unknown>
    const cropId =
      typeof source.cropId === 'string' && CROP_BY_ID[source.cropId] ? source.cropId : null
    const lastCropId =
      typeof source.lastCropId === 'string' && CROP_BY_ID[source.lastCropId]
        ? source.lastCropId
        : null
    const progress = Number.isFinite(Number(source.progress)) ? Math.max(0, Number(source.progress)) : 0
    const target = Number.isFinite(Number(source.target)) ? Math.max(0, Number(source.target)) : 0
    result[i] = {
      cropId,
      progress,
      target,
      ready: Boolean(source.ready) && cropId !== null,
      lastCropId: lastCropId ?? cropId
    }
  }
  return result
}

function getCropRelation(a: string | null, b: string | null): 'harmonious' | 'conflicting' | 'neutral' {
  if (!a || !b || a === b) return 'neutral'
  const idxA = CROP_ADJACENCY_CYCLE.indexOf(a as (typeof CROP_ADJACENCY_CYCLE)[number])
  const idxB = CROP_ADJACENCY_CYCLE.indexOf(b as (typeof CROP_ADJACENCY_CYCLE)[number])
  if (idxA < 0 || idxB < 0) return 'neutral'
  const diff = Math.abs(idxA - idxB)
  if (diff === 1 || diff === 3) return 'harmonious'
  if (diff === 2) return 'conflicting'
  return 'neutral'
}

export function computeFarmAdjacency(farm: FarmPlot[]): FarmAdjacency[] {
  const width = FARM_COLS
  return farm.map((plot, index) => {
    const row = Math.floor(index / width)
    const col = index % width
    const neighborIndices: number[] = []
    const candidates = [
      row > 0 ? index - width : -1,
      col < width - 1 ? index + 1 : -1,
      (row + 1) * width < farm.length ? index + width : -1,
      col > 0 ? index - 1 : -1
    ]
    for (const n of candidates) {
      if (n >= 0 && n < farm.length) neighborIndices.push(n)
    }
    let harmoniousNeighbors = 0
    let conflictingNeighbors = 0
    if (plot.cropId) {
      for (const n of neighborIndices) {
        const relation = getCropRelation(plot.cropId, farm[n]?.cropId ?? null)
        if (relation === 'harmonious') harmoniousNeighbors += 1
        else if (relation === 'conflicting') conflictingNeighbors += 1
      }
    }
    const yieldBonus = harmoniousNeighbors * FARM_ADJACENCY_YIELD_BONUS
    const growthSpeedMul = Math.max(
      FARM_ADJACENCY_MIN_GROWTH_MUL,
      1 - conflictingNeighbors * FARM_ADJACENCY_GROWTH_PENALTY
    )
    return {
      index,
      cropId: plot.cropId,
      neighborIndices,
      harmoniousNeighbors,
      conflictingNeighbors,
      yieldBonus,
      yieldMultiplier: 1 + yieldBonus,
      growthSpeedMul,
      growthMultiplier: growthSpeedMul,
      growthSpeedMultiplier: growthSpeedMul
    }
  })
}

export function advanceFarmGrowth(player: PlayerState, amount: number, armory?: ArmoryState): number {
  if (amount <= 0) return 0
  const bonuses = getMasteryBonuses(player, 'farming', undefined, armory)
  const passive = getPassiveBonuses(player, armory)
  const growthMul = 1 + bonuses.poolSpeedBonus + passive.farmGrowthBonus + passive.spiritPowerBonus
  const adjacency = computeFarmAdjacency(player.farm)
  let totalAdded = 0
  for (let i = 0; i < player.farm.length; i++) {
    const plot = player.farm[i]
    if (!plot.cropId || plot.ready) continue
    const prev = plot.progress
    const scaled = amount * growthMul * (adjacency[i]?.growthSpeedMul ?? 1)
    plot.progress = Math.min(plot.target, plot.progress + scaled)
    totalAdded += plot.progress - prev
    // Crops never wither!
    if (plot.progress >= plot.target) {
      plot.ready = true
    }
  }
  return totalAdded
}

export function tickFarmNatural(player: PlayerState, dtMs: number, armory?: ArmoryState): number {
  if (dtMs <= 0) return 0
  const growth = (dtMs / 60_000) * NATURAL_GROWTH_PER_MIN
  return advanceFarmGrowth(player, growth, armory)
}

export function plantPlot(player: PlayerState, plotIndex: number, cropId: string): boolean {
  if (plotIndex < 0 || plotIndex >= player.farm.length) return false
  const crop = CROP_BY_ID[cropId]
  if (!crop) return false
  const plot = player.farm[plotIndex]
  if (plot.cropId !== null) return false
  if ((player.inventory[crop.seedItemId] ?? 0) < 1) return false

  removeItem(player.inventory, crop.seedItemId, 1)
  plot.cropId = crop.id
  plot.progress = 0
  plot.target = crop.growTarget
  plot.ready = false
  plot.lastCropId = crop.id
  return true
}

export function harvestAllPlots(
  player: PlayerState,
  rng: () => number = Math.random,
  armory?: ArmoryState
): { harvested: Record<string, number>; seedsReturned: Record<string, number>; count: number } {
  const harvested: Record<string, number> = {}
  const seedsReturned: Record<string, number> = {}
  let count = 0
  const adjacency = computeFarmAdjacency(player.farm)
  const passive = getPassiveBonuses(player, armory)

  for (let i = 0; i < player.farm.length; i++) {
    const plot = player.farm[i]
    if (!plot.cropId || !plot.ready) continue
    const crop = CROP_BY_ID[plot.cropId]
    if (!crop) {
      plot.cropId = null
      plot.ready = false
      plot.progress = 0
      plot.target = 0
      continue
    }

    const bonuses = getMasteryBonuses(player, 'farming', crop.id, armory)
    const baseYield = crop.baseYield + Math.floor(bonuses.masteryLevel / 15)
    const yieldMultiplier =
      1 +
      (adjacency[i]?.yieldBonus ?? 0) +
      passive.farmYieldBonus +
      passive.spiritPowerBonus
    let yieldQty = Math.max(1, Math.round(baseYield * yieldMultiplier))
    if (rng() < bonuses.doubleChance) {
      yieldQty *= 2
    }
    addItem(player.inventory, crop.harvestItemId, yieldQty)
    harvested[crop.harvestItemId] = (harvested[crop.harvestItemId] ?? 0) + yieldQty
    registerCodexEntry(player, 'crops', crop.id)

    const seedReturnChance = Math.min(0.85, 0.25 + Math.floor(bonuses.masteryLevel / 10) * 0.05 + bonuses.farmSeedBonus)
    if (rng() < seedReturnChance) {
      addItem(player.inventory, crop.seedItemId, 1)
      seedsReturned[crop.seedItemId] = (seedsReturned[crop.seedItemId] ?? 0) + 1
    }

    player.skills.farming.xp += crop.xp
    grantMasteryXp(player, 'farming', crop.id, crop.growTarget * 1000)

    plot.lastCropId = crop.id
    plot.cropId = null
    plot.progress = 0
    plot.target = 0
    plot.ready = false
    count += 1
  }

  return { harvested, seedsReturned, count }
}

export function replantAllPlots(player: PlayerState): number {
  let planted = 0
  for (let i = 0; i < player.farm.length; i++) {
    const plot = player.farm[i]
    if (plot.cropId !== null || !plot.lastCropId) continue
    if (plantPlot(player, i, plot.lastCropId)) {
      planted += 1
    }
  }
  return planted
}
