"""Download AWS Terrain Tiles (Terrarium, SRTM-derived) for South Korea and mosaic to a numpy array."""
import math, io, numpy as np, requests
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from common import RAW
Z = 9; LON0, LON1, LAT0, LAT1 = 124.4, 132.0, 32.9, 38.75
def tx(lon): return (lon + 180) / 360 * 2**Z
def ty(lat):
    r = math.radians(lat); return (1 - math.log(math.tan(r) + 1/math.cos(r)) / math.pi) / 2 * 2**Z
x0, x1 = int(tx(LON0)), int(tx(LON1)); y0, y1 = int(ty(LAT1)), int(ty(LAT0))
d = RAW / "dem"; d.mkdir(exist_ok=True)
def get(xy):
    x, y = xy; p = d / f"{Z}_{x}_{y}.png"
    if not p.exists():
        r = requests.get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png", timeout=60); r.raise_for_status(); p.write_bytes(r.content)
    a = np.asarray(Image.open(p).convert("RGB")).astype(np.float32)
    return xy, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
tiles = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
H, W = (y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256
mosaic = np.zeros((H, W), np.float32)
with ThreadPoolExecutor(8) as ex:
    for (x, y), a in ex.map(get, tiles):
        mosaic[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
np.savez_compressed(d / "mosaic.npz", elev=mosaic, z=Z, x0=x0, y0=y0)
print("tiles", len(tiles), "shape", mosaic.shape, "max", mosaic.max(), "min", mosaic.min())
