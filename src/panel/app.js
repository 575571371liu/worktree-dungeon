import {
  AUTO_GRID_MODES,
  AWAKE_PATHS,
  GEM2_OPTIONS,
  OMEN_RULE_LABELS,
  RAID_TIER_GROUPS,
  SALVAGE_TIERS,
  TAB_DEFS,
  analyzeSquadForRaid,
  buffLabel,
  currencyLabel,
  endlessAffixLabel,
  esc,
  findDropSources,
  fmtNum,
  formatGridDelta,
  formatSharedBonus,
  formatSkillEffects,
  formatSummonBrief,
  formatWeaponStats,
  labelOf,
  matLabel,
  pct,
  renderPips,
  seriesLabel,
  simulateGridMetrics,
  tr
} from './catalog.js'

const orca = window.orca
const slotTopbar = document.getElementById('slot-topbar')
const slotTabs = document.getElementById('slot-tabs')
const slotBody = document.getElementById('slot-body')
const slotToast = document.getElementById('slot-toast')

let state = null
let catalog = null
let activeTab = 'battle'
let selectedRaidId = 'tutorial'
let selectedWeaponUid = ''
let selectedStarMat = 'weapon_scrap'
let selectedGem2 = 'highHp'
let forgeSubTab = 'enhance'
let forgeFilterSeries = 'all'
let forgeFilterElement = 'all'
let selectedPickId = ''
let lastPullText = ''
let exportText = ''
let importText = ''
let confirmReset = false
let logsExpanded = false
let activeGridSlot = null
let gridPickerElement = 'all'
let gridPickerRarity = 'all'
let gridPickerSeries = 'all'
let vaultCodexSection = null
let inspectUnitKey = null
let inspectSkillIdx = 0
let battleInspectUnit = null
let battleInspectSkill = 0
let lastAnimatedActionAt = 0
let prevBattleSnap = null
let bossBeatTimer = null
let lootExpanded = true

function renderUnitBuffPills(u, idx, isGuarding, ops) {
  const pills = []
  if ((u.invincible || 0) > 0) pills.push(`<span class="buff-pill bp-invuln">${tr(ops, '无敌', 'INV')}${u.invincible}${tr(ops, '回', 'T')}</span>`)
  if (isGuarding) pills.push(`<span class="buff-pill bp-guard">${tr(ops, '防-70%', 'GRD-70%')}</span>`)
  if (u.elemShield && u.elemShield.turns > 0) {
    const elLbl = elementLabel(u.elemShield.element)
    pills.push(`<span class="buff-pill bp-elem-${esc(u.elemShield.element)}">${esc(elLbl)}${tr(ops, '盾', 'Shd')}-${Math.round((u.elemShield.reduce || 0) * 100)}%</span>`)
  }
  if ((u.shield || 0) > 0) pills.push(`<span class="buff-pill bp-shield">${tr(ops, '白盾', 'SHD')}${fmtNum(u.shield)}</span>`)
  if ((u.taunt || 0) > 0) pills.push(`<span class="buff-pill bp-taunt">${tr(ops, '嘲讽', 'TNT')}${u.taunt}</span>`)
  if ((u.endure || 0) > 0) pills.push(`<span class="buff-pill bp-endure">${tr(ops, '免死', 'END')}${u.endure}</span>`)
  if ((u.evade || 0) > 0) pills.push(`<span class="buff-pill bp-evade">${tr(ops, '闪避', 'EVD')}${u.evade}</span>`)
  const hasWaterRegen = idx > 0 && u.element === 'water' && u.hp > 0
  if (hasWaterRegen || (u.debuffs || []).includes('regen')) {
    pills.push(`<span class="buff-pill bp-regen">${tr(ops, '再生', 'Regen')}</span>`)
  }
  for (const db of u.debuffs || []) {
    if (db === 'regen') continue
    pills.push(`<span class="buff-pill bp-debuff">${esc(buffLabel(db, ops))}</span>`)
  }
  return pills.length ? pills.join('') : `<span class="muted" style="font-size:10px">${tr(ops, '无增益', 'No buffs')}</span>`
}

let pointerDownInBody = false
let selectFocused = false
let lastInteractAt = 0
let lastTopbarStruct = ''
let lastTabsHtml = ''
let lastBodyHtml = ''
let lastBattleStructKey = ''
let lastForgeStructKey = ''
let toastTimer = null
let toastData = null

const spriteStatus = new Map()
function spriteHtml(src, cls) {
  if (opsMode()) return ''
  const st = spriteStatus.get(src)
  if (st === 'ok') return `<img class="sprite-img ${cls}" src="${esc(src)}" alt="">`
  if (st === 'missing' || st === 'loading') return ''
  spriteStatus.set(src, 'loading')
  if (typeof Image !== 'undefined') {
    const probe = new Image()
    probe.onload = () => {
      spriteStatus.set(src, 'ok')
      render(true)
    }
    probe.onerror = () => {
      spriteStatus.set(src, 'missing')
    }
    probe.src = src
  } else {
    spriteStatus.set(src, 'missing')
  }
  return ''
}

async function request(name, input) {
  if (!orca?.host?.call) return Promise.reject(new Error('Orca host unavailable'))
  const res = await orca.host.call('plugin.request', input === undefined ? { name } : { name, input })
  return res && typeof res === 'object' && 'output' in res ? res.output : res
}

function opsMode() {
  return Boolean(state?.player?.settings?.opsDisguise)
}

function t(zh, ops) {
  return tr(opsMode(), zh, ops)
}

function showToast(text, tone = 'info') {
  toastData = { text, tone }
  renderToast()
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastData = null
    renderToast()
  }, 2600)
}

function renderToast() {
  if (!slotToast) return
  if (!toastData) {
    slotToast.innerHTML = ''
    return
  }
  const cls = toastData.tone === 'good' ? 'toast-good' : toastData.tone === 'bad' ? 'toast-bad' : ''
  slotToast.innerHTML = `<div class="toast ${cls}">${esc(toastData.text)}</div>`
}

function byId(list, id) {
  return Array.isArray(list) ? list.find((item) => item.id === id) || null : null
}

function weaponLabel(defId) {
  const def = byId(catalog?.weapons, defId)
  return def ? labelOf(def, opsMode(), defId) : defId
}

function weaponSeriesLabel(seriesId) {
  return seriesLabel(seriesId, catalog?.weaponSeries, opsMode())
}

function elementLabel(el) {
  const def = byId(catalog?.elements, el)
  return def ? labelOf(def, opsMode(), el) : el
}

function classLabel(id) {
  const def = byId(catalog?.classes, id)
  return def ? labelOf(def, opsMode(), id) : id
}

function allyLabel(id) {
  const def = byId(catalog?.allies, id)
  return def ? labelOf(def, opsMode(), id) : id
}

function summonLabel(id) {
  const def = byId(catalog?.summons, id)
  return def ? labelOf(def, opsMode(), id) : id
}

function raidLabel(id) {
  const def = byId(catalog?.raids, id)
  return def ? labelOf(def, opsMode(), id) : id
}

function cropLabel(id) {
  const def = byId(catalog?.crops, id)
  return def ? labelOf(def, opsMode(), id) : id
}

function unitDisplayName(unit, index) {
  if (index === 0) return classLabel(unit.id)
  return allyLabel(unit.id)
}

function activePreset() {
  const r = state?.roster
  if (!r || !Array.isArray(r.presets)) return null
  return r.presets[r.activePresetIndex] || r.presets[0] || null
}

function lowestAliveAllyIndex(units) {
  let best = -1
  let bestRatio = Infinity
  for (let i = 0; i < units.length; i++) {
    const u = units[i]
    if (!u || u.hp <= 0 || u.hp >= u.maxHp) continue
    const ratio = u.hp / Math.max(1, u.maxHp)
    if (ratio < bestRatio) {
      bestRatio = ratio
      best = i
    }
  }
  return best
}

function equippedUids(roster) {
  const set = new Set()
  for (const pre of roster?.presets || []) {
    if (pre.mainhandUid) set.add(pre.mainhandUid)
    for (const u of pre.gridUids || []) if (u) set.add(u)
  }
  return set
}

function syncSelections() {
  if (!state || !catalog) return
  if (state.battle?.activeRaidId) {
    selectedRaidId = state.battle.activeRaidId
  } else if (!byId(catalog.raids, selectedRaidId)) {
    selectedRaidId = catalog.raids[0]?.id || 'tutorial'
  }
  const weapons = state.roster?.weapons || []
  if (!weapons.some((w) => w[0] === selectedWeaponUid)) {
    selectedWeaponUid = weapons[0]?.[0] || ''
  }
  const picks = (catalog.pickIds || []).filter((id) => {
    const hasAlly = (state.roster?.allies || []).some((a) => a[0] === id)
    const hasSummon = (state.roster?.summons || []).some((s) => s[0] === id)
    return !hasAlly && !hasSummon
  })
  if (!picks.includes(selectedPickId)) {
    selectedPickId = picks[0] || ''
  }
}

async function dispatch(action) {
  try {
    const res = await request('action.dispatch', action)
    if (res?.state) {
      state = res.state
      syncSelections()
    }
    if (res?.ok) {
      if (action.type === 'gacha.pull') lastPullText = res.message || ''
      showToast(res.message || t('已完成。', 'Done.'), 'good')
    } else {
      showToast(res?.message || t('操作失败。', 'Action failed.'), 'bad')
    }
    if (activeTab === 'battle' && battleStructKey() === lastBattleStructKey && patchBattleLive()) {
      renderTopbar()
      return res
    }
    render(true)
    return res
  } catch {
    showToast(t('请求失败。', 'Request failed.'), 'bad')
    return null
  }
}

function renderTopbar() {
  if (!slotTopbar || !state) return
  const p = state.player
  const b = state.battle
  const ops = opsMode()
  const auraPct = Math.round((state.aura || 0) * 100)
  const raidName = b.activeRaidId ? raidLabel(b.activeRaidId) : t('待命', 'Idle')
  const structKey = `${ops ? 1 : 0}|${p.sleeping ? 1 : 0}`
  if (structKey !== lastTopbarStruct || !slotTopbar.querySelector('[data-tb="rank"]')) {
    lastTopbarStruct = structKey
    slotTopbar.innerHTML = `
      <div class="topbar-info">
        <span class="badge badge-info mono" data-tb="rank"></span>
        <span class="badge topbar-raid" data-tb="raid"></span>
        <span class="badge badge-good" data-tb="aura"></span>
        <span class="badge badge-warn mono" data-tb="chests"></span>
      </div>
      <div class="topbar-actions">
        <button class="btn btn-sm ${ops ? 'btn-active' : ''}" data-act="toggle-ops">${ops ? 'Ops:ON' : t('伪装', 'Ops')}</button>
        <button class="btn btn-sm ${p.sleeping ? 'btn-active' : ''}" data-act="toggle-sleep">${p.sleeping ? t('唤醒', 'Wake') : t('休眠', 'Sleep')}</button>
      </div>`
  }
  const rankEl = slotTopbar.querySelector('[data-tb="rank"]')
  const raidEl = slotTopbar.querySelector('[data-tb="raid"]')
  const auraEl = slotTopbar.querySelector('[data-tb="aura"]')
  const chestEl = slotTopbar.querySelector('[data-tb="chests"]')
  if (rankEl) {
    rankEl.textContent = `Lv.${p.rank} · S${p.unlockedStage}`
    rankEl.title = `${t('经验', 'XP')}: ${p.xp} / ${Math.round(400 * Math.pow(Math.max(1, p.rank), 1.65))}`
  }
  if (raidEl) raidEl.textContent = `${raidName}${b.activeRaidId ? ` T${b.turn}` : ''}`
  if (auraEl) auraEl.textContent = `${t('专注', 'Aura')} +${auraPct}%`
  if (chestEl) chestEl.textContent = `${p.focusChests}${t('匣', 'q')}`
}

function renderTabs() {
  if (!slotTabs || !state) return
  const ops = opsMode()
  const html = TAB_DEFS.map((tab) => {
    const active = activeTab === tab.id ? 'active' : ''
    return `<button class="tab-btn ${active}" role="tab" aria-selected="${active ? 'true' : 'false'}" data-tab="${tab.id}">${esc(ops ? tab.ops : tab.zh)}</button>`
  }).join('')
  if (html !== lastTabsHtml) {
    lastTabsHtml = html
    slotTabs.innerHTML = html
  }
}

function renderBattleTab() {
  const p = state.player
  const b = state.battle
  const r = state.roster
  const ops = opsMode()
  const raids = catalog?.raids || []
  const raidOptions = RAID_TIER_GROUPS.map((grp) => {
    const groupRaids = raids.filter((rd) => (rd.tier ?? 0) === grp.tier)
    if (!groupRaids.length) return ''
    const opts = groupRaids.map((rd) => {
      const locked = rd.stage > p.unlockedStage
      const lbl = `${labelOf(rd, ops, rd.id)} (S${rd.stage}${locked ? ` · ${t('未开放', 'locked')}` : ''})`
      return `<option value="${esc(rd.id)}" ${rd.id === selectedRaidId ? 'selected' : ''} ${locked ? 'disabled' : ''}>${esc(lbl)}</option>`
    }).join('')
    return `<optgroup label="${esc(ops ? grp.ops : grp.zh)}">${opts}</optgroup>`
  }).join('')

  const selRaid = byId(raids, selectedRaidId)
  const curLayer = Math.max(1, b.tribulationLayer || 1)
  const bestLayer = Math.max(0, b.tribulationBestLayer || 0)
  const maxSelectableLayer = Math.max(1, bestLayer + 1)
  const affixTxt = endlessAffixLabel(curLayer, catalog?.endlessAffixes, ops)
  const specialRaidHint = selRaid?.endless
    ? `<div class="raid-layer-bar">
        <span class="mono">${t(`第 ${curLayer} 层 · 最高 ${bestLayer} 层`, `L${curLayer} · Best ${bestLayer}`)} <span class="badge">${esc(affixTxt)}</span></span>
        <span class="row" style="gap:4px">
          <button class="btn btn-xs" data-act="layer-dec" ${curLayer <= 1 ? 'disabled' : ''}>-1</button>
          <button class="btn btn-xs" data-act="layer-inc" ${curLayer >= maxSelectableLayer ? 'disabled' : ''}>+1</button>
        </span>
      </div>`
    : selRaid?.monoElement
      ? `<div class="raid-hint">${t('纯色试炼：出战 4 人必须与主手同属性。', 'Mono trial: all 4 units must share one element.')}</div>`
      : ''

  const nextHint = state.nextStageHint
    ? (ops ? state.nextStageHint.en : state.nextStageHint.zh)
    : t('已全部开放。', 'All stages unlocked.')

  const boss = b.boss
  const bossRaid = b.activeRaidId ? byId(raids, b.activeRaidId) : null
  const bossHpPct = boss ? Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100))) : 0
  const bossBuffs = boss
    ? [
        boss.hitShield > 0 ? `${t('计数盾', 'HitShd')} ${boss.hitShield}${t('层', '')}` : '',
        boss.defenseDown > 0 ? `${t('破甲', 'DEF-')} ${pct(boss.defenseDown)}` : '',
        boss.attackDown > 0 ? `${t('降攻', 'ATK-')} ${pct(boss.attackDown)}` : '',
        boss.vulnerable > 0 ? `${t('易伤', 'VULN')} ${boss.vulnerable}T` : '',
        boss.noPotion > 0 ? `${t('禁药', 'NO_RX')} ${boss.noPotion}T` : '',
        ...(boss.buffs || []).map((bf) => buffLabel(bf, ops))
      ].filter(Boolean)
    : []

  const hpTriggers = bossRaid?.hpTriggers || []
  const triggeredMarks = b.triggeredHpMarks || []
  const phaseTotal = hpTriggers.length + 1
  const phaseNow = Math.min(phaseTotal, triggeredMarks.length + 1)
  const nextTrigger = hpTriggers.find((trDef) => !triggeredMarks.includes(trDef.hpPct))
  const hpTicksHtml = hpTriggers.map((trDef) => {
    const done = triggeredMarks.includes(trDef.hpPct)
    return `<span class="boss-hp-tick ${done ? 'done' : ''}" style="left:${trDef.hpPct}%" title="${esc(`${trDef.hpPct}% ${labelOf(trDef.omen, ops, trDef.omen.id)}`)}"></span>`
  }).join('')
  const subParts = b.subParts || []
  const targetIdx = b.targetIndex || 0
  const hasShieldSub = subParts.some((sp) => sp.hp > 0 && sp.role === 'shield')
  const roleLabel = (role) => role === 'shield' ? t('护盾翼-35%', 'Ward-35%') : role === 'heal' ? t('治愈翼+3%', 'Mend+3%') : t('攻伐翼', 'Strike')
  const subPartsHtml = subParts.length
    ? `<div class="subpart-grid">${subParts.map((sp, i) => {
        const spPct = Math.max(0, Math.min(100, Math.round((sp.hp / Math.max(1, sp.maxHp)) * 100)))
        const isTgt = targetIdx === i + 1 && sp.hp > 0
        const dead = sp.hp <= 0
        return `<button class="subpart-card ${isTgt ? 'targeted' : ''} ${dead ? 'dead' : ''}" data-act="battle-target" data-target="${i + 1}" data-live="sub-card-${i}" ${dead ? 'disabled' : ''}>
          <div class="row-between" style="gap:4px">
            <span class="ellipsis"><strong>${esc(ops ? sp.opsName : sp.name)}</strong></span>
            <span class="muted mono nowrap" data-live="sub-tgt-${i}">${dead ? t('已击破', 'Down') : isTgt ? t('锁定', 'TGT') : roleLabel(sp.role)}</span>
          </div>
          <div class="bar"><div class="bar-fill bar-boss" data-live="sub-bar-${i}" style="width:${spPct}%"></div></div>
          <div class="row-between muted mono" style="font-size:10px">
            <span data-live="sub-hp-${i}">${fmtNum(sp.hp)}/${fmtNum(sp.maxHp)}</span>
            <span data-live="sub-chg-${i}">${sp.role === 'atk' ? renderPips(sp.charge, sp.chargeMax) : roleLabel(sp.role)}</span>
          </div>
        </button>`
      }).join('')}</div>`
    : ''

  const statusSlotMeta = b.pendingOmen
    ? (() => {
        const ruleMeta = OMEN_RULE_LABELS[b.pendingOmen.cancelRule.kind]
        const ruleName = ruleMeta ? (ops ? ruleMeta.ops : ruleMeta.zh) : b.pendingOmen.cancelRule.kind
        const omenName = bossRaid
          ? labelOf(
              [bossRaid.chargeOmen, ...(bossRaid.hpTriggers || []).map((x) => x.omen)].find((o) => o.id === b.pendingOmen.id) || bossRaid.chargeOmen,
              ops,
              t('强力攻击', 'Heavy load')
            )
          : t('强力攻击', 'Heavy load')
        return {
          cls: 'boss-status-slot boss-status-omen',
          text: `${t('预警', 'ALERT')}: ${b.pendingOmen.aoe ? t('[全体] ', '[AOE] ') : t('[单体] ', '[1T] ')}${omenName} · ${t('解除', 'Cancel')}: ${ruleName} (${Math.round(b.pendingOmen.progress)}/${b.pendingOmen.cancelRule.target})`
        }
      })()
    : b.result
      ? (() => {
          const waitSec = Math.max(1, Math.ceil((b.respawnMs || 0) / 1000))
          return {
            cls: 'boss-status-slot boss-status-result',
            text:
              b.result === 'won'
                ? t(`讨伐成功！${waitSec}s 后进入下一场（可查看下方战利品）`, `Cleared! Next run in ${waitSec}s`)
                : t(`战败重整中，${waitSec}s 后重新挑战…`, `Wiped, regrouping in ${waitSec}s…`)
          }
        })()
      : {
          cls: 'boss-status-slot boss-status-idle',
          text: nextTrigger
            ? `${t('下个血线', 'Next HP')}: ${nextTrigger.hpPct}% ${nextTrigger.omen.aoe ? t('[全体] ', '[AOE] ') : t('[单体] ', '[1T] ')}${labelOf(nextTrigger.omen, ops, nextTrigger.omen.id)}`
            : t('交战中 · Boss 普攻 [单体]', 'Engaged · Boss normal [1T]')
        }
  const statusSlotHtml = `<div class="${statusSlotMeta.cls}" data-live="boss-status">${esc(statusSlotMeta.text)}</div>`

  const la = b.lastAction
  const formatBossActionLine = (action) => {
    if (!action) return t('等待首轮交锋…', 'Waiting for first strike…')
    const base = ops ? action.ops : action.zh
    if (action.bossHit) {
      const bh = action.bossHit
      const scope = bh.aoe
        ? t('[全体命中]', '[AOE]')
        : `${t('[单体→#', '[1T->#')}${(bh.targets?.[0] ?? 0) + 1}]`
      return `${base} · Boss ${scope}`
    }
    return base
  }
  const bossImpactText = formatBossActionLine(la)
  const bossFxTone = !la
    ? ''
    : la.burstUnits?.length
      ? 'fx-burst'
      : la.kind === 'attack' || la.zh.includes('伤害')
        ? 'fx-dmg'
        : (la.zh.includes('破甲') || la.zh.includes('降攻') || la.zh.includes('充能') || la.zh.includes('驱散'))
          ? 'fx-debuff'
          : ''

  const bossCard = boss
    ? `
      <div class="card boss-card el-${esc(boss.element)}" data-live="boss-card">
        <span class="fx-float-tag mono" data-live="boss-float"></span>
        <div class="boss-head">
          ${spriteHtml(`assets/bosses/${b.activeRaidId}.png`, 'sprite-boss')}
          <div style="min-width:0;flex:1">
            <div class="row-between">
              <div class="ellipsis" style="display:flex;align-items:center;gap:4px;min-width:0">
                <strong class="ellipsis">${esc(labelOf(bossRaid, ops, b.activeRaidId))}${bossRaid?.endless ? ` L${curLayer}` : ''}</strong>
                <span class="badge el-badge-${esc(boss.element)}">${esc(elementLabel(boss.element))}</span>
                ${phaseTotal > 1 ? `<span class="phase-pill mono" data-live="boss-phase">P${phaseNow}/${phaseTotal}</span>` : ''}
                ${subParts.length ? `<button class="btn btn-xs ${targetIdx === 0 ? 'btn-primary' : ''}" data-act="battle-target" data-target="0" data-live="boss-main-tgt">${targetIdx === 0 ? t('锁定本体', 'Main TGT') : t('切本体', 'Main')}</button>` : ''}
              </div>
              <div class="mono nowrap" data-live="boss-hp-txt">${fmtNum(boss.hp)}/${fmtNum(boss.maxHp)} (${bossHpPct}%)</div>
            </div>
            <div class="boss-hp-wrap"><div class="bar-stage-hp"><div class="bar-ghost" data-live="boss-hp-ghost" style="width:${bossHpPct}%"></div><div class="bar-fill bar-boss" data-live="boss-hp-bar" style="width:${bossHpPct}%"></div></div>${hpTicksHtml}</div>
            <div class="row-between" style="gap:8px">
              <div class="pips nowrap" data-live="boss-pips">${t('充能', 'Charge')}: ${renderPips(boss.charge, boss.chargeMax)}</div>
              <div class="muted ellipsis" data-live="boss-buffs">${[hasShieldSub ? t('护盾翼减伤-35%', 'Ward -35%') : '', ...bossBuffs].filter(Boolean).length ? esc([hasShieldSub ? t('护盾翼减伤-35%', 'Ward -35%') : '', ...bossBuffs].filter(Boolean).join(' · ')) : t('无状态', 'No effects')}</div>
            </div>
          </div>
        </div>
        ${subPartsHtml}
        ${statusSlotHtml}
      </div>`
    : `<div class="card"><div class="muted">${t('当前待命，请选择副本后开战。', 'Idle. Select a raid and start.')}</div></div>`

  const vsBarHtml = boss
    ? `<div class="battle-vs-bar ${la?.burstUnits?.length ? 'vs-burst' : la?.kind === 'potion' ? 'vs-heal' : la ? 'vs-up' : ''}" data-live="vs-bar">
        <span class="vs-dir" data-live="vs-dir">${la?.burstUnits?.length ? '▲▲' : la?.kind === 'potion' ? '✦' : la ? '▲' : '·'}</span>
        <span class="ellipsis" data-live="boss-fx">${esc(bossImpactText)}</span>
      </div>`
    : ''

  const greenDisabled = !boss || b.result || b.potionsLeft.green <= 0 || boss.noPotion > 0 || lowestAliveAllyIndex(b.units) < 0
  const blueDisabled = !boss || b.result || b.potionsLeft.blue <= 0 || boss.noPotion > 0 || !b.units.some((u) => u.hp > 0 && u.hp < u.maxHp)

  const rawSpd = p.settings?.battleSpeed
  const curSpeed = rawSpd === 0.25 || rawSpd === 0.5 || rawSpd === 2 || rawSpd === 3 ? rawSpd : 1
  const controlBar = `
    <div class="card">
      <div class="row">
        <button class="btn btn-sm ${b.faEnabled ? 'btn-active' : ''}" data-act="toggle-fa">FA: ${b.faEnabled ? t('开', 'ON') : t('关', 'OFF')}</button>
        <button class="btn btn-sm ${curSpeed !== 1 ? 'btn-active' : ''}" data-act="cycle-speed" title="${t('切换速度: 0.25× / 0.5× / 1× / 2× / 3×', 'Cycle speed: 0.25x / 0.5x / 1x / 2x / 3x')}">${t('速度', 'Spd')}: ${curSpeed}×</button>
        <button class="btn btn-sm ${b.holdOugi ? 'btn-active' : ''}" data-act="toggle-hold">${b.holdOugi ? t('必杀: 留槽', 'Burst: Hold') : t('必杀: 自动', 'Burst: Auto')}</button>
        <button class="btn btn-sm ${b.guardAllQueued ? 'btn-active' : ''}" data-act="guard-all" data-live="guard-all-btn" ${!boss || b.result ? 'disabled' : ''}>${t('全队防御', 'Guard All')}</button>
      </div>
    </div>`

  const greenTargetBtns = (b.units || []).map((u, idx) => {
    const dis = !boss || b.result || b.potionsLeft.green <= 0 || boss.noPotion > 0 || u.hp <= 0 || u.hp >= u.maxHp
    return `<button class="btn btn-sm" data-act="potion-green-unit" data-unit="${idx}" data-live="cons-green-u-${idx}" ${dis ? 'disabled' : ''}>${esc(unitDisplayName(u, idx))}</button>`
  }).join('')

  const farmSummary = (p.farm || []).reduce((acc, plot) => {
    acc[plot.cropId] = (acc[plot.cropId] || 0) + 1
    return acc
  }, {})
  const farmText = Object.entries(farmSummary)
    .map(([cid, n]) => `${cropLabel(cid)}×${n}`)
    .join(' · ')

  const consumablesCard = `
    <div class="card">
      <div class="card-title">
        <span>${t('消耗品栏', 'Consumables')}</span>
        <span class="muted mono" data-live="cons-stock">${boss?.noPotion > 0 ? `${t('禁药', 'NO_RX')} ${boss.noPotion}T` : `${t('库存', 'Stock')} ${p.potionPool.green}/${p.potionPool.blue}`}</span>
      </div>
      <div class="row-between" style="margin-bottom:5px">
        <span><strong>${t('绿药 (单体+50%)', 'Green (+50% 1)')}</strong> <span class="muted mono" data-live="cons-green-left">${b.potionsLeft.green}/2</span></span>
        <button class="btn btn-sm" data-act="potion-green" data-live="cons-green-btn" ${greenDisabled ? 'disabled' : ''}>${t('急救最低血', 'Heal Lowest')}</button>
      </div>
      ${b.units?.length ? `<div class="row" style="margin-bottom:6px">${greenTargetBtns}</div>` : ''}
      <div class="row-between">
        <span><strong>${t('蓝药 (全队+40%)', 'Blue (+40% All)')}</strong> <span class="muted mono" data-live="cons-blue-left">${b.potionsLeft.blue}/1</span></span>
        <button class="btn btn-sm" data-act="potion-blue" data-live="cons-blue-btn" ${blueDisabled ? 'disabled' : ''}>${t('全队治疗', 'Heal Squad')}</button>
      </div>
      ${farmText ? `<div class="muted ellipsis" style="margin-top:5px">${t('后台补给', 'Auto Supply')}: ${esc(farmText)}</div>` : ''}
    </div>`

  const pre = activePreset()
  const unitCards = (b.units || []).map((u, idx) => {
    const shieldVal = Math.max(0, Math.round(u.shield || 0))
    const effDenom = Math.max(1, u.maxHp, u.hp + shieldVal)
    const hpBarPct = Math.max(0, Math.min(100, Math.round((u.hp / effDenom) * 100)))
    const shdBarPct = shieldVal > 0 ? Math.max(0, Math.min(100 - hpBarPct, Math.round((shieldVal / effDenom) * 100))) : 0
    const hpRatio = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)))
    const chgRatio = Math.max(0, Math.min(100, Math.round((u.charge / Math.max(1, u.chargeMax)) * 100)))
    const chgReady = u.charge >= 100
    const def = idx === 0 ? byId(catalog?.classes, u.id) : byId(catalog?.allies, u.id)
    const skills = def?.skills || []
    const canManual = !b.faEnabled && boss && !b.result && u.hp > 0
    const isGuarding = Boolean((u.guard || b.guardAllQueued) && u.hp > 0)
    const isActingUnit = b.lastAction?.kind === 'skill' && b.lastAction.unitIndex === idx
    const isBurstUnit = Boolean(b.lastAction?.burstUnits?.includes(idx))
    const isDrawerOpen = battleInspectUnit === idx
    const skillChipsHtml = skills.map((sk, sIdx) => {
      const cd = u.skillCds?.[sIdx] || 0
      const skName = labelOf(sk, ops, sk.id)
      const shortName = ops ? skName.split(' ')[0] : skName
      const cdBadge = cd > 0 ? `${cd}` : ''
      const effTxt = formatSkillEffects(sk.effects, ops)
      const castingCls = isActingUnit && b.lastAction.skillIndex === sIdx ? 'skill-casting' : ''
      const inspCls = isDrawerOpen && battleInspectSkill === sIdx ? 'is-inspected' : ''
      const title = `${skName} (CD ${sk.cd}${t('回合', 'T')}${cd > 0 ? ` · ${t('剩', 'CD')} ${cd}` : ` · ${t('就绪', 'Ready')}`})：${effTxt}`
      if (canManual && cd === 0) {
        return `<button class="skill-chip skill-${sk.color} is-ready ${castingCls} ${inspCls}" data-act="cast-skill" data-unit="${idx}" data-skill="${sIdx}" data-live="u-sk-${idx}-${sIdx}" title="${esc(title)}"><span class="skill-chip-txt">${esc(shortName)}</span><span class="skill-chip-cd mono" data-live="u-skcd-${idx}-${sIdx}">${cdBadge}</span></button>`
      }
      return `<button class="skill-chip skill-${sk.color} ${cd > 0 ? 'on-cd' : 'is-ready'} ${castingCls} ${inspCls}" data-act="inspect-battle-skill" data-unit="${idx}" data-skill="${sIdx}" data-live="u-sk-${idx}-${sIdx}" title="${esc(title)}"><span class="skill-chip-txt">${esc(shortName)}</span><span class="skill-chip-cd mono" data-live="u-skcd-${idx}-${sIdx}">${cdBadge}</span></button>`
    }).join('')

    const guardBtnHtml = canManual
      ? `<button class="btn btn-xs ${isGuarding ? 'btn-active' : ''}" data-act="guard-unit" data-unit="${idx}">${isGuarding ? t('防-70%', 'GRD') : t('防', 'Guard')}</button>`
      : isGuarding
        ? `<span class="guard-pill" data-live="u-guard-${idx}">${t('防御-70%', 'GRD-70%')}</span>`
        : `<span class="mono muted" data-live="u-hp-pct-${idx}" style="font-size:10px">${hpRatio}%</span>`

    const buffPillsHtml = renderUnitBuffPills(u, idx, isGuarding, ops)
    const castSk = isActingUnit ? skills[b.lastAction.skillIndex] : null
    const castLine = isActingUnit && b.lastAction
      ? (ops ? b.lastAction.ops : b.lastAction.zh).replace(/^#\d+\s+\S+\s+/, '▶ ')
      : isBurstUnit
        ? `${t('★ 释放必杀', '★ BURST')}${b.lastAction?.burstBonusZh ? ` · ${ops ? b.lastAction.burstBonusOps : b.lastAction.burstBonusZh}` : ''}`
        : ''
    const statusText = castLine || t('待命中', 'Ready')
    const statusFxCls = isBurstUnit
      ? 'fx-text-burst'
      : castLine && castSk
        ? `fx-text fx-text-${castSk.color}`
        : ''
    const chargeText = `${u.chargeMax > 100 ? `${u.charge}/${u.chargeMax}` : `${u.charge}%`}${chgReady ? (u.charge >= 200 ? '⚡⚡' : '⚡') : ''}`
    const hpMeterHtml = shieldVal > 0
      ? `${fmtNum(u.hp)}<span class="shield-num">+${fmtNum(shieldVal)}</span>`
      : `${fmtNum(u.hp)}/${fmtNum(u.maxHp)}`

    return `
      <div class="unit-card el-${esc(u.element)} ${u.hp <= 0 ? 'unit-dead' : ''} ${isActingUnit ? 'unit-acting' : ''} ${isGuarding ? 'unit-guarding' : ''} ${isDrawerOpen ? 'unit-selected' : ''}" data-live="u-card-${idx}">
        <span class="fx-float-tag mono" data-live="u-float-${idx}"></span>
        <div class="unit-card-head">
          <button class="unit-head-btn" data-act="toggle-battle-unit" data-unit="${idx}" title="${t('查看与操作角色技能', 'Inspect / cast unit skills')}">
            <span class="unit-ord mono">#${idx + 1}</span>
            ${spriteHtml(`assets/${idx === 0 ? 'classes' : 'allies'}/${u.id}.png`, 'sprite-unit')}
            <strong class="ellipsis">${esc(unitDisplayName(u, idx))}</strong>
            <span class="unit-el">${esc(elementLabel(u.element))}</span>
          </button>
          ${guardBtnHtml}
        </div>
        <div class="skill-chip-row">${skillChipsHtml}</div>
        <div class="meter-row">
          <span class="meter-lbl">${t('生命', 'HP')}</span>
          <div class="bar bar-hp-stack grow"><div class="bar-ghost" data-live="u-hp-ghost-${idx}" style="width:${hpBarPct}%"></div><div class="bar-fill bar-hp" data-live="u-hp-bar-${idx}" style="width:${hpBarPct}%"></div><div class="bar-fill bar-shield" data-live="u-shd-bar-${idx}" style="width:${shdBarPct}%"></div></div>
          <span class="meter-val mono" data-live="u-hp-txt-${idx}">${hpMeterHtml}</span>
        </div>
        <div class="meter-row">
          <span class="meter-lbl">${t('必杀', 'Bst')}</span>
          <div class="bar grow"><div class="bar-fill bar-charge ${chgReady ? 'charge-ready' : ''}" data-live="u-chg-bar-${idx}" style="width:${chgRatio}%"></div></div>
          <span class="meter-val mono ${chgReady ? 'charge-ready' : ''}" data-live="u-chg-txt-${idx}">${chargeText}</span>
        </div>
        <div class="unit-buff-bar" data-live="u-buffs-${idx}">${buffPillsHtml}</div>
        <div class="unit-status-line muted ${statusFxCls}" data-live="u-status-${idx}" title="${esc(statusText)}">${esc(statusText)}</div>
      </div>`
  }).join('')

  const battleDrawerHtml = (() => {
    if (battleInspectUnit === null || !b.units?.[battleInspectUnit]) return ''
    const idx = battleInspectUnit
    const u = b.units[idx]
    const def = idx === 0 ? byId(catalog?.classes, u.id) : byId(catalog?.allies, u.id)
    const skills = def?.skills || []
    const canAct = Boolean(boss && !b.result && u.hp > 0)
    const rows = skills.map((sk, sIdx) => {
      const cd = u.skillCds?.[sIdx] || 0
      const skName = labelOf(sk, ops, sk.id)
      const effTxt = formatSkillEffects(sk.effects, ops)
      const ready = canAct && cd === 0
      return `
        <div class="bsk-row skill-${esc(sk.color)} ${battleInspectSkill === sIdx ? 'active' : ''}">
          <div class="bsk-info">
            <div class="bsk-head">
              <span class="skill-dot skill-${esc(sk.color)}"></span>
              <strong>${esc(skName)}</strong>
              <span class="muted mono" data-live="bsk-cd-${sIdx}">${cd > 0 ? `${t('冷却中', 'CD')} ${cd}${t('回', 'T')}` : `${t('就绪', 'Ready')} (CD ${sk.cd}${t('回', 'T')})`}</span>
            </div>
            <div class="bsk-eff">${esc(effTxt)}</div>
          </div>
          <button class="btn btn-xs ${ready ? 'btn-primary' : ''}" data-act="cast-skill" data-unit="${idx}" data-skill="${sIdx}" data-live="bsk-btn-${sIdx}" ${ready ? '' : 'disabled'}>${cd > 0 ? `CD ${cd}` : t('施放', 'Cast')}</button>
        </div>`
    }).join('')
    const extraLines = []
    if (idx === 0) {
      const mhW = pre?.mainhandUid ? (r.weapons || []).find((w) => w[0] === pre.mainhandUid) : null
      const mhDef = mhW ? byId(catalog?.weapons, mhW[1]) : null
      const mhInfo = mhDef && catalog?.mainhandOugi?.[mhDef.kind]
        ? (['ultimate', 'primal', 'ancient_dragon', 'mastery_relic'].includes(mhDef.series)
            ? catalog.mainhandOugi[mhDef.kind].upgraded
            : catalog.mainhandOugi[mhDef.kind].base)
        : null
      if (mhInfo) extraLines.push(`${t('主手', 'Main')} · ${ops ? mhInfo.ops : mhInfo.zh}`)
    } else if (def?.kit) {
      extraLines.push(`${t('被动1', 'P1')}: ${ops ? def.kit.passives[0].ops : def.kit.passives[0].zh}`)
      extraLines.push(`${t('被动2', 'P2')}: ${ops ? def.kit.passives[1].ops : def.kit.passives[1].zh}`)
      extraLines.push(ops ? def.kit.ougiBonus.ops : def.kit.ougiBonus.zh)
    }
    return `
      <div class="battle-skill-drawer">
        <div class="row-between">
          <strong>#${idx + 1} ${esc(unitDisplayName(u, idx))} [${esc(elementLabel(u.element))}]</strong>
          <div class="row" style="gap:4px">
            <span class="muted mono" data-live="bsk-stat">${fmtNum(u.hp)}/${fmtNum(u.maxHp)} · ${t('必杀', 'Bst')} ${u.charge}%</span>
            <button class="btn btn-xs" data-act="close-battle-drawer">${t('收起', 'Close')}</button>
          </div>
        </div>
        ${rows}
        ${extraLines.map((ln) => `<div class="passive-row">${esc(ln)}</div>`).join('')}
      </div>`
  })()

  const summonSlots = pre ? [...(pre.mainSummonIds || []), ...(pre.subSummonIds || [])] : Array(6).fill(null)
  const manualSummonHtml = !b.faEnabled && boss && !b.result
    ? `<div class="card">
        <div class="card-title"><span>${t('召唤快捷栏', 'Summons')}</span></div>
        <div class="grid-6">
          ${summonSlots.map((sid, i) => {
            const cd = b.summonCds?.[i] || 0
            const owned = sid && (r.summons || []).some((s) => s[0] === sid)
            const lbl = sid ? summonLabel(sid) : t('空', 'Empty')
            return `<button class="btn btn-sm" data-act="cast-summon" data-slot="${i}" ${!owned || cd > 0 ? 'disabled' : ''}>${esc(lbl)}${cd > 0 ? ` (${cd})` : ''}</button>`
          }).join('')}
        </div>
      </div>`
    : ''

  const turnBtn = !b.faEnabled && boss && !b.result
    ? `<button class="btn btn-turn" data-act="next-turn">${t('攻击 / 推进回合', 'Attack / Next Turn')}</button>`
    : ''

  const logs = [...(b.logs || [])].reverse()
  const latestLog = logs[0] ? (ops ? logs[0].ops : logs[0].zh) : t('暂无记录', 'No logs')
  const logsHtml = logs.length
    ? logs.map((entry) => `<div class="log-item log-${entry.tone || 'info'}">${esc(ops ? entry.ops : entry.zh)}</div>`).join('')
    : `<div class="muted">${t('暂无战斗记录。', 'No battle logs yet.')}</div>`

  const loot = b.lastVictoryLoot
  const lootCardHtml = loot
    ? (() => {
        const isFresh = b.result === 'won'
        const wDef = loot.weaponId ? byId(catalog?.weapons, loot.weaponId) : null
        const wRar = (wDef?.rarity || 'r').toLowerCase()
        const chips = [
          `<span class="loot-chip mono">${t('金币', 'Gold')} +${loot.gold}</span>`,
          `<span class="loot-chip mono">${t('经验', 'XP')} +${loot.xp}</span>`,
          `<span class="loot-chip">${esc(matLabel(loot.materialId, ops))} <strong class="mono">×${loot.materialAmount}</strong></span>`,
          ...(wDef
            ? [`<span class="loot-chip ${wRar === 'ssr' && !loot.weaponSalvaged ? 'loot-hi' : ''}"><span class="rar-tag rar-${esc(wRar)} mono">${esc(wRar.toUpperCase())}</span>${esc(labelOf(wDef, ops, wDef.id))}${loot.weaponSalvaged ? ` (${t('已分解', 'Scrap')})` : ''}</span>`]
            : []),
          ...(loot.summonId
            ? [`<span class="loot-chip loot-hi">${t('召唤', 'Smn')}: ${esc(summonLabel(loot.summonId))}${loot.summonConverted ? ` → ${t('突破石+1', 'Tok+1')}` : '!'}</span>`]
            : []),
          ...(loot.firstClearChest ? [`<span class="loot-chip loot-hi">${t('首通宝箱 +1', 'First Clear Crate +1')}</span>`] : []),
          ...(loot.stardust ? [`<span class="loot-chip mono">${t('星尘', 'Dust')} +${loot.stardust}</span>`] : []),
          ...(loot.endlessChest ? [`<span class="loot-chip loot-hi">${t('5层宝箱 +1', '5F Crate +1')}</span>`] : [])
        ]
        return `<div class="card loot-card ${isFresh ? 'loot-fresh' : ''}" data-live="loot-card">
          <div class="row-between">
            <strong>${isFresh ? t('讨伐成功 · 战利品结算', 'Victory · Loot Summary') : t('上次战利品结算', 'Last Loot')} · ${esc(raidLabel(loot.raidId))}</strong>
            <button class="btn btn-xs" data-act="toggle-loot">${lootExpanded ? t('收起', 'Hide') : t('展开', 'Show')}</button>
          </div>
          ${lootExpanded || isFresh ? `<div class="loot-grid">${chips.join('')}</div>` : ''}
        </div>`
      })()
    : ''

  return `
    <div class="card">
      <div class="row">
        <select class="inp grow" data-sel="raid">${raidOptions}</select>
        <button class="btn btn-primary" data-act="raid-start">${t('开战', 'Start')}</button>
        <button class="btn" data-act="raid-stop" ${!b.activeRaidId ? 'disabled' : ''}>${t('撤退', 'Stop')}</button>
      </div>
      ${specialRaidHint}
      <div class="muted" style="margin-top:4px">${t('下一阶段', 'Next stage')}: ${esc(nextHint)}</div>
    </div>
    ${bossCard}
    ${vsBarHtml}
    ${controlBar}
    ${b.units?.length ? `<div class="card"><div class="card-title"><span>${t('4人小队', 'Squad (4)')}${b.guardAllQueued ? ` <span class="guard-pill">${t('全队防御 -70%', 'Guard All -70%')}</span>` : ''}</span><span class="muted">${b.faEnabled ? t('点角色/技能查看或施放', 'Click unit/skill') : t('点就绪技能直放', 'Click ready skill')}</span></div><div class="squad-grid-2x2">${unitCards}</div>${battleDrawerHtml}</div>` : ''}
    ${lootCardHtml}
    ${manualSummonHtml}
    ${turnBtn}
    ${consumablesCard}
    <div class="card card-logs">
      <button class="card-toggle" data-act="toggle-logs" aria-expanded="${logsExpanded ? 'true' : 'false'}">
        <span>${logsExpanded ? '▾' : '▸'} ${t('战斗日志', 'Logs')} <span class="muted mono" data-live="log-count">${logs.length}/20</span></span>
        ${logsExpanded ? '' : `<span class="muted log-preview" data-live="log-preview">${esc(latestLog)}</span>`}
      </button>
      ${logsExpanded ? `<div class="log-list" data-live="log-list" style="margin-top:6px">${logsHtml}</div>` : ''}
    </div>`
}

function groupWeapons(list, eqSet) {
  const map = new Map()
  for (const w of list || []) {
    const [uid, defId, star, slv, awakeType, awakeLv, gem2, gem3] = w
    const isEq = eqSet ? eqSet.has(uid) : false
    const key = isEq
      ? `eq|${uid}`
      : `${defId}|${star}|${slv}|${awakeType || ''}|${awakeLv || 0}|${gem2 || ''}|${gem3 || ''}`
    const existing = map.get(key)
    if (existing) {
      existing.count++
      existing.uids.push(uid)
    } else {
      map.set(key, { key, rep: w, count: 1, uids: [uid], isEq })
    }
  }
  return Array.from(map.values())
}

function weaponKindLabel(kind) {
  const def = byId(catalog?.weaponKinds, kind)
  return def ? labelOf(def, opsMode(), kind) : (kind || '')
}

function renderGridTab() {
  const r = state.roster
  const pre = activePreset()
  const ops = opsMode()
  if (!pre) return `<div class="card">${t('无可用编成。', 'No preset available.')}</div>`

  const g = state.gridSummary || {}
  const presetBtns = (r.presets || []).map((p, idx) =>
    `<button class="btn btn-sm ${idx === r.activePresetIndex ? 'btn-primary' : ''}" data-act="preset-select" data-idx="${idx}">${t('编成', 'P')}${idx + 1}</button>`
  ).join('')

  const autoBtns = AUTO_GRID_MODES.map((m) =>
    `<button class="btn btn-sm" data-act="auto-grid" data-mode="${m.id}">${esc(ops ? m.ops : m.zh)}</button>`
  ).join('')

  const p = state.player
  const classOpts = (catalog?.classes || []).map((c) => {
    const lv = p.classLevels?.[c.id] || 1
    const stageReq = Number(c.unlockStage) || 0
    const lockTag = stageReq > p.unlockedStage ? ` (S${stageReq})` : ''
    const kindTag = (c.weaponKinds || []).map((k) => weaponKindLabel(k)).join('/')
    const doneTag = lv >= 20 ? ` ★${formatSharedBonus(c.shared, ops)}` : ''
    return `<option value="${esc(c.id)}" ${c.id === pre.classId ? 'selected' : ''}>${esc(`${labelOf(c, ops, c.id)} [${kindTag}] Lv.${lv}/20${lockTag}${doneTag}`)}</option>`
  }).join('')
  const curClassDef = byId(catalog?.classes, pre.classId)
  const curMainWeapon = (r.weapons || []).find((w) => w[0] === pre.mainhandUid)
  const curMainDef = curMainWeapon ? byId(catalog?.weapons, curMainWeapon[1]) : null
  const renderSkillPreviewStrip = (unitKey, def, extraLines = []) => {
    const skills = def?.skills || []
    if (!skills.length) return ''
    const isOpen = inspectUnitKey === unitKey
    const chips = skills.map((sk, idx) => {
      const skName = labelOf(sk, ops, sk.id)
      const effTxt = formatSkillEffects(sk.effects, ops)
      const selectedCls = isOpen && inspectSkillIdx === idx ? 'is-inspected' : ''
      return `<button class="skill-chip skill-${esc(sk.color)} ${selectedCls}" data-act="toggle-inspect-unit" data-key="${unitKey}" data-skill="${idx}" title="${esc(`${skName} (CD ${sk.cd}T)：${effTxt}`)}"><span class="skill-chip-txt">${esc(skName)}</span></button>`
    }).join('')
    const detailRows = isOpen
      ? `<div class="skill-detail-box">
          <div class="row-between">
            ${def?.chargeMax === 200 ? `<span class="skill-detail-tag">${t('特性：200% 双发必杀槽', 'Trait: 200% Double Burst Gauge')}</span>` : `<span class="muted">${t('技能与被动详情', 'Skills & Passives')}</span>`}
            <button class="btn btn-xs" data-act="close-inspect-unit">${t('收起', 'Close')}</button>
          </div>
          ${skills.map((sk, i) => `
            <div class="skill-detail-row ${inspectSkillIdx === i ? 'active' : ''}">
              <span class="skill-dot skill-${esc(sk.color)}"></span>
              <strong>[${i + 1}] ${esc(labelOf(sk, ops, sk.id))}</strong>
              <span class="muted mono">CD ${sk.cd}${t('回', 'T')}</span>
              <span class="skill-detail-eff">${esc(formatSkillEffects(sk.effects, ops))}</span>
            </div>
          `).join('')}
          ${extraLines.map((ln) => `<div class="passive-row">${esc(ln)}</div>`).join('')}
        </div>`
      : ''
    return `<div class="skill-chip-row" style="margin:3px 0 4px">${chips}</div>${detailRows}`
  }
  const mhOugiInfo = curMainDef && catalog?.mainhandOugi?.[curMainDef.kind]
    ? (['ultimate', 'primal', 'ancient_dragon', 'mastery_relic'].includes(curMainDef.series)
        ? catalog.mainhandOugi[curMainDef.kind].upgraded
        : catalog.mainhandOugi[curMainDef.kind].base)
    : null
  const heroExtraLines = mhOugiInfo ? [`${t('主手', 'Main')} · ${ops ? mhOugiInfo.ops : mhOugiInfo.zh}`] : []
  const curClassSkillsHtml = renderSkillPreviewStrip('hero', curClassDef, heroExtraLines)
  const heroLinkHint = curClassDef
    ? `${t('主角属性随主手', 'Hero elem = Main')}: ${curMainDef ? esc(elementLabel(curMainDef.element)) : t('未装备主手', 'No mainhand')} · ${t('擅长武器', 'Kinds')}: ${esc((curClassDef.weaponKinds || []).map((k) => weaponKindLabel(k)).join('/'))}`
    : ''

  const unlockedShared = (catalog?.classes || [])
    .filter((c) => (p.classLevels?.[c.id] || 0) >= 20)
    .reduce(
      (acc, c) => {
        acc.attack += c.shared?.attack || 0
        acc.hp += c.shared?.hp || 0
        acc.cap += c.shared?.cap || 0
        acc.drop += c.shared?.drop || 0
        return acc
      },
      { attack: 0, hp: 0, cap: 0, drop: 0 }
    )
  const sharedSummaryTxt = formatSharedBonus(unlockedShared, ops)

  const allyOptsFor = (slotIdx) => {
    const chosen = pre.allyIds[slotIdx]
    const otherChosen = new Set(pre.allyIds.filter((_, i) => i !== slotIdx))
    return (r.allies || []).map(([aid, lv = 1, uncap = 0, awake = 0]) => {
      const def = byId(catalog?.allies, aid)
      const dis = otherChosen.has(aid) ? 'disabled' : ''
      const rarTag = def?.legendary ? t('传奇', 'LEG') : (def?.rarity || '').toUpperCase()
      const prefix = def ? `[${elementLabel(def.element)}·${rarTag}] ` : ''
      const growTag = ` Lv.${lv}/${40 + uncap * 10}${uncap > 0 ? ` ${uncap}★` : ''}${awake > 0 ? ` ${t('觉', 'T')}${awake}` : ''}`
      return `<option value="${esc(aid)}" ${aid === chosen ? 'selected' : ''} ${dis}>${esc(prefix + allyLabel(aid) + growTag)}</option>`
    }).join('')
  }

  const weaponByUid = new Map((r.weapons || []).map((w) => [w[0], w]))
  const renderWeaponTile = (slotKey, badgeText, uid, isMain) => {
    const w = uid ? weaponByUid.get(uid) : null
    const def = w ? byId(catalog?.weapons, w[1]) : null
    const isSelected = activeGridSlot === slotKey
    const elCls = def ? `el-${def.element}` : 'el-empty'
    if (!w || !def) {
      const needKind = isMain && curClassDef?.weaponKinds?.length
        ? curClassDef.weaponKinds.map((k) => weaponKindLabel(k)).join('/')
        : ''
      return `
        <button class="wgrid-tile ${isMain ? 'wgrid-main' : ''} el-empty ${isSelected ? 'selected' : ''}" data-act="select-grid-slot" data-slot="${slotKey}">
          <div class="wgrid-top"><span class="muted mono">${esc(badgeText)}</span></div>
          <div class="wgrid-ico wgrid-ico-empty">+</div>
          <div class="wgrid-name muted">${isMain ? t('请装主手', 'Pick Main') : t('空槽', 'Empty')}</div>
          ${needKind ? `<div class="wgrid-meta mono">[${esc(needKind)}]</div>` : ''}
        </button>`
    }
    const [, defId, star, slv] = w
    const kindTxt = weaponKindLabel(def.kind)
    const seriesTxt = weaponSeriesLabel(def.series)
    const rar = (def.rarity || 'r').toLowerCase()
    const statTxt = formatWeaponStats(def.stats, ops)
    const tip = `[${rar.toUpperCase()} · ${seriesTxt}] ${weaponLabel(defId)} ${star}★ SLv${slv} · ${t('攻', 'ATK')}${def.attack}${statTxt && statTxt !== '-' ? ` · ${statTxt}` : ''}`
    return `
      <button class="wgrid-tile ${isMain ? 'wgrid-main' : ''} ${elCls} ${isSelected ? 'selected' : ''}" data-act="select-grid-slot" data-slot="${slotKey}" title="${esc(tip)}">
        <div class="wgrid-top">
          <span class="mono">${esc(badgeText)}</span>
          <span class="wgrid-top-r"><span class="rar-tag rar-${esc(rar)} mono">${esc(rar.toUpperCase())}</span><span class="wgrid-el">${esc(elementLabel(def.element))}</span></span>
        </div>
        <div class="wgrid-ico">${spriteHtml(`assets/weapons/${def.id}.png`, 'sprite-weapon')}<span>${esc(kindTxt)}</span></div>
        <div class="wgrid-name">${esc(weaponLabel(defId))}</div>
        <div class="wgrid-series">${esc(seriesTxt)}</div>
        <div class="wgrid-meta mono">${star}★ Lv${slv}</div>
      </button>`
  }

  const pickerHtml = (() => {
    if (activeGridSlot === null) return ''
    const isMain = activeGridSlot === 'main'
    const currentUid = isMain ? pre.mainhandUid : pre.gridUids[Number(activeGridSlot)]
    const usedElsewhere = new Set([pre.mainhandUid, ...pre.gridUids].filter((u) => u && u !== currentUid))
    const classDef = byId(catalog?.classes, pre.classId)
    const allowedKinds = isMain && classDef?.weaponKinds ? new Set(classDef.weaponKinds) : null

    const candidates = (r.weapons || []).filter((w) => {
      if (usedElsewhere.has(w[0])) return false
      const def = byId(catalog?.weapons, w[1])
      if (!def) return false
      if (allowedKinds && !allowedKinds.has(def.kind)) return false
      if (gridPickerElement !== 'all' && def.element !== gridPickerElement) return false
      if (gridPickerRarity !== 'all' && def.rarity !== gridPickerRarity) return false
      if (gridPickerSeries !== 'all' && def.series !== gridPickerSeries) return false
      return true
    })

    const rarityRank = { ssr: 3, sr: 2, r: 1 }
    const grouped = groupWeapons(candidates, null).sort((a, b) => {
      const da = byId(catalog?.weapons, a.rep[1])
      const db = byId(catalog?.weapons, b.rep[1])
      const scoreA = (a.rep[0] === currentUid ? 1e9 : 0) + ((rarityRank[da?.rarity] || 0) * 100000) + (a.rep[2] * 1000) + (a.rep[3] * 20) + (da?.attack || 0)
      const scoreB = (b.rep[0] === currentUid ? 1e9 : 0) + ((rarityRank[db?.rarity] || 0) * 100000) + (b.rep[2] * 1000) + (b.rep[3] * 20) + (db?.attack || 0)
      return scoreB - scoreA
    })

    const slotTitle = isMain
      ? t('主手武器', 'Mainhand')
      : `${t('副槽', 'Sub')} #${Number(activeGridSlot) + 1}`

    const elemBtns = [
      { id: 'all', zh: '全', ops: 'All' },
      ...(catalog?.elements || []).map((e) => ({ id: e.id, zh: e.name, ops: e.opsName.slice(0, 3) }))
    ].map((e) => `<button class="btn btn-xs ${gridPickerElement === e.id ? 'btn-primary' : ''}" data-act="grid-filter-el" data-el="${e.id}">${esc(ops ? e.ops : e.zh)}</button>`).join('')

    const rarBtns = [
      { id: 'all', lbl: t('全品', 'All') },
      { id: 'ssr', lbl: 'SSR' },
      { id: 'sr', lbl: 'SR' },
      { id: 'r', lbl: 'R' }
    ].map((rb) => `<button class="btn btn-xs ${gridPickerRarity === rb.id ? 'btn-primary' : ''}" data-act="grid-filter-rar" data-rar="${rb.id}">${esc(rb.lbl)}</button>`).join('')

    const pickerSeriesOpts = `<option value="all" ${gridPickerSeries === 'all' ? 'selected' : ''}>${t('全部系列', 'All Series')}</option>` +
      (catalog?.weaponSeries || []).map((s) => `<option value="${esc(s.id)}" ${gridPickerSeries === s.id ? 'selected' : ''}>${esc(ops ? s.opsName : s.name)}</option>`).join('')

    const weaponDefMap = new Map((catalog?.weapons || []).map((w) => [w.id, w]))
    const partyUnitKinds = [
      curClassDef?.weaponKinds || [],
      ...(pre.allyIds || []).map((aid) => {
        const ad = byId(catalog?.allies, aid)
        return ad ? [ad.weaponKind] : []
      })
    ]
    const currentGridInsts = [pre.mainhandUid, ...pre.gridUids]
      .filter(Boolean)
      .map((u) => weaponByUid.get(u))
      .filter(Boolean)
    const baseMetrics = simulateGridMetrics(currentGridInsts, weaponDefMap, g.aura, partyUnitKinds)

    const rowsHtml = grouped.length
      ? grouped.map((grp) => {
          const [uid, defId, star, slv] = grp.rep
          const def = byId(catalog?.weapons, defId)
          const isCur = grp.uids.includes(currentUid)
          const rar = (def?.rarity || 'r').toLowerCase()
          const seriesTxt = def ? weaponSeriesLabel(def.series) : '-'
          const statTxt = def ? formatWeaponStats(def.stats, ops) : ''
          const subLine = `${seriesTxt} · ${t('攻', 'ATK')}${def?.attack || 0}${statTxt && statTxt !== '-' ? ` · ${statTxt}` : ''}`
          let deltaHtml = ''
          if (!isCur) {
            const nextUids = isMain
              ? [uid, ...pre.gridUids]
              : [pre.mainhandUid, ...pre.gridUids.map((u, idx) => (idx === Number(activeGridSlot) ? uid : u))]
            const nextInsts = nextUids.filter(Boolean).map((u) => weaponByUid.get(u)).filter(Boolean)
            const nextMetrics = simulateGridMetrics(nextInsts, weaponDefMap, g.aura, partyUnitKinds)
            const deltas = formatGridDelta(baseMetrics, nextMetrics, ops)
            if (deltas.length) {
              deltaHtml = `<div class="delta-row mono">${deltas.map((d) => `<span class="delta-${d.sign}">${esc(d.text)}</span>`).join('')}</div>`
            }
          }
          return `
            <button class="weapon-btn weapon-btn-col ${isCur ? 'selected' : ''}" data-act="pick-grid-weapon" data-uid="${esc(uid)}">
              <div class="weapon-btn-top">
                <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(rar.toUpperCase())}</span><span class="ellipsis"><strong>[${esc(elementLabel(def?.element))}·${esc(weaponKindLabel(def?.kind))}]</strong> ${esc(weaponLabel(defId))}${grp.count > 1 ? ` <span class="badge mono">×${grp.count}</span>` : ''}</span></span>
                <span class="mono muted nowrap">${star}★ Lv${slv}${isCur ? ` · ${t('当前', 'Cur')}` : ''}</span>
              </div>
              <div class="weapon-btn-sub">${esc(subLine)}</div>
              ${deltaHtml}
            </button>`
        }).join('')
      : `<div class="muted" style="padding:6px">${t('没有可装配的武器。', 'No eligible weapons.')}</div>`

    return `
      <div class="wgrid-picker">
        <div class="row-between" style="margin-bottom:5px">
          <strong>${t('编辑槽位', 'Edit Slot')}: ${esc(slotTitle)}</strong>
          <div class="row" style="gap:4px">
            ${!isMain && currentUid ? `<button class="btn btn-xs btn-danger" data-act="clear-grid-slot">${t('卸下', 'Clear')}</button>` : ''}
            <button class="btn btn-xs" data-act="close-grid-picker">${t('收起', 'Close')}</button>
          </div>
        </div>
        <div class="row" style="margin-bottom:4px;gap:3px">${elemBtns}</div>
        <div class="row" style="margin-bottom:6px;gap:4px">${rarBtns}<select class="inp" style="padding:2px 5px;font-size:11px;flex:1" data-sel="grid-series">${pickerSeriesOpts}</select></div>
        <div class="weapon-list">${rowsHtml}</div>
      </div>`
  })()

  const summonOptsFor = (currentId) => {
    const used = new Set([...(pre.mainSummonIds || []), ...(pre.subSummonIds || [])].filter((s) => s && s !== currentId))
    return `<option value="" ${!currentId ? 'selected' : ''}>-- ${t('空', 'Empty')} --</option>` +
      (r.summons || []).map(([sid, star]) => {
        const def = byId(catalog?.summons, sid)
        const brief = def ? ` (${formatSummonBrief(def, star, ops)})` : ''
        return `<option value="${esc(sid)}" ${sid === currentId ? 'selected' : ''} ${used.has(sid) ? 'disabled' : ''}>${esc(summonLabel(sid))} ${star}★${esc(brief)}</option>`
      }).join('')
  }

  const ownedSummonStarRows = (r.summons || []).length
    ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border)">
        <div class="row-between" style="margin-bottom:4px">
          <span class="muted">${t('召唤升星 (0★→3★)', 'Summon Star Up (0*→3*)')}</span>
          <span class="muted mono">${t('突破石', 'Tok')}:${p.materials?.summon_stone || 0} · ${t('碎片', 'Scrap')}:${p.materials?.weapon_scrap || 0}</span>
        </div>
        <div class="row" style="gap:4px">
          ${(r.summons || []).map(([sid, star]) => {
            const needScrap = (star + 1) * 15
            const canStar = star < 3 && ((p.materials?.summon_stone || 0) >= 1 || (p.materials?.weapon_scrap || 0) >= needScrap)
            return `<button class="btn btn-xs" data-act="summon-star" data-summon="${esc(sid)}" ${canStar ? '' : 'disabled'}>${esc(summonLabel(sid))} ${star}★${star < 3 ? ' ↑' : ''}</button>`
          }).join('')}
        </div>
      </div>`
    : ''

  const seraphicTxt = Array.isArray(g.seraphicElements) && g.seraphicElements.length > 0
    ? `×1.23 (${g.seraphicElements.map((e) => elementLabel(e)).join('/')})`
    : '-'
  const sevenFactors = [
    { lbl: t('常规', 'Normal'), val: pct(g.normal) },
    { lbl: t('领主', 'Lord'), val: pct(g.lord) },
    { lbl: t('遗物', 'Relic'), val: pct(g.relic) },
    { lbl: t('满血', 'HighHP'), val: pct(g.highHp) },
    { lbl: t('残血', 'LowHP'), val: pct(g.lowHp) },
    { lbl: t('暴击', 'Crit'), val: pct(g.crit) },
    { lbl: t('上限', 'Cap'), val: pct(g.cap) },
    { lbl: t('攻击', 'ATK'), val: fmtNum(g.attack) },
    { lbl: t('克制突破', 'Bane'), val: seraphicTxt },
    { lbl: t('真伤', 'TrueDmg'), val: `+${Math.round(g.trueDamage || 0)}` }
  ]

  return `
    <div class="card">
      <div class="card-title"><span>${t('6套编成预设', 'Presets (6)')}</span><span class="muted">${t('固定4人', '4-Unit')}</span></div>
      <div class="grid-6" style="margin-bottom:6px">${presetBtns}</div>
      <div class="row">
        <span class="muted">${t('自动组盘', 'Auto-grid')}:</span>
        ${autoBtns}
      </div>
    </div>
    <div class="card">
      <div class="card-title"><span>${t('职业与队友', 'Class & Allies')}</span><span class="muted">${t('点技能看详情', 'Click skill for info')} · ${t('满级共享', 'Lv20')}: ${esc(sharedSummaryTxt)}</span></div>
      <div class="slot-row"><span class="muted">${t('主角', 'Hero')}</span><select class="inp" data-preset="class">${classOpts}</select></div>
      ${curClassSkillsHtml}
      ${heroLinkHint ? `<div class="muted" style="margin-bottom:6px;font-size:11px">${heroLinkHint}</div>` : ''}
      ${[0, 1, 2].map((i) => {
        const allyDef = byId(catalog?.allies, pre.allyIds[i])
        const allyLines = allyDef?.kit
          ? [
              `${t('被动1', 'P1')}: ${ops ? allyDef.kit.passives[0].ops : allyDef.kit.passives[0].zh}`,
              `${t('被动2', 'P2')}: ${ops ? allyDef.kit.passives[1].ops : allyDef.kit.passives[1].zh}`,
              ops ? allyDef.kit.ougiBonus.ops : allyDef.kit.ougiBonus.zh
            ]
          : []
        return `<div class="slot-row"><span class="muted">${t('队友', 'Ally')} ${i + 1}</span><select class="inp" data-preset="ally" data-slot="${i}">${allyOptsFor(i)}</select></div>${renderSkillPreviewStrip(`ally${i}`, allyDef, allyLines)}`
      }).join('')}
    </div>
    <div class="card">
      <div class="card-title"><span>${t('10槽武器盘', 'Weapon Grid (10)')}</span><span class="muted">${t('点格子换装 · 切职业清空冲突主手', 'Click tile · Clears conflicting main')}</span></div>
      <div class="wgrid-layout">
        <div class="wgrid-main-wrap">
          ${renderWeaponTile('main', t('主手', 'MAIN'), pre.mainhandUid, true)}
        </div>
        <div class="wgrid-3x3">
          ${pre.gridUids.map((uid, i) => renderWeaponTile(String(i), `#${i + 1}`, uid, false)).join('')}
        </div>
      </div>
      ${pickerHtml}
    </div>
    <div class="card">
      <div class="card-title"><span>${t('7乘区实时面板', '7-Factor Summary')}</span></div>
      ${(g.synergy && (g.synergy.masteryMatches > 0 || g.synergy.typeBoostMatches > 0))
        ? `<div class="synergy-pill mono">${t('协同生效', 'Synergy')}: ${g.synergy.masteryMatches > 0 ? `${t('精通共鸣', 'Mastery')}×${g.synergy.masteryMatches} ` : ''}${g.synergy.typeBoostMatches > 0 ? `${t('同类强化', 'TypeMatch')} ${g.synergy.typeBoostMatches}/4 ` : ''}· ${t('上限', 'Cap')}+${Math.round((g.synergy.extraCap || 0) * 100)}%</div>`
        : ''}
      <div class="grid-7">
        ${sevenFactors.map((f) => `<div class="stat-box"><div class="stat-label">${esc(f.lbl)}</div><div class="stat-val mono">${esc(f.val)}</div></div>`).join('')}
      </div>
    </div>
    ${(() => {
      const targetRaidId = state.battle?.activeRaidId || selectedRaidId || 'lord'
      const targetRaid = byId(catalog?.raids, targetRaidId)
      if (!targetRaid) return ''
      const checks = analyzeSquadForRaid({ ...pre, _mainhandElement: curMainDef?.element || null }, targetRaid, g, catalog, ops)
      return `<div class="card">
        <div class="card-title">
          <span>${t('Boss 预警预检', 'Boss Omen Precheck')}</span>
          <span class="muted ellipsis">${esc(labelOf(targetRaid, ops, targetRaid.id))} [${esc(elementLabel(targetRaid.element))}]${targetRaid.hitShield ? ` · ${t('计数盾', 'HitShd')}${targetRaid.hitShield}` : ''}</span>
        </div>
        <div class="precheck-chips">${checks.length ? checks.map((c) => `<span class="precheck-chip tone-${c.tone}">${esc(c.text)}</span>`).join('') : `<span class="muted">${t('无特殊机制要求。', 'No special check.')}</span>`}</div>
      </div>`
    })()}
    <div class="card">
      <div class="card-title"><span>${t('召唤配置', 'Summons (2+4)')}</span><span class="muted">${t('全部自有', 'Owned only')}</span></div>
      ${pre.mainSummonIds.map((sid, i) => `<div class="slot-row"><span class="muted">${t('主召', 'Main')} ${i + 1}</span><select class="inp" data-preset="mainSummon" data-slot="${i}">${summonOptsFor(sid)}</select></div>`).join('')}
      ${pre.subSummonIds.map((sid, i) => `<div class="slot-row"><span class="muted">${t('副召', 'Sub')} ${i + 1}</span><select class="inp" data-preset="subSummon" data-slot="${i}">${summonOptsFor(sid)}</select></div>`).join('')}
      ${ownedSummonStarRows}
    </div>`
}

function renderForgeTab() {
  const p = state.player
  const r = state.roster
  const ops = opsMode()
  const eq = equippedUids(r)
  const weapons = r.weapons || []

  const subtabBar = `
    <div class="subtabs">
      <button class="btn btn-sm ${forgeSubTab === 'enhance' ? 'btn-primary' : ''}" data-act="forge-subtab" data-sub="enhance">${t('强化', 'Enhance')}</button>
      <button class="btn btn-sm ${forgeSubTab === 'craft' ? 'btn-primary' : ''}" data-act="forge-subtab" data-sub="craft">${t('打造', 'Craft')}</button>
      <button class="btn btn-sm ${forgeSubTab === 'allies' ? 'btn-primary' : ''}" data-act="forge-subtab" data-sub="allies">${t('伙伴', 'Allies')}</button>
      <button class="btn btn-sm ${forgeSubTab === 'legendary' ? 'btn-primary' : ''}" data-act="forge-subtab" data-sub="legendary">${t('传奇', 'Elite')}</button>
    </div>`

  let mainContent = ''
  if (forgeSubTab === 'allies') {
    const uncapCosts = catalog?.allyUncapCosts || []
    const rows = (r.allies || []).map(([aid, lv = 1, uncap = 0, awake = 0]) => {
      const def = byId(catalog?.allies, aid)
      if (!def) return ''
      const cap = 40 + uncap * 10
      const rar = def.legendary ? 'ssr' : (def.rarity || 'r')
      const nextUncap = uncap < 4 ? uncapCosts[uncap] : null
      const uncapMatEntries = nextUncap ? Object.entries(nextUncap.materials || {}) : []
      const canUncap = Boolean(
        nextUncap &&
        (p.gold || 0) >= nextUncap.gold &&
        uncapMatEntries.every(([m, q]) => (p.materials?.[m] || 0) >= q)
      )
      const uncapTxt = nextUncap
        ? `${t('突破', 'Uncap')}: ${nextUncap.gold}G · ${uncapMatEntries.map(([m, q]) => `${matLabel(m, ops)} ${p.materials?.[m] || 0}/${q}`).join(' · ')}`
        : t('突破已满 (4★)', 'Max Uncap (4*)')

      const nextAwake = awake < 8 ? awake + 1 : null
      const awakeGold = nextAwake ? nextAwake * 180 : 0
      const fragNeed = nextAwake ? nextAwake * 2 : 0
      const canAwake = Boolean(
        nextAwake &&
        (p.gold || 0) >= awakeGold &&
        ((p.materials?.awakening_fragment || 0) >= fragNeed || (p.materials?.awakening_stone || 0) >= 1)
      )
      const awakeTxt = nextAwake
        ? `${t('觉醒', 'Tune')}: ${awakeGold}G · ${matLabel('awakening_fragment', ops)} ${p.materials?.awakening_fragment || 0}/${fragNeed} (${t('或觉醒石×1', 'or stone x1')})`
        : t('觉醒已满 (Lv.8)', 'Max Tuned (Lv.8)')

      const pasTxt = def.kit
        ? `${ops ? def.kit.passives[0].ops : def.kit.passives[0].zh} · ${ops ? def.kit.passives[1].ops : def.kit.passives[1].zh}`
        : ''
      return `
        <div class="craft-row">
          <div class="row-between">
            <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(def.legendary ? 'LEG' : rar.toUpperCase())}</span><span class="ellipsis"><strong>[${esc(elementLabel(def.element))}·${esc(weaponKindLabel(def.weaponKind))}] ${esc(labelOf(def, ops, aid))}</strong></span></span>
            <span class="mono nowrap">Lv.${lv}/${cap} · ${uncap}★ · ${t('觉', 'T')}${awake}/8</span>
          </div>
          ${pasTxt ? `<div class="muted ellipsis" title="${esc(pasTxt)}">${esc(pasTxt)}</div>` : ''}
          <div class="row-between">
            <span class="muted mono ellipsis">${esc(uncapTxt)}</span>
            <button class="btn btn-xs ${canUncap ? 'btn-primary' : ''}" data-act="ally-uncap" data-ally="${esc(aid)}" ${canUncap ? '' : 'disabled'}>${uncap >= 4 ? t('满星', 'Max') : t('突破', 'Uncap')}</button>
          </div>
          <div class="row-between">
            <span class="muted mono ellipsis">${esc(awakeTxt)}</span>
            <button class="btn btn-xs ${canAwake ? 'btn-primary' : ''}" data-act="ally-awake" data-ally="${esc(aid)}" ${canAwake ? '' : 'disabled'}>${awake >= 8 ? t('满觉', 'Max') : t('觉醒', 'Tune')}</button>
          </div>
        </div>`
    }).join('')
    mainContent = `
      <div class="card">
        <div class="card-title">
          <span>${t('伙伴养成 (升级/突破/觉醒)', 'Ally Growth (Lv/Uncap/Tune)')}</span>
          <span class="muted mono">${t('金币', 'G')}:${p.gold} · ${t('碎屑', 'Frag')}:${p.materials?.awakening_fragment || 0}</span>
        </div>
        <div class="muted" style="margin-bottom:6px">${t('出战队友随通关自动升级；突破提升等级上限(40→80)与基础属性，觉醒进一步强化攻防。', 'Active allies gain XP on clears; Uncap raises Lv cap (40->80) and stats; Tune further boosts stats.')}</div>
        <div class="craft-list">${rows}</div>
      </div>`
  } else if (forgeSubTab === 'legendary') {
    const legAllies = (catalog?.allies || []).filter((a) => a.legendary)
    const stages = catalog?.legendaryStages || []
    const stageLocked = (p.unlockedStage || 0) < 5
    const rows = legAllies.map((a) => {
      const step = Math.min(5, r.legendaryProgress?.[a.id] || 0)
      const pctDone = Math.round((step / 5) * 100)
      const done = step >= 5
      const nextCost = done ? null : stages[step]
      const matEntries = nextCost ? Object.entries(nextCost.materials || {}) : []
      const enoughGold = nextCost ? (p.gold || 0) >= nextCost.gold : false
      const enoughMats = nextCost ? matEntries.every(([m, qty]) => (p.materials?.[m] || 0) >= qty) : false
      const canAdvance = !stageLocked && !done && enoughGold && enoughMats
      const costTxt = nextCost
        ? `${t('金币', 'Gold')} ${p.gold || 0}/${nextCost.gold} · ${matEntries.map(([m, qty]) => `${matLabel(m, ops)} ${p.materials?.[m] || 0}/${qty}`).join(' · ')}`
        : t('已入队并收录图鉴', 'Unlocked and cataloged')
      return `
        <div class="craft-row">
          <div class="row-between">
            <span class="ellipsis"><strong>[${esc(elementLabel(a.element))}·${esc(weaponKindLabel(a.weaponKind))}] ${esc(labelOf(a, ops, a.id))}</strong>${a.chargeMax === 200 ? ' <span class="badge badge-warn mono">200%</span>' : ''}</span>
            <span class="mono nowrap">${step}/5</span>
          </div>
          <div class="bar"><div class="bar-fill ${done ? 'bar-hp' : ''}" style="width:${pctDone}%"></div></div>
          <div class="row-between">
            <span class="muted mono ellipsis">${esc(costTxt)}</span>
            <button class="btn btn-sm ${canAdvance ? 'btn-primary' : ''}" data-act="legendary-advance" data-ally="${esc(a.id)}" ${canAdvance ? '' : 'disabled'}>${done ? t('已完成', 'Done') : stageLocked ? 'S5' : t('推进阶段', 'Advance')}</button>
          </div>
        </div>`
    }).join('')
    mainContent = `
      <div class="card">
        <div class="card-title">
          <span>${t('传奇伙伴制作 (5阶)', 'Elite Crafting (5 Steps)')}</span>
          <span class="muted mono">${stageLocked ? t('S5 开放', 'Unlocks S5') : `${t('金币', 'Gold')}:${p.gold}`}</span>
        </div>
        ${stageLocked ? `<div class="stat-summary">${t('达成阶段 S5 后开放 6 位传奇伙伴长线制作（不进抽卡池）。', 'Reach Stage S5 to unlock 6 long-term elite companions (not in queue).')}</div>` : ''}
        <div class="craft-list">${rows}</div>
      </div>`
  } else if (forgeSubTab === 'craft') {
    const craftables = (catalog?.weapons || [])
      .filter((w) => w.craftRecipe)
      .sort((a, b) => a.craftRecipe.stage - b.craftRecipe.stage || a.attack - b.attack)
    const invFull = weapons.length >= 300
    const rows = craftables.map((w) => {
      const rec = w.craftRecipe
      const locked = p.unlockedStage < rec.stage
      const enoughGold = (p.gold || 0) >= rec.gold
      const matEntries = Object.entries(rec.materials || {})
      const enoughMats = matEntries.every(([m, qty]) => (p.materials?.[m] || 0) >= qty)
      const canCraft = !locked && !invFull && enoughGold && enoughMats
      const matTxt = matEntries
        .map(([m, qty]) => `${matLabel(m, ops)} ${p.materials?.[m] || 0}/${qty}`)
        .join(' · ')
      const statTxt = formatWeaponStats(w.stats, ops)
      const rar = (w.rarity || 'r').toLowerCase()
      return `
        <div class="craft-row">
          <div class="row-between">
            <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(rar.toUpperCase())}</span><span class="ellipsis"><strong>[${esc(elementLabel(w.element))}·${esc(weaponSeriesLabel(w.series))}] ${esc(labelOf(w, ops, w.id))}</strong></span></span>
            <span class="mono muted nowrap">S${rec.stage} · ${t('攻', 'ATK')}${w.attack}</span>
          </div>
          <div class="muted ellipsis">${esc(statTxt)}</div>
          <div class="row-between">
            <span class="muted mono ellipsis">${t('金币', 'Gold')} ${p.gold || 0}/${rec.gold}${matTxt ? ` · ${esc(matTxt)}` : ''}</span>
            <button class="btn btn-sm ${canCraft ? 'btn-primary' : ''}" data-act="forge-craft" data-weapon="${esc(w.id)}" ${canCraft ? '' : 'disabled'}>${locked ? `S${rec.stage}` : t('打造', 'Craft')}</button>
          </div>
        </div>`
    }).join('')
    mainContent = `
      <div class="card">
        <div class="card-title">
          <span>${t('打造配方', 'Craft Recipes')} (${craftables.length})</span>
          <span class="mono muted">${weapons.length}/300 · ${t('金币', 'Gold')}:${p.gold}</span>
        </div>
        <div class="craft-list">${rows || `<div class="muted">${t('暂无配方。', 'No recipes.')}</div>`}</div>
      </div>`
  } else {
    const seriesList = catalog?.weaponSeries || []
    const seriesFilterOpts = `<option value="all" ${forgeFilterSeries === 'all' ? 'selected' : ''}>${t('全部系列', 'All Series')}</option>` +
      seriesList.map((s) => `<option value="${esc(s.id)}" ${forgeFilterSeries === s.id ? 'selected' : ''}>${esc(ops ? s.opsName : s.name)}</option>`).join('')
    const elementFilterOpts = `<option value="all" ${forgeFilterElement === 'all' ? 'selected' : ''}>${t('全部属性', 'All Elem')}</option>` +
      (catalog?.elements || []).map((e) => `<option value="${esc(e.id)}" ${forgeFilterElement === e.id ? 'selected' : ''}>${esc(ops ? e.opsName : e.name)}</option>`).join('')

    const filteredWeapons = weapons.filter((w) => {
      const def = byId(catalog?.weapons, w[1])
      if (!def) return true
      if (forgeFilterSeries !== 'all' && def.series !== forgeFilterSeries) return false
      if (forgeFilterElement !== 'all' && def.element !== forgeFilterElement) return false
      return true
    })

    const sel = filteredWeapons.find((w) => w[0] === selectedWeaponUid) || weapons.find((w) => w[0] === selectedWeaponUid) || filteredWeapons[0] || weapons[0]
    const selDef = sel ? byId(catalog?.weapons, sel[1]) : null
    const isUltimate = selDef?.series === 'ultimate'

    const groupedWeapons = groupWeapons(filteredWeapons, eq)
    const weaponListHtml = groupedWeapons.length
      ? groupedWeapons.map((grp) => {
          const [uid, defId, star, slv, awakeType, awakeLv] = grp.rep
          const def = byId(catalog?.weapons, defId)
          const isSel = sel && grp.uids.includes(sel[0])
          const rar = (def?.rarity || 'r').toLowerCase()
          const badge = grp.isEq ? ` [${t('装', 'EQ')}]` : grp.count > 1 ? ` ×${grp.count}` : ''
          const tag = def ? `[${elementLabel(def.element)}·${weaponSeriesLabel(def.series)}] ` : ''
          const awakeTxt = awakeType ? ` ${awakeType}:${awakeLv}` : ''
          return `<button class="weapon-btn ${isSel ? 'selected' : ''}" data-act="select-weapon" data-uid="${esc(uid)}">
            <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(rar.toUpperCase())}</span><span class="ellipsis">${esc(tag + weaponLabel(defId))}${esc(badge)}</span></span>
            <span class="mono muted nowrap">${star}★ SLv${slv}${esc(awakeTxt)}</span>
          </button>`
        }).join('')
      : `<div class="muted" style="padding:6px">${t('筛选结果为空。', 'No matching assets.')}</div>`

    const detailHtml = sel && selDef
      ? (() => {
          const [uid, , star, slv, awakeType, awakeLv, gem2, gem3] = sel
          const dupes = weapons.filter((w) => w[1] === sel[1] && w[0] !== uid && !eq.has(w[0]))
          const starOpts = [
            `<option value="weapon_scrap" ${selectedStarMat === 'weapon_scrap' ? 'selected' : ''}>${esc(matLabel('weapon_scrap', ops))} (${p.materials.weapon_scrap || 0})</option>`,
            `<option value="weapon_stone" ${selectedStarMat === 'weapon_stone' ? 'selected' : ''}>${esc(matLabel('weapon_stone', ops))} (${p.materials.weapon_stone || 0})</option>`,
            ...(dupes.length > 0
              ? [`<option value="${esc(dupes[0][0])}" ${dupes.some((d) => d[0] === selectedStarMat) ? 'selected' : ''}>${t('同名武器', 'Dupe')} (×${dupes.length})</option>`]
              : [])
          ].join('')
          const awakeBtns = AWAKE_PATHS.map((ap) => {
            const disabled = awakeLv >= 10 || (awakeType && awakeType !== ap.id)
            return `<button class="btn btn-sm" data-act="forge-awake" data-path="${ap.id}" ${disabled ? 'disabled' : ''}>${t('觉醒', 'Tune')}: ${esc(ops ? ap.ops : ap.zh)}</button>`
          }).join('')
          const gemHtml = isUltimate
            ? `<div class="row" style="margin-top:6px">
                <select class="inp" data-sel="gem2">
                  ${GEM2_OPTIONS.map((g) => `<option value="${g.id}" ${g.id === selectedGem2 ? 'selected' : ''}>${esc(ops ? g.ops : g.zh)}</option>`).join('')}
                </select>
                <button class="btn btn-sm" data-act="forge-gem2">${t('镶嵌槽2', 'Set Slot 2')}${gem2 ? ` (${gem2})` : ''}</button>
                <button class="btn btn-sm" data-act="forge-gem3">${t('镶嵌槽3(上限)', 'Set Slot 3 (Cap)')}${gem3 ? ` (${gem3})` : ''}</button>
              </div>`
            : `<div class="muted" style="margin-top:6px">${t('仅终末系列可镶嵌槽2/槽3词条。', 'Only ultimate series supports slot 2/3 modules.')}</div>`
          const statSummary = formatWeaponStats(selDef.stats, ops)
          const selRar = (selDef.rarity || 'r').toLowerCase()
          return `
            <div class="card">
              <div class="card-title">
                <span class="weapon-btn-main"><span class="rar-tag rar-${esc(selRar)} mono">${esc(selRar.toUpperCase())}</span><span class="ellipsis">[${esc(elementLabel(selDef.element))}·${esc(weaponSeriesLabel(selDef.series))}] ${esc(labelOf(selDef, ops, selDef.id))}</span></span>
                <span class="mono nowrap">${star}★ · SLv${slv}/20</span>
              </div>
              <div class="stat-summary">${esc(statSummary)}</div>
              <div class="muted" style="margin-bottom:6px">${t('攻击', 'ATK')} ${selDef.attack} · ${t('觉醒', 'Tune')} ${awakeType || '-'} Lv.${awakeLv}/10 · ${t('词条核心', 'Mod core')}: ${p.materials.gem_core || 0}</div>
              <div class="row" style="margin-bottom:6px">
                <select class="inp grow" data-sel="star-mat">${starOpts}</select>
                <button class="btn btn-sm btn-primary" data-act="forge-star" ${star >= 5 ? 'disabled' : ''}>${t('升星突破', 'Star Up')}</button>
                <button class="btn btn-sm" data-act="forge-skill" ${slv >= 20 ? 'disabled' : ''}>${t('升技能', 'Skill Up')}</button>
              </div>
              <div class="row">
                ${awakeBtns}
                <button class="btn btn-sm btn-danger" data-act="forge-salvage" ${eq.has(uid) ? 'disabled' : ''}>${t('分解', 'Salvage')}</button>
              </div>
              ${gemHtml}
            </div>`
        })()
      : ''

    mainContent = `
      <div class="card">
        <div class="card-title">
          <span>${t('武器库', 'Armory')}</span>
          <span class="mono muted">${filteredWeapons.length}/${weapons.length}/300</span>
        </div>
        <div class="grid-filter">
          <select class="inp" data-sel="forge-series">${seriesFilterOpts}</select>
          <select class="inp" data-sel="forge-element">${elementFilterOpts}</select>
        </div>
        <div class="weapon-scroll">${weaponListHtml}</div>
        <div class="row" style="margin-top:6px">
          <button class="btn btn-sm" data-act="forge-salvage-all" data-rarity="r">${t('一键分解未养成 R', 'Salvage Unused R')}</button>
          <button class="btn btn-sm" data-act="forge-salvage-all" data-rarity="sr">${t('一键分解未养成 SR-', 'Salvage Unused SR-')}</button>
        </div>
      </div>
      ${detailHtml}`
  }

  const crops = catalog?.crops || []
  const farmHtml = (p.farm || []).map((plot, i) => {
    const def = byId(crops, plot.cropId)
    const pctDone = def ? Math.min(100, Math.round((plot.progressMs / Math.max(1, def.durationMs)) * 100)) : 0
    const opts = crops.map((c) => `<option value="${esc(c.id)}" ${c.id === plot.cropId ? 'selected' : ''}>${esc(labelOf(c, ops, c.id))}</option>`).join('')
    return `
      <div class="stat-box">
        <div class="row-between" style="margin-bottom:3px">
          <span class="stat-label">${t('地块', 'Plot')} ${i + 1}</span>
          <span class="mono muted" data-farm-pct="${i}">${pctDone}%</span>
        </div>
        <div class="bar" style="margin-bottom:4px"><div class="bar-fill bar-hp" data-farm-bar="${i}" style="width:${pctDone}%"></div></div>
        <select class="inp" style="width:100%" data-farm="${i}">${opts}</select>
      </div>`
  }).join('')

  return `
    ${subtabBar}
    ${mainContent}
    <div class="card">
      <div class="card-title">
        <span>${t('后台补给园 (4格)', 'Supply Garden (4)')}</span>
        <span class="muted mono" data-farm-stock>${t('绿药', 'G')}:${p.potionPool.green} · ${t('蓝药', 'B')}:${p.potionPool.blue}</span>
      </div>
      <div class="grid-2">${farmHtml}</div>
    </div>`
}

function renderGachaTab() {
  const p = state.player
  const r = state.roster
  const ops = opsMode()
  const dblActive = p.doubleRatePullsLeft > 0
  const dblPct = Math.min(100, Math.round((p.doubleRateCharge / 180) * 100))
  const pityPct = Math.min(100, Math.round((p.pityPickCount / 200) * 100))

  const picks = (catalog?.pickIds || []).filter((id) => {
    const hasAlly = (r.allies || []).some((a) => a[0] === id)
    const hasSummon = (r.summons || []).some((s) => s[0] === id)
    return !hasAlly && !hasSummon
  })
  const pickOpts = picks.length
    ? picks.map((id) => {
        const allyDef = byId(catalog?.allies, id)
        if (allyDef) {
          const tag = `[${elementLabel(allyDef.element)}·SSR${allyDef.chargeMax === 200 ? ' 200%' : ''}] `
          return `<option value="${esc(id)}" ${id === selectedPickId ? 'selected' : ''}>${esc(tag + labelOf(allyDef, ops, id))}</option>`
        }
        const sumDef = byId(catalog?.summons, id)
        if (sumDef) {
          const tag = `[${elementLabel(sumDef.element)}·${t('召唤', 'Smn')}] `
          return `<option value="${esc(id)}" ${id === selectedPickId ? 'selected' : ''}>${esc(tag + labelOf(sumDef, ops, id))} (${esc(formatSummonBrief(sumDef, 0, ops))})</option>`
        }
        return `<option value="${esc(id)}" ${id === selectedPickId ? 'selected' : ''}>${esc(id)}</option>`
      }).join('')
    : `<option value="">${t('已全部拥有', 'All owned')}</option>`

  const shopRows = (catalog?.medalShop || []).map((item) => {
    const have = item.currency === 'stardust' ? (p.stardust || 0) : (p.medals?.[item.currency] || 0)
    const canBuy = have >= item.cost
    return `<tr>
      <td>${esc(labelOf(item, ops, item.id))}</td>
      <td class="mono">${item.cost} ${esc(currencyLabel(item.currency, ops))}</td>
      <td style="text-align:right"><button class="btn btn-sm" data-act="shop-buy" data-id="${esc(item.id)}" ${canBuy ? '' : 'disabled'}>${t('兑换', 'Buy')}</button></td>
    </tr>`
  }).join('')

  return `
    <div class="card">
      <div class="card-title">
        <span>${t('祈愿补给', 'Queue Pulls')}</span>
        <span class="badge badge-warn mono">${p.focusChests} ${t('宝箱', 'Crates')}</span>
      </div>
      <div class="stat-label">${t('双倍概率充能', '2x Rate Charge')}: <span class="mono">${p.doubleRateCharge}/180 ${t('分钟', 'min')}</span> ${dblActive ? `· <strong>${t('剩余', 'Left')} ${p.doubleRatePullsLeft} ${t('抽(6%)', 'pulls(6%)')}</strong>` : ''}</div>
      <div class="bar" style="margin:3px 0 8px"><div class="bar-fill ${dblActive ? 'bar-hp' : 'bar-charge'}" style="width:${dblActive ? 100 : dblPct}%"></div></div>
      <div class="stat-label">${t('永久200抽自选', '200-Pull Pick')}: <span class="mono">${p.pityPickCount}/200</span></div>
      <div class="bar" style="margin:3px 0 8px"><div class="bar-fill" style="width:${pityPct}%"></div></div>
      <div class="row">
        <button class="btn btn-primary" data-act="gacha-pull" data-count="1" ${p.focusChests < 1 ? 'disabled' : ''}>${t('单抽 (1匣)', 'Pull 1')}</button>
        <button class="btn btn-primary" data-act="gacha-pull" data-count="10" ${p.focusChests < 10 ? 'disabled' : ''}>${t('十连抽 (10匣·保底SR+)', 'Pull 10 (SR+)')}</button>
      </div>
      ${lastPullText ? `<div class="omen-box" style="margin-top:6px">${esc(lastPullText)}</div>` : ''}
    </div>
    <div class="card">
      <div class="card-title"><span>${t('自选兑换', 'Direct Pick')}</span><span class="muted mono">${p.pityPickCount}/200</span></div>
      <div class="row">
        <select class="inp grow" data-sel="pick">${pickOpts}</select>
        <button class="btn" data-act="gacha-pick" ${p.pityPickCount < 200 || !selectedPickId ? 'disabled' : ''}>${t('兑换', 'Claim')}</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">
        <span>${t('徽章与星尘商店', 'Token & Dust Shop')}</span>
        <span class="muted mono">${t('铜', 'B')}:${p.medals.bronze} ${t('银', 'S')}:${p.medals.silver} ${t('金', 'G')}:${p.medals.gold} · ${t('星尘', 'Dust')}:${p.stardust || 0}</span>
      </div>
      <table class="compact-table">
        <thead><tr><th>${t('物品', 'Item')}</th><th>${t('价格', 'Cost')}</th><th></th></tr></thead>
        <tbody>${shopRows}</tbody>
      </table>
    </div>`
}

function renderVaultTab() {
  const p = state.player
  const r = state.roster
  const h = state.history
  const ops = opsMode()
  const raids = catalog?.raids || []
  const matEntries = Object.entries(p.materials || {}).filter(([, v]) => v > 0)
  const matRows = matEntries.length
    ? matEntries.map(([k, v]) => {
        const srcs = findDropSources('material', k, raids)
        const firstUnlocked = srcs.find((rd) => rd.stage <= p.unlockedStage)
        const srcTxt = srcs.length
          ? srcs.slice(0, 2).map((rd) => labelOf(rd, ops, rd.id)).join(' / ') + (srcs.length > 2 ? ` +${srcs.length - 2}` : '')
          : k === 'awakening_fragment'
            ? t('后台补给园 / 星尘商店', 'Garden / Dust shop')
            : k === 'weapon_scrap'
              ? t('武器分解 / 宝箱怪', 'Salvage / Bonus node')
              : t('商店 / 活动', 'Shop')
        const goBtn = firstUnlocked
          ? `<button class="btn btn-xs" data-act="goto-raid" data-raid="${esc(firstUnlocked.id)}">${t('去刷', 'Go')}</button>`
          : ''
        return `<tr>
          <td>${esc(matLabel(k, ops))}<div class="muted ellipsis" style="font-size:10px">${esc(srcTxt)}</div></td>
          <td class="mono">${v}</td>
          <td style="text-align:right">${goBtn}</td>
        </tr>`
      }).join('')
    : `<tr><td colspan="3" class="muted">${t('暂无材料。', 'No materials yet.')}</td></tr>`

  const salvageBtns = SALVAGE_TIERS.map((tier) =>
    `<button class="btn btn-sm ${p.settings.autoSalvageTier === tier.id ? 'btn-active' : ''}" data-act="set-salvage" data-tier="${tier.id}">${esc(ops ? tier.ops : tier.zh)}</button>`
  ).join('')

  const wts = state.activeWorktrees || []
  const wtHtml = wts.length
    ? wts.map((w) => `<div class="row-between"><span class="mono">${esc(w.name)}</span><span class="muted mono">${w.focusMin}m</span></div>`).join('')
    : `<div class="muted">${t('当前无活跃 Worktree。', 'No active worktrees.')}</div>`

  const codex = h?.codex || { weapons: [], allies: [], summons: [], bosses: [] }
  const ownedAllyMap = new Map((r.allies || []).map((a) => [a[0], a]))
  const ownedSummonMap = new Map((r.summons || []).map((s) => [s[0], s]))

  let codexDetailHtml = ''
  if (vaultCodexSection === 'weapons') {
    const ownedSet = new Set(codex.weapons || [])
    const items = (catalog?.weapons || []).map((w) => {
      const seen = ownedSet.has(w.id)
      const srcs = findDropSources('weapon', w.id, raids)
      const firstUnlocked = srcs.find((rd) => rd.stage <= p.unlockedStage)
      const srcLabel = srcs.length
        ? `${t('掉落', 'Drop')}: ${srcs.slice(0, 2).map((rd) => labelOf(rd, ops, rd.id)).join(' / ')}${srcs.length > 2 ? ` +${srcs.length - 2}` : ''}`
        : w.craftRecipe
          ? `${t('工坊打造', 'Forge Craft')} (S${w.craftRecipe.stage})`
          : t('初始 / 抽卡 / 商店', 'Starter / Queue / Shop')
      const rar = (w.rarity || 'r').toLowerCase()
      return `<div class="codex-item ${seen ? '' : 'locked'}">
        <div class="row-between">
          <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(rar.toUpperCase())}</span><span class="ellipsis"><strong>[${esc(elementLabel(w.element))}·${esc(weaponSeriesLabel(w.series))}]</strong> ${esc(labelOf(w, ops, w.id))}</span></span>
          ${firstUnlocked ? `<button class="btn btn-xs" data-act="goto-raid" data-raid="${esc(firstUnlocked.id)}">${t('去刷', 'Go')}</button>` : `<span class="muted mono">${seen ? t('已收录', 'Seen') : t('未得', 'New')}</span>`}
        </div>
        <div class="muted ellipsis">${esc(formatWeaponStats(w.stats, ops))} · ${esc(srcLabel)}</div>
      </div>`
    }).join('')
    codexDetailHtml = `<div class="codex-list">${items}</div>`
  } else if (vaultCodexSection === 'allies') {
    const items = (catalog?.allies || []).map((a) => {
      const inst = ownedAllyMap.get(a.id)
      const rar = a.legendary ? 'ssr' : (a.rarity || 'r')
      const statusTxt = inst
        ? `Lv.${inst[1]}/${40 + (inst[2] || 0) * 10} · ${inst[2] || 0}★ · ${t('觉', 'T')}${inst[3] || 0}`
        : a.legendary
          ? t('工坊传奇打造 (S5)', 'Forge Elite (S5)')
          : t('祈愿池获取', 'Queue Pull')
      const pas = a.kit ? `${ops ? a.kit.passives[0].ops : a.kit.passives[0].zh} · ${ops ? a.kit.ougiBonus.ops : a.kit.ougiBonus.zh}` : ''
      return `<div class="codex-item ${inst ? '' : 'locked'}">
        <div class="row-between">
          <span class="weapon-btn-main"><span class="rar-tag rar-${esc(rar)} mono">${esc(a.legendary ? 'LEG' : rar.toUpperCase())}</span><span class="ellipsis"><strong>[${esc(elementLabel(a.element))}·${esc(weaponKindLabel(a.weaponKind))}]</strong> ${esc(labelOf(a, ops, a.id))}</span></span>
          <span class="mono muted nowrap">${esc(statusTxt)}</span>
        </div>
        ${pas ? `<div class="muted ellipsis">${esc(pas)}</div>` : ''}
      </div>`
    }).join('')
    codexDetailHtml = `<div class="codex-list">${items}</div>`
  } else if (vaultCodexSection === 'summons') {
    const items = (catalog?.summons || []).map((s) => {
      const inst = ownedSummonMap.get(s.id)
      const srcs = findDropSources('summon', s.id, raids)
      const firstUnlocked = srcs.find((rd) => rd.stage <= p.unlockedStage)
      const srcTxt = srcs.length
        ? `${t('掉落', 'Drop')}: ${srcs.map((rd) => labelOf(rd, ops, rd.id)).join('/')}`
        : t('祈愿池 / 自选', 'Queue / Pick')
      return `<div class="codex-item ${inst ? '' : 'locked'}">
        <div class="row-between">
          <span class="ellipsis"><strong>[${esc(elementLabel(s.element))}] ${esc(labelOf(s, ops, s.id))}</strong></span>
          <div class="row" style="gap:4px">
            <span class="mono muted">${inst ? `${inst[1]}★` : t('未拥有', 'Unowned')}</span>
            ${firstUnlocked ? `<button class="btn btn-xs" data-act="goto-raid" data-raid="${esc(firstUnlocked.id)}">${t('去刷', 'Go')}</button>` : ''}
          </div>
        </div>
        <div class="muted ellipsis">${esc(formatSummonBrief(s, inst ? inst[1] : 0, ops))} · ${esc(srcTxt)}</div>
      </div>`
    }).join('')
    codexDetailHtml = `<div class="codex-list">${items}</div>`
  } else if (vaultCodexSection === 'bosses') {
    const clears = state.battle?.raidClears || {}
    const items = raids.map((rd) => {
      const count = clears[rd.id] || 0
      const unlocked = rd.stage <= p.unlockedStage
      const matTxt = rd.drops?.material ? `${matLabel(rd.drops.material, ops)}×${rd.drops.amount}` : ''
      const dropWpn = rd.drops?.weaponId ? weaponLabel(rd.drops.weaponId) : ''
      return `<div class="codex-item ${count > 0 ? '' : 'locked'}">
        <div class="row-between">
          <span class="ellipsis"><strong>[T${rd.tier}·${esc(elementLabel(rd.element))}] ${esc(labelOf(rd, ops, rd.id))}</strong>${rd.hitShield ? ` <span class="badge mono">${t('盾', 'S')}${rd.hitShield}</span>` : ''}</span>
          <div class="row" style="gap:4px">
            <span class="mono muted">${count > 0 ? `${t('通', 'Clr')}×${count}` : `S${rd.stage}`}</span>
            ${unlocked ? `<button class="btn btn-xs" data-act="goto-raid" data-raid="${esc(rd.id)}">${t('挑战', 'Go')}</button>` : ''}
          </div>
        </div>
        <div class="muted ellipsis">${t('掉落', 'Drops')}: ${esc(matTxt)}${dropWpn ? ` · ${esc(dropWpn)}` : ''}</div>
      </div>`
    }).join('')
    codexDetailHtml = `<div class="codex-list">${items}</div>`
  }

  return `
    <div class="card">
      <div class="card-title"><span>${t('资源与材料 (含掉落反查)', 'Resources & Drop Sources')}</span></div>
      <div class="grid-3" style="margin-bottom:6px">
        <div class="stat-box"><div class="stat-label">${t('金币', 'Gold')}</div><div class="stat-val mono">${p.gold}</div></div>
        <div class="stat-box"><div class="stat-label">${t('星尘', 'Dust')}</div><div class="stat-val mono">${p.stardust}</div></div>
        <div class="stat-box"><div class="stat-label">${t('药水(绿/蓝)', 'Rx (G/B)')}</div><div class="stat-val mono">${p.potionPool.green}/${p.potionPool.blue}</div></div>
      </div>
      <table class="compact-table">
        <thead><tr><th>${t('材料与来源', 'Material & Source')}</th><th>${t('数量', 'Qty')}</th><th></th></tr></thead>
        <tbody>${matRows}</tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-title"><span>${t('自动分解过滤', 'Auto-Salvage Filter')}</span></div>
      <div class="row">${salvageBtns}</div>
    </div>
    <div class="card">
      <div class="card-title"><span>${t('专注看板与图鉴', 'Focus & Codex')}</span><span class="muted">${t('点卡片展开明细', 'Click to expand')}</span></div>
      ${wtHtml}
      <div class="grid-2" style="margin-top:6px">
        <button class="stat-box codex-btn ${vaultCodexSection === 'weapons' ? 'active' : ''}" data-act="vault-codex" data-sec="weapons"><div class="stat-label">${t('武器图鉴', 'Weapons')}</div><div class="stat-val mono">${codex.weapons.length}/${catalog?.weapons?.length || 75}</div></button>
        <button class="stat-box codex-btn ${vaultCodexSection === 'allies' ? 'active' : ''}" data-act="vault-codex" data-sec="allies"><div class="stat-label">${t('队友名册', 'Allies')}</div><div class="stat-val mono">${codex.allies.length}/${catalog?.allies?.length || 36}</div></button>
        <button class="stat-box codex-btn ${vaultCodexSection === 'summons' ? 'active' : ''}" data-act="vault-codex" data-sec="summons"><div class="stat-label">${t('召唤库', 'Summons')}</div><div class="stat-val mono">${codex.summons.length}/${catalog?.summons?.length || 14}</div></button>
        <button class="stat-box codex-btn ${vaultCodexSection === 'bosses' ? 'active' : ''}" data-act="vault-codex" data-sec="bosses"><div class="stat-label">${t('首领掉落表', 'Boss Drops')}</div><div class="stat-val mono">${codex.bosses.length}/${catalog?.raids?.length || 32}</div></button>
      </div>
      ${codexDetailHtml}
    </div>
    <div class="card">
      <div class="card-title"><span>${t('存档管理', 'Save Management')}</span></div>
      <div class="row" style="margin-bottom:6px">
        <button class="btn btn-sm" data-act="save-export">${t('导出存档', 'Export')}</button>
        <button class="btn btn-sm" data-act="save-import">${t('导入存档', 'Import')}</button>
        <button class="btn btn-sm btn-danger" data-act="save-reset">${confirmReset ? t('确认重置?', 'Confirm Reset?') : t('重置存档', 'Reset')}</button>
      </div>
      ${exportText ? `<textarea class="inp" readonly data-role="export-box">${esc(exportText)}</textarea>` : ''}
      <textarea class="inp" placeholder="${t('粘贴 v2 JSON 存档后点击导入', 'Paste v2 JSON save then click Import')}" data-role="import-box">${esc(importText)}</textarea>
    </div>`
}

function battleStructKey() {
  const p = state.player
  const b = state.battle
  const ops = opsMode()
  return [
    'battle',
    b.activeRaidId || '',
    b.boss ? 1 : 0,
    b.faEnabled ? 1 : 0,
    p.settings?.battleSpeed || 1,
    b.holdOugi ? 1 : 0,
    b.guardAllQueued ? 1 : 0,
    logsExpanded ? 1 : 0,
    ops ? 1 : 0,
    p.unlockedStage,
    selectedRaidId,
    battleInspectUnit === null ? -1 : battleInspectUnit,
    battleInspectSkill,
    lootExpanded ? 1 : 0,
    b.result || '',
    b.lastVictoryLoot?.at || 0,
    b.targetIndex || 0,
    (b.subParts || []).map((sp) => (sp.hp > 0 ? 1 : 0)).join(','),
    (b.triggeredHpMarks || []).length,
    b.tribulationLayer || 0,
    b.tribulationBestLayer || 0,
    (b.units || []).map((u) => `${u.id}:${u.guard ? 1 : 0}`).join(','),
    (p.farm || []).map((f) => f.cropId).join(',')
  ].join('|')
}

function patchBattleLive() {
  if (!slotBody) return false
  const p = state.player
  const b = state.battle
  const ops = opsMode()
  const boss = b.boss
  if (!boss) return false
  const hpTxtEl = slotBody.querySelector('[data-live="boss-hp-txt"]')
  if (!hpTxtEl) return false

  const setText = (el, txt) => {
    if (el && el.textContent !== txt) el.textContent = txt
  }
  const raids = catalog?.raids || []
  const bossRaid = b.activeRaidId ? byId(raids, b.activeRaidId) : null
  const bossHpPct = Math.max(0, Math.min(100, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100)))
  setText(hpTxtEl, `${fmtNum(boss.hp)}/${fmtNum(boss.maxHp)} (${bossHpPct}%)`)
  const hpBarEl = slotBody.querySelector('[data-live="boss-hp-bar"]')
  if (hpBarEl && hpBarEl.style.width !== `${bossHpPct}%`) hpBarEl.style.width = `${bossHpPct}%`
  const hpGhostEl = slotBody.querySelector('[data-live="boss-hp-ghost"]')
  if (hpGhostEl && hpGhostEl.style.width !== `${bossHpPct}%`) hpGhostEl.style.width = `${bossHpPct}%`
  const pipsEl = slotBody.querySelector('[data-live="boss-pips"]')
  setText(pipsEl, `${t('充能', 'Charge')}: ${renderPips(boss.charge, boss.chargeMax)}`)
  const buffsEl = slotBody.querySelector('[data-live="boss-buffs"]')
  if (buffsEl) {
    const hasShieldSub = (b.subParts || []).some((sp) => sp.hp > 0 && sp.role === 'shield')
    const bossBuffs = [
      hasShieldSub ? t('护盾翼减伤-35%', 'Ward -35%') : '',
      boss.hitShield > 0 ? `${t('计数盾', 'HitShd')} ${boss.hitShield}${t('层', '')}` : '',
      boss.defenseDown > 0 ? `${t('破甲', 'DEF-')} ${pct(boss.defenseDown)}` : '',
      boss.attackDown > 0 ? `${t('降攻', 'ATK-')} ${pct(boss.attackDown)}` : '',
      boss.vulnerable > 0 ? `${t('易伤', 'VULN')} ${boss.vulnerable}T` : '',
      boss.noPotion > 0 ? `${t('禁药', 'NO_RX')} ${boss.noPotion}T` : '',
      ...(boss.buffs || []).map((bf) => buffLabel(bf, ops))
    ].filter(Boolean)
    setText(buffsEl, bossBuffs.length ? bossBuffs.join(' · ') : t('无状态', 'No effects'))
  }
  const subParts = b.subParts || []
  for (let i = 0; i < subParts.length; i++) {
    const sp = subParts[i]
    const spPct = Math.max(0, Math.min(100, Math.round((sp.hp / Math.max(1, sp.maxHp)) * 100)))
    const spBar = slotBody.querySelector(`[data-live="sub-bar-${i}"]`)
    if (spBar && spBar.style.width !== `${spPct}%`) spBar.style.width = `${spPct}%`
    const spHp = slotBody.querySelector(`[data-live="sub-hp-${i}"]`)
    setText(spHp, `${fmtNum(sp.hp)}/${fmtNum(sp.maxHp)}`)
    const spChg = slotBody.querySelector(`[data-live="sub-chg-${i}"]`)
    if (spChg && sp.role === 'atk') setText(spChg, renderPips(sp.charge, sp.chargeMax))
  }
  const statusEl = slotBody.querySelector('[data-live="boss-status"]')
  if (statusEl) {
    let nextCls = 'boss-status-slot boss-status-idle'
    let nextTxt = t('交战中 · Boss 普攻 [单体]', 'Engaged · Boss normal [1T]')
    if (b.pendingOmen) {
      const ruleMeta = OMEN_RULE_LABELS[b.pendingOmen.cancelRule.kind]
      const ruleName = ruleMeta ? (ops ? ruleMeta.ops : ruleMeta.zh) : b.pendingOmen.cancelRule.kind
      const omenName = bossRaid
        ? labelOf([bossRaid.chargeOmen, ...(bossRaid.hpTriggers || []).map((x) => x.omen)].find((o) => o.id === b.pendingOmen.id) || bossRaid.chargeOmen, ops, t('强力攻击', 'Heavy load'))
        : t('强力攻击', 'Heavy load')
      nextCls = 'boss-status-slot boss-status-omen'
      nextTxt = `${t('预警', 'ALERT')}: ${b.pendingOmen.aoe ? t('[全体] ', '[AOE] ') : t('[单体] ', '[1T] ')}${omenName} · ${t('解除', 'Cancel')}: ${ruleName} (${Math.round(b.pendingOmen.progress)}/${b.pendingOmen.cancelRule.target})`
    } else if (b.result) {
      const waitSec = Math.max(1, Math.ceil((b.respawnMs || 0) / 1000))
      nextCls = 'boss-status-slot boss-status-result'
      nextTxt =
        b.result === 'won'
          ? t(`讨伐成功！${waitSec}s 后进入下一场（可查看下方战利品）`, `Cleared! Next run in ${waitSec}s`)
          : t(`战败重整中，${waitSec}s 后重新挑战…`, `Wiped, regrouping in ${waitSec}s…`)
    }
    if (statusEl.className !== nextCls) statusEl.className = nextCls
    setText(statusEl, nextTxt)
  }
  const guardAllBtn = slotBody.querySelector('[data-live="guard-all-btn"]')
  if (guardAllBtn) guardAllBtn.disabled = Boolean(b.result)

  const units = b.units || []
  const la = b.lastAction
  const isNewAction = Boolean(la && la.at && la.at !== lastAnimatedActionAt)
  if (isNewAction) lastAnimatedActionAt = la.at

  const triggerAnim = (el, cls) => {
    if (!el || ops) return
    el.classList.remove(cls)
    void el.offsetWidth
    el.classList.add(cls)
    el.addEventListener('animationend', () => el.classList.remove(cls), { once: true })
  }

  const showFloatTag = (el, text, toneCls) => {
    if (!el || ops || !text) return
    el.textContent = text
    el.className = `fx-float-tag mono ${toneCls}`
    void el.offsetWidth
    el.classList.add('show')
  }

  const sameFight = Boolean(
    prevBattleSnap &&
    prevBattleSnap.raidId === b.activeRaidId &&
    prevBattleSnap.bossMaxHp === boss.maxHp &&
    prevBattleSnap.bossHp >= boss.hp &&
    prevBattleSnap.units.length === units.length
  )

  const bossDmgDelta = sameFight ? Math.max(0, prevBattleSnap.bossHp - boss.hp) : 0
  const bossShieldDelta = sameFight ? Math.max(0, (prevBattleSnap.hitShield || 0) - (boss.hitShield || 0)) : 0
  const bossDebuffed = sameFight && (
    boss.defenseDown > prevBattleSnap.defenseDown ||
    boss.attackDown > prevBattleSnap.attackDown ||
    boss.charge < prevBattleSnap.bossCharge ||
    boss.buffs.length < prevBattleSnap.bossBuffsLen
  )
  const anyUnitDamaged = sameFight && units.some((u, idx) => {
    const pu = prevBattleSnap.units[idx]
    return pu && (u.hp < pu.hp || u.shield < pu.shield || u.evade < pu.evade || u.endure < pu.endure)
  })

  const vsBarEl = slotBody.querySelector('[data-live="vs-bar"]')
  const vsDirEl = slotBody.querySelector('[data-live="vs-dir"]')
  const bossFxEl = slotBody.querySelector('[data-live="boss-fx"]')
  if (b.result) {
    const waitSec = Math.max(1, Math.ceil((b.respawnMs || 0) / 1000))
    if (vsBarEl && vsDirEl) {
      vsBarEl.className = b.result === 'won' ? 'battle-vs-bar vs-heal' : 'battle-vs-bar vs-down'
      vsDirEl.textContent = b.result === 'won' ? '✦' : '·'
    }
    if (bossFxEl) {
      setText(
        bossFxEl,
        b.result === 'won'
          ? t(`本场结算完成 · ${waitSec}s 后开启下一场`, `Clear complete · next run in ${waitSec}s`)
          : t(`队伍休整中 · ${waitSec}s 后重开`, `Regrouping · restart in ${waitSec}s`)
      )
    }
  } else {
    if (bossFxEl) {
      const fxTxt = la ? (ops ? la.ops : la.zh) : t('等待首轮交锋…', 'Waiting for first strike…')
      setText(bossFxEl, fxTxt)
    }
    if (vsBarEl && vsDirEl && isNewAction && la) {
      if (la.burstUnits?.length) {
        vsBarEl.className = 'battle-vs-bar vs-burst'
        vsDirEl.textContent = la.burstUnits.length >= 2 ? '▲▲' : '▲'
      } else if (la.kind === 'potion' || (la.kind === 'skill' && (la.zh.includes('回血') || la.zh.includes('净化') || la.zh.includes('复活')))) {
        vsBarEl.className = 'battle-vs-bar vs-heal'
        vsDirEl.textContent = '✦'
      } else {
        vsBarEl.className = 'battle-vs-bar vs-up'
        vsDirEl.textContent = '▲'
      }
    }
  }

  const bossCardEl = slotBody.querySelector('[data-live="boss-card"]')
  const bossFloatEl = slotBody.querySelector('[data-live="boss-float"]')
  const burstCount = la?.burstUnits?.length || 0
  const chainDmg = la?.chainDamage || 0
  const hasBossBeat = Boolean(isNewAction && la?.bossHit && la.kind === 'attack' && !ops)
  if (isNewAction && bossBeatTimer) {
    clearTimeout(bossBeatTimer)
    bossBeatTimer = null
  }
  const attackerElem = la?.kind === 'skill' && la.unitIndex !== undefined
    ? (units[la.unitIndex]?.element || 'fire')
    : (la?.burstUnits?.length ? (units[la.burstUnits[0]]?.element || 'light') : (units[0]?.element || 'fire'))
  const bossElemCls = `el-txt-${boss.element || 'fire'}`
  if (sameFight && (bossDmgDelta > 0 || bossDebuffed || bossShieldDelta > 0)) {
    triggerAnim(bossCardEl, burstCount > 0 ? 'fx-boss-burst' : 'fx-boss-hit')
    const tagParts = []
    if (burstCount >= 2) tagParts.push(`${burstCount}${t('连锁', 'x')} `)
    else if (burstCount === 1) tagParts.push(t('★必杀 ', '★ '))
    if (bossDmgDelta > 0) tagParts.push(`-${fmtNum(bossDmgDelta)}`)
    if (chainDmg > 0) tagParts.push(` (+${fmtNum(chainDmg)})`)
    if (bossShieldDelta > 0) tagParts.push(` ${t('破盾', 'Shd')}-${bossShieldDelta}`)
    if (bossDebuffed && bossDmgDelta === 0) tagParts.push(t('弱体命中', 'Debuff'))
    const dmgTone = burstCount > 0
      ? 'tag-burst'
      : bossDmgDelta > 0
        ? (la?.kind === 'skill' ? `el-txt-${attackerElem}` : 'tag-plain')
        : 'tag-debuff'
    showFloatTag(bossFloatEl, tagParts.join('').trim(), dmgTone)
  } else if (isNewAction && la?.bossHit && !hasBossBeat) {
    triggerAnim(bossCardEl, la.bossHit.aoe ? 'fx-boss-aoe' : 'fx-boss-atk')
    if (la.bossHit.aoe) showFloatTag(bossFloatEl, t('全体重击!', 'AOE!'), bossElemCls)
  } else if (anyUnitDamaged && !hasBossBeat) {
    triggerAnim(bossCardEl, 'fx-boss-atk')
  }

  const affectedByUnit = new Map()
  if (isNewAction && Array.isArray(la?.affectedUnits)) {
    for (const af of la.affectedUnits) {
      if (!affectedByUnit.has(af.index)) affectedByUnit.set(af.index, af)
    }
  }
  const bossHitAoe = Boolean(isNewAction && la?.bossHit?.aoe)
  const bossHitTargets = new Set(isNewAction && Array.isArray(la?.bossHit?.targets) ? la.bossHit.targets : [])
  const deferredBossHits = []

  for (let idx = 0; idx < units.length; idx++) {
    const u = units[idx]
    const pu = sameFight ? prevBattleSnap.units[idx] : null
    const isActing = la?.kind === 'skill' && la.unitIndex === idx
    const isBurstUnit = Boolean(la?.burstUnits?.includes(idx))
    const isGuarding = Boolean((u.guard || b.guardAllQueued) && u.hp > 0)
    const def = idx === 0 ? byId(catalog?.classes, u.id) : byId(catalog?.allies, u.id)
    const skills = def?.skills || []
    const shieldVal = Math.max(0, Math.round(u.shield || 0))
    const effDenom = Math.max(1, u.maxHp, u.hp + shieldVal)
    const hpBarPct = Math.max(0, Math.min(100, Math.round((u.hp / effDenom) * 100)))
    const shdBarPct = shieldVal > 0 ? Math.max(0, Math.min(100 - hpBarPct, Math.round((shieldVal / effDenom) * 100))) : 0
    const hpRatio = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)))
    const chgRatio = Math.max(0, Math.min(100, Math.round((u.charge / Math.max(1, u.chargeMax)) * 100)))
    const chgReady = u.charge >= 100
    const hpDrop = pu ? Math.max(0, pu.hp - u.hp) : 0
    const hpGain = pu ? Math.max(0, u.hp - pu.hp) : 0
    const shieldDrop = pu ? Math.max(0, pu.shield - u.shield) : 0
    const chargeDrop = pu ? Math.max(0, pu.charge - u.charge) : 0
    const chargeGain = pu ? Math.max(0, u.charge - pu.charge) : 0
    const evaded = Boolean(pu && u.evade < pu.evade)
    const endured = Boolean(pu && u.endure < pu.endure)
    const wasTargetedByBoss = bossHitTargets.has(idx)
    const af = affectedByUnit.get(idx)
    const cardEl = slotBody.querySelector(`[data-live="u-card-${idx}"]`)
    const uFloatEl = slotBody.querySelector(`[data-live="u-float-${idx}"]`)
    if (cardEl) {
      cardEl.classList.toggle('unit-dead', u.hp <= 0)
      cardEl.classList.toggle('unit-acting', isActing)
      cardEl.classList.toggle('unit-guarding', isGuarding)

      if (hasBossBeat && (wasTargetedByBoss || hpDrop > 0 || shieldDrop > 0 || endured || evaded)) {
        const scopePre = bossHitAoe ? t('全体 ', 'AOE ') : u.taunt > 0 ? t('嘲讽 ', 'TNT ') : t('单体 ', '1T ')
        const hitTxt = endured
          ? `${scopePre}${t('免死!', 'ENDURE!')} -${fmtNum(hpDrop)}`
          : evaded
            ? `${scopePre}${t('闪避!', 'EVADE!')}`
            : hpDrop > 0
              ? `${scopePre}-${fmtNum(hpDrop)}`
              : shieldDrop > 0
                ? `${scopePre}${t('盾抵', 'SHD')} -${fmtNum(shieldDrop)}`
                : `${scopePre}${t('受击', 'HIT')}`
        deferredBossHits.push({ idx, hitTxt, evaded })
      }

      // Beat 1: player skill / burst / attack / heal / gauge buildup
      if (isNewAction && isBurstUnit) {
        triggerAnim(cardEl, 'fx-unit-burst')
        const bLbl = chargeDrop >= 200 ? t('★★双发必杀!', '2x BURST!') : t('★必杀!', 'BURST!')
        showFloatTag(uFloatEl, bLbl, 'tag-burst')
      } else if (!hasBossBeat && (hpDrop > 0 || shieldDrop > 0 || endured || wasTargetedByBoss)) {
        triggerAnim(cardEl, bossHitAoe ? 'fx-unit-aoe' : 'fx-unit-hit')
        const scopePre = bossHitAoe ? t('全体 ', 'AOE ') : u.taunt > 0 ? t('嘲讽 ', 'TNT ') : t('单体 ', '1T ')
        const hitTxt = endured
          ? `${scopePre}${t('免死!', 'ENDURE!')} -${fmtNum(hpDrop)}`
          : evaded
            ? `${scopePre}${t('闪避!', 'EVADE!')}`
            : hpDrop > 0
              ? `${scopePre}-${fmtNum(hpDrop)}`
              : shieldDrop > 0
                ? `${scopePre}${t('盾抵', 'SHD')} -${fmtNum(shieldDrop)}`
                : `${scopePre}${t('受击', 'HIT')}`
        showFloatTag(uFloatEl, hitTxt, evaded ? 'tag-buff' : bossElemCls)
      } else if (isNewAction && isActing) {
        const castSk = skills[la.skillIndex]
        const colorCls = castSk ? `fx-cast-${castSk.color}` : 'fx-cast-yellow'
        triggerAnim(cardEl, colorCls)
        const skName = castSk ? labelOf(castSk, ops, castSk.id) : ''
        const tagTone = castSk?.color === 'red' ? `el-txt-${u.element}` : castSk?.color === 'blue' ? 'tag-debuff' : castSk?.color === 'green' ? 'tag-heal' : 'tag-buff'
        const afTxt = af ? ` ${ops ? af.tagOps : af.tagZh}` : ''
        if (skName) showFloatTag(uFloatEl, `${skName}${afTxt}`, tagTone)
      } else if (af) {
        triggerAnim(cardEl, af.tone === 'heal' || af.tone === 'cleanse' ? 'fx-unit-heal' : 'fx-buffed')
        const toneCls = af.tone === 'heal' ? 'tag-heal' : af.tone === 'cleanse' ? 'tag-debuff' : 'tag-buff'
        showFloatTag(uFloatEl, ops ? af.tagOps : af.tagZh, toneCls)
      } else if (hpGain > 0) {
        triggerAnim(cardEl, 'fx-unit-heal')
        showFloatTag(uFloatEl, `+${fmtNum(hpGain)}`, 'tag-heal')
      } else if (isNewAction && la?.kind === 'attack' && u.hp > 0 && !u.guard) {
        triggerAnim(cardEl, 'fx-lunge')
        if (chargeGain > 0) {
          const hitLbl = chargeGain >= 37 ? t('三连', '3H') : chargeGain >= 22 ? t('二连', '2H') : ''
          showFloatTag(uFloatEl, `${hitLbl ? `${hitLbl} ` : ''}+${chargeGain}%`, 'tag-buff')
        }
      }
    }
    const hpPctEl = slotBody.querySelector(`[data-live="u-hp-pct-${idx}"]`)
    if (hpPctEl) setText(hpPctEl, `${hpRatio}%`)
    const uHpBar = slotBody.querySelector(`[data-live="u-hp-bar-${idx}"]`)
    if (uHpBar && uHpBar.style.width !== `${hpBarPct}%`) uHpBar.style.width = `${hpBarPct}%`
    const uHpGhost = slotBody.querySelector(`[data-live="u-hp-ghost-${idx}"]`)
    if (uHpGhost && uHpGhost.style.width !== `${hpBarPct}%`) uHpGhost.style.width = `${hpBarPct}%`
    const uShdBar = slotBody.querySelector(`[data-live="u-shd-bar-${idx}"]`)
    if (uShdBar && uShdBar.style.width !== `${shdBarPct}%`) uShdBar.style.width = `${shdBarPct}%`
    const uHpTxt = slotBody.querySelector(`[data-live="u-hp-txt-${idx}"]`)
    if (uHpTxt) {
      const nextHtml = shieldVal > 0
        ? `${fmtNum(u.hp)}<span class="shield-num">+${fmtNum(shieldVal)}</span>`
        : `${fmtNum(u.hp)}/${fmtNum(u.maxHp)}`
      if (uHpTxt.innerHTML !== nextHtml) uHpTxt.innerHTML = nextHtml
    }
    const uChgBar = slotBody.querySelector(`[data-live="u-chg-bar-${idx}"]`)
    if (uChgBar) {
      if (uChgBar.style.width !== `${chgRatio}%`) uChgBar.style.width = `${chgRatio}%`
      uChgBar.classList.toggle('charge-ready', chgReady)
    }
    const uChgTxt = slotBody.querySelector(`[data-live="u-chg-txt-${idx}"]`)
    if (uChgTxt) {
      setText(uChgTxt, `${u.chargeMax > 100 ? `${u.charge}/${u.chargeMax}` : `${u.charge}%`}${chgReady ? (u.charge >= 200 ? '⚡⚡' : '⚡') : ''}`)
      uChgTxt.classList.toggle('charge-ready', chgReady)
    }
    const uBuffsEl = slotBody.querySelector(`[data-live="u-buffs-${idx}"]`)
    if (uBuffsEl) {
      const nextBuffsHtml = renderUnitBuffPills(u, idx, isGuarding, ops)
      if (uBuffsEl.innerHTML !== nextBuffsHtml) uBuffsEl.innerHTML = nextBuffsHtml
    }
    const uStatus = slotBody.querySelector(`[data-live="u-status-${idx}"]`)
    if (uStatus) {
      const castSk = isActing ? skills[la.skillIndex] : null
      const castLine = isActing && la
        ? (ops ? la.ops : la.zh).replace(/^#\d+\s+\S+\s+/, '▶ ')
        : isBurstUnit
          ? `${t('★ 释放必杀', '★ BURST')}${la?.burstBonusZh ? ` · ${ops ? la.burstBonusOps : la.burstBonusZh}` : ''}`
          : ''
      const txt = castLine || t('待命中', 'Ready')
      setText(uStatus, txt)
      uStatus.title = txt
      const nextCls = `unit-status-line muted${isBurstUnit ? ' fx-text-burst' : castLine && castSk ? ` fx-text fx-text-${castSk.color}` : ''}`
      if (uStatus.className !== nextCls) uStatus.className = nextCls
    }
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const cd = u.skillCds?.[sIdx] || 0
      const chipEl = slotBody.querySelector(`[data-live="u-sk-${idx}-${sIdx}"]`)
      const cdEl = slotBody.querySelector(`[data-live="u-skcd-${idx}-${sIdx}"]`)
      if (chipEl) {
        chipEl.classList.toggle('on-cd', cd > 0)
        chipEl.classList.toggle('is-ready', cd === 0)
        const firing = isActing && la?.skillIndex === sIdx
        chipEl.classList.toggle('skill-casting', firing)
        if (isNewAction && firing) triggerAnim(chipEl, 'fx-fire')
        if (!b.faEnabled) {
          chipEl.dataset.act = cd === 0 && !b.result && u.hp > 0 ? 'cast-skill' : 'inspect-battle-skill'
        }
      }
      if (cdEl) cdEl.textContent = cd > 0 ? `${cd}` : ''
    }
    const gUnitBtn = slotBody.querySelector(`[data-live="cons-green-u-${idx}"]`)
    if (gUnitBtn) gUnitBtn.disabled = Boolean(b.result) || b.potionsLeft.green <= 0 || boss.noPotion > 0 || u.hp <= 0 || u.hp >= u.maxHp
  }

  // Beat 2 (staggered after player attack/burst): clearly show Boss retaliation & targeted unit(s)!
  if (hasBossBeat && la?.bossHit) {
    const bh = la.bossHit
    const beatDelay = Math.max(280, Math.round(620 / (p.settings?.battleSpeed || 1)))
    bossBeatTimer = setTimeout(() => {
      bossBeatTimer = null
      if (!slotBody || activeTab !== 'battle' || opsMode()) return
      const bCard = slotBody.querySelector('[data-live="boss-card"]')
      const bVs = slotBody.querySelector('[data-live="vs-bar"]')
      const bVsDir = slotBody.querySelector('[data-live="vs-dir"]')
      const bVsTxt = slotBody.querySelector('[data-live="boss-fx"]')
      triggerAnim(bCard, bh.aoe ? 'fx-boss-aoe' : 'fx-boss-atk')
      const bossCall = bh.aoe
        ? `${t('Boss 全体', 'Boss AOE')}${bh.omenZh ? ` · ${bh.omenZh}` : ''} → ${t('命中全队', 'All Units')}`
        : `${t('Boss 单体攻击 → #', 'Boss 1T -> #')}${(bh.targets?.[0] ?? 0) + 1}`
      if (bVs && bVsDir && bVsTxt) {
        bVs.className = 'battle-vs-bar vs-down'
        bVsDir.textContent = bh.aoe ? '▼▼' : '▼'
        bVsTxt.textContent = bossCall
      }
      for (const item of deferredBossHits) {
        const uCard = slotBody.querySelector(`[data-live="u-card-${item.idx}"]`)
        const uFloat = slotBody.querySelector(`[data-live="u-float-${item.idx}"]`)
        const uSt = slotBody.querySelector(`[data-live="u-status-${item.idx}"]`)
        triggerAnim(uCard, bh.aoe ? 'fx-unit-aoe' : 'fx-unit-hit')
        showFloatTag(uFloat, item.hitTxt, item.evaded ? 'tag-buff' : bossElemCls)
        if (uSt) {
          uSt.textContent = `← ${item.hitTxt}`
          uSt.className = 'unit-status-line muted status-has-debuff'
        }
      }
    }, beatDelay)
  }

  if (battleInspectUnit !== null && units[battleInspectUnit]) {
    const du = units[battleInspectUnit]
    const dDef = battleInspectUnit === 0 ? byId(catalog?.classes, du.id) : byId(catalog?.allies, du.id)
    const dStat = slotBody.querySelector('[data-live="bsk-stat"]')
    if (dStat) dStat.textContent = `${fmtNum(du.hp)}/${fmtNum(du.maxHp)} · ${t('必杀', 'Bst')} ${du.charge}%`
    const canAct = Boolean(!b.result && du.hp > 0)
    ;(dDef?.skills || []).forEach((sk, sIdx) => {
      const cd = du.skillCds?.[sIdx] || 0
      const cdEl = slotBody.querySelector(`[data-live="bsk-cd-${sIdx}"]`)
      const btnEl = slotBody.querySelector(`[data-live="bsk-btn-${sIdx}"]`)
      if (cdEl) cdEl.textContent = cd > 0 ? `${t('冷却中', 'CD')} ${cd}${t('回', 'T')}` : `${t('就绪', 'Ready')} (CD ${sk.cd}${t('回', 'T')})`
      if (btnEl) {
        const ready = canAct && cd === 0
        btnEl.disabled = !ready
        btnEl.classList.toggle('btn-primary', ready)
        btnEl.textContent = cd > 0 ? `CD ${cd}` : t('施放', 'Cast')
      }
    })
  }

  const consStock = slotBody.querySelector('[data-live="cons-stock"]')
  if (consStock) consStock.textContent = boss.noPotion > 0 ? `${t('禁药', 'NO_RX')} ${boss.noPotion}T` : `${t('库存', 'Stock')} ${p.potionPool.green}/${p.potionPool.blue}`
  const consGLeft = slotBody.querySelector('[data-live="cons-green-left"]')
  if (consGLeft) consGLeft.textContent = `${b.potionsLeft.green}/2`
  const consBLeft = slotBody.querySelector('[data-live="cons-blue-left"]')
  if (consBLeft) consBLeft.textContent = `${b.potionsLeft.blue}/1`
  const consGBtn = slotBody.querySelector('[data-live="cons-green-btn"]')
  if (consGBtn) consGBtn.disabled = Boolean(b.result) || b.potionsLeft.green <= 0 || boss.noPotion > 0 || lowestAliveAllyIndex(units) < 0
  const consBBtn = slotBody.querySelector('[data-live="cons-blue-btn"]')
  if (consBBtn) consBBtn.disabled = Boolean(b.result) || b.potionsLeft.blue <= 0 || boss.noPotion > 0 || !units.some((u) => u.hp > 0 && u.hp < u.maxHp)

  const logs = [...(b.logs || [])].reverse()
  const logCountEl = slotBody.querySelector('[data-live="log-count"]')
  if (logCountEl) logCountEl.textContent = `${logs.length}/20`
  const logPreviewEl = slotBody.querySelector('[data-live="log-preview"]')
  if (logPreviewEl) logPreviewEl.textContent = logs[0] ? (ops ? logs[0].ops : logs[0].zh) : t('暂无记录', 'No logs')
  if (logsExpanded) {
    const logListEl = slotBody.querySelector('[data-live="log-list"]')
    if (logListEl) {
      const nextLogsHtml = logs.length
        ? logs.map((entry) => `<div class="log-item log-${entry.tone || 'info'}">${esc(ops ? entry.ops : entry.zh)}</div>`).join('')
        : `<div class="muted">${t('暂无战斗记录。', 'No battle logs yet.')}</div>`
      if (logListEl.innerHTML !== nextLogsHtml) {
        const top = logListEl.scrollTop
        logListEl.innerHTML = nextLogsHtml
        logListEl.scrollTop = top
      }
    }
  }
  prevBattleSnap = {
    raidId: b.activeRaidId,
    bossHp: boss.hp,
    bossMaxHp: boss.maxHp,
    bossCharge: boss.charge,
    hitShield: boss.hitShield || 0,
    defenseDown: boss.defenseDown || 0,
    attackDown: boss.attackDown || 0,
    bossBuffsLen: (boss.buffs || []).length,
    units: units.map((u) => ({
      hp: u.hp,
      shield: u.shield || 0,
      charge: u.charge || 0,
      evade: u.evade || 0,
      endure: u.endure || 0
    }))
  }
  return true
}

function forgeStructKey() {
  const p = state.player
  const r = state.roster
  return JSON.stringify([
    'forge',
    forgeSubTab,
    forgeFilterSeries,
    forgeFilterElement,
    selectedWeaponUid,
    selectedStarMat,
    selectedGem2,
    opsMode(),
    p.unlockedStage,
    p.gold,
    p.materials,
    (p.farm || []).map((f) => f.cropId),
    r.weapons.length,
    r.weapons.find((w) => w[0] === selectedWeaponUid) || null,
    r.summons,
    r.allies,
    r.legendaryProgress,
    r.presets[r.activePresetIndex]
  ])
}

function captureBattleSnap() {
  const b = state?.battle
  const boss = b?.boss
  if (!boss) {
    prevBattleSnap = null
    return
  }
  prevBattleSnap = {
    raidId: b.activeRaidId,
    bossHp: boss.hp,
    bossMaxHp: boss.maxHp,
    bossCharge: boss.charge,
    hitShield: boss.hitShield || 0,
    defenseDown: boss.defenseDown || 0,
    attackDown: boss.attackDown || 0,
    bossBuffsLen: (boss.buffs || []).length,
    units: (b.units || []).map((u) => ({
      hp: u.hp,
      shield: u.shield || 0,
      charge: u.charge || 0,
      evade: u.evade || 0,
      endure: u.endure || 0
    }))
  }
}

function patchForgeFarm() {
  if (!slotBody) return false
  const p = state.player
  const crops = catalog?.crops || []
  if (!slotBody.querySelector('[data-farm-pct="0"]')) return false
  for (let i = 0; i < (p.farm || []).length; i++) {
    const plot = p.farm[i]
    const def = byId(crops, plot.cropId)
    const pctDone = def ? Math.min(100, Math.round((plot.progressMs / Math.max(1, def.durationMs)) * 100)) : 0
    const pctEl = slotBody.querySelector(`[data-farm-pct="${i}"]`)
    const barEl = slotBody.querySelector(`[data-farm-bar="${i}"]`)
    if (pctEl) pctEl.textContent = `${pctDone}%`
    if (barEl) barEl.style.width = `${pctDone}%`
  }
  const stockEl = slotBody.querySelector('[data-farm-stock]')
  if (stockEl) stockEl.textContent = `${t('绿药', 'G')}:${p.potionPool.green} · ${t('蓝药', 'B')}:${p.potionPool.blue}`
  return true
}

function isUserInteracting() {
  if (pointerDownInBody || selectFocused) return true
  if (Date.now() - lastInteractAt < 400) return true
  const active = document.activeElement
  if (active && slotBody && slotBody.contains(active) && ['SELECT', 'INPUT', 'TEXTAREA'].includes(active.tagName)) {
    return true
  }
  return false
}

function render(force = false) {
  if (!state || !catalog) {
    if (slotBody) slotBody.innerHTML = `<div class="empty-state">loading…</div>`
    return
  }
  document.body.classList.toggle('ops-mode', opsMode())
  renderTopbar()
  renderTabs()

  if (!force) {
    if (activeTab === 'battle') {
      const bKey = battleStructKey()
      if (bKey === lastBattleStructKey && patchBattleLive()) return
    } else if (activeTab === 'forge') {
      const fKey = forgeStructKey()
      if (fKey === lastForgeStructKey && patchForgeFarm()) return
    }
    if (isUserInteracting()) return
  }

  let html = ''
  if (activeTab === 'battle') {
    html = renderBattleTab()
    lastBattleStructKey = battleStructKey()
    lastForgeStructKey = ''
    captureBattleSnap()
  } else if (activeTab === 'grid') {
    html = renderGridTab()
    lastBattleStructKey = ''
    lastForgeStructKey = ''
  } else if (activeTab === 'forge') {
    html = renderForgeTab()
    lastForgeStructKey = forgeStructKey()
    lastBattleStructKey = ''
  } else if (activeTab === 'gacha') {
    html = renderGachaTab()
    lastBattleStructKey = ''
    lastForgeStructKey = ''
  } else {
    html = renderVaultTab()
    lastBattleStructKey = ''
    lastForgeStructKey = ''
  }
  if (html !== lastBodyHtml && slotBody) {
    const savedScrolls = []
    for (const sel of ['.log-list', '.weapon-list', '.craft-list', '.weapon-scroll', '.codex-list']) {
      const node = slotBody.querySelector(sel)
      if (node && node.scrollTop > 0) savedScrolls.push([sel, node.scrollTop])
    }
    lastBodyHtml = html
    slotBody.innerHTML = html
    for (const [sel, top] of savedScrolls) {
      const node = slotBody.querySelector(sel)
      if (node) node.scrollTop = top
    }
  }
}

async function updatePresetField(updater) {
  const pre = activePreset()
  if (!pre) return
  const next = JSON.parse(JSON.stringify(pre))
  updater(next)
  await dispatch({ type: 'preset.set', index: state.roster.activePresetIndex, preset: next })
}

document.addEventListener('click', async (ev) => {
  const btn = ev.target.closest('button')
  if (!btn) return

  if (btn.dataset.tab) {
    activeTab = btn.dataset.tab
    confirmReset = false
    render(true)
    return
  }

  const act = btn.dataset.act
  if (!act || !state) return

  switch (act) {
    case 'toggle-logs':
      logsExpanded = !logsExpanded
      render(true)
      break
    case 'toggle-ops':
      toastData = null
      renderToast()
      await dispatch({ type: 'settings.set', settings: { opsDisguise: !opsMode() } })
      break
    case 'toggle-sleep':
      await dispatch({ type: 'sleep.set', sleeping: !state.player.sleeping })
      break
    case 'raid-start':
      await dispatch({ type: 'raid.start', raidId: selectedRaidId })
      break
    case 'raid-stop':
      battleInspectUnit = null
      await dispatch({ type: 'raid.stop' })
      break
    case 'layer-dec': {
      const cur = Math.max(1, state.battle.tribulationLayer || 1)
      if (cur > 1) await dispatch({ type: 'tribulation.setLayer', layer: cur - 1 })
      break
    }
    case 'layer-inc': {
      const cur = Math.max(1, state.battle.tribulationLayer || 1)
      const maxL = Math.max(1, (state.battle.tribulationBestLayer || 0) + 1)
      if (cur < maxL) await dispatch({ type: 'tribulation.setLayer', layer: cur + 1 })
      break
    }
    case 'toggle-fa':
      await dispatch({ type: 'battle.fa', enabled: !state.battle.faEnabled })
      break
    case 'cycle-speed': {
      const raw = state.player.settings?.battleSpeed
      const cur = raw === 0.25 || raw === 0.5 || raw === 2 || raw === 3 ? raw : 1
      const next = cur === 0.25 ? 0.5 : cur === 0.5 ? 1 : cur === 1 ? 2 : cur === 2 ? 3 : 0.25
      await dispatch({ type: 'settings.set', settings: { battleSpeed: next } })
      break
    }
    case 'battle-target':
      await dispatch({ type: 'battle.target', targetIndex: Number(btn.dataset.target) })
      break
    case 'toggle-loot':
      lootExpanded = !lootExpanded
      render(true)
      break
    case 'toggle-hold':
      await dispatch({ type: 'battle.hold', enabled: !state.battle.holdOugi })
      break
    case 'guard-all':
      await dispatch({ type: 'battle.guardAll' })
      break
    case 'guard-unit':
      await dispatch({ type: 'battle.guard', unitIndex: Number(btn.dataset.unit) })
      break
    case 'cast-skill':
      await dispatch({ type: 'battle.skill', unitIndex: Number(btn.dataset.unit), skillIndex: Number(btn.dataset.skill) })
      patchBattleLive()
      break
    case 'toggle-battle-unit': {
      const uIdx = Number(btn.dataset.unit)
      if (battleInspectUnit === uIdx) {
        battleInspectUnit = null
      } else {
        battleInspectUnit = uIdx
        battleInspectSkill = 0
      }
      render(true)
      break
    }
    case 'close-battle-drawer':
      battleInspectUnit = null
      render(true)
      break
    case 'inspect-battle-skill': {
      const uIdx = Number(btn.dataset.unit)
      const sIdx = Number(btn.dataset.skill)
      if (battleInspectUnit === uIdx && battleInspectSkill === sIdx) {
        battleInspectUnit = null
      } else {
        battleInspectUnit = uIdx
        battleInspectSkill = sIdx
      }
      render(true)
      break
    }
    case 'toggle-inspect-unit': {
      const key = btn.dataset.key
      const sIdx = Number(btn.dataset.skill || 0)
      if (inspectUnitKey === key && inspectSkillIdx === sIdx) {
        inspectUnitKey = null
      } else {
        inspectUnitKey = key
        inspectSkillIdx = sIdx
      }
      render(true)
      break
    }
    case 'close-inspect-unit':
      inspectUnitKey = null
      render(true)
      break
    case 'cast-summon':
      await dispatch({ type: 'battle.summon', slotIndex: Number(btn.dataset.slot) })
      patchBattleLive()
      break
    case 'potion-green': {
      const targetIndex = lowestAliveAllyIndex(state.battle.units)
      if (targetIndex >= 0) await dispatch({ type: 'battle.potion', kind: 'green', targetIndex })
      break
    }
    case 'potion-green-unit':
      await dispatch({ type: 'battle.potion', kind: 'green', targetIndex: Number(btn.dataset.unit) })
      break
    case 'potion-blue':
      await dispatch({ type: 'battle.potion', kind: 'blue' })
      break
    case 'next-turn':
      await dispatch({ type: 'battle.turn' })
      patchBattleLive()
      break
    case 'preset-select':
      activeGridSlot = null
      await dispatch({ type: 'preset.select', index: Number(btn.dataset.idx) })
      break
    case 'select-grid-slot':
      activeGridSlot = activeGridSlot === btn.dataset.slot ? null : btn.dataset.slot
      render(true)
      break
    case 'close-grid-picker':
      activeGridSlot = null
      render(true)
      break
    case 'grid-filter-el':
      gridPickerElement = btn.dataset.el || 'all'
      render(true)
      break
    case 'grid-filter-rar':
      gridPickerRarity = btn.dataset.rar || 'all'
      render(true)
      break
    case 'vault-codex':
      vaultCodexSection = vaultCodexSection === btn.dataset.sec ? null : btn.dataset.sec
      render(true)
      break
    case 'goto-raid': {
      const rid = btn.dataset.raid
      if (rid) {
        selectedRaidId = rid
        activeTab = 'battle'
        render(true)
        await dispatch({ type: 'raid.start', raidId: rid })
      }
      break
    }
    case 'pick-grid-weapon': {
      const uid = btn.dataset.uid
      if (!uid || activeGridSlot === null) break
      const slotKey = activeGridSlot
      await updatePresetField((next) => {
        if (slotKey === 'main') next.mainhandUid = uid
        else next.gridUids[Number(slotKey)] = uid
      })
      break
    }
    case 'clear-grid-slot': {
      if (activeGridSlot === null || activeGridSlot === 'main') break
      const slotIdx = Number(activeGridSlot)
      await updatePresetField((next) => {
        next.gridUids[slotIdx] = null
      })
      break
    }
    case 'auto-grid':
      await dispatch({ type: 'forge.auto', mode: btn.dataset.mode })
      break
    case 'select-weapon':
      selectedWeaponUid = btn.dataset.uid
      render(true)
      break
    case 'forge-star':
      await dispatch({ type: 'forge.star', uid: selectedWeaponUid, material: selectedStarMat })
      break
    case 'forge-skill':
      await dispatch({ type: 'forge.skill', uid: selectedWeaponUid })
      break
    case 'forge-awake':
      await dispatch({ type: 'forge.awake', uid: selectedWeaponUid, path: btn.dataset.path })
      break
    case 'forge-gem2':
      await dispatch({ type: 'forge.gem', uid: selectedWeaponUid, slot: 2, gem: selectedGem2 })
      break
    case 'forge-gem3':
      await dispatch({ type: 'forge.gem', uid: selectedWeaponUid, slot: 3, gem: 'cap' })
      break
    case 'forge-salvage':
      await dispatch({ type: 'forge.salvage', uid: selectedWeaponUid })
      break
    case 'forge-salvage-all':
      await dispatch({ type: 'forge.salvageAll', maxRarity: btn.dataset.rarity })
      break
    case 'forge-craft':
      await dispatch({ type: 'forge.craft', weaponId: btn.dataset.weapon })
      break
    case 'legendary-advance':
      await dispatch({ type: 'legendary.advance', allyId: btn.dataset.ally })
      break
    case 'ally-uncap':
      await dispatch({ type: 'ally.uncap', allyId: btn.dataset.ally })
      break
    case 'ally-awake':
      await dispatch({ type: 'ally.awake', allyId: btn.dataset.ally })
      break
    case 'summon-star':
      await dispatch({ type: 'summon.star', summonId: btn.dataset.summon })
      break
    case 'forge-subtab':
      forgeSubTab = btn.dataset.sub === 'craft' || btn.dataset.sub === 'allies' || btn.dataset.sub === 'legendary' ? btn.dataset.sub : 'enhance'
      render(true)
      break
    case 'gacha-pull':
      await dispatch({ type: 'gacha.pull', count: Number(btn.dataset.count) })
      break
    case 'gacha-pick':
      await dispatch({ type: 'gacha.pick', id: selectedPickId })
      break
    case 'shop-buy':
      await dispatch({ type: 'shop.buy', id: btn.dataset.id })
      break
    case 'set-salvage':
      await dispatch({ type: 'settings.set', settings: { autoSalvageTier: btn.dataset.tier } })
      break
    case 'save-export': {
      try {
        const data = await request('save.export')
        exportText = JSON.stringify(data, null, 2)
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(exportText).catch(() => {})
        }
        showToast(t('已生成导出 JSON。', 'Export JSON ready.'), 'good')
        render(true)
      } catch {
        showToast(t('导出失败。', 'Export failed.'), 'bad')
      }
      break
    }
    case 'save-import': {
      const box = slotBody?.querySelector('[data-role="import-box"]')
      importText = box ? box.value : importText
      if (!importText.trim()) {
        showToast(t('请先粘贴存档 JSON。', 'Paste save JSON first.'), 'bad')
        return
      }
      const res = await request('save.import', { raw: importText })
      if (res?.ok && res.state) {
        state = res.state
        syncSelections()
        importText = ''
        showToast(res.message || t('存档已导入。', 'Save imported.'), 'good')
      } else {
        showToast(res?.message || t('导入失败。', 'Import failed.'), 'bad')
      }
      render(true)
      break
    }
    case 'save-reset': {
      if (!confirmReset) {
        confirmReset = true
        showToast(t('再次点击以确认重置。', 'Click again to confirm reset.'), 'info')
        render(true)
        return
      }
      confirmReset = false
      const res = await request('save.reset')
      if (res?.ok && res.state) {
        state = res.state
        syncSelections()
        lastPullText = ''
        exportText = ''
        showToast(res.message || t('已重置。', 'Save reset.'), 'good')
      } else {
        showToast(t('重置失败。', 'Reset failed.'), 'bad')
      }
      render(true)
      break
    }
  }
})

document.addEventListener('change', async (ev) => {
  const el = ev.target
  if (!el || !state) return

  if (el.dataset.sel === 'raid') {
    selectedRaidId = el.value
    render(true)
    return
  }
  if (el.dataset.sel === 'star-mat') {
    selectedStarMat = el.value
    return
  }
  if (el.dataset.sel === 'gem2') {
    selectedGem2 = el.value
    return
  }
  if (el.dataset.sel === 'forge-series') {
    forgeFilterSeries = el.value
    render(true)
    return
  }
  if (el.dataset.sel === 'forge-element') {
    forgeFilterElement = el.value
    render(true)
    return
  }
  if (el.dataset.sel === 'grid-series') {
    gridPickerSeries = el.value
    render(true)
    return
  }
  if (el.dataset.sel === 'pick') {
    selectedPickId = el.value
    return
  }
  if (el.dataset.farm !== undefined) {
    await dispatch({ type: 'farm.plant', index: Number(el.dataset.farm), cropId: el.value })
    return
  }
  if (el.dataset.preset) {
    const kind = el.dataset.preset
    const slot = Number(el.dataset.slot)
    const val = el.value || null
    await updatePresetField((next) => {
      if (kind === 'class') next.classId = el.value
      else if (kind === 'ally') next.allyIds[slot] = el.value
      else if (kind === 'mainhand') next.mainhandUid = el.value
      else if (kind === 'grid') next.gridUids[slot] = val
      else if (kind === 'mainSummon') next.mainSummonIds[slot] = val
      else if (kind === 'subSummon') next.subSummonIds[slot] = val
    })
    if (kind === 'class' && !activePreset()?.mainhandUid) {
      activeGridSlot = 'main'
      render(true)
    }
  }
})

document.addEventListener('input', (ev) => {
  if (ev.target?.dataset?.role === 'import-box') {
    importText = ev.target.value
  }
})

if (slotBody) {
  slotBody.addEventListener('pointerdown', () => { pointerDownInBody = true; lastInteractAt = Date.now() })
  slotBody.addEventListener('mousedown', () => { lastInteractAt = Date.now() })
  window.addEventListener('pointerup', () => { pointerDownInBody = false; lastInteractAt = Date.now() })
  slotBody.addEventListener('focusin', (ev) => {
    if (ev.target && ['SELECT', 'INPUT', 'TEXTAREA'].includes(ev.target.tagName)) {
      selectFocused = true
      lastInteractAt = Date.now()
    }
  })
  slotBody.addEventListener('focusout', (ev) => {
    if (ev.target && ['SELECT', 'INPUT', 'TEXTAREA'].includes(ev.target.tagName)) {
      selectFocused = false
      lastInteractAt = Date.now()
    }
  })
}

async function bootstrap() {
  try {
    const [catRes, stRes] = await Promise.all([request('catalog.get'), request('state.get')])
    catalog = catRes
    state = stRes
    syncSelections()
    render(true)
    if (orca?.plugin?.on) {
      orca.plugin.on('state.sync', (payload) => {
        if (!payload) return
        state = payload
        syncSelections()
        render(false)
      })
    }
  } catch (err) {
    if (slotBody) slotBody.innerHTML = `<div class="empty-state">Failed to connect: ${esc(err?.message || err)}</div>`
  }
}

void bootstrap()
