# 《闪开！朕来通关》全面重塑总纲与 GPT 两阶段执行交付包（v2.0 真实资产去 AI 味终版）

> **文档编号**：`research/redesign/00-总纲与GPT执行指令包.md`（**v2.0.0**）  
> **文档性质**：全项目**唯一最高权威裁定总纲（Single Source of Truth）** + **全量 7 份规格书与 `real-assets/` 真实验货审计报告** + **可直接复制粘贴给 GPT 执行的 Phase 1 / Phase 2 独立指令包（内置三大反 AI 味硬笼子）** + **付费精品一键热替换指南** + **18 条可机检“反做题家 & 反 AI 味”一票否决红线（DoD）**。  
> **适用规则**：若 `01`~`07` 号专项报告之间存在任何玩法编号、道具槽位、文案称谓、BGM 文件名、按钮合规样式、字体子集或测试框架差异，**一律以本文「第 1.4 节权威统一契约」与「第 1.5 节 16 项一致性审计裁定」为最终编码标准**。

---

## 一、全局一页决策总览

### 1.1 项目定位与核心目标（彻底告别“温和做题小品”与“廉价 AI 味”）

现有 [`sprint/`](file:///home/egdon/workspace/game/wechat-game/sprint/) 原型虽具备基础工程链路，但实测在玩法、美术、音频、文案、动作与商业化六大维度均停留在“马卡龙幼教绘本 + 小学算术题 + 代码拼塑料球 + 默认静音正弦木琴 + AI 客服腔说明文 + 死后单点复活（IPD ~0.3）”的保守形态。

本轮 v2.0 全面重塑的唯一目标：**打造【极致多巴胺爽感 × 真实人类艺术资产（零 AI 味） × 丝滑二阶弹簧物理动画 × 200+ 关持续上头留存 × 微信合规高转化 IAA 变现（目标 IPD 5~8 次、次留 35%+、基准净现金 ARPDAU ~0.223 元）】的六合一标杆微信小游戏**，并确保**任意一关前 15 秒实机录屏直接对标海外 256d/165d 顶流买量素材（零假广告落差）**。

### 1.2 主角 IP 视觉反差 × 活人短剧爽文人设（去古装尬词重铸）

- **视觉基因（`02` + `05`）**：延续高记忆度剧名《闪开！朕来通关》，主角为头身比 `1.12:1`、皇橘柔光毛色（套艺术家烘焙 `matcap_09_toon_fur_orange.png`）、斜戴五峰红宝 24K 金冠（`prop_crown_imperial.glb` + `matcap_01_24k_gold.png`）、挂粗金链玉牌、额头架可 120ms 弹簧滑落黑金墨镜的反差萌橘猫；局内具备四阶可见换装/兵器进化，并严格实现 6 套夸张颜艺与三大统一反派（**血红呆蠢鼠兵** `enemy_rat_minion_rigged.glb`、**暗黑装甲机械精英** `enemy_mecha_elite_rigged.glb`、**蚀骨巨虫/深渊大魔王** `enemy_serpent_boss_rigged.glb` & `enemy_demon_boss_rigged.glb`）。
- **台词与文案人设（v2.0 重大升级，见 `07` + `copy-zh.json` v2.0.0）**：**彻底肃清“AI 客服说明书腔”、“满嘴御膳/御库/御试/御林军/霸总XX/皇家XX的古装 cosplay 尬词”以及“主打一个/强迫症狂喜/XX拉满/直接掀桌/天团”等 2022 过气 AI 伪热词！** 仅在游戏主标题《闪开！朕来通关》与 0.5s 真人喜剧声音梗保留“朕”字外号反差，游戏内所有 UI、按钮、道具、地标、分享卡与系统提示 **100% 锁死从 `copy-zh.json` v2.0.0 读取**——顺风用短剧/爽文式轻描淡写打脸（`就这？`、`全款拿下！`、`三年之期已到`、`我真没用力`、`脸疼不？`、`还有谁？`），逆风用微信小游戏评论区真实大白话瞬间破防（`玩脱了！`、`真要寄了！`、`血压上来了！`、`谁把路堵死的？`、`差一口气！刚才手滑不算`）。

### 1.3 六合一「一核三翼」黏合与留存架构

为彻底杜绝被微信审核判定为“互推盒子 / 拼盘马甲包”，6 大玩法统一收束为同一套爽文白手起家逆袭主线与 100% 互通经济闭环：

```mermaid
flowchart LR
    Lobby["主屏唯一主入口\n3D 暗紫金殿我的猫城\n【开干！第 X 关】"] --> Campaign["主线 200+ 关轮替\n5 关一章回 · 逢 5 必进\n2 分钟 harvest 割草狂欢"]
    Lobby --> Endless["自由单挑无尽频道\n6 玩法随时直入刷关"]
    Lobby --> Daily["今日残局 · 全服同题\nYYYYMMDD 每日高难残局"]

    Campaign & Endless & Daily --> Shared["100% 互通底层经济\n小鱼干金币 + 皇冠段位\n+ 统一三神器 break/magnet/smash"]
    Shared --> City["轻 3D 我的猫城 6 地标 Lv.1-10\n烤鱼大排档→市中心大平层→地标广告塔\n8h 躺赚到账（翻 3 倍提走）+ 微幅 Buff"]
    Shared --> Rank["34 省全国省榜（选老家零 GPS）\n+ 七天领豪礼皮肤\n+ 无红点朋友圈互怼同题分享卡"]
```

### 1.4 跨文档权威统一契约总表（Single Source of Truth · v2.0）

#### A. 六大玩法全维度映射权威表（全代码严禁使用裸数字编号，一律以 `modeId` 为唯一键）

| 权威 `modeId` | 展示名（`copy-zh.json` v2） | 落地批次 | 01/03 优先级编号 | 02/04 标杆原编号 | 锁定核心标杆 | 美术流派（02） | 逻辑 BGM ID → 真实落盘文件（06） | 微信分包归属（04） | 专属真实 SFX（`real-assets/sfx/`） |
|---|---|---|---|---|---|---|---|---|---|
| **`gate`** | **百猫狂飙** | **Phase 1 王牌** | 玩法 ① | 玩法 1 | *Last Z 256d / Last War 90d / Count Masters* | 流派① 冷灰雾城阵营冲突 | `bgm_rush_electro` → `bgm_action_rush.mp3` | **主包内联（首屏秒玩）** | `gate_shoot_pop` / `gate_pass_chord` / `gate_crate_smash` |
| **`harvest`** | **猫王大丰收** | **Phase 1 王牌** | 玩法 ② | 玩法 6 | *Whiteout Survival 165d* / 《无尽冬日》 | 流派② 极寒雪白→暖金融雪 | `bgm_chill_asmr_groove` → `bgm_chill_groove.mp3` | `pkg-harvest` | `harvest_whirl_cut` / `harvest_stack_suck` / `harvest_build_pop` |
| **`screw`** | **3D拆猫屋** | **Phase 1 王牌** | 玩法 ③ | 玩法 5 | *Screw Jam 3D* / 《打螺丝模拟器》 | 流派② 深夜静蓝+磨砂亚克力 | `bgm_chill_asmr_groove` → `bgm_chill_groove.mp3` | `pkg-screw` | `screw_ratchet_out` / `screw_box_complete` / `screw_plank_fall` |
| **`bus`** | **疯狂大堵车** | **Phase 2 补齐** | 玩法 ④ | 玩法 4 | *Bus Crowd / Bus Escape* / 《挪车冲冲冲》 | 流派① 极简冷板岩灰+糖果车 | `bgm_chill_asmr_groove` → `bgm_chill_groove.mp3` | `pkg-bus` | `bus_tire_park` / `bus_blocked_bonk` / `bus_full_drift` |
| **`rescue`** | **密室救猫** | **Phase 2 补齐** | 玩法 ⑤ | 玩法 3 | *Royal Kingdom 53d / Royal Match 47d* | 流派③ 胡桃木框+宝石+碎石 | `bgm_crisis_looming` → `bgm_crisis_tension.mp3` | `pkg-rescue` | `rescue_gem_break` / `rescue_rock_stream` / `rescue_heartbeat` |
| **`tower`** | **战力吞噬塔** | **Phase 2 补齐** | 玩法 ⑥ | 玩法 2 | *Hero Wars* / 《寻道大千》 | 流派② 幽暗神殿+金雷神兵 | `bgm_rush_electro` → `bgm_action_rush.mp3` | `pkg-tower` | `tower_slash_kill` / `tower_evolve_god` / `tower_slap_bounce` |

#### B. 跨玩法三神器库存（`PowerUpId`）权威映射表（已裁定消除 01 vs 04 冲突并 100% 对齐 `copy-zh.json` v2）

底层库存永远只有 **`break` / `magnet` / `smash`** 三个通用槽位（跨主线/无尽/每日 100% 互通；新玩家各赠 2 个；库存为 0 时显示标准视频图标 `icon_ad_video.png` + `免费领`，看完激励视频当场生效释放）：

| `modeId` | `break`（暴力破障 / 扩孔 / 火力暴走） | `magnet`（吸满 / 摇人 / 强控场翻倍） | `smash`（定点清障 / 拖走 / 兜底） |
|---|---|---|---|
| **`gate`** | **`换大枪`**（超级加特林：+2 阶激光 + 射速 ×1.8，持续 **15s**；喊话 `抄家伙！`） | **`摇人！`**（摇 30 个兄弟空降 + **2.5s** 金身护盾；喊话 `兄弟们上！`） | **`直接炸`**（全屏 9 道金雷清小怪 + 削 Boss **35%** 血并眩晕 2s；喊话 `全清了！`） |
| **`harvest`** | **`满级刀`**（12 把黄金旋风刀 + 移速 ×1.3，持续 **30s**，L5 免费试用 15s；喊话 `全切了！`） | **`全收了`**（全图一键吸光物资与钞票直接折现；喊话 `一锅端！`） | **`雇帮手`**（双倍冲天背包 + 加钱雇 4 个帮手自动收割卖货售价 ×2，持续 **45s**；喊话 `加钱干活！`） |
| **`screw`** | **`加个孔`**（加钱多开 **+1** 永久暂存孔，5→最多 7 孔；喊话 `加钱开位！`） | **`直接吸`**（无视遮挡一键吸满当前 1 个色盒并爆金；喊话 `秒满一盒！`） | **`砸碎板`**（一锤砸烂任意挡路半透明外板，无需拔其上螺丝；喊话 `别挡道！`） |
| **`bus`** | **`加车位`**（加钱解锁第 6/7 个 VIP `P` 候车位；喊话 `加钱开位！`） | **`换队形`**（智能重排队首 20 只乘客颜色匹配当前 `P` 位车辆；喊话 `重新排队！`） | **`叫拖车`**（空降直接吊走任意被挡死大巴进 `P` 位；喊话 `拖走这辆！`） |
| **`rescue`** *(权威裁定)* | **`放炸药`**（定点轰出 `3×3` 大通道引发滚石泥石流大泄洪；喊话 `轰开它！`） | **`全定住`**（尖刺墙 / 巨虫 / 涨水全场定身停滞 **12 秒**；喊话 `全场定身！`） | **`砸块砖`**（定点一锤敲碎挡口木箱 / 锁链砖；喊话 `敲碎它！`） |
| **`tower`** *(权威裁定)* | **`先干他`**（直接秒杀任意 1 名高战力拦路守卫并照常吞噬其战力；喊话 `先干这货！`） | **`战力翻倍`**（当前橘猫战力立刻 **×2** 并同步跨档换装进化；喊话 `不装了！`） | **`倒带！`**（无损倒带悔掉上一步误扑；喊话 `悔这一步！`） |

#### C. 橘猫 6 套表情 ID（`CatExpression`）与 6 猫城地标键（`LandmarkId`）权威清单

- **6 套表情枚举（`02` + `05` 商业 MorphTargets 统一命名）**：`panic_roll`（惊恐翻白眼）、`smirk_scheming`（憋坏笑）、`shades_jackpot`（墨镜狂笑喷金币）、`berserk_redeye`（暴走红眼）、`wronged_tears`（委屈飙泪求救）、`throne_rain`（拍正皇冠撒币）。免费底包期大厅/特写沿用 `cat.ts` 升级骨骼表情并**换穿 `matcap_09_toon_fur_orange.png` + `matcap_01_24k_gold.png` 彻底去塑料感**，局内小比例奔跑/射击用真实绑骨 `.glb` 挂 `prop_crown_imperial.glb`；付费替换期由 `hero_emperor_cat.glb` 的 6 个同名 BlendShapes 无缝接管。
- **6 座轻猫城地标（`SaveDataV2` 底层 Key 不变，展示名锁死 `copy-zh.json` v2）**：`kitchen`（烤鱼大排档）、`barracks`（街头健身房）、`fountain`（招财许愿池）、`garage`（豪车改装厂）、`palace`（市中心大平层）、`beacon`（地标广告塔）。

#### D. 真实音频资产映射（30 SFX + 3 BGM）与全套真实资产微信包体预算闭环表

- **30 个真实 Foley / 真猫录音 SFX 完整 ID（位于 `real-assets/sfx/*.mp3`，100% CC0/PD，总计 `155.5 KiB`）**：
  - **全局公共 6 个（主包）**：`ui_tap_crisp`、`combo_chime_c5`、`coin_rollup_tick`、`coin_shower_burst`、`powerup_epic_drop`、`win_emperor_3hit`
  - **真猫实录拟声 6 个（主包）**：`cat_charge_miao`、`cat_smirk_heh`、`cat_jackpot_purr`、`cat_panic_yowl`、`cat_angry_hiss`、`cat_nearmiss_sigh`
  - **六大玩法专属 18 个**：见 §1.4A 表（`gate_*` 入主包，其余 5 组各 3 个随对应玩法子包加载）。

| 预算维度 | v2.0 实测/目标体量 | 硬红线（CI / 提审一票否决） | 核心工程手段 |
|---|---|---|---|
| **30 个真实 Foley/真猫 SFX** | **`155.5 KiB`**（`159,243 B`，96k Mono） | 100% 真实录音（零 `np.sin`）、CC0/PD | 主包 15 核心 SFX（`79.9 KiB`）+ 5 分包各 3 专属 SFX（`8~20 KiB`/包） |
| **3 首真人编曲无缝 BGM** | **`467.5 KiB`**（`478,706 B`，25.1~25.5s） | **≤ 500 KB**；响度 `-16~-14 LUFS` | 主包内联 `bgm_action_rush.mp3`（160.8 KiB）+ `bgm_chill_groove.mp3`（154.5 KiB）；`bgm_crisis_tension.mp3`（152.2 KiB）落位 `pkg-rescue` |
| **微信首包（主包）总音频** | **`395.2 KiB`**（`404,651 B`） | **≤ 450~600 KB** | 全包 33 首真实音频合计 **`623.0 KiB`**；高/中档短循环 BGM 走 `WebAudio` 真 Ducking，`low` 档或内存告警退回单例 `InnerAudioContext` |
| **微信首包（主包）总美术** | **`~1.36 MB`**（`gltfpack -cc -kn` 后） | 零旧 `501 KB` 马卡龙背景图 | 主包精简 3D `~620 KB` + 10 MatCap `228.7 KB` + UI/核心 VFX `~251 KB` + 刷新后得意黑子集 TTF `~260 KB`（严禁 2.5MB 原字体入包！） |
| **微信主包总计（含代码）** | **`~2.50 MB`**（含 Three.js/代码 `~750 KB`） | **≤ 3.0 MB**（微信上限 4 MB） | Three.js + `Kit` 单份打入主包暴露 `__CAT_CORE__`；`esbuild` external 重写分包引用 |
| **微信全包总计（主包+5分包）** | **`~4.5 ~ 6.5 MB`** | **≤ 18.0 MB**（微信 30MB / 抖音 20MB） | 5 玩法普通分包，单分包 **≤ 3.0 MB**、纯 `game.js` **≤ 100 KB** 零重复打入 `three` |
| **低端安卓 30fps & 防 Jetsam** | `low` 档 DrawCall **≤ 20** / 宽 **≤ 540px** | 30 轮切关 JS Heap **≤ 60 MB** / 总内存 **≤ 180 MB**（增幅 **< 10%**） | `wx.getDeviceBenchmarkInfo` 三档降级 + `wx.onMemoryWarning` + 鼠兵高密同屏减面/InstancedMesh + 零热循环 GC |

---

### 1.5 全量真实验货与跨文档一致性审计报告（共 16 项权威裁定）

#### A. `real-assets/` 二进制与媒体真实验货结果（全部通过、零损坏）

通过自动化脚本（glTF 2.0 魔数与外链贴图检验、Pillow 解码、FontTools cmap 遍历、`ffprobe` 音频流核验、JSON 与正则自检）对落盘目录执行 100% 实测，结果如下：
- **3D 低模 `.glb`（`real-assets/3d-models/`）**：**28 / 28 全部有效**（`glTF` v2 魔数与块长度精确一致，3 张防撞车调色板 `Textures/colormap_{cubepets,carkit,citykit}.png` 外链 0 缺失，合计 `5,007.7 KiB`），全部 **CC0 1.0**。
- **MatCap 材质球（`real-assets/matcaps/`）**：**10 / 10 全部有效**（均为 `256×256` PNG，合计 `228.7 KiB`），**ISC 商用许可**。
- **VFX & UI 透明 PNG（`real-assets/vfx-ui/`）**：**32 / 32 全部有效**（16 VFX + 16 UI/Icon，合计 `532.5 KiB`），全部 **CC0 1.0**。
- **真实音频 MP3（`real-assets/sfx/` + `bgm/`）**：**30 SFX（`155.5 KiB`）+ 3 BGM（`467.5 KiB`）共 33 / 33 全部 `ffprobe` 校验通过**（全数 `44.1 kHz Mono MP3`，0 损坏帧，BGM `-15.4~-15.6 LUFS`，SFX 峰值 `-0.53~-2.43 dBFS`），全部 **CC0 1.0 / Public Domain**。
- **活人文案词典（`real-assets/copy-zh.json` v2.0.0）**：合法 JSON（`16.6 KB` / 323 条运行时文案 + 70 条双层黑名单正则），**自身 0 命中禁用词**，所有局内 `enterTaunts ≤ 6` 汉字、`shortName ≤ 4` 汉字。
- **⚠️ 关键交叉发现 — 字体子集覆盖缺口（已锁定精确原因与一行修复方案）**：由于 `ImperialOblique-CoreUI.ttf`（`1,041` 字形）在 `copy-zh.json` 升级 v2.0.0 之前裁剪完成，实测 `copy-zh.json` v2.0.0 运行时展示的 **578 个去重字符** 中，**`ImperialOblique-CoreUI.ttf/.woff2` 缺失 53 个新增短剧/地标汉字**（`乡以便俯健几势区半叭各喇壁壮太巷弱当必愣愿截拦搭撑播攀改数敲断束样正比浪漆烤疯瞰管紧练结维腰许贴赶造随隔雇`），`GameSubset-2358` 缺失 7 个字（`伙壮巷愣疼瞰躺`）；而同目录原档 `SmileySans-Oblique.ttf`（`9,440` 字形）覆盖率为 **100%（缺失 0 字）**，且本机已安装 `pyftsubset`。详见下方 **裁定 #12**。

#### B. 跨文档 16 项权威统一裁定总表（#1–#11 沿用 v1.0，#12–#16 为 v2.0 新增闭环裁定）

| # | 审计维度 | 偏差现象（精准定位） | 严重级 | 权威统一裁定（GPT 唯一执行标准） |
|---:|---|---|:---:|---|
| 1 | 玩法数字编号 | `01/03` 用优先级编号；`02/04` 用标杆文档原序 | 高 | **全代码严禁使用裸数字编号！一律以唯一 `modeId`（`gate/harvest/screw/bus/rescue/tower`）为准**。 |
| 2 | `rescue` 三神器槽位互换 | `01` 与 `04` 在 `rescue` 上互换了 `break`/`magnet` | 高 | 裁定：**`break`=`放炸药`(3×3 炸通道)、`magnet`=`全定住`(12s 急冻)、`smash`=`砸块砖`**。 |
| 3 | `tower` 三神器槽位互换 | `01` 与 `04` 在 `tower` 上互换了 `break`/`smash` | 高 | 裁定：**`break`=`先干他`(秒 1 守卫并吞噬)、`magnet`=`战力翻倍`(×2)、`smash`=`倒带！`(悔步)**。 |
| 4 | 失败页按钮合规冲突 | `02` 建议次按钮 `0.5s` 淡入小字 vs `04` 微信合规等尺寸并列红线 | **极高** | **合规一票否决！以 `04` 为准**：失败页【直接开挂续战】与【免费重来】**0 延迟同帧、并列等尺寸（次按钮宽 ≥ 主按钮 80%、高 ≥ 88px）、零暗黑诱导**。 |
| 5 | `gate`/`harvest` 道具时长 | `01` 与 `04` 略有 12s/15s、30s/35s 细差 | 低 | 按 §1.4B 统一：`gate` 加特林 **15s**、摇人 **+30 猫+2.5s 盾**；`harvest` 12 刀 **30s**（L5 试玩 15s）、帮手 **45s + 双倍背包**。 |
| 6 | 橘猫表情实现载体 | `02` 要求骨骼零贴图 vs `04` 目录示例顺写 `cat-faces.png` | 中 | **以 `02` + `05` 为准**：不建 `cat-faces.png`；底包期特写用升级骨骼 + `matcap_09_toon_fur_orange`，付费期用 `hero_emperor_cat.glb` 的 6 个同名 BlendShapes。 |
| 7 | BGM 播放与分包路径 | `03` 提 WebAudio/InnerAudio 双路径 vs `04` 提 InnerAudio | 中 | **以 `03` 双路径为准**：高/中档 `25s` BGM 走 `WebAudioContext`（零缝隙循环 + 12ms Sidechain Ducking），`low` 档或 `onMemoryWarning` 回退单路 `InnerAudioContext`。 |
| 8 | 主线 L3 vs 无尽 L2 断崖 | `01` 单玩法 Lv2 为 5× 卡点 vs `04` 主线 L3 为保护 3 分钟活跃设 `breeze` | 中 | 统一生成器签名 `(modeLevelIndex, seed, overrideBeat?, overrideDifficulty?)`：主线由 `CampaignDirector` 覆写保 L1–L3 留存（L4 引爆首卡点、L5 进 `harvest` 狂欢）；自由无尽频道不传覆写。 |
| 9 | `InstancedMesh` 分档上限 | `01`/`02`/`04` 实例上限及 `05` 鼠兵原档面数 4,004 面需衔接 | 中 | **逻辑与渲染解耦**：`gate` 我方视觉猫 `low=48/high=64`，敌群 `low=100/med=160/high=220`（鼠兵百只同屏必须按 `05` §B.4 减面至 ≤480 面或采用“前排 16 只 `SkinnedMesh` + 后排烘焙静态 `InstancedMesh`”）；`rescue` 滚石用 `prop_rock_boulder.glb`（仅 34 面！）`low=140(r=0.30m) / med=220 / high=300~400`。 |
| 10 | 验关脚本总关数 | `01` 部分模式写 150+ 关 vs `04` 全 200+ 关 | 低 | 6 大生成器均支持 `1..∞`；`npm run verify:levels` 统一硬校验 **每玩法 200 关**（P1=600 关，P2=1,200 关）。 |
| 11 | `02` 学术引用笔误勘误 | `02` L51 拼写与 L93/L395 Kao CHI 2024 标题错配 | 低 | 保持 `02` 原稿不动，此处勘误：该 DOI `10.1145/3613904.3642656` 正确署名标题以 `01` L85/L1043 为准。 |
| **12** | **【v2.0 新增】得意黑子集缺失 53 字** | `ImperialOblique-CoreUI.ttf/.woff2` 缺失 `copy-zh.json` v2.0.0 的 **53 个运行时汉字**（`乡以便俯健几势区半叭各喇壁壮太巷弱当必愣愿截拦搭撑播攀改数敲断束样正比浪漆烤疯瞰管紧练结维腰许贴赶造随隔雇`） | **高（缺字变回系统黑体）** | **必须构建期自动重裁同步！** GPT 在 `sprint/tools/build.mjs`（或预构建脚本）中基于 `real-assets/fonts/SmileySans-Oblique.ttf`（100% 全覆盖 0 缺失）+ `copy-zh.json` 全文本 + ASCII 数字标点 + 《健康游戏忠告》自动执行下方一行 `pyftsubset` + SIL OFL 1.1 非保留名重命名命令，生成 100% 零缺字的 `sprint/assets/fonts/ImperialOblique-CoreUI.ttf/.woff2`！ |
| **13** | **【v2.0 新增】3 首真实 BGM 文件名映射** | `00/03` 逻辑名（`bgm_rush_electro` 等）vs `06` 真实落盘名（`bgm_action_rush.mp3` 等） | **中（路径错则静音）** | 强制按 `06` §A.4 的 `BGM_ASSET_MAP` 查表绑定：`bgm_rush_electro → bgm_action_rush.mp3`、`bgm_chill_asmr_groove → bgm_chill_groove.mp3`、`bgm_crisis_looming → bgm_crisis_tension.mp3`；30 个 SFX 文件名 100% 一致直接映射。 |
| **14** | **【v2.0 新增】真实全资产微信包体预算** | 真实 25s BGM（467.5 KiB）+ 96k SFX（155.5 KiB）+ 真实 `.glb`/MatCap/VFX/字体需重新核算 | 中 | 全包音频实测 `623.0 KiB`，微信分包后**主包音频仅 `395.2 KiB`**（≤ 450~600 KB）；真实 3D 经 `gltfpack -cc -kn` 压缩后主包美术 `~1.36 MB` + JS `~750 KB` = **主包总计 `~2.50 MB ≤ 3.0 MB`，全包 `~4.5–6.5 MB ≤ 18.0 MB`**，完全闭环。 |
| **15** | **【v2.0 新增】文案 v2.0 活人去标签强制唯一源** | `01`~`04` 早期文案含“御膳/御库/御林军/霸总XX/皇家XX/猫皇XX/拉满/天团”已全部进入 `copy-zh.json` 70 条禁用黑名单 | **极高（触发 T1 红灯）** | **全部玩家可见中文 100% 强制读取 `copy-zh.json` v2.0.0（经 `src/core/copy.ts`）！** 严禁 GPT 把 `01`~`04` 里的旧古装/霸总道具名、地标名、提示语硬抄进代码，否则 `anti-slop.test.ts` T1 直接红灯！ |
| **16** | **【v2.0 新增】`anti-slop.test.ts` 测试框架与 T9 修正** | `07` 骨架用 `vitest`（`sprint/` 实为 `tsx --test` 原生 `node:test`），且 T9 粗暴禁止源码出现 `useFallbackSharePage` 会误杀防降级检查代码 | **高（导致单测误挂）** | `sprint/tests/anti-slop.test.ts` 统一采用原生 **`node:test` + `node:assert/strict`** 零新增依赖；**T9 修正为行为级断言**：断言 `disableFallbackSharePage: true` 存在，且模拟 `onLoad({ useFallbackSharePage: true })` 时 `RewardGateV2` 必须拒绝发奖而非禁止标识符出现。 |

> **裁定 #12 配套 · 一行刷新 100% 覆盖 `copy-zh.json` v2.0.0 且符合 SIL OFL 1.1 规范的字体子集命令（本机 `pyftsubset` 干跑实测：690 字形、0 缺失、`TTF 151.9 KiB / WOFF2 83.8 KiB`）**：
> ```bash
> python3 -c "import os,json,re,subprocess; from fontTools.ttLib import TTFont; os.makedirs('sprint/assets/fonts',exist_ok=True); raw=json.load(open('research/redesign/real-assets/copy-zh.json',encoding='utf-8')); walk=lambda o: [o] if isinstance(o,str) else sum([walk(v) for k,v in o.items() if k not in ('\$schema','meta','bannedAiPatterns')],[]) if isinstance(o,dict) else sum([walk(x) for x in o],[]) if isinstance(o,list) else []; chars=set(''.join(re.sub(r'\{[a-zA-Z0-9_]+\}','',s) for s in walk(raw)))|set('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-×÷%!?.,:;/()[]~—…·￥\$!！?？，。：；、（）【】「」『』“”‘’抵制不良游戏拒绝盗版游戏注意自我保护谨防受骗上当适度游戏益脑沉迷游戏伤身合理安排时间享受健康生活适龄提示周岁及以上'); open('/tmp/copy_chars.txt','w',encoding='utf-8').write(''.join(sorted(c for c in chars if not c.isspace()))); [subprocess.run(['pyftsubset','research/redesign/real-assets/fonts/SmileySans-Oblique.ttf','--text-file=/tmp/copy_chars.txt',f'--output-file=sprint/assets/fonts/ImperialOblique-CoreUI.{ext}',*(['--flavor=woff2'] if ext=='woff2' else [])],check=True) for ext in ('ttf','woff2')]; [ (lambda p: (tt:=TTFont(p), [setattr(r,'string',r.toUnicode().replace('Smiley Sans','Imperial Oblique').replace('SmileySans','ImperialOblique').replace('得意黑','Imperial Oblique').encode(r.getEncoding())) for r in tt['name'].names if r.nameID in (1,3,4,6,16,17)], tt.save(p)))(f'sprint/assets/fonts/ImperialOblique-CoreUI.{ext}') for ext in ('ttf','woff2') ]"
> ```

---

## 二、全套调研文档与真实硬素材导航清单（全数实测验证存在）

### 2.1 七份核心深度调研与工程规格书（均位于 `research/redesign/`）

| 编号 | 相对路径（项目根起） | 绝对路径 | 体量 | 核心定位 |
|---|---|---|---|---|
| **00** | `research/redesign/00-总纲与GPT执行指令包.md` | [00-总纲与GPT执行指令包.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/00-总纲与GPT执行指令包.md) | 本文件 | **最高权威契约 + 16 项审校裁定 + Phase 1/2 GPT 指令 + 付费热替换指南 + 18 条 DoD** |
| **01** | `research/redesign/01-玩法心理学与六大玩法深度拆解.md` | [01-玩法心理学与六大玩法深度拆解.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/01-玩法心理学与六大玩法深度拆解.md) | 1,077 行 / 122 KB | 7 大心理学地基、9 厂制作人复盘、**6 玩法参数、0.2s 分级反馈时间轴与 200 关防死局求解器** |
| **02** | `research/redesign/02-美术视觉心理学与霸总橘猫重塑规范.md` | [02-美术视觉心理学与霸总橘猫重塑规范.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/02-美术视觉心理学与霸总橘猫重塑规范.md) | 401 行 / 61 KB | 视觉心理学、6 表情骨骼参数、三流派光照/Hex、五材质桶、`viralText()` 与砸屏/金翼结算规范 |
| **03** | `research/redesign/03-神经声学音乐音效深度调研与资产规范.md` | [03-神经声学音乐音效深度调研与资产规范.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/03-神经声学音乐音效深度调研与资产规范.md) | 458 行 / 66 KB | 神经声学/手机缺失基频、6 爆款定量实测、**`sound.ts` 16 路并发 + 谢泼德升调 + 12ms Ducking + Looming** |
| **04** | `research/redesign/04-IAA变现架构六合一黏合与微信技术规格.md` | [04-IAA变现架构六合一黏合与微信技术规格.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/04-IAA变现架构六合一黏合与微信技术规格.md) | 775 行 / 96 KB | 2024–2026 微信 IAA/合规红线、`CampaignDirector`、`SaveDataV2`、猫城/省榜、`__CAT_CORE__` 分包与 30fps 预算 |
| **05** | `research/redesign/05-真实美术资产库与付费精采规格单.md` | [05-真实美术资产库与付费精采规格单.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/05-真实美术资产库与付费精采规格单.md) | 394 行 / 52 KB | **真实 28 `.glb` + 10 MatCap + 32 VFX/UI + 得意黑字库清册**、Three.js 接入代码与付费采购规格单 |
| **06** | `research/redesign/06-真实音频资产库与付费精采规格单.md` | [06-真实音频资产库与付费精采规格单.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/06-真实音频资产库与付费精采规格单.md) | 160 行 / 27 KB | **真实 30 CC0 Foley/真猫 SFX + 3 首真人编曲无缝 BGM 实测清册**、版权源表与付费 BGM/6 句 CV 配音单 |
| **07** | `research/redesign/07-活人网感文案库与丝滑动画物理引擎规范.md` | [07-活人网感文案库与丝滑动画物理引擎规范.md](file:///home/egdon/workspace/game/wechat-game/research/redesign/07-活人网感文案库与丝滑动画物理引擎规范.md) | 529 行 / 39 KB | **短剧爽文去 AI 味对照 + 生产级 `spring.ts` 二阶弹簧引擎（12 预设）+ 零硬切融合 + `anti-slop.test.ts` 10 条红灯断言** |

### 2.2 真实可商用免费资产底包导航（`research/redesign/real-assets/` · 全部实测零损坏、版权 100% 干净）

| 目录 / 文件 | 绝对路径 | 实测数量与体量 | 版权协议（100% 商用合规） | 核心内容速览 |
|---|---|---|---|---|
| **3D 低模 & 动画** | [real-assets/3d-models/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/3d-models/) | **28 `.glb` + 3 调色板**（`5,007.7 KiB`） | **CC0 1.0**（附 `LICENSE-CC0.txt`） | 9 款带真实骨骼/节点动画角色与三大反派（含 `enemy_rat_minion_rigged.glb`、`enemy_mecha_elite_rigged.glb`、`enemy_serpent_boss_rigged.glb`、`enemy_demon_boss_rigged.glb`、`char_kenney_cat/tiger.glb`、`char_redpanda_biped.glb` 18 动画）+ 5 款分离车轮载具 + 14 款皇冠/宝箱/金币/金斧/铁锤/圣剑/炸弹/36面螺栓/40面螺母/炮塔/暖炉/雪树/猫屋/34面滚石 |
| **艺术家 MatCap** | [real-assets/matcaps/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/matcaps/) | **10 张 `256×256` PNG**（`228.7 KiB`） | **ISC（等同 MIT 可商用）** | `matcap_01_24k_gold`、糖果五色烤漆（红/蓝/黄/绿/紫）、`royal_jewel`、`frost_acrylic`、`toon_fur_orange`（橘猫柔光毛）、`dark_steel` |
| **手绘 VFX & UI** | [real-assets/vfx-ui/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/vfx-ui/) | **32 张透明 PNG**（`532.5 KiB`） | **CC0 1.0**（附 `LICENSE-Kenney-CC0.txt`） | 16 张 `256×256` RGBA 星芒/冲天光柱/冲击波/魔王法阵/闪电/枪火/刀光/手绘白烟团 + 16 张仅 `21.1 KB` 九宫格金绿蓝红立体按钮/道具槽/飘带/金星/勋章/视频图标 |
| **得意黑开源字库** | [real-assets/fonts/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/fonts/) | 原档 2 + 子集 4 + 协议 | **SIL OFL 1.1**（已更非保留名 `Imperial Oblique`） | 原档 `SmileySans-Oblique.ttf`（100% 覆盖 `copy-zh.json` 0 缺字，构建期用裁定 #12 命令自动重裁生成 `ImperialOblique-CoreUI.ttf/.woff2`） |
| **30 真实 Foley/猫声 SFX** | [real-assets/sfx/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/sfx/) | **30 MP3**（`155.5 KiB`，96k Mono） | **CC0 1.0 / Public Domain** | 6 全局 + 6 真家猫/暹罗猫实录 + 18 六大玩法真 Foley（五金棘轮/金属锁扣/厚木板/筹码钱币/真汽车双音喇叭/真玻璃碎/真碎石瀑布/真急促心跳） |
| **3 首真人编曲 BGM** | [real-assets/bgm/](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/bgm/) | **3 MP3**（`467.5 KiB`，25.1~25.5s） | **CC0 1.0**（`cynicmusic`） | `bgm_action_rush.mp3`（-15.4 LUFS）、`bgm_chill_groove.mp3`（-15.6 LUFS，2.4–5.5kHz 挖空）、`bgm_crisis_tension.mp3`（-15.5 LUFS），全等功率无缝循环 |
| **活人文案唯一源** | [copy-zh.json](file:///home/egdon/workspace/game/wechat-game/research/redesign/real-assets/copy-zh.json) | **v2.0.0**（`16.6 KB` / 323 词条） | 项目自有原创 | 覆盖大厅/6玩法/连击/惜败/胜利/三神器/6猫城地标/34省榜/分享卡/系统提示 + **70 条双层禁用正则** |

### 2.3 视觉情绪板（4 张 `2400×1740` JPG）与声学实测图/原型（`moodboards/` & `audio-lab/`）

- **4 张高清实帧取色情绪板**：
  - [01-流派一_冷灰雾城与强阵营冲突_射爆与挪车.jpg](file:///home/egdon/workspace/game/wechat-game/research/redesign/moodboards/01-流派一_冷灰雾城与强阵营冲突_射爆与挪车.jpg)（1.38 MB）
  - [02-流派二_极寒深夜冷底与暖金亚克力爆发_割草与拆屋.jpg](file:///home/egdon/workspace/game/wechat-game/research/redesign/moodboards/02-流派二_极寒深夜冷底与暖金亚克力爆发_割草与拆屋.jpg)（1.23 MB）
  - [03-流派三_温润木框高光宝石与暗黑进化_救援爬塔与表情戏.jpg](file:///home/egdon/workspace/game/wechat-game/research/redesign/moodboards/03-流派三_温润木框高光宝石与暗黑进化_救援爬塔与表情戏.jpg)（1.27 MB）
  - [04-本土爆款大花字零废话UI与狂欢结算构图规范.jpg](file:///home/egdon/workspace/game/wechat-game/research/redesign/moodboards/04-本土爆款大花字零废话UI与狂欢结算构图规范.jpg)（1.38 MB）
- **声学实测图与脚本**：[01_loudness_and_bands.png](file:///home/egdon/workspace/game/wechat-game/research/redesign/audio-lab/01_loudness_and_bands.png) · [02_pitch_escalation_tracks.png](file:///home/egdon/workspace/game/wechat-game/research/redesign/audio-lab/02_pitch_escalation_tracks.png) · [03_before_after_spectrogram.png](file:///home/egdon/workspace/game/wechat-game/research/redesign/audio-lab/03_before_after_spectrogram.png) · [master_real_assets.py](file:///home/egdon/workspace/game/wechat-game/research/redesign/audio-lab/master_real_assets.py) · [real_assets_audit.json](file:///home/egdon/workspace/game/wechat-game/research/redesign/audio-lab/real_assets_audit.json)（以及早期 5 个分层声学验证原型 `audio-lab/prototypes/proto_*.mp3`，**注意：生产构建一律使用 `real-assets/sfx/` 与 `bgm/` 真实录音底包，不再使用合成原型**）。

### 2.4 十二条精选标杆参考视频 MP4（供 15 秒实机录屏帧级对照，全数实测存在）

| # | 对应模块 | 相对路径（项目根起） | 绝对路径 | 大小 | 对照核验核心点 |
|---:|---|---|---|---:|---|
| 01 | `gate` | `research/refs/videos/01_gate_last-z_256d_1207851160902491.mp4` | [01_gate_last-z_256d_1207851160902491.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/01_gate_last-z_256d_1207851160902491.mp4) | 18.7 MB | 金币横杆钩子、打箱爆机甲、负门射正、1 HP 惜败 |
| 02 | `gate` | `research/refs/videos/01_gate_last-war_90d_1178975490333298.mp4` | [01_gate_last-war_90d_1178975490333298.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/01_gate_last-war_90d_1178975490333298.mp4) | 10.8 MB | 金豆→冰蓝激光→品红激光雨三阶弹道质变 |
| 03 | `gate` | `research/refs/videos/01_gate_count-masters_1425305742388202.mp4` | [01_gate_count-masters_1425305742388202.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/01_gate_count-masters_1425305742388202.mp4) | 2.5 MB | 冷雾纵深、连穿蓝门升调和弦与兵海对撞 |
| 04 | `harvest` | `research/refs/videos/06_juice_whiteout-survival_165d_1486941569752362.mp4` | [06_juice_whiteout-survival_165d_1486941569752362.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/06_juice_whiteout-survival_165d_1486941569752362.mp4) | 32.5 MB | 0s 绿钞开局、12 把旋风斧、冲天肉排柱甩尾、踩框建塔融雪 |
| 05 | `harvest` | `research/refs/videos/07_cn_gate_wujindongri1_BV1QZtSesE3e.mp4` | [07_cn_gate_wujindongri1_BV1QZtSesE3e.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_gate_wujindongri1_BV1QZtSesE3e.mp4) | 2.8 MB | 极寒 `-70℃` → 暖金熔炉光波融雪视觉反差 |
| 06 | `screw` | `research/refs/videos/05_screw_screw-jam_22d_1012174578572016.mp4` | [05_screw_screw-jam_22d_1012174578572016.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/05_screw_screw-jam_22d_1012174578572016.mp4) | 2.4 MB | 360° 立体旋转小屋、0.2s 单击并发旋出、瓦片失重落板 |
| 07 | `screw` | `research/refs/videos/05_screw_screw-jam_1128018142931525.mp4` | [05_screw_screw-jam_1128018142931525.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/05_screw_screw-jam_1128018142931525.mp4) | 1.3 MB | 半透明磨砂亚克力外板透出里层螺丝 + 满盒竖向金光 |
| 08 | `bus` | `research/refs/videos/04_bus_bus-jam_2274122020048844.mp4` | [04_bus_bus-jam_2274122020048844.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/04_bus_bus-jam_2274122020048844.mp4) | 2.1 MB | 冷灰底 + 心形百人长龙 + 5 斜 `P` 位 + 刹停白烟与礼花飘移 |
| 09 | `rescue` | `research/refs/videos/06_juice_royal-kingdom_53d_1487231643092696.mp4` | [06_juice_royal-kingdom_53d_1487231643092696.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/06_juice_royal-kingdom_53d_1487231643092696.mp4) | 12.9 MB | 胡桃木框密室、尖刺巨虫压迫、百颗滚石瀑布、`× FAIL` 砸屏 |
| 10 | `tower` | `research/refs/videos/02_tower_hero-wars_1521505866538274.mp4` | [02_tower_hero-wars_1521505866538274.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/02_tower_hero-wars_1521505866538274.mp4) | 1.7 MB | 幽暗地牢蓝红数值直扑吞噬 + 圣剑/光弓/死神镰刀形态进化 |
| 11 | 本土结算 | `research/refs/videos/07_cn_gate_xiangjiangshikaipao_BV1ct42137sg.mp4` | [07_cn_gate_xiangjiangshikaipao_BV1ct42137sg.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_gate_xiangjiangshikaipao_BV1ct42137sg.mp4) | 9.0 MB | 全屏清怪爆爽 + 金翼星徽 12 格战利品狂闪结算 |
| 12 | 本土 IAA | `research/refs/videos/07_cn_viral_zhuadae_BV1xp421U7a2.mp4` | [07_cn_viral_zhuadae_BV1xp421U7a2.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_viral_zhuadae_BV1xp421U7a2.mp4) | 3.8 MB | 千万 DAU 纯 IAA 两关断崖节奏、高光 3D 物件与地域收集 |

> **扩展高频参考（6 条均实测存在）**：[06_juice_royal-match_47d_1309645668892427.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/06_juice_royal-match_47d_1309645668892427.mp4) · [07_cn_bus_nuochechongchongchong_BV11z4y1K7qF.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_bus_nuochechongchongchong_BV11z4y1K7qF.mp4) · [07_cn_viral_xundaodaqian_BV13z4y1G7vi.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_viral_xundaodaqian_BV13z4y1G7vi.mp4) · [08_taptap_screw_daluosimoniqi_4956973.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/08_taptap_screw_daluosimoniqi_4956973.mp4) · [07_cn_viral_xianyuzhiwang1_BV1cz4y1L7Qs.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/07_cn_viral_xianyuzhiwang1_BV1cz4y1L7Qs.mp4) · [04_bus_bus-escape_1369671451895804.mp4](file:///home/egdon/workspace/game/wechat-game/research/refs/videos/04_bus_bus-escape_1369671451895804.mp4)。

---

## 三、可直接复制喂给 GPT 的「Phase 1 执行 Prompt（v2.0 真实资产去 AI 味版）」

> **使用方式**：将下方四反引号框内全部文本**直接复制粘贴**给 GPT（如有多模态能力，可附 `moodboards/01~04.jpg`）。本版已写死 **三大反 AI 味硬笼子**（真实资产禁造令、二阶弹簧零硬切动作令、`anti-slop.test.ts` 10 条红灯门禁 + 15 秒实机录屏对照）。

````markdown
你现在是微信小游戏《闪开！朕来通关》的首席全栈图形/玩法/音频架构师。
项目根目录：`/home/egdon/workspace/game/wechat-game`，唯一允许修改的代码目录：`sprint/`（TypeScript + Three.js 0.160.1 + esbuild + `tsx --test`）。

【开工前必读真理（只读参考，严禁修改 `research/` 下任何文件）】
请严格通读以下规格书（若 01~07 有任何编号、三神器槽位、文案称谓、BGM 文件名或测试框架微差，一律以 `00` 总纲 v2.0 §1.4 与 §1.5 的 16 条权威裁定为准）：
1. `research/redesign/00-总纲与GPT执行指令包.md`（最高权威契约、16 项裁定、字库刷新命令、18 条 DoD）
2. `research/redesign/05-真实美术资产库与付费精采规格单.md`（28 个 CC0 `.glb` + 10 张 MatCap + 32 张 VFX/UI + 得意黑字库清册与 Three.js/微信加载代码）
3. `research/redesign/06-真实音频资产库与付费精采规格单.md`（30 个 CC0 Foley/真猫 SFX + 3 首真人编曲 BGM 清册与 `BGM_ASSET_MAP`）
4. `research/redesign/07-活人网感文案库与丝滑动画物理引擎规范.md`（v2.0.0 短剧爽文去 AI 味对照 + 生产级 `spring.ts` 二阶弹簧引擎 + 零硬切融合 + `anti-slop.test.ts` 10 条红灯断言）
5. `research/redesign/01-玩法心理学与六大玩法深度拆解.md`（§三 `gate` / `harvest` / `screw` 参数与 200 关可解生成器 + §四全局底座）
6. `research/redesign/02-美术视觉心理学与霸总橘猫重塑规范.md`（§三 五材质桶、6 表情参数、三流派光照/Hex、`viralText()` 与两极结算 + `moodboards/01~04.jpg`）
7. `research/redesign/03-神经声学音乐音效深度调研与资产规范.md`（§七 `SoundBoardV2` 16 路并发、五声→半音→谢泼德升调、12ms Ducking、Looming）
8. `research/redesign/04-IAA变现架构六合一黏合与微信技术规格.md`（§1.5 微信合规、§2.2 `CampaignDirector`、§2.4 `SaveDataV2`、§3.2 `__CAT_CORE__`、§3.3 30fps 性能预算）

====================================================================
【三大不可妥协的“反 AI 味”硬笼子（触犯任意一条即判定交付失败）】
====================================================================

■ 硬笼子 1 · 真实资产禁造令（彻底淘汰程序拼球、正弦波音效与硬编码文案）：
1. 3D 与材质：强制同步并加载 `research/redesign/real-assets/3d-models/`（28 个 CC0 `.glb` + 3 张防撞车调色板 `Textures/colormap_*.png`）、`matcaps/`（10 张 256×256 PNG）、`vfx-ui/`（32 张 Kenney 手绘粒子与九宫格高光 UI/图标 PNG）；**严禁再用代码拼凑几何球体/胶囊充当敌人、载具、皇冠、武器、宝箱、螺丝、暖炉、树木或物理滚石！**（大特写橘猫 6 表情沿用升级版 `cat.ts` 骨骼时必须换穿 `matcap_09_toon_fur_orange.png` + `matcap_01_24k_gold.png` 彻底去塑料感，同时预留 `hero_emperor_cat.glb` 商业模型同名一键热替换插槽）。
2. 真实音频：强制拷贝并加载 `research/redesign/real-assets/sfx/`（30 个 CC0 Foley/真猫实录 MP3）与 `bgm/`（3 首真人编曲无缝 MP3，通过 `BGM_ASSET_MAP` 映射 `bgm_rush_electro → bgm_action_rush.mp3`、`bgm_chill_asmr_groove → bgm_chill_groove.mp3`、`bgm_crisis_looming → bgm_crisis_tension.mp3`）。**严禁再运行旧版 `sprint/tools/sound_assets.py` 用 `np.sin` 合成最终游戏音轨！**
3. 唯一活人文案源与字体子集自动同步：
   - 强制同步 `research/redesign/real-assets/copy-zh.json`（v2.0.0）至 `sprint/assets/copy-zh.json`，通过唯一模块 `sprint/src/core/copy.ts` 读取全部界面文案；**严禁在任何 `.ts` 玩法/UI 文件硬编码 >6 个连续汉字，严禁出现 `bannedAiPatterns` 中 70 条禁用词（既封杀旧版“请点击/试着开锁/转动导水盘/本次进度仅保存在内存中”等 AI 客服做题腔，也封杀“御膳/御库/御试/御林军/皇威/霸总/皇家/猫皇/主打一个/强迫症狂喜/拉满/直接掀桌/天团”等古装尬词与 2022 过气 AI 词！）**。
   - 字体构建同步：原落盘子集 `ImperialOblique-CoreUI.ttf` 缺少 `copy-zh.json` v2.0.0 新增的 53 个运行时汉字，**必须在构建前执行 `00` 总纲裁定 #12 的 `pyftsubset` + SIL OFL 1.1 重命名命令**，基于 `SmileySans-Oblique.ttf` 动态裁剪 100% 零缺字的 `sprint/assets/fonts/ImperialOblique-CoreUI.ttf`（微信 `wx.loadFont`）与 `.woff2`（H5），严禁把 2.5MB 原字体打入微信包！
4. 彻底销毁旧遗留：删除 `sprint/assets/` 中的旧 501KB 马卡龙舞台图（`curtain.jpg` / `fair.jpg` / `stage.jpg`），局内 100% 禁用 `createFestival(kit)`，彻底删除 `view.ts` 的 `m.goal` / `m.tip` 长句框与一切二次确认按钮。

■ 硬笼子 2 · 丝滑动作物理强制令（消灭僵硬线性硬切与瞬移）：
1. 将 `07` Part B 经 15~120fps + 250ms 卡顿尖峰压测通过的生产级代码原样落地为 `sprint/src/core/spring.ts`（`SecondOrderDynamics`、`SecondOrderVec3`、`CameraTraumaShaker` + 12 组 `SPRING_PRESETS`）。
2. 所有角色/反派 `.glb` 走 `AnimatedActor`（`SkeletonUtils.clone` + `AnimationMixer.crossFadeTo`，常规 `0.16s`、战斗/受击 `0.08s`，播到 80% 即允许被新操作平滑打断，禁用 `stop(); play()` 硬切）；皇冠挂 `crownFollow`（~80ms 滞后）、披风/尾挂 `capeTailLag`（~105ms 滞后）、按钮/墨镜挂 `uiBtnPress`、砸屏挂 `modalSlam`、螺丝起飞挂 `screwPopFly`（r=-0.6 自带 28ms 扭矩预备感）、冲天肉排柱挂 `stackSway`。
3. 严禁物体凭空出现/消失：出生一律 `scale 0.05` 弹簧弹出 + 脚底手绘烟尘 `vfx_smoke_cartoon_puff.png`；消亡先 2 帧闪白 + 粒子/碎片再回收；切关统一 260ms 金色猫爪圆孔缩放转场（Iris Wipe）。

■ 硬笼子 3 · 反 AI 味 / 反做题家可机检门禁（挂载至 `npm run verify`）：
1. 落地 `sprint/tests/anti-slop.test.ts`（使用项目原生 `node:test` + `node:assert/strict` 适配 `tsx --test`），实现 `07` Part C 全部 10 条红灯断言（T1 70 条禁用正则全源码扫描、T2 禁硬编码 >6 汉字、T3 `copy-zh.json` 自洁与字数检查、T4/T6 强制接入弹簧与分级 Juice、T5 12 组弹簧 15~120fps+250ms 尖峰压测、T7 零二次确认与 `screw` 0.3s 4 连点非阻塞、T8 真实外部资产存在 & 旧马卡龙图已删 & 字体子集 100% 覆盖 `copy-zh.json` 0 缺字、T9 失败页 0 延迟等尺寸双键 + `disableFallbackSharePage: true` 且模拟 `onLoad({ useFallbackSharePage: true })` 拒绝发奖、T10 200 关可解 & Lv2 ≥ 3× Lv1 断崖体量）。
2. 验收阶段必须运行 `npm run reel` 导出 **15 秒实机操作回放视频/关键帧**，并与本地标杆原片（`Last Z 256d` / `Whiteout 165d` / `Screw Jam 3D`）逐项自检动作丝滑度、质感、字数与爽感节奏。

---

### Phase 1 六大实施步骤（严格按序推进）：

1. **视觉与真实资产加载底座（`sprint/src/world/`）**：
   - 新增 `assets.ts`（落地 `05` §A.5 的 `loadRealGLB`、`AnimatedActor`、`applyMatcap`、`drawNineSlice`、`registerImperialFont` + MeshoptDecoder 支持，同时兼容 `dist/index.html` Web 单文件预览与微信 `wx.getFileSystemManager().readFile`）；
   - 升级 `render.ts`（`SRGBColorSpace` + `ACESFilmicToneMapping` 1.12 + 三流派光比 `HemisphereLight 0.58~0.85` / `DirectionalLight 2.15~2.55` + `RimLight` + 雾效，局内禁用 `createFestival`）；
   - 升级 `kit.ts`（五材质桶 `matte/gloss/gold/jewel/acrylic` + 艺术家 MatCap 共享池 + `globalPool/stagePool` 切关完整 `disposeTree()` + 零热循环临时对象）；
   - 升级 `cat.ts`（头身比 1.12、删蓝星牌换金链翡翠牌 + 可滑落墨镜 + `prop_crown_imperial.glb` + 6 套 `CatExpression` + 套 `matcap_09_toon_fur_orange` & `matcap_01_24k_gold` + 预留 `hero_emperor_cat.glb` 热替换入口）。

2. **神经声学引擎 `SoundBoardV2`（重构 `sprint/src/sound.ts`）**：
   - 默认 `{ sound: true, music: true, vibrate: true, reduce: false }`，调用 `wx.setInnerAudioOption?.({ obeyMuteSwitch: true, mixWithOther: false })`，首触 `<20ms` 解锁；
   - 直接加载 `real-assets/` 同步进来的 30 个 CC0 真实 SFX 与 3 首真人编曲 BGM（经 `BGM_ASSET_MAP`）；高/中档短 BGM 走 `wx.createWebAudioContext()` 无缝循环 + 12ms 非对称 Sidechain Ducking（-7.3dB），`low` 档/内存告警自动切单例 `InnerAudioContext`；实现 iOS 17.5+ `onShow/onAudioInterruptionEnd` 250ms 看门狗自动重建；
   - 16 路 P0–P3 优先级环形声部池 + 32~45ms 同键脉冲合并 + ±4~6% 微随机 + `computeComboVoices`（1–8 五声 → 9–14 半音 → 15+ 谢泼德双八度折叠）+ `setDangerLevel(0..1)` Looming 滤波 + 轻/中/重三档限流震动与静音波普拟声代偿。

3. **零废话 UI、得意黑四层大花字与合规两极结算（`paint.ts` & `view.ts`）**：
   - `paint.ts` 接入 `registerImperialFont()` 渲染 `viralText()` 四层立体大花字、`drawNineSlice()` 绘制 Kenney 高光金/绿/蓝/红立体按钮与道具槽、`icon_ad_video.png` 规范广告角标、45° 警戒条（限时 1.2s 不常驻）与世界内 Emoji 气泡；
   - `view.ts` 全部文案从 `src/core/copy.ts` 读取（局内同时可见汉字 **≤ 10 字**）；底部 3 颗 `112×112` `ui_slot_powerup_gold.png` 三神器槽（`break/magnet/smash` 随模式自动换名，72%~85% 进度温和呼吸高亮）；
   - 失败页：`× FAIL` + `玩脱了！` 经 `modalSlam` 180ms 砸屏震屏 + 橘猫 `wronged_tears` + 惜败进度条 + **0 延迟同帧并列等尺寸双键**（`ui_btn_emerald_gloss`【直接开挂续战】vs `ui_btn_blue_gloss`【免费重来】）；
   - 胜利页：16 道金光 + `ui_banner_ribbon` + 3 颗 `ui_star_gold_filled` 逐星砸屏 + 3D `prop_coin_star.glb` / 粒子雨 + 橘猫 `throne_rain` + 动态倍率槽（【翻3倍全拿！】与【换下一个！】）；
   - 大厅：暗紫金殿舞台 + 戴墨镜橘猫坐黄金座 + 主按钮【开干！第 X 关】+ 二级优雅页签【自由单挑（`gate / harvest / screw`）】。

4. **核心业务底座与分包桥接骨架（`sprint/src/core/` & `src/campaign/`）**：
   - `core/copy.ts`（唯一词典入口）、`core/spring.ts`（二阶弹簧物理）、`core/juice.ts`（`ZeroConfirmInputBus` + `JuiceController`）、`core/quality.ts`（`wx.getDeviceBenchmarkInfo` 三档 + `wx.onMemoryWarning`、`low` 档宽 ≤ 540px / DrawCall ≤ 20 锁 30fps）、`core/save.ts`（`SaveDataV2` 含 v1→v2 无损迁移、三神器初始各赠 2）、`core/ad-manager.ts`（`RewardGateV2` 保留 `disableFallbackSharePage: true` + 拒收 `useFallbackSharePage` + 幂等 `grantToken` + Web 1.5s 可取消模拟广告）、`core/bridge.ts` & `core/registry.ts`（`ModeV2` + `globalThis.__CAT_CORE__`）；
   - `campaign/director.ts`：`PHASE1_MODES` 主线轮替（L1 `gate` 22s → L2 `screw` 28s 15 螺丝 → L3 `gate` 45s 弹道质变 → L4 `screw` 80s 42 螺丝首卡点 → L5 `harvest` 115s 2 分钟割草狂欢 → L6+ 循环），显式透传 `overrideBeat/overrideDifficulty`。

5. **三大王牌玩法全量参数级落地（`sprint/src/modes/`，全用真实 `.glb` + MatCap + 手绘 VFX）**：
   - **`modes/gate/`（百猫狂飙 · 替代 `split.ts`/`chase.ts`）**：0s 自动连射 + 连续相对位移横移；三路动态博弈（左 `prop_chest_gold.glb` 武器箱、中 `enemy_rat_minion_rigged.glb` 减面/InstancedMesh 鼠潮与 `enemy_mecha_elite_rigged.glb` 机械精英、右可射正负门）；4 阶弹道质变 + `vfx_muzzle_flash` + `enemy_demon_boss_rigged.glb` Boss 压迫 + `×2→×10` 金墙；`GateShooterGenerator`（200 关双轨 DPS 包络 + AI 回测熔断）+ 三神器（`换大枪`/`摇人！`/`直接炸`）。
   - **`modes/harvest/`（猫王大丰收 · Whiteout 165d）**：单指虚拟摇杆 360° 移动 + 全沉浸世界内增量扣费发光地框；2→4→8→12 把 `prop_axe_golden.glb` 高速公转 + `vfx_slash_whirl_wide`；45 层冲天肉排/原木/钞票柱（`stackSway` 惯性甩尾，单 `InstancedMesh`）；`prop_bonfire_furnace.glb` + `vfx_light_radial_soft` 暖光实时融雪 + `prop_tree_snow.glb` 树林 + `prop_turret_double.glb` 双管守城塔 + `char_kenney_cat.glb` 搬运帮手；`CycloneEmpireGenerator`（200 关吞吐均衡 DAG + 安全区防死锁 + 机器人校验）+ 三神器（`满级刀`/`全收了`/`雇帮手`）。
   - **`modes/screw/`（3D拆猫屋 · Screw Jam 3D · 替代 `fan.ts`）**：单指 360° 惯性旋转 8 套程序化立体猫屋/地标模型（外层板套 `matcap_08_frost_acrylic.png` 半透明磨砂，`prop_screw_bolt.glb` 36 面 + `prop_screw_nut.glb` 40 面配 `matcap_02..06` 五色清漆）；0ms 原子提交并发连点 + `screwPopFly` 28ms 伪触觉微旋 + 板件失重翻滚坠落配 `vfx_smoke_cartoon_puff` + 满盒爆 `vfx_light_beam_cone` 竖向金光 + 5 个固定暂存孔 75ms 链式吸回；`Screw3DGenerator`（200 关无环射线遮挡 → 正向剥洋葱 → 受控缓冲染色 → 独立 Beam-Search + 40 次蒙特卡洛胜率校准）+ 三神器（`加个孔`/`直接吸`/`砸碎板`）。

6. **全自动验证与交付**：
   - 新增 `npm run verify:levels` 遍历 `gate / harvest / screw` 各 200 关（共 **600 关** 0 死局、均值 `< 20ms`、Lv1 15~30s ≥95%、Lv2 体量 3.0~5.5× 胜率 30%~48%）；
   - 运行 `npm run check && npm test && npm run verify:levels && npm run build && npm run test:packages` 全部绿灯（`dist/wxgame` **≤ 3.0 MB**，3D 已用 `gltfpack -cc -kn` 压缩，`low` 档 DrawCall **≤ 20**）；
   - 运行 `npm run reel` 产出 Phase 1 的 15 秒实机操作录屏/关键帧对照报告，逐项汇报 `00` 总纲 §五 18 条 DoD 实测结果。
````

---

## 四、可直接复制喂给 GPT 的「Phase 2 执行 Prompt（v2.0 全六合一分包提审版）」

> **使用方式**：在 Phase 1 全部自动化门禁（含 `anti-slop.test.ts` 与 15 秒实机录屏对照）验收通过并冻结基线后，将下方四反引号框内全部文本**直接复制粘贴**给 GPT。

````markdown
你现在继续担任微信小游戏《闪开！朕来通关》的首席全栈架构师，基于已通过 Phase 1 全部门禁（含 `anti-slop.test.ts`、`spring.ts`、真实资产加载与 `gate / harvest / screw` 600 关零死局）的 `sprint/` 基线，完成 **Phase 2 全量六合一、爽文轻猫城与省榜留存、全点位合规商业化、微信 1 主包 + 5 玩法普通分包构建与提审级真机压测**。

【必读真理（只读参考，严禁修改 `research/` 下任何文件）】
1. `research/redesign/00-总纲与GPT执行指令包.md`（严守 §1.4B 已裁定的 `rescue`/`tower` 三神器槽位、§1.5 全部 16 项裁定与 §五 18 条 DoD）
2. `research/redesign/05-真实美术资产库与付费精采规格单.md`（重点核对 `veh_*.glb` 5 款分离车轮载具、`prop_rock_boulder.glb` 34 面滚石、`prop_sword_golden.glb`、`prop_bomb_super.glb`、`prop_hammer_golden.glb`、`prop_cottage_house.glb`、`enemy_serpent_boss_rigged.glb`、`gltfpack -cc -kn` 压缩流水线）
3. `research/redesign/06-真实音频资产库与付费精采规格单.md`（核对 `bus_*` / `rescue_*` / `tower_*` 9 个真实 Foley SFX 与 `bgm_crisis_tension.mp3` 落位 `pkg-rescue`）
4. `research/redesign/07-活人网感文案库与丝滑动画物理引擎规范.md`（所有新增界面与玩法继续 100% 走 `copy-zh.json` v2.0.0 与 `spring.ts` 零硬切融合，零触发 70 条黑名单正则）
5. `research/redesign/01-玩法心理学与六大玩法深度拆解.md`（§三 `bus` / `rescue` / `tower` 完整参数与 200 关可解生成器）
6. `research/redesign/02-美术视觉心理学与霸总橘猫重塑规范.md` & `research/redesign/04-IAA变现架构六合一黏合与微信技术规格.md`（§1.5 合规与 SSV、§2.2–§2.4 六合一轮替/猫城/省榜/7日签到/分享、§3.2 标准分包与 `wx.loadSubpackage` 静默预载、§3.3 30fps 与 10 条防 Jetsam 清单、§3.4 14 项 `wx.reportEvent` 埋点、§3.5 12 项提审红线）

【Phase 2 不可妥协底线（三大硬笼子延续 + 提审合规死线）】
- 严禁回退代码拼车/拼滚石/拼武器，严禁使用 `np.sin` 音频，严禁源码硬编码 >6 汉字或任何古装尬词/AI 客服词（继续严守 `anti-slop.test.ts` T1–T10 全部绿灯）；
- 严禁恢复旧版 `bus.ts` 单/双门二次确认、旧版 `water.ts` 离散整数水箱秒死、旧版 `tower.ts` 换抽屉与开锁按钮；
- 严禁调用 `wx.getLocation`；严禁主玩法/结算区放 Banner；严禁 L1–L3 或启动前 3 分钟弹插屏；严禁外部小游戏跳转盒子、诱导分享红点或提审隐藏玩法云控开关；
- 所有分包必须通过 `globalThis.__CAT_CORE__` 共享主包 Three.js，严禁把 `three` 重复打进任意分包！

---

### Phase 2 六大实施步骤：

1. **按同一真实资产 + 二阶弹簧 + 零二次确认标准补齐三大玩法（`sprint/src/modes/`）**：
   - **`modes/bus/`（疯狂大堵车 · 替代旧 `bus.ts`）**：
     - 流派① 冷板岩灰 `#7F8796` 零雾；上区心形/双环百猫长龙（`char_kenney_cat.glb` 单 `InstancedMesh` + 队首 😡/😭/😎 Emoji 气泡 + `crowdBoids` 弹簧蠕动）+ 中区 5 斜排白色虚线 `P` 位 + 下区 5 款 Kenney 分离车轮 `.glb` 载具（`veh_car_sedan/hatchback/suv/police` + `veh_bus_delivery_12seat.glb`，套 `matcap_02..06` 五色糖果烤漆 + 车顶大白箭头与剩余座位数）+ 地下车库与 `?` 盲盒车；
     - 单击通畅车 0ms 飙出（1 秒可连点 4 辆并行入位），`busBrakePitch` 弹簧点头急刹 + `vfx_smoke_cartoon_puff` 轮胎白烟 + 小猫 `45ms/只` 五声音阶飞扑上车 + 满座鸣笛（`bus_full_drift.mp3`）炸礼花甩尾；点被挡车原地回弹闪红+冒 `前面挡着！` 零判死；
     - `BusCrowdGenerator`（200 关增量 DFS 无环车阵 → Kahn 拓扑序 → 交错熵长龙 → 无偷看 Beam-Search 验算 5 格 `P` 位必可解）+ 三神器（`加车位` / `换队形` / `叫拖车`）。
   - **`modes/rescue/`（密室救猫 · 替代旧 `water.ts`）**：
     - 流派③ 胡桃木框密室：上半屏困橘猫（实时切换 `panic_roll / smirk_scheming / throne_rain`）+ 逼近冷钢尖刺墙（`matcap_10_dark_steel`）/ `enemy_serpent_boss_rigged.glb` 蚀骨巨虫（联动 `bgm_crisis_tension.mp3` + `setDangerLevel` 心跳加速与屏边红晕）；下半屏 `7×6` 四色宝石砖（套 `matcap_07_royal_jewel` 与糖果色）Tap-to-Blast（点 2+ 连即爆，4 连生冲天火箭、6 连生 `prop_bomb_super.glb` 3×3 炸弹）+ 可拔黄金销，下落期间允许无缝连点；
     - 扁平 `Int32Array` 2D Spatial Hash 滚石物理（单帧 `< 1.3ms`），使用 **34 面 `prop_rock_boulder.glb`** 单 `InstancedMesh`（按档位 `low=140(r=0.30m) / med=220 / high=300~400`），泄石瀑布配 `rescue_rock_stream.mp3` 动态音量映射，泄空 85% 踹门大捷；
     - `RockRescueGenerator`（200 关保通簇注入 + 通量-时间余量校验）+ **裁定三神器**（`break`=`放炸药` 3×3、`magnet`=`全定住` 12s、`smash`=`砸块砖`）。
   - **`modes/tower/`（战力吞噬塔 · 替代旧 `tower.ts`）**：
     - 流派② 幽暗石塔剖面（1~3 塔跨桥连通），电光蓝我方数字 vs 血红敌方数字，零抽屉零算式条；单指直点/拖拽直扑连通房，`CatPower >= TargetPower` 瞬斩吞噬（`vfx_slash_arc_thin` + `tower_slash_kill.mp3` + 42ms 顿帧），跨过 3 档阈值现场触发金光柱与 4 阶武器换装（木棒 → 金刀 → `prop_sword_golden.glb` 圣剑 → 黄金镰刀全屏金雷 `vfx_spark_lightning_b`）；顶楼配 `enemy_demon_boss_rigged.glb` + `vfx_ring_magic_circle` 猩红法阵；误扑高战力怪触发 `Hit_Bounce` 压扁弹飞与 `tower_slap_bounce.mp3`；
     - `DevourTowerGenerator`（200 关正向包络生长 + 诱饵红甲守卫 + 记忆化 DFS 校验拒绝对卡点关无脑点最小值）+ **裁定三神器**（`break`=`先干他` 秒 1 守卫并吞噬、`magnet`=`战力翻倍` ×2、`smash`=`倒带！` 悔步）。

2. **全六合一主线轮替 + 每日全球同题残局（`sprint/src/campaign/`）**：
   - `director.ts` 切至 `PHASE2_MODES`：落地 `04` §2.2 的 L1–L20 逐关手调表与 L21–L200+「5 关一章回（逢 5 必进 2 分钟 `harvest` 狂欢局）」确定性锯齿波算法；
   - 新增 `daily.ts`：按 `YYYYMMDD` 确定性种子生成每日「今日残局 · 全服同题」（难度 `0.78~0.88` 必可解），首通奖 `+15 省榜皇冠`。

3. **轻 3D 我的猫城、七天领豪礼与全国 34 省榜（`sprint/src/meta/`，文案 100% 走 `copy-zh.json` v2.0.0）**：
   - `meta/cat-city.ts`：基于 `prop_cottage_house.glb` + `Kit` 拼装大厅 3D 猫城 6 座地标（底层 Key `kitchen/barracks/fountain/garage/palace/beacon`，展示名：`烤鱼大排档`、`街头健身房`、`招财许愿池`、`豪车改装厂`、`市中心大平层`、`地标广告塔`，Lv.1→Lv.10），一键 `全款升级！` 触发弹簧破土 + 暖金光圈 + 搞笑升级弹幕；实装 8h 封顶（满级 12h）离线收益弹窗（`躺赚到账！睡一觉进账 +X 鱼干`，并列【直接收了】/【翻3倍提走】）与 6 项不破可解性的微幅 Buff；
   - `meta/signin-skins.ts`：`七天领豪礼`（Day 1~Day 7 奖励与皮肤实时同步至 6 玩法主角模型，第 7 天解锁 `全城大哥金冠`）；
   - `meta/province-rank.ts`：L2 后弹出零 GPS 隐私的 34 省 `选个老家，给家乡撑腰！`、6 阶个人段位（`流浪小橘 → 全服顶流`）与赛季省榜；实现无红点纯自愿朋友圈互怼分享卡（白名单解析 `mode=<ModeId>&stage=<int>&seed=<uint32>&prov=<2char>`，覆盖 `getLaunchOptionsSync` 与 `onShow`，篡改参数安全回退且绝不下发道具/金币）。

4. **全点位商业化、合规插屏安全阀、SSV 预留与 14 项埋点（`sprint/src/core/`）**：
   - 落地 `InterstitialGate`（启动前 3 分钟 & L1–L3 禁用、插屏间及激励视频后插屏冷却 ≥ 90~120s、`show().catch()` 静默处理 `2001/2002/1004`）；
   - 在 `RewardGateV2` 中对基础库 ≥ 3.10.3 预留 SSV `setServerSideVerificationData` 对账钩子，单日激励 ≥ 12 次触发防过度消耗免费道具微补偿；
   - 新增 `core/telemetry.ts` 完整埋点 `04` §3.4 全部 **14 个 `wx.reportEvent` 事件**（含首帧 `wx.reportScene`）；首屏规范展示《健康游戏忠告》与 CADPA 适龄提示图标（同时把忠告文字纳入 `pyftsubset` 字体同步确保不缺字）。

5. **重构 `sprint/tools/build.mjs`：自动字体同步 + `gltfpack -cc -kn` + 微信标准 1 主包 + 5 普通分包**：
   - 构建前置钩子：① 按 `00` 裁定 #12 基于 `copy-zh.json` 自动同步裁剪 `ImperialOblique-CoreUI.ttf/.woff2` 并写 SIL OFL 1.1 非保留名；② 全部 `.glb` 经 `gltfpack -cc -kn` 无损压缩入对应包体；
   - 输出标准 `dist/wxgame/`（1 主包 + `subpackages/{harvest,screw,bus,rescue,tower}/`，自动生成 `game.json` 的 `subpackages`，并保持 `dist/index.html` Web 单文件可用）；
   - 编写 **esbuild external 重映射插件** 拦截 5 个分包对 `three`、`RoundedBoxGeometry`、`GLTFLoader`、`SkeletonUtils`、`world/kit`、`core/registry` 的 import 指向 `globalThis.__CAT_CORE__`；构建后自动执行**硬体量红线断言**：主包 **≤ 3.0 MB**、单分包 **≤ 3.0 MB**、单分包纯 `game.js` **≤ 100 KB** 且零包含 `three` 源码、总包 **≤ 18.0 MB**，任意超限直接 fail build；
   - 新增 `src/core/subpkg.ts`：进关稳定 2 秒后 `wx.loadSubpackage` 静默预载下一关分包（并发度 1），弱网失败友好弹窗（【再试一次】/【先玩百猫狂飙】），并支持好友分享卡按 `query.mode` 拉起对应分包。

6. **全量 1,200 关验证、30 轮内存压测与 15 秒全玩法录屏对照验收**：
   - 运行 `npm run verify:levels`：**6 玩法 × 200 关 = 1,200 关** 100% 通过防死局求解器（均值 `< 20ms`）；
   - 跑通 `npm run check && npm test && npm run verify:levels && npm run build && npm run test:packages`（含全量 `anti-slop.test.ts` T1–T10 绿灯）；
   - 执行 `modelLevel === 3`（`low` 档）DrawCall ≤ 20 校验与 **30 轮跨 6 玩法往返切换内存稳态测试**（`geometries/textures` 归零、JS Heap ≤ 60 MB、总内存 ≤ 180 MB、增幅 < 10%）；
   - 运行 `npm run reel` 导出全 6 玩法 15 秒实机录屏，对照本地 12 条标杆原片，输出 `04` §3.5 12 项提审红线 + `00` §五 18 条 DoD 逐条实测验收报告。
````

---

## 五、付费精品一键热替换指南（方案 2 零代码商业升级总表）

当免费 CC0 底包跑通留存与体验版测试、准备放量买量时，用户只需花 **约 ¥500 ~ ¥2,000（或商店现成包 $25 ~ $65）** 采购下表刀刃上的核心资产，按预处理命令处理后**直接同名覆盖对应路径并重跑 `npm run build`，即可零改业务代码一键跃升顶级商业品相**：

| 升级模块 | 精准推荐采购渠道与检索词 / 现成包 | 参考预算 | 必过商用版权避坑红线 | 交付加工命令（规范化后覆盖） | 一键热替换目标路径（同名覆盖即生效） |
|---|---|---:|---|---|---|
| **① 顶配绑骨带 6 表情橘猫主角 `.glb`** | • 现成高性价比首选：Unity Asset Store / Sketchfab 搜 **Omabuarts Studio *"Quirky Series - Cute Animals Mega Pack"* 或 *"Domestic Pets Vol.1"***（自带 15+ 表情 BlendShapes 与 18 动作）<br>• 定制外包：米画师/淘宝 3D 外包（规格见 `05` §B.2：2,200~3,600 面、4 个 `Socket_*`、6 个同名表情 MorphTargets、8 段 30fps 原地 `AnimationClip`） | $15~$25（商店）或 ¥600~¥1,500（定制） | 商店需 Standard Commercial EULA（严禁 `Editorial Only`）；外包合同须买断著作财产权并承诺非 AI 直出拓扑、交付 `.blend` | Blender `+Y Up` 身高 `1.0m` 原点脚底导出后跑：<br>`npx gltfpack -i raw.glb -o hero_emperor_cat.glb -cc -kn` | `research/redesign/real-assets/3d-models/hero_emperor_cat.glb`<br>*(跑酷低模版 `hero_emperor_cat_lod1.glb`)* |
| **② 反派低模商业精修包** *(可选)* | Sketchfab / Unity Asset Store 搜低模卡通鼠兵（≤450 面）、暗黑机械狗（≤900 面）、恶魔 Boss（≤3,200 面） | $15~$40 | 同上，必带 `Run/Attack/Death` 剪辑 | 同上 `npx gltfpack ... -cc -kn` | `3d-models/enemy_rat_minion_rigged.glb`<br>`3d-models/enemy_mecha_elite_rigged.glb`<br>`3d-models/enemy_demon_boss_rigged.glb` |
| **③ 手绘卡通 VFX 4×4 序列帧图集** | Unity Asset Store 搜 **JMO *"Cartoon FX Remaster"*** 或 **Hovl / Gabriel Aguiar *"Cartoon VFX Flipbooks"*** | $15~$30 | Standard Commercial EULA，单张 `512×512`（4×4=16 帧）PNG-8/WebP ≤ 65 KB | 按 4×4 格均分对齐透明底导出 | `vfx-ui/sheet_coin_burst_4x4.png`<br>`vfx-ui/sheet_cartoon_boom_4x4.png`<br>`vfx-ui/sheet_gold_lightning_4x4.png`<br>`vfx-ui/sheet_warm_fire_4x4.png` |
| **④ 高精金红九宫格 UI & 立体红叉印章** | **爱给网【企业商用正版区】** 搜 `休闲手游皇室金红高光立体按钮结算框 PSD/PNG` | ¥199~¥599/年 | ❌ **严禁用“个人 VIP 会员”素材上商业小游戏！** 必留公章企业授权书 PDF | 按钮 `384×128` 保九宫格切线 `[28,28,24,34]`；红叉 `360×360` | `vfx-ui/ui_btn_gold_gloss.png` · `ui_btn_emerald_gloss.png` · `ui_banner_ribbon.png` · `ui_medal_victory.png` · `ui_fail_stamp_3d.png` |
| **⑤ 3 首顶配商业无缝循环 BGM** | **AudioJungle**（见 `06` §B.2 英文词：C 大调/A 小调锁调、126–132 / 112–120 / 134–142 BPM）或 **爱给网企业正版区** | $70~$120/首（AJ 无限量）或 ¥30~¥150/首（爱给企业） | ❌ **AudioJungle `Standard License` 有 1 万安装上限陷阱！必须买 `Mass Reproduction License` 或 Envato Elements 企业绑 AppID** | `ffmpeg -i in.wav -ac 1 -ar 44100 -af "highpass=f=110,loudnorm=I=-15.2:TP=-1.2:LRA=7" -c:a libmp3lame -abr 1 -b:a 52k -map_metadata -1 -write_xing 1 out.mp3` | `real-assets/bgm/bgm_action_rush.mp3`<br>`real-assets/bgm/bgm_chill_groove.mp3`<br>`real-assets/bgm/bgm_crisis_tension.mp3` |
| **⑥ 6 句真人 CV 魔性猫王配音** *(ROI 最高！)* | 商用配音约稿（6 句总计 <30 字，每句 `0.45~0.95s`，逐句台词与导演指导见 `06` §B.3） | **¥150 ~ ¥400**（6 句买断） | ❌ **严禁 AI 克隆明星/网红声线（违《民法典》§1023）！** 须签一页纸真人 CV 一次性商用买断确认函 | `48kHz/24bit` 干声经 `120Hz` 高通 + `3.2kHz +3dB` + `-1.5 dBTP` 压限导出 96k Mono MP3 | `real-assets/sfx/cat_charge_miao.mp3`<br>`cat_smirk_heh.mp3` · `cat_jackpot_purr.mp3`<br>`cat_panic_yowl.mp3` · `cat_angry_hiss.mp3`<br>`cat_nearmiss_sigh.mp3` |
| **⑦ 顶配物理 Foley 强化** *(可选)* | **Sonniss `#GameAudioGDC`** 官方免费大包（棘轮扳手 / 短促急刹 / 冰晶碎裂，见 `06` §B.4） | **¥0**（免版税永久商用） | 严禁裸露上传原 WAV 至公开仓库，严禁用于 AI 训练 | 裁剪至 `0.18~0.30s`，`110Hz` 高通转 96k Mono MP3 | `real-assets/sfx/screw_ratchet_out.mp3`<br>`bus_tire_park.mp3` · `rescue_gem_break.mp3` |

---

## 六、“反做题家 & 反 AI 味”硬验收红线检查表（Definition of Done · 18 条一票否决项）

以下 **18 条量化 / 可机检硬红线** 用于 Phase 1 与 Phase 2 交付验收——**触犯任意 1 条即一票否决打回重做**：

| # | 验收维度 | 硬性量化指标（一票否决红线） | 自动化机检 / 实测验证方法 | 适用阶段 |
|---:|---|---|---|---|
| **01** | **零二次确认与并发操作** | 全 6 玩法禁用任何“出发/开锁/开单双门/按住预览”二次按钮；`pointerdown` 首帧反馈 **≤ 16ms**；`screw` 0.3s 连点 4 颗螺丝 4/4 并发提交零 `if(action) return` 锁输入 | `anti-slop.test.ts` **T7** 行为断言 + 输入 120ms 预缓冲单测 | P1 + P2 |
| **02** | **70 条反 AI 味黑名单与唯一文案源** | 全 `sprint/src/**/*.ts` 扫描 **0 命中** `copy-zh.json` 70 条 `bannedAiPatterns`（双杀 AI 说明书/做题腔 + 古装复读尬词 + 2022 过气热词）；玩法与 UI 源码 **0 处**硬编码 >6 连续汉字；局内同时可见汉字 **≤ 10 字** | `anti-slop.test.ts` **T1 / T2 / T3** + `view.ts` 渲染汉字计数断言 | P1 + P2 |
| **03** | **真实 3D / MatCap / VFX / UI 禁造令** | 必须加载 `real-assets/` 真实 `.glb` + 10 张 MatCap + 32 张 Kenney VFX/UI PNG；严禁代码拼球充当角色/反派/载具/螺丝/滚石；已彻底删除旧 501KB `curtain/fair/stage.jpg` 且局内 0 调用 `createFestival` | `anti-slop.test.ts` **T8** + 静态检查 `GLTFLoader` / `MeshMatcapMaterial` / `drawNineSlice` 接入 | P1 + P2 |
| **04** | **得意黑合规字体子集 0 缺字** | 构建产物 `ImperialOblique-CoreUI.ttf/.woff2` 经 `fontTools` 校验对 `copy-zh.json` v2.0.0 全部 578 运行时字符 + 《健康游戏忠告》覆盖率 **100%（0 缺字）**，内部 `name` 表符合 SIL OFL 1.1 非保留名，体积 ≤ 300 KB | 构建脚本调用 Python `TTFont` cmap 断言 `missing === 0` 且原 2.5MB 字体未入微信包 | P1 + P2 |
| **05** | **五材质桶与色调映射** | `render.ts` 开启 `SRGBColorSpace` + `ACESFilmicToneMapping`、`HemisphereLight ≤ 0.85`、`DirectionalLight ≥ 2.15`；`kit.ts` 保留 `matte/gloss/gold/jewel/acrylic` 五材质桶并与 MatCap 共享池协同 | `render.ts` / `kit.ts` 单测断言渲染器参数与五材质桶高光值 | P1 + P2 |
| **06** | **橘猫 6 表情与三大反派体系** | 完整支持 `panic_roll / smirk_scheming / shades_jackpot / berserk_redeye / wronged_tears / throne_rain` 6 套表情切换；反派统一接入鼠兵/机械精英/怒蛇/魔王 `.glb`，且预留 `hero_emperor_cat.glb` 同名热替换入口 | 表情枚举遍历单测 + GLB 资源加载单测 | P1 + P2 |
| **07** | **二阶弹簧物理与零硬切融合** | 全部活跃玩法与 `view.ts` 强制接入 `src/core/spring.ts`（12 预设）；在 `15/30/60/120fps` + 250ms 尖峰下 0 `NaN`、峰值 `< 3.5`、稳态误差 `< 0.01`；骨骼动画一律 `crossFadeTo`、出生/消亡带烟尘粒子与 260ms Iris Wipe 转场 | `anti-slop.test.ts` **T4 / T5** + `npm run reel` 抽帧目检零瞬移 | P1 + P2 |
| **08** | **真实人类录音与零正弦波门禁** | 全部 30 SFX + 3 BGM 必须来自 `real-assets/` 真实 CC0/PD 录音（经 `BGM_ASSET_MAP`），零调用旧版 `np.sin` 合成；3 首 BGM 实测 `-15.4 ~ -15.6 LUFS`（≤ 500 KB）、30 SFX 真峰值 `-0.5 ~ -2.5 dBFS` | `anti-slop.test.ts` **T8** + `ffprobe` / 音频目录哈希与体积校验 | P1 + P2 |
| **09** | **默认开音与谢泼德无限升调引擎** | 默认 `sound=true, music=true, vibrate=true`；16 路 P0–P3 并发池 + 32~45ms 脉冲合并；连击 1–14 严格五声→半音、15+ 谢泼德双八度折叠；12ms Sidechain Ducking；iOS 17.5+ 切后台 250ms 自愈 + 静音拟声代偿 | `sound.test.ts` 模拟 1s 16 连击 + 10 次广告/中断恢复断言零截断、零叠播、零无声 | P1 + P2 |
| **10** | **四层大花字与两极砸屏/金翼结算** | `paint.ts` 用得意黑子集渲染 `viralText()` 四层立体花字；胜利页 16 道金光 + 飘带 + 3 金星逐砸 + 金币雨；失败页 `modalSlam` 180ms 砸屏红叉 + 惜败进度条 | `npm run inspect` 导出胜/败/局内样张目检 + 绘制调用断言 | P1 + P2 |
| **11** | **0.2 秒分级多汁反馈（Kao CHI 2024）** | `JuiceController` 区分 Tier 1/2/3（高频常规操作禁全屏大震；高潮顿帧 `[25, 80]ms`）；`harvest` 45 层冲天柱 `stackSway` 甩尾、`screw` `screwPopFly` 28ms 扭矩伪触觉与失重落板 | `anti-slop.test.ts` **T6** + 顿帧/Trauma 分级参数单测 | P1 + P2 |
| **12** | **200 关 100% 数学可解与 Lv2 断崖** | `npm run verify:levels` 遍历所有上线玩法 × **200 关**（P1=600 关，P2=1,200 关）：**100% 求解器通关（0 死局/0 环锁）**、均值 `< 20ms`；Lv1 15~30s 胜率 ≥95%，Lv2 体量 `3.0~5.5×` 胜率 30%~48% | `anti-slop.test.ts` **T10** + CI 执行 `npm run verify:levels` 零报错 | P1 + P2 |
| **13** | **跨玩法三神器裁定映射与 75% 高亮** | 严格按 §1.4B 裁定映射（尤其 `rescue`/`tower` 槽位）接入 `break/magnet/smash` 共享库存；72%~85% 进度仅底部槽位温和呼吸高亮（零阻塞弹窗），完播 1.5s 内爆发顶级清场演出 | 6 玩法 × 3 神器状态机单测 + `progress >= 0.72` 高亮断言 | P1 + P2 |
| **14** | **微信广告、失败页与零诱导合规红线** | 主玩法与结算区 **零 Banner**；失败页双键 **0 延迟同帧等尺寸并列**；`disableFallbackSharePage: true` 且 `useFallbackSharePage: true` 回调必拒发奖；前 3 分钟 & L1–L3 **零插屏**、冷却 ≥ 90s；零红点分享、零 GPS 定位 | `anti-slop.test.ts` **T9**（修正版行为断言）+ `reward.test.ts` 5 异常路径 + 插屏冷却单测 | P1 + P2 |
| **15** | **微信分包体量与 `__CAT_CORE__` 单份共享** | 主包 **≤ 3.0 MB**（首包音频 ≤ 450 KB，3D 经 `gltfpack -cc -kn` 压缩）；Phase 2 全部 5 分包单包 **≤ 3.0 MB**、纯 `game.js` **≤ 100 KB** 零重复打入 `three`、总包 **≤ 18.0 MB** | `tools/build.mjs` 内建字节与 AST 审计，越界直接 `process.exit(1)` | P1（主包）<br>P2（全包） |
| **16** | **低端安卓 30fps 与 30 轮防 Jetsam 稳态** | `wx.getDeviceBenchmarkInfo` 判档：`low` 档（`modelLevel===3`）宽 **≤ 540px**、关 `antialias`、**DrawCall ≤ 20**、单帧 CPU **≤ 12ms**、三角面 **≤ 25,000**；30 轮跨玩法切换 `geometries/textures` 归零、JS Heap **≤ 60 MB**、总内存 **≤ 180 MB**（增幅 `< 10%`） | `test-native-gl.mjs` 模拟 `modelLevel===3` DrawCall 与 30 轮切关内存稳态断言 | P1 + P2 |
| **17** | **防盒子化、适龄展示与 14 项全链路埋点** | 大厅单一【开干！第 X 关】+ 3D 我的猫城主入口；L1–L200 逢 5 必进 2 分钟 `harvest` 狂欢；首屏含《健康游戏忠告》+ CADPA 适龄提示；Phase 2 全量接入 14 项 `wx.reportEvent` 与白名单同题分享安全兜底 | `director.test.ts`、`parseEntry` 篡改参数安全单测 + 14 埋点覆盖断言 | P1（主线）<br>P2（全量） |
| **18** | **15 秒实机录屏对照标杆原片验收** | 交付必须附带 `npm run reel` 产出的 **15 秒实机操作录屏**，并与本地 12 条精选标杆原片（P1 对照 `Last Z 256d / Whiteout 165d / Screw Jam 3D`；P2 补齐 `Bus Jam / Royal Kingdom 53d / Hero Wars`）并排核验：质感高光、弹簧丝滑连贯、响度充沛、零废话高爽感无降级 | 人工 + `npm run reel` 实录视频与标杆原片并排抽帧对照确认 | P1 + P2 |
