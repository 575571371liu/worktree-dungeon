import { CROP_BY_ID } from '../content/farm'
import type { V2PlayerState } from '../protocol'
export function advanceFarm(player:V2PlayerState,dtMs:number,focusBonus=0):V2PlayerState {
 const p=JSON.parse(JSON.stringify(player)) as V2PlayerState
 if(p.sleeping||dtMs<=0)return p
 for(const plot of p.farm){const crop=CROP_BY_ID[plot.cropId];if(!crop)continue;const total=plot.progressMs+dtMs*(1+Math.max(0,focusBonus)),count=Math.floor(total/crop.durationMs);plot.progressMs=total%crop.durationMs;if(crop.output==='green'||crop.output==='blue')p.potionPool[crop.output]+=count*crop.amount;else p.materials[crop.output]=(p.materials[crop.output]??0)+count*crop.amount}return p
}
