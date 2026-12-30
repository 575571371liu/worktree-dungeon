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
  gem_core: { zh: '词条核心', ops: 'mod_core' },
  stamina_tonic: { zh: '体力药剂', ops: 'energy_tonic' }
}

export const BUFF_LABELS = {
  atk_up: { zh: '攻击提升', ops: 'atk_up' },
  shield_buff: { zh: '护甲增益', ops: 'arm_up' },
  boost: { zh: '强化', ops: 'boost' },
  burn: { zh: '灼烧', ops: 'burn' },
  poison: { zh: '中毒', ops: 'poison' },
  slow: { zh: '减速', ops: 'slow' },
  blind: { zh: '致盲', ops: 'blind' },
  curse: { zh: '诅咒', ops: 'curse' },
  no_heal: { zh: '禁疗', ops: 'no_heal' },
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

export const RAID_TIER_GROUPS = [
  { tier: 0, zh: 'T0 入门教学', ops: 'T0 Tutorial' },
  { tier: 1, zh: 'T1 初阶领主', ops: 'T1 Starter Lords' },
  { tier: 2, zh: 'T2 元素试炼与巨龙', ops: 'T2 Trials & Dragon' },
  { tier: 3, zh: 'T3 中阶领主', ops: 'T3 Advanced Lords' },
  { tier: 4, zh: 'T4 六大古龙', ops: 'T4 Ancient Dragons' },
  { tier: 5, zh: 'T5 觉醒与高难', ops: 'T5 Awakened & High' },
  { tier: 6, zh: 'T6 终局与无尽', ops: 'T6 Endgame & Endless' }
]

export const ENDLESS_AFFIX_FALLBACK = [
  { id: 'iron_skin', name: '铁壁护甲', opsName: 'Iron shell' },
  { id: 'frenzy', name: '狂暴增幅', opsName: 'Surge load' },
  { id: 'ward', name: '坚固屏障', opsName: 'Dense ward' },
  { id: 'surge', name: '高频充能', opsName: 'Fast cycle' }
]

export function endlessAffixLabel(layer, catalogAffixes, opsMode) {
  const list = Array.isArray(catalogAffixes) && catalogAffixes.length > 0 ? catalogAffixes : ENDLESS_AFFIX_FALLBACK
  const safe = Math.max(1, Math.floor(Number(layer) || 1))
  const found = list[(safe - 1) % list.length]
  return opsMode ? found.opsName : found.name
}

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

const BUFF_TIPS = {
  atk_up: { zh: '攻击提升：敌方造成伤害提高 25%（可用驱散清除）', ops: 'ATK Up: +25% enemy output (dispellable)' },
  shield_buff: { zh: '护甲增益：敌方受到伤害降低 15%（可用驱散清除）', ops: 'Armor Up: -15% damage taken (dispellable)' },
  boost: { zh: '强化状态：敌方属性增幅中（可用驱散清除）', ops: 'Boosted: enemy stat boost (dispellable)' },
  burn: { zh: '灼烧：每回合结束扣除 5% 最大生命（可用净化清除）', ops: 'Burn: -5% max HP per turn (cleansable)' },
  poison: { zh: '中毒：每回合结束扣除 5% 最大生命（可用净化清除）', ops: 'Poison: -5% max HP per turn (cleansable)' },
  slow: { zh: '减速：行动受限状态（可用净化清除）', ops: 'Slow: impaired tempo (cleansable)' },
  blind: { zh: '致盲：视野受阻状态（可用净化清除）', ops: 'Blind: impaired sight (cleansable)' },
  curse: { zh: '诅咒：敌方暗属性异常状态（可用净化清除）', ops: 'Curse: dark status debuff (cleansable)' },
  no_heal: { zh: '禁疗：无法通过治疗技能回复生命（可用净化清除）', ops: 'No Heal: blocks healing skills (cleansable)' },
  regen: { zh: '再生：每回合结束自动回复生命', ops: 'Regen: restores HP each turn' }
}

export function buffTip(id, opsMode) {
  const meta = BUFF_TIPS[id]
  if (meta) return opsMode ? meta.ops : meta.zh
  return buffLabel(id, opsMode)
}

export function formatSkillBrief(effects, opsMode) {
  if (!Array.isArray(effects) || !effects.length) return ''
  let dmgHits = 0
  let dmgAmt = 0
  const tags = []
  const flushDmg = () => {
    if (dmgHits <= 0) return
    const m = Number(dmgAmt.toFixed(1))
    tags.push(dmgHits > 1 ? (opsMode ? `${dmgHits}x${m}` : `${dmgHits}段`) : (opsMode ? `${m}x` : `${m}倍`))
    dmgHits = 0
    dmgAmt = 0
  }
  for (const e of effects) {
    if (!e || !e.kind) continue
    if (e.kind === 'damage') {
      if (dmgHits > 0 && Math.abs(e.amount - dmgAmt) < 0.001) dmgHits++
      else { flushDmg(); dmgHits = 1; dmgAmt = e.amount }
      continue
    }
    flushDmg()
    const all = e.target === 'all'
    switch (e.kind) {
      case 'defenseDown': tags.push(opsMode ? `DEF-${Math.round(e.amount * 100)}%` : `破甲${Math.round(e.amount * 100)}%`); break
      case 'attackDown': tags.push(opsMode ? `ATK-${Math.round(e.amount * 100)}%` : `降攻${Math.round(e.amount * 100)}%`); break
      case 'delay': tags.push(opsMode ? `Delay-${e.amount}` : `推迟-${e.amount}`); break
      case 'extend': tags.push(opsMode ? `Max+${e.amount}` : `上限+${e.amount}`); break
      case 'dispel': tags.push(opsMode ? `Disp` : `驱散`); break
      case 'cleanse': tags.push(opsMode ? `${all ? 'All ' : ''}Clns` : `${all ? '全' : ''}净化`); break
      case 'taunt': tags.push(opsMode ? `TNT ${e.amount}T` : `嘲讽${e.amount}回`); break
      case 'endure': tags.push(opsMode ? `END` : `免死`); break
      case 'evade': tags.push(opsMode ? `EVD` : `闪避`); break
      case 'shield': tags.push(opsMode ? `${all ? 'All ' : ''}SHD` : `${all ? '全' : ''}白盾${e.amount}`); break
      case 'elemShield': tags.push(opsMode ? `EShd-${Math.round(e.amount * 100)}%` : `属盾-${Math.round(e.amount * 100)}%`); break
      case 'invincible': tags.push(opsMode ? `INV ${e.amount}T` : `无敌${e.amount}回`); break
      case 'heal': tags.push(opsMode ? `${all ? 'All ' : ''}+${Math.round(e.amount * 100)}%` : `${all ? '全' : ''}疗${Math.round(e.amount * 100)}%`); break
      case 'revive': tags.push(opsMode ? `Revive` : `复活`); break
      case 'charge': tags.push(opsMode ? `${all ? 'All ' : ''}+${e.amount}%` : `${all ? '全' : ''}+${e.amount}%`); break
    }
  }
  flushDmg()
  return tags.slice(0, 2).join('·')
}

export function renderPips(current, max) {
  const c = Math.max(0, Math.min(max, Number(current) || 0))
  const m = Math.max(0, Number(max) || 0)
  return '●'.repeat(c) + '○'.repeat(Math.max(0, m - c))
}

export const SERIES_FALLBACK = {
  lord1: { zh: '初阶领主', ops: 'Lord T1' },
  dragonkin: { zh: '龙裔', ops: 'Dragonkin' },
  seraphic: { zh: '克制神器', ops: 'Bane' },
  lord2: { zh: '高阶领主', ops: 'Lord T2' },
  ancient_dragon: { zh: '古龙共鸣', ops: 'Ancient' },
  relic: { zh: '遗物', ops: 'Relic' },
  primal: { zh: '传说', ops: 'Legend' },
  lord3: { zh: '觉醒领主', ops: 'Lord T3' },
  ultimate: { zh: '终末核心', ops: 'Ultimate' },
  type_boost: { zh: '类型特化', ops: 'Type' },
  mastery_relic: { zh: '武器精通', ops: 'Mastery' }
}

export function seriesLabel(seriesId, catalogSeries, opsMode) {
  const found = Array.isArray(catalogSeries) ? catalogSeries.find((s) => s.id === seriesId) : null
  if (found) return opsMode ? found.opsName : found.name
  const fb = SERIES_FALLBACK[seriesId]
  if (fb) return opsMode ? fb.ops : fb.zh
  return seriesId
}

export function formatWeaponStats(stats, opsMode) {
  if (!stats || typeof stats !== 'object') return '-'
  const parts = []
  const addPct = (val, zh, ops) => {
    if (val) parts.push(`${opsMode ? ops : zh}+${Math.round(val * 100)}%`)
  }
  addPct(stats.normal, '常规', 'Norm')
  addPct(stats.lord, '领主', 'Lord')
  addPct(stats.relic, '遗物', 'Relic')
  addPct(stats.highHp, '满血', 'HiHP')
  addPct(stats.lowHp, '残血', 'LoHP')
  addPct(stats.lowHpDefense, '残防', 'LoDef')
  addPct(stats.elemental, '属性', 'Elem')
  addPct(stats.perTurn, '递增', 'Turn')
  addPct(stats.crit, '暴击', 'Crit')
  addPct(stats.hp, '生命', 'HP')
  addPct(stats.cap, '上限', 'Cap')
  addPct(stats.double, '二连', 'DA')
  addPct(stats.triple, '三连', 'TA')
  addPct(stats.echo, '追伤', 'Echo')
  addPct(stats.lordAmplify, '领主放大', 'LAmp')
  if (stats.trueDamage) parts.push(`${opsMode ? 'True' : '真伤'}+${stats.trueDamage}`)
  if (stats.seraphic) parts.push(`${opsMode ? 'Bane x1.23' : '克制×1.23'}`)
  return parts.length ? parts.join(' · ') : '-'
}

export function formatSharedBonus(shared, opsMode) {
  if (!shared || typeof shared !== 'object') return '-'
  const parts = []
  if (shared.attack) parts.push(`${opsMode ? 'ATK' : '攻'}+${Math.round(shared.attack * 100)}%`)
  if (shared.hp) parts.push(`${opsMode ? 'HP' : '血'}+${Math.round(shared.hp * 100)}%`)
  if (shared.cap) parts.push(`${opsMode ? 'Cap' : '上限'}+${Math.round(shared.cap * 100)}%`)
  if (shared.drop) parts.push(`${opsMode ? 'Drop' : '掉率'}+${Math.round(shared.drop * 100)}%`)
  return parts.length ? parts.join('/') : '-'
}

export function formatSummonBrief(def, star, opsMode) {
  if (!def) return ''
  const mult = 1 + (Number(star) || 0) * 0.1
  const parts = []
  if (def.aura?.lord) parts.push(`${opsMode ? 'Lord' : '领主'}+${Math.round(def.aura.lord * mult * 100)}%`)
  if (def.aura?.normal) parts.push(`${opsMode ? 'Norm' : '常规'}+${Math.round(def.aura.normal * mult * 100)}%`)
  if (def.aura?.elemental) parts.push(`${opsMode ? 'Elem' : '属性'}+${Math.round(def.aura.elemental * mult * 100)}%`)
  if (def.sub?.cap) parts.push(`${opsMode ? 'SubCap' : '副上限'}+${Math.round(def.sub.cap * 100)}%`)
  if (def.sub?.hp) parts.push(`${opsMode ? 'SubHP' : '副血'}+${Math.round(def.sub.hp * 100)}%`)
  if (def.sub?.attack) parts.push(`${opsMode ? 'SubATK' : '副攻'}+${Math.round(def.sub.attack * 100)}%`)
  return parts.length ? parts.join('/') : '-'
}

export function formatSkillEffects(effects, opsMode) {
  if (!Array.isArray(effects) || !effects.length) return '-'
  const parts = []
  let dmgHits = 0
  let dmgPerHit = 0
  const flushDmg = () => {
    if (dmgHits <= 0) return
    const multTxt = Number(dmgPerHit.toFixed(1))
    if (dmgHits > 1) {
      parts.push(opsMode ? `${dmgHits}x ${multTxt}x load` : `${dmgHits}段×${multTxt}倍伤害`)
    } else {
      parts.push(opsMode ? `${multTxt}x load` : `${multTxt}倍伤害`)
    }
    dmgHits = 0
    dmgPerHit = 0
  }
  for (const e of effects) {
    if (!e || !e.kind) continue
    if (e.kind === 'damage') {
      if (dmgHits > 0 && Math.abs(e.amount - dmgPerHit) < 0.001) {
        dmgHits += 1
      } else {
        flushDmg()
        dmgHits = 1
        dmgPerHit = e.amount
      }
      continue
    }
    flushDmg()
    const all = e.target === 'all'
    switch (e.kind) {
      case 'defenseDown': parts.push(opsMode ? `DEF-${Math.round(e.amount * 100)}%` : `破甲${Math.round(e.amount * 100)}%`); break
      case 'attackDown': parts.push(opsMode ? `ATK-${Math.round(e.amount * 100)}%` : `降攻${Math.round(e.amount * 100)}%`); break
      case 'delay': parts.push(opsMode ? `Delay -${e.amount}` : `推迟大招-${e.amount}格`); break
      case 'extend': parts.push(opsMode ? `MaxCharge +${e.amount}` : `充能上限+${e.amount}`); break
      case 'dispel': parts.push(opsMode ? `Dispel x${e.amount}` : `驱散敌方增益×${e.amount}`); break
      case 'cleanse': parts.push(opsMode ? `${all ? 'All ' : ''}Cleanse x${e.amount}` : `${all ? '全队' : ''}净化×${e.amount}`); break
      case 'taunt': parts.push(opsMode ? `Taunt ${e.amount}T` : `嘲讽护卫${e.amount}回合`); break
      case 'endure': parts.push(opsMode ? `Endure x${e.amount}` : `免死×${e.amount}`); break
      case 'evade': parts.push(opsMode ? `Evade x${e.amount}` : `闪避护罩×${e.amount}`); break
      case 'shield': parts.push(opsMode ? `${all ? 'All ' : ''}Shield ${e.amount}` : `${all ? '全队' : '自身'}白盾${e.amount}`); break
      case 'elemShield': parts.push(opsMode ? `${all ? 'All ' : ''}ElemShd -${Math.round(e.amount * 100)}% 2T` : `${all ? '全队' : '自身'}属性盾-${Math.round(e.amount * 100)}%(2回)`); break
      case 'invincible': parts.push(opsMode ? `${all ? 'All ' : ''}Invuln ${e.amount}T` : `${all ? '全队' : '自身'}无敌盾${e.amount}回合`); break
      case 'heal': parts.push(opsMode ? `${all ? 'All ' : ''}Heal ${Math.round(e.amount * 100)}%` : `${all ? '全队' : '自身'}回血${Math.round(e.amount * 100)}%`); break
      case 'revive': parts.push(opsMode ? `Revive ${Math.round(e.amount * 100)}%` : `复活队友${Math.round(e.amount * 100)}%血`); break
      case 'charge': parts.push(opsMode ? `${all ? 'All ' : ''}Burst +${e.amount}%` : `${all ? '全队' : '自身'}必杀+${e.amount}%`); break
    }
  }
  flushDmg()
  return parts.length ? parts.join('、') : '-'
}

export function currencyLabel(currency, opsMode) {
  switch (currency) {
    case 'bronze': return opsMode ? 'Bronze' : '铜徽章'
    case 'silver': return opsMode ? 'Silver' : '银徽章'
    case 'gold': return opsMode ? 'Gold' : '金徽章'
    case 'stardust': return opsMode ? 'Dust' : '星尘'
    default: return String(currency || '')
  }
}

export function awakePathLabel(pathId, opsMode) {
  const found = AWAKE_PATHS.find((p) => p.id === pathId)
  if (found) return opsMode ? found.ops : found.zh
  return pathId ? String(pathId) : '-'
}

export function gemLabel(gemId, opsMode) {
  if (!gemId) return ''
  if (gemId === 'cap') return opsMode ? 'Cap+10%' : '伤害上限+10%'
  const found = GEM2_OPTIONS.find((g) => g.id === gemId)
  if (found) return opsMode ? found.ops : found.zh
  return String(gemId)
}

export function formatCropYield(crop, opsMode) {
  if (!crop) return ''
  const mins = Math.max(1, Math.round((crop.durationMs || 60000) / 60000))
  const outLbl =
    crop.output === 'green'
      ? (opsMode ? 'Green Rx' : '绿药')
      : crop.output === 'blue'
        ? (opsMode ? 'Blue Rx' : '蓝药')
        : matLabel(crop.output, opsMode)
  return `${mins}m ${opsMode ? '->' : '→'} ${outLbl}+${crop.amount || 1}`
}

export function simulateGridMetrics(weapons, weaponById, aura, partyUnitKinds) {
  const a = aura || { normal: 0, lord: 0, elemental: 0 }
  const out = { attack: 0, normal: 0, lord: 0, relic: 0, highHp: 0, lowHp: 0, crit: 0, hp: 0, cap: 0, trueDamage: 0, double: 0, triple: 0, echo: 0 }
  let lordAmplify = 0
  const kindCounts = {}
  for (const w of weapons) {
    if (!w) continue
    const def = weaponById.get(w[1])
    if (!def) continue
    lordAmplify += def.stats?.lordAmplify || 0
    kindCounts[def.kind] = (kindCounts[def.kind] || 0) + 1
  }
  for (const w of weapons) {
    if (!w) continue
    const [, id, star, skillLv, awakeType, awakeLv, gem2, gem3] = w
    const def = weaponById.get(id)
    if (!def) continue
    const st = def.stats || {}
    const scale = 1 + 0.03 * (skillLv - 1)
    out.attack += def.attack * (1 + star * 0.05) * (awakeType === 'attack' ? 1 + 0.01 * awakeLv : 1)
    out.normal += (st.normal || 0) * scale * (1 + (a.normal || 0))
    out.lord += (st.lord || 0) * scale * (1 + (a.lord || 0) + lordAmplify)
    out.relic += (st.relic || 0) * scale
    out.highHp += (st.highHp || 0) * scale
    out.lowHp += (st.lowHp || 0) * scale
    out.crit += (st.crit || 0) * scale * (def.series === 'lord1' || def.series === 'lord2' || def.series === 'lord3' ? 1 + (a.lord || 0) + lordAmplify : 1)
    out.hp += (st.hp || 0) * scale * (def.series === 'lord1' || def.series === 'lord2' || def.series === 'lord3' ? 1 + (a.lord || 0) + lordAmplify : def.series === 'primal' ? 1 + (a.normal || 0) : 1) + (awakeType === 'defense' ? 0.01 * awakeLv : 0)
    out.cap += st.cap || 0
    out.trueDamage += st.trueDamage || 0
    out.double += (st.double || 0) + (awakeType === 'multi' ? 0.01 * awakeLv : 0)
    out.triple += st.triple || 0
    out.echo += st.echo || 0
    if (def.series === 'ultimate' && gem2 && gem2 in out) out[gem2] += gem2 === 'perTurn' ? 0.02 : 0.1
    if (def.series === 'ultimate' && gem3 === 'cap') out.cap += 0.1
    if (def.series === 'mastery_relic') {
      const peers = Math.min(5, Math.max(0, (kindCounts[def.kind] || 1) - 1))
      if (peers > 0) {
        out.attack += def.attack * 0.04 * peers
        out.normal += 0.04 * peers * (1 + (a.normal || 0))
        out.lord += 0.04 * peers * (1 + (a.lord || 0) + lordAmplify)
        out.cap += 0.02 * peers
      }
    }
    if (def.series === 'type_boost') {
      const matched = Array.isArray(partyUnitKinds)
        ? Math.min(4, partyUnitKinds.filter((ks) => ks.includes(def.kind)).length)
        : 1
      if (matched > 0) {
        out.double += 0.04 * matched
        out.triple += 0.03 * matched
        out.cap += 0.02 * matched
      }
    }
  }
  out.crit = Math.min(1, Math.max(0, out.crit))
  out.double = Math.min(1, Math.max(0, out.double))
  out.triple = Math.min(1, Math.max(0, out.triple))
  return out
}

export function formatGridDelta(before, after, opsMode) {
  const items = []
  const pushNum = (diff, zh, ops) => {
    const d = Math.round(diff)
    if (d !== 0) items.push({ sign: d > 0 ? 'pos' : 'neg', text: `${opsMode ? ops : zh}${d > 0 ? '+' : ''}${d}` })
  }
  const pushPct = (diff, zh, ops) => {
    const d = Math.round(diff * 100)
    if (d !== 0) items.push({ sign: d > 0 ? 'pos' : 'neg', text: `${opsMode ? ops : zh}${d > 0 ? '+' : ''}${d}%` })
  }
  pushNum(after.attack - before.attack, '攻', 'ATK')
  pushPct(after.lord - before.lord, '领主', 'Lord')
  pushPct(after.normal - before.normal, '常规', 'Norm')
  pushPct(after.relic - before.relic, '遗物', 'Relic')
  pushPct(after.crit - before.crit, '暴击', 'Crit')
  pushPct(after.cap - before.cap, '上限', 'Cap')
  pushPct(after.hp - before.hp, '生命', 'HP')
  pushNum(after.trueDamage - before.trueDamage, '真伤', 'True')
  return items.slice(0, 5)
}

const ELEM_ADV = { fire: 'wind', wind: 'earth', earth: 'water', water: 'fire', light: 'dark', dark: 'light' }

export function analyzeSquadForRaid(preset, raid, gridSummary, catalog, opsMode) {
  if (!preset || !raid || !catalog) return []
  const checks = []
  const weaponsById = new Map((catalog.weapons || []).map((w) => [w.id, w]))
  const classesById = new Map((catalog.classes || []).map((c) => [c.id, c]))
  const alliesById = new Map((catalog.allies || []).map((a) => [a.id, a]))
  const classDef = classesById.get(preset.classId)
  const allyDefs = (preset.allyIds || []).map((id) => alliesById.get(id)).filter(Boolean)

  // Collect all skill effects in squad
  const allSkills = [...(classDef?.skills || []), ...allyDefs.flatMap((a) => a.skills || [])]
  const hasKind = (k) => allSkills.some((sk) => (sk.effects || []).some((e) => e.kind === k))
  const skillHits = allSkills.reduce((sum, sk) => sum + (sk.effects || []).filter((e) => e.kind === 'damage').length, 0)

  // 1. Element / Mono-element check
  const mhEl = preset._mainhandElement || null
  const squadElems = [mhEl, ...allyDefs.map((a) => a.element)].filter(Boolean)
  if (raid.monoElement) {
    const isMono = squadElems.length === 4 && new Set(squadElems).size === 1
    checks.push({
      tone: isMono ? 'good' : 'bad',
      text: isMono ? (opsMode ? 'Mono-elem OK' : '纯色校验通过') : (opsMode ? 'Needs mono-element squad' : '需4人同属性才能进本')
    })
  } else if (mhEl) {
    const advCount = squadElems.filter((el) => ELEM_ADV[el] === raid.element).length
    if (advCount >= 2) {
      checks.push({ tone: 'good', text: opsMode ? `Elem adv (${advCount}/4)` : `属性克制 (${advCount}/4)` })
    } else if (ELEM_ADV[raid.element] === mhEl) {
      checks.push({ tone: 'warn', text: opsMode ? 'Mainhand elem weak' : '主手被Boss克制' })
    }
  }

  // 2. Omen requirements
  const omens = [raid.chargeOmen, ...(raid.hpTriggers || []).map((t) => t.omen)].filter(Boolean)
  const needsDispel = omens.some((o) => o.cancelRule?.kind === 'dispel')
  const maxHitsReq = Math.max(
    raid.hitShield || 0,
    ...omens.filter((o) => o.cancelRule?.kind === 'hits').map((o) => o.cancelRule.target || 0),
    ...omens.map((o) => o.hitShield || 0)
  )
  const needsBurst = omens.some((o) => o.cancelRule?.kind === 'burstChain')
  const hasAoe = omens.some((o) => o.aoe)

  if (needsDispel) {
    const ok = hasKind('dispel') || allyDefs.some((a) => a.legendary)
    checks.push({
      tone: ok ? 'good' : 'warn',
      text: ok ? (opsMode ? 'Dispel ready' : '含驱散对策') : (opsMode ? 'Missing dispel' : '缺少驱散技能')
    })
  }
  if (maxHitsReq > 0) {
    const estTurnHits = Math.round(4 * (1 + (gridSummary?.double || 0) + (gridSummary?.triple || 0) * 1.4) * (1 + (gridSummary?.echo || 0))) + Math.min(6, Math.ceil(skillHits / 2))
    const ok = estTurnHits >= maxHitsReq
    checks.push({
      tone: ok ? 'good' : 'warn',
      text: opsMode ? `Hits ~${estTurnHits}/${maxHitsReq}` : `多段估算 ${estTurnHits}/${maxHitsReq}段`
    })
  }
  if (needsBurst) {
    const hasCharge = hasKind('charge')
    checks.push({
      tone: hasCharge ? 'good' : 'warn',
      text: hasCharge ? (opsMode ? 'Burst charge ready' : '含必杀充能') : (opsMode ? 'Consider burst charge/hold' : '建议带充能或开必杀留槽')
    })
  }
  if (hasAoe && raid.tier >= 2) {
    const hasDef = hasKind('defenseDown') || hasKind('attackDown')
    const hasSustain = hasKind('heal') || hasKind('shield') || hasKind('endure')
    checks.push({
      tone: hasDef && hasSustain ? 'good' : 'warn',
      text: hasDef && hasSustain
        ? (opsMode ? 'Debuff + sustain OK' : '破甲/续航齐备')
        : (opsMode ? 'Low sustain vs AOE' : 'Boss有全体大招，建议补护盾/回血')
    })
  }
  void weaponsById
  return checks
}

export function findDropSources(kind, id, raids) {
  if (!id || !Array.isArray(raids)) return []
  const matches = []
  for (const r of raids) {
    if (kind === 'material') {
      if (r.drops?.material === id) matches.push(r)
    } else if (kind === 'weapon') {
      const inPrimary = r.drops?.weaponId === id
      const inPool = Array.isArray(r.dropPool) && r.dropPool.some((e) => e.weaponId === id)
      if (inPrimary || inPool) matches.push(r)
    } else if (kind === 'summon') {
      if (r.summonDropId === id) matches.push(r)
    }
  }
  return matches.sort((a, b) => (a.tier || 0) - (b.tier || 0))
}
