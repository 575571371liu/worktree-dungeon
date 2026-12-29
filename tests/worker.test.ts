import { assert, describe, mockHost, mountWorker, test } from 'orca/testing'
import * as main from '../src/worker/main'
import {
  addGearToArmory,
  ARMORY_CAPACITY,
  createInitialArmoryState,
  equipBestGear
} from '../src/engine/armory'
import {
  createArchiveKin,
  recruitKin,
  setKinRole
} from '../src/engine/kin'
import {
  KEY_ARMORY,
  KEY_COMBAT,
  KEY_HISTORY,
  KEY_PLAYER,
  loadAllShards,
  MAX_CORRUPT_BACKUPS,
  PersistenceManager
} from '../src/worker/persistence'
import { WorkspaceKeyResolver } from '../src/worker/workspace-resolver'
import { DEFAULT_RNG_SEED } from '../src/engine/rng'
import { createInitialCombatState, createInitialHistoryState, createInitialPlayerState } from '../src/engine/reducer'
import { CODEX_SETS } from '../src/content/codex'
import { TECHNIQUES } from '../src/content/techniques'

describe('WorkspaceKeyResolver', () => {
  test('maps workspaceListId <-> eventWorkspaceId <-> path and protects truncated lists', () => {
    const resolver = new WorkspaceKeyResolver()
    resolver.registerWorkspace({
      workspaceListId: 'list-1',
      eventWorkspaceId: 'evt-1',
      kind: 'worktree',
      name: 'feat-a',
      branch: 'feat/a',
      path: '/Repo/Worktree-A/',
      initialState: 'working',
      now: 1000
    })
    // Folders must be ignored
    const folder = resolver.registerWorkspace({
      workspaceListId: 'folder-1',
      kind: 'folder',
      name: 'docs',
      branch: null,
      path: '/Repo/docs'
    })
    assert.equal(folder, null)
    assert.equal(resolver.countWorkingWorktrees(), 1)

    // Resolve by eventWorkspaceId & normalized path
    assert.equal(resolver.resolve({ workspaceId: 'evt-1' })?.workspaceListId, 'list-1')
    assert.equal(resolver.resolve({ path: '/repo/worktree-a' })?.workspaceListId, 'list-1')

    // Truncated list MUST NOT archive missing worktree
    const archivedWhenTruncated = resolver.reconcileList([], true, 2000)
    assert.equal(archivedWhenTruncated.length, 0)
    assert.equal(resolver.allWorktrees().length, 1)

    // Full list archives missing worktree
    const archived = resolver.reconcileList([], false, 3000)
    assert.equal(archived.length, 1)
    assert.equal(resolver.allWorktrees().length, 0)
  })
})

describe('Stage 3 M2b migrations, save.import & byte budgets', () => {
  test('old saves gain woodcutting/fishing, 4->9 farm, 6-slot equipment, codex and work spirit defaults', async () => {
    const oldFarm = [
      { cropId: 'crimson_berry', progress: 5, target: 16, ready: false, lastCropId: 'crimson_berry' },
      { cropId: 'gold_rice', progress: 8, target: 28, ready: false, lastCropId: 'gold_rice' },
      { cropId: null, progress: 0, target: 0, ready: false, lastCropId: null },
      { cropId: 'rejuv_herb', progress: 36, target: 36, ready: true, lastCropId: 'rejuv_herb' }
    ]
    const { storage } = makeMemoryStorage({
      [KEY_PLAYER]: {
        schemaVersion: 1,
        skills: {
          mining: { xp: 100, poolXp: 20 },
          smithing: { xp: 120, poolXp: 30 },
          alchemy: { xp: 80, poolXp: 10 },
          farming: { xp: 200, poolXp: 40 }
        },
        equipment: { weapon: null, armor: 'bronze_armor', shield: null, accessory: null },
        farm: oldFarm,
        spiritStones: 321
      }
    })

    const loaded = await loadAllShards(storage as never, 5000)
    assert.deepEqual(loaded.player.skills.woodcutting, { xp: 0, poolXp: 0 })
    assert.deepEqual(loaded.player.skills.fishing, { xp: 0, poolXp: 0 })
    assert.equal(loaded.player.skills.mining.xp, 100)
    assert.equal(loaded.player.equipment.helmet, null)
    assert.equal(loaded.player.equipment.boots, null)
    assert.equal(loaded.player.equipment.armor, 'bronze_armor')
    assert.equal(loaded.player.farm.length, 9)
    assert.deepEqual(loaded.player.farm.slice(0, 4), oldFarm)
    assert.equal(loaded.player.farm[4].cropId, null)
    assert.equal(loaded.player.farmGolemUnlocked, false)
    assert.equal(loaded.player.farmGolemEnabled, false)
    assert.deepEqual(loaded.player.codex, { gear: [], crops: [], monsters: [] })
    assert.deepEqual(loaded.player.techniques, [])
    assert.equal(loaded.player.daoHeart, 0)
    assert.equal(loaded.player.spiritPower, 0)
    assert.equal(loaded.player.settings.autoSalvageTier, 'off')
  })

  test('valid save.import normalizes memory, flushes immediately, broadcasts state.sync and updates status bar', async () => {
    const host = mockHost({
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const exported = (await worker.request('save.export')) as Record<string, unknown> & {
      schemaVersion: number
      player: Record<string, unknown>
    }
    assert.equal(exported.schemaVersion, 1)

    const candidate = JSON.parse(JSON.stringify(exported)) as typeof exported
    candidate.player.spiritStones = 12345
    candidate.player.equipment = {
      weapon: null,
      armor: 'iron_armor',
      shield: null,
      accessory: null,
      helmet: 'iron_helmet',
      boots: 'iron_boots'
    }
    candidate.player.farmGolemUnlocked = true
    candidate.player.farmGolemEnabled = true
    candidate.player.daoHeart = 7
    candidate.player.spiritPower = 42.5
    candidate.player.codex = {
      gear: ['bronze_sword', 'iron_sword'],
      crops: ['crimson_berry'],
      monsters: ['slime']
    }

    const statusBefore = host.callsOf('statusBar.update').length
    const syncBefore = worker.posts.filter((p) => p.event === 'state.sync').length
    const result = (await worker.request('save.import', JSON.stringify(candidate))) as {
      ok: boolean
      snapshot: {
        player: {
          spiritStones: number
          daoHeart: number
          spiritPower: number
          farmGolemUnlocked: boolean
          equipment: { helmet: string | null; boots: string | null }
          codex: { gear: string[] }
        }
      }
    }
    assert.equal(result.ok, true)
    assert.equal(result.snapshot.player.spiritStones, 12345)
    assert.equal(result.snapshot.player.daoHeart, 7)
    assert.equal(result.snapshot.player.spiritPower, 42.5)
    assert.equal(result.snapshot.player.farmGolemUnlocked, true)
    assert.equal(result.snapshot.player.equipment.helmet, 'iron_helmet')
    assert.equal(result.snapshot.player.equipment.boots, 'iron_boots')
    assert.deepEqual(result.snapshot.player.codex.gear, ['bronze_sword', 'iron_sword'])

    // Immediate flush: persisted player shard already reflects import before deactivate.
    const stored = host.data().storage[KEY_PLAYER] as { spiritStones: number; daoHeart: number }
    assert.equal(stored.spiritStones, 12345)
    assert.equal(stored.daoHeart, 7)
    assert.ok(host.callsOf('statusBar.update').length > statusBefore)
    assert.ok(worker.posts.filter((p) => p.event === 'state.sync').length > syncBefore)
    await worker.deactivate()
  })

  test('invalid/NaN/negative/reference/over-cap save.import is rejected bilingually with zero side effects', async () => {
    const host = mockHost({
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    await worker.request('game.action', { type: 'settings.update', patch: { opsDisguise: true } })

    const base = JSON.parse(
      JSON.stringify(await worker.request('save.export'))
    ) as Record<string, unknown> & {
      player: Record<string, unknown> & {
        action: unknown
        inventory: Record<string, number>
        skills: { mining: { xp: number } }
        techniques: unknown
      }
      combat: Record<string, unknown>
      history: { records: unknown[] }
      armory: { items: unknown[] }
    }

    const stableSnapshot = async () => {
      const snap = (await worker.request('state.get')) as Record<string, unknown>
      return JSON.stringify({ ...snap, serverTime: 0 })
    }
    const beforeSnapshot = await stableSnapshot()
    const beforeStorage = JSON.stringify(host.data().storage[KEY_PLAYER] ?? null)
    const postsBefore = worker.posts.length

    const clone = () => JSON.parse(JSON.stringify(base)) as typeof base
    const invalidInputs: unknown[] = ['{broken-json']

    const badVersion = clone()
    ;(badVersion as Record<string, unknown>).schemaVersion = 99
    invalidInputs.push(badVersion)
    invalidInputs.push([])

    const negative = clone()
    negative.player.spiritStones = -1
    invalidInputs.push(negative)

    const nan = clone()
    nan.player.skills.mining.xp = Number.NaN
    invalidInputs.push(nan)

    const badItem = clone()
    badItem.player.inventory.not_a_real_item = 1
    invalidInputs.push(badItem)

    const badRecipe = clone()
    badRecipe.player.action = { kind: 'skill', skill: 'mining', recipeId: 'no_such_recipe', progressMs: 0 }
    invalidInputs.push(badRecipe)

    const badTech = clone()
    badTech.player.techniques = ['no_such_technique']
    invalidInputs.push(badTech)

    const tooMuchHistory = clone()
    tooMuchHistory.history.records = Array.from({ length: 101 }, () => ({
      workspaceListId: 'w',
      name: 'wt',
      branch: 'main',
      path: '/tmp/wt',
      focusMinutes: 1,
      chestsEarned: 0,
      crystalsEarned: 0,
      archivedAt: 1
    }))
    invalidInputs.push(tooMuchHistory)

    const tooManyArmory = clone()
    tooManyArmory.armory.items = Array.from({ length: 301 }, (_, i) => ({
      uid: `u_${i}`,
      defId: 'bronze_sword',
      quality: 'common',
      star: 0,
      skillLv: 1,
      skillXp: 0,
      variantId: null
    }))
    invalidInputs.push(tooManyArmory)

    const badSalvageTier = clone()
    ;(badSalvageTier.player as Record<string, unknown>).settings = {
      ...((badSalvageTier.player as Record<string, unknown>).settings as Record<string, unknown>),
      autoSalvageTier: 'immortal'
    }
    invalidInputs.push(badSalvageTier)

    for (const input of invalidInputs) {
      const res = (await worker.request('save.import', input)) as {
        ok: boolean
        message: string
        messageZh: string
        messageEn: string
        error: { zh: string; en: string }
      }
      assert.equal(res.ok, false, `expected import rejection for ${JSON.stringify(input).slice(0, 80)}`)
      assert.equal(typeof res.messageZh, 'string')
      assert.equal(typeof res.messageEn, 'string')
      assert.ok(res.messageZh.length > 0)
      assert.ok(res.messageEn.length > 0)
      assert.equal(/[\u4e00-\u9fff]/.test(res.messageEn), false)
      assert.equal(res.message, res.messageEn)
      assert.ok(res.error.zh && res.error.en)
    }

    assert.equal(await stableSnapshot(), beforeSnapshot)
    assert.equal(JSON.stringify(host.data().storage[KEY_PLAYER] ?? null), beforeStorage)
    assert.equal(worker.posts.length, postsBefore)
    await worker.deactivate()
  })

  test('full M2b state (300 armory, full codex, 4 techniques, 9 plots) keeps sync & player:v1 under budget', async () => {
    const armory = createInitialArmoryState()
    const player = createInitialPlayerState(1000)
    for (let i = 0; i < ARMORY_CAPACITY; i++) {
      addGearToArmory(armory, player, {
        defId: i % 2 === 0 ? 'amethyst_sword' : 'amethyst_armor',
        quality: 'immortal',
        variantId: i % 3 === 0 ? 'spirit_gem' : null
      })
    }
    armory.presets[0].coreWeaponUid = armory.items[0].uid
    for (let i = 0; i < 9; i++) armory.presets[0].gridUids[i] = armory.items[i + 1].uid

    const gearIds = [
      ...new Set(
        CODEX_SETS.filter((s) => s.kind === 'gear').flatMap((s) => s.requiredIds)
      )
    ]
    const cropIds = [...new Set(CODEX_SETS.find((s) => s.id === 'four_crops')!.requiredIds)]
    const monsterIds = [
      ...new Set(
        CODEX_SETS.filter((s) => s.kind === 'monsters').flatMap((s) => s.requiredIds)
      )
    ]
    player.codex = { gear: gearIds, crops: cropIds, monsters: monsterIds }
    player.techniques = TECHNIQUES.slice(0, 4).map((t) => t.id)
    player.daoHeart = 100
    player.spiritPower = 720.5
    player.farmGolemUnlocked = true
    player.farmGolemEnabled = true
    player.equipment.helmet = 'amethyst_helmet'
    player.equipment.boots = 'amethyst_boots'
    player.farm.forEach((plot, i) => {
      plot.cropId = cropIds[i % cropIds.length]
      plot.target = 16
      plot.progress = i % 2 === 0 ? 8 : 16
      plot.ready = i % 2 !== 0
      plot.lastCropId = plot.cropId
    })

    const history = {
      schemaVersion: 1,
      records: Array.from({ length: 100 }, (_, i) => ({
        workspaceListId: `w${i}`,
        name: `wt-${i}`,
        branch: 'main',
        path: `/tmp/${i}`,
        focusMinutes: 20,
        chestsEarned: 2,
        crystalsEarned: 4,
        archivedAt: i
      }))
    }

    const host = mockHost({
      storage: {
        [KEY_PLAYER]: player as never,
        [KEY_ARMORY]: armory as never,
        [KEY_HISTORY]: history as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as unknown
    const snapBytes = new TextEncoder().encode(JSON.stringify(snap)).length
    assert.ok(snapBytes < 32 * 1024, `M2b state.get snapshot too large: ${snapBytes} bytes`)
    const syncPosts = worker.posts.filter((p) => p.event === 'state.sync')
    let maxSyncBytes = 0
    for (const post of syncPosts) {
      const bytes = new TextEncoder().encode(JSON.stringify(post.payload)).length
      if (bytes > maxSyncBytes) maxSyncBytes = bytes
      assert.ok(bytes < 32 * 1024, `M2b state.sync payload too large: ${bytes} bytes`)
    }

    await worker.deactivate()
    const stored = host.data().storage
    const playerBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_PLAYER])).length
    assert.ok(playerBytes < 16 * 1024, `M2b player:v1 too large: ${playerBytes} bytes`)
    console.log(
      `[M2b full state] state.sync=${maxSyncBytes}B, state.get=${snapBytes}B, player:v1=${playerBytes}B`
    )
    assert.deepEqual(worker.refusals, [])
  })
})

describe('persistence shard recovery', () => {
  test('backs up corrupt shards and retains at most 3 backups', async () => {
    const store: Record<string, unknown> = {
      [KEY_PLAYER]: 'corrupt-string',
      'backup:corrupt:1': { x: 1 },
      'backup:corrupt:2': { x: 2 },
      'backup:corrupt:3': { x: 3 }
    }
    const fakeStorage = {
      async get(key: string) {
        return (store[key] ?? null) as never
      },
      async set(key: string, value: unknown) {
        store[key] = value
      },
      async delete(key: string) {
        delete store[key]
      },
      async keys() {
        return Object.keys(store)
      },
      onDidChange() {
        return { dispose() {} }
      }
    }
    const loaded = await loadAllShards(fakeStorage, 9999)
    assert.deepEqual(loaded.recoveredKeys, [KEY_PLAYER])
    assert.equal(loaded.player.spiritStones, 50)
    assert.equal(loaded.combat.rngSeed, DEFAULT_RNG_SEED)
    const backups = Object.keys(store).filter((k) => k.startsWith('backup:corrupt:'))
    assert.equal(backups.length, MAX_CORRUPT_BACKUPS)
  })

  test('migrates old combat:v1 shard without rngSeed to DEFAULT_RNG_SEED', async () => {
    const store: Record<string, unknown> = {
      [KEY_COMBAT]: { schemaVersion: 1, pendingChests: [] }
    }
    const fakeStorage = {
      async get(key: string) {
        return (store[key] ?? null) as never
      },
      async set(key: string, value: unknown) {
        store[key] = value
      },
      async delete(key: string) {
        delete store[key]
      },
      async keys() {
        return Object.keys(store)
      },
      onDidChange() {
        return { dispose() {} }
      }
    }
    const loaded = await loadAllShards(fakeStorage, 9999)
    assert.equal(loaded.combat.rngSeed, DEFAULT_RNG_SEED)
  })
})

describe('worker integration', () => {
  test('initializes starter inventory, toggles opsDisguise, awards focus chest on done >= 30s, and flushes on deactivate', async () => {
    const host = mockHost({
      results: {
        'workspace.list': {
          workspaces: [
            {
              id: 'wt-1',
              kind: 'worktree',
              name: 'alpha',
              branch: 'feat/alpha',
              path: '/repo/alpha',
              hostId: 'local',
              status: { state: 'working', unread: false, terminalCount: 1, lastActivityAt: Date.now() }
            }
          ],
          truncated: false
        },
        'statusBar.update': { ok: true }
      }
    })

    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as {
      player: { spiritStones: number; inventory: Record<string, number>; foodSlot: string | null }
      aura: { speedBonus: number }
    }
    assert.equal(snap.player.spiritStones, 50)
    assert.equal(snap.player.inventory.seed_crimson_berry, 4)
    assert.equal(snap.player.inventory.seed_gold_rice, 2)
    assert.equal(snap.player.inventory.spirit_fruit_cake, 8)
    assert.equal(snap.player.foodSlot, 'spirit_fruit_cake')
    assert.equal(snap.aura.speedBonus, 0.25)

    // Toggle ops disguise and check statusBar.update call uses WT prefix
    await worker.request('game.action', { type: 'settings.update', patch: { opsDisguise: true } })
    const barCalls = host.callsOf('statusBar.update') as { text?: string }[]
    assert.ok(barCalls.some((c) => typeof c.text === 'string' && c.text.startsWith('WT ·')))

    // Agent finishes successfully after 45s -> earns 1 focus chest
    await worker.emit('agent.status.changed', {
      workspaceId: 'evt-alpha',
      workspaceListId: 'wt-1',
      paneKey: 'pane-1',
      state: 'done',
      receivedAt: 100_000,
      mainAgent: { state: 'done', outcome: 'success', stateStartedAt: 55_000 }
    })
    const afterDone = (await worker.request('state.get')) as {
      combat: { pendingChests: { kind: string }[] }
      player: { daoHeart: number }
    }
    assert.equal(afterDone.combat.pendingChests.length, 1)
    assert.equal(afterDone.combat.pendingChests[0].kind, 'focus')
    assert.equal(afterDone.player.daoHeart, 1)

    // Verify catalog.get serves aligned ops names directly from src/content/
    const catalog = (await worker.request('catalog.get')) as {
      recipes: { mining: { id: string; ops: string }[] }
      areas: { id: string; ops: string }[]
    }
    assert.deepEqual(
      catalog.recipes.mining.map((r) => r.ops),
      ['io_bronze', 'io_iron', 'io_amethyst', 'io_star']
    )
    assert.deepEqual(
      catalog.areas.map((a) => a.ops),
      ['suite_forest', 'suite_mine', 'suite_abyss']
    )

    await worker.deactivate()
    const stored = host.data().storage
    assert.ok(KEY_PLAYER in stored)
    assert.ok(KEY_COMBAT in stored)
    assert.ok(KEY_HISTORY in stored)
    assert.deepEqual(worker.refusals, [])
  })

  test('sleeping=true hides status bar immediately and skips offline settlement', async () => {
    const sleepingPlayer = createInitialPlayerState(1000)
    sleepingPlayer.sleeping = true
    sleepingPlayer.action = { kind: 'skill', skill: 'mining', recipeId: 'copper_ore', progressMs: 0 }

    const host = mockHost({
      storage: { [KEY_PLAYER]: sleepingPlayer as never },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const barCalls = host.callsOf('statusBar.update') as { id: string; visible?: boolean }[]
    assert.ok(barCalls.length > 0)
    assert.equal(barCalls[0].visible, false)

    const snap = (await worker.request('state.get')) as {
      player: { lastOfflineReport: unknown; inventory: Record<string, number> }
    }
    assert.equal(snap.player.lastOfflineReport, null)
    assert.equal(snap.player.inventory.copper_ore ?? 0, 0)
    // Verify catalog.get serves aligned ops names directly from src/content/
    const catalog = (await worker.request('catalog.get')) as {
      recipes: { mining: { id: string; ops: string }[] }
      areas: { id: string; ops: string }[]
    }
    assert.deepEqual(
      catalog.recipes.mining.map((r) => r.ops),
      ['io_bronze', 'io_iron', 'io_amethyst', 'io_star']
    )
    assert.deepEqual(
      catalog.areas.map((a) => a.ops),
      ['suite_forest', 'suite_mine', 'suite_abyss']
    )

    await worker.deactivate()
  })
})

function makeMemoryStorage(initial: Record<string, unknown>) {
  const store = initial
  const storage = {
    async get(key: string) {
      return (store[key] ?? null) as never
    },
    async set(key: string, value: unknown) {
      store[key] = value
    },
    async delete(key: string) {
      delete store[key]
    },
    async keys() {
      return Object.keys(store)
    },
    onDidChange() {
      return { dispose() {} }
    }
  }
  return { store, storage }
}

describe('Stage 2 armory persistence, migration & byte budgets', () => {
  test('migrates legacy player weapon and inventory gear into compact armory:v1 shards without duplication', async () => {
    const { store, storage } = makeMemoryStorage({
      [KEY_PLAYER]: {
        schemaVersion: 1,
        equipment: { weapon: 'iron_sword__treasure', armor: 'iron_armor', shield: null, accessory: null },
        inventory: { bronze_sword__spirit: 2, iron_shield: 1, seed_crimson_berry: 2 }
      }
    })

    const loaded = await loadAllShards(storage as never, 5000)
    assert.equal(loaded.armoryMigrated, true)
    assert.equal(loaded.armory.items.length, 4)
    assert.equal(loaded.armory.presets.length, 3)
    const core = loaded.armory.items.find((it) => it.uid === loaded.armory.presets[0].coreWeaponUid)
    assert.ok(core)
    assert.equal(core!.defId, 'iron_sword')
    assert.equal(core!.quality, 'treasure')
    assert.equal(loaded.player.inventory.bronze_sword__spirit, undefined)
    assert.equal(loaded.player.inventory.iron_shield, undefined)
    assert.equal(loaded.player.inventory.seed_crimson_berry, 2)
    // Armor / shield / accessory equipment slots remain the DR/defense layer
    assert.equal(loaded.player.equipment.armor, 'iron_armor')
    assert.equal(loaded.player.equipment.weapon, 'iron_sword__treasure')

    const persistence = new PersistenceManager(storage as never)
    await persistence.flushNow(
      () => ({
        player: loaded.player,
        combat: loaded.combat,
        history: loaded.history,
        armory: loaded.armory
      }),
      6000
    )
    const storedArmory = store[KEY_ARMORY] as { items: unknown[][]; schemaVersion: number }
    assert.equal(storedArmory.schemaVersion, 1)
    assert.ok(Array.isArray(storedArmory.items[0]))
    assert.equal(storedArmory.items.length, 4)
    assert.equal(storedArmory.items[0].length, 7)

    const reloaded = await loadAllShards(storage as never, 7000)
    assert.equal(reloaded.armoryMigrated, false)
    assert.equal(reloaded.armory.items.length, 4)
    assert.equal(reloaded.armory.items[0].uid, loaded.armory.items[0].uid)
    assert.equal(reloaded.armory.items[0].defId, loaded.armory.items[0].defId)
  })

  test('backs up corrupt armory:v1 shard and retains at most 3 backups', async () => {
    const { store, storage } = makeMemoryStorage({
      [KEY_ARMORY]: 'corrupt-armory',
      'backup:corrupt:1': { x: 1 },
      'backup:corrupt:2': { x: 2 },
      'backup:corrupt:3': { x: 3 }
    })
    const loaded = await loadAllShards(storage as never, 9999)
    assert.ok(loaded.recoveredKeys.includes(KEY_ARMORY))
    assert.equal(loaded.armory.items.length, 0)
    assert.equal(loaded.armory.presets.length, 3)
    const backups = Object.keys(store).filter((k) => k.startsWith('backup:corrupt:'))
    assert.equal(backups.length, MAX_CORRUPT_BACKUPS)
    assert.equal(backups.length, 3)
  })

  test('full 300-item armory keeps state.sync and player:v1 under byte budgets', async () => {
    const armory = createInitialArmoryState()
    const player = createInitialPlayerState(1000)
    for (let i = 0; i < ARMORY_CAPACITY; i++) {
      addGearToArmory(armory, player, {
        defId: i % 2 === 0 ? 'amethyst_sword' : 'amethyst_armor',
        quality: 'immortal',
        variantId: i % 3 === 0 ? 'spirit_gem' : null
      })
    }
    armory.presets[0].coreWeaponUid = armory.items[0].uid
    for (let i = 0; i < 9; i++) armory.presets[0].gridUids[i] = armory.items[i + 1].uid

    const history = {
      schemaVersion: 1,
      records: Array.from({ length: 100 }, (_, i) => ({
        workspaceListId: `w${i}`,
        name: `wt-${i}`,
        branch: 'main',
        path: `/tmp/${i}`,
        focusMinutes: 20,
        chestsEarned: 2,
        crystalsEarned: 4,
        archivedAt: i
      }))
    }

    const host = mockHost({
      storage: {
        [KEY_PLAYER]: player as never,
        [KEY_ARMORY]: armory as never,
        [KEY_HISTORY]: history as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as unknown
    const snapBytes = new TextEncoder().encode(JSON.stringify(snap)).length
    assert.ok(snapBytes < 32 * 1024, `state.get snapshot too large: ${snapBytes} bytes`)
    const snapTyped = snap as {
      armory: { items: unknown[] }
      armoryItemTotal: number
      stats: { gridSummary: { totalAtkMul: number } }
    }
    assert.equal(snapTyped.armoryItemTotal, 300)
    assert.ok(snapTyped.armory.items.length <= 120)
    assert.ok(snapTyped.stats.gridSummary.totalAtkMul > 1)
    const exported = (await worker.request('save.export')) as { armory: { items: unknown[] } }
    assert.equal(exported.armory.items.length, 300)

    const syncPosts = worker.posts.filter((p) => p.event === 'state.sync')
    assert.ok(syncPosts.length > 0)
    let maxSyncBytes = 0
    for (const post of syncPosts) {
      const bytes = new TextEncoder().encode(JSON.stringify(post.payload)).length
      if (bytes > maxSyncBytes) maxSyncBytes = bytes
      assert.ok(bytes < 32 * 1024, `state.sync payload too large: ${bytes} bytes`)
    }

    await worker.deactivate()
    const stored = host.data().storage
    const playerBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_PLAYER])).length
    assert.ok(playerBytes < 16 * 1024, `player:v1 too large: ${playerBytes} bytes`)
    const storedArmory = stored[KEY_ARMORY] as { items: unknown[] }
    const armoryBytes = new TextEncoder().encode(JSON.stringify(storedArmory)).length
    console.log(
      `[M2a 300-item armory] state.sync=${maxSyncBytes}B, state.get=${snapBytes}B, player:v1=${playerBytes}B, armory:v1=${armoryBytes}B`
    )
    assert.ok(Array.isArray(storedArmory.items[0]))
    assert.equal(storedArmory.items.length, 300)
    assert.deepEqual(worker.refusals, [])
  })
})

describe('Stage 4 M3 worker catalog, persistence & byte budgets', () => {
  test('catalog exposes M3 guardians, high/chaos suites, kin roles, chest tiers and affixes (ops-clean)', async () => {
    const host = mockHost({
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const catalog = (await worker.request('catalog.get')) as {
      areas: { ops: string }[]
      m3Areas: { id: string; ops: string; tribulation: boolean }[]
      guardians: { id: string; ops: string; tiers: unknown[]; summonEveryHits: number }[]
      kinRoles: Record<string, { ops: string }>
      kinRoleList: string[]
      chestTiers: Record<string, { labelOps: string }>
      tribulationAffixes: { id: string; nameOps: string; descOps: string }[]
      burst: { max: number; hitGain: number; chainWindowMs: number; chainWaitMs: number }
      goldPityThreshold: number
    }
    assert.deepEqual(catalog.areas.map((a) => a.ops), ['suite_forest', 'suite_mine', 'suite_abyss'])
    assert.deepEqual(
      catalog.m3Areas.map((a) => a.ops),
      ['suite_furnace', 'suite_frost', 'suite_astral', 'suite_chaos']
    )
    assert.equal(catalog.guardians.length, 4)
    assert.deepEqual(
      catalog.guardians.map((g) => g.ops),
      ['sidecar_qilin', 'sidecar_tortoise', 'sidecar_phoenix', 'sidecar_dragon']
    )
    assert.ok(catalog.guardians.every((g) => g.tiers.length === 4 && g.summonEveryHits > 0))
    assert.equal(catalog.kinRoleList.length, 6)
    assert.equal(catalog.chestTiers.gold.labelOps, 'tier_a')
    assert.equal(catalog.tribulationAffixes.length, 4)
    assert.equal(catalog.burst.chainWindowMs, 2000)
    assert.equal(catalog.burst.chainWaitMs, 3000)
    assert.equal(catalog.goldPityThreshold, 20)

    const cjk = /[\u4e00-\u9fff]/
    for (const g of catalog.guardians) assert.equal(cjk.test(g.ops), false)
    for (const area of catalog.m3Areas) assert.equal(cjk.test(area.ops), false)
    for (const role of Object.values(catalog.kinRoles)) assert.equal(cjk.test(role.ops), false)
    for (const affix of catalog.tribulationAffixes) {
      assert.equal(cjk.test(affix.nameOps), false)
      assert.equal(cjk.test(affix.descOps), false)
    }
    await worker.deactivate()
    assert.deepEqual(worker.refusals, [])
  })

  test('full M3 state (300 armory + 60 kin + guardians + pity) persists and stays under sync/player budgets', async () => {
    const armory = createInitialArmoryState()
    const player = createInitialPlayerState(1000)
    player.spiritStones = 5000
    player.inventory.crimson_berry = 200
    for (let i = 0; i < ARMORY_CAPACITY; i++) {
      addGearToArmory(armory, player, {
        defId: i % 3 === 0 ? 'amethyst_bow' : i % 3 === 1 ? 'amethyst_sword' : 'amethyst_armor',
        quality: 'immortal',
        variantId: i % 4 === 0 ? 'spirit_gem' : null
      })
    }
    armory.presets[0].coreWeaponUid = armory.items[0].uid
    for (let i = 0; i < 9; i++) armory.presets[0].gridUids[i] = armory.items[i + 1].uid

    for (let i = 0; i < 57; i++) {
      createArchiveKin(armory, {
        workspaceListId: `wt-${i}`,
        name: `wt-${i}`,
        branch: 'main',
        path: `/tmp/${i}`,
        focusMinutes: 20 + (i % 30) * 5,
        chestsEarned: i % 5,
        crystalsEarned: 2,
        archivedAt: i
      })
    }
    for (let i = 0; i < 3; i++) {
      const res = recruitKin(armory, player)
      assert.equal(res.ok, true)
    }
    assert.equal(armory.kin.length, 60)

    for (const id of ['flame_qilin', 'xuanwu_tortoise', 'azure_phoenix', 'abyss_dragon'] as const) {
      armory.guardians[id] = { unlocked: true, tier: 4 }
    }
    assert.equal(setKinRole(armory, armory.kin[0].id, 'assist', 75).ok, true)
    for (let i = 1; i <= 3; i++) {
      assert.equal(setKinRole(armory, armory.kin[i].id, 'disciple', 75).ok, true)
    }
    assert.equal(setKinRole(armory, armory.kin[4].id, 'station_farm', 75).ok, true)
    assert.equal(setKinRole(armory, armory.kin[5].id, 'station_smithing', 75).ok, true)
    assert.equal(setKinRole(armory, armory.kin[6].id, 'station_alchemy', 75).ok, true)
    armory.presets[0].guardianId = 'abyss_dragon'
    armory.goldPityCount = 19

    player.settings.waitForChain = true
    player.tribulationBestLayer = 12
    player.tribulationLayer = 13
    player.dungeonClears = 12
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = 1_000_000_000
    }

    const history = createInitialHistoryState()
    history.records = Array.from({ length: 100 }, (_, i) => ({
      workspaceListId: `h-${i}`,
      name: `wt-h-${i}`,
      branch: 'main',
      path: `/tmp/h/${i}`,
      focusMinutes: 20,
      chestsEarned: 2,
      crystalsEarned: 4,
      archivedAt: i
    }))

    const host = mockHost({
      storage: {
        [KEY_PLAYER]: player as never,
        [KEY_ARMORY]: armory as never,
        [KEY_HISTORY]: history as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as {
      armory: { kin: unknown[]; guardians: Record<string, { unlocked: boolean; tier: number }> }
      armoryItemTotal: number
      armoryKinTotal: number
      player: { settings: { waitForChain: boolean }; tribulationLayer: number }
      stats: { stationCap: number; playerCombatClass: string; playerElement: string | null }
    }
    assert.equal(snap.armoryItemTotal, 300)
    assert.equal(snap.armoryKinTotal, 60)
    assert.ok(snap.armory.kin.length <= 30)
    assert.equal(snap.armory.guardians.abyss_dragon.tier, 4)
    assert.equal(snap.player.settings.waitForChain, true)
    assert.equal(snap.player.tribulationLayer, 13)
    assert.equal(snap.stats.stationCap, 5)
    assert.equal(snap.stats.playerCombatClass, 'ranged')
    assert.equal(snap.stats.playerElement, 'water')
    const snapBytes = new TextEncoder().encode(JSON.stringify(snap)).length
    assert.ok(snapBytes < 32 * 1024, `M3 state.get snapshot too large: ${snapBytes}B`)

    const syncPosts = worker.posts.filter((p) => p.event === 'state.sync')
    let maxSyncBytes = 0
    for (const post of syncPosts) {
      const bytes = new TextEncoder().encode(JSON.stringify(post.payload)).length
      if (bytes > maxSyncBytes) maxSyncBytes = bytes
      assert.ok(bytes < 32 * 1024, `M3 state.sync payload too large: ${bytes}B`)
    }

    await worker.deactivate()
    const stored = host.data().storage
    const playerBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_PLAYER])).length
    const armoryBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_ARMORY])).length
    assert.ok(playerBytes < 16 * 1024, `M3 player:v1 too large: ${playerBytes}B`)
    const storedArmory = stored[KEY_ARMORY] as { kin: unknown[]; goldPityCount: number }
    assert.equal(storedArmory.kin.length, 60)
    assert.equal(storedArmory.goldPityCount, 19)
    assert.ok(Array.isArray(storedArmory.kin[0]))

    const reloaded = await loadAllShards(makeMemoryStorage(host.data().storage).storage as never, 20000)
    assert.equal(reloaded.armory.kin.length, 60)
    assert.equal(reloaded.armory.guardians.abyss_dragon.tier, 4)
    assert.equal(reloaded.armory.guardians.abyss_dragon.unlocked, true)
    assert.equal(reloaded.armory.goldPityCount, 19)
    assert.equal(reloaded.armory.presets[0].assistKinId, armory.kin[0].id)
    assert.equal(reloaded.armory.presets[0].discipleIds.length, 3)
    console.log(
      `[M3 full state] state.sync=${maxSyncBytes}B, state.get=${snapBytes}B, player:v1=${playerBytes}B, armory:v1=${armoryBytes}B`
    )
    assert.deepEqual(worker.refusals, [])
  })

  test('20-pity forced gold chest opens tier_a, resets and persists armory.goldPityCount', async () => {
    const armory = createInitialArmoryState()
    armory.goldPityCount = 20
    const combat = createInitialCombatState()
    combat.pendingChests = [{ id: 'pity_chest', kind: 'dungeon', createdAt: 1 }]
    const host = mockHost({
      storage: {
        [KEY_ARMORY]: armory as never,
        [KEY_COMBAT]: combat as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const result = (await worker.request('game.action', {
      type: 'chest.open',
      chestId: 'pity_chest'
    })) as {
      ok: boolean
      message: string
      snapshot: {
        armory: { goldPityCount: number }
        player: { spiritStones: number }
        combat: { pendingChests: unknown[] }
      }
    }
    assert.equal(result.ok, true)
    assert.equal(result.snapshot.armory.goldPityCount, 0)
    assert.ok(result.snapshot.player.spiritStones > 50)
    assert.ok(result.message.includes('黄金箱'))
    assert.equal(result.message.includes('tier_a'), false)
    assert.equal(result.snapshot.combat.pendingChests.length, 0)

    await worker.deactivate()
    const stored = host.data().storage[KEY_ARMORY] as {
      goldPityCount: number
      items: unknown[]
    }
    assert.equal(stored.goldPityCount, 0)
    assert.ok(stored.items.length > 0)
    const reloaded = await loadAllShards(makeMemoryStorage(host.data().storage).storage as never, 30000)
    assert.equal(reloaded.armory.goldPityCount, 0)
    assert.equal(host.callsOf('statusBar.update').length > 0, true)
    assert.deepEqual(worker.refusals, [])
  })

  test('M3 freezes no CJK in ops-disguised state/status/actions from worker', async () => {
    const host = mockHost({
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    await worker.request('game.action', { type: 'settings.update', patch: { opsDisguise: true } })
    const cjk = /[\u4e00-\u9fff]/
    const barStart = host.callsOf('statusBar.update').length
    const actions = [
      { type: 'guardian.setMain', guardianId: 'flame_qilin' },
      { type: 'guardian.unlock', guardianId: 'xuanwu_tortoise' },
      { type: 'guardian.upgrade', guardianId: 'flame_qilin' },
      { type: 'kin.recruit' },
      { type: 'kin.setRole', kinId: 'kin_recruit_1', role: 'disciple' },
      { type: 'tribulation.setLayer', layer: 3 }
    ]
    for (const action of actions) {
      const res = (await worker.request('game.action', action)) as {
        ok: boolean
        message: string | null
      }
      assert.equal(cjk.test(res.message ?? ''), false, `CJK leaked in worker toast: ${res.message}`)
    }
    // status bar ops text has no CJK
    const barCalls = (host.callsOf('statusBar.update') as { text?: string; tooltip?: string }[]).slice(barStart)
    for (const call of barCalls) {
      assert.equal(cjk.test(call.text ?? ''), false)
      assert.equal(cjk.test(call.tooltip ?? ''), false)
    }
    const catalog = (await worker.request('catalog.get')) as {
      items: Record<string, { name: string; ops: string; element?: string; cc?: string }>
    }
    for (const [id, item] of Object.entries(catalog.items)) {
      assert.equal(cjk.test(item.ops), false, `CJK in item ops: ${id}`)
    }
    await worker.deactivate()
    assert.deepEqual(worker.refusals, [])
  })
})

describe('Stage 5 M4 telemetry, compact nurture persistence, migration & byte budgets', () => {
  test('encodes and decodes armory nurtureStage/nurtureElement and migrates legacy saves', async () => {
    const { store, storage } = makeMemoryStorage({
      [KEY_PLAYER]: {
        schemaVersion: 1,
        sleeping: false,
        settings: { opsDisguise: false, autoEatThreshold: 0.4, autoEatTarget: 0.6, uiMode: 'work' },
        skills: { mining: { xp: 100, poolXp: 0 }, smithing: { xp: 0, poolXp: 0 }, alchemy: { xp: 0, poolXp: 0 }, farming: { xp: 0, poolXp: 0 } },
        combatSkills: { attack: { xp: 0 }, strength: { xp: 0 }, defense: { xp: 0 }, hitpoints: { xp: 1154 } },
        mastery: {},
        inventory: {},
        equipment: { weapon: null, armor: null, shield: null, accessory: null },
        foodSlot: null,
        activePotion: null,
        spiritStones: 50,
        sourceCrystals: 0,
        farm: [],
        rocks: {},
        action: { kind: 'idle' },
        focusBar: 0,
        lastToolAt: 0,
        totalWorkChests: 0,
        dungeonClears: 0,
        lastOfflineReport: null,
        lastSavedAt: 1000
      },
      [KEY_ARMORY]: {
        schemaVersion: 1,
        items: [
          ['itm_1', 'bronze_sword', 'common', 0, 1, 0, null], // legacy 7-tuple
          ['itm_2', 'amethyst_sword', 'immortal', 4, 15, 0, null, 5, 'water'] // M4 9-tuple
        ],
        presets: [
          { name: 'P1', coreWeaponUid: 'itm_2', gridUids: Array(9).fill(null), guardianId: null, assistKinId: null, discipleIds: [] },
          { name: 'P2', coreWeaponUid: null, gridUids: Array(9).fill(null), guardianId: null, assistKinId: null, discipleIds: [] },
          { name: 'P3', coreWeaponUid: null, gridUids: Array(9).fill(null), guardianId: null, assistKinId: null, discipleIds: [] }
        ],
        activePresetIndex: 0
      }
    })
    const loaded = await loadAllShards(storage as never, 5000)
    assert.equal(loaded.playerMigrated, true)
    assert.equal(loaded.player.ascensionCount, 0)
    assert.equal(loaded.player.ascensionPath, null)
    assert.equal(loaded.armory.items[0].nurtureStage, undefined)
    assert.equal(loaded.armory.items[1].nurtureStage, 5)
    assert.equal(loaded.armory.items[1].nurtureElement, 'water')

    const persistence = new PersistenceManager(storage as never)
    await persistence.flushNow(() => ({
      player: loaded.player,
      combat: loaded.combat,
      history: loaded.history,
      armory: loaded.armory
    }), 6000)
    const rawItems = (store[KEY_ARMORY] as { items: unknown[][] }).items
    assert.equal(rawItems[0].length, 7)
    assert.equal(rawItems[1].length, 9)
    assert.equal(rawItems[1][7], 5)
    assert.equal(rawItems[1][8], 'water')
  })

  test('telemetry aggregates active+archived worktrees and full M4 state stays under byte budgets', async () => {
    const armory = createInitialArmoryState()
    const player = createInitialPlayerState(1000)
    player.ascensionCount = 3
    player.ascensionPath = 'array'
    player.daoHeart = 12
    player.spiritPower = 480
    player.totalWorkChests = 18
    player.dungeonClears = 7
    player.tribulationBestLayer = 9
    for (let i = 0; i < ARMORY_CAPACITY; i++) {
      const added = addGearToArmory(armory, player, {
        defId: i % 2 === 0 ? 'amethyst_sword' : 'amethyst_armor',
        quality: 'immortal'
      })
      if (i === 0 && added.item) {
        added.item.nurtureStage = 5
        added.item.nurtureElement = 'fire'
        armory.presets[0].coreWeaponUid = added.item.uid
      }
    }
    const history = createInitialHistoryState()
    history.records = Array.from({ length: 100 }, (_, i) => ({
      workspaceListId: `h-${i}`,
      name: `wt-h-${i}`,
      branch: 'main',
      path: `/tmp/h/${i}`,
      focusMinutes: 10 + (i % 5),
      chestsEarned: i % 3,
      crystalsEarned: 2,
      archivedAt: i
    }))
    const expectedArchived = history.records.reduce((s, r) => s + r.focusMinutes, 0)

    const host = mockHost({
      storage: {
        [KEY_PLAYER]: player as never,
        [KEY_ARMORY]: armory as never,
        [KEY_HISTORY]: history as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as {
      telemetry: {
        totalFocusMinutes: number
        archivedFocusMinutes: number
        totalWorkChests: number
        dungeonClears: number
        tribulationBestLayer: number
        ascensionCount: number
        ascensionPath: string
        immortalBoneBonus: number
        topWorktrees: unknown[]
      }
    }
    assert.equal(snap.telemetry.archivedFocusMinutes, expectedArchived)
    assert.equal(snap.telemetry.totalFocusMinutes, expectedArchived)
    assert.equal(snap.telemetry.totalWorkChests, 18)
    assert.equal(snap.telemetry.dungeonClears, 7)
    assert.equal(snap.telemetry.tribulationBestLayer, 9)
    assert.equal(snap.telemetry.ascensionCount, 3)
    assert.equal(snap.telemetry.ascensionPath, 'array')
    assert.equal(snap.telemetry.immortalBoneBonus, 0.15)
    assert.equal(snap.telemetry.topWorktrees.length, 8)

    const snapBytes = new TextEncoder().encode(JSON.stringify(snap)).length
    await worker.deactivate()
    const stored = host.data().storage
    const playerBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_PLAYER])).length
    const armoryBytes = new TextEncoder().encode(JSON.stringify(stored[KEY_ARMORY])).length
    console.log(
      `[M4 full state] state.get=${snapBytes}B, player:v1=${playerBytes}B, armory:v1=${armoryBytes}B`
    )
    assert.ok(snapBytes < 32 * 1024, `M4 state.sync too large: ${snapBytes}B`)
    assert.ok(playerBytes < 16 * 1024, `M4 player:v1 too large: ${playerBytes}B`)
    assert.deepEqual(worker.refusals, [])
  })
})

describe('Core loop worker integration: offline combat, migrations & forge catalog', () => {
  test('old saves migrate autoSalvageTier to off and preserve valid values', async () => {
    const baseSettings = {
      opsDisguise: false,
      autoEatThreshold: 0.4,
      autoEatTarget: 0.6,
      uiMode: 'work',
      waitForChain: false
    }
    const legacy = {
      schemaVersion: 1,
      settings: baseSettings
    }
    const loaded = await loadAllShards(
      makeMemoryStorage({ [KEY_PLAYER]: legacy as never }).storage as never,
      5000
    )
    assert.equal(loaded.player.settings.autoSalvageTier, 'off')
    assert.equal(loaded.playerMigrated, true)

    const valid = {
      schemaVersion: 1,
      settings: { ...baseSettings, autoSalvageTier: 'spirit' }
    }
    const loadedValid = await loadAllShards(
      makeMemoryStorage({ [KEY_PLAYER]: valid as never }).storage as never,
      5000
    )
    assert.equal(loadedValid.player.settings.autoSalvageTier, 'spirit')

    const bad = {
      schemaVersion: 1,
      settings: { ...baseSettings, autoSalvageTier: 'immortal' }
    }
    const loadedBad = await loadAllShards(
      makeMemoryStorage({ [KEY_PLAYER]: bad as never }).storage as never,
      5000
    )
    assert.equal(loadedBad.player.settings.autoSalvageTier, 'off')
  })

  test('catalog exposes forge costs, gear metal tiers and boss readiness (ops-clean)', async () => {
    const host = mockHost({
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const catalog = (await worker.request('catalog.get')) as {
      items: Record<string, { cat: string; metal?: string }>
      qualities: Record<string, { mult: number; dr: number }>
      forgeQualityCosts: Record<
        string,
        Record<string, { gold: number; materials: Record<string, number> }>
      >
      forgeTemperCosts: Record<
        string,
        ({ gold: number; materials: Record<string, number> } | null)[]
      >
      bossReadiness: Record<
        string,
        {
          name: string
          ops: string
          heavyMul: number
          mechanic: string
          areaId: string | null
          hintZh: string
          hintOps: string
        }
      >
    }
    assert.equal(catalog.items.iron_sword.metal, 'iron')
    assert.equal(catalog.items.amethyst_sword.metal, 'amethyst')
    assert.ok(catalog.qualities.immortal.mult > 1)
    assert.ok(catalog.qualities.immortal.dr > 0)
    assert.ok(catalog.forgeQualityCosts.iron.spirit.gold > 0)
    assert.ok(catalog.forgeQualityCosts.amethyst.immortal.materials.amethyst_shard > 0)
    assert.ok(catalog.forgeQualityCosts.amethyst.immortal.materials.star_dust > 0)
    assert.equal(catalog.forgeTemperCosts.iron.length, 4)
    assert.ok(catalog.forgeTemperCosts.iron[3]!.materials.amethyst_shard > 0)
    const bosses = Object.values(catalog.bossReadiness)
    assert.equal(bosses.length, 4)
    const cjk = /[\u4e00-\u9fff]/
    for (const boss of bosses) {
      assert.ok(boss.heavyMul >= 1.7)
      assert.ok(boss.hintZh.length > 0)
      assert.equal(cjk.test(boss.ops), false)
      assert.equal(cjk.test(boss.hintOps), false)
      assert.ok(boss.areaId)
    }
    await worker.deactivate()
    assert.deepEqual(worker.refusals, [])
  })

  test('worker init settles offline combat with deterministic PRNG and auto-salvage', async () => {
    const now = Date.now()
    const player = createInitialPlayerState(now - 3 * 60 * 60 * 1000)
    for (const key of ['attack', 'strength', 'defense', 'hitpoints'] as const) {
      player.combatSkills[key].xp = 1_000_000_000
    }
    player.action = { kind: 'combat', areaId: 'forest', isDungeon: false }
    player.foodSlot = 'kun_feast'
    player.inventory.kun_feast = 3000
    player.settings.autoSalvageTier = 'spirit'
    player.lastSavedAt = now - 3 * 60 * 60 * 1000
    const combat = createInitialCombatState()
    combat.areaId = 'forest'
    combat.isDungeon = false
    const armory = createInitialArmoryState()
    equipBestGear(armory, player)

    const host = mockHost({
      storage: {
        [KEY_PLAYER]: player as never,
        [KEY_COMBAT]: combat as never,
        [KEY_ARMORY]: armory as never
      },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = (await worker.request('state.get')) as {
      player: {
        lastOfflineReport: {
          combatAreaId?: string | null
          combatKills?: number
          combatXpGained?: number
          stonesGained?: number
          gearFound?: number
          gearAutoSalvaged?: number
        } | null
      }
    }
    const report = snap.player.lastOfflineReport
    assert.ok(report)
    assert.equal(report.combatAreaId, 'forest')
    assert.ok((report.combatKills ?? 0) > 0)
    assert.ok((report.combatXpGained ?? 0) > 0)
    assert.ok((report.stonesGained ?? 0) > 0)
    assert.ok((report.gearFound ?? 0) > 0)
    assert.ok((report.gearAutoSalvaged ?? 0) > 0)
    await worker.deactivate()
    assert.deepEqual(worker.refusals, [])
  })

  test('worker new actions remain opsDisguise-clean', async () => {
    const host = mockHost({
      storage: {},
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'statusBar.update': { ok: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const setOps = (await worker.request('game.action', {
      type: 'settings.update',
      patch: { opsDisguise: true, autoSalvageTier: 'common' }
    })) as { ok: boolean; snapshot: { player: { settings: { autoSalvageTier: string } } } }
    assert.equal(setOps.ok, true)
    assert.equal(setOps.snapshot.player.settings.autoSalvageTier, 'common')

    const equipped = (await worker.request('game.action', {
      type: 'armory.equipBest'
    })) as { ok: boolean; message?: string }
    assert.equal(equipped.ok, true)
    assert.equal(/[\u4e00-\u9fff]/.test(equipped.message ?? ''), false)

    const autoGrid = (await worker.request('game.action', {
      type: 'armory.autoBuildGrid',
      strategy: 'tank'
    })) as { ok: boolean; message?: string }
    assert.equal(autoGrid.ok, true)
    assert.equal(/[\u4e00-\u9fff]/.test(autoGrid.message ?? ''), false)
    await worker.deactivate()
    assert.deepEqual(worker.refusals, [])
  })
})
