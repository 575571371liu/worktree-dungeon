import {
  AREA_BY_ID,
  MONSTERS,
  TRIBULATION_NO_POTION_REGEN_PER_SEC,
  TRIBULATION_TOTAL_WAVES,
  getCombatClassHitMultiplier,
  getCombatClassMultiplier,
  getElementMultiplier,
  getTribulationAffixes,
  getTribulationMonsterDef,
  getTribulationRewards,
  rollCombatQualityTier,
  type CombatAreaDef,
  type MonsterDef
} from '../content/combat'
import { GUARDIANS, GUARDIAN_IDS, getGuardianDef } from '../content/guardians'
import {
  CHEST_TIER_META,
  CHEST_TIER_TABLES,
  GOLD_PITY_THRESHOLD,
  getItemDef,
  getGearDropDisplayName,
  getItemDisplayName,
  makeItemVariant,
  rollChestTier,
  type ChestTableEntry
} from '../content/items'
import type {
  ArmoryState,
  ChestTier,
  CombatLogEntry,
  CombatState,
  DiscipleRuntime,
  EnemyRuntime,
  GuardianId,
  PendingChest,
  PlayerState
} from '../protocol'
import { immortalBoneXpBonus } from './ascension'
import { addGearToArmory, type BilingualNote } from './armory'
import {
  CHAIN_WAIT_MS,
  DISCIPLE_ATTACK_INTERVAL_MS,
  DISCIPLE_DAMAGE_FRAC,
  BURST_MAX,
  applyBurstHit,
  computeDiscipleBurstEffect,
  computePlayerBurstEffect,
  refreshChainWindow,
  registerBurstRelease,
  resetBurstRuntimeForCombat,
  type BurstEffect
} from './burst'
import { registerCodexEntry } from './codex'
import { evaluateGrid } from './grid'
import { resolveMainGuardian, syncGuardianUnlocks } from './guardians'
import { getActiveDisciples } from './kin'
import { computeStats, getPassiveBonuses } from './modifiers'
import { addItem, removeItem } from './skill-loop'

export const RESPAWN_MS = 2000
export const WAVE_TIMEOUT_MS = 90_000
export const AUTO_EAT_EFFICIENCY = 0.8
export const MAX_PENDING_FOCUS_CHESTS = 10
export const MAX_PENDING_DUNGEON_CHESTS = 100
export const MAX_EVENTS_PER_TICK = 256

export function calcHitChance(accuracyRating: number, evasionRating: number): number {
  const acc = Math.max(1, accuracyRating)
  const eva = Math.max(1, evasionRating)
  const raw = acc > eva ? 1 - 0.5 * (eva / acc) : 0.5 * (acc / eva)
  return Math.min(0.95, Math.max(0.05, raw))
}

export function spawnEnemy(monsterId: string, overrideDef?: MonsterDef | null): EnemyRuntime | null {
  const def = overrideDef ?? MONSTERS[monsterId]
  if (!def) return null
  return {
    monsterId: def.id,
    name: def.name,
    opsName: def.opsName,
    hp: def.maxHp,
    maxHp: def.maxHp,
    attackMs: 0,
    attackIntervalMs: def.attackIntervalMs,
    maxHit: def.maxHit,
    accuracy: def.accuracy,
    evasion: def.evasion,
    dr: def.dr,
    step: 0,
    shieldBonusDr: 0
  }
}

function applyTribulationSpawnMods(enemy: EnemyRuntime, affixes: string[]): void {
  if (affixes.includes('haste_20')) {
    enemy.attackIntervalMs = Math.max(1200, Math.round(enemy.attackIntervalMs * 0.8))
  }
  if (affixes.includes('thick_shield')) {
    enemy.shieldBonusDr = Math.max(0.1, enemy.shieldBonusDr)
    enemy.dr = Math.min(0.75, enemy.dr + 0.05)
  }
}

function spawnEnemyForCombat(
  combat: CombatState,
  area: CombatAreaDef,
  rng: () => number
): EnemyRuntime | null {
  let def: MonsterDef | null = null
  if (area.tribulation) {
    def = getTribulationMonsterDef(combat.tribulationLayer, combat.waveIndex)
  } else if (combat.isDungeon) {
    const id = area.monsterIds[combat.waveIndex]
    def = MONSTERS[id] ?? null
  } else {
    const id = area.monsterIds[Math.floor(rng() * area.monsterIds.length)]
    def = MONSTERS[id] ?? null
  }
  if (!def) return null
  const enemy = spawnEnemy(def.id, def)
  if (!enemy) return null
  if (area.tribulation) applyTribulationSpawnMods(enemy, combat.tribulationAffixes ?? [])
  return enemy
}

export function enterCombatArea(
  player: PlayerState,
  combat: CombatState,
  areaId: string,
  isDungeon: boolean,
  rng: () => number = Math.random,
  armory?: ArmoryState
): boolean {
  const area = AREA_BY_ID[areaId]
  if (!area) return false
  if (area.tribulation && (player.dungeonClears ?? 0) < 1) return false

  combat.areaId = areaId
  combat.isDungeon = isDungeon || area.isDungeon
  combat.waveIndex = 0
  combat.totalWaves = area.tribulation ? TRIBULATION_TOTAL_WAVES : area.monsterIds.length
  combat.playerAttackMs = 0
  combat.respawnMs = 0
  combat.waveElapsedMs = 0
  combat.playerChillMs = 0
  combat.bossBurnMs = 0
  combat.bossBurnDps = 0
  combat.tribulationLayer = area.tribulation
    ? Math.max(1, Math.floor(player.tribulationLayer || 1))
    : 1
  combat.tribulationAffixes = area.tribulation
    ? getTribulationAffixes(combat.tribulationLayer)
    : []

  resetBurstRuntimeForCombat(combat, getActiveDisciples(armory))
  combat.enemy = spawnEnemyForCombat(combat, area, rng)
  player.action = { kind: 'combat', areaId, isDungeon: combat.isDungeon }
  return combat.enemy !== null
}

export function eatFood(
  player: PlayerState,
  combat: CombatState,
  maxHp: number,
  efficiency: number
): number {
  const foodId = player.foodSlot
  if (!foodId) return 0
  const def = getItemDef(foodId)
  if (!def || !def.healAmount || (player.inventory[foodId] ?? 0) < 1) return 0
  const healed = Math.max(1, Math.floor(def.healAmount * efficiency))
  removeItem(player.inventory, foodId, 1)
  combat.currentHp = Math.min(maxHp, combat.currentHp + healed)
  return healed
}

export function tryAutoEat(
  player: PlayerState,
  combat: CombatState,
  maxHp: number,
  allowPotion: boolean = true
): number {
  const thresholdHp = maxHp * player.settings.autoEatThreshold
  if (combat.currentHp >= thresholdHp) return 0

  let totalHealed = 0
  if (allowPotion && player.activePotion && player.activePotion.charges > 0) {
    const potDef = getItemDef(player.activePotion.itemId)
    if (potDef?.potionKind === 'rejuvenate') {
      const pillHeal = Math.max(1, Math.floor(maxHp * 0.3))
      combat.currentHp = Math.min(maxHp, combat.currentHp + pillHeal)
      player.activePotion.charges -= 1
      totalHealed += pillHeal
      if (player.activePotion.charges <= 0) {
        player.activePotion = null
      }
      if (combat.currentHp >= thresholdHp) return totalHealed
    }
  }

  const targetHp = maxHp * player.settings.autoEatTarget
  while (combat.currentHp < targetHp) {
    const h = eatFood(player, combat, maxHp, AUTO_EAT_EFFICIENCY)
    if (h <= 0) break
    totalHealed += h
  }
  return totalHealed
}

export function awardCombatXp(
  player: PlayerState,
  combat: CombatState,
  xp: number,
  armory?: ArmoryState
): number {
  const passive = getPassiveBonuses(player, armory)
  const boneBonus = immortalBoneXpBonus(player.ascensionCount ?? 0)
  const totalXp = Math.max(1, Math.round(xp * (1 + Math.max(0, passive.combatXpBonus) + boneBonus)))
  const hpXp = Math.max(1, Math.floor(totalXp * 0.33))
  const mainXp = Math.max(1, totalXp - hpXp)
  player.combatSkills.hitpoints.xp += hpXp
  player.combatSkills[combat.style].xp += mainXp
  return totalXp
}

export type OpenChestResult = {
  chest: PendingChest
  tier: ChestTier
  pityTriggered: boolean
  stones: number
  items: Record<string, number>
  logs: BilingualNote[]
  guardianUnlocked?: GuardianId
}

function rollTableEntry(
  table: readonly ChestTableEntry[],
  rng: () => number
): ChestTableEntry | null {
  const totalWeight = table.reduce((sum, entry) => sum + entry.weight, 0)
  if (totalWeight <= 0) return null
  let pick = rng() * totalWeight
  for (const entry of table) {
    pick -= entry.weight
    if (pick <= 0) return entry
  }
  return table[table.length - 1] ?? null
}

export function openChest(
  player: PlayerState,
  combat: CombatState,
  chestId?: string,
  rng: () => number = Math.random,
  armory?: ArmoryState
): OpenChestResult | null {
  if (combat.pendingChests.length === 0) return null
  const idx = chestId ? combat.pendingChests.findIndex((c) => c.id === chestId) : 0
  if (idx < 0) return null
  const [chest] = combat.pendingChests.splice(idx, 1)

  const pityBefore = armory?.goldPityCount ?? 0
  const tierRoll = rollChestTier(pityBefore, rng)
  const tier = tierRoll.tier
  const pityTriggered = tierRoll.pityTriggered
  if (armory) {
    if (tier === 'gold') armory.goldPityCount = 0
    else armory.goldPityCount = Math.min(GOLD_PITY_THRESHOLD, pityBefore + 1)
  }

  const tierMeta = CHEST_TIER_META[tier]
  const table = CHEST_TIER_TABLES[tier][chest.kind === 'dungeon' ? 'dungeon' : 'focus']
  const lootBonus = armory ? evaluateGrid(armory).lootBonus : 0
  let rolls = chest.kind === 'dungeon' ? 3 : 2
  if (tier === 'purple') rolls += 1
  if (tier === 'gold') rolls += 1
  if (lootBonus > 0 && rng() < lootBonus) rolls += 1

  const items: Record<string, number> = {}
  const logs: BilingualNote[] = [
    {
      text: `开启${tierMeta.labelZh}`,
      opsText: `opened artifact ${tierMeta.labelOps}`
    }
  ]

  for (let i = 0; i < rolls; i++) {
    const entry = rollTableEntry(table, rng)
    if (!entry) continue
    const qty = entry.min + Math.floor(rng() * (entry.max - entry.min + 1))
    if (qty <= 0) continue
    const def = getItemDef(entry.itemId)
    if (def && def.category === 'gear' && armory) {
      for (let n = 0; n < qty; n++) {
        const added = addGearToArmory(armory, player, {
          defId: def.baseId,
          quality: entry.quality ?? def.quality,
          variantId: null
        }, Date.now(), { applyAutoSalvage: true })
        logs.push(...added.logs)
      }
    } else {
      addItem(player.inventory, entry.itemId, qty)
    }
    items[entry.itemId] = (items[entry.itemId] ?? 0) + qty
  }

  let guardianUnlocked: GuardianId | undefined
  if (tier === 'gold' && armory) {
    const locked = GUARDIAN_IDS.filter((id) => !armory.guardians?.[id]?.unlocked)
    if (locked.length > 0 && rng() < 0.5) {
      const pick = locked[Math.floor(rng() * locked.length)]
      const gdef = getGuardianDef(pick)
      if (armory.guardians && armory.guardians[pick]) {
        armory.guardians[pick].unlocked = true
        armory.guardians[pick].tier = Math.max(1, armory.guardians[pick].tier || 1)
        guardianUnlocked = pick
      }
      const zh = `黄金箱开出守护兽：${gdef?.name ?? pick}`
      const ops = `tier_a unlocked sidecar: ${gdef?.opsName ?? pick}`
      logs.push({ text: zh, opsText: ops })
    } else {
      const shardQty = 1 + Math.floor(rng() * 2)
      addItem(player.inventory, 'guardian_shard', shardQty)
      items.guardian_shard = (items.guardian_shard ?? 0) + shardQty
      logs.push({
        text: `黄金箱凝结守护徽章×${shardQty}`,
        opsText: `tier_a sidecar_chip x${shardQty}`
      })
    }
  }

  const tierStoneMul = tier === 'gold' ? 2 : tier === 'purple' ? 1.5 : 1
  const baseStones =
    chest.kind === 'dungeon'
      ? 120 + Math.floor(rng() * 130)
      : 35 + Math.floor(rng() * 55)
  const stones = Math.floor(baseStones * tierStoneMul)
  player.spiritStones += stones

  return { chest, tier, pityTriggered, stones, items, logs, guardianUnlocked }
}

export type CombatTickResult = {
  logs: Omit<CombatLogEntry, 'id'>[]
  killed: boolean
  dungeonCleared: boolean
  defeated: boolean
  timedOut: boolean
}

function getCurrentMonsterDef(
  combat: CombatState,
  enemy: EnemyRuntime,
  area: CombatAreaDef
): MonsterDef | null {
  if (area.tribulation) {
    return getTribulationMonsterDef(combat.tribulationLayer, combat.waveIndex)
  }
  return MONSTERS[enemy.monsterId] ?? null
}

export function tickCombat(
  player: PlayerState,
  combat: CombatState,
  dtMs: number,
  auraSpeedBonus: number,
  now: number,
  rng: () => number = Math.random,
  armory?: ArmoryState
): CombatTickResult {
  const result: CombatTickResult = {
    logs: [],
    killed: false,
    dungeonCleared: false,
    defeated: false,
    timedOut: false
  }
  if (player.action.kind !== 'combat' || !combat.areaId || dtMs <= 0) return result

  const area = AREA_BY_ID[combat.areaId]
  if (!area) {
    player.action = { kind: 'idle' }
    return result
  }

  const affixes = area.tribulation ? combat.tribulationAffixes ?? [] : []
  const waitDoneMs = CHAIN_WAIT_MS + 1
  if (!Array.isArray(combat.disciples)) combat.disciples = []
  if (typeof combat.playerBurst !== 'number') combat.playerBurst = 0
  if (typeof combat.playerBurstWaitMs !== 'number') combat.playerBurstWaitMs = 0
  if (typeof combat.combatClockMs !== 'number') combat.combatClockMs = 0
  if (typeof combat.chainCount !== 'number') combat.chainCount = 0
  if (typeof combat.chainExpireMs !== 'number') combat.chainExpireMs = 0
  if (typeof combat.chainDamageSum !== 'number') combat.chainDamageSum = 0
  if (typeof combat.guardianCharge !== 'number') combat.guardianCharge = 0
  if (typeof combat.guardianSummons !== 'number') combat.guardianSummons = 0
  if (typeof combat.shieldHp !== 'number') combat.shieldHp = 0
  if (typeof combat.playerChillMs !== 'number') combat.playerChillMs = 0
  if (typeof combat.bossBurnMs !== 'number') combat.bossBurnMs = 0
  if (typeof combat.bossBurnDps !== 'number') combat.bossBurnDps = 0
  const noPotion = affixes.includes('no_potion')
  const enemyRegen = affixes.includes('enemy_regen')
  const thickShield = affixes.includes('thick_shield')
  const initialStats = computeStats(player, combat.style, auraSpeedBonus, armory, {
    disablePotion: noPotion
  })
  combat.currentHp = Math.min(initialStats.maxHp, Math.max(0, combat.currentHp))

  let remainingMs = dtMs
  let guard = 0

  while (remainingMs > 0 && player.action.kind === 'combat' && guard < MAX_EVENTS_PER_TICK) {
    guard += 1

    // 1. Respawn breather (2.0s), carrying remainingMs
    if (combat.respawnMs > 0) {
      const step = Math.min(remainingMs, combat.respawnMs)
      combat.respawnMs = Math.max(0, combat.respawnMs - step)
      combat.combatClockMs += step
      remainingMs -= step
      if (combat.respawnMs === 0) {
        const stats = computeStats(player, combat.style, auraSpeedBonus, armory, {
          disablePotion: noPotion
        })
        combat.currentHp = Math.min(
          stats.maxHp,
          combat.currentHp + Math.max(1, Math.floor(stats.maxHp * 0.04))
        )
        combat.enemy = spawnEnemyForCombat(combat, area, rng)
        combat.waveElapsedMs = 0
        combat.playerAttackMs = 0
        combat.playerChillMs = 0
        combat.bossBurnMs = 0
        combat.bossBurnDps = 0
        for (const d of combat.disciples) d.attackMs = 0
      }
      continue
    }

    // 2. Ensure enemy exists
    if (!combat.enemy) {
      combat.enemy = spawnEnemyForCombat(combat, area, rng)
      combat.waveElapsedMs = 0
      if (!combat.enemy) break
    }

    const enemy = combat.enemy
    const monsterDef = getCurrentMonsterDef(combat, enemy, area)
    const currentStats = computeStats(player, combat.style, auraSpeedBonus, armory, {
      element: monsterDef?.element ?? null,
      combatClass: monsterDef?.combatClass ?? null,
      disablePotion: noPotion
    })
    const grid = currentStats.gridSummary
    const handleDefeat = (): boolean => {
      if (combat.currentHp > 0) return false
      result.defeated = true
      combat.defeatCount += 1
      combat.currentHp = currentStats.maxHp
      combat.enemy = null
      combat.respawnMs = 0
      combat.waveElapsedMs = 0
      combat.shieldHp = 0
      combat.playerChillMs = 0
      combat.bossBurnMs = 0
      combat.bossBurnDps = 0
      player.action = { kind: 'idle' }
      result.logs.push({
        at: now,
        kind: 'system',
        text: area.tribulation
          ? `败退回营地，大秘境停留第${combat.tribulationLayer}层（无惩罚）`
          : `重伤败退回营地，已恢复满血（未损失武器）`,
        opsText: area.tribulation
          ? `run failed, chaos layer ${combat.tribulationLayer} kept (no penalty)`
          : `run failed, recovered hp (loadout intact)`
      })
      return true
    }
    const discipleInterval = Math.max(
      900,
      Math.round(DISCIPLE_ATTACK_INTERVAL_MS / Math.max(0.1, currentStats.speedMul))
    )

    const timeToTimeout = Math.max(0, WAVE_TIMEOUT_MS - combat.waveElapsedMs)
    const effectivePlayerAttackIntervalMs = Math.max(
      800,
      Math.round(currentStats.attackIntervalMs * (combat.playerChillMs > 0 ? 1.3 : 1))
    )
    const timeToPlayerAtk = Math.max(0, effectivePlayerAttackIntervalMs - combat.playerAttackMs)
    const timeToEnemyAtk = Math.max(0, enemy.attackIntervalMs - enemy.attackMs)
    let timeToDiscipleAtk = Infinity
    for (const d of combat.disciples) {
      timeToDiscipleAtk = Math.min(timeToDiscipleAtk, Math.max(0, discipleInterval - d.attackMs))
    }
    let timeToWait = Infinity
    if (combat.playerBurst >= BURST_MAX && combat.playerBurstWaitMs > 0) {
      timeToWait = Math.min(timeToWait, Math.max(0, waitDoneMs - combat.playerBurstWaitMs))
    }
    for (const d of combat.disciples) {
      if (d.burst >= BURST_MAX && d.waitMs > 0) {
        timeToWait = Math.min(timeToWait, Math.max(0, waitDoneMs - d.waitMs))
      }
    }

    const step = Math.min(
      remainingMs,
      timeToTimeout,
      timeToPlayerAtk,
      timeToEnemyAtk,
      timeToDiscipleAtk,
      timeToWait
    )
    remainingMs -= step
    combat.waveElapsedMs += step
    combat.playerAttackMs += step
    enemy.attackMs += step
    combat.combatClockMs += step
    if (combat.playerChillMs > 0) {
      combat.playerChillMs = Math.max(0, combat.playerChillMs - step)
    }
    for (const d of combat.disciples) {
      d.attackMs += step
      if (d.waitMs > 0) d.waitMs = Math.min(waitDoneMs, d.waitMs + step)
    }
    if (combat.playerBurstWaitMs > 0) {
      combat.playerBurstWaitMs = Math.min(waitDoneMs, combat.playerBurstWaitMs + step)
    }

    // Passive regen (恢复盘技) & tribulation enemy_regen affix
    if (grid.regenPerSec > 0 && step > 0 && combat.currentHp > 0 && enemy.hp > 0) {
      combat.currentHp = Math.min(
        currentStats.maxHp,
        combat.currentHp + (grid.regenPerSec * step) / 1000
      )
    }
    if (enemyRegen && enemy.hp > 0 && step > 0) {
      enemy.hp = Math.min(
        enemy.maxHp,
        enemy.hp + enemy.maxHp * TRIBULATION_NO_POTION_REGEN_PER_SEC * (step / 1000)
      )
    }
    // Boss flame burn (flame_burst counter: regen/shield/water/DR reduce it)
    if (combat.bossBurnMs > 0 && step > 0 && combat.currentHp > 0 && enemy.hp > 0) {
      const burnMs = Math.min(step, combat.bossBurnMs)
      combat.bossBurnMs = Math.max(0, combat.bossBurnMs - step)
      if (combat.bossBurnMs === 0) combat.bossBurnDps = 0
      const burnDmg = Math.max(
        0,
        Math.floor(((combat.bossBurnDps * burnMs) / 1000) * (1 - currentStats.dr))
      )
      if (burnDmg > 0) {
        let hpLoss = burnDmg
        if (combat.shieldHp > 0) {
          const absorbed = Math.min(combat.shieldHp, hpLoss)
          combat.shieldHp -= absorbed
          hpLoss -= absorbed
        }
        combat.currentHp = Math.max(0, combat.currentHp - hpLoss)
        result.logs.push({
          at: now,
          kind: 'boss',
          text: `烈焰灼烧 -${burnDmg}`,
          opsText: `flame_burn -${burnDmg}`
        })
        if (combat.currentHp <= 0 && handleDefeat()) break
      }
    }

    refreshChainWindow(combat)
    let eventFired = false

    // 3a. Per-wave 90s timeout flee
    if (combat.waveElapsedMs >= WAVE_TIMEOUT_MS) {
      combat.timeoutCount += 1
      combat.enemy = null
      combat.waveElapsedMs = 0
      combat.respawnMs = 0
      combat.currentHp = currentStats.maxHp
      player.action = { kind: 'idle' }
      result.timedOut = true
      result.logs.push({
        at: now,
        kind: 'system',
        text: `单波超过 90 秒，已安全撤退回营地`,
        opsText: `wave timeout 90s, aborted safely`
      })
      break
    }

    const opsNameOfDisciple = (d: DiscipleRuntime): { zh: string; ops: string } => {
      const member = armory?.kin?.find((k) => k.id === d.id)
      return { zh: member?.name ?? d.id, ops: member?.opsName ?? d.id }
    }

    const applyBurstEffect = (
      memberType: 'player' | 'disciple',
      disciple?: DiscipleRuntime
    ): number => {
      let effect: BurstEffect
      let zhLabel = ''
      let opsLabel = ''
      if (memberType === 'player') {
        effect = computePlayerBurstEffect(
          currentStats.playerCombatClass,
          currentStats.maxHit,
          currentStats.maxHp,
          {
            burstDmgBonus: currentStats.nurtureBurstBonus,
            shieldBreakAndBonus: currentStats.nurtureShieldBonus
          }
        )
        zhLabel = effect.labelZh
        opsLabel = effect.labelOps
        combat.playerBurst = 0
        combat.playerBurstWaitMs = 0
      } else if (disciple) {
        effect = computeDiscipleBurstEffect(
          disciple.path,
          currentStats.maxHit,
          currentStats.maxHp
        )
        const name = opsNameOfDisciple(disciple)
        zhLabel = `${name.zh}·${effect.labelZh}`
        opsLabel = `${name.ops}:${effect.labelOps}`
        disciple.burst = 0
        disciple.waitMs = 0
      } else {
        return 0
      }

      let totalDamage = 0
      if (effect.damage > 0 && enemy.hp > 0) {
        const applied = Math.min(effect.damage, enemy.hp)
        enemy.hp = Math.max(0, enemy.hp - applied)
        totalDamage += applied
      }
      if (effect.shield > 0) {
        combat.shieldHp += effect.shield
      }
      if (effect.heal > 0) {
        combat.currentHp = Math.min(currentStats.maxHp, combat.currentHp + effect.heal)
      }
      if (effect.breakShield && enemy.hp > 0) {
        enemy.shieldBonusDr = 0
      }

      const chain = registerBurstRelease(combat, effect.damage)
      if (chain.bonusDamage > 0 && enemy.hp > 0) {
        const chainApplied = Math.min(chain.bonusDamage, enemy.hp)
        enemy.hp = Math.max(0, enemy.hp - chainApplied)
        totalDamage += chainApplied
        enemy.shieldBonusDr = 0
      }

      const extraZhParts: string[] = []
      const extraOpsParts: string[] = []
      if (effect.damage > 0) {
        extraZhParts.push(`-${effect.damage}`)
        extraOpsParts.push(`-${effect.damage}`)
      }
      if (effect.shield > 0) {
        extraZhParts.push(`护盾+${effect.shield}`)
        extraOpsParts.push(`shield+${effect.shield}`)
      }
      if (effect.heal > 0) {
        extraZhParts.push(`生命+${effect.heal}`)
        extraOpsParts.push(`heal+${effect.heal}`)
      }
      if (effect.breakShield) {
        extraZhParts.push('破盾')
        extraOpsParts.push('break_shield')
      }
      result.logs.push({
        at: now,
        kind: 'boss',
        text: `${zhLabel} ${extraZhParts.join(' ')}`.trim(),
        opsText: `${opsLabel} ${extraOpsParts.join(' ')}`.trim()
      })
      if (chain.chainCount >= 2) {
        const pct = Math.round(chain.bonusRate * 100)
        result.logs.push({
          at: now,
          kind: 'boss',
          text: `必杀连锁 ${chain.chainCount} 人 +${pct}%（-${chain.bonusDamage}）`,
          opsText: `batch_flush x${chain.chainCount} +${pct}% (-${chain.bonusDamage})`
        })
      }
      return totalDamage
    }

    const hasOtherFull = (selfType: 'player' | 'disciple', self?: DiscipleRuntime): boolean => {
      if (selfType !== 'player' && combat.playerBurst >= BURST_MAX) return true
      for (const d of combat.disciples) {
        if (d === self) continue
        if (d.burst >= BURST_MAX) return true
      }
      return false
    }

    const releaseExpiredWaits = (): void => {
      if (combat.playerBurst >= BURST_MAX && combat.playerBurstWaitMs >= waitDoneMs) {
        eventFired = true
        applyBurstEffect('player')
      }
      for (const d of combat.disciples) {
        if (d.burst >= BURST_MAX && d.waitMs >= waitDoneMs) {
          eventFired = true
          applyBurstEffect('disciple', d)
        }
      }
    }

    const maybeReleaseFullBursts = (): void => {
      let safety = 0
      while (enemy.hp > 0 && safety < 6) {
        safety += 1
        let releasedOne = false
        const chainActive = combat.chainCount > 0 && combat.combatClockMs <= combat.chainExpireMs
        if (combat.playerBurst >= BURST_MAX) {
          if (
            !player.settings.waitForChain ||
            chainActive ||
            hasOtherFull('player') ||
            combat.playerBurstWaitMs >= waitDoneMs
          ) {
            eventFired = true
            applyBurstEffect('player')
            releasedOne = true
          } else if (combat.playerBurstWaitMs === 0) {
            combat.playerBurstWaitMs = 1
          }
        }
        if (!releasedOne) {
          for (const d of combat.disciples) {
            if (d.burst < BURST_MAX) continue
            if (
              !player.settings.waitForChain ||
              chainActive ||
              hasOtherFull('disciple', d) ||
              d.waitMs >= waitDoneMs
            ) {
              eventFired = true
              applyBurstEffect('disciple', d)
              releasedOne = true
              break
            } else if (d.waitMs === 0) {
              d.waitMs = 1
            }
          }
        }
        if (!releasedOne) break
      }
    }

    const triggerGuardianSummon = (): void => {
      if (!armory) return
      const guardian = resolveMainGuardian(armory)
      if (!guardian) return
      const values = guardian.values
      combat.guardianSummons += 1
      combat.guardianCharge = 0
      const def = GUARDIANS[guardian.id]
      if (def.summonKind === 'damage') {
        const dmg = Math.max(1, Math.floor(currentStats.maxHit * values.summonDamageMul))
        const applied = Math.min(dmg, enemy.hp)
        enemy.hp = Math.max(0, enemy.hp - applied)
        result.logs.push({
          at: now,
          kind: 'boss',
          text: `${def.name}召唤 -${applied}`,
          opsText: `${def.opsName}_summon -${applied}`
        })
      } else if (def.summonKind === 'shield') {
        const shield = Math.max(1, Math.floor(currentStats.maxHp * values.summonShieldFrac))
        combat.shieldHp += shield
        result.logs.push({
          at: now,
          kind: 'boss',
          text: `${def.name}召唤 护盾+${shield}`,
          opsText: `${def.opsName}_summon shield+${shield}`
        })
      } else if (def.summonKind === 'shield_break_heal') {
        if (enemy.hp > 0) enemy.shieldBonusDr = 0
        const heal = Math.max(1, Math.floor(currentStats.maxHp * values.summonHealFrac))
        combat.currentHp = Math.min(currentStats.maxHp, combat.currentHp + heal)
        result.logs.push({
          at: now,
          kind: 'boss',
          text: `${def.name}召唤 破盾 生命+${heal}`,
          opsText: `${def.opsName}_summon break_shield heal+${heal}`
        })
      }
    }

    const countGuardianHit = (): void => {
      if (!armory) return
      const guardian = resolveMainGuardian(armory)
      if (!guardian) return
      combat.guardianCharge += 1
      if (combat.guardianCharge >= guardian.def.summonEveryHits && enemy.hp > 0) {
        triggerGuardianSummon()
      }
    }

    // 3b. Burst wait expiry (3s hold) — can release and chain before attacks
    releaseExpiredWaits()
    if (eventFired) maybeReleaseFullBursts()

    // 3c. Player attack event
    if (combat.playerAttackMs >= effectivePlayerAttackIntervalMs && enemy.hp > 0) {
      eventFired = true
      combat.playerAttackMs -= effectivePlayerAttackIntervalMs
      const hitChance = calcHitChance(currentStats.accuracyRating, enemy.evasion)
      const shieldBreakMul = 1 - grid.shieldBreak
      const maxStrikes = grid.doubleStrikeChance > 0 ? 2 : 1
      for (let strike = 0; strike < maxStrikes && enemy.hp > 0; strike++) {
        if (strike > 0 && rng() >= grid.doubleStrikeChance) break
        if (rng() < hitChance) {
          let rawDmg = 1 + Math.floor(rng() * currentStats.maxHit)
          let isCrit = false
          if (grid.critChance > 0 && rng() < grid.critChance) {
            isCrit = true
            rawDmg = Math.max(1, Math.floor(rawDmg * 1.5))
          }
          const totalEnemyDr = Math.min(0.75, enemy.dr + enemy.shieldBonusDr * shieldBreakMul)
          const dmg = Math.max(1, Math.floor(rawDmg * (1 - totalEnemyDr)))
          enemy.hp = Math.max(0, enemy.hp - dmg)
          result.logs.push({
            at: now,
            kind: 'hit',
            text: isCrit ? `暴击 ${enemy.name} -${dmg}` : `击中 ${enemy.name} -${dmg}`,
            opsText: isCrit ? `crit ${enemy.opsName} -${dmg}` : `hit ${enemy.opsName} -${dmg}`
          })
          combat.playerBurst = applyBurstHit(combat.playerBurst)
          if (enemy.hp > 0) countGuardianHit()
        } else {
          result.logs.push({
            at: now,
            kind: 'miss',
            text: `攻击未命中 ${enemy.name}`,
            opsText: `miss ${enemy.opsName}`
          })
        }
      }
      if (enemy.hp > 0) maybeReleaseFullBursts()
    }

    // 3d. Disciple attack events (they never take damage)
    if (enemy.hp > 0) {
      for (const d of combat.disciples) {
        if (d.attackMs >= discipleInterval && enemy.hp > 0) {
          eventFired = true
          d.attackMs -= discipleInterval
          const name = opsNameOfDisciple(d)
          const hitChance = calcHitChance(currentStats.accuracyRating * 0.85, enemy.evasion)
          if (rng() < hitChance) {
            const frac = d.path === 'atk' ? DISCIPLE_DAMAGE_FRAC + 0.1 : DISCIPLE_DAMAGE_FRAC
            const rawDmg = Math.max(1, Math.floor(currentStats.maxHit * frac))
            const totalEnemyDr = Math.min(0.75, enemy.dr + enemy.shieldBonusDr)
            const dmg = Math.max(1, Math.floor(rawDmg * (1 - totalEnemyDr)))
            enemy.hp = Math.max(0, enemy.hp - dmg)
            result.logs.push({
              at: now,
              kind: 'hit',
              text: `队友 ${name.zh} 击中 ${enemy.name} -${dmg}`,
              opsText: `pod_hit ${name.ops} ${enemy.opsName} -${dmg}`
            })
            d.burst = applyBurstHit(d.burst)
          } else {
            result.logs.push({
              at: now,
              kind: 'miss',
              text: `队友 ${name.zh} 未命中 ${enemy.name}`,
              opsText: `pod_miss ${name.ops} ${enemy.opsName}`
            })
          }
        }
      }
      if (enemy.hp > 0) maybeReleaseFullBursts()
    }

    // 3e. Enemy defeated -> rewards, respawn / dungeon progression
    if (enemy.hp <= 0) {
      result.killed = true
      if (monsterDef) {
        if (!area.tribulation) registerCodexEntry(player, 'monsters', monsterDef.id)
        awardCombatXp(player, combat, monsterDef.xpReward, armory)
        const stones =
          monsterDef.stoneMin +
          Math.floor(rng() * (monsterDef.stoneMax - monsterDef.stoneMin + 1))
        player.spiritStones += stones
        const lootNotes: string[] = [`+${stones}金币`]
        const opsLootNotes: string[] = [`+${stones}g`]
        const autoSalvageNotes: BilingualNote[] = []
        for (const drop of monsterDef.drops) {
          const chance = Math.min(0.95, drop.chance * (1 + grid.lootBonus))
          if (rng() < chance) {
            const qty = drop.min + Math.floor(rng() * (drop.max - drop.min + 1))
            addItem(player.inventory, drop.itemId, qty)
            lootNotes.push(`${getItemDisplayName(drop.itemId, false)}×${qty}`)
            opsLootNotes.push(`${getItemDisplayName(drop.itemId, true)}x${qty}`)
          }
        }
        for (const gearDrop of monsterDef.gearDrops ?? []) {
          const chance = Math.min(1, gearDrop.chance * (1 + grid.lootBonus))
          if (rng() < chance) {
            const qty = gearDrop.min + Math.floor(rng() * (gearDrop.max - gearDrop.min + 1))
            for (let n = 0; n < qty; n++) {
              const quality = rollCombatQualityTier(
                monsterDef.level,
                Boolean(monsterDef.isBoss),
                area.tribulation ? combat.tribulationLayer : 0,
                rng
              )
              const dropNameZh = getGearDropDisplayName(gearDrop.itemId, quality, false)
              const dropNameOps = getGearDropDisplayName(gearDrop.itemId, quality, true)
              if (armory) {
                const added = addGearToArmory(
                  armory,
                  player,
                  { defId: gearDrop.itemId, quality, variantId: null },
                  now,
                  { applyAutoSalvage: true }
                )
                if (added.item) {
                  lootNotes.push(dropNameZh)
                  opsLootNotes.push(dropNameOps)
                } else {
                  autoSalvageNotes.push(...added.logs)
                }
              } else {
                addItem(player.inventory, makeItemVariant(gearDrop.itemId, quality), 1)
                lootNotes.push(dropNameZh)
                opsLootNotes.push(dropNameOps)
              }
            }
          }
        }
        result.logs.push({
          at: now,
          kind: 'loot',
          text: `击败 ${enemy.name}：${lootNotes.join(' ')}`,
          opsText: `cleared ${enemy.opsName}: ${opsLootNotes.join(' ')}`
        })
        for (const note of autoSalvageNotes) {
          result.logs.push({ at: now, kind: 'loot', text: note.text, opsText: note.opsText })
        }
      }

      if (combat.isDungeon) {
        if (combat.waveIndex + 1 >= combat.totalWaves) {
          result.dungeonCleared = true
          player.dungeonClears += 1
          let crystals = area.clearCrystals ?? 3
          let bonusStones = 0
          if (area.tribulation) {
            const rewards = getTribulationRewards(combat.tribulationLayer)
            crystals = rewards.crystals
            bonusStones = rewards.stones
            player.tribulationBestLayer = Math.max(
              player.tribulationBestLayer ?? 0,
              combat.tribulationLayer
            )
            player.tribulationLayer = Math.max(
              player.tribulationLayer ?? 1,
              combat.tribulationLayer + 1
            )
          }
          player.sourceCrystals += crystals
          if (bonusStones > 0) player.spiritStones += bonusStones
          combat.pendingChests.push({
            id: `dng_${now}_${Math.floor(rng() * 10000)}`,
            kind: 'dungeon',
            createdAt: now,
            source: area.name
          })
          if (armory) {
            const newly = syncGuardianUnlocks(armory, player)
            for (const id of newly) {
              const gdef = getGuardianDef(id)
              result.logs.push({
                at: now,
                kind: 'loot',
                text: `守护兽自动解锁：${gdef?.name ?? id}`,
                opsText: `sidecar auto-unlocked: ${gdef?.opsName ?? id}`
              })
            }
          }
          result.logs.push({
            at: now,
            kind: 'boss',
            text: area.tribulation
              ? `通关 大秘境 第${combat.tribulationLayer}层！星尘+${crystals} 金币+${bonusStones} 宝箱×1`
              : `通关 ${area.name}！获地牢宝箱×1 星尘+${crystals}`,
            opsText: area.tribulation
              ? `suite_chaos layer ${combat.tribulationLayer} pass! tok+${crystals} g+${bonusStones} artifact+1`
              : `suite ${area.opsName} pass! artifact+1 tok+${crystals}`
          })
          combat.waveIndex = 0
          combat.enemy = null
          combat.respawnMs = RESPAWN_MS
          combat.waveElapsedMs = 0
          combat.playerAttackMs = 0
          combat.playerChillMs = 0
          combat.bossBurnMs = 0
          combat.bossBurnDps = 0
          combat.chainCount = 0
          combat.chainDamageSum = 0
        } else {
          combat.waveIndex += 1
          combat.enemy = null
          combat.respawnMs = RESPAWN_MS
          combat.waveElapsedMs = 0
          combat.playerAttackMs = 0
          combat.playerChillMs = 0
          combat.bossBurnMs = 0
          combat.bossBurnDps = 0
        }
      } else {
        combat.enemy = null
        combat.respawnMs = RESPAWN_MS
        combat.waveElapsedMs = 0
        combat.playerAttackMs = 0
        combat.playerChillMs = 0
        combat.bossBurnMs = 0
        combat.bossBurnDps = 0
      }
      continue
    }

    // 3f. Enemy attack event
    if (enemy.hp > 0 && enemy.attackMs >= enemy.attackIntervalMs && combat.currentHp > 0) {
      eventFired = true
      enemy.attackMs -= enemy.attackIntervalMs
      let dmgMult = 1
      let actionLabel = ''
      let opsActionLabel = ''
      let heavyHit = false
      let bossStepIdx = -1

      if (monsterDef?.isBoss) {
        const stepIdx = enemy.step % 3
        bossStepIdx = stepIdx
        const mechanic = monsterDef.bossMechanic ?? 'shield_heavy'
        const shieldBase =
          mechanic === 'flame_burst'
            ? 0.22
            : mechanic === 'frost_prison'
              ? 0.35
              : mechanic === 'star_shield'
                ? 0.42
                : 0.52
        const heavyBase =
          mechanic === 'flame_burst'
            ? 1.9
            : mechanic === 'frost_prison'
              ? 1.8
              : mechanic === 'star_shield'
                ? 2.0
                : 1.75
        if (stepIdx === 1) {
          enemy.shieldBonusDr = thickShield
            ? Math.min(0.6, Math.round(shieldBase * 1.6 * 100) / 100)
            : shieldBase
          dmgMult = 0.5
          actionLabel =
            mechanic === 'flame_burst'
              ? '火焰护盾'
              : mechanic === 'frost_prison'
                ? '冰霜护盾'
                : mechanic === 'star_shield'
                  ? '星辉护盾'
                  : '暗影护盾'
          opsActionLabel = 'shield_up'
          result.logs.push({
            at: now,
            kind: 'boss',
            text: `${enemy.name} 施展${actionLabel}（下回合重击）`,
            opsText: `${enemy.opsName} shield_up (next: burst_hit)`
          })
        } else if (stepIdx === 2) {
          enemy.shieldBonusDr = 0
          dmgMult = heavyBase
          if (mechanic === 'star_shield' && currentStats.dr < 0.35) {
            // Judgment slam punishes low-DR glass cannons; high DR% is the counter.
            dmgMult *= 1.25
          }
          heavyHit = true
          actionLabel =
            mechanic === 'flame_burst'
              ? '烈焰喷发'
              : mechanic === 'frost_prison'
                ? '冰霜禁锢'
                : mechanic === 'star_shield'
                  ? '星陨重击'
                  : '裂地重击'
          opsActionLabel = 'burst_hit'
        } else {
          enemy.shieldBonusDr = thickShield ? 0.1 : 0
        }
        enemy.step = (stepIdx + 1) % 3
      }

      const enemyElemMul = getElementMultiplier(
        monsterDef?.element ?? null,
        currentStats.playerElement
      )
      const enemyClassMul = getCombatClassMultiplier(
        monsterDef?.combatClass ?? null,
        currentStats.playerCombatClass
      )
      const enemyHitMul = getCombatClassHitMultiplier(
        monsterDef?.combatClass ?? null,
        currentStats.playerCombatClass
      )
      const hitChance = calcHitChance(enemy.accuracy * enemyHitMul, currentStats.evasionRating)
      if (rng() < hitChance) {
        const hitMax = Math.max(
          1,
          Math.floor(enemy.maxHit * dmgMult * enemyElemMul * enemyClassMul)
        )
        const rawDmg = heavyHit ? hitMax : 1 + Math.floor(rng() * hitMax)
        const mitigated = Math.max(1, Math.floor(rawDmg * (1 - currentStats.dr)))
        let hpLoss = mitigated
        if (combat.shieldHp > 0) {
          const absorbed = Math.min(combat.shieldHp, hpLoss)
          combat.shieldHp -= absorbed
          hpLoss -= absorbed
          if (absorbed > 0) {
            result.logs.push({
              at: now,
              kind: 'system',
              text: `护盾吸收 ${absorbed}`,
              opsText: `shield_absorb ${absorbed}`
            })
          }
        }
        combat.currentHp = Math.max(0, combat.currentHp - hpLoss)

        if (!noPotion && player.activePotion && player.activePotion.charges > 0) {
          const potDef = getItemDef(player.activePotion.itemId)
          if (potDef?.potionKind === 'turtle_guard') {
            player.activePotion.charges -= 1
            if (player.activePotion.charges <= 0) {
              player.activePotion = null
            }
          }
        }

        result.logs.push({
          at: now,
          kind: actionLabel === '裂地重击' || heavyHit ? 'boss' : 'hit',
          text: `${enemy.name}${actionLabel ? `·${actionLabel}` : ''} -${mitigated}`,
          opsText: `${enemy.opsName}${opsActionLabel ? `:${opsActionLabel}` : ''} -${mitigated}`
        })

        if (bossStepIdx === 2) {
          if (monsterDef?.bossMechanic === 'flame_burst') {
            combat.bossBurnMs = 6000
            combat.bossBurnDps = Math.max(
              1,
              Math.floor(enemy.maxHit * 0.12 * enemyElemMul * enemyClassMul)
            )
          } else if (monsterDef?.bossMechanic === 'frost_prison') {
            combat.playerChillMs = 6000
          }
        }

        const healed = tryAutoEat(player, combat, currentStats.maxHp, !noPotion)
        if (healed > 0) {
          result.logs.push({
            at: now,
            kind: 'eat',
            text: `自动进食 +${healed} 生命`,
            opsText: `auto_heal +${healed} hp`
          })
        }
      } else {
        result.logs.push({
          at: now,
          kind: 'miss',
          text: `闪避了 ${enemy.name}`,
          opsText: `evaded ${enemy.opsName}`
        })
      }

      if (combat.currentHp <= 0 && handleDefeat()) {
        break
      }
    }

    if (step === 0 && !eventFired) break
  }

  return result
}
