import { error } from './errors'
import type { V2State } from '../protocol'
import { RAID_BY_ID } from '../content/raids'
import { advanceFarm } from './farm'
import { startRaidBattle, stepBattleTick, pushBattleLog } from './battle'
import { addWeapon } from './forge'
import { grantPlayerAndClassXp, updateRaidProgress } from './progression'
export function resolveOffline(state:V2State,elapsedMs:number,auraSpeedBonus:number,rng:()=>number,now:number):V2State {
 const s=JSON.parse(JSON.stringify(state)) as V2State,ms=Math.max(0,Math.min(elapsedMs,12*60*60*1000));if(s.player.sleeping||ms===0)return s;s.player=advanceFarm(s.player,ms,auraSpeedBonus)
 const id=s.battle.activeRaidId;if(!id){s.player.lastOfflineReport={elapsedMs:ms,simulations:0,wins:0,clears:0,zh:'后台补给已更新。',ops:'Background supplies updated.'};return s}
 const raid=RAID_BY_ID[id];if(!raid)throw error('Raid unavailable')
 let wins=0,totalSimMs=0,simulations=0,greenUsed=0,blueUsed=0
 const stepMs=Math.max(400,Math.round(1000/(1+Math.max(0,auraSpeedBonus))))
 for(let i=0;i<3;i++){let p=JSON.parse(JSON.stringify(s.player)),r=JSON.parse(JSON.stringify(s.roster)),b=JSON.parse(JSON.stringify(s.battle));p.settings.battleSpeed=1;if(i>0||!b.boss||b.result)({player:p,battle:b}=startRaidBattle(p,r,b,id,rng));const beforeGreen=p.potionPool.green+b.potionsLeft.green,beforeBlue=p.potionPool.blue+b.potionsLeft.blue;b.faEnabled=true;b.turnTimerMs=0;let simMs=0;while(!b.result&&b.turn<=60&&simMs<180000){const next=stepBattleTick(p,r,b,stepMs,auraSpeedBonus,rng,now);p=next.player;r=next.roster;b=next.battle;simMs+=stepMs}simulations++;totalSimMs+=Math.max(stepMs,simMs);greenUsed+=beforeGreen-p.potionPool.green-b.potionsLeft.green;blueUsed+=beforeBlue-p.potionPool.blue-b.potionsLeft.blue;if(b.result==='won')wins++}
 let attempts=Math.floor(ms/(totalSimMs/simulations+1500));const availableGreen=s.player.potionPool.green+s.battle.potionsLeft.green,availableBlue=s.player.potionPool.blue+s.battle.potionsLeft.blue;if(greenUsed>0)attempts=Math.min(attempts,Math.floor(availableGreen*simulations/greenUsed));if(blueUsed>0)attempts=Math.min(attempts,Math.floor(availableBlue*simulations/blueUsed));const clears=Math.floor(attempts*wins/simulations);const take=(kind:'green'|'blue',amount:number)=>{const held=Math.min(s.battle.potionsLeft[kind],amount);s.battle.potionsLeft[kind]-=held;s.player.potionPool[kind]-=amount-held};take('green',Math.min(availableGreen,Math.ceil(attempts*greenUsed/simulations)));take('blue',Math.min(availableBlue,Math.ceil(attempts*blueUsed/simulations)))
 if(clears){for(let i=0;i<clears;i++)grantPlayerAndClassXp(s.player,s.roster.presets[s.roster.activePresetIndex]?.classId,raid.xp);s.player.gold+=raid.gold*clears;s.player.materials[raid.drops.material]=(s.player.materials[raid.drops.material]??0)+raid.drops.amount*clears;const existing=s.battle.raidClears[id]??0;s.battle.raidClears[id]=existing+clears;updateRaidProgress(s.player,s.battle.raidClears);for(let i=0;i<clears;i++)if(rng()<raid.drops.chance){let uid=`offline_${id}_${existing+i+1}`;while(s.roster.weapons.some(w=>w[0]===uid))uid+='x';({player:s.player,roster:s.roster}=addWeapon(s.player,s.roster,[uid,raid.drops.weaponId,0,1,null,0,null,null],'sr'))}}
 s.player.lastOfflineReport={elapsedMs:ms,simulations,wins,clears,zh:wins?'离线战斗已结算。':'当前队伍未能通关该副本。',ops:wins?'Offline runs settled.':'The current setup did not clear the run.'};pushBattleLog(s.battle,now,`离线结算：通关 ${clears} 次`,`Offline settled: ${clears} clears`,clears>0?'good':'info');return s
}
