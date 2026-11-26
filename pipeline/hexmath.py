import math
from pyproj import Transformer
R = 3000.0; S3 = math.sqrt(3)
_to = Transformer.from_crs(4326, 5179, always_xy=True)
def center(q, r): return R * S3 * (q + r / 2), R * 1.5 * r
def hex_of_xy(x, y):
    qf = (S3 / 3 * x - 1 / 3 * y) / R; rf = (2 / 3 * y) / R; sf = -qf - rf
    q, r, s = round(qf), round(rf), round(sf)
    dq, dr, ds = abs(q - qf), abs(r - rf), abs(s - sf)
    if dq > dr and dq > ds: q = -r - s
    elif dr > ds: r = -q - s
    return q, r
def hex_of_lonlat(lon, lat):
    x, y = _to.transform(lon, lat); return hex_of_xy(x, y)
NB = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)]
