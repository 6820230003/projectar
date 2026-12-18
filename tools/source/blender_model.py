"""Build the AR Color Mixer blender model and export it as GLB (Y-up, base on y=0)."""
import numpy as np
import trimesh
from trimesh.creation import revolve, cylinder, box, icosphere
from trimesh.transformations import rotation_matrix as rot, translation_matrix as trans
from trimesh.visual.material import PBRMaterial

SECTIONS = 48
ZUP_TO_YUP = rot(-np.pi / 2, [1, 0, 0])


def lathe(profile):
    """Revolve a (radius, height) profile around the vertical axis."""
    m = revolve(np.array(profile, dtype=float), sections=SECTIONS)
    m.apply_transform(ZUP_TO_YUP)
    return m


def seg(p0, p1, r):
    return cylinder(radius=r, segment=[p0, p1], sections=16)


def paint(mesh, name, rgba, metallic=0.0, rough=0.5, blend=False):
    mat = PBRMaterial(
        name=name,
        baseColorFactor=[int(round(c * 255)) for c in rgba],
        metallicFactor=metallic,
        roughnessFactor=rough,
        alphaMode="BLEND" if blend else "OPAQUE",
        doubleSided=blend,
    )
    mesh.visual = trimesh.visual.TextureVisuals(material=mat)
    return mesh


# ---------------- dimensions (total height ~= 1.0) ----------------
BASE_H = 0.28
JAR_Y0, JAR_Y1 = 0.28, 0.86
R_JAR_BOT, R_JAR_TOP, WALL = 0.17, 0.27, 0.012


def jar_inner_r(y):
    t = (y - JAR_Y0) / (JAR_Y1 - JAR_Y0)
    return (R_JAR_BOT - WALL) + t * (R_JAR_TOP - R_JAR_BOT)


# ---------------- parts ----------------
parts = {}

# Base: tapered body + rounded top ring
base = lathe([(0, 0), (0.30, 0), (0.305, 0.02), (0.26, BASE_H - 0.02),
              (0.25, BASE_H), (0.0, BASE_H)])
parts["Base"] = paint(base, "Mat_Base", (0.36, 0.38, 0.43, 1), 0.35, 0.45)

# Knob (on/off) on the +Z face
knob = cylinder(radius=0.04, height=0.03, sections=32)
knob.apply_transform(rot(np.pi / 2, [1, 0, 0]))          # axis -> Z
knob.apply_transform(trans([0, 0.13, 0.27 + 0.012]))
parts["Knob"] = paint(knob, "Mat_Knob", (0.90, 0.20, 0.18, 1), 0.1, 0.4)

# Jar: hollow glass shell (closed profile)
jar = lathe([
    (0, JAR_Y0), (R_JAR_BOT, JAR_Y0), (R_JAR_TOP, JAR_Y1),
    (R_JAR_TOP - WALL, JAR_Y1), (jar_inner_r(JAR_Y1), JAR_Y1),
    (jar_inner_r(JAR_Y0 + WALL), JAR_Y0 + WALL), (0, JAR_Y0 + WALL),
])
parts["Jar"] = paint(jar, "Mat_Jar", (0.75, 0.90, 1.0, 0.28), 0.0, 0.05, blend=True)

# Liquid: slightly smaller than the jar interior so it never z-fights
LQ_Y0, LQ_Y1 = JAR_Y0 + WALL + 0.004, 0.60
liq = lathe([(0, LQ_Y0), (jar_inner_r(LQ_Y0) - 0.006, LQ_Y0),
             (jar_inner_r(LQ_Y1) - 0.006, LQ_Y1), (0, LQ_Y1)])
parts["Liquid"] = paint(liq, "Mat_Liquid", (0.85, 0.90, 0.95, 0.88), 0.0, 0.1, blend=True)

# Blade: hub + 4 tilted wings
wings = [cylinder(radius=0.022, height=0.03, sections=24)]
wings[0].apply_transform(rot(-np.pi / 2, [1, 0, 0]))
for i in range(4):
    w = box(extents=[0.11, 0.005, 0.04])
    w.apply_transform(trans([0.07, 0, 0]))
    w.apply_transform(rot((1 if i % 2 == 0 else -1) * np.radians(28), [1, 0, 0]))
    w.apply_transform(rot(i * np.pi / 2, [0, 1, 0]))
    wings.append(w)
blade = trimesh.util.concatenate(wings)
blade.apply_transform(trans([0, JAR_Y0 + 0.05, 0]))
parts["Blade"] = paint(blade, "Mat_Blade", (0.80, 0.82, 0.85, 1), 0.9, 0.25)

# Lid + top knob
lid = lathe([(0, JAR_Y1 - 0.01), (R_JAR_TOP + 0.012, JAR_Y1 - 0.01),
             (R_JAR_TOP + 0.012, JAR_Y1 + 0.012), (0.20, JAR_Y1 + 0.05),
             (0.05, JAR_Y1 + 0.055), (0.05, JAR_Y1 + 0.095),
             (0.0, JAR_Y1 + 0.095)])
parts["Lid"] = paint(lid, "Mat_Lid", (0.27, 0.29, 0.33, 1), 0.2, 0.5)

# Handle: tube along an arc on the +X side
cy, cr_y = 0.60, 0.17
attach_x = lambda y: (R_JAR_BOT + (R_JAR_TOP - R_JAR_BOT) * (y - JAR_Y0) / (JAR_Y1 - JAR_Y0)) - 0.004
x_top, x_bot = attach_x(cy + cr_y), attach_x(cy - cr_y)
pts = []
for a in np.linspace(np.pi / 2, -np.pi / 2, 21):
    x = (x_top + x_bot) / 2 + 0.085 * np.cos(a) + 0.0
    y = cy + cr_y * np.sin(a)
    pts.append([max(x, attach_x(y)), y, 0.0])
hm = []
for p0, p1 in zip(pts[:-1], pts[1:]):
    hm.append(seg(p0, p1, 0.016))
for p in pts:
    s = icosphere(subdivisions=1, radius=0.016)
    s.apply_translation(p)
    hm.append(s)
parts["Handle"] = paint(trimesh.util.concatenate(hm), "Mat_Handle", (0.62, 0.64, 0.68, 1), 0.4, 0.4)

# ---------------- scene -> GLB ----------------
scene = trimesh.Scene()
for name, m in parts.items():
    scene.add_geometry(m, node_name=name, geom_name=name)

out = "../../assets/model/blender_model.glb"
scene.export(out)
b = scene.bounds
print("exported", out)
print("bounds min", b[0].round(3), "max", b[1].round(3))
for n, m in parts.items():
    print(f"{n:7s} verts={len(m.vertices):5d} tris={len(m.faces):5d} mat={m.visual.material.name}")
