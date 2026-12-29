# Worktree Dungeon v2.0 — 全角色 / 守护兽 / 敌方 Boss 美术设定与出图规格书

> 本文档可直接交给专业美术设计师，或用于 AI 辅助生成 + 人工精修。
> 所有资源 ID（文件名）已与代码仓库 `src/v2/content/` 一一对齐，交付后可直接放入 `src/panel/assets/` 零改名接入。

---

## 一、总体风格与技术规格（必读红线）

### 1.1 美术风格定位
- **核心风格**：**16-bit 复古西幻高对比像素风（Retro Western Fantasy Pixel Art）**，参考 *Slice & Dice* / *Into the Breach* / *Octopath Traveler* 像素小人风格。
- **风格关键词**：清晰硬朗剪影、明快块面配色、一眼识别职业/武器/属性、无写实油腻感、无廉价 Q 版大头贴感、**严禁任何修仙/仙侠/水墨元素**。
- **画面结构对齐 UI**：
  - **Boss 舞台区**：顶部居中宽画幅展示单个 Boss 完整站姿（带轻微脚底接触阴影），压迫感随阶梯（T0 → T6）递增。
  - **4 人小队卡片**：2×2 网格，每张卡左侧为正方形角色全身立绘（小人像素站姿，非半身大头照，更有复古 RPG 战棋味）。
  - **守护兽/召唤栏**：紧凑正方形图标，突出神兽/巨兽头部或标志性剪影。

### 1.2 图片尺寸与导出规范

| 资产类别 | 逻辑像素网格（实际画感） | 交付画布尺寸（PNG） | 画面内实际显示尺寸 | 人物/怪物朝向 | 留白安全区 | 放置目录 |
|---|---|---|---|---|---|---|
| **主角 12 职业** | 32×32 px 像素感 | **128×128 px**（4× 整数倍放大，无模糊） | 44×44 ~ 48×48 px | **朝右（面向右前方 3/4）** | 四周 ≥ 8 px | `src/panel/assets/classes/<id>.png` |
| **30 名队友 + 6 传奇伙伴** | 32×32 px 像素感 | **128×128 px**（4× 整数倍放大） | 44×44 ~ 48×48 px | **朝右（面向右前方 3/4）** | 四周 ≥ 8 px | `src/panel/assets/allies/<id>.png` |
| **14 只守护兽（召唤石）** | 32×32 px 像素感 | **128×128 px**（4× 整数倍放大） | 36×36 ~ 48×48 px | **正面或朝右 3/4** | 四周 ≥ 8 px | `src/panel/assets/summons/<id>.png` |
| **T0~T3 常规/领主 Boss** | 48×48 px 像素感 | **192×192 px**（4× 整数倍放大） | 72×72 ~ 96×96 px | **正面微朝左（压迫视角）** | 四周 ≥ 12 px | `src/panel/assets/bosses/<id>.png` |
| **T4~T6 古龙 / 终局巨型 Boss** | 64×48 px 宽幅像素感 | **256×192 px**（4× 整数倍放大） | 128×96 px | **正面微朝左（展翼/巨体）** | 四周 ≥ 12 px | `src/panel/assets/bosses/<id>.png` |

### 1.3 必须遵守的 6 条硬性技术标准
1. **透明背景（PNG-32 Alpha）**：纯透明背景，**严禁**带白色底框、棋盘格假透明、环境地面方块、文字水印或边框。
2. **双主题可读性描边**：角色与怪物最外圈必须带有 **1 逻辑像素（导出图中 4px）的深色硬边外轮廓 `#161822`**（暗属性角色可在深色外轮廓内侧加 1px 高亮紫/银边缘光），确保在 **浅色底 `#FFFFFF`** 和 **深色底 `#11161D`** 上都清晰锐利不融背景。
3. **禁止抗锯齿模糊（No Anti-Aliasing / Nearest-Neighbor）**：导出放大必须使用 **最近邻插值（Nearest Neighbor）**，边缘锐利，无半透明毛边（仅脚底可留 1 层统一 30% 透明深色椭圆接触阴影，或完全不留阴影由 CSS 统一画投影——**推荐完全不画地面阴影，由前端 CSS 统一绘制脚底椭圆影，最干净统一**）。
4. **单色系克制（Palette Discipline）**：每个角色/Boss 主色调 ≤ 3 种（主属性色 + 金属/布料中性色 + 1 处高亮焦点色），总色数控制在 12~24 色，缩到 44px 时不能糊成一团。
5. **一致性锚点**：
   - 所有我方角色（主角 + 队友 + 传奇伙伴）**身高比例一致**（约 2.2~2.5 头身复古像素小人，脚底对齐画布底部向上 12px 处）。
   - 所有 Boss 随阶梯增大体型：T0/T1 占画布高度 65%，T2/T3 占 78%，T4~T6 古龙/神明占 88% 且横向张开翅膀或光环。
6. **单帧静态优先**：首期只需每角色 1 张精修 **待机战斗姿态（Idle Battle Stance）**，前端已配轻量待机呼吸/受击抖动动效；后续如扩 2 帧呼吸动画再按 `<id>_idle2.png` 补充。

---

## 二、6 属性标准色板（全员统一遵守）

| 属性 | 代码 | 主色（服装/鳞片/光效） | 高亮焦点色 | 暗部阴影色 | 视觉元素符号 |
|---|---|---|---|---|---|
| **火 Fire** | `fire` | 绯红 `#E5484D` / 熔橙 `#F76B15` | 炽金 `#FFD166` | 暗褐 `#5C1B1E` | 烈焰、火星、赤铜甲 |
| **水 Water** | `water` | 蔚蓝 `#2563EB` / 冰青 `#38BDF8` | 冰白 `#E0F2FE` | 深海蓝 `#172554` | 冰晶、水纹、银鳞甲 |
| **土 Earth** | `earth` | 琥珀 `#D97706` / 陶土 `#92400E` | 秘金 `#FBBF24` | 岩褐 `#451A03` | 晶岩、符文盾、重铜铠 |
| **风 Wind** | `wind` | 翠绿 `#16A34A` / 青碧 `#34D399` | 嫩青 `#BBF7D0` | 深林绿 `#14532D` | 羽翼、风披风、银绿刃 |
| **光 Light** | `light` | 圣金 `#F59E0B` / 象牙白 `#F8FAFC` | 辉光白 `#FEF9C3` | 暖灰金 `#785A28` | 光环、圣十字、白银铠 |
| **暗 Dark** | `dark` | 暗紫 `#7C3AED` / 鸦黑 `#312E4B` | 霓虹紫 `#C084FC` / 猩红 `#F43F5E` | 虚空黑 `#13111C` | 蝠翼、鸦羽、蚀月纹 |

---

## 三、通用生图提示词模板（保证整套图风格 100% 统一）

> **使用方式**：如果使用 AI 生成（Midjourney / Flux / SDXL / Nano Banana / PixelLab）再由美术精修，请将下方 **【全局母版前缀】+【单条角色描述】+【通用负面提示词】** 拼接使用，并开启透明背景或用纯绿/纯品红幕抠图后按最近邻降采样回 32×32（角色）或 48×48 / 64×48（Boss），最后 4× 最近邻放大导出。

### 3.1 我方角色通用母版提示词（主角 / 队友 / 传奇伙伴）
```text
[Style Prefix - Hero/Ally]
16-bit retro western fantasy pixel art character sprite, full body idle battle stance facing right (3/4 front-right view), chibi 2.5-head proportions like Slice & Dice and Into the Breach, crisp 32x32 pixel grid aesthetic, bold clean silhouette, 1px dark ink outline (#161822), limited 16-color palette with cel-like pixel shading, centered with generous padding, pure solid transparent background (no floor, no shadow, no frame, no text), sharp nearest-neighbor pixels, readable at 48x48px.
```

### 3.2 守护兽（召唤石）通用母版提示词
```text
[Style Prefix - Summon]
16-bit retro western fantasy pixel art mythical guardian creature icon, bust or compact full creature facing front-right, crisp 32x32 pixel grid aesthetic, iconic silhouette, 1px dark ink outline (#161822), limited vivid elemental palette, centered with padding, pure transparent background (no card frame, no text, no floor), sharp nearest-neighbor pixels, readable at 40x40px.
```

### 3.3 敌方 Boss 通用母版提示词
```text
[Style Prefix - Boss]
16-bit retro western fantasy pixel art boss monster sprite, intimidating full body battle stance facing front-left, crisp 48x48 (or 64x48 for huge dragons) pixel grid aesthetic, dramatic silhouette, 1px dark ink outline (#161822), high-contrast elemental accents, centered with padding, pure transparent background (no ground, no UI bar, no text, no border), sharp nearest-neighbor pixels, readable at 96px height.
```

### 3.4 通用负面提示词（Negative Prompt — 全部适用）
```text
blurry, anti-aliased, soft gradient, 3D render, realistic photo, oil painting, chibi anime big-head glossy, xianxia, chinese cultivation robes, ink wash, text, watermark, UI frame, card border, background scenery, floor tiles, drop shadow, cropped limbs, multiple characters, extra limbs, messy noisy pixels, low contrast outline.
```

---

## 四、主角 12 职业清单（`src/panel/assets/classes/<id>.png`，128×128 px）

> 主角为同一位冒险者（银白短发/中性利落体型，方便玩家代入）穿戴不同职业装备的 12 套造型；所有职业共用统一脸型与发型特征，通过铠甲、披风与武器一眼区分。

| 批次 | ID（文件名） | 中文名 | 阶位 | 擅长武器 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|
| **A** | `novice` | 见习战士 | T1 | 剑/斧 | 铁质胸甲+深蓝布衣+棕色皮肩带，右手持标准精铁直剑，左手小圆木盾，干练新手冒险者感 | `young silver-haired novice adventurer wearing light steel breastplate over navy tunic, brown leather belt, holding an iron longsword and small round buckler, classic starter RPG fighter` |
| **B** | `apprentice_mage` | 见习法师 | T1 | 杖 | 深蓝尖顶法袍+金边斗篷，手持镶嵌蓝水晶的橡木短杖，另一手浮现微小奥术火星 | `silver-haired apprentice mage in indigo hooded cloak with brass trim, holding an oak staff topped with a glowing cyan crystal, tiny arcane spark in off-hand` |
| **B** | `scout` | 见习斥候 | T1 | 弓/匕首 | 墨绿皮甲+短斗篷+腰间箭囊，手持轻型反曲猎弓，微蹲敏捷站姿 | `silver-haired agile scout in forest-green leather vest and short scarf, quiver on back, holding a recurve hunting bow in ready stance` |
| **A** | `paladin` | 圣骑士 | T2 | 剑/枪 | 银白厚重全身板甲+皇家蓝金边披风，左手巨型金十字塔盾，右手圣光长剑，沉稳坚不可摧 | `silver-haired paladin hero in gleaming white-and-silver full plate armor, royal blue cape with gold trim, holding a massive golden-cross tower shield and radiant broadsword` |
| **A** | `shadow` | 暗影剑士 | T2 | 剑 | 炭黑高领皮甲+暗紫残破短披风+半面面罩，双持或反握萦绕紫雾的细长魔剑，冷峻刺客风 | `silver-haired shadow fencer in charcoal high-collar leather coat, torn dark violet cloak, half-mask, gripping a slim dark-purple glowing rapier, sleek agile stance` |
| **A** | `sage` | 大贤者 | T2 | 杖 | 象牙白圣洁长袍+金青纹饰披肩，手持高大鎏金星月长杖，身周微浮两颗浅金光点 | `silver-haired grand sage in ivory white ornate robes with gold and teal stole, holding a tall gilded crescent-sun staff, two tiny floating golden runes` |
| **B** | `berserker` | 狂战士 | T2 | 斧/剑 | 暗红兽皮肩铠+黑色重战甲，双肩扛着巨大绯红双刃战斧，披风飞扬，充满野性力量 | `silver-haired berserker warrior in blackened iron armor with crimson fur pauldrons, hefting a massive double-bladed crimson battleaxe over shoulder, fierce stance` |
| **B** | `ranger` | 游侠神射手 | T2 | 弓 | 翠绿精工鳞甲+飞羽护肩+单眼风镜，拉开缠绕青色风纹的长弓，箭尖发亮 | `silver-haired master ranger in emerald scale tunic with feathered shoulder guard, brass monocle, drawing an ornate wind-infused longbow with glowing green arrow` |
| **B** | `warlock` | 秘术术士 | T2 | 杖 | 深紫黑长礼服+赤金符文腰带，左手悬浮打开的紫色魔导书，右手握黑曜石短杖 | `silver-haired arcane warlock in dark plum tailcoat with gold sigil sash, floating open purple grimoire in left hand, obsidian scepter in right hand` |
| **B** | `grand_crusader` | 圣殿大统领 | T3 | 剑/枪 | 圣金白银双色狮鹫重铠+背后微型圣光双翼披风，手持神圣骑枪与金光圆盾，终局统帅威严 | `silver-haired grand crusader commander in radiant gold-and-white winged plate armor, flowing white royal mantle, wielding a glowing golden lance and radiant crest shield` |
| **B** | `blade_sovereign` | 星界剑圣 | T3 | 剑 | 藏青星纹轻铠+飘逸白银长围巾，右手星辉太刀/长剑，身旁悬浮 2 把微缩光剑，极致速度感 | `silver-haired astral blade sovereign in midnight-blue starry armor with flowing white scarf, wielding a luminous starlight longsword with two tiny floating spectral blades behind` |
| **B** | `arch_chronomancer` | 时空大魔导 | T3 | 杖 | 深蓝鎏金星象长袍+背后悬浮旋转金色时钟光环，手持沙漏法杖，高贵神秘 | `silver-haired arch chronomancer in royal blue star-embroidered robes, floating golden clockwork halo behind back, wielding a radiant hourglass staff` |

---

## 五、卡池具名队友 30 名清单（`src/panel/assets/allies/<id>.png`，128×128 px）

> 严格按 6 属性 × 5 人分布（每属性含 1 R + 2 SR + 2 SSR）。SSR 角色造型比 R/SR 更华丽（披风/纹饰/发光武器/光环细节更丰富），方便玩家在抽卡与小队中一眼区分稀有度！

### 5.1 火属性 Fire（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `aria` | 阿莉娅 | R | 剑 | 破甲/单体斩 | 红棕高马尾女剑士，赤红短斗篷+轻铁护胸，手持略带火星的弯刃骑士剑，英气飒爽 | `red-brown ponytail female swordfighter in crimson short cape and light steel cuirass, holding a flame-etched knight sword, energetic battle stance` |
| **A** | `gwen` | 格温 | SR | 杖 | 驱散/火球 | 橙红卷发宫廷女火法，深红镶金法袍+小尖帽，手举燃烧红宝石短杖，灵动聪慧 | `auburn curly-haired fire sorceress in burgundy robe with gold trim and small pointed hat, holding a ruby flame wand with small fire orb` |
| **B** | `kain` | 凯恩 | SR | 斧 | 猛攻/蓄力 | 黑发络腮胡壮硕矮人/重甲铁匠战士，赤铜锻造围裙+护臂，扛着烧红刃口的熔炉战斧 | `stocky black-bearded forge warrior in bronze blacksmith armor and leather apron, carrying a red-hot glowing molten battleaxe` |
| **B** | `valeria` | 瓦莱丽娅 | SSR | 枪 | 满血爆发/连击 | 金红长发赤龙女骑士，龙鳞纹红金战铠+红色羽毛头盔饰，手持燃烧炽金枪尖的长龙枪，英姿华贵 | `SSR crimson dragon knight woman with flowing golden-red hair, ornate red-and-gold dragon-scale plate armor, feathered helm crest, wielding a blazing halberd lance` |
| **B** | `ignis_bard` | 罗兰 | SSR | 剑 | 全队增益/追伤 | 绯红礼服贵族吟游剑客，白羽宽檐帽+金线绣纹红斗篷，一手细剑一手黄金鲁特琴/火焰音符 | `SSR flamboyant fire bard swordsman in scarlet aristocratic coat with gold embroidery, white-plumed cavalier hat, holding a flaming rapier and small golden lute` |

### 5.2 水属性 Water（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `celia` | 赛莉娅 | SR | 杖 | 全队治疗/净化/复活 | 浅蓝长发水之圣女，白蓝相间修女法袍+贝壳胸针，双手持镶嵌海蓝宝石的治愈圣杖，温柔圣洁 | `pale-blue long-haired water priestess in white and azure ceremonial robes with pearl brooch, holding a glowing sapphire healing staff` |
| **B** | `marcus` | 马库斯 | R | 枪 | 防御/护盾 | 海军蓝制服港口重盾卫，银灰头盔+锚纹铁盾+短叉枪，敦厚可靠 | `sturdy harbor sentinel in navy blue surcoat and steel helm, holding an anchor-emblem iron shield and short trident spear` |
| **B** | `lyra` | 莱拉 | SR | 弓 | 减速/冰箭 | 银蓝短发寒霜女猎手，白色毛领冰蓝大衣，拉满半透明冰晶长弓 | `silver-blue bob-haired frost archer girl in ice-blue winter coat with white fur trim, drawing a crystalline ice bow` |
| **B** | `seraphina` | 塞拉菲娜 | SSR | 杖 | 全队爆发/冰晶护罩 | 冰白长卷发冰冠女大公，深蓝鎏银宫廷长裙+冰晶王冠，身后飘浮三枚棱形冰晶，优雅威严 | `SSR ice archduchess with snow-white long hair and frost tiara, royal sapphire-and-silver ballgown armor, holding a crystal scepter with three floating ice shards` |
| **B** | `corvus` | 科尔武斯 | SSR | 枪 | 必杀充能/连击 | 深蓝海盗/舰队船长长风衣+金色肩章+眼罩，手持蓝雷涌动的海王鱼叉长枪，潇洒不羁 | `SSR naval sky-sea captain in deep indigo longcoat with gold epaulets and eyepatch, wielding a glowing blue sea-king trident spear` |

### 5.3 土属性 Earth（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `borin` | 博林 | R | 斧 | 嘲讽护卫/免死/降攻 | 棕红大胡子重甲盾斧矮人老兵，厚实黄铜肩甲+岩石纹战斧，稳如山岳 | `broad-shouldered bearded veteran dwarf warrior in thick bronze-and-ochre plate armor, wielding a rugged stone-etched waraxe, immovable tank stance` |
| **B** | `tessa` | 泰莎 | SR | 斧 | 破甲/炼金药剂 | 棕发双麻花辫炼金工匠少女，护目镜+卡其工装裙+腰间药水瓶，扛着黄铜炼金战锤 | `brown twin-braided alchemist girl wearing brass goggles, khaki workshop apron with potion vials, carrying a gleaming brass warhammer` |
| **B** | `garrick` | 加里克 | SR | 剑 | 护盾/反击 | 琥珀色重骑士盔甲+棕色披风，双手握厚重巨刃大剑，头盔留缝露坚毅双目 | `earth knight in amber-bronze heavy armor and brown cloak, gripping a wide massive greatsword, stoic guardian pose` |
| **B** | `aurelia` | 奥蕾莉娅 | SSR | 杖 | 满血增益/晶石盾 | 黑发金瞳沙漠/晶石女贤者，白金异域法袍+浮空琥珀六角晶石环，手持黄金圣甲虫权杖 | `SSR desert crystal sage woman with dark hair and golden eyes, white-and-amber ornate robes, floating golden hexagonal crystals around her, holding a gilded crystal staff` |
| **B** | `magnus` | 马格努斯 | SSR | 斧 | 全队护盾/残血加防 | 狮鬃金发中年重装大将军，黄金雄狮胸铠+深棕王者披风，手持巨型符文地裂战斧，霸气外露 | `SSR lion-hearted earth general with golden mane-like hair, ornate gold lion-crest heavy plate armor, deep brown mantle, wielding a colossal glowing rune greataxe` |

### 5.4 风属性 Wind（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `darin` | 达林 | SR | 弓 | 推迟大招/延长充能/闪避 | 翠绿兜帽游侠青年，浅褐轻皮甲+飘逸青色长围巾，手执精灵木长弓，灵巧飘逸 | `emerald-hooded elven-style wind ranger in light tan leather armor and flowing teal scarf, holding a sleek greenwood longbow` |
| **B** | `pip` | 皮普 | R | 匕首/剑 | 连击/偷窃掉率 | 亚麻发灵动少年盗贼，绿黑拼色短夹克+腰间钱袋，双持银色弯短剑 | `nimble blonde rogue boy in dark-green vest with coin pouch, dual-wielding twin silver daggers in agile stance` |
| **B** | `sylvi` | 希尔薇 | SR | 杖 | 治疗/加速/驱散 | 薄荷绿长发林间精灵牧师，白绿叶纹长裙+花环头饰，手持缠绕青藤的竖琴/风铃法杖 | `mint-green haired forest elf healer girl in white-and-leaf-green dress with small floral wreath, holding a vine-wrapped wind chime staff` |
| **B** | `zephyr_knight` | 维克托 | SSR | 剑 | 多段连击/追伤 | 银灰长发苍穹骑士，白绿轻灵羽翼纹战甲+长飘青风披风，持发光翠绿旋风骑士剑 | `SSR skywind knight with silver-grey hair, sleek white-and-emerald winged armor, flowing gale cape, wielding a luminous emerald windblade sword` |
| **B** | `freya` | 芙蕾雅 | SSR | 枪 | 闪避护罩/全队连击 | 金发翠绿羽翼头饰风之女武神，白金轻甲+碧绿飘带，手持缠绕雷风的圣银战枪 | `SSR wind valkyrie woman with braided blonde hair and emerald winged circlet, white-gold battle dress, wielding a storm-charged silver spear` |

### 5.5 光属性 Light（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `hugo` | 雨果 | R | 枪 | 全队护盾/回复 | 金短发年轻圣堂枪兵，白蓝制式半身甲，右手持银枪、左手小盾，端正阳光 | `blonde young temple spearman in white-and-blue half-plate uniform, holding a polished silver spear and small crest buckler` |
| **B** | `claire` | 克莱尔 | SR | 杖 | 净化/复活/回血 | 浅金长发圣堂修女，洁白金边修女服+蓝色头纱，手捧发光圣典与黄金十字短杖 | `soft-blonde cathedral nun healer in pristine white habit with gold trim and sky-blue veil, holding a glowing prayer book and small golden cross rod` |
| **B** | `cedric` | 塞德里克 | SR | 剑 | 驱散/破甲 | 银发严肃审讯官，白底金纹长风衣+红色肩带，双手垂握修长白银裁决大剑 | `stern silver-haired inquisitor in white-and-gold long coat with crimson sash, gripping a slender radiant silver greatsword` |
| **A** | `elena` | 艾琳娜 | SSR | 枪 | **200% 双发必杀**/多段/驱散 | 金白长发耀眼女圣枪手，纯白鎏金华丽羽翼轻铠+背后小光轮，手持双头圣辉龙枪，核心主力视觉 | `SSR radiant light lancer woman with flowing platinum-blonde hair, ornate white-and-gold winged cuirass, small golden halo behind shoulders, wielding a blazing twin-tipped holy lance` |
| **B** | `solomon` | 所罗门 | SSR | 杖 | 全队充能/免死/大盾 | 白须慈祥黄金大祭司，白金皇家圣袍+太阳金冠，手持巨型圣阳权杖，光芒温润 | `SSR venerable white-bearded high priest in imperial white-and-gold vestments with sunburst crown, holding a grand radiant sun scepter` |

### 5.6 暗属性 Dark（5 名）
| 批次 | ID | 中文名 | 稀有度 | 武器 | 战斗定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|---|
| **A** | `finn` | 芬恩 | SSR | 拳/剑 | 残血爆发/闪避/破甲 | 黑发红瞳暗影格斗家/刺客，紫黑紧身战衣+破损红围巾，双拳裹着霓虹紫暗焰拳套，凌厉炫酷 | `SSR dark-haired crimson-eyed shadow brawler in sleek black-and-violet combat tunic with tattered red scarf, fists wreathed in neon purple dark-flame gauntlets` |
| **B** | `vex` | 薇克丝 | R | 匕首/剑 | 降攻/中毒 | 紫黑短发夜鸦女刺客，黑皮短披风+银扣腰带，反手握双毒紫短刃 | `dark-violet short-haired night assassin girl in black leather cloak with silver buckles, reverse-gripping twin purple-edged daggers` |
| **B** | `mordred` | 莫德雷德 | SR | 剑 | 残血加防/免死 | 黑铁尖刺铠甲+暗红披风的叛逆黑骑士，头盔带短角，手持锯齿暗铁重剑 | `rebel dark knight in spiked black-iron armor and crimson-black cape, horned visor helm, wielding a serrated dark greatsword` |
| **B** | `lilith` | 莉莉丝 | SR | 杖 | 驱散/延迟/回血 | 紫黑长发暗红礼服女术士，蝙蝠小发饰+蕾丝高领，手举悬浮猩红水晶的黑曜法杖 | `gothic dark sorceress with long black-violet hair, small bat hairpins, crimson-and-black high-collar dress, holding an obsidian staff with floating ruby crystal` |
| **B** | `noctis` | 诺克提斯 | SSR | 剑 | 全队追伤/高上限必杀 | 银白碎发暗夜贵族公爵，黑紫鎏银燕尾军装+深紫星辰披风，单手提着紫电缠绕的暗星魔剑 | `SSR nocturnal vampire-duke swordsman with tousled silver hair, black-and-purple silver-trimmed tailcoat, starry dark cloak, holding a violet lightning-wreathed eclipse greatsword` |

---

## 六、长线制作 6 位传奇伙伴清单（`src/panel/assets/allies/<id>.png`，128×128 px）

> 传奇伙伴是数月长线打造出来的**终局巅峰角色**，外观辨识度要明显高于普通 SSR：必须自带标志性**神性光环 / 悬浮神器 / 王者披风**，成为玩家梦寐以求的收藏标杆！

| 批次 | ID | 中文名 | 属性 | 武器 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.1 母版） |
|---|---|---|---|---|---|---|
| **B** | `leg_fire` | 薪王·阿斯兰 | 火 | 剑 | 烈焰王冠+黑金焦灼帝铠+熊熊燃烧的红金火焰披风，手持熔岩裂纹巨剑，史诗王者感 | `legendary fire sovereign king wearing a burning ember crown and obsidian-gold royal plate armor, flaming crimson cape, wielding a colossal magma-cracked greatsword, epic mythic aura` |
| **B** | `leg_water` | 沧溟圣贤·梅林娜 | 水 | 杖 | 湛蓝星云长袍+身后悬浮金色海潮星盘，手持双环冰晶海神杖，圣洁而浩瀚 | `legendary ocean archmage woman in cosmic sapphire robes with a floating golden astrolabe ring behind her, holding an ornate twin-ring frost trident staff, mythic elegance` |
| **B** | `leg_earth` | 泰坦匠皇·布罗克 | 土 | 斧/拳 | 镶满发光琥珀符文的秘银泰坦重铠，双肩石柱护甲，手持雷金神匠战锤，如神造雕塑 | `legendary titan forgemaster in colossal mithril-and-amber rune armor with monolithic pauldrons, wielding a glowing golden god-forged warhammer` |
| **B** | `leg_wind` | 苍穹剑尊·艾尔文 | 风 | 剑 | 纯白翠绿双翼光羽披风+银风战甲，双持一长一短翡翠神风刃，凌空飘逸感 | `legendary sky swordmaster in pristine white-and-emerald light armor with luminous twin feather-wing cape, dual-wielding radiant emerald tempest blades` |
| **B** | `leg_light` | 晨曦圣王·亚瑟 | 光 | 剑 | 黄金白银圣王战铠+圣洁红金王者大披风+头顶光芒王冠，双手举起耀眼圣光大剑 | `legendary dawn king in radiant gold-and-white imperial plate armor, regal red-gold mantle, luminous crown halo, raising a blazing holy golden greatsword` |
| **B** | `leg_dark` | 虚空死神·赫卡忒 | 暗 | 杖/镰 | 暗紫星夜长袍+黑色鸦羽双翼+银色半月冠，手持紫光流转的巨型暗星死神镰刀 | `legendary void reaper goddess in dark starry violet robes with black raven wings and silver crescent crown, wielding a towering neon-violet astral scythe` |

---

## 七、守护兽（召唤石）14 只清单（`src/panel/assets/summons/<id>.png`，128×128 px）

> 用于编成页（2 主召 + 4 副召）与手动战斗召唤快捷栏，主体饱满、剪影一眼可辨。

| 批次 | ID | 中文名 | 属性 | 定位 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.2 母版） |
|---|---|---|---|---|---|---|
| **A** | `lord_fire` | 火焰领主 | 火 | 火领主主召 | 熔岩角与火焰鬃毛的赤红巨兽头像/上半身，眼冒金火 | `fiery horned lava behemoth guardian bust, blazing orange-gold mane and glowing eyes, volcanic red armor plates` |
| **A** | `lord_water` | 潮汐领主 | 水 | 水领主主召 | 蓝色晶鳍与珊瑚王冠的深海海龙兽，水波环绕 | `azure sea-serpent guardian bust with translucent ice fins and pearl crest, glowing cyan eyes` |
| **A** | `lord_earth` | 山岩领主 | 土 | 土领主主召 | 琥珀水晶镶嵌在花岗岩躯干上的巨型石傀儡领主 | `monolithic granite golem guardian bust studded with glowing amber crystals, golden rune core in chest` |
| **A** | `lord_wind` | 疾风领主 | 风 | 风领主主召 | 翡翠羽翼与青风鬃毛的苍穹巨狼/风神兽 | `emerald feathered sky-wolf guardian bust with windswept teal mane and glowing green eyes` |
| **A** | `lord_light` | 曙光领主 | 光 | 光领主主召 | 白银圣铠与金色光翼的圣辉天马/狮鹫神兽 | `radiant white-and-gold winged griffin guardian bust with glowing sun halo behind head` |
| **A** | `lord_dark` | 暮影领主 | 暗 | 暗领主主召 | 紫晶犄角与暗影蝠翼的深渊巨魔兽，猩红双目 | `obsidian horned shadow fiend guardian bust with neon-violet bat wings and crimson eyes` |
| **A** | `common` | 星辰巨兽 | 光 | 常规光环主召 | 黄金星环环绕的白银星界巨龙首，高贵神圣 | `celestial silver-gold astral dragon bust encircled by tiny golden star rings, serene mythic guardian` |
| **A** | `advantage` | 破晓巨兽 | 暗 | 属性/克制主召 | 半金半紫双色光翼的创世圣兽，象征打破上限 | `dual-toned gold-and-violet dawn phoenix-dragon guardian bust, radiant contrasting wings, mythic crest` |
| **B** | `sub_phoenix` | 炽焰凤凰 | 火 | 副召(复活/火攻) | 展翼燃烧的红金不死鸟，尾羽化作像素火花 | `blazing crimson-and-gold phoenix guardian icon spreading fiery wings, bright ember tail feathers` |
| **B** | `sub_leviathan` | 沧海巨鲲 | 水 | 副召(全队护盾) | 银白冰蓝星纹的巨大飞鲸/海兽，宁静宏伟 | `mystical frost-blue celestial sky-whale guardian icon with silver constellation markings` |
| **B** | `sub_titan` | 黄金巨像 | 土 | 副召(减伤/血量) | 戴古代黄金面具的巨型圣殿石像卫士 | `ancient golden-masked colossus guardian icon with glowing ochre shield runes` |
| **B** | `sub_griffin` | 苍穹狮鹫 | 风 | 副召(连击/加速) | 银白羽冠与碧绿羽翼的高贵狮鹫 | `noble emerald-and-white armored griffin guardian icon with spread wind wings` |
| **B** | `sub_archangel` | 圣辉炽天使 | 光 | 副召(伤害上限+10%) | 蒙眼白金铠甲六翼天使头像/半身，圣光环绕 | `serene golden-armored six-winged archangel guardian icon with white silk blindfold and radiant halo` |
| **B** | `sub_abyss_lord` | 深渊魔神 | 暗 | 副召(附加真伤) | 紫黑王冠与四瞳暗影魔神，散发不祥紫焰 | `menacing violet-crowned four-eyed abyssal archdemon guardian icon wreathed in purple void flames` |

---

## 八、敌方 Boss 32 档完整清单（`src/panel/assets/bosses/<id>.png`）

> 尺寸分级：**T0~T3 使用 `192×192 px`（48×48 逻辑像素）**；**T4~T6 古龙与终局神兽使用 `256×192 px`（64×48 宽幅逻辑像素）**。
> 敌人设计核心：**每一阶梯的压迫感、武器复杂度与光效层次必须肉眼可见地跃升**——新手怪朴素，中阶领主威严，古龙展翼遮天，创世零号具神明级几何圣光！

### 8.1 T0 入门教学（1 座，192×192 px）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版） |
|---|---|---|---|---|---|---|
| **A** | `tutorial` | 训练石像 | 风 | 教学多段打断 | 朴素灰白符文石块堆砌的古代练武傀儡，胸口嵌一块微亮青绿魔石，右臂石盾左臂木锤 | `ancient weathered stone training golem boss, mossy grey carved granite body with glowing green rune core in chest, stone buckler and blunt club, approachable starter boss` |

### 8.2 T1 六属初阶领主（6 座，192×192 px）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版） |
|---|---|---|---|---|---|---|
| **A** | `lord` | 烈焰领主 | 火 | 灼烧/多段打断 | 暗铁重甲+熔岩裂纹身躯的火炎巨像骑士，头生黑角，手持燃火黑钢巨剑 | `fire lord armored volcanic giant boss, obsidian plate cracked with glowing orange magma, horned iron helm, wielding a blazing heavy claymore` |
| **B** | `lord_water_t1` | 深潮巨蛇 | 水 | 厚盾/寒潮 | 盘踞水涡之上的蔚蓝鳞甲海蛇兽，颈侧张开冰晶鳍膜，口衔蓝珠 | `giant azure sea serpent boss coiled upright, translucent cyan ice-fin frills around neck, glowing aqua orb in jaws` |
| **B** | `lord_earth_t1` | 岩核魔像 | 土 | 反伤/重击 | 巨型双臂重锤石巨人，肩背长满发光琥珀水晶簇，下半身厚重如堡垒 | `hulking earth core golem boss with massive rocky fists, jagged glowing amber crystal clusters sprouting from shoulders` |
| **B** | `lord_wind_t1` | 苍风魔狼 | 风 | 减速/高速连击 | 肌肉虬结的翠绿魔纹巨狼，背脊竖起青风羽鬃，四爪带旋风刃气 | `ferocious giant gale wolf boss with dark-green fur, luminous emerald wind-blade mane along spine, wind aura around claws` |
| **B** | `lord_light_t1` | 圣光装甲骑士 | 光 | 护盾/裁决 | 骑乘白银战马（或高大全身圣铠）的无面圣殿巨骑，披风雪白，举黄金光戟 | `imposing towering faceless white-and-gold cathedral knight boss, radiant golden halberd and floating shield sigil` |
| **B** | `lord_dark_t1` | 暗影骸骨领主 | 暗 | 诅咒/吸能 | 披挂破烂暗紫王袍的巨型骸骨领主，空洞眼窝燃紫火，手持黑骨巨镰（对应你发的那张参考风格！） | `dark skeletal abyssal lord boss wearing tattered dark-violet royal mantle, glowing purple-red eyes, bat-wing pauldrons, wielding a glowing purple-edged dark blade` |

### 8.3 T2 元素试炼 & 巨龙降临（5 座，192×192 px）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版） |
|---|---|---|---|---|---|---|
| **B** | `trial_fire` | 熔核守卫 | 火 | 克制试炼 | 悬浮的赤铜锻炉构造体，中心旋转火红熔岩核心，四只浮空熔铁机械臂 | `floating bronze-and-obsidian magma construct guardian boss, spinning molten core in center, four hovering fiery iron arms` |
| **B** | `trial_water` | 霜晶水灵 | 水 | 克制试炼 | 优雅而危险的高大冰晶元素女灵，半透明冰蓝结晶裙摆，双手托寒冰旋涡 | `tall crystalline frost elemental spirit boss, sharp translucent ice-blue shards forming a royal silhouette, swirling frost orbs` |
| **B** | `trial_earth` | 砂岩狮鹫 | 土 | 克制试炼 | 黄铜羽翼与砂岩狮身的沙漠遗迹守护狮鹫，胸前嵌太阳宝石 | `desert sandstone and gilded-bronze sphinx griffin boss, spread stone-feather wings, glowing amber sun gem on chest` |
| **B** | `trial_wind` | 雷云鹰身女妖 | 风 | 克制试炼 | 碧绿羽翼与暴风长发的空中魔禽战士，爪握雷风双刃 | `storm harpy queen boss with wide emerald-and-silver feathered wings, windswept hair, crackling green-gold lightning talons` |
| **A** | `dragon` | 大地巨龙 | 土 | 50% 血线高伤考题 | 威武的经典西幻四足双翼岩鳞巨龙，琥珀晶棘沿脊背排列，双翼半展，极具压迫感 | `classic western fantasy earth dragon boss, heavy ochre-and-bronze armored scales, glowing amber spine spikes, half-spread leathery wings, roaring battle stance` |

### 8.4 T3 六属中阶领主（6 座，192×192 px）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版） |
|---|---|---|---|---|---|---|
| **A** | `lord_advanced` | 风暴领主 | 风 | 50% 血线驱散考题 | 悬浮于青色龙卷风眼中的苍穹羽翼风魔骑士，双持风暴巨刃，四周环绕绿色风环 | `storm lord hovering tempest knight boss with four glowing emerald wind wings, dual storm greatswords, swirling green cyclone ring` |
| **B** | `lord2_fire` | 焚城炎魔 | 火 | 烈焰增益+多段 | 双角恶魔形炎魔霸主，通体暗炭黑皮与金红烈焰纹，手挥火焰长鞭与熔岩大剑 | `balrog-style inferno demon lord boss, massive curved horns, dark charred body glowing with molten veins, holding a fire whip and flame greatsword` |
| **B** | `lord2_water` | 深渊海皇 | 水 | 禁疗+反伤冰甲 | 戴珊瑚皇冠的深海人鱼/章鱼海皇，银蓝皇袍下伸出 4 条发光触须，手持海神三叉戟 | `abyssal sea emperor boss wearing coral crown, glowing sapphire-and-silver armor, four bioluminescent tentacles below waist, wielding a grand storm trident` |
| **B** | `lord2_earth` | 晶界地王 | 土 | 极厚护盾+破甲 | 悬浮在巨大六边形黄金晶座上的水晶帝王，周身环绕 4 块旋转晶盾 | `crystal earth monarch boss levitating with four orbiting amber crystal shields, gilded geometric armor, holding an earthen scepter` |
| **B** | `lord2_light` | 审判炽天使 | 光 | 多层增益+需驱散 | 展开四翼金羽的威严白银审判天使，手持燃烧金色天平与光之大剑 | `judgment seraph boss with four radiant golden feathered wings, white-and-gold celestial armor, holding glowing scales of justice and light greatsword` |
| **B** | `lord2_dark` | 冥府黑骑士 | 暗 | 残血暴走+禁药 | 跨坐暗影梦魇骨马的冥府统领，黑紫尖刺重甲，举起吞噬紫光的冥界骑枪 | `underworld dread knight boss mounted on a shadowy spectral armored steed, black-violet spiked plate, raising a dark purple death lance` |

### 8.5 T4 六大古龙（6 座，**256×192 px 宽幅**）
> 全部采用 64×48 宽幅像素网格，突出“双翼舒展、盘踞天穹”的顶级巨龙史诗压迫感！

| 批次 | ID | 中文名 | 属性 | 预警招式考题 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版，注明 64x48 wide） |
|---|---|---|---|---|---|---|
| **A** | `ancient` | 磐岩古龙 | 土 | 2人必杀连锁打断 | 宽幅巨体太古岩龙，全身黑曜石与发光黄金晶脉交织，双翼如山岳展开，胸口巨型琥珀龙核 | `64x48 wide pixel art ancient earth elder dragon boss, colossal obsidian-and-gold crystalline scales, monumental spread wings, blazing amber dragon heart on chest` |
| **B** | `ancient_fire` | 炽阳古龙 | 火 | 多段攻击打断 | 炽白红金双翼如日冕燃烧的太阳古龙，头冠六角炎角，尾拖熔岩流火 | `64x48 wide pixel art solar fire elder dragon boss, wide wings blazing like a crimson-gold solar corona, six-horned flame crown, molten lava tail` |
| **B** | `ancient_water` | 极渊古龙 | 水 | 驱散+回血考题 | 修长优雅的冰晶深海古龙，透明极光冰翼宽阔展开，周身悬浮冰棱星环 | `64x48 wide pixel art abyssal frost elder dragon boss, majestic wide translucent aurora-ice wings, shimmering sapphire scales, floating frost crystal rings` |
| **B** | `ancient_wind` | 天穹古龙 | 风 | 高段连击打断 | 覆盖翡翠银白圣羽的六翼天空古龙，流线修长，青金雷风环绕羽尖 | `64x48 wide pixel art celestial wind elder dragon boss, sleek serpentine body with four wide emerald-and-white feathered wings, crackling gale lightning` |
| **B** | `ancient_light` | 圣煌古龙 | 光 | 必杀连锁打断 | 象牙白与纯金圣铠鳞片的圣龙，双翼如圣殿彩窗光羽，头顶悬浮金色圣轮 | `64x48 wide pixel art radiant light elder dragon boss, gleaming ivory-and-gold plated scales, stained-glass golden light wings, floating sun halo above horns` |
| **B** | `ancient_dark` | 蚀月古龙 | 暗 | 驱散+伤害考题 | 漆黑星云鳞片与紫红蚀月光环的深渊古龙，破损蝠翼闪耀霓虹紫星尘 | `64x48 wide pixel art eclipse dark elder dragon boss, midnight star-speckled scales, tattered void wings glowing with neon purple starlight, crimson-violet eclipse ring behind head` |

### 8.6 T5 觉醒 & 极高难（4 座，**256×192 px 宽幅**）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版，64x48 wide） |
|---|---|---|---|---|---|---|
| **B** | `awakened_sovereign` | 觉醒圣王 | 光 | 多阶段换属性增益 | 悬浮于圣殿光柱中的黄金六翼堕天/觉醒王者，左手黑刃右手金剑，圣邪交锋感 | `64x48 wide pixel art awakened sovereign boss, hovering regal armored deity with six asymmetric gold-and-white wings, dual-wielding a holy gold blade and dark iron blade` |
| **A** | `ultimate` | 终末巨兽 | 暗 | 75/50/25 三血线+禁药 | 象征毁灭的终末黑翼魔神巨兽，六只暗紫能量羽翼+胸口猩红裂隙核心，极具终极压迫感 | `64x48 wide pixel art ultimate doomsday archfiend boss, towering black-armored fallen seraph beast with six jagged neon-violet energy wings and glowing crimson void rift in chest` |
| **B** | `chaos_calamity` | 混沌灾厄 | 暗 | 10 层计数盾+全属性伤害 | 由扭曲暗紫虚空与金色碎裂锁链缠绕的巨型多眼混沌神兽，邪异震撼 | `64x48 wide pixel art chaos calamity eldritch boss, colossal hovering dark-violet void entity bound by broken golden chains, multiple glowing crimson eyes and swirling chaos tendrils` |
| **B** | `apex_dragon` | 究极龙王 | 光 | 伤害上限毕业考 | 融合六属光辉的纯白白金究极神龙，展开六片棱镜彩光巨翼，王者中的王者 | `64x48 wide pixel art apex primordial dragon king boss, majestic platinum-white dragon with six massive prismatic crystalline wings, golden celestial crown horns` |

### 8.7 T6 终局 & 试炼塔 & 无尽地牢（4 座，**256×192 px 宽幅**）
| 批次 | ID | 中文名 | 属性 | 机制特点 | 视觉特点与设计要点 | 专属英文生图提示词（拼接 3.3 母版，64x48 wide） |
|---|---|---|---|---|---|---|
| **A** | `genesis` | 创世零号 | 光 | 75/50/25/10 四血线毕业战 | 超越血肉的几何神明形态：悬浮的洁白鎏金六翼神核巨像，背后三层旋转金色星环，压迫感拉满 | `64x48 wide pixel art Genesis Zero final god boss, transcendent geometric white-and-gold celestial deity with six luminous seraphic wings and three concentric rotating golden star rings` |
| **B** | `trial_tower_guardian` | 纯色试炼塔守护像 | 光/通用 | 六属纯色试炼塔 Boss | 宏伟的古代星象方尖碑战神像，胸口镶嵌棱形圣晶（前端可用色相滤镜复用或另做 6 属异色版） | `64x48 wide pixel art ancient obelisk tower guardian colossus boss, floating carved white-gold stone monolith warrior holding twin runic pillars, glowing prismatic core` |
| **A** | `endless` | 无尽地牢·深渊裁决者 | 暗 | 无限层词缀缩放 | 端坐于破碎虚空王座之上的暗影裁决巨像，紫黑王冠+悬空双巨剑，深邃无底感 | `64x48 wide pixel art endless abyssal arbiter boss, towering shadowy crowned titan seated on a shattered floating obsidian throne with two hovering purple-glowing greatswords` |
| **B** | `abyss_mimic` | 虚空秘宝魔箱（彩蛋） | 暗 | 掉落狂欢/彩蛋怪 | 镶嵌金边与紫晶的巨型西幻宝箱怪，张开利齿大口吐出耀眼金币与紫焰，趣味十足 | `48x48 pixel art fantasy treasure mimic chest boss, ornate gold-trimmed dark-wood chest bursting open with jagged teeth, glowing purple tongue and sparkling gold coins` |

---

## 九、分批交付建议与验收清单

为了尽快把真美术接入当前已跑通的 `V2-P1/P2` 插件，建议按 **两批交付**：

### Batch A（首批 MVP — 共 28 张，收到即可立刻实装进游戏！）
- **主角 4 张**：`novice`, `paladin`, `shadow`, `sage`
- **队友 8 张**：`aria`, `borin`, `celia`, `darin`, `elena`, `finn`, `gwen`, `hugo`
- **守护兽 8 张**：`lord_fire`, `lord_water`, `lord_earth`, `lord_wind`, `lord_light`, `lord_dark`, `common`, `advantage`
- **Boss 8 张**：`tutorial`, `lord`, `dragon`, `lord_advanced`, `ancient`, `ultimate`, `genesis`, `endless`

### Batch B（全量完整版 — 剩余 66 张，配合 `V2-P3` / `V2-P4` 全量实装）
- 剩余 8 职业 + 22 卡池队友 + 6 传奇伙伴 + 6 副召唤 + 24 档 Boss（**总计 94 张独立精灵图**）。

### 交付验收自检（5 项全过即可直接合并）
- [ ] 文件名严格为小写 `<id>.png`，与本文档表格完全一致
- [ ] 尺寸严格为 `128×128`（角色/召唤）、`192×192`（T0~T3 Boss）或 `256×192`（T4~T6 Boss）
- [ ] 纯透明 PNG-32，无白底、无杂点、无半透明锯齿毛边、无文字水印
- [ ] 外轮廓统一深色硬描边 `#161822`，在纯白底 `#FFFFFF` 和深黑底 `#11161D` 上均清晰锐利
- [ ] 我方角色全部朝右、脚底高度齐平；Boss 全部正面微朝左、气势随 T0→T6 明显递进

---

## 十、补充：武器盘九宫格图标规格（可选，配合 3×3 九宫格武器盘）

武器盘界面采用 **「左侧 1 格主手 + 右侧 3×3 九宫格副槽」** 布局，每个方格正好放 1 张方形武器图标（摸鱼伪装态自动隐藏图片，仅留纯文字表格）。

- **尺寸**：逻辑 24×24 px 像素感，导出 **96×96 px**（4× 最近邻）透明 PNG-32，斜 45° 摆放（刀尖/枪尖朝右上），1 逻辑像素深色描边 `#161822`。
- **最省工作量的复用方案（推荐 — 仅需 18~24 张）**：
  - 按 **武器类型（剑/杖/弓/斧/枪/拳）× 阶位风格（基础铁器 / 领主金纹 / 古龙晶刃 / 终末神武）** 出 24 张通用图标，前端叠加 6 属性边框色角标即可覆盖全部 73 把武器！
  - 目录：`src/panel/assets/weapons/<kind>_<tier>.png`（如 `sword_lord.png`, `staff_ancient.png`, `spear_ultimate.png`）；若某把核心神武需要专属图，放 `<weaponId>.png` 即可自动优先加载。
- **武器图标通用生图提示词**：
  ```text
  16-bit retro western fantasy pixel art RPG weapon icon, diagonal 45-degree angle pointing top-right, crisp 24x24 pixel grid aesthetic, bold silhouette, 1px dark ink outline (#161822), centered with padding, pure transparent background, sharp nearest-neighbor pixels, readable at 36x36px.
  ```

