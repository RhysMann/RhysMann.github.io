"""Real relief and a clear satellite picture for one place: python3 fetch.py <id> <out folder>. Copernicus 30 m (10 m USGS in the States), Sentinel-2 10 m."""
import sys, os, json, math, re, urllib.request as U, numpy as np; from concurrent.futures import ThreadPoolExecutor as Pool
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='1', VSI_CACHE='TRUE')
import rasterio, mgrs; from rasterio.warp import reproject, Resampling, transform; from rasterio.transform import from_origin; from rasterio.vrt import WarpedVRT
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from places import P
k, out = sys.argv[1], sys.argv[2] + '/' + sys.argv[1]; os.makedirs(out, exist_ok=True); la, lo = P[k]['at']; zone = int((lo + 180) // 6) + 1; crs = f'EPSG:{(32600 if la > 0 else 32700) + zone}'
cx, cy = [round(v[0] / 100) * 100 for v in transform('EPSG:4326', crs, [lo], [la])]; TF = lambda half, n: from_origin(cx - half, cy + half, 2 * half / n, 2 * half / n)
def corners(half, m): g = np.linspace(-half, half, m); X, Y = np.meshgrid(cx + g, cy + g); return list(zip(*transform(crs, 'EPSG:4326', X.ravel(), Y.ravel())))
def dem(half, n):
    o = np.full((n, n), np.nan, 'f4'); T = TF(half, n); px = 2 * half / n
    urls = [f"https://copernicus-dem-30m.s3.amazonaws.com/{q}/{q}.tif" for q in {f"Copernicus_DSM_COG_10_{'N' if math.floor(b) >= 0 else 'S'}{abs(math.floor(b)):02d}_00_{'E' if math.floor(a) >= 0 else 'W'}{abs(math.floor(a)):03d}_00_DEM" for a, b in corners(half, 9)}]
    if P[k]['land'] == 'USA' and half < 9000: urls = [f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{q}/USGS_13_{q}.tif" for q in {f'n{math.ceil(b):02d}w{abs(math.floor(a)):03d}' for a, b in corners(half, 9)}] + urls
    for u in urls:
        t = np.full((n, n), np.nan, 'f4')
        try:
            with rasterio.open('/vsicurl/' + u) as d, WarpedVRT(d, crs=crs, transform=T, width=n, height=n, resampling=Resampling.cubic if px < 40 else Resampling.average, nodata=-9999, dtype='float32') as v: t = v.read(1); t[t < -900] = np.nan
        except rasterio.errors.RasterioIOError as e: print('sea tile', u[-30:]); continue
        o = np.where(np.isnan(o), t, o)
    return np.nan_to_num(o, nan=0.)
B = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'
def get(u):
    for i in range(4):
        try: return U.urlopen(u, timeout=20).read().decode()
        except Exception as e: err = e
    raise err
def scenes(t): # clearest passes over one satellite tile
    m = re.match(r'(\d+)(\w)(\w\w)', t); pre = [f'sentinel-s2-l2a-cogs/{int(m[1])}/{m[2]}/{m[3]}/{y}/{mo}/' for y in (2024, 2023, 2022, 2021) for mo in P[k]['months']]
    with Pool(8) as p: dirs = [d for x in p.map(lambda q: get(f'{B}?list-type=2&prefix={q}&delimiter=/'), pre) for d in re.findall(r'<Prefix>([^<]+_L2A/)</Prefix>', x)]
    def info(d):
        try: j = json.loads(get(f"{B}{d}{d.split('/')[-2]}.json"))['properties']; return j.get('eo:cloud_cover', 100) + 1.2 * j.get('s2:nodata_pixel_percentage', j.get('sentinel:data_coverage', 0) and 100 - j['sentinel:data_coverage']) * .25 , d
        except Exception: return 999, d
    def cloud(d):
        try: j = json.loads(get(f"{B}{d}{d.split('/')[-2]}.json"))['properties']; return j.get('eo:cloud_cover', 100), d
        except Exception: return 999, d
    with Pool(12) as p: return list(dict.fromkeys([d for c, d in sorted(p.map(info, dirs))[:14]] + ([d for c, d in sorted(p.map(cloud, dirs))[:40]] if os.environ.get('STRIPS') else [])))
def band(d, b, half, n):
    t = np.zeros((n, n), 'f4')
    try:
        with rasterio.open(f'/vsicurl/{B}{d}{b}.tif') as r, WarpedVRT(r, crs=crs, transform=TF(half, n), width=n, height=n, resampling=Resampling.cubic if n > 200 and half < 10000 else Resampling.average, src_nodata=0, nodata=0) as v: t = v.read(1).astype('f4')
    except Exception as e: print('lost', d[-30:], b, str(e)[:60])
    return t
def tile(z, a, b): x, y = transform('EPSG:4326', f'EPSG:{(32600 if b > 0 else 32700) + z}', [a], [b]); return f"{z}{'CDEFGHJKLMNPQRSTUVWXX'[int((b + 80) // 8)]}{('STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR')[z % 3][min(7, max(0, int(x[0] // 1e5) - 1))]}{'ABCDEFGHJKLMNPQRSTUV'[int(y[0] // 1e5 + (0 if z % 2 else 5)) % 20]}" # neighbours overlap at the seams between zones
if __name__ == '__main__':
    if os.path.exists(out + '/img_out.npy') and 'AGAIN' not in os.environ: sys.exit()
    M = mgrs.MGRS(); tl = lambda half, m: sorted({tile(z, a, b) for a, b in corners(half, m) for z in range(int((a + 180 - 1.2) // 6) + 1, int((a + 180 + 1.2) // 6) + 2)}); inn, far = tl(7000, 5), tl(32000, 9)
    with Pool(2) as p: hi, ho = p.map(lambda a: dem(*a), [(7000, 2048), (32000, 1024)])
    np.save(out + '/dem_in.npy', hi); np.save(out + '/dem_out.npy', ho); print(k, crs, cx, cy, 'height', round(float(hi.min())), round(float(hi.max())), 'tiles', inn, far, flush=True)
    with Pool(4) as p: S = dict(zip(far, p.map(scenes, far)))
    far = [t for t in far if S[t]]; inn = [t for t in inn if S[t]]; print('seen by', inn, far, flush=True)
    # judge the passes by how clear they are over the run itself, on a small picture
    def look(d): a = np.stack([band(d, b, 7000, 128) for b in ('B04', 'B02')]); g = a > 0; full = g.all(0).mean(); return (float(np.percentile(a[1][g[1]], 60)) if full > .02 else 9e9) , full, d, g.all(0)
    use = {}
    for t in far:
        if t in inn:
            with Pool(10) as p: L = list(p.map(look, S[t])); fm = max(x[1] for x in L); A = sorted((x for x in L if x[1] > .02), key=lambda x: x[0]); L = [x for x in A if x[1] > fm * .9][:5]
            if fm > .02:
                got = np.any([x[3] for x in L], 0); more = [x for x in A if (x[3] & ~got).mean() > .02][:4]; use[t] = [x[2] for x in more + L] # other orbits fill what one strip leaves out
            else: use[t] = S[t][:3]
        else:
            use[t] = S[t][:3]
            if os.environ.get('STRIPS'):
                far_look = lambda d: (np.isfinite(band(d, 'B04', 32000, 64)) & (band(d, 'B04', 32000, 64) > 0), d)
                with Pool(10) as p: L = list(p.map(far_look, S[t]))
                got = np.any([m for m, d in L if d in use[t]], 0); use[t] = [d for m, d in L if (m & ~got).mean() > .02][:3] + use[t]
    json.dump(use, open(out + '/scenes.json', 'w'))
    def stack(half, n, tiles, m):
        jobs = [(t, i, b) for t in tiles for i in range(m) if i < len(use[t]) for b in ('B04', 'B03', 'B02', 'B08')]
        with Pool(16) as p: R = dict(zip(jobs, p.map(lambda j: band(use[j[0]][j[1]], j[2], half, n), jobs)))
        full = None
        for t in tiles:
            a = np.stack([np.stack([R[t, i, b] for b in ('B04', 'B03', 'B02', 'B08')], -1) for i in range(min(m, len(use[t])))]); a[a <= 0] = np.nan
            a.sort(0); c = (~np.isnan(a)).sum(0); q = np.take_along_axis(a, np.clip(((c - 1) * .4).round().astype('i8'), 0, None)[None], 0)[0] # below the middle: leaves out cloud
            full = q if full is None else np.where(np.isnan(full), q, full)
        return np.nan_to_num(full).astype('f4')
    a = stack(7000, 2048, inn, 9); np.save(out + '/img_in.npy', a); b = stack(32000, 2048, far, 6); np.save(out + '/img_out.npy', b); print(k, 'done; holes', round(float((a[..., 0] == 0).mean()), 3), round(float((b[..., 0] == 0).mean()), 3), flush=True)
