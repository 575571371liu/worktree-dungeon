import fs from 'node:fs'
import path from 'node:path'
import { assert, describe, test } from 'orca/testing'
import { buildGridV2, type WeaponInstanceV2 } from '../src/engine/grid-v2'
import { WEAPONS } from '../src/content/weapons'
import { CLASSES } from '../src/v2/content/classes'
import { ALLIES, getAllyCombatKit } from '../src/v2/content/allies'
import { SUMMONS } from '../src/v2/content/summons'
import { RAIDS, ENDLESS_AFFIXES } from '../src/v2/content/raids'
import {
  getAllySprite,
  getBossSprite,
  getCampIconSprite,
  getClassSprite,
  getConsumableSprite,
  getFarmPlotSprite,
  getRankBadgeSprite,
  getSkillSprite,
  getSubPartSprite,
  getSummonSprite,
  getWeaponSprite
} from '../src/panel/assets-map.js'
import {
  MAT_LABELS,
  BUFF_LABELS,
  SERIES_FALLBACK,
  analyzeSquadForRaid,
  awakePathLabel,
  buffLabel,
  buffTip,
  currencyLabel,
  endlessAffixLabel,
  esc,
  findDropSources,
  fmtNum,
  formatCropYield,
  formatGridDelta,
  formatSharedBonus,
  formatSkillBrief,
  formatSkillEffects,
  formatSummonBrief,
  formatWeaponStats,
  gemLabel,
  labelOf,
  matLabel,
  pct,
  renderPips,
  seriesLabel,
  simulateGridMetrics,
  tr
} from '../src/panel/catalog.js'

const CJK = /[\u4e00-\u9fff]/

describe('panel catalog & frontend-backend parity', () => {
  test('simulateGridMetrics matches buildGridV2 across stars, skills, awakenings, gems, mastery and type_boost', () => {
    const weaponById = new Map(WEAPONS.map((w) => [w.id, w]))
    const weapons: WeaponInstanceV2[] = [
      ['w1', 'fire_lord_sword', 4, 15, 'attack', 6, null, null],
      ['w2', 'lord2_sword', 3, 12, 'defense', 5, null, null],
      ['w3', 'mastery_sword', 2, 10, null, 0, null, null],
      ['w4', 'type_sword', 1, 8, 'multi', 4, null, null],
      ['w5', 'ultimate_sword', 5, 20, null, 0, 'highHp', 'cap'],
      ['w6', 'ancient_fire_sword', 3, 10, null, 0, null, null],
      ['w7', 'relic_sword', 2, 10, null, 0, null, null]
    ]
    const aura = { normal: 1.2, lord: 1.4, elemental: 0.5 }
    const partyUnitKinds = [['sword', 'axe'], ['sword'], ['sword'], ['staff']] as const

    const backend = buildGridV2(weapons, aura, { partyUnitKinds })
    const frontend = simulateGridMetrics(weapons, weaponById, aura, partyUnitKinds)

    const approx = (a: number, b: number, label: string) => {
      assert.ok(Math.abs(a - b) < 1e-6, `${label} mismatch: frontend=${a} vs backend=${b}`)
    }
    approx(frontend.attack, backend.attack, 'attack')
    approx(frontend.normal, backend.normal, 'normal')
    approx(frontend.lord, backend.lord, 'lord')
    approx(frontend.relic, backend.relic, 'relic')
    approx(frontend.highHp, backend.highHp, 'highHp')
    approx(frontend.lowHp, backend.lowHp, 'lowHp')
    approx(frontend.crit, backend.crit, 'crit')
    approx(frontend.hp, backend.hp, 'hp')
    approx(frontend.cap, backend.cap, 'cap')
    approx(frontend.trueDamage, backend.trueDamage, 'trueDamage')
    approx(frontend.double, backend.double, 'double')
    approx(frontend.triple, backend.triple, 'triple')
    approx(frontend.echo, backend.echo, 'echo')
  })

  test('formatGridDelta formats positive and negative deltas cleanly in zh and ops modes', () => {
    const before = { attack: 1000, lord: 0.2, normal: 0.1, relic: 0, crit: 0.1, cap: 0.05, hp: 0.1, trueDamage: 0 }
    const after = { attack: 1250, lord: 0.35, normal: 0.05, relic: 0.1, crit: 0.1, cap: 0.1, hp: 0.1, trueDamage: 500 }
    const zh = formatGridDelta(before, after, false)
    const ops = formatGridDelta(before, after, true)
    assert.ok(zh.some((d: { sign: string; text: string }) => d.sign === 'pos' && d.text.includes('攻+250')))
    assert.ok(zh.some((d: { sign: string; text: string }) => d.sign === 'neg' && d.text.includes('常规-5%')))
    assert.equal(ops.some((d: { text: string }) => CJK.test(d.text)), false)
  })

  test('analyzeSquadForRaid detects mono-element, dispel, hits/hitShield, burst and AOE sustain checks', () => {
    const catalog = {
      weapons: WEAPONS,
      classes: CLASSES,
      allies: ALLIES.map((a) => ({ ...a, kit: getAllyCombatKit(a.id) }))
    }
    const mixedPreset = {
      classId: 'novice',
      allyIds: ['aria', 'borin', 'celia'],
      _mainhandElement: 'fire'
    }
    const towerRaid = RAIDS.find((r) => r.id === 'trial_tower_guardian')!
    const towerChecks = analyzeSquadForRaid(mixedPreset, towerRaid, { double: 0.1, triple: 0.05, echo: 0 }, catalog, false)
    assert.ok(towerChecks.some((c: { tone: string }) => c.tone === 'bad'))

    const monoPreset = {
      classId: 'arch_chronomancer',
      allyIds: ['aria', 'gwen', 'ignis_bard'],
      _mainhandElement: 'fire'
    }
    const monoChecks = analyzeSquadForRaid(monoPreset, towerRaid, { double: 0.5, triple: 0.4, echo: 0.2 }, catalog, true)
    assert.ok(monoChecks.some((c: { tone: string; text: string }) => c.tone === 'good' && c.text.includes('Mono-elem')))
    assert.equal(monoChecks.some((c: { text: string }) => CJK.test(c.text)), false)

    const ultRaid = RAIDS.find((r) => r.id === 'ultimate')!
    const ultChecks = analyzeSquadForRaid(mixedPreset, ultRaid, { double: 0, triple: 0, echo: 0 }, catalog, false)
    assert.ok(ultChecks.some((c: { text: string }) => c.text.includes('段')))
  })

  test('findDropSources locates raids dropping materials, weapons and summons sorted by tier', () => {
    const lordCoreRaids = findDropSources('material', 'lord_core', RAIDS)
    assert.equal(lordCoreRaids.length, 6)
    assert.equal(lordCoreRaids[0].tier, 1)

    const baneSources = findDropSources('weapon', 'fire_bane', RAIDS)
    assert.ok(baneSources.some((r: { id: string }) => r.id === 'trial_fire'))

    const summonSources = findDropSources('summon', 'lord_fire', RAIDS)
    assert.equal(summonSources.length, 1)
    assert.equal(summonSources[0].id, 'lord')
  })

  test('all catalog formatters produce valid output with zero CJK leaks in ops mode', () => {
    assert.equal(esc('<a&"b">'), '&lt;a&amp;&quot;b&quot;&gt;')
    assert.equal(pct(0.234), '23%')
    assert.equal(fmtNum(1500000), '1.50M')
    assert.equal(fmtNum(25400), '25.4K')
    assert.equal(renderPips(2, 3), '●●○')
    assert.equal(tr(true, '中文', 'ASCII'), 'ASCII')
    assert.equal(labelOf(WEAPONS[0], true, 'fb'), WEAPONS[0].opsName)

    for (const key of Object.keys(MAT_LABELS)) {
      assert.equal(CJK.test(matLabel(key, true)), false)
    }
    for (const key of Object.keys(BUFF_LABELS)) {
      assert.equal(CJK.test(buffLabel(key, true)), false)
      assert.equal(CJK.test(buffTip(key, true)), false)
      assert.ok(buffTip(key, false).length > 0)
    }
    for (const key of Object.keys(SERIES_FALLBACK)) {
      assert.equal(CJK.test(seriesLabel(key, null, true)), false)
    }
    for (const cur of ['bronze', 'silver', 'gold', 'stardust']) {
      assert.equal(CJK.test(currencyLabel(cur, true)), false)
      assert.ok(currencyLabel(cur, false).length > 0)
    }
    for (let layer = 1; layer <= 5; layer++) {
      assert.equal(CJK.test(endlessAffixLabel(layer, ENDLESS_AFFIXES, true)), false)
    }
    for (const w of WEAPONS) {
      assert.equal(CJK.test(formatWeaponStats(w.stats, true)), false)
    }
    for (const c of CLASSES) {
      assert.equal(CJK.test(formatSharedBonus(c.shared, true)), false)
      for (const sk of c.skills) {
        assert.equal(CJK.test(formatSkillEffects(sk.effects, true)), false)
        assert.equal(CJK.test(formatSkillBrief(sk.effects, true)), false)
      }
    }
    for (const s of SUMMONS) {
      assert.equal(CJK.test(formatSummonBrief(s, 3, true)), false)
    }
    for (const p of ['attack', 'defense', 'multi']) {
      assert.equal(CJK.test(awakePathLabel(p, true)), false)
      assert.ok(awakePathLabel(p, false).length > 0)
    }
    for (const gm of ['highHp', 'lowHp', 'perTurn', 'lowHpDefense', 'cap']) {
      assert.equal(CJK.test(gemLabel(gm, true)), false)
      assert.ok(gemLabel(gm, false).length > 0)
    }
    assert.equal(CJK.test(formatCropYield({ durationMs: 600000, output: 'green', amount: 1 }, true)), false)
    assert.equal(CJK.test(formatCropYield({ durationMs: 1800000, output: 'awakening_fragment', amount: 1 }, true)), false)
    assert.ok(formatCropYield({ durationMs: 600000, output: 'green', amount: 1 }, false).includes('绿药'))
  })

  test('assets-map resolves all classes, allies, summons, raids, weapons, skills, farm plots and badges to real PNG files', () => {
    const panelDir = path.resolve(process.cwd(), 'src/panel')
    const verify = (rel: string, ctx: string) => {
      assert.ok(typeof rel === 'string' && rel.startsWith('assets/') && rel.endsWith('.png'), `invalid asset path for ${ctx}: ${rel}`)
      const full = path.join(panelDir, rel)
      assert.ok(fs.existsSync(full), `missing PNG on disk for ${ctx}: ${full}`)
    }
    for (const c of CLASSES) {
      verify(getClassSprite(c.id), `class:${c.id}`)
      for (const sk of c.skills) verify(getSkillSprite(sk), `classSkill:${c.id}/${sk.id}`)
    }
    for (const a of ALLIES) {
      verify(getAllySprite(a.id, a.element), `ally:${a.id}`)
      for (const sk of a.skills) verify(getSkillSprite(sk), `allySkill:${a.id}/${sk.id}`)
    }
    for (const s of SUMMONS) verify(getSummonSprite(s.id, s.element), `summon:${s.id}`)
    for (const r of RAIDS) {
      verify(getBossSprite(r.id, r.element), `raid:${r.id}`)
      for (const sp of r.subParts || []) verify(getSubPartSprite(sp.id, sp.role), `subPart:${r.id}/${sp.id}`)
    }
    for (const w of WEAPONS) verify(getWeaponSprite(w.id, w.series, w.kind, w.rarity), `weapon:${w.id}`)
    for (const k of ['green', 'blue', 'tonic', 'chest', 'gold', 'stardust']) verify(getConsumableSprite(k), `consumable:${k}`)
    for (const plot of [
      { cropId: '', progressMs: 0 },
      { cropId: 'green_herb', progressMs: 1000 },
      { cropId: 'green_herb', progressMs: 600000 },
      { cropId: 'blue_herb', progressMs: 1200000 },
      { cropId: 'awake_flower', progressMs: 1800000 }
    ]) {
      verify(getFarmPlotSprite(plot), `farm:${plot.cropId || 'empty'}:${plot.progressMs}`)
    }
    for (let st = 0; st <= 6; st++) verify(getRankBadgeSprite(st), `rankBadge:${st}`)
    for (const area of ['forge', 'vault', 'gacha', 'farm', 'codex']) verify(getCampIconSprite(area), `camp:${area}`)
  })
})
