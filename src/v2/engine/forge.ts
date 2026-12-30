import { error } from './errors'
import { WEAPON_BY_ID, type WeaponRarity } from '../../content/weapons'
import { ALLY_BY_ID } from '../content/allies'
import { SUMMON_BY_ID } from '../content/summons'
import type { WeaponInstanceV2 } from '../../engine/grid-v2'
import type { V2PlayerState, V2RosterState } from '../protocol'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const RARITY_RANK: Record<WeaponRarity, number> = { r: 1, sr: 2, ssr: 3 }

export type LegendaryStageCost = {
  stage: number
  gold: number
  materials: Record<string, number>
}

export const LEGENDARY_STAGES: readonly LegendaryStageCost[] = [
  { stage: 1, gold: 400, materials: { lord_core: 4, weapon_scrap: 20 } },
  { stage: 2, gold: 800, materials: { dragon_core: 4, soul: 2 } },
  { stage: 3, gold: 1200, materials: { soul: 4, ancient_core: 2 } },
  { stage: 4, gold: 1800, materials: { ancient_core: 5, awakening_stone: 3 } },
  { stage: 5, gold: 2600, materials: { ancient_core: 6, awakening_stone: 5 } }
]

export function advanceLegendary(
  player: V2PlayerState,
  roster: V2RosterState,
  allyId: string
): { player: V2PlayerState; roster: V2RosterState; step: number; unlocked: boolean } {
  const p = clone(player)
  const r = clone(roster)
  const def = ALLY_BY_ID[allyId]
  if (!def || !def.legendary) throw error('Invalid legendary ally')
  if (p.unlockedStage < 5) throw error('Stage locked')
  const current = r.legendaryProgress[allyId] ?? 0
  if (current >= 5) throw error('Already unlocked')
  const cost = LEGENDARY_STAGES[current]
  if (p.gold < cost.gold) throw error('Insufficient gold')
  for (const [mat, qty] of Object.entries(cost.materials)) {
    if ((p.materials[mat] ?? 0) < qty) throw error('Insufficient materials')
  }
  p.gold -= cost.gold
  for (const [mat, qty] of Object.entries(cost.materials)) {
    p.materials[mat] -= qty
  }
  const next = current + 1
  r.legendaryProgress[allyId] = next
  let unlocked = false
  if (next >= 5 && !r.allies.some((a) => a[0] === allyId)) {
    r.allies.push([allyId, 1, 0, 0])
    unlocked = true
  }
  return { player: p, roster: r, step: next, unlocked }
}

export const ALLY_UNCAP_COSTS: readonly { gold: number; materials: Record<string, number> }[] = [
  { gold: 150, materials: { weapon_scrap: 8 } },
  { gold: 400, materials: { lord_core: 4, weapon_scrap: 12 } },
  { gold: 900, materials: { dragon_core: 4, soul: 2 } },
  { gold: 1800, materials: { ancient_core: 4, awakening_stone: 2 } }
]

export function uncapAlly(
  player: V2PlayerState,
  roster: V2RosterState,
  allyId: string
): { player: V2PlayerState; roster: V2RosterState; uncap: number } {
  const p = clone(player)
  const r = clone(roster)
  if (!ALLY_BY_ID[allyId]) throw error('Ally unavailable')
  const entry = r.allies.find((a) => a[0] === allyId)
  if (!entry) throw error('Ally is not owned')
  if (entry[2] >= 4) throw error('Maximum uncap')
  const cost = ALLY_UNCAP_COSTS[entry[2]]
  if (p.gold < cost.gold) throw error('Insufficient gold')
  for (const [mat, qty] of Object.entries(cost.materials)) {
    if ((p.materials[mat] ?? 0) < qty) throw error('Insufficient materials')
  }
  p.gold -= cost.gold
  for (const [mat, qty] of Object.entries(cost.materials)) {
    p.materials[mat] -= qty
  }
  entry[2]++
  return { player: p, roster: r, uncap: entry[2] }
}

export function awakeAlly(
  player: V2PlayerState,
  roster: V2RosterState,
  allyId: string
): { player: V2PlayerState; roster: V2RosterState; awake: number } {
  const p = clone(player)
  const r = clone(roster)
  if (!ALLY_BY_ID[allyId]) throw error('Ally unavailable')
  const entry = r.allies.find((a) => a[0] === allyId)
  if (!entry) throw error('Ally is not owned')
  if (entry[3] >= 8) throw error('Maximum awakening')
  const nextLv = entry[3] + 1
  const goldCost = nextLv * 180
  if (p.gold < goldCost) throw error('Insufficient gold')
  const fragNeed = nextLv * 2
  const stoneHave = p.materials.awakening_stone ?? 0
  const fragHave = p.materials.awakening_fragment ?? 0
  if (fragHave >= fragNeed) {
    p.materials.awakening_fragment = fragHave - fragNeed
  } else if (stoneHave >= 1) {
    p.materials.awakening_stone = stoneHave - 1
  } else {
    throw error('Insufficient materials')
  }
  p.gold -= goldCost
  entry[3] = nextLv
  return { player: p, roster: r, awake: nextLv }
}

export function starSummon(
  player: V2PlayerState,
  roster: V2RosterState,
  summonId: string
): { player: V2PlayerState; roster: V2RosterState; star: number } {
  const p = clone(player)
  const r = clone(roster)
  if (!SUMMON_BY_ID[summonId]) throw error('Summon unavailable')
  const entry = r.summons.find((s) => s[0] === summonId)
  if (!entry) throw error('Summon is not owned')
  if (entry[1] >= 3) throw error('Maximum star')
  const stoneHave = p.materials.summon_stone ?? 0
  const scrapNeed = (entry[1] + 1) * 15
  if (stoneHave >= 1) {
    p.materials.summon_stone = stoneHave - 1
  } else if ((p.materials.weapon_scrap ?? 0) >= scrapNeed) {
    p.materials.weapon_scrap = (p.materials.weapon_scrap ?? 0) - scrapNeed
  } else {
    throw error('Insufficient materials')
  }
  entry[1]++
  return { player: p, roster: r, star: entry[1] }
}

export function addWeapon(
  player: V2PlayerState,
  roster: V2RosterState,
  weapon: WeaponInstanceV2,
  tier?: WeaponRarity
): { player: V2PlayerState; roster: V2RosterState; salvaged: boolean } {
  const p = clone(player)
  const r = clone(roster)
  const def = WEAPON_BY_ID[weapon[1]]
  if (!def || r.weapons.some((w) => w[0] === weapon[0])) throw error('Invalid weapon')
  const effectiveTier = tier ?? def.rarity
  const filter = p.settings.autoSalvageTier
  const salvaged =
    r.weapons.length >= 300 ||
    (filter === 'sr' && effectiveTier !== 'ssr') ||
    (filter === 'r' && effectiveTier === 'r')
  if (salvaged) p.materials.weapon_scrap = (p.materials.weapon_scrap ?? 0) + 1
  else r.weapons.push(weapon)
  return { player: p, roster: r, salvaged }
}

export function craftWeapon(
  player: V2PlayerState,
  roster: V2RosterState,
  weaponId: string
): { player: V2PlayerState; roster: V2RosterState; weapon: WeaponInstanceV2 } {
  const p = clone(player)
  const r = clone(roster)
  const def = WEAPON_BY_ID[weaponId]
  if (!def || !def.craftRecipe) throw error('Recipe unavailable')
  const recipe = def.craftRecipe
  if (p.unlockedStage < recipe.stage) throw error('Stage locked')
  if (r.weapons.length >= 300) throw error('Inventory full')
  if (p.gold < recipe.gold) throw error('Insufficient gold')
  for (const [mat, qty] of Object.entries(recipe.materials)) {
    if ((p.materials[mat] ?? 0) < qty) throw error('Insufficient materials')
  }
  p.gold -= recipe.gold
  for (const [mat, qty] of Object.entries(recipe.materials)) {
    p.materials[mat] -= qty
  }
  let n = r.weapons.length + 1
  let uid = `craft_${weaponId}_${n}`
  while (r.weapons.some((w) => w[0] === uid)) {
    n++
    uid = `craft_${weaponId}_${n}`
  }
  const weapon: WeaponInstanceV2 = [uid, weaponId, 0, 1, null, 0, null, null]
  // Manual crafting strictly bypasses autoSalvageTier.
  r.weapons.push(weapon)
  return { player: p, roster: r, weapon }
}

export function forgeWeapon(
  player: V2PlayerState,
  roster: V2RosterState,
  uid: string,
  action:
    | { kind: 'star'; material: string }
    | { kind: 'skill' }
    | { kind: 'awake'; path: 'attack' | 'defense' | 'multi' }
    | { kind: 'gem'; slot: 2 | 3; gem: string }
): { player: V2PlayerState; roster: V2RosterState } {
  const p = clone(player)
  const r = clone(roster)
  const w = r.weapons.find((x) => x[0] === uid)
  if (!w) throw error('Weapon unavailable')
  const consume = (id: string, n: number) => {
    if ((p.materials[id] ?? 0) < n) throw error('Insufficient materials')
    p.materials[id] -= n
  }
  if (action.kind === 'star') {
    if (w[2] >= 5) throw error('Maximum star')
    const dupe = r.weapons.find((x) => x[0] === action.material && x[1] === w[1] && x[0] !== uid)
    if (dupe) {
      if (r.presets.some((pre) => pre.mainhandUid === dupe[0] || pre.gridUids.includes(dupe[0]))) {
        throw error('Weapon is equipped')
      }
      r.weapons = r.weapons.filter((x) => x[0] !== dupe[0])
    } else {
      if (action.material !== 'weapon_stone' && action.material !== 'weapon_scrap') {
        throw error('Invalid material')
      }
      consume(action.material, action.material === 'weapon_stone' ? 1 : (w[2] + 1) * 10)
    }
    w[2]++
  } else if (action.kind === 'skill') {
    if (w[3] >= 20) throw error('Maximum skill level')
    consume('weapon_scrap', w[3])
    w[3]++
  } else if (action.kind === 'awake') {
    if (w[5] >= 10 || (w[4] && w[4] !== action.path)) throw error('Invalid awakening')
    consume('awakening_stone', w[5] + 1)
    w[4] = action.path
    w[5]++
  } else {
    if (WEAPON_BY_ID[w[1]].series !== 'ultimate') throw error('Invalid weapon')
    if (action.slot === 2) {
      if (!['highHp', 'lowHp', 'perTurn', 'lowHpDefense'].includes(action.gem)) {
        throw error('Invalid gem')
      }
      consume('gem_core', 1)
      w[6] = action.gem as WeaponInstanceV2[6]
    } else {
      if (action.gem !== 'cap') throw error('Invalid gem')
      consume('gem_core', 1)
      w[7] = 'cap'
    }
  }
  return { player: p, roster: r }
}

export function salvageWeapon(
  player: V2PlayerState,
  roster: V2RosterState,
  uid: string
): { player: V2PlayerState; roster: V2RosterState; scrap: number; gold: number } {
  const p = clone(player)
  const r = clone(roster)
  const w = r.weapons.find((x) => x[0] === uid)
  if (!w) throw error('Weapon unavailable')
  if (r.presets.some((pre) => pre.mainhandUid === uid || pre.gridUids.includes(uid))) {
    throw error('Weapon is equipped')
  }
  r.weapons = r.weapons.filter((x) => x[0] !== uid)
  const scrap = 1 + w[2] + Math.floor((w[3] - 1) / 3)
  const gold = 20 + w[2] * 15
  p.materials.weapon_scrap = (p.materials.weapon_scrap ?? 0) + scrap
  p.gold += gold
  return { player: p, roster: r, scrap, gold }
}

export function salvageAllWeapons(
  player: V2PlayerState,
  roster: V2RosterState,
  maxRarity: 'r' | 'sr'
): { player: V2PlayerState; roster: V2RosterState; count: number; scrap: number; gold: number } {
  const p = clone(player)
  const r = clone(roster)
  const equipped = new Set<string>()
  for (const pre of r.presets) {
    if (pre.mainhandUid) equipped.add(pre.mainhandUid)
    for (const u of pre.gridUids) if (u) equipped.add(u)
  }
  const limit = RARITY_RANK[maxRarity]
  let count = 0
  let scrap = 0
  let gold = 0
  const kept: WeaponInstanceV2[] = []
  for (const w of r.weapons) {
    const def = WEAPON_BY_ID[w[1]]
    const isProtected =
      equipped.has(w[0]) ||
      w[2] > 0 ||
      w[3] > 1 ||
      w[5] > 0 ||
      !def ||
      RARITY_RANK[def.rarity] > limit
    if (isProtected) {
      kept.push(w)
    } else {
      count++
      scrap += 1
      gold += 20
    }
  }
  r.weapons = kept
  if (count > 0) {
    p.materials.weapon_scrap = (p.materials.weapon_scrap ?? 0) + scrap
    p.gold += gold
  }
  return { player: p, roster: r, count, scrap, gold }
}

export function autoGrid(
  roster: V2RosterState,
  mode: 'dps' | 'crit' | 'tank' | 'ougi'
): V2RosterState {
  const r = clone(roster)
  const p = r.presets[r.activePresetIndex]
  if (!p) throw error('Invalid preset')
  const mainhand = p.mainhandUid ? r.weapons.find((w) => w[0] === p.mainhandUid) : undefined
  const mhElement = mainhand ? WEAPON_BY_ID[mainhand[1]]?.element : null

  const score = (w: WeaponInstanceV2): number => {
    const d = WEAPON_BY_ID[w[1]]
    const s = d.stats
    const sameEl = mhElement && d.element === mhElement ? 1 : 0
    const starScale = 1 + w[2] * 0.05 + (w[3] - 1) * 0.02
    let base = d.attack * starScale
    if (sameEl) base += 180
    if (sameEl && d.series === 'seraphic') base += 900
    if (d.series === 'ultimate') base += (sameEl ? 650 : 350) + (w[7] === 'cap' ? 200 : 0)

    if (mode === 'crit') {
      base += (s.crit ?? 0) * 3000 + (s.highHp ?? 0) * 700 + (s.lord ?? 0) * 600
    } else if (mode === 'tank') {
      base +=
        (s.hp ?? 0) * 2800 +
        (s.lowHpDefense ?? 0) * 2600 +
        (w[4] === 'defense' ? w[5] * 35 : 0)
    } else if (mode === 'ougi') {
      base +=
        (s.cap ?? 0) * 3200 +
        (s.trueDamage ?? 0) * 8 +
        (s.perTurn ?? 0) * 2500 +
        (w[7] === 'cap' ? 350 : 0)
    } else {
      base +=
        ((s.normal ?? 0) + (s.lord ?? 0) + (s.relic ?? 0)) * 1800 +
        (s.lordAmplify ?? 0) * 1400 +
        (s.echo ?? 0) * 1000 +
        (s.triple ?? 0) * 900 +
        (s.trueDamage ?? 0) * 5
    }
    return base
  }

  p.gridUids = r.weapons
    .filter((w) => w[0] !== p.mainhandUid)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 9)
    .map((w) => w[0])
  while (p.gridUids.length < 9) p.gridUids.push(null)
  return r
}
