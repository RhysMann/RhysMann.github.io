"""Writes a .glb from numpy arrays: parts = [(material name, positions, normals, uvs, colours or None, triangles)]"""
import json, struct, numpy as np
def write(path, parts):
    bv, ac, pr, mats, blob = [], [], [], [], bytearray()
    def add(a, target, ctype, kind, mm=False, norm=False):
        b = a.tobytes(); bv.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b), target=target)); blob.extend(b); blob.extend(b'\0' * (-len(blob) % 4))
        d = dict(bufferView=len(bv) - 1, componentType=ctype, count=a.shape[0] if kind != 'SCALAR' else a.size, type=kind)
        if mm: d['min'] = a.min(0).astype(float).tolist(); d['max'] = a.max(0).astype(float).tolist()
        if norm: d['normalized'] = True
        ac.append(d); return len(ac) - 1
    for name, P, N, T, C, I in parts:
        at = dict(POSITION=add(P.astype('<f4'), 34962, 5126, 'VEC3', True), NORMAL=add(N.astype('<f4'), 34962, 5126, 'VEC3'), TEXCOORD_0=add(T.astype('<f4'), 34962, 5126, 'VEC2'))
        if C is not None: at['COLOR_0'] = add(C.astype('u1'), 34962, 5121, 'VEC4', norm=True)
        pr.append(dict(attributes=at, indices=add(I.astype('<u4').ravel(), 34963, 5125, 'SCALAR'), material=len(mats))); mats.append(dict(name=name, pbrMetallicRoughness=dict(metallicFactor=0)))
    j = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0)], meshes=[dict(primitives=pr)], materials=mats, bufferViews=bv, accessors=ac, buffers=[dict(byteLength=len(blob))])).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
