# 微信端能不能在一款游戏里放五种玩法？

**建议做一款有五种比赛项目的竖屏休闲游戏。** 五项共用角色、成绩、挑战赛、音画系统和存档。每一项都能单独进入、当场结算、立即重玩。公开规则未见对“五种内置玩法”的一律禁止或自动放行。是否通过仍取决于成品与申报内容，不能凭分包数推断。

核查范围为中国大陆微信小游戏，面向三线及以下城市、县城、乡镇与农村成年玩家，查阅日 `2026-12-13`。平台规则依据微信或腾讯官方原文，属于同一平台的单源口径。引擎和包体另查了 Cocos。没有登录真实账号、创建广告账户或进行真机测试。

## 一、先把五个玩法做成一个产品

- **审核边界，置信度高。** 完整玩法、经过设计的 UI 和音效属于内容质量要求。不要靠大量复制简单玩法、误触、强推跳转或广告来盈利。别把五个外部游戏链接做成主菜单。若同步发布同游戏的 H5 或 App，微信版也要提供完整服务，不得故意降低体验引导用户转走。每个模式准备同一版本、相同尺寸的操作和结算截图，备案时如实说明五种规则及共用进度。[微信，2026-11-03，运营规范 §3.1、3.2.8–10、3.7](https://developers.weixin.qq.com/minigame/product/) · [微信，2026-11-16，小游戏备案](https://developers.weixin.qq.com/minigame/introduction/guide/nrjs.html)
- **命名与主体。** 正式名称限 4–30 字符，汉字按 2 字符计，简称限 4–10 字符且按全名顺序截取。用 3–5 字的原创中文品牌承载夸张感，避免泛化词、蹭热门 IP、无关极限广告语及现金奖励暗示。名称含英文或“软件”、涉及品牌或公众人物合作等，IAA 指引列明需软著证书或对应授权材料。首次提交小游戏备案前定好名称和主体，审核中或已通过后，须待小程序备案完成才可修改并更新备案。[腾讯客服，查阅日，名称与简称](https://kf.qq.com/faq/170109umMvm6170109MZNnYV.html) · [微信，2026-04-01，IAA 资质](https://developers.weixin.qq.com/minigame/introduction/guide/zzsh-iaa.html) · [运营规范 §2.2、3.2.1](https://developers.weixin.qq.com/minigame/product/)
- **类目。** 以短局解谜和操作为主，可优先按“游戏／休闲”评估，最终选项以实际成品为准。一级类目注册时确定，二级类目发布后不可改，三级变更需重审并发新版本。个人主体暂不支持文化互动、角色类和牌类。[微信，2026-04-01，类目设置](https://developers.weixin.qq.com/minigame/introduction/guide/type.html)

## 二、推荐技术栈与美术预算

**本机优先用 LayaAir CLI 3.4.4 与 TypeScript，规则用纯 TypeScript。** 已有 Windows 或 Mac 美术团队可同时评估 Creator 3.8。详见[本机导出与平台差异](stack.md)和[素材增量验证](verification.md)。 五种玩法共用素材管线和平台接口。拿数字塔的判定与验关、跑酷的可复现种子、挪车的路径判断做可移植模块。触控、广告、存档、登录、音频和分享由宿主适配，网页的 DOM 菜单需要重做。微信文档列出 Laya 和 Cocos 适配路径，具体引擎补丁版本须按实际设备验证。[微信，2026-12-11，引擎适配](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/cocos-laya-egret.html) · [Cocos 3.8，发布到微信小游戏](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html)

| 对象 | 平台边界与落地建议 |
|---|---|
| 代码包 | 微信主包 ≤4M，主包和分包合计 ≤30M。单个普通分包无单独上限，受总额约束，单个独立分包 ≤4M。Cocos 的概述未细分独立包，采用微信专项规则。 |
| 分配示例 | 内部目标为主包 3.2MB，加五个普通玩法包各 2.5MB，共 15.7MB。主包包含精简引擎、首屏、品牌角色、基础音效与一局保底小游戏。首个可操作画面不依赖高清远程资源。预算待构建后复核。 |
| 启动 | 分享指定哪一局，就优先取该包。iOS、Android 微信客户端 ≥8.0.70 支持按启动 `query` 等条件预下载，仅正式版生效。开发阶段用配置插件验证命中，正式版查看 `wx.loadSubpackage` 的 `loadInfo`。旧端走按需加载，失败保留重试与可玩的首包局。 |
| 竖屏 UI | 顶部避开 `safeArea` 和右上角胶囊，缺少安全区字段时兜底。将高光、数字爆字、角色表情分层。装饰可以越界，答题数字、触控范围和免费重来按钮始终稳定可读。 |
| 纹理与音频 | 同时只保留当前模式重资源，换局后释放旧图集、音效和物理世界。移动端优先测试 ASTC 并保留兼容纹理。长背景乐可用 InnerAudio，频繁短音效用 WebAudio；Android 的 InnerAudio 文档列出最多同时 10 路。人群翻倍用分档和弦、单次低音和粒子，不给每个小人起一个音源。 |

依据为 [微信，2026-04-09，分包加载](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html) · [Cocos 3.8，小游戏分包](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/subpackage.html) · [微信，2026-08-03，条件预下载](https://developers.weixin.qq.com/minigame/dev/guide/performance/predownload-of-minigame-packages.html) · [启动优化](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-start2.html) · [窗口安全区](https://developers.weixin.qq.com/minigame/dev/api/base/system/wx.getWindowInfo.html) · [胶囊位置](https://developers.weixin.qq.com/minigame/dev/api/ui/menu/wx.getMenuButtonBoundingClientRect.html) · [纹理压缩](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-texture-compression.html) · [微信，2026-07-04，音频](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/audio.html)。

## 三、广告里的残局怎么接手

| 入口 | 能核实的能力 | 限制 |
|---|---|---|
| 好友和群聊分享 | 分享卡片携带 `query`，冷启动读 `wx.getLaunchOptionsSync()`，回到前台读 `wx.onShow`。固定关卡编号、内容版本与种子可还原同一题。 | 普通分包用参数路由，分享 `path` 专指独立分包。Android 从桌面重返可能保留上次场景值，不能每次都重新开关或计新增。 |
| 微信直玩广告 | 场景值 `1387`。基础库 ≥3.11.2 可识别蒙层、广告中、用户继续玩和异常退出状态。优先核实这一入口能否满足连贯体验。 | 状态接口不保证当前账号有投放权限、能配置任意参数或能得到完整转化链。需实测后台和真机路径。 |
| 微信独立试玩广告 | 单独试玩 AppID，单独上传、审核、发布。可共用规则和预设题目，需制作轻量离线资源包。 | 公开 QA 明确试玩环境与正式小游戏没有通信机制，试玩不支持网络素材与小游戏引擎插件。不要承诺把玩家临时操作后的状态原样传过去。 |
| 站外入口 | 服务端生成 URL Link 接口支持 `query`。 | 文档限定国内非个人主体，具体小游戏类目与来源渠道还要验证。个人主体不要把它当成既定获客通道。 |

建议统一记录 `mode / level / seed / version / creative`。所有入口只认白名单内的有效题目，旧版本或缺参时提供同玩法示范局，不从参数发道具。分享必须自愿。投放渠道无法传题号时，使用素材对应的固定开局，或给玩家一个显眼的“挑战刚才那关”入口。

来源为 [微信，查阅日，转发参数](https://developers.weixin.qq.com/minigame/dev/api/share/wx.shareAppMessage.html) · [场景获取](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/scene.html) · [场景值表](https://developers.weixin.qq.com/minigame/dev/reference/scene-list.html) · [直玩状态](https://developers.weixin.qq.com/minigame/dev/api/ad/wx.onDirectAdStatusChange.html) · [试玩管理](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/playable/manage.html) · [试玩能力](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/playable/api.html) · [试玩 QA](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/playable/QA.html) · [微信，2026-07-13，URL Link](https://developers.weixin.qq.com/minigame/dev/api-backend/url-link/api_generateurllink.html)。

## 四、广告、归因与首轮测试

- **选择式激励视频。** 常见开通路径是累计独立访客大于 500 且符合无刷粉、无严重违规等条件，另有游戏圈、同公司主体路径。全游戏统一管理广告实例和回调。先确定已加载，再显示标明奖励的观看按钮，旁边保留免费重开。播放时冻结计时和输入，完整观看后按本局唯一编号发一次奖励。取消、失败、额度耗尽都能继续免费玩。服务端验证可选，回调可能延迟或重试。[微信，2026-04-09，广告开通](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/ad/ad.html) · [奖励判定](https://developers.weixin.qq.com/minigame/dev/api/ad/RewardedVideoAd.onClose.html) · [服务端验证](https://developers.weixin.qq.com/minigame/dev/guide/security/antiadcheat.html)
- **别把分享算成视频收入。** 基础库 ≥3.7.7 时，错误码 `1004` 可默认触发分享兜底页，并触发 `onLoad` 而非 `onError`。首测建议将 `disableFallbackSharePage` 设为真。保留时按 `useFallbackSharePage` 单列，收入以流量主实际曝光和结算为准。[微信，激励视频 §1004](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/ad/rewarded-video-ad.html) · [创建参数](https://developers.weixin.qq.com/minigame/dev/api/ad/wx.createRewardedVideoAd.html)
- **分模式看人和钱。** 分开记录入口、首个可操作帧、首次操作、失败、主动重试、换玩法、广告选择、实际看完、发奖、观后续玩。按同渠道同批新增比较第二局率、次日回访和七日人均现金收入。官方部分广告 LTV 指标分母是该批活跃用户，不能直接代替新增用户口径。入口场景、创意码和平台付费归因也要分开。[微信，2026-07-10，数据分析](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/data-analysis.html) · [事件上报](https://developers.weixin.qq.com/minigame/dev/api/data-analysis/wx.reportEvent.html)
- **验收。** 启动用 `wx.reportScene` 区分首帧与真正可操作。基础库 ≥3.11.0 时可按五项模式采样帧率、卡顿和内存。建议先在中低端安卓、iPhone、窄屏及弱网分别跑冷启动、十轮模式循环、快速重开、来电和广告后恢复。把“中档机稳定 60 帧、低档机稳定 30 帧、循环后内存不持续攀升、重复回调不重复发奖”作为待验证目标。微信明确提示 iOS 17.5 以上高性能模式下 WebAudio 退后台后可能需要销毁重建。[微信，启动场景](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-start-reportScene.html) · [运行性能](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-action-runtime-reportPerformanceScene.html) · [云测试](https://developers.weixin.qq.com/minigame/dev/minigame-testtool/overview.html) · [音频中断](https://developers.weixin.qq.com/minigame/dev/api/base/app/app-event/wx.onAudioInterruptionBegin.html)

## 五、上线前先确定哪条路径

1. **首版只靠广告，按 IAA 路径准备。** 该路径材料声明当前及未来均不需要虚拟支付。若计划自售付费道具，先核对 IAP 所需出版批复、软著、授权与支付资质。勿把广告类备案当成后续付费许可。[微信，IAA 指引](https://developers.weixin.qq.com/minigame/introduction/guide/iaa.html) · [IAA 材料](https://developers.weixin.qq.com/minigame/introduction/guide/zzsh-iaa.html) · [IAP 材料](https://developers.weixin.qq.com/minigame/introduction/guide/zzsh-iap.html)
2. **有跨设备存档、账号和个人关联分析时，按联机准备。** 版本审核通用页要求小程序备案完成后才能发版。更新的 11 月专项说明另列纯单机例外，完成小游戏备案后可先发布、再补小程序备案，但须承诺当前及未来均不涉及个人信息处理。不能因为没有多人对战就推定符合。联机须完成小程序备案后再发版。小游戏备案文档列平台初审 1–2 个工作日、主管部门 10–20 个工作日，补交和驳回可能重计，不作为上线承诺。[微信，2026-04-01，版本审核](https://developers.weixin.qq.com/minigame/introduction/guide/bbsh.html) · [2026-11-16，小游戏备案 Q1、Q2](https://developers.weixin.qq.com/minigame/introduction/guide/nrjs.html)
3. **登录、隐私与适龄。** `wx.login` 给后端一次性凭证，服务端换取身份并签发会话，密钥留在服务端。按真实数据处理情况配置隐私保护指引，在涉及个人信息的功能前完成所需授权。不为首局额外索取头像、昵称或手机号。微信指引明确，不开通虚拟支付时，平台已统一协助接入中宣实名认证系统。开通虚拟支付的网络游戏企业需自行完成接入和绑定。仍应落实未成年人保护与适龄、健康游戏提示。[微信，2026-04-01，中宣部实名认证](https://developers.weixin.qq.com/minigame/introduction/guide/zxbsm.html) · [微信，登录态](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/login.html) · [用户隐私](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/privacy.html) · [适龄提示](https://developers.weixin.qq.com/minigame/introduction/guide/slts.html) · [国家新闻出版署，2021-08-30，国新出发〔2021〕14 号](https://www.gov.cn/zhengce/zhengceku/2021-09/01/content_5634661.htm)

## 六、个人能否上线、收款，何时需要公司

**平台层面可以用符合条件的个人主体做休闲类纯广告小游戏，并以本人名义接收流量主广告款。** 腾讯以小程序主体说明注册和收款规则，小游戏接入指南明确其属于小程序的游戏类目。这是跨文档核查结论，置信度中高。未验证具体账户和题材能否通过，不能承诺收入。

| 决策 | 国内个人主体 | 企业主体 |
|---|---|---|
| 注册与认证 | 18 岁以上、有中国大陆居民身份信息的微信实名用户。要靠搜一搜、分享和小程序码获客，首发预算纳入微信认证。 | 小游戏指引明确企业须先微信认证才能提交小程序备案。 |
| 认证费参考 | 约 30 元。个人流程页仅确认按次收费，金额按有赞和猫态公开资料交叉估计。 | 约 300 元，腾讯客服注册指引和有赞均列出该金额。 |
| 广告收入 | 开通流量主后补齐结算资料，选择本人银行卡收款。个人无需邮寄发票，腾讯按规则代扣代缴或代办申报相关税费，税前收益与实收分别记录。 | 按结算主体提交相应账户资料并按结算单要求开票。 |
| 付费道具 | 自然人主体不满足微信小游戏虚拟支付进件的主体要求。 | 已认证个体工商户或企业，另核实版号、软著自审自查报告、相关授权与实名接入。个体工商户与自然人个人账号分开判断。 |

认证费只作预算参考，非项目全部成本。认证按申请收费，年审另行核对，以当次微信后台订单为准。依据为 [腾讯客服，注册条件与企业认证](https://kf.qq.com/faq/170109iQBJ3Q170109JbQfiu.html) · [个人认证](https://kf.qq.com/faq/231114eyInYR23111463uqeM.html) · [认证权益](https://kf.qq.com/faq/170109quaQbu170109AJnArI.html) · [微信，2026-07-04，小游戏接入](https://developers.weixin.qq.com/minigame/introduction/guide/) · [有赞，2026-03-23，认证费用](https://help.youzan.com/displaylist/detail_5_5-1-19368) · [猫态，年审费用](https://help.b2co.cn/docs/wei-xin-xiao-cheng-xu-ren-zheng-nian-shen) · [腾讯客服，收款账户](https://kf.qq.com/touch/faq/1507222URzAN150722I3AbmE.html) · [腾讯客服，结算规则及 2026 年扣税说明](https://kf.qq.com/faq/161222jMVJfA161222YB3EZ7.html) · [微信，虚拟支付进件](https://developers.weixin.qq.com/minigame/introduction/commercialization/virtual-payment/)。

**开通门槛存在口径差异。** [腾讯客服通用小程序页](https://kf.qq.com/faq/120911VrYVrA140707qqEf6f.html)写累计独立访客 100 以上，[微信小游戏专项页](https://developers.weixin.qq.com/minigame/introduction/commercialization/ad/)写累计独立访客超过 500，并列出另两条开通路径。本项目按小游戏专项口径安排冷启动，实际以该 AppID 的流量主页面为准。不要买刷量服务。

**国内发行边界。** 微信的 IAA 材料路径不能推出“无内购就一律免版号”。[《网络出版服务管理规定》第二十七条、第五十一条，2016](https://www.cac.gov.cn/2016-02/15/c_1118048596.htm)规定网络游戏上网出版的审批要求。[微信，2026-11-16，小游戏备案](https://developers.weixin.qq.com/minigame/introduction/guide/nrjs.html)说明非虚拟支付类的前置审批、平台与主管部门审核。正式经营前应按拟发行地、游戏内容和承营主体核实出版及备案要求。这里仅为公开规则核查，不构成法律意见。

## 七、县城和乡镇先测哪两种自然入口

1. **同题邀请。** 每个结算页都可以主动发一张真实残局卡，让朋友或群友接手同一题。夸张动效留给关卡反馈，分享按钮保持静止。不给分享按钮加诱导红点、不要求转群才能续关、不奖励转发朋友圈。比较收到卡片后真正操作和完成第二局的人数。[微信，运营规范 §2.5.1、3.2.9](https://developers.weixin.qq.com/minigame/product/) · [微信，转发与海报](https://developers.weixin.qq.com/minigame/introduction/commercialization/social-contact/capacity.html)
2. **自愿扫码。** 可在获许可的社区活动或门店试用一张“同题挑战”海报。个人主体先完成认证。小程序码从服务端生成，`scene` 最多 32 个可见字符，可用短码映射活动批次、玩法和关卡。只记录活动来源与聚合转化，不把扫码位置当成玩家常住地，也不收集通讯录或精确定位。没有实体合作点时，先测好友分享和名称搜索即可。[微信，2026-12-02，小游戏码及错误码 85412](https://developers.weixin.qq.com/minigame/dev/api-backend/qr-code/api_getunlimitedqrcode.html) · [微信，2026-04-09，海报分享](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/share/share-image.html)

以上是待验证的渠道假设，置信度低。按首局完成、主动再开、次日回访和七日净收入评估，区域分组方法见[县域玩家调研](county-market.md)。

**仍待实证，置信度中低。** 拟用名称是否可注册、具体类目与五项内容能否过审、直玩投放权限、不同素材能否准确带入对应关卡、实际包体和设备性能，均须拿目标账号和构建产物验证。没有本产品实测玩家、收入或留存数据。
