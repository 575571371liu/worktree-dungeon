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

export function xpNeededForRank(rank: number): number {
  return Math.round(400 * Math.pow(Math.max(1, rank), 1.65))
}

export function classXpNeededForLevel(level: number): number {
  return Math.round(120 * Math.pow(Math.max(1, level), 1.5))
}

export function grantPlayerAndClassXp(player: V2PlayerState, classId: string | undefined, raidXp: number): void {
  player.xp += raidXp
  while (player.xp >= xpNeededForRank(player.rank)) {
    player.xp -= xpNeededForRank(player.rank)
    player.rank++
  }
  if (!classId) return
  player.classXp ??= {}
  let level = player.classLevels[classId] ?? 1
  let xp = level >= 20 ? 0 : (player.classXp[classId] ?? 0) + Math.max(10, Math.round(raidXp * 0.6))
  while (level < 20 && xp >= classXpNeededForLevel(level)) {
    xp -= classXpNeededForLevel(level)
    level++
  }
  player.classLevels[classId] = level
  player.classXp[classId] = level >= 20 ? 0 : xp
}
