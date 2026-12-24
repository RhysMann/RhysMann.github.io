import numpy as np,cv2; from PIL import Image
o=[np.load(f'card{i}.npz') for i in range(4)]; im,nm,al=[np.vstack([x[k] for x in o]) for k in('im','nm','al')]
# bark strip for the trunk lives in its own small file
A='/home/user/RhysMann.github.io/wingsuit/assets/'
Image.fromarray(np.dstack([im[...,::-1],al])).save(A+'spruce.webp',quality=82,alpha_quality=80,method=6); Image.fromarray(nm[...,::-1]).save(A+'spruce_n.webp',quality=78,method=6)
b=Image.open('fir_tree_01/textures/fir_tree_01_bark_diff_1k.jpg'); b.resize((512,512),3).save(A+'bark.webp',quality=80)
a=al[...,None]/255.; v=(im*a+np.array([205,190,170])*(1-a)).astype('u1'); cv2.imwrite('v.png',np.hstack([v[:1024],v[1024:]]))
