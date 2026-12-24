import json,numpy as np
T={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'};C={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def go(a,mi,out):
    g=json.load(open(f'{a}/{a}.gltf'));b=np.memmap(f'{a}/{a}.bin',mode='r');R=[]
    def acc(i):
        q=g['accessors'][i];v=g['bufferViews'][q['bufferView']];o=v.get('byteOffset',0)+q.get('byteOffset',0);c=C[q['type']];return np.frombuffer(b,T[q['componentType']],q['count']*c,o).reshape(-1,c)
    for k,p in enumerate(g['meshes'][mi]['primitives']):
        m=g['materials'][p['material']];t=m['pbrMetallicRoughness']['baseColorTexture'];P=acc(p['attributes']['POSITION']).astype('<f4');N=acc(p['attributes']['NORMAL']).astype('<f4');U=acc(p['attributes']['TEXCOORD_0']).astype('<f4').copy();x=t.get('extensions',{}).get('KHR_texture_transform')
        if x: U=U*np.array(x['scale'],'f4')+np.array(x['offset'],'f4')
        I=acc(p['indices']).astype('<u4').ravel();n=f'{out}_{k}';open(n+'.bin','wb').write(P.tobytes()+N.tobytes()+U.astype('<f4').tobytes()+I.tobytes());R.append(dict(f=n+'.bin',v=len(P),i=len(I),tw='twig' in m['name'],tex=a+'/'+g['images'][g['textures'][t['index']]['source']]['uri']))
    json.dump(R,open(out+'.json','w'));print(R)
go('fir_sapling_medium',0,'t0');go('fir_tree_01',1,'t1')
