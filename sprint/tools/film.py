"""Mux fixed-step WebGL captures with the matching real sample cue timeline."""
from __future__ import annotations
from pathlib import Path
from hashlib import sha256
import argparse,json,math,os,subprocess,tempfile,sys
import av
from PIL import Image,ImageDraw,ImageFont,ImageOps
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
SR=44100
FPS=30
HOME=Path(__file__).resolve().parents[1]
BASE=HOME.parent
ID=['gate','screw','harvest','bus','rescue','tower']
NAMES={k:v['name'] for k,v in json.loads((HOME/'assets/copy-zh.json').read_text())['modes'].items()}
NAMES['intro']='六关开场'

records={}
def peak8(pcm):
    # Reconstruct each channel separately to keep the long take's temporary
    # work arrays small. Measure float samples through encode and decode.
    return max(float(np.max(np.abs(resample_poly(channel.astype(np.float64),8,1,window=('kaiser',11))))) for channel in pcm.T)
def level(x): return round(20*math.log10(max(1e-12,x)),5)
def source(src,tag):
    details=json.loads((src/('cues-'+tag+'.json')).read_text())
    assert details['tag']==tag and details['fps']==FPS
    mix=details['mix']
    assert mix['source']=='OfflineAudioContext' and mix['sampleRate']==SR and mix['channels']==2
    assert mix['clipped']==0 and mix['duckFraction']<.25, (tag, mix)
    # Mastered and metered by the game's own graph in a browser. Encode
    # both channels directly, with no additional gain, limiter or remix.
    pcm=np.fromfile(src/('mix-'+tag+'.f32'),dtype='<f4').reshape(-1,2)
    assert len(pcm)==mix['samples']==details['count']*SR//FPS
    assert float(np.max(np.abs(pcm)))==mix['peak'] and np.isfinite(pcm).all()
    frames=[src/(tag+'-'+str(i).zfill(4)+'.jpg') for i in range(details['count'])]
    return frames,pcm

def movie(files,audio,dest,src,selection):
    size=(540,960)
    count=len(files)
    assert audio.shape==(count*SR//FPS,2)
    assert len(audio)==count*SR//FPS
    assert np.all(np.isfinite(audio)) and np.max(abs(audio))<=.944
    assert (audio**2).mean()>.0001
    dest.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        tmp=Path(tmp)
        wavfile.write(tmp/'cue.wav',SR,audio.astype('<f4',copy=False))
        with av.open(str(tmp/'render.mp4'),'w') as out:
            stream=out.add_stream('libx264',rate=FPS)
            stream.width,stream.height=size
            stream.pix_fmt='yuv420p'
            stream.options={'crf':'18','preset':'fast','threads':'4'}
            for i,file in enumerate(files):
                with Image.open(file) as im:
                    assert im.size==size,file
                    frame=av.VideoFrame.from_image(im)
                frame.pts=i
                for packet in stream.encode(frame):out.mux(packet)
            for packet in stream.encode():out.mux(packet)
        subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(tmp/'render.mp4'),'-i',str(tmp/'cue.wav'),
            '-codec:v','copy','-codec:a','aac','-b:a','320k','-movflags','+faststart',str(tmp/'mux.mp4')],check=True)
        with av.open(str(tmp/'mux.mp4')) as f:
            assert len(f.streams.audio)==1
            assert sum(1 for _ in f.decode(video=0))==count
        decoded=np.frombuffer(subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',str(tmp/'mux.mp4'),'-vn','-ar',str(SR),'-ac','2','-f','f32le','-']),dtype='<f4').reshape(-1,2)
        assert abs(len(decoded)-len(audio))<1025
        a=audio[:len(decoded)]
        b=decoded[:len(a)]
        rms_change=level(np.linalg.norm(b)/np.linalg.norm(a))
        correlation=float(np.dot(a.reshape(-1).astype(float),b.reshape(-1).astype(float))/(np.linalg.norm(a.astype(float))*np.linalg.norm(b.astype(float))))
        before=peak8(a)
        after=peak8(decoded)
        assert 0<before<1 and 0<after<1,(dest,before,after)
        assert abs(rms_change)<.35 and correlation>.97,(dest,rms_change,correlation)
        # A conservative upper bound counts even the attack/recovery
        # endpoints. It is computed again for the exact edits of each film.
        attenuated=0.;active=count/FPS
        for tag,start,length in selection:
            meta=json.loads((src/f'cues-{tag}.json').read_text())['mix']
            overlap=lambda t,z:max(0.,min((start+length)/FPS,z)-max(start/FPS,t))
            attenuated+=sum(overlap(t,t+meta['duckTime']) for t in meta['ducks'])
            active-=sum(overlap(t,z) for t,z in meta['gaps'])
        assert 0<active and attenuated/active<.25,(dest,attenuated,active)
        records[dest.name]=dict(segments=selection,encoding='AAC 320 kb/s stereo',sample_rate=SR,
            pcm_sha256=sha256(a.tobytes()).hexdigest(),pcm_dbtp8=level(before),decoded_dbtp8=level(after),
            clipped_interleaved=int(np.count_nonzero(np.abs(decoded)>=1)),rms_change_db=rms_change,
            pcm_correlation=round(correlation,7),duck_max_fraction=round(attenuated/active,7),
            sha256=sha256((tmp/'mux.mp4').read_bytes()).hexdigest())
        (tmp/'mux.mp4').replace(dest)
    print(dest.name,count,count/FPS,'s',dest.stat().st_size,flush=True)
def cut(src,sequence,dest):
    filenames=[]
    parts=[]
    for tag,start,count in sequence:
        files,samples=source(src,tag)
        assert 0<=start and start+count<=len(files),(tag,len(files))
        filenames.extend(files[start:start+count])
        parts.append(samples[start*SR//FPS:(start+count)*SR//FPS].copy())
    # Only montage edit points have a short, documented equal-duration
    # transition on the two adjacent boundaries. No whole-track gain.
    for left,right in zip(parts,parts[1:]):
        n=round(SR*.008)
        left[-n:]*=np.linspace(1,0,n)[:,None]
        right[:n]*=np.linspace(0,1,n)[:,None]
    assert len(filenames)==450
    movie(filenames,np.concatenate(parts),dest,src,sequence)

def render(src,keys):
    dest=HOME/'media/回放'
    for tag in keys:
        files,samples=source(src,tag)
        if tag=='tour':
            assert len(files)==720
            movie(files,samples,dest/'鱼灯猫城-四季巡游.mp4',src,[(tag,0,len(files))])
        elif tag=='endless':
            assert len(files)>1500
            movie(files,samples,dest/'百猫狂飙-无尽演示.mp4',src,[(tag,0,len(files))])
        elif tag=='gate':
            assert len(files)>750
            movie(files,samples,dest/'百猫狂飙-完整首关.mp4',src,[(tag,0,len(files))])
            cut(src,[('gate',26,79),('gate',105,103),('gate',552,101),('gate',656,85),('gate',750,82)],dest/'百猫狂飙-15秒.mp4')
        elif tag=='screw':
            cut(src,[('screw',12,96),('screw',180,104),('screw',397,95),('screw',566,155)],dest/(NAMES[tag]+'-15秒.mp4'))
        else:
            # For rescue keep the continuous last fifteen seconds with
            # the real timer, warning, waterfall and released captain.
            start=len(files)-450 if tag=='rescue' else min(10,len(files)-450)
            cut(src,[(tag,start,450)],dest/(NAMES[tag]+'-15秒.mp4'))
    if set(ID)<=set(keys):
        cut(src,[('gate',97,97),('screw',555,66),('harvest',236,70),('bus',93,63),('rescue',578,62),('tower',216,92)],dest/'六玩法-15秒.mp4')
    inventory=HOME/'qa/mix-2.2.json'
    all_records=json.loads(inventory.read_text()) if inventory.is_file() else {}
    all_records.update(records)
    inventory.write_text(json.dumps(all_records,indent=2,ensure_ascii=False)+'\n')
def contact(src,keys,w=113):
    files=[]
    for k in keys:
        info=json.loads((src/('cues-'+k+'.json')).read_text())
        segment=[src/f'{k}-{(info["count"]-1)*i//8:04}.jpg' for i in range(9)]
        files.append(segment)
    h=round(w*16/9)
    canvas=Image.new('RGB',(9*w,h*len(keys)))
    for row,items in enumerate(files):
        for j,file in enumerate(items):
            with Image.open(file) as im:canvas.paste(im.resize((w,h)),(j*w,row*h))
    canvas.save(src/'clip-strip.jpg',quality=89)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('tags',nargs='*')
    parser.add_argument('--contact',action='store_true')
    opts=parser.parse_args()
    if opts.contact:contact(opts.folder,opts.tags or ID)
    else:render(opts.folder,opts.tags or [*ID,'endless','tour'])
