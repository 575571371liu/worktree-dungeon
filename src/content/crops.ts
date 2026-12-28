export type CropDef = {
  id: string
  name: string
  opsName: string
  seedItemId: string
  harvestItemId: string
  levelReq: number
  growTarget: number // natural +2/min, focus rain +6/30s
  baseYield: number
  xp: number
  seedPrice: number
}

export const CROPS: CropDef[] = [
  {
    id: 'crimson_berry',
    name: '浆果',
    opsName: 'cron_berry',
    seedItemId: 'seed_crimson_berry',
    harvestItemId: 'crimson_berry',
    levelReq: 1,
    growTarget: 16,
    baseYield: 3,
    xp: 18,
    seedPrice: 5
  },
  {
    id: 'gold_rice',
    name: '黄金小麦',
    opsName: 'cron_rice',
    seedItemId: 'seed_gold_rice',
    harvestItemId: 'gold_rice',
    levelReq: 5,
    growTarget: 28,
    baseYield: 3,
    xp: 32,
    seedPrice: 12
  },
  {
    id: 'rejuv_herb',
    name: '治疗草药',
    opsName: 'cron_herb',
    seedItemId: 'seed_rejuv_herb',
    harvestItemId: 'rejuv_herb',
    levelReq: 12,
    growTarget: 36,
    baseYield: 2,
    xp: 52,
    seedPrice: 22
  },
  {
    id: 'turtle_melon',
    name: '铁皮南瓜',
    opsName: 'cron_melon',
    seedItemId: 'seed_turtle_melon',
    harvestItemId: 'turtle_melon',
    levelReq: 18,
    growTarget: 52,
    baseYield: 2,
    xp: 80,
    seedPrice: 40
  }
]

export const CROP_BY_ID: Record<string, CropDef> = Object.fromEntries(CROPS.map((c) => [c.id, c]))
export const FARM_PLOT_COUNT = 9
export const FARM_GOLEM_COST = 300
export const CROP_ADJACENCY_CYCLE = ['crimson_berry', 'gold_rice', 'rejuv_herb', 'turtle_melon'] as const
