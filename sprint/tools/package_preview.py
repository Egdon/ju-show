"""Build and independently read back the 3.0 M1 offline preview. No publishing."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import zipfile
import screening

if not __debug__:
    raise RuntimeError('Python assertions must be enabled for the preview audit')
home = Path(__file__).resolve().parent.parent
dist, media = home / 'dist', home / 'media'
release = home.parent / 'outputs' / '闪开朕来通关-3.0M1潮玩体验包.zip'
release.parent.mkdir(exist_ok=True)
verified = json.loads((home / 'qa/verification.json').read_text())
budget = json.loads((dist / 'budget.json').read_text())
manifest = json.loads((home / 'qa/media-audit.json').read_text())
browser = '闪开朕来通关.html'
info = home / 'qa/release.json'
intro = """《闪开！朕来通关》3.0 M1　现代潮玩升级版（百猫狂飙 × 3D 拆猫屋）　内部试玩

请先全部解压。双击「闪开朕来通关.html」，使用支持 WebGL 的浏览器。脚本、模型、PBR 贴图、声音和字体都已内嵌。第一次点击后才会有声音。电脑上可按回车闯主线、数字 1～6 进单挑、空格或 Esc 暂停和返回。

3.0 M1 升级亮点
1. 现代潮玩视觉与可切换主题：全新清爽高对比瓷白/冰蓝 UI、3D 标题 Logo、盲盒展示转台，设置中可一键在「现代潮玩」与「四季鱼灯」主题间切换。
2. 轻量高精细 3D 管线：接入真实木纹、金属、瓷砖、湿润沥青 PBR 贴图与法线、实例化接触阴影、全新柔光工作室 MatCap 与翻新橘猫（流畅缎面披风、3D 立体墨镜、水汪汪大眼）。
3. 旗舰玩法 1 · 百猫狂飙：队长全程正向冲锋，鱼丸→冰棱→加特林→电浆炮四阶弹道分明，零冷场直面双核机甲狮首领，末端实心三维金砖墙（12/24/36/75）可真实撞碎飞散。
4. 旗舰玩法 2 · 3D 拆猫屋：磨砂透明亚克力+木框瓦顶盲盒小屋，旋转盲盒底座找螺丝，螺旋旋出+重力翻落掉板+亮面糖果色收纳盒，可透视内里小熊猫守铃人。

主线首关与无尽
点击大厅金色「开始第1关」进入主线；点「自由单挑」可畅玩 6 大玩法，其中「百猫狂飙」支持无尽多波与免费三选一突破卡，也可随时「收手结算」。点大厅左上「四季巡游」可赏四季并放天灯。

存档和广告
存档及家乡贡献都只保存在本机。体验版显示可取消的模拟视频，完成后只发本局游戏内奖励。可直接免费重来、正常过关、免费选卡和收取基础离线收益。本包没有接入真实广告位、线上排行榜或开发者账号。

查看录像
进入「实机」并打开「回放台.html」。内含连续首关、六玩法集锦、四季巡游和八张高清实机拼图，点动作名可跳转定格。视频来自浏览器实际游戏场景，由固定步长驱动，不能推算手机帧率。

小游戏导入
微信开发者工具选 wxgame，抖音开发者工具选 bytedancegame。保留各自五个分包及相对路径。此包未提审，未实测真机、真实广告回调和收入。

来源和许可见 LICENSES.txt，包体见 budget.json。SHA256SUMS.txt 包含除自身以外所有文件的校验值。
"""

def digest(data):
    return sha256(data).hexdigest()

def folder_hash(folder):
    names = sorted(p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file())
    return digest(''.join(f'{name} {digest((folder/name).read_bytes())}\n' for name in names).encode())

def checked_web():
    page = (dist / 'index.html').read_bytes()
    assert verified['failures'] == 0 and verified['version'] == '3.0.0'
    assert verified['sourceTests'] > 0 and verified['packageTests'] > 0
    assert digest(page) == verified['h5'] and len(page) == budget['web']
    assert digest((dist / 'budget.json').read_bytes()) == verified['budget']
    assert folder_hash(home / 'src') == verified['source']
    for entry in verified['checks']:
        assert entry['exit'] == 0
        assert digest((home / entry['log']).read_bytes()) == entry['sha256'], entry['cmd']
    for name, value in verified['evidence'].items():
        assert digest((home / 'qa' / (name+'.json')).read_bytes()) == value, name
    for key, name in [('sample','scene-benchmark'), ('expanded','scene-full')]:
        if key == 'expanded' and key not in verified:
            continue
        assert digest((home / 'qa' / (name+'.json')).read_bytes()) == verified[key]['sha256'], name
    return page

def sync_page(page):
    public = home.parent/browser
    if public.is_symlink():
        raise ValueError('Refusing to replace a symbolic link')
    if public.exists() and public.read_bytes() != page:
        known = {
            digest((home/'legacy-v2.2'/browser).read_bytes()),
            digest((home/'legacy-v2.1'/browser).read_bytes()),
        }
        if info.is_file():
            known.add(json.loads(info.read_text())['standalone'])
        if digest(public.read_bytes()) not in known:
            raise ValueError('Existing custom browser page must be preserved')
    with tempfile.TemporaryDirectory(dir=home.parent) as directory:
        target = Path(directory)/browser
        target.write_bytes(page)
        target.replace(public)

def expected(page):
    files = {
        '先读我.txt': intro.encode('utf-8-sig'),
        browser: page,
        'LICENSES.txt': (dist/'LICENSES.txt').read_bytes(),
        'budget.json': (dist/'budget.json').read_bytes(),
    }
    for name, platform in [('wxgame','wx'),('bytedancegame','tt')]:
        directory = dist / name
        assert folder_hash(directory) == verified['packages'][name]
        size = 0
        for p in sorted(directory.rglob('*')):
            assert not p.is_symlink() and not any(x.startswith('.') for x in p.relative_to(directory).parts)
            if p.is_dir():
                continue
            assert p.suffix in {'.js','.json','.mp3','.png','.jpg','.ttf','.lod','.glb','.bin'}
            data = p.read_bytes()
            if p.suffix in {'.js','.json'}:
                assert all(key not in data for key in (b'LOCAL_ONLY_', b'/home/', b'createBannerAd', b'adunit-'))
            files[p.relative_to(dist).as_posix()] = data
            size += len(data)
        assert 'appid' not in json.loads(files[name+'/project.config.json'])
        assert size == budget[platform]['total'] <= 12_000_000
        assert budget[platform]['main']['bytes'] <= 3_800_000
        assert digest(files[name+'/assets/models/mochi.bin']) == verified['model']
        assert len(list((directory/'subpackages').glob('*/game.js'))) == 5
    for base,_,_,key in screening.films:
        if key not in screening.preview:
            continue
        name = base+'.mp4'
        data = (media/'回放'/name).read_bytes()
        assert digest(data) == manifest[name]['sha256']
        files['实机/'+name] = data
    for item in screening.gallery:
        name = item+'.jpg'
        files['实机/'+name] = data = (media/name).read_bytes()
        assert digest(data) == verified['stills'][name]
    files['实机/回放台.html'] = screening.player(compact=True)
    files['SHA256SUMS.txt'] = ''.join(digest(data)+'  '+name+'\n'
        for name,data in sorted(files.items())).encode('utf-8')
    return files

def check(path, files):
    with zipfile.ZipFile(path) as z:
        assert z.testzip() is None
        assert sorted(z.namelist()) == sorted(files)
        for name,data in files.items():
            assert not Path(name).is_absolute() and '..' not in Path(name).parts
            assert z.read(name) == data, name
        assert len(files) == 1 + len(z.read('SHA256SUMS.txt').splitlines())
        for line in z.read('SHA256SUMS.txt').decode().splitlines():
            value, name = line.split('  ',1)
            assert digest(z.read(name)) == value
    return dict(name=release.name,version=verified['version'],bytes=path.stat().st_size,
                sha256=digest(path.read_bytes()),files=len(files),
                standalone=verified['h5'],web_bytes=len(files[browser]),
                mainTests=verified['sourceTests'],packageTests=verified['packageTests'],
                wx=budget['wx']['total'],tt=budget['tt']['total'],
                wxMain=budget['wx']['main']['bytes'],ttMain=budget['tt']['main']['bytes'],
                clips=len(screening.preview),stills=len(screening.gallery))

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check',action='store_true')
    mode.add_argument('--sync-web',action='store_true')
    args = parser.parse_args()
    page = checked_web()
    files = expected(page)
    if args.sync_web:
        sync_page(page)
    assert page == (home.parent/browser).read_bytes(), 'Run --sync-web to update the previous verified page'
    if args.check:
        result = check(release,files)
        assert result == json.loads(info.read_text())
    else:
        with tempfile.TemporaryDirectory(dir=release.parent) as w:
            tmp = Path(w)/release.name
            with zipfile.ZipFile(tmp,'w') as z:
                for name,data in files.items():
                    entry = zipfile.ZipInfo(name,(2026,12,16,0,0,0))
                    entry.external_attr = 0o100644<<16
                    entry.compress_type = zipfile.ZIP_DEFLATED
                    z.writestr(entry,data,compresslevel=7)
            result = check(tmp,files)
            if release.exists() and digest(release.read_bytes()) != result['sha256']:
                prior = json.loads(info.read_text())
                if prior.get('name') != release.name or digest(release.read_bytes()) != prior.get('sha256'):
                    raise ValueError('Existing custom archive must be preserved')
            tmp.replace(release)
        info.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps(result,ensure_ascii=False))
