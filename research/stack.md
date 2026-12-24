# 中国大陆微信、抖音与快手小游戏的跨端技术选型

**这台 Fedora 电脑首先用 LayaAir CLI 3.4.4 + TypeScript。** 以微信为首个宿主，抖音按主体资质跟进。快手单独核验企业资格、转换与桌面工具，厂商快游戏留到第二阶段。网页用于内部试题、录屏与自动验关。若已有 Cocos 美术团队和 Windows/Mac 图形构建机，Creator 3.8.8 仍是成熟备选。

核查日期为 2026-12-13。已在本机离线构建官方空模板，置信度高。对实装五种玩法后的性能和开发效率，置信度中等。未登录平台、上传、提交审核、接入真实广告或运行手机端。以下将实际导出与平台文档支持分别标注。

## 各方案能带来什么

微信和抖音都明确列出 Cocos、Laya 等适配。微信说明小游戏运行环境缺少浏览器的 DOM 和 BOM。即使网页能跑，仍要处理输入、音频、资源、存档和平台接口。[微信，2026-04-09，引擎适配概述](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/engine-overview.html) · [抖音，查阅日，小游戏引擎适配](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/game-engine/engine-adaptation-instructions) · [抖音，查阅日，三款引擎直接导出](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/game-engine/cocos-laya-egret)

| 方案 | 经核实的发布路径 | 本项目的取舍 |
|---|---|---|
| **LayaAir 3.4.4** | [2026-12-09 引擎库](https://github.com/layabox/LayaAir/releases/tag/v3.4.4)与[官方发行说明](https://github.com/layabox/LayaAir/blob/v3.4.4/README.md)覆盖小游戏、网页和原生端。见 [微信](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/released/miniGame/wechat/index.md)、[抖音](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/released/miniGame/byteDance/index.md)构建说明。 | 本机已成功导出内置 2D 与 3D 模板的微信、抖音目录。适合小团队先以规则数据、图集和程序驱动特效。可视化场景编辑器的 Linux 支持仍待核。 |
| **Cocos Creator 3.8.8** | [2025-12-16 正式版](https://github.com/cocos/cocos-engine/releases/tag/3.8.8)，[微信构建](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html)、[抖音构建](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-bytedance-mini-game.html)，另有 [H5、Android、iOS、OPPO、vivo、华为、荣耀等目标](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/)。 | 同一团队可做 2D 界面、正交 3D 场景、粒子和动画，已有 TypeScript 规则可逐项抽取。选择 3.8 系列便于固定编辑器、构建参数和文档。此路径依赖图形构建机。官网另有 [COCOS 4](https://www.cocos.com/cocos4) 页面，不能单凭版本号或开发分支判断正式构建工具可用。 |
| **Unity / 团结引擎** | [团结下载页，查阅日列出 1.11.3](https://unity.cn/releases)。[微信官方](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/)区分 Unity WebGL 转换和团结微信组件。[团结 1.11 构建设置](https://docs.unity.cn/cn/tuanjiemanual/Manual/BuildSettingsMiniGame.html)列出微信、抖音，当前同一时间仅可激活一个小游戏子平台。 | 已有 C#、完整 3D 角色管线或确定做原生大场面时优先复评。需要分开激活和构建，验证 Wasm 加载及内存，现有 TS 玩法也需明确移植边界。本案没有证据证明额外工作划算。 |
| **Phaser 4.3.0 / PixiJS 8.23.0 / 手写 TS** | [Phaser，2026-12-10](https://github.com/phaserjs/phaser/releases/tag/v4.3.0) 以网页为主，提供 Arcade、Matter 物理，原生端另用封装工具。[PixiJS，2026-11-11](https://github.com/pixijs/pixijs/releases/tag/v8.23.0) 可定制[环境适配器](https://pixijs.com/8.x/guides/concepts/environments)。未从上述两平台文档确认这两者有同等的一键导出能力。 | 很适合快速验证手感，尤其是现有网页参考用 PixiJS + Planck。若保留其渲染器，需要自己验证图像解码、字体、纹理、触摸、音频及上下文恢复。纯 Canvas 路线最易控制依赖，但动画编辑和美术协作工具要补。 |
| **Godot** | [上游 4.8 稳定版，2026-12-10](https://github.com/godotengine/godot/releases/tag/4.8-stable) 支持 [Linux 编辑和网页、移动导出](https://docs.godotengine.org/zh-cn/stable/about/faq.html)。[抖音专用 SDK 指引](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/game-engine/godot/godot-engine-integration-guide)只列特定版本 4.5，要求 WebGL 2.0，不支持多线程，暂不支持 GDExtension。 | 微信引擎表未单列 Godot 专用导出。若想以 Linux 原生编辑为主，先验证微信适配和抖音限定版本，不要直接依据上游最新版立项。 |

## Fedora 实测与发布边界

### Linux 命令行可以走到哪一步

[Layabox，CLI 使用说明](https://github.com/layabox/layaair-cli)与[3.4 官方指南](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/basics/developmentEnvironment/CLI/index.md)列明 Linux、Node.js 20+ 和 unzip。该独立 CLI 可以无图形界面运行。旧式[后台脚本发布](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/released/commandLine/index.md)仍依赖已安装的 LayaAirIDE，需区分这两条路径。

**复核方法。** Fedora 45、x86_64、Node 22.23.1。依据[官方分发脚本](https://github.com/layabox/layaair-cli/blob/master/install.sh)取得 [3.4.4 Linux x64 运行时](https://ldc-1251285021.file.myqcloud.com/layaair3/layaair-3.4/cli/layaair-cli-3.4.4-linux-x64.zip)，文件 68,282,391 字节，MD5 与源站 ETag 一致。在禁网隔离环境中使用临时 HOME、只读工具目录和临时工作目录，以内置 `2D empty project`、`3D empty project` 建项目。云端模板清单请求失败后，两个内置模板均可创建。运行 `layaair build --list-platforms`，按目标分别构建，均使用 `--skip-package-install`。未安装桌面软件或修改系统配置。

| 官方模板 | 微信 wxgame | 抖音 bytedancegame | 内部 web |
|---|---:|---:|---:|
| 2D 空模板 | 33 文件，2,604,910 字节 | 33 文件，2,593,862 字节 | 30 文件，2,524,645 字节 |
| 3D 空模板 | 35 文件，2,724,585 字节 | 35 文件，2,713,543 字节 | 未测 |

5 次构建均返回 0 且日志为 `result=Success`。检查所有导出 JS 的语法、13 个 JSON 的解析结果，以及四份小游戏 `game.js` 各自 9 个直接引用，均通过。微信产物带 `weapp-adapter.js`，抖音带 `microgame-adapter.js`。数字为输出目录内文件字节之和，平台编译计量、真机解码和实际首屏时间仍待验证。**默认 2D 模板也引用约 73 万字节的 `laya.d3.js`**。首个原型需检查模块裁剪，避免空模板体积直接累加到五套项目上。

**复现。** 把同版本官方 Linux x64 包解压到隔离环境下的 `/opt/cli`，给 `layaair` 启动文件执行权限，工作目录 `/work` 及 HOME 采用空的临时目录。只读挂载工具目录，关闭外网。下列命令均在这个临时环境内运行，无需平台账号。

```bash
cd /work
/opt/cli/layaair create demo2d -t "2D empty project" -s --skip-package-install
/opt/cli/layaair create demo3d -t "3D empty project" -s --skip-package-install
/opt/cli/layaair build --list-platforms -p /work/demo2d --skip-package-install
for target in wxgame bytedancegame web
do
  /opt/cli/layaair build "$target" -p /work/demo2d -o "/work/exports/$target" --skip-package-install
done
for target in wxgame bytedancegame
do
  /opt/cli/layaair build "$target" -p /work/demo3d -o "/work/exports3d/$target" --skip-package-install
done
```

单独复测 vivo 时用 `/opt/cli/layaair build vivogame -p /work/demo2d -o /work/exports/vivogame --skip-package-install`。构建日志停在 `Run .onStart`，npm 日志显示先查询全局 `@vivo-minigame/cli`，缺失后仍尝试全局安装，访问 npm 站点时报 `EAI_AGAIN`，测试按超时结束。未给网络权限，未生成 RPK。该参数不能保证平台工具不会另行请求依赖。

### 四条发布路径

| 渠道 | Fedora 可做的部分 | 需要另行核验的部分 |
|---|---|---|
| 微信 | 已导出。官方 [miniprogram-ci，2026-07-05](https://developers.weixin.qq.com/minigame/dev/devtools/ci.html)支持 `miniGame`，可独立做二维码预览和上传。在本机或固定出口的受控构建机配置上传密钥与 IP 白名单。 | 本次未用真实 AppID 或密钥。扫码验证、开发工具调试、公众平台提审和发布各自独立。社区[微信开发者工具 Linux 移植](https://github.com/msojocs/wechat-web-devtools-linux)非腾讯官方，未测试，不建议作为保存正式账号或密钥的前提。 |
| 抖音 | 已导出。官方 [tt-minigame-ide-cli](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/development-assistance/ide-cli)提供登录、`tmg preview` 生成预览码、`tmg upload` 上传。 | Linux 授权上传尚未实测，不能推断所有登录流程都能无人值守。[开发工具](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/developer-instrument-update-and-download)下载列 Windows/Mac，保留图形调试机备选。 |
| 快手 | 可共用玩法、关卡、音画和大部分逻辑。CLI 当前目标清单未列快手，需准备独立 `ks` 入口和兼容导出。 | [快手，2024-07-23，开发流程](https://open.kuaishou.com/miniGameDocs/gameDev/start/start.html)要求桌面工具调试。[2026-06-03 工具页](https://open.kuaishou.com/miniGameDocs/gameDev/start/devtool.html)列 Mac 和 Windows，登录后用快手或极速版扫码并上传，再在开放平台提审。没有核实纯 Fedora 全流程。 |
| 手机厂商快游戏 | CLI 列出 vivo、OPPO、小米、华为等目标。本轮未跑通厂商签名包。 | [vivo 联盟说明](https://minigame.vivo.com.cn/documents/#/lesson/base/alliance)及[快游戏联盟引擎接入](https://gamedoc.quickapp.cn/doc/game/快游戏/接入指南/游戏引擎/引擎接入.html)介绍 vivo、OPPO、小米、荣耀共享 RPK 路线。还需联盟工具、签名、统一 SDK 和各厂商准入。华为另查。 |

**备选路径。** 手写 TS + Canvas 或 PixiJS 能在 Fedora 直接开发并产生本地目录。要自己完成 `wx / tt / ks` 的资源、输入、音频、生命周期适配，且仍受各自上传和调试入口限制。现有 Laya 运行时已覆盖微信与抖音导出，优先用它做真实样片。
- Creator 3.8 [安装说明](https://docs.cocos.com/creator/3.8/manual/zh/getting-started/install/index.html)只列 Windows、Mac，[命令行发布](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-in-command-line.html)仍要求 GUI 会话。团结有 Linux 安装包，[系统要求](https://docs.unity.cn/cn/tuanjiemanual/Manual/system-requirements.html)列 Ubuntu，未确认 Fedora 支持。
- **授权成本**。Creator 官网链接的[用户协议 §2.2.1，2022-09-01](https://download.cocos.com/CocosUdc/agreement/Cocos_User_Service_Agreement_cn_20220901.html)允许游戏开发免费使用，正式立项时应复核安装版协议和增值服务。其[引擎源码](https://github.com/cocos/cocos-engine/blob/v3.8.8/LICENSE.md)、[LayaAir](https://github.com/layabox/LayaAir/blob/v3.4.4/LICENSE)、[Phaser](https://github.com/phaserjs/phaser/blob/v4.3.0/LICENSE.md)、[PixiJS](https://github.com/pixijs/pixijs/blob/v8.23.0/LICENSE)、[Godot](https://godotengine.org/license/)可查 MIT。须保留适用的版权与许可说明。编辑器、插件、音画和字库单独核对。LayaAir README 另列项目展示政策。团结按[中国区授权商店](https://store.unity.cn/tuanjie-licenses)核主体和席位，本次未核到适用本团队的固定价。预算还应单列构建机、测试机、素材授权、CDN 和各端维护。

## 五种玩法共用什么

| 层次 | 公共部分 | 按平台或玩法分开 |
|---|---|---|
| 规则和关卡 | TypeScript 存状态、合法操作、胜负、随机种子、关卡版本和回放，不依赖 UI 或平台对象 | 数字塔用运算顺序和检查点，倍增门用整数分流，拔销用水路连通和容量，挪车用双端队列，螺丝用遮挡和轴心轨迹。扩展规则后重做验关与关卡。 |
| 舞台与演出 | 一套橘猫表情、皇冠、数字字形、音效节拍和结算。根据规则事件驱动镜头、音画和震动 | 普通模式只加载当前节目和下一小段，高低画质改变观众与粒子数量，保留同一结果和命中区域。 |
| 平台服务 | 统一表示进入哪一关、存档、暂停恢复、广告结果和统计事件 | 微信用 `wx`，抖音用 `tt`，快手用 `ks`。单独绑定 AppID、广告位、权限与分享。网页测试关闭真实广告，用明确标记的模拟结果。归因、账号及存档跨端互通另行设计。 |

**让夸张演出不破坏解题。** 用正交视角保持二维操作范围清楚，3D 厚度和投影留给楼板、金印、扇面。每只队员用同材质实例或精灵表现，人数由规则层记账，无需给每只角色挂刚体。水流先根据容量与通路判定，再播放水面、泡沫、飞溅。扇板可用围绕轴心的确定动画，确需动态碰撞再启用[2D 物理](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/IDE/physicsEditor/physics2D/index.md)并复查各端解法。烫金描边与大字预制[图集](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/IDE/assets/atlascfg/index.md)，滚动数字使用位图字形。

**给美术的交付约定。** 主角只做一套可复用比例和关键表情，近景保留骨骼动作，远景观众预烘焙成循环动画或少帧图集。高频变化的数字与固定花字分图集，碰撞轮廓独立于彩边和高光。首个换楼动作交付按下、交换、落座、盖印四个事件，特效和音效都跟事件走，跳过演出也不会漏结算。分别验证关掉阴影、减少透明粒子和去掉屏幕震动后的可读性。参考 [Layabox 3.4，2D 粒子编辑器](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/IDE/particleEditor2D/index.md)及[渲染优化](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/basics/PerformanceOptimization/rendering/index.md)。

### 同一条素材如何快速进入同局

1. 保持 `mode / level / seed / version / creative` 的白名单映射，给五项都做一个低资源的首道题。未带题号时提供对应示范局。独立试玩广告和正式游戏间只承诺可复现的局面，细节见[微信端核查](wechat.md)。
2. **普通分包 IAA 项目**按目标平台中更严格的限制设计。[微信，2026-04-09](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html)为主包 ≤4M、主包加所有分包 ≤30M，独立分包每个 ≤4M，普通分包无另设单包上限。[抖音代码包](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction)默认分包后主包 ≤4MB、整体 ≤20MB、单个分包 ≤20MB，开虚拟支付后的 30M 条件不计入本案。[快手，2024-07-23，包大小](https://open.kuaishou.com/miniGameDocs/gameDev/framework/code-package.html)为主包 ≤6M、合计 ≤30M。Layabox 微信教程仍写 20M，涉及平台限制时以微信新文档及各端工具最终编译计量为准。
3. 内部先试**主包 3.2MB、五个模式包各 2.5MB，共 15.7MB**。这是预算。默认 2D 样板输出约 2.6MB，保留给首屏和共用逻辑的空间很紧。优先裁剪未使用模块，再让首题只加载所需模式。独有音效、图片放对应分包，保留低资源版本。不能依靠远程脚本热更新绕开审核。
4. 微信 iOS、Android 客户端从 8.0.70 起支持[按启动参数配置预下载，2026-08-03](https://developers.weixin.qq.com/minigame/dev/guide/performance/predownload-of-minigame-packages.html)。旧版和抖音分别走普通加载并可重试。[抖音分包指引](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/basic)提示启动时给加载进度。切换节目后主动释放独有图集、音频、计时器和事件，保留公共资源。
5. 各端采用统一奖励接口，每次请求绑定局号和唯一奖励编号，处理重复回调、切后台和无填充。微信按 `isEnded` 判断，基础库 3.7.7 起遇 1004 可能默认弹分享兜底，首轮建议显式设 `disableFallbackSharePage: true`。抖音返回 `count` 时优先按完整观看次数判断，未返回再用 `isEnded`。快手按[单次激励回调](https://open.kuaishou.com/miniGameDocs/gameDev/api/ad/rewardAd/rewardVideoAd/RewardedVideoAd.onClose.html)处理，首测不开连续观看。单次复活仅发一次。广告展示、完播、到账分开记录。[微信，2026-04-09，激励视频广告](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/ad/rewarded-video-ad.html) · [抖音，查阅日，关闭事件](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/rewarded-video-ad/rewarded-video-ad-on-close)

## 先在中低配 Android 上验证，再扩大美术投入

县域用户的设备能力和网络情况不宜由地区直接推定。[目标人群调研](county-market.md)提示优先验证误触、低理解成本和加载。用真实终端性能分档，保留手动“流畅”开关。

- **选机。** 微信基础库 3.4.5 起可取 [`wx.getDeviceBenchmarkInfo`](https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getDeviceBenchmarkInfo.html)。`modelLevel` 为 1 高、2 中、3 低、0 未知，分档会调整。不支持或未知时先开保守画质并实测。用[微信设备分布表](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-benchmarkLevel.html)选低、中档各至少一台真实安卓，再加另一厂商的窄屏旧机。记录具体型号、运行内存、系统、宿主版本。抖音与快手用同批机器交叉测，单独记录快手极速版。
- **降级。** 首先压缩粒子数量、远景观众、实时阴影、半透明叠层和渲染分辨率。保留大数字、手指反馈、胜负动画关键帧与原触控区域，按需复用或释放纹理、声音与粒子对象。抽查资源释放是否实际降低内存，避免把所有大图常驻对象池。[Layabox 3.4，2D 性能优化](https://github.com/layabox/layaair-doc-zh/blob/LayaAir3.4/src/content/docs/2D/performanceOptimization/index.md) · [微信，内存管理](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-memory-management.html)
- **实测。** 用微信 Android 开发版或体验版的 [Heap 快照和 CPU 采样](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-device-monitor.html)检查高峰及重复进入后的占用。切分包失败显示可重试入口，允许回到已载入的关卡。弱网下屏蔽依赖服务器的奖励入口，避免阻断本地重玩。[微信，启动优化](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-start2.html) · [弱网优化](https://developers.weixin.qq.com/minigame/dev/guide/performance/weak-network.html)

以下数值仅是首轮产品实验目标，未从空模板推算性能。

| 测试 | 做法与判断 |
|---|---|
| 首屏与入口 | 数字塔做标尺，倍增门做峰值。每台设备分别测试正常冷启动、热进入、弱网和切换网络。每项 10 次，报中位数及最慢一次。先试正常网络冷启动到首次可操作中位数 ≤3 秒，分开看首帧、资源加载、首次输入响应。 |
| 画质与手感 | 固定同一局，同时触发分流、数字跳变、欢呼与纸花。低档优先稳定 30 帧，高档争取 60 帧，记录 P95 帧耗时和连续卡顿。连续玩 15 分钟复查发热与降帧，低画质用同一输入回放应得到同一结果。 |
| 连续换场与复活 | 两种玩法往返切换 20 次，记录每次退出后的内存和音频实例，排查持续递增。覆盖完整观看、提前关闭、加载失败、后台恢复、重复回调。无串音、无重复发奖、可免费重开。通过后再扩三项。 |

只有当实装样片在精简资源后仍不达标，或美术流程确实需要图形编辑器时，再用同一关卡、素材和设备做一次 Cocos 对照。未经验证的快手、厂商包、审核和真实流量转化应单独跟踪。
