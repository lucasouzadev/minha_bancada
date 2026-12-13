import * as THREE from 'three';
import type { CDrop } from './data';
import { canvas, motif, rng, seedOf, type Rnd } from './draw';
import { deformador, modelo, type Modelo } from './modelos';

/**
 * Peças em 3D penduradas num cabide de madeira com gancho cromado.
 *
 * Camiseta e moletom usam, quando carregada, a malha simulada no Blender (tools/roupas/simular.py →
 * public/roupas/<tipo>.json, ver modelos.ts): o tecido de verdade caído no cabide. Estampa, golas, barras e
 * cordões são aplicados por cima dela, a partir do mesmo molde 2D. Sem o arquivo, entra o gerador abaixo.
 *
 * Gerador procedural (fallback):
 * Roupa = dois painéis (frente e verso) com o mesmo contorno, costurados na borda e "inflados" para dentro:
 *   - o contorno vira malha triangular, refinada até as arestas terem ~1,4 cm;
 *   - cada vértice sobe em z pela distância até a borda (perfil de arco: a borda fecha com a tangente certa);
 *   - sobre isso entram as dobras do caimento, radiais a partir do pescoço (é assim que o tecido cai de um cabide),
 *     mais evasê na barra, vinco da manga e bolso;
 *   - a estampa é uma textura planar; as normais saem da própria malha, então as dobras ganham sombra de graça.
 * Unidade: cm. Frente para +z. No modo pendurado a origem é o eixo do trilho; no modo "flat" (dentro da caixa),
 * o centro da peça.
 */
export interface Piece {
  group: THREE.Group;
  /** Gira em torno do cabo do cabide (peça + cabide); o gancho fica no trilho. */
  spin: THREE.Group;
  size: THREE.Vector3;
  /** Da origem (eixo do trilho) até o ponto mais baixo, em cm. */
  height: number;
  /** Largura da peça de frente, em cm. */
  width: number;
  /** Silhueta de frente, nas coordenadas do group (para a sombra na parede). */
  shadow: [number, number][];
  /** Silhueta apagada (peça que falta) ou cores reais. */
  setGhost(on: boolean): void;
  dispose(): void;
}
export interface PieceOpts {
  /** Com cabide e gancho (padrão). `false`: a peça sozinha, centrada, para ir dentro da caixa. */
  hung?: boolean;
  /** Resolução da estampa, px por cm. */
  ppc?: number;
}

type P2 = [number, number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* ---------- contorno ---------- */

function qcurve(a: P2, c: P2, b: P2, n: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  return out;
}
/** Troca cada quina por um arco curto: a roupa não tem ponta viva. */
function roundCorners(pts: P2[], r: number): P2[] {
  const out: P2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const la = dist(p, a), lb = dist(p, b);
    const ra = Math.min(r, la / 2.4), rb = Math.min(r, lb / 2.4);
    if (ra < 0.05 || rb < 0.05) { out.push(p); continue; }
    const pa: P2 = [p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra];
    const pb: P2 = [p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb];
    out.push(...qcurve(pa, p, pb, 3));
  }
  return out;
}
const mirrorX = (p: P2): P2 => [-p[0], p[1]];

/** Contorno completo a partir da metade direita (do ombro até o centro da barra) e do decote. */
function closeContour(neckR: P2, right: P2[], scoop: P2[]): P2[] {
  const left = right.slice(0, -1).reverse().map(mirrorX);
  return [neckR, ...right, ...left, mirrorX(neckR), ...scoop.slice(1, -1)];
}

/* ---------- malha ---------- */

interface Mesh2D { P: P2[]; T: [number, number, number][]; D: number[]; }

/** Ponto dentro do contorno (regra par-ímpar). */
function inside(c: P2[], x: number, y: number) {
  let r = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [xi, yi] = c[i], [xj, yj] = c[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}
function distTo(c: P2[], x: number, y: number) {
  let best = Infinity;
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l2, 0, 1);
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
  }
  return best;
}

/** Bowyer–Watson: simples e suficiente para ~1.500 pontos (as peças são pequenas). */
function delaunay(P: P2[]): [number, number, number][] {
  const n = P.length;
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const M = 30 * Math.max(x1 - x0, y1 - y0, 1), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // microdeslocamento só para a triangulação: pontos colineares da borda não geram triângulos degenerados
  const V: P2[] = P.map(([x, y], i) => [x + Math.sin(i * 12.9898) * 1e-4, y + Math.sin(i * 78.233) * 1e-4]);
  V.push([cx - M, cy - M], [cx + M, cy - M], [cx, cy + M]);
  const tri: number[] = [], cc: number[] = [];
  const add = (a: number, b: number, c: number) => {
    const [ax, ay] = V[a], [bx, by] = V[b], [qx, qy] = V[c];
    const d = 2 * (ax * (by - qy) + bx * (qy - ay) + qx * (ay - by)) || 1e-12;
    const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = qx * qx + qy * qy;
    const ux = (a2 * (by - qy) + b2 * (qy - ay) + c2 * (ay - by)) / d, uy = (a2 * (qx - bx) + b2 * (ax - qx) + c2 * (bx - ax)) / d;
    tri.push(a, b, c); cc.push(ux, uy, (ax - ux) * (ax - ux) + (ay - uy) * (ay - uy));
  };
  add(n, n + 1, n + 2);
  const order = P.map((_, i) => i).sort((i, j) => P[i][1] - P[j][1] || P[i][0] - P[j][0]);   // pontos vizinhos em sequência: cavidades pequenas
  for (const i of order) {
    const [px, py] = V[i];
    const bad: number[] = [];
    for (let t = 0, m = cc.length / 3; t < m; t++) {
      const dx = px - cc[t * 3], dy = py - cc[t * 3 + 1];
      if (dx * dx + dy * dy < cc[t * 3 + 2]) bad.push(t);
    }
    const edges = new Map<number, [number, number, number]>();
    for (const t of bad) for (const [u, v] of [[tri[t * 3], tri[t * 3 + 1]], [tri[t * 3 + 1], tri[t * 3 + 2]], [tri[t * 3 + 2], tri[t * 3]]]) {
      const k = u < v ? u * 100003 + v : v * 100003 + u, e = edges.get(k);
      if (e) e[2]++; else edges.set(k, [u, v, 1]);
    }
    for (let q = bad.length - 1; q >= 0; q--) {   // remove de trás para a frente: troca com o último
      const t = bad[q], last = cc.length / 3 - 1;
      if (t !== last) { for (let k = 0; k < 3; k++) { tri[t * 3 + k] = tri[last * 3 + k]; cc[t * 3 + k] = cc[last * 3 + k]; } }
      tri.length -= 3; cc.length -= 3;
    }
    for (const [u, v, c] of edges.values()) if (c === 1) add(u, v, i);
  }
  const out: [number, number, number][] = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
    if (a >= n || b >= n || c >= n) continue;
    const area = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[c][0] - P[a][0]) * (P[b][1] - P[a][1]);
    out.push(area > 0 ? [a, b, c] : [a, c, b]);
  }
  return out;
}

/**
 * Malha do contorno: pontos na borda (<= 0,55·h), anéis paralelos à borda onde o perfil de arco muda rápido
 * e uma grade com jitter no miolo; triangulação de Delaunay e descarte do que cai fora do contorno.
 * Dá triângulos bem formados (~2 mil por painel), em vez dos leques finos de uma triangulação só de borda.
 */
function mesh2d(contourIn: P2[], h: number): Mesh2D {
  const sp = h * 0.55;
  const contour: P2[] = [];
  for (let i = 0; i < contourIn.length; i++) {
    const a = contourIn[i], b = contourIn[(i + 1) % contourIn.length], n = Math.max(1, Math.ceil(dist(a, b) / sp));
    for (let k = 0; k < n; k++) contour.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const P: P2[] = contour.map((p) => [...p] as P2);
  const cell = h * 0.5, hash = new Map<string, number[]>();
  const hk = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  const put = (i: number) => { const k = hk(P[i][0], P[i][1]); (hash.get(k) ?? hash.set(k, []).get(k)!).push(i); };
  const free = (x: number, y: number, r: number) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), reach = Math.ceil(r / cell);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (const q of hash.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(P[q][0] - x, P[q][1] - y) < r) return false;
    return true;
  };
  P.forEach((_, i) => put(i));
  let area = 0;
  for (let i = 0; i < contour.length; i++) { const a = contour[i], b = contour[(i + 1) % contour.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sgn = area > 0 ? 1 : -1;   // contorno anti-horário: o interior fica à esquerda de cada aresta
  const nrm = contour.map((_p, i) => {
    const a = contour[(i + contour.length - 1) % contour.length], b = contour[(i + 1) % contour.length];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    return [(-ty / l) * sgn, (tx / l) * sgn] as P2;
  });
  for (const [dd, gap] of [[h * 0.55, h * 0.5], [h * 1.2, h * 0.6], [h * 2.1, h * 0.7]] as const) {
    contour.forEach((p, i) => {
      const x = p[0] + nrm[i][0] * dd, y = p[1] + nrm[i][1] * dd;
      if (!inside(contour, x, y) || distTo(contour, x, y) < dd * 0.7 || !free(x, y, gap)) return;
      P.push([x, y]); put(P.length - 1);
    });
  }
  const bb = boxOf(contour), rnd = rng(11);
  for (let y = bb.y0, r = 0; y <= bb.y1; y += h * 0.866, r++) {
    for (let x = bb.x0 + (r % 2 ? h / 2 : 0); x <= bb.x1; x += h) {
      const px = x + (rnd() - 0.5) * h * 0.4, py = y + (rnd() - 0.5) * h * 0.4;
      if (!inside(contour, px, py) || distTo(contour, px, py) < h * 2.5 || !free(px, py, h * 0.8)) continue;
      P.push([px, py]); put(P.length - 1);
    }
  }
  // tudo o que a triangulação ligou por fora do contorno (entalhes, axila) sai: centroide e pontos médios das arestas dentro
  const nb = contour.length, gap = (i: number, j: number) => { const d = Math.abs(i - j); return Math.min(d, nb - d); };
  const T = delaunay(P).filter(([a, b, c]) => {
    // triângulo só de borda ligando trechos distantes do contorno = cunha achatada nos entalhes
    if (c < nb && b < nb && a < nb && Math.max(gap(a, b), gap(b, c), gap(c, a)) > 2) return false;
    const A = P[a], B = P[b], C = P[c];
    return inside(contour, (A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3)
      && inside(contour, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2) && inside(contour, (B[0] + C[0]) / 2, (B[1] + C[1]) / 2) && inside(contour, (C[0] + A[0]) / 2, (C[1] + A[1]) / 2);
  });
  return { P, T, D: P.map(([x, y]) => distTo(contour, x, y)) };
}

interface Box { x0: number; x1: number; y0: number; y1: number; w: number; h: number; }
const boxOf = (c: P2[]): Box => {
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
};

type Field = (x: number, y: number, d: number, side: 1 | -1) => number;

function panel(m: Mesh2D, box: Box, field: Field, side: 1 | -1, z0 = 0) {
  const n = m.P.length, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [x, y] = m.P[i], u = (x - box.x0) / box.w;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z0 + side * field(x, y, m.D[i], side);
    uv[i * 2] = side > 0 ? u : 1 - u; uv[i * 2 + 1] = (y - box.y0) / box.h;
  }
  const idx: number[] = [];
  for (const [a, b, c] of m.T) side > 0 ? idx.push(a, b, c) : idx.push(a, c, b);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ---------- molde de cada tipo ---------- */

interface Spec {
  contour: P2[];
  /** Linha do decote (onde vai a gola). */
  neck: P2[];
  /** Barras enroladas (bainha, punho): [pontos, raio]. */
  hems: [P2[], number][];
  /** Costuras desenhadas na estampa. */
  seams: P2[][];
  print: { at: P2; size: number };
  /** Y da barra. */
  bottom: number;
  field: Field;
  /** Ponta do ombro (para o cabide) e altura do pescoço. */
  hangerTip: P2;
  /** Peça de apoio extra (capuz, cordões, bolso): desenhada na estampa e/ou modelada. */
  extras?: (ctx: { group: THREE.Group; fabric: THREE.Material; field: Field; mats: THREE.Material[]; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[]; warp?: (x: number, y: number) => THREE.Vector3; model?: Modelo; hung?: boolean }) => void;
  pocket?: P2[];
  cuffs?: P2[][];
  /** Faixas de ribana na barra: [x0, y0, x1, y1] em cm. */
  rib?: [number, number, number, number][];
  hoodLining?: boolean;
}

function dobras(rnd: Rnd) {
  const fan = 6.4 + rnd() * 2.6, ph = rnd() * 6.28, ph2 = rnd() * 6.28, lean = (rnd() - 0.5) * 0.35;
  return (x: number, y: number, bottom: number, side: 1 | -1, amp: number) => {
    const t = clamp(-y / -bottom, 0, 1);
    // as dobras saem do pescoço em leque: ângulo medido a partir de um ponto logo acima do cabide
    const ang = Math.atan2(x, 6 - y) + lean * t;
    const a = amp * (0.1 + 0.9 * smooth(0.06, 0.95, t)) * (side > 0 ? 1 : 0.8);
    return a * (0.62 * Math.sin(ang * fan + ph * side) + 0.38 * Math.sin(ang * fan * 2.15 + ph2 + t * 1.3));
  };
}

function teeSpec(d: CDrop): Spec {
  // camiseta oversized: corpo quadrado, ombro caído, manga curta e larga em diagonal, gola careca rasa, barra reta
  // (o mesmo molde de tools/roupas/simular.py)
  const rnd = rng(seedOf(d.id + 'molde'));
  const drape = dobras(rnd);
  const neckR: P2 = [8.6, 0];
  const bottom = -67.6;
  const hemPts = qcurve([25.6, -67.0], [13, -67.7], [0, bottom], 8);
  const right: P2[] = [[27.0, -5.6], [35.5, -15.5], [31.0, -23.5], [25.3, -24.0], ...hemPts];
  const scoop = qcurve(mirrorX(neckR), [0, -14], neckR, 16);
  const contour = roundCorners(closeContour(neckR, right, scoop), 1.4);
  const T0 = 3.0, R = 7.5;
  const field: Field = (x, y, dd, side) => {
    const t = clamp(-y / -bottom, 0, 1), s = clamp(dd / R, 0, 1);
    const prof = Math.sqrt(1 - (1 - s) * (1 - s));
    const mask = smooth(0, 4.5, dd);
    return T0 * (1 - 0.34 * t) * prof + drape(x, y, bottom, side, 1.9) * mask;
  };
  const sym = (l: P2[]) => [l, l.map(mirrorX)];
  return {
    contour, neck: scoop, bottom, field, hangerTip: [21.0, -3.8],
    // barra e punho planos, só com a costura dupla (sem o tubo enrolado de antes)
    hems: [],
    seams: [
      ...sym([[9.0, -0.9], [26.6, -6.2]]),                          // ombro
      ...sym([[26.4, -6.8], [25.0, -23.2]]),                        // cava do ombro caído
      ...sym([[34.3, -16.4], [30.1, -22.6]]), ...sym([[33.6, -17.3], [29.5, -22.4]]),   // barra da manga
      [[-25.3, -65.0], [-12, -65.6], [0, -65.7], [12, -65.6], [25.3, -65.0]],
      [[-25.3, -65.8], [-12, -66.4], [0, -66.5], [12, -66.4], [25.3, -65.8]],
    ],
    print: { at: [0, -22], size: d.motif === 'word' ? 34 : 28 },
  };
}

function hoodieSpec(d: CDrop): Spec {
  const rnd = rng(seedOf(d.id + 'molde'));
  const drape = dobras(rnd);
  const neckR: P2 = [8.6, 0.6];
  const bottom = -66;
  const hemPts = qcurve([23.4, -64.6], [12, -67], [0, bottom], 8);
  // manga solta do corpo por uma fenda abaixo da axila (o mesmo molde de tools/roupas/simular.py)
  const right: P2[] = [[25.0, -7.0], [30.0, -26.0], [32.0, -58.5], [25.8, -59.6], [24.9, -27.4], [23.7, -27.8], [23.6, -64.0], ...hemPts];
  const scoop = qcurve(mirrorX(neckR), [0, -20], neckR, 18);
  const contour = roundCorners(closeContour(neckR, right, scoop), 1.6);
  const T0 = 3.9, R = 8;
  const crease = (x: number, y: number) => {
    // vinco onde a manga encosta no corpo: da axila (23,-27) ao canto do punho (25,-60.8)
    const cx = 23 + ((-y - 27) / 33.8) * 2.0;
    return Math.abs(x) - cx;
  };
  const pocket = (x: number, y: number) => {
    const w = 12.4 + (-y - 42) * 0.14;
    const inX = 1 - smooth(w - 1.6, w, Math.abs(x)), inY = smooth(-43.5, -42, y) * 0 + smooth(-43.2, -41.8, y) * (1 - smooth(-57, -55.5, y));
    return inX * inY;
  };
  const field: Field = (x, y, dd, side) => {
    const t = clamp(-y / -bottom, 0, 1), s = clamp(dd / R, 0, 1);
    const prof = Math.sqrt(1 - (1 - s) * (1 - s));
    const mask = smooth(0, 5, dd);
    let z = T0 * (1 - 0.3 * t) * prof + (drape(x, y, bottom, side, 2.1) + 1.1 * smooth(0.78, 1, t)) * mask;
    if (y < -24 && y > -61.5) {
      const c = crease(x, y);
      z += (-1.5 * Math.exp(-Math.pow(c / 1.0, 2)) + 0.9 * smooth(-0.2, 2.5, c)) * mask;   // vinco + manga sobre o corpo
    }
    if (side > 0) z += 0.65 * pocket(x, y) * mask;
    return z;
  };
  const cord = (k: number): P2[] => [[k * 3.4, -10.5], [k * 3.8, -17], [k * 3.6, -26]];
  return {
    contour, neck: scoop, bottom, field, hangerTip: [23.6, -6.3], hoodLining: true,
    // punhos e barra em ribana (na textura), como num moletom de verdade: sem tubo enrolado
    hems: [],
    rib: [[-23.6, -60.4, 23.6, -67]],
    seams: [
      [[9.2, -0.6], [24.5, -7.6]], [[-9.2, -0.6], [-24.5, -7.6]],
      [[23.2, -9], [22.9, -26]], [[-23.2, -9], [-22.9, -26]],
      [[-23, -62.2], [0, -63.4], [23, -62.2]],
    ],
    pocket: [[-11.6, -42.5], [11.6, -42.5], [13.8, -56.5], [-13.8, -56.5]],
    cuffs: [[[31.8, -54.6], [25.6, -55.6]], [[-31.8, -54.6], [-25.6, -55.6]]],
    print: { at: [0, d.motif === 'dragon' || d.motif === 'branches' ? -32 : -29], size: d.motif === 'dragon' || d.motif === 'branches' ? 42 : 24 },
    extras({ group, fabric, field: f, mats, geos, meshes, warp, model, hung }) {
      // cordões do capuz, sobre o tecido
      const cordMat = new THREE.MeshStandardMaterial({ color: d.color < '#7' ? '#e6e3dc' : '#cfcbc2', roughness: 0.75 });
      const tipMat = new THREE.MeshStandardMaterial({ color: '#9a9aa2', roughness: 0.3, metalness: 0.85 });
      mats.push(cordMat, tipMat);
      for (const k of [-1, 1]) {
        const path = cord(k).map(([x, y]) => (warp ? warp(x, y).add(new THREE.Vector3(0, 0, 0.55)) : new THREE.Vector3(x, y, f(x, y, 12, 1) + 0.55)));
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 16, 0.34, 8); geos.push(geo);
        const tg = new THREE.CylinderGeometry(0.42, 0.42, 1.8, 10); geos.push(tg);
        const tip = new THREE.Mesh(tg, tipMat); const [lx, ly, lz] = [path[2].x, path[2].y - 0.6, path[2].z];
        tip.position.set(lx, ly, lz);
        group.add(new THREE.Mesh(geo, cordMat), tip);
      }
      // capuz caído atrás do pescoço: outro painel, mais escuro por dentro, escondido atrás da frente
      const hood = roundCorners([[-11.5, -9], [-13.4, 0], [-10.4, 5.6], [0, 8.2], [10.4, 5.6], [13.4, 0], [11.5, -9], [0, -12]], 2.4);
      const hm = mesh2d(hood, 1.8), hb = boxOf(hood);
      const hf: Field = (x, _y, dd, side) => 3.2 * Math.sqrt(1 - Math.pow(1 - clamp(dd / 6, 0, 1), 2)) + 0.8 * Math.sin(x * 0.7 + side) * smooth(0, 3, dd);
      const hm1 = new THREE.MeshStandardMaterial({ color: new THREE.Color(d.color).multiplyScalar(0.82), roughness: 0.95, side: THREE.DoubleSide });
      mats.push(hm1);
      if (warp) {
        // com o corpo simulado: capuz como uma casca lisa atrás da nuca (só o alto aparece acima do decote),
        // apoiada nas costas — achatada na frente, mais cheia atrás, com a borda de baixo afinando
        const g = new THREE.SphereGeometry(1, 48, 24); geos.push(g);
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          p.setXYZ(i, x * 10.5 * (1 - 0.2 * Math.max(0, -y)), y * 9.5, z * (z > 0 ? 2.6 : 4.0));
        }
        g.computeVertexNormals();
        const back = warp(0, -4);   // superfície das costas na altura da nuca
        // sem cabide (deitado na caixa) o capuz não fica em pé: desce para trás do decote
        const mesh = new THREE.Mesh(g, hm1); mesh.position.set(0, hung ? -6.2 : -8.5, Math.min(back.z, 0) - 3.6);
        mesh.rotation.x = -0.62;   // deitado para trás, apoiado nas costas: de lado vira um volume atrás da nuca mesh.userData.ghost = true; group.add(mesh); meshes.push(mesh);
        void model;
        return;
      }
      const hg = panel(hm, hb, hf, 1, -4.6); geos.push(hg);
      const hbk = panel(hm, hb, hf, -1, -4.6); geos.push(hbk);
      for (const g of [hg, hbk]) { const mesh = new THREE.Mesh(g, hm1); mesh.userData.ghost = true; group.add(mesh); meshes.push(mesh); }
      void fabric;
    },
  };
}

/* ---------- textura ---------- */

function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let weaveTex: THREE.CanvasTexture | null = null;
/** Trama fina de malha, compartilhada: vira relevo (bump) no tecido. */
function weave() {
  if (weaveTex) return weaveTex;
  const { c, g } = canvas(96, 96), rnd = rng(7);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 96, 96);
  for (let y = 0; y < 96; y += 3) { g.fillStyle = y % 6 ? 'rgba(255,255,255,.28)' : 'rgba(0,0,0,.28)'; g.fillRect(0, y, 96, 1.5); }
  for (let i = 0; i < 700; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.12)'; g.fillRect(rnd() * 96, rnd() * 96, 1.4, 1.4); }
  weaveTex = new THREE.CanvasTexture(c);
  weaveTex.wrapS = weaveTex.wrapT = THREE.RepeatWrapping; weaveTex.anisotropy = 4;
  return weaveTex;
}

function stitch(g: CanvasRenderingContext2D, line: P2[], X: (x: number) => number, Y: (y: number) => number, ppc: number, color: string) {
  g.save(); g.strokeStyle = color; g.lineWidth = ppc * 0.09; g.setLineDash([ppc * 0.5, ppc * 0.32]); g.lineCap = 'round';
  g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.restore();
}

function frontPrint(d: CDrop, s: Spec, box: Box, ppc: number) {
  const { c, g } = canvas(box.w * ppc, box.h * ppc);
  const X = (x: number) => (x - box.x0) * ppc, Y = (y: number) => (box.y1 - y) * ppc;
  g.fillStyle = d.color; g.fillRect(0, 0, c.width, c.height);
  const dark = d.color < '#7';
  const rnd = rng(seedOf(d.id));
  // desbotado leve no peito e mais escuro embaixo: tecido de verdade não é chapado
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, dark ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(0,0,0,.07)');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  const seam = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.13)';
  for (const l of s.seams) stitch(g, l, X, Y, ppc, seam);
  if (s.pocket) {
    g.save(); g.strokeStyle = dark ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.26)'; g.lineWidth = ppc * 0.16; g.lineJoin = 'round';
    g.beginPath(); s.pocket.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.stroke();
    g.restore();
  }
  ribbing(g, s, X, Y, ppc, dark);
  motif(g, d.motif, X(s.print.at[0]), Y(s.print.at[1]), s.print.size * ppc, d.ink, d.accent, d.color, rnd);
  // etiqueta de lavagem dentro da gola não aparece; no peito, um pequeno rótulo bordado só nas camisetas
  return tex(c);
}
/** Ribana: canelado fino (linhas claras e escuras alternadas) na barra e nos punhos, um pouco mais escuro. */
function ribbing(g: CanvasRenderingContext2D, s: Spec, X: (x: number) => number, Y: (y: number) => number, ppc: number, dark: boolean) {
  const hi = dark ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.5)', lo = dark ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.13)';
  g.save(); g.lineWidth = ppc * 0.16;
  for (const [x0, y0, x1, y1] of s.rib ?? []) {
    g.fillStyle = dark ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.05)'; g.fillRect(Math.min(X(x0), X(x1)), Y(y0), Math.abs(X(x1) - X(x0)), Y(y1) - Y(y0));
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 0.45) {
      g.strokeStyle = Math.round(x / 0.45) % 2 ? hi : lo; g.beginPath(); g.moveTo(X(x), Y(y0)); g.lineTo(X(x), Y(y1)); g.stroke();
    }
    g.strokeStyle = lo; g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y0)); g.stroke();
  }
  for (const cf of s.cuffs ?? []) {   // punho canelado: segue a inclinação do punho
    const [[ax, ay], [bx, by]] = cf, n = Math.round(Math.hypot(bx - ax, by - ay) / 0.45);
    for (let i = 0; i <= n; i++) {
      const t = i / n; g.strokeStyle = i % 2 ? hi : lo;
      g.beginPath(); g.moveTo(X(ax + (bx - ax) * t), Y(ay + (by - ay) * t)); g.lineTo(X(ax + (bx - ax) * t + (ax > 0 ? 0.3 : -0.3)), Y(ay + (by - ay) * t - 5)); g.stroke();
    }
  }
  g.restore();
}

function backPrint(d: CDrop, s: Spec, box: Box, ppc: number) {
  const { c, g } = canvas(box.w * ppc, box.h * ppc);
  const X = (x: number) => (box.x1 - x) * ppc, Y = (y: number) => (box.y1 - y) * ppc;   // visto por trás: x espelhado
  g.fillStyle = d.color; g.fillRect(0, 0, c.width, c.height);
  const dark = d.color < '#7';
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, 'rgba(0,0,0,.0)'); gr.addColorStop(1, 'rgba(0,0,0,.1)');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  const seam = dark ? 'rgba(255,255,255,.11)' : 'rgba(0,0,0,.12)';
  for (const l of s.seams) stitch(g, l, X, Y, ppc, seam);
  ribbing(g, s, X, Y, ppc, dark);
  // etiqueta
  g.fillStyle = dark ? 'rgba(235,232,224,.85)' : 'rgba(40,40,44,.7)'; g.fillRect(X(2.3), Y(-4.2), 4.6 * ppc, 3.2 * ppc);
  const bk = d.kind === 'hoodie' ? 0 : 1;
  if (bk) motif(g, d.motif, X(0), Y(-15), 10 * ppc, d.ink, d.accent, d.color, rng(seedOf(d.id + 'verso')));
  return tex(c);
}

/* ---------- cabide e gancho ---------- */

const WOOD = '#a0592f';   // madeira clara e quente, como o cabide da referência
const RAIL_R = 0.9, WIRE = 0.3, RH = RAIL_R + WIRE + 0.08;
/** Do eixo do trilho até o ombro da peça (a roupa começa abaixo do cabide). */
const DROP = 6.6;

function hook(mats: THREE.Material[], geos: THREE.BufferGeometry[]) {
  const m = new THREE.MeshStandardMaterial({ color: '#dfe0e4', metalness: 1, roughness: 0.22 }); mats.push(m);
  const path: THREE.Vector3[] = [new THREE.Vector3(0, -5.4, 0), new THREE.Vector3(0, -2.4, 0), new THREE.Vector3(0, -0.4, 0)];
  for (let i = 0; i <= 16; i++) { const th = (i / 16) * Math.PI; path.push(new THREE.Vector3(0, RH * Math.sin(th), -RH + RH * Math.cos(th))); }
  path.push(new THREE.Vector3(0, -1.2, -2 * RH));
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'centripetal'), 56, WIRE, 8); geos.push(geo);
  return new THREE.Mesh(geo, m);
}

function hanger(mats: THREE.Material[], geos: THREE.BufferGeometry[], tip: P2, curve?: Modelo['hanger']) {
  const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.38, metalness: 0.05 }); mats.push(wood);
  const metal = new THREE.MeshStandardMaterial({ color: '#c8c9ce', metalness: 1, roughness: 0.3 }); mats.push(metal);
  const g = new THREE.Group();
  for (const k of [-1, 1]) {
    // com modelo simulado: o mesmo braço em que a peça assentou (passa por dentro dos ombros)
    const [a, c, b] = curve ?? [[0.4, 1.7], [tip[0] * 0.5, 1.1 + tip[1] * 0.18], [tip[0], tip[1] + 0.1]];
    const end = new THREE.Vector3(k * b[0], b[1], 0);
    const arm = new THREE.QuadraticBezierCurve3(new THREE.Vector3(k * a[0], a[1], 0), new THREE.Vector3(k * c[0], c[1], 0), end);
    const geo = new THREE.TubeGeometry(arm, 20, 0.56, 10); geos.push(geo);
    const cap = new THREE.SphereGeometry(0.56, 12, 8); geos.push(cap);
    const e = new THREE.Mesh(cap, wood); e.position.copy(end);
    g.add(new THREE.Mesh(geo, wood), e);
  }
  const nb = new THREE.CylinderGeometry(0.8, 0.9, 2.6, 16); geos.push(nb);
  const block = new THREE.Mesh(nb, wood); block.position.set(0, 1.0, 0); g.add(block);
  const sv = new THREE.CylinderGeometry(0.42, 0.42, 1.6, 12); geos.push(sv);
  const swivel = new THREE.Mesh(sv, metal); swivel.position.set(0, 2.9, 0); g.add(swivel);
  return g;
}

/* ---------- boné ---------- */

function capParts(d: CDrop, mats: THREE.Material[], geos: THREE.BufferGeometry[], texs: THREE.Texture[]) {
  const R = 9.4, Hc = 10.6;
  const W = 1024, H = 512;
  const { c, g } = canvas(W, H);
  g.fillStyle = d.color; g.fillRect(0, 0, W, H);
  const dark = d.color < '#7';
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(0,0,0,.12)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 6 gomos; a frente fica no meio de um gomo (u = 0,5 na copa torneada)
  const seamX = (i: number) => ((0.5 + 1 / 12 + i / 6) % 1) * W;
  g.strokeStyle = dark ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.22)'; g.lineWidth = 3; g.setLineDash([9, 7]);
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(seamX(i), 0); g.lineTo(seamX(i), H); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = dark ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.3)';
  for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(seamX(i) + 14, H * 0.2, 5, 0, 6.3); g.fill(); }
  motif(g, d.motif, W * 0.5, H * 0.56, 130, d.ink, d.accent, d.color, rng(seedOf(d.id)));
  const map = tex(c); texs.push(map);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide, bumpMap: weave(), bumpScale: 0.5 }); mats.push(mat);
  // copa: perfil quase vertical nas laterais e redondo no topo (superelipse), em vez de meia esfera
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; prof.push(new THREE.Vector2(R * Math.pow(Math.max(0, 1 - Math.pow(t, 2.5)), 1 / 2.5), Hc * t)); }
  const crown = new THREE.LatheGeometry(prof, 72, Math.PI, Math.PI * 2); geos.push(crown);
  const dome = new THREE.Mesh(crown, mat); dome.scale.set(0.97, 1, 1.1);
  // aba curva, presa na frente da copa e caindo nas pontas
  const bw = R * 0.94, bl = R * 0.98;
  const bs = new THREE.Shape();
  bs.moveTo(-bw, 0); bs.bezierCurveTo(-bw * 1.1, bl * 0.75, -bw * 0.5, bl, 0, bl); bs.bezierCurveTo(bw * 0.5, bl, bw * 1.1, bl * 0.75, bw, 0);
  bs.quadraticCurveTo(0, bl * 0.14, -bw, 0);
  const bg = new THREE.ExtrudeGeometry(bs, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 40 });
  bg.rotateX(Math.PI / 2);
  const bp = bg.getAttribute('position');
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i); bp.setY(i, bp.getY(i) - 0.03 * x * x * (0.35 + z / bl) - 0.05 * z * z * 0.5); }
  bg.computeVertexNormals(); geos.push(bg);
  const brimMat = new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.8, bumpMap: weave(), bumpScale: 0.3 }); mats.push(brimMat);
  const brim = new THREE.Mesh(bg, brimMat); brim.position.set(0, 1.1, R * 1.1 - 0.9);
  const btnG = new THREE.SphereGeometry(0.9, 16, 12); geos.push(btnG);
  const button = new THREE.Mesh(btnG, mat); button.position.y = Hc + 0.05; button.scale.y = 0.6;
  const inner = new THREE.Group(); inner.add(dome, brim, button);
  inner.position.y = -Hc;   // o botão do topo fica na origem: é por ele que o boné pende
  dome.userData.ghost = brim.userData.ghost = button.userData.ghost = true;
  return { inner, dome, brim, button, Hc, R };
}

/* ---------- malha simulada ---------- */

/** Frente e verso a partir do modelo do Blender: mesmas posições, UV planar do molde (igual à do procedural). */
function simulated(m: Modelo, box: Box): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const n = m.pos.length / 3;
  const make = (idx: Uint32Array, side: 1 | -1) => {
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const u = (m.rest[i * 2] - box.x0) / box.w;
      uv[i * 2] = side > 0 ? u : 1 - u; uv[i * 2 + 1] = (m.rest[i * 2 + 1] - box.y0) / box.h;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    return g;
  };
  return [make(m.front, 1), make(m.back, -1)];
}
/** Pontos a cada ~1 cm ao longo de uma linha do molde (para os tubos seguirem as ondas do tecido). */
function densify(line: P2[], step = 1): P2[] {
  const out: P2[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], k = Math.max(1, Math.round(dist(a, b) / step));
    for (let j = 1; j <= k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

/* ---------- peça ---------- */

export function buildPiece(d: CDrop, opts: PieceOpts = {}): Piece {
  const hung = opts.hung !== false, ppc = opts.ppc ?? 14;
  const mats: THREE.Material[] = [], geos: THREE.BufferGeometry[] = [], texs: THREE.Texture[] = [], meshes: THREE.Mesh[] = [];
  const hideWhenGhost: THREE.Mesh[] = [];
  const group = new THREE.Group(), spin = new THREE.Group();
  let shadow: [number, number][] = [];
  let width = 0;
  const body = new THREE.Group(); spin.add(body);

  if (d.kind === 'cap') {
    const tilt = 0.2, yb = -DROP - 8;   // y do botão do topo: é por ele que o boné pende
    const { inner, dome, brim, button, R } = capParts(d, mats, geos, texs);
    meshes.push(dome, brim, button);
    const capG = new THREE.Group(); capG.add(inner); capG.rotation.x = tilt; capG.scale.setScalar(1.25);   // o corpo fica um pouco atrás e a aba cai para a frente
    capG.position.set(0, yb, 0);
    body.add(capG);
    if (hung) {
      const len = -5.2 - (yb + 0.3);
      const cm = new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.8 }); mats.push(cm);
      const cg = new THREE.CylinderGeometry(0.16, 0.16, len, 8); geos.push(cg);
      const cordMesh = new THREE.Mesh(cg, cm); cordMesh.position.y = (-5.2 + yb + 0.3) / 2; body.add(cordMesh);
      const ng = new THREE.CylinderGeometry(0.7, 0.7, 1.4, 12); geos.push(ng);
      const nm = new THREE.MeshStandardMaterial({ color: '#c8c9ce', metalness: 1, roughness: 0.3 }); mats.push(nm);
      const neckBlock = new THREE.Mesh(ng, nm); neckBlock.position.y = -5.1; body.add(neckBlock);
    }
    width = R * 3.3;
    const cy = yb - 9.5;
    shadow = [[-R * 1.4, cy + 6], [-R * 0.9, cy + 11], [0, cy + 14], [R * 0.9, cy + 11], [R * 1.4, cy + 6], [R * 1.7, cy - 5], [0, cy - 11], [-R * 1.7, cy - 5]];
  } else {
    const spec = d.kind === 'hoodie' ? hoodieSpec(d) : teeSpec(d);
    const box = boxOf(spec.contour);
    const m = modelo(d.kind, d.n) ? null! : mesh2d(spec.contour, 2.0);
    const fmap = frontPrint(d, spec, box, ppc), bmap = backPrint(d, spec, box, Math.max(5, ppc * 0.5));
    texs.push(fmap, bmap);
    const bump = weave(); const rep = [box.w / 2.6, box.h / 2.6] as const;
    const wv = bump.clone(); wv.needsUpdate = true; wv.repeat.set(rep[0], rep[1]); texs.push(wv);
    // algodão: fosco, com o brilho aveludado de fibra nas bordas que viram para fora da luz (sheen)
    const dark = d.color < '#7';
    const cloth = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({
      roughness: 0.93, bumpMap: wv, bumpScale: 0.5, sheen: dark ? 0.35 : 0.25, sheenRoughness: 0.8,
      sheenColor: new THREE.Color(d.color).lerp(new THREE.Color('#ffffff'), dark ? 0.22 : 0.35), ...o,
    });
    const fabricFront = cloth({ map: fmap });
    const fabricBack = cloth({ map: bmap });
    // avesso: o lado de dentro, visto pelo decote, pelos punhos e pela barra abertos — sem estampa, mais escuro
    const inside = cloth({ color: new THREE.Color(d.color).multiplyScalar(dark ? 1 : 0.8), side: THREE.BackSide, sheen: 0 });
    // barras enroladas: a cor lisa do tecido (o tubo tem UV própria; com a estampa, pegava pedaços do desenho)
    const plain = cloth({ color: d.color });
    mats.push(fabricFront, fabricBack, inside, plain);
    const model = modelo(d.kind, d.n);
    const warp = model ? deformador(model) : undefined;
    const [gf, gb] = model ? simulated(model, box) : [panel(m, box, spec.field, 1), panel(m, box, spec.field, -1)];
    geos.push(gf, gb);
    const front = new THREE.Mesh(gf, fabricFront), back = new THREE.Mesh(gb, fabricBack);
    const inF = new THREE.Mesh(gf, inside), inB = new THREE.Mesh(gb, inside);
    front.userData.ghost = back.userData.ghost = true; meshes.push(front, back);
    const garment = new THREE.Group(); garment.add(front, back, inF, inB);
    mats.push(inside); hideWhenGhost.push(inF, inB);
    // gola canelada (um tubo em volta do decote) e barras enroladas nas costuras
    const trim = cloth({ color: new THREE.Color(d.color).multiplyScalar(d.color < '#7' ? 1.25 : 0.9), roughness: 0.95, bumpScale: 0.8 }); mats.push(trim);
    const lift = (x: number, y: number) => (warp ? warp(x, y) : new THREE.Vector3(x, y, 0));
    const neckPts = spec.neck.map(([x, y]) => lift(x, y));
    const collar = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neckPts), 48, d.kind === 'hoodie' ? 0.95 : 0.55, 8); geos.push(collar);
    const collarMesh = new THREE.Mesh(collar, trim); collarMesh.userData.ghost = true; garment.add(collarMesh); meshes.push(collarMesh);
    for (const [line, r] of spec.hems) {
      const g3 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(densify(line).map(([x, y]) => lift(x, y)), false, 'centripetal'), Math.max(8, line.length * 6), r, 8); geos.push(g3);
      const hm = new THREE.Mesh(g3, r > 0.8 ? trim : plain); hm.userData.ghost = true; garment.add(hm); meshes.push(hm);
    }
    spec.extras?.({ group: garment, fabric: fabricFront, field: spec.field, mats, geos, meshes, warp, model, hung });
    garment.position.y = hung ? -DROP : 0;
    body.add(garment);
    if (hung) {
      const hg = hanger(mats, geos, spec.hangerTip, model?.hanger); hg.position.y = -DROP; body.add(hg);
    }
    width = box.w;
    shadow = spec.contour.map(([x, y]) => { const v = lift(x, y); return [v.x, v.y - (hung ? DROP : 0)] as [number, number]; });
    if (hung) shadow.push([-1.2, -DROP + 3], [-0.6, -0.5], [0.6, -0.5], [1.2, -DROP + 3]);
  }

  if (hung) { group.add(hook(mats, geos)); }
  group.add(spin);

  const sz = new THREE.Box3().setFromObject(group);
  const size = sz.getSize(new THREE.Vector3());
  const height = hung ? -sz.min.y : size.y;
  if (!hung) {   // centrada: é assim que a caixa a encaixa
    const c = sz.getCenter(new THREE.Vector3());
    spin.position.sub(c);
    shadow = shadow.map(([x, y]) => [x - c.x, y - c.y]);
  }

  const real = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  for (const mesh of meshes) real.set(mesh, mesh.material);
  const ghost = new THREE.MeshStandardMaterial({ color: '#c6c6c2', roughness: 1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  mats.push(ghost);
  return {
    group, spin, size, height, width, shadow,
    setGhost(on) { real.forEach((mat, mesh) => { mesh.material = on ? ghost : mat; }); hideWhenGhost.forEach((m) => { m.visible = !on; }); },
    dispose() { geos.forEach((g) => g.dispose()); mats.forEach((mt) => mt.dispose()); texs.forEach((t) => t.dispose()); },
  };
}
