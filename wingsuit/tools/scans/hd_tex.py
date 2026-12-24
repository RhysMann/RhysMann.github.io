# colour + normal photographs of the scanned cliffs for the detailed gorge
import sys; from PIL import Image
src,out=sys.argv[1:3]; Image.MAX_IMAGE_PIXELS=None
for n,k in (('coastal_cliff_02','a'),('namaqualand_cliff_02','b')):
    for t,q in (('diff',86),('nor_gl',84)): Image.open(f'{src}/{n}_{t}_4k.jpg').convert('RGB').save(f'{out}/{k}_{t[0]}.webp',quality=q,method=4)
