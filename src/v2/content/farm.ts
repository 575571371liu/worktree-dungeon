export const CROPS = [
 {id:'green_herb',name:'急救草',opsName:'Green crop',durationMs:600000,output:'green',amount:1},
 {id:'blue_herb',name:'蓝露草',opsName:'Blue crop',durationMs:1200000,output:'blue',amount:1},
 {id:'awake_flower',name:'觉醒花',opsName:'Upgrade crop',durationMs:1800000,output:'awakening_fragment',amount:1}
] as const
export const CROP_BY_ID = Object.fromEntries(CROPS.map(x=>[x.id,x])) as Record<string,typeof CROPS[number]>
