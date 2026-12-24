"""Collect real WebGL plates and validate the seasonal gallery and full runner take."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
import argparse, json, math, shutil, subprocess
import numpy as np

root = Path(__file__).resolve().parent.parent
qa, output = root / 'qa', root / 'media'
parser = argparse.ArgumentParser()
parser.add_argument('reel', type=Path)
parser.add_argument('gallery', type=Path)
args = parser.parse_args()
rt, gallery = args.reel, args.gallery
cream = '#fff3ce'
gold = '#ffda47'
night = '#10192b'
tints = ['#ff9da7', '#56e2cc', '#ff9a45', '#91cdff']
names = ['桃花云港', '碧荷湾', '枫灯街', '雪月城']
stages = [1, 6, 11, 16]
keys = ['gate', 'screw', 'harvest', 'bus', 'rescue', 'tower']
copy = json.loads((root / 'assets/copy-zh.json').read_text())
font_path = subprocess.check_output(['fc-match', 'Noto Sans CJK SC:bold', '-f', '%{file}']).decode()

def font(size):
    f = ImageFont.truetype(font_path, size, index=2 if font_path.endswith('ttc') else 0)
    try:
        f.set_variation_by_name('Bold')
    except (ValueError, OSError, AttributeError):
        pass
    return f

def plate(file, w, h, crop=None):
    with Image.open(file) as image:
        rgb = image.convert('RGB')
        if crop:
            rgb = rgb.crop(crop)
        return ImageOps.fit(rgb, (w, h), method=Image.Resampling.LANCZOS)

def write(image, name):
    image.save(output / (name + '.jpg'), quality=94, optimize=True, subsampling=0)

def save_json(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')

def panels(rows, cols, w, h, path, bar=62, gap=11):
    levels = math.ceil(len(rows) / cols)
    tab = Image.new('RGB', (cols*(w+gap)+gap, levels*(h+bar+gap)+gap), night)
    draw = ImageDraw.Draw(tab)
    for i, (file, title, hue, crop) in enumerate(rows):
        x = gap + (i % cols)*(w+gap)
        y = gap + (i // cols)*(h+bar+gap)
        if bar:
            draw.rounded_rectangle((x+3, y+bar*.19, x+11, y+bar*.72), radius=4, fill=hue)
            draw.text((x+26, y+bar*.42), title, font=font(round(bar*.51)), anchor='lm', fill=hue)
        tab.paste(plate(file, w, h, crop), (x, y+bar))
    write(tab, path)

def frame(n):
    return rt / (n + '.jpg')

def audit():
    summary = {}
    for name, count in [('season',85),('simple',61),('panorama',84)]:
        data = json.loads((rt / (name+'-studio.json')).read_text())
        save_json(qa/(name+'-studio.json'), data)
        assert len(data) == count
        for key, item in data.items():
            assert item['calls'] > 0 and item['triangles'] > 0, key
            limit=(20,25000) if name=='simple' else (35,60000)
            assert item['calls']<=limit[0] and item['triangles']<=limit[1],key
            with Image.open(frame(key)) as shot:
                assert shot.size == ((1366,768) if name == 'panorama' else (720,1280))
                reduced = np.asarray(shot.convert('L').resize((90,160)))
                assert reduced.std() > 12 and reduced.mean() > 35, key
        for game in keys:
            for n in range(1,5):
                seq = [data[f'{name}-{game}-{n}-{j}']['progress'] for j in range(2 if name == 'simple' else 3)]
                assert seq[0] < .12 and seq[1] >= .47 and seq == sorted(seq), (name, game, n, seq)
                if name != 'simple': assert seq[2] >= .81
        summary[name] = {'images':count,'maxCalls':max(s['calls'] for s in data.values()),
                         'maxTriangles':max(s['triangles'] for s in data.values())}
    for prefix in ['scenes-high-*','scenes-low-*','plush-*']:
        for f in gallery.glob(prefix+'.json'):
            save_json(qa/'gallery'/f.name, json.loads(f.read_text()))
    for game in keys+['tour','endless']:
        cue = rt / f'cues-{game}.json'
        timeline = json.loads(cue.read_text())
        assert len(timeline['cues'])>0
        assert all(0 <= hit['at'] <= 1000*timeline['count']/timeline['fps'] for hit in timeline['cues'])
        save_json(qa/'recordings'/cue.name, timeline)
    # A shader branch once rendered everything beside the deck flat black.
    # Inspect both banks on every source frame in the continuous first level.
    dark, mono = [], []
    runner=json.loads((rt/'cues-gate.json').read_text())
    assert runner['count']>=25*30 and runner['count']<=47*30
    for i in range(runner['count']):
        with Image.open(frame(f'gate-{i:04d}')) as f:
            rgb = np.asarray(f.resize((144,256),Image.Resampling.BOX))
        banks = np.hstack((rgb[26:142,:18], rgb[26:142,-18:]))
        dark.append(float(np.mean(banks.max(2)<25)))
        mono.append(float(np.mean(np.ptp(banks, axis=2)<5)))
    assert max(dark)<.08 and max(mono)<.22, (max(dark),max(mono))
    summary['runner'] = dict(frames=len(mono),darkMax=max(dark),nearGrayMax=max(mono))
    save_json(qa/'visual-audit.json',summary)
    print(summary)

def assemble():
    audit()
    shutil.copyfile(gallery/'screw-high-1-3.jpg',output/'实机画面'/'守铃小熊猫.jpg')
    cues=json.loads((rt/'cues-gate.json').read_text())
    events=cues['stats']['events']
    strip=sorted([('1-red',1,'射破红门'),('1-preview',2,'提前看见兵力'),('1-impact',2,'鼠群闪白'),('1-warning',8,'双核红区'),
           ('1-counter',1,'压哨反击'),('1-core',5,'首核爆裂'),('1-ult',17,'锦鲤鱼雷雨'),('1-x10',-4,'冲破金墙')],
           key=lambda item: events[item[0]]+item[1])
    panels([(frame(f'gate-{events[key]+off:04d}'),f'{(events[key]+off)/30:.2f}s   {title}',tints[j%4],None) for j,(key,off,title) in enumerate(strip)],4,300,533,'首关关键帧',52,9)
    # UI and characters remain unretouched. Only the presentation mats, labels
    # and the matching before/after crops are added outside the actual shots.
    panels([(root/'legacy-v2.2/media/闯关大厅.jpg','2.2    旧版大厅','#94a3b8',None),
            (frame('high-home'),'3.0    潮玩大厅',gold,None),
            (frame('season-tour-lit'),'3.0    雪月城 · 放天灯',tints[3],None)],
            3,450,800,'橘猫新旧对比',67,13)
    panels([(frame(f'season-home-{stage}'),f'{stage:02d}   {name}',tints[i],None)
            for i, (stage,name) in enumerate(zip(stages,names))],4,405,720,'四季大厅',61)
    panels([(gallery/f'plush-high-{n}.jpg','',cream,None) for n in [0,1,2,6,3,5,7,8]],
            4,378,378,'橘猫试镜',0,7)
    panels([(gallery/f'plush-low-{n}.jpg','',cream,None) for n in [0,1,2,6,3,5,7,8]],
            4,332,332,'橘猫试镜·流畅档',0,7)
    panels([(frame(src),title,tints[j%4],None) for j,(src,title) in enumerate([
        ('run-at-360','连乘预演'),('run-at-584','齐射冲阵'),('run-warning','双核预警'),
        ('run-dodge','压哨反击'),('run-crack','碎核震退'),('run-wall','消耗兵力撞金墙'),
        ('run-empty','库存见底'),('action-hand','无尽三选一'),('action-next','全拿后继续冲')])],
        3,330,587,'百猫实战九连拍',55,10)
    panels([(frame('season-tour-0'),'桃花云港',tints[0],None),
            (frame('season-tour-1'),'碧荷湾',tints[1],None),
            (frame('tour-0170'),'枫灯街',tints[2],None),
            (frame('season-tour-lit'),'雪月城',tints[3],None)],4,378,672,'鱼灯巡游',59)
    panels([(frame('panorama-home-1'),'第 1 关    桃花初开',tints[0],None),
            (frame('panorama-home-5'),'第 5 关    灯火满城',gold,None),
            (frame('panorama-tour-1'),'碧荷湾    莲池浮岛',tints[1],None),
            (frame('panorama-tour-lit'),'雪月城    雪猫守灯',tints[3],None)],2,924,519,'横屏猫城',69)
    moments = json.loads((rt/'season-studio.json').read_text())
    lines = []
    for i, (game,n) in enumerate(zip(keys,[1,2,3,4,3,4])):
        for j in range(3):
            key=f'season-{game}-{n}-{j}'
            pct=math.floor(moments[key]['progress']*100)
            text=copy['modes'][game]['name'] if j==0 else f'第 {n} 关    {pct}%'
            lines.append((frame(key),text,tints[n-1],None))
    panels(lines[3:6],3,414,736,'拆猫屋变景',61)
    # Each pair of rows contains three side-by-side comparisons.
    for row in range(2):
        block=lines[row*9:(row+1)*9]
        items=[block[i+3*j] for i in (0,1,2) for j in (0,1,2)]
        panels(items,3,351,624,['局内变化·上','局内变化·下'][row],50)
    for name,source in [('春日大厅','season-home-1'),('雪月城放灯','season-tour-lit'),('碧荷湾','season-tour-1')]:
        shutil.copyfile(frame(source),output / '实机画面' / (name+'.jpg'))

if __name__ == '__main__':
    assemble()
