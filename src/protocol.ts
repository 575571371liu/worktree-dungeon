export type SkillId = 'mining' | 'smithing' | 'alchemy' | 'farming' | 'woodcutting' | 'fishing'
export type ActiveSkillId = 'mining' | 'smithing' | 'alchemy' | 'woodcutting' | 'fishing'
export type CombatSkillId = 'attack' | 'strength' | 'defense' | 'hitpoints'
export type CombatStyle = 'attack' | 'strength' | 'defense'
export type EquipSlot = 'weapon' | 'armor' | 'shield' | 'accessory' | 'helmet' | 'boots'
export type UiMode = 'work' | 'leisure'
export type AutoSalvageTier = 'off' | 'common' | 'spirit'
export type AutoGridStrategy = 'dps' | 'tank' | 'speed'
export type ChestKind = 'focus' | 'dungeon'
export type QualityTier = 'common' | 'spirit' | 'treasure' | 'immortal'
export type ChestTier = 'blue' | 'purple' | 'gold'
export type ElementType = 'metal' | 'wood' | 'water' | 'fire' | 'earth'
export type CombatClass = 'melee' | 'ranged' | 'magic'
export type AscensionPath = 'sword' | 'alchemy' | 'craft' | 'array'
export type GuardianId = 'flame_qilin' | 'xuanwu_tortoise' | 'azure_phoenix' | 'abyss_dragon'
export type KinPath = 'atk' | 'shield' | 'heal' | 'break'
export type KinRole =
  | 'idle'
  | 'station_farm'
  | 'station_smithing'
  | 'station_alchemy'
  | 'assist'
  | 'disciple'

export type ActiveAction =
  | { kind: 'idle' }
  | {
      kind: 'skill'
      skill: ActiveSkillId
      recipeId: string
      progressMs: number
      auxItemId?: string | null
    }
  | { kind: 'combat'; areaId: string; isDungeon: boolean }

export type RockState = {
  hp: number
  maxHp: number
  respawnMs: number
}

export type FarmPlot = {
  cropId: string | null
  progress: number
  target: number
  ready: boolean
  lastCropId: string | null
}

export type PendingChest = {
  id: string
  kind: ChestKind
  createdAt: number
  source?: string
}

export type OfflineReport = {
  elapsedMs: number
  cappedMs: number
  skillId: ActiveSkillId | null
  recipeId: string | null
  runs: number
  xpGained: number
  masteryXpGained: number
  itemsGained: Record<string, number>
  itemsConsumed: Record<string, number>
  farmProgressGained: number
  farmReadyCount: number
  combatAreaId?: string | null
  combatKills?: number
  dungeonClears?: number
  combatXpGained?: number
  stonesGained?: number
  gearFound?: number
  gearAutoSalvaged?: number
  combatStoppedReason?: 'low_power' | 'out_of_food' | null
  at: number
}

export type WorktreeRecord = {
  workspaceListId: string
  name: string
  branch: string | null
  path: string
  focusMinutes: number
  chestsEarned: number
  crystalsEarned: number
  archivedAt: number
}

export type PlayerSettings = {
  opsDisguise: boolean
  autoEatThreshold: number // default 0.40 (40% max HP)
  autoEatTarget: number // default 0.60 (60% max HP)
  uiMode: UiMode // M1 always renders 'work', reserved for M2 'leisure'
  waitForChain: boolean // M3: hold full burst up to 3s to form a 2s chain
  autoSalvageTier: AutoSalvageTier // 'off' | 'common' | 'spirit'
}

export type ActivePotion = {
  itemId: string
  charges: number
}

export type CodexState = {
  gear: string[]
  crops: string[]
  monsters: string[]
}

export type PlayerState = {
  schemaVersion: number
  sleeping: boolean
  settings: PlayerSettings
  skills: Record<SkillId, { xp: number; poolXp: number }>
  combatSkills: Record<CombatSkillId, { xp: number }>
  mastery: Record<string, number> // recipeId / cropId -> mastery XP
  inventory: Record<string, number>
  equipment: Record<EquipSlot, string | null>
  foodSlot: string | null
  activePotion: ActivePotion | null
  spiritStones: number
  sourceCrystals: number
  farm: FarmPlot[]
  farmGolemUnlocked: boolean
  farmGolemEnabled: boolean
  rocks: Record<string, RockState>
  action: ActiveAction
  focusBar: number // 0..100 from agent.tool.after
  lastToolAt: number
  totalWorkChests: number
  dungeonClears: number
  tribulationBestLayer: number
  tribulationLayer: number
  ascensionCount: number
  ascensionPath: AscensionPath | null
  daoHeart: number // commit_score: successful long Agent completions
  spiritPower: number // uptime_score: accumulated working minutes
  codex: CodexState
  techniques: string[]
  lastOfflineReport: OfflineReport | null
  lastSavedAt: number
}

export type EnemyRuntime = {
  monsterId: string
  name: string
  opsName: string
  hp: number
  maxHp: number
  attackMs: number
  attackIntervalMs: number
  maxHit: number
  accuracy: number
  evasion: number
  dr: number
  step: number // for Boss 3-step rhythm: 0=normal, 1=shield, 2=heavy
  shieldBonusDr: number
}

export type CombatState = {
  schemaVersion: number
  areaId: string | null
  isDungeon: boolean
  waveIndex: number
  totalWaves: number
  style: CombatStyle
  playerAttackMs: number
  respawnMs: number
  waveElapsedMs: number
  enemy: EnemyRuntime | null
  currentHp: number
  pendingChests: PendingChest[]
  rngSeed: number
  defeatCount: number
  timeoutCount: number
  // M3: burst / chain / guardian / shield / tribulation runtime
  combatClockMs: number
  playerBurst: number
  playerBurstWaitMs: number
  disciples: DiscipleRuntime[]
  chainCount: number
  chainExpireMs: number
  chainDamageSum: number
  guardianCharge: number
  guardianSummons: number
  shieldHp: number
  playerChillMs: number
  bossBurnMs: number
  bossBurnDps: number
  tribulationLayer: number
  tribulationAffixes: string[]
}

export type DiscipleRuntime = {
  id: string
  path: KinPath
  attackMs: number
  burst: number
  waitMs: number
}

export type HistoryState = {
  schemaVersion: number
  records: WorktreeRecord[]
}

export type ArmoryItem = {
  uid: string
  defId: string
  quality: QualityTier
  star: number // 0..4
  skillLv: number // 1..15
  skillXp: number
  variantId: string | null
  nurtureStage?: number // 0..5, default 0
  nurtureElement?: ElementType | null // unlocked at nurtureStage >= 2
}

export type KinMember = {
  id: string
  name: string
  opsName: string
  focusMinutes: number
  chestsEarned: number
  path: KinPath
  role: KinRole
  auraStrength: number
}

export type GuardianState = {
  unlocked: boolean
  tier: number // 1..4
}

export type GuardiansState = Record<GuardianId, GuardianState>

export type LoadoutPreset = {
  name: string
  coreWeaponUid: string | null
  gridUids: (string | null)[] // length 9
  guardianId: string | null // M3 main guardian
  assistKinId: string | null // M3 assist kin
  discipleIds: string[] // M3 up to 3 disciple kin
}

export type ArmoryState = {
  schemaVersion: number
  items: ArmoryItem[]
  presets: LoadoutPreset[]
  activePresetIndex: 0 | 1 | 2
  goldPityCount: number // M3 chest pity counter
  guardians: GuardiansState
  kin: KinMember[]
}

export type CombatLogEntry = {
  id: number
  at: number
  text: string
  opsText: string
  kind: 'hit' | 'miss' | 'eat' | 'loot' | 'boss' | 'system'
}

export type ActiveWorktreeSummary = {
  id: string
  name: string
  branch: string | null
  working: boolean
  workingPanes: number
}

export type AuraSnapshot = {
  activeWorktrees: number
  speedBonus: number // 0, 0.25, 0.35, 0.40
  rainTimerMs: number
  focusBar: number
}

export type GridSummary = {
  normalAtkMul: number
  magnaAtkMul: number
  exAtkMul: number
  elementMul: number
  totalAtkMul: number
  gridDr: number
  gridHaste: number
  critChance: number
  regenPerSec: number
  shieldBreak: number
  doubleStrikeChance: number
  lootBonus: number
}

export type ComputedStats = {
  combatLevel: number
  realmTitle: string
  realmOps: string
  maxHp: number
  attackLevel: number
  strengthLevel: number
  defenseLevel: number
  hitpointsLevel: number
  attackIntervalMs: number
  accuracyRating: number
  evasionRating: number
  maxHit: number
  dr: number
  speedMul: number
  preserveBonus: number
  doubleBonus: number
  miningSpeedMul: number
  smithingSpeedMul: number
  alchemySpeedMul: number
  woodcuttingSpeedMul: number
  fishingSpeedMul: number
  farmGrowthMul: number
  farmYieldBonus: number
  miningExtraOre: number
  rockBonusHp: number
  gemChanceBonus: number
  combatAtkMul: number
  maxHpBonus: number
  drBonus: number
  daoHeartBonus: number
  spiritPowerBonus: number
  techniqueSlots: number
  codexTitles: { zh: string; ops: string }[]
  gridSummary: GridSummary
  playerElement: ElementType | null
  playerCombatClass: CombatClass
  elementMul: number
  stationCap: number
  nurtureBurstBonus: number
  nurtureAtkBonus: number
  nurtureGlobalBonus: number
  nurtureShieldBonus: boolean
  immortalBoneBonus: number
  ascensionPath: AscensionPath | null
  ascensionCount: number
}

export type TelemetryWorktreeEntry = {
  name: string
  branch: string | null
  focusMinutes: number
  chestsEarned: number
  active: boolean
}

export type TelemetrySnapshot = {
  totalFocusMinutes: number
  activeFocusMinutes: number
  archivedFocusMinutes: number
  totalWorkChests: number
  dungeonClears: number
  tribulationBestLayer: number
  ascensionCount: number
  ascensionPath: AscensionPath | null
  immortalBoneBonus: number
  daoHeart: number
  spiritPower: number
  topWorktrees: TelemetryWorktreeEntry[]
}

export type FarmAdjacency = {
  index: number
  cropId: string | null
  neighborIndices: number[]
  harmoniousNeighbors: number
  conflictingNeighbors: number
  yieldBonus: number
  yieldMultiplier: number
  growthSpeedMul: number
  growthMultiplier: number
  growthSpeedMultiplier: number
}

export type StateSnapshot = {
  player: PlayerState
  combat: CombatState
  history: HistoryState
  armory: ArmoryState
  armoryItemTotal: number
  armoryKinTotal: number
  aura: AuraSnapshot
  stats: ComputedStats
  farmAdjacency: FarmAdjacency[]
  activeWorktrees: ActiveWorktreeSummary[]
  combatLog: CombatLogEntry[]
  telemetry?: TelemetrySnapshot
  serverTime: number
}

export type GameAction =
  | {
      type: 'action.startSkill'
      skill: ActiveSkillId
      recipeId: string
      auxItemId?: string | null
    }
  | { type: 'action.stop' }
  | { type: 'action.startCombat'; areaId: string; isDungeon: boolean }
  | { type: 'combat.setStyle'; style: CombatStyle }
  | { type: 'combat.eatManual' }
  | { type: 'combat.setFood'; itemId: string | null }
  | { type: 'combat.usePotion'; itemId: string }
  | { type: 'combat.clearPotion' }
  | { type: 'equip.wear'; itemId: string }
  | { type: 'equip.remove'; slot: EquipSlot }
  | { type: 'item.salvage'; itemId: string; qty?: number }
  | { type: 'shop.sellItem'; itemId: string; qty: number }
  | { type: 'shop.buySeed'; cropId: string; qty: number }
  | { type: 'farm.plant'; plotIndex: number; cropId: string }
  | { type: 'farm.harvestAll' }
  | { type: 'farm.replantAll' }
  | { type: 'farm.unlockGolem' }
  | { type: 'farm.toggleGolem' }
  | { type: 'mastery.spendPool'; skill: SkillId; targetId: string; levels?: number; xp?: number }
  | { type: 'technique.equip'; techniqueId?: string; id?: string; technique?: string; techId?: string }
  | { type: 'technique.unequip'; techniqueId?: string; id?: string; technique?: string; techId?: string }
  | { type: 'chest.open'; chestId?: string }
  | { type: 'guardian.setMain'; guardianId: GuardianId | null }
  | { type: 'guardian.unlock'; guardianId: GuardianId }
  | { type: 'guardian.upgrade'; guardianId: GuardianId }
  | { type: 'kin.recruit' }
  | { type: 'kin.setRole'; kinId: string; role: KinRole }
  | { type: 'tribulation.setLayer'; layer: number }
  | { type: 'armory.setCore'; uid: string | null }
  | { type: 'armory.setGridSlot'; slotIndex: number; uid: string | null }
  | { type: 'armory.switchPreset'; index: 0 | 1 | 2 }
  | { type: 'armory.temper'; targetUid: string; fodderUid?: string; useMaterials?: boolean }
  | { type: 'armory.upgradeSkill'; targetUid: string; useRuneStones?: boolean; fodderUid?: string }
  | { type: 'armory.upgradeQuality'; uid: string }
  | { type: 'armory.reforgeVariant'; uid: string; auxItemId: string | null }
  | { type: 'armory.salvage'; uid: string }
  | { type: 'armory.wear'; uid: string }
  | { type: 'armory.equipBest' }
  | { type: 'armory.equipSlot'; slot: EquipSlot; uid: string | null }
  | { type: 'armory.autoBuildGrid'; strategy: AutoGridStrategy }
  | { type: 'nurture.advance'; uid: string }
  | { type: 'nurture.setElement'; uid: string; element: ElementType | null }
  | { type: 'ascension.ascend'; path: AscensionPath }
  | { type: 'settings.update'; patch: Partial<PlayerSettings> }
  | { type: 'sleep.set'; sleeping: boolean }
  | { type: 'offline.dismiss' }

export type ExportPayload = {
  exportedAt: number
  version: string
  schemaVersion: number
  player: PlayerState
  combat: CombatState
  history: HistoryState
  armory: ArmoryState
}
