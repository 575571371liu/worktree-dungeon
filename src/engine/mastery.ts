import { CROP_BY_ID } from '../content/crops'
import { ALL_RECIPES } from '../content/skills'
import type { PlayerState, SkillId } from '../protocol'
import { levelFromXp, MAX_LEVEL, xpForLevel } from './xp'

export type SpendPoolResult = {
  ok: boolean
  spent: number
  newLevel: number
  zhMessage: string
  opsMessage: string
}

function reject(zh: string, ops: string): SpendPoolResult {
  return { ok: false, spent: 0, newLevel: 0, zhMessage: zh, opsMessage: ops }
}

function isValidTarget(skill: SkillId, targetId: string): boolean {
  if (skill === 'farming') return Object.prototype.hasOwnProperty.call(CROP_BY_ID, targetId)
  return ALL_RECIPES[targetId]?.skill === skill
}

export function spendMasteryPoolXp(
  player: PlayerState,
  skill: SkillId,
  targetId: string,
  options: { levels?: number; xp?: number } = {}
): SpendPoolResult {
  if (!Object.prototype.hasOwnProperty.call(player.skills, skill)) {
    return reject('技能不存在', 'skill not found')
  }
  if (!isValidTarget(skill, targetId)) {
    return reject('目标不属于该技能', 'target does not belong to skill')
  }

  const skillState = player.skills[skill]
  const poolXp = Number.isFinite(skillState.poolXp) ? Math.max(0, skillState.poolXp) : 0
  const currentXp = Number.isFinite(player.mastery[targetId]) ? Math.max(0, player.mastery[targetId]) : 0
  const currentLevel = levelFromXp(currentXp)
  if (currentLevel >= MAX_LEVEL) {
    return reject('专精已达 Lv99 上限', 'cache_hit already at max lv99')
  }

  const capXp = xpForLevel(MAX_LEVEL)
  const remainingToCap = Math.max(0, capXp - currentXp)
  let spend = 0

  if (options.xp !== undefined) {
    if (!Number.isFinite(options.xp) || options.xp <= 0) {
      return reject('分配 XP 必须大于 0', 'alloc xp must be positive')
    }
    spend = Math.min(Math.floor(options.xp), remainingToCap)
  } else {
    const levels = options.levels ?? 1
    if (!Number.isFinite(levels) || !Number.isInteger(levels) || levels < 1) {
      return reject('分配等级必须为正整数', 'alloc levels must be a positive integer')
    }
    const targetLevel = Math.min(MAX_LEVEL, currentLevel + levels)
    spend = Math.max(0, xpForLevel(targetLevel) - currentXp)
  }

  if (spend <= 0) {
    return reject('专精已达 Lv99 上限', 'cache_hit already at max lv99')
  }
  if (poolXp < spend) {
    return reject('专精池余额不足', 'cache_pool insufficient')
  }

  player.skills[skill].poolXp = poolXp - spend
  player.mastery[targetId] = currentXp + spend
  const newLevel = levelFromXp(player.mastery[targetId])
  const zhMessage =
    newLevel > currentLevel
      ? `注入成功：专精 Lv${currentLevel}→Lv${newLevel}，专精池 -${spend}`
      : `注入成功：专精 Lv${newLevel} +${spend} XP，专精池 -${spend}`
  const opsMessage =
    newLevel > currentLevel
      ? `alloc ok: cache_hit lv${currentLevel}->lv${newLevel}, cache_pool -${spend}`
      : `alloc ok: cache_hit lv${newLevel} +${spend} xp, cache_pool -${spend}`
  return { ok: true, spent: spend, newLevel, zhMessage, opsMessage }
}
