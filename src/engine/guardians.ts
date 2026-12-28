import { getCompletedCodexSets } from './codex'
import {
  GUARDIAN_CROP_POOL,
  GUARDIAN_IDS,
  GUARDIAN_SHARD_ITEM,
  GUARDIAN_UPGRADE_CROPS,
  GUARDIANS,
  MAX_GUARDIAN_TIER,
  getGuardianDef,
  getGuardianTierValues,
  type GuardianDef
} from '../content/guardians'
import { getItemDisplayName } from '../content/items'
import type {
  ArmoryState,
  GuardianId,
  GuardianState,
  GuardiansState,
  PlayerState
} from '../protocol'

export type GuardianNote = { text: string; opsText: string }

export type GuardianOpResult = {
  ok: boolean
  zhMessage: string
  opsMessage: string
  logs: GuardianNote[]
}

export type ResolvedGuardian = {
  id: GuardianId
  def: GuardianDef
  tier: number
  values: ReturnType<typeof getGuardianTierValues>
}

export function createInitialGuardians(): GuardiansState {
  const state = {} as GuardiansState
  for (const id of GUARDIAN_IDS) {
    state[id] = {
      unlocked: id === 'flame_qilin',
      tier: 1
    }
  }
  return state
}

export function normalizeGuardians(raw: unknown): GuardiansState {
  const result = createInitialGuardians()
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return result
  const source = raw as Record<string, unknown>
  for (const id of GUARDIAN_IDS) {
    const entry = source[id]
    if (typeof entry === 'object' && entry !== null && !Array.isArray(entry)) {
      const obj = entry as Record<string, unknown>
      if (typeof obj.unlocked === 'boolean') result[id].unlocked = obj.unlocked
      const tier = Number(obj.tier)
      if (Number.isFinite(tier)) {
        result[id].tier = Math.max(1, Math.min(MAX_GUARDIAN_TIER, Math.floor(tier)))
      }
    } else if (Array.isArray(entry)) {
      if (typeof entry[0] === 'boolean') result[id].unlocked = entry[0]
      else if (typeof entry[0] === 'number') result[id].unlocked = entry[0] > 0
      const tier = Number(entry[1])
      if (Number.isFinite(tier)) {
        result[id].tier = Math.max(1, Math.min(MAX_GUARDIAN_TIER, Math.floor(tier)))
      }
    }
  }
  return result
}

export function normalizeGuardianState(guardians: GuardiansState, id: GuardianId): GuardianState {
  const entry = guardians[id]
  if (!entry) {
    const fallback = createInitialGuardians()[id]
    guardians[id] = fallback
    return fallback
  }
  entry.tier = Math.max(1, Math.min(MAX_GUARDIAN_TIER, Math.floor(entry.tier || 1)))
  return entry
}

export function findGuardianInArmory(armory: ArmoryState, id: GuardianId): GuardianState | null {
  if (!armory.guardians) armory.guardians = createInitialGuardians()
  if (!armory.guardians[id]) armory.guardians[id] = { unlocked: id === 'flame_qilin', tier: 1 }
  return armory.guardians[id]
}

export function resolveMainGuardian(armory: ArmoryState): ResolvedGuardian | null {
  const preset = armory.presets?.[armory.activePresetIndex] ?? armory.presets?.[0]
  const id = preset?.guardianId
  if (!id) return null
  const def = getGuardianDef(id)
  if (!def) return null
  const state = findGuardianInArmory(armory, def.id)
  if (!state?.unlocked) return null
  const tier = Math.max(1, Math.min(MAX_GUARDIAN_TIER, Math.floor(state.tier)))
  return { id: def.id, def, tier, values: getGuardianTierValues(def, tier) }
}

export function getGuardianAuras(armory: ArmoryState): {
  normalAura: number
  magnaAura: number
  elementBonus: number
} {
  const guardian = resolveMainGuardian(armory)
  if (!guardian) return { normalAura: 0, magnaAura: 0, elementBonus: 0 }
  return {
    normalAura: guardian.values.normalAura,
    magnaAura: guardian.values.magnaAura,
    elementBonus: guardian.values.elementBonus
  }
}

export function setMainGuardian(
  armory: ArmoryState,
  guardianId: GuardianId | null
): GuardianOpResult {
  const preset = armory.presets[armory.activePresetIndex] ?? armory.presets[0]
  if (!preset) return { ok: false, zhMessage: '编成预设不存在', opsMessage: 'preset unavailable', logs: [] }
  if (guardianId === null) {
    preset.guardianId = null
    return { ok: true, zhMessage: '已卸下主守护兽', opsMessage: 'main sidecar cleared', logs: [] }
  }
  const def = getGuardianDef(guardianId)
  if (!def) return { ok: false, zhMessage: '守护兽不存在', opsMessage: 'sidecar not found', logs: [] }
  const state = findGuardianInArmory(armory, guardianId)
  if (!state?.unlocked) {
    return { ok: false, zhMessage: '守护兽尚未解锁', opsMessage: 'sidecar locked', logs: [] }
  }
  preset.guardianId = guardianId
  const zh = `主守护兽：${def.name} ${state.tier}阶`
  const ops = `main sidecar: ${def.opsName} t${state.tier}`
  return {
    ok: true,
    zhMessage: zh,
    opsMessage: ops,
    logs: [{ text: zh, opsText: ops }]
  }
}

function checkMilestoneUnlocked(player: PlayerState, def: GuardianDef): boolean {
  if (def.unlock.dungeonClear && (player.dungeonClears ?? 0) >= 1) return true
  if (def.unlock.codexSetId) {
    return getCompletedCodexSets(player).some((set) => set.id === def.unlock.codexSetId)
  }
  return false
}

export function isGuardianUnlockEligible(
  armory: ArmoryState,
  player: PlayerState,
  guardianId: GuardianId
): { eligible: boolean; reasonZh: string; reasonOps: string } {
  const def = getGuardianDef(guardianId)
  if (!def) return { eligible: false, reasonZh: '守护兽不存在', reasonOps: 'sidecar not found' }
  const state = findGuardianInArmory(armory, guardianId)
  if (state?.unlocked) return { eligible: false, reasonZh: '守护兽已解锁', reasonOps: 'sidecar already unlocked' }
  if (checkMilestoneUnlocked(player, def)) {
    return { eligible: true, reasonZh: '达成里程碑', reasonOps: 'milestone reached' }
  }
  const shards = player.inventory[GUARDIAN_SHARD_ITEM] ?? 0
  if (def.unlock.shardCost > 0 && shards >= def.unlock.shardCost) {
    return { eligible: true, reasonZh: '徽章足够', reasonOps: 'chips sufficient' }
  }
  if (def.unlock.stoneCost > 0 && player.spiritStones >= def.unlock.stoneCost) {
    return { eligible: true, reasonZh: '金币足够', reasonOps: 'credits sufficient' }
  }
  if (def.unlock.dungeonClear) {
    return { eligible: false, reasonZh: '需通关血色地牢', reasonOps: 'requires suite_abyss clear' }
  }
  if (def.unlock.codexSetId) {
    return { eligible: false, reasonZh: '需达成图鉴里程碑', reasonOps: 'requires codex set' }
  }
  return {
    eligible: false,
    reasonZh: `需要 ${def.unlock.stoneCost} 金币或 ${def.unlock.shardCost} 守护徽章`,
    reasonOps: `requires ${def.unlock.stoneCost} credits or ${def.unlock.shardCost} chips`
  }
}

export function unlockGuardian(
  armory: ArmoryState,
  player: PlayerState,
  guardianId: GuardianId
): GuardianOpResult {
  const def = getGuardianDef(guardianId)
  if (!def) return { ok: false, zhMessage: '守护兽不存在', opsMessage: 'sidecar not found', logs: [] }
  const state = findGuardianInArmory(armory, guardianId)!
  if (state.unlocked) {
    return { ok: false, zhMessage: '守护兽已解锁', opsMessage: 'sidecar already unlocked', logs: [] }
  }

  if (checkMilestoneUnlocked(player, def)) {
    state.unlocked = true
    state.tier = 1
    const zh = `里程碑解锁守护兽：${def.name}`
    const ops = `unlocked sidecar by milestone: ${def.opsName}`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  const shards = player.inventory[GUARDIAN_SHARD_ITEM] ?? 0
  if (def.unlock.shardCost > 0 && shards >= def.unlock.shardCost) {
    const left = shards - def.unlock.shardCost
    if (left <= 0) delete player.inventory[GUARDIAN_SHARD_ITEM]
    else player.inventory[GUARDIAN_SHARD_ITEM] = left
    state.unlocked = true
    state.tier = 1
    const zh = `消耗${getItemDisplayName(GUARDIAN_SHARD_ITEM, false)}×${def.unlock.shardCost}，解锁守护兽：${def.name}`
    const ops = `consumed ${getItemDisplayName(GUARDIAN_SHARD_ITEM, true)}x${def.unlock.shardCost}, unlocked sidecar: ${def.opsName}`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  if (def.unlock.stoneCost > 0 && player.spiritStones >= def.unlock.stoneCost) {
    player.spiritStones -= def.unlock.stoneCost
    state.unlocked = true
    state.tier = 1
    const zh = `消耗${def.unlock.stoneCost}金币，契约解锁守护兽：${def.name}`
    const ops = `spent ${def.unlock.stoneCost} credits, unlocked sidecar: ${def.opsName}`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  const eligible = isGuardianUnlockEligible(armory, player, guardianId)
  return { ok: false, zhMessage: eligible.reasonZh, opsMessage: eligible.reasonOps, logs: [] }
}

export function syncGuardianUnlocks(armory: ArmoryState, player: PlayerState): GuardianId[] {
  const unlocked: GuardianId[] = []
  for (const id of GUARDIAN_IDS) {
    const state = armory.guardians?.[id]
    if (!state || state.unlocked) continue
    const def = GUARDIANS[id]
    if (checkMilestoneUnlocked(player, def)) {
      state.unlocked = true
      state.tier = 1
      unlocked.push(id)
    }
  }
  return unlocked
}

export function getGuardianUpgradeCropCost(currentTier: number): number {
  const idx = Math.max(0, Math.min(GUARDIAN_UPGRADE_CROPS.length - 1, Math.floor(currentTier) - 1))
  return GUARDIAN_UPGRADE_CROPS[idx]
}

export function countGuardianCrops(player: PlayerState): number {
  return GUARDIAN_CROP_POOL.reduce((sum, id) => sum + (player.inventory[id] ?? 0), 0)
}

function consumeGuardianCrops(player: PlayerState, amount: number): Record<string, number> {
  let remaining = amount
  const consumed: Record<string, number> = {}
  for (const id of GUARDIAN_CROP_POOL) {
    if (remaining <= 0) break
    const have = player.inventory[id] ?? 0
    if (have <= 0) continue
    const take = Math.min(have, remaining)
    const left = have - take
    if (left <= 0) delete player.inventory[id]
    else player.inventory[id] = left
    consumed[id] = take
    remaining -= take
  }
  return consumed
}

export function upgradeGuardian(
  armory: ArmoryState,
  player: PlayerState,
  guardianId: GuardianId
): GuardianOpResult {
  const def = getGuardianDef(guardianId)
  if (!def) return { ok: false, zhMessage: '守护兽不存在', opsMessage: 'sidecar not found', logs: [] }
  const state = findGuardianInArmory(armory, guardianId)!
  if (!state.unlocked) {
    return { ok: false, zhMessage: '守护兽尚未解锁', opsMessage: 'sidecar locked', logs: [] }
  }
  if (state.tier >= MAX_GUARDIAN_TIER) {
    return { ok: false, zhMessage: '守护兽已达 4 阶', opsMessage: 'sidecar at max tier', logs: [] }
  }
  const cost = getGuardianUpgradeCropCost(state.tier)
  if (countGuardianCrops(player) < cost) {
    return {
      ok: false,
      zhMessage: `作物不足（需要 ${cost} 份）`,
      opsMessage: `crops insufficient (need ${cost})`,
      logs: []
    }
  }
  const consumed = consumeGuardianCrops(player, cost)
  const oldTier = state.tier
  state.tier = Math.min(MAX_GUARDIAN_TIER, oldTier + 1)
  const newValues = getGuardianTierValues(def, state.tier)
  const oldValues = getGuardianTierValues(def, oldTier)
  const auraZh = [
    newValues.normalAura ? `常规光环 +${Math.round(oldValues.normalAura * 100)}%→+${Math.round(newValues.normalAura * 100)}%` : '',
    newValues.magnaAura ? `秘纹光环 +${Math.round(oldValues.magnaAura * 100)}%→+${Math.round(newValues.magnaAura * 100)}%` : '',
    newValues.elementBonus ? `元素伤害 +${Math.round(oldValues.elementBonus * 100)}%→+${Math.round(newValues.elementBonus * 100)}%` : ''
  ]
    .filter(Boolean)
    .join('，')
  const auraOps = [
    newValues.normalAura ? `base_mul +${Math.round(oldValues.normalAura * 100)}%->+${Math.round(newValues.normalAura * 100)}%` : '',
    newValues.magnaAura ? `boost_mul +${Math.round(oldValues.magnaAura * 100)}%->+${Math.round(newValues.magnaAura * 100)}%` : '',
    newValues.elementBonus ? `element +${Math.round(oldValues.elementBonus * 100)}%->+${Math.round(newValues.elementBonus * 100)}%` : ''
  ]
    .filter(Boolean)
    .join(', ')
  const cropText = Object.entries(consumed)
    .map(([id, qty]) => `${getItemDisplayName(id, false)}×${qty}`)
    .join(' ')
  const cropOps = Object.entries(consumed)
    .map(([id, qty]) => `${getItemDisplayName(id, true)}x${qty}`)
    .join(' ')
  const zh = `作物升阶（${cropText}）：${def.name} ${oldTier}阶→${state.tier}阶${auraZh ? `，${auraZh}` : ''}`
  const ops = `fed ${cropOps}, sidecar up: ${def.opsName} t${oldTier}->t${state.tier}${auraOps ? `, ${auraOps}` : ''}`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}
