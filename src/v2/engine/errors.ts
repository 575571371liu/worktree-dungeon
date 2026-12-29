const translations:Record<string,string> = {
 'Battle unavailable':'当前没有可进行的战斗。','Invalid potion target':'药水目标无效。','Potion unavailable':'当前无法使用药水。','Raid unavailable':'副本尚未开放。','Skill unavailable':'当前无法使用该技能。','Summon unavailable':'当前无法召唤。','Unit unavailable':'队员当前无法行动。',
 'Insufficient materials':'材料不足。','Invalid awakening':'无法进行该觉醒。','Invalid gem':'词条无效。','Invalid material':'材料无效。','Invalid preset':'编成无效。','Invalid weapon':'武器无效。','Maximum skill level':'词条已达最高等级。','Maximum star':'武器已达最高星级。','Weapon is equipped':'武器正在使用。','Weapon unavailable':'找不到该武器。',
 'Insufficient chests':'专注宝箱不足。','Item unavailable':'无法兑换该物品。','Pick unavailable':'当前无法选择该奖励。','Unknown reward':'奖励不存在。','Ally is not owned':'尚未获得该队友。','Invalid grid':'武器盘无效。','Invalid main weapon':'主武器不符合职业要求。','Summon is not owned':'尚未获得该召唤兽。','Three distinct allies are required':'需要三位不同的队友。','Weapon is not owned':'尚未获得该武器。','Invalid crop':'作物无效。',
 'Recipe unavailable':'该武器暂无打造配方。','Stage locked':'尚未解锁该打造阶段。','Insufficient gold':'金币不足。','Inventory full':'仓库已满（300格），请先分解多余武器。',
 'Mono-element trial requires all 4 units to share one element.':'纯色试炼要求全队 4 人同属性。','Invalid layer':'层数超出可用范围。','Main weapon required':'请先为当前职业装备主手武器。'
}
export class V2Error extends Error {
 readonly zh:string
 readonly ops:string
 constructor(ops:string){super(ops);this.name='V2Error';this.ops=ops;this.zh=translations[ops]??'无法完成此操作。'}
}
export const error = (ops:string):V2Error => new V2Error(ops)
