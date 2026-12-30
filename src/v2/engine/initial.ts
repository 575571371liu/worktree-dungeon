import type { V2Preset, V2State } from '../protocol'

export function createV2State(now: number, seed: number): V2State {
  const preset = (index: number): V2Preset => ({
    name: `Preset ${index + 1}`,
    classId: 'novice',
    mainhandUid: 'starter_1',
    gridUids: Array(9).fill(null),
    mainSummonIds: Array(2).fill(null),
    subSummonIds: Array(4).fill(null),
    allyIds: ['aria', 'borin', 'celia']
  })
  return {
    player: {
      schemaVersion: 2,
      rank: 1,
      xp: 0,
      classLevels: { novice: 1 },
      classXp: {},
      materials: { stamina_tonic: 2 },
      gold: 0,
      stardust: 0,
      medals: { bronze: 0, silver: 0, gold: 0 },
      focusChests: 0,
      doubleRateCharge: 0,
      doubleRatePullsLeft: 0,
      pityPickCount: 0,
      potionPool: { green: 2, blue: 1 },
      farm: Array.from({ length: 4 }, (_, i) => ({
        cropId: i === 3 ? 'blue_herb' : 'green_herb',
        progressMs: 0
      })),
      settings: {
        opsDisguise: false,
        autoSalvageTier: 'off',
        holdOugi: false,
        faEnabled: true,
        battleSpeed: 1
      },
      sleeping: false,
      unlockedStage: 0,
      lastOfflineReport: null,
      lastSavedAt: now,
      stamina: { current: 100, max: 100, regenCarryMs: 0 }
    },
    roster: {
      schemaVersion: 2,
      weapons: [
        ['starter_1', 'starter_sword', 0, 1, null, 0, null, null],
        ['starter_2', 'starter_staff', 0, 1, null, 0, null, null],
        ['starter_3', 'starter_bow', 0, 1, null, 0, null, null]
      ],
      presets: Array.from({ length: 6 }, (_, i) => preset(i)),
      activePresetIndex: 0,
      allies: [
        ['aria', 1, 0, 0],
        ['borin', 1, 0, 0],
        ['celia', 1, 0, 0]
      ],
      summons: [],
      legendaryProgress: {}
    },
    battle: {
      schemaVersion: 2,
      activeRaidId: null,
      tribulationLayer: 0,
      tribulationBestLayer: 0,
      raidClears: {},
      rngSeed: seed >>> 0,
      turn: 0,
      turnTimerMs: 0,
      respawnMs: 0,
      faEnabled: true,
      holdOugi: false,
      guardAllQueued: false,
      potionsLeft: { green: 0, blue: 0 },
      boss: null,
      units: [],
      summonCds: Array(6).fill(0),
      pendingOmen: null,
      triggeredHpMarks: [],
      result: null,
      logs: []
    },
    history: {
      schemaVersion: 2,
      records: [],
      codex: {
        weapons: ['starter_sword', 'starter_staff', 'starter_bow'],
        allies: ['aria', 'borin', 'celia'],
        summons: [],
        bosses: []
      }
    }
  }
}
