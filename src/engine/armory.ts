import {
  getGearDropDisplayName,
  getGearMetalTier,
  getItemDef,
  getItemDisplayName,
  getSalvageOutput,
  makeItemVariant,
  parseItemVariant,
  QUALITY_ORDER
} from '../content/items'
import { getGuardianDef } from '../content/guardians'
import {
  AUX_VARIANTS,
  getAuxVariantLabel,
  getGearZone,
  getGridSkillForGear
} from '../content/grid'
import { getMasteryPoolCap } from '../content/skills'
import type {
  ArmoryItem,
  ArmoryState,
  AutoGridStrategy,
  AutoSalvageTier,
  EquipSlot,
  LoadoutPreset,
  PlayerState,
  QualityTier
} from '../protocol'
import { registerCodexEntry } from './codex'
import { createInitialGuardians, normalizeGuardians } from './guardians'
import { getInitialSkillLevel, getSkillLevelCap, MAX_SKILL_LEVEL, MAX_STAR } from './grid'
import { normalizeKinAssignments, normalizeKinList } from './kin'

export const ARMORY_SCHEMA_VERSION = 1
export const ARMORY_CAPACITY = 300
export const MAX_PRESET_COUNT = 3
export const GRID_SLOT_COUNT = 9
export const RUNE_SKILL_XP = 100
export const FODDER_SKILL_XP = 120
export const SKILL_XP_PER_LEVEL = 100
export const REFORGE_RUNE_COST = 2
export const AUTO_SALVAGE_OPTIONS: readonly AutoSalvageTier[] = ['off', 'common', 'spirit']

export const QUALITY_UPGRADE_SKILL_XP: Record<Exclude<QualityTier, 'common'>, number> = {
  spirit: 260,
  treasure: 620,
  immortal: 1500
}
export const QUALITY_UPGRADE_POOL_XP: Record<Exclude<QualityTier, 'common'>, number> = {
  spirit: 130,
  treasure: 310,
  immortal: 750
}
export const TEMPER_MATERIAL_SKILL_XP = 180
export const TEMPER_MATERIAL_POOL_XP = 90
export const REFORGE_SKILL_XP = 120
export const REFORGE_POOL_XP = 60

export type BilingualNote = {
  text: string
  opsText: string
}

export type ArmoryOpResult = {
  ok: boolean
  zhMessage: string
  opsMessage: string
  logs: BilingualNote[]
}

export type AddGearResult = {
  item: ArmoryItem | null
  overflowed: boolean
  autoSalvaged?: boolean
  logs: BilingualNote[]
}

export type AddGearOptions = {
  applyAutoSalvage?: boolean
}

export type GearInput = {
  defId: string
  quality: QualityTier
  variantId?: string | null
}

function createPreset(index: number): LoadoutPreset {
  return {
    name: `预设 ${index + 1}`,
    coreWeaponUid: null,
    gridUids: Array.from({ length: GRID_SLOT_COUNT }, () => null),
    guardianId: null,
    assistKinId: null,
    discipleIds: []
  }
}

export function createInitialArmoryState(): ArmoryState {
  return {
    schemaVersion: ARMORY_SCHEMA_VERSION,
    items: [],
    presets: [createPreset(0), createPreset(1), createPreset(2)],
    activePresetIndex: 0,
    goldPityCount: 0,
    guardians: createInitialGuardians(),
    kin: []
  }
}

export function getActivePreset(armory: ArmoryState): LoadoutPreset {
  const idx = Math.max(0, Math.min(MAX_PRESET_COUNT - 1, armory.activePresetIndex))
  return armory.presets[idx] ?? armory.presets[0]
}

export function findArmoryItem(armory: ArmoryState, uid: string | null | undefined): ArmoryItem | null {
  if (!uid) return null
  return armory.items.find((it) => it.uid === uid) ?? null
}

export function isUidEquipped(armory: ArmoryState, uid: string): boolean {
  for (const preset of armory.presets) {
    if (preset.coreWeaponUid === uid) return true
    if (preset.gridUids.some((g) => g === uid)) return true
  }
  return false
}

export function isUidInPreset(preset: LoadoutPreset, uid: string): boolean {
  if (preset.coreWeaponUid === uid) return true
  return preset.gridUids.some((g) => g === uid)
}

export function getArmoryItemName(item: ArmoryItem, ops: boolean): string {
  return getItemDisplayName(makeItemVariant(item.defId, item.quality), ops)
}

export function getCoreWeaponItemKey(armory: ArmoryState): string | null {
  const preset = getActivePreset(armory)
  const item = findArmoryItem(armory, preset.coreWeaponUid)
  if (!item) return null
  return makeItemVariant(item.defId, item.quality)
}

function nextUid(armory: ArmoryState): string {
  let max = 0
  for (const item of armory.items) {
    const match = /^itm_(\d+)$/.exec(item.uid)
    if (match) {
      const n = Number(match[1])
      if (Number.isFinite(n) && n > max) max = n
    }
  }
  return `itm_${max + 1}`
}

function addInventoryItem(player: PlayerState, itemId: string, qty: number): void {
  if (qty <= 0) return
  player.inventory[itemId] = (player.inventory[itemId] ?? 0) + qty
}

function removeInventoryItem(player: PlayerState, itemId: string, qty: number): void {
  if (qty <= 0) return
  const next = (player.inventory[itemId] ?? 0) - qty
  if (next <= 0) delete player.inventory[itemId]
  else player.inventory[itemId] = next
}

type SalvageOutput = {
  materials: Record<string, number>
  crystals: number
  runeStones: number
}

function applySalvageToPlayer(player: PlayerState, defId: string, quality: QualityTier): SalvageOutput | null {
  const out = getSalvageOutput(makeItemVariant(defId, quality))
  if (!out) return null
  for (const [matId, qty] of Object.entries(out.materials)) {
    addInventoryItem(player, matId, qty)
  }
  player.sourceCrystals += out.crystals
  addInventoryItem(player, 'rune_stone', out.runeStones)
  return out
}

function formatSalvageParts(out: SalvageOutput): { zh: string; ops: string } {
  const zhParts = Object.entries(out.materials).map(([id, qty]) => `${getItemDisplayName(id, false)}×${qty}`)
  const opsParts = Object.entries(out.materials).map(([id, qty]) => `${getItemDisplayName(id, true)}x${qty}`)
  return {
    zh: `${zhParts.join(' ')} 星尘+${out.crystals} 符文石×${out.runeStones}`,
    ops: `${opsParts.join(' ')} tok+${out.crystals} stage_token x${out.runeStones}`
  }
}

export function shouldAutoSalvage(quality: QualityTier, tier: AutoSalvageTier | undefined): boolean {
  if (tier === 'common') return quality === 'common'
  if (tier === 'spirit') return quality === 'common' || quality === 'spirit'
  return false
}

function emptyResult(ok: boolean, zhMessage: string, opsMessage: string, logs: BilingualNote[] = []): ArmoryOpResult {
  return { ok, zhMessage, opsMessage, logs }
}

export function addGearToArmory(
  armory: ArmoryState,
  player: PlayerState,
  gear: GearInput,
  _now: number = Date.now(),
  opts: AddGearOptions = {}
): AddGearResult {
  const baseDef = getItemDef(gear.defId)
  if (!baseDef || baseDef.category !== 'gear') {
    return { item: null, overflowed: false, logs: [] }
  }
  registerCodexEntry(player, 'gear', baseDef.baseId)

  const autoTier = player.settings?.autoSalvageTier ?? 'off'
  if (opts.applyAutoSalvage && shouldAutoSalvage(gear.quality, autoTier)) {
    const out = applySalvageToPlayer(player, gear.defId, gear.quality)
    const nameZh = getGearDropDisplayName(gear.defId, gear.quality, false)
    const nameOps = getGearDropDisplayName(gear.defId, gear.quality, true)
    if (!out) {
      return { item: null, overflowed: false, autoSalvaged: true, logs: [] }
    }
    const parts = formatSalvageParts(out)
    const note: BilingualNote = {
      text: `自动分解 ${nameZh}：${parts.zh}`,
      opsText: `auto-salvaged ${nameOps}: ${parts.ops}`
    }
    return { item: null, overflowed: false, autoSalvaged: true, logs: [note] }
  }

  if (armory.items.length >= ARMORY_CAPACITY) {
    const out = applySalvageToPlayer(player, gear.defId, gear.quality)
    const nameZh = getGearDropDisplayName(gear.defId, gear.quality, false)
    const nameOps = getGearDropDisplayName(gear.defId, gear.quality, true)
    if (!out) {
      return { item: null, overflowed: true, logs: [] }
    }
    const parts = formatSalvageParts(out)
    const note: BilingualNote = {
      text: `武器库已满(${ARMORY_CAPACITY})，${nameZh} 自动分解：${parts.zh}`,
      opsText: `armory full (${ARMORY_CAPACITY}), ${nameOps} auto-salvaged: ${parts.ops}`
    }
    return { item: null, overflowed: true, autoSalvaged: true, logs: [note] }
  }

  const item: ArmoryItem = {
    uid: nextUid(armory),
    defId: gear.defId,
    quality: gear.quality,
    star: 0,
    skillLv: getInitialSkillLevel(gear.quality),
    skillXp: 0,
    variantId: gear.variantId ?? null
  }
  armory.items.push(item)
  return { item, overflowed: false, logs: [] }
}

export function migrateLegacyGearIntoArmory(player: PlayerState, armory: ArmoryState, now: number = Date.now()): boolean {
  let changed = false

  for (const [key, qty] of Object.entries({ ...player.inventory })) {
    const def = getItemDef(key)
    if (!def || def.category !== 'gear' || qty <= 0) continue
    for (let i = 0; i < qty; i++) {
      addGearToArmory(armory, player, { defId: def.baseId, quality: def.quality, variantId: null }, now)
    }
    delete player.inventory[key]
    changed = true
  }

  const legacyWeapon = player.equipment.weapon
  const preset0 = armory.presets[0]
  if (legacyWeapon && !preset0.coreWeaponUid) {
    const def = getItemDef(legacyWeapon)
    if (def && def.category === 'gear') {
      const res = addGearToArmory(armory, player, { defId: def.baseId, quality: def.quality, variantId: null }, now)
      if (res.item) {
        preset0.coreWeaponUid = res.item.uid
        changed = true
      } else {
        // Legacy weapon could not fit into armory (overflow salvage); clear stale equipment slot.
        player.equipment.weapon = null
        changed = true
      }
    }
  }

  return changed
}

export function findTemperFodder(armory: ArmoryState, targetUid: string): ArmoryItem | null {
  const target = findArmoryItem(armory, targetUid)
  if (!target) return null
  return (
    armory.items.find(
      (it) => it.uid !== target.uid && it.defId === target.defId && !isUidEquipped(armory, it.uid)
    ) ?? null
  )
}

export function temperGear(armory: ArmoryState, targetUid: string, fodderUid: string): ArmoryOpResult {
  const target = findArmoryItem(armory, targetUid)
  if (!target) return emptyResult(false, '武器不存在', 'item not found')
  if (targetUid === fodderUid) return emptyResult(false, '不能消耗自身', 'cannot consume self')
  const fodder = findArmoryItem(armory, fodderUid)
  if (!fodder) return emptyResult(false, '叠星素材不存在', 'fodder not found')
  if (fodder.defId !== target.defId) {
    return emptyResult(false, '叠星需要同名武器', 'patch_level requires same-name item')
  }
  if (isUidEquipped(armory, fodder.uid)) {
    return emptyResult(false, '已装备的武器无法作为叠星素材', 'equipped item cannot be used as fodder')
  }
  if (target.star >= MAX_STAR) {
    return emptyResult(false, '该武器已满星', 'item already at max star')
  }

  const oldStar = target.star
  armory.items = armory.items.filter((it) => it.uid !== fodder.uid)
  target.star = Math.min(MAX_STAR, oldStar + 1)

  const nameZh = getArmoryItemName(target, false)
  const nameOps = getArmoryItemName(target, true)
  const zh = `突破叠星成功：${nameZh} ${oldStar}★→${target.star}★`
  const ops = `patch_level ok: ${nameOps} star ${oldStar}->${target.star}`
  const note: BilingualNote = { text: zh, opsText: ops }
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [note] }
}

export type ForgeCost = {
  gold: number
  materials: Record<string, number>
}

type MetalTier = ReturnType<typeof getGearMetalTier>

const QUALITY_UPGRADE_COSTS: Record<
  MetalTier,
  Record<Exclude<QualityTier, 'common'>, ForgeCost>
> = {
  bronze: {
    spirit: { gold: 40, materials: { bronze_ingot: 2, spirit_gem: 1, rune_stone: 1 } },
    treasure: { gold: 140, materials: { bronze_ingot: 4, spirit_gem: 2, rune_stone: 2 } },
    immortal: {
      gold: 400,
      materials: {
        bronze_ingot: 6,
        spirit_gem: 3,
        rune_stone: 4,
        amethyst_shard: 2,
        star_dust: 1
      }
    }
  },
  iron: {
    spirit: { gold: 80, materials: { iron_ingot: 2, spirit_gem: 1, rune_stone: 1 } },
    treasure: { gold: 280, materials: { iron_ingot: 4, spirit_gem: 2, rune_stone: 2 } },
    immortal: {
      gold: 900,
      materials: {
        iron_ingot: 6,
        spirit_gem: 3,
        rune_stone: 4,
        amethyst_shard: 2,
        star_dust: 1
      }
    }
  },
  amethyst: {
    spirit: { gold: 140, materials: { amethyst_ingot: 2, spirit_gem: 1, rune_stone: 1 } },
    treasure: { gold: 520, materials: { amethyst_ingot: 4, spirit_gem: 2, rune_stone: 2 } },
    immortal: {
      gold: 2200,
      materials: {
        amethyst_ingot: 8,
        spirit_gem: 4,
        rune_stone: 6,
        amethyst_shard: 4,
        star_core: 3,
        star_dust: 2
      }
    }
  }
}

export function getQualityUpgradeCost(
  defId: string,
  currentQuality: QualityTier
): { nextQuality: QualityTier; gold: number; materials: Record<string, number> } | null {
  const idx = QUALITY_ORDER.indexOf(currentQuality)
  if (idx < 0 || idx >= QUALITY_ORDER.length - 1) return null
  const nextQuality = QUALITY_ORDER[idx + 1] as Exclude<QualityTier, 'common'>
  const table = QUALITY_UPGRADE_COSTS[getGearMetalTier(defId)]
  const cost = table[nextQuality]
  return { nextQuality, gold: cost.gold, materials: { ...cost.materials } }
}

const TEMPER_MATERIAL_TABLE: Record<number, { ingot: number; other: Record<string, number> }> = {
  0: { ingot: 2, other: { rune_stone: 1, star_dust: 1 } },
  1: { ingot: 3, other: { rune_stone: 1, star_dust: 1 } },
  2: { ingot: 4, other: { rune_stone: 2, star_dust: 1, spirit_gem: 1 } },
  3: { ingot: 6, other: { rune_stone: 4, star_dust: 2, spirit_gem: 2, amethyst_shard: 2 } }
}

export function getTemperMaterialCost(defId: string, star: number): ForgeCost | null {
  const safeStar = Math.max(0, Math.min(MAX_STAR, Math.floor(star || 0)))
  const row = TEMPER_MATERIAL_TABLE[safeStar]
  if (!row) return null
  const metal = getGearMetalTier(defId)
  const ingotId =
    metal === 'bronze' ? 'bronze_ingot' : metal === 'iron' ? 'iron_ingot' : 'amethyst_ingot'
  return {
    gold: 0,
    materials: { [ingotId]: row.ingot, ...row.other }
  }
}

function formatCostRequirement(cost: ForgeCost, ops: boolean): string {
  const parts = Object.entries(cost.materials).map(
    ([id, qty]) => `${getItemDisplayName(id, ops)}×${qty}`
  )
  if (cost.gold > 0) parts.push(ops ? `${cost.gold}g` : `${cost.gold}金币`)
  return parts.join(' ')
}

function tryPayForgeCost(
  player: PlayerState,
  cost: ForgeCost
): { ok: true } | { ok: false; zh: string; ops: string } {
  const missingZh: string[] = []
  const missingOps: string[] = []
  for (const [id, qty] of Object.entries(cost.materials)) {
    const have = player.inventory[id] ?? 0
    if (have < qty) {
      missingZh.push(`${getItemDisplayName(id, false)} ${have}/${qty}`)
      missingOps.push(`${getItemDisplayName(id, true)} ${have}/${qty}`)
    }
  }
  if (player.spiritStones < cost.gold) {
    missingZh.push(`金币 ${player.spiritStones}/${cost.gold}`)
    missingOps.push(`credits ${player.spiritStones}/${cost.gold}`)
  }
  if (missingZh.length > 0) {
    return {
      ok: false,
      zh: `材料不足：${missingZh.join(' · ')}`,
      ops: `insufficient materials: ${missingOps.join(' · ')}`
    }
  }
  for (const [id, qty] of Object.entries(cost.materials)) {
    removeInventoryItem(player, id, qty)
  }
  if (cost.gold > 0) player.spiritStones -= cost.gold
  return { ok: true }
}

export function awardForgeProgress(player: PlayerState, skillXp: number, poolXp: number): void {
  if (!player.skills.smithing) player.skills.smithing = { xp: 0, poolXp: 0 }
  player.skills.smithing.xp += Math.max(0, Math.floor(skillXp))
  const cap = getMasteryPoolCap('smithing')
  player.skills.smithing.poolXp = Math.min(
    cap,
    (player.skills.smithing.poolXp ?? 0) + Math.max(0, Math.floor(poolXp))
  )
}

export function upgradeGearQuality(
  armory: ArmoryState,
  player: PlayerState,
  uid: string
): ArmoryOpResult {
  const target = findArmoryItem(armory, uid)
  if (!target) return emptyResult(false, '装备不存在', 'item not found')
  const costInfo = getQualityUpgradeCost(target.defId, target.quality)
  if (!costInfo) {
    return emptyResult(false, '该装备已达最高品质', 'item already at max rarity')
  }
  const paid = tryPayForgeCost(player, costInfo)
  if (!paid.ok) return emptyResult(false, paid.zh, paid.ops)

  const oldQuality = target.quality
  target.quality = costInfo.nextQuality
  const oldVariantKey = makeItemVariant(target.defId, oldQuality)
  const newVariantKey = makeItemVariant(target.defId, target.quality)
  for (const slot of ['helmet', 'armor', 'shield', 'boots', 'accessory'] as const) {
    if (player.equipment[slot] === oldVariantKey) {
      player.equipment[slot] = newVariantKey
    }
  }
  if (getActivePreset(armory).coreWeaponUid === target.uid) {
    player.equipment.weapon = newVariantKey
  }
  const minSkill = getInitialSkillLevel(target.quality)
  if (target.skillLv < minSkill) target.skillLv = minSkill
  const cap = getSkillLevelCap(target.quality, target.star)
  if (target.skillLv > cap) target.skillLv = cap

  awardForgeProgress(
    player,
    QUALITY_UPGRADE_SKILL_XP[costInfo.nextQuality],
    QUALITY_UPGRADE_POOL_XP[costInfo.nextQuality]
  )

  const nameZh = getGearDropDisplayName(target.defId, target.quality, false)
  const nameOps = getGearDropDisplayName(target.defId, target.quality, true)
  const oldLabelZh = QUALITY_TIER_LABEL[oldQuality]
  const newLabelZh = QUALITY_TIER_LABEL[target.quality]
  const oldLabelOps = QUALITY_TIER_OPS[oldQuality]
  const newLabelOps = QUALITY_TIER_OPS[target.quality]
  const zh = `升品成功：${nameZh}（${oldLabelZh}→${newLabelZh}）`
  const ops = `rarity up: ${nameOps} (${oldLabelOps}->${newLabelOps})`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}

const QUALITY_TIER_LABEL: Record<QualityTier, string> = {
  common: '普通',
  spirit: '精良',
  treasure: '稀有',
  immortal: '史诗'
}
const QUALITY_TIER_OPS: Record<QualityTier, string> = {
  common: 't0',
  spirit: 't1',
  treasure: 't2',
  immortal: 't3'
}

export function temperGearWithMaterials(
  armory: ArmoryState,
  player: PlayerState,
  targetUid: string
): ArmoryOpResult {
  const target = findArmoryItem(armory, targetUid)
  if (!target) return emptyResult(false, '装备不存在', 'item not found')
  if (target.star >= MAX_STAR) return emptyResult(false, '该装备已满星', 'item already at max star')
  const cost = getTemperMaterialCost(target.defId, target.star)
  if (!cost) return emptyResult(false, '无法材料突破', 'material breakthrough unavailable')
  const paid = tryPayForgeCost(player, cost)
  if (!paid.ok) return emptyResult(false, paid.zh, paid.ops)

  const oldStar = target.star
  target.star = Math.min(MAX_STAR, oldStar + 1)
  awardForgeProgress(player, TEMPER_MATERIAL_SKILL_XP, TEMPER_MATERIAL_POOL_XP)
  const nameZh = getGearDropDisplayName(target.defId, target.quality, false)
  const nameOps = getGearDropDisplayName(target.defId, target.quality, true)
  const zh = `材料突破叠星成功：${nameZh} ${oldStar}★→${target.star}★`
  const ops = `material patch_level ok: ${nameOps} star ${oldStar}->${target.star}`
  const note: BilingualNote = { text: zh, opsText: ops }
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [note] }
}

export function reforgeGearVariant(
  armory: ArmoryState,
  player: PlayerState,
  uid: string,
  auxItemId: string | null
): ArmoryOpResult {
  const target = findArmoryItem(armory, uid)
  if (!target) return emptyResult(false, '装备不存在', 'item not found')
  if (getGearZone(target.defId) === 'ex') {
    return emptyResult(
      false,
      '异阵/遗物专属盘技不可重铸',
      'ext gear stage_hook is fixed and cannot be reforged'
    )
  }
  if (auxItemId !== null && !AUX_VARIANTS[auxItemId]) {
    return emptyResult(false, '无效辅材', 'invalid aux material')
  }
  if (auxItemId !== null && (player.inventory[auxItemId] ?? 0) < 1) {
    return emptyResult(
      false,
      `${getItemDisplayName(auxItemId, false)}不足`,
      `${getItemDisplayName(auxItemId, true)} insufficient`
    )
  }
  if ((player.inventory.rune_stone ?? 0) < REFORGE_RUNE_COST) {
    return emptyResult(
      false,
      `符文石不足（需 ${REFORGE_RUNE_COST}）`,
      `stage_token insufficient (need ${REFORGE_RUNE_COST})`
    )
  }

  if (auxItemId !== null) removeInventoryItem(player, auxItemId, 1)
  removeInventoryItem(player, 'rune_stone', REFORGE_RUNE_COST)
  target.variantId = auxItemId
  awardForgeProgress(player, REFORGE_SKILL_XP, REFORGE_POOL_XP)

  const nameZh = getGearDropDisplayName(target.defId, target.quality, false)
  const nameOps = getGearDropDisplayName(target.defId, target.quality, true)
  const variantZh = auxItemId ? getAuxVariantLabel(auxItemId, false) : '默认盘技'
  const variantOps = auxItemId ? getAuxVariantLabel(auxItemId, true) : 'default stage_hook'
  const zh = `重铸盘技成功：${nameZh} → ${variantZh}`
  const ops = `reforged stage_hook: ${nameOps} -> ${variantOps}`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}

export function getSkillXpToNextLevel(skillLv: number): number {
  return Math.max(1, Math.floor(skillLv)) * SKILL_XP_PER_LEVEL
}

export function findUpgradeFodder(armory: ArmoryState, targetUid: string): ArmoryItem | null {
  const target = findArmoryItem(armory, targetUid)
  if (!target) return null
  const targetSlot = getItemDef(target.defId)?.slot
  const candidates = armory.items.filter(
    (it) => it.uid !== targetUid && !isUidEquipped(armory, it.uid)
  )
  const exact = candidates.find((it) => it.defId === target.defId)
  if (exact) return exact
  if (!targetSlot) return null
  return candidates.find((it) => getItemDef(it.defId)?.slot === targetSlot) ?? null
}

export function upgradeGearSkill(
  armory: ArmoryState,
  player: PlayerState,
  targetUid: string,
  useRuneStones: boolean,
  fodderUid?: string
): ArmoryOpResult {
  const target = findArmoryItem(armory, targetUid)
  if (!target) return emptyResult(false, '武器不存在', 'item not found')
  const cap = getSkillLevelCap(target.quality, target.star)
  if (target.skillLv >= cap) {
    return emptyResult(
      false,
      `盘技已达当前星级上限 Lv${Math.min(MAX_SKILL_LEVEL, cap)}`,
      `stage_hook at star cap lv${Math.min(MAX_SKILL_LEVEL, cap)}`
    )
  }

  let gain = 0
  let sourceZh = ''
  let sourceOps = ''

  if (useRuneStones) {
    if ((player.inventory.rune_stone ?? 0) < 1) {
      return emptyResult(false, '符文石不足', 'stage_token insufficient')
    }
    removeInventoryItem(player, 'rune_stone', 1)
    gain = RUNE_SKILL_XP
    sourceZh = '符文石'
    sourceOps = 'stage_token'
  } else {
    const fodder = fodderUid ? findArmoryItem(armory, fodderUid) : findUpgradeFodder(armory, targetUid)
    if (!fodder || fodder.uid === target.uid) {
      return emptyResult(false, '缺少可消耗的同类武器', 'no same-class fodder available')
    }
    if (isUidEquipped(armory, fodder.uid)) {
      return emptyResult(false, '已装备的武器无法作为升盘技素材', 'equipped item cannot be used as fodder')
    }
    armory.items = armory.items.filter((it) => it.uid !== fodder.uid)
    gain = FODDER_SKILL_XP
    sourceZh = getArmoryItemName(fodder, false)
    sourceOps = getArmoryItemName(fodder, true)
  }

  const oldLv = target.skillLv
  target.skillXp += gain
  while (target.skillLv < cap) {
    const need = getSkillXpToNextLevel(target.skillLv)
    if (target.skillXp < need) break
    target.skillXp -= need
    target.skillLv += 1
  }
  if (target.skillLv >= cap) {
    target.skillXp = 0
  }

  const nameZh = getArmoryItemName(target, false)
  const nameOps = getArmoryItemName(target, true)
  const zh =
    target.skillLv > oldLv
      ? `消耗${sourceZh}，盘技升级：${nameZh} Lv${oldLv}→Lv${target.skillLv}`
      : `消耗${sourceZh}，盘技经验 +${gain}：${nameZh} Lv${target.skillLv}`
  const ops =
    target.skillLv > oldLv
      ? `consumed ${sourceOps}, stage_hook up: ${nameOps} lv${oldLv}->lv${target.skillLv}`
      : `consumed ${sourceOps}, stage_hook xp +${gain}: ${nameOps} lv${target.skillLv}`
  const note: BilingualNote = { text: zh, opsText: ops }
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [note] }
}

export function salvageArmoryGear(armory: ArmoryState, player: PlayerState, uid: string): ArmoryOpResult {
  const item = findArmoryItem(armory, uid)
  if (!item) return emptyResult(false, '武器不存在', 'item not found')
  if (isUidEquipped(armory, uid)) {
    return emptyResult(false, '已装备的武器无法分解', 'equipped item cannot be salvaged')
  }
  const out = applySalvageToPlayer(player, item.defId, item.quality)
  if (!out) return emptyResult(false, '该武器无法分解', 'item cannot be salvaged')

  armory.items = armory.items.filter((it) => it.uid !== uid)
  const nameZh = getArmoryItemName(item, false)
  const nameOps = getArmoryItemName(item, true)
  const parts = formatSalvageParts(out)
  const zh = `分解 ${nameZh}：${parts.zh}`
  const ops = `salvaged ${nameOps}: ${parts.ops}`
  const note: BilingualNote = { text: zh, opsText: ops }
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [note] }
}

export function setCoreWeapon(armory: ArmoryState, uid: string | null): ArmoryOpResult {
  const preset = getActivePreset(armory)
  if (uid === null) {
    preset.coreWeaponUid = null
    return emptyResult(true, '已卸下主武器', 'main_job cleared')
  }
  const item = findArmoryItem(armory, uid)
  if (!item) return emptyResult(false, '武器不存在', 'item not found')
  const def = getItemDef(item.defId)
  if (!def || def.slot !== 'weapon') {
    return emptyResult(false, '只有武器类装备可设为主武器', 'only weapon gear can be main_job')
  }
  // Remove from grid slots to prevent duplicate placement in the same preset.
  preset.gridUids = preset.gridUids.map((g) => (g === uid ? null : g))
  preset.coreWeaponUid = uid
  return emptyResult(true, `主武器：${getArmoryItemName(item, false)}`, `main_job: ${getArmoryItemName(item, true)}`)
}

export function setGridSlot(armory: ArmoryState, slotIndex: number, uid: string | null): ArmoryOpResult {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= GRID_SLOT_COUNT) {
    return emptyResult(false, '盘位无效', 'invalid pipeline slot')
  }
  const preset = getActivePreset(armory)
  if (uid === null) {
    preset.gridUids[slotIndex] = null
    return emptyResult(true, `已卸下盘位 #${slotIndex + 1}`, `cleared pipeline slot #${slotIndex + 1}`)
  }
  const item = findArmoryItem(armory, uid)
  if (!item) return emptyResult(false, '武器不存在', 'item not found')
  if (preset.coreWeaponUid === uid) {
    return emptyResult(false, '该武器已在主武器槽位', 'item already in main_job')
  }
  const existingIdx = preset.gridUids.findIndex((g) => g === uid)
  if (existingIdx >= 0 && existingIdx !== slotIndex) {
    return emptyResult(false, '同一武器不能重复入盘', 'item already in another pipeline slot')
  }
  preset.gridUids[slotIndex] = uid
  return emptyResult(true, `入盘 #${slotIndex + 1}：${getArmoryItemName(item, false)}`, `slot #${slotIndex + 1}: ${getArmoryItemName(item, true)}`)
}

export function switchPreset(armory: ArmoryState, index: number): ArmoryOpResult {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_PRESET_COUNT) {
    return emptyResult(false, '预设无效', 'invalid preset')
  }
  armory.activePresetIndex = index as 0 | 1 | 2
  return emptyResult(true, `切换至预设 ${index + 1}`, `switched to preset ${index + 1}`)
}

export function equipArmoryItem(player: PlayerState, armory: ArmoryState, uid: string): ArmoryOpResult {
  const item = findArmoryItem(armory, uid)
  if (!item) return emptyResult(false, '武器不存在', 'item not found')
  const def = getItemDef(item.defId)
  if (!def || def.category !== 'gear' || !def.slot) {
    return emptyResult(false, '无法穿戴该武器', 'item not equippable')
  }
  if (def.slot === 'weapon') {
    const res = setCoreWeapon(armory, uid)
    if (res.ok) {
      player.equipment.weapon = makeItemVariant(item.defId, item.quality)
    }
    return res
  }
  player.equipment[def.slot] = makeItemVariant(item.defId, item.quality)
  return emptyResult(true, `已穿戴 ${getArmoryItemName(item, false)}`, `equipped ${getArmoryItemName(item, true)}`)
}

const EQUIP_SLOT_ORDER: EquipSlot[] = [
  'weapon',
  'helmet',
  'armor',
  'shield',
  'boots',
  'accessory'
]

const EQUIP_SLOT_LABEL: Record<EquipSlot, { zh: string; ops: string }> = {
  weapon: { zh: '武器', ops: 'wpn' },
  helmet: { zh: '头盔', ops: 'hdr' },
  armor: { zh: '护甲', ops: 'arm' },
  shield: { zh: '盾牌', ops: 'shd' },
  boots: { zh: '战靴', ops: 'foot' },
  accessory: { zh: '饰品', ops: 'acc' }
}

const QUALITY_SCORE_BONUS: Record<QualityTier, number> = {
  common: 0,
  spirit: 12,
  treasure: 30,
  immortal: 60
}

type GearCandidate = {
  uid: string | null
  legacyKey: string | null
  defId: string
  quality: QualityTier
  star: number
  refine: number
  variantId: string | null
  slot: EquipSlot
}

function scoreGearCandidate(candidate: GearCandidate): number {
  const def = getItemDef(makeItemVariant(candidate.defId, candidate.quality))
  if (!def) return 0
  const extras =
    QUALITY_SCORE_BONUS[candidate.quality] + candidate.star * 9 + candidate.refine * 18
  if (candidate.slot === 'weapon') {
    return (def.atkBonus ?? 0) + (def.strBonus ?? 0) + extras
  }
  return (def.dr ?? 0) * 300 + (def.defBonus ?? 0) + (def.atkBonus ?? 0) + (def.strBonus ?? 0) + extras
}

function collectGearCandidates(armory: ArmoryState, player: PlayerState): GearCandidate[] {
  const candidates: GearCandidate[] = []
  for (const item of armory.items) {
    const def = getItemDef(item.defId)
    if (!def || def.category !== 'gear' || !def.slot) continue
    candidates.push({
      uid: item.uid,
      legacyKey: null,
      defId: item.defId,
      quality: item.quality,
      star: item.star ?? 0,
      refine: item.nurtureStage ?? 0,
      variantId: item.variantId ?? null,
      slot: def.slot
    })
  }
  // Backward compatibility: legacy gear still sitting in player.inventory.
  for (const [key, qty] of Object.entries(player.inventory ?? {})) {
    if (!qty || qty <= 0) continue
    const def = getItemDef(key)
    if (!def || def.category !== 'gear' || !def.slot) continue
    const parsed = parseItemVariant(key)
    candidates.push({
      uid: null,
      legacyKey: key,
      defId: parsed.baseId,
      quality: parsed.quality,
      star: 0,
      refine: 0,
      variantId: null,
      slot: def.slot
    })
  }
  return candidates
}

export function equipBestGear(armory: ArmoryState, player: PlayerState): ArmoryOpResult {
  const candidates = collectGearCandidates(armory, player)
  const preset = getActivePreset(armory)
  let changedSlots = 0

  for (const slot of EQUIP_SLOT_ORDER) {
    let best: GearCandidate | null = null
    let bestScore = -Infinity
    for (const candidate of candidates) {
      if (candidate.slot !== slot) continue
      const score = scoreGearCandidate(candidate)
      if (score > bestScore) {
        bestScore = score
        best = candidate
      }
    }
    if (!best) continue
    const targetKey = best.legacyKey ?? makeItemVariant(best.defId, best.quality)
    if (slot === 'weapon') {
      const targetCore = best.uid
      const currentCore = preset.coreWeaponUid
      const currentKey = player.equipment.weapon ?? null
      if (currentCore === targetCore && currentKey === targetKey) continue
      preset.coreWeaponUid = targetCore
      if (targetCore) {
        preset.gridUids = preset.gridUids.map((g) => (g === targetCore ? null : g))
      }
      player.equipment.weapon = targetKey
      changedSlots += 1
    } else {
      if (player.equipment[slot] === targetKey) continue
      player.equipment[slot] = targetKey
      changedSlots += 1
    }
  }

  if (changedSlots === 0) {
    return emptyResult(true, '当前已是最佳配装', 'current loadout is already best')
  }
  const zh = `已一键换装 ${changedSlots} 个槽位`
  const ops = `equipped best gear in ${changedSlots} slots`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}

export function equipSlotGear(
  armory: ArmoryState,
  player: PlayerState,
  slot: EquipSlot,
  uid: string | null
): ArmoryOpResult {
  if (!EQUIP_SLOT_ORDER.includes(slot)) {
    return emptyResult(false, '槽位无效', 'invalid slot')
  }
  const label = EQUIP_SLOT_LABEL[slot]
  if (uid === null) {
    if (slot === 'weapon') {
      getActivePreset(armory).coreWeaponUid = null
      player.equipment.weapon = null
    } else {
      player.equipment[slot] = null
    }
    return emptyResult(true, `已卸下${label.zh}`, `unequipped ${label.ops}`)
  }
  const item = findArmoryItem(armory, uid)
  if (!item) return emptyResult(false, '装备不存在', 'item not found')
  const def = getItemDef(item.defId)
  if (!def || def.category !== 'gear' || def.slot !== slot) {
    return emptyResult(false, `该装备不适配${label.zh}槽位`, `gear does not fit ${label.ops} slot`)
  }
  if (slot === 'weapon') {
    const res = setCoreWeapon(armory, uid)
    if (res.ok) player.equipment.weapon = makeItemVariant(item.defId, item.quality)
    return res
  }
  player.equipment[slot] = makeItemVariant(item.defId, item.quality)
  return emptyResult(
    true,
    `已穿戴 ${getArmoryItemName(item, false)}`,
    `equipped ${getArmoryItemName(item, true)}`
  )
}

const AUTO_GRID_WEIGHTS: Record<
  AutoGridStrategy,
  Partial<Record<ReturnType<typeof getGridSkillForGear>['kind'], number>>
> = {
  dps: {
    atk: 1.6,
    crit: 1.25,
    doubleStrike: 1.15,
    shieldBreak: 0.9,
    haste: 0.45,
    regen: 0.15,
    dr: 0.15,
    loot: 0
  },
  tank: {
    dr: 3.0,
    regen: 2.1,
    shieldBreak: 2.4,
    crit: 0.4,
    doubleStrike: 0.4,
    atk: 0.25,
    haste: 0.2,
    loot: 0
  },
  speed: {
    haste: 3.0,
    loot: 2.6,
    doubleStrike: 0.7,
    crit: 0.5,
    atk: 0.35,
    dr: 0.2,
    regen: 0.2,
    shieldBreak: 0.15
  }
}

const AUTO_GRID_LABEL: Record<AutoGridStrategy, { zh: string; ops: string }> = {
  dps: { zh: '攻伐', ops: 'dps' },
  tank: { zh: '生存', ops: 'tank' },
  speed: { zh: '挂机', ops: 'haste' }
}

export function autoBuildGrid(
  armory: ArmoryState,
  strategy: AutoGridStrategy
): ArmoryOpResult {
  if (!AUTO_GRID_WEIGHTS[strategy]) {
    return emptyResult(false, '无效组盘策略', 'invalid auto_grid strategy')
  }
  const preset = getActivePreset(armory)
  const weights = AUTO_GRID_WEIGHTS[strategy]
  const pool = armory.items
    .filter((it) => it.uid !== preset.coreWeaponUid)
    .map((it) => {
      const skill = getGridSkillForGear(it.defId, it.variantId)
      const cap = getSkillLevelCap(it.quality, it.star)
      const level = Math.max(1, Math.min(cap, Math.floor(it.skillLv || 1)))
      const value = level * skill.perLevel
      const weight = weights[skill.kind] ?? 0.05
      // Mild diversity preference: zones multiply, so spread across normal/magna/ex.
      const zoneMul = skill.zone === 'ex' ? 1.12 : 1
      return {
        item: it,
        zone: skill.zone,
        baseScore: value * weight * zoneMul + level * 0.0001
      }
    })

  const chosen: string[] = []
  const pickedZones = new Set<string>()
  const remaining = pool.slice()
  while (chosen.length < GRID_SLOT_COUNT && remaining.length > 0) {
    let bestIdx = -1
    let bestScore = -Infinity
    for (let i = 0; i < remaining.length; i++) {
      const entry = remaining[i]
      const zoneBoost = pickedZones.has(entry.zone) ? 1 : 1.35
      const score = entry.baseScore * zoneBoost
      if (score > bestScore) {
        bestScore = score
        bestIdx = i
      }
    }
    if (bestIdx < 0) break
    const [picked] = remaining.splice(bestIdx, 1)
    chosen.push(picked.item.uid)
    pickedZones.add(picked.zone)
  }

  preset.gridUids = Array.from({ length: GRID_SLOT_COUNT }, (_, i) => chosen[i] ?? null)
  const label = AUTO_GRID_LABEL[strategy]
  const zh = `自动组盘（${label.zh}）：已配置 ${chosen.length}/${GRID_SLOT_COUNT} 盘位`
  const ops = `auto_grid (${label.ops}): ${chosen.length}/${GRID_SLOT_COUNT} slots configured`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}

export function sanitizeArmoryIndex(armory: ArmoryState): void {
  if (![0, 1, 2].includes(armory.activePresetIndex)) armory.activePresetIndex = 0
  armory.guardians = normalizeGuardians(armory.guardians)
  armory.kin = normalizeKinList(armory.kin)
  armory.goldPityCount = Math.max(0, Math.floor(Number(armory.goldPityCount) || 0))
  for (const item of armory.items) {
    item.star = Math.max(0, Math.min(MAX_STAR, Math.floor(item.star || 0)))
    const cap = getSkillLevelCap(item.quality, item.star)
    item.skillLv = Math.max(1, Math.min(cap, Math.floor(item.skillLv || 1)))
    item.skillXp = Math.max(0, Math.floor(item.skillXp || 0))
  }
  armory.presets = armory.presets.slice(0, MAX_PRESET_COUNT)
  while (armory.presets.length < MAX_PRESET_COUNT) {
    armory.presets.push(createPreset(armory.presets.length))
  }
  for (const preset of armory.presets) {
    if (!Array.isArray(preset.gridUids)) preset.gridUids = []
    while (preset.gridUids.length < GRID_SLOT_COUNT) preset.gridUids.push(null)
    preset.gridUids = preset.gridUids.slice(0, GRID_SLOT_COUNT).map((v) => (typeof v === 'string' ? v : null))
    if (!Array.isArray(preset.discipleIds)) preset.discipleIds = []
    if (preset.guardianId) {
      const gid = preset.guardianId
      if (!getGuardianDef(gid) || !armory.guardians[gid as keyof typeof armory.guardians]?.unlocked) {
        preset.guardianId = null
      }
    }
  }
  normalizeKinAssignments(armory)
}
