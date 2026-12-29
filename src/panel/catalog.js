export const TAB_DEFS = [
  { id: 'battle', zh: '战斗', ops: 'Bench' },
  { id: 'grid', zh: '编成', ops: 'Grid' },
  { id: 'forge', zh: '工坊', ops: 'Build' },
  { id: 'gacha', zh: '祈愿', ops: 'Queue' },
  { id: 'vault', zh: '仓库', ops: 'Vault' }
]

export const MAT_LABELS = {
  basic: { zh: '基础碎屑', ops: 'base_unit' },
  lord_core: { zh: '领主核心', ops: 'lord_core' },
  dragon_core: { zh: '巨龙之核', ops: 'drg_core' },
  soul: { zh: '风暴精髓', ops: 'adv_core' },
  ancient_core: { zh: '古龙之核', ops: 'anc_core' },
  awakening_stone: { zh: '觉醒石', ops: 'tune_tok' },
  awakening_fragment: { zh: '觉醒碎屑', ops: 'tune_frag' },
  genesis_core: { zh: '创世之核', ops: 'gen_core' },
  endless_core: { zh: '无尽之核', ops: 'end_core' },
  weapon_scrap: { zh: '武器碎片', ops: 'scrap' },
  weapon_stone: { zh: '万能突破石', ops: 'wpn_tok' },
  summon_stone: { zh: '召唤突破石', ops: 'smn_tok' },
  gem_core: { zh: '词条核心', ops: 'mod_core' }
}

export const BUFF_LABELS = {
  atk_up: { zh: '攻击提升', ops: 'atk_up' },
  shield_buff: { zh: '护甲增益', ops: 'arm_up' },
  boost: { zh: '强化', ops: 'boost' },
  burn: { zh: '灼烧', ops: 'burn' },
  regen: { zh: '再生', ops: 'regen' }
}

export const GEM2_OPTIONS = [
  { id: 'highHp', zh: '满血加成', ops: 'high_hp' },
  { id: 'lowHp', zh: '残血加成', ops: 'low_hp' },
  { id: 'perTurn', zh: '回合叠伤', ops: 'per_turn' },
  { id: 'lowHpDefense', zh: '残血减伤', ops: 'low_def' }
]

export const OMEN_RULE_LABELS = {
  hits: { zh: '攻击次数', ops: 'hits' },
  damage: { zh: '造成伤害', ops: 'dmg' },
  burstChain: { zh: '连锁必杀', ops: 'chain' },
  dispel: { zh: '驱散增益', ops: 'dispel' }
}

export const AUTO_GRID_MODES = [
  { id: 'dps', zh: '输出', ops: 'DPS' },
  { id: 'crit', zh: '暴击', ops: 'Crit' },
  { id: 'tank', zh: '生存', ops: 'Tank' },
  { id: 'ougi', zh: '必杀', ops: 'Burst' }
]

export const AWAKE_PATHS = [
  { id: 'attack', zh: '攻', ops: 'ATK' },
  { id: 'defense', zh: '防', ops: 'DEF' },
  { id: 'multi', zh: '连击', ops: 'HIT' }
]

export const SALVAGE_TIERS = [
  { id: 'off', zh: '关', ops: 'Off' },
  { id: 'r', zh: 'R', ops: 'R' },
  { id: 'sr', zh: 'SR及以下', ops: 'SR-' }
]

export function tr(opsMode, zh, ops) {
  return opsMode ? ops : zh
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function pct(v) {
  return `${Math.round((Number(v) || 0) * 100)}%`
}

export function fmtNum(n) {
  const num = Number(n) || 0
  if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`
  if (num >= 10000) return `${(num / 1000).toFixed(1)}K`
  return String(Math.round(num))
}

export function labelOf(def, opsMode, fallback = '') {
  if (!def) return fallback
  return opsMode ? (def.opsName || def.id || fallback) : (def.name || def.id || fallback)
}

export function matLabel(id, opsMode) {
  const meta = MAT_LABELS[id]
  if (meta) return opsMode ? meta.ops : meta.zh
  return id
}

export function buffLabel(id, opsMode) {
  const meta = BUFF_LABELS[id]
  if (meta) return opsMode ? meta.ops : meta.zh
  return id
}

export function renderPips(current, max) {
  const c = Math.max(0, Math.min(max, Number(current) || 0))
  const m = Math.max(0, Number(max) || 0)
  return '●'.repeat(c) + '○'.repeat(Math.max(0, m - c))
}
