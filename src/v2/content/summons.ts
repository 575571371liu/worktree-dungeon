import type { ElementType } from '../../content/elements'
import type { SkillEffect } from './classes'
export type SummonDef = { id:string; name:string; opsName:string; element:ElementType; aura:{ normal?:number; lord?:number; elemental?:number }; sub:{ cap?:number; hp?:number; attack?:number }; cooldown:number; effects:SkillEffect[] }
export const SUMMONS: readonly SummonDef[] = [
 ...(['fire','water','earth','wind','light','dark'] as const).map((element,i) => ({id:`lord_${element}`,name:['火焰领主','潮汐领主','山岩领主','疾风领主','曙光领主','暮影领主'][i],opsName:`Lord node ${element}`,element,aura:{lord:1.4},sub:{attack:.03},cooldown:7,effects:[{kind:'damage' as const,amount:3}]})),
 {id:'common',name:'星辰巨兽',opsName:'Common node',element:'light',aura:{normal:1.5},sub:{hp:.1},cooldown:8,effects:[{kind:'shield',amount:500,target:'all'}]},
 {id:'advantage',name:'破晓巨兽',opsName:'Advantage node',element:'dark',aura:{elemental:1.4},sub:{cap:.1},cooldown:8,effects:[{kind:'dispel',amount:1}]}
]
export const SUMMON_BY_ID = Object.fromEntries(SUMMONS.map(x=>[x.id,x])) as Record<string,SummonDef>
