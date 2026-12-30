import { getProgression, type Stage } from '../../engine/progression'
import { RAIDS } from '../content/raids'
import type { V2PlayerState, V2RosterState } from '../protocol'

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

export function allyLevelCap(uncap: number): number {
  return 40 + Math.max(0, Math.min(4, Math.floor(uncap || 0))) * 10
}

export function allyXpNeededForLevel(level: number): number {
  return Math.round(80 * Math.pow(Math.max(1, level), 1.4))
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

export function grantAllyXp(
  player: V2PlayerState,
  roster: V2RosterState,
  allyIds: readonly (string | null)[],
  raidXp: number
): void {
  const gain = Math.max(10, Math.round(raidXp * 0.55))
  player.allyXp ??= {}
  for (const id of allyIds) {
    if (!id) continue
    const entry = roster.allies.find((a) => a[0] === id)
    if (!entry) continue
    const cap = allyLevelCap(entry[2])
    if (entry[1] >= cap) {
      delete player.allyXp[id]
      continue
    }
    let lv = Math.max(1, entry[1])
    let xp = (player.allyXp[id] ?? 0) + gain
    while (lv < cap && xp >= allyXpNeededForLevel(lv)) {
      xp -= allyXpNeededForLevel(lv)
      lv++
    }
    entry[1] = lv
    if (lv >= cap) delete player.allyXp[id]
    else player.allyXp[id] = xp
  }
}
