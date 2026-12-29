import numpy as np;from PIL import Image
I=np.load('build/fire/I.npy');n=len(I);J=I[[int(n*k/7.01) for k in range(7)]]
c=np.concatenate([a.T[::-1] for a in J],1);y=np.linspace(1,0,176)[:,None]
def ramp(i,y): # the same colours as in js/aura.js
    e=(i**2*1.5)[...,None]; return e*np.array([2.6,.62,.045])+(e**2)*np.array([1.5,1.15,.22])*(1.25-y)[...,None]
C=1-np.exp(-ramp(c,y)*1.25);Image.fromarray((C**(1/2.2)*255).astype('uint8')).resize((96*7*5//2,176*5//2),Image.BICUBIC).save('build/fire/look.png')
