import rasterio,numpy as np,os
from rasterio.windows import from_bounds
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
CX,CY=420200,5158700
def dem(half,n):
    out=np.full((n,n),np.nan,np.float32); T=from_origin(CX-half,CY+half,2*half/n,2*half/n)
    for e in (7,8):
        for nn in (46,47):
            u=f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{nn}_00_E{e:03d}_00_DEM/Copernicus_DSM_COG_10_N{nn}_00_E{e:03d}_00_DEM.tif'
            with rasterio.open(u) as d:
                t=np.full((n,n),np.nan,np.float32)
                reproject(rasterio.band(d,1),t,dst_transform=T,dst_crs='EPSG:32632',resampling=Resampling.cubic if 2*half/n<40 else Resampling.average,dst_nodata=np.nan)
                out=np.where(np.isnan(out),t,out)
    print('nan',np.isnan(out).mean(),np.nanmin(out),np.nanmax(out)); return np.nan_to_num(out,nan=float(np.nanmean(out)))
np.save('dem_in.npy',dem(7000,2048)); np.save('dem_out.npy',dem(32000,1024))
B='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/T/'
D=[('2022/7','S2B','20220718_0'),('2022/7','S2A','20220713_0'),('2025/8','S2A','20250808_1'),('2022/7','S2B','20220718_1')]
def img(half,n):
    T=from_origin(CX-half,CY+half,2*half/n,2*half/n); al=[]
    for ym,s,d in D[:3]:
        bands=[]
        for b in ('B04','B03','B02','B08'):
            o=np.zeros((n,n),np.float32)
            for z in(['MS','LS'] if half>10000 else ['MS']):
                with rasterio.open(f'{B}{z}/{ym}/{s}_32T{z}_{d}_L2A/{b}.tif') as r:
                    t=np.zeros((n,n),np.float32)
                    reproject(rasterio.band(r,1),t,dst_transform=T,dst_crs='EPSG:32632',resampling=Resampling.cubic if half<10000 else Resampling.average,src_nodata=0,dst_nodata=0)
                    o=np.where(o>0,o,t)
            bands.append(o)
        a=np.stack(bands,-1); print(d,half,[np.percentile(a[...,k],[1,50,99]).round() for k in range(4)],flush=True); al.append(a)
    return np.stack(al).astype(np.float32)
np.save('img_in.npy',img(7000,2048)); np.save('img_out.npy',img(32000,2048))
