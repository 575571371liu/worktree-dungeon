import { AREA_BY_ID } from '../content/combat'
import { CROP_BY_ID, FARM_GOLEM_COST } from '../content/crops'
import { AUX_VARIANTS } from '../content/grid'
import {
  CHEST_TIER_META,
  ITEMS,
  getItemDef,
  getItemDisplayName,
  getSalvageOutput
} from '../content/items'
import { ALL_RECIPES } from '../content/skills'
import { getTechniqueSlotCount, TECHNIQUE_BY_ID } from '../content/techniques'
import type {
  ArmoryState,
  CombatLogEntry,
  CombatState,
  GameAction,
  HistoryState,
  PlayerState
} from '../protocol'
import {
  autoBuildGrid,
  equipBestGear,
  equipSlotGear,
  equipArmoryItem,
  findTemperFodder,
  getCoreWeaponItemKey,
  reforgeGearVariant,
  salvageArmoryGear,
  setCoreWeapon,
  setGridSlot,
  switchPreset,
  temperGear,
  temperGearWithMaterials,
  upgradeGearSkill,
  upgradeGearQuality,
  type ArmoryOpResult
} from './armory'
import { ascendPlayer } from './ascension'
import { eatFood, enterCombatArea, openChest, tickCombat } from './combat'
import { createEmptyCodex, registerCodexEntry } from './codex'
import {
  setMainGuardian,
  unlockGuardian,
  upgradeGuardian,
  type GuardianOpResult
} from './guardians'
import {
  advanceFarmGrowth,
  createInitialFarm,
  harvestAllPlots,
  plantPlot,
  RAIN_GROWTH_AMOUNT,
  replantAllPlots,
  tickFarmNatural
} from './farm'
import { computeStats, getCombatLevel, getPassiveBonuses } from './modifiers'
import { recruitKin, setKinRole, type KinOpResult } from './kin'
import { spendMasteryPoolXp } from './mastery'
import { advanceNurture, setNurtureElement } from './nurture'
import { DEFAULT_RNG_SEED } from './rng'
import { addItem, removeItem, tickSkillLoop } from './skill-loop'
import { RAIN_INTERVAL_MS } from './work-aura'
import { XP_TABLE } from './xp'

export const SCHEMA_VERSION = 1

export function createInitialPlayerState(now: number): PlayerState {
  return {
    schemaVersion: SCHEMA_VERSION,
    sleeping: false,
    settings: {
      opsDisguise: false,
      autoEatThreshold: 0.4,
      autoEatTarget: 0.6,
      uiMode: 'work',
      waitForChain: false,
      autoSalvageTier: 'off'
    },
    skills: {
      mining: { xp: 0, poolXp: 0 },
      smithing: { xp: 0, poolXp: 0 },
      alchemy: { xp: 0, poolXp: 0 },
      farming: { xp: 0, poolXp: 0 },
      woodcutting: { xp: 0, poolXp: 0 },
      fishing: { xp: 0, poolXp: 0 }
    },
    combatSkills: {
      attack: { xp: 0 },
      strength: { xp: 0 },
      defense: { xp: 0 },
      hitpoints: { xp: XP_TABLE[10] } // Start at Lv10 Hitpoints = 100 MaxHP
    },
    mastery: {},
    inventory: {
      seed_crimson_berry: 4,
      seed_gold_rice: 2,
      spirit_fruit_cake: 8
    },
    equipment: {
      weapon: null,
      armor: null,
      shield: null,
      accessory: null,
      helmet: null,
      boots: null
    },
    foodSlot: 'spirit_fruit_cake',
    activePotion: null,
    spiritStones: 50,
    sourceCrystals: 0,
    farm: createInitialFarm(),
    farmGolemUnlocked: false,
    farmGolemEnabled: false,
    rocks: {},
    action: { kind: 'idle' },
    focusBar: 0,
    lastToolAt: 0,
    totalWorkChests: 0,
    dungeonClears: 0,
    tribulationBestLayer: 0,
    tribulationLayer: 1,
    ascensionCount: 0,
    ascensionPath: null,
    daoHeart: 0,
    spiritPower: 0,
    codex: createEmptyCodex(),
    techniques: [],
    lastOfflineReport: null,
    lastSavedAt: now
  }
}

export function createInitialCombatState(): CombatState {
  return {
    schemaVersion: SCHEMA_VERSION,
    areaId: null,
    isDungeon: false,
    waveIndex: 0,
    totalWaves: 1,
    style: 'attack',
    playerAttackMs: 0,
    respawnMs: 0,
    waveElapsedMs: 0,
    enemy: null,
    currentHp: 100,
    pendingChests: [],
    rngSeed: DEFAULT_RNG_SEED,
    defeatCount: 0,
    timeoutCount: 0,
    combatClockMs: 0,
    playerBurst: 0,
    playerBurstWaitMs: 0,
    disciples: [],
    chainCount: 0,
    chainExpireMs: 0,
    chainDamageSum: 0,
    guardianCharge: 0,
    guardianSummons: 0,
    shieldHp: 0,
    playerChillMs: 0,
    bossBurnMs: 0,
    bossBurnDps: 0,
    tribulationLayer: 1,
    tribulationAffixes: []
  }
}

export function createInitialHistoryState(): HistoryState {
  return {
    schemaVersion: SCHEMA_VERSION,
    records: []
  }
}

export type GameResult = {
  ok: boolean
  message?: string
  immediateSave: boolean
  logs: Omit<CombatLogEntry, 'id'>[]
}

export function applyGameAction(
  player: PlayerState,
  combat: CombatState,
  action: GameAction,
  auraSpeedBonus: number,
  now: number,
  rng: () => number = Math.random,
  armory?: ArmoryState
): GameResult {
  const res: GameResult = { ok: true, immediateSave: true, logs: [] }
  const ops = player.settings.opsDisguise
  const msg = (zh: string, en: string) => (ops ? en : zh)
  const armoryFail = (zh: string, en: string): GameResult => ({
    ok: false,
    message: msg(zh, en),
    immediateSave: false,
    logs: []
  })
  const finishArmoryOp = (result: ArmoryOpResult): GameResult => {
    for (const note of result.logs) {
      res.logs.push({ at: now, kind: 'loot', text: note.text, opsText: note.opsText })
    }
    return {
      ...res,
      ok: result.ok,
      immediateSave: result.ok,
      message: ops ? result.opsMessage : result.zhMessage
    }
  }
  const finishGuardianOp = (result: GuardianOpResult): GameResult => finishArmoryOp(result)
  const finishKinOp = (result: KinOpResult): GameResult => finishArmoryOp(result)

  switch (action.type) {
    case 'action.startSkill': {
      const recipe = ALL_RECIPES[action.recipeId]
      if (!recipe || recipe.skill !== action.skill) {
        return { ok: false, message: msg('配方不存在', 'recipe not found'), immediateSave: false, logs: [] }
      }
      const outDef = ITEMS[recipe.outputItemId]
      const isGearOutput = outDef?.category === 'gear'
      let auxItemId: string | null = null
      if (isGearOutput && action.auxItemId) {
        if (!AUX_VARIANTS[action.auxItemId]) {
          return armoryFail('无效辅材', 'invalid aux material')
        }
        if ((player.inventory[action.auxItemId] ?? 0) < 1) {
          return armoryFail('辅材不足', 'aux material insufficient')
        }
        auxItemId = action.auxItemId
      }
      combat.areaId = null
      combat.enemy = null
      combat.respawnMs = 0
      combat.waveElapsedMs = 0
      player.action = {
        kind: 'skill',
        skill: action.skill,
        recipeId: action.recipeId,
        progressMs: 0,
        auxItemId
      }
      return res
    }
    case 'action.stop': {
      player.action = { kind: 'idle' }
      combat.areaId = null
      combat.enemy = null
      combat.respawnMs = 0
      combat.waveElapsedMs = 0
      return res
    }
    case 'action.startCombat': {
      const areaCheck = AREA_BY_ID[action.areaId]
      if (areaCheck?.tribulation && (player.dungeonClears ?? 0) < 1) {
        return {
          ok: false,
          message: msg('需先通关血色地牢 1 次解锁大秘境', 'clear suite_abyss once to unlock suite_chaos'),
          immediateSave: false,
          logs: []
        }
      }
      const ok = enterCombatArea(player, combat, action.areaId, action.isDungeon, rng, armory)
      if (!ok) return { ok: false, message: msg('战斗区域不存在', 'suite not found'), immediateSave: false, logs: [] }
      const area = AREA_BY_ID[action.areaId]
      const stats = computeStats(player, combat.style, auraSpeedBonus, armory)
      if (combat.currentHp <= 0 || combat.currentHp > stats.maxHp) {
        combat.currentHp = stats.maxHp
      }
      res.logs.push({
        at: now,
        kind: 'system',
        text: area?.tribulation
          ? `进入 ${area.name} 第${player.tribulationLayer}层`
          : `进入 ${area?.name ?? action.areaId}`,
        opsText: area?.tribulation
          ? `entered ${area.opsName} layer ${player.tribulationLayer}`
          : `entered ${area?.opsName ?? action.areaId}`
      })
      return res
    }
    case 'combat.setStyle': {
      combat.style = action.style
      return res
    }
    case 'combat.eatManual': {
      const stats = computeStats(player, combat.style, auraSpeedBonus, armory)
      if (combat.currentHp >= stats.maxHp) {
        return {
          ok: false,
          message: msg('生命已满，无需进食', 'hp already full'),
          immediateSave: false,
          logs: []
        }
      }
      const healed = eatFood(player, combat, stats.maxHp, 1.0)
      if (healed <= 0) return { ok: false, message: msg('没有可用食物', 'no rations available'), immediateSave: false, logs: [] }
      res.logs.push({
        at: now,
        kind: 'eat',
        text: `手动进食 +${healed} 生命 (100%)`,
        opsText: `manual heal +${healed} hp (100%)`
      })
      return res
    }
    case 'combat.setFood': {
      if (action.itemId === null) {
        player.foodSlot = null
        return res
      }
      const def = getItemDef(action.itemId)
      if (!def || def.category !== 'food') {
        return { ok: false, message: msg('无效食物', 'invalid ration'), immediateSave: false, logs: [] }
      }
      player.foodSlot = action.itemId
      return res
    }
    case 'combat.usePotion': {
      const def = getItemDef(action.itemId)
      if (!def || def.category !== 'potion' || (player.inventory[action.itemId] ?? 0) < 1) {
        return { ok: false, message: msg('药水不足', 'insufficient buffers'), immediateSave: false, logs: [] }
      }
      removeItem(player.inventory, action.itemId, 1)
      player.activePotion = { itemId: action.itemId, charges: def.potionCharges ?? 10 }
      res.logs.push({
        at: now,
        kind: 'system',
        text: `已激活 ${getItemDisplayName(action.itemId, false)}`,
        opsText: `activated ${getItemDisplayName(action.itemId, true)}`
      })
      return res
    }
    case 'combat.clearPotion': {
      player.activePotion = null
      return res
    }
    case 'equip.wear': {
      const def = getItemDef(action.itemId)
      if (!def || def.category !== 'gear' || !def.slot) {
        return { ok: false, message: msg('无法穿戴该物品', 'item not equippable'), immediateSave: false, logs: [] }
      }
      if ((player.inventory[action.itemId] ?? 0) < 1) {
        return { ok: false, message: msg('背包中无此武器', 'item not in inventory'), immediateSave: false, logs: [] }
      }
      const prev = player.equipment[def.slot]
      removeItem(player.inventory, action.itemId, 1)
      if (prev) {
        addItem(player.inventory, prev, 1)
      }
      player.equipment[def.slot] = action.itemId
      registerCodexEntry(player, 'gear', def.baseId)
      return res
    }
    case 'equip.remove': {
      const prev = player.equipment[action.slot]
      if (!prev) return { ok: false, message: msg('槽位为空', 'slot empty'), immediateSave: false, logs: [] }
      player.equipment[action.slot] = null
      if (action.slot === 'weapon' && armory) {
        const cleared = setCoreWeapon(armory, null)
        if (!cleared.ok) return armoryFail(cleared.zhMessage, cleared.opsMessage)
      } else if (armory) {
        const def = getItemDef(prev)
        const stillInArmory =
          def && armory.items.some((it) => it.defId === def.baseId && it.quality === def.quality)
        if (!stillInArmory) addItem(player.inventory, prev, 1)
      } else {
        addItem(player.inventory, prev, 1)
      }
      return res
    }
    case 'item.salvage': {
      const qty = Math.max(1, Math.floor(action.qty ?? 1))
      const have = player.inventory[action.itemId] ?? 0
      const salvage = getSalvageOutput(action.itemId)
      if (!salvage || have < qty) {
        return { ok: false, message: msg('无法分解或数量不足', 'cannot salvage item'), immediateSave: false, logs: [] }
      }
      removeItem(player.inventory, action.itemId, qty)
      const matParts: string[] = []
      const opsMatParts: string[] = []
      for (const [matId, matQty] of Object.entries(salvage.materials)) {
        const total = matQty * qty
        addItem(player.inventory, matId, total)
        matParts.push(`${getItemDisplayName(matId, false)}×${total}`)
        opsMatParts.push(`${getItemDisplayName(matId, true)}x${total}`)
      }
      const totalCrystals = salvage.crystals * qty
      player.sourceCrystals += totalCrystals
      const totalRunes = (salvage.runeStones ?? 0) * qty
      if (totalRunes > 0) addItem(player.inventory, 'rune_stone', totalRunes)
      const zhMsg = `分解 ${getItemDisplayName(action.itemId, false)}×${qty}：${matParts.join(' ')} 星尘+${totalCrystals} 符文石×${totalRunes}`
      const opsMsg = `salvaged ${getItemDisplayName(action.itemId, true)}x${qty}: ${opsMatParts.join(' ')} tok+${totalCrystals} stage_token x${totalRunes}`
      res.logs.push({ at: now, kind: 'loot', text: zhMsg, opsText: opsMsg })
      return { ...res, message: msg(zhMsg, opsMsg) }
    }
    case 'shop.sellItem': {
      const qty = Math.max(0, Math.floor(action.qty))
      const def = getItemDef(action.itemId)
      const have = player.inventory[action.itemId] ?? 0
      if (!def || qty <= 0 || have < qty) {
        return { ok: false, message: msg('数量不足或不可出售', 'cannot sell item'), immediateSave: false, logs: [] }
      }
      removeItem(player.inventory, action.itemId, qty)
      const earned = def.sellPrice * qty
      player.spiritStones += earned
      return {
        ...res,
        message: msg(
          `售出 ${getItemDisplayName(action.itemId, false)}×${qty} +${earned}金币`,
          `sold ${getItemDisplayName(action.itemId, true)}x${qty} +${earned}g`
        )
      }
    }
    case 'shop.buySeed': {
      const crop = CROP_BY_ID[action.cropId]
      const qty = Math.max(0, Math.floor(action.qty))
      if (!crop || qty <= 0) return { ok: false, message: msg('无效种子', 'invalid seed'), immediateSave: false, logs: [] }
      const cost = crop.seedPrice * qty
      if (player.spiritStones < cost) {
        return { ok: false, message: msg('金币不足', 'insufficient credits'), immediateSave: false, logs: [] }
      }
      player.spiritStones -= cost
      addItem(player.inventory, crop.seedItemId, qty)
      return res
    }
    case 'farm.plant': {
      const ok = plantPlot(player, action.plotIndex, action.cropId)
      if (!ok) return { ok: false, message: msg('农田已占用或种子不足', 'slot busy or no seed'), immediateSave: false, logs: [] }
      return res
    }
    case 'farm.harvestAll': {
      const h = harvestAllPlots(player, rng)
      return {
        ...res,
        message: h.count > 0 ? msg(`收获 ${h.count} 块农田`, `harvested ${h.count} plots`) : msg('暂无成熟作物', 'no ready plots')
      }
    }
    case 'farm.replantAll': {
      const p = replantAllPlots(player)
      return {
        ...res,
        message: p > 0 ? msg(`补种 ${p} 块农田`, `replanted ${p} plots`) : msg('无可用补种或种子不足', 'nothing to replant')
      }
    }
    case 'farm.unlockGolem': {
      if (player.farmGolemUnlocked) {
        return { ok: false, message: msg('自动农夫傀儡已解锁', 'golem already unlocked'), immediateSave: false, logs: [] }
      }
      if (player.spiritStones < FARM_GOLEM_COST) {
        return { ok: false, message: msg('金币不足', 'insufficient credits'), immediateSave: false, logs: [] }
      }
      player.spiritStones -= FARM_GOLEM_COST
      player.farmGolemUnlocked = true
      player.farmGolemEnabled = true
      return {
        ...res,
        message: msg(
          `自动农夫傀儡解锁并开启（-${FARM_GOLEM_COST}金币）`,
          `golem unlocked and enabled (-${FARM_GOLEM_COST}g)`
        )
      }
    }
    case 'farm.toggleGolem': {
      if (!player.farmGolemUnlocked) {
        return { ok: false, message: msg('自动农夫傀儡尚未解锁', 'golem locked'), immediateSave: false, logs: [] }
      }
      player.farmGolemEnabled = !player.farmGolemEnabled
      return {
        ...res,
        message: player.farmGolemEnabled
          ? msg('自动农夫傀儡已开启', 'golem enabled')
          : msg('自动农夫傀儡已关闭', 'golem disabled')
      }
    }
    case 'mastery.spendPool': {
      const spent = spendMasteryPoolXp(player, action.skill, action.targetId, {
        levels: action.levels,
        xp: action.xp
      })
      return {
        ok: spent.ok,
        message: ops ? spent.opsMessage : spent.zhMessage,
        immediateSave: spent.ok,
        logs: []
      }
    }
    case 'technique.equip': {
      const techniqueId = action.techniqueId ?? action.id ?? action.technique ?? action.techId ?? ''
      const def = TECHNIQUE_BY_ID[techniqueId]
      if (!def) {
        return { ok: false, message: msg('天赋不存在', 'technique not found'), immediateSave: false, logs: [] }
      }
      if ((player.techniques ?? []).includes(techniqueId)) {
        return {
          ok: false,
          message: msg('该天赋已装配', 'technique already equipped'),
          immediateSave: false,
          logs: []
        }
      }
      const slots = getTechniqueSlotCount(getCombatLevel(player))
      if (slots <= 0) {
        return {
          ok: false,
          message: msg('等级不足，尚未解锁天赋槽', 'realm too low for technique slots'),
          immediateSave: false,
          logs: []
        }
      }
      if (!Array.isArray(player.techniques)) player.techniques = []
      if (player.techniques.length >= slots) {
        return {
          ok: false,
          message: msg('天赋槽已满，请先卸下', 'technique slots full'),
          immediateSave: false,
          logs: []
        }
      }
      player.techniques.push(techniqueId)
      return {
        ...res,
        message: msg(`已装配天赋：${def.name}`, `equipped technique: ${def.opsName}`)
      }
    }
    case 'technique.unequip': {
      const techniqueId = action.techniqueId ?? action.id ?? action.technique ?? action.techId ?? ''
      const idx = (player.techniques ?? []).indexOf(techniqueId)
      if (idx < 0) {
        return {
          ok: false,
          message: msg('该天赋未装配', 'technique not equipped'),
          immediateSave: false,
          logs: []
        }
      }
      player.techniques.splice(idx, 1)
      const def = TECHNIQUE_BY_ID[techniqueId]
      return {
        ...res,
        message: msg(
          `已卸下天赋：${def?.name ?? techniqueId}`,
          `unequipped technique: ${def?.opsName ?? techniqueId}`
        )
      }
    }
    case 'chest.open': {
      const opened = openChest(player, combat, action.chestId, rng, armory)
      if (!opened) return { ok: false, message: msg('没有待开启宝箱', 'queue empty'), immediateSave: false, logs: [] }
      const tierMeta = CHEST_TIER_META[opened.tier]
      const itemsZh = Object.entries(opened.items)
        .map(([id, q]) => `${getItemDisplayName(id, false)}×${q}`)
        .join(' ')
      const itemsOps = Object.entries(opened.items)
        .map(([id, q]) => `${getItemDisplayName(id, true)}x${q}`)
        .join(' ')
      // opened.logs[0] is the bare tier header; only emit real extra notes (e.g. overflow salvage / gold guardian)
      const extraNotes = opened.logs.slice(1)
      const pityZh = opened.pityTriggered ? '（20 保底触发）' : ''
      const pityOps = opened.pityTriggered ? ' (pity 20)' : ''
      const zhMsg = `开启${tierMeta.labelZh}：+${opened.stones}金币 ${itemsZh}${pityZh}`
      const opsMsg = `popped ${tierMeta.labelOps} artifact: +${opened.stones}g ${itemsOps}${pityOps}`
      res.logs.push({ at: now, kind: 'loot', text: zhMsg, opsText: opsMsg })
      for (const note of extraNotes) {
        res.logs.push({ at: now, kind: 'loot', text: note.text, opsText: note.opsText })
      }
      return { ...res, message: msg(zhMsg, opsMsg) }
    }
    case 'guardian.setMain': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishGuardianOp(setMainGuardian(armory, action.guardianId))
    }
    case 'guardian.unlock': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishGuardianOp(unlockGuardian(armory, player, action.guardianId))
    }
    case 'guardian.upgrade': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishGuardianOp(upgradeGuardian(armory, player, action.guardianId))
    }
    case 'kin.recruit': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishKinOp(recruitKin(armory, player))
    }
    case 'kin.setRole': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishKinOp(
        setKinRole(armory, action.kinId, action.role, getCombatLevel(player))
      )
    }
    case 'tribulation.setLayer': {
      const layer = Math.floor(Number(action.layer))
      if (!Number.isFinite(layer) || layer < 1) {
        return { ok: false, message: msg('层数必须 ≥ 1', 'layer must be >= 1'), immediateSave: false, logs: [] }
      }
      player.tribulationLayer = layer
      return {
        ...res,
        message: msg(`大秘境挑战层：第${layer}层`, `suite_chaos challenge layer: ${layer}`)
      }
    }
    case 'armory.setCore': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      const result = setCoreWeapon(armory, action.uid)
      if (result.ok) {
        player.equipment.weapon = getCoreWeaponItemKey(armory)
      }
      return finishArmoryOp(result)
    }
    case 'armory.setGridSlot': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(setGridSlot(armory, action.slotIndex, action.uid))
    }
    case 'armory.switchPreset': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      const result = switchPreset(armory, action.index)
      if (result.ok) {
        player.equipment.weapon = getCoreWeaponItemKey(armory)
      }
      return finishArmoryOp(result)
    }
    case 'armory.temper': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      if (action.useMaterials) {
        return finishArmoryOp(temperGearWithMaterials(armory, player, action.targetUid))
      }
      const fodderUid = action.fodderUid ?? findTemperFodder(armory, action.targetUid)?.uid
      if (!fodderUid) {
        return finishArmoryOp(temperGearWithMaterials(armory, player, action.targetUid))
      }
      return finishArmoryOp(temperGear(armory, action.targetUid, fodderUid))
    }
    case 'armory.upgradeQuality': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(upgradeGearQuality(armory, player, action.uid))
    }
    case 'armory.reforgeVariant': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(
        reforgeGearVariant(armory, player, action.uid, action.auxItemId ?? null)
      )
    }
    case 'armory.upgradeSkill': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      const useRuneStones = action.useRuneStones ?? true
      return finishArmoryOp(
        upgradeGearSkill(armory, player, action.targetUid, useRuneStones, action.fodderUid)
      )
    }
    case 'armory.salvage': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(salvageArmoryGear(armory, player, action.uid))
    }
    case 'armory.wear': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(equipArmoryItem(player, armory, action.uid))
    }
    case 'armory.equipBest': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(equipBestGear(armory, player))
    }
    case 'armory.equipSlot': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(equipSlotGear(armory, player, action.slot, action.uid))
    }
    case 'armory.autoBuildGrid': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(autoBuildGrid(armory, action.strategy))
    }
    case 'nurture.advance': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(advanceNurture(armory, player, action.uid))
    }
    case 'nurture.setElement': {
      if (!armory) return armoryFail('武器库未初始化', 'armory unavailable')
      return finishArmoryOp(setNurtureElement(armory, action.uid, action.element))
    }
    case 'ascension.ascend': {
      const asc = ascendPlayer(player, combat, action.path, now)
      if (asc.ok) {
        res.logs.push({ at: now, kind: 'system', text: asc.zhMessage, opsText: asc.opsMessage })
      }
      return {
        ...res,
        ok: asc.ok,
        immediateSave: asc.ok,
        message: ops ? asc.opsMessage : asc.zhMessage
      }
    }
    case 'settings.update': {
      player.settings = {
        ...player.settings,
        ...action.patch,
        autoEatThreshold: Math.min(0.8, Math.max(0.1, action.patch.autoEatThreshold ?? player.settings.autoEatThreshold)),
        autoEatTarget: Math.min(0.95, Math.max(0.2, action.patch.autoEatTarget ?? player.settings.autoEatTarget)),
        waitForChain:
          typeof action.patch.waitForChain === 'boolean'
            ? action.patch.waitForChain
            : player.settings.waitForChain,
        autoSalvageTier:
          action.patch.autoSalvageTier === 'off' ||
          action.patch.autoSalvageTier === 'common' ||
          action.patch.autoSalvageTier === 'spirit'
            ? action.patch.autoSalvageTier
            : player.settings.autoSalvageTier ?? 'off'
      }
      return res
    }
    case 'sleep.set': {
      player.sleeping = action.sleeping
      player.lastSavedAt = now
      return res
    }
    case 'offline.dismiss': {
      player.lastOfflineReport = null
      return res
    }
  }
}

export function stepGameTick(
  player: PlayerState,
  combat: CombatState,
  dtMs: number,
  auraSpeedBonus: number,
  rainTimerMs: { value: number },
  now: number,
  rng: () => number = Math.random,
  armory?: ArmoryState
): { logs: Omit<CombatLogEntry, 'id'>[]; dirty: boolean; immediateSave: boolean } {
  if (player.sleeping || dtMs <= 0) {
    return { logs: [], dirty: false, immediateSave: false }
  }

  let dirty = false
  let immediateSave = false
  const logs: Omit<CombatLogEntry, 'id'>[] = []

  // Farm natural growth
  const farmDelta = tickFarmNatural(player, dtMs, armory)
  if (farmDelta > 0) dirty = true

  // Work Aura focus rain (+6 every 30s when at least 1 worktree is working)
  if (auraSpeedBonus > 0) {
    rainTimerMs.value += dtMs
    const auraBoost = getPassiveBonuses(player, armory).auraBoost
    while (rainTimerMs.value >= RAIN_INTERVAL_MS) {
      rainTimerMs.value -= RAIN_INTERVAL_MS
      const rained = advanceFarmGrowth(player, RAIN_GROWTH_AMOUNT * (1 + auraBoost), armory)
      if (rained > 0) dirty = true
    }
  } else {
    rainTimerMs.value = 0
  }

  if (
    player.farmGolemUnlocked &&
    player.farmGolemEnabled &&
    player.farm.some((plot) => plot.cropId && plot.ready)
  ) {
    const harvested = harvestAllPlots(player, rng, armory)
    if (harvested.count > 0) {
      const replanted = replantAllPlots(player)
      dirty = true
      immediateSave = true
      logs.push({
        at: now,
        kind: 'loot',
        text:
          replanted > 0
            ? `自动农夫傀儡收获 ${harvested.count} 块农田，并补种 ${replanted} 块`
            : `自动农夫傀儡收获 ${harvested.count} 块农田（无种可补，田块置空）`,
        opsText:
          replanted > 0
            ? `golem harvested ${harvested.count} plots, replanted ${replanted}`
            : `golem harvested ${harvested.count} plots (no seed, left empty)`
      })
    }
  }

  if (player.action.kind === 'skill') {
    const sr = tickSkillLoop(player, dtMs, auraSpeedBonus, rng, armory)
    if (sr.completions > 0 || sr.stopped) dirty = true
    if (sr.stopped) immediateSave = true
    for (const ev of sr.events) {
      logs.push({ at: now, kind: 'system', text: ev.text, opsText: ev.opsText })
    }
  } else if (player.action.kind === 'combat') {
    const cr = tickCombat(player, combat, dtMs, auraSpeedBonus, now, rng, armory)
    dirty = true
    if (cr.dungeonCleared || cr.defeated || cr.timedOut) {
      immediateSave = true
    }
    logs.push(...cr.logs)
  }

  return { logs, dirty, immediateSave }
}
