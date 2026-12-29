export type Stage = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type ProgressFacts = { level: number; tutorialCleared: boolean; t1Clears: number; dragonCleared: boolean; t3Clears: number; ancientClears: number; t5Clears: number; unlockedStage?: Stage }
const MODULES = [
  ['battle', 'starterParty', 'starterGrid', 'gacha', 'inventory'],
  ['t1', 'fullGrid', 'autoSalvage', 'presets'],
  ['t2', 'forge', 'mainSummons', 'farm'],
  ['t3', 'advancedClasses', 'statusDetails', 'chainControl'],
  ['t4', 'ancientWeapons', 'subSummons', 'capDetails'],
  ['t5', 'awakening', 'gems', 'legendaryAllies'],
  ['t6', 'trials', 'endless']
] as const
const PREVIEWS: ReadonlyArray<{ zh: string; en: string }> = [
  { zh: '达到 5 级或完成教学后开放完整武器盘。', en: 'Reach level 5 or clear the tutorial to unlock the full grid.' },
  { zh: '击败初阶领主后开放工坊和农场。', en: 'Defeat a starter lord to unlock the forge and farm.' },
  { zh: '击败巨龙或达到 25 级后开放进阶副本。', en: 'Defeat the dragon or reach level 25 for advanced raids.' },
  { zh: '击败两座进阶领主或达到 45 级后开放古龙副本。', en: 'Clear two advanced lords or reach level 45 for ancient dragons.' },
  { zh: '击败两座古龙或达到 65 级后开放觉醒。', en: 'Clear two ancient dragons or reach level 65 for awakening.' },
  { zh: '通关高难副本或达到 85 级后开放无尽地牢。', en: 'Clear a high difficulty raid or reach level 85 for the endless dungeon.' }
]
export function getProgression(f: ProgressFacts): { stage: Stage; modules: string[]; next: { zh: string; en: string } | null } {
  const checks = [f.level >= 5 || f.tutorialCleared, f.t1Clears >= 1, f.dragonCleared || f.level >= 25, f.t3Clears >= 2 || f.level >= 45, f.ancientClears >= 2 || f.level >= 65, f.t5Clears >= 1 || f.level >= 85]
  // Higher level gates explicitly grant the preceding stages as well.
  let stage = f.unlockedStage ?? 0
  for (let i = 0; i < checks.length; i++) if (checks[i]) stage = Math.max(stage, i + 1) as Stage
  return { stage, modules: MODULES.slice(0, stage + 1).flatMap(x => [...x]), next: PREVIEWS[stage] ?? null }
}
