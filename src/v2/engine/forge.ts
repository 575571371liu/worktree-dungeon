import { error } from './errors'
import { WEAPON_BY_ID } from '../../content/weapons'
import type { WeaponInstanceV2 } from '../../engine/grid-v2'
import type { V2PlayerState,V2RosterState } from '../protocol'
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v)) as T
export function addWeapon(player:V2PlayerState,roster:V2RosterState,weapon:WeaponInstanceV2,tier:'r'|'sr'|'ssr'='ssr'):{player:V2PlayerState;roster:V2RosterState;salvaged:boolean}{const p=clone(player),r=clone(roster);if(!WEAPON_BY_ID[weapon[1]]||r.weapons.some(w=>w[0]===weapon[0]))throw error('Invalid weapon');const filter=p.settings.autoSalvageTier,salvaged=r.weapons.length>=300||filter==='sr'&&tier!=='ssr'||filter==='r'&&tier==='r';if(salvaged)p.materials.weapon_scrap=(p.materials.weapon_scrap??0)+1;else r.weapons.push(weapon);return {player:p,roster:r,salvaged}}
export function forgeWeapon(player:V2PlayerState,roster:V2RosterState,uid:string,action:{kind:'star';material:string}|{kind:'skill'}|{kind:'awake';path:'attack'|'defense'|'multi'}|{kind:'gem';slot:2|3;gem:string}):{player:V2PlayerState;roster:V2RosterState}{const p=clone(player),r=clone(roster),w=r.weapons.find(x=>x[0]===uid);if(!w)throw error('Weapon unavailable');const consume=(id:string,n:number)=>{if((p.materials[id]??0)<n)throw error('Insufficient materials');p.materials[id]-=n}
 if(action.kind==='star'){if(w[2]>=5)throw error('Maximum star');const dupe=r.weapons.find(x=>x[0]===action.material&&x[1]===w[1]&&x[0]!==uid);if(dupe){if(r.presets.some(pre=>pre.mainhandUid===dupe[0]||pre.gridUids.includes(dupe[0])))throw error('Weapon is equipped');r.weapons=r.weapons.filter(x=>x[0]!==dupe[0])}else {if(action.material!=='weapon_stone'&&action.material!=='weapon_scrap')throw error('Invalid material');consume(action.material,action.material==='weapon_stone'?1:(w[2]+1)*10)}w[2]++}
 else if(action.kind==='skill'){if(w[3]>=20)throw error('Maximum skill level');consume('weapon_scrap',w[3]);w[3]++}
 else if(action.kind==='awake'){if(w[5]>=10||w[4]&&w[4]!==action.path)throw error('Invalid awakening');consume('awakening_stone',w[5]+1);w[4]=action.path;w[5]++}
 else {if(WEAPON_BY_ID[w[1]].series!=='ultimate')throw error('Invalid weapon');if(action.slot===2){if(!['highHp','lowHp','perTurn','lowHpDefense'].includes(action.gem))throw error('Invalid gem');consume('gem_core',1);w[6]=action.gem as WeaponInstanceV2[6]}else{if(action.gem!=='cap')throw error('Invalid gem');consume('gem_core',1);w[7]='cap'}}return {player:p,roster:r}}
export function salvageWeapon(player:V2PlayerState,roster:V2RosterState,uid:string):{player:V2PlayerState;roster:V2RosterState;scrap:number;gold:number}{
 const p=clone(player),r=clone(roster),w=r.weapons.find(x=>x[0]===uid);if(!w)throw error('Weapon unavailable')
 if(r.presets.some(pre=>pre.mainhandUid===uid||pre.gridUids.includes(uid)))throw error('Weapon is equipped')
 r.weapons=r.weapons.filter(x=>x[0]!==uid)
 const scrap=1+w[2]+Math.floor((w[3]-1)/3),gold=20+w[2]*15
 p.materials.weapon_scrap=(p.materials.weapon_scrap??0)+scrap
 p.gold+=gold
 return {player:p,roster:r,scrap,gold}
}
export function autoGrid(roster:V2RosterState,mode:'dps'|'crit'|'tank'|'ougi'):V2RosterState{const r=clone(roster),p=r.presets[r.activePresetIndex];if(!p)throw error('Invalid preset');const score=(w:WeaponInstanceV2)=>{const d=WEAPON_BY_ID[w[1]],s=d.stats;return d.attack+(mode==='crit'?(s.crit??0)*2000:mode==='tank'?((s.hp??0)+(s.lowHpDefense??0))*1500:mode==='ougi'?(s.cap??0)*1000:((s.normal??0)+(s.lord??0)+(s.relic??0))*1000)};p.gridUids=r.weapons.filter(w=>w[0]!==p.mainhandUid).sort((a,b)=>score(b)-score(a)).slice(0,9).map(w=>w[0]);while(p.gridUids.length<9)p.gridUids.push(null);return r}
