import type { ArmoryState, CombatState, HistoryState, PlayerState, WorktreeRecord } from '../protocol'
import { MAX_PENDING_FOCUS_CHESTS } from './combat'
import { advanceFarmGrowth, TOOL_GROWTH_AMOUNT } from './farm'
import { createArchiveKin } from './kin'
import { addItem } from './skill-loop'

export const TOOL_COOLDOWN_MS = 5000
export const RAIN_INTERVAL_MS = 30_000
export const MIN_DONE_DURATION_MS = 30_000
export const MAX_HISTORY_RECORDS = 100
export const MAX_SPIRIT_POWER_PRECISION = 1e6

const FOCUS_SEED_POOL = ['seed_crimson_berry', 'seed_gold_rice', 'seed_rejuv_herb', 'seed_turtle_melon']

export function computeAuraSpeedBonus(workingWorktreeCount: number): number {
  if (workingWorktreeCount >= 3) return 0.4
  if (workingWorktreeCount === 2) return 0.35
  if (workingWorktreeCount === 1) return 0.25
  return 0
}

export function applyToolHookAura(
  player: PlayerState,
  now: number,
  rng: () => number = Math.random,
  armory?: ArmoryState
): { accepted: boolean; reward?: { kind: 'seed' | 'mastery'; itemId?: string; xp?: number } } {
  if (player.sleeping) return { accepted: false }
  if (now - player.lastToolAt < TOOL_COOLDOWN_MS) {
    return { accepted: false }
  }
  player.lastToolAt = now

  // +2 growth to all growing plots
  advanceFarmGrowth(player, TOOL_GROWTH_AMOUNT, armory)

  // +10% focus progress bar; at 100%, grant random seed or mastery XP pack
  player.focusBar = (player.focusBar ?? 0) + 10
  if (player.focusBar >= 100) {
    player.focusBar -= 100
    if (rng() < 0.65) {
      const idx = Math.floor(rng() * FOCUS_SEED_POOL.length)
      const itemId = FOCUS_SEED_POOL[idx]
      addItem(player.inventory, itemId, 1)
      return { accepted: true, reward: { kind: 'seed', itemId } }
    } else {
      const xpPack = 120
      player.skills.mining.poolXp += xpPack
      player.skills.smithing.poolXp += xpPack
      player.skills.alchemy.poolXp += xpPack
      player.skills.farming.poolXp += xpPack
      player.skills.woodcutting.poolXp += xpPack
      player.skills.fishing.poolXp += xpPack
      return { accepted: true, reward: { kind: 'mastery', xp: xpPack } }
    }
  }
  return { accepted: true }
}

export function awardDaoHeart(player: PlayerState): boolean {
  if (player.sleeping) return false
  const current = Number.isFinite(player.daoHeart) ? Math.max(0, player.daoHeart) : 0
  player.daoHeart = current + 1
  return true
}

export function accrueSpiritPower(player: PlayerState, dtMs: number): number {
  if (player.sleeping || !Number.isFinite(dtMs) || dtMs <= 0) return 0
  const current = Number.isFinite(player.spiritPower) ? Math.max(0, player.spiritPower) : 0
  const addedMinutes = dtMs / 60_000
  player.spiritPower =
    Math.round((current + addedMinutes) * MAX_SPIRIT_POWER_PRECISION) / MAX_SPIRIT_POWER_PRECISION
  return addedMinutes
}

export function awardFocusChest(
  player: PlayerState,
  combat: CombatState,
  now: number,
  source?: string,
  rng: () => number = Math.random
): boolean {
  if (player.sleeping) return false
  const focusCount = combat.pendingChests.filter((c) => c.kind === 'focus').length
  if (focusCount >= MAX_PENDING_FOCUS_CHESTS) return false

  combat.pendingChests.push({
    id: `foc_${now}_${Math.floor(rng() * 10000)}`,
    kind: 'focus',
    createdAt: now,
    source
  })
  player.totalWorkChests += 1
  return true
}

export function archiveWorktreeRecord(
  player: PlayerState,
  history: HistoryState,
  record: Omit<WorktreeRecord, 'crystalsEarned' | 'archivedAt'>,
  now: number,
  armory?: ArmoryState
): WorktreeRecord {
  const crystalsEarned = Math.max(1, Math.min(10, Math.floor(record.focusMinutes / 10) + record.chestsEarned))
  const full: WorktreeRecord = {
    ...record,
    crystalsEarned,
    archivedAt: now
  }
  player.sourceCrystals += crystalsEarned
  history.records.unshift(full)
  if (history.records.length > MAX_HISTORY_RECORDS) {
    history.records.length = MAX_HISTORY_RECORDS
  }
  if (armory) {
    createArchiveKin(armory, full)
  }
  return full
}
