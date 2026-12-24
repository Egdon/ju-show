"""Check final delivered files from the decoder, not from capture intent."""
from pathlib import Path
import json,re,hashlib,subprocess
import av
import numpy as np
from PIL import Image
home=Path(__file__).resolve().parents[1]
media=home/'media'
reports={}
raw=home/'qa'/'recordings'
def cues(tag):return json.loads((raw/f'cues-{tag}.json').read_text())
lengths={'鱼灯猫城-四季巡游.mp4':720,'百猫狂飙-完整首关.mp4':cues('gate')['count'],'百猫狂飙-无尽演示.mp4':cues('endless')['count']}
assert 25*30<=lengths['百猫狂飙-完整首关.mp4']<=47*30
assert lengths['百猫狂飙-无尽演示.mp4']>45*30
for mode in ('gate','screw','harvest','bus','rescue','tower','endless','tour'):
    take=cues(mode)
    m=take['mix']
    assert m['source']=='OfflineAudioContext' and m['sampleRate']==44100 and m['panners']==9
    assert m['clipped']==0 and m['peak']<=10**(-1/20) and 0<=m['duckFraction']<.25,(mode,m)
    assert m['active']>0 and abs(m['attenuated']/m['active']-m['duckFraction'])<1e-7
    assert m['sfxGain']==.85 and abs(m['attack']-.001)<1e-7 and m['peakVoices']<=16 and m['dropped']==0
    assert all(not c['duck'] or c['priority']==0 for c in take['cues'])
    assert all(b-a>=.35-1e-7 for a,b in zip(m['ducks'],m['ducks'][1:]))
    if mode=='rescue':
        cutoff=[c['layers'][0]['cutoff'] for c in take['cues'] if c['id']=='rescue_heartbeat']
        assert len(cutoff)>=4 and min(cutoff)<480 and max(cutoff)>=4999 and 'pressure' in take['stats']['events']
    if mode in ('gate','endless'):
        events=take['stats']['events']
        assert all('1-'+k in events for k in ['preview','formation','red','guard','counter','dodge','core','ult','walls','impact','glass','linked','both-cores','x10'])
        assert any(i['speed']==1.07 for i in take['notes'])
        if mode=='endless':
            assert '2-draft' in events and len(m['gaps'])==2
            assert '1-resonance' in events and '1-aux' in events
        assert events['1-preview']<events['1-formation']<events['1-warning']<events['1-dodge']<events['1-core']<events['1-both-cores']<events['1-walls']<events['1-x10']<events['won']
        assert events['1-warning']<events['1-counter']<=events['1-both-cores']
        assert events['1-core']<events['1-enraged']<events['1-walls']
        assert events['1-warning']<events['1-ult']<events['1-walls']
for v in sorted((media/'回放').glob('*.mp4')):
    with av.open(str(v)) as stream:
        assert len(stream.streams.audio)==1 and len(stream.streams.video)==1
        video=stream.streams.video[0];audio=stream.streams.audio[0]
        assert video.codec_context.name=='h264' and audio.codec_context.name=='aac'
        assert (video.width,video.height)==(540,960)
        frames=0
        changes=[]
        prev=None
        bright=[]
        for f in stream.decode(video=0):
            assert abs(f.time-frames/30)<.001
            cur=f.reformat(width=75,height=135,format='rgb24').to_ndarray().astype(np.int16)
            if prev is not None:changes.append(float(np.abs(cur-prev).mean()))
            bright.append(float(cur.mean()))
            prev=cur
            frames+=1
        assert frames==lengths.get(v.name,450)
        assert audio.codec_context.channels==2 and audio.codec_context.sample_rate==44100
        assert abs(stream.duration/1e6-frames/30)<.06
        assert min(bright)>9
        assert np.mean(changes)>.5
        assert np.count_nonzero(np.array(changes)>.04)>len(changes)*.77
    result=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',str(v),'-vn','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr
    level=float(re.findall(r'I:\s+(-[\d.]+) LUFS',result)[-1])
    peak=float(re.findall(r'Peak:\s+([\d.\-]+) dBFS',result)[-1])
    pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(v),'-vn','-f','f32le','-ac','2','-ar','44100','-']),dtype='<f4').reshape(-1,2)
    assert abs(len(pcm)-frames*1470)<1025
    clipped=int(np.sum(np.abs(pcm)>=1))
    assert clipped==0 and np.isfinite(pcm).all(),(v.name,clipped)
    val=dict(peak_sample=float(np.abs(pcm).max()),clip_count=clipped,frames=frames,seconds=round(frames/30,3),fps=30,video='H.264 540x960',audio='AAC stereo 44100',
             lufs=level,dbtp=peak,meanAbsoluteFrameDelta=round(float(np.mean(changes)),3),
             bytes=v.stat().st_size,sha256=hashlib.sha256(v.read_bytes()).hexdigest())
    print(v.name,frames,level,peak)
    reports[v.name]=val
    assert -18<level<-12 and peak<0
assert len(reports)==10
comparisons=json.loads((home/'qa/mix-2.2.json').read_text())
assert set(comparisons)==set(reports)
for name,stats in reports.items():
    row=comparisons[name]
    assert row['sha256']==stats['sha256']
    assert row['duck_max_fraction']<.25 and row['decoded_dbtp8']<0 and row['pcm_dbtp8']<0
    assert row['clipped_interleaved']==stats['clip_count']==0
    assert abs(row['rms_change_db'])<.35 and row['pcm_correlation']>.97
    assert sum(n for tag,start,n in row['segments'])==stats['frames']
assert '鱼灯猫城-四季巡游.mp4' in reports
assert len([k for k in reports if '15秒' in k])==7
assert '百猫狂飙-完整首关.mp4' in reports
shots=list((media/'同尺寸通关截图').glob('*.jpg'))
assert len(shots)==12
for p in shots:
    with Image.open(p) as f:assert f.size==(720,1280)
pair=(home/'qa/十二段本地对照.html').read_text()
rows=json.loads(pair.split('const rows=')[1].split(',select=')[0])
assert len(rows)==12 and len({r['fromPath'] for r in rows})==12
for row in rows:
    for key,idx in [('fromPath','time'),('toPath','our')]:
        video=home/'qa'/row[key]
        with av.open(str(video)) as f:assert f.duration/1e6>row[idx]
(home/'qa/media-audit.json').write_text(json.dumps(reports,indent=2,ensure_ascii=False)+'\n')
