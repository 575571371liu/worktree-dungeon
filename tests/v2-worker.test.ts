import { assert, describe, test } from 'orca/testing'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { JsonValue, OrcaWorkerApi } from 'orca/worker'
import { WEAPONS } from '../src/content/weapons'
import { ALLIES } from '../src/v2/content/allies'
import { RAIDS } from '../src/v2/content/raids'
import { SUMMONS } from '../src/v2/content/summons'
import { createV2State } from '../src/v2/engine/initial'
import {
  BACKUP_PREFIX,
  KEY_BATTLE,
  KEY_HISTORY,
  KEY_PLAYER,
  KEY_ROSTER,
  loadV2Shards,
  validateV2Save,
  saveV2Shards
} from '../src/worker/persistence'
import activate, { deactivate, V2WorkerRuntime } from '../src/worker/main'

type MockHarness = {
  orca: OrcaWorkerApi
  store: Map<string, JsonValue>
  handlers: Map<string, (input?: unknown) => Promise<unknown>>
  events: Map<string, Array<(payload: unknown) => void>>
  hooks: Map<string, Array<(event: unknown, next: () => unknown) => unknown>>
  posted: Array<{ event: string; payload: unknown }>
  statusUpdates: Array<{ id: string; text: string; tooltip?: string }>
  workspaces: Array<{
    id: string
    kind: 'worktree' | 'folder'
    name: string
    branch: string | null
    path: string
    status?: { state: 'working' | 'permission' | 'done' | 'active' | 'inactive' }
  }>
}

function createMockOrca(initialStore?: Record<string, JsonValue>): MockHarness {
  const store = new Map<string, JsonValue>(Object.entries(initialStore ?? {}))
  const handlers = new Map<string, (input?: unknown) => Promise<unknown>>()
  const events = new Map<string, Array<(payload: unknown) => void>>()
  const hooks = new Map<string, Array<(event: unknown, next: () => unknown) => unknown>>()
  const posted: Array<{ event: string; payload: unknown }> = []
  const statusUpdates: Array<{ id: string; text: string; tooltip?: string }> = []
  const workspaces: MockHarness['workspaces'] = []

  const orca = {
    api: 1,
    grantedCapabilities: ['workspace:read', 'agent:read', 'storage:own', 'settings:own'],
    log() {},
    commands: { register: () => ({ dispose() {} }) },
    events: {
      on(name: string, fn: (payload: unknown) => void) {
        const list = events.get(name) ?? []
        list.push(fn)
        events.set(name, list)
        return { dispose() {} }
      }
    },
    hooks: {
      on(name: string, fn: (event: unknown, next: () => unknown) => unknown) {
        const list = hooks.get(name) ?? []
        list.push(fn)
        hooks.set(name, list)
        return { dispose() {} }
      }
    },
    panels: {
      handle(name: string, fn: (input?: unknown) => Promise<unknown>) {
        handlers.set(name, fn)
        return { dispose() {} }
      },
      post(event: string, payload: unknown) {
        posted.push({ event, payload })
      }
    },
    storage: {
      async get(key: string) {
        return store.get(key)
      },
      async set(key: string, value: JsonValue) {
        store.set(key, value)
      },
      async delete(key: string) {
        store.delete(key)
      },
      async list(prefix = '') {
        return Array.from(store.entries())
          .filter(([k]) => k.startsWith(prefix))
          .map(([key, value]) => ({ key, size: JSON.stringify(value).length }))
      }
    },
    settings: {
      async get() { return undefined },
      async set() {},
      onDidChange: () => ({ dispose() {} })
    },
    secrets: {
      async get() { return undefined },
      async set() {},
      async delete() {}
    },
    host: {
      workspaces: {
        async list() {
          return { workspaces, truncated: false }
        }
      },
      ui: {
        statusBar: {
          async update(id: string, patch: { text: string; tooltip?: string }) {
            statusUpdates.push({ id, text: patch.text, tooltip: patch.tooltip })
          }
        }
      }
    }
  } as unknown as OrcaWorkerApi

  return { orca, store, handlers, events, hooks, posted, statusUpdates, workspaces }
}

function collectFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...collectFiles(p))
    else out.push(p)
  }
  return out
}

const CJK_RE = /[\u4e00-\u9fff]/
const BANNED_TERMS = [
  '灵根', '修为', '练气', '筑基', '金丹', '元婴', '化神', '道心', '灵气', '法宝',
  '飞升', '炼丹', '仙骨', '道果', '功法', '灵田', '宗门', '客卿', '秘境',
  '根性', '幻影', '援护', '浑身', '背水', '坚守', '进境', '与伤', '攻刃',
  '守护', '技巧', '满豆', '延豆', '重力', '血锁特动', '终突', '坠饰', '百六',
  '金月', '银月', '铜月', '方阵', '老王'
]

describe('v2 worker & persistence', () => {
  test('4-shard persistence ignores v1 keys and caps corrupt backups at 3', async () => {
    const mock = createMockOrca({
      'player:v1': { schemaVersion: 1, gold: 999999 } as unknown as JsonValue,
      [KEY_PLAYER]: '{bad json' as unknown as JsonValue,
      [KEY_ROSTER]: { schemaVersion: 1 } as unknown as JsonValue,
      [KEY_BATTLE]: { schemaVersion: 99 } as unknown as JsonValue,
      [KEY_HISTORY]: 'corrupt' as unknown as JsonValue
    })
    const loaded = await loadV2Shards(mock.orca.storage, 1000, 42)
    assert.equal(loaded.recovered.length, 4)
    assert.equal(loaded.state.player.schemaVersion, 2)
    assert.equal(loaded.state.player.gold, 0)
    const backups = Array.from(mock.store.keys()).filter((k) => k.startsWith(BACKUP_PREFIX))
    assert.ok(backups.length <= 3)

    await saveV2Shards(mock.orca.storage, loaded.state, 2000)
    for (const k of [KEY_PLAYER, KEY_ROSTER, KEY_BATTLE, KEY_HISTORY]) {
      const val = mock.store.get(k) as Record<string, unknown>
      assert.equal(val.schemaVersion, 2)
    }
  })

  test('RPCs handle actions, export/import validation, and reset', async () => {
    const mock = createMockOrca()
    await activate(mock.orca)
    try {
      const stateRes = (await mock.handlers.get('state.get')!()) as Record<string, unknown>
      assert.equal(stateRes.schemaVersion, 2)

      const catRes = (await mock.handlers.get('catalog.get')!()) as {
        weapons: unknown[]
        classes: unknown[]
        allies: unknown[]
        summons: unknown[]
        raids: unknown[]
      }
      assert.equal(catRes.weapons.length, WEAPONS.length)
      assert.ok(catRes.weapons.length >= 66)
      assert.equal(catRes.classes.length, 12)
      assert.equal(catRes.allies.length, 36)
      assert.equal(catRes.summons.length, 14)
      assert.equal(catRes.raids.length, 32)
      const lordRaid = (catRes.raids as Array<{ id: string; staminaCost: number; drops: { materialChance: number } }>).find((r) => r.id === 'lord')!
      assert.equal(lordRaid.staminaCost, 4)
      assert.equal(lordRaid.drops.materialChance, 0.75)
      const shop = (catRes as unknown as { medalShop: Array<{ id: string }> }).medalShop
      assert.ok(shop.some((x) => x.id === 'bronze_tonic') && shop.some((x) => x.id === 'dust_tonic'))

      const drink = (await mock.handlers.get('action.dispatch')!({ type: 'stamina.drink' })) as {
        ok: boolean
        state: { player: { stamina: { current: number; max: number }; materials: Record<string, number> } }
      }
      assert.equal(drink.ok, true)
      assert.equal(drink.state.player.stamina.current, 150)
      assert.equal(drink.state.player.materials.stamina_tonic, 1)

      const startRes = (await mock.handlers.get('action.dispatch')!({
        type: 'raid.start',
        raidId: 'tutorial'
      })) as { ok: boolean; state: { battle: { activeRaidId: string | null; logs: unknown[] } } }
      assert.equal(startRes.ok, true)
      assert.equal(startRes.state.battle.activeRaidId, 'tutorial')
      assert.ok(startRes.state.battle.logs.length >= 1)

      const stopRes = (await mock.handlers.get('action.dispatch')!({
        type: 'raid.stop'
      })) as { ok: boolean; state: { battle: { activeRaidId: string | null } } }
      assert.equal(stopRes.ok, true)
      assert.equal(stopRes.state.battle.activeRaidId, null)

      const exported = (await mock.handlers.get('save.export')!()) as Record<string, unknown>
      assert.equal(exported.schemaVersion, 2)

      // Invalid import (negative gold) rejected with zero side effects
      const badPayload = JSON.parse(JSON.stringify(exported))
      badPayload.player.gold = -5
      const badRes = (await mock.handlers.get('save.import')!({
        raw: JSON.stringify(badPayload)
      })) as { ok: boolean }
      assert.equal(badRes.ok, false)

      // Invalid import (v1 schemaVersion) rejected
      const badVer = JSON.parse(JSON.stringify(exported))
      badVer.schemaVersion = 1
      const badVerRes = (await mock.handlers.get('save.import')!({
        raw: JSON.stringify(badVer)
      })) as { ok: boolean }
      assert.equal(badVerRes.ok, false)

      // Valid import succeeds
      const goodPayload = JSON.parse(JSON.stringify(exported))
      goodPayload.player.gold = 777
      const goodRes = (await mock.handlers.get('save.import')!({
        raw: JSON.stringify(goodPayload)
      })) as { ok: boolean; state: { player: { gold: number } } }
      assert.equal(goodRes.ok, true)
      assert.equal(goodRes.state.player.gold, 777)

      // Reset restores fresh state
      const resetRes = (await mock.handlers.get('save.reset')!()) as {
        ok: boolean
        state: { player: { gold: number } }
      }
      assert.equal(resetRes.ok, true)
      assert.equal(resetRes.state.player.gold, 0)
    } finally {
      await deactivate()
    }
  })

  test('300 weapons + 6 presets + full codex fits within byte budgets', async () => {
    const mock = createMockOrca()
    const runtime = new V2WorkerRuntime(mock.orca)
    const state = createV2State(Date.now(), 7)
    state.roster.weapons = Array.from({ length: 300 }, (_, i) => [
      `w${i}`,
      WEAPONS[i % WEAPONS.length].id,
      5,
      20,
      'attack',
      10,
      null,
      null
    ])
    state.roster.allies = ALLIES.map((a) => [a.id, 1, 0, 0])
    state.roster.summons = SUMMONS.map((s) => [s.id, 3])
    state.history.codex = {
      weapons: WEAPONS.map((w) => w.id),
      allies: ALLIES.map((a) => a.id),
      summons: SUMMONS.map((s) => s.id),
      bosses: RAIDS.map((r) => r.id)
    }
    state.battle.raidClears = Object.fromEntries(RAIDS.map((r, i) => [r.id, i + 1]))
    state.battle.tribulationLayer = 25
    state.battle.tribulationBestLayer = 30
    state.player.materials = {
      basic: 100,
      lord_core: 50,
      dragon_core: 30,
      weapon_scrap: 999,
      awakening_stone: 50,
      gem_core: 20,
      stamina_tonic: 999
    }
    state.player.stamina = { current: 249, max: 200, regenCarryMs: 179999 }
    runtime.state = state
    const playerBytes = Buffer.byteLength(JSON.stringify(state.player), 'utf8')
    const syncBytes = Buffer.byteLength(JSON.stringify(runtime.buildStatePayload()), 'utf8')
    console.log(`[v2 full state] v2:player=${playerBytes}B, state.sync=${syncBytes}B`)
    assert.ok(playerBytes < 16384, `v2:player exceeded 16 KiB: ${playerBytes}B`)
    assert.ok(syncBytes < 32768, `state.sync exceeded 32 KiB: ${syncBytes}B`)
  })

  test('worktree aura, agent chest reward, and sleep status bar', async () => {
    const mock = createMockOrca()
    mock.workspaces.push(
      { id: 'wt1', kind: 'worktree', name: 'feat-a', branch: 'feat-a', path: '/tmp/wt1' },
      { id: 'wt2', kind: 'worktree', name: 'feat-b', branch: 'feat-b', path: '/tmp/wt2' },
      { id: 'wt3', kind: 'worktree', name: 'feat-c', branch: 'feat-c', path: '/tmp/wt3' }
    )
    await activate(mock.orca)
    try {
      const st = (await mock.handlers.get('state.get')!()) as {
        aura: number
        activeWorktreeCount: number
      }
      assert.equal(st.activeWorktreeCount, 3)
      assert.equal(st.aura, 0.4)

      const listeners = mock.events.get('agent.status.changed') ?? []
      for (const fn of listeners) {
        fn({ workspaceId: 'wt1', paneId: 'p1', status: 'done', outcome: 'success', durationMs: 35000 })
      }
      const afterChest = (await mock.handlers.get('state.get')!()) as {
        player: { focusChests: number }
      }
      assert.equal(afterChest.player.focusChests, 1)

      await mock.handlers.get('action.dispatch')!({ type: 'sleep.set', sleeping: true })
      const lastBar = mock.statusUpdates[mock.statusUpdates.length - 1]
      assert.equal(lastBar.text, '')
    } finally {
      await deactivate()
    }
  })

  test('opsDisguise leaks zero CJK characters in status, catalog, logs and actions', async () => {
    const mock = createMockOrca()
    await activate(mock.orca)
    try {
      const toggle = (await mock.handlers.get('action.dispatch')!({
        type: 'settings.set',
        settings: { opsDisguise: true }
      })) as { ok: boolean; message: string }
      assert.equal(toggle.ok, true)
      assert.ok(!CJK_RE.test(toggle.message), `CJK leaked in toggle msg: ${toggle.message}`)

      const lastBar = mock.statusUpdates[mock.statusUpdates.length - 1]
      assert.ok(!CJK_RE.test(lastBar.text), `CJK leaked in status bar: ${lastBar.text}`)

      const start = (await mock.handlers.get('action.dispatch')!({
        type: 'raid.start',
        raidId: 'tutorial'
      })) as { ok: boolean; message: string; state: { battle: { logs: Array<{ ops: string }> } } }
      assert.ok(!CJK_RE.test(start.message), `CJK leaked in start msg: ${start.message}`)
      for (const log of start.state.battle.logs) {
        assert.ok(!CJK_RE.test(log.ops), `CJK leaked in battle log ops: ${log.ops}`)
      }

      const cat = (await mock.handlers.get('catalog.get')!()) as {
        weaponSeries: Array<{ opsName: string }>
        weapons: Array<{ opsName: string }>
        classes: Array<{ opsName: string }>
        allies: Array<{ opsName: string }>
        summons: Array<{ opsName: string }>
        raids: Array<{ opsName: string }>
        crops: Array<{ opsName: string }>
        medalShop: Array<{ opsName: string }>
        stages: Array<{ ops: string }>
      }
      for (const arr of [cat.weaponSeries, cat.weapons, cat.classes, cat.allies, cat.summons, cat.raids, cat.crops, cat.medalShop]) {
        for (const item of arr) {
          assert.ok(!CJK_RE.test(item.opsName), `CJK leaked in catalog opsName: ${item.opsName}`)
        }
      }
      for (const s of cat.stages) {
        assert.ok(!CJK_RE.test(s.ops), `CJK leaked in stage ops: ${s.ops}`)
      }
    } finally {
      await deactivate()
    }
  })

  test('terminology regression scan across src/ and src/panel/', () => {
    const files = collectFiles('src')
    assert.ok(files.length > 0)
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      for (const term of BANNED_TERMS) {
        assert.ok(!text.includes(term), `Banned term "${term}" found in ${file}`)
      }
    }
  })
})

describe('legacy class experience compatibility',()=>{
 test('imports old saves and rejects invalid class experience',()=>{
  const state=createV2State(0,1)
  const old=JSON.parse(JSON.stringify(state));delete old.player.classXp
  const result=validateV2Save(old,0)
  assert.equal(result.ok,true)
  if(result.ok) assert.deepEqual(result.state.player.classXp,{})
  old.player.classXp={novice:-1}
  assert.equal(validateV2Save(old,0).ok,false)
 })
 test('allyXp, ally.uncap, ally.awake and 0.5x battleSpeed round-trip through save export/import', async ()=>{
  const mock = createMockOrca()
  await activate(mock.orca)
  try {
   const exported = (await mock.handlers.get('save.export')!()) as ReturnType<typeof createV2State>
   exported.player.gold = 3000
   exported.player.materials.weapon_scrap = 30
   exported.player.materials.awakening_fragment = 10
   exported.player.allyXp = { aria: 45 }
   exported.player.settings.battleSpeed = 0.5
   const imp = (await mock.handlers.get('save.import')!({ raw: JSON.stringify(exported) })) as { ok: boolean }
   assert.equal(imp.ok, true)

   const uncapRes = (await mock.handlers.get('action.dispatch')!({ type: 'ally.uncap', allyId: 'aria' })) as { ok: boolean }
   assert.equal(uncapRes.ok, true)
   const awakeRes = (await mock.handlers.get('action.dispatch')!({ type: 'ally.awake', allyId: 'aria' })) as { ok: boolean }
   assert.equal(awakeRes.ok, true)

   const exported2 = (await mock.handlers.get('save.export')!()) as ReturnType<typeof createV2State>
   const aria = exported2.roster.allies.find((a) => a[0] === 'aria')!
   assert.equal(aria[2], 1)
   assert.equal(aria[3], 1)
   assert.equal(exported2.player.allyXp?.aria, 45)
   assert.equal(exported2.player.settings.battleSpeed, 0.5)

   // Reject invalid allyXp on import
   const bad = JSON.parse(JSON.stringify(exported2))
   bad.player.allyXp = { unknown_ally: 10 }
   assert.equal(validateV2Save(bad, 0).ok, false)
  } finally {
   await deactivate()
  }
 })
})

describe('legacy saves without stamina',()=>{
 test('import fills stamina from rank and stays within byte budgets',()=>{
  const state=createV2State(0,1)
  state.player.rank=26
  const old=JSON.parse(JSON.stringify(state));delete old.player.stamina
  const result=validateV2Save(old,0)
  assert.equal(result.ok,true)
  if(result.ok){
   assert.deepEqual(result.state.player.stamina,{current:150,max:150,regenCarryMs:0})
   assert.ok(Buffer.byteLength(JSON.stringify(result.state.player),'utf8')<16384)
   const sync=new V2WorkerRuntime(createMockOrca().orca);sync.state=result.state
   assert.ok(Buffer.byteLength(JSON.stringify(sync.buildStatePayload()),'utf8')<32768)
  }
  const bad=JSON.parse(JSON.stringify(state));bad.player.stamina={current:-1,max:100}
  assert.equal(validateV2Save(bad,0).ok,false)
  const over=JSON.parse(JSON.stringify(state));over.player.rank=1;over.player.stamina={current:5000,max:9999,regenCarryMs:0}
  const clamped=validateV2Save(over,0)
  assert.equal(clamped.ok,true)
  if(clamped.ok)assert.deepEqual(clamped.state.player.stamina,{current:100+50,max:100,regenCarryMs:0})
 })
 test('worker routes work completion and focus into stamina and tonic purchases',async()=>{
  const mock=createMockOrca()
  await activate(mock.orca)
  try{
   const exported=(await mock.handlers.get('save.export')!()) as ReturnType<typeof createV2State>
   exported.player.stamina={current:20,max:100,regenCarryMs:0}
   exported.player.medals.bronze=2
   const imp=(await mock.handlers.get('save.import')!({raw:JSON.stringify(exported)})) as {ok:boolean}
   assert.equal(imp.ok,true)
   for(const fn of mock.events.get('agent.status.changed')??[])fn({workspaceId:'wt1',paneId:'p1',status:'done',outcome:'success',durationMs:35000})
   const buy=(await mock.handlers.get('action.dispatch')!({type:'shop.buy',id:'bronze_tonic'})) as {ok:boolean;state:{player:{materials:Record<string,number>}}}
   assert.equal(buy.ok,true)
   assert.equal(buy.state.player.materials.stamina_tonic,4)
  }finally{
   await deactivate()
  }
 })
})
