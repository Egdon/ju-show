# 闪开！朕来通关 · Dario 版

这个分支把主角和百猫狂飙的跟随队员换成了站立行走的 Dario，保留其他玩法中的小猫乘客和帮手。TypeScript + Three.js，一套源码构建网页、微信小游戏和抖音小游戏三个版本。

按下方步骤在本地试玩 Dario 版。[线上试玩](https://egdon.github.io/ju-show/)跟随 `main` 分支。

![Dario 站立、带队行走和迎战首领](sprint/media/dario.jpg)

当前是离线体验版：广告是模拟的，没有接真实账号、排行榜和广告位，也没有在微信、抖音真机上测过。

## 跑起来

需要 Node.js 20 或更高版本。

```sh
cd sprint
npm ci
npm run build:fast
npm run preview
```

然后打开 <http://127.0.0.1:8188/>。微信和抖音的包在 `sprint/dist/wxgame/`、`sprint/dist/bytedancegame/`，用各自的开发者工具导入。

跑测试还需要 Python 3.12：

```sh
pip install -r requirements.txt
npm test
```

`npm run build` 会先从原始素材重新制作贴图、音频和字体，再构建，需要另外安装 `ffmpeg` 和 `optipng`。只改代码时用 `build:fast` 就够了。

## 网页试玩版

代码合并到 `main` 后，GitHub 会自动构建并更新网页版。配置在 `.github/workflows/web.yml`。提交 PR 时会自动跑测试，但不会更新网页。

## 目录

| 位置 | 内容 |
|---|---|
| `sprint/src/` | 游戏源码。`game.ts` 管流程，`host.ts` 管平台适配，`sound.ts` 管声音 |
| `sprint/src/modes/` | 六个玩法：`gate` 百猫狂飙、`screw` 3D 拆猫屋、`harvest` 猫王大丰收、`bus` 疯狂大堵车、`rescue` 密室救猫、`tower` 战力吞噬塔 |
| `sprint/src/world/` | 3D 渲染、角色和素材加载。`dario.ts` 控制主角和队员，`hero.ts` 和 `cat.ts` 保留原版橘猫实现 |
| `sprint/assets/` | 游戏实际使用的模型、贴图、音乐、音效和文案 |
| `sprint/tools/` | 构建、验收和素材制作脚本。`hero_*.py` 用来生成新橘猫 |
| `sprint/tests/` | 单元测试 |
| `sprint/qa/` | 验收记录 |
| `research/redesign/real-assets/` | 美术和音频的原始素材 |
| `research/redesign/audio-lab/` | 音频原始采样、来源清单和处理脚本 |
| `concept/` | 早期美术和音乐设计稿，含橘猫源文件 `design/mascot.blend` |
| `research/` | 调研文档。`research/redesign/00` 到 `10` 是玩法、美术、音频和变现方案。文中引用的参考视频、情绪板和行业报告 PDF 不在仓库里，需要时找仓库所有者要 |

玩法说明和验收命令见 [sprint/README.md](sprint/README.md)。其中 3.0 M1 的录像、试玩包和旧版目录是历史资料，未随仓库上传。

## 协作流程

1. 开工前在 [Issues](https://github.com/Egdon/ju-show/issues) 里找到对应任务，指派给自己。没有就新建一条，写清要改什么、动哪些文件。
2. 从最新的 `main` 开分支，例如 `feat/kitten-colors`、`fix/hero-hit`。
3. 改完在 `sprint/` 里跑检查：

   ```sh
   npm run check
   npm test
   npm run build:fast
   npm run test:packages
   ```

   请逐条运行。构建和测试同时跑时，测试进程出现过一次异常退出。
4. 提交 PR，写清改了什么。画面有变化时附上前后截图或录屏。
5. 另一个人看过再合并。`main` 已加保护，必须走 PR，并且测试通过才能合并。

### 避免冲突

- `.glb`、`.blend`、图片和音频无法合并。同一个文件同一时间只能一个人改，先在 Issue 里说明。
- `sprint/src/modes/gate/stage.ts`、`sprint/src/game.ts`、`sprint/src/view.ts` 又长又常改，动之前先打招呼。

## 硬性限制

| 项目 | 上限 |
|---|---|
| 主包 | 3,800,000 字节（平台上限 4 MB） |
| 低画质 | 25,000 面，20 次绘制 |
| 中画质 | 40,000 面，28 次绘制 |
| 高画质 | 60,000 面，35 次绘制 |
| 反复进出关卡后的内存增长 | 10% |

早期版本的百猫狂飙高画质曾抽样到 57,103 面，内存增长约 9.5%。当前整场开销需要在新模型与玩法一起挂载后测量，不能用单只角色的面数代替。

改动画面后，在 `sprint/` 里另外运行：

```sh
npm run verify:budget
npm run test:retained
```

## Dario 模型和动作

躯干、肩袖和腿在 `sprint/tools/dario-suit.ts` 中生成一张连续曲面，头部、卷发、眼镜、手套和鞋子由 `sprint/tools/dario-mesh.ts` 创建。调整头身比例、站距或手臂关节位置时，修改建模和动画共用的 `sprint/src/world/dario-form.ts`。修改造型后在 `sprint/` 内执行以下两条命令。

```sh
node --import tsx tools/scene-bake.ts --dario
npm run build:fast
```

三档主角和两档队员网格打包在 `assets/actors/dario.bin`。动作由 `src/world/dario.ts` 实时计算，二维兼容画面使用 `src/paint.ts` 的 `drawDario`。只改动作时无需重新生成网格。

以下任务和 Blender 流程适用于原版橘猫。

## 后续要求

按下面的顺序做。每一项都已建成 [Issue](https://github.com/Egdon/ju-show/issues)，开工前把它指派给自己。

### 1. 新橘猫收尾（已实现）

百猫狂飙主角已重新建模并烘焙 60 Hz 动作。眼白、瞳孔、虹膜和眼线共用曲面；受击收小侧倾，庆祝时抬眉，抬臂时按脸颊曲面修正前臂和爪子的位置。签到皮肤分别控制墨镜、玉牌、披风和皇冠。WebGL 1 设备继续使用大厅猫。

### 2. 四种花色的小猫

- 替换百猫狂飙里的旧小猫，同时重做那排像金球的头盔。
- 身材比例和新橘猫保持一致。
- 模型素材用 `meow-town-cats.glb`，必须在 `sprint/tools/credits.mjs` 里加上署名。
- 高画质整场上限为 60,000 面；新小猫的预算要按整队满编计算。

### 3. Boss

- 重做百猫狂飙的 Boss，画风和精细度跟上新橘猫。代码在 `sprint/src/modes/gate/lion.ts`。

### 4. 验收和发布试玩版

- 重跑全量验收，更新验收记录和 `sprint/README.md`。
- 更新三端体验包。

这一步要用到没有上传的旧版文件和录像，由仓库所有者在本机完成。

### 随时可以做

- **微信、抖音真机测试：** 还没有做过。重点看帧率、发热、内存，以及新橘猫能不能显示。它需要 WebGL2，不支持的设备会显示旧橘猫。
- **路面闪白：** 录像里出现过随机闪白，换成软件渲染后消失。试玩时如果看到，记下设备和时间点。

### 还没有定

- 大厅和其他玩法要不要也换成新橘猫。
- 猫王大丰收、疯狂大堵车、密室救猫、战力吞噬塔的模型和机制精修。3.0 M1 验收时留到了下一阶段。
- 真实广告位、账号、排行榜和平台提审。

### 美术要求

- 橘猫必须圆润：大头、短身、肚子和爪子肉乎乎，平时表情开心。瘦高版试过，已经否决。
- 腿短看不清跑姿时，用颠动、尾巴和披风来表现，不要拉长身体。

## 重新生成橘猫

只在修改模型、动作或贴图时执行。先在 `sprint/` 安装当前系统的 Node 依赖（`npm ci`），再回仓库根目录。主角使用 Blender 4.5 或 5.1，Blender 自带的 Python 需要 Pillow；Windows 本轮使用 Blender 5.1.2。以下是 PowerShell 示例，依赖放在项目的 `outputs/` 内。

```powershell
$blender = 'E:\Programs\blender\blender.exe'
uv pip install --target .\outputs\blender-python --python 'E:\Programs\blender\5.1\python\bin\python.exe' pillow==12.3.0
$env:PYTHONPATH = (Resolve-Path .\outputs\blender-python).Path
& $blender -b --factory-startup --python-use-system-env --python-exit-code 1 --python sprint/tools/hero_bake.py -- --blend outputs/hero_emperor_cat.blend
& $blender -b --factory-startup --python-exit-code 1 --python sprint/tools/mascot_bake.py
npm --prefix sprint run build:fast
```

- **百猫狂飙**：`hero_bake.py` 读取原画模型和 CatPilot 动作，输出三档网格、墨镜和独立 4:4:4 贴图。`--blend` 可选，生成内嵌无损贴图的可编辑场景，默认显示高模和待机动作。空格播放，F12 用内置棚灯和相机出图。在 NLA 编辑器里单独启用相应动作轨道；在大纲视图里切换网格或显示墨镜。原始 GLB 和图集在 `research/redesign/real-assets/3d-models/cats-v31/`。
- **只重新压缩**：`python sprint/tools/hero_repack.py` 直接打包原生 60 Hz 母版。需要把旧 30 Hz 动作插值到 60 Hz 时才用到 NumPy 和 SciPy。两条路径都调用 `hero_pack.py` 和项目内的 gltfpack。
- **大厅和其他玩法**：`mascot_bake.py` 从 `concept/design/mascot.blend` 生成 `sprint/assets/models/mochi.meo2` 和 `sprint/assets/mascot-v2.json`。披风和接缝权重已离线生成。原版 `mochi.bin` / `mascot.json` 留作 MEOW 格式的兼容素材，三端只打包 MEO2，客户端资源名仍为 `mochi`，小游戏内路径仍为 `assets/models/mochi.bin`。

## 素材授权

加入任何外部素材时，都要记录作者、授权和来源链接。

- 3D 猫素材：[SOURCES.md](research/redesign/real-assets/3d-models/cats-v31/SOURCES.md)。其中 `meow-town-cats.glb` 是 CC BY 4.0，用进游戏必须署名。
- 音频：[real_assets_audit.json](research/redesign/audio-lab/real_assets_audit.json)。
- 游戏内的署名文本由 `sprint/tools/credits.mjs` 生成。
