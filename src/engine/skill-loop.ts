import { AUX_VARIANTS } from '../content/grid'
import { ITEMS, makeItemVariant, rollQualityTier } from '../content/items'
import { ALL_RECIPES, getMasteryPoolCap } from '../content/skills'
import type { ActiveSkillId, ArmoryState, PlayerState, RockState, SkillId } from '../protocol'
import { addGearToArmory } from './armory'
import { immortalBoneXpBonus } from './ascension'
import { evaluateGrid } from './grid'
import { getEffectiveSkillSpeedMul, getMasteryBonuses } from './modifiers'
import { levelFromXp } from './xp'

export type SkillEventNote = {
  text: string
  opsText: string
}

export type SkillTickResult = {
  completions: number
  stopped: boolean
  reason?: 'out_of_inputs' | 'level_req' | 'missing_recipe'
  events: SkillEventNote[]
}

export function addItem(inventory: Record<string, number>, itemId: string, qty: number): void {
  if (qty <= 0) return
  inventory[itemId] = (inventory[itemId] ?? 0) + qty
}

export function removeItem(inventory: Record<string, number>, itemId: string, qty: number): void {
  if (qty <= 0) return
  const next = (inventory[itemId] ?? 0) - qty
  if (next <= 0) {
    delete inventory[itemId]
  } else {
    inventory[itemId] = next
  }
}

export function hasInputs(inventory: Record<string, number>, inputs: Record<string, number>): boolean {
  for (const [id, need] of Object.entries(inputs)) {
    if ((inventory[id] ?? 0) < need) return false
  }
  return true
}

export function maxCraftableCount(inventory: Record<string, number>, inputs: Record<string, number>): number {
  const entries = Object.entries(inputs)
  if (entries.length === 0) return Infinity
  let maxRuns = Infinity
  for (const [id, need] of entries) {
    if (need <= 0) continue
    maxRuns = Math.min(maxRuns, Math.floor((inventory[id] ?? 0) / need))
  }
  return maxRuns
}

export function getOrInitRockState(player: PlayerState, recipeId: string): RockState {
  const bonuses = getMasteryBonuses(player, 'mining', recipeId)
  const desiredMaxHp = 5 + bonuses.masteryLevel + bonuses.rockBonusHp
  const existing = player.rocks[recipeId]
  if (!existing) {
    const created: RockState = { hp: desiredMaxHp, maxHp: desiredMaxHp, respawnMs: 0 }
    player.rocks[recipeId] = created
    return created
  }
  if (existing.maxHp !== desiredMaxHp) {
    const delta = desiredMaxHp - existing.maxHp
    existing.maxHp = desiredMaxHp
    if (existing.respawnMs <= 0) {
      existing.hp = Math.min(desiredMaxHp, Math.max(1, existing.hp + delta))
    }
  }
  return existing
}

export function grantMasteryXp(
  player: PlayerState,
  skill: SkillId,
  recipeId: string,
  durationMs: number
): number {
  const bonuses = getMasteryBonuses(player, skill, recipeId)
  const currentMasteryXp = player.mastery[recipeId] ?? 0
  const mLevel = levelFromXp(currentMasteryXp)

  // Smooth growth inspired by Melvor: scales with duration & mastery level, minimum 1 XP
  const base = Math.max(1, Math.round((durationMs / 1000) * (1.2 + mLevel * 0.14)))
  const gained = Math.max(1, Math.round(base * (1 + bonuses.poolMasteryXpBonus)))
  player.mastery[recipeId] = currentMasteryXp + gained

  // Inject 25% (50% at Lv99) into skill mastery pool
  const poolShare = mLevel >= 99 ? 0.5 : 0.25
  const poolCap = getMasteryPoolCap(skill)
  const poolAdd = Math.max(1, Math.round(gained * poolShare))
  player.skills[skill].poolXp = Math.min(poolCap, (player.skills[skill].poolXp ?? 0) + poolAdd)
  return gained
}

export function getEffectiveSkillDurationMs(
  player: PlayerState,
  skill: ActiveSkillId,
  baseDurationMs: number,
  auraSpeedBonus: number,
  gridHaste: number = 0,
  armory?: ArmoryState
): number {
  const speedMul = getEffectiveSkillSpeedMul(player, skill, auraSpeedBonus, gridHaste, armory)
  return Math.max(400, Math.round(baseDurationMs / speedMul))
}

export function tickSkillLoop(
  player: PlayerState,
  dtMs: number,
  auraSpeedBonus: number,
  rng: () => number = Math.random,
  armory?: ArmoryState
): SkillTickResult {
  const result: SkillTickResult = { completions: 0, stopped: false, events: [] }
  if (player.action.kind !== 'skill' || dtMs <= 0) return result

  const { skill, recipeId } = player.action
  const gridHaste = armory ? evaluateGrid(armory).gridHaste : 0
  const recipe = ALL_RECIPES[recipeId]
  if (!recipe || recipe.skill !== skill) {
    player.action = { kind: 'idle' }
    return { ...result, stopped: true, reason: 'missing_recipe' }
  }

  // Always tick respawning non-active rocks even if switching veins
  for (const [id, rock] of Object.entries(player.rocks)) {
    if (skill === 'mining' && id === recipeId) continue
    if (rock.respawnMs > 0) {
      rock.respawnMs = Math.max(0, rock.respawnMs - dtMs)
      if (rock.respawnMs === 0) {
        rock.hp = rock.maxHp
      }
    }
  }

  const skillLevel = levelFromXp(player.skills[skill].xp)
  if (skillLevel < recipe.levelReq) {
    player.action = { kind: 'idle' }
    return { ...result, stopped: true, reason: 'level_req' }
  }

  if (skill === 'mining') {
    const rock = getOrInitRockState(player, recipeId)
    let remainingMs = dtMs
    const effectiveDuration = getEffectiveSkillDurationMs(
      player,
      skill,
      recipe.durationMs,
      auraSpeedBonus,
      gridHaste,
      armory
    )

    while (remainingMs > 0 && player.action.kind === 'skill') {
      if (rock.respawnMs > 0) {
        const step = Math.min(remainingMs, rock.respawnMs)
        rock.respawnMs = Math.max(0, rock.respawnMs - step)
        remainingMs -= step
        if (rock.respawnMs === 0) {
          rock.hp = rock.maxHp
        }
        continue
      }

      const timeToFinish = Math.max(0, effectiveDuration - player.action.progressMs)
      if (remainingMs < timeToFinish) {
        player.action.progressMs += remainingMs
        remainingMs = 0
        break
      }

      remainingMs -= timeToFinish
      player.action.progressMs = 0

      const bonuses = getMasteryBonuses(player, skill, recipeId, armory)
      let outQty = recipe.outputQty
      if (rng() < bonuses.doubleChance) {
        outQty *= 2
      }
      if (bonuses.miningExtraOre > 0) {
        outQty += bonuses.miningExtraOre
      }
      addItem(player.inventory, recipe.outputItemId, outQty)

      const gemChance = (recipe.gemChance ?? 0) + bonuses.gemChanceBonus
      if (rng() < gemChance) {
        addItem(player.inventory, 'spirit_gem', 1)
      }
      if (recipe.seedDropPool && recipe.seedDropPool.length > 0 && rng() < (recipe.seedDropChance ?? 0)) {
        const idx = Math.floor(rng() * recipe.seedDropPool.length)
        addItem(player.inventory, recipe.seedDropPool[idx], 1)
      }

      rock.hp = Math.max(0, rock.hp - 1)
      if (rock.hp === 0) {
        rock.respawnMs = recipe.respawnMs ?? 3000
      }

      player.skills[skill].xp += Math.max(
        1,
        Math.round(recipe.xp * (1 + immortalBoneXpBonus(player.ascensionCount ?? 0)))
      )
      grantMasteryXp(player, skill, recipeId, recipe.durationMs)
      result.completions += 1
    }

    return result
  }

  if (skill === 'woodcutting' || skill === 'fishing') {
    let remainingMs = dtMs
    const effectiveDuration = getEffectiveSkillDurationMs(
      player,
      skill,
      recipe.durationMs,
      auraSpeedBonus,
      gridHaste,
      armory
    )

    while (remainingMs > 0 && player.action.kind === 'skill') {
      const timeToFinish = Math.max(0, effectiveDuration - player.action.progressMs)
      if (remainingMs < timeToFinish) {
        player.action.progressMs += remainingMs
        remainingMs = 0
        break
      }

      remainingMs -= timeToFinish
      player.action.progressMs = 0
      const bonuses = getMasteryBonuses(player, skill, recipeId, armory)

      let outQty = recipe.outputQty
      if (rng() < bonuses.doubleChance) {
        outQty *= 2
      }
      if (bonuses.gatheringExtra > 0) {
        outQty += bonuses.gatheringExtra
      }
      addItem(player.inventory, recipe.outputItemId, outQty)

      if (skill === 'woodcutting' && recipe.seedDropPool && recipe.seedDropPool.length > 0) {
        const dropChance = Math.min(
          0.95,
          (recipe.seedDropChance ?? 0) + bonuses.seedDropBonus
        )
        if (rng() < dropChance) {
          const idx = Math.floor(rng() * recipe.seedDropPool.length)
          addItem(player.inventory, recipe.seedDropPool[idx], 1)
        }
      }

      if (skill === 'fishing') {
        const gemChance = (recipe.gemChance ?? 0) + bonuses.gemChanceBonus
        if (rng() < gemChance) {
          addItem(player.inventory, 'spirit_gem', 1)
        }
      }

      player.skills[skill].xp += Math.max(
        1,
        Math.round(recipe.xp * (1 + immortalBoneXpBonus(player.ascensionCount ?? 0)))
      )
      grantMasteryXp(player, skill, recipeId, recipe.durationMs)
      result.completions += 1
    }

    return result
  }

  // Crafting (smithing / alchemy)
  const baseOut = ITEMS[recipe.outputItemId]
  const isGearOutput = baseOut?.category === 'gear'
  const activeAux =
    isGearOutput && player.action.auxItemId && AUX_VARIANTS[player.action.auxItemId]
      ? player.action.auxItemId
      : null

  const auxMissing = Boolean(activeAux) && (player.inventory[activeAux!] ?? 0) < 1
  if (!hasInputs(player.inventory, recipe.inputs) || auxMissing) {
    player.action = { kind: 'idle' }
    if (auxMissing) {
      result.events.push({
        text: `辅材不足，已停止 ${recipe.name}`,
        opsText: `out of aux material, stopped ${recipe.opsName}`
      })
    } else {
      result.events.push({
        text: `原料不足，已停止 ${recipe.name}`,
        opsText: `out of inputs, stopped ${recipe.opsName}`
      })
    }
    return { ...result, stopped: true, reason: 'out_of_inputs' }
  }

  const effectiveDuration = getEffectiveSkillDurationMs(
    player,
    skill,
    recipe.durationMs,
    auraSpeedBonus,
    gridHaste,
    armory
  )
  player.action.progressMs += dtMs

  while (player.action.kind === 'skill' && player.action.progressMs >= effectiveDuration) {
    const auxOut = Boolean(activeAux) && (player.inventory[activeAux!] ?? 0) < 1
    if (!hasInputs(player.inventory, recipe.inputs) || auxOut) {
      player.action = { kind: 'idle' }
      result.stopped = true
      result.reason = 'out_of_inputs'
      if (auxOut) {
        result.events.push({
          text: `辅材耗尽，已停止 ${recipe.name}`,
          opsText: `aux depleted, stopped ${recipe.opsName}`
        })
      } else {
        result.events.push({
          text: `原料耗尽，已停止 ${recipe.name}`,
          opsText: `inputs depleted, stopped ${recipe.opsName}`
        })
      }
      break
    }

    player.action.progressMs -= effectiveDuration
    const bonuses = getMasteryBonuses(player, skill, recipeId, armory)

    // Consume inputs unless preserved
    const preserved = rng() < bonuses.preserveChance
    if (!preserved) {
      for (const [id, need] of Object.entries(recipe.inputs)) {
        removeItem(player.inventory, id, need)
      }
    }
    if (activeAux) {
      removeItem(player.inventory, activeAux, 1)
    }

    // Determine output quantity
    let outQty = recipe.outputQty
    if (rng() < bonuses.doubleChance) {
      outQty *= 2
    }

    // Four-tier quality roll for gear, food, and potion outputs
    if (baseOut && (baseOut.category === 'gear' || baseOut.category === 'food' || baseOut.category === 'potion')) {
      if (baseOut.category === 'gear' && armory) {
        for (let i = 0; i < outQty; i++) {
          const tier = rollQualityTier(bonuses.masteryLevel, rng)
          const added = addGearToArmory(armory, player, {
            defId: baseOut.id,
            quality: tier,
            variantId: activeAux
          })
          for (const note of added.logs) {
            result.events.push({ text: note.text, opsText: note.opsText })
          }
        }
      } else {
        for (let i = 0; i < outQty; i++) {
          const tier = rollQualityTier(bonuses.masteryLevel, rng)
          addItem(player.inventory, makeItemVariant(recipe.outputItemId, tier), 1)
        }
      }
    } else {
      addItem(player.inventory, recipe.outputItemId, outQty)
    }

    // Award XP & mastery XP
    player.skills[skill].xp += Math.max(
      1,
      Math.round(recipe.xp * (1 + immortalBoneXpBonus(player.ascensionCount ?? 0)))
    )
    grantMasteryXp(player, skill, recipeId, recipe.durationMs)
    result.completions += 1
  }

  return result
}
