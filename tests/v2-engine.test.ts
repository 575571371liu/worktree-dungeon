import { assert,describe,test } from 'orca/testing'
import { readdirSync,readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { V2State } from '../src/v2/protocol'
import { startRaidBattle,castUnitSkill,executeBattleTurn,getDropRateMultiplier,stepBattleTick,toggleGuardUnit,useBattlePotion,regenStamina,computeEffectiveMaterialChance } from '../src/v2/engine/battle'
import { buildGridV2 } from '../src/engine/grid-v2'
import { addWeapon,advanceLegendary,craftWeapon,forgeWeapon,autoGrid,salvageAllWeapons,starSummon } from '../src/v2/engine/forge'
import { buildParty } from '../src/v2/engine/party'
import { ELEMENTS, WEAPON_KINDS } from '../src/content/elements'
import { WEAPONS } from '../src/content/weapons'
import { pullGacha,pickGacha } from '../src/v2/engine/gacha'
import { advanceFarm } from '../src/v2/engine/farm'
import { workAura,addFocusMinutes,awardAgentChest,archiveFocus } from '../src/v2/engine/work-aura'
import { resolveOffline } from '../src/v2/engine/offline'
import { applyV2Action,dispatchV2Action,stepV2Tick } from '../src/v2/engine/reducer'
import { CLASSES } from '../src/v2/content/classes'
import { ALLIES, LEGENDARY_ALLIES, POOL_ALLIES } from '../src/v2/content/allies'
import { PICK_IDS } from '../src/v2/content/gacha'
import { SUMMONS } from '../src/v2/content/summons'
import { getEndlessScaling, getRaidMaterialChance, getRaidStaminaCost, RAID_BY_ID, RAIDS } from '../src/v2/content/raids'
import { MEDAL_SHOP } from '../src/v2/content/gacha'
import { createV2State } from '../src/v2/engine/initial'
import { getMaxStamina } from '../src/v2/protocol'
import { WEAPON_BY_ID } from '../src/content/weapons'
import { classXpNeededForLevel, grantPlayerAndClassXp, updateRaidProgress, xpNeededForRank } from '../src/v2/engine/progression'
const random=()=>.99
function initial():V2State {const preset={name:'A',classId:'novice',mainhandUid:'sword',gridUids:Array(9).fill(null),mainSummonIds:Array(2).fill(null),subSummonIds:Array(4).fill(null),allyIds:['aria','borin','celia']};return {
 player:{schemaVersion:2,rank:1,xp:0,classLevels:{},classXp:{},materials:{weapon_scrap:100,awakening_stone:100,gem_core:2},gold:0,stardust:0,medals:{bronze:0,silver:0,gold:0},focusChests:300,doubleRateCharge:0,doubleRatePullsLeft:0,pityPickCount:0,potionPool:{green:10,blue:10},farm:Array.from({length:4},()=>({cropId:'green_herb',progressMs:0})),settings:{opsDisguise:false,autoSalvageTier:'off',holdOugi:false,faEnabled:false},sleeping:false,unlockedStage:6,lastOfflineReport:null,lastSavedAt:0},
 roster:{schemaVersion:2,weapons:[['sword','starter_sword',0,1,null,0,null,null]],presets:Array.from({length:6},()=>JSON.parse(JSON.stringify(preset))),activePresetIndex:0,allies:[['aria',1,0,0],['borin',1,0,0],['celia',1,0,0]],summons:[],legendaryProgress:{}},
 battle:{schemaVersion:2,activeRaidId:null,tribulationLayer:0,tribulationBestLayer:0,raidClears:{},rngSeed:1,turn:0,turnTimerMs:0,respawnMs:0,faEnabled:false,holdOugi:false,guardAllQueued:false,potionsLeft:{green:0,blue:0},boss:null,units:[],summonCds:[],pendingOmen:null,triggeredHpMarks:[],result:null},history:{schemaVersion:2,records:[],codex:{weapons:[],allies:[],summons:[],bosses:[]}}
}}
function started(id='tutorial'):V2State {const s=initial();({player:s.player,battle:s.battle}=startRaidBattle(s.player,s.roster,s.battle,id,random));return s}
describe('v2 engine',()=>{
 test('seed tables and bilingual labels cover intended roster',()=>{assert.equal(CLASSES.length,12);assert.equal(POOL_ALLIES.length,30);assert.equal(LEGENDARY_ALLIES.length,6);assert.equal(ALLIES.length,36);assert.equal(SUMMONS.length,14);assert.equal(RAIDS.length,32);for(const item of [...CLASSES,...ALLIES,...SUMMONS,...RAIDS])assert.ok(!/[\u3400-\u9fff]/.test(item.opsName))})
 test('four independent units, bounded potions and manual tick',()=>{const s=started(),original=JSON.stringify(s);assert.equal(s.battle.units.length,4);assert.deepEqual(s.battle.potionsLeft,{green:2,blue:1});const next=stepBattleTick(s.player,s.roster,s.battle,30000,0,random,0);assert.equal(next.battle.turn,1);assert.equal(JSON.stringify(s),original);s.battle.units[1].hp=100;const out=useBattlePotion(s.player,s.battle,'green',1,0);assert.ok(out.battle.units[1].hp>100);assert.equal(out.battle.units[0].hp,s.battle.units[0].hp);out.battle.boss!.noPotion=1;assert.throws(()=>useBattlePotion(out.player,out.battle,'green',1,0))})
 test('defense and hold charge change the manual turn',()=>{const s=started('lord');s.battle.holdOugi=true;s.battle.units[0].charge=100;const guarded=toggleGuardUnit(s.battle,0);guarded.units[0].taunt=2;const out=executeBattleTurn(s.player,s.roster,guarded,()=>0,0);assert.equal(out.battle.units[0].charge,100);assert.equal(out.battle.units[0].maxHp-out.battle.units[0].hp,186)})
 test('skill effects cap debuffs and apply delay and lengthening',()=>{const s=started('lord');s.roster.presets[0].classId='shadow';s.battle.units[0].id='shadow';s.battle.boss!.charge=2;let b=castUnitSkill(s.battle,s.roster,0,0,random,0);assert.equal(b.boss!.charge,1);b=castUnitSkill(b,s.roster,0,1,random,0);assert.equal(b.boss!.chargeMax,4);b.boss!.defenseDown=.4;b=castUnitSkill(b,s.roster,0,2,random,0);assert.equal(b.boss!.defenseDown,.5);assert.equal(b.boss!.attackDown,.2)})
 test('fatal damage can leave one hp and evasion blocks a hit',()=>{const s=started('lord');s.battle.units[1].taunt=2;s.battle.units[1].hp=1;s.battle.units[1].endure=1;let out=executeBattleTurn(s.player,s.roster,s.battle,()=>0,0);assert.equal(out.battle.units[1].hp,1);assert.equal(out.battle.units[1].endure,0);out.battle.units[1].evade=1;out=executeBattleTurn(out.player,out.roster,out.battle,()=>0,0);assert.equal(out.battle.units[1].hp,1);assert.equal(out.battle.units[1].evade,0)})
 test('omen can be cancelled by hits before it fires',()=>{const s=started('lord');s.battle.pendingOmen={id:'lord_charge',kind:'charge',cancelRule:{kind:'hits',target:4},damage:9999,hits:1,progress:0};s.battle.boss!.charge=3;const hp=s.battle.units.map(u=>u.hp);const out=executeBattleTurn(s.player,s.roster,s.battle,random,0);assert.equal(out.battle.pendingOmen,null);assert.ok(out.battle.boss!.vulnerable>0);assert.ok(out.battle.units.some((u,i)=>u.hp===hp[i]))})
 test('weapon growth, gem restrictions, grid selection and overflow',()=>{let s=initial();let out=forgeWeapon(s.player,s.roster,'sword',{kind:'star',material:'weapon_scrap'});assert.equal(out.roster.weapons[0][2],1);out=forgeWeapon(out.player,out.roster,'sword',{kind:'awake',path:'attack'});assert.equal(out.roster.weapons[0][5],1);assert.throws(()=>forgeWeapon(out.player,out.roster,'sword',{kind:'gem',slot:3,gem:'cap'}));s.roster.weapons.push(['ultimate','ultimate_sword',0,1,null,0,null,null]);out=forgeWeapon(s.player,s.roster,'ultimate',{kind:'gem',slot:3,gem:'cap'});assert.equal(out.roster.weapons[1][7],'cap');assert.ok(autoGrid(out.roster,'dps').presets[0].gridUids.includes('ultimate'));while(s.roster.weapons.length<300)s.roster.weapons.push([`w${s.roster.weapons.length}`,'starter_sword',0,1,null,0,null,null]);const drop=addWeapon(s.player,s.roster,['extra','starter_sword',0,1,null,0,null,null]);assert.equal(drop.roster.weapons.length,300);assert.equal(drop.salvaged,true)})
 test('ten pull guarantee, duplicates, permanent pick and focus charge',()=>{let s=initial();const ten=pullGacha(s.player,s.roster,10,random);assert.equal(ten.results.filter(x=>x.rarity!=='r').length,1);assert.ok(ten.player.medals.bronze>0);s.player=addFocusMinutes(s.player,360);assert.equal(s.player.doubleRatePullsLeft,40);assert.equal(s.player.doubleRateCharge,0);s.player.pityPickCount=250;const pick=pickGacha(s.player,s.roster,'elena');assert.equal(pick.player.pityPickCount,50);assert.ok(pick.roster.allies.some(a=>a[0]==='elena'));assert.ok(pick.roster.weapons.some(w=>w[1]==='primal_spear'))})
 test('farm and focus rewards run without altering inputs',()=>{const s=initial(),p=advanceFarm(s.player,600000,0);assert.equal(p.potionPool.green,14);assert.equal(s.player.potionPool.green,10);assert.equal(workAura(3),.4);assert.equal(awardAgentChest(s.player,'success',30000).focusChests,301);const archived=archiveFocus(s.player,s.history,'tree',20,1);assert.equal(archived.player.stardust,20);assert.equal(archived.history.records.length,1)})
 test('offline simulation caps time and weak teams get no clears',()=>{const s=started('genesis');s.battle.units.forEach(u=>{u.hp=1;u.attack=1});s.player.potionPool={green:0,blue:0};s.battle.potionsLeft={green:0,blue:0};const out=resolveOffline(s,24*3600000,0,random,0);assert.equal(out.player.lastOfflineReport!.elapsedMs,12*3600000);assert.equal(out.player.lastOfflineReport!.clears,0);assert.equal(out.battle.raidClears.genesis??0,0)})
 test('reducer advances seed deterministically and sleeping stops ticks',()=>{const s=started('lord');const a=applyV2Action(s,{type:'battle.turn'},0),b=applyV2Action(s,{type:'battle.turn'},0);assert.deepEqual(a,b);assert.ok(a.battle.rngSeed!==s.battle.rngSeed);a.player.sleeping=true;assert.deepEqual(stepV2Tick(a,100000,0,0),a)})
 test('revive, cleanse and dispel operate on the battle state',()=>{const s=started('lord');s.battle.units[1].hp=0;s.battle.units[0].debuffs=['burn'];s.battle.boss!.buffs=['boost'];let b=castUnitSkill(s.battle,s.roster,3,2,random,0);assert.ok(b.units[1].hp>0);b=castUnitSkill(b,s.roster,3,1,random,0);assert.equal(b.units[0].debuffs.length,0);s.roster.presets[0].classId='sage';b.units[0].id='sage';b=castUnitSkill(b,s.roster,0,2,random,0);assert.equal(b.boss!.buffs.length,0)})
 test('offline winning samples earn rewards',()=>{const s=started();const out=resolveOffline(s,3600000,0,random,0);assert.ok(out.player.lastOfflineReport!.wins>0);assert.ok(out.player.lastOfflineReport!.clears>0);assert.ok(out.player.gold>0)})
 test('content and new source avoid restricted text and ops text stays English',()=>{const roots=['src/v2','src/content/elements.ts','src/content/weapons.ts','src/engine/progression.ts','src/engine/grid-v2.ts'];const files=(path:string):string[]=>{try{return readdirSync(path).flatMap(name=>files(join(path,name)))}catch{return [path]}};const banned=['根性','幻影','援护','浑身','背水','坚守','进境','与伤','攻刃','守护','技巧','满豆','延豆','重力','血锁特动','终突','坠饰','百六','金月','银月','铜月','方阵','老王','练气','筑基','金丹','元婴','化神','灵矿开采','丹鼎炼丹','道果池','聚灵光环','机缘宝匣','渡劫飞升','仙骨','血色禁地','仙族玉简'];for(const path of roots.flatMap(files)){const text=readFileSync(path,'utf8');for(const term of banned)assert.ok(!text.includes(term));assert.ok(!text.includes('Math.random'))}for(const c of CLASSES)for(const skill of c.skills)assert.ok(!/[\u3400-\u9fff]/.test(skill.opsName));for(const ally of ALLIES)for(const skill of ally.skills)assert.ok(!/[\u3400-\u9fff]/.test(skill.opsName));for(const raid of RAIDS)for(const omen of [raid.chargeOmen,...raid.hpTriggers.map(t=>t.omen)])assert.ok(!/[\u3400-\u9fff]/.test(omen.opsName))})

 test('burst chain and dispel satisfy their declared warning rules',()=>{let s=started('lord');s.battle.units.forEach(u=>u.charge=100);s.battle.pendingOmen={id:'x',kind:'charge',cancelRule:{kind:'burstChain',target:2},damage:10000,hits:1,progress:0};let out=executeBattleTurn(s.player,s.roster,s.battle,random,0);assert.equal(out.battle.pendingOmen,null);assert.ok(out.battle.boss!.vulnerable>0);s=started('lord');s.battle.units[0].id='sage';s.battle.boss!.buffs=['boost'];s.battle.pendingOmen={id:'x',kind:'hp',cancelRule:{kind:'dispel',target:1},damage:10000,hits:1,progress:0};s.battle=castUnitSkill(s.battle,s.roster,0,2,random,0);out=executeBattleTurn(s.player,s.roster,s.battle,random,0);assert.ok(out.battle.boss!.vulnerable>0)})
 test('potions cannot be spent beyond battle allowance',()=>{let s=started('lord');for(let i=0;i<2;i++){s.battle.units[0].hp=1;({player:s.player,battle:s.battle}=useBattlePotion(s.player,s.battle,'green',0,0))}s.battle.units[0].hp=1;assert.throws(()=>useBattlePotion(s.player,s.battle,'green',0,0));s.battle.units[1].hp=1;({player:s.player,battle:s.battle}=useBattlePotion(s.player,s.battle,'blue',undefined,0));assert.throws(()=>useBattlePotion(s.player,s.battle,'blue',undefined,0))})
 test('double rate uses the intended threshold and decreases once per pull',()=>{let s=initial();s.player.doubleRatePullsLeft=1;let n=0;const rolls=()=>n++%2===0?.04:0;const first=pullGacha(s.player,s.roster,1,rolls);assert.equal(first.results[0].rarity,'ssr');assert.equal(first.player.doubleRatePullsLeft,0);n=0;const second=pullGacha(first.player,first.roster,1,rolls);assert.equal(second.results[0].rarity,'sr')})

 test('weapon library covers all series, elements, kinds with unique IDs and ASCII opsName',()=>{
  assert.ok(WEAPONS.length>=66,`Expected >=66 weapons, got ${WEAPONS.length}`)
  assert.equal(new Set(WEAPONS.map(w=>w.id)).size,WEAPONS.length)
  assert.equal(new Set(WEAPONS.map(w=>w.series)).size,11)
  assert.equal(new Set(WEAPONS.map(w=>w.element)).size,ELEMENTS.length)
  assert.equal(new Set(WEAPONS.map(w=>w.kind)).size,WEAPON_KINDS.length)
  for(const w of WEAPONS){
   assert.ok(!/[\u3400-\u9fff]/.test(w.opsName),`CJK in weapon opsName: ${w.id} -> ${w.opsName}`)
   assert.ok(w.attack>0)
  }
  for(const raid of RAIDS){
   assert.ok(raid.dropPool && raid.dropPool.length>0,`Raid ${raid.id} missing dropPool`)
   for(const entry of raid.dropPool!){
    assert.ok(WEAPONS.some(w=>w.id===entry.weaponId),`Unknown drop weapon ${entry.weaponId} in ${raid.id}`)
   }
  }
 })

 test('forge.craft enforces stage, materials, inventory cap and bypasses autoSalvageTier',()=>{
  let s=initial()
  s.player.gold=1000
  s.player.materials={lord_core:5,dragon_core:5}
  s.player.settings.autoSalvageTier='sr'
  s.player.unlockedStage=1
  assert.throws(()=>craftWeapon(s.player,s.roster,'fire_bane'))
  s.player.unlockedStage=2
  assert.throws(()=>craftWeapon({...s.player,materials:{}},s.roster,'fire_bane'))
  assert.throws(()=>craftWeapon({...s.player,gold:0},s.roster,'fire_bane'))
  const crafted=applyV2Action(s,{type:'forge.craft',weaponId:'fire_bane'},0)
  assert.equal(crafted.roster.weapons.length,2)
  assert.ok(crafted.roster.weapons.some(w=>w[1]==='fire_bane'))
  assert.ok(crafted.history.codex.weapons.includes('fire_bane'))
  assert.equal(crafted.player.gold,750)
  while(s.roster.weapons.length<300)s.roster.weapons.push([`fill_${s.roster.weapons.length}`,'starter_sword',0,1,null,0,null,null])
  assert.throws(()=>craftWeapon(s.player,s.roster,'fire_bane'))
 })

 test('forge.salvageAll protects equipped, upgraded, and higher rarity weapons',()=>{
  let s=initial()
  s.roster.weapons.push(
   ['r_unused','starter_sword',0,1,null,0,null,null],
   ['sr_unused','fire_lord_sword',0,1,null,0,null,null],
   ['sr_starred','water_lord_spear',1,1,null,0,null,null],
   ['sr_skilled','earth_lord_axe',0,2,null,0,null,null],
   ['sr_awake','wind_lord_bow',0,1,'attack',1,null,null],
   ['ssr_unused','dragon_sword',0,1,null,0,null,null]
  )
  const rOnly=salvageAllWeapons(s.player,s.roster,'r')
  assert.equal(rOnly.count,1)
  assert.ok(!rOnly.roster.weapons.some(w=>w[0]==='r_unused'))
  assert.ok(rOnly.roster.weapons.some(w=>w[0]==='sword'))
  assert.ok(rOnly.roster.weapons.some(w=>w[0]==='sr_unused'))
  const srRes=salvageAllWeapons(rOnly.player,rOnly.roster,'sr')
  assert.equal(srRes.count,1)
  assert.ok(!srRes.roster.weapons.some(w=>w[0]==='sr_unused'))
  for(const keptId of ['sword','sr_starred','sr_skilled','sr_awake','ssr_unused']){
   assert.ok(srRes.roster.weapons.some(w=>w[0]===keptId),`Expected protected weapon ${keptId} to remain`)
  }
 })

 test('autoGrid favors same-element seraphic/ultimate and differentiates modes',()=>{
  const s=initial()
  s.roster.presets[0].mainhandUid='mh'
  s.roster.weapons=[
   ['mh','starter_sword',0,1,null,0,null,null], // fire sword
   ['f_ser','fire_bane',0,1,null,0,null,null],
   ['w_ser','water_bane',0,1,null,0,null,null],
   ['f_ult','ultimate_sword',0,1,null,0,null,null],
   ['f_crit','lord2_sword',0,1,null,0,null,null],
   ['w_crit','lord2_water_bow',0,1,null,0,null,null],
   ['f_tank','dragon_sword',0,1,null,0,null,null],
   ['w_tank','dragon_staff',0,1,null,0,null,null],
   ['e_anc','ancient_axe',0,1,null,0,null,null],
   ['f_anc','ancient_fire_sword',0,1,null,0,null,null],
   ['d_rel','relic_fist',0,1,null,0,null,null],
   ['f_l1a','fire_lord_sword',0,1,null,0,null,null],
   ['f_l1b','fire_lord_axe',0,1,null,0,null,null],
   ['w_l1','water_lord_spear',0,1,null,0,null,null],
   ['t_bow','type_bow',0,1,null,0,null,null]
  ]
  const dps=autoGrid(s.roster,'dps').presets[0].gridUids
  const crit=autoGrid(s.roster,'crit').presets[0].gridUids
  const tank=autoGrid(s.roster,'tank').presets[0].gridUids
  const ougi=autoGrid(s.roster,'ougi').presets[0].gridUids
  assert.ok(dps.includes('f_ser'),'dps should include matching-element seraphic')
  assert.ok(dps.includes('f_ult'),'dps should include matching-element ultimate')
  assert.ok(crit.includes('f_crit'),'crit should include fire crit weapon')
  assert.ok(tank.includes('f_tank'),'tank should include high-HP dragon weapon')
  assert.ok(ougi.includes('f_ult'),'ougi should include cap ultimate')
  assert.ok(ougi.includes('f_anc'),'ougi should include fire ancient trueDamage weapon')
  assert.ok(JSON.stringify(crit)!==JSON.stringify(tank))
 })

 test('V2-P3 roster IDs strictly align with ART_BRIEF.md and gacha excludes legendaries',()=>{
  const expectedClasses=['novice','apprentice_mage','scout','paladin','shadow','sage','berserker','ranger','warlock','grand_crusader','blade_sovereign','arch_chronomancer']
  const expectedPool=['aria','gwen','kain','valeria','ignis_bard','celia','marcus','lyra','seraphina','corvus','borin','tessa','garrick','aurelia','magnus','darin','pip','sylvi','zephyr_knight','freya','hugo','claire','cedric','elena','solomon','finn','vex','mordred','lilith','noctis']
  const expectedLeg=['leg_fire','leg_water','leg_earth','leg_wind','leg_light','leg_dark']
  const expectedSummons=['lord_fire','lord_water','lord_earth','lord_wind','lord_light','lord_dark','common','advantage','sub_phoenix','sub_leviathan','sub_titan','sub_griffin','sub_archangel','sub_abyss_lord']
  assert.deepEqual(CLASSES.map(c=>c.id).sort(),expectedClasses.sort())
  assert.deepEqual(POOL_ALLIES.map(a=>a.id).sort(),expectedPool.sort())
  assert.deepEqual(LEGENDARY_ALLIES.map(a=>a.id).sort(),expectedLeg.sort())
  assert.deepEqual(SUMMONS.map(s=>s.id).sort(),expectedSummons.sort())
  for(const el of ELEMENTS){
   assert.equal(POOL_ALLIES.filter(a=>a.element===el).length,5)
   assert.equal(LEGENDARY_ALLIES.filter(a=>a.element===el).length,1)
  }
  const legSet=new Set(expectedLeg)
  for(const id of PICK_IDS)assert.ok(!legSet.has(id),`PICK_IDS must not include legendary ${id}`)
  const s=initial()
  s.player.focusChests=500
  s.player.pityPickCount=300
  let i=0
  const seq=()=>((i++)%50)/50
  const pulled=pullGacha(s.player,s.roster,10,seq)
  for(const res of pulled.results)assert.ok(!legSet.has(res.id))
  for(const id of expectedLeg)assert.throws(()=>pickGacha(s.player,s.roster,id))
 })

 test('legendary.advance enforces stage 5 gate, consumes materials and unlocks at step 5',()=>{
  let s=initial()
  s.player.unlockedStage=4
  s.player.gold=20000
  s.player.materials={lord_core:20,weapon_scrap:100,dragon_core:20,soul:20,ancient_core:30,awakening_stone:20}
  assert.throws(()=>advanceLegendary(s.player,s.roster,'leg_fire'))
  s.player.unlockedStage=5
  for(let step=1;step<=5;step++){
   s=applyV2Action(s,{type:'legendary.advance',allyId:'leg_fire'},step)
   assert.equal(s.roster.legendaryProgress.leg_fire,step)
  }
  assert.ok(s.roster.allies.some(a=>a[0]==='leg_fire'))
  assert.ok(s.history.codex.allies.includes('leg_fire'))
  assert.throws(()=>advanceLegendary(s.player,s.roster,'leg_fire'))
 })

 test('summon aura stacking, sub passives, summon.star and Lv20 class shared bonuses stack properly',()=>{
  let s=initial()
  s.roster.summons=[['lord_fire',0],['lord_water',0],['common',0],['advantage',0],['sub_phoenix',0],['sub_leviathan',0],['sub_archangel',0],['sub_griffin',0]]
  s.player.materials.summon_stone=5
  s.roster.presets[0].mainSummonIds=['lord_fire','lord_water']
  s.roster.presets[0].subSummonIds=['sub_phoenix','sub_leviathan','sub_archangel','sub_griffin']
  const dualLord=buildParty(s.player,s.roster)
  assert.ok(Math.abs(dualLord.aura.lord-2.8)<1e-6)
  assert.ok(Math.abs(dualLord.grid.cap-0.1)<1e-6) // sub_archangel +10% cap

  s=applyV2Action(s,{type:'summon.star',summonId:'lord_fire'},1)
  s=applyV2Action(s,{type:'summon.star',summonId:'lord_fire'},2)
  assert.equal(s.roster.summons.find(x=>x[0]==='lord_fire')?.[1],2)
  const starred=buildParty(s.player,s.roster)
  assert.ok(starred.aura.lord>dualLord.aura.lord)

  s.roster.presets[0].mainSummonIds=['lord_fire','advantage']
  const lordElem=buildParty(s.player,s.roster)
  assert.ok(lordElem.aura.lord>0 && lordElem.aura.elemental>0)

  s.roster.presets[0].mainSummonIds=['common','sub_titan']
  s.roster.summons.push(['sub_titan',0])
  s.player.classLevels={novice:20,paladin:20,shadow:20}
  const withShared=buildParty(s.player,s.roster)
  assert.ok(withShared.aura.normal>=2.5)
  assert.ok(withShared.grid.cap>=0.12) // sub_archangel 0.1 + shadow Lv20 0.02

  // One battle contributes class experience without granting an entire level
  let bState=started('tutorial')
  bState.player.classLevels={novice:1}
  bState.battle.boss!.hp=1
  const won=executeBattleTurn(bState.player,bState.roster,bState.battle,random,10)
  assert.equal(won.battle.result,'won')
  assert.equal(won.player.classLevels.novice,1)
  assert.equal(won.player.classXp.novice,18) // tutorial xp 15 x1.2 boosted (T0 costs 0 stamina)
 })

 test('V2-P4 32 raids strictly align with ART_BRIEF.md section 8 and tier distribution',()=>{
  const expectedIds=[
   'tutorial',
   'lord','lord_water_t1','lord_earth_t1','lord_wind_t1','lord_light_t1','lord_dark_t1',
   'trial_fire','trial_water','trial_earth','trial_wind','dragon',
   'lord2_fire','lord2_water','lord2_earth','lord_advanced','lord2_light','lord2_dark',
   'ancient_fire','ancient_water','ancient','ancient_wind','ancient_light','ancient_dark',
   'awakened_sovereign','ultimate','chaos_calamity','apex_dragon',
   'genesis','trial_tower_guardian','endless','abyss_mimic'
  ]
  assert.equal(RAIDS.length,32)
  assert.equal(new Set(RAIDS.map(r=>r.id)).size,32)
  assert.deepEqual(RAIDS.map(r=>r.id).sort(),expectedIds.sort())
  const byTier=(t:number)=>RAIDS.filter(r=>r.tier===t).length
  assert.deepEqual([0,1,2,3,4,5,6].map(byTier),[1,6,5,6,6,4,4])
  for(const raid of RAIDS){
   assert.ok(!/[\u3400-\u9fff]/.test(raid.opsName),`CJK in raid opsName: ${raid.id}`)
   assert.ok(WEAPON_BY_ID[raid.drops.weaponId],`Unknown primary drop ${raid.drops.weaponId} in ${raid.id}`)
   for(const d of raid.dropPool??[])assert.ok(WEAPON_BY_ID[d.weaponId],`Unknown dropPool weapon ${d.weaponId} in ${raid.id}`)
  }
 })

 test('T1 lord free summon drop adds summon first time and converts duplicate to summon_stone',()=>{
  let s=started('lord_water_t1')
  s.battle.boss!.hp=1
  const first=executeBattleTurn(s.player,s.roster,s.battle,()=>0.01,10)
  assert.equal(first.battle.result,'won')
  assert.ok(first.roster.summons.some(x=>x[0]==='lord_water'))
  let s2=started('lord_water_t1')
  s2.roster.summons=[['lord_water',0]]
  s2.battle.boss!.hp=1
  const dup=executeBattleTurn(s2.player,s2.roster,s2.battle,()=>0.01,20)
  assert.equal(dup.battle.result,'won')
  assert.equal(dup.player.materials.summon_stone,1)
 })

 test('mono-element trial rejects mixed squad and accepts same-element squad',()=>{
  const mixed=initial()
  assert.throws(()=>startRaidBattle(mixed.player,mixed.roster,mixed.battle,'trial_tower_guardian',random,0))
  const mono=initial()
  mono.roster.allies=[['gwen',1,0,0],['kain',1,0,0],['valeria',1,0,0]]
  mono.roster.presets[0].allyIds=['gwen','kain','valeria'] // fire + fire mainhand starter_sword
  const ok=startRaidBattle(mono.player,mono.roster,mono.battle,'trial_tower_guardian',random,0)
  assert.equal(ok.battle.activeRaidId,'trial_tower_guardian')
  assert.equal(new Set(ok.battle.units.map(u=>u.element)).size,1)
 })

 test('endless dungeon scales by layer, rotates affixes, awards 5-layer chest and preserves best layer',()=>{
  let s=initial()
  s.battle.tribulationLayer=1
  s.battle.tribulationBestLayer=5
  const l1=startRaidBattle(s.player,s.roster,s.battle,'endless',random,0)
  const l5=startRaidBattle(s.player,s.roster,{...s.battle,tribulationLayer:5},'endless',random,0)
  assert.ok(l5.battle.boss!.maxHp>l1.battle.boss!.maxHp)
  assert.ok(l5.battle.boss!.attack>l1.battle.boss!.attack)
  assert.notEqual(getEndlessScaling(1).affix.id,getEndlessScaling(2).affix.id)
  assert.equal(getEndlessScaling(1).affix.id,getEndlessScaling(5).affix.id)

  // Clear layer 5 grants focus chest +1 and advances layer
  l5.battle.boss!.hp=1
  l5.battle.raidClears.endless=4
  l5.player.focusChests=10
  const won=executeBattleTurn(l5.player,s.roster,l5.battle,random,10)
  assert.equal(won.battle.result,'won')
  assert.equal(won.player.focusChests,11)
  assert.equal(won.battle.tribulationBestLayer,5)
  assert.equal(won.battle.tribulationLayer,6)
  assert.ok(won.player.stardust>=20)

  // Defeat never lowers tribulationBestLayer
  let loseState=startRaidBattle(won.player,won.roster,won.battle,'endless',random,20)
  loseState.battle.units.forEach(u=>{u.hp=1;u.attack=1;u.evade=0;u.endure=0})
  let curLost={player:loseState.player,roster:won.roster,battle:loseState.battle}
  for(let t=0;t<6&&!curLost.battle.result;t++)curLost=executeBattleTurn(curLost.player,curLost.roster,curLost.battle,random,30+t)
  const lost=curLost
  assert.equal(lost.battle.result,'lost')
  assert.equal(lost.battle.tribulationBestLayer,5)

  // tribulation.setLayer enforces bounds
  const lostState={...lost,history:s.history}
  const setOk=applyV2Action(lostState,{type:'tribulation.setLayer',layer:3},40)
  assert.equal(setOk.battle.tribulationLayer,3)
  assert.throws(()=>applyV2Action(lostState,{type:'tribulation.setLayer',layer:9},40))
 })

 test('progression unlocks across arbitrary tier clears',()=>{
  const s=initial()
  s.player.unlockedStage=0
  updateRaidProgress(s.player,{tutorial:1})
  assert.equal(s.player.unlockedStage,1)
  updateRaidProgress(s.player,{tutorial:1,lord_water_t1:1})
  assert.equal(s.player.unlockedStage,2)
  updateRaidProgress(s.player,{tutorial:1,lord_water_t1:1,trial_fire:1})
  assert.equal(s.player.unlockedStage,3)
  updateRaidProgress(s.player,{tutorial:1,lord_water_t1:1,trial_fire:1,lord2_fire:1,lord2_water:1})
  assert.equal(s.player.unlockedStage,4)
  updateRaidProgress(s.player,{tutorial:1,lord_water_t1:1,trial_fire:1,lord2_fire:1,lord2_water:1,ancient_fire:1,ancient_water:1})
  assert.equal(s.player.unlockedStage,5)
  updateRaidProgress(s.player,{tutorial:1,lord_water_t1:1,trial_fire:1,lord2_fire:1,lord2_water:1,ancient_fire:1,ancient_water:1,chaos_calamity:1})
  assert.equal(s.player.unlockedStage,6)
 })

 test('long-term 6-month to 1-year pacing simulation stays smooth with no deadlocks',()=>{
  let s=initial()
  s.player.unlockedStage=0
  s.player.focusChests=0
  s.player.gold=0
  s.player.materials={}
  s.player.rank=1
  s.player.xp=0
  ;({player:s.player,battle:s.battle}=startRaidBattle(s.player,s.roster,s.battle,'tutorial',random,0))
  const milestones:string[]=[]
  const dailyWorkMs=7*3600*1000 // 7h idle/work per day
  let totalPulls=0
  let s1Day=-1
  for(let day=1;day<=180;day++){
   // 7h offline/idle battle simulation with 2-worktree aura (+25%)
   s=resolveOffline(s,dailyWorkMs,0.25,random,day*86400000)
   if(s1Day<0 && s.player.unlockedStage>=1){s1Day=day;milestones.push(`Day ${day}: Stage 1 unlocked (clears=${s.battle.raidClears.tutorial??0})`)}
   // Focus charging (3h->40 double-rate pulls) + 2 agent chests/day
   s.player=addFocusMinutes(s.player,420)
   s.player.focusChests=Math.min(999,s.player.focusChests+2)
   if(s.player.focusChests>=10){
    const pulled=pullGacha(s.player,s.roster,10,()=>0.42)
    s.player=pulled.player
    s.roster=pulled.roster
    totalPulls+=10
   }
   if(day===30 || day===90 || day===180){
    milestones.push(`Day ${day}: Lv.${s.player.rank}, Stage=${s.player.unlockedStage}, Gold=${s.player.gold}, Pulls=${totalPulls}, Pity=${s.player.pityPickCount}`)
   }
  }
  console.log(`[pacing sim] ${milestones.join(' | ')}`)
  assert.equal(s1Day,1,'Stage 0 -> 1 should be reachable on day 1')
  assert.ok(s.player.rank>=40 && s.player.rank<=180,`Rank outside target: ${s.player.rank}`)
  assert.ok(s.player.gold>0,'Gold must grow cleanly')
  assert.ok(totalPulls>=200 || s.player.pityPickCount>=200,'200-pull permanent pick should be reachable within 6 months')
 })

})

describe('hardcore balance',()=>{
 test('AOE strikes every living unit and guard reduces damage by 70 percent',()=>{
  const s=started('lord')
  s.battle.pendingOmen={id:'test',kind:'hp',cancelRule:{kind:'damage',target:9999999},damage:600,hits:1,aoe:true,progress:0}
  s.battle.units[0].taunt=2
  const open=executeBattleTurn(s.player,s.roster,s.battle,random,0)
  const guarded=JSON.parse(JSON.stringify(s.battle));guarded.guardAllQueued=true
  const defended=executeBattleTurn(s.player,s.roster,guarded,random,0)
  for(let i=0;i<4;i++){
   assert.equal(s.battle.units[i].hp-open.battle.units[i].hp,600)
   assert.equal(s.battle.units[i].hp-defended.battle.units[i].hp,180)
  }
 })
 test('AOE respects shield, evade, endure and potion lock duration',()=>{
  const s=started('ultimate')
  const source=RAIDS.find(r=>r.id==='ultimate')!.hpTriggers[0].omen
  s.battle.pendingOmen={id:source.id,kind:'hp',cancelRule:{kind:'damage',target:99999999},damage:1000,hits:1,aoe:true,progress:0}
  s.battle.units[0].shield=300;s.battle.units[1].evade=1;s.battle.units[2].hp=500;s.battle.units[2].endure=1
  const out=executeBattleTurn(s.player,s.roster,s.battle,random,0)
  assert.equal(s.battle.units[0].hp-out.battle.units[0].hp,700)
  assert.equal(out.battle.units[1].hp,s.battle.units[1].hp);assert.equal(out.battle.units[1].evade,0)
  assert.equal(out.battle.units[2].hp,1);assert.equal(out.battle.units[2].endure,0)
  assert.equal(out.battle.boss!.noPotion,2)
 })
 test('rank and class XP advance independently and cap at level 20',()=>{
  const p=initial().player
  grantPlayerAndClassXp(p,'novice',25)
  assert.equal(p.rank,1);assert.equal(p.classLevels.novice,1);assert.equal(p.classXp.novice,15)
  assert.equal(xpNeededForRank(1),400);assert.equal(classXpNeededForLevel(1),120)
  grantPlayerAndClassXp(p,'novice',200000)
  assert.equal(p.classLevels.novice,20);assert.equal(p.classXp.novice,0)
  const before=buildParty({...p,classLevels:{}},initial().roster)
  const after=buildParty(p,initial().roster)
  assert.ok(after.units[0].maxHp>before.units[0].maxHp || after.units[0].attack>before.units[0].attack || after.grid.cap>before.grid.cap)
 })
 test('starter lord survives two manual turns and announces its AOE',()=>{
  let s=started('lord')
  for(let i=0;i<2;i++){s={...s,...executeBattleTurn(s.player,s.roster,s.battle,random,0)}}
  assert.equal(s.battle.result,null);assert.ok(s.battle.boss!.hp>0)
  s={...s,...executeBattleTurn(s.player,s.roster,s.battle,random,0)}
  assert.equal(s.battle.pendingOmen?.aoe,true)
 })
 test('observe raid turn pacing',()=>{
  for(const [id,weapon] of [['tutorial',''],['lord','fire_lord_sword'],['trial_fire','dragon_sword'],['lord2_fire','lord2_sword'],['ancient_fire','ancient_fire_sword'],['ultimate','ultimate_sword'],['genesis','mastery_sword']]){
   let s=initial()
   if(weapon){s.roster.weapons=Array.from({length:10},(_,i)=>[`grid${i}`,weapon,0,1,null,0,null,null]);s.roster.presets[0].mainhandUid='grid0';s.roster.presets[0].gridUids=Array.from({length:9},(_,i)=>`grid${i+1}`);s.roster.summons=[['lord_fire',0]];s.roster.presets[0].mainSummonIds=['lord_fire',null]}
   ;({player:s.player,battle:s.battle}=startRaidBattle(s.player,s.roster,s.battle,id,random));s.battle.faEnabled=true
   while(!s.battle.result && s.battle.turn<60){const out=stepBattleTick(s.player,s.roster,s.battle,2000,0,random,0);s={...s,...out}}
   console.log(`[raid sample] ${id} turns=${s.battle.turn} result=${s.battle.result}`)
   if(id==='tutorial'){assert.equal(s.battle.result,'won');assert.ok(s.battle.turn>=3 && s.battle.turn<=7);assert.equal(s.player.rank,1);assert.equal(s.player.classLevels.novice,1)}
   if(id==='lord'){assert.equal(s.battle.result,'won');assert.ok(s.battle.turn<=10)}
  }
 })
 test('switching class clears incompatible mainhand without touching 9 grid slots and keeps compatible mainhand',()=>{
  let s=initial()
  s.roster.weapons.push(['fire_st','lord2_fire_staff',0,1,null,0,null,null])
  s.roster.presets[0].gridUids[0]='fire_st'
  // 1. Warrior (sword) -> Mage (staff): incompatible mainhand cleared to null, 9 grid slots untouched!
  const pre=JSON.parse(JSON.stringify(s.roster.presets[0]))
  pre.classId='apprentice_mage'
  const res=dispatchV2Action(s,{type:'preset.set',index:0,preset:pre},10)
  assert.equal(res.state.roster.presets[0].classId,'apprentice_mage')
  assert.equal(res.state.roster.presets[0].mainhandUid,null)
  assert.equal(res.state.roster.presets[0].gridUids[0],'fire_st')
  assert.ok(res.message.zh.includes('见习法师'))
  assert.equal(/[\u4e00-\u9fff]/.test(res.message.ops),false)
  // Cannot enter battle without equipping mainhand
  assert.throws(()=>startRaidBattle(res.state.player,res.state.roster,res.state.battle,'tutorial',random,11))
  // 2. Equip staff as mainhand (clearing it from sub slot) -> battle works
  const preEquip=JSON.parse(JSON.stringify(res.state.roster.presets[0]))
  preEquip.mainhandUid='fire_st'
  preEquip.gridUids[0]=null
  const resEquip=dispatchV2Action(res.state,{type:'preset.set',index:0,preset:preEquip},12)
  assert.doesNotThrow(()=>startRaidBattle(resEquip.state.player,resEquip.state.roster,resEquip.state.battle,'tutorial',random,13))
  // 3. Compatible switch: Mage (staff) -> Sage (staff) keeps mainhand intact
  const preSage=JSON.parse(JSON.stringify(resEquip.state.roster.presets[0]))
  preSage.classId='sage'
  const resSage=dispatchV2Action(resEquip.state,{type:'preset.set',index:0,preset:preSage},14)
  assert.equal(resSage.state.roster.presets[0].mainhandUid,'fire_st')
 })
 test('full auto steps skills sequentially one by one along action timeline before attack',()=>{
  let s=started('lord')
  s.battle.faEnabled=true
  // Step 1 (3000ms at 1x): only unit #1 skill #1 (novice 重击) fires
  let out=stepBattleTick(s.player,s.roster,s.battle,3000,0,random,1)
  assert.equal(out.battle.turn,1)
  assert.equal(out.battle.lastAction?.kind,'skill')
  assert.equal(out.battle.lastAction?.unitIndex,0)
  assert.equal(out.battle.lastAction?.skillIndex,0)
  assert.ok(out.battle.lastAction?.zh.includes('#1'))
  assert.equal(/[\u4e00-\u9fff]/.test(out.battle.lastAction?.ops||''),false)
  assert.ok(out.battle.units[0].skillCds[0]>0)
  assert.equal(out.battle.units[0].skillCds[1],0)
  assert.equal(out.battle.units[1].skillCds[0],0)
  // Step 2 (0.25x ultra-slow speed requires 12000ms: 6000ms does not fire yet, +6000ms fires skill #2)
  out.player.settings.battleSpeed=0.25
  out=stepBattleTick(out.player,out.roster,out.battle,6000,0,random,2)
  assert.equal(out.battle.units[0].skillCds[1],0)
  out=stepBattleTick(out.player,out.roster,out.battle,6000,0,random,3)
  assert.equal(out.battle.lastAction?.unitIndex,0)
  assert.equal(out.battle.lastAction?.skillIndex,1)
  assert.ok(out.battle.units[0].skillCds[1]>0)
  assert.equal(out.battle.units[1].skillCds[0],0)
  // 2x speed cuts step interval in half (1500ms fires skill #3 cleanly, applying white + elemShield)
  out.player.settings.battleSpeed=2
  out=stepBattleTick(out.player,out.roster,out.battle,1500,0,random,4)
  assert.equal(out.battle.lastAction?.unitIndex,0)
  assert.equal(out.battle.lastAction?.skillIndex,2)
  assert.ok(out.battle.units[0].shield>=300)
  assert.ok(out.battle.units[0].elemShield && out.battle.units[0].elemShield.turns===2)
  // Chain burst records burstUnits, chainDamage, and bossHit target scope
  out.battle.units[0].charge=100
  out.battle.units[1].charge=100
  const burstTurn=executeBattleTurn(out.player,out.roster,out.battle,random,5)
  assert.deepEqual(burstTurn.battle.lastAction?.burstUnits,[0,1])
  assert.ok((burstTurn.battle.lastAction?.chainDamage||0)>0)
  assert.ok(burstTurn.battle.lastAction?.bossHit && burstTurn.battle.lastAction.bossHit.targets.length>=1)
  assert.equal(/[\u4e00-\u9fff]/.test(burstTurn.battle.lastAction?.ops||''),false)
 })
 test('ally leveling, uncap, awake and passives/ougi bonus scale combat cleanly',()=>{
  let s=started('tutorial')
  const baseParty=buildParty(s.player,s.roster)
  const ariaBaseAtk=baseParty.units[1].attack
  // Aria (R fire sword) gets startCharge passive (+15)
  assert.equal(baseParty.units[1].charge,15)
  // Finish tutorial raid -> active allies earn XP + first-clear chest awarded once
  const chestsBefore=s.player.focusChests
  s.battle.boss!.hp=1
  let out=executeBattleTurn(s.player,s.roster,s.battle,random,10)
  assert.equal(out.battle.result,'won')
  assert.equal(out.player.focusChests,chestsBefore+1)
  assert.ok((out.player.allyXp?.aria||0)>0 || out.roster.allies[0][1]>1)
  // Second clear of same raid does NOT grant another first-clear chest
  const second=startRaidBattle(out.player,out.roster,out.battle,'tutorial',random,11)
  second.battle.boss!.hp=1
  const out2=executeBattleTurn(second.player,out.roster,second.battle,random,12)
  assert.equal(out2.player.focusChests,chestsBefore+1)
  // Uncap + awake Aria -> higher HP/ATK in buildParty
  let st={...s,player:{...out2.player,gold:5000,materials:{weapon_scrap:50,awakening_fragment:20}},roster:out2.roster,battle:out2.battle}
  st=dispatchV2Action(st,{type:'ally.uncap',allyId:'aria'},13).state
  st=dispatchV2Action(st,{type:'ally.awake',allyId:'aria'},14).state
  const ariaInst=st.roster.allies.find(a=>a[0]==='aria')!
  assert.equal(ariaInst[2],1)
  assert.equal(ariaInst[3],1)
  const boostedParty=buildParty(st.player,st.roster)
  assert.ok(boostedParty.units[1].attack>ariaBaseAtk)
  // Hero mainhand sword ougi bonus grants squad shield +300
  const ougiBattle=startRaidBattle(st.player,st.roster,st.battle,'lord',random,15)
  ougiBattle.battle.units[0].charge=100
  ougiBattle.battle.units[1].charge=100
  const afterOugi=executeBattleTurn(ougiBattle.player,st.roster,ougiBattle.battle,random,16)
  assert.ok(afterOugi.battle.units.some(u=>u.shield>0) || afterOugi.battle.boss!.hp<ougiBattle.battle.boss!.maxHp)
 })
 test('bronze medal and stardust shop items exchange resources properly',()=>{
  let s=initial()
  const scrapBefore=s.player.materials.weapon_scrap||0
  const chestsBefore=s.player.focusChests
  const greenBefore=s.player.potionPool.green
  const blueBefore=s.player.potionPool.blue
  s.player.medals.bronze=20
  s.player.stardust=150
  s=dispatchV2Action(s,{type:'shop.buy',id:'bronze_scrap'},1).state
  assert.equal(s.player.medals.bronze,17)
  assert.equal(s.player.materials.weapon_scrap,scrapBefore+15)
  s=dispatchV2Action(s,{type:'shop.buy',id:'bronze_potions'},2).state
  assert.equal(s.player.potionPool.green,greenBefore+3)
  assert.equal(s.player.potionPool.blue,blueBefore+1)
  s=dispatchV2Action(s,{type:'shop.buy',id:'dust_chest'},3).state
  assert.equal(s.player.stardust,100)
  assert.equal(s.player.focusChests,chestsBefore+1)
  s=dispatchV2Action(s,{type:'shop.buy',id:'dust_awake_frag'},4).state
  assert.equal(s.player.stardust,70)
  assert.equal(s.player.materials.awakening_fragment,5)
 })
 test('mastery_relic and type_boost scale dynamically with grid kinds and squad weapon kinds',()=>{
  const lone=buildGridV2([['m1','mastery_sword',0,1,null,0,null,null]],{normal:0,lord:0,elemental:0})
  const peers=buildGridV2([
   ['m1','mastery_sword',0,1,null,0,null,null],
   ['s1','fire_lord_sword',0,1,null,0,null,null],
   ['s2','light_lord_sword',0,1,null,0,null,null]
  ],{normal:0,lord:0,elemental:0})
  assert.equal(lone.synergy?.masteryMatches,0)
  assert.equal(peers.synergy?.masteryMatches,2)
  assert.ok(peers.cap>lone.cap)
  const lowMatch=buildGridV2([['t1','type_sword',0,1,null,0,null,null]],{normal:0,lord:0,elemental:0},{partyUnitKinds:[['staff'],['bow'],['axe'],['fist']]})
  const fullMatch=buildGridV2([['t1','type_sword',0,1,null,0,null,null]],{normal:0,lord:0,elemental:0},{partyUnitKinds:[['sword'],['sword'],['sword'],['sword']]})
  assert.equal(lowMatch.synergy?.typeBoostMatches,0)
  assert.equal(fullMatch.synergy?.typeBoostMatches,4)
  assert.ok(fullMatch.cap>lowMatch.cap)
  assert.ok(fullMatch.triple>lowMatch.triple)
 })
 test('boss hit-count shield reduces damage until peeled to zero and triggers vulnerable',()=>{
  let s=initial()
  s.player.unlockedStage=6
  const start=startRaidBattle(s.player,s.roster,s.battle,'ultimate',random,1)
  assert.equal(start.battle.boss!.hitShield,10)
  // Peel shield down to 1 on Main Boss, then one skill hit breaks it and applies vulnerable
  start.battle.targetIndex=0
  start.battle.boss!.hitShield=1
  const after=castUnitSkill(start.battle,s.roster,0,0,random,2)
  assert.equal(after.boss!.hitShield,0)
  assert.ok(after.boss!.vulnerable>=2)
  assert.ok((after.logs||[]).some(l=>l.zh.includes('计数盾已击破')))
 })
 test('Lv20 class shared drop bonus and worktree aura increase drop rate multiplier',()=>{
  const s=initial()
  assert.equal(getDropRateMultiplier(s.player,0),1)
  s.player.classLevels.scout=20
  s.player.classLevels.arch_chronomancer=20
  // scout +0.02, arch_chronomancer +0.03, aura 0.40 * 0.25 = +0.10 => 1.15
  assert.ok(Math.abs(getDropRateMultiplier(s.player,0.4)-1.15)<1e-6)
  // Deterministically confirm drop succeeds when roll sits between base chance and boosted chance
  const bState=startRaidBattle(s.player,s.roster,s.battle,'lord',random,1)
  bState.battle.boss!.hp=1
  const fixedRng=()=>0.64 // fresh stamina => boosted x1.2: base lord chance 0.50*1.2=0.60, with aura 0.50*1.15*1.2=0.69
  const baseOut=executeBattleTurn({...bState.player,classLevels:{novice:1}},s.roster,bState.battle,fixedRng,2,0)
  const boostedOut=executeBattleTurn(bState.player,s.roster,bState.battle,fixedRng,2,0.4)
  assert.equal(baseOut.roster.weapons.length,s.roster.weapons.length)
  assert.equal(boostedOut.roster.weapons.length,s.roster.weapons.length+1)
 })
 test('all 35 V2Action types route through dispatchV2Action cleanly with ASCII ops messages',()=>{
  let s=initial()
  s.player.unlockedStage=6
  s.player.gold=20000
  s.player.stardust=500
  s.player.medals={bronze:50,silver:50,gold:50}
  s.player.focusChests=50
  s.player.pityPickCount=200
  s.player.materials={
   basic:50,lord_core:50,dragon_core:50,soul:50,ancient_core:50,
   awakening_stone:50,awakening_fragment:50,weapon_scrap:200,weapon_stone:10,summon_stone:10,gem_core:10,stamina_tonic:3
  }
  s.roster.weapons.push(['ult_1','ultimate_sword',0,1,null,0,null,null],['extra_1','starter_sword',0,1,null,0,null,null])
  s.roster.summons.push(['lord_fire',0])
  s.roster.presets[0].mainSummonIds[0]='lord_fire'

  const run=(action: Parameters<typeof dispatchV2Action>[1], t: number)=>{
   const res=dispatchV2Action(s,action,t)
   assert.ok(res.message.zh.length>0)
   assert.equal(/[\u4e00-\u9fff]/.test(res.message.ops),false,`CJK leaked in ops message for ${action.type}: ${res.message.ops}`)
   s=res.state
  }
  run({type:'raid.start',raidId:'lord'},1)
  run({type:'battle.fa',enabled:false},2)
  run({type:'battle.hold',enabled:true},3)
  run({type:'battle.skill',unitIndex:0,skillIndex:0},4)
  run({type:'battle.summon',slotIndex:0},5)
  s.battle.units[0].hp=100
  run({type:'battle.potion',kind:'green',targetIndex:0},6)
  run({type:'battle.guard',unitIndex:1},7)
  run({type:'battle.guardAll'},8)
  run({type:'battle.target',targetIndex:0},8.5)
  run({type:'battle.turn'},9)
  run({type:'raid.stop'},10)
  run({type:'tribulation.setLayer',layer:1},11)
  run({type:'preset.select',index:1},12)
  run({type:'preset.set',index:1,preset:JSON.parse(JSON.stringify(s.roster.presets[1]))},13)
  run({type:'preset.select',index:0},14)
  run({type:'forge.star',uid:'ult_1',material:'weapon_stone'},15)
  run({type:'forge.skill',uid:'ult_1'},16)
  run({type:'forge.awake',uid:'ult_1',path:'attack'},17)
  run({type:'forge.gem',uid:'ult_1',slot:2,gem:'highHp'},18)
  run({type:'forge.salvage',uid:'extra_1'},19)
  run({type:'forge.craft',weaponId:'dragon_sword'},20)
  run({type:'forge.salvageAll',maxRarity:'r'},21)
  run({type:'forge.auto',mode:'dps'},22)
  run({type:'legendary.advance',allyId:'leg_fire'},23)
  run({type:'ally.uncap',allyId:'aria'},24)
  run({type:'ally.awake',allyId:'aria'},25)
  run({type:'summon.star',summonId:'lord_fire'},26)
  run({type:'gacha.pull',count:1},27)
  run({type:'gacha.pick',id:'valeria'},28)
  run({type:'shop.buy',id:'dust_chest'},29)
  run({type:'farm.plant',index:0,cropId:'awake_flower'},30)
  run({type:'settings.set',settings:{opsDisguise:true,battleSpeed:0.5}},31)
  run({type:'sleep.set',sleeping:true},32)
  run({type:'sleep.set',sleeping:false},33)
  run({type:'work.focus',minutes:10},34)
  run({type:'work.complete',outcome:'success',durationMs:40000},35)
  run({type:'stamina.drink',count:1},35.5)
  run({type:'shop.buy',id:'bronze_tonic'},35.6)
  run({type:'work.archive',worktree:'feat/test',minutes:15,at:36},36)
  assert.equal(s.player.settings.battleSpeed,0.5)
  assert.equal(s.roster.allies.find(a=>a[0]==='aria')![2],1)
  assert.equal(s.roster.allies.find(a=>a[0]==='aria')![3],1)
  assert.equal(s.roster.summons.find(x=>x[0]==='lord_fire')![1],1)
  assert.ok(s.history.records.some(r=>r.worktree==='feat/test'))
 })
 test('multi-part boss targeting, 3 shield types, debuffs and loot settlement work accurately',()=>{
  let s=initial()
  s.player.unlockedStage=6
  // Dragon has 1 shield sub-part: auto-targets sub-part #1 first
  const dStart=startRaidBattle(s.player,s.roster,s.battle,'dragon',random,1)
  assert.equal(dStart.battle.subParts?.length,1)
  assert.equal(dStart.battle.targetIndex,1)
  // Switch target to main boss (0) and back to sub-part (1)
  const toMain=dispatchV2Action({...s,player:dStart.player,battle:dStart.battle},{type:'battle.target',targetIndex:0},2).state
  assert.equal(toMain.battle.targetIndex,0)
  const toSub=dispatchV2Action(toMain,{type:'battle.target',targetIndex:1},3).state
  assert.equal(toSub.battle.targetIndex,1)
  // Kill sub-part -> auto-returns targetIndex to 0
  toSub.battle.subParts![0].hp=1
  const afterKillSub=castUnitSkill(toSub.battle,toSub.roster,0,0,random,4)
  assert.equal(afterKillSub.subParts![0].hp,0)
  assert.equal(afterKillSub.targetIndex,0)
  // Invincible shield blocks all damage; elemShield reduces matching-element damage
  const shdBattle=startRaidBattle(s.player,s.roster,s.battle,'lord',random,5)
  shdBattle.battle.pendingOmen={id:'t_omen',kind:'hp',cancelRule:{kind:'damage',target:999999},damage:1000,hits:1,aoe:true,progress:0}
  shdBattle.battle.units[0].invincible=1
  shdBattle.battle.units[1].elemShield={element:'fire',reduce:0.5,turns:2}
  const hp0=shdBattle.battle.units[0].hp,hp1=shdBattle.battle.units[1].hp
  const afterOmen=executeBattleTurn(shdBattle.player,s.roster,shdBattle.battle,random,6)
  assert.equal(afterOmen.battle.units[0].hp,hp0)
  assert.equal(hp1-afterOmen.battle.units[1].hp,500)
  // Boss omen inflicts thematic debuff (fire -> burn) on hit non-invincible unit
  assert.ok(afterOmen.battle.units[1].debuffs.includes('burn'))
  // Victory populates lastVictoryLoot summary and enforces 5s inter-battle cooldown
  afterOmen.battle.boss!.hp=1
  afterOmen.player.settings.battleSpeed=2
  const won=executeBattleTurn(afterOmen.player,afterOmen.roster,afterOmen.battle,random,7)
  assert.equal(won.battle.result,'won')
  assert.equal(won.battle.respawnMs,5000)
  assert.ok(won.battle.lastVictoryLoot)
  assert.equal(won.battle.lastVictoryLoot?.raidId,'lord')
  assert.ok(won.battle.lastVictoryLoot!.gold>0)
  assert.equal(won.battle.lastVictoryLoot!.staminaMode,'boosted')
  assert.ok(won.battle.lastVictoryLoot!.materialChance!>0.9)
  won.battle.faEnabled=true
  const wait3s=stepBattleTick(won.player,won.roster,won.battle,3000,0,random,8)
  assert.equal(wait3s.battle.result,'won')
  assert.equal(wait3s.battle.respawnMs,2000)
  const waitDone=stepBattleTick(wait3s.player,wait3s.roster,wait3s.battle,2000,0,random,9)
  assert.equal(waitDone.battle.result,null)
  assert.equal(waitDone.battle.turn,1)
 })
})

describe('soft stamina and controlled material drops',()=>{
 const win=(raidId:string,stamina:{current:number;max:number}|undefined,rng:()=>number,aura=0)=>{
  const s=started(raidId)
  if(stamina)s.player.stamina={...stamina,regenCarryMs:0}
  else delete s.player.stamina
  s.battle.boss!.hp=1
  return executeBattleTurn(s.player,s.roster,s.battle,rng,10,aura)
 }
 test('tier tables for stamina cost and material chance honor per-raid overrides',()=>{
  const byTier=(t:number)=>RAIDS.find(r=>r.tier===t)!
  const cost=[0,4,6,8,10,12,15],chance=[0.85,0.75,0.68,0.6,0.52,0.45,0.4]
  for(let t=0;t<=6;t++){assert.equal(getRaidStaminaCost(byTier(t)),cost[t]);assert.equal(getRaidMaterialChance(byTier(t)),chance[t])}
  const base=byTier(1)
  assert.equal(getRaidStaminaCost({...base,staminaCost:2}),2)
  assert.equal(getRaidMaterialChance({...base,drops:{...base.drops,materialChance:0.33}}),0.33)
  assert.equal(computeEffectiveMaterialChance(byTier(0),1,1.25),0.98) // upper clamp
  assert.equal(computeEffectiveMaterialChance(byTier(6),1,0.5),0.2)
  assert.equal(computeEffectiveMaterialChance({...base,drops:{...base.drops,materialChance:0.1}},1,0.5),0.15) // lower clamp
  assert.equal(getMaxStamina(1),100);assert.equal(getMaxStamina(26),150);assert.equal(getMaxStamina(51),200);assert.equal(getMaxStamina(999),200)
  assert.deepEqual(createV2State(0,1).player.stamina,{current:100,max:100,regenCarryMs:0})
  assert.equal(createV2State(0,1).player.materials.stamina_tonic,2)
 })
 test('enough stamina => boosted win spends stamina; exhausted => low mode halves rewards and keeps farming',()=>{
  const raid=RAID_BY_ID.lord,cost=getRaidStaminaCost(raid)
  assert.ok(cost>0)
  const boosted=win('lord',{current:cost,max:100},()=>0.01)
  const loot=boosted.battle.lastVictoryLoot!
  assert.equal(loot.staminaMode,'boosted');assert.equal(loot.staminaSpent,cost)
  assert.equal(boosted.player.stamina!.current,0)
  assert.equal(loot.gold,Math.round(raid.gold*1.2));assert.equal(loot.xp,Math.round(raid.xp*1.2))
  assert.equal(boosted.player.gold,loot.gold)
  assert.ok((boosted.battle.logs||[]).some(l=>/boosted/.test(l.ops)&&!/[\u4e00-\u9fff]/.test(l.ops)))
  // exhausted: no spend, half rewards, run still resolves and respawns
  const low=win('lord',{current:cost-1,max:100},()=>0.01)
  const lowLoot=low.battle.lastVictoryLoot!
  assert.equal(lowLoot.staminaMode,'low');assert.equal(lowLoot.staminaSpent,0)
  assert.equal(low.player.stamina!.current,cost-1)
  assert.equal(lowLoot.gold,Math.round(raid.gold*0.5));assert.equal(lowLoot.xp,Math.round(raid.xp*0.5))
  assert.ok(lowLoot.gold<loot.gold)
  assert.ok((low.battle.logs||[]).some(l=>/low-power/.test(l.ops)))
  low.battle.faEnabled=true
  const next=stepBattleTick(low.player,low.roster,low.battle,6000,0,()=>0.5,20)
  assert.equal(next.battle.result,null,'low mode must keep auto-run going')
  assert.ok(next.battle.turn>=0&&next.battle.activeRaidId==='lord')
  // T0 never costs stamina yet counts as boosted
  const t0=win('tutorial',{current:0,max:100},()=>0.01)
  assert.equal(t0.battle.lastVictoryLoot!.staminaMode,'boosted');assert.equal(t0.battle.lastVictoryLoot!.staminaSpent,0)
  // legacy state without stamina is treated as full
  const legacy=win('lord',undefined,()=>0.01)
  assert.equal(legacy.battle.lastVictoryLoot!.staminaMode,'boosted');assert.equal(legacy.player.stamina!.current,100-cost)
 })
 test('defeat never spends stamina; natural regen, focus, task completion and tonics restore it',()=>{
  const s=started('lord');s.player.stamina={current:50,max:100,regenCarryMs:0}
  s.battle.units.forEach(u=>{u.hp=0})
  const lost=executeBattleTurn(s.player,s.roster,s.battle,random,5)
  assert.equal(lost.battle.result,'lost');assert.equal(lost.player.stamina!.current,50)
  // natural regen: 3 min => +1 with carry
  let p=regenStamina(s.player,179999)
  assert.equal(p.stamina!.current,50);assert.equal(p.stamina!.regenCarryMs,179999)
  p=regenStamina(p,1)
  assert.equal(p.stamina!.current,51);assert.equal(p.stamina!.regenCarryMs,0)
  p=regenStamina(p,180000*10+5)
  assert.equal(p.stamina!.current,61);assert.equal(p.stamina!.regenCarryMs,5)
  p.stamina={current:130,max:100,regenCarryMs:0}
  assert.equal(regenStamina(p,180000*5).stamina!.current,130,'overflow from tonics is kept but never grown by regen')
  const full=regenStamina({...p,stamina:{current:99,max:100,regenCarryMs:0}},180000*5).stamina!
  assert.equal(full.current,100);assert.equal(full.regenCarryMs,0)
  // regen also runs through stepBattleTick and resolveOffline
  const idle=initial();idle.player.stamina={current:10,max:100,regenCarryMs:0}
  assert.equal(stepBattleTick(idle.player,idle.roster,idle.battle,180000,0,random,1).player.stamina!.current,11)
  const off=resolveOffline(idle,180000*20,0,random,2)
  assert.equal(off.player.stamina!.current,30)
  // focus / completion / tonic via reducer
  let st=initial();st.player.stamina={current:80,max:100,regenCarryMs:0};st.player.materials.stamina_tonic=2
  st=dispatchV2Action(st,{type:'work.focus',minutes:3},1).state
  assert.equal(st.player.stamina!.current,86)
  st=dispatchV2Action(st,{type:'work.complete',outcome:'failed',durationMs:60000},2).state
  assert.equal(st.player.stamina!.current,86)
  st=dispatchV2Action(st,{type:'work.complete',outcome:'success',durationMs:60000},3).state
  assert.equal(st.player.stamina!.current,96)
  st=dispatchV2Action(st,{type:'work.focus',minutes:30},4).state
  assert.equal(st.player.stamina!.current,100,'focus restores are capped at max')
  let res=dispatchV2Action(st,{type:'stamina.drink'},5)
  assert.equal(res.state.player.stamina!.current,150);assert.equal(res.state.player.materials.stamina_tonic,1)
  assert.equal(/[\u4e00-\u9fff]/.test(res.message.ops),false)
  assert.throws(()=>dispatchV2Action(res.state,{type:'stamina.drink'},6),'no tonic is wasted at the max+50 cap')
  const topUp=initial();topUp.player.stamina={current:120,max:100,regenCarryMs:0};topUp.player.materials.stamina_tonic=1
  res=dispatchV2Action(topUp,{type:'stamina.drink'},6)
  assert.equal(res.state.player.stamina!.current,150,'tonic overflow is capped at max+50');assert.equal(res.state.player.materials.stamina_tonic,0)
  assert.throws(()=>dispatchV2Action(res.state,{type:'stamina.drink'},7))
  // rank change keeps max in sync
  const ranked=initial();ranked.player.rank=26
  assert.equal(dispatchV2Action(ranked,{type:'raid.stop'},1).state.player.stamina!.max,150)
  // tonic shop entries exist
  for(const id of ['bronze_tonic','dust_tonic'])assert.equal(MEDAL_SHOP.find(x=>x.id===id)?.material,'stamina_tonic')
 })
 test('material drops follow tier chance x drop multiplier x stamina state',()=>{
  const raid=RAID_BY_ID.lord,base=getRaidMaterialChance(raid)
  const hit=win('lord',{current:100,max:100},()=>0.01),miss=win('lord',{current:100,max:100},()=>0.99)
  assert.equal(hit.battle.lastVictoryLoot!.materialChance,Math.round(base*1.25*100)/100)
  assert.equal(hit.battle.lastVictoryLoot!.materialAmount,raid.drops.amount+1) // chance >= 0.85 allows the 25% crit (+1)
  assert.equal(hit.player.materials[raid.drops.material],raid.drops.amount+1)
  assert.equal(miss.battle.lastVictoryLoot!.materialAmount,0)
  assert.equal(miss.player.materials[raid.drops.material]??0,0)
  const low=win('lord',{current:0,max:100},()=>0.01)
  assert.equal(low.battle.lastVictoryLoot!.materialChance,Math.round(base*0.5*100)/100)
  // 0.5 roll: boosted (0.94) hits, low (0.38) misses
  assert.equal(win('lord',{current:100,max:100},()=>0.5).battle.lastVictoryLoot!.materialAmount,raid.drops.amount)
  assert.equal(win('lord',{current:0,max:100},()=>0.5).battle.lastVictoryLoot!.materialAmount,0)
  // drop multiplier (aura) raises the chance
  const aura=win('lord',{current:100,max:100},()=>0.01,0.4)
  assert.equal(aura.battle.lastVictoryLoot!.materialChance,0.98)
  // high-chance tiers can crit for +1
  const t0=win('tutorial',{current:100,max:100},()=>0.01)
  assert.equal(t0.battle.lastVictoryLoot!.materialChance,0.98)
  assert.equal(t0.battle.lastVictoryLoot!.materialAmount,RAID_BY_ID.tutorial.drops.amount+1)
 })
})
