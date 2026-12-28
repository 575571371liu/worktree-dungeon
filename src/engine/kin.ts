import { getRealmTierIndex } from '../content/combat'
import type {
  ArmoryState,
  KinMember,
  KinPath,
  KinRole,
  LoadoutPreset,
  PlayerState,
  WorktreeRecord
} from '../protocol'

export const MAX_KIN_RECRUITS = 3
export const MAX_KIN_MEMBERS = 60
export const KIN_RECRUIT_COST = 150
export const KIN_STATION_ROLES: KinRole[] = ['station_farm', 'station_smithing', 'station_alchemy']
export const KIN_ROLE_LIST: KinRole[] = [
  'idle',
  'station_farm',
  'station_smithing',
  'station_alchemy',
  'assist',
  'disciple'
]
export const KIN_PATH_LIST: KinPath[] = ['atk', 'shield', 'heal', 'break']
export const KIN_MAX_DISCIPLES = 3
export const KIN_MAX_ASSIST = 1
export const STATION_CAPS_BY_REALM: readonly number[] = [1, 2, 3, 4, 5]

export type KinNote = { text: string; opsText: string }

export type KinOpResult = {
  ok: boolean
  zhMessage: string
  opsMessage: string
  logs: KinNote[]
}

export type KinBonuses = {
  assistNormalAura: number
  assistMagnaAura: number
  assistAtkBonus: number
  farmGrowthBonus: number
  farmYieldBonus: number
  smithingSpeedBonus: number
  alchemySpeedBonus: number
  preserveBonus: number
}

export const KIN_ROLE_META: Record<KinRole, { zh: string; ops: string }> = {
  idle: { zh: '待命', ops: 'idle' },
  station_farm: { zh: '派驻农场', ops: 'station_cron' },
  station_smithing: { zh: '派驻锻造', ops: 'station_build' },
  station_alchemy: { zh: '派驻炼金', ops: 'station_compile' },
  assist: { zh: '副手光环', ops: 'assist' },
  disciple: { zh: '出战队友', ops: 'worker_pod' }
}

export const KIN_PATH_META: Record<KinPath, { zh: string; ops: string }> = {
  atk: { zh: '攻击', ops: 'atk' },
  shield: { zh: '护盾', ops: 'shield' },
  heal: { zh: '治疗', ops: 'heal' },
  break: { zh: '破盾', ops: 'break' }
}

export function computeKinAuraStrength(focusMinutes: number, chestsEarned: number): number {
  const minutes = Math.max(0, Number.isFinite(focusMinutes) ? focusMinutes : 0)
  const chests = Math.max(0, Number.isFinite(chestsEarned) ? chestsEarned : 0)
  const value = minutes + chests * 15
  return Math.min(0.3, 0.02 + (0.28 * value) / (value + 120))
}

export function getStationCapByCombatLevel(combatLevel: number): number {
  const idx = getRealmTierIndex(combatLevel)
  return STATION_CAPS_BY_REALM[Math.max(0, Math.min(STATION_CAPS_BY_REALM.length - 1, idx))]
}

function sanitizeSlug(name: string): string {
  const slug = String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18)
  return slug
}

function uniqueOpsName(armory: ArmoryState, base: string): string {
  const used = new Set((armory.kin ?? []).map((k) => k.opsName))
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base}_${n}`)) n += 1
  return `${base}_${n}`
}

function pathFromKey(key: string, index: number): KinPath {
  let sum = 0
  for (let i = 0; i < key.length; i++) sum = (sum + key.charCodeAt(i) * (i + 7)) % 9973
  if (sum === 0) return KIN_PATH_LIST[index % KIN_PATH_LIST.length]
  return KIN_PATH_LIST[sum % KIN_PATH_LIST.length]
}

export function getRecruitCount(armory: ArmoryState): number {
  return (armory.kin ?? []).filter((k) => k.id.startsWith('kin_recruit_')).length
}

function trimKinList(armory: ArmoryState): void {
  if (!Array.isArray(armory.kin)) armory.kin = []
  if (armory.kin.length <= MAX_KIN_MEMBERS) return
  const removable = armory.kin.filter((k) => k.role === 'idle')
  while (armory.kin.length > MAX_KIN_MEMBERS && removable.length > 0) {
    const victim = removable.pop()
    if (!victim) break
    armory.kin = armory.kin.filter((k) => k.id !== victim.id)
  }
  while (armory.kin.length > MAX_KIN_MEMBERS) {
    const victim = armory.kin.pop()
    if (!victim) break
    for (const preset of armory.presets) {
      if (preset.assistKinId === victim.id) preset.assistKinId = null
      preset.discipleIds = preset.discipleIds.filter((id) => id !== victim.id)
    }
  }
}

export function createArchiveKin(armory: ArmoryState, record: WorktreeRecord): KinMember {
  if (!Array.isArray(armory.kin)) armory.kin = []
  const archivedCount = armory.kin.filter((k) => !k.id.startsWith('kin_recruit_')).length
  let id = `kin_arch_${archivedCount + 1}`
  let nextIdSuffix = archivedCount + 2
  const existingIds = new Set(armory.kin.map((k) => k.id))
  while (existingIds.has(id)) {
    id = `kin_arch_${nextIdSuffix}`
    nextIdSuffix += 1
  }
  const slug = sanitizeSlug(record.name)
  const opsName = uniqueOpsName(armory, slug ? `replica_${slug}` : `replica_${archivedCount + 1}`)
  const focusMinutes = Math.max(0, Math.round(record.focusMinutes || 0))
  const chestsEarned = Math.max(0, Math.floor(record.chestsEarned || 0))
  const member: KinMember = {
    id,
    name: record.name || `伙伴 ${archivedCount + 1}`,
    opsName,
    focusMinutes,
    chestsEarned,
    path: pathFromKey(record.workspaceListId || record.name || id, archivedCount),
    role: 'idle',
    auraStrength: computeKinAuraStrength(focusMinutes, chestsEarned)
  }
  armory.kin.push(member)
  trimKinList(armory)
  return member
}

export function recruitKin(armory: ArmoryState, player: PlayerState): KinOpResult {
  if (!Array.isArray(armory.kin)) armory.kin = []
  const count = getRecruitCount(armory)
  if (count >= MAX_KIN_RECRUITS) {
    return {
      ok: false,
      zhMessage: '佣兵已招满（最多 3 名）',
      opsMessage: 'replica recruit cap reached (3)',
      logs: []
    }
  }
  if (player.spiritStones < KIN_RECRUIT_COST) {
    return {
      ok: false,
      zhMessage: `金币不足（需要 ${KIN_RECRUIT_COST}）`,
      opsMessage: `credits insufficient (need ${KIN_RECRUIT_COST})`,
      logs: []
    }
  }
  player.spiritStones -= KIN_RECRUIT_COST
  const index = count + 1
  const opsName = uniqueOpsName(armory, `replica_recruit_${index}`)
  const focusMinutes = 10
  const member: KinMember = {
    id: `kin_recruit_${index}`,
    name: `招募佣兵 ${index}`,
    opsName,
    focusMinutes,
    chestsEarned: 0,
    path: KIN_PATH_LIST[count % KIN_PATH_LIST.length],
    role: 'idle',
    auraStrength: computeKinAuraStrength(focusMinutes, 0)
  }
  armory.kin.push(member)
  const zh = `招募佣兵：${member.name}（-${KIN_RECRUIT_COST}金币，职业 ${KIN_PATH_META[member.path].zh}）`
  const ops = `recruited ${opsName} (-${KIN_RECRUIT_COST} credits, path ${KIN_PATH_META[member.path].ops})`
  return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
}

function clearKinFromPresets(armory: ArmoryState, kinId: string): void {
  for (const preset of armory.presets) {
    if (preset.assistKinId === kinId) preset.assistKinId = null
    preset.discipleIds = (preset.discipleIds ?? []).filter((id) => id !== kinId)
  }
}

function getActivePreset(armory: ArmoryState): LoadoutPreset {
  return armory.presets[armory.activePresetIndex] ?? armory.presets[0]
}

export function setKinRole(
  armory: ArmoryState,
  kinId: string,
  role: KinRole,
  combatLevel: number
): KinOpResult {
  if (!Array.isArray(armory.kin)) armory.kin = []
  const member = armory.kin.find((k) => k.id === kinId)
  if (!member) return { ok: false, zhMessage: '伙伴不存在', opsMessage: 'replica not found', logs: [] }
  if (!KIN_ROLE_LIST.includes(role)) {
    return { ok: false, zhMessage: '职责非法', opsMessage: 'invalid role', logs: [] }
  }
  const preset = getActivePreset(armory)
  if (!preset) return { ok: false, zhMessage: '编成预设不存在', opsMessage: 'preset unavailable', logs: [] }
  if (!Array.isArray(preset.discipleIds)) preset.discipleIds = []

  if (role === 'idle') {
    member.role = 'idle'
    clearKinFromPresets(armory, kinId)
    return {
      ok: true,
      zhMessage: `${member.name} 已转为待命`,
      opsMessage: `${member.opsName} is idle`,
      logs: []
    }
  }

  if (role === 'assist') {
    for (const other of armory.kin) {
      if (other.id !== kinId && other.role === 'assist') {
        other.role = 'idle'
        clearKinFromPresets(armory, other.id)
      }
    }
    clearKinFromPresets(armory, kinId)
    member.role = 'assist'
    preset.assistKinId = kinId
    const zh = `${member.name} 就任副手光环（光环 +${Math.round(member.auraStrength * 100)}%）`
    const ops = `${member.opsName} assigned assist (aura +${Math.round(member.auraStrength * 100)}%)`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  if (role === 'disciple') {
    const already = preset.discipleIds.includes(kinId)
    if (!already && preset.discipleIds.length >= KIN_MAX_DISCIPLES) {
      return {
        ok: false,
        zhMessage: '出战队友已满（最多 3 位）',
        opsMessage: 'worker_pod slots full (max 3)',
        logs: []
      }
    }
    for (const p of armory.presets) {
      if (p.assistKinId === kinId) p.assistKinId = null
      if (p !== preset) p.discipleIds = (p.discipleIds ?? []).filter((id) => id !== kinId)
    }
    member.role = 'disciple'
    if (!preset.discipleIds.includes(kinId)) preset.discipleIds.push(kinId)
    const zh = `${member.name} 编入出战队友（职业：${KIN_PATH_META[member.path].zh}）`
    const ops = `${member.opsName} assigned worker_pod (path ${KIN_PATH_META[member.path].ops})`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  // Station roles
  if (KIN_STATION_ROLES.includes(role)) {
    const cap = getStationCapByCombatLevel(combatLevel)
    const stationed = armory.kin.filter(
      (k) => k.id !== kinId && KIN_STATION_ROLES.includes(k.role)
    ).length
    if (stationed >= cap) {
      return {
        ok: false,
        zhMessage: `派驻上限已满（当前等级 ${cap} 位）`,
        opsMessage: `station cap reached (${cap})`,
        logs: []
      }
    }
    clearKinFromPresets(armory, kinId)
    member.role = role
    for (const p of armory.presets) {
      if (p.assistKinId === kinId) p.assistKinId = null
    }
    const meta = KIN_ROLE_META[role]
    const zh = `${member.name} 转为${meta.zh}（加成 +${Math.round(member.auraStrength * 100)}%）`
    const ops = `${member.opsName} set to ${meta.ops} (+${Math.round(member.auraStrength * 100)}%)`
    return { ok: true, zhMessage: zh, opsMessage: ops, logs: [{ text: zh, opsText: ops }] }
  }

  return { ok: false, zhMessage: '职责非法', opsMessage: 'invalid role', logs: [] }
}

export function normalizeKinList(raw: unknown): KinMember[] {
  if (!Array.isArray(raw)) return []
  const result: KinMember[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue
    let member: KinMember | null = null
    if (Array.isArray(entry)) {
      const id = String(entry[0] ?? '')
      if (!id) continue
      member = {
        id,
        name: String(entry[1] ?? id),
        opsName: String(entry[2] ?? 'replica'),
        focusMinutes: Math.max(0, Number(entry[3]) || 0),
        chestsEarned: Math.max(0, Math.floor(Number(entry[4]) || 0)),
        path: KIN_PATH_LIST.includes(entry[5] as KinPath) ? (entry[5] as KinPath) : 'atk',
        role: KIN_ROLE_LIST.includes(entry[6] as KinRole) ? (entry[6] as KinRole) : 'idle',
        auraStrength: Math.max(
          0,
          Math.min(0.3, Number.isFinite(Number(entry[7])) ? Number(entry[7]) : 0.02)
        )
      }
    } else {
      const obj = entry as Record<string, unknown>
      const id = String(obj.id ?? '')
      if (!id) continue
      member = {
        id,
        name: String(obj.name ?? id),
        opsName: String(obj.opsName ?? 'replica'),
        focusMinutes: Math.max(0, Number(obj.focusMinutes) || 0),
        chestsEarned: Math.max(0, Math.floor(Number(obj.chestsEarned) || 0)),
        path: KIN_PATH_LIST.includes(obj.path as KinPath) ? (obj.path as KinPath) : 'atk',
        role: KIN_ROLE_LIST.includes(obj.role as KinRole) ? (obj.role as KinRole) : 'idle',
        auraStrength: Math.max(
          0,
          Math.min(0.3, Number.isFinite(Number(obj.auraStrength)) ? Number(obj.auraStrength) : 0.02)
        )
      }
    }
    if (!member || seen.has(member.id)) continue
    seen.add(member.id)
    result.push(member)
    if (result.length >= MAX_KIN_MEMBERS) break
  }
  return result
}

export function normalizeKinAssignments(armory: ArmoryState): void {
  if (!Array.isArray(armory.kin)) armory.kin = []
  const validIds = new Set(armory.kin.map((k) => k.id))
  const assistRoles = new Set<string>()
  const discipleOwners = new Map<string, number>()
  for (const member of armory.kin) {
    if (member.role === 'assist' && !assistRoles.has(member.id)) {
      assistRoles.add(member.id)
    } else if (member.role === 'assist') {
      member.role = 'idle'
    } else if (member.role === 'disciple') {
      discipleOwners.set(member.id, -1)
    }
  }
  // Keep at most one assist globally and at most one preset owner per disciple.
  let assistTaken: string | null = null
  armory.presets.forEach((preset, presetIndex) => {
    if (!Array.isArray(preset.discipleIds)) preset.discipleIds = []
    preset.discipleIds = preset.discipleIds.filter((id) => {
      if (!validIds.has(id)) return false
      const member = armory.kin.find((k) => k.id === id)
      if (!member || member.role !== 'disciple') return false
      const owner = discipleOwners.get(id)
      if (owner !== undefined && owner !== -1 && owner !== presetIndex) return false
      discipleOwners.set(id, presetIndex)
      return true
    })
    preset.discipleIds = [...new Set(preset.discipleIds)].slice(0, KIN_MAX_DISCIPLES)
    if (preset.assistKinId) {
      const member = armory.kin.find((k) => k.id === preset.assistKinId)
      if (!member || member.role !== 'assist' || assistTaken !== null) {
        preset.assistKinId = null
      } else {
        assistTaken = preset.assistKinId
      }
    }
  })
  for (const member of armory.kin) {
    if (member.role === 'assist' && member.id !== assistTaken) {
      member.role = 'idle'
    }
  }
  trimKinList(armory)
}

export function getKinBonuses(armory: ArmoryState | undefined): KinBonuses {
  const total: KinBonuses = {
    assistNormalAura: 0,
    assistMagnaAura: 0,
    assistAtkBonus: 0,
    farmGrowthBonus: 0,
    farmYieldBonus: 0,
    smithingSpeedBonus: 0,
    alchemySpeedBonus: 0,
    preserveBonus: 0
  }
  if (!armory?.kin) return total
  for (const member of armory.kin) {
    const s = Math.max(0, Math.min(0.3, member.auraStrength || 0))
    switch (member.role) {
      case 'assist':
        total.assistNormalAura += s
        total.assistMagnaAura += s
        total.assistAtkBonus += s
        break
      case 'station_farm':
        total.farmGrowthBonus += s
        total.farmYieldBonus += s * 0.5
        break
      case 'station_smithing':
        total.smithingSpeedBonus += s
        total.preserveBonus += s * 0.25
        break
      case 'station_alchemy':
        total.alchemySpeedBonus += s
        total.preserveBonus += s * 0.25
        break
      default:
        break
    }
  }
  return total
}

export function getActiveDisciples(armory: ArmoryState | undefined): KinMember[] {
  if (!armory?.kin) return []
  const preset = armory.presets?.[armory.activePresetIndex] ?? armory.presets?.[0]
  if (!preset) return []
  const result: KinMember[] = []
  for (const id of preset.discipleIds ?? []) {
    const member = armory.kin.find((k) => k.id === id)
    if (member && member.role === 'disciple') result.push(member)
  }
  return result.slice(0, KIN_MAX_DISCIPLES)
}

export function getKinAssignedCounts(armory: ArmoryState): {
  assist: number
  disciples: number
  stationed: number
} {
  const kin = armory.kin ?? []
  return {
    assist: kin.filter((k) => k.role === 'assist').length,
    disciples: kin.filter((k) => k.role === 'disciple').length,
    stationed: kin.filter((k) => KIN_STATION_ROLES.includes(k.role)).length
  }
}
