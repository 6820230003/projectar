import json, struct, numpy as np, trimesh
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

path="../../assets/model/blender_model.glb"
# --- verify GLB JSON directly ---
raw=open(path,'rb').read()
jl=struct.unpack('<I',raw[12:16])[0]
g=json.loads(raw[20:20+jl])
print("nodes:",[n.get('name') for n in g['nodes']])
for m in g['materials']:
    pbr=m['pbrMetallicRoughness']
    print(m['name'],m.get('alphaMode','OPAQUE'),[round(c,2) for c in pbr['baseColorFactor']],'doubleSided' if m.get('doubleSided') else '')

sc=trimesh.load(path)
light=np.array([0.4,0.9,0.5]); light/=np.linalg.norm(light)
def draw(ax,az):
    ax.view_init(elev=14,azim=az)
    items=[]
    for name,geom in sc.geometry.items():
        mat=geom.visual.material
        col=np.array(mat.baseColorFactor)/255.0
        tri=geom.triangles; nrm=geom.face_normals
        for t,n in zip(tri,nrm):
            items.append((t,n,col,name))
    # painter's sort by distance to camera
    a=np.radians(az); e=np.radians(14)
    cam=np.array([np.cos(e)*np.cos(a),np.cos(e)*np.sin(a),np.sin(e)])
    def P(t): return np.array([t[:,0],-t[:,2],t[:,1]]).T   # y-up -> mpl z-up
    items.sort(key=lambda it: np.dot(P(it[0]).mean(0),cam))
    polys=[];fc=[]
    for t,n,col,name in items:
        nn=np.array([n[0],-n[2],n[1]])
        shade=0.45+0.55*abs(np.dot(nn,light))
        c=col.copy(); c[:3]=np.clip(c[:3]*shade,0,1)
        polys.append(P(t)); fc.append(c)
    pc=Poly3DCollection(polys,facecolors=fc,edgecolors='none'); ax.add_collection3d(pc)
    ax.set_xlim(-.5,.5);ax.set_ylim(-.5,.5);ax.set_zlim(0,1);ax.set_box_aspect((1,1,1)); ax.axis('off')
fig=plt.figure(figsize=(12,5),dpi=110)
for i,az in enumerate([-70,20,110]):
    ax=fig.add_subplot(1,3,i+1,projection='3d'); draw(ax,az)
plt.tight_layout(); plt.savefig("model_preview.png",facecolor='white')
