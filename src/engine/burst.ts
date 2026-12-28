import type { CombatClass, CombatState, DiscipleRuntime, KinMember, KinPath } from '../protocol'

export const BURST_MAX = 100
export const BURST_HIT_GAIN = 10
export const CHAIN_WINDOW_MS = 2000
export const CHAIN_WAIT_MS = 3000
export const DISCIPLE_ATTACK_INTERVAL_MS = 2600
export const DISCIPLE_DAMAGE_FRAC = 0.35
export const CHAIN_BONUS_2 = 0.25
export const CHAIN_BONUS_3 = 0.5
export const CHAIN_BONUS_4 = 1

export type BurstEffect = {
  damage: number
  shield: number
  heal: number
  breakShield: boolean
  labelZh: string
  labelOps: string
}

export function getChainBonus(chainCount: number): number {
  if (chainCount < 2) return 0
  if (chainCount === 2) return CHAIN_BONUS_2
  if (chainCount === 3) return CHAIN_BONUS_3
  return CHAIN_BONUS_4
}

export function applyBurstHit(gauge: number): number {
  const safe = Math.max(0, Math.min(BURST_MAX, Number.isFinite(gauge) ? gauge : 0))
  return Math.min(BURST_MAX, safe + BURST_HIT_GAIN)
}

export type PlayerBurstOptions = {
  burstDmgBonus?: number
  shieldBreakAndBonus?: boolean
}

export function computePlayerBurstEffect(
  combatClass: CombatClass,
  maxHit: number,
  maxHp: number,
  nurture?: PlayerBurstOptions
): BurstEffect {
  const hit = Math.max(1, Math.floor(maxHit))
  const hp = Math.max(1, Math.floor(maxHp))
  const dmgMul = 1 + Math.max(0, nurture?.burstDmgBonus ?? 0)
  const extraShield = nurture?.shieldBreakAndBonus ? Math.max(1, Math.floor(hp * 0.1)) : 0
  const extraBreak = Boolean(nurture?.shieldBreakAndBonus)
  if (combatClass === 'ranged') {
    return {
      damage: Math.max(1, Math.floor(hit * 1.9 * dmgMul)),
      shield: extraShield,
      heal: 0,
      breakShield: true,
      labelZh: '主武器必杀·破盾穿云',
      labelOps: 'main_flush:ranged_break'
    }
  }
  if (combatClass === 'magic') {
    return {
      damage: Math.max(1, Math.floor(hit * 1.8 * dmgMul)),
      shield: Math.max(1, Math.floor(hp * 0.12)) + extraShield,
      heal: 0,
      breakShield: extraBreak,
      labelZh: '主武器必杀·星界法印',
      labelOps: 'main_flush:magic_shield'
    }
  }
  return {
    damage: Math.max(1, Math.floor(hit * 2.2 * dmgMul)),
    shield: extraShield,
    heal: 0,
    breakShield: extraBreak,
    labelZh: '主武器必杀·裂空斩击',
    labelOps: 'main_flush:melee'
  }
}

export function computeDiscipleBurstEffect(
  path: KinPath,
  maxHit: number,
  maxHp: number
): BurstEffect {
  const hit = Math.max(1, Math.floor(maxHit))
  const hp = Math.max(1, Math.floor(maxHp))
  switch (path) {
    case 'shield':
      return {
        damage: 0,
        shield: Math.max(1, Math.floor(hp * 0.25)),
        heal: 0,
        breakShield: false,
        labelZh: '队友必杀·守护护盾',
        labelOps: 'pod_flush:shield'
      }
    case 'heal':
      return {
        damage: 0,
        shield: 0,
        heal: Math.max(1, Math.floor(hp * 0.18)),
        breakShield: false,
        labelZh: '队友必杀·治疗祷言',
        labelOps: 'pod_flush:heal'
      }
    case 'break':
      return {
        damage: 0,
        shield: 0,
        heal: 0,
        breakShield: true,
        labelZh: '队友必杀·破盾打击',
        labelOps: 'pod_flush:break'
      }
    default:
      return {
        damage: Math.max(1, Math.floor(hit * 1.8)),
        shield: 0,
        heal: 0,
        breakShield: false,
        labelZh: '队友必杀·强力攻击',
        labelOps: 'pod_flush:atk'
      }
  }
}

export function createDiscipleRuntimes(disciples: KinMember[]): DiscipleRuntime[] {
  return disciples.slice(0, 3).map((member) => ({
    id: member.id,
    path: member.path,
    attackMs: 0,
    burst: 0,
    waitMs: 0
  }))
}

export function resetBurstRuntimeForCombat(
  combat: CombatState,
  disciples: KinMember[]
): void {
  combat.combatClockMs = 0
  combat.playerBurst = 0
  combat.playerBurstWaitMs = 0
  combat.disciples = createDiscipleRuntimes(disciples)
  combat.chainCount = 0
  combat.chainExpireMs = 0
  combat.chainDamageSum = 0
  combat.guardianCharge = 0
  combat.guardianSummons = 0
  combat.shieldHp = 0
}

export function refreshChainWindow(combat: CombatState): void {
  if (combat.chainCount > 0 && combat.combatClockMs > combat.chainExpireMs) {
    combat.chainCount = 0
    combat.chainDamageSum = 0
  }
}

export type ChainReleaseResult = {
  chainCount: number
  bonusRate: number
  bonusDamage: number
  brokeShield: boolean
}

export function registerBurstRelease(
  combat: CombatState,
  baseDamage: number
): ChainReleaseResult {
  refreshChainWindow(combat)
  combat.chainCount += 1
  combat.chainExpireMs = combat.combatClockMs + CHAIN_WINDOW_MS
  combat.chainDamageSum += Math.max(0, Math.floor(baseDamage))
  if (combat.chainCount < 2) {
    return { chainCount: combat.chainCount, bonusRate: 0, bonusDamage: 0, brokeShield: false }
  }
  const bonusRate = getChainBonus(combat.chainCount)
  const bonusDamage = Math.max(0, Math.floor(combat.chainDamageSum * bonusRate))
  return {
    chainCount: combat.chainCount,
    bonusRate,
    bonusDamage,
    brokeShield: true
  }
}

export function isBurstFull(gauge: number): boolean {
  return gauge >= BURST_MAX
}
