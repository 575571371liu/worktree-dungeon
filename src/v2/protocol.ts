import type { ElementType } from '../content/elements'
import type { WeaponInstanceV2 } from '../engine/grid-v2'

export type AllyInstanceV2 = [allyId: string, lv: number, uncap: number, awake: number]
export type SummonInstanceV2 = [summonId: string, star: number]
export type V2FarmPlot = { cropId: string; progressMs: number }
export type V2OfflineReport = { elapsedMs: number; simulations: number; wins: number; clears: number; zh: string; ops: string }
export type V2PlayerState = {
  schemaVersion: 2; rank: number; xp: number; classLevels: Record<string, number>; classXp: Record<string, number>; allyXp?: Record<string, number>; materials: Record<string, number>
  gold: number; stardust: number; medals: { bronze: number; silver: number; gold: number }; focusChests: number
  doubleRateCharge: number; doubleRatePullsLeft: number; pityPickCount: number; potionPool: { green: number; blue: number }
  farm: V2FarmPlot[]; settings: { opsDisguise: boolean; autoSalvageTier: 'off' | 'r' | 'sr'; holdOugi: boolean; faEnabled: boolean; battleSpeed?: 0.25 | 0.5 | 1 | 2 | 3 }
  sleeping: boolean; unlockedStage: number; lastOfflineReport: V2OfflineReport | null; lastSavedAt: number
  stamina?: { current: number; max: number; regenCarryMs?: number }
}
export function getMaxStamina(rank: number): number {
  return 100 + Math.min(100, Math.max(0, Math.floor(rank) - 1) * 2)
}
export type V2Preset = { name: string; classId: string; mainhandUid: string | null; gridUids: (string | null)[]; mainSummonIds: (string | null)[]; subSummonIds: (string | null)[]; allyIds: (string | null)[] }
export type V2RosterState = { schemaVersion: 2; weapons: WeaponInstanceV2[]; presets: V2Preset[]; activePresetIndex: number; allies: AllyInstanceV2[]; summons: SummonInstanceV2[]; legendaryProgress: Record<string, number> }
export type V2ElemShield = { element: ElementType; reduce: number; turns: number }
export type V2UnitRuntime = { id: string; element: ElementType; hp: number; maxHp: number; attack: number; charge: number; chargeMax: number; skillCds: number[]; guard: boolean; taunt: number; endure: number; evade: number; shield: number; elemShield?: V2ElemShield | null; invincible?: number; debuffs: string[] }
export type V2SubBossRuntime = {
  id: string
  name: string
  opsName: string
  element: ElementType
  hp: number
  maxHp: number
  attack: number
  charge: number
  chargeMax: number
  role: 'shield' | 'heal' | 'atk'
}
export type V2LootSummary = {
  at: number
  raidId: string
  gold: number
  xp: number
  materialId: string
  materialAmount: number
  weaponId?: string
  weaponSalvaged?: boolean
  summonId?: string
  summonConverted?: boolean
  firstClearChest?: boolean
  stardust?: number
  endlessChest?: boolean
  materialChance?: number
  staminaSpent?: number
  staminaMode?: 'boosted' | 'low'
}
export type V2BossRuntime = { hp: number; maxHp: number; attack: number; element: ElementType; charge: number; chargeMax: number; defenseDown: number; attackDown: number; buffs: string[]; vulnerable: number; noPotion: number; hitShield?: number }
export type V2OmenRuntime = { id: string; kind: 'charge' | 'hp'; cancelRule: V2CancelRule; damage: number; hits: number; aoe?: boolean; progress: number }
export type V2CancelRule = { kind: 'hits' | 'burstChain' | 'damage' | 'dispel'; target: number }
export type V2BattleLogEntry = { at: number; zh: string; ops: string; tone?: 'info' | 'good' | 'warn' | 'bad' }
export type V2FaCursor = { phase: 'skills' | 'summons' | 'attack'; unitIndex: number; skillIndex: number }
export type V2UnitFxTag = { index: number; tagZh: string; tagOps: string; tone: 'heal' | 'buff' | 'debuff' | 'cleanse' }
export type V2BossHitCue = { aoe: boolean; targets: number[]; omenZh?: string; omenOps?: string }
export type V2BattleActionCue = {
  at: number
  kind: 'skill' | 'summon' | 'attack' | 'potion'
  unitIndex?: number
  skillIndex?: number
  burstUnits?: number[]
  chainDamage?: number
  burstBonusZh?: string
  burstBonusOps?: string
  affectedUnits?: V2UnitFxTag[]
  bossHit?: V2BossHitCue
  zh: string
  ops: string
}
export type V2BattleState = { schemaVersion: 2; activeRaidId: string | null; tribulationLayer: number; tribulationBestLayer: number; raidClears: Record<string, number>; rngSeed: number; turn: number; turnTimerMs: number; respawnMs: number; faEnabled: boolean; holdOugi: boolean; guardAllQueued: boolean; potionsLeft: { green: number; blue: number }; boss: V2BossRuntime | null; subParts?: V2SubBossRuntime[]; targetIndex?: number; units: V2UnitRuntime[]; summonCds: number[]; pendingOmen: V2OmenRuntime | null; triggeredHpMarks: number[]; result: 'won' | 'lost' | null; logs?: V2BattleLogEntry[]; faCursor?: V2FaCursor; lastAction?: V2BattleActionCue | null; lastVictoryLoot?: V2LootSummary | null }
export type V2HistoryState = { schemaVersion: 2; records: { worktree: string; minutes: number; at: number }[]; codex: { weapons: string[]; allies: string[]; summons: string[]; bosses: string[] } }
export type V2Action =
  | { type: 'raid.start'; raidId: string } | { type: 'raid.stop' }
  | { type: 'tribulation.setLayer'; layer: number }
  | { type: 'battle.skill'; unitIndex: number; skillIndex: number }
  | { type: 'battle.summon'; slotIndex: number } | { type: 'battle.potion'; kind: 'green' | 'blue'; targetIndex?: number }
  | { type: 'battle.guard'; unitIndex: number } | { type: 'battle.guardAll' } | { type: 'battle.turn' }
  | { type: 'battle.target'; targetIndex: number }
  | { type: 'battle.fa'; enabled: boolean } | { type: 'battle.hold'; enabled: boolean }
  | { type: 'preset.select'; index: number } | { type: 'preset.set'; index: number; preset: V2Preset }
  | { type: 'forge.star'; uid: string; material: string } | { type: 'forge.skill'; uid: string }
  | { type: 'forge.awake'; uid: string; path: 'attack' | 'defense' | 'multi' }
  | { type: 'forge.gem'; uid: string; slot: 2 | 3; gem: string }
  | { type: 'forge.salvage'; uid: string }
  | { type: 'forge.salvageAll'; maxRarity: 'r' | 'sr' }
  | { type: 'forge.craft'; weaponId: string }
  | { type: 'forge.auto'; mode: 'dps' | 'crit' | 'tank' | 'ougi' }
  | { type: 'legendary.advance'; allyId: string }
  | { type: 'ally.uncap'; allyId: string }
  | { type: 'ally.awake'; allyId: string }
  | { type: 'summon.star'; summonId: string }
  | { type: 'gacha.pull'; count: 1 | 10 } | { type: 'gacha.pick'; id: string } | { type: 'shop.buy'; id: string }
  | { type: 'farm.plant'; index: number; cropId: string } | { type: 'settings.set'; settings: Partial<V2PlayerState['settings']> }
  | { type: 'sleep.set'; sleeping: boolean }
  | { type: 'stamina.drink'; count?: number }
  | { type: 'work.focus'; minutes: number } | { type: 'work.complete'; outcome: string; durationMs: number }
  | { type: 'work.archive'; worktree: string; minutes: number; at: number }
export type V2State = { player: V2PlayerState; roster: V2RosterState; battle: V2BattleState; history: V2HistoryState }
export type V2Message = { zh: string; ops: string }
