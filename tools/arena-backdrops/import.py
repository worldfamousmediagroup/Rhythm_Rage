"""Import the owner's arena paintings as fight backdrops.

Usage: python3 tools/arena-backdrops/import.py <folder of PNGs> <horizons.json>

horizons.json maps the source file name to {"id", "name", "horizon", "floor"?}:
  horizon = row (0 top .. 1 bottom) where the floor meets the back of the room,
  floor   = row of the fighting spot (default 0.76).
Writes public/assets/arenas/<id>.jpg and src/data/backdropArenas.json, both
git-ignored until the owner approves publishing the art in the public repo.
"""
import json, os, sys
from PIL import Image, ImageFilter

src_dir, spec_path = sys.argv[1], sys.argv[2]
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out_dir = os.path.join(root, 'public', 'assets', 'arenas')
os.makedirs(out_dir, exist_ok=True)
spec = json.load(open(spec_path))


def clean_corner(im: Image.Image) -> Image.Image:
    """Cover the small generator mark in the bottom-right corner with the floor just left of it."""
    w, h = im.size
    bw, bh = 150, 56
    patch = im.crop((w - 2 * bw, h - bh, w - bw, h)).transpose(Image.FLIP_LEFT_RIGHT)
    mask = Image.new('L', (bw, bh), 0)
    mask.paste(255, (14, 10, bw, bh))
    mask = mask.filter(ImageFilter.GaussianBlur(7))
    im.paste(patch, (w - bw, h - bh), mask)
    return im


def avg(im: Image.Image, box) -> str:
    c = im.crop(box).resize((1, 1), Image.BOX).getpixel((0, 0))
    return '#%02x%02x%02x' % c


arenas = []
for fname, s in spec.items():
    im = Image.open(os.path.join(src_dir, fname)).convert('RGB')
    im = clean_corner(im)
    w, h = im.size
    out = os.path.join(out_dir, s['id'] + '.jpg')
    im.save(out, 'JPEG', quality=84, optimize=True, progressive=True)
    hz = int(h * s['horizon'])
    arenas.append({
        'id': s['id'],
        'name': s['name'],
        'image': 'assets/arenas/%s.jpg' % s['id'],
        'aspect': round(w / h, 4),
        'horizon': s['horizon'],
        'floor': s.get('floor', 0.76),
        # light colours sampled from the painting so the fighters sit in it
        'left': avg(im, (0, 0, w // 3, hz)),
        'right': avg(im, (2 * w // 3, 0, w, hz)),
        'back': avg(im, (w // 3, 0, 2 * w // 3, hz)),
        'floorTint': avg(im, (0, hz, w, h)),
    })
    print(s['id'], os.path.getsize(out) // 1024, 'KB')
json.dump(arenas, open(os.path.join(root, 'src', 'data', 'backdropArenas.json'), 'w'), indent=1)
