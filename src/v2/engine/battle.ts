import { error } from './errors'
import { buildGridV2, chargeForHits, resolveGridHit, rollNormalHits, type GridAura, type GridV2 } from '../../engine/grid-v2'
import { ALLY_BY_ID } from '../content/allies'
import { CLASS_BY_ID, type SkillEffect } from '../content/classes'
import { getEndlessScaling, RAID_BY_ID, type OmenDef } from '../content/raids'
import { SUMMON_BY_ID } from '../content/summons'
import { WEAPON_BY_ID } from '../../content/weapons'
import type { V2BattleLogEntry, V2BattleState, V2PlayerState, V2RosterState } from '../protocol'
import { buildParty } from './party'
import { addWeapon } from './forge'
import { grantPlayerAndClassXp, updateRaidProgress } from './progression'

const MAX_BATTLE_LOGS = 20
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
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
  const grid = buildGridV2(weapons, aura)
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
    noPotion: 0
  }
  pushBattleLog(b, now, `开始挑战 ${raid.name}${startNoteZh}`, `Started ${raid.opsName}${startNoteOps}`, 'info')
  return { player: p, battle: b }
}

export function stopRaidBattle(battle: V2BattleState, now = 0): V2BattleState {
  const b = copy(battle)
  const prev = b.activeRaidId ? RAID_BY_ID[b.activeRaidId] : null
  b.activeRaidId = null
  b.boss = null
  b.units = []
  b.pendingOmen = null
  b.triggeredHpMarks = []
  b.summonCds = Array(6).fill(0)
  b.guardAllQueued = false
  b.result = null
  b.turn = 0
  b.turnTimerMs = 0
  b.respawnMs = 0
  if (prev) {
    pushBattleLog(b, now, `已退出 ${prev.name}，回到待命`, `Stopped ${prev.opsName}, idle`, 'warn')
  }
  return b
}

function effects(
  b: V2BattleState,
  roster: V2RosterState,
  unitIndex: number,
  es: SkillEffect[],
  rng: () => number
): void {
  const boss = b.boss!
  const unit = b.units[unitIndex]
  const { grid, aura } = getGridForRoster(roster)
  const bossMitigation = boss.buffs.includes('shield_buff') ? 0.85 : 1
  for (const e of es) {
    const targets = e.target === 'all' ? b.units : [unit]
    switch (e.kind) {
      case 'damage': {
        const rawBase = (unit.attack * e.amount) / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation
        const damage = Math.round(
          resolveGridHit(grid, {
            baseDamage: rawBase,
            attacker: unit.element,
            defender: boss.element,
            hpRatio: unit.maxHp > 0 ? unit.hp / unit.maxHp : 1,
            turn: Math.max(1, b.turn),
            aura,
            kind: 'skill',
            critRoll: rng()
          })
        )
        boss.hp = Math.max(0, boss.hp - damage)
        advance(b, 'damage', damage)
        advance(b, 'hits', 1)
        break
      }
      case 'defenseDown': boss.defenseDown = Math.min(0.5, boss.defenseDown + e.amount); break
      case 'attackDown': boss.attackDown = Math.min(0.5, boss.attackDown + e.amount); break
      case 'delay':
        boss.charge = Math.max(0, boss.charge - e.amount)
        if (b.pendingOmen?.kind === 'charge') b.pendingOmen = null
        break
      case 'extend':
        boss.chargeMax = Math.min(RAID_BY_ID[b.activeRaidId!].chargeMax + 1, boss.chargeMax + e.amount)
        break
      case 'dispel':
        if (boss.buffs.length) {
          boss.buffs.splice(0, e.amount)
          advance(b, 'dispel', 1)
        }
        break
      case 'cleanse': targets.forEach((u) => u.debuffs.splice(0, e.amount)); break
      case 'taunt': unit.taunt = Math.max(unit.taunt, e.amount); break
      case 'endure': unit.endure += e.amount; break
      case 'evade': unit.evade += e.amount; break
      case 'shield': targets.forEach((u) => (u.shield += e.amount)); break
      case 'heal': targets.filter((u) => u.hp > 0).forEach((u) => (u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * e.amount)))); break
      case 'revive': {
        const dead = b.units.find((u) => u.hp <= 0)
        if (dead) dead.hp = Math.max(1, Math.round(dead.maxHp * e.amount))
        break
      }
      case 'charge':
        targets.filter((u) => u.hp > 0).forEach((u) => (u.charge = Math.min(u.chargeMax, u.charge + e.amount)))
        break
    }
  }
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
  effects(b, roster, unitIndex, skill.effects, rng)
  u.skillCds[skillIndex] = skill.cd
  const who = unitLabel(u.id, unitIndex === 0)
  pushBattleLog(b, now, `${who.zh} 施放 ${skill.name}`, `${who.ops} ran ${skill.opsName}`, 'info')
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
  effects(b, roster, 0, s.effects, rng)
  b.summonCds[slotIndex] = s.cooldown
  pushBattleLog(b, now, `召唤 ${s.name}`, `Invoked ${s.opsName}`, 'good')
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
  const targets = kind === 'green' ? [b.units[targetIndex ?? -1]] : b.units
  if (targets.some((u) => !u) || !targets.some((u) => u.hp > 0 && u.hp < u.maxHp)) throw error('Invalid potion target')
  targets.filter((u) => u.hp > 0).forEach((u) => (u.hp = Math.min(u.maxHp, u.hp + Math.round(u.maxHp * (kind === 'green' ? 0.5 : 0.4)))))
  b.potionsLeft[kind]--
  pushBattleLog(
    b,
    now,
    kind === 'green' ? '使用绿药治疗队友' : '使用蓝药治疗全队',
    kind === 'green' ? 'Used green recovery' : 'Used blue recovery',
    'good'
  )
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

function strike(b: V2BattleState, index: number, amount: number, lowHpDefense: number): void {
  const u = b.units[index]
  if (!u || u.hp <= 0) return
  if (u.evade > 0) {
    u.evade--
    return
  }
  let damage = Math.round(amount * (u.guard || b.guardAllQueued ? 0.3 : 1) / (1 + lowHpDefense * (1 - u.hp / u.maxHp)))
  const absorbed = Math.min(u.shield, damage)
  u.shield -= absorbed
  damage -= absorbed
  if (damage >= u.hp && u.endure > 0) {
    u.endure--
    u.hp = 1
  } else {
    u.hp = Math.max(0, u.hp - damage)
  }
}

export function executeBattleTurn(
  player: V2PlayerState,
  roster: V2RosterState,
  battle: V2BattleState,
  rng: () => number,
  now: number
): { player: V2PlayerState; roster: V2RosterState; battle: V2BattleState } {
  let p = copy(player)
  let r = copy(roster)
  const b = copy(battle)
  if (!available(b)) throw error('Battle unavailable')
  const boss = b.boss!
  const raid = RAID_BY_ID[b.activeRaidId!]
  const { grid, aura } = buildParty(p, r)
  const bossMitigation = boss.buffs.includes('shield_buff') ? 0.85 : 1
  let bursts = 0
  let burstDamage = 0
  for (const u of b.units) {
    if (u.hp <= 0 || u.guard || b.guardAllQueued) continue
    if (u.charge >= 100 && !b.holdOugi) {
      const count = u.chargeMax === 200 && u.charge >= 200 ? 2 : 1
      u.charge -= 100 * count
      bursts++
      for (let i = 0; i < count; i++) {
        const d = resolveGridHit(grid, {
          baseDamage: (u.attack * 4) / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation,
          attacker: u.element,
          defender: boss.element,
          hpRatio: u.hp / u.maxHp,
          turn: b.turn,
          aura,
          kind: 'ougi',
          critRoll: rng()
        })
        boss.hp -= d
        burstDamage += d
        advance(b, 'damage', d)
        advance(b, 'hits', 1)
      }
    } else {
      const hits = rollNormalHits(grid, rng())
      u.charge = Math.min(u.chargeMax, u.charge + chargeForHits(hits))
      for (let i = 0; i < hits; i++) {
        const d = resolveGridHit(grid, {
          baseDamage: u.attack / (1 - boss.defenseDown) * (boss.vulnerable > 0 ? 1.2 : 1) * bossMitigation,
          attacker: u.element,
          defender: boss.element,
          hpRatio: u.hp / u.maxHp,
          turn: b.turn,
          aura,
          kind: 'normal',
          critRoll: rng()
        })
        boss.hp -= d
        advance(b, 'damage', d)
        advance(b, 'hits', 1)
        if (grid.echo > 0) {
          const echo = (d - grid.trueDamage) * grid.echo + grid.trueDamage
          boss.hp -= echo
          advance(b, 'damage', echo)
          advance(b, 'hits', 1)
        }
      }
    }
  }
  if (bursts >= 2) {
    const d = burstDamage * (bursts === 2 ? 0.25 : bursts === 3 ? 0.5 : 1)
    boss.hp -= d
    advance(b, 'damage', d)
    advance(b, 'burstChain', bursts)
    pushBattleLog(b, now, `触发 ${bursts} 连锁必杀`, `Chain burst x${bursts}`, 'good')
  }
  boss.hp = Math.max(0, boss.hp)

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
  if (boss.hp > 0) {
    if (b.pendingOmen) {
      const pending = b.pendingOmen
      const target = b.units.findIndex((u) => u.hp > 0 && u.taunt > 0)
      const alive = b.units.map((u, i) => (u.hp > 0 ? i : -1)).filter((i) => i >= 0)
      const targets = pending.aoe ? alive : [target >= 0 ? target : alive[Math.floor(rng() * alive.length)]]
      for (const index of targets) {
        for (let n = 0; n < pending.hits; n++) {
          strike(b, index, pending.damage * bossAtkMult * (1 - boss.attackDown), grid.lowHpDefense)
        }
      }
      if (pending.kind === 'charge') boss.charge = 0
      const def = [raid.chargeOmen, ...raid.hpTriggers.map((x) => x.omen)].find((x) => x.id === pending.id)
      boss.noPotion = Math.max(boss.noPotion, def?.noPotion ?? 0)
      const buff = pending.kind === 'hp' ? 'shield_buff' : 'atk_up'
      if (!boss.buffs.includes(buff)) boss.buffs.push(buff)
      pushBattleLog(
        b,
        now,
        `承受 ${raid.name} 重击，敌方获得${buff === 'atk_up' ? '攻击提升' : '护甲增益'}`,
        `Took ${raid.opsName} spike, boss gained ${buff}`,
        'bad'
      )
      b.pendingOmen = null
    } else {
      const alive = b.units.map((u, i) => (u.hp > 0 ? i : -1)).filter((i) => i >= 0)
      const taunt = b.units.findIndex((u) => u.hp > 0 && u.taunt > 0)
      strike(
        b,
        taunt >= 0 ? taunt : alive[Math.floor(rng() * alive.length)],
        boss.attack * bossAtkMult * (1 - boss.attackDown),
        grid.lowHpDefense
      )
      boss.charge = Math.min(boss.chargeMax, boss.charge + 1)
    }
    if (!cancelled) {
      const trigger = raid.hpTriggers.find((t) => boss.hp / boss.maxHp <= t.hpPct / 100 && !b.triggeredHpMarks.includes(t.hpPct))
      if (trigger) {
        b.triggeredHpMarks.push(trigger.hpPct)
        b.pendingOmen = omen(trigger.omen, 'hp')
        pushBattleLog(b, now, `预警触发：${trigger.omen.name}`, `Alert: ${trigger.omen.opsName}`, 'warn')
      } else if (boss.charge >= boss.chargeMax) {
        b.pendingOmen = omen(raid.chargeOmen, 'charge')
        pushBattleLog(b, now, `预警触发：${raid.chargeOmen.name}`, `Alert: ${raid.chargeOmen.opsName}`, 'warn')
      }
    }
  }

  for (const u of b.units) {
    if (u.hp > 0) {
      if (u.debuffs.includes('regen')) {
        u.hp = Math.min(u.maxHp, u.hp + Math.max(1, Math.round(u.maxHp * 0.05)))
      }
      if (u.debuffs.includes('burn')) {
        const burnDmg = Math.max(1, Math.round(u.maxHp * 0.05))
        u.hp = Math.max(1, u.hp - burnDmg)
      }
    }
    u.guard = false
    u.taunt = Math.max(0, u.taunt - 1)
    u.skillCds = u.skillCds.map((x) => Math.max(0, x - 1))
  }
  b.guardAllQueued = false
  b.summonCds = b.summonCds.map((x) => Math.max(0, x - 1))
  boss.vulnerable = Math.max(0, boss.vulnerable - 1)
  b.turn++

  if (boss.hp <= 0) {
    b.result = 'won'
    b.respawnMs = 1500
    b.raidClears[raid.id] = (b.raidClears[raid.id] ?? 0) + 1
    const activeClassId = r.presets[r.activePresetIndex]?.classId
    grantPlayerAndClassXp(p, activeClassId && CLASS_BY_ID[activeClassId] ? activeClassId : undefined, raid.xp)
    p.gold += raid.gold
    p.materials[raid.drops.material] = (p.materials[raid.drops.material] ?? 0) + raid.drops.amount
    let dropTextZh = ''
    let dropTextOps = ''
    if (rng() < raid.drops.chance) {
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
      const wName = wDef?.name ?? droppedWeaponId
      if (added.salvaged) {
        dropTextZh = `，掉落${wName}（已自动分解）`
        dropTextOps = `, drop ${droppedWeaponId} (auto-salvaged)`
      } else {
        dropTextZh = `，掉落${wName}`
        dropTextOps = `, drop ${droppedWeaponId}`
      }
    }
    if (raid.summonDropId && rng() < (raid.summonDropChance ?? 0.08)) {
      const sDef = SUMMON_BY_ID[raid.summonDropId]
      const alreadyOwned = r.summons.some((x) => x[0] === raid.summonDropId)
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
      dropTextZh += `，星尘+${dustGain}`
      dropTextOps += `, dust+${dustGain}`
      if (clearedLayer % 5 === 0) {
        p.focusChests = Math.min(999, p.focusChests + 1)
        dropTextZh += `，专注宝箱+1`
        dropTextOps += `, crate+1`
      }
      b.tribulationBestLayer = Math.max(b.tribulationBestLayer, clearedLayer)
      b.tribulationLayer = clearedLayer + 1
    }
    pushBattleLog(
      b,
      now,
      `击败 ${raid.name}！+${raid.gold}金币 +${raid.drops.amount}材料${dropTextZh}`,
      `Cleared ${raid.opsName}! +${raid.gold}g +${raid.drops.amount}mat${dropTextOps}`,
      'good'
    )
    updateRaidProgress(p, b.raidClears)
  } else if (b.units.every((u) => u.hp <= 0)) {
    b.result = 'lost'
    b.respawnMs = 1500
    pushBattleLog(b, now, `队伍战败，正在重整`, `Party wiped, regrouping`, 'bad')
  }
  return { player: p, roster: r, battle: b }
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
  if (!b.faEnabled || p.sleeping || !b.activeRaidId || dtMs <= 0) return { player: p, roster: r, battle: b }
  if (!r.presets[r.activePresetIndex]?.mainhandUid) return { player: p, roster: r, battle: b }
  let time = dtMs
  let steps = 0
  const interval = Math.max(800, Math.round(2000 / (1 + Math.max(0, auraSpeedBonus))))
  while (time > 0 && steps++ < 10000) {
    if (b.result) {
      const used = Math.min(time, b.respawnMs)
      b.respawnMs -= used
      time -= used
      if (b.respawnMs > 0) break
      ;({ player: p, battle: b } = startRaidBattle(p, r, b, b.activeRaidId!, rng, now))
      continue
    }
    const used = Math.min(time, interval - b.turnTimerMs)
    b.turnTimerMs += used
    time -= used
    if (b.turnTimerMs < interval) break
    b.turnTimerMs = 0
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i]
      if (u.hp <= 0) continue
      const skills = i === 0 ? CLASS_BY_ID[u.id]?.skills : ALLY_BY_ID[u.id]?.skills
      for (let j = 0; j < (skills?.length ?? 0); j++) {
        const s = skills![j]
        if (u.skillCds[j] > 0) continue
        const should =
          (s.color !== 'blue' && s.color !== 'green') ||
          s.effects.some((e) =>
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
        if (should) b = castUnitSkill(b, r, i, j, rng, now)
      }
    }
    for (let i = 0; i < 6; i++) {
      const pre = r.presets[r.activePresetIndex]
      const id = [...pre.mainSummonIds, ...pre.subSummonIds][i]
      if (id && b.summonCds[i] === 0) b = castBattleSummon(b, r, i, rng, now)
    }
    if (b.boss?.noPotion === 0) {
      const low = b.units.filter((u) => u.hp > 0 && u.hp / u.maxHp < 0.5)
      if (low.length >= 2 && b.potionsLeft.blue > 0) ({ player: p, battle: b } = useBattlePotion(p, b, 'blue', undefined, now))
      const index = b.units.findIndex((u) => u.hp > 0 && u.hp / u.maxHp < 0.4)
      if (index >= 0 && b.potionsLeft.green > 0) ({ player: p, battle: b } = useBattlePotion(p, b, 'green', index, now))
    }
    ;({ player: p, roster: r, battle: b } = executeBattleTurn(p, r, b, rng, now))
  }
  return { player: p, roster: r, battle: b }
}
