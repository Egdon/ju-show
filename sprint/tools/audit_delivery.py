"""Cross-check the published numbers against saved measurements and artifacts.

This is a read-only check for the specific handoff. After changing the game,
regenerate evidence and update the report before checking a new release.
"""
from hashlib import sha256
from pathlib import Path
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile
from PIL import Image
import json
import re
import subprocess
import sys

if not __debug__:
    raise RuntimeError('Run without Python optimization')
home = Path(__file__).resolve().parent.parent
project = home.parent
qa = home/'qa'
report = qa/'3.0-M1验收报告.md'
doc = report.read_text()

def read(name):
    return json.loads((qa/(name+'.json')).read_text())

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

def linked_file(base, rel, limit):
    parts = urlsplit(rel)
    assert not parts.netloc and not parts.scheme and not parts.path.startswith('/'), rel
    item = (base/unquote(parts.path)).resolve()
    assert item.is_relative_to(limit) and item.exists(), rel
    return item

def count_links(path):
    links = re.findall(r'\[[^\]]*\]\(([^)]*)\)', path.read_text())
    for rel in links:
        if not rel.startswith('http://127.0.0.1:'):
            linked_file(path.parent, rel, project)
    return len(links)

def verify_player(raw, files, count):
    content = raw.decode('utf-8')
    data = json.loads(content.split('const data=',1)[1].split(';\n',1)[0])
    clips = data['films']
    assert len({v['url'] for v in clips}) == len(clips) == count
    assert len(data['photos']) == len(set(data['photos'])) == 8
    for name in data['photos']:
        assert name+'.jpg' in files, name
    for item in clips:
        assert item['url'] in files, item['url']
        name = Path(item['url']).name
        assert item['frames'] == movies[name]['frames'] and item['fps'] == movies[name]['fps']
        assert item['peak'] == round(mixes[name]['decoded_dbtp8'],2)
        upper = 100*mixes[name]['duck_max_fraction']
        assert upper-1e-9 <= item['duck'] < upper+.010001
        frames=[f for f,_ in item['marks']]
        assert frames and frames==sorted(set(frames)) and 0<=frames[0]<=frames[-1]<item['frames']
    return sum(len(item['marks']) for item in clips)

subprocess.run([sys.executable,'tools/package_preview.py','--check'],cwd=home,check=True)
subprocess.run([sys.executable,'tools/audit_tiers.py'],cwd=home,check=True)
assert re.findall(r'^## (\d+)\s',doc,re.M)==list('12345678')
links = count_links(home/'README.md') + count_links(report)
release, verified = read('release'), read('verification')
assert verified['failures']==0 and verified['expanded']['runs']==16632
for name in ('sourceTests','packageTests'):
    count=verified[name]
    assert f'{count} / {count}' in doc
for key in ('bytes','web_bytes','wx','tt','wxMain','ttMain'):
    assert f'{release[key]:,}' in doc, key
assert release['sha256'] in doc and release['standalone'] in doc
assert digest(project/'outputs'/release['name']) == release['sha256']
assert digest(project/'闪开朕来通关.html') == verified['h5']
assert f"{verified['webglPeak']:,}" in doc
assert f"{verified['expanded']['frames']:,}" in doc
for r in read('retained').values():
    for n in [4,29,179]:
        assert f"{r['samples'][n]['heapUsed']:,}" in doc
    for name in ['growth','coldGrowth']:
        assert f'{100*r[name]:.4f}%' in doc
# Match every cell to its own scene and tier, not just to another number
# that happens to be somewhere on the same page.
tiers=['low','med','high']
full = read('scene-full')
rows = read('webgl-tiers')['rows']
assert f"{sum(x['checked'] for x in rows):,}" in doc
names=['gate','screw','harvest','bus','rescue','tower','home','won','lost','city','tour']
tables=doc.split('| 场景 | low | med | high |')[1:]
assert len(tables)==2
for i,table in enumerate(tables):
    lines=table.strip().splitlines()[1:]
    for j,key in enumerate(names[:8] if i else names):
        cols=[v.strip() for v in lines[j].strip('|').split('|')]
        for tier,cell in zip(tiers,cols[1:],strict=True):
            def peak(metric):
                if i:
                    return max(r['scene'][key][metric] for r in rows if r['quality']==tier)
                return full['maxima'][key][tier][metric]['value']
            assert f"{peak('triangles'):,} / {peak('calls')}" == cell,(key,tier)
for name,value in verified['stills'].items():
    image=home/'media'/name
    with Image.open(image) as im:
        if name[:-4] in ['四季大厅','大厅与结算','六玩法竖屏','橘猫试镜','流畅档']:
            assert '×'.join(map(str,im.size)) in doc
        im.verify()
    assert digest(image)==value
movies, mixes = read('media-audit'), read('mix-2.2')
assert len(movies)==10 and movies.keys()==mixes.keys()
for name,mix in mixes.items():
    assert digest(home/'media/回放'/name)==movies[name]['sha256']==mix['sha256']
    row=next(line for line in doc.splitlines() if name+') |' in line and 'dBTP' not in line and '%' in line and line.count('|')==8)
    cols=[v.strip() for v in row.strip('|').split('|')]
    assert f"{100*mix['duck_max_fraction']:.2f}%" == cols[2]
    for n,var in [(3,'pcm_dbtp8'),(4,'decoded_dbtp8')]:
        assert '−'+format(-mix[var],'.3f') == cols[n]
    assert mix['clipped_interleaved']==movies[name]['clip_count']==int(cols[6])==0
for name,asset in read('masters-2.2')['files'].items():
    assert digest(home/asset['asset'])==asset['after']['sha256']
    line=next(s for s in doc.splitlines() if name+'.mp3]' in s)
    for side in ['before','after']:
        assert format(-asset[side]['true_peak_dbtp'],'.3f') in line
    assert all(asset['checks'].values())
player=(home/'media/3.0回放台.html').read_bytes()
assert 'href="../dist/index.html"' in player.decode()
files={f.relative_to(home/'media').as_posix() for f in (home/'media').rglob('*') if f.is_file()}
marks=verify_player(player,files,10)
with ZipFile(project/'outputs'/release['name']) as archive:
    player=archive.read('实机/回放台.html')
    assert 'href="../闪开朕来通关.html"' in player.decode()
    bundled={f[3:] for f in archive.namelist() if f.startswith('实机/')}
    preview=verify_player(player,bundled,3)
    assert not any('refs/' in f or 'legacy-' in f or 'research/' in f for f in archive.namelist())
print('PASS', links,'links,',marks,'full and',preview,'preview chapters,',len(movies),'movies,',len(verified['stills']),'stills')
