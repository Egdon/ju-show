import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const home = fileURLToPath(new URL('../', import.meta.url))
export async function credits() {
  const audit = JSON.parse(
    await readFile(home + '../research/redesign/audio-lab/real_assets_audit.json', 'utf8'),
  )
  const tracks = audit.bgm.map((b) => b.composer + ' — ' + b.title + ' (' + b.license + ') ' + b.url)
  const sources = new Map(
    audit.sfx.flatMap((x) => x.sources).map((x) => [x.url, x.pack + ' (' + x.license + ') ' + x.url]),
  )
  const notice = [
    '闪开！朕来通关 · 美术与声音来源',
    '橘猫取自项目原作 concept/design/mascot.blend。游戏版重塑耳朵、脸颊绒毛和眉弓，补齐双侧肉垫。',
    '鱼灯巡游、四季花饰、云港楼阁、玉石宫桥和灯光动画为本项目制作。',
    '百猫狂飙小猫的头部改编自 Bunnyyyy（bunnytdlamk）的 Cats - Rigged and Posed（meow-town-cats.glb），重塑脸颊和耳尖并减面。四色花纹、身体和头盔由本项目制作。',
    'https://sketchfab.com/3d-models/cats-rigged-and-posed-f38f91b5fa7b43968b8c45d5160b0268 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/',
    'Kenney Vleugels · https://kenney.nl/assets · CC0 1.0',
    'Quaternius / Tomás Laulhé · https://quaternius.com/ · CC0 1.0',
    '授权材料随项目研究档案保存。角色和场景经顶点烘焙、简化和重着色。',
    '闯关主角的动作改编自 CatPilot motion by Tomcat94 (CC0, https://opengameart.org/content/cat-pilot-rigged-animated)。',
    '拆猫屋守铃小熊猫由项目重新建模，动作沿用项目素材 char_redpanda_biped.glb 的骨架和动画。',
    '材质球由项目自制的虚拟摄影棚渲染。木纹、拉丝金属、路面、瓦片、细纹法线和接触阴影均由项目程序生成。',
    '本版调整了螺丝音效的高频、心跳谐波和连击音高，修复了动作配乐的循环接缝。',
    'Imperial Oblique Core UI 源自 Smiley Sans，已重新命名并裁剪，SIL OFL 1.1。',
    ...tracks,
    ...sources.values(),
    '引擎及解码器 · three.js / meshoptimizer',
  ].join('\n')
  const pieces = await Promise.all(
    ['node_modules/three/LICENSE', 'node_modules/meshoptimizer/LICENSE.md', 'assets/fonts/OFL.txt'].map((p) =>
      readFile(home + p, 'utf8'),
    ),
  )
  return notice + '\n' + pieces.join('\n')
}
