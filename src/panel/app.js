import {
  affixById,
  applyCatalog,
  areaById,
  ARMORY_CAPACITY,
  AREAS,
  armoryItemLabel,
  ASCENSION_LEVEL_REQ,
  ASCENSION_PATH_LIST,
  ASCENSION_PATHS,
  AUX_VARIANTS,
  CODEX_SETS,
  cropById,
  CROPS,
  FARM_GOLEM_COST,
  fmt,
  fmtTime,
  FORGE_QUALITY_COSTS,
  FORGE_TEMPER_COSTS,
  BOSS_READINESS,
  GRID_MAX_STAR,
  GRID_ZONES,
  BURST,
  COMBAT_CLASSES,
  ELEMENTS,
  GOLD_PITY_THRESHOLD,
  GUARDIANS,
  GUARDIAN_MAX_TIER,
  GUARDIAN_UPGRADE_CROPS,
  KIN_MAX_DISCIPLES,
  KIN_MAX_RECRUITS,
  KIN_PATHS,
  KIN_RECRUIT_COST,
  KIN_ROLE_LIST,
  KIN_ROLES,
  M3_AREAS,
  NURTURE_ELEMENT_UNLOCK_STAGE,
  NURTURE_ELEMENTS,
  NURTURE_MAX_STAGE,
  NURTURE_STAGES,
  STATION_CAPS,
  TRIBULATION_AFFIXES,
  guardianById,
  gridSkillCapOf,
  gridSkillLabel,
  gridZoneOf,
  itemDefOf,
  itemLabel,
  levelFromXp,
  POOL_CAPS,
  QUALITIES,
  recipeById,
  RECIPES,
  starLabel,
  TECHNIQUES,
  XP_TABLE
} from './catalog.js'

const orca = window.orca
const root = document.getElementById('app')

let state = null
let activeTab = 'hero' // hero | skills | combat | farm | camp
let activeSkillTab = 'mining' // mining | smithing | alchemy | woodcutting | fishing
let activeCombatSub = 'runtime' // runtime | pipeline
let selectedSeeds = {} // plotIndex -> cropId
let selectedAux = '' // smithing aux variant itemId
let selectedForgeUid = ''
let selectedForgeAux = ''
let toastTimer = null
let toastText = ''
let pingTimer = null

// Persistent DOM slots + interaction guards so 1s progress ticks never close <select> menus or swallow clicks
let slotTopbar = null
let slotTabs = null
let slotBody = null
let slotToast = null
let lastTopbarKey = ''
let lastTabsHtml = ''
let lastBodyHtml = ''
let lastToastHtml = ''
let pointerDownInBody = false
let selectOpenInBody = false
let pendingBodyRender = false

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function showToast(msg) {
  if (!msg) return
  toastText = msg
  if (toastTimer) clearTimeout(toastTimer)
  render()
  toastTimer = setTimeout(() => {
    toastText = ''
    render()
  }, 2400)
}

async function req(name, input) {
  return await orca.host.call('plugin.request', input === undefined ? { name } : { name, input })
}

async function sendAction(action) {
  try {
    const res = await req('game.action', action)
    const out = res?.output ?? res
    if (out?.snapshot) {
      state = out.snapshot
    }
    if (out?.message) {
      showToast(out.message)
    } else {
      render()
    }
  } catch (err) {
    showToast(err?.message || String(err))
  }
}

async function copyTextFallback(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return true
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(ta)
  return ok
}

async function exportSave() {
  let json = ''
  try {
    const res = await req('save.export')
    const data = res?.output ?? res
    json = JSON.stringify(data, null, 2)
  } catch (err) {
    showToast(`${t('导出失败', 'export failed')}: ${err?.message || err}`)
    return
  }

  try {
    const saved = await orca.host.call('files.saveAs', {
      suggestedName: `worktree-dungeon-save-${new Date().toISOString().slice(0, 10)}.json`,
      mimeType: 'application/json',
      data: json
    })
    if (saved?.status === 'saved') {
      showToast(t('存档已导出', 'save exported'))
      return
    }
    if (saved?.status === 'cancelled') return
    // Unsupported status -> fallback to clipboard
    await copyTextFallback(json)
    showToast(t('已复制存档 JSON 到剪贴板', 'save json copied to clipboard'))
  } catch {
    try {
      await copyTextFallback(json)
      showToast(t('saveAs 不可用，已复制存档 JSON 到剪贴板', 'save json copied to clipboard'))
    } catch (clipErr) {
      showToast(`${t('导出失败', 'export failed')}: ${clipErr?.message || clipErr}`)
    }
  }
}

async function importSaveFile(file, inputEl) {
  if (!file) return
  try {
    const text = await file.text()
    const res = await req('save.import', { json: text })
    const out = res?.output ?? res
    const ops = Boolean(state?.player?.settings?.opsDisguise)
    if (out?.ok) {
      if (out.snapshot) {
        state = out.snapshot
      }
      showToast(ops ? out.messageEn || out.message || 'save imported' : out.messageZh || out.message || '存档已导入')
      render()
    } else {
      const msg = ops ? out?.messageEn || out?.message : out?.messageZh || out?.message
      showToast(msg || t('导入失败', 'import failed'))
    }
  } catch (err) {
    showToast(`${t('导入失败', 'import failed')}: ${err?.message || err}`)
  } finally {
    if (inputEl) inputEl.value = ''
  }
}

function t(zh, ops) {
  return state?.player?.settings?.opsDisguise ? ops : zh
}

function elementLabel(element, ops) {
  const meta = element ? ELEMENTS[element] : null
  if (!meta) return t('无', 'none')
  return ops ? meta.ops : meta.zh
}

function classLabel(combatClass, ops) {
  const meta = COMBAT_CLASSES[combatClass] || COMBAT_CLASSES.melee
  return ops ? meta.ops : meta.zh
}

function kinName(member, ops) {
  if (!member) return ''
  return ops ? member.opsName : member.name
}

function kinRoleLabel(role, ops) {
  const meta = KIN_ROLES[role]
  if (!meta) return role
  return ops ? meta.ops : meta.zh
}

function kinRoleShort(role, ops) {
  const map = ops
    ? { idle: 'idle', station_farm: 'cron', station_smithing: 'build', station_alchemy: 'compile', assist: 'assist', disciple: 'pod' }
    : { idle: '待命', station_farm: '农', station_smithing: '锻', station_alchemy: '炼', assist: '副手', disciple: '出战' }
  return map[role] || role
}

function activePresetOf(armory) {
  const idx = armory?.activePresetIndex ?? 0
  return (armory?.presets || [])[idx] || { guardianId: null, assistKinId: null, discipleIds: [], gridUids: [] }
}

function guardianTierSummary(guardian, tier, ops) {
  const values = guardian.tiers?.[Math.max(0, Math.min(3, tier - 1))]
  if (!values) return ''
  const parts = []
  if (values.normalAura) parts.push(ops ? `base +${Math.round(values.normalAura * 100)}%` : `常规 +${Math.round(values.normalAura * 100)}%`)
  if (values.magnaAura) parts.push(ops ? `boost +${Math.round(values.magnaAura * 100)}%` : `秘纹 +${Math.round(values.magnaAura * 100)}%`)
  if (values.elementBonus) parts.push(ops ? `element +${Math.round(values.elementBonus * 100)}%` : `元素 +${Math.round(values.elementBonus * 100)}%`)
  if (values.summonDamageMul) parts.push(ops ? `summon x${values.summonDamageMul}` : `召唤×${values.summonDamageMul}`)
  if (values.summonShieldFrac) parts.push(ops ? `shield ${Math.round(values.summonShieldFrac * 100)}%` : `护盾${Math.round(values.summonShieldFrac * 100)}%`)
  if (values.summonHealFrac) parts.push(ops ? `heal ${Math.round(values.summonHealFrac * 100)}%` : `治疗${Math.round(values.summonHealFrac * 100)}%`)
  return parts.join(' · ')
}

function getTribulationAffixIds(layer) {
  const order = TRIBULATION_AFFIXES.map((a) => a.id)
  if (order.length === 0) return []
  const safe = Math.max(1, Math.floor(layer || 1))
  const first = order[(safe - 1) % order.length]
  if (safe >= 2 && safe % 2 === 0) {
    const second = order[safe % order.length]
    return first === second ? [first] : [first, second]
  }
  return [first]
}

function affixBadgeHtml(id, ops) {
  const affix = affixById(id)
  if (!affix) return ''
  const label = ops ? affix.nameOps : affix.nameZh
  const desc = ops ? affix.descOps : affix.descZh
  return `<span class="affix-badge" title="${esc(desc)}">${esc(label)}</span>`
}

function renderTopbar() {
  const { player, aura, stats } = state
  const ops = player.settings.opsDisguise
  let statusText = t('待命', 'idle')
  let pct = 0

  if (player.sleeping) {
    statusText = t('已休眠', 'paused')
  } else if (player.action.kind === 'skill') {
    const r = recipeById(player.action.recipeId)
    if (r) {
      const skillSpeedMap = {
        mining: stats.miningSpeedMul,
        smithing: stats.smithingSpeedMul,
        alchemy: stats.alchemySpeedMul,
        woodcutting: stats.woodcuttingSpeedMul,
        fishing: stats.fishingSpeedMul
      }
      const skillSpeed = skillSpeedMap[player.action.skill] || 1
      const effMs = Math.max(400, r.ms / Math.max(1, skillSpeed || 1))
      pct = Math.min(100, Math.round((player.action.progressMs / effMs) * 100))
      statusText = `${ops ? r.ops : r.name} ${pct}%`
    }
  } else if (player.action.kind === 'combat') {
    const a = areaById(player.action.areaId)
    statusText = a ? (ops ? a.ops : a.name) : t('战斗中', 'running')
    pct = 100
  }

  const auraPct = Math.round(aura.speedBonus * 100)
  const daoHeartPct = Math.round((stats.daoHeartBonus || 0) * 100)
  const spiritPowerPct = Math.round((stats.spiritPowerBonus || 0) * 100)
  const signalParts = []
  if (daoHeartPct > 0) signalParts.push(ops ? `c+${daoHeartPct}%` : `战+${daoHeartPct}%`)
  if (spiritPowerPct > 0) signalParts.push(ops ? `u+${spiritPowerPct}%` : `专+${spiritPowerPct}%`)
  const signalBadgeTitle = ops
    ? `commit_score +${daoHeartPct}% · uptime_score +${spiritPowerPct}%`
    : `战意 +${daoHeartPct}% · 专注力 +${spiritPowerPct}%`
  return `
    <div class="topbar">
      <div class="topbar-row">
        <div class="topbar-title">
          <span class="badge clickable ${player.sleeping ? 'sleep' : auraPct > 0 ? 'active' : ''}" data-act="jump-hero" title="${t('打开角色面板', 'open overview')}">
            ${ops ? 'WT' : stats.realmTitle}
          </span>
          <span class="topbar-status">${esc(statusText)}</span>
          ${auraPct > 0 ? `<span class="badge active num">+${auraPct}%</span>` : ''}
          ${signalParts.length > 0 ? `<span class="badge num" title="${esc(signalBadgeTitle)}">${esc(signalParts.join('/'))}</span>` : ''}
        </div>
        <div class="topbar-actions">
          <button data-act="toggle-ops" class="${ops ? 'active' : ''}">
            ${ops ? 'ops: on' : '术语伪装: 关'}
          </button>
          <button data-act="toggle-sleep" class="${player.sleeping ? 'primary' : ''}">
            ${player.sleeping ? t('唤醒', 'resume') : t('休眠', 'sleep')}
          </button>
        </div>
      </div>
      <div class="bar"><div class="bar-fill ${player.sleeping ? 'warn' : ''}" style="width:${pct}%"></div></div>
    </div>
  `
}

function renderTabs() {
  const items = [
    ['hero', t('角色', '概览')],
    ['skills', t('技能', '队列')],
    ['combat', t('战斗', '压测')],
    ['farm', t('农场', '定时池')],
    ['camp', t('营地', '配置')]
  ]
  return `
    <div class="tabs">
      ${items
        .map(
          ([id, label]) =>
            `<button class="tab-btn ${activeTab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`
        )
        .join('')}
    </div>
  `
}

function xpProgressInfo(xp) {
  const safeXp = Math.max(0, Number(xp || 0))
  const lv = levelFromXp(safeXp)
  if (lv >= 99) {
    return { lv: 99, pct: 100, toNext: 0, maxed: true }
  }
  const curBase = XP_TABLE[lv] || 0
  const nextBase = XP_TABLE[lv + 1] || curBase + 1
  const span = Math.max(1, nextBase - curBase)
  const pct = Math.min(100, Math.max(0, Math.round(((safeXp - curBase) / span) * 100)))
  return { lv, pct, toNext: Math.max(0, nextBase - safeXp), maxed: false }
}

const QUALITY_ORDER_PANEL = ['common', 'spirit', 'treasure', 'immortal']

function gearStatsOf(defId, quality = 'common') {
  const def = itemDefOf(defId)
  if (!def) return null
  const q = QUALITIES[quality] || { mult: 1, dr: 0 }
  const mult = Number(q.mult || 1)
  const drBonus = Number(q.dr || 0) * 100
  return {
    atk: def.atk ? Math.round(def.atk * mult) : 0,
    str: def.str ? Math.round(def.str * mult) : 0,
    def: def.def ? Math.round(def.def * mult) : 0,
    dr: def.dr ? Math.round((def.dr + drBonus) * 10) / 10 : 0
  }
}

function formatGearStatSummary(itemId, ops, qualityOverride) {
  const parsed = parseItemKeyLocal(itemId)
  const quality = qualityOverride || parsed.quality
  const stats = gearStatsOf(parsed.baseId, quality)
  if (!stats) return ''
  const parts = []
  if (stats.atk) parts.push(`${ops ? 'atk' : '攻'}+${stats.atk}`)
  if (stats.str) parts.push(`${ops ? 'str' : '力'}+${stats.str}`)
  if (stats.def) parts.push(`${ops ? 'def' : '防'}+${stats.def}`)
  if (stats.dr) parts.push(`${ops ? 'dr' : '减伤'}+${stats.dr}%`)
  return parts.join(' ')
}

function parseItemKeyLocal(itemKey) {
  const idx = String(itemKey || '').indexOf('__')
  if (idx < 0) return { baseId: itemKey, quality: 'common' }
  const baseId = itemKey.slice(0, idx)
  const suffix = itemKey.slice(idx + 2)
  if (QUALITY_ORDER_PANEL.includes(suffix) && suffix !== 'common') {
    return { baseId, quality: suffix }
  }
  return { baseId: itemKey, quality: 'common' }
}

function autoSalvageLabel(ops, tier) {
  const key = tier || 'off'
  if (ops) {
    if (key === 'common') return 'auto_slv: t0'
    if (key === 'spirit') return 'auto_slv: <=t1'
    return 'auto_slv: off'
  }
  if (key === 'common') return '自动分解: 普通'
  if (key === 'spirit') return '自动分解: 精良及以下'
  return '自动分解: 关'
}

function nextAutoSalvageTier(tier) {
  if (tier === 'off') return 'common'
  if (tier === 'common') return 'spirit'
  return 'off'
}

function autoSalvageButtonHtml(ops) {
  const tier = state?.player?.settings?.autoSalvageTier || 'off'
  return `<button data-act="cycle-auto-salvage" class="${tier === 'off' ? '' : 'active'}" title="${t(
    '点击切换：关 → 普通 → 精良及以下',
    'click to cycle: off -> t0 -> <=t1'
  )}">${autoSalvageLabel(ops, tier)}</button>`
}

function forgeMetalOf(defId) {
  const def = itemDefOf(defId)
  if (def?.metal) return def.metal
  if (def?.gz && def.gz !== 'normal') return 'amethyst'
  if (String(defId).startsWith('bronze_')) return 'bronze'
  if (String(defId).startsWith('amethyst_') || String(defId).startsWith('ex_')) return 'amethyst'
  if (String(defId).startsWith('iron_') || defId === 'thunder_talisman') return 'iron'
  return 'bronze'
}

function forgeQualityCostOf(item) {
  if (!item) return null
  const idx = QUALITY_ORDER_PANEL.indexOf(item.quality)
  if (idx < 0 || idx >= QUALITY_ORDER_PANEL.length - 1) return null
  const nextQuality = QUALITY_ORDER_PANEL[idx + 1]
  const metal = forgeMetalOf(item.defId)
  const cost = (FORGE_QUALITY_COSTS[metal] || {})[nextQuality]
  return cost ? { ...cost, nextQuality } : null
}

function forgeTemperCostOf(item) {
  if (!item) return null
  const metal = forgeMetalOf(item.defId)
  const list = FORGE_TEMPER_COSTS[metal] || []
  return list[item.star] || null
}

function costParts(cost, ops) {
  if (!cost) return []
  const parts = Object.entries(cost.materials || {}).map(([id, need]) => {
    const have = Number(state?.player?.inventory?.[id] || 0)
    return {
      id,
      label: itemLabel(id, ops),
      have,
      need,
      ok: have >= need,
      missing: Math.max(0, need - have)
    }
  })
  if (cost.gold) {
    const have = Number(state?.player?.spiritStones || 0)
    parts.push({
      id: '__gold',
      label: ops ? 'credits' : '金币',
      have,
      need: cost.gold,
      ok: have >= cost.gold,
      missing: Math.max(0, cost.gold - have)
    })
  }
  return parts
}

function costHtml(cost, ops) {
  const parts = costParts(cost, ops)
  if (parts.length === 0) return ''
  return parts
    .map((p) => {
      if (p.ok) return `<span class="cost-chip ok">${esc(p.label)} ${fmt(p.have)}/${fmt(p.need)}</span>`
      const gap = ops ? `need +${fmt(p.missing)}` : `缺${fmt(p.missing)}`
      return `<span class="cost-chip bad">${esc(p.label)} ${fmt(p.have)}/${fmt(p.need)} (${gap})</span>`
    })
    .join('')
}

function canAffordCost(cost) {
  if (!cost) return false
  return costParts(cost, false).every((p) => p.ok)
}

function currentEquippedArmoryUid(slot) {
  const { player, armory } = state
  const items = armory?.items || []
  if (slot === 'weapon') {
    const preset = activePresetOf(armory)
    return preset?.coreWeaponUid || ''
  }
  const currentKey = player.equipment?.[slot] || null
  if (!currentKey) return ''
  const match = items.find(
    (it) =>
      itemDefOf(it.defId)?.slot === slot &&
      itemKeyOfArmory(it) === currentKey
  )
  return match ? match.uid : ''
}

function itemKeyOfArmory(it) {
  return it.quality === 'common' ? it.defId : `${it.defId}__${it.quality}`
}

function armoryItemTaggedLabel(it, ops) {
  if (!it) return ''
  const q = QUALITIES[it.quality] || { label: it.quality, ops: it.quality }
  const base = armoryItemLabel({ ...it, quality: 'common' }, ops)
  return ops ? `[${q.ops}]${base}` : `[${q.label}]${base}`
}

function renderEquipSlotSelect(slot, ops) {
  const { armory } = state
  const items = (armory?.items || []).filter((it) => itemDefOf(it.defId)?.slot === slot)
  const currentUid = currentEquippedArmoryUid(slot)
  const sorted = items.slice().sort((a, b) => {
    const qa = QUALITY_ORDER_PANEL.indexOf(a.quality)
    const qb = QUALITY_ORDER_PANEL.indexOf(b.quality)
    if (qb !== qa) return qb - qa
    return (b.star || 0) - (a.star || 0)
  })
  return `
    <select class="equip-select" data-equip-slot="${slot}">
      <option value="" ${currentUid === '' ? 'selected' : ''}>${t('未装备', 'empty')}</option>
      ${sorted
        .map((it) => {
          const stats = formatGearStatSummary(it.defId, ops, it.quality)
          const star = starLabel(it.star)
          const label = `${armoryItemTaggedLabel(it, ops)}${star ? ` ${star}` : ''}${
            stats ? ` · ${stats}` : ''
          }`
          return `<option value="${esc(it.uid)}" ${currentUid === it.uid ? 'selected' : ''}>${esc(label)}</option>`
        })
        .join('')}
    </select>
  `
}

function renderHeroTab() {
  const { player, combat, armory, stats, aura } = state
  const ops = player.settings.opsDisguise
  const preset = activePresetOf(armory)
  const byUid = new Map((armory?.items || []).map((it) => [it.uid, it]))
  const coreItem = preset.coreWeaponUid ? byUid.get(preset.coreWeaponUid) : null
  const summary = stats.gridSummary || {}

  const hpPct = stats.maxHp > 0 ? Math.min(100, Math.round((combat.currentHp / stats.maxHp) * 100)) : 0
  const shieldVal = Math.max(0, Math.floor(Number(combat.playerShield || 0)))
  const auraPct = Math.round((aura?.speedBonus || 0) * 100)
  const drPct = Math.round((stats.dr || 0) * 100)
  const gridDrPct = Math.round((summary.gridDr || 0) * 100)
  const critPct = Math.round((summary.critChance || 0) * 100)
  const hastePct = Math.round((summary.gridHaste || 0) * 100)
  const ascCount = Number(player.ascensionCount || 0)
  const ascPathDef = player.ascensionPath ? ASCENSION_PATHS[player.ascensionPath] : null
  const bonePct = Math.round(Number(stats.immortalBoneBonus || 0) * 100)
  const totalSkillLv =
    levelFromXp(player.skills?.mining?.xp) +
    levelFromXp(player.skills?.smithing?.xp) +
    levelFromXp(player.skills?.alchemy?.xp) +
    levelFromXp(player.skills?.woodcutting?.xp) +
    levelFromXp(player.skills?.fishing?.xp) +
    levelFromXp(player.skills?.farming?.xp) +
    stats.attackLevel +
    stats.strengthLevel +
    stats.defenseLevel +
    stats.hitpointsLevel

  // 4 Combat Skills (2x2 with XP progress bars)
  const combatCards = [
    { key: 'attack', zh: '攻击', ops: 'latency', xp: player.combatSkills?.attack?.xp || 0, active: combat.style === 'attack' },
    { key: 'strength', zh: '力量', ops: 'throughput', xp: player.combatSkills?.strength?.xp || 0, active: combat.style === 'strength' },
    { key: 'defense', zh: '防御', ops: 'resilience', xp: player.combatSkills?.defense?.xp || 0, active: combat.style === 'defense' },
    { key: 'hitpoints', zh: '生命', ops: 'health', xp: player.combatSkills?.hitpoints?.xp || 0, active: false }
  ]
    .map((c) => {
      const p = xpProgressInfo(c.xp)
      return `
        <div class="skill-mini-card ${c.active ? 'training' : ''}">
          <div class="skill-mini-top">
            <span>${ops ? c.ops : c.zh}${c.active ? ` <span class="accent">●</span>` : ''}</span>
            <span class="num"><strong>Lv${p.lv}</strong></span>
          </div>
          <div class="bar"><div class="bar-fill ${c.key === 'hitpoints' ? 'hp' : ''}" style="width:${p.pct}%"></div></div>
          <div class="skill-mini-meta num">
            <span>${p.maxed ? 'MAX' : `${p.pct}%`}</span>
            <span>${p.maxed ? '' : `${t('差', '-')} ${fmt(p.toNext)} XP`}</span>
          </div>
        </div>
      `
    })
    .join('')

  // 6 Equipment Slots
  const slots = [
    ['weapon', t('武器', 'wpn')],
    ['helmet', t('头盔', 'hdr')],
    ['armor', t('护甲', 'arm')],
    ['shield', t('盾牌', 'shd')],
    ['boots', t('战靴', 'foot')],
    ['accessory', t('饰品', 'acc')]
  ]
  const equipRows = slots
    .map(([slot, label]) => {
      let itemId = player.equipment?.[slot] || null
      let display = ''
      let statSummary = ''
      if (slot === 'weapon' && coreItem) {
        const stage = Number(coreItem.nurtureStage || 0)
        const stageTag = stage > 0 ? ` ${ops ? `M${stage}` : `精${stage}`}` : ''
        display = `${armoryItemTaggedLabel(coreItem, ops)} ${starLabel(coreItem.star)}${stageTag}`
        statSummary = formatGearStatSummary(coreItem.defId, ops, coreItem.quality)
      } else if (itemId) {
        const parsed = parseItemKeyLocal(itemId)
        const match = (armory?.items || []).find(
          (it) =>
            it.defId === parsed.baseId &&
            it.quality === parsed.quality &&
            itemDefOf(it.defId)?.slot === slot
        )
        if (match) {
          display = `${armoryItemTaggedLabel(match, ops)} ${starLabel(match.star)}`
          statSummary = formatGearStatSummary(match.defId, ops, match.quality)
        } else {
          display = itemLabel(itemId, ops)
          statSummary = formatGearStatSummary(itemId, ops)
        }
      }
      const hasGear = Boolean(display)
      return `
        <tr>
          <td class="muted" style="width:42px">${label}</td>
          <td>
            <div>${hasGear ? esc(display) : `<span class="muted">${t('未装备', 'empty')}</span>`}</div>
            ${statSummary ? `<div class="muted num" style="font-size:9px">${esc(statSummary)}</div>` : ''}
            ${renderEquipSlotSelect(slot, ops)}
          </td>
          <td class="r" style="width:46px">
            ${hasGear ? `<button data-act="unequip" data-slot="${slot}">${t('卸下', 'rm')}</button>` : ''}
          </td>
        </tr>
      `
    })
    .join('')

  // Active food / potion / guardian / party / talents summary
  const foodId = player.foodSlot
  const foodDef = foodId ? itemDefOf(foodId) : null
  const foodQty = foodId ? player.inventory?.[foodId] || 0 : 0
  const guardianDef = preset.guardianId ? guardianById(preset.guardianId) : null
  const guardianTier = guardianDef ? armory?.guardians?.[guardianDef.id]?.tier || 1 : 0
  const discipleCount = (preset.discipleIds || []).length
  const assistMember = preset.assistKinId ? (armory?.kin || []).find((k) => k.id === preset.assistKinId) : null
  const techCount = (player.techniques || []).length
  const techMax = Number(stats.techniqueSlots || 0)
  const pendingChests = (combat.pendingChests || []).length

  // 6 Living Skills Overview (clickable to jump straight to skill/farm)
  const livingSkills = [
    { id: 'mining', tab: 'skills', zh: '采矿', ops: 'io', mul: stats.miningSpeedMul || 1 },
    { id: 'smithing', tab: 'skills', zh: '锻造', ops: 'build', mul: stats.smithingSpeedMul || 1 },
    { id: 'alchemy', tab: 'skills', zh: '炼金烹饪', ops: 'compile', mul: stats.alchemySpeedMul || 1 },
    { id: 'woodcutting', tab: 'skills', zh: '伐木', ops: 'fs_scan', mul: stats.woodcuttingSpeedMul || 1 },
    { id: 'fishing', tab: 'skills', zh: '钓鱼', ops: 'net_poll', mul: stats.fishingSpeedMul || 1 },
    { id: 'farming', tab: 'farm', zh: '农场', ops: 'cron', mul: stats.farmGrowthMul || 1 }
  ]
  const livingCards = livingSkills
    .map((s) => {
      const xp = player.skills?.[s.id]?.xp || 0
      const p = xpProgressInfo(xp)
      const isRunning = player.action.kind === 'skill' && player.action.skill === s.id
      return `
        <button class="skill-mini-card clickable ${isRunning ? 'training' : ''}" data-act="jump-skill" data-target-tab="${s.tab}" data-skill="${s.id}">
          <div class="skill-mini-top">
            <span>${ops ? s.ops : s.zh}${isRunning ? ` <span class="accent">▶</span>` : ''}</span>
            <span class="num"><strong>Lv${p.lv}</strong></span>
          </div>
          <div class="bar"><div class="bar-fill" style="width:${p.pct}%"></div></div>
          <div class="skill-mini-meta num">
            <span>${p.maxed ? 'MAX' : `${p.pct}%`}</span>
            <span>×${Number(s.mul).toFixed(2)}</span>
          </div>
        </button>
      `
    })
    .join('')

  return `
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'AGENT PROFILE' : '角色档案'}</span>
        <span class="num">${t('总等级', 'total')} ${totalSkillLv}</span>
      </div>
      <div class="section-body">
        <div class="hero-head-row">
          <div class="hero-tags">
            <span class="badge active">${esc(ops ? stats.realmOps : stats.realmTitle)}</span>
            <strong class="num">${t('战斗', 'CL')} Lv${stats.combatLevel}</strong>
            <span class="badge">${esc(classLabel(stats.playerCombatClass, ops))}</span>
            <span class="badge">${esc(elementLabel(stats.playerElement, ops))}</span>
            ${
              ascCount > 0
                ? `<span class="badge active num">${ops ? `C${ascCount}` : `${ascCount}世`}${ascPathDef ? `·${esc(ops ? ascPathDef.nameOps : ascPathDef.nameZh)}` : ''}</span>`
                : ''
            }
          </div>
          ${
            pendingChests > 0
              ? `<button class="primary" data-act="open-chest">${t('开箱', 'pop_q')} (${pendingChests})</button>`
              : ''
          }
        </div>
        <div class="kv-row">
          <span>${t('生命值', 'hp')}${shieldVal > 0 ? ` <span class="accent num">(+${shieldVal}${t('盾', ' shd')})</span>` : ''}</span>
          <span class="num">${combat.currentHp} / ${stats.maxHp}</span>
        </div>
        <div class="bar"><div class="bar-fill hp" style="width:${hpPct}%"></div></div>
        <div class="hero-currency">
          <div class="stat-tile">
            <span class="stat-tile-label">${t('金币', 'credits')}</span>
            <span class="stat-tile-value num">${fmt(player.spiritStones || 0)}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('星尘', 'tokens')}</span>
            <span class="stat-tile-value num">${fmt(player.sourceCrystals || 0)}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('待开宝箱', 'queue')}</span>
            <span class="stat-tile-value num">${pendingChests}${t(' 箱', ' q')}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'COMBAT ATTRIBUTES' : '战斗属性与数值'}</span>
        <span class="num">${t('风格', 'mode')}: ${combat.style === 'attack' ? t('精准', 'latency') : combat.style === 'strength' ? t('力量', 'throughput') : t('防御', 'resilience')}</span>
      </div>
      <div class="section-body">
        <div class="skill-mini-grid">${combatCards}</div>
        <div class="stat-grid">
          <div class="stat-tile">
            <span class="stat-tile-label">${t('最大伤害', 'max_hit')}</span>
            <span class="stat-tile-value num">${fmt(stats.maxHit)}</span>
            <span class="stat-tile-sub num">${t('暴击', 'crit')} ${critPct}% · ${t('攻速', 'spd')} ${(stats.attackIntervalMs / 1000).toFixed(2)}s</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('护甲减伤', 'dr')}</span>
            <span class="stat-tile-value num">${drPct}%</span>
            <span class="stat-tile-sub num">${t('武器盘减伤', 'grid_dr')} +${gridDrPct}%</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('命中 / 闪避', 'acc / eva')}</span>
            <span class="stat-tile-value num">${fmt(stats.accuracyRating)} / ${fmt(stats.evasionRating)}</span>
            <span class="stat-tile-sub num">${t('破盾', 'brk')} ${Math.round((summary.shieldBreak || 0) * 100)}% · ${t('连击', 'dbl')} ${Math.round((summary.doubleStrikeChance || 0) * 100)}%</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('武器盘倍率', 'pipeline_mul')}</span>
            <span class="stat-tile-value num">×${Number(summary.totalAtkMul || 1).toFixed(2)}</span>
            <span class="stat-tile-sub num">${ops ? 'B' : '常'}×${Number(summary.normalAtkMul || 1).toFixed(2)} ${ops ? 'M' : '秘'}×${Number(summary.magnaAtkMul || 1).toFixed(2)} ${ops ? 'E' : '遗'}×${Number(summary.exAtkMul || 1).toFixed(2)}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('专注光环', 'focus_boost')}</span>
            <span class="stat-tile-value num">+${auraPct}%</span>
            <span class="stat-tile-sub num">${t('疾行', 'haste')} +${hastePct}% · ${t('保留', 'keep')} +${Math.round((stats.preserveBonus || 0) * 100)}%</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('传承 / 工作加成', 'prestige / work')}</span>
            <span class="stat-tile-value num">${t('XP', 'xp')} +${bonePct}%</span>
            <span class="stat-tile-sub num">${t('战意', 'c')}+${Math.round((stats.daoHeartBonus || 0) * 100)}% · ${t('专注力', 'u')}+${Math.round((stats.spiritPowerBonus || 0) * 100)}%</span>
          </div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'EQUIPPED GEAR & PARTY' : '当前装备与配置'}</span>
        <div class="inline-group">
          <button class="primary" data-act="armory-equip-best">${ops ? '[auto_best]' : '[一键最强]'}</button>
          ${autoSalvageButtonHtml(ops)}
          <button data-act="jump-pipeline">${t('武器盘', 'pipeline')}</button>
          <button data-act="jump-camp">${t('背包', 'bag')}</button>
        </div>
      </div>
      <table class="grid"><tbody>${equipRows}</tbody></table>
      <div class="section-body">
        <div class="kv-row">
          <span class="muted">${t('食物槽', 'ration')}</span>
          <span class="num">${foodId ? `${esc(itemLabel(foodId, ops))} ×${fmt(foodQty)}${foodDef?.heal ? ` (+${foodDef.heal}HP)` : ''}` : t('未装备', 'none')}</span>
        </div>
        <div class="kv-row">
          <span class="muted">${t('生效药水', 'buffer')}</span>
          <span class="num">${player.activePotion ? `${esc(itemLabel(player.activePotion.itemId, ops))} ×${player.activePotion.charges}` : t('无', 'none')}</span>
        </div>
        <div class="kv-row">
          <span class="muted">${t('守护兽 / 队友 / 天赋', 'sidecar / pods / perks')}</span>
          <span class="num">${guardianDef ? `${esc(ops ? guardianDef.ops : guardianDef.name)} T${guardianTier}` : t('无', 'none')} · ${discipleCount}/3${assistMember ? ` +${esc(kinName(assistMember, ops))}` : ''} · ${techCount}/${techMax}</span>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'LIVING SKILLS' : '生活技能总览'}</span>
        <span class="muted">${t('点击直达', 'click to open')}</span>
      </div>
      <div class="section-body">
        <div class="skill-mini-grid">${livingCards}</div>
      </div>
    </div>
  `
}

function renderPoolSummary(skill, ops) {
  const poolXp = Number(state.player.skills?.[skill]?.poolXp || 0)
  const cap = Math.max(1, Number(POOL_CAPS[skill] || 1))
  const pct = Math.min(100, (poolXp / cap) * 100)
  const milestones = `<div class="pool-milestones-row muted num">${[10, 25, 50, 95]
    .map((m) => `<span class="${pct >= m ? 'ok' : 'muted'}">${m}%</span>`)
    .join(' · ')}</div>`
  return {
    poolXp,
    cap,
    pct,
    milestones,
    title: ops ? 'MASTERY POOL' : '专精池'
  }
}

function renderMasteryAllocButton(skill, targetId, ops) {
  const masteryXp = Number(state.player.mastery?.[targetId] || 0)
  const mLv = levelFromXp(masteryXp)
  const poolXp = Number(state.player.skills?.[skill]?.poolXp || 0)
  const nextCost = mLv < 99 ? Math.max(0, (XP_TABLE[mLv + 1] || Infinity) - masteryXp) : Infinity
  const canAlloc = mLv < 99 && Number.isFinite(nextCost) && poolXp >= nextCost
  return `<button data-act="alloc-mastery" data-skill="${skill}" data-target="${esc(targetId)}" ${canAlloc ? '' : 'disabled'}>${t('注入+1级', 'alloc +1')}</button>`
}

function renderForgeWorkshop(ops) {
  const { player, armory } = state
  const items = armory?.items || []
  const preset = activePresetOf(armory)
  const gridUids = preset?.gridUids || []
  if (!selectedForgeUid || !items.some((it) => it.uid === selectedForgeUid)) {
    selectedForgeUid = preset?.coreWeaponUid || items[0]?.uid || ''
  }
  if (selectedForgeAux && !AUX_VARIANTS.some((v) => v.itemId === selectedForgeAux)) {
    selectedForgeAux = ''
  }
  const item = items.find((it) => it.uid === selectedForgeUid) || null
  const qualityCost = item ? forgeQualityCostOf(item) : null
  const temperCost = item ? forgeTemperCostOf(item) : null
  const isEx = item ? gridZoneOf(item) === 'ex' : false
  const qualityLabel = (q) => (ops ? QUALITIES[q]?.ops || q : QUALITIES[q]?.label || q)
  const nextQualityLabel = qualityCost ? qualityLabel(qualityCost.nextQuality) : ''
  const canUpgrade = Boolean(item && qualityCost && canAffordCost(qualityCost))
  const canTemper = Boolean(
    item && temperCost && item.star < GRID_MAX_STAR && canAffordCost(temperCost)
  )
  const runeQty = Number(player.inventory.rune_stone || 0)
  const auxOk = selectedForgeAux === '' || Number(player.inventory[selectedForgeAux] || 0) >= 1
  const canReforge = Boolean(item && !isEx && runeQty >= 2 && auxOk)
  const slot = item ? itemDefOf(item.defId)?.slot : ''
  const isCore = Boolean(item && preset?.coreWeaponUid === item.uid)
  const inGrid = Boolean(item && gridUids.includes(item.uid))
  const hasEmptyGrid = gridUids.some((u) => !u)

  const selectOptions = items
    .map((it) => {
      const stage = Number(it.nurtureStage || 0)
      const parts = [
        armoryItemTaggedLabel(it, ops),
        `${Math.max(0, Math.floor(Number(it.star) || 0))}★`,
        gridSkillLabel(it, ops),
        `Lv${it.skillLv}`
      ]
      if (stage > 0) parts.push(ops ? `refine${stage}` : `精炼${stage}`)
      return `<option value="${esc(it.uid)}" ${it.uid === selectedForgeUid ? 'selected' : ''}>${esc(parts.join(' · '))}</option>`
    })
    .join('')

  const itemSummary = item
    ? (() => {
        const stage = Number(item.nurtureStage || 0)
        const bits = [
          armoryItemTaggedLabel(item, ops),
          `${Math.max(0, Math.floor(Number(item.star) || 0))}★`,
          `${gridSkillLabel(item, ops)} Lv${item.skillLv}`,
          ops ? `refine ${stage}/${NURTURE_MAX_STAGE}` : `精炼 ${stage}/${NURTURE_MAX_STAGE}`
        ]
        return bits.join(' · ')
      })()
    : ''

  const shortcutButtons = item
    ? `
      <button data-act="forge-set-core" data-uid="${esc(item.uid)}" ${slot === 'weapon' && !isCore ? '' : 'disabled'}>${t('主武', 'main')}</button>
      <button data-act="forge-add-grid" data-uid="${esc(item.uid)}" ${!isCore && !inGrid && hasEmptyGrid ? '' : 'disabled'}>${t('入盘', 'slot')}</button>
    `
    : ''

  const auxOptions = AUX_VARIANTS.map((v) => {
    const qty = player.inventory[v.itemId] || 0
    const name = ops ? v.itemOps : v.itemName
    const effect = ops ? v.skillOps : v.skillZh
    return `<option value="${esc(v.itemId)}" ${selectedForgeAux === v.itemId ? 'selected' : ''}>${esc(name)}→${esc(effect)} (${qty})</option>`
  }).join('')

  const body = item
    ? `
      <div class="muted num" style="font-size:10px">${esc(itemSummary)}</div>
      <select class="seed-select forge-select" data-forge-select>
        ${selectOptions}
      </select>
      <div class="forge-op-row">
        <div class="forge-op-info">
          <span class="forge-op-title">${t('升品', 'rarity_up')}</span>
          ${
            qualityCost
              ? `<span class="muted num">${t(`下一品质：${nextQualityLabel}`, `next: ${nextQualityLabel}`)}</span>
                 <div class="cost-line">${costHtml(qualityCost, ops)}</div>`
              : `<span class="muted">${t('已达最高品质', 'max rarity')}</span>`
          }
        </div>
        <button class="primary" data-act="forge-upgrade-quality" data-uid="${esc(item.uid)}" ${canUpgrade ? '' : 'disabled'}>
          ${t('升品', 'rarity_up')}${qualityCost ? ` → ${esc(nextQualityLabel)}` : ''}
        </button>
      </div>
      <div class="forge-op-row">
        <div class="forge-op-info">
          <span class="forge-op-title">${t('材料突破', 'patch_mats')}</span>
          <span class="muted num">${Math.max(0, Math.floor(Number(item.star) || 0))}${t('星', '★')}</span>
          ${
            temperCost
              ? `<div class="cost-line">${costHtml(temperCost, ops)}</div>`
              : `<span class="muted">${t('已满星', 'max star')}</span>`
          }
        </div>
        <button class="primary" data-act="forge-temper-material" data-uid="${esc(item.uid)}" ${canTemper ? '' : 'disabled'}>
          ${t('材料突破', 'patch_mats')}
        </button>
      </div>
      <div class="forge-op-row">
        <div class="forge-op-info">
          <span class="forge-op-title">${t('重铸盘技', 'reforge_hook')}</span>
          ${
            isEx
              ? `<span class="bad">${t('异阵/遗物专属盘技不可重铸', 'ext stage_hook is fixed')}</span>`
              : `<div class="cost-line"><span class="cost-chip ${runeQty >= 2 ? 'ok' : 'bad'}">${esc(itemLabel('rune_stone', ops))} ${fmt(runeQty)}/2</span></div>`
          }
        </div>
        <div class="inline-group forge-reforge-controls">
          <select class="seed-select aux-select" data-forge-aux-select ${isEx ? 'disabled' : ''}>
            <option value="" ${selectedForgeAux === '' ? 'selected' : ''}>${t('默认盘技', 'default stage_hook')}</option>
            ${auxOptions}
          </select>
          <button class="primary" data-act="forge-reforge" data-uid="${esc(item.uid)}" ${canReforge ? '' : 'disabled'}>
            ${t('重铸盘技', 'reforge_hook')}
          </button>
        </div>
      </div>
    `
    : `<div class="muted">${t('武器库为空，先去战斗刷宝或锻造装备', 'armory empty; farm loot or forge first')}</div>`

  return `
    <div class="section forge-workshop">
      <div class="section-head">
        <span>${t('锻造工坊', 'forge_workshop')}</span>
        <div class="inline-group">
          ${shortcutButtons}
          <span class="num muted">${t('符文石', 'stage_token')} ${fmt(runeQty)}</span>
        </div>
      </div>
      <div class="section-body forge-workshop-body">
        ${body}
      </div>
    </div>
  `
}

function renderSkillsTab() {
  const { player } = state
  const ops = player.settings.opsDisguise
  const skillNames = {
    mining: t('采矿', 'io'),
    smithing: t('锻造', 'build'),
    alchemy: t('炼金烹饪', 'compile'),
    woodcutting: t('伐木', 'fs_scan'),
    fishing: t('钓鱼', 'net_poll')
  }
  const skillLevel = levelFromXp(player.skills[activeSkillTab]?.xp || 0)
  const pool = renderPoolSummary(activeSkillTab, ops)
  const recipes = RECIPES[activeSkillTab] || []
  const armoryItems = state.armory?.items || []

  const rows = recipes
    .map((r) => {
      const unlocked = skillLevel >= r.lv
      const isActive = player.action.kind === 'skill' && player.action.recipeId === r.id
      const isGearOut = itemDefOf(r.out)?.cat === 'gear'
      const haveOut = isGearOut
        ? armoryItems.filter((it) => it.defId === r.out).length
        : player.inventory[r.out] || 0
      const masteryXp = Number(player.mastery[r.id] || 0)
      const mLv = levelFromXp(masteryXp)
      const rock = activeSkillTab === 'mining' ? player.rocks[r.id] : null
      const inputsStr = Object.entries(r.inputs)
        .map(([k, v]) => `${itemLabel(k, ops)}:${player.inventory[k] || 0}/${v}`)
        .join(' ')
      const meta = rock
        ? `${t('耐久', 'hp')} ${rock.respawnMs > 0 ? t('重生', 'rst') : `${rock.hp}/${rock.maxHp}`}`
        : inputsStr || `${(r.ms / 1000).toFixed(1)}s`

      return `
        <tr class="${isActive ? 'row-active' : ''}">
          <td title="${esc(ops ? r.ops : r.name)}">
            <div>${esc(ops ? r.ops : r.name)}</div>
            <div class="muted num" style="font-size:10px">Lv${r.lv} · ${t('专精', 'm')}${mLv} · ${esc(meta)}</div>
          </td>
          <td class="r num" style="width:44px">${fmt(haveOut)}</td>
          <td class="r" style="width:48px">
            ${
              isActive
                ? `<button class="danger" data-act="stop">${t('停止', 'stop')}</button>`
                : `<button class="primary" data-act="start-skill" data-skill="${activeSkillTab}" data-recipe="${r.id}" ${unlocked ? '' : 'disabled'}>${t('开始', 'run')}</button>`
            }
          </td>
          <td class="r" style="width:72px">${renderMasteryAllocButton(activeSkillTab, r.id, ops)}</td>
        </tr>
      `
    })
    .join('')

  const auxSection =
    activeSkillTab === 'smithing'
      ? `
    <div class="section">
      <div class="section-head">
        <span>${t('锻造辅材变体', 'aux_variant')}</span>
        <span class="num">${t('可选 0~1', '0~1')}</span>
      </div>
      <div class="section-body">
        <div class="inline-group">
          <select class="seed-select aux-select" data-aux-select>
            <option value="" ${selectedAux === '' ? 'selected' : ''}>${t('无辅材（默认盘技）', 'none (default stage_hook)')}</option>
            ${AUX_VARIANTS.map((v) => {
              const qty = player.inventory[v.itemId] || 0
              const name = ops ? v.itemOps : v.itemName
              const effect = ops ? v.skillOps : v.skillZh
              return `<option value="${esc(v.itemId)}" ${selectedAux === v.itemId ? 'selected' : ''}>${esc(name)}→${esc(effect)} (${qty})</option>`
            }).join('')}
          </select>
        </div>
        <div class="muted" style="font-size:10px">
          ${t('辅材决定锻造武器的盘技变体，成品直接进入武器库。', 'aux material picks the forged stage_hook variant; results enter the armory.')}
        </div>
      </div>
    </div>
  `
      : ''

  return `
    <div class="subtabs">
      ${['mining', 'smithing', 'alchemy', 'woodcutting', 'fishing']
        .map((id) => {
          const lv = levelFromXp(player.skills[id]?.xp || 0)
          return `<button class="${activeSkillTab === id ? 'active' : ''}" data-skilltab="${id}">${skillNames[id]} <span class="num">${lv}</span></button>`
        })
        .join('')}
    </div>
    ${activeSkillTab === 'smithing' ? renderForgeWorkshop(ops) : ''}
    ${auxSection}
    <div class="section">
      <div class="section-head">
        <span>${pool.title}</span>
        <span class="num">${fmt(pool.poolXp)}/${fmt(pool.cap)} · ${pool.pct.toFixed(1)}%</span>
      </div>
      <div class="bar"><div class="bar-fill" style="width:${pool.pct}%"></div></div>
      <div class="pool-milestones">${pool.milestones}</div>
      <table class="grid">
        <thead>
          <tr>
            <th>${t('配方 / 资源点', 'job')}</th>
            <th class="r" style="width:44px">${t('库存', 'qty')}</th>
            <th class="r" style="width:48px">${t('操作', 'op')}</th>
            <th class="r" style="width:72px">${t('专精池', 'pool')}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `
}

function renderM3Loadout(ops) {
  const { player, armory, stats } = state
  const preset = activePresetOf(armory)
  const gstate = armory?.guardians || {}
  const kin = armory?.kin || []
  const totalCrops = ['crimson_berry', 'gold_rice', 'rejuv_herb', 'turtle_melon'].reduce(
    (sum, id) => sum + (player.inventory[id] || 0),
    0
  )
  const currentGuardian = preset.guardianId ? guardianById(preset.guardianId) : null
  const guardianRows = GUARDIANS.map((g) => {
    const st = gstate[g.id] || { unlocked: false, tier: 1 }
    const isMain = preset.guardianId === g.id
    const tier = Math.max(1, Math.min(GUARDIAN_MAX_TIER, st.tier || 1))
    const upgradeCost = GUARDIAN_UPGRADE_CROPS[Math.min(GUARDIAN_UPGRADE_CROPS.length - 1, tier - 1)]
    return `
      <tr class="${isMain ? 'row-active' : ''}">
        <td>
          <div>${esc(ops ? g.ops : g.name)} <span class="muted num">T${tier}/${GUARDIAN_MAX_TIER}</span></div>
          <div class="muted" style="font-size:10px">${esc(ops ? g.descOps : g.descZh)}</div>
          <div class="muted num" style="font-size:10px">${esc(guardianTierSummary(g, tier, ops))} · ${ops ? `summon/${g.summonEveryHits}hits` : `召唤/${g.summonEveryHits}击`}</div>
          ${!st.unlocked ? `<div class="muted" style="font-size:10px">${esc(ops ? g.unlockOps : g.unlockZh)}</div>` : ''}
        </td>
        <td class="r" style="width:104px">
          <div class="role-buttons">
            ${
              st.unlocked
                ? `<button class="${isMain ? 'active' : ''}" data-act="guardian-main" data-id="${g.id}" ${isMain ? 'disabled' : ''}>${ops ? 'main' : '主守护兽'}</button>
                   <button data-act="guardian-upgrade" data-id="${g.id}" ${tier < GUARDIAN_MAX_TIER && totalCrops >= upgradeCost ? '' : 'disabled'}>${
                     tier < GUARDIAN_MAX_TIER
                       ? ops
                         ? `t${tier}->t${tier + 1}(${upgradeCost})`
                         : `${tier}阶→${tier + 1}阶(${upgradeCost})`
                       : ops
                         ? 'max'
                         : '满阶'
                   }</button>`
                : `<button class="primary" data-act="guardian-unlock" data-id="${g.id}">${ops ? 'unlock' : '解锁'}</button>`
            }
          </div>
        </td>
      </tr>
    `
  }).join('')

  const roleOrder = { assist: 0, disciple: 1, station_farm: 2, station_smithing: 2, station_alchemy: 2, idle: 3 }
  const displayKin = kin
    .slice()
    .sort((a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9))
    .slice(0, 12)
  const assistRow = displayKin
    .map((k) => {
      const isAssist = preset.assistKinId === k.id
      return `<tr class="${isAssist ? 'row-active' : ''}">
        <td>${esc(kinName(k, ops))} <span class="muted num">+${Math.round((k.auraStrength || 0) * 100)}%</span></td>
        <td class="r" style="width:78px"><button data-act="kin-role" data-kin="${esc(k.id)}" data-role="${isAssist ? 'idle' : 'assist'}" ${isAssist ? 'disabled' : ''}>${isAssist ? (ops ? 'assisting' : '副手中') : (ops ? 'assist' : '副手')}</button></td>
      </tr>`
    })
    .join('')

  const discipleIds = preset.discipleIds || []
  const discipleRows = displayKin
    .map((k) => {
      const isDisciple = discipleIds.includes(k.id)
      const full = !isDisciple && discipleIds.length >= KIN_MAX_DISCIPLES
      return `<tr class="${isDisciple ? 'row-active' : ''}">
        <td>${esc(kinName(k, ops))} <span class="muted">${esc(ops ? KIN_PATHS[k.path]?.ops : KIN_PATHS[k.path]?.zh)}</span></td>
        <td class="r" style="width:78px"><button data-act="kin-role" data-kin="${esc(k.id)}" data-role="${isDisciple ? 'idle' : 'disciple'}" ${full ? 'disabled' : ''}>${isDisciple ? (ops ? 'remove' : '卸下') : (ops ? 'pod' : '出战')}</button></td>
      </tr>`
    })
    .join('')

  const chainOn = Boolean(player.settings?.waitForChain)
  return `
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'ELEMENT & TRIANGLE' : '元素与战斗三角'}</span>
        <span class="num">${esc(elementLabel(stats.playerElement, ops))} · ${esc(classLabel(stats.playerCombatClass, ops))}${stats.elementMul && stats.elementMul !== 1 ? ` · ×${Number(stats.elementMul).toFixed(2)}` : ''}</span>
      </div>
      <div class="section-body">
        <div class="inline-group">
          <span class="muted" style="font-size:10px">${ops ? 'element: metal>wood>earth>water>fire>metal (+15%/-15%) · triangle: melee>ranged>magic>melee (+10%/-10%)' : '元素克制：钢克森→森克岩→岩克水→水克火→火克钢（+15%/-15%）；三角：近战克远程→远程克魔法→魔法克近战（+10%/-10%）'}</span>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'SIDECARS' : '守护兽'}</span>
        <span class="num">${currentGuardian ? esc(ops ? currentGuardian.ops : currentGuardian.name) : t('未装备', 'none')} · ${t('作物', 'crops')} ${totalCrops}</span>
      </div>
      <table class="grid m3-table"><tbody>${guardianRows || `<tr><td class="muted">${t('目录加载中', 'catalog loading')}</td></tr>`}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'PEER SIDECAR / WORKER PODS' : '伙伴副手与出战队友'}</span>
        <button class="${chainOn ? 'active' : ''}" data-act="toggle-chain">${ops ? (chainOn ? 'wait_chain: on' : 'wait_chain: off') : `满槽等连锁: ${chainOn ? '开' : '关'}`}</button>
      </div>
      <div class="section-body" style="padding-bottom:0">
        <div class="kv-row">
          <span class="muted">${ops ? 'assist (max 1)' : '副手光环（最多 1）'}</span>
          <span class="num">${preset.assistKinId ? esc(kinName(kin.find((k) => k.id === preset.assistKinId), ops)) : t('未装配', 'none')}</span>
        </div>
        <div class="kv-row">
          <span class="muted">${ops ? `worker_pods (${discipleIds.length}/${KIN_MAX_DISCIPLES})` : `出战队友（${discipleIds.length}/${KIN_MAX_DISCIPLES}）`}</span>
          <span class="num">${discipleIds.length ? esc(discipleIds.map((id) => kinName(kin.find((k) => k.id === id), ops)).join(' / ')) : t('未出战', 'none')}</span>
        </div>
      </div>
      <table class="grid m3-table compact-kin-select">
        <tbody>
          ${
            assistRow
              ? assistRow
              : `<tr><td class="muted">${t('暂无伙伴，可在营地招募佣兵', 'no replicas yet; recruit in camp')}</td></tr>`
          }
        </tbody>
      </table>
      <div class="section-head" style="border-top:1px solid var(--border)">
        <span>${ops ? 'POD ASSIGN' : '出战队友装配'}</span>
        <span class="num">${discipleIds.length}/${KIN_MAX_DISCIPLES}</span>
      </div>
      <table class="grid m3-table compact-kin-select"><tbody>${discipleRows || `<tr><td class="muted">${t('暂无伙伴', 'no replicas')}</td></tr>`}</tbody></table>
    </div>
  `
}

function renderBossReadiness(ops) {
  const { player, stats } = state
  const entries = Object.values(BOSS_READINESS || {}).sort((a, b) => a.level - b.level)
  if (entries.length === 0) return ''
  let boss = null
  if (player.action?.kind === 'combat') {
    boss = entries.find((e) => e.areaId && e.areaId === player.action.areaId) || null
  }
  if (!boss) {
    const lvl = Number(stats.combatLevel || 1)
    boss = entries.find((e) => e.level >= lvl) || entries[entries.length - 1]
  }
  if (!boss) return ''
  const est = Math.max(
    1,
    Math.floor(Number(boss.maxHit) * Number(boss.heavyMul) * (1 - Number(stats.dr || 0)))
  )
  const thresholdPct = Math.round(Number(player.settings?.autoEatThreshold || 0.4) * 100)
  const maxHp = Math.max(1, Number(stats.maxHp || 1))
  const thresholdHp = Math.round(maxHp * (thresholdPct / 100))
  const tone = est >= maxHp ? 'bad' : est > thresholdHp ? 'warn' : 'ok'
  const bossName = ops ? boss.ops : boss.name
  const line1 = ops
    ? `${bossName} slam est ${est} vs auto_eat line ${thresholdPct}% (${est >= maxHp ? 'one-shot risk' : est > thresholdHp ? 'above line' : 'safe'})`
    : `${bossName}重击预估承伤 ${est} vs 自动吃药线 ${thresholdPct}%${
        est >= maxHp ? '（有秒杀风险）' : est > thresholdHp ? '（超过吃药线）' : '（安全）'
      }`
  const line2 = ops ? boss.hintOps : boss.hintZh
  return `
    <div class="boss-readiness">
      <div class="boss-readiness-line ${tone}">${esc(line1)}</div>
      <div class="muted boss-readiness-hint">${esc(line2)}</div>
    </div>
  `
}

function renderPipelineView() {
  const { player, armory, stats } = state
  const ops = player.settings.opsDisguise
  const items = armory?.items || []
  const presetIdx = armory?.activePresetIndex ?? 0
  const preset =
    (armory?.presets || [])[presetIdx] || {
      coreWeaponUid: null,
      gridUids: Array.from({ length: 9 }, () => null)
    }
  const gridUids = preset.gridUids || []
  const byUid = new Map(items.map((it) => [it.uid, it]))
  const totalCount = state.armoryItemTotal ?? items.length
  const summary = stats.gridSummary || {}
  const coreItem = byUid.get(preset.coreWeaponUid)
  const coreSkill = coreItem ? gridSkillLabel(coreItem, ops) : ''
  const firstEmptySlot = gridUids.findIndex((u) => !u)
  const runeQty = player.inventory.rune_stone || 0

  const presetBtns = [0, 1, 2]
    .map(
      (i) =>
        `<button class="${presetIdx === i ? 'active' : ''}" data-act="switch-preset" data-index="${i}">${t('预设', 'preset')} ${i + 1}</button>`
    )
    .join('')

  const gridRows = Array.from({ length: 9 }, (_, i) => {
    const uid = gridUids[i] || null
    const it = uid ? byUid.get(uid) : null
    const zone = it ? gridZoneOf(it) : 'normal'
    const zoneMeta = GRID_ZONES[zone] || GRID_ZONES.normal
    const zoneTag = ops ? zoneMeta.tagOps : zoneMeta.tagZh
    return `
      <tr class="${it ? '' : 'muted'}">
        <td class="num" style="width:24px">#${i + 1}</td>
        <td>${it ? `${esc(armoryItemLabel(it, ops))} <span class="muted num">${starLabel(it.star)}</span>` : '-'}</td>
        <td class="num" style="width:72px">${it ? `${esc(gridSkillLabel(it, ops))} Lv${it.skillLv}` : '-'}</td>
        <td class="num" style="width:42px" title="${esc(ops ? zoneMeta.opsName : zoneMeta.name)}">${it ? esc(zoneTag) : '-'}</td>
        <td class="r" style="width:38px">${it ? `<button data-act="grid-remove" data-slot="${i}">${t('卸下', 'rm')}</button>` : ''}</td>
      </tr>
    `
  }).join('')

  const baseMul = Number(summary.normalAtkMul ?? 1)
  const boostMul = Number(summary.magnaAtkMul ?? 1)
  const extMul = Number(summary.exAtkMul ?? 1)
  const gridDrPct = Math.round(Number(summary.gridDr ?? 0) * 100)
  const gridHastePct = Math.round(Number(summary.gridHaste ?? 0) * 100)
  const summaryLine = ops
    ? `base ×${baseMul.toFixed(2)} · boost ×${boostMul.toFixed(2)} · ext ×${extMul.toFixed(2)} · dr +${gridDrPct}% · haste +${gridHastePct}%`
    : `常规 ×${baseMul.toFixed(2)} · 秘纹 ×${boostMul.toFixed(2)} · 遗物 ×${extMul.toFixed(2)} · 盘DR +${gridDrPct}% · 急速 +${gridHastePct}%`

  const libraryRows = items
    .map((it) => {
      const def = itemDefOf(it.defId)
      const slot = def?.slot || ''
      const cap = gridSkillCapOf(it.quality, it.star)
      const isCore = preset.coreWeaponUid === it.uid
      const inGrid = (gridUids || []).includes(it.uid)
      const equippedInPreset = isCore || inGrid
      const canSetCore = slot === 'weapon' && !isCore
      const canGrid = !equippedInPreset && firstEmptySlot >= 0
      const canTemper = it.star < GRID_MAX_STAR
      const canUpgrade = it.skillLv < cap
      const canSalvage = !equippedInPreset
      const nurtureStage = Number(it.nurtureStage || 0)
      const canNurture = slot === 'weapon' && nurtureStage < NURTURE_MAX_STAGE
      const variantTag = it.variantId ? ` · ${esc(itemLabel(it.variantId, ops))}` : ''
      const nurtureTag = nurtureStage > 0 ? ` · ${ops ? `m${nurtureStage}` : `精炼${nurtureStage}阶`}` : ''
      return `
        <tr class="${equippedInPreset ? 'row-active' : ''}">
          <td>
            <div>${esc(armoryItemLabel(it, ops))} <span class="muted num">${starLabel(it.star)}</span></div>
            <div class="muted num" style="font-size:10px">${esc(gridSkillLabel(it, ops))} Lv${it.skillLv}/${cap}${variantTag}${nurtureTag}</div>
          </td>
          <td class="r">
            <div class="inline-group" style="justify-content:flex-end">
              <button data-act="armory-core" data-uid="${esc(it.uid)}" ${canSetCore ? '' : 'disabled'}>${t('主武器', 'main')}</button>
              <button data-act="armory-grid" data-uid="${esc(it.uid)}" ${canGrid ? '' : 'disabled'}>${t('入盘', 'slot')}</button>
              <button data-act="armory-temper" data-uid="${esc(it.uid)}" ${canTemper ? '' : 'disabled'}>${t('突破叠星', 'patch')}</button>
              <button data-act="armory-upgrade" data-uid="${esc(it.uid)}" ${canUpgrade ? '' : 'disabled'}>${t('升盘技', 'lvup')}</button>
              ${slot === 'weapon' ? `<button data-act="nurture-advance" data-uid="${esc(it.uid)}" ${canNurture ? '' : 'disabled'}>${t('精炼', 'tier+')}</button>` : ''}
              <button data-act="armory-salvage" data-uid="${esc(it.uid)}" ${canSalvage ? '' : 'disabled'}>${t('分解', 'salv')}</button>
              ${slot && slot !== 'weapon' ? `<button data-act="armory-wear" data-uid="${esc(it.uid)}">${t('装备', 'wear')}</button>` : ''}
            </div>
          </td>
        </tr>
      `
    })
    .join('')

  const coreNurtureStage = Number(coreItem?.nurtureStage || 0)
  const coreNextDef = coreItem && coreNurtureStage < NURTURE_MAX_STAGE ? NURTURE_STAGES[coreNurtureStage] : null
  const coreElemSwitch =
    coreItem && coreNurtureStage >= NURTURE_ELEMENT_UNLOCK_STAGE
      ? `<div class="inline-group" style="margin-top:3px">
           <span class="muted" style="font-size:10px">${t('主武器元素', 'element')}:</span>
           ${NURTURE_ELEMENTS.map(
             (el) =>
               `<button class="${coreItem.nurtureElement === el ? 'active' : ''}" data-act="nurture-element" data-uid="${esc(coreItem.uid)}" data-element="${el}">${esc(elementLabel(el, ops))}</button>`
           ).join('')}
         </div>`
      : ''

  return `
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'PIPELINE LOADOUT' : '武器盘 · 编成'}</span>
        <div class="inline-group">
          <span class="muted" style="font-size:10px">${ops ? 'auto_grid:' : '自动组盘:'}</span>
          <button data-act="armory-auto-grid" data-strategy="dps">${ops ? 'dps' : '攻伐'}</button>
          <button data-act="armory-auto-grid" data-strategy="tank">${ops ? 'tank' : '生存'}</button>
          <button data-act="armory-auto-grid" data-strategy="speed">${ops ? 'haste' : '挂机'}</button>
          ${presetBtns}
        </div>
      </div>
      <div class="section-body">
        <div class="kv-row">
          <span class="muted">${ops ? 'main_job' : '主武器'}</span>
          <span class="num">${coreItem ? `${esc(coreSkill)} Lv${coreItem.skillLv} · ${ops ? `m${coreNurtureStage}/${NURTURE_MAX_STAGE}` : `精炼${coreNurtureStage}/${NURTURE_MAX_STAGE}`}` : t('未装备', 'empty')}</span>
        </div>
        <div class="kv-row">
          <span>${coreItem ? `${esc(armoryItemLabel(coreItem, ops))} <span class="muted num">${starLabel(coreItem.star)}</span>` : `<span class="muted">${t('从武器库选择武器设为主武器', 'select a weapon from armory')}</span>`}</span>
          ${coreItem && coreNurtureStage < NURTURE_MAX_STAGE ? `<button class="primary" data-act="nurture-advance" data-uid="${esc(coreItem.uid)}">${t('精炼', 'upgrade')} (${coreNurtureStage + 1}/${NURTURE_MAX_STAGE})</button>` : ''}
        </div>
        ${coreNextDef ? `<div class="muted" style="font-size:10px">${esc(ops ? `${coreNextDef.nameOps}: ${coreNextDef.descOps} (commit>=${coreNextDef.reqDaoHeart})` : `${coreNextDef.nameZh}：${coreNextDef.descZh}（战意门槛≥${coreNextDef.reqDaoHeart}）`)}</div>` : ''}
        ${coreElemSwitch}
      </div>
      <table class="grid">
        <thead>
          <tr>
            <th>${t('盘位', 'slot')}</th>
            <th>${t('武器与星级', 'item')}</th>
            <th>${t('盘技 Lv', 'stage_hook')}</th>
            <th>${t('乘区', 'zone')}</th>
            <th class="r">${t('卸下', 'rm')}</th>
          </tr>
        </thead>
        <tbody>${gridRows}</tbody>
      </table>
      <div class="section-body">
        <div class="num" style="font-size:11px">${esc(summaryLine)}</div>
        ${renderBossReadiness(ops)}
      </div>
    </div>

    ${renderM3Loadout(ops)}

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'ARMORY' : '武器库'}</span>
        <span class="num">${totalCount}/${ARMORY_CAPACITY}${items.length < totalCount ? ` (${t('展示', 'shown')} ${items.length})` : ''} · ${itemLabel('rune_stone', ops)} ${runeQty}</span>
      </div>
      <table class="grid armory-table">
        <tbody>${libraryRows || `<tr><td class="muted">${t('武器库为空', 'armory empty')}</td></tr>`}</tbody>
      </table>
    </div>
  `
}

function renderCombatTab() {
  const subnav = `
    <div class="subtabs">
      <button class="${activeCombatSub === 'runtime' ? 'active' : ''}" data-combatsub="runtime">${t('战况', 'runtime')}</button>
      <button class="${activeCombatSub === 'pipeline' ? 'active' : ''}" data-combatsub="pipeline">${t('编成', 'pipeline')}</button>
    </div>
  `
  if (activeCombatSub === 'pipeline') {
    return subnav + renderPipelineView()
  }

  const { player, combat, stats, combatLog } = state
  const ops = player.settings.opsDisguise
  const armory = state.armory || {}
  const preset = activePresetOf(armory)
  const kin = armory.kin || []
  const hpPct = stats.maxHp > 0 ? Math.min(100, (combat.currentHp / stats.maxHp) * 100) : 0
  const enemy = combat.enemy
  const eHpPct = enemy && enemy.maxHp > 0 ? Math.min(100, (enemy.hp / enemy.maxHp) * 100) : 0
  const pAtkPct = stats.attackIntervalMs > 0 ? Math.min(100, (combat.playerAttackMs / stats.attackIntervalMs) * 100) : 0
  const eAtkPct = enemy && enemy.attackIntervalMs > 0 ? Math.min(100, (enemy.attackMs / enemy.attackIntervalMs) * 100) : 0
  const foodQty = player.foodSlot ? player.inventory[player.foodSlot] || 0 : 0
  const bossStepText = enemy && (enemy.monsterId === 'abyss_boss' || String(enemy.monsterId).includes('boss'))
    ? (ops
        ? ['normal', 'shield_up', 'burst_hit']
        : enemy.monsterId === 'abyss_boss'
          ? ['普攻', '暗影护盾', '裂地重击']
          : ['普攻', '蓄盾', '重击'])[enemy.step % 3]
    : ''
  const mainGuardianDef = preset.guardianId ? guardianById(preset.guardianId) : null
  const mainGuardianState = mainGuardianDef ? (armory.guardians || {})[mainGuardianDef.id] : null
  const summonNeed = mainGuardianDef?.summonEveryHits || 0
  const playerBurst = Math.max(0, Math.min(100, Number(combat.playerBurst || 0)))
  const disciples = Array.isArray(combat.disciples) ? combat.disciples : []
  const chainActive = (combat.chainCount || 0) > 0 && combat.combatClockMs <= combat.chainExpireMs
  const chainRemain = chainActive ? Math.max(0, Math.round(combat.chainExpireMs - combat.combatClockMs)) : 0
  const pityCount = armory.goldPityCount || 0
  const selectedLayer = Math.max(1, Math.floor(player.tribulationLayer || 1))
  const selectedAffixes = getTribulationAffixIds(selectedLayer)

  const allAreas = [...AREAS, ...M3_AREAS]
  const areaRows = allAreas.map((a) => {
    const active = player.action.kind === 'combat' && player.action.areaId === a.id
    if (a.tribulation) {
      const locked = (player.dungeonClears || 0) < 1
      const inRun = active
      const affixes = inRun && (combat.tribulationAffixes || []).length
        ? combat.tribulationAffixes
        : selectedAffixes
      return `
        <tr class="${active ? 'row-active' : ''}">
          <td>
            <div>${esc(ops ? a.ops : a.name)} <span class="badge num">L${selectedLayer}</span></div>
            <div class="muted num" style="font-size:10px">${ops ? `layer ${selectedLayer} · ${player.tribulationBestLayer || 0} best` : `第${selectedLayer}层 · 最高 ${player.tribulationBestLayer || 0} 层`}</div>
            <div class="affix-row">${affixes.map((id) => affixBadgeHtml(id, ops)).join('')}</div>
            <div class="inline-group" style="margin-top:3px">
              <button data-act="tribulation-layer" data-delta="-1" ${selectedLayer <= 1 ? 'disabled' : ''}>-</button>
              <button data-act="tribulation-layer" data-delta="1" ${locked ? 'disabled' : ''}>+</button>
              ${
                locked
                  ? `<span class="muted" style="font-size:10px">${t('需通关血色地牢', 'clear suite_abyss first')}</span>`
                  : active
                    ? `<button class="danger" data-act="stop">${t('撤退', 'stop')}</button>`
                    : `<button class="primary" data-act="start-combat" data-area="tribulation" data-dungeon="1">${t('进入', 'run')}</button>`
              }
            </div>
          </td>
          <td class="r num" style="width:58px">${locked ? '-' : `×${selectedLayer}`}</td>
        </tr>
      `
    }
    const elemMeta = a.element ? ELEMENTS[a.element] : null
    return `
      <tr class="${active ? 'row-active' : ''}">
        <td>
          <div>${esc(ops ? a.ops : a.name)}${elemMeta ? ` <span class="badge num">${esc(ops ? elemMeta.ops : elemMeta.zh)}</span>` : ''}</div>
          <div class="muted num" style="font-size:10px">${esc(ops && a.isDungeon ? '5-wave suite' : a.range)}</div>
        </td>
        <td class="r" style="width:62px">
          ${
            active
              ? `<button class="danger" data-act="stop">${t('撤退', 'stop')}</button>`
              : `<button class="primary" data-act="start-combat" data-area="${a.id}" data-dungeon="${a.isDungeon ? '1' : '0'}">${t('进入', 'run')}</button>`
          }
        </td>
      </tr>
    `
  }).join('')

  return subnav + `
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'RUNTIME STATUS' : `战斗 Lv${stats.combatLevel} · ${stats.realmTitle}`}</span>
        <div class="inline-group">
          <span class="num">DR ${Math.round(stats.dr * 100)}% · Max ${stats.maxHit}</span>
          ${autoSalvageButtonHtml(ops)}
        </div>
      </div>
      <div class="section-body">
        <div class="kv-row">
          <span>${t('角色生命', 'self_hp')}</span>
          <span class="num">${combat.currentHp}/${stats.maxHp}</span>
        </div>
        <div class="bar"><div class="bar-fill hp" style="width:${hpPct}%"></div></div>
        <div class="bar"><div class="bar-fill" style="width:${pAtkPct}%"></div></div>

        <div class="kv-row" style="margin-top:4px">
          <span>${enemy ? esc(ops ? enemy.opsName : enemy.name) : combat.respawnMs > 0 ? t('等待刷新', 'respawning') : t('未接战', 'idle')} ${bossStepText ? `<span class="warn">[${bossStepText}]</span>` : ''}</span>
          <span class="num">${enemy ? `${enemy.hp}/${enemy.maxHp}` : combat.isDungeon ? `W${combat.waveIndex + 1}/${combat.totalWaves}` : '-'}</span>
        </div>
        <div class="bar"><div class="bar-fill enemy" style="width:${eHpPct}%"></div></div>
        <div class="bar"><div class="bar-fill warn" style="width:${eAtkPct}%"></div></div>

        <div class="inline-group">
          ${[
            ['attack', t('精准', 'latency')],
            ['strength', t('力量', 'throughput')],
            ['defense', t('防御', 'resilience')]
          ]
            .map(
              ([id, lbl]) =>
                `<button class="${combat.style === id ? 'active' : ''}" data-act="set-style" data-style="${id}">${lbl}</button>`
            )
            .join('')}
          <button data-act="eat" ${foodQty > 0 && combat.currentHp < stats.maxHp ? '' : 'disabled'}>
            ${t('进食', 'heal')} (${foodQty})
          </button>
          ${
            combat.pendingChests.length > 0
              ? `<button class="primary" data-act="open-chest">${t('开宝箱', 'pop_q')} (${combat.pendingChests.length})</button>`
              : ''
          }
        </div>
        <div class="inline-group muted" style="font-size:10px">
          <span>${t('药水', 'buf')}: ${player.activePotion ? `${itemLabel(player.activePotion.itemId, ops)}×${player.activePotion.charges}` : t('无', 'none')}</span>
          ${(player.inventory.rejuvenate_pill || 0) > 0 ? `<button data-act="use-potion" data-item="rejuvenate_pill">${itemLabel('rejuvenate_pill', ops)}(${player.inventory.rejuvenate_pill})</button>` : ''}
          ${(player.inventory.turtle_guard_pill || 0) > 0 ? `<button data-act="use-potion" data-item="turtle_guard_pill">${itemLabel('turtle_guard_pill', ops)}(${player.inventory.turtle_guard_pill})</button>` : ''}
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'BURST / SIDECAR / SHIELD' : '必杀槽 / 守护兽召唤 / 护盾'}</span>
        <span class="num">${ops ? `pity ${pityCount}/${GOLD_PITY_THRESHOLD}` : `保底 ${pityCount}/${GOLD_PITY_THRESHOLD}`}</span>
      </div>
      <div class="section-body">
        <div class="kv-row">
          <span>${ops ? 'main flush' : '主角必杀槽'}</span>
          <span class="num">${Math.round(playerBurst)}/${BURST.max}${combat.playerBurstWaitMs > 0 ? ` · ${ops ? 'holding' : '等待连锁'}` : ''}</span>
        </div>
        <div class="bar"><div class="bar-fill burst" style="width:${playerBurst}%"></div></div>
        ${
          chainActive
            ? `<div class="kv-row"><span class="ok num">${ops ? `batch_flush x${combat.chainCount}` : `必杀连锁 ${combat.chainCount} 人`} (${BURST.chainWindowMs / 1000}s)</span><span class="num muted">${chainRemain}ms</span></div>`
            : ''
        }
        ${
          disciples.length > 0
            ? disciples
                .map((d) => {
                  const member = kin.find((k) => k.id === d.id)
                  const label = kinName(member, ops) || d.id
                  const pathMeta = KIN_PATHS[d.path] || { zh: d.path, ops: d.path }
                  const burst = Math.max(0, Math.min(100, Number(d.burst || 0)))
                  return `
                    <div class="kv-row">
                      <span>${esc(label)} <span class="muted num">${esc(ops ? pathMeta.ops : pathMeta.zh)}${d.waitMs > 0 ? ` · ${ops ? 'hold' : '等待'}` : ''}</span></span>
                      <span class="num">${Math.round(burst)}/${BURST.max}</span>
                    </div>
                    <div class="bar"><div class="bar-fill burst" style="width:${burst}%"></div></div>
                  `
                })
                .join('')
            : `<div class="muted" style="font-size:10px">${t('未编入出战队友（编成中装配，最多 3 位）', 'no worker_pods assigned (configure up to 3 in pipeline)')}</div>`
        }
        <div class="kv-row" style="margin-top:4px">
          <span>${ops ? 'sidecar summon' : '守护兽召唤'}</span>
          <span class="num">
            ${
              mainGuardianDef
                ? `${esc(ops ? mainGuardianDef.ops : mainGuardianDef.name)} T${mainGuardianState?.tier || 1} · ${combat.guardianCharge || 0}/${summonNeed} · ${ops ? 'count' : '已召唤'} ${combat.guardianSummons || 0}`
                : t('未装备守护兽', 'none')
            }
          </span>
        </div>
        <div class="bar"><div class="bar-fill warn" style="width:${summonNeed > 0 ? Math.min(100, ((combat.guardianCharge || 0) / summonNeed) * 100) : 0}%"></div></div>
        <div class="kv-row">
          <span>${ops ? 'temp shield' : '临时护盾'}</span>
          <span class="num">${Math.floor(combat.shieldHp || 0)}</span>
        </div>
        <div class="bar"><div class="bar-fill shield" style="width:${Math.min(100, ((combat.shieldHp || 0) / Math.max(1, stats.maxHp)) * 100)}%"></div></div>
      </div>
    </div>

    <div class="section">
      <div class="section-head"><span>${ops ? 'ZONES & SUITES' : '战斗区域 / 地牢'}</span><span class="num">${t('通关', 'clr')} ${player.dungeonClears}</span></div>
      <table class="grid"><tbody>${areaRows}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head"><span>${ops ? 'EVENT LOG' : '战斗记录'}</span><span>${combatLog.length}/20</span></div>
      <div class="section-body">
        <div class="log-list">
          ${combatLog.length === 0 ? `<div class="muted">${t('暂无记录', 'empty')}</div>` : combatLog.map((l) => `<div class="log-item ${l.kind}">${esc(ops ? (l.opsText || l.text) : l.text)}</div>`).join('')}
        </div>
      </div>
    </div>
  `
}

function renderFarmTab() {
  const { player, farmAdjacency } = state
  const ops = player.settings.opsDisguise

  const availSeeds = CROPS.filter((c) => (player.inventory[c.seedId] || 0) > 0)

  const plotCells = player.farm
    .map((p, i) => {
      const crop = p.cropId ? cropById(p.cropId) : null
      const pct = p.target > 0 ? Math.min(100, Math.round((p.progress / p.target) * 100)) : 0
      const label = crop ? (ops ? crop.ops : crop.name) : t('空地', 'empty')
      const adj = farmAdjacency?.[i] || {
        harmoniousNeighbors: 0,
        conflictingNeighbors: 0,
        yieldBonus: 0,
        growthSpeedMul: 1
      }
      const previewParts = []
      if (adj.harmoniousNeighbors > 0) {
        previewParts.push(`+${Math.round(adj.yieldBonus * 100)}%${t('产', ' yield')}`)
      }
      if (adj.conflictingNeighbors > 0) {
        previewParts.push(`-${Math.round((1 - adj.growthSpeedMul) * 100)}%${t('速', ' spd')}`)
      }
      const preview = previewParts.length > 0 ? previewParts.join(' / ') : t('平', 'flat')
      const chosenId =
        availSeeds.some((c) => c.id === selectedSeeds[i])
          ? selectedSeeds[i]
          : (availSeeds[0]?.id ?? '')
      if (chosenId) selectedSeeds[i] = chosenId
      const seedControl = !crop
        ? availSeeds.length > 0
          ? `<select class="seed-select" data-seed-select="${i}">
               ${availSeeds
                 .map(
                   (c) =>
                     `<option value="${c.id}" ${c.id === chosenId ? 'selected' : ''}>${esc(ops ? c.ops : c.name)}(${player.inventory[c.seedId]})</option>`
                 )
                 .join('')}
             </select>
             <button class="primary" data-act="plant-selected" data-plot="${i}">${t('播种', 'seed')}</button>`
          : `<span class="muted">${t('无种', 'no seed')}</span>`
        : ''
      return `
        <div class="farm-cell ${p.ready ? 'ready' : ''}">
          <div class="farm-cell-head">
            <span class="num muted">#${i + 1}</span>
            <span class="num muted">${crop ? `${pct}%` : '-'}</span>
          </div>
          <div class="farm-cell-name">
            ${esc(label)} ${p.ready ? `<span class="ok">[${t('熟', 'ok')}]</span>` : ''}
          </div>
          <div class="bar"><div class="bar-fill ${p.ready ? 'hp' : ''}" style="width:${pct}%"></div></div>
          <div class="farm-adj-preview num">${esc(preview)}</div>
          ${crop ? '' : `<div class="farm-cell-actions">${seedControl}</div>`}
        </div>
      `
    })
    .join('')

  const seedRows = CROPS.map((c) => {
    const qty = player.inventory[c.seedId] || 0
    return `
      <tr>
        <td>${esc(ops ? c.ops : c.name)}</td>
        <td class="r num" style="width:42px">${qty}</td>
        <td class="r" style="width:76px">
          <button data-act="buy-seed" data-crop="${c.id}" ${player.spiritStones >= c.price ? '' : 'disabled'}>${c.price}${t('金', 'g')}</button>
        </td>
      </tr>
    `
  }).join('')

  const farmPool = renderPoolSummary('farming', ops)
  const cropMasteryRows = CROPS.map((c) => {
    const masteryXp = Number(player.mastery?.[c.id] || 0)
    const mLv = levelFromXp(masteryXp)
    const qty = player.inventory[c.seedId] || 0
    return `
      <tr>
        <td>${esc(ops ? c.ops : c.name)}</td>
        <td class="num" style="width:40px">Lv${mLv}</td>
        <td class="r num" style="width:38px">${qty}</td>
        <td class="r" style="width:72px">${renderMasteryAllocButton('farming', c.id, ops)}</td>
      </tr>
    `
  }).join('')

  const golemControl = player.farmGolemUnlocked
    ? `<button class="${player.farmGolemEnabled ? 'active' : ''}" data-act="toggle-golem">${
        player.farmGolemEnabled ? t('自动农夫: 开', 'golem: on') : t('自动农夫: 关', 'golem: off')
      }</button>`
    : `<button data-act="unlock-golem" ${player.spiritStones >= FARM_GOLEM_COST ? '' : 'disabled'}>${t(
        `解锁自动农夫 ${FARM_GOLEM_COST}金`,
        `unlock golem ${FARM_GOLEM_COST}g`
      )}</button>`

  return `
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'CRON POOL (3x3)' : '营地农场 (3×3 永不枯萎)'}</span>
        <div class="inline-group">
          <button class="primary" data-act="harvest-all">${t('全部收获', 'harvest')}</button>
          <button data-act="replant-all">${t('原样补种', 'replant')}</button>
          ${golemControl}
        </div>
      </div>
      <div class="farm-grid">${plotCells}</div>
      <div class="section-body muted" style="font-size:10px">
        ${t(
          '相邻相生 +10% 产量，相克 -10% 成长速度（最低 0.5x，永不枯萎）。',
          'adjacent synergy +10% yield; conflict -10% growth speed (min 0.5x, never withers).'
        )}
      </div>
    </div>
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'CROP MASTERY POOL' : '农场专精池 / 作物专精'}</span>
        <span class="num">${fmt(farmPool.poolXp)}/${fmt(farmPool.cap)} · ${farmPool.pct.toFixed(1)}%</span>
      </div>
      <div class="bar"><div class="bar-fill" style="width:${farmPool.pct}%"></div></div>
      <div class="pool-milestones">${farmPool.milestones}</div>
      <table class="grid">
        <thead>
          <tr>
            <th>${t('作物', 'crop')}</th>
            <th style="width:40px">${t('专精', 'cache')}</th>
            <th class="r" style="width:38px">${t('种子', 'seed')}</th>
            <th class="r" style="width:72px">${t('专精池', 'pool')}</th>
          </tr>
        </thead>
        <tbody>${cropMasteryRows}</tbody>
      </table>
    </div>
    <div class="section">
      <div class="section-head"><span>${ops ? 'SEED QUOTA' : '种子采购'}</span><span class="num">${t('金币', 'bal')} ${fmt(player.spiritStones)}</span></div>
      <table class="grid"><tbody>${seedRows}</tbody></table>
    </div>
  `
}

function renderCampTab() {
  const { player, history, aura, armory, stats } = state
  const ops = player.settings.opsDisguise
  const slots = [
    ['weapon', t('武器', 'wpn')],
    ['armor', t('护甲', 'arm')],
    ['shield', t('盾牌', 'shd')],
    ['accessory', t('饰品', 'acc')],
    ['helmet', t('头盔', 'hdr')],
    ['boots', t('战靴', 'foot')]
  ]

  const equipRows = slots
    .map(([slot, label]) => {
      let id = player.equipment[slot]
      let coreItem = null
      if (slot === 'weapon' && armory) {
        const preset = (armory.presets || [])[armory.activePresetIndex] || {}
        coreItem = (armory.items || []).find((it) => it.uid === preset.coreWeaponUid) || null
        if (coreItem) id = null
      }
      const shown = coreItem ? armoryItemLabel(coreItem, ops) : id ? itemLabel(id, ops) : ''
      const hasShown = Boolean(coreItem || id)
      return `
        <tr>
          <td style="width:48px" class="muted">${label}</td>
          <td>${hasShown ? esc(shown) : `<span class="muted">-</span>`}</td>
          <td class="r" style="width:50px">
            ${hasShown ? `<button data-act="unequip" data-slot="${slot}">${t('卸下', 'rm')}</button>` : ''}
          </td>
        </tr>
      `
    })
    .join('')

  const invEntries = Object.entries(player.inventory).filter(([, q]) => q > 0)
  const invRows = invEntries
    .map(([id, q]) => {
      const def = itemDefOf(id)
      const canWear = def && def.cat === 'gear'
      const canFood = def && def.cat === 'food'
      return `
        <tr>
          <td>${esc(itemLabel(id, ops))}</td>
          <td class="r num" style="width:40px">${fmt(q)}</td>
          <td class="r" style="width:126px">
            ${canWear ? `<button class="primary" data-act="equip" data-item="${id}">${t('装备', 'use')}</button>` : ''}
            ${canWear ? `<button data-act="salvage" data-item="${id}">${t('分解', 'slv')}</button>` : ''}
            ${canFood ? `<button data-act="set-food" data-item="${id}">${player.foodSlot === id ? '✓' : t('装备', 'eq')}</button>` : ''}
            <button data-act="sell" data-item="${id}" data-qty="1">${t('售', 's')}</button>
          </td>
        </tr>
      `
    })
    .join('')

  const report = player.lastOfflineReport
  let offlineBox = ''
  if (report) {
    const baseBits = [
      `${t('离线收获', 'offline')}: ${fmtTime(report.cappedMs)}`,
      report.skillId ? `${report.runs}${t('次', 'x')}` : null,
      report.xpGained ? `+${fmt(report.xpGained)}${t('XP', 'xp')}` : null,
      report.farmProgressGained ? `${t('农场', 'farm')}+${report.farmProgressGained}` : null
    ].filter(Boolean)
    const combatBits = report.combatAreaId
      ? [
          `${t('战斗击杀', 'kills')} ${fmt(report.combatKills || 0)}`,
          `${t('获装备', 'gear')} ${fmt(report.gearFound || 0)}${
            report.gearAutoSalvaged
              ? `/${t('自动分解', 'auto_slv')} ${fmt(report.gearAutoSalvaged)}`
              : ''
          }`,
          `+${fmt(report.combatXpGained || 0)}${t('XP', 'xp')}`,
          `+${fmt(report.stonesGained || 0)}${t('金币', 'g')}`,
          report.dungeonClears ? `${t('通关', 'clr')} ${report.dungeonClears}` : null,
          report.combatStoppedReason === 'out_of_food'
            ? t('食物耗尽停机', 'out_of_food stop')
            : report.combatStoppedReason === 'low_power'
              ? t('战力不足停机', 'low_power stop')
              : null
        ].filter(Boolean)
      : []
    offlineBox = `
      <div class="notice-box offline-report">
        <div class="offline-report-lines">
          <span>${baseBits.map((b) => esc(b)).join(' · ')}</span>
          ${combatBits.length ? `<span class="num">${esc(combatBits.join(' · '))}</span>` : ''}
        </div>
        <button data-act="dismiss-offline">${t('已知', 'ok')}</button>
      </div>
    `
  }

  const histRows = history.records
    .slice(0, 8)
    .map(
      (r) => `
        <tr>
          <td>${esc(r.name)}</td>
          <td class="r num" style="width:44px">${r.focusMinutes}m</td>
          <td class="r num" style="width:48px">+${r.crystalsEarned}</td>
        </tr>
      `
    )
    .join('')

  const equippedTechniques = player.techniques || []
  const techniqueSlots = Number(stats?.techniqueSlots || 0)
  const techRows = TECHNIQUES.map((tech) => {
    const equipped = equippedTechniques.includes(tech.id)
    const full = !equipped && equippedTechniques.length >= techniqueSlots
    const name = ops ? tech.ops : tech.name
    const role = ops ? tech.roleOps : tech.roleZh
    const desc = ops ? tech.descOps : tech.descZh
    return `
      <tr class="${equipped ? 'row-active' : ''}">
        <td>
          <div>${esc(name)} <span class="muted">${esc(role)}</span></div>
          <div class="muted" style="font-size:10px">${esc(desc)}</div>
        </td>
        <td class="r" style="width:62px">
          ${
            equipped
              ? `<button data-act="technique-unequip" data-id="${esc(tech.id)}">${t('卸下', 'rm')}</button>`
              : `<button class="primary" data-act="technique-equip" data-id="${esc(tech.id)}" ${techniqueSlots <= 0 || full ? 'disabled' : ''}>${t('装配', 'equip')}</button>`
          }
        </td>
      </tr>
    `
  }).join('')

  const codex = player.codex || { gear: [], crops: [], monsters: [] }
  const codexSetRows = CODEX_SETS.map((set) => {
    const discovered = new Set(codex[set.kind] || [])
    const owned = set.requiredIds.filter((id) => discovered.has(id)).length
    const done = owned >= set.requiredIds.length
    const name = ops ? set.ops : set.name
    const title = ops ? set.titleOps : set.title
    const bonus = ops ? set.bonusOps : set.bonusZh
    return `
      <tr class="${done ? 'row-active' : ''}">
        <td>
          <div>${esc(name)} <span class="muted num">${owned}/${set.requiredIds.length}</span></div>
          <div class="muted" style="font-size:10px">${done ? `${t('称号', 'title')}: ${esc(title)} · ` : ''}${esc(bonus)}</div>
        </td>
        <td class="r" style="width:58px">${
          done
            ? `<span class="ok">[${t('已集齐', 'done')}]</span>`
            : `<span class="muted num">${owned}/${set.requiredIds.length}</span>`
        }</td>
      </tr>
    `
  }).join('')

  const daoHeart = Number(player.daoHeart || 0)
  const spiritPower = Number(player.spiritPower || 0)
  const daoHeartPct = Math.round(Number(stats?.daoHeartBonus || 0) * 100)
  const spiritPowerPct = Math.round(Number(stats?.spiritPowerBonus || 0) * 100)

  const kin = armory?.kin || []
  const kinTotal = state.armoryKinTotal ?? kin.length
  const recruitCount = kin.filter((k) => String(k.id).startsWith('kin_recruit_')).length
  const stationCap = Number(stats?.stationCap || STATION_CAPS[0] || 1)
  const assistCount = kin.filter((k) => k.role === 'assist').length
  const discipleCount = kin.filter((k) => k.role === 'disciple').length
  const stationedCount = kin.filter((k) => ['station_farm', 'station_smithing', 'station_alchemy'].includes(k.role)).length
  const roleOrder = { assist: 0, disciple: 1, station_farm: 2, station_smithing: 2, station_alchemy: 2, idle: 3 }
  const kinSorted = kin.slice().sort((a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9))
  const kinDisplay = kinSorted.slice(0, 30)
  const kinRows = kinDisplay
    .map((k) => {
      const pathMeta = KIN_PATHS[k.path] || { zh: k.path, ops: k.path }
      const roleBtns = KIN_ROLE_LIST.map((role) => {
        const current = k.role === role
        return `<button class="${current ? 'active' : ''}" data-act="kin-role" data-kin="${esc(k.id)}" data-role="${role}" ${current ? 'disabled' : ''}>${esc(kinRoleShort(role, ops))}</button>`
      }).join('')
      return `
        <tr class="${k.role !== 'idle' ? 'row-active' : ''}">
          <td>
            <div>${esc(kinName(k, ops))} <span class="muted num">+${Math.round((k.auraStrength || 0) * 100)}%</span></div>
            <div class="muted num" style="font-size:10px">${esc(ops ? pathMeta.ops : pathMeta.zh)} · ${k.focusMinutes || 0}m · ${k.chestsEarned || 0}q · ${esc(kinRoleLabel(k.role, ops))}</div>
            <div class="role-buttons">${roleBtns}</div>
          </td>
        </tr>
      `
    })
    .join('')

  const tel = state.telemetry || {
    totalFocusMinutes: 0,
    activeFocusMinutes: 0,
    archivedFocusMinutes: 0,
    totalWorkChests: player.totalWorkChests || 0,
    dungeonClears: player.dungeonClears || 0,
    tribulationBestLayer: player.tribulationBestLayer || 0,
    ascensionCount: player.ascensionCount || 0,
    ascensionPath: player.ascensionPath || null,
    immortalBoneBonus: Number(stats?.immortalBoneBonus || 0),
    daoHeart,
    spiritPower,
    topWorktrees: []
  }
  const telRows = (tel.topWorktrees || [])
    .slice(0, 8)
    .map(
      (wt) => `
        <tr>
          <td>${esc(wt.name)}${wt.active ? ` <span class="ok">[${t('专', 'on')}]</span>` : ''}</td>
          <td class="r num" style="width:48px">${wt.focusMinutes}m</td>
          <td class="r num" style="width:42px">${wt.chestsEarned}${t('箱', 'q')}</td>
        </tr>
      `
    )
    .join('')
  const ascCount = Number(player.ascensionCount || 0)
  const ascPath = player.ascensionPath || null
  const ascPathDef = ascPath ? ASCENSION_PATHS[ascPath] : null
  const bonePct = Math.round(Number(stats?.immortalBoneBonus || 0) * 100)
  const canAscend = Number(stats?.combatLevel || 0) >= ASCENSION_LEVEL_REQ
  const ascPathButtons = ASCENSION_PATH_LIST.map((pathId) => {
    const pDef = ASCENSION_PATHS[pathId]
    if (!pDef) return ''
    return `<button data-act="ascend" data-path="${esc(pathId)}" ${canAscend ? '' : 'disabled'} title="${esc(ops ? pDef.descOps : pDef.descZh)}">${esc(ops ? pDef.nameOps : pDef.nameZh)}</button>`
  }).join('')

  return `
    ${offlineBox}
    <div class="section">
      <div class="section-head">
        <span>${ops ? 'WORKFORCE TELEMETRY' : '专注统计看板'}</span>
        <span class="num">${tel.totalFocusMinutes}m · ${tel.totalWorkChests}${t('箱', 'q')}</span>
      </div>
      <div class="section-body">
        <div class="stat-grid">
          <div class="stat-tile">
            <span class="stat-tile-label">${t('累计专注时长', 'total_uptime')}</span>
            <span class="stat-tile-value num">${tel.totalFocusMinutes}m <span class="muted">(${t('活', 'a')}${tel.activeFocusMinutes}/${t('归', 'r')}${tel.archivedFocusMinutes})</span></span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('专注宝箱', 'queue_jobs')}</span>
            <span class="stat-tile-value num">${tel.totalWorkChests}${t(' 箱', ' q')}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('地牢通关', 'suite_clears')}</span>
            <span class="stat-tile-value num">${tel.dungeonClears}${t(' 次', 'x')}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('大秘境最高层', 'chaos_best')}</span>
            <span class="stat-tile-value num">${t('第', 'L')}${tel.tribulationBestLayer}${t('层', '')}</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('转生 / 传承加成', 'cycles / bonus')}</span>
            <span class="stat-tile-value num">${ascCount}${t('次', 'x')} · +${bonePct}% XP</span>
          </div>
          <div class="stat-tile">
            <span class="stat-tile-label">${t('战意 / 专注力', 'commit / uptime')}</span>
            <span class="stat-tile-value num">${fmt(daoHeart)} · ${fmt(Math.floor(spiritPower))}m</span>
          </div>
        </div>
      </div>
      <table class="grid">
        <thead>
          <tr>
            <th>${t('工作区排行', 'worktree rank')}</th>
            <th class="r" style="width:48px">${t('时长', 'time')}</th>
            <th class="r" style="width:42px">${t('箱', 'q')}</th>
          </tr>
        </thead>
        <tbody>${telRows || `<tr><td class="muted">${t('暂无专注记录', 'no telemetry yet')}</td></tr>`}</tbody>
      </table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'PRESTIGE & PATH' : '转生与职业路线'}</span>
        <span class="num">${ops ? `cycle ${ascCount}` : `第${ascCount}次`} · +${bonePct}% XP</span>
      </div>
      <div class="section-body">
        <div class="kv-row">
          <span>${t('当前职业', 'active path')}</span>
          <span class="num">${ascPathDef ? esc(ops ? ascPathDef.nameOps : ascPathDef.nameZh) : t('未选择', 'none')}</span>
        </div>
        <div class="muted" style="font-size:10px">
          ${t(
            `可选转生：需传奇 Lv${ASCENSION_LEVEL_REQ}+。清空技能等级/经验/普通背包/农场进度；永久保留图鉴、武器库与星级精炼、守护兽1-4阶、工作区编年史、20抽保底、星尘、战意与专注力。`,
            `optional prestige at combat lv${ASCENSION_LEVEL_REQ}+. resets skills/xp/inventory/farm; preserves codex, armory+stars+upgrades, sidecars, replicas+ledger, pity, tokens, commit/uptime.`
          )}
        </div>
        <div class="inline-group" style="margin-top:4px">${ascPathButtons}</div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'LOADOUT' : '装备栏 (6槽)'}</span>
        <span class="num">${t('金币', 'g')} ${fmt(player.spiritStones)} · ${t('星尘', 'c')} ${player.sourceCrystals}</span>
      </div>
      <table class="grid"><tbody>${equipRows}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'TECHNIQUE SLOTS' : '天赋槽'}</span>
        <span class="num">${equippedTechniques.length}/${techniqueSlots}</span>
      </div>
      <div class="section-body muted" style="font-size:10px">
        ${t(
          '冒险者 Lv15 / 精锐 Lv30 / 领主 Lv50 / 传奇 Lv75 解锁 1 / 2 / 3 / 4 槽；随时免费更换。',
          'Lv15 / 30 / 50 / 75 unlock 1 / 2 / 3 / 4 slots; free switching anytime.'
        )}
      </div>
      <table class="grid"><tbody>${techRows}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'CODEX PROGRESS' : '图鉴与套装'}</span>
        <span class="num">${t('武器', 'gear')} ${codex.gear.length} · ${t('作物', 'crops')} ${codex.crops.length} · ${t('怪物', 'mobs')} ${codex.monsters.length}</span>
      </div>
      <table class="grid"><tbody>${codexSetRows}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'WORK SIGNAL SPLIT' : '工作加成分流'}</span>
        <span class="num">${t('只增益', 'buff only')}</span>
      </div>
      <div class="section-body">
        <div class="kv-row">
          <span>${t('战意 (commit_score)', 'commit_score')}</span>
          <span class="num">${fmt(daoHeart)} · +${daoHeartPct}% ${t('战斗/攻击', 'stress/atk')}</span>
        </div>
        <div class="kv-row">
          <span>${t('专注力 (uptime_score)', 'uptime_score')}</span>
          <span class="num">${fmt(Math.floor(spiritPower))}m · +${spiritPowerPct}% ${t('生产/农场', 'io/cron')}</span>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'REPLICA LINEAGE' : '营地名册'}</span>
        <span class="num">${kin.length}/${kinTotal} · ${ops ? 'assist' : '副手'} ${assistCount}/1 · ${ops ? 'pod' : '出战'} ${discipleCount}/${KIN_MAX_DISCIPLES} · ${ops ? 'station' : '派驻'} ${stationedCount}/${stationCap}</span>
      </div>
      <div class="section-body" style="padding-bottom:0">
        <div class="inline-group">
          <button class="primary" data-act="kin-recruit" ${recruitCount >= KIN_MAX_RECRUITS || player.spiritStones < KIN_RECRUIT_COST ? 'disabled' : ''}>
            ${t(`招募佣兵 (${KIN_RECRUIT_COST}金)`, `recruit replica (${KIN_RECRUIT_COST}g)`)}
          </button>
          <span class="muted num" style="font-size:10px">${recruitCount}/${KIN_MAX_RECRUITS}</span>
          <span class="muted" style="font-size:10px">${t('单一职责互斥：待命 / 派驻 / 副手 / 出战', 'single role: idle / station / assist / pod')}</span>
        </div>
      </div>
      <table class="grid m3-table kin-table">
        <tbody>${kinRows || `<tr><td class="muted">${t('暂无伙伴；归档 Worktree 或招募佣兵可获得伙伴', 'no replicas yet; archive a worktree or recruit')}</td></tr>`}</tbody>
      </table>
      ${kinTotal > kinDisplay.length ? `<div class="section-body muted" style="font-size:10px">${t(`仅展示前 ${kinDisplay.length}/${kinTotal} 位`, `showing ${kinDisplay.length}/${kinTotal} replicas`)}</div>` : ''}
    </div>

    <div class="section">
      <div class="section-head"><span>${ops ? 'INVENTORY' : '背包'}</span><span>${invEntries.length}</span></div>
      <table class="grid"><tbody>${invRows || `<tr><td class="muted">${t('空', 'empty')}</td></tr>`}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head">
        <span>${ops ? 'WORKTREE LEDGER' : '工作区编年史 / 专注'}</span>
        <span class="num">${t('专注', 'bar')} ${aura.focusBar}%</span>
      </div>
      <table class="grid"><tbody>${histRows || `<tr><td class="muted">${t('暂无归档记录', 'empty')}</td></tr>`}</tbody></table>
    </div>

    <div class="section">
      <div class="section-head"><span>${ops ? 'CONFIG' : '设置与备份'}</span></div>
      <div class="section-body">
        <div class="kv-row">
          <span>${t('自动进食阈值', 'auto_eat')}</span>
          <span class="num">${Math.round(player.settings.autoEatThreshold * 100)}%</span>
        </div>
        <div class="inline-group">
          ${[0.3, 0.4, 0.5, 0.6]
            .map(
              (v) =>
                `<button class="${Math.abs(player.settings.autoEatThreshold - v) < 0.01 ? 'active' : ''}" data-act="set-eat-thr" data-val="${v}">${Math.round(v * 100)}%</button>`
            )
            .join('')}
          <button class="primary" data-act="export">${t('导出存档 JSON', 'export json')}</button>
          <button data-act="import">${t('导入存档 JSON', 'import json')}</button>
          <input type="file" accept=".json,application/json" data-save-import hidden />
        </div>
        <div class="muted" style="font-size:10px">
          ${t(
            '导入前会完整校验版本、字段、引用与容量，失败时不改动当前存档。',
            'import validates version, fields, references and limits; failures leave the current save untouched.'
          )}
        </div>
      </div>
    </div>
  `
}

function ensureShell() {
  if (slotTopbar && slotTopbar.isConnected) return
  root.innerHTML =
    '<div id="slot-topbar"></div><div id="slot-tabs"></div><div id="slot-body"></div><div id="slot-toast"></div>'
  slotTopbar = document.getElementById('slot-topbar')
  slotTabs = document.getElementById('slot-tabs')
  slotBody = document.getElementById('slot-body')
  slotToast = document.getElementById('slot-toast')
  lastTopbarKey = ''
  lastTabsHtml = ''
  lastBodyHtml = ''
  lastToastHtml = ''
}

function isBodyInteracting() {
  if (pointerDownInBody || selectOpenInBody) return true
  const active = document.activeElement
  if (active && slotBody && slotBody.contains(active)) {
    const tag = active.tagName
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return true
  }
  return false
}

function updateTopbarSlot() {
  const { player, aura, stats } = state
  const ops = player.settings.opsDisguise
  let statusText = t('待命', 'idle')
  let pct = 0

  if (player.sleeping) {
    statusText = t('已休眠', 'paused')
  } else if (player.action.kind === 'skill') {
    const r = recipeById(player.action.recipeId)
    if (r) {
      const skillSpeedMap = {
        mining: stats.miningSpeedMul,
        smithing: stats.smithingSpeedMul,
        alchemy: stats.alchemySpeedMul,
        woodcutting: stats.woodcuttingSpeedMul,
        fishing: stats.fishingSpeedMul
      }
      const skillSpeed = skillSpeedMap[player.action.skill] || 1
      const effMs = Math.max(400, r.ms / Math.max(1, skillSpeed || 1))
      pct = Math.min(100, Math.round((player.action.progressMs / effMs) * 100))
      statusText = `${ops ? r.ops : r.name} ${pct}%`
    }
  } else if (player.action.kind === 'combat') {
    const a = areaById(player.action.areaId)
    statusText = a ? (ops ? a.ops : a.name) : t('战斗中', 'running')
    pct = 100
  }

  const auraPct = Math.round(aura.speedBonus * 100)
  const daoHeartPct = Math.round((stats.daoHeartBonus || 0) * 100)
  const spiritPowerPct = Math.round((stats.spiritPowerBonus || 0) * 100)
  const structuralKey = `${ops}|${player.sleeping}|${stats.realmTitle}|${auraPct}|${daoHeartPct}|${spiritPowerPct}`

  // Fast in-place progress update when only percentage/status text changed (zero DOM replacement)
  if (structuralKey === lastTopbarKey && slotTopbar.firstElementChild) {
    const statusEl = slotTopbar.querySelector('.topbar-status')
    const fillEl = slotTopbar.querySelector('.bar-fill')
    if (statusEl && statusEl.textContent !== statusText) statusEl.textContent = statusText
    if (fillEl) fillEl.style.width = `${pct}%`
    return
  }

  lastTopbarKey = structuralKey
  slotTopbar.innerHTML = renderTopbar()
}

function render(opts = {}) {
  if (!state) {
    slotTopbar = null
    slotTabs = null
    slotBody = null
    slotToast = null
    root.innerHTML = '<div class="empty-state">loading telemetry…</div>'
    return
  }

  ensureShell()
  updateTopbarSlot()

  const nextTabsHtml = renderTabs()
  if (nextTabsHtml !== lastTabsHtml) {
    slotTabs.innerHTML = nextTabsHtml
    lastTabsHtml = nextTabsHtml
  }

  const nextToastHtml = toastText ? `<div class="toast">${esc(toastText)}</div>` : ''
  if (nextToastHtml !== lastToastHtml) {
    slotToast.innerHTML = nextToastHtml
    lastToastHtml = nextToastHtml
  }

  if (opts.fromSync && isBodyInteracting()) {
    pendingBodyRender = true
    return
  }

  pendingBodyRender = false
  let nextBodyHtml = ''
  if (activeTab === 'hero') nextBodyHtml = renderHeroTab()
  else if (activeTab === 'skills') nextBodyHtml = renderSkillsTab()
  else if (activeTab === 'combat') nextBodyHtml = renderCombatTab()
  else if (activeTab === 'farm') nextBodyHtml = renderFarmTab()
  else nextBodyHtml = renderCampTab()

  if (nextBodyHtml !== lastBodyHtml) {
    const prevLog = slotBody.querySelector('.log-list')
    const prevLogScroll = prevLog ? prevLog.scrollTop : 0
    slotBody.innerHTML = nextBodyHtml
    lastBodyHtml = nextBodyHtml
    if (prevLogScroll > 0) {
      const nextLog = slotBody.querySelector('.log-list')
      if (nextLog) nextLog.scrollTop = prevLogScroll
    }
  }
}

function flushPendingBodyRender() {
  if (pendingBodyRender && state && !isBodyInteracting()) {
    render()
  }
}

root.addEventListener('pointerdown', (ev) => {
  if (slotBody && slotBody.contains(ev.target)) {
    pointerDownInBody = true
    if (ev.target.closest('select')) {
      selectOpenInBody = true
    }
  }
})

window.addEventListener('pointerup', () => {
  if (!pointerDownInBody) return
  pointerDownInBody = false
  // Wait one tick so click handlers on the pressed button finish cleanly before flushing deferred DOM sync
  setTimeout(flushPendingBodyRender, 0)
})

window.addEventListener('pointercancel', () => {
  pointerDownInBody = false
  selectOpenInBody = false
  setTimeout(flushPendingBodyRender, 0)
})

root.addEventListener('focusout', (ev) => {
  if (ev.target && ev.target.tagName === 'SELECT') {
    selectOpenInBody = false
    setTimeout(flushPendingBodyRender, 0)
  }
})

root.addEventListener('keydown', (ev) => {
  if (ev.target && ev.target.tagName === 'SELECT') {
    if (ev.key === ' ' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      selectOpenInBody = true
    } else if (ev.key === 'Escape') {
      selectOpenInBody = false
      ev.target.blur()
      setTimeout(flushPendingBodyRender, 0)
    }
  }
})

root.addEventListener('change', (ev) => {
  const fileInput = ev.target.closest('input[data-save-import]')
  if (fileInput) {
    const file = fileInput.files?.[0]
    if (file) void importSaveFile(file, fileInput)
    return
  }
  const forgeSel = ev.target.closest('select[data-forge-select]')
  if (forgeSel) {
    selectedForgeUid = forgeSel.value
    selectOpenInBody = false
    forgeSel.blur()
    render()
    return
  }
  const forgeAuxSel = ev.target.closest('select[data-forge-aux-select]')
  if (forgeAuxSel) {
    selectedForgeAux = forgeAuxSel.value
    selectOpenInBody = false
    forgeAuxSel.blur()
    render()
    return
  }
  const equipSel = ev.target.closest('select[data-equip-slot]')
  if (equipSel) {
    const slot = equipSel.dataset.equipSlot
    const uid = equipSel.value || null
    selectOpenInBody = false
    equipSel.blur()
    flushPendingBodyRender()
    void sendAction({ type: 'armory.equipSlot', slot, uid })
    return
  }
  const auxSel = ev.target.closest('select[data-aux-select]')
  if (auxSel) {
    selectedAux = auxSel.value
    selectOpenInBody = false
    auxSel.blur()
    render()
    return
  }
  const sel = ev.target.closest('select[data-seed-select]')
  if (!sel) return
  const plotIdx = Number(sel.dataset.seedSelect)
  selectedSeeds[plotIdx] = sel.value
  selectOpenInBody = false
  sel.blur()
  flushPendingBodyRender()
})

root.addEventListener('click', (ev) => {
  const jumpHero = ev.target.closest('[data-act="jump-hero"]')
  if (jumpHero) {
    activeTab = 'hero'
    render()
    return
  }

  const btn = ev.target.closest('button')
  if (!btn || btn.disabled) return

  if (btn.dataset.tab) {
    activeTab = btn.dataset.tab
    render()
    return
  }
  if (btn.dataset.skilltab) {
    activeSkillTab = btn.dataset.skilltab
    render()
    return
  }
  if (btn.dataset.combatsub) {
    activeCombatSub = btn.dataset.combatsub
    render()
    return
  }

  const act = btn.dataset.act
  if (!act) return

  switch (act) {
    case 'jump-skill': {
      const targetTab = btn.dataset.targetTab || 'skills'
      const skill = btn.dataset.skill
      activeTab = targetTab
      if (targetTab === 'skills' && skill) {
        activeSkillTab = skill
      }
      render()
      break
    }
    case 'jump-pipeline':
      activeTab = 'combat'
      activeCombatSub = 'pipeline'
      render()
      break
    case 'jump-camp':
      activeTab = 'camp'
      render()
      break
    case 'toggle-ops':
      void sendAction({ type: 'settings.update', patch: { opsDisguise: !state.player.settings.opsDisguise } })
      break
    case 'toggle-sleep':
      void sendAction({ type: 'sleep.set', sleeping: !state.player.sleeping })
      break
    case 'start-skill':
      {
        const recipe = recipeById(btn.dataset.recipe)
        const isGear = recipe && itemDefOf(recipe.out)?.cat === 'gear'
        void sendAction({
          type: 'action.startSkill',
          skill: btn.dataset.skill,
          recipeId: btn.dataset.recipe,
          auxItemId: isGear && selectedAux ? selectedAux : null
        })
      }
      break
    case 'stop':
      void sendAction({ type: 'action.stop' })
      break
    case 'start-combat':
      void sendAction({ type: 'action.startCombat', areaId: btn.dataset.area, isDungeon: btn.dataset.dungeon === '1' })
      break
    case 'set-style':
      void sendAction({ type: 'combat.setStyle', style: btn.dataset.style })
      break
    case 'eat':
      void sendAction({ type: 'combat.eatManual' })
      break
    case 'use-potion':
      void sendAction({ type: 'combat.usePotion', itemId: btn.dataset.item })
      break
    case 'open-chest':
      void sendAction({ type: 'chest.open' })
      break
    case 'toggle-chain':
      void sendAction({
        type: 'settings.update',
        patch: { waitForChain: !state.player.settings.waitForChain }
      })
      break
    case 'guardian-main':
      void sendAction({ type: 'guardian.setMain', guardianId: btn.dataset.id })
      break
    case 'guardian-unlock':
      void sendAction({ type: 'guardian.unlock', guardianId: btn.dataset.id })
      break
    case 'guardian-upgrade':
      void sendAction({ type: 'guardian.upgrade', guardianId: btn.dataset.id })
      break
    case 'kin-recruit':
      void sendAction({ type: 'kin.recruit' })
      break
    case 'kin-role':
      void sendAction({ type: 'kin.setRole', kinId: btn.dataset.kin, role: btn.dataset.role })
      break
    case 'tribulation-layer':
      void sendAction({
        type: 'tribulation.setLayer',
        layer: Math.max(1, Math.floor((state.player.tribulationLayer || 1) + Number(btn.dataset.delta || 0)))
      })
      break
    case 'switch-preset':
      void sendAction({ type: 'armory.switchPreset', index: Number(btn.dataset.index) })
      break
    case 'grid-remove':
      void sendAction({ type: 'armory.setGridSlot', slotIndex: Number(btn.dataset.slot), uid: null })
      break
    case 'armory-core':
      void sendAction({ type: 'armory.setCore', uid: btn.dataset.uid })
      break
    case 'armory-grid':
      {
        const armory = state.armory || { presets: [] }
        const preset = (armory.presets || [])[armory.activePresetIndex] || { gridUids: [] }
        const slotIndex = (preset.gridUids || []).findIndex((u) => !u)
        if (slotIndex < 0) {
          showToast(t('盘位已满', 'pipeline full'))
          return
        }
        void sendAction({ type: 'armory.setGridSlot', slotIndex, uid: btn.dataset.uid })
      }
      break
    case 'armory-temper':
      void sendAction({ type: 'armory.temper', targetUid: btn.dataset.uid })
      break
    case 'armory-upgrade':
      void sendAction({
        type: 'armory.upgradeSkill',
        targetUid: btn.dataset.uid,
        useRuneStones: (state.player.inventory.rune_stone || 0) > 0
      })
      break
    case 'armory-salvage':
      void sendAction({ type: 'armory.salvage', uid: btn.dataset.uid })
      break
    case 'armory-wear':
      void sendAction({ type: 'armory.wear', uid: btn.dataset.uid })
      break
    case 'armory-equip-best':
      void sendAction({ type: 'armory.equipBest' })
      break
    case 'armory-auto-grid':
      void sendAction({ type: 'armory.autoBuildGrid', strategy: btn.dataset.strategy })
      break
    case 'cycle-auto-salvage': {
      const current = state.player.settings?.autoSalvageTier || 'off'
      void sendAction({
        type: 'settings.update',
        patch: { autoSalvageTier: nextAutoSalvageTier(current) }
      })
      break
    }
    case 'forge-upgrade-quality':
      void sendAction({ type: 'armory.upgradeQuality', uid: btn.dataset.uid })
      break
    case 'forge-temper-material':
      void sendAction({
        type: 'armory.temper',
        targetUid: btn.dataset.uid,
        useMaterials: true
      })
      break
    case 'forge-reforge':
      void sendAction({
        type: 'armory.reforgeVariant',
        uid: btn.dataset.uid,
        auxItemId: selectedForgeAux || null
      })
      break
    case 'forge-set-core':
      void sendAction({ type: 'armory.setCore', uid: btn.dataset.uid })
      break
    case 'forge-add-grid': {
      const armory = state.armory || { presets: [] }
      const preset = (armory.presets || [])[armory.activePresetIndex] || { gridUids: [] }
      const slotIndex = (preset.gridUids || []).findIndex((u) => !u)
      if (slotIndex < 0) {
        showToast(t('盘位已满', 'pipeline full'))
        break
      }
      void sendAction({ type: 'armory.setGridSlot', slotIndex, uid: btn.dataset.uid })
      break
    }
    case 'nurture-advance':
      void sendAction({ type: 'nurture.advance', uid: btn.dataset.uid })
      break
    case 'nurture-element':
      void sendAction({
        type: 'nurture.setElement',
        uid: btn.dataset.uid,
        element: btn.dataset.element || null
      })
      break
    case 'ascend':
      void sendAction({ type: 'ascension.ascend', path: btn.dataset.path })
      break
    case 'plant-selected': {
      const plotIdx = Number(btn.dataset.plot)
      const chosen = selectedSeeds[plotIdx]
      const avail = chosen && (state.player.inventory[cropById(chosen)?.seedId || ''] || 0) > 0
        ? cropById(chosen)
        : CROPS.find((c) => (state.player.inventory[c.seedId] || 0) > 0)
      if (!avail) {
        showToast(t('暂无可用种子', 'no seeds available'))
        return
      }
      void sendAction({ type: 'farm.plant', plotIndex: plotIdx, cropId: avail.id })
      break
    }
    case 'buy-seed':
      void sendAction({ type: 'shop.buySeed', cropId: btn.dataset.crop, qty: 1 })
      break
    case 'harvest-all':
      void sendAction({ type: 'farm.harvestAll' })
      break
    case 'replant-all':
      void sendAction({ type: 'farm.replantAll' })
      break
    case 'unlock-golem':
      void sendAction({ type: 'farm.unlockGolem' })
      break
    case 'toggle-golem':
      void sendAction({ type: 'farm.toggleGolem' })
      break
    case 'alloc-mastery':
      void sendAction({
        type: 'mastery.spendPool',
        skill: btn.dataset.skill,
        targetId: btn.dataset.target,
        levels: 1
      })
      break
    case 'technique-equip':
      void sendAction({ type: 'technique.equip', techniqueId: btn.dataset.id })
      break
    case 'technique-unequip':
      void sendAction({ type: 'technique.unequip', techniqueId: btn.dataset.id })
      break
    case 'equip':
      void sendAction({ type: 'equip.wear', itemId: btn.dataset.item })
      break
    case 'salvage':
      void sendAction({ type: 'item.salvage', itemId: btn.dataset.item, qty: 1 })
      break
    case 'unequip':
      void sendAction({ type: 'equip.remove', slot: btn.dataset.slot })
      break
    case 'set-food':
      void sendAction({ type: 'combat.setFood', itemId: btn.dataset.item })
      break
    case 'sell':
      void sendAction({ type: 'shop.sellItem', itemId: btn.dataset.item, qty: Number(btn.dataset.qty || 1) })
      break
    case 'dismiss-offline':
      void sendAction({ type: 'offline.dismiss' })
      break
    case 'set-eat-thr':
      void sendAction({ type: 'settings.update', patch: { autoEatThreshold: Number(btn.dataset.val) } })
      break
    case 'export':
      void exportSave()
      break
    case 'import': {
      const input = root.querySelector('input[data-save-import]')
      if (input) input.click()
      break
    }
  }
})

async function boot() {
  try {
    const [catRes, stateRes] = await Promise.all([
      req('catalog.get').catch(() => null),
      req('state.get')
    ])
    if (catRes) applyCatalog(catRes?.output ?? catRes)
    state = stateRes?.output ?? stateRes
    render()
  } catch (err) {
    root.innerHTML = `<div class="empty-state bad">load error: ${esc(err?.message || err)}</div>`
  }

  if (orca?.plugin?.on) {
    orca.plugin.on('state.sync', (payload) => {
      state = payload
      render({ fromSync: true })
    })
  }

  // Keep panel tick rate at 1s while visible
  pingTimer = setInterval(() => {
    if (!document.hidden) {
      void req('panel.ping').catch(() => {})
    }
  }, 15_000)

  window.addEventListener('beforeunload', () => {
    if (pingTimer) clearInterval(pingTimer)
  })
}

void boot()
