import numpy as np
def rd(f):
    import OpenEXR; r={}
    for p in OpenEXR.File(f).parts:
        for k,v in p.channels.items(): r[k]=v.pixels
    return r
