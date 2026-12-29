import { assert, describe, test } from 'orca/testing'
import { ELEMENTS, elementMultiplier } from '../src/content/elements'
import { WEAPONS } from '../src/content/weapons'
import { buildGridV2, chargeForHits, gridMultipliers, resolveGridHit, rollNormalHits, softCap, type GridV2, type WeaponInstanceV2 } from '../src/engine/grid-v2'
import { getProgression, type ProgressFacts } from '../src/engine/progression'

const aura = { normal: 0, lord: 0, elemental: 0 }
const grid: GridV2 = { attack: 0, normal: .1, lord: .2, relic: .3, highHp: .4, lowHp: .5, lowHpDefense: 0, elemental: .1, perTurn: .1, crit: 1, hp: 0, cap: 0, trueDamage: 10, double: 0, triple: 0, echo: 0, seraphicElements: ['fire'] }
const facts: ProgressFacts = { level: 1, tutorialCleared: false, t1Clears: 0, dragonCleared: false, t3Clears: 0, ancientClears: 0, t5Clears: 0 }

describe('v2 foundation', () => {
  test('element cycle and content cover all series', () => {
    assert.equal(ELEMENTS.length, 6)
    assert.equal(elementMultiplier('fire', 'wind'), 1.5)
    assert.equal(elementMultiplier('wind', 'fire'), .75)
    assert.equal(elementMultiplier('light', 'dark'), 1.5)
    assert.equal(elementMultiplier('dark', 'light'), 1.5)
    assert.equal(elementMultiplier('earth', 'fire'), 1)
    assert.equal(new Set(WEAPONS.map(w => w.series)).size, 11)
  })
  test('seven separate factors and damage ordering', () => {
    const factors = gridMultipliers(grid, 'fire', 'wind', .5, 2, aura, true)
    assert.equal(factors.length, 7)
    assert.deepEqual(factors, [1.1, 1.2, 1.3, 1.1, 1.125, 1.7000000000000002, 1.5])
    assert.equal(softCap(200, 100), 105)
    const result = resolveGridHit(grid, { baseDamage: 100000, attacker: 'fire', defender: 'wind', hpRatio: .5, turn: 2, aura, kind: 'normal', critRoll: .999, cap: 100 })
    const raw = 100000 * factors.reduce((a, b) => a * b, 1)
    assert.equal(result, softCap(raw, 100) * 1.23 + 10)
    assert.equal(gridMultipliers(grid, 'fire', 'water', 1, 1, aura, true)[6], 1)
    const waterHit = { baseDamage: 100, attacker: 'water' as const, defender: 'fire' as const, hpRatio: 1, turn: 1, aura, kind: 'normal' as const, critRoll: 0, cap: 100000 }
    assert.equal(resolveGridHit(grid, waterHit), resolveGridHit({ ...grid, seraphicElements: [] }, waterHit))
  })
  test('instance bounds, aura, and attack charge', () => {
    const w: WeaponInstanceV2 = ['w1', 'lord2_sword', 0, 1, null, 0, null, null]
    const g = buildGridV2([w], { normal: 0, lord: 4, elemental: 0 })
    assert.equal(g.crit, 1)
    assert.equal(chargeForHits(1), 10)
    assert.equal(chargeForHits(2), 22)
    assert.equal(chargeForHits(3), 37)
    assert.equal(rollNormalHits({ ...g, triple: 1 }, .99), 3)
    assert.throws(() => buildGridV2([w, w], aura))
  })
  test('stage progression opens cumulative modules and previews', () => {
    const examples: ProgressFacts[] = [facts, { ...facts, level: 5 }, { ...facts, t1Clears: 1 }, { ...facts, level: 25 }, { ...facts, t3Clears: 2 }, { ...facts, ancientClears: 2 }, { ...facts, t5Clears: 1 }]
    examples.forEach((example, i) => {
      const result = getProgression(example)
      assert.equal(result.stage, i)
      assert.equal(result.next === null, i === 6)
      assert.ok(result.modules.includes('battle'))
    })
    assert.equal(getProgression({ ...facts, unlockedStage: 5 }).stage, 5)
  })
})
