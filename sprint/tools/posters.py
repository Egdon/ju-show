"""Crop thumbnail artwork from our WebGL photo-mode frames, never from ads."""
import sys
from pathlib import Path
from PIL import Image,ImageEnhance,ImageOps
root=Path(__file__).resolve().parent.parent
target=root/'assets/posters'
target.mkdir(exist_ok=True)
src=Path(sys.argv[1])
def open_master(folder: Path, stem: str) -> Image.Image:
    png = folder / f'{stem}.png'
    path = png if png.exists() else folder / f'{stem}.jpg'
    return Image.open(path).convert('RGB')


for name,level,index,offset in [
    ('gate',1,4,489),('screw',1,1,420),('harvest',1,2,371),
    ('bus',1,0,483),('rescue',2,2,188),('tower',1,0,479)]:
    im=open_master(src,f'{name}-high-{level}-{index}')
    im=im.crop((0,offset,720,offset+512))
    # The six selection tiles use 252 x 174. Detail cards centre-crop
    # the same artwork to 504 x 276 at 2x rather than shipping two crops.
    im=ImageOps.fit(im,(252,174),Image.Resampling.LANCZOS)
    im=ImageEnhance.Contrast(im).enhance(1.1)
    im=ImageEnhance.Color(im).enhance(1.12)
    im.save(target/('thumb_'+name+'.jpg'),quality=80,optimize=True,subsampling=0)

# The entire fallback uses the same nine files on both mini-game hosts.
# Tile width must be a multiple of 4 for the crop coordinates on old Canvas.
if len(sys.argv)>2:
    reel=Path(sys.argv[2])
    w,h=288,512
    atlas=Image.new('RGB',(w*4,h))
    def photo(key):
        with open_master(reel,'poster-'+key) as f:
            return ImageOps.fit(f,(w,h),Image.Resampling.LANCZOS)
    for idx,n in enumerate([1,6,11,16]):
        atlas.paste(photo('home-'+str(n)),(idx*w,0))
    atlas.save(target/'poster_home.jpg',quality=80,optimize=True,subsampling=0)
    for name in ['lost','won']:
        photo(name).save(target/('poster_'+name+'.jpg'),quality=80,optimize=True,subsampling=0)
