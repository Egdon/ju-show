"""Build the real art/audio bank. Original research files remain unchanged."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
import hashlib,io,json,os,re,shutil,struct,subprocess,sys
from PIL import Image,ImageOps
import numpy as np
from fontTools.ttLib import TTFont

home=Path(__file__).resolve().parent.parent
os.chdir(home)
orig=home.parent/'research/redesign/real-assets'
art=home/'assets'
models=art/'models'
models.mkdir(parents=True,exist_ok=True)
retired_models={'char_kenney_cat','char_kenney_tiger','char_orange_fox_rigged'}
retired_sprites={'vfx_spark_electric_a','vfx_star_5pt_solid','ui_medal_victory','icon_trophy_rank'}

def effect(im):
    """Choose a palette on actual composited edges, including translucency."""
    pic=ImageOps.pad(im.convert('RGBA'),(128,128),method=Image.Resampling.LANCZOS,color=(0,0,0,0))
    rgba,pixels=np.unique(np.asarray(pic).reshape(-1,4),axis=0,return_inverse=True)
    alpha=rgba[:,3:].astype(float)
    black=rgba[:,:3]*(alpha/255)
    # Interpolation between black and white bounds error for every solid
    # backdrop. Max-distance palette sampling preserves tiny bright details.
    samples=np.concatenate([black,black+(255-alpha)],axis=1)
    error=np.full(len(samples),np.inf)
    ids=np.zeros(len(samples),dtype=np.uint8)
    palette=[]
    index=alpha.argmin()
    for i in range(min(256,len(samples))):
        palette.append(index)
        delta=np.sum((samples-samples[index])**2,axis=1)
        ids[delta<error]=i
        np.minimum(error,delta,out=error)
        index=error.argmax()
        if error[index]==0 or (i>=127 and error[index]<=36 and error[pixels].mean()<=3.84):
            break
    if error[index]>36 or error[pixels].mean()>3.84:
        raise ValueError('Artwork exceeds the 8-bit palette error budget')
    table=rgba[palette]
    order=np.argsort(table[:,3],kind='stable')
    indices=np.argsort(order)[ids][pixels.ravel()].astype(np.uint8)
    result=Image.frombytes('P',pic.size,indices.tobytes())
    result.putpalette(table[order,:3].tobytes())
    result.info['transparency']=table[order,3].tobytes()
    return result

def optimize_rgba(path):
    if not shutil.which('optipng'):
        return
    with Image.open(path) as im:
        original=im.convert('RGBA').tobytes()
    subprocess.run(['optipng','-quiet','-o5','-strip','all',str(path)],check=True)
    with Image.open(path) as im:
        if im.convert('RGBA').tobytes()!=original:
            raise ValueError('PNG optimization changed RGBA '+path.name)

def sprite(p,target):
    if p.stem in retired_sprites:
        return
    if p.stem.startswith('vfx_'):
        with Image.open(p) as im:
            effect(im).save(target,optimize=True)
        optimize_rgba(target)
    else:
        # The source UI and monochrome icons are already indexed. Preserve
        # their exact pixels and nine-slice coordinates, stripping metadata.
        shutil.copyfile(p,target)
        if shutil.which('optipng'):
            subprocess.run(['optipng','-quiet','-o3','-strip','all',str(target)],check=True)
        else:
            with Image.open(p) as im:
                out=io.BytesIO()
                im.save(out,format='PNG',optimize=True)
                if out.tell()<p.stat().st_size:target.write_bytes(out.getvalue())
def readglb(b):
    assert b[:4]==b'glTF' and struct.unpack_from('<II',b,4)==(2,len(b))
    size=struct.unpack_from('<I',b,12)[0]
    return json.loads(b[20:20+size]),bytearray(b[size+28:])
def writeglb(info,buf,filename):
    info['buffers'][0]['byteLength']=len(buf)
    s=json.dumps(info,ensure_ascii=True,separators=(',',':')).encode()
    s+=b' '*(-len(s)%4)
    buf+=b'\0'*(-len(buf)%4)
    filename.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(s)+len(buf),len(s),0x4E4F534A)+s+struct.pack('<II',len(buf),0x004e4942)+buf)
def srgb(c):
    x=c/255
    y=x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    return round(y*65535)
def bake(p,q):
    g,buf=readglb(p.read_bytes())
    if not g.get('images'):
        shutil.copyfile(p,q);return
    # Kenney uses texels as a palette. Bake them in linear color once so
    # WeChat never needs URL.createObjectURL, HTMLImageElement or a remote URL.
    tex=[]
    for img in g['images']:
        if 'uri' in img:
            pic=Image.open(p.parent/img['uri'])
        else:
            view=g['bufferViews'][img['bufferView']]
            off=view.get('byteOffset',0)
            pic=Image.open(io.BytesIO(buf[off:off+view['byteLength']]))
        tex.append(pic.convert('RGB'))
    for mesh in g['meshes']:
        for prim in mesh['primitives']:
            attr=prim['attributes']
            if 'TEXCOORD_0' not in attr:continue
            mat=g['materials'][prim.get('material',0)]['pbrMetallicRoughness']
            baseColor=mat['baseColorTexture']['index']
            pic=tex[g['textures'][baseColor]['source']]
            acc=g['accessors'][attr.pop('TEXCOORD_0')]
            assert acc['componentType']==5126
            view=g['bufferViews'][acc['bufferView']]
            o=view.get('byteOffset',0)+acc.get('byteOffset',0)
            start=len(buf)
            for i in range(acc['count']):
                u,v=struct.unpack_from('<ff',buf,o+view.get('byteStride',8)*i)
                r,gc,b=pic.getpixel((max(0,min(pic.width-1,int(u*pic.width))),max(0,min(pic.height-1,int(v*pic.height)))))
                buf+=struct.pack('<4H',srgb(r),srgb(gc),srgb(b),65535)
            attr['COLOR_0']=len(g['accessors'])
            g['accessors'].append(dict(bufferView=len(g['bufferViews']),componentType=5123,normalized=True,count=acc['count'],type='VEC4'))
            g['bufferViews'].append(dict(buffer=0,byteOffset=start,byteLength=acc['count']*8,target=34962))
    for m in g['materials']:m.get('pbrMetallicRoughness',{}).pop('baseColorTexture',None)
    for a in ('textures','images','samplers'):g.pop(a,None)
    writeglb(g,buf,q)
def tris(g):return sum(g['accessors'][p.get('indices',p['attributes']['POSITION'])]['count']//3 for m in g['meshes'] for p in m['primitives'] if p.get('mode',4)==4)
pack=home/'node_modules/.bin/gltfpack'
def process(p):
    output=models/p.name
    # Preserve node names for sockets, animations and articulated vehicles.
    with TemporaryDirectory(prefix='cat-art-') as tmp:
        q=Path(tmp)/'baked.glb'
        src=p
        if b'KHR_draco_mesh_compression' in p.read_bytes():
            decoder=Path(tmp)/'decode.cjs'
            shutil.copyfile(home/'node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js',decoder)
            src=Path(tmp)/'decoded.glb'
            subprocess.run(['node',str(home/'tools/unpack-draco.cjs'),str(p),str(src),str(decoder)],check=True)
        bake(src,q)
        g,_=readglb(q.read_bytes()); a=tris(g)
        cmd=[str(pack),'-i',str(q),'-cc','-ce','ext','-kn','-km','-af','24','-o',str(output)]
        subprocess.run(cmd,check=True,capture_output=True)
        result,_=readglb(output.read_bytes())
        assert not result.get('images') and not any(b.get('uri') for b in result['buffers'])
        return {'name':p.stem,'original':a,'triangles':tris(result),'bytes':output.stat().st_size,'clips':[m.get('name','') for m in result.get('animations',[])],'originSHA256':hashlib.sha256(p.read_bytes()).hexdigest()}
def fonts():
    target=art/'fonts';target.mkdir(exist_ok=True)
    sheet=json.loads((art/'copy-zh.json').read_text())
    def walk(o):
        if isinstance(o,dict):return ''.join(walk(y) for x,y in o.items() if x not in ('$schema','meta','bannedAiPatterns'))
        if isinstance(o,list):return ''.join(map(walk,o))
        return re.sub(r'\{\w+\}','',o) if isinstance(o,str) else ''
    alpha=set(walk(sheet))|set(''.join(chr(i) for i in range(33,127))+'×÷%!?.,:;/()[]~—…·￥$！？，。：；、（）【】「」『』“”‘’')
    alpha.update(subprocess.check_output(['node','tools/literal_glyphs.mjs'],encoding='utf8'))
    # Use code points so a real word space survives trimming. The arrow is
    # used by both offer previews and the upgrade comparison.
    wanted={ord(c) for c in alpha|set(' →') if c.isprintable()}
    master=orig/'fonts/SmileySans-Oblique.ttf'
    full=TTFont(master)
    missing=wanted-set(full.getBestCmap())
    if missing:raise RuntimeError('Unsupported characters '+''.join(map(chr,sorted(missing))))
    with TemporaryDirectory(prefix='cat-font-') as tmp:
        file=Path(tmp)/'glyphs.txt'
        file.write_text(','.join(f'U+{cp:04X}' for cp in sorted(wanted)))
        for ext in ('ttf','woff2'):
            dest=target/('ImperialOblique-CoreUI.'+ext)
            # All game text is horizontal. Keep every needed character and
            # its original spacing, omit only unused vertical layout tables.
            args=['pyftsubset',str(master),'--unicodes-file='+str(file),
                  '--drop-tables+=vmtx,vhea','--layout-features=kern,calt,ccmp,locl,frac',
                  '--output-file='+str(dest)]
            if ext=='woff2':args.append('--flavor=woff2')
            subprocess.run(args,check=True)
            font=TTFont(dest,recalcTimestamp=False)
            for r in font['name'].names:
                if r.nameID in (1,3,4,6,16,17):
                    r.string=r.toUnicode().replace('Smiley Sans','Imperial Oblique').replace('SmileySans','ImperialOblique').replace('得意黑','Imperial Oblique').encode(r.getEncoding())
            font.save(dest)
            assert wanted<=set(TTFont(dest).getBestCmap()) and dest.stat().st_size<=300000
        shutil.copyfile(orig/'fonts/LICENSE-SmileySans-OFL-1.1.txt',target/'OFL.txt')
    return len(wanted)
def prepare():
    from studio_matcaps import make
    from bake_vinyl_assets import make as bake_finishes
    from mastering import MASTERED, run as master_audio
    (art/'matcaps').mkdir(exist_ok=True)
    make(art/'matcaps')
    bake_finishes(art/'textures')
    for path in (art/'matcaps').glob('matcap_*.png'):optimize_rgba(path)
    for kind in ('bgm','sfx','vfx-ui'):
        (art/kind).mkdir(exist_ok=True)
        for p in (orig/kind).iterdir():
            if f'{kind}/{p.name}' in MASTERED:continue
            target=art/kind/p.name
            if p.suffix=='.png':sprite(p,target)
            elif p.suffix in ('.mp3','.txt'):shutil.copyfile(p,target)
    master_audio()
    for name in retired_sprites:
        (art/'vfx-ui'/(name+'.png')).unlink(missing_ok=True)
    sources=[p for p in sorted((orig/'3d-models').glob('*.glb')) if p.stem not in retired_models]
    with ThreadPoolExecutor(4) as pool:
        manifest=list(pool.map(process,sources))
    (art/'models.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('Models:',len(manifest),sum(f['bytes'] for f in manifest))
    subprocess.run([str(home/'node_modules/.bin/tsx'),str(home/'tools/lod.ts')],check=True,stdout=subprocess.DEVNULL)
    subprocess.run([str(home/'node_modules/.bin/tsx'),str(home/'tools/scene-bake.ts')],check=True)
    for name in retired_models:
        for ext in ('.glb','.lod'):(models/(name+ext)).unlink(missing_ok=True)

if __name__=='__main__':
    if '--font' not in sys.argv:prepare()
    print('Subset characters:',fonts())
