"""Release check independent of the subsetting routine."""
from pathlib import Path
import json,re,subprocess
from fontTools.ttLib import TTFont
root=Path(__file__).resolve().parent.parent
def phrases(node):
    if isinstance(node,str):yield re.sub(r'\{[a-zA-Z]+\}','',node)
    elif isinstance(node,dict):
        for k,v in node.items():
            if k not in ['meta','$schema','bannedAiPatterns']:yield from phrases(v)
    elif isinstance(node,list):
        for item in node:yield from phrases(item)
data=json.loads((root/'assets/copy-zh.json').read_text())
runtime=subprocess.check_output(['node',str(root/'tools/literal_glyphs.mjs')],encoding='utf8')
chars=set(c for c in ''.join(phrases(data))+runtime+'↑→−×÷…·' if c.isprintable())
chars.update(map(chr,range(32,127)))
coverage=None
for ext in ['ttf','woff2']:
    p=root/('assets/fonts/ImperialOblique-CoreUI.'+ext)
    f=TTFont(p)
    actual=set(map(chr,f.getBestCmap()))
    missing=chars-actual
    assert not missing,missing
    if coverage is not None:assert coverage==actual,'TTF/WOFF2 glyph mismatch'
    coverage=actual
    assert p.stat().st_size<300000
    naming=[r.toUnicode() for r in f['name'].names if r.nameID in [1,3,4,6,16,17]]
    assert naming and all(not re.search('smiley|得意黑',s,re.I) for s in naming),naming
    print(p.name,p.stat().st_size,len(chars),'characters covered')
