import { ALLIES } from './allies'
import { SUMMONS } from './summons'
export const GACHA_RATES = { normal:{ssr:.03,sr:.15,r:.82}, double:{ssr:.06,sr:.15,r:.79} } as const
export const PICK_IDS = [...ALLIES.filter(x=>x.rarity==='ssr').map(x=>x.id),...SUMMONS.map(x=>x.id)]
export const MEDAL_SHOP = [
 {id:'weapon_stone',name:'万能武器突破石',opsName:'Weapon upgrade token',currency:'gold',cost:1,material:'weapon_stone'},
 {id:'summon_stone',name:'万能召唤突破石',opsName:'Summon upgrade token',currency:'gold',cost:1,material:'summon_stone'},
 {id:'awakening_stone',name:'觉醒石',opsName:'Upgrade token',currency:'silver',cost:2,material:'awakening_stone'},
 {id:'legend_weapon',name:'传说武器',opsName:'Legend asset',currency:'gold',cost:5,weaponId:'primal_spear'}
] as const
