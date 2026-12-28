import { ITEMS } from './items'

export type GridZone = 'normal' | 'magna' | 'ex'

export type GridSkillKind =
  | 'atk'
  | 'dr'
  | 'crit'
  | 'regen'
  | 'haste'
  | 'shieldBreak'
  | 'doubleStrike'
  | 'loot'

export type GridZoneMeta = {
  id: GridZone
  name: string
  opsName: string
  tagZh: string
  tagOps: string
}

export const GRID_ZONES: Record<GridZone, GridZoneMeta> = {
  normal: { id: 'normal', name: '常规', opsName: 'base_mul', tagZh: '常', tagOps: 'base' },
  magna: { id: 'magna', name: '秘纹', opsName: 'boost_mul', tagZh: '秘', tagOps: 'boost' },
  ex: { id: 'ex', name: '遗物', opsName: 'ext_mul', tagZh: '遗', tagOps: 'ext' }
}

export type GridSkillDef = {
  id: string
  zone: GridZone
  kind: GridSkillKind
  name: string
  opsName: string
  perLevel: number
  cap?: number
}

export const GRID_SKILLS: Record<string, GridSkillDef> = {
  // 常规（青铜 / 铁锻造产出）
  normal_atk: { id: 'normal_atk', zone: 'normal', kind: 'atk', name: '攻击', opsName: 'base_atk', perLevel: 0.012 },
  normal_dr: { id: 'normal_dr', zone: 'normal', kind: 'dr', name: '防护', opsName: 'base_dr', perLevel: 0.006 },
  normal_crit: { id: 'normal_crit', zone: 'normal', kind: 'crit', name: '暴击', opsName: 'base_crit', perLevel: 0.01 },
  normal_regen: { id: 'normal_regen', zone: 'normal', kind: 'regen', name: '恢复', opsName: 'base_regen', perLevel: 0.4 },
  normal_haste: { id: 'normal_haste', zone: 'normal', kind: 'haste', name: '急速', opsName: 'base_haste', perLevel: 0.02 },

  // 秘纹（秘银 / 星铁锭锻造，基础值略低，吃秘纹光环放大）
  magna_atk: { id: 'magna_atk', zone: 'magna', kind: 'atk', name: '秘纹·攻击', opsName: 'boost_atk', perLevel: 0.0102 },
  magna_dr: { id: 'magna_dr', zone: 'magna', kind: 'dr', name: '秘纹·防护', opsName: 'boost_dr', perLevel: 0.0051 },
  magna_crit: { id: 'magna_crit', zone: 'magna', kind: 'crit', name: '秘纹·暴击', opsName: 'boost_crit', perLevel: 0.0085 },
  magna_regen: { id: 'magna_regen', zone: 'magna', kind: 'regen', name: '秘纹·恢复', opsName: 'boost_regen', perLevel: 0.34 },
  magna_haste: { id: 'magna_haste', zone: 'magna', kind: 'haste', name: '秘纹·急速', opsName: 'boost_haste', perLevel: 0.017 },

  // 遗物（仅地牢宝箱掉落，不吃守护兽光环）
  ex_shieldBreak: {
    id: 'ex_shieldBreak',
    zone: 'ex',
    kind: 'shieldBreak',
    name: '遗物·破盾',
    opsName: 'ext_break',
    perLevel: 0.075,
    cap: 1
  },
  ex_doubleStrike: {
    id: 'ex_doubleStrike',
    zone: 'ex',
    kind: 'doubleStrike',
    name: '遗物·连击',
    opsName: 'ext_chain',
    perLevel: 0.02,
    cap: 0.5
  },
  ex_loot: { id: 'ex_loot', zone: 'ex', kind: 'loot', name: '遗物·寻宝', opsName: 'ext_loot', perLevel: 0.01, cap: 0.5 },
  ex_atk: { id: 'ex_atk', zone: 'ex', kind: 'atk', name: '遗物·攻击', opsName: 'ext_atk', perLevel: 0.015 }
}

export const GRID_KIND_LABELS: Record<GridSkillKind, { zh: string; ops: string }> = {
  atk: { zh: '攻击', ops: 'atk' },
  dr: { zh: '防护', ops: 'dr' },
  crit: { zh: '暴击', ops: 'crit' },
  regen: { zh: '恢复', ops: 'regen' },
  haste: { zh: '急速', ops: 'haste' },
  shieldBreak: { zh: '破盾', ops: 'break' },
  doubleStrike: { zh: '连击', ops: 'chain' },
  loot: { zh: '寻宝', ops: 'loot' }
}

export type AuxVariantDef = {
  itemId: string
  kind: GridSkillKind
}

// 锻造时可选的 0~1 个辅材，决定锻造武器的盘技变体。
export const AUX_VARIANTS: Record<string, AuxVariantDef> = {
  spirit_gem: { itemId: 'spirit_gem', kind: 'dr' },
  iron_ore: { itemId: 'iron_ore', kind: 'atk' },
  amethyst_shard: { itemId: 'amethyst_shard', kind: 'atk' },
  rejuv_herb: { itemId: 'rejuv_herb', kind: 'regen' },
  crimson_berry: { itemId: 'crimson_berry', kind: 'haste' }
}

export const AUX_VARIANT_ORDER = ['spirit_gem', 'iron_ore', 'amethyst_shard', 'rejuv_herb', 'crimson_berry'] as const

export const EX_GEAR_SKILL_KIND: Record<string, GridSkillKind> = {
  ex_breaker_spear: 'shieldBreak',
  ex_twin_blades: 'doubleStrike',
  ex_void_charm: 'loot',
  ex_chaos_sword: 'atk'
}

export function isExGear(defId: string): boolean {
  return Object.prototype.hasOwnProperty.call(EX_GEAR_SKILL_KIND, defId)
}

export function getGearZone(defId: string): GridZone {
  if (isExGear(defId)) return 'ex'
  if (defId.startsWith('amethyst_') || defId.startsWith('star_')) return 'magna'
  return 'normal'
}

export function getDefaultGridKind(defId: string): GridSkillKind {
  if (isExGear(defId)) return EX_GEAR_SKILL_KIND[defId]
  const def = ITEMS[defId]
  if (!def) return 'atk'
  if (def.slot === 'armor' || def.slot === 'helmet') return 'dr'
  if (def.slot === 'boots') return 'haste'
  if (def.slot === 'shield') return 'crit'
  if (def.slot === 'accessory') return 'regen'
  return 'atk'
}

export function resolveGridSkillId(defId: string, variantId: string | null): string {
  const zone = getGearZone(defId)
  if (zone === 'ex') {
    return `ex_${getDefaultGridKind(defId)}`
  }
  const variant = variantId ? AUX_VARIANTS[variantId] : null
  const kind = variant ? variant.kind : getDefaultGridKind(defId)
  return `${zone}_${kind}`
}

export function getGridSkillForGear(defId: string, variantId: string | null): GridSkillDef {
  const id = resolveGridSkillId(defId, variantId)
  return GRID_SKILLS[id] ?? GRID_SKILLS.normal_atk
}

export function getAuxVariantLabel(variantId: string, ops: boolean): string {
  const variant = AUX_VARIANTS[variantId]
  if (!variant) return variantId
  const label = GRID_KIND_LABELS[variant.kind]
  return ops ? label.ops : label.zh
}
