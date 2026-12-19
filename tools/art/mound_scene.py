"""Snow mound hero assets -- Blender (Cycles/CUDA) scene builder + renderer.

Run headless (no GUI):
  blender.exe --background --factory-startup --python mound_scene.py -- --mound 1 --tag preview --spp 28 --scale 0.5
  blender.exe --background --factory-startup --python mound_scene.py -- --mound 1 --tag final --spp 96 --scale 1.0

Produces tools/art/exports/_mound-{k}-{tag}.png (RGBA, transparent film) and a .blend.
Pillow post (feather, powder, glints, trim) lives in mound_post.py.
"""
import argparse
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
EXPORT_DIR = os.path.join(HERE, 'exports')


# ----------------------------------------------------------------------------
# noise helpers (pure numpy, evaluated on the grid)
# ----------------------------------------------------------------------------
def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


class VNoise:
    def __init__(self, seed):
        self.seed = int(seed)
        self.rng = np.random.default_rng(seed)

    def grid(self, nx, ny):
        return self.rng.random((ny + 2, nx + 2)).astype(np.float32)

    def sample(self, X, Y, fx, fy, grid=None):
        """Value noise, feature size 1/fx in x, 1/fy in y. X,Y world coords."""
        if grid is None:
            grid = self.grid(64, 64)
                # bilinear with smoothstep
        u = X * fx
        v = Y * fy
        iu = np.floor(u).astype(np.int32)
        iv = np.floor(v).astype(np.int32)
        fu = u - iu
        fv = v - iv
        fu = fu * fu * (3 - 2 * fu)
        fv = fv * fv * (3 - 2 * fv)
        iu = np.mod(iu, grid.shape[1] - 1)
        iv = np.mod(iv, grid.shape[0] - 1)
        a = grid[iv, iu]
        b = grid[iv, iu + 1]
        c = grid[iv + 1, iu]
        d = grid[iv + 1, iu + 1]
        return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv

    def fbm(self, X, Y, fx, fy, octaves=4, gain=0.5, ridged=False, seed_off=0):
        rng = np.random.default_rng(self.seed + 17 * seed_off)
        total = np.zeros_like(X, dtype=np.float32)
        amp = 1.0
        norm = 0.0
        for o in range(octaves):
            g = rng.random((96, 96)).astype(np.float32)
            n = self.sample(X, Y, fx * (2 ** o), fy * (2 ** o), g)
            if ridged:
                n = 1.0 - np.abs(2.0 * n - 1.0)
            total += amp * n
            norm += amp
            amp *= gain
        return (total / norm).astype(np.float32)


# ----------------------------------------------------------------------------
# mound definitions
# ----------------------------------------------------------------------------
# lobe = (cx, cy, sx, sy, height_weight, power)
MOUNDS = {
    1: dict(
        key='mound-1', seed=3101, rx=0.86, ry=0.44, h=0.42, shear=0.085,
        lobes=[(-0.10, 0.02, 0.36, 0.29, 1.00, 2.0),
               (0.28, -0.04, 0.27, 0.24, 0.60, 2.0),
               (-0.40, -0.02, 0.26, 0.24, 0.42, 2.0),
               (0.06, 0.12, 0.33, 0.22, 0.32, 2.0),
               (0.00, -0.18, 0.42, 0.17, 0.07, 2.0)],
        dents=[],
        rip_amp=0.20, ripple_amp=0.26, lump_amp=0.15, crest=(-0.02, 0.08, 0.30, 0.18, 0.06),
    ),
    2: dict(
        key='mound-2', seed=3202, rx=1.10, ry=0.52, h=0.60, shear=0.135,
        lobes=[(-0.22, 0.04, 0.35, 0.31, 1.00, 2.0),
               (0.28, 0.00, 0.29, 0.26, 0.66, 2.0),
               (-0.50, -0.04, 0.26, 0.24, 0.46, 2.0),
               (0.60, -0.06, 0.24, 0.21, 0.32, 2.0),
               (0.05, 0.13, 0.31, 0.22, 0.38, 2.0),
               (-0.02, -0.19, 0.44, 0.18, 0.08, 2.0)],
        dents=[(-0.05, -0.26, 0.22, 0.13, 0.070)],
        rip_amp=0.20, ripple_amp=0.28, lump_amp=0.15, crest=(-0.08, 0.08, 0.30, 0.18, 0.07),
    ),
    3: dict(
        key='mound-3', seed=3303, rx=1.36, ry=0.60, h=0.82, shear=0.16,
        lobes=[(-0.34, 0.05, 0.32, 0.32, 1.00, 2.0),
               (-0.60, -0.02, 0.25, 0.26, 0.50, 2.0),
               (0.10, 0.02, 0.24, 0.26, 0.26, 2.0),
               (0.44, -0.03, 0.28, 0.26, 0.68, 2.0),
               (0.76, -0.08, 0.25, 0.21, 0.34, 2.0),
               (-0.12, -0.20, 0.40, 0.18, 0.10, 2.0),
               (0.10, 0.16, 0.34, 0.21, 0.30, 2.0)],
        dents=[(-0.02, -0.29, 0.24, 0.12, 0.085), (0.36, -0.25, 0.18, 0.11, 0.050)],
        rip_amp=0.22, ripple_amp=0.30, lump_amp=0.16, crest=(-0.10, 0.09, 0.32, 0.18, 0.07),
    ),
}


def lobes_sum(X, Y, lobes):
    z = np.zeros_like(X, dtype=np.float32)
    for (cx, cy, sx, sy, w, pw) in lobes:
        q = np.abs((X - cx) / sx) ** pw + np.abs((Y - cy) / sy) ** pw
        z += w * np.exp(-0.5 * q)
    return z


def height_field(X, Y, cfg):
    vn = VNoise(cfg['seed'])
    rx, ry, h = cfg['rx'], cfg['ry'], cfg['h']
    z1 = lobes_sum(X, Y, cfg['lobes'])
    mx = float(z1.max()) + 1e-6
    # wind shear: the crest leans downwind (+x) while the base stays put
    Xw = X - cfg['shear'] * rx * np.clip(z1 / mx, 0, 1) ** 1.35
    Yw = Y + 0.035 * ry * np.clip(z1 / mx, 0, 1) ** 1.4
    z = lobes_sum(Xw, Yw, cfg['lobes'])
    z = z / mx                                  # 0..1
    # crest cornice: a slightly hooked lip near the highest shoulder
    ccx, ccy, csx, csy, cw = cfg['crest']
    z += cw * np.exp(-0.5 * (((X - ccx) / csx) ** 2 + ((Y - ccy) / csy) ** 2)) * np.clip(z, 0, 1) ** 0.8
    # soft concavities carved into the front face
    for (dx, dy, dsx, dsy, dw) in cfg['dents']:
        z -= dw * np.exp(-0.5 * (((X - dx) / dsx) ** 2 + ((Y - dy) / dsy) ** 2)) * (0.3 + 0.7 * np.clip(z, 0, 1))

    # superellipse footprint envelope (forces z -> 0 at the mesh boundary)
    r = (np.abs(X / (rx * 1.035)) ** 2.25 + np.abs(Y / (ry * 1.06)) ** 2.25) ** (1.0 / 2.25)
    env = smoothstep(1.0, 0.60, r)
    z = np.maximum(z, 0.0) * env

    # wind-carved ridges / sastrugi + broad lumpiness + crystalline micro relief
    rip = vn.fbm(X + 0.10 * Y, Y, fx=4.6, fy=10.5, octaves=4, gain=0.52, ridged=True, seed_off=1)
    rip2 = vn.fbm(X - 0.25 * Y, Y, fx=2.6, fy=6.0, octaves=3, gain=0.5, ridged=True, seed_off=2)
    topw = np.clip(z, 0, 1.2) ** 0.65
    z += ((rip - 0.52) * 0.70 + (rip2 - 0.55) * 0.45) * cfg['rip_amp'] * h * 0.55 * env * (0.30 + 0.70 * topw)
    # long wind ripples (sastrugi) hugging the camera-facing slope
    rp = vn.fbm(X + 0.16 * Y, Y, fx=3.0, fy=15.0, octaves=3, gain=0.52, ridged=True, seed_off=5)
    front = smoothstep(0.40, -0.12, Y)
    z += (rp - 0.54) * cfg['ripple_amp'] * h * 0.55 * env * (0.22 + 0.78 * topw) * (0.35 + 0.65 * front)
    lump = vn.fbm(X, Y, fx=2.8, fy=3.6, octaves=3, gain=0.5, seed_off=3) - 0.5
    z += lump * cfg['lump_amp'] * h * 0.55 * env
    micro = vn.fbm(X, Y, fx=42.0, fy=42.0, octaves=3, gain=0.55, seed_off=4) - 0.5
    z += micro * 0.030 * h * env
    z = np.maximum(z, 0.0) * smoothstep(1.0, 0.93, r)
    # final normalisation so the peak hits exactly cfg['h'] (keeps tier proportions predictable)
    pk = float(z.max()) + 1e-6
    z = z / pk * h
    return z.astype(np.float32)


def build_mound_object(cfg, nx=700, ny=320, coll=None):
    rx, ry = cfg['rx'], cfg['ry']
    xs = np.linspace(-rx * 1.04, rx * 1.04, nx, dtype=np.float32)
    ys = np.linspace(-ry * 1.08, ry * 1.08, ny, dtype=np.float32)
    X, Y = np.meshgrid(xs, ys)
    Z = height_field(X, Y, cfg)

    r = (np.abs(X / (rx * 1.035)) ** 2.25 + np.abs(Y / (ry * 1.06)) ** 2.25) ** (1.0 / 2.25)
    vin = (r <= 0.995).ravel()
    verts = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1).astype(np.float32)

    ii, jj = np.meshgrid(np.arange(nx - 1, dtype=np.int32), np.arange(ny - 1, dtype=np.int32))
    v0 = (jj * nx + ii).ravel()
    v1 = v0 + 1
    v2 = v0 + nx + 1
    v3 = v0 + nx
    fmask = vin[v0] & vin[v1] & vin[v2] & vin[v3]
    # also drop coplanar ground-level cells where all four corners are ~0
    zflat = (Z.ravel()[v0] + Z.ravel()[v1] + Z.ravel()[v2] + Z.ravel()[v3]) < 1e-4
    fmask &= ~zflat
    quads = np.stack([v0[fmask], v1[fmask], v2[fmask], v3[fmask]], 1).astype(np.int32)
    nf = quads.shape[0]

    mesh = bpy.data.meshes.new(cfg['key'] + '-mesh')
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set('co', verts.ravel())
    mesh.loops.add(nf * 4)
    mesh.loops.foreach_set('vertex_index', quads.ravel())
    mesh.polygons.add(nf)
    mesh.polygons.foreach_set('loop_start', np.arange(0, nf * 4, 4, dtype=np.int32))
    mesh.polygons.foreach_set('loop_total', np.full(nf, 4, dtype=np.int32))
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set('use_smooth', np.ones(nf, dtype=np.bool_))
    mesh.update()

    ob = bpy.data.objects.new(cfg['key'], mesh)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


# ----------------------------------------------------------------------------
# material
# ----------------------------------------------------------------------------
def set_in(bsdf, name, value):
    if name in bsdf.inputs:
        bsdf.inputs[name].default_value = value
        return True
    return False


def snow_material():
    mat = bpy.data.materials.new('SnowSSS')
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes.get('Principled BSDF')
    out = nodes.get('Material Output')

    set_in(bsdf, 'Base Color', (0.84, 0.91, 0.985, 1.0))
    set_in(bsdf, 'Roughness', 0.42)
    set_in(bsdf, 'IOR', 1.31)
    set_in(bsdf, 'Specular IOR Level', 0.55)
    set_in(bsdf, 'Subsurface Weight', 0.90)
    set_in(bsdf, 'Subsurface Radius', (0.32, 0.62, 1.00))
    set_in(bsdf, 'Subsurface Scale', 0.115)
    set_in(bsdf, 'Subsurface IOR', 1.31)
    set_in(bsdf, 'Subsurface Anisotropy', 0.35)
    set_in(bsdf, 'Coat Weight', 0.10)
    set_in(bsdf, 'Coat Roughness', 0.10)
    set_in(bsdf, 'Sheen Weight', 0.30)
    set_in(bsdf, 'Sheen Roughness', 0.35)

    tc = nodes.new('ShaderNodeTexCoord')
    tc.location = (-1300, 80)

    # --- macro relief bump
    n1 = nodes.new('ShaderNodeTexNoise')
    n1.location = (-1050, 260)
    n1.inputs['Scale'].default_value = 11.0
    n1.inputs['Detail'].default_value = 7.0
    n1.inputs['Roughness'].default_value = 0.64
    links.new(tc.outputs['Object'], n1.inputs['Vector'])
    b1 = nodes.new('ShaderNodeBump')
    b1.location = (-620, 220)
    b1.inputs['Strength'].default_value = 0.90
    b1.inputs['Distance'].default_value = 0.070
    links.new(n1.outputs['Fac'], b1.inputs['Height'])

    # --- wind ripple bands (subtle, stretched)
    mp = nodes.new('ShaderNodeMapping')
    mp.location = (-1080, -40)
    mp.inputs['Scale'].default_value = (2.2, 9.0, 1.0)
    links.new(tc.outputs['Object'], mp.inputs['Vector'])
    n2 = nodes.new('ShaderNodeTexNoise')
    n2.location = (-850, -40)
    n2.inputs['Scale'].default_value = 6.5
    n2.inputs['Detail'].default_value = 5.0
    n2.inputs['Roughness'].default_value = 0.55
    links.new(mp.outputs['Vector'], n2.inputs['Vector'])
    b2 = nodes.new('ShaderNodeBump')
    b2.location = (-400, 160)
    b2.inputs['Strength'].default_value = 0.55
    b2.inputs['Distance'].default_value = 0.040
    links.new(n2.outputs['Fac'], b2.inputs['Height'])
    links.new(b1.outputs['Normal'], b2.inputs['Normal'])

    # --- crystalline micro grain
    n3 = nodes.new('ShaderNodeTexNoise')
    n3.location = (-850, -340)
    n3.inputs['Scale'].default_value = 160.0
    n3.inputs['Detail'].default_value = 3.0
    n3.inputs['Roughness'].default_value = 0.62
    links.new(tc.outputs['Object'], n3.inputs['Vector'])
    b3 = nodes.new('ShaderNodeBump')
    b3.location = (-180, 120)
    b3.inputs['Strength'].default_value = 0.48
    b3.inputs['Distance'].default_value = 0.020
    links.new(n3.outputs['Fac'], b3.inputs['Height'])
    links.new(b2.outputs['Normal'], b3.inputs['Normal'])
    links.new(b3.outputs['Normal'], bsdf.inputs['Normal'])

    # --- roughness variation (glazed wind crust vs. soft powder)
    n4 = nodes.new('ShaderNodeTexNoise')
    n4.location = (-850, -600)
    n4.inputs['Scale'].default_value = 3.2
    n4.inputs['Detail'].default_value = 5.0
    n4.inputs['Roughness'].default_value = 0.58
    links.new(tc.outputs['Object'], n4.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (-560, -600)
    ramp.color_ramp.elements[0].position = 0.36
    ramp.color_ramp.elements[0].color = (0.26, 0.26, 0.26, 1)
    ramp.color_ramp.elements[1].position = 0.70
    ramp.color_ramp.elements[1].color = (0.58, 0.58, 0.58, 1)
    links.new(n4.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Roughness'])

    # --- base colour mottling: fresh snow (cool white) vs. deeper compacted blue
    ramp2 = nodes.new('ShaderNodeValToRGB')
    ramp2.location = (-560, -320)
    ramp2.color_ramp.elements[0].position = 0.34
    ramp2.color_ramp.elements[0].color = (0.56, 0.71, 0.92, 1)
    ramp2.color_ramp.elements[1].position = 0.72
    ramp2.color_ramp.elements[1].color = (0.90, 0.95, 1.0, 1)
    links.new(n4.outputs['Fac'], ramp2.inputs['Fac'])
    links.new(ramp2.outputs['Color'], bsdf.inputs['Base Color'])

    return mat


# ----------------------------------------------------------------------------
# scene / lights / camera
# ----------------------------------------------------------------------------
def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def add_area(name, loc, target, energy, color, size, size_y=None):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.color = color
    if size_y is not None:
        ld.shape = 'RECTANGLE'
        ld.size = size
        ld.size_y = size_y
    else:
        ld.shape = 'DISK'
        ld.size = size
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    return ob


def add_sun(name, direction_from, energy, color, angle_deg=3.0):
    """direction_from: position the light comes from (points at origin)."""
    ld = bpy.data.lights.new(name, 'SUN')
    ld.energy = energy
    ld.color = color
    ld.angle = math.radians(angle_deg)
    ob = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = direction_from
    d = Vector((0, 0, 0)) - Vector(direction_from)
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    return scene


def setup_render(scene, res_x, res_y, samples, exposure=0.0):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.sample_clamp_indirect = 10.0
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'CUDA'
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = (dev.type == 'CUDA')
    scene.cycles.device = 'GPU'
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.compression = 20
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = exposure
    scene.view_settings.gamma = 1.0


def setup_world(scene, color=(0.030, 0.056, 0.105), strength=0.40):
    world = bpy.data.worlds.new('MoundWorld')
    world.use_nodes = True
    scene.world = world
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (*color, 1.0)
    bg.inputs['Strength'].default_value = strength


def build_and_render(k, tag, scale, spp, save_blend=True):
    cfg = MOUNDS[k]
    t0 = time.time()
    scene = reset_scene()
    setup_world(scene)
    ob = build_mound_object(cfg)
    mat = snow_material()
    ob.data.materials.append(mat)

    rx, ry, h = cfg['rx'], cfg['ry'], cfg['h']
    target = Vector((0.0, 0.02, h * 0.36))
    elev = math.radians(18.5)
    lens = 70.0
    # horizontal visible width at target distance, with ~14% margin
    vis_w = rx * 2.04 * 1.24
    D = vis_w / (2.0 * (18.0 / lens))
    cam_pos = Vector((0.0, target.y - D * math.cos(elev), target.z + D * math.sin(elev)))
    cd = bpy.data.cameras.new('Cam')
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.sensor_fit = 'HORIZONTAL'
    cam = bpy.data.objects.new('Cam', cd)
    scene.collection.objects.link(cam)
    cam.location = cam_pos
    look_at(cam, target)
    scene.camera = cam

    # --- lights
    # 1. main moon key: front-left-above, soft (models the wind ripples & left flank)
    add_sun('MoonKey', (-2.7, -1.5, 2.3), 3.3, (0.78, 0.88, 1.0), angle_deg=5.0)
    # 2. hard cool rim from behind-left-above -> silver crest / edge light + translucency
    add_sun('MoonRim', (-1.9, 2.7, 1.7), 5.6, (0.62, 0.80, 1.0), angle_deg=2.0)
    # 3. faint right-side fill so the shadow flank keeps form (cool, weak)
    add_area('RightFill', (2.8, -2.2, 1.6), (0.1, -0.05, h * 0.4), 10.0 * (h / 0.6) ** 1.6, (0.48, 0.66, 1.0), 2.4)
    # 4. blue bounce from below/front -> inner ice-blue translucency & luminous base
    add_area('BlueBounce', (0.3, -2.3, 0.08), (0.0, -0.35, 0.14), 20.0 * (h / 0.6) ** 1.2, (0.34, 0.60, 1.0), 1.8, 0.6)
    # 5. champagne kiss from back-right (a breath of warmth on the crest)
    add_area('WarmRim', (2.5, 1.5, 1.2), (0.20, 0.0, h * 0.55), 20.0 * (h / 0.6) ** 1.5, (1.0, 0.80, 0.58), 0.9)
    # 6. top-back silver kicker for a crisp crest line
    add_area('CrestKick', (-0.5, 2.0, 2.5), (-0.05, 0.05, h * 0.8), 26.0 * (h / 0.6) ** 1.4, (0.84, 0.91, 1.0), 0.6)

    res_x, res_y = 1900, 800
    W = int(round(res_x * scale))
    Hh = int(round(res_y * scale))
    setup_render(scene, W, Hh, spp, exposure=0.06)

    os.makedirs(EXPORT_DIR, exist_ok=True)
    out = os.path.join(EXPORT_DIR, f'_mound-{k}-{tag}.png')
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f'[mound {k}] rendered {W}x{Hh} @ {spp}spp in {time.time()-t0:.1f}s -> {out}', flush=True)

    if save_blend:
        blend = os.path.join(EXPORT_DIR, f'mound-{k}.blend')
        bpy.ops.wm.save_as_mainfile(filepath=blend)
    return out


def main():
    argv = sys.argv
    args = argv[argv.index('--') + 1:] if '--' in argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--mound', type=int, default=1)
    ap.add_argument('--tag', default='preview')
    ap.add_argument('--scale', type=float, default=0.5)
    ap.add_argument('--spp', type=int, default=28)
    a = ap.parse_args(args)
    build_and_render(a.mound, a.tag, a.scale, a.spp)


if __name__ == '__main__':
    main()
