import { error } from './errors'
import { createSeededRng } from '../../engine/rng'
import { WEAPON_BY_ID } from '../../content/weapons'
import { CLASS_BY_ID } from '../content/classes'
import { ALLY_BY_ID } from '../content/allies'
import { SUMMON_BY_ID } from '../content/summons'
import { RAID_BY_ID } from '../content/raids'
import { CROP_BY_ID } from '../content/farm'
import { MEDAL_SHOP } from '../content/gacha'
import type { V2Action, V2Message, V2Preset, V2State } from '../protocol'
import {
  startRaidBattle,
  stopRaidBattle,
  castUnitSkill,
  castBattleSummon,
  useBattlePotion,
  toggleGuardUnit,
  queueGuardAll,
  setBattleTarget,
  executeBattleTurn,
  stepBattleTick,
  ensureStamina,
  restoreStamina,
  drinkStaminaTonic
} from './battle'
import { advanceLegendary, awakeAlly, craftWeapon, forgeWeapon, autoGrid, salvageAllWeapons, salvageWeapon, starSummon, uncapAlly } from './forge'
import { pullGacha, pickGacha, buyMedalItem } from './gacha'
import { advanceFarm } from './farm'
import { addFocusMinutes, awardAgentChest, archiveFocus } from './work-aura'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const FOCUS_STAMINA_PER_MIN = 2
const COMPLETE_STAMINA_RESTORE = 10

export function syncCodex(state: V2State): void {
  const c = state.history.codex
  const addUnique = (list: string[], id: string) => {
    if (id && !list.includes(id)) list.push(id)
  }
  for (const w of state.roster.weapons) addUnique(c.weapons, w[1])
  for (const a of state.roster.allies) addUnique(c.allies, a[0])
  for (const s of state.roster.summons) addUnique(c.summons, s[0])
  for (const [id, count] of Object.entries(state.battle.raidClears)) {
    if (count > 0) addUnique(c.bosses, id)
  }
}

function validatePreset(state: V2State, preset: V2Preset): void {
  if (
    !preset ||
    typeof preset !== 'object' ||
    !CLASS_BY_ID[preset.classId] ||
    !Array.isArray(preset.gridUids) ||
    preset.gridUids.length !== 9 ||
    !Array.isArray(preset.mainSummonIds) ||
    preset.mainSummonIds.length !== 2 ||
    !Array.isArray(preset.subSummonIds) ||
    preset.subSummonIds.length !== 4 ||
    !Array.isArray(preset.allyIds) ||
    preset.allyIds.length !== 3
  ) {
    throw error('Invalid preset')
  }
  const weaponIds = [preset.mainhandUid, ...preset.gridUids].filter((x): x is string => x !== null)
  if (new Set(weaponIds).size !== weaponIds.length) throw error('Invalid grid')
  for (const uid of weaponIds) {
    if (!state.roster.weapons.some((w) => w[0] === uid)) throw error('Weapon is not owned')
  }
  if (preset.mainhandUid) {
    const mainW = state.roster.weapons.find((w) => w[0] === preset.mainhandUid)!
    if (!CLASS_BY_ID[preset.classId].weaponKinds.includes(WEAPON_BY_ID[mainW[1]].kind)) {
      throw error('Invalid main weapon')
    }
  }
  const summonIds = [...preset.mainSummonIds, ...preset.subSummonIds].filter((x): x is string => x !== null)
  if (new Set(summonIds).size !== summonIds.length) throw error('Invalid preset')
  for (const sid of summonIds) {
    if (!SUMMON_BY_ID[sid] || !state.roster.summons.some((s) => s[0] === sid)) {
      throw error('Summon is not owned')
    }
  }
  if (new Set(preset.allyIds).size !== 3) throw error('Three distinct allies are required')
  for (const aid of preset.allyIds) {
    if (!aid || !ALLY_BY_ID[aid] || !state.roster.allies.some((a) => a[0] === aid)) {
      throw error('Ally is not owned')
    }
  }
}

export function applyV2Action(state: V2State, action: V2Action, now: number): V2State {
  return dispatchV2Action(state, action, now).state
}

export function dispatchV2Action(
  state: V2State,
  action: V2Action,
  now: number
): { state: V2State; message: V2Message } {
  const s = clone(state)
  const seed = { rngSeed: s.battle.rngSeed }
  const rng = createSeededRng(seed)
  let message: V2Message = { zh: '已更新。', ops: 'Updated.' }

  switch (action.type) {
    case 'raid.start': {
      ;({ player: s.player, battle: s.battle } = startRaidBattle(s.player, s.roster, s.battle, action.raidId, rng, now))
      const raid = RAID_BY_ID[action.raidId]
      message = { zh: `已进入 ${raid.name}`, ops: `Entered ${raid.opsName}` }
      break
    }
    case 'raid.stop': {
      s.battle = stopRaidBattle(s.battle, now)
      message = { zh: '已撤退并回到待命。', ops: 'Retreated to idle.' }
      break
    }
    case 'tribulation.setLayer': {
      const maxLayer = Math.max(1, s.battle.tribulationBestLayer + 1)
      if (!Number.isInteger(action.layer) || action.layer < 1 || action.layer > maxLayer) {
        throw error('Invalid layer')
      }
      s.battle.tribulationLayer = action.layer
      message = { zh: `无尽地牢已调整至第 ${action.layer} 层。`, ops: `Endless layer set to ${action.layer}.` }
      break
    }
    case 'battle.skill': {
      s.battle = castUnitSkill(s.battle, s.roster, action.unitIndex, action.skillIndex, rng, now)
      message = { zh: '已施放技能。', ops: 'Skill executed.' }
      break
    }
    case 'battle.summon': {
      s.battle = castBattleSummon(s.battle, s.roster, action.slotIndex, rng, now)
      message = { zh: '已触发召唤。', ops: 'Summon invoked.' }
      break
    }
    case 'battle.potion': {
      ;({ player: s.player, battle: s.battle } = useBattlePotion(s.player, s.battle, action.kind, action.targetIndex, now))
      message = {
        zh: action.kind === 'green' ? '已使用绿药。' : '已使用蓝药。',
        ops: action.kind === 'green' ? 'Green recovery applied.' : 'Blue recovery applied.'
      }
      break
    }
    case 'battle.guard': {
      s.battle = toggleGuardUnit(s.battle, action.unitIndex)
      message = { zh: '已切换防御状态。', ops: 'Guard toggled.' }
      break
    }
    case 'battle.guardAll': {
      s.battle = queueGuardAll(s.battle)
      message = {
        zh: s.battle.guardAllQueued ? '已预约下回合全队防御。' : '已取消全队防御预约。',
        ops: s.battle.guardAllQueued ? 'Guard-all queued.' : 'Guard-all cleared.'
      }
      break
    }
    case 'battle.turn': {
      ;({ player: s.player, roster: s.roster, battle: s.battle } = executeBattleTurn(s.player, s.roster, s.battle, rng, now))
      message = { zh: '回合已推进。', ops: 'Turn advanced.' }
      break
    }
    case 'battle.target': {
      s.battle = setBattleTarget(s.battle, action.targetIndex)
      const sub = action.targetIndex > 0 ? s.battle.subParts?.[action.targetIndex - 1] : null
      message = sub
        ? { zh: `已锁定目标：${sub.name}`, ops: `Target locked: ${sub.opsName}` }
        : { zh: '已锁定目标：Boss 本体', ops: 'Target locked: Main Boss' }
      break
    }
    case 'battle.fa': {
      s.battle.faEnabled = action.enabled
      s.player.settings.faEnabled = action.enabled
      message = {
        zh: action.enabled ? '自动战斗已开启。' : '自动战斗已关闭。',
        ops: action.enabled ? 'Auto-run enabled.' : 'Auto-run paused.'
      }
      break
    }
    case 'battle.hold': {
      s.battle.holdOugi = action.enabled
      s.player.settings.holdOugi = action.enabled
      message = {
        zh: action.enabled ? '已设置为保留必杀槽。' : '已设置为自动释放必杀。',
        ops: action.enabled ? 'Burst hold enabled.' : 'Burst auto enabled.'
      }
      break
    }
    case 'preset.select': {
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= s.roster.presets.length) {
        throw error('Invalid preset')
      }
      s.roster.activePresetIndex = action.index
      message = { zh: `已切换至编成 ${action.index + 1}`, ops: `Switched to preset ${action.index + 1}` }
      break
    }
    case 'preset.set': {
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= 6) {
        throw error('Invalid preset')
      }
      const prevPreset = s.roster.presets[action.index]
      const nextPreset = clone(action.preset)
      let clearedIncompatibleMain = false
      const classDef = nextPreset && typeof nextPreset === 'object' ? CLASS_BY_ID[nextPreset.classId] : null
      if (classDef && prevPreset && nextPreset.classId !== prevPreset.classId && nextPreset.mainhandUid) {
        const currentMain = s.roster.weapons.find((w) => w[0] === nextPreset.mainhandUid)
        const currentDef = currentMain ? WEAPON_BY_ID[currentMain[1]] : null
        if (!currentDef || !classDef.weaponKinds.includes(currentDef.kind)) {
          nextPreset.mainhandUid = null
          clearedIncompatibleMain = true
        }
      }
      validatePreset(s, nextPreset)
      s.roster.presets[action.index] = nextPreset
      if (clearedIncompatibleMain && classDef) {
        message = {
          zh: `已切换为 ${classDef.name}，原主手已卸下，请在武器盘选择主手`,
          ops: `Switched to ${classDef.opsName}; incompatible mainhand cleared`
        }
      } else if (classDef && prevPreset && nextPreset.classId !== prevPreset.classId) {
        message = {
          zh: `已切换职业为 ${classDef.name}`,
          ops: `Switched class to ${classDef.opsName}`
        }
      } else {
        message = { zh: `已保存编成 ${action.index + 1}`, ops: `Saved preset ${action.index + 1}` }
      }
      break
    }
    case 'forge.star': {
      ;({ player: s.player, roster: s.roster } = forgeWeapon(s.player, s.roster, action.uid, { kind: 'star', material: action.material }))
      message = { zh: '武器升星突破成功。', ops: 'Asset upgraded.' }
      break
    }
    case 'forge.skill': {
      ;({ player: s.player, roster: s.roster } = forgeWeapon(s.player, s.roster, action.uid, { kind: 'skill' }))
      message = { zh: '武器词条升级成功。', ops: 'Asset modifier leveled.' }
      break
    }
    case 'forge.awake': {
      ;({ player: s.player, roster: s.roster } = forgeWeapon(s.player, s.roster, action.uid, { kind: 'awake', path: action.path }))
      message = { zh: '武器觉醒强化成功。', ops: 'Asset tuned.' }
      break
    }
    case 'forge.gem': {
      ;({ player: s.player, roster: s.roster } = forgeWeapon(s.player, s.roster, action.uid, { kind: 'gem', slot: action.slot, gem: action.gem }))
      message = { zh: `已镶嵌槽位 ${action.slot} 词条。`, ops: `Slot ${action.slot} module set.` }
      break
    }
    case 'forge.salvage': {
      const salvaged = salvageWeapon(s.player, s.roster, action.uid)
      s.player = salvaged.player
      s.roster = salvaged.roster
      message = {
        zh: `已分解武器：+${salvaged.scrap} 碎片，+${salvaged.gold} 金币`,
        ops: `Salvaged asset: +${salvaged.scrap} scrap, +${salvaged.gold} gold`
      }
      break
    }
    case 'forge.salvageAll': {
      const res = salvageAllWeapons(s.player, s.roster, action.maxRarity)
      s.player = res.player
      s.roster = res.roster
      if (res.count === 0) {
        message = {
          zh: `没有可分解的未养成 ${action.maxRarity.toUpperCase()} 武器。`,
          ops: `No unused ${action.maxRarity.toUpperCase()} assets to salvage.`
        }
      } else {
        message = {
          zh: `批量分解 ${res.count} 把武器：+${res.scrap} 碎片，+${res.gold} 金币`,
          ops: `Salvaged ${res.count} assets: +${res.scrap} scrap, +${res.gold} gold`
        }
      }
      break
    }
    case 'forge.craft': {
      const crafted = craftWeapon(s.player, s.roster, action.weaponId)
      s.player = crafted.player
      s.roster = crafted.roster
      const def = WEAPON_BY_ID[action.weaponId]
      message = {
        zh: `成功打造 ${def?.name ?? action.weaponId}。`,
        ops: `Crafted ${def?.opsName ?? action.weaponId}.`
      }
      break
    }
    case 'forge.auto': {
      s.roster = autoGrid(s.roster, action.mode)
      const modeZh: Record<string, string> = { dps: '输出', crit: '暴击', tank: '生存', ougi: '必杀' }
      const modeOps: Record<string, string> = { dps: 'DPS', crit: 'Crit', tank: 'Tank', ougi: 'Burst' }
      message = {
        zh: `已按「${modeZh[action.mode] ?? action.mode}」自动配盘。`,
        ops: `Auto-grid set (${modeOps[action.mode] ?? action.mode}).`
      }
      break
    }
    case 'legendary.advance': {
      const res = advanceLegendary(s.player, s.roster, action.allyId)
      s.player = res.player
      s.roster = res.roster
      const def = ALLY_BY_ID[action.allyId]
      message = res.unlocked
        ? { zh: `传奇伙伴 ${def?.name ?? action.allyId} 已觉醒入队！`, ops: `Legend ${def?.opsName ?? action.allyId} unlocked!` }
        : { zh: `${def?.name ?? action.allyId} 推进至阶段 ${res.step}/5`, ops: `${def?.opsName ?? action.allyId} stage ${res.step}/5` }
      break
    }
    case 'ally.uncap': {
      const res = uncapAlly(s.player, s.roster, action.allyId)
      s.player = res.player
      s.roster = res.roster
      const def = ALLY_BY_ID[action.allyId]
      message = {
        zh: `${def?.name ?? action.allyId} 突破至 ${res.uncap}★（等级上限 ${40 + res.uncap * 10}）`,
        ops: `${def?.opsName ?? action.allyId} uncapped to ${res.uncap}* (cap ${40 + res.uncap * 10})`
      }
      break
    }
    case 'ally.awake': {
      const res = awakeAlly(s.player, s.roster, action.allyId)
      s.player = res.player
      s.roster = res.roster
      const def = ALLY_BY_ID[action.allyId]
      message = {
        zh: `${def?.name ?? action.allyId} 觉醒提升至 Lv.${res.awake}/8`,
        ops: `${def?.opsName ?? action.allyId} tuned to Lv.${res.awake}/8`
      }
      break
    }
    case 'summon.star': {
      const res = starSummon(s.player, s.roster, action.summonId)
      s.player = res.player
      s.roster = res.roster
      const def = SUMMON_BY_ID[action.summonId]
      message = {
        zh: `${def?.name ?? action.summonId} 升星至 ${res.star}★`,
        ops: `${def?.opsName ?? action.summonId} starred to ${res.star}*`
      }
      break
    }
    case 'gacha.pull': {
      const pulled = pullGacha(s.player, s.roster, action.count, rng)
      s.player = pulled.player
      s.roster = pulled.roster
      const labelEntry = (r: (typeof pulled.results)[number], ops: boolean) => {
        const def = ALLY_BY_ID[r.id] ?? SUMMON_BY_ID[r.id]
        const nm = def ? (ops ? def.opsName : def.name) : r.id
        const dup = r.duplicate ? (ops ? ' dup' : '·重复') : ''
        return `${nm}[${r.rarity.toUpperCase()}${dup}]`
      }
      const summaryZh = pulled.results.map((r) => labelEntry(r, false)).join('、')
      const summaryOps = pulled.results.map((r) => labelEntry(r, true)).join(', ')
      message = {
        zh: `祈愿完成：${summaryZh}`,
        ops: `Queue drained: ${summaryOps}`
      }
      break
    }
    case 'gacha.pick': {
      ;({ player: s.player, roster: s.roster } = pickGacha(s.player, s.roster, action.id))
      const def = ALLY_BY_ID[action.id] ?? SUMMON_BY_ID[action.id]
      message = {
        zh: `已兑换自选目标：${def?.name ?? action.id}`,
        ops: `Claimed pick: ${def?.opsName ?? action.id}`
      }
      break
    }
    case 'shop.buy': {
      ;({ player: s.player, roster: s.roster } = buyMedalItem(s.player, s.roster, action.id))
      const item = MEDAL_SHOP.find((x) => x.id === action.id)
      message = {
        zh: `已兑换：${item?.name ?? action.id}`,
        ops: `Purchased: ${item?.opsName ?? action.id}`
      }
      break
    }
    case 'farm.plant': {
      if (!s.player.farm[action.index] || !CROP_BY_ID[action.cropId]) throw error('Invalid crop')
      s.player.farm[action.index] = { cropId: action.cropId, progressMs: 0 }
      const crop = CROP_BY_ID[action.cropId]
      message = { zh: `地块 ${action.index + 1} 已种植${crop.name}`, ops: `Plot ${action.index + 1} set to ${crop.opsName}` }
      break
    }
    case 'settings.set': {
      s.player.settings = { ...s.player.settings, ...action.settings }
      if (typeof action.settings.faEnabled === 'boolean') s.battle.faEnabled = action.settings.faEnabled
      if (typeof action.settings.holdOugi === 'boolean') s.battle.holdOugi = action.settings.holdOugi
      message = { zh: '设置已保存。', ops: 'Settings saved.' }
      break
    }
    case 'sleep.set': {
      s.player.sleeping = action.sleeping
      message = {
        zh: action.sleeping ? '已进入休眠模式。' : '已唤醒并恢复运行。',
        ops: action.sleeping ? 'Sleep mode enabled.' : 'Resumed from sleep.'
      }
      break
    }
    case 'stamina.drink': {
      const res = drinkStaminaTonic(s.player, action.count)
      s.player = res.player
      message = {
        zh: `已饮用体力药剂 ×${res.used}，体力 +${res.gained}。`,
        ops: `Energy pack x${res.used} used, stamina +${res.gained}.`
      }
      break
    }
    case 'work.focus': {
      s.player = addFocusMinutes(s.player, action.minutes)
      if (!s.player.sleeping && action.minutes > 0) s.player = restoreStamina(s.player, Math.floor(action.minutes) * FOCUS_STAMINA_PER_MIN)
      message = { zh: `已累计专注 ${action.minutes} 分钟。`, ops: `Added ${action.minutes} focus min.` }
      break
    }
    case 'work.complete': {
      const before = s.player.focusChests
      s.player = awardAgentChest(s.player, action.outcome, action.durationMs)
      if (action.outcome === 'success') s.player = restoreStamina(s.player, COMPLETE_STAMINA_RESTORE)
      message =
        s.player.focusChests > before
          ? { zh: '获得专注宝箱 +1。', ops: 'Earned +1 focus crate.' }
          : { zh: '任务完成。', ops: 'Task completed.' }
      break
    }
    case 'work.archive': {
      ;({ player: s.player, history: s.history } = archiveFocus(s.player, s.history, action.worktree, action.minutes, action.at))
      message = { zh: '已归档工作区专注记录。', ops: 'Archived workspace focus.' }
      break
    }
  }

  s.battle.rngSeed = seed.rngSeed
  ensureStamina(s.player)
  syncCodex(s)
  return { state: s, message }
}

export function stepV2Tick(state: V2State, dtMs: number, auraSpeedBonus: number, now: number): V2State {
  const s = clone(state)
  if (s.player.sleeping) return s
  s.player = advanceFarm(s.player, dtMs, auraSpeedBonus)
  const seed = { rngSeed: s.battle.rngSeed }
  const rng = createSeededRng(seed)
  ;({ player: s.player, roster: s.roster, battle: s.battle } = stepBattleTick(s.player, s.roster, s.battle, dtMs, auraSpeedBonus, rng, now))
  s.battle.rngSeed = seed.rngSeed
  ensureStamina(s.player)
  syncCodex(s)
  return s
}
