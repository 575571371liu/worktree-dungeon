import { CODEX_SETS, type CodexSetBonus, type CodexSetDef } from '../content/codex'
import type { CodexState, PlayerState } from '../protocol'

export function createEmptyCodex(): CodexState {
  return { gear: [], crops: [], monsters: [] }
}

export function normalizeCodex(raw: unknown): CodexState {
  const base = createEmptyCodex()
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return base
  const source = raw as Record<string, unknown>
  for (const kind of ['gear', 'crops', 'monsters'] as const) {
    const list = Array.isArray(source[kind]) ? source[kind] : []
    const seen = new Set<string>()
    for (const entry of list) {
      if (typeof entry !== 'string' || entry.length === 0 || seen.has(entry)) continue
      seen.add(entry)
      base[kind].push(entry)
    }
  }
  return base
}

export function registerCodexEntry(player: PlayerState, kind: keyof CodexState, id: string): boolean {
  if (!player.codex) player.codex = createEmptyCodex()
  const list = player.codex[kind]
  if (!list || list.includes(id)) return false
  list.push(id)
  return true
}

export function getCodexSetProgress(
  player: PlayerState,
  set: CodexSetDef
): { owned: number; total: number; complete: boolean } {
  const discovered = new Set(player.codex?.[set.kind] ?? [])
  let owned = 0
  for (const id of set.requiredIds) {
    if (discovered.has(id)) owned += 1
  }
  return { owned, total: set.requiredIds.length, complete: owned >= set.requiredIds.length }
}

export function getCompletedCodexSets(player: PlayerState): CodexSetDef[] {
  return CODEX_SETS.filter((set) => getCodexSetProgress(player, set).complete)
}

export function getCodexBonuses(player: PlayerState): Required<CodexSetBonus> {
  const total: Required<CodexSetBonus> = {
    combatAtkMul: 0,
    drBonus: 0,
    maxHpBonus: 0,
    farmGrowthBonus: 0,
    farmYieldBonus: 0,
    combatXpBonus: 0,
    preserveBonus: 0
  }
  for (const set of getCompletedCodexSets(player)) {
    total.combatAtkMul += set.bonus.combatAtkMul ?? 0
    total.drBonus += set.bonus.drBonus ?? 0
    total.maxHpBonus += set.bonus.maxHpBonus ?? 0
    total.farmGrowthBonus += set.bonus.farmGrowthBonus ?? 0
    total.farmYieldBonus += set.bonus.farmYieldBonus ?? 0
    total.combatXpBonus += set.bonus.combatXpBonus ?? 0
    total.preserveBonus += set.bonus.preserveBonus ?? 0
  }
  return total
}

export function getCodexTitles(player: PlayerState): { zh: string; ops: string }[] {
  return getCompletedCodexSets(player).map((set) => ({ zh: set.titleZh, ops: set.titleOps }))
}
