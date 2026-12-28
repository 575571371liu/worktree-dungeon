import { ELEMENT_META } from '../content/combat'
import { getItemDef, getItemDisplayName } from '../content/items'
import {
  clampNurtureStage,
  getNurtureEffects,
  getNurtureStageDef,
  MAX_NURTURE_STAGE,
  NURTURE_ELEMENT_UNLOCK_STAGE,
  NURTURE_ELEMENTS,
  type NurtureEffects
} from '../content/nurture'
import type { ArmoryItem, ArmoryState, ElementType, PlayerState } from '../protocol'
import { findArmoryItem, getActivePreset, getArmoryItemName, type ArmoryOpResult } from './armory'
import { removeItem } from './skill-loop'

export function getCoreWeaponItem(armory?: ArmoryState): ArmoryItem | null {
  if (!armory) return null
  const preset = getActivePreset(armory)
  return findArmoryItem(armory, preset.coreWeaponUid)
}

export function getCoreNurtureEffects(armory?: ArmoryState): NurtureEffects {
  const core = getCoreWeaponItem(armory)
  return getNurtureEffects(core?.nurtureStage ?? 0)
}

export function getEffectiveCoreElement(
  coreItem: ArmoryItem | null,
  baseElement: ElementType | null
): ElementType | null {
  if (!coreItem) return baseElement
  const stage = clampNurtureStage(coreItem.nurtureStage)
  if (stage >= NURTURE_ELEMENT_UNLOCK_STAGE && coreItem.nurtureElement) {
    return coreItem.nurtureElement
  }
  return baseElement
}

export function advanceNurture(
  armory: ArmoryState,
  player: PlayerState,
  uid: string
): ArmoryOpResult {
  const item = findArmoryItem(armory, uid)
  if (!item) {
    return { ok: false, zhMessage: '武器不存在', opsMessage: 'item not found', logs: [] }
  }
  const def = getItemDef(item.defId)
  if (!def || def.slot !== 'weapon') {
    return {
      ok: false,
      zhMessage: '仅主武器可进行五阶精炼',
      opsMessage: 'only weapon items support major_upgrade',
      logs: []
    }
  }
  const current = clampNurtureStage(item.nurtureStage)
  if (current >= MAX_NURTURE_STAGE) {
    return {
      ok: false,
      zhMessage: '该武器已精炼至五阶圆满',
      opsMessage: 'item already at max major_upgrade tier 5',
      logs: []
    }
  }
  const nextDef = getNurtureStageDef(current + 1)
  if (!nextDef) {
    return { ok: false, zhMessage: '精炼配置不存在', opsMessage: 'upgrade tier missing', logs: [] }
  }

  // daoHeart is a threshold check only — never deducted (anti-anxiety rule).
  if ((player.daoHeart ?? 0) < nextDef.reqDaoHeart) {
    return {
      ok: false,
      zhMessage: `战意不足（需 ${nextDef.reqDaoHeart}，当前 ${player.daoHeart ?? 0}，仅作门槛不扣除）`,
      opsMessage: `commit_score too low (need ${nextDef.reqDaoHeart}, have ${player.daoHeart ?? 0}, threshold only)`,
      logs: []
    }
  }

  for (const [matId, need] of Object.entries(nextDef.items)) {
    const have = player.inventory[matId] ?? 0
    if (have < need) {
      return {
        ok: false,
        zhMessage: `素材不足：${getItemDisplayName(matId, false)} ${have}/${need}`,
        opsMessage: `missing ${getItemDisplayName(matId, true)} ${have}/${need}`,
        logs: []
      }
    }
  }

  for (const [matId, need] of Object.entries(nextDef.items)) {
    removeItem(player.inventory, matId, need)
  }
  item.nurtureStage = nextDef.stage

  const nameZh = getArmoryItemName(item, false)
  const nameOps = getArmoryItemName(item, true)
  const zh = `精炼推进：${nameZh} → ${nextDef.nameZh}（${nextDef.descZh}）`
  const ops = `major_upgrade ok: ${nameOps} -> ${nextDef.nameOps} (${nextDef.descOps})`
  return {
    ok: true,
    zhMessage: zh,
    opsMessage: ops,
    logs: [{ text: zh, opsText: ops }]
  }
}

export function setNurtureElement(
  armory: ArmoryState,
  uid: string,
  element: ElementType | null
): ArmoryOpResult {
  const item = findArmoryItem(armory, uid)
  if (!item) {
    return { ok: false, zhMessage: '武器不存在', opsMessage: 'item not found', logs: [] }
  }
  const stage = clampNurtureStage(item.nurtureStage)
  if (stage < NURTURE_ELEMENT_UNLOCK_STAGE) {
    return {
      ok: false,
      zhMessage: `需精炼至 ${NURTURE_ELEMENT_UNLOCK_STAGE} 阶解锁元素切换`,
      opsMessage: `requires major_upgrade tier ${NURTURE_ELEMENT_UNLOCK_STAGE} to switch element`,
      logs: []
    }
  }
  if (element !== null && !NURTURE_ELEMENTS.includes(element)) {
    return { ok: false, zhMessage: '无效元素属性', opsMessage: 'invalid element', logs: [] }
  }

  item.nurtureElement = element
  const nameZh = getArmoryItemName(item, false)
  const nameOps = getArmoryItemName(item, true)
  const elemZh = element ? ELEMENT_META[element].zh : '默认'
  const elemOps = element ? ELEMENT_META[element].ops : 'default'
  const zh = `已切换 ${nameZh} 元素：${elemZh}`
  const ops = `switched ${nameOps} element: ${elemOps}`
  return {
    ok: true,
    zhMessage: zh,
    opsMessage: ops,
    logs: [{ text: zh, opsText: ops }]
  }
}
