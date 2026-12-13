"""
Simula o caimento das roupas da /colecao no Blender e grava a malha pronta em public/roupas/<tipo>.json.

    blender --background --factory-startup --python tools/roupas/simular.py -- [tee|hoodie|todos] [--preview pasta]

Como funciona (o mesmo caminho de quem modela roupa, só que em script):
  1. Molde 2D de cada tipo — o mesmo contorno de src/colecao/pieces.ts (teeSpec/hoodieSpec), em cm, pescoço em y = 0.
  2. Frente e costas viram dois painéis triangulados (Delaunay restrito), costurados na borda (vértices da borda
     compartilhados) e afastados 1,8 cm no meio, com o cabide entre eles.
  3. Simulação de tecido: o tecido parte já "vestido" no cabide (mangas da camiseta inclinadas) com o molde plano
     como forma de repouso; costura do ombro presa perto do pescoço, gravidade, colisão com o cabide e entre as camadas.
  4. Sai um JSON com a posição 2D de repouso de cada vértice (vira a UV da estampa, igual à de antes), a posição
     simulada em 3D (cm, eixos do three.js: y para cima, frente para +z) e os triângulos da frente e do verso.

Unidades: a simulação roda em metros (escala física certa para tecido); o arquivo sai em cm.
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'roupas')
M = 0.01   # cm -> m

# ---------- contorno (porte de pieces.ts) ----------

def qcurve(a, c, b, n):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append((u*u*a[0] + 2*u*t*c[0] + t*t*b[0], u*u*a[1] + 2*u*t*c[1] + t*t*b[1]))
    return out

def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])

def round_corners(pts, r):
    out = []; n = len(pts)
    for i in range(n):
        p, a, b = pts[i], pts[(i - 1) % n], pts[(i + 1) % n]
        la, lb = dist(p, a), dist(p, b)
        ra, rb = min(r, la / 2.4), min(r, lb / 2.4)
        if ra < 0.05 or rb < 0.05: out.append(p); continue
        pa = (p[0] + (a[0] - p[0]) / la * ra, p[1] + (a[1] - p[1]) / la * ra)
        pb = (p[0] + (b[0] - p[0]) / lb * rb, p[1] + (b[1] - p[1]) / lb * rb)
        out.extend(qcurve(pa, p, pb, 3))
    return out

mirror = lambda p: (-p[0], p[1])

def close_contour(neck_r, right, scoop):
    left = [mirror(p) for p in reversed(right[:-1])]
    return [neck_r, *right, *left, mirror(neck_r), *scoop[1:-1]]

def tee():
    """Camiseta oversized (como a da referência): corpo quadrado, ombro caído, manga curta e larga em diagonal,
    gola careca rasa e barra reta."""
    neck_r, bottom = (8.6, 0), -67.6
    hem = qcurve((25.6, -67.0), (13, -67.7), (0, bottom), 8)
    right = [(27.0, -5.6), (35.5, -15.5), (31.0, -23.5), (25.3, -24.0), *hem]
    scoop = qcurve(mirror(neck_r), (0, -14), neck_r, 16)
    cuff = [(35.5, -15.5), (31.0, -23.5)]
    return dict(contour=round_corners(close_contour(neck_r, right, scoop), 1.4), tip=(21.0, -3.8),
                shoulder=[(neck_r[0], 0), (27.0, -5.6)], gap=1.0,
                openings=[scoop, cuff, [mirror(p) for p in cuff], hem + [mirror(p) for p in reversed(hem[:-1])]],
                sleeve=((25.8, -22.0), math.radians(6), 24.5, 28.5))

def hoodie():
    neck_r, bottom = (8.6, 0.6), -66
    hem = qcurve((23.4, -64.6), (12, -67), (0, bottom), 8)
    # manga solta do corpo: desce do ombro até o punho e volta por dentro até a axila; uma fenda estreita a separa
    # da lateral do corpo, que desce até a barra (é o que deixa a manga cair e dobrar)
    right = [(25.0, -7.0), (30.0, -26.0), (32.0, -58.5), (25.8, -59.6), (24.9, -27.4), (23.7, -27.8), (23.6, -64.0), *hem]
    scoop = qcurve(mirror(neck_r), (0, -20), neck_r, 18)
    cuff = [(32.0, -58.5), (25.8, -59.6)]
    return dict(contour=round_corners(close_contour(neck_r, right, scoop), 1.6), tip=(20.5, -4.9),
                shoulder=[(neck_r[0], 0.6), (25.0, -7.0)], gap=1.2,
                openings=[scoop, cuff, [mirror(p) for p in cuff], [(23.6, -64.0)] + hem + [mirror(p) for p in reversed(hem[:-1])] + [(-23.6, -64.0)]])

# ---------- malha 2D ----------

def resample(c, sp):
    out = []
    for i in range(len(c)):
        a, b = c[i], c[(i + 1) % len(c)]
        n = max(1, math.ceil(dist(a, b) / sp))
        for k in range(n): out.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))
    # tira pontos quase repetidos (os arcos das quinas)
    clean = [out[0]]
    for p in out[1:]:
        if dist(p, clean[-1]) > sp * 0.45: clean.append(p)
    if dist(clean[0], clean[-1]) < sp * 0.45: clean.pop()
    return clean

def inside(c, x, y):
    r = False; j = len(c) - 1
    for i in range(len(c)):
        xi, yi = c[i]; xj, yj = c[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: r = not r
        j = i
    return r

def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; l2 = dx*dx + dy*dy or 1
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
    return math.hypot(p[0] - a[0] - t*dx, p[1] - a[1] - t*dy)

def dist_to(c, p):
    return min(seg_dist(p, c[i], c[(i + 1) % len(c)]) for i in range(len(c)))

def mesh2d(contour, h, seed=1):
    """Borda reamostrada + grade hexagonal com leve jitter no miolo; Delaunay restrito à borda."""
    border = resample(contour, h)
    rnd = random.Random(seed)
    xs = [p[0] for p in border]; ys = [p[1] for p in border]
    pts = list(border)
    row = 0; y = min(ys)
    while y <= max(ys):
        x = min(xs) + (h / 2 if row % 2 else 0)
        while x <= max(xs):
            p = (x + (rnd.random() - .5) * h * .25, y + (rnd.random() - .5) * h * .25)
            if inside(border, *p) and dist_to(border, p) > h * 0.62: pts.append(p)
            x += h
        y += h * 0.866; row += 1
    nb = len(border)
    verts, _e, faces, orig, _oe, _of = delaunay_2d_cdt([Vector(p) for p in pts], [], [list(range(nb))], 1, 1e-5)
    # o CDT devolve os vértices na ordem de entrada (sem fusões, pela distância mínima)
    assert len(verts) == len(pts), (len(verts), len(pts))
    tris = []
    for f in faces:
        if len(f) == 3: tris.append(tuple(f))
        else:
            for k in range(1, len(f) - 1): tris.append((f[0], f[k], f[k + 1]))
    return [tuple(v) for v in verts], tris, nb

# ---------- cena ----------

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 400
    sc.render.fps = 24
    return sc

def to_b(x, y, z):
    """cm do molde (x, y, z frente+) -> metros do Blender (Z para cima, frente para -Y)."""
    return Vector((x * M, -z * M, y * M))

def pose(spec, x, y):
    """Posição de partida: as mangas já inclinadas para baixo, giradas em torno da axila (com transição suave,
    para não rasgar o ombro). O molde plano continua sendo a forma de repouso do tecido."""
    if 'sleeve' not in spec: return x, y
    (px, py), ang, x0, x1 = spec['sleeve']
    k = 1 if x >= 0 else -1; ax = abs(x)
    t = max(0.0, min(1.0, (ax - x0) / (x1 - x0))); w = t * t * (3 - 2 * t)
    th = -ang * w
    dx, dy = ax - px, y - py
    rx, ry = px + dx * math.cos(th) - dy * math.sin(th), py + dx * math.sin(th) + dy * math.cos(th)
    return k * rx, ry

def polyline_dist(p, line):
    return min(seg_dist(p, line[i], line[i + 1]) for i in range(len(line) - 1))

def shell(spec, h, seed):
    """Frente e costas costuradas só onde a roupa tem costura (ombro, manga, lateral). Decote, punhos e barra
    ficam abertos: ali a borda da frente e a do verso são vértices diferentes, e o tecido abre como numa peça
    de verdade (nada de "saco" fechado). O molde plano é a forma de repouso."""
    P, T, nb = mesh2d(spec['contour'], h, seed)
    g = spec['gap']
    rnd = random.Random(seed * 7 + 3)
    border = P[:nb]
    n = len(P)
    is_open = [any(polyline_dist(P[i], l) < 0.45 for l in spec.get('openings', [])) for i in range(nb)]
    # interior: frente em +gap, verso em -gap, afinando até a costura (perfil de arco, como no gerador)
    zs = [0.0] * nb
    for i in range(nb, n):
        d = dist_to(border, P[i]); s_ = min(1, d / 2.5)
        zs.append(g * math.sqrt(1 - (1 - s_) ** 2))
    for i in range(nb):
        if is_open[i]: zs[i] = 0.35   # na abertura, frente e verso já saem separados
    opened = [i for i in range(nb) if is_open[i]]
    order = list(range(n)) + opened + list(range(nb, n))   # vértice -> ponto do molde
    sides = [1] * n + [-1] * (len(order) - n)
    flat = [to_b(P[i][0], P[i][1], sides[k] * zs[i]) for k, i in enumerate(order)]
    posed = []
    for k, i in enumerate(order):
        x, y = pose(spec, *P[i])
        noise = (rnd.random() - .5) * 0.05 if i >= nb else 0
        posed.append(to_b(x, y, sides[k] * zs[i] + noise))
    back_of = {i: n + k for k, i in enumerate(opened)}
    back_of.update({i: n + len(opened) + (i - nb) for i in range(nb, n)})
    bi = lambda i: back_of.get(i, i)
    faces = [(a, b, c) for a, b, c in T]                       # frente
    faces += [(bi(a), bi(c), bi(b)) for a, b, c in T]           # verso, invertido
    me = bpy.data.meshes.new('roupa'); me.from_pydata([tuple(v) for v in posed], [], faces); me.update()
    ob = bpy.data.objects.new('roupa', me); bpy.context.scene.collection.objects.link(ob)
    ob.shape_key_add(name='Basis')
    key = ob.shape_key_add(name='molde')
    for d_, v in zip(key.data, flat): d_.co = v
    rest = [P[i] for i in order]
    loops = [list(range(nb)), [bi(i) for i in range(nb)]]     # contorno da frente e do verso, em ordem
    print(f'  costura: {nb - len(opened)} vértices; aberturas: {len(opened)}', flush=True)
    return ob, rest, len(T), loops

def bezier_tube(name, pts, r):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts): p.co = (*v, 1)
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
    return ob

HANGER_R, HANGER_DROP = 0.56, 1.4

def shoulder_y(spec, x):
    (ax, ay), (bx, by) = spec['shoulder']
    x = abs(x)
    return ay if x <= ax else ay + (by - ay) * (x - ax) / (bx - ax)

def hanger_curve(spec):
    """Braço direito do cabide (curva quadrática a, c, b em cm): acompanha a costura do ombro 1,4 cm por dentro.
    Vai no JSON para o three.js desenhar exatamente o cabide em que a peça foi assentada."""
    tx = spec['tip'][0]
    a = (0.4, 0.4); b = (tx, shoulder_y(spec, tx) - HANGER_DROP)
    mid = (tx * 0.5, shoulder_y(spec, tx * 0.5) - HANGER_DROP)
    c = (2 * mid[0] - 0.5 * (a[0] + b[0]), 2 * mid[1] - 0.5 * (a[1] + b[1]))
    return a, c, b

def hanger(spec):
    """Os braços do cabide como objeto de colisão (o mesmo raio do cabide de madeira de pieces.ts)."""
    a, c, b = hanger_curve(spec); obs = []
    for k in (-1, 1):
        pts = [to_b(k * p[0], p[1], 0) for p in qcurve(a, c, b, 24)]
        obs.append(bezier_tube('cabide', pts, HANGER_R * M * 1.08))
    meshes = []
    for ob in obs:
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        mo = bpy.data.objects.new('cabide', me); bpy.context.scene.collection.objects.link(mo)
        bpy.data.objects.remove(ob)
        mo.modifiers.new('col', 'COLLISION'); mo.collision.thickness_outer = 0.002; mo.collision.cloth_friction = 20
        meshes.append(mo)
    return meshes

def pin_group(ob, rest, spec, width=1.5, reach=None):
    """Prende só a costura do ombro perto do pescoço; dali até a ponta a peça se apoia no cabide (colisão)
    e o que passa da ponta cai — é daí que saem as dobras diagonais do ombro."""
    vg = ob.vertex_groups.new(name='pino')
    (ax, ay), (bx, by) = spec['shoulder']
    reach = reach or spec['tip'][0] - 1.5   # a costura do ombro fica presa sobre todo o cabide
    t = (reach - ax) / (bx - ax); ex, ey = reach, ay + (by - ay) * t
    for i, (x, y) in enumerate(rest):
        d = min(seg_dist((x, y), (ax, ay), (ex, ey)), seg_dist((x, y), (-ax, ay), (-ex, ey)))
        if d < width: vg.add([i], 1.0 if d < width * 0.6 else 0.5, 'REPLACE')
    return vg

def cloth(ob, *, mass=0.3, tension=15, bend=0.5, self_col=True, pin='pino', quality=10, pressure=0.0):
    mod = ob.modifiers.new('tecido', 'CLOTH')
    s = mod.settings
    s.quality = quality
    s.mass = mass
    s.air_damping = 6.0   # muito amortecimento: a peça assenta em vez de balançar como pêndulo
    s.tension_stiffness = tension; s.compression_stiffness = tension * 0.4   # malha enruga fácil: pouca resistência a comprimir
    s.shear_stiffness = tension * 0.3
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = 4; s.shear_damping = 4; s.bending_damping = 0.4
    if pin: s.vertex_group_mass = pin; s.pin_stiffness = 1.0
    if ob.data.shape_keys and 'molde' in ob.data.shape_keys.key_blocks: s.rest_shape_key = ob.data.shape_keys.key_blocks['molde']
    if pressure:
        s.use_pressure = True; s.uniform_pressure_force = pressure
    c = mod.collision_settings
    c.collision_quality = 4
    c.distance_min = 0.0025
    c.use_self_collision = self_col
    c.self_distance_min = 0.0022
    c.self_friction = 8
    mod.point_cache.frame_start, mod.point_cache.frame_end = 1, 400
    return mod

def run(sc, frames):
    for f in range(1, frames + 1): sc.frame_set(f)

def baked(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    return [v.co.copy() for v in ev.data.vertices], [tuple(p.vertices) for p in ev.data.polygons]

def relax(cos, faces, iters, k):
    """Suavização laplaciana leve: tira o ruído fino da simulação e os dentes nas costuras, sem mexer nas dobras."""
    n = len(cos); nb = [set() for _ in range(n)]
    for f in faces:
        for a in f:
            for b in f:
                if a != b: nb[a].add(b)
    cur = [c.copy() for c in cos]
    for _ in range(iters):
        nxt = []
        for i, c in enumerate(cur):
            if not nb[i]: nxt.append(c); continue
            m = sum((cur[j] for j in nb[i]), Vector()) / len(nb[i])
            nxt.append(c.lerp(m, k))
        cur = nxt
    return cur

def relax_border(cos, loop, iters, k):
    """Alisa só o contorno (os vértices de `loop`, em ordem): a borda fica limpa, como uma barra costurada,
    sem os dentes que a simulação deixa nas bordas."""
    cur = [c.copy() for c in cos]; m = len(loop)
    for _ in range(iters):
        nxt = cur[:]
        for j in range(m):
            a, b, c = loop[(j - 1) % m], loop[j], loop[(j + 1) % m]
            nxt[b] = cur[b].lerp((cur[a] + cur[c]) * 0.5, k)
        cur = nxt
    return cur

def to_three(v):
    return (v.x / M, v.z / M, -v.y / M)

def breeze(var, frames):
    """Variação de caimento: um sopro curto (lateral e para a frente, sentido conforme a variação) mexe o tecido
    no começo e some na metade da simulação; o resto dos quadros deixa a peça assentar em dobras diferentes."""
    if var == 0: return
    rnd = random.Random(var * 31 + 5)
    bpy.ops.object.effector_add(type='WIND', location=(0, 0, -0.3))
    w = bpy.context.object
    side = 1 if var % 2 else -1
    w.rotation_euler = (math.radians(90 + rnd.uniform(-25, 25)), 0, math.radians(90 * side + rnd.uniform(-35, 35)))
    f = w.field; f.flow = 0.0; f.noise = 0.6; f.seed = var
    end = max(20, frames // 2)
    f.strength = rnd.uniform(1.6, 2.4); f.keyframe_insert('strength', frame=1)
    f.keyframe_insert('strength', frame=end - 15)
    f.strength = 0.0; f.keyframe_insert('strength', frame=end)

def simulate(kind, seed, frames, preview=None, var=0):
    sc = clear()
    spec = tee() if kind == 'tee' else hoodie()
    ob, rest, ntri, loops = shell(spec, 1.1, seed)
    pin_group(ob, rest, spec)
    hanger(spec)
    heavy = kind == 'hoodie'
    cloth(ob, mass=0.4 if heavy else 0.35, tension=24, bend=0.8 if heavy else 0.6)   # algodão encorpado: dobra macia, sem murchar
    breeze(var, frames)
    print(f'[{kind}] {len(ob.data.vertices)} vértices, {len(ob.data.polygons)} triângulos; simulando {frames} quadros…', flush=True)
    run(sc, frames)
    cos, faces = baked(ob)
    cos = relax(cos, faces, 2, 0.45)
    for loop in loops: cos = relax_border(cos, loop, 10, 0.5)
    out = {
        'kind': kind, 'seed': seed, 'hanger': [round(c, 3) for p in hanger_curve(spec) for c in p],
        'rest': [round(c, 1) for p in rest for c in p],
        'pos': [round(c, 1) for v in cos for c in to_three(v)],
        'front': [i for f in faces[:ntri] for i in f],
        'back': [i for f in faces[ntri:] for i in f],
    }
    return out

def render_preview(kind, folder):
    """Prévia rápida (Cycles na CPU, poucas amostras): frente, perfil e 3/4, para conferir o caimento."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = 480, 600
    world = bpy.data.worlds.new('w'); sc.world = world; world.color = (0.18, 0.18, 0.2)
    mat = bpy.data.materials.new('tecido'); mat.diffuse_color = (0.8, 0.78, 0.74, 1)
    mat.use_nodes = True; mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.75, 0.73, 0.69, 1)
    mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    for ob in sc.objects:
        if ob.type == 'MESH':
            ob.data.materials.clear(); ob.data.materials.append(mat)
            for poly in ob.data.polygons: poly.use_smooth = True
    for name, rot, e in (('key', (1.0, 0.0, -0.6), 4.0), ('rim', (1.3, 0, 2.6), 1.2)):
        L = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN')); L.data.energy = e; L.rotation_euler = rot
        sc.collection.objects.link(L)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 0.85
    for name, loc, rot in (('frente', (0, -2, -0.3), (math.pi / 2, 0, 0)), ('perfil', (2, 0, -0.3), (math.pi / 2, 0, math.pi / 2)),
                           ('tres4', (1.4, -1.4, -0.3), (math.pi / 2, 0, math.pi / 4))):
        cam.location = loc; cam.rotation_euler = rot
        sc.render.filepath = os.path.join(folder, f'{kind}-{name}.png')
        bpy.ops.render.render(write_still=True)

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    kinds = [a for a in argv if a in ('tee', 'hoodie')] or ['tee', 'hoodie']
    preview = argv[argv.index('--preview') + 1] if '--preview' in argv else None
    frames = int(argv[argv.index('--frames') + 1]) if '--frames' in argv else 90
    os.makedirs(OUT, exist_ok=True)
    variants = [int(v) for v in argv[argv.index('--var') + 1].split(',')] if '--var' in argv else [0]
    for kind in kinds:
      for var in variants:
        data = simulate(kind, 3 + 17 * var, frames, preview, var)
        name = kind if var == 0 else f'{kind}-{var}'
        path = os.path.join(OUT, f'{name}.json')
        with open(path, 'w') as f: json.dump(data, f, separators=(',', ':'))
        print(f'[{name}] gravado {path} ({os.path.getsize(path) // 1024} KB)', flush=True)
        if preview: render_preview(name, preview)

main()
