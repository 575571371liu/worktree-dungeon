import { error } from './errors'
import { buildGridV2, chargeForHits, resolveGridHit, rollNormalHits, type GridAura, type GridV2 } from '../../engine/grid-v2'
import { ELEMENT_META, type ElementType, type WeaponKind } from '../../content/elements'
import { ALLY_BY_ID, getAllyCombatKit, getMainhandOugiBonus } from '../content/allies'
import { CLASS_BY_ID, type SkillEffect } from '../content/classes'
import { getEndlessScaling, getRaidMaterialChance, getRaidStaminaCost, RAID_BY_ID, type OmenDef } from '../content/raids'
import { SUMMON_BY_ID } from '../content/summons'
import { WEAPON_BY_ID } from '../../content/weapons'
import { getMaxStamina, type V2BattleLogEntry, type V2BattleState, type V2PlayerState, type V2RosterState, type V2UnitFxTag } from '../protocol'
import { buildParty } from './party'
import { addWeapon } from './forge'
import { grantAllyXp, grantPlayerAndClassXp, updateRaidProgress } from './progression'

const MAX_BATTLE_LOGS = 20
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const normalizeBattleSpeed = (v: unknown): 0.25 | 0.5 | 1 | 2 | 3 =>
  v === 0.25 || v === 0.5 || v === 2 || v === 3 ? v : 1
const ELEMENT_DEBUFF: Record<ElementType, string> = {
  fire: 'burn',
  water: 'slow',
  earth: 'blind',
  wind: 'poison',
  light: 'no_heal',
  dark: 'curse'
}
const omen = (o: OmenDef, kind: 'hp' | 'charge') => ({ id: o.id, kind, cancelRule: o.cancelRule, damage: o.damage, hits: o.hits, ...(o.aoe ? { aoe: true } : {}), progress: 0 })
const advance = (b: V2BattleState, kind: 'hits' | 'damage' | 'burstChain' | 'dispel', n: number) => {
  if (b.pendingOmen?.cancelRule.kind === kind) b.pendingOmen.progress += n
}
const available = (b: V2BattleState) => !!b.boss && !b.result

export function pushBattleLog(
  b: V2BattleState,
  at: number,
  zh: string,
  ops: string,
  tone: V2BattleLogEntry['tone'] = 'info'
): void {
  if (!Array.isArray(b.logs)) b.logs = []
  b.logs.push({ at, zh, ops, tone })
  if (b.logs.length > MAX_BATTLE_LOGS) {
    b.logs.splice(0, b.logs.length - MAX_BATTLE_LOGS)
  }
}

function getGridForRoster(roster: V2RosterState): { grid: GridV2; aura: GridAura } {
  const preset = roster.presets[roster.activePresetIndex]
  const aura: GridAura = { normal: 0, lord: 0, elemental: 0 }
  if (!preset) return { grid: buildGridV2([], aura), aura }
  const weapons = [preset.mainhandUid, ...preset.gridUids]
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
    .map((id) => roster.weapons.find((w) => w[0] === id))
    .filter((w): w is V2RosterState['weapons'][number] => !!w)
  for (const id of preset.mainSummonIds) {
    if (!id) continue
    const def = SUMMON_BY_ID[id]
    const owned = roster.summons.find((s) => s[0] === id)
    if (!def || !owned) continue
    const mult = 1 + (owned[1] ?? 0) * 0.1
    aura.normal += (def.aura.normal ?? 0) * mult
    aura.lord += (def.aura.lord ?? 0) * mult
    aura.elemental += (def.aura.elemental ?? 0) * mult
  }
  const partyUnitKinds: WeaponKind[][] = []
  const classDef = CLASS_BY_ID[preset.classId]
  if (classDef) partyUnitKinds.push(classDef.weaponKinds)
  for (const id of preset.allyIds) {
    if (id && ALLY_BY_ID[id]) partyUnitKinds.push([ALLY_BY_ID[id].weaponKind])
  }
  const grid = buildGridV2(weapons, aura, { partyUnitKinds })
  for (const id of preset.subSummonIds) {
    if (!id) continue
    const def = SUMMON_BY_ID[id]
    if (!def || !roster.summons.some((s) => s[0] === id)) continue
    grid.cap += def.sub.cap ?? 0
  }
  return { grid, aura }
}

function unitLabel(id: string, isHero: boolean): { zh: string; ops: string } {
  if (isHero) {
    const c = CLASS_BY_ID[id]
    return { zh: c?.name ?? '主角', ops: c?.opsName ?? 'Operator' }
  }
  const a = ALLY_BY_ID[id]
  return { zh: a?.name ?? id, ops: a?.opsName ?? id }
}

export function startRaidBattle(
  player: V2PlayerState,
  roster: V2RosterState,
  battle: V2BattleState,
  raidId: string,
  _rng: () => number,
  now = 0
): { player: V2PlayerState; battle: V2BattleState } {
  const raid = RAID_BY_ID[raidId]
  if (!raid || raid.stage > player.unlockedStage) throw error('Raid unavailable')
  const p = copy(player)
  const b = copy(battle)
  const party = buildParty(p, roster)
  if (raid.monoElement) {
    const elems = new Set(party.units.map((u) => u.element))
    if (elems.size !== 1) {
      throw error('Mono-element trial requires all 4 units to share one element.')
    }
  }
  b.activeRaidId = raidId
  b.units = party.units
  b.turn = 1
  b.turnTimerMs = 0
  b.respawnMs = 0
  b.result = null
  b.pendingOmen = null
  b.triggeredHpMarks = []
  b.summonCds = Array(6).fill(0)
  b.guardAllQueued = false
  b.faCursor = { phase: 'skills', unitIndex: 0, skillIndex: 0 }
  b.lastAction = null
  b.potionsLeft = {
    green: Math.min(2, p.potionPool.green),
    blue: Math.min(1, p.potionPool.blue)
  }
  p.potionPool.green -= b.potionsLeft.green
  p.potionPool.blue -= b.potionsLeft.blue
  let bossHp = raid.hp
  let bossAtk = raid.attack
  let startCharge = 0
  const initialBuffs: string[] = []
  let startNoteZh = ''
  let startNoteOps = ''
  if (raid.endless) {
    const scaling = getEndlessScaling(Math.max(1, b.tribulationLayer || 1))
    b.tribulationLayer = scaling.layer
    bossHp = Math.round(raid.hp * scaling.hpMult)
    bossAtk = Math.round(raid.attack * scaling.atkMult)
    startCharge = Math.min(raid.chargeMax - 1, scaling.affix.startCharge)
    if (scaling.affix.buff) initialBuffs.push(scaling.affix.buff)
    startNoteZh = ` · 第${scaling.layer}层(${scaling.affix.name})`
    startNoteOps = ` · L${scaling.layer}(${scaling.affix.opsName})`
  }
  b.boss = {
    hp: bossHp,
    maxHp: bossHp,
    attack: bossAtk,
    element: raid.element,
    charge: startCharge,
    chargeMax: raid.chargeMax,
    defenseDown: 0,
    attackDown: 0,
    buffs: initialBuffs,
    vulnerable: 0,
    noPotion: 0,
    hitShield: raid.hitShield ?? 0
  }
  b.subParts = (raid.subParts ?? []).map((sp) => {
    const spHp = Math.max(1000, Math.round(bossHp * sp.hpRatio))
    const spAtk = Math.max(80, Math.round(bossAtk * sp.attackRatio))
    return {
      id: sp.id,
      name: sp.name,
      opsName: sp.opsName,
      element: sp.element,
      hp: spHp,
      maxHp: spHp,
      attack: spAtk,
      charge: 0,
      chargeMax: sp.chargeMax,
      role: sp.role
    }
  })
  const prioritySubIdx = b.subParts.findIndex((sp) => sp.role === 'shield' || sp.role === 'heal')
  b.targetIndex = prioritySubIdx >= 0 ? prioritySubIdx + 1 : 0
  pushBattleLog(b, now, `开始挑战 ${raid.name}${startNoteZh}`, `Started ${raid.opsName}${startNoteOps}`, 'info')
  return { player: p, battle: b }
}

export function stopRaidBattle(battle: V2BattleState, now = 0): V2BattleState {
  const b = copy(battle)
  const prev = b.activeRaidId ? RAID_BY_ID[b.activeRaidId] : null
  b.activeRaidId = null
  b.boss = null
  b.subParts = []
  b.targetIndex = 0
  b.units = []
  b.pendingOmen = null
  b.triggeredHpMarks = []
  b.summonCds = Array(6).fill(0)
  b.guardAllQueued = false
  b.faCursor = { phase: 'skills', unitIndex: 0, skillIndex: 0 }
  b.lastAction = null
  b.result = null
  b.turn = 0
  b.turnTimerMs = 0
  b.respawnMs = 0
  b.faCursor = undefined
  b.lastAction = null
  if (prev) {
    pushBattleLog(b, now, `已退出 ${prev.name}，回到待命`, `Stopped ${prev.opsName}, idle`, 'warn')
  }
  return b
}

export function setBattleTarget(battle: V2BattleState, targetIndex: number): V2BattleState {
  const b = copy(battle)
  if (!available(b)) throw error('Battle unavailable')
  if (!Number.isInteger(targetIndex) || targetIndex < 0) throw error('Invalid target')
  if (targetIndex === 0) {
    b.targetIndex = 0
    return b
  }
  const sub = b.subParts?.[targetIndex - 1]
  if (!sub || sub.hp <= 0) throw error('Invalid target')
  b.targetIndex = targetIndex
  return b
}

function nextAutoTargetIndex(b: V2BattleState): number {
  const parts = b.subParts ?? []
  const pIdx = parts.findIndex((sp) => sp.hp > 0 && (sp.role === 'shield' || sp.role === 'heal'))
  if (pIdx >= 0) return pIdx + 1
  return 0
}

function applyBossHit(b: V2BattleState, rawDamage: number, now: number, allowSplash = false): number {
  const boss = b.boss!
  const parts = b.subParts ?? []
  const tIdx = b.targetIndex ?? 0
  const targetSub = tIdx >= 1 ? parts[tIdx - 1] : null

  if (targetSub && targetSub.hp > 0) {
    const actual = Math.max(0, Math.round(rawDamage))
    targetSub.hp = Math.max(0, targetSub.hp - actual)
    if (targetSub.hp === 0) {
      pushBattleLog(b, now, `已击破子体：${targetSub.name}！`, `Sub-unit destroyed: ${targetSub.opsName}!`, 'good')
      b.targetIndex = nextAutoTargetIndex(b)
    }
    if (allowSplash) {
      const splash = Math.max(1, Math.round(rawDamage * 0.4))
      boss.hp = Math.max(0, boss.hp - splash)
      for (const sp of parts) {
        if (sp !== targetSub && sp.hp > 0) sp.hp = Math.max(0, sp.hp - splash)
      }
    }
    return actual
  }

  const shieldPartAlive = parts.some((sp) => sp.hp > 0 && sp.role === 'shield')
  const partMitigated = shieldPartAlive ? rawDamage * 0.65 : rawDamage
  let actual: number
  if ((boss.hitShield ?? 0) > 0) {
    actual = Math.max(1, Math.round(partMitigated * 0.4))
    boss.hitShield = Math.max(0, (boss.hitShield ?? 0) - 1)
    boss.hp = Math.max(0, boss.hp - actual)
    if (boss.hitShield === 0) {
      boss.vulnerable = Math.max(boss.vulnerable, 2)
      pushBattleLog(b, now, '计数盾已击破！敌方易伤 2 回合', 'Hit shield broken! Boss vulnerable 2T', 'good')
    }
  } else {
    actual = Math.max(0, Math.round(partMitigated))
    boss.hp = Math.max(0, boss.hp - actual)
  }
  if (allowSplash) {
    const splash = Math.max(1, Math.round(rawDamage * 0.4))
    for (const sp of parts) {
      if (sp.hp > 0) sp.hp = Math.max(0, sp.hp - splash)
    }
  }
  return actual
}

function effects(
  b: V2BattleState,
  roster: V2RosterState,
  unitIndex: number,
  es: SkillEffect[],
  rng: () => number,
  now = 0
): { damage: number; zhParts: string[]; opsParts: string[]; affectedUnits: V2UnitFxTag[] } {
  const boss = b.boss!
  const unit = b.units[unitIndex]
  const { grid, aura } = getGridForRoster(roster)
  const bossMitigation = boss.buffs.includes('shield_buff') ? 0.85 : 1
  let totalDamage = 0
  const zhParts: string[] = []
  const opsParts: string[] = []
  const affectedUnits: V2UnitFxTag[] = []
  const targetIndices = (all: boolean) => (all ? b.units.map((_, i) => i) : [unitIndex])
  for (const e of es) {
    const idxs = targetIndices(e.target === 'all')
    const targets = idxs.map((i) => b.units[i]).filter(Boolean)
    switch (e.kind) {
      case 'damage': {
        const rawBase = (unit.attack * e.amount) / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation
        const resolved = resolveGridHit(grid, {
          baseDamage: rawBase,
          attacker: unit.element,
          defender: boss.element,
          hpRatio: unit.maxHp > 0 ? unit.hp / unit.maxHp : 1,
          turn: Math.max(1, b.turn),
          aura,
          kind: 'skill',
          critRoll: rng()
        })
        const damage = applyBossHit(b, resolved, now)
        totalDamage += damage
        advance(b, 'damage', damage)
        advance(b, 'hits', 1)
        break
      }
      case 'defenseDown':
        boss.defenseDown = Math.min(0.5, boss.defenseDown + e.amount)
        zhParts.push(`Boss破甲${Math.round(boss.defenseDown * 100)}%`)
        opsParts.push(`DEF-${Math.round(boss.defenseDown * 100)}%`)
        break
      case 'attackDown':
        boss.attackDown = Math.min(0.5, boss.attackDown + e.amount)
        zhParts.push(`Boss降攻${Math.round(boss.attackDown * 100)}%`)
        opsParts.push(`ATK-${Math.round(boss.attackDown * 100)}%`)
        break
      case 'delay':
        boss.charge = Math.max(0, boss.charge - e.amount)
        if (b.pendingOmen?.kind === 'charge') b.pendingOmen = null
        zhParts.push(`Boss充能-${e.amount}`)
        opsParts.push(`Charge-${e.amount}`)
        break
      case 'extend':
        boss.chargeMax = Math.min(RAID_BY_ID[b.activeRaidId!].chargeMax + 1, boss.chargeMax + e.amount)
        zhParts.push('充能上限+1')
        opsParts.push('MaxCharge+1')
        break
      case 'dispel':
        if (boss.buffs.length) {
          boss.buffs.splice(0, e.amount)
          advance(b, 'dispel', 1)
          zhParts.push('驱散Boss增益')
          opsParts.push('Dispelled')
        }
        break
      case 'cleanse': {
        const cleanedNamesZh: string[] = []
        const cleanedNamesOps: string[] = []
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          const removed = u.debuffs.splice(0, e.amount)
          const lbl = unitLabel(u.id, i === 0)
          if (removed.length > 0) {
            cleanedNamesZh.push(`#${i + 1}${lbl.zh}`)
            cleanedNamesOps.push(`#${i + 1}`)
            affectedUnits.push({ index: i, tagZh: '净化异常!', tagOps: 'Cleansed', tone: 'cleanse' })
          } else {
            affectedUnits.push({ index: i, tagZh: '净化', tagOps: 'Cleanse', tone: 'cleanse' })
          }
        }
        zhParts.push(cleanedNamesZh.length ? `净化 ${cleanedNamesZh.join('/')}` : `${e.target === 'all' ? '全队' : ''}净化`)
        opsParts.push(cleanedNamesOps.length ? `Cleansed ${cleanedNamesOps.join('/')}` : 'Cleansed')
        break
      }
      case 'taunt':
        unit.taunt = Math.max(unit.taunt, e.amount)
        affectedUnits.push({ index: unitIndex, tagZh: `嘲讽${e.amount}回`, tagOps: `Taunt ${e.amount}T`, tone: 'buff' })
        zhParts.push(`#${unitIndex + 1}嘲讽${e.amount}回`)
        opsParts.push(`#${unitIndex + 1} Taunt ${e.amount}T`)
        break
      case 'endure':
        unit.endure += e.amount
        affectedUnits.push({ index: unitIndex, tagZh: '免死+', tagOps: 'Endure+', tone: 'buff' })
        zhParts.push(`#${unitIndex + 1}免死+${e.amount}`)
        opsParts.push(`#${unitIndex + 1} Endure+${e.amount}`)
        break
      case 'evade':
        unit.evade += e.amount
        affectedUnits.push({ index: unitIndex, tagZh: '闪避+', tagOps: 'Evade+', tone: 'buff' })
        zhParts.push(`#${unitIndex + 1}闪避+${e.amount}`)
        opsParts.push(`#${unitIndex + 1} Evade+${e.amount}`)
        break
      case 'shield':
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          u.shield += e.amount
          affectedUnits.push({ index: i, tagZh: `+白盾${e.amount}`, tagOps: `+SHD ${e.amount}`, tone: 'buff' })
        }
        zhParts.push(`${e.target === 'all' ? '全队' : `#${unitIndex + 1}`}白盾+${e.amount}`)
        opsParts.push(`${e.target === 'all' ? 'Squad ' : `#${unitIndex + 1} `}Shield+${e.amount}`)
        break
      case 'elemShield': {
        const elZh = ELEMENT_META[boss.element]?.zh ?? boss.element
        const elEn = ELEMENT_META[boss.element]?.en ?? boss.element
        const pctNum = Math.round(e.amount * 100)
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          u.elemShield = { element: boss.element, reduce: Math.min(0.8, e.amount), turns: 2 }
          affectedUnits.push({ index: i, tagZh: `${elZh}盾-${pctNum}%`, tagOps: `${elEn}Shd-${pctNum}%`, tone: 'buff' })
        }
        zhParts.push(`${e.target === 'all' ? '全队' : `#${unitIndex + 1}`}${elZh}属性盾-${pctNum}%`)
        opsParts.push(`${e.target === 'all' ? 'Squad ' : `#${unitIndex + 1} `}${elEn} guard -${pctNum}%`)
        break
      }
      case 'invincible':
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          u.invincible = Math.max(u.invincible ?? 0, e.amount)
          affectedUnits.push({ index: i, tagZh: `无敌${e.amount}回`, tagOps: `Invuln ${e.amount}T`, tone: 'buff' })
        }
        zhParts.push(`${e.target === 'all' ? '全队' : `#${unitIndex + 1}`}无敌盾${e.amount}回`)
        opsParts.push(`${e.target === 'all' ? 'Squad ' : `#${unitIndex + 1} `}Invuln ${e.amount}T`)
        break
      case 'heal': {
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          if (u.debuffs.includes('no_heal')) {
            affectedUnits.push({ index: i, tagZh: '禁疗!', tagOps: 'NO_HEAL', tone: 'debuff' })
            continue
          }
          const before = u.hp
          const healAmt = Math.round(u.maxHp * e.amount)
          u.hp = Math.min(u.maxHp, u.hp + healAmt)
          const actual = u.hp - before
          affectedUnits.push({
            index: i,
            tagZh: actual > 0 ? `+${actual}` : '满血',
            tagOps: actual > 0 ? `+${actual}` : 'FULL',
            tone: 'heal'
          })
        }
        const whoLbl = e.target === 'all' ? '全队' : `#${unitIndex + 1}${unitLabel(unit.id, unitIndex === 0).zh}`
        zhParts.push(`${whoLbl}回血${Math.round(e.amount * 100)}%`)
        opsParts.push(`${e.target === 'all' ? 'Squad' : `#${unitIndex + 1}`} Heal ${Math.round(e.amount * 100)}%`)
        break
      }
      case 'revive': {
        const deadIdx = b.units.findIndex((u) => u.hp <= 0)
        if (deadIdx >= 0) {
          const dead = b.units[deadIdx]
          dead.hp = Math.max(1, Math.round(dead.maxHp * e.amount))
          const dLbl = unitLabel(dead.id, deadIdx === 0)
          affectedUnits.push({ index: deadIdx, tagZh: `复活 +${dead.hp}`, tagOps: `Revived +${dead.hp}`, tone: 'heal' })
          zhParts.push(`复活 #${deadIdx + 1}${dLbl.zh}`)
          opsParts.push(`Revived #${deadIdx + 1}`)
        }
        break
      }
      case 'charge':
        for (const i of idxs) {
          const u = b.units[i]
          if (!u || u.hp <= 0) continue
          u.charge = Math.min(u.chargeMax, u.charge + e.amount)
          affectedUnits.push({ index: i, tagZh: `必杀+${e.amount}%`, tagOps: `Bst+${e.amount}%`, tone: 'buff' })
        }
        zhParts.push(`${e.target === 'all' ? '全队' : `#${unitIndex + 1}`}必杀+${e.amount}%`)
        opsParts.push(`${e.target === 'all' ? 'Squad ' : `#${unitIndex + 1} `}Burst+${e.amount}%`)
        break
    }
    void targets
  }
  if (totalDamage > 0) {
    zhParts.unshift(`造成 ${totalDamage} 伤害`)
    opsParts.unshift(`-${totalDamage} HP`)
  }
  return { damage: totalDamage, zhParts, opsParts, affectedUnits }
}

export function castUnitSkill(
  battle: V2BattleState,
  roster: V2RosterState,
  unitIndex: number,
  skillIndex: number,
  rng: () => number,
  now: number
): V2BattleState {
  const b = copy(battle)
  const u = b.units[unitIndex]
  if (!available(b) || !u || u.hp <= 0) throw error('Unit unavailable')
  const skill = (unitIndex === 0 ? CLASS_BY_ID[u.id]?.skills : ALLY_BY_ID[u.id]?.skills)?.[skillIndex]
  if (!skill || u.skillCds[skillIndex] > 0) throw error('Skill unavailable')
  const eff = effects(b, roster, unitIndex, skill.effects, rng, now)
  u.skillCds[skillIndex] = skill.cd
  const who = unitLabel(u.id, unitIndex === 0)
  const impactZh = eff.zhParts.length ? ` → ${eff.zhParts.join(' · ')}` : ''
  const impactOps = eff.opsParts.length ? ` -> ${eff.opsParts.join(', ')}` : ''
  b.lastAction = {
    at: now,
    kind: 'skill',
    unitIndex,
    skillIndex,
    ...(eff.affectedUnits.length ? { affectedUnits: eff.affectedUnits } : {}),
    zh: `#${unitIndex + 1} ${who.zh} [${skill.name}]${impactZh}`,
    ops: `#${unitIndex + 1} ${who.ops} [${skill.opsName}]${impactOps}`
  }
  pushBattleLog(b, now, `${who.zh} 施放 ${skill.name}${impactZh}`, `${who.ops} ran ${skill.opsName}${impactOps}`, 'info')
  return b
}

export function castBattleSummon(
  battle: V2BattleState,
  roster: V2RosterState,
  slotIndex: number,
  rng: () => number,
  now: number
): V2BattleState {
  const b = copy(battle)
  const p = roster.presets[roster.activePresetIndex]
  const id = [...p.mainSummonIds, ...p.subSummonIds][slotIndex]
  const s = id ? SUMMON_BY_ID[id] : null
  if (!available(b) || !s || !roster.summons.some((x) => x[0] === id) || b.summonCds[slotIndex] > 0) {
    throw error('Summon unavailable')
  }
  const eff = effects(b, roster, 0, s.effects, rng, now)
  b.summonCds[slotIndex] = s.cooldown
  const impactZh = eff.zhParts.length ? ` → ${eff.zhParts.join(' · ')}` : ''
  const impactOps = eff.opsParts.length ? ` -> ${eff.opsParts.join(', ')}` : ''
  b.lastAction = {
    at: now,
    kind: 'summon',
    ...(eff.affectedUnits.length ? { affectedUnits: eff.affectedUnits } : {}),
    zh: `召唤 [${s.name}]${impactZh}`,
    ops: `Summon [${s.opsName}]${impactOps}`
  }
  pushBattleLog(b, now, `召唤 ${s.name}${impactZh}`, `Invoked ${s.opsName}${impactOps}`, 'good')
  return b
}

export function useBattlePotion(
  player: V2PlayerState,
  battle: V2BattleState,
  kind: 'green' | 'blue',
  targetIndex?: number,
  now = 0
): { player: V2PlayerState; battle: V2BattleState } {
  const p = copy(player)
  const b = copy(battle)
  if (!available(b) || !b.boss || b.boss.noPotion > 0 || b.potionsLeft[kind] <= 0) throw error('Potion unavailable')
  const idxs = kind === 'green' ? [targetIndex ?? -1] : b.units.map((_, i) => i)
  const targets = idxs.map((i) => b.units[i])
  if (targets.some((u) => !u) || !targets.some((u) => u.hp > 0 && u.hp < u.maxHp)) throw error('Invalid potion target')
  const affectedUnits: V2UnitFxTag[] = []
  let singleDescZh = ''
  let singleDescOps = ''
  for (const i of idxs) {
    const u = b.units[i]
    if (!u || u.hp <= 0) continue
    const before = u.hp
    u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * (kind === 'green' ? 0.5 : 0.4)))
    const actual = u.hp - before
    affectedUnits.push({
      index: i,
      tagZh: actual > 0 ? `+${actual}` : '满血',
      tagOps: actual > 0 ? `+${actual}` : 'FULL',
      tone: 'heal'
    })
    if (kind === 'green') {
      const who = unitLabel(u.id, i === 0)
      singleDescZh = `#${i + 1}${who.zh} +${actual}`
      singleDescOps = `#${i + 1} ${who.ops} +${actual}`
    }
  }
  b.potionsLeft[kind]--
  const zhMsg = kind === 'green' ? `绿药治疗 ${singleDescZh}` : '蓝药治疗全队 (+40%)'
  const opsMsg = kind === 'green' ? `Green Rx -> ${singleDescOps}` : 'Blue Rx -> Squad (+40%)'
  b.lastAction = { at: now, kind: 'potion', affectedUnits, zh: zhMsg, ops: opsMsg }
  pushBattleLog(b, now, zhMsg, opsMsg, 'good')
  return { player: p, battle: b }
}

export function toggleGuardUnit(battle: V2BattleState, unitIndex: number): V2BattleState {
  const b = copy(battle)
  const u = b.units[unitIndex]
  if (!available(b) || !u || u.hp <= 0) throw error('Unit unavailable')
  u.guard = !u.guard
  return b
}

export function queueGuardAll(battle: V2BattleState): V2BattleState {
  const b = copy(battle)
  if (!available(b)) throw error('Battle unavailable')
  b.guardAllQueued = !b.guardAllQueued
  return b
}

function strike(
  b: V2BattleState,
  index: number,
  amount: number,
  lowHpDefense: number,
  attackElement?: ElementType
): boolean {
  const u = b.units[index]
  if (!u || u.hp <= 0) return false
  if ((u.invincible ?? 0) > 0) {
    return false
  }
  if (u.evade > 0) {
    u.evade--
    return false
  }
  const elemCut =
    u.elemShield && u.elemShield.turns > 0 && attackElement && u.elemShield.element === attackElement
      ? 1 - Math.min(0.8, u.elemShield.reduce)
      : 1
  let damage = Math.round(amount * elemCut * (u.guard || b.guardAllQueued ? 0.3 : 1) / (1 + lowHpDefense * (1 - u.hp / u.maxHp)))
  const absorbed = Math.min(u.shield, damage)
  u.shield -= absorbed
  damage -= absorbed
  if (damage >= u.hp && u.endure > 0) {
    u.endure--
    u.hp = 1
  } else {
    u.hp = Math.max(0, u.hp - damage)
  }
  return true
}

export const STAMINA_REGEN_INTERVAL_MS = 180_000
export const STAMINA_TONIC_RESTORE = 50
export const STAMINA_BOOST = { gold: 1.2, xp: 1.2, mat: 1.25, weapon: 1.2 } as const
export const STAMINA_LOW = { gold: 0.5, xp: 0.5, mat: 0.5, weapon: 0.5 } as const

/** Mutates the player in place: fills a missing stamina block (legacy saves) and keeps max in sync with rank. */
export function ensureStamina(p: V2PlayerState): NonNullable<V2PlayerState['stamina']> {
  const max = getMaxStamina(p.rank)
  if (!p.stamina || !Number.isFinite(p.stamina.current) || !Number.isFinite(p.stamina.max)) {
    p.stamina = { current: max, max, regenCarryMs: 0 }
  } else if (p.stamina.max !== max) {
    p.stamina.max = max
  }
  return p.stamina
}

export function regenStamina(player: V2PlayerState, dtMs: number): V2PlayerState {
  const p = copy(player)
  const st = ensureStamina(p)
  if (dtMs <= 0) return p
  if (st.current >= st.max) {
    st.regenCarryMs = 0
    return p
  }
  const total = (st.regenCarryMs ?? 0) + dtMs
  const gain = Math.floor(total / STAMINA_REGEN_INTERVAL_MS)
  st.current = Math.min(st.max, st.current + gain)
  st.regenCarryMs = st.current >= st.max ? 0 : total - gain * STAMINA_REGEN_INTERVAL_MS
  return p
}

export function restoreStamina(player: V2PlayerState, amount: number): V2PlayerState {
  const p = copy(player)
  const st = ensureStamina(p)
  if (amount <= 0) return p
  if (st.current < st.max) st.current = Math.min(st.max, st.current + amount)
  return p
}

export function drinkStaminaTonic(player: V2PlayerState, count = 1): { player: V2PlayerState; used: number; gained: number } {
  const p = copy(player)
  const st = ensureStamina(p)
  const want = Math.max(1, Math.floor(Number.isFinite(count) ? count : 1))
  const have = p.materials.stamina_tonic ?? 0
  if (have <= 0) throw error('Insufficient materials')
  const cap = st.max + STAMINA_TONIC_RESTORE
  let used = 0
  const before = st.current
  while (used < want && used < have && st.current < cap) {
    st.current = Math.min(cap, st.current + STAMINA_TONIC_RESTORE)
    used++
  }
  if (used === 0) throw error('Stamina is full')
  p.materials.stamina_tonic = have - used
  return { player: p, used, gained: st.current - before }
}

export function computeEffectiveMaterialChance(raid: Parameters<typeof getRaidMaterialChance>[0], dropMult: number, staminaMatMult: number): number {
  return Math.min(0.98, Math.max(0.15, getRaidMaterialChance(raid) * dropMult * staminaMatMult))
}

export function getDropRateMultiplier(player: V2PlayerState, auraSpeedBonus = 0): number {
  let classDrop = 0
  for (const [id, level] of Object.entries(player.classLevels)) {
    if (level >= 20) classDrop += CLASS_BY_ID[id]?.shared?.drop ?? 0
  }
  const auraDrop = Math.max(0, auraSpeedBonus) * 0.25
  return 1 + classDrop + auraDrop
}

export function executeBattleTurn(
  player: V2PlayerState,
  roster: V2RosterState,
  battle: V2BattleState,
  rng: () => number,
  now: number,
  auraSpeedBonus = 0
): { player: V2PlayerState; roster: V2RosterState; battle: V2BattleState } {
  let p = copy(player)
  let r = copy(roster)
  const b = copy(battle)
  if (!available(b)) throw error('Battle unavailable')
  const boss = b.boss!
  const raid = RAID_BY_ID[b.activeRaidId!]
  const { grid, aura } = buildParty(p, r)
  const bossHpBefore = boss.hp
  const bossMitigation = boss.buffs.includes('shield_buff') ? 0.85 : 1
  let bursts = 0
  let burstDamage = 0
  const burstUnits: number[] = []
  const burstNamesZh: string[] = []
  const burstNamesOps: string[] = []
  const burstBonusZhParts: string[] = []
  const burstBonusOpsParts: string[] = []
  const turnAffectedUnits: V2UnitFxTag[] = []
  const activePreset = r.presets[r.activePresetIndex]
  const mhInst = activePreset?.mainhandUid ? r.weapons.find((w) => w[0] === activePreset.mainhandUid) : null
  const mhDef = mhInst ? WEAPON_BY_ID[mhInst[1]] : null
  for (let uIdx = 0; uIdx < b.units.length; uIdx++) {
    const u = b.units[uIdx]
    if (u.hp <= 0 || u.guard || b.guardAllQueued) continue
    const allyKit = uIdx > 0 ? getAllyCombatKit(u.id) : null
    const ougiMult = allyKit
      ? 1 + allyKit.passives.reduce((sum, pas) => sum + (pas.ougiDmgPct ?? 0), 0)
      : 1
    const extraHitChance = allyKit
      ? allyKit.passives.reduce((sum, pas) => sum + (pas.extraHitChance ?? 0), 0)
      : 0
    if (u.charge >= 100 && !b.holdOugi) {
      const count = u.chargeMax === 200 && u.charge >= 200 ? 2 : 1
      u.charge -= 100 * count
      bursts++
      burstUnits.push(uIdx)
      const who = unitLabel(u.id, uIdx === 0)
      burstNamesZh.push(`#${uIdx + 1}${who.zh}${count === 2 ? '×2' : ''}`)
      burstNamesOps.push(`#${uIdx + 1}${count === 2 ? 'x2' : ''}`)
      for (let i = 0; i < count; i++) {
        const resolved = resolveGridHit(grid, {
          baseDamage: (u.attack * 4 * ougiMult) / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation,
          attacker: u.element,
          defender: boss.element,
          hpRatio: u.hp / u.maxHp,
          turn: b.turn,
          aura,
          kind: 'ougi',
          critRoll: rng()
        })
        const d = applyBossHit(b, resolved, now)
        burstDamage += d
        advance(b, 'damage', d)
        advance(b, 'hits', 1)
        if (boss.hp > 0) {
          const bonusEffects = uIdx === 0
            ? (mhDef ? getMainhandOugiBonus(mhDef.kind, mhDef.series).effects : [])
            : (allyKit ? allyKit.ougiBonus.effects : [])
          if (bonusEffects.length > 0) {
            const bEff = effects(b, r, uIdx, bonusEffects, rng, now)
            burstBonusZhParts.push(...bEff.zhParts)
            burstBonusOpsParts.push(...bEff.opsParts)
            turnAffectedUnits.push(...bEff.affectedUnits)
          }
        }
      }
    } else {
      const hits = rollNormalHits(grid, rng())
      u.charge = Math.min(u.chargeMax, u.charge + chargeForHits(hits))
      for (let i = 0; i < hits; i++) {
        const resolved = resolveGridHit(grid, {
          baseDamage: u.attack / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation,
          attacker: u.element,
          defender: boss.element,
          hpRatio: u.hp / u.maxHp,
          turn: b.turn,
          aura,
          kind: 'normal',
          critRoll: rng()
        })
        const d = applyBossHit(b, resolved, now)
        advance(b, 'damage', d)
        advance(b, 'hits', 1)
        if (grid.echo > 0 && boss.hp > 0) {
          const echoRaw = (resolved - grid.trueDamage) * grid.echo + grid.trueDamage
          const echo = applyBossHit(b, echoRaw, now)
          advance(b, 'damage', echo)
          advance(b, 'hits', 1)
        }
      }
      if (extraHitChance > 0 && boss.hp > 0 && rng() < extraHitChance) {
        const extraResolved = resolveGridHit(grid, {
          baseDamage: (u.attack * 0.55) / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation,
          attacker: u.element,
          defender: boss.element,
          hpRatio: u.hp / u.maxHp,
          turn: b.turn,
          aura,
          kind: 'normal',
          critRoll: rng()
        })
        const extraD = applyBossHit(b, extraResolved, now)
        advance(b, 'damage', extraD)
        advance(b, 'hits', 1)
      }
    }
  }
  let chainDamage = 0
  if (bursts >= 2) {
    const chainRaw = burstDamage * (bursts === 2 ? 0.25 : bursts === 3 ? 0.5 : 1)
    const d = applyBossHit(b, chainRaw, now, true)
    chainDamage = d
    advance(b, 'damage', d)
    advance(b, 'burstChain', bursts)
    pushBattleLog(b, now, `触发 ${bursts} 连锁必杀 (${burstNamesZh.join('+')})，连锁追加 ${d} 伤害`, `Chain burst x${bursts} (${burstNamesOps.join('+')}), +${d} chain dmg`, 'good')
  } else if (bursts === 1) {
    const bTxtZh = burstBonusZhParts.length ? ` · ${burstBonusZhParts.slice(0, 2).join('、')}` : ''
    const bTxtOps = burstBonusOpsParts.length ? ` · ${burstBonusOpsParts.slice(0, 2).join(', ')}` : ''
    pushBattleLog(b, now, `${burstNamesZh[0]} 释放必杀技${bTxtZh}`, `${burstNamesOps[0]} unleashed burst${bTxtOps}`, 'good')
  }
  boss.hp = Math.max(0, boss.hp)
  const turnDmg = Math.max(0, Math.round(bossHpBefore - boss.hp))
  const bonusZh = burstBonusZhParts.length ? burstBonusZhParts.slice(0, 2).join('·') : ''
  const bonusOps = burstBonusOpsParts.length ? burstBonusOpsParts.slice(0, 2).join(', ') : ''
  b.faCursor = { phase: 'skills', unitIndex: 0, skillIndex: 0 }
  const actionZh = bursts >= 2
    ? `${bursts}连锁必杀 (${burstNamesZh.join('+')}) → 总-${turnDmg} (连锁+${chainDamage})${bonusZh ? ` · ${bonusZh}` : ''}`
    : bursts === 1
      ? `必杀 ${burstNamesZh[0]} → 造成 ${turnDmg} 伤害${bonusZh ? ` · ${bonusZh}` : ''}`
      : `全队进攻 → 造成 ${turnDmg} 伤害`
  const actionOps = bursts >= 2
    ? `Chain x${bursts} (${burstNamesOps.join('+')}) -> -${turnDmg} (+${chainDamage} chain)${bonusOps ? `, ${bonusOps}` : ''}`
    : bursts === 1
      ? `Burst ${burstNamesOps[0]} -> -${turnDmg}${bonusOps ? `, ${bonusOps}` : ''}`
      : `Squad attack -> -${turnDmg} HP`

  let cancelled = false
  if (b.pendingOmen && b.pendingOmen.progress >= b.pendingOmen.cancelRule.target) {
    if (b.pendingOmen.kind === 'charge') boss.charge = 0
    b.pendingOmen = null
    boss.vulnerable = 3
    cancelled = true
    pushBattleLog(b, now, `成功解除 ${raid.name} 预警`, `Cleared ${raid.opsName} warning`, 'good')
  }

  boss.noPotion = Math.max(0, boss.noPotion - 1)
  const bossAtkMult = boss.buffs.includes('atk_up') ? 1.25 : 1
  for (let uIdx = 0; uIdx < b.units.length; uIdx++) {
    const u = b.units[uIdx]
    if (u.hp > 0) {
      if (u.debuffs.includes('regen')) {
        u.hp = Math.min(u.maxHp, u.hp + Math.max(1, Math.round(u.maxHp * 0.05)))
      }
      if (uIdx > 0) {
        const regenPct = getAllyCombatKit(u.id).passives.reduce((sum, pas) => sum + (pas.regenPct ?? 0), 0)
        if (regenPct > 0) {
          u.hp = Math.min(u.maxHp, u.hp + Math.max(1, Math.round(u.maxHp * regenPct)))
        }
      }
      if (u.debuffs.includes('burn') || u.debuffs.includes('poison')) {
        const dotDmg = Math.max(1, Math.round(u.maxHp * 0.05))
        u.hp = Math.max(1, u.hp - dotDmg)
      }
    }
  }
  let bossHit: { aoe: boolean; targets: number[]; omenZh?: string; omenOps?: string } | undefined
  if (boss.hp > 0) {
    if (b.pendingOmen) {
      const pending = b.pendingOmen
      const target = b.units.findIndex((u) => u.hp > 0 && u.taunt > 0)
      const alive = b.units.map((u, i) => (u.hp > 0 ? i : -1)).filter((i) => i >= 0)
      const targets = pending.aoe ? alive : [target >= 0 ? target : alive[Math.floor(rng() * alive.length)]]
      const omenDebuff = ELEMENT_DEBUFF[boss.element]
      for (const index of targets) {
        let landed = false
        for (let n = 0; n < pending.hits; n++) {
          if (strike(b, index, pending.damage * bossAtkMult * (1 - boss.attackDown), grid.lowHpDefense, boss.element)) {
            landed = true
          }
        }
        const hitUnit = b.units[index]
        if (landed && hitUnit && hitUnit.hp > 0 && omenDebuff && !hitUnit.debuffs.includes(omenDebuff)) {
          hitUnit.debuffs.push(omenDebuff)
        }
      }
      if (pending.kind === 'charge') boss.charge = 0
      const def = [raid.chargeOmen, ...raid.hpTriggers.map((x) => x.omen)].find((x) => x.id === pending.id)
      bossHit = { aoe: Boolean(pending.aoe), targets, omenZh: def?.name, omenOps: def?.opsName }
      boss.noPotion = Math.max(boss.noPotion, def?.noPotion ?? 0)
      const buff = pending.kind === 'hp' ? 'shield_buff' : 'atk_up'
      if (!boss.buffs.includes(buff)) boss.buffs.push(buff)
      const scopeZh = pending.aoe ? '[全体]' : `[单体 #${(targets[0] ?? 0) + 1}]`
      const scopeOps = pending.aoe ? '[AOE]' : `[Single #${(targets[0] ?? 0) + 1}]`
      pushBattleLog(
        b,
        now,
        `${raid.name} ${scopeZh}${def?.name || '重击'}，敌方获得${buff === 'atk_up' ? '攻击提升' : '护甲增益'}`,
        `${raid.opsName} ${scopeOps} ${def?.opsName || 'spike'}, boss gained ${buff}`,
        'bad'
      )
      b.pendingOmen = null
    } else {
      const alive = b.units.map((u, i) => (u.hp > 0 ? i : -1)).filter((i) => i >= 0)
      const taunt = b.units.findIndex((u) => u.hp > 0 && u.taunt > 0)
      const targetIdx = taunt >= 0 ? taunt : alive[Math.floor(rng() * alive.length)]
      if (targetIdx !== undefined && targetIdx >= 0) {
        bossHit = { aoe: false, targets: [targetIdx] }
        strike(
          b,
          targetIdx,
          boss.attack * bossAtkMult * (1 - boss.attackDown),
          grid.lowHpDefense,
          boss.element
        )
      }
      boss.charge = Math.min(boss.chargeMax, boss.charge + 1)
    }
    // Living sub-parts act after Main Boss
    for (const sp of b.subParts ?? []) {
      if (sp.hp <= 0) continue
      if (sp.role === 'heal') {
        const healAmt = Math.max(100, Math.round(boss.maxHp * 0.03))
        boss.hp = Math.min(boss.maxHp, boss.hp + healAmt)
        pushBattleLog(b, now, `${sp.name} 为本体回复 ${healAmt} 生命`, `${sp.opsName} healed main +${healAmt}`, 'warn')
      } else if (sp.role === 'atk') {
        sp.charge = Math.min(sp.chargeMax, sp.charge + 1)
        const alive = b.units.map((u, i) => (u.hp > 0 ? i : -1)).filter((i) => i >= 0)
        if (alive.length > 0) {
          const taunt = b.units.findIndex((u) => u.hp > 0 && u.taunt > 0)
          const tIdx = taunt >= 0 ? taunt : alive[Math.floor(rng() * alive.length)]
          const isBurstSub = sp.charge >= sp.chargeMax
          if (isBurstSub) sp.charge = 0
          strike(b, tIdx, sp.attack * (isBurstSub ? 1.5 : 1) * (1 - boss.attackDown), grid.lowHpDefense, sp.element)
        }
      }
    }
    if (!cancelled) {
      const trigger = raid.hpTriggers.find((t) => boss.hp / boss.maxHp <= t.hpPct / 100 && !b.triggeredHpMarks.includes(t.hpPct))
      if (trigger) {
        b.triggeredHpMarks.push(trigger.hpPct)
        b.pendingOmen = omen(trigger.omen, 'hp')
        const phaseNow = b.triggeredHpMarks.length + 1
        const phaseTotal = raid.hpTriggers.length + 1
        if (trigger.omen.hitShield) {
          boss.hitShield = Math.max(boss.hitShield ?? 0, trigger.omen.hitShield)
        }
        pushBattleLog(
          b,
          now,
          `阶段 P${phaseNow}/${phaseTotal} 预警：${trigger.omen.aoe ? '[全体] ' : '[单体] '}${trigger.omen.name}${trigger.omen.hitShield ? `（计数盾 ${trigger.omen.hitShield} 层）` : ''}`,
          `Phase P${phaseNow}/${phaseTotal} alert: ${trigger.omen.aoe ? '[AOE] ' : '[1T] '}${trigger.omen.opsName}${trigger.omen.hitShield ? ` (shield ${trigger.omen.hitShield})` : ''}`,
          'warn'
        )
      } else if (boss.charge >= boss.chargeMax) {
        b.pendingOmen = omen(raid.chargeOmen, 'charge')
        pushBattleLog(
          b,
          now,
          `预警触发：${raid.chargeOmen.aoe ? '[全体] ' : '[单体] '}${raid.chargeOmen.name}`,
          `Alert: ${raid.chargeOmen.aoe ? '[AOE] ' : '[1T] '}${raid.chargeOmen.opsName}`,
          'warn'
        )
      }
    }
  }

  b.lastAction = {
    at: now,
    kind: 'attack',
    ...(burstUnits.length ? { burstUnits } : {}),
    ...(chainDamage > 0 ? { chainDamage } : {}),
    ...(bonusZh ? { burstBonusZh: bonusZh, burstBonusOps: bonusOps } : {}),
    ...(turnAffectedUnits.length ? { affectedUnits: turnAffectedUnits } : {}),
    ...(bossHit ? { bossHit } : {}),
    zh: actionZh,
    ops: actionOps
  }

  for (let uIdx = 0; uIdx < b.units.length; uIdx++) {
    const u = b.units[uIdx]
    u.guard = false
    u.taunt = Math.max(0, u.taunt - 1)
    if ((u.invincible ?? 0) > 0) u.invincible = Math.max(0, (u.invincible ?? 0) - 1)
    if (u.elemShield && u.elemShield.turns > 0) {
      u.elemShield.turns -= 1
      if (u.elemShield.turns <= 0) u.elemShield = null
    }
    u.skillCds = u.skillCds.map((x) => Math.max(0, x - 1))
  }
  b.guardAllQueued = false
  b.summonCds = b.summonCds.map((x) => Math.max(0, x - 1))
  boss.vulnerable = Math.max(0, boss.vulnerable - 1)
  b.turn++

  if (boss.hp <= 0) {
    b.result = 'won'
    for (const sp of b.subParts ?? []) sp.hp = 0
    b.respawnMs = 5000
    const isFirstClear = (b.raidClears[raid.id] ?? 0) === 0
    b.raidClears[raid.id] = (b.raidClears[raid.id] ?? 0) + 1
    const activePresetForXp = r.presets[r.activePresetIndex]
    const activeClassId = activePresetForXp?.classId
    const staminaState = ensureStamina(p)
    const staminaCost = getRaidStaminaCost(raid)
    const staminaMode: 'boosted' | 'low' = staminaCost === 0 || staminaState.current >= staminaCost ? 'boosted' : 'low'
    const staminaMult = staminaMode === 'boosted' ? STAMINA_BOOST : STAMINA_LOW
    const staminaSpent = staminaMode === 'boosted' ? staminaCost : 0
    staminaState.current -= staminaSpent
    const goldGain = Math.max(raid.gold > 0 ? 1 : 0, Math.round(raid.gold * staminaMult.gold))
    const xpGain = Math.max(raid.xp > 0 ? 1 : 0, Math.round(raid.xp * staminaMult.xp))
    const dropMult = getDropRateMultiplier(p, auraSpeedBonus)
    const effectiveMatChance = computeEffectiveMaterialChance(raid, dropMult, staminaMult.mat)
    let materialAmount = 0
    if (rng() < effectiveMatChance) {
      materialAmount = raid.drops.amount
      if (effectiveMatChance >= 0.85 && rng() < 0.25) materialAmount += 1
    }
    grantPlayerAndClassXp(p, activeClassId && CLASS_BY_ID[activeClassId] ? activeClassId : undefined, xpGain)
    if (activePresetForXp?.allyIds?.length) {
      grantAllyXp(p, r, activePresetForXp.allyIds, xpGain)
    }
    p.gold += goldGain
    p.materials[raid.drops.material] = (p.materials[raid.drops.material] ?? 0) + materialAmount
    const lootSummary: NonNullable<V2BattleState['lastVictoryLoot']> = {
      at: now,
      raidId: raid.id,
      gold: goldGain,
      xp: xpGain,
      materialId: raid.drops.material,
      materialAmount,
      materialChance: Math.round(effectiveMatChance * 100) / 100,
      staminaSpent: staminaSpent,
      staminaMode,
      ...(isFirstClear ? { firstClearChest: true } : {})
    }
    let dropTextZh = ''
    let dropTextOps = ''
    const staminaTextZh = staminaMode === 'boosted' ? (staminaSpent > 0 ? `，精力充沛 体力-${staminaSpent}` : '，精力充沛') : '，低耗挂机（收益减半）'
    const staminaTextOps = staminaMode === 'boosted' ? (staminaSpent > 0 ? `, boosted sta-${staminaSpent}` : ', boosted') : ', low-power run (x0.5)'
    if (isFirstClear) {
      p.focusChests = Math.min(999, p.focusChests + 1)
      dropTextZh += '，首通奖励专注宝箱+1'
      dropTextOps += ', first clear crate+1'
    }
    if (rng() < Math.min(0.95, raid.drops.chance * dropMult * staminaMult.weapon)) {
      let droppedWeaponId = raid.drops.weaponId
      if (raid.dropPool && raid.dropPool.length > 0) {
        const totalWeight = raid.dropPool.reduce((sum, entry) => sum + entry.weight, 0)
        let roll = rng() * totalWeight
        for (const entry of raid.dropPool) {
          roll -= entry.weight
          if (roll <= 0) {
            droppedWeaponId = entry.weaponId
            break
          }
        }
      }
      let uid = `drop_${raid.id}_${b.raidClears[raid.id]}`
      while (r.weapons.some((w) => w[0] === uid)) uid += 'x'
      const wDef = WEAPON_BY_ID[droppedWeaponId]
      const added = addWeapon(p, r, [uid, droppedWeaponId, 0, 1, null, 0, null, null], wDef?.rarity)
      p = added.player
      r = added.roster
      lootSummary.weaponId = droppedWeaponId
      lootSummary.weaponSalvaged = added.salvaged
      const wName = wDef?.name ?? droppedWeaponId
      if (added.salvaged) {
        dropTextZh += `，掉落${wName}（已自动分解）`
        dropTextOps += `, drop ${droppedWeaponId} (auto-salvaged)`
      } else {
        dropTextZh += `，掉落${wName}`
        dropTextOps += `, drop ${droppedWeaponId}`
      }
    }
    if (raid.summonDropId && rng() < Math.min(0.5, (raid.summonDropChance ?? 0.08) * dropMult)) {
      const sDef = SUMMON_BY_ID[raid.summonDropId]
      const alreadyOwned = r.summons.some((x) => x[0] === raid.summonDropId)
      lootSummary.summonId = raid.summonDropId
      lootSummary.summonConverted = alreadyOwned
      if (alreadyOwned) {
        p.materials.summon_stone = (p.materials.summon_stone ?? 0) + 1
        dropTextZh += `，${sDef?.name ?? raid.summonDropId}转化为召唤突破石+1`
        dropTextOps += `, ${sDef?.opsName ?? raid.summonDropId} converted to smn_tok+1`
      } else {
        r.summons.push([raid.summonDropId, 0])
        dropTextZh += `，获得召唤兽${sDef?.name ?? raid.summonDropId}！`
        dropTextOps += `, gained ${sDef?.opsName ?? raid.summonDropId}!`
      }
    }
    if (raid.endless) {
      const clearedLayer = Math.max(1, b.tribulationLayer || 1)
      const dustGain = Math.min(200, 10 + clearedLayer * 2)
      p.stardust += dustGain
      lootSummary.stardust = dustGain
      dropTextZh += `，星尘+${dustGain}`
      dropTextOps += `, dust+${dustGain}`
      if (clearedLayer % 5 === 0) {
        p.focusChests = Math.min(999, p.focusChests + 1)
        lootSummary.endlessChest = true
        dropTextZh += `，专注宝箱+1`
        dropTextOps += `, crate+1`
      }
      b.tribulationBestLayer = Math.max(b.tribulationBestLayer, clearedLayer)
      b.tribulationLayer = clearedLayer + 1
    }
    b.lastVictoryLoot = lootSummary
    pushBattleLog(
      b,
      now,
      `击败 ${raid.name}！+${goldGain}金币 +${materialAmount}材料${staminaTextZh}${dropTextZh}`,
      `Cleared ${raid.opsName}! +${goldGain}g +${materialAmount}mat${staminaTextOps}${dropTextOps}`,
      'good'
    )
    updateRaidProgress(p, b.raidClears)
  } else if (b.units.every((u) => u.hp <= 0)) {
    b.result = 'lost'
    b.respawnMs = 4000
    pushBattleLog(b, now, `队伍战败，正在重整`, `Party wiped, regrouping`, 'bad')
  }
  return { player: p, roster: r, battle: b }
}

function shouldAutoCastSkill(b: V2BattleState, skill: { color: string; effects: SkillEffect[] }): boolean {
  return (
    (skill.color !== 'blue' && skill.color !== 'green') ||
    skill.effects.some((e) =>
      e.kind === 'dispel'
        ? !!b.boss?.buffs.length
        : e.kind === 'delay'
          ? (b.boss?.charge ?? 0) > 0
          : e.kind === 'extend'
            ? (b.boss?.chargeMax ?? 0) < RAID_BY_ID[b.activeRaidId!].chargeMax + 1
            : e.kind === 'defenseDown'
              ? (b.boss?.defenseDown ?? 0) < 0.5
              : e.kind === 'attackDown'
                ? (b.boss?.attackDown ?? 0) < 0.5
                : e.kind === 'cleanse'
                  ? b.units.some((x) => x.debuffs.length > 0)
                  : e.kind === 'revive'
                    ? b.units.some((x) => x.hp <= 0)
                    : e.kind === 'heal'
                      ? b.units.some((x) => x.hp > 0 && x.hp / x.maxHp < 0.7)
                      : false
    )
  )
}

function findNextFaAction(
  b: V2BattleState,
  r: V2RosterState
):
  | { kind: 'skill'; unitIndex: number; skillIndex: number }
  | { kind: 'summon'; slotIndex: number }
  | { kind: 'attack' } {
  const cur = b.faCursor ?? { phase: 'skills', unitIndex: 0, skillIndex: 0 }
  if (cur.phase === 'skills') {
    for (let i = Math.max(0, cur.unitIndex); i < b.units.length; i++) {
      const u = b.units[i]
      if (!u || u.hp <= 0) continue
      const skills = i === 0 ? CLASS_BY_ID[u.id]?.skills : ALLY_BY_ID[u.id]?.skills
      const startJ = i === cur.unitIndex ? Math.max(0, cur.skillIndex) : 0
      for (let j = startJ; j < (skills?.length ?? 0); j++) {
        const s = skills![j]
        if ((u.skillCds[j] ?? 0) > 0) continue
        if (shouldAutoCastSkill(b, s)) {
          return { kind: 'skill', unitIndex: i, skillIndex: j }
        }
      }
    }
  }
  const pre = r.presets[r.activePresetIndex]
  const startSlot = cur.phase === 'summons' ? Math.max(0, cur.skillIndex) : 0
  if (cur.phase !== 'attack' && pre) {
    const slots = [...pre.mainSummonIds, ...pre.subSummonIds]
    for (let i = startSlot; i < slots.length; i++) {
      const id = slots[i]
      if (id && (b.summonCds[i] ?? 0) === 0 && r.summons.some((s) => s[0] === id)) {
        return { kind: 'summon', slotIndex: i }
      }
    }
  }
  return { kind: 'attack' }
}

export function stepBattleTick(
  player: V2PlayerState,
  roster: V2RosterState,
  battle: V2BattleState,
  dtMs: number,
  auraSpeedBonus: number,
  rng: () => number,
  now: number
): { player: V2PlayerState; roster: V2RosterState; battle: V2BattleState } {
  let p = copy(player)
  let r = copy(roster)
  let b = copy(battle)
  if (!p.sleeping && dtMs > 0) p = regenStamina(p, dtMs)
  if (!b.faEnabled || p.sleeping || !b.activeRaidId || dtMs <= 0) return { player: p, roster: r, battle: b }
  if (!r.presets[r.activePresetIndex]?.mainhandUid) return { player: p, roster: r, battle: b }
  let time = dtMs
  let steps = 0
  const battleSpeed = normalizeBattleSpeed(p.settings.battleSpeed)
  const speedScale = (1 + Math.max(0, auraSpeedBonus)) * battleSpeed
  const skillStepMs = Math.max(300, Math.round(3000 / speedScale))
  const attackStepMs = Math.max(600, Math.round(5600 / speedScale))
  while (time > 0 && steps++ < 10000) {
    if (b.result) {
      const used = Math.min(time, b.respawnMs)
      b.respawnMs -= used
      time -= used
      if (b.respawnMs > 0) break
      ;({ player: p, battle: b } = startRaidBattle(p, r, b, b.activeRaidId!, rng, now))
      continue
    }
    const nextAction = findNextFaAction(b, r)
    const needMs = nextAction.kind === 'attack' ? attackStepMs : skillStepMs
    const used = Math.min(time, Math.max(0, needMs - b.turnTimerMs))
    b.turnTimerMs += used
    time -= used
    if (b.turnTimerMs < needMs) break
    b.turnTimerMs = 0

    if (nextAction.kind === 'skill') {
      b = castUnitSkill(b, r, nextAction.unitIndex, nextAction.skillIndex, rng, now)
      b.faCursor = { phase: 'skills', unitIndex: nextAction.unitIndex, skillIndex: nextAction.skillIndex + 1 }
      if (b.boss && b.boss.hp <= 0) {
        ;({ player: p, roster: r, battle: b } = executeBattleTurn(p, r, b, rng, now, auraSpeedBonus))
      }
      continue
    }
    if (nextAction.kind === 'summon') {
      b = castBattleSummon(b, r, nextAction.slotIndex, rng, now)
      b.faCursor = { phase: 'summons', unitIndex: 0, skillIndex: nextAction.slotIndex + 1 }
      if (b.boss && b.boss.hp <= 0) {
        ;({ player: p, roster: r, battle: b } = executeBattleTurn(p, r, b, rng, now, auraSpeedBonus))
      }
      continue
    }
    if (b.boss?.noPotion === 0) {
      const low = b.units.filter((u) => u.hp > 0 && u.hp / u.maxHp < 0.5)
      if (low.length >= 2 && b.potionsLeft.blue > 0) ({ player: p, battle: b } = useBattlePotion(p, b, 'blue', undefined, now))
      const index = b.units.findIndex((u) => u.hp > 0 && u.hp / u.maxHp < 0.4)
      if (index >= 0 && b.potionsLeft.green > 0) ({ player: p, battle: b } = useBattlePotion(p, b, 'green', index, now))
    }
    ;({ player: p, roster: r, battle: b } = executeBattleTurn(p, r, b, rng, now, auraSpeedBonus))
  }
  return { player: p, roster: r, battle: b }
}
