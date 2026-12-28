// Inspired by BInBilibili/juchang-idle (MIT)
// Precomputed RuneScape / Melvor Idle 1-99 exponential XP table.

export const MAX_LEVEL = 99

export const XP_TABLE: readonly number[] = (() => {
  const table: number[] = new Array(MAX_LEVEL + 1).fill(0)
  let points = 0
  for (let level = 1; level < MAX_LEVEL; level++) {
    points += Math.floor(level + 300 * Math.pow(2, level / 7))
    table[level + 1] = Math.floor(points / 4)
  }
  return table
})()

export function xpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))
  return XP_TABLE[clamped]
}

export function levelFromXp(xp: number): number {
  const safeXp = Number.isFinite(xp) && xp > 0 ? xp : 0
  let lo = 1
  let hi = MAX_LEVEL
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (XP_TABLE[mid] <= safeXp) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return lo
}

export function xpProgress(xp: number): { level: number; current: number; next: number; ratio: number } {
  const level = levelFromXp(xp)
  if (level >= MAX_LEVEL) {
    const cap = XP_TABLE[MAX_LEVEL]
    return { level, current: Math.max(0, xp - cap), next: 0, ratio: 1 }
  }
  const base = XP_TABLE[level]
  const next = XP_TABLE[level + 1]
  const span = Math.max(1, next - base)
  const current = Math.max(0, xp - base)
  return { level, current, next: span, ratio: Math.min(1, current / span) }
}

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0'
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1)}k`
  return Math.floor(n).toLocaleString('en-US')
}

export function fmtTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}
