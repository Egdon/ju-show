# 县城、乡镇、农村和中小城市的五合一游戏分发实验

仅覆盖中国大陆三线及以下城市、县城、乡镇与农村。截至 2026 年 12 月 13 日，已核对公开平台规则与国内统计，未登录开发者后台、提交产品或购买流量。无修订日期的链接均按当日查阅。各平台具体准入、分成均以相应平台官方文件为单一权威来源。

**首轮按开发主体和获客入口做选择。** 个人可以先验证微信好友同局挑战、搜索和可用的视频号入口，核实抖音账户能否上线及变现后再做抖音实机视频。企业若具备资质，可把快手和抖音放在同一轮测试。用各自平台的小游戏承接同一套原创关卡，不把导流到微信当作抖音和快手测试的前提。

## 1. 人群规模和渠道边界

| 公开证据 | 能支持什么 | 不能推导什么 |
|---|---|---|
| [国家统计局，2026-02-28，2025 年统计公报表 1](https://www.stats.gov.cn/sj/zxfb/202602/t20260228_1962662.html) | 2025 年末乡村常住人口 45,109 万，占全国人口 32.1% | 人口口径包含非网民，不能直接换算玩家规模 |
| [CNNIC，2026-02-05，第 57 次报告](https://www.cnnic.net.cn/n4/2026/0304/c88-11549.html)及[全文，城乡网民、表 5、附录定义](https://www.cnnic.net.cn/NMediaFile/2026/0304/MAIN1772588317069TUXN3827X8.pdf) | 截至 2025 年 12 月，农村网民 3.14 亿，占全部网民 27.9%。农村互联网普及率 69.5%。全国短视频和即时通信使用率分别为网民的 95.4%、97.2% | 农村网民按过去半年主要居住地界定。两个应用使用率是全国口径，均不能换成县城、乡镇或某个应用的渗透率 |
| [QuestMobile 研究院，2026-12-11，互联网新媒体生态盘点第一部分第 6、7 节](https://www.questmobile.com.cn/research/report/2130243542051815425) | 其五个平台样本中，下沉市场用户占比上行。2026 年 10 月仅用一个平台的用户占 27.4%，存在大量跨平台使用 | 平台内某类人群占比和当地居民中使用该平台的比例是两个分母。研究不支持快手、抖音、视频号在农村小游戏转化率的排名 |
| [新华财经，2026-01-16，微信公开课报道](https://finance.sina.com.cn/jjxw/2026-01-16/doc-inhhpfkt3869150.shtml)及[DoNews，2026-05-29，开发者大会报道](https://www.donews.com/news/detail/1/6575058.html) | 两篇报道转述微信平台约 4 亿广告类小游戏月活的全平台规模 | 数据同源且没有本项目地理分组。不能乘农村人口占比或把它与其他平台用户相加 |

**为什么同时试短视频与会话卡片。** 用 CNNIC 同期全国数据估算一个保守的数量级，全部网民约 11.25 亿，短视频用户约 10.74 亿，未使用短视频的网民约 0.51 亿。即使这批人都在农村，农村网民中使用短视频者仍约有 2.6 亿以上。对即时通信同理，按全国 10.94 亿使用者估算约有 2.8 亿以上。该推算只是用集合关系对已舍入调查估计值作近似下界，不是统计置信下限，也没有测得两种入口的获客成本。这两群人重叠，不相加。

人口、互联网数据在各自口径内置信度高。国家统计局公报的上网数据直接引用 CNNIC，不能当成两次独立抽样。QuestMobile 为独立行业研究，只用作方向性补充。城市线级、县级行政区和城乡居住地之间有交集，**本项目各渠道在这些地区的实际可达率、复玩率和广告收益尚未测得**。

### 主体和可验证入口

| 渠道 | 个人身份 | 企业或其他已认证主体 | 优先验证 |
|---|---|---|---|
| 微信 | 休闲类可按个人路径评估，文化互动、角色、牌类暂不支持。不能把个人账户的站外 URL Link 当作获客路径 | 能力需按实际类目、后台和审批确认，非个人也不等于自动开通所有能力 | 好友卡片能否还原同关，记住名称后能否搜回，视频号能否挂载 |
| 抖音 | 通用入驻页列个人有创建小游戏入口。可创建、能上线、能结算分别核验 | 完成相应资质与对公验证后申请流量主，达人及直播另看权限 | 真实失败片段、推荐流、小游戏中心 |
| 快手 | 公开小游戏资质页写明仅企业，不能把个人创作者接单等同游戏发行资格 | 核实企业资质、软著、自审、备案、广告及达人权限 | 搜索、同关分享、合规达人视频与直播 |
| 快游戏联盟 | 未确认自然人单凭身份证可完成四家准入。个体工商户需逐平台确认，不能直接按企业估算 | 绑定厂商账号，按各家要求办理备案、联运合同和广告接入 | 游戏中心、设备搜索、桌面复访 |

## 2. 微信与抖音的实际路径

### 微信先验证同一局能否引来下一人

- **自然搜索和复访。** 记忆点应能被说出来、打出来。给作品固定一个易读中文名和一个醒目角色，结算页和视频重复同一名称。微信场景值中 `1005`、`1006`、`1053` 分别对应顶部搜索、小程序主入口搜索和发现页搜一搜，`1001` 属于最近使用。实际可见入口以客户端为准，不能假设搜名称必排第一。用不同场景值分开核算搜索和复访。[微信，2026-07-04，场景值](https://developers.weixin.qq.com/minigame/dev/reference/scene-list.html)、[类目](https://developers.weixin.qq.com/minigame/introduction/guide/type.html)、[2026-07-13，URL Link 限制](https://developers.weixin.qq.com/minigame/dev/api-backend/url-link/api_generateurllink.html)。
- **广告门槛。** 常见开通条件为累计独立访客大于 500，并满足无刷粉和无严重违规等条件。另有游戏圈等路径。首批小样本不要把已产生可结算广告现金当作必然结果。[微信，2026-04-01，广告开通](https://developers.weixin.qq.com/minigame/introduction/commercialization/ad/)。
- 微信好友转发卡片可携带查询参数。把模式、关卡编号、关卡版本、随机种子编码成短标识，进入时恢复**做决定前的局面**。不传个人信息、广告凭证、体力或奖励状态。入口失效时显示同类可选关。普通分享保持自愿，不用“分享才能复活”。[微信，2026，转发参数](https://developers.weixin.qq.com/minigame/dev/api/share/wx.shareAppMessage.html)、[启动参数](https://developers.weixin.qq.com/minigame/dev/api/base/app/life-cycle/wx.getLaunchOptionsSync.html)、[社交能力](https://developers.weixin.qq.com/minigame/introduction/commercialization/social-contact/capacity.html)、[运营规范](https://developers.weixin.qq.com/minigame/product/)。
- 视频号官方列出内容加热、短视频 CPS 任务和直播 CPS 三条路径，均涉及挂载小游戏组件。先核验账号的挂载权限。符合来源、注册和游戏内累计活跃超过 3 分钟等条件才涉及相应加热金。加热金用于推广，不能当作现金收入。视频号广告投放另算。[微信，2026-10-26，视频号政策](https://developers.weixin.qq.com/minigame/introduction/commercialization/guide/channels-operational.html)、[2026-10-23，广告变现政策](https://developers.weixin.qq.com/minigame/introduction/commercialization/guide/ad-monetization.html)。
- 微信“外部应用投放分析”预设巨量引擎和快手归因渠道。这能支持符合条件的付费投放分析，无法推导普通抖音视频可任意直跳微信。建议自然内容各自挂本平台的游戏，跨平台购买流量时再核验实际广告账户支持的链路。[微信，2026-04-01，外部应用分析](https://developers.weixin.qq.com/minigame/introduction/commercialization/ad/external-analysis.html)。

### 抖音用真实关卡验证“看完接手”

**先按官方流程走。** 通用入驻页列出个人身份可创建小游戏，相关广告服务专页又要求主体认证和对公验证，结算页另列个人计税方法。个人能否在特定账户顺利开通收入，需单独核验。游戏资料要准备软著或有效授权、小游戏备案和 ICP 等材料。内购还涉及版号。不要把能创建账号当成已取得变现资格。[抖音，入驻身份](https://developer.open-douyin.com/docs/resource/zh-CN/developer/join/join-into-developer-platform)、[游戏资质](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/credential-norms-for-mini-game)、[作品备案](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/game-filing-application-works)、[信息完善](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information)、[发布及广告服务](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/release)。

| 入口 | 实际做法 | 不能保证的部分 |
|---|---|---|
| [小游戏中心与视频挂载](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/introduction)、[新游冷启计划](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/gain-user/start-up) | 按公开冷启页，首次上线 30 天内可申请一次，在 7 天内获得约 5,000–10,000 次小游戏中心曝光。页面自 2023 年起执行，优先核实后台是否仍有入口 | 只指曝光，无法保证点击和注册。不要把冷启量计入收入预测 |
| [高光录屏](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/gain-user/record-share)、[内容分享](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/user-ops/gain-user/retweet) | 用同一真实关卡剪出约 15–25 秒带讲解的决策片段，保留数字、因果和结算。录屏发布与好友分享按渠道分别验证参数 | 分享 API 出现 `query` 不代表所有达人视频都能透传任意关卡 |
| [推荐流直玩获客版](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/feed/customer-access-guide) | 另行提报首帧方案，接入场景预加载、加载完成上报、点击进入和退出，调试并经小流量验证。竖屏主决策避开平台按钮与标题 | 预启动发生时用户可能根本没有看到游戏，只有真实点击进入后才计开局 |
| [直播间即看即玩](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/instant-play-introduce) | 有权限后，主播上报当前场景进度，观众可从讲解卡进入同关 | 明确是白名单能力，不应成为首发依赖 |
| [巨量星图与游戏发行人计划](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/business-guide/advertiser/pub/introduction)、[任务下单](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/business-guide/advertiser/pub/minigame) | 创作者接单制作挂载视频。公开下单页列出 CPM、CPA 任务最低总预算各 1 万元，单纯按收入分佣的 CPS 无需预充值，列示分佣比例 55%–97% | 混合计费的正文和问答对预充值条件表述不一，按实际账户和合同确认。不要把该预算门槛套到自发视频上 |

**复用前必须改的四项。**

1. 合集锚点短视频、直播及图文全程用清晰文字写出完整进入路径，例如“自己选一关 → 分两队 → 第 1 关”。模式入口和编号与游戏保持一致，不能让头像、评论或标题挡住。夸张动效留给过关瞬间，路径使用易读文字。[抖音，2024-05-15 起，合集类游戏货不对板内容指引](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-content-standard)。
2. 正式名称用 4–20 个字符，避开泛类名、英文、空格、颜文字和无意义符号堆砌，名称与相关资质一致。题字、美术和口号可以承担更多视觉冲击。[抖音，小游戏基础信息审核规范](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-info-audit)。
3. 复活页“看视频续关”和“免费重开”按钮同尺寸，观看入口使用平台规定的视频图标。不能默认勾选看广告、以激励视频锁住正常关卡、连续点击诱发误触。抖音插屏在前 30 秒禁用，两次插屏、激励视频后到插屏间隔至少 60 秒。建议首轮只试激励视频。[抖音，广告小游戏运营规范 §2.2](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/norms)、[行为规范 §2.2.3](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-rule)。
4. 视频必须对应实机。挂载内容和游戏内都避开站外二维码、微信号、联系方式及第三方跳转。拒绝以换皮画面、拼接其他游戏、纯录屏重复投稿来测试素材。[抖音，视频锚点规范](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/anchor)、[行为规范 §2.5、§3.6](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/game-rule)。

**分成**。抖音结算页列出的投广场景指微端广告与直投广告，现金比例 90%，非投广场景 60%。发票和主体影响实收，个人另列税务公式。不能把所有达人带量一律当作 90%，也不能用较高分成证明买量有利润。[抖音，2026-11-01 生效的导览](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/business-guide/revenue/sharingclause/game-settlement-guide)、[广告收入结算规则](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/business-guide/revenue/sharingclause/mini-game)。

## 3. 快手和手机厂商的实际路径

**快手。** [资质规范，2024-07-23](https://open.kuaishou.com/miniGameDocs/operation/specification/qualifications.html)写明只接受企业主体，要求软著、自审、作品备案，付费另需版号。入驻前复核新版后台。系统给新游一定曝光，自然推荐位暂不开放自助申请，可优化搜索并用好友卡片带同关参数。[运营问答，2026-09-07](https://open.kuaishou.com/miniGameDocs/gameIntroduction/askedquestions/GameOperations.html)、[关键词设置，2025-05-26](https://open.kuaishou.com/miniGameDocs/operation/gain-user/search.html)、[转发参数](https://open.kuaishou.com/miniGameDocs/gameDev/api/repost/ks.shareAppMessage.html)。磁力聚星的星视频和星直播有一口价，星任务有 CPS、CPA 和组合计费，CPA 权限需事先开通。不要把投流专项比例当成全渠道现金分成。[达人推广，2025-07-15](https://open.kuaishou.com/miniGameDocs/operation/juxing/introduction.html)、[广告规范](https://open.kuaishou.com/miniGameDocs/operation/specification/ad-auth.html)、[投流激励，2026-11-20](https://open.kuaishou.com/miniGameDocs/operation/pay/advertiser/introduce.html)。

**快游戏联盟值得先于四个独立厂商版本验证。** vivo、OPPO、小米、荣耀可共用联盟 RPK，统一 SDK 封装登录、支付与广告。提供从微信小游戏工程转换的工具。vivo 文档列出的入口有小游戏中心、负一屏、全局搜索和桌面。先验收首关加载、触控、音频、切换前后台与各家的激励视频。工具支持程度需要用真实工程和真机确认。[联盟，概述](https://gamedoc.quickapp.cn/)、[统一 SDK](https://gamedoc.quickapp.cn/doc/game/%E5%BF%AB%E6%B8%B8%E6%88%8F/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97/%E5%BF%85%E5%A4%87%E8%83%BD%E5%8A%9B/%E7%BB%9F%E4%B8%80SDK.html)、[微信工程转换](https://gamedoc.quickapp.cn/doc/game/%E5%BF%AB%E6%B8%B8%E6%88%8F/%E5%B7%A5%E5%85%B7/%E7%AC%AC%E4%B8%89%E6%96%B9%E5%B7%A5%E5%85%B7/%E5%BE%AE%E5%B0%8F%E8%BD%AC%E5%8C%96.html)、[vivo，小游戏入口](https://minigame.vivo.com.cn/documents/)及[联盟接入](https://minigame.vivo.com.cn/documents/#/lesson/base/alliance)。

联盟概述强调统一上传、统一备案。操作细则进一步要求先绑定四家账号，预审后交厂商审核，签约与广告接入仍须转往各家平台。联网游戏按规则办理备案，已在其他平台备案但尚未接入全部厂商时，可能需要“新增接入”。新建联盟包名以 `.minigame` 结尾，不能和小米单独上架的 `.mini` 指引混用。依具体提审通道为准。[联盟，快游戏发布 §1–2](https://gamedoc.quickapp.cn/doc/game/%E5%BF%AB%E6%B8%B8%E6%88%8F/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97/%E5%BF%85%E5%A4%87%E8%83%BD%E5%8A%9B/%E5%BF%AB%E6%B8%B8%E6%88%8F%E5%8F%91%E5%B8%83.html)、[备案 §2](https://gamedoc.quickapp.cn/doc/game/%E5%BF%AB%E6%B8%B8%E6%88%8F/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97/%E5%BF%85%E5%A4%87%E8%83%BD%E5%8A%9B/%E5%BF%AB%E6%B8%B8%E6%88%8F%E5%A4%87%E6%A1%88.html)及[包体导出](https://gamedoc.quickapp.cn/doc/game/%E5%BF%AB%E6%B8%B8%E6%88%8F/%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97/%E6%B8%B8%E6%88%8F%E5%BC%95%E6%93%8E/%E5%BC%95%E6%93%8E%E6%8E%A5%E5%85%A5.html)。

**小米单独上架。** 小米公开列出小游戏应用、商店、游戏中心、浏览器、全局搜索等入口。先交可运行演示，再走联运与正式 RPK 提审，在其他厂商备案也须按小米规则办理。最重要的限制是 2026-11-25 审核规范第 10.10 项明确将“盒子类游戏”列为暂不收录。统一进度和角色的五玩法能否通过尚不明确，需先用真实玩法录屏确认分类。未核实其他厂商对该类型的审核边界，不将小米规则外推。华为单列 [H5 和 Runtime 两种接入路线](https://developer.huawei.com/consumer/cn/quickGame/)，不在上述四家联盟包的确认范围内。[小米，分发入口](https://dev.mi.com/xiaomihyperos/quickgame-distribute)、[联运流程](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1454)、[审核规范](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1917)、[备案问答](https://dev.mi.com/xiaomihyperos/documentation/detail?pId=1451)。

## 4. 小预算验证，先测四种生活场景，再测流量

以下是建议实验值，尚未执行。时钟从每个版本具备对应测试或上线资格时开始。只在符合审核与年龄要求的环境中测试，封闭访谈招募自愿参加的成年人。

| 阶段 | 执行动作 | 看什么结果 |
|---|---|---|
| 首轮可用性，2 天 | 在两个不同地区通过熟悉当地的自愿协作者招募。每地覆盖中小城市城区、县城建成区、非县城镇区、村庄四种生活场景，每类 3 人，共 24 人。每人固定 20 元访谈补贴，总计 480 元，不与广告、分享、输赢绑定 | 先静音看 3 秒，说出目标和第一步。再正常试玩，观察首次有效操作、误触和能否主动再来。几分钟后只给搜索框，看能否凭记忆找回游戏。每组 3 人只能发现问题，不作地区输赢判断 |
| 首批实机内容，7 天 | 选两段最容易看懂的真实关卡。每段各做两种 15–25 秒片段，共四个脚本。微信视频号、具备资格的抖音和快手各按平台重新剪辑，交替发布时间和顺序。好友卡片独立统计。首轮外部广告费 0 元，人工和制作成本另记 | 观察首个有效动作、进入承诺关卡的比例、第二局、跨模式和次日复访。无权限的入口记作未测，不能记零转化 |
| 验证复活，另跟踪 7 天 | 确有进度损失且广告资格通过后，保留免费重开，小流量测试额外提供一次自愿续关。正式比较使用平台允许的实验工具和一致审核版本。没有资格则只测免费回退的使用情况 | 同一渠道比较全部新增玩家七日人均可结算现金、广告退出、复玩与留存。扣达人分佣、获客支出和服务成本，避免重复扣减。加热金和广告金单列 |

**首测两种玩法，每种两条实机短片。** 片中使用与公开版本完全相同的操作、判定和入口。以下口播与切点是本作假设。

| 关卡 | 先猜一步 | 失败后接手 | 画面记忆点 |
|---|---|---|---|
| 分身大巡游 | “12 只猫，两边都得坐满，左边派几只？”保留左右看台人数要求，让观众看到拖动结果 | 左边派 5 只，右边还差 1 只。回到分队前，改成左 4 右 8 | 左边 ×3 正好 12，右边 +8 正好 16，28 只猫拼出皇冠 |
| 一拔登天 | “同一池水，拔哪根能把它送上去？”先给水轮、排水沟和空井一个完整镜头 | 水流进排水沟，猫留在井底。重试后让水先转起水轮 | 开锁、涨水、橘猫连座升起。静音也能看见这三个因果步骤 |

**本地化怎么测。** 先做普通话配简体字幕。若同一关在两个地区都能被理解，再邀请熟悉当地表达的成年人自愿试读一句，保留字幕和同一操作时序。一次只改一个变量，不把地区当作对年龄、收入、设备、听力、文化程度或审美的猜测。

**判读时分清两组数据。**

1. 定向招募的 24 人用于发现理解和体验问题。只记活动场次与匿名合计，不采集精确位置、手机号码、联系人、设备标识或居住地址。城乡比较按测试场景记录，不能推断个人身份。受邀访谈不计入自然新增。
2. 线上按平台、素材、模式、日期看聚合报表。同平台有曝光数时，计算每千次曝光带来的可归因主动第二局人数。只提供播放量时另列每千次播放。好友分享没有可靠曝光分母时，计算从卡片真实开局者中主动再开一局的比例。避免把预加载、自动续关、广告复活计作新的一局。
3. 若平台没有可用的合规地域汇总，线上只报告渠道表现，不能声称流量来自县城或村庄。当地合作账号的受众也可能跨区。先看是否有可重复的主动游玩，再决定扩大内容合作。小样本和算法自然分发均不能证明平台因果优势。
