import { getItemDef, getItemDisplayName, getSalvageOutput, makeItemVariant } from '../content/items'
import { getGuardianDef } from '../content/guardians'
import type { ArmoryItem, ArmoryState, LoadoutPreset, PlayerState, QualityTier } from '../protocol'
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
  logs: BilingualNote[]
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

function emptyResult(ok: boolean, zhMessage: string, opsMessage: string, logs: BilingualNote[] = []): ArmoryOpResult {
  return { ok, zhMessage, opsMessage, logs }
}

export function addGearToArmory(
  armory: ArmoryState,
  player: PlayerState,
  gear: GearInput,
  _now: number = Date.now()
): AddGearResult {
  const baseDef = getItemDef(gear.defId)
  if (!baseDef || baseDef.category !== 'gear') {
    return { item: null, overflowed: false, logs: [] }
  }
  registerCodexEntry(player, 'gear', baseDef.baseId)

  if (armory.items.length >= ARMORY_CAPACITY) {
    const out = applySalvageToPlayer(player, gear.defId, gear.quality)
    const nameZh = getItemDisplayName(makeItemVariant(gear.defId, gear.quality), false)
    const nameOps = getItemDisplayName(makeItemVariant(gear.defId, gear.quality), true)
    if (!out) {
      return { item: null, overflowed: true, logs: [] }
    }
    const parts = formatSalvageParts(out)
    const note: BilingualNote = {
      text: `武器库已满(${ARMORY_CAPACITY})，${nameZh} 自动分解：${parts.zh}`,
      opsText: `armory full (${ARMORY_CAPACITY}), ${nameOps} auto-salvaged: ${parts.ops}`
    }
    return { item: null, overflowed: true, logs: [note] }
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
