import { getProgression, type Stage } from '../../engine/progression'
import { RAIDS } from '../content/raids'
import type { V2PlayerState } from '../protocol'

export function countProgressFacts(player: V2PlayerState, clears: Record<string, number>) {
  const distinctByTier = (tier: number) =>
    RAIDS.filter((r) => r.tier === tier && (clears[r.id] ?? 0) > 0).length
  const dragonCleared = RAIDS.some((r) => r.tier === 2 && (clears[r.id] ?? 0) > 0)
  return {
    level: player.rank,
    tutorialCleared: !!clears.tutorial,
    t1Clears: distinctByTier(1),
    dragonCleared,
    t3Clears: distinctByTier(3),
    ancientClears: distinctByTier(4),
    t5Clears: distinctByTier(5),
    unlockedStage: player.unlockedStage as Stage
  }
}

export function updateRaidProgress(player: V2PlayerState, clears: Record<string, number>): void {
  player.unlockedStage = getProgression(countProgressFacts(player, clears)).stage
}
