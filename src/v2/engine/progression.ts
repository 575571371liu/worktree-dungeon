import { getProgression, type Stage } from '../../engine/progression'
import type { V2PlayerState } from '../protocol'
export function updateRaidProgress(player:V2PlayerState,clears:Record<string,number>):void {
 const distinct=(ids:string[])=>ids.filter(id=>(clears[id]??0)>0).length
 player.unlockedStage=getProgression({level:player.rank,tutorialCleared:!!clears.tutorial,t1Clears:distinct(['lord']),dragonCleared:!!clears.dragon,t3Clears:distinct(['lord_advanced']),ancientClears:distinct(['ancient']),t5Clears:distinct(['ultimate']),unlockedStage:player.unlockedStage as Stage}).stage
}
