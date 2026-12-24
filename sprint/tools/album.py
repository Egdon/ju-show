"""Archive local WebGL proof and a side-by-side player pointing to local source clips."""
import sys,os,re,shutil,subprocess,json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
from film import ID,NAMES,BASE,HOME
import av
import numpy as np

MEDIA=HOME/'media'
QA=HOME/'qa'
FRAMES=Path(sys.argv[1]).resolve()
SHOTS=MEDIA/'实机画面'
SCREENSHOTS=MEDIA/'同尺寸通关截图'
for p in (MEDIA,SHOTS,SCREENSHOTS):p.mkdir(exist_ok=True)
def font(size):
    return ImageFont.truetype(str(HOME/'assets/fonts/ImperialOblique-CoreUI.ttf'),size)
def cjk(size):
    f=subprocess.check_output(['fc-match','Noto Sans CJK SC:bold','-f','%{file}']).decode()
    return ImageFont.truetype(f,size,index=2 if f.endswith('ttc') else 0)
def picture(source,thumb):
    with Image.open(FRAMES/(source+'.jpg')) as f:return ImageOps.fit(f.convert('RGB'),thumb,method=Image.Resampling.LANCZOS)
def strip(entries,out,dims=(348,619),cols=3,labels=True):
    w,h=dims
    gap=12;ht=h+(62 if labels else 0)
    img=Image.new('RGB',((w+gap)*cols+gap,math.ceil(len(entries)/cols)*(ht+gap)+gap),'#10192b')
    g=ImageDraw.Draw(img)
    for i,(key,title) in enumerate(entries):
        x=gap+i%cols*(w+gap);y=gap+(i//cols)*(ht+gap)
        img.paste(picture(key,dims),(x,y))
        if labels:
            g.text((x+w//2,y+h+33),title,fill='#ffe258',font=cjk(29),anchor='mm')
    img.save(MEDIA/out,quality=93,subsampling=0,optimize=True)
def cp(source,dest):
    img=FRAMES/(source+'.jpg')
    with Image.open(img) as f:assert f.size==(720,1280)
    shutil.copyfile(img,dest)
key=['run-at-360','high-screw-2','action-storm','high-bus-1','high-rescue-2','high-tower-3']
for id,p in zip(ID,key):
    cp(p,SCREENSHOTS/(NAMES[id]+'-操作.jpg'))
    cp('clear-'+id,SCREENSHOTS/(NAMES[id]+'-通关.jpg'))
for name,dst in [('high-home','闯关大厅'),('ui-menu','自由单挑'),('ui-city','我的猫城'),('ui-daily','每日残局'),('ui-signin','签到'),
 ('ui-fail','免费重来'),('ui-win','百猫通关'),('action-shield','摇人护盾'),('action-warning','躲避预警'),('action-thunder','金雷破盾'),
 ('action-tide','涨潮'),('ui-ad','模拟视频'),('run-at-584','猫鼠相撞'),('run-wall','冲破金墙'),('run-cards','突破卡'),('run-empty','零库存'),('run-crack','双核破碎'),('run-dodge','压哨闪避'),('action-offline','离线鱼干'),('action-paid','三倍到账'),('action-next','无尽第二波'),('run-crystal','过门碎晶')]:
    cp(name,SHOTS/(dst+'.jpg'))
cp('high-home',MEDIA/'闯关大厅.jpg')
strip([(p,NAMES[id]) for id,p in zip(ID,key)],'六玩法竖屏.jpg')
strip([('ui-signin','七日好礼'),('action-offline','次日上限'),('action-paid','三倍到账'),('run-empty','零库存'),('action-hand','三选一'),('action-next','全拿续波')],'奖励与续波.jpg',(310,551),3)
ult_frame=f"gate-{json.loads((FRAMES/'cues-gate.json').read_text())['stats']['events']['1-ult']+17:04d}"
shutil.copyfile(FRAMES/(ult_frame+'.jpg'),SHOTS/'锦鲤鱼雷雨.jpg')
strip([(p,'') for p in ['high-home','run-at-360','high-screw-2','action-storm']],'四屏预览.jpg',(270,480),4,False)
strip([(p,'') for p in ['run-at-360','run-at-584','run-warning','run-dodge',ult_frame,'ui-win']],'百猫狂飙.jpg',(308,548),6,False)
strip([('wide-'+id+'-0',NAMES[id]) for id in ID],'六玩法横屏.jpg',(560,315),2)
strip([('low-'+id+'-1',NAMES[id]) for id in ID],'流畅档.jpg',(270,510),3)
strip([('clear-'+id,NAMES[id]) for id in ID],'六关结算.jpg',(270,480),3)
strip([('high-home','闪开！朕来通关'),('ui-city','我的猫城'),('ui-menu','自由单挑'),('ui-daily','每日残局'),('ui-win','过关奖励'),('ui-fail','免费重来')],'大厅与结算.jpg',(299,531),3)
for f in ['runner-review','webgl-stress','high-stills','low-stills','wide-stills']:
    if (FRAMES/(f+'.json')).exists():
        values=json.loads((FRAMES/(f+'.json')).read_text())
        (QA/(f+'.json')).write_text(json.dumps(values,indent=2,ensure_ascii=False)+'\n')

docs=next((BASE/'research/redesign').glob('00*md')).read_text()
refs=re.findall(r'research/refs/videos/([^`]+?mp4)`',docs)[:12]
assert len(refs)==12
entries=[
 ('gate','数字门反转','Last Z',8.6,1.92,'红门变蓝、碎片飞散、数值上跳，接六连门。'),
 ('gate','多列弹道','Last War',10,19.46,'小队穿过更多门后，弹道变宽，红条下方出现能躲开的危险区。'),
 ('gate','扩张与消耗','Count Masters',3.34,4.45,'连过蓝门，满编后前排戴金盔，齐射随军阶变粗。'),
 ('harvest','雪地变暖','Whiteout Survival',7.52,2.05,'视角贴近背包，交付后先亮起火堆，再显出融雪边界。'),
 ('harvest','回营建造','无尽冬日',12.3,9.35,'靠近地标自动支付，砍树、堆货与变现串在同一条行进路线上。'),
 ('screw','旋转拆屋','Screw Jam 3D',7.5,2.6,'自由旋转找可见面，拆掉最后一颗紧固件后墙板按重力翻落。'),
 ('screw','对色暂存','Screw Jam',7.5,7.5,'开孔、飞行、入盒能同时进行，同一颜色的储存格会连续补位。'),
 ('bus','队首与停车位','Bus Jam',7.5,3.2,'保留排队、入位、登车和漂移离场，行驶方向画在车顶。'),
 ('rescue','碎石泄洪','Royal Kingdom',12.3,4.3,'金销与砖块共同约束落石，只有过了底部格栅的碎石才计进度。'),
 ('tower','吞噬逆袭','Hero Wars',7.5,5.3,'把战力贴在角色身边，点到目标直接扑击，数字随进化增长。'),
 ('gate','本土高密对撞','向僵尸开炮',22.2,6.18,'多列光束打散鼠潮，穿过的蓝门会留下碎晶。'),
 ('bus','底部三道具','抓大鹅',31.5,4.9,'三格共享库存，靠图标提示，不要求额外分享。')]
rows=[]
for f,(tag,label,src,tm,our,note) in zip(refs,entries):
    assert (BASE/'research/refs/videos'/f).is_file()
    local=NAMES[tag]+'-'+('完整首关' if tag=='gate' else '15秒')+'.mp4'
    rows.append(dict(label=label,orig=src,fromPath='../../research/refs/videos/'+f,time=tm,toPath='../media/回放/'+local,game=NAMES[tag],our=our,detail=note))
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>十二段素材对照 · 闪开！朕来通关</title>
<style>*{box-sizing:border-box}body{margin:0;background:#0f172a;color:#f1f5f9;font:16px/1.65 system-ui,sans-serif}main{max-width:1030px;margin:20px auto;padding:16px}header{display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}h1{font-size:26px;margin:0;color:#ffdf6d}aside{color:#94a3b8;font-size:13px}p{margin:12px 0}select,button,a{font:inherit;padding:9px 14px;border:1px solid #334155;background:#1e293b;color:white;border-radius:11px;text-decoration:none}select{max-width:100%}button{cursor:pointer;background:#ffdc5d;color:#0f172a;font-weight:bold;border-color:#ffda6b}section{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}video{background:#020617;width:100%;height:min(60vh,74vw);display:block;border-radius:14px}figcaption{font-weight:bold;min-height:36px}nav{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.name{color:#38bdf8}@media(max-width:640px){main{padding:10px}h1{font-size:21px}figcaption{font-size:13px}}</style>
<main><header><h1>闪开！朕来通关 · 十二段素材对照</h1><a href="../dist/index.html">打开游戏</a></header>
<aside>只读本地参考片。左侧为项目已有原片，右侧为本作浏览器回放。两段从选定动作开始，默认静音。</aside>
<nav><select aria-label="选择对照片段"></select><button id="replay">对齐播放</button><button id="pause">一起暂停</button><button id="slower">半速</button></nav>
<section><figure><figcaption id="a"></figcaption><video muted controls playsinline preload="metadata"></video></figure><figure><figcaption id="b" class="name"></figcaption><video muted controls playsinline preload="metadata"></video></figure></section>
<p></p><aside>可分别调节进度和声音。部分系统浏览器不支持个别原片编码，可在原片所在目录用播放器打开。参考片没有打入游戏及发行包。</aside></main>
<script>const rows=__ROWS__,select=document.querySelector('select'),videos=Array.from(document.querySelectorAll('video')),q=s=>document.querySelector(s)
rows.forEach((r,i)=>select.add(new Option(String(i+1).padStart(2,'0')+'  '+r.label+' · '+r.orig,i)))
function show(){const row=rows[+select.value];q('#a').textContent=row.orig+'  ·  '+row.time+' s';q('#b').textContent=row.game+'  ·  '+row.our+' s';q('p').textContent=row.detail;videos.forEach((v,i)=>{v.pause();v.src=i?row.toPath:row.fromPath;v.onloadedmetadata=()=>{v.currentTime=i?row.our:row.time}})}
select.onchange=show;q('#replay').onclick=()=>{const d=rows[+select.value];videos.forEach((v,i)=>{v.currentTime=i?d.our:d.time;v.play().catch(()=>{})})};q('#pause').onclick=()=>videos.forEach(v=>v.pause());q('#slower').onclick=()=>{const next=videos[0].playbackRate===1?.5:1;videos.forEach(v=>v.playbackRate=next);q('#slower').textContent=next===.5?'原速':'半速'};show()</script></html>'''
(QA/'十二段本地对照.html').write_text(html.replace('__ROWS__',json.dumps(rows,ensure_ascii=False)))
print('Exported',len(rows),'reference pairings and',len(list(SCREENSHOTS.glob('*.jpg'))),'matched stage screenshots')
