import { error } from './errors'
import { buildGridV2, type GridAura, type GridV2 } from '../../engine/grid-v2'
import { WEAPON_BY_ID } from '../../content/weapons'
import { ALLY_BY_ID } from '../content/allies'
import { CLASS_BY_ID } from '../content/classes'
import { SUMMON_BY_ID } from '../content/summons'
import type { V2PlayerState,V2RosterState,V2UnitRuntime } from '../protocol'
export function buildParty(player:V2PlayerState, roster:V2RosterState): { units:V2UnitRuntime[]; grid:GridV2; aura:GridAura } {
 const preset=roster.presets[roster.activePresetIndex]
 if (!preset || !CLASS_BY_ID[preset.classId] || preset.gridUids.length!==9 || preset.mainSummonIds.length!==2 || preset.subSummonIds.length!==4 || preset.allyIds.length!==3) throw error('Invalid preset')
 if (!preset.mainhandUid) throw error('Main weapon required')
 const summonIds=[...preset.mainSummonIds,...preset.subSummonIds].filter((x):x is string=>x!==null);if(new Set(summonIds).size!==summonIds.length)throw error('Invalid preset')
 const ids=[preset.mainhandUid,...preset.gridUids].filter((x):x is string=>x!==null)
 if (ids.length>10 || new Set(ids).size!==ids.length) throw error('Invalid grid')
 const weapons=ids.map(id=>{const weapon=roster.weapons.find(w=>w[0]===id); if(!weapon) throw error('Weapon is not owned'); return weapon})
 if (weapons[0] && !CLASS_BY_ID[preset.classId].weaponKinds.includes(WEAPON_BY_ID[weapons[0][1]].kind)) throw error('Invalid main weapon')
 const aura:GridAura={normal:0,lord:0,elemental:0}
 for(const id of preset.mainSummonIds) if(id) { const owned=roster.summons.find(s=>s[0]===id); if(!owned||!SUMMON_BY_ID[id]) throw error('Summon is not owned'); const a=SUMMON_BY_ID[id].aura; const mult=1+(owned[1]??0)*.1; aura.normal+=(a.normal??0)*mult; aura.lord+=(a.lord??0)*mult; aura.elemental+=(a.elemental??0)*mult }
 const grid=buildGridV2(weapons,aura)
 let bonusHp=0,bonusAttack=0
 for(const id of preset.subSummonIds) if(id) { if(!roster.summons.some(s=>s[0]===id)||!SUMMON_BY_ID[id]) throw error('Summon is not owned'); const sub=SUMMON_BY_ID[id].sub; grid.cap+=sub.cap??0; bonusHp+=sub.hp??0; bonusAttack+=sub.attack??0 }
 for(const [id,level] of Object.entries(player.classLevels)) if(level>=20) { const shared=CLASS_BY_ID[id]?.shared; bonusHp+=shared?.hp??0; bonusAttack+=shared?.attack??0; grid.cap+=shared?.cap??0 }
 const create=(id:string,hp:number,attack:number,element:V2UnitRuntime['element'],chargeMax:number):V2UnitRuntime=>({id,element,hp:Math.round(hp*(1+grid.hp+bonusHp)),maxHp:Math.round(hp*(1+grid.hp+bonusHp)),attack:Math.round((attack+grid.attack)*(1+bonusAttack)),charge:0,chargeMax,skillCds:[0,0,0],guard:false,taunt:0,endure:0,evade:0,shield:0,debuffs:[]})
 const element=weapons[0]?WEAPON_BY_ID[weapons[0][1]].element:'fire'
 const units=[create(preset.classId,2500,400,element,100)]
 if(preset.allyIds.length!==3 || new Set(preset.allyIds).size!==3) throw error('Three distinct allies are required')
 for(const id of preset.allyIds) { if(!id || !roster.allies.some(a=>a[0]===id) || !ALLY_BY_ID[id]) throw error('Ally is not owned'); const a=ALLY_BY_ID[id]; units.push(create(id,a.hp,a.attack,a.element,a.chargeMax)) }
 return {units,grid,aura}
}
