import json,sys,numpy as np
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def load(a):
    g=json.load(open(f'{a}/{a}.gltf'));b=open(f'{a}/{g["buffers"][0]["uri"]}','rb').read()
    def acc(i):
        c=g['accessors'][i];v=g['bufferViews'][c['bufferView']];n=NC[c['type']];o=v.get('byteOffset',0)+c.get('byteOffset',0);return np.frombuffer(b,CT[c['componentType']],c['count']*n,o).reshape(-1,n)
    P=[];U=[];I=[];N=[];k=0
    for m in g['meshes']:
        for p in m['primitives']:
            q=acc(p['attributes']['POSITION']);P.append(q);U.append(acc(p['attributes']['TEXCOORD_0']));N.append(acc(p['attributes']['NORMAL']));I.append(acc(p['indices']).ravel()+k);k+=len(q)
    return np.concatenate(P),np.concatenate(N),np.concatenate(U),np.concatenate(I).astype(np.uint32)
if __name__=='__main__':
    for a in sys.argv[1:]:
        P,N,U,I=load(a);print(a,len(P),len(I)//3,P.min(0).round(2),P.max(0).round(2))
        np.concatenate([P,N,U],1).astype(np.float32).tofile(f'{a}.vb');I.tofile(f'{a}.ib')
