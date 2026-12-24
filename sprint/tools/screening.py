"""Generate a player that works on file:// and in an extracted preview ZIP."""
from base64 import b64encode
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import av

root = Path(__file__).resolve().parents[1]
media = root / 'media'
qa = root / 'qa'
gallery = ('四季大厅', '橘猫试镜', '首关关键帧', '百猫实战九连拍', '奖励与续波',
           '大厅与结算', '六玩法竖屏', '流畅档')
films = [
    ('百猫狂飙-完整首关', '首关一镜到底', 110, 'gate'),
    ('百猫狂飙-无尽演示', '无尽连战', 800, 'endless'),
    ('六玩法-15秒', '六玩法集锦', 204, 'mix'),
    ('鱼灯猫城-四季巡游', '四季巡游', 246, 'tour'),
    ('百猫狂飙-15秒', '百猫狂飙', 166, 'gate15'),
    ('3D拆猫屋-15秒', '3D 拆猫屋', 138, 'screw'),
    ('猫王大丰收-15秒', '猫王大丰收', 255, 'harvest'),
    ('疯狂大堵车-15秒', '疯狂大堵车', 124, 'bus'),
    ('密室救猫-15秒', '密室救猫', 218, 'rescue'),
    ('战力吞噬塔-15秒', '战力吞噬塔', 246, 'tower'),
]
# The short ZIP includes the continuous intro, six-mode edit and four seasons.
preview = ('gate', 'mix', 'tour')

def read(name):
    return json.loads((qa / (name + '.json')).read_text())

def chapters(key, cuts):
    if key == 'gate':
        e = read('recordings/cues-gate')['stats']['events']
        return sorted([(e[k] + delta, label) for k, delta, label in [
            ('1-red', 1, '射穿红门'), ('1-preview', 2, '门前预演'), ('1-formation', 2, '满编晋阶'),
            ('1-impact', 1, '鼠群受击'), ('1-warning', 8, '双核预警'), ('1-dodge', 2, '极限闪避'),
            ('1-counter', 1, '反击光束'), ('1-core', 5, '首核爆裂'), ('1-ult', 17, '锦鲤空袭'),
            ('1-both-cores', 3, '双核击破'), ('1-enraged', 1, '狂暴变招'), ('1-x10', -4, '十倍金墙'),
            ('won', 39, '通关结算')]], key=lambda x: x[0])
    if key == 'endless':
        e = read('recordings/cues-endless')['stats']['events']
        return sorted([(e[k] + delta, label) for k, delta, label in [
            ('1-formation', 4, '金盔齐射'), ('1-resonance', 7, '武器共鸣'),
            ('1-core', 4, '首领破核'),
            ('1-draft', 18, '突破三选一'), ('2-formation', 24, '第二波'),
            ('2-warning', 1, '二战首领'), ('2-x10', -3, '再破金墙'),
            ('2-draft', 21, '第二次选卡'), ('won', 35, '收手结算')]], key=lambda x: x[0])
    if key == 'tour':
        return list(zip([50, 110, 156, 230, 274, 350, 425, 500, 575, 650],
            ['桃花云港', '碧荷湾', '枫灯街', '雪月城放灯', '狂飙', '拆屋', '丰收', '挪车', '救猫', '吞噬塔']))
    label = {
        'mix': ['百猫', '拆屋', '丰收', '挪车', '救猫', '吞噬塔'],
        'gate15': ['红门反转', '满编齐射', '闪避反击', '狂暴', '撞金墙'],
        'screw': ['开拆', '转动猫屋', '拆掉支点', '收尾'],
    }.get(key)
    if label:
        assert len(label) == len(cuts)
        return [(sum(c[2] for c in cuts[:i]), t) for i,t in enumerate(label)]
    events = read('recordings/cues-'+key)['stats']['events']
    marks = [(0, '开场'), (225, '中段')]
    for k,title in [('pressure','危机警报'),('won','通关')]:
        if k in events and 0 < events[k]-cuts[0][1] < 450:
            marks.append((events[k]-cuts[0][1], title))
    if len(marks) == 2: marks.append((388,'后段'))
    return sorted(marks)

def artwork(path, index):
    with av.open(str(path)) as stream:
        image = next(f for i,f in enumerate(stream.decode(video=0)) if i==index).to_image()
    output = BytesIO()
    image.resize((270,480),3).save(output,'JPEG',quality=83,optimize=True)
    return 'data:image/jpeg;base64,' + b64encode(output.getvalue()).decode()

def player(compact=False):
    stats = read('media-audit')
    mixes = read('mix-2.2')
    entries = []
    for base,title,frame,key in films:
        if compact and key not in preview: continue
        name = base+'.mp4'
        path = media/'回放'/name
        s, mix = stats[name], mixes[name]
        assert sha256(path.read_bytes()).hexdigest() == s['sha256'] == mix['sha256']
        marks = chapters(key,mix['segments'])
        assert all(0<=n<s['frames'] for n,_ in marks)
        assert marks == sorted(marks) and len(set(n for n,_ in marks)) == len(marks)
        entries.append(dict(key=key, title=title, url=('' if compact else '回放/')+name,
                            fps=s['fps'], frames=s['frames'], marks=marks, poster=artwork(path,frame),
                            peak=round(mix['decoded_dbtp8'],2), duck=math.ceil(10000*mix['duck_max_fraction']-1e-9)/100))
    doc = (root/'tools/screening.html').read_text()
    values = json.dumps(dict(films=entries, photos=gallery),ensure_ascii=False,separators=(',',':'))
    return doc.replace('__LIBRARY__',values).replace('__GAME__','../闪开朕来通关.html' if compact else '../dist/index.html').encode()

if __name__ == '__main__':
    (media/'3.0回放台.html').write_bytes(player())
