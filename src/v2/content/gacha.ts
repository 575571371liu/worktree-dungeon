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

export type ShopItemDef = {
  id: string
  name: string
  opsName: string
  currency: 'bronze' | 'silver' | 'gold' | 'stardust'
  cost: number
  material?: string
  amount?: number
  weaponId?: string
  focusChests?: number
  potions?: { green: number; blue: number }
}

export const MEDAL_SHOP: readonly ShopItemDef[] = [
  // Bronze medals
  { id: 'bronze_scrap', name: '武器碎片包 (×15)', opsName: 'Scrap pack (x15)', currency: 'bronze', cost: 3, material: 'weapon_scrap', amount: 15 },
  { id: 'bronze_potions', name: '药水补给包 (绿3蓝1)', opsName: 'Rx pack (G3/B1)', currency: 'bronze', cost: 2, potions: { green: 3, blue: 1 } },
  { id: 'bronze_tonic', name: '体力药剂 (×2)', opsName: 'Energy pack (x2)', currency: 'bronze', cost: 2, material: 'stamina_tonic', amount: 2 },
  { id: 'bronze_chest', name: '专注宝箱 (×1)', opsName: 'Focus crate (x1)', currency: 'bronze', cost: 15, focusChests: 1 },
  // Silver medals
  { id: 'awakening_stone', name: '觉醒石', opsName: 'Upgrade token', currency: 'silver', cost: 2, material: 'awakening_stone', amount: 1 },
  { id: 'silver_gem_core', name: '词条核心', opsName: 'Mod core', currency: 'silver', cost: 3, material: 'gem_core', amount: 1 },
  { id: 'silver_chest', name: '专注宝箱 (×1)', opsName: 'Focus crate (x1)', currency: 'silver', cost: 5, focusChests: 1 },
  // Gold medals
  { id: 'weapon_stone', name: '万能武器突破石', opsName: 'Weapon upgrade token', currency: 'gold', cost: 1, material: 'weapon_stone', amount: 1 },
  { id: 'summon_stone', name: '万能召唤突破石', opsName: 'Summon upgrade token', currency: 'gold', cost: 1, material: 'summon_stone', amount: 1 },
  { id: 'legend_weapon', name: '传说武器', opsName: 'Legend asset', currency: 'gold', cost: 5, weaponId: 'primal_spear' },
  // Stardust shop (Endless Dungeon sink)
  { id: 'dust_tonic', name: '星尘换体力药剂 (×3)', opsName: 'Dust -> Energy (x3)', currency: 'stardust', cost: 25, material: 'stamina_tonic', amount: 3 },
  { id: 'dust_chest', name: '星尘换专注宝箱 (×1)', opsName: 'Dust -> Crate (x1)', currency: 'stardust', cost: 50, focusChests: 1 },
  { id: 'dust_awake_frag', name: '觉醒碎屑包 (×5)', opsName: 'Tune frag (x5)', currency: 'stardust', cost: 30, material: 'awakening_fragment', amount: 5 },
  { id: 'dust_gem_core', name: '星尘换词条核心', opsName: 'Dust -> Mod core', currency: 'stardust', cost: 80, material: 'gem_core', amount: 1 },
  { id: 'dust_weapon_stone', name: '星尘换万能武器突破石', opsName: 'Dust -> Wpn token', currency: 'stardust', cost: 120, material: 'weapon_stone', amount: 1 }
] as const
