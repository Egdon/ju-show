"""Check the 36 real browser runs independently of the CPU scene counter."""
import argparse
import json
from pathlib import Path

if not __debug__:
    raise RuntimeError('Run without Python optimization')
root = Path(__file__).resolve().parents[1]
report = root / 'qa/webgl-tiers.json'
parser = argparse.ArgumentParser()
parser.add_argument('capture', type=Path, nargs='?', help='Original browser batch folder')
args = parser.parse_args()
data = json.loads(((args.capture / 'webgl-tiers.json') if args.capture else report).read_text())
modes = ['gate','screw','harvest','bus','rescue','tower']
scenes = modes+['home','won']
limits = {'low':(25000,20),'med':(40000,28),'high':(60000,35)}
assert len(data['rows']) == 6 and data['fps'] == 30 and data['agent']
assert {(r['quality'],r['w'],r['h']) for r in data['rows']} == {
    (q,w,h) for q in limits for w,h in [(540,960),(960,540)]}
summary = {}
for r in data['rows']:
    q = r['quality']
    if args.capture:
        filename = 'tiers-'+q+'-'+str(r['w'])+'.json'
        assert json.loads((args.capture/filename).read_text()) == r
    assert r['cleared'] == modes and set(r['scene']) == set(scenes)
    assert r['checked'] == sum(x['frames'] for x in r['scene'].values())
    assert r['changes'] == 4 and [s['factor'] for s in r['density']] == [1,.84,.7,.84,1]
    if q in ('low','med'):
        assert not r['msaa']
    for axis in ('width','height'):
        values=[v[axis] for v in r['density']]
        assert values[0] > values[1] > values[2] > 0 and values[::-1] == values
        assert all(abs(values[0]*v['factor']-v[axis]) <= 1 for v in r['density'])
    for key, entry in r['scene'].items():
        assert 0 < entry['triangles'] <= limits[q][0] and 0 < entry['calls'] <= limits[q][1]
        assert entry['frames']>=60
        result=summary.setdefault(q,{}).setdefault(key,dict(frames=0,triangles=0,calls=0))
        result['frames']+=entry['frames']
        for field in ('triangles','calls'):
            result[field]=max(result[field],entry[field])
if args.capture:
    task = args.capture / 'result-tiers.json'
    if task.exists():
        assert json.loads(task.read_text())['result']=='ok'
    report.write_text(json.dumps(data,indent=2)+'\n')
print('Frames',sum(r['checked'] for r in data['rows']),'density transitions',sum(r['changes'] for r in data['rows']))
for key in scenes:
    print(key,*[(summary[q][key]['triangles'],summary[q][key]['calls']) for q in limits])
