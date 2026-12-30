import { elementMultiplier, type ElementType, type WeaponKind } from '../content/elements'
import { WEAPON_BY_ID, type WeaponStats } from '../content/weapons'

// Compact tuple is also the v2 roster's on-disk representation.
export type WeaponInstanceV2 = [uid: string, defId: string, star: number, skillLv: number, awakeType: 'attack' | 'defense' | 'multi' | null, awakeLv: number, gem2: 'highHp' | 'lowHp' | 'perTurn' | 'lowHpDefense' | null, gem3: 'cap' | null]
export type GridAura = { normal: number; lord: number; elemental: number }
export type GridBuildContext = { partyUnitKinds?: readonly (readonly WeaponKind[])[] }
export type GridSynergyInfo = { masteryMatches: number; typeBoostMatches: number; extraCap: number; extraMulti: number }
export type GridV2 = {
  attack: number; normal: number; lord: number; relic: number; highHp: number; lowHp: number
  lowHpDefense: number; elemental: number; perTurn: number; crit: number; hp: number; cap: number
  trueDamage: number; double: number; triple: number; echo: number; seraphicElements: ElementType[]
  synergy?: GridSynergyInfo
}
export type DamageKind = 'normal' | 'ougi' | 'skill'
export const BASE_CAP: Record<DamageKind, number> = { normal: 440000, ougi: 1685000, skill: 630000 }
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n))
export function buildGridV2(weapons: readonly WeaponInstanceV2[], aura: GridAura, context?: GridBuildContext): GridV2 {
  if (weapons.length > 10) throw new RangeError('A grid can contain at most ten weapons')
  if (new Set(weapons.map(w => w[0])).size !== weapons.length) throw new Error('Duplicate weapon instance')
  const synergy: GridSynergyInfo = { masteryMatches: 0, typeBoostMatches: 0, extraCap: 0, extraMulti: 0 }
  const out: GridV2 = { attack: 0, normal: 0, lord: 0, relic: 0, highHp: 0, lowHp: 0, lowHpDefense: 0, elemental: 0, perTurn: 0, crit: 0, hp: 0, cap: 0, trueDamage: 0, double: 0, triple: 0, echo: 0, seraphicElements: [], synergy }
  let lordAmplify = 0
  const kindCounts: Partial<Record<WeaponKind, number>> = {}
  for (const w of weapons) {
    const def = WEAPON_BY_ID[w[1]]
    if (!def) throw new Error(`Unknown weapon definition: ${w[1]}`)
    lordAmplify += def.stats.lordAmplify ?? 0
    kindCounts[def.kind] = (kindCounts[def.kind] ?? 0) + 1
  }
  for (const [uid, id, star, skillLv, awakeType, awakeLv, gem2, gem3] of weapons) {
    if (!uid || !Number.isInteger(star) || star < 0 || star > 5 || !Number.isInteger(skillLv) || skillLv < 1 || skillLv > 20 || !Number.isInteger(awakeLv) || awakeLv < 0 || awakeLv > 10) throw new RangeError('Invalid weapon instance')
    const def = WEAPON_BY_ID[id]
    const stats: WeaponStats = def.stats
    const scale = 1 + .03 * (skillLv - 1)
    out.attack += def.attack * (1 + star * .05) * (awakeType === 'attack' ? 1 + .01 * awakeLv : 1)
    out.normal += (stats.normal ?? 0) * scale * (1 + aura.normal)
    out.lord += (stats.lord ?? 0) * scale * (1 + aura.lord + lordAmplify)
    out.relic += (stats.relic ?? 0) * scale
    out.highHp += (stats.highHp ?? 0) * scale
    out.lowHp += (stats.lowHp ?? 0) * scale
    out.lowHpDefense += (stats.lowHpDefense ?? 0) * scale + (awakeType === 'defense' ? .01 * awakeLv : 0)
    out.elemental += (stats.elemental ?? 0) * scale
    out.perTurn += (stats.perTurn ?? 0) * scale
    // Critical seeds belong to the lord series and take its aura.
    out.crit += (stats.crit ?? 0) * scale * (def.series === 'lord2' || def.series === 'lord1' || def.series === 'lord3' ? 1 + aura.lord + lordAmplify : 1)
    out.hp += (stats.hp ?? 0) * scale * (def.series === 'lord1' || def.series === 'lord2' || def.series === 'lord3' ? 1 + aura.lord + lordAmplify : def.series === 'primal' ? 1 + aura.normal : 1) + (awakeType === 'defense' ? .01 * awakeLv : 0)
    out.cap += stats.cap ?? 0
    out.trueDamage += stats.trueDamage ?? 0
    out.double += (stats.double ?? 0) + (awakeType === 'multi' ? .01 * awakeLv : 0)
    out.triple += stats.triple ?? 0
    out.echo += stats.echo ?? 0
    if (stats.seraphic && !out.seraphicElements.includes(def.element)) out.seraphicElements.push(def.element)
    if (def.series === 'ultimate' && gem2) out[gem2] += gem2 === 'perTurn' ? .02 : .10
    if (def.series === 'ultimate' && gem3 === 'cap') out.cap += .10
    // Dynamic synergy: Mastery Relic scales with same-kind weapons in grid (up to 5 peers).
    if (def.series === 'mastery_relic') {
      const sameKindPeers = Math.min(5, Math.max(0, (kindCounts[def.kind] ?? 1) - 1))
      if (sameKindPeers > 0) {
        out.attack += def.attack * 0.04 * sameKindPeers
        out.normal += 0.04 * sameKindPeers * (1 + aura.normal)
        out.lord += 0.04 * sameKindPeers * (1 + aura.lord + lordAmplify)
        out.cap += 0.02 * sameKindPeers
        synergy.masteryMatches += sameKindPeers
        synergy.extraCap += 0.02 * sameKindPeers
      }
    }
    // Dynamic synergy: Type Boost scales with party members sharing this weapon kind (0..4).
    if (def.series === 'type_boost') {
      const matched = context?.partyUnitKinds
        ? Math.min(4, context.partyUnitKinds.filter((kinds) => kinds.includes(def.kind)).length)
        : 1
      if (matched > 0) {
        out.double += 0.04 * matched
        out.triple += 0.03 * matched
        out.cap += 0.02 * matched
        synergy.typeBoostMatches = Math.max(synergy.typeBoostMatches, matched)
        synergy.extraMulti += 0.07 * matched
        synergy.extraCap += 0.02 * matched
      }
    }
  }
  out.crit = clamp(out.crit, 0, 1)
  out.double = clamp(out.double, 0, 1)
  out.triple = clamp(out.triple, 0, 1)
  return out
}
export function gridMultipliers(grid: GridV2, attacker: ElementType, defender: ElementType, hpRatio: number, turn: number, aura: GridAura, critical: boolean): readonly number[] {
  const hp = clamp(hpRatio, 0, 1)
  const advantage = elementMultiplier(attacker, defender)
  return [1 + grid.normal, 1 + grid.lord, 1 + grid.relic, 1 + grid.highHp * hp * hp, 1 + grid.lowHp * (1 - hp) ** 2, advantage + aura.elemental + grid.elemental + Math.min(.75, grid.perTurn * Math.max(0, turn - 1)), critical && advantage === 1.5 ? 1.5 : 1]
}
export function softCap(damage: number, cap: number): number {
  if (!Number.isFinite(damage) || !Number.isFinite(cap) || cap <= 0) throw new RangeError('Invalid damage or cap')
  return Math.min(Math.max(0, damage), cap) + Math.max(0, damage - cap) * .05
}
export function resolveGridHit(grid: GridV2, args: { baseDamage: number; attacker: ElementType; defender: ElementType; hpRatio: number; turn: number; aura: GridAura; kind: DamageKind; critRoll: number; cap?: number }): number {
  const critical = args.critRoll < grid.crit
  const raw = args.baseDamage * gridMultipliers(grid, args.attacker, args.defender, args.hpRatio, args.turn, args.aura, critical).reduce((a, b) => a * b, 1)
  const limited = softCap(raw, (args.cap ?? BASE_CAP[args.kind]) * (1 + grid.cap))
  const bonus = grid.seraphicElements.includes(args.attacker) && elementMultiplier(args.attacker, args.defender) === 1.5 ? 1.23 : 1
  return limited * bonus + grid.trueDamage
}
export function chargeForHits(hits: 1 | 2 | 3): number { return hits === 1 ? 10 : hits === 2 ? 22 : 37 }
export function rollNormalHits(grid: GridV2, random: number): 1 | 2 | 3 {
  if (random < grid.triple) return 3
  if (random < grid.triple + (1 - grid.triple) * grid.double) return 2
  return 1
}
