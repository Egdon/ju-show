# 闪开！朕来通关

橘猫主角的休闲小游戏合集。TypeScript + Three.js，一套源码构建网页、微信小游戏和抖音小游戏三个版本。

**[在线试玩](https://egdon.github.io/ju-show/)**，手机和电脑浏览器都能打开。

[![大厅和百猫狂飙第一关](sprint/media/v3.1/网页版预览.jpg)](https://egdon.github.io/ju-show/)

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
| `sprint/src/world/` | 3D 渲染、角色和素材加载。`hero.ts` 是新橘猫，`cat.ts` 是旧橘猫 |
| `sprint/assets/` | 游戏实际使用的模型、贴图、音乐、音效和文案 |
| `sprint/tools/` | 构建、验收和素材制作脚本。`hero_*.py` 用来生成新橘猫 |
| `sprint/tests/` | 单元测试 |
| `sprint/qa/` | 验收记录 |
| `research/redesign/real-assets/` | 美术和音频的原始素材 |
| `research/redesign/audio-lab/` | 音频原始采样、来源清单和处理脚本 |
| `concept/` | 早期美术和音乐设计稿，含橘猫源文件 `design/mascot.blend` |
| `research/` | 调研文档。`research/redesign/00` 到 `10` 是玩法、美术、音频和变现方案。文中引用的参考视频、情绪板和行业报告 PDF 不在仓库里，需要时找仓库所有者要 |

玩法说明和全部验收命令见 [sprint/README.md](sprint/README.md)。那份文档写于 3.0 M1，还没有写入新橘猫；里面指向录像、试玩包和旧版目录的链接在仓库里打不开，因为这些文件没有上传。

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

百猫狂飙高画质抽样最高 57,103 面，内存增长约 9.5%，都快到上限了。加模型前先腾出空间。

改动画面后，在 `sprint/` 里另外运行：

```sh
npm run verify:budget
npm run test:retained
```

## 后续要求

按下面的顺序做。每一项都已建成 [Issue](https://github.com/Egdon/ju-show/issues)，开工前把它指派给自己。

### 1. 新橘猫收尾

- 受击时歪得太厉害，像要摔倒，要收小。改 `sprint/tools/hero_anim.py` 的 `hit()` 后重新生成模型，或在 `sprint/src/world/hero.ts` 调低受击动作的权重。
- 胜利时眉毛偏凶，要改得开心。改 `sprint/tools/hero_model.py` 的 `shades_jackpot` 后重新生成模型。
- 签到皮肤在百猫狂飙里不生效，要接上。`sprint/src/world/hero.ts` 目前没有读取 `k.skin`。

### 2. 四种花色的小猫

- 替换百猫狂飙里的旧小猫，同时重做那排像金球的头盔。
- 身材比例和新橘猫保持一致。
- 模型素材用 `meow-town-cats.glb`，必须在 `sprint/tools/credits.mjs` 里加上署名。
- 高画质总面数不能超过 60,000，现在最高已有 57,103，新小猫的单只面数基本不能比旧的多。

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

只有改橘猫模型或动作时才需要。准备 Blender 4.5.18，先在 `sprint/` 里跑过 `npm ci`，再回到仓库根目录运行：

```sh
blender -b --factory-startup --python sprint/tools/hero_bake.py
```

## 素材授权

加入任何外部素材时，都要记录作者、授权和来源链接。

- 3D 猫素材：[SOURCES.md](research/redesign/real-assets/3d-models/cats-v31/SOURCES.md)。其中 `meow-town-cats.glb` 是 CC BY 4.0，用进游戏必须署名。
- 音频：[real_assets_audit.json](research/redesign/audio-lab/real_assets_audit.json)。
- 游戏内的署名文本由 `sprint/tools/credits.mjs` 生成。
