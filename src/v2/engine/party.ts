import { error } from './errors'
import { buildGridV2, type GridAura, type GridV2 } from '../../engine/grid-v2'
import type { WeaponKind } from '../../content/elements'
import { WEAPON_BY_ID } from '../../content/weapons'
import { ALLY_BY_ID, getAllyCombatKit } from '../content/allies'
import { CLASS_BY_ID } from '../content/classes'
import { SUMMON_BY_ID } from '../content/summons'
import type { V2PlayerState, V2RosterState, V2UnitRuntime } from '../protocol'

export function buildParty(
  player: V2PlayerState,
  roster: V2RosterState
): { units: V2UnitRuntime[]; grid: GridV2; aura: GridAura } {
  const preset = roster.presets[roster.activePresetIndex]
  if (
    !preset ||
    !CLASS_BY_ID[preset.classId] ||
    preset.gridUids.length !== 9 ||
    preset.mainSummonIds.length !== 2 ||
    preset.subSummonIds.length !== 4 ||
    preset.allyIds.length !== 3
  ) {
    throw error('Invalid preset')
  }
  if (!preset.mainhandUid) throw error('Main weapon required')
  const summonIds = [...preset.mainSummonIds, ...preset.subSummonIds].filter((x): x is string => x !== null)
  if (new Set(summonIds).size !== summonIds.length) throw error('Invalid preset')
  const ids = [preset.mainhandUid, ...preset.gridUids].filter((x): x is string => x !== null)
  if (ids.length > 10 || new Set(ids).size !== ids.length) throw error('Invalid grid')
  const weapons = ids.map((id) => {
    const weapon = roster.weapons.find((w) => w[0] === id)
    if (!weapon) throw error('Weapon is not owned')
    return weapon
  })
  if (weapons[0] && !CLASS_BY_ID[preset.classId].weaponKinds.includes(WEAPON_BY_ID[weapons[0][1]].kind)) {
    throw error('Invalid main weapon')
  }
  if (preset.allyIds.length !== 3 || new Set(preset.allyIds).size !== 3) {
    throw error('Three distinct allies are required')
  }

  const classDef = CLASS_BY_ID[preset.classId]
  const partyUnitKinds: WeaponKind[][] = [classDef.weaponKinds]
  const ownedAllies: { id: string; lv: number; uncap: number; awake: number }[] = []
  let partyPassiveAtk = 0
  for (const id of preset.allyIds) {
    if (!id || !ALLY_BY_ID[id]) throw error('Ally is not owned')
    const owned = roster.allies.find((a) => a[0] === id)
    if (!owned) throw error('Ally is not owned')
    ownedAllies.push({ id, lv: owned[1] ?? 1, uncap: owned[2] ?? 0, awake: owned[3] ?? 0 })
    partyUnitKinds.push([ALLY_BY_ID[id].weaponKind])
    const kit = getAllyCombatKit(id)
    for (const pas of kit.passives) partyPassiveAtk += pas.partyAtkPct ?? 0
  }

  const aura: GridAura = { normal: 0, lord: 0, elemental: 0 }
  for (const id of preset.mainSummonIds) {
    if (!id) continue
    const owned = roster.summons.find((s) => s[0] === id)
    if (!owned || !SUMMON_BY_ID[id]) throw error('Summon is not owned')
    const a = SUMMON_BY_ID[id].aura
    const mult = 1 + (owned[1] ?? 0) * 0.1
    aura.normal += (a.normal ?? 0) * mult
    aura.lord += (a.lord ?? 0) * mult
    aura.elemental += (a.elemental ?? 0) * mult
  }

  const grid = buildGridV2(weapons, aura, { partyUnitKinds })
  let bonusHp = 0
  let bonusAttack = partyPassiveAtk
  for (const id of preset.subSummonIds) {
    if (!id) continue
    if (!roster.summons.some((s) => s[0] === id) || !SUMMON_BY_ID[id]) throw error('Summon is not owned')
    const sub = SUMMON_BY_ID[id].sub
    grid.cap += sub.cap ?? 0
    bonusHp += sub.hp ?? 0
    bonusAttack += sub.attack ?? 0
  }
  for (const [id, level] of Object.entries(player.classLevels)) {
    if (level >= 20) {
      const shared = CLASS_BY_ID[id]?.shared
      bonusHp += shared?.hp ?? 0
      bonusAttack += shared?.attack ?? 0
      grid.cap += shared?.cap ?? 0
    }
  }

  const create = (
    id: string,
    hp: number,
    attack: number,
    element: V2UnitRuntime['element'],
    chargeMax: number,
    extraHpPct = 0,
    extraAtkPct = 0,
    startCharge = 0
  ): V2UnitRuntime => ({
    id,
    element,
    hp: Math.round(hp * (1 + grid.hp + bonusHp + extraHpPct)),
    maxHp: Math.round(hp * (1 + grid.hp + bonusHp + extraHpPct)),
    attack: Math.round((attack + grid.attack) * (1 + bonusAttack + extraAtkPct)),
    charge: Math.min(chargeMax, Math.max(0, startCharge)),
    chargeMax,
    skillCds: [0, 0, 0],
    guard: false,
    taunt: 0,
    endure: 0,
    evade: 0,
    shield: 0,
    debuffs: []
  })

  const element = weapons[0] ? WEAPON_BY_ID[weapons[0][1]].element : 'fire'
  const units = [create(preset.classId, 2500, 400, element, 100)]
  for (const item of ownedAllies) {
    const a = ALLY_BY_ID[item.id]
    const growth = 1 + Math.max(0, item.lv - 1) * 0.012 + Math.max(0, item.uncap) * 0.08 + Math.max(0, item.awake) * 0.04
    const kit = getAllyCombatKit(item.id)
    let selfHp = 0
    let selfAtk = 0
    let startCharge = 0
    for (const pas of kit.passives) {
      selfHp += pas.hpPct ?? 0
      selfAtk += pas.atkPct ?? 0
      startCharge += pas.startCharge ?? 0
    }
    units.push(
      create(
        item.id,
        Math.round(a.hp * growth),
        Math.round(a.attack * growth),
        a.element,
        a.chargeMax,
        selfHp,
        selfAtk,
        startCharge
      )
    )
  }
  return { units, grid, aura }
}
