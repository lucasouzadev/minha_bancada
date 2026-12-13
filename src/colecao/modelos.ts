import * as THREE from 'three';

/**
 * Malhas simuladas no Blender (tools/roupas/simular.py), servidas em /roupas/<tipo>.json.
 * Cada arquivo traz a posição de repouso no molde 2D (vira a UV da estampa), a posição já assentada no cabide
 * (cm, y para cima, frente para +z), os triângulos da frente e do verso e a curva do cabide usado na simulação.
 * Sem o arquivo (rede, 404), a peça cai no gerador procedural de pieces.ts.
 */
export interface Modelo {
  rest: Float32Array;
  pos: Float32Array;
  front: Uint32Array;
  back: Uint32Array;
  /** Braço direito do cabide: a, c, b (curva quadrática em cm). */
  hanger: [[number, number], [number, number], [number, number]];
}

const cache = new Map<string, Modelo>();
let pending: Promise<void> | null = null;

/** Variações de caimento por tipo (tee.json, tee-1.json, tee-2.json…): a mesma peça cai sempre do mesmo jeito,
 *  mas peças vizinhas no arara não ficam com as dobras idênticas. */
const VARIANTES = 3;

export function modelo(kind: string, n = 0): Modelo | undefined {
  const opts = [0, 1, 2].map((v) => cache.get(v ? `${kind}-${v}` : kind)).filter(Boolean) as Modelo[];
  return opts.length ? opts[((n % opts.length) + opts.length) % opts.length] : undefined;
}

/** Carrega uma vez os modelos dos tipos pedidos; falhas ficam silenciosas (fallback procedural). */
export function carregarModelos(kinds: string[] = ['tee', 'hoodie']): Promise<void> {
  if (pending) return pending;
  const base = import.meta.env.BASE_URL ?? '/';
  const files = kinds.flatMap((k) => Array.from({ length: VARIANTES }, (_, v) => (v ? `${k}-${v}` : k)));
  pending = Promise.all(files.map(async (k) => {
    try {
      const r = await fetch(`${base}roupas/${k}.json`);
      if (!r.ok) return;
      const j = await r.json();
      const h = j.hanger as number[];
      cache.set(k, {
        rest: new Float32Array(j.rest), pos: new Float32Array(j.pos),
        front: new Uint32Array(j.front), back: new Uint32Array(j.back),
        hanger: [[h[0], h[1]], [h[2], h[3]], [h[4], h[5]]],
      });
    } catch { /* sem modelo: usa o procedural */ }
  })).then(() => undefined);
  return pending;
}

/**
 * Leva um ponto do molde 2D para a superfície simulada (frente): acha o triângulo do molde que o contém
 * (ou o mais próximo, para pontos na borda) e interpola as posições 3D com as mesmas coordenadas baricêntricas.
 */
export function deformador(m: Modelo) {
  const { rest, pos, front } = m;
  const nT = front.length / 3;
  // grade espacial dos triângulos do molde, para não varrer todos a cada ponto
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < rest.length; i += 2) { x0 = Math.min(x0, rest[i]); x1 = Math.max(x1, rest[i]); y0 = Math.min(y0, rest[i + 1]); y1 = Math.max(y1, rest[i + 1]); }
  const C = 3, nx = Math.ceil((x1 - x0) / C) + 1, ny = Math.ceil((y1 - y0) / C) + 1;
  const cells: number[][] = Array.from({ length: nx * ny }, () => []);
  for (let t = 0; t < nT; t++) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let k = 0; k < 3; k++) { const v = front[t * 3 + k]; a = Math.min(a, rest[v * 2]); b = Math.max(b, rest[v * 2]); c = Math.min(c, rest[v * 2 + 1]); d = Math.max(d, rest[v * 2 + 1]); }
    for (let i = Math.floor((a - x0) / C); i <= Math.floor((b - x0) / C); i++) for (let j = Math.floor((c - y0) / C); j <= Math.floor((d - y0) / C); j++) cells[j * nx + i].push(t);
  }
  const bary = (t: number, x: number, y: number) => {
    const ia = front[t * 3], ib = front[t * 3 + 1], ic = front[t * 3 + 2];
    const ax = rest[ia * 2], ay = rest[ia * 2 + 1], bx = rest[ib * 2], by = rest[ib * 2 + 1], cx = rest[ic * 2], cy = rest[ic * 2 + 1];
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy) || 1e-9;
    const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
    const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
    return [u, v, 1 - u - v, ia, ib, ic] as const;
  };
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  return (x: number, y: number): THREE.Vector3 => {
    type B = ReturnType<typeof bary>;
    const found: { b: B | null } = { b: null }; let bestErr = Infinity;
    const ci = Math.floor((x - x0) / C), cj = Math.floor((y - y0) / C);
    for (let r = 0; r <= 3 && bestErr > 0; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        for (const t of cells[j * nx + i]) {
          const b = bary(t, x, y), err = Math.max(0, -b[0]) + Math.max(0, -b[1]) + Math.max(0, -b[2]);
          if (err < bestErr) { bestErr = err; found.b = b; }
        }
      }
      if (found.b && bestErr === 0) break;
    }
    const best = found.b;
    if (!best) return new THREE.Vector3(x, y, 0);
    // fora do molde (borda): prende as coordenadas no triângulo
    let [u, v, w] = best; u = Math.max(0, u); v = Math.max(0, v); w = Math.max(0, w); const s = u + v + w || 1;
    return at(best[3]).multiplyScalar(u / s).add(at(best[4]).multiplyScalar(v / s)).add(at(best[5]).multiplyScalar(w / s));
  };
}
