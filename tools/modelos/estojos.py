"""Estojos de jogo e carta em 3D, modelados por código no Blender (rodando sem tela).

    blender --background --factory-startup --python tools/modelos/estojos.py -- \
        [--out public/modelos] [--previa pasta] [--capas pasta]

Unidade: 1 unidade = 1 cm. Eixos do Blender: X largura, Y espessura (a frente fica em -Y), Z altura.
No glTF isso vira Y para cima e a frente em +Z. Cada modelo tem 4 materiais com nome fixo: frente, verso,
lombada e borda. O app troca só o mapa de cor de frente/verso/lombada pela capa de cada jogo.
"""
import bpy, bmesh, sys, os, math
from mathutils import Vector

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(n, d=None): return ARGV[ARGV.index(n) + 1] if n in ARGV else d
AQUI = os.getcwd()
OUT = arg('--out', os.path.join(AQUI, 'public/modelos'))
PREVIA = arg('--previa'); CAPAS = arg('--capas')

# nome: (largura, altura, espessura, raio dos cantos, janela da arte [borda, fundo] ou None, plástico?)
ESTOJOS = {
    'ps2': (13.5, 19.0, 1.4, 0.20, (0.40, 0.06), True),
    'gcn': (12.5, 16.0, 1.8, 0.22, (0.40, 0.06), True),
    'n64': (13.7, 19.0, 4.8, 0.26, None, False),
    'nes': (14.0, 18.5, 3.2, 0.22, None, False),
}
NOMES = ('frente', 'verso', 'lombada', 'borda')

def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def material(nome, cor, rough, caminho=None, plastico=False):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    n = m.node_tree.nodes; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = cor; b.inputs['Roughness'].default_value = rough
    if plastico and 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.08
    if caminho and os.path.exists(caminho):
        t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(caminho)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m

def materiais(kind, plastico, capas):
    papel = (0.86, 0.84, 0.78, 1) if not plastico else (0.04, 0.04, 0.05, 1)   # papelão claro; plástico preto
    rough = 0.38 if plastico else 0.72
    def c(sufixo): return os.path.join(capas, f'{kind}-{sufixo}.jpg') if capas else None
    return [material('frente', (0.7, 0.7, 0.7, 1), rough, c('frente'), plastico),
            material('verso', (0.7, 0.7, 0.7, 1), rough, c('verso'), plastico),
            material('lombada', (0.5, 0.5, 0.5, 1), rough, c('lombada'), plastico),
            material('borda', papel, 0.55 if plastico else 0.8)]

def uv_bbox(bm, f, eixo_u, eixo_v, inv_u=False):
    """Projeção plana da face, esticada para ocupar [0,1]: a arte preenche a janela inteira."""
    uv = bm.loops.layers.uv.verify()
    us = [l.vert.co[eixo_u] for l in f.loops]; vs = [l.vert.co[eixo_v] for l in f.loops]
    u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    for l in f.loops:
        u = (l.vert.co[eixo_u] - u0) / ((u1 - u0) or 1); v = (l.vert.co[eixo_v] - v0) / ((v1 - v0) or 1)
        l[uv].uv = (1 - u if inv_u else u, v)

def estojo(kind, capas):
    w, h, d, r, janela, plastico = ESTOJOS[kind]
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * w, v.co.y * d, v.co.z * h))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=r, segments=3, affect='EDGES', profile=0.5)
    bm.faces.ensure_lookup_table()
    grandes = {}
    for f in bm.faces:
        n = f.normal
        if abs(n.y) > 0.99 and f.calc_area() > 0.4 * w * h: grandes['frente' if n.y < 0 else 'verso'] = f
        if n.x < -0.99 and f.calc_area() > 0.4 * d * h: grandes['lombada'] = f
    miolo = {}
    for nome in ('frente', 'verso'):
        f = grandes[nome]
        if janela:   # janela da arte afundada, com aro de plástico em volta
            res = bmesh.ops.inset_region(bm, faces=[f], thickness=janela[0], depth=-janela[1], use_even_offset=True)
            for g in res['faces']: g.material_index = 3
        miolo[nome] = f
    for f in bm.faces: f.material_index = 3
    for nome, f in miolo.items():
        f.material_index = 0 if nome == 'frente' else 1
        uv_bbox(bm, f, 0, 2, inv_u=(nome == 'verso'))   # verso visto de trás: o X corre ao contrário
    ls = grandes['lombada']; ls.material_index = 2; uv_bbox(bm, ls, 1, 2, inv_u=True)
    bm.verts.ensure_lookup_table()
    me = bpy.data.meshes.new(kind); bm.to_mesh(me); bm.free()
    for f in me.polygons: f.use_smooth = f.material_index == 3 and plastico
    ob = bpy.data.objects.new(kind, me); bpy.context.collection.objects.link(ob)
    for m in materiais(kind, plastico, capas): me.materials.append(m)
    # suaviza só os chanfros (ângulo): faces grandes ficam planas
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40)) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
    return ob

def retangulo_arredondado(w, h, r, seg=6):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts

def carta(capas):
    w, h, e, r = 6.3, 8.8, 0.035, 0.3
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0.0, z)) for x, z in retangulo_arredondado(w, h, r)]
    f = bm.faces.new(vs)
    res = bmesh.ops.extrude_face_region(bm, geom=[f])
    topo = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, e, 0), verts=topo)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    for g in bm.faces:
        g.material_index = 3
        if g.normal.y < -0.99: g.material_index = 0; uv_bbox(bm, g, 0, 2)   # frente: a de y menor (-Y)
        elif g.normal.y > 0.99: g.material_index = 1; uv_bbox(bm, g, 0, 2, inv_u=True)
    if all(g.material_index == 3 for g in bm.faces): raise SystemExit('carta sem frente/verso')
    me = bpy.data.meshes.new('carta'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('carta', me); bpy.context.collection.objects.link(ob)
    def c(s): return os.path.join(capas, f'carta-{s}.jpg') if capas else None
    for m in (material('frente', (.7, .7, .7, 1), 0.35, c('frente'), True), material('verso', (.7, .7, .7, 1), 0.35, c('verso'), True),
              material('lombada', (.9, .9, .9, 1), 0.5), material('borda', (.93, .93, .9, 1), 0.5)): me.materials.append(m)
    return ob

def palco():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 40; sc.cycles.use_denoising = True
    sc.render.resolution_x = sc.render.resolution_y = 560
    w = bpy.data.worlds.new('w'); sc.world = w; w.color = (0.012, 0.012, 0.02)
    for nome, loc, rot, e, cor, tam in (('key', (-14, -22, 18), (1.0, 0.0, -0.5), 9000, (1, .97, .92), 14), ('rim', (18, 14, 10), (1.3, 0, 2.4), 5000, (.55, .6, 1), 12),
                                     ('fill', (14, -18, -4), (1.4, 0, 0.6), 2200, (1, 1, 1), 16)):
        L = bpy.data.objects.new(nome, bpy.data.lights.new(nome, 'AREA')); L.data.energy = e; L.data.color = cor; L.data.size = tam
        L.location = loc; L.rotation_euler = rot; sc.collection.objects.link(L)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 85
    return cam

def fotografar(cam, ob, nome, pasta):
    h = max(ob.dimensions)
    dist = h * 2.5
    for vista, (az, el) in (('frente', (-24, 8)), ('verso', (156, 8)), ('lombada', (-78, 6))):
        a, e = math.radians(az), math.radians(el)
        cam.location = (dist * math.sin(a) * math.cos(e), -dist * math.cos(a) * math.cos(e), dist * math.sin(e))
        d = -cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.render.filepath = os.path.join(pasta, f'{nome}-{vista}.png'); bpy.ops.render.render(write_still=True)

def exportar(ob, caminho):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=caminho, export_format='GLB', use_selection=True, export_image_format='JPEG',
                              export_yup=True, export_apply=True)
    print(f'[{ob.name}] {caminho} ({os.path.getsize(caminho) // 1024} KB)', flush=True)

def main():
    os.makedirs(OUT, exist_ok=True)
    nomes = list(ESTOJOS) + ['carta']
    if PREVIA:
        os.makedirs(PREVIA, exist_ok=True); limpar(); cam = palco()
        for n in nomes:
            ob = carta(CAPAS) if n == 'carta' else estojo(n, CAPAS)
            fotografar(cam, ob, n, PREVIA); bpy.data.objects.remove(ob)
    for n in nomes:   # os .glb saem sem textura: o app põe a capa de cada jogo
        limpar()
        ob = carta(None) if n == 'carta' else estojo(n, None)
        exportar(ob, os.path.join(OUT, f'{n}.glb'))

main()
