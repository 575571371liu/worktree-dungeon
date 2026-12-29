import { POOL_ALLIES } from './allies'
import { SUMMONS } from './summons'

export const GACHA_RATES = {
  normal: { ssr: 0.03, sr: 0.15, r: 0.82 },
  double: { ssr: 0.06, sr: 0.15, r: 0.79 }
} as const

// Only non-legendary pool SSR allies and summons can be picked (200-pull pity).
export const PICK_IDS = [
  ...POOL_ALLIES.filter((x) => x.rarity === 'ssr').map((x) => x.id),
  ...SUMMONS.map((x) => x.id)
]

export const MEDAL_SHOP = [
  { id: 'weapon_stone', name: '万能武器突破石', opsName: 'Weapon upgrade token', currency: 'gold', cost: 1, material: 'weapon_stone' },
  { id: 'summon_stone', name: '万能召唤突破石', opsName: 'Summon upgrade token', currency: 'gold', cost: 1, material: 'summon_stone' },
  { id: 'awakening_stone', name: '觉醒石', opsName: 'Upgrade token', currency: 'silver', cost: 2, material: 'awakening_stone' },
  { id: 'legend_weapon', name: '传说武器', opsName: 'Legend asset', currency: 'gold', cost: 5, weaponId: 'primal_spear' }
] as const
