import type { Motif } from './data';

/**
 * Desenhos em canvas, feitos em código (sem imagem externa): papel kraft, traço de caneta e os motivos
 * das peças. O traço "tremido" imita marcador à mão, que é a linguagem das caixas da loja.
 */
type G = CanvasRenderingContext2D;
export type Rnd = () => number;

/** Aleatório com semente: a mesma caixa sai igual toda vez (e no compartilhamento). */
export function rng(seed: number): Rnd {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
  return { c, g: c.getContext('2d')! };
}

export const KRAFT = '#c29669';

/** Papel kraft: cor base, fibras e pintas, com leve escurecido nas bordas. */
export function kraft(g: G, w: number, h: number, rnd: Rnd, base = KRAFT) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 90; i++) {
    const x = rnd() * w, y = rnd() * h, l = 4 + rnd() * 16, a = (rnd() - 0.5) * 0.6;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(90,60,30,.10)' : 'rgba(255,235,200,.10)';
    g.lineWidth = 0.6 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < (w * h) / 700; i++) {
    g.fillStyle = `rgba(60,40,20,${0.08 + rnd() * 0.18})`;
    g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.5 + rnd() * 1.4, 0, Math.PI * 2); g.fill();
  }
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(60,35,10,.22)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
}

/** Linha de marcador: passa duas vezes com tremida leve, pontas redondas. */
export function stroke(g: G, pts: [number, number][], width: number, color: string, rnd: Rnd, wobble = width * 0.25) {
  g.save(); g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.lineWidth = width * (pass ? 0.7 : 1); g.globalAlpha = pass ? 0.55 : 1;
    g.beginPath();
    pts.forEach(([x, y], i) => { const jx = (rnd() - 0.5) * wobble, jy = (rnd() - 0.5) * wobble; i ? g.lineTo(x + jx, y + jy) : g.moveTo(x + jx, y + jy); });
    g.stroke();
  }
  g.restore();
}

/** Letreiro à mão: cada letra com tamanho e giro um pouco diferentes, contorno de marcador por cima. */
export function handLetters(g: G, text: string, x: number, y: number, size: number, color: string, rnd: Rnd, opts: { fill?: boolean; spacing?: number } = {}) {
  g.save(); g.textBaseline = 'alphabetic';
  let cx = x;
  for (const ch of text) {
    const s = size * (0.86 + rnd() * 0.28);
    g.font = `700 ${s}px "Barlow Condensed", system-ui, sans-serif`;
    const w = g.measureText(ch).width;
    g.save(); g.translate(cx + w / 2, y + (rnd() - 0.5) * size * 0.08); g.rotate((rnd() - 0.5) * 0.14);
    if (opts.fill !== false) { g.fillStyle = color; g.fillText(ch, -w / 2, 0); }
    g.lineWidth = Math.max(1.2, size * 0.035); g.strokeStyle = color; g.globalAlpha = 0.9; g.lineJoin = 'round';
    g.strokeText(ch, -w / 2 + (rnd() - 0.5) * 2, (rnd() - 0.5) * 2);
    g.restore();
    cx += w * (opts.spacing ?? 0.96);
  }
  g.restore();
  return cx - x;
}

/* ---------- motivos ---------- */

/** Folha em coração, de pé, com a ponta na origem. */
function heart(g: G, s: number) {
  g.moveTo(0, 0);
  g.bezierCurveTo(-s * 0.95, -s * 0.3, -s * 0.8, -s * 1.15, -s * 0.3, -s * 1.06);
  g.bezierCurveTo(-s * 0.1, -s * 1.02, 0, -s * 0.88, 0, -s * 0.78);
  g.bezierCurveTo(0, -s * 0.88, s * 0.1, -s * 1.02, s * 0.3, -s * 1.06);
  g.bezierCurveTo(s * 0.8, -s * 1.15, s * 0.95, -s * 0.3, 0, 0);
}
/**
 * Trevo de 3 ou 4 folhas em coração, com caule. As folhas ficam um pouco afastadas do centro e ganham
 * um contorno na cor do fundo (`paper`): sem esse vão, as folhas se fundem e o trevo vira uma nuvem.
 */
export function clover(g: G, cx: number, cy: number, s: number, color: string, rot = 0, leaves = 4, paper?: string) {
  g.save(); g.translate(cx, cy); g.rotate(rot);
  g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = s * 0.07;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.12, s * 0.3, s * 0.32, s * 0.5); g.stroke();
  g.fillStyle = color;
  for (let i = 0; i < leaves; i++) {
    g.save(); g.rotate((i / leaves) * Math.PI * 2 + (leaves === 3 ? Math.PI : Math.PI / 4)); g.translate(0, -s * 0.05);
    g.beginPath(); heart(g, s * 0.46); g.fill();
    if (paper) { g.strokeStyle = paper; g.lineWidth = s * 0.035; g.stroke(); }
    g.restore();
  }
  g.restore();
}

export function ladybug(g: G, cx: number, cy: number, s: number, shell: string, ink: string, rot = 0) {
  g.save(); g.translate(cx, cy); g.rotate(rot);
  g.fillStyle = ink;
  g.beginPath(); g.arc(0, -s * 0.42, s * 0.22, 0, Math.PI * 2); g.fill();          // cabeça
  g.lineWidth = s * 0.035; g.strokeStyle = ink; g.lineCap = 'round';
  for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * s * 0.08, -s * 0.58); g.quadraticCurveTo(k * s * 0.18, -s * 0.78, k * s * 0.28, -s * 0.74); g.stroke(); }
  g.fillStyle = shell; g.strokeStyle = ink; g.lineWidth = s * 0.05;
  g.beginPath(); g.ellipse(0, s * 0.05, s * 0.4, s * 0.44, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -s * 0.38); g.lineTo(0, s * 0.48); g.stroke();
  g.fillStyle = ink;
  for (const [x, y, r] of [[-0.2, -0.1, 0.08], [0.2, -0.1, 0.08], [-0.24, 0.16, 0.07], [0.24, 0.16, 0.07], [-0.12, 0.34, 0.06], [0.12, 0.34, 0.06]] as const) {
    g.beginPath(); g.arc(x * s, y * s, r * s, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** Galhos em traço: ramos que se dividem, com tufos pequenos nas pontas. */
export function branches(g: G, x: number, y: number, len: number, ang: number, width: number, color: string, rnd: Rnd, depth = 0) {
  const pts: [number, number][] = [[x, y]];
  let px = x, py = y, a = ang;
  const n = 6;
  for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.7; px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; pts.push([px, py]); }
  stroke(g, pts, width, color, rnd, width * 0.4);
  if (depth < 3) {
    const k = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < k; i++) {
      const p = pts[2 + Math.floor(rnd() * (pts.length - 2))];
      branches(g, p[0], p[1], len * (0.45 + rnd() * 0.2), a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), width * 0.62, color, rnd, depth + 1);
    }
  } else {
    for (let i = 0; i < 5; i++) { const t = a + (i - 2) * 0.45; stroke(g, [[px, py], [px + Math.cos(t) * len * 0.35, py + Math.sin(t) * len * 0.35]], width * 0.7, color, rnd, 1); }
  }
}

/** Dragão em traço: corpo em S com contorno, escamas e cabeça com chifres. */
export function dragon(g: G, cx: number, cy: number, s: number, ink: string, paper: string, rnd: Rnd) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push([cx + Math.sin(t * Math.PI * 2.2) * s * 0.32 * (1 - t * 0.3), cy - s * 0.48 + t * s]); }
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / pts.length, w = s * (0.13 * (1 - t) + 0.02);
    g.strokeStyle = ink; g.lineWidth = w + s * 0.03; g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i + 1]); g.stroke();
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / pts.length, w = s * (0.13 * (1 - t) + 0.02);
    g.strokeStyle = paper; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[i]); g.lineTo(...pts[i + 1]); g.stroke();
  }
  g.strokeStyle = ink; g.lineWidth = s * 0.008;
  for (let i = 2; i < pts.length - 4; i += 2) {
    const t = i / pts.length, w = s * (0.13 * (1 - t) + 0.02);
    const [x, y] = pts[i];
    g.beginPath(); g.arc(x, y, w * 0.3, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
  }
  // cabeça
  const [hx, hy] = pts[0];
  g.fillStyle = paper; g.strokeStyle = ink; g.lineWidth = s * 0.018;
  g.beginPath(); g.ellipse(hx, hy - s * 0.02, s * 0.1, s * 0.075, -0.3, 0, Math.PI * 2); g.fill(); g.stroke();
  stroke(g, [[hx - s * 0.04, hy - s * 0.08], [hx - s * 0.12, hy - s * 0.2]], s * 0.016, ink, rnd, 1);
  stroke(g, [[hx + s * 0.03, hy - s * 0.08], [hx + s * 0.08, hy - s * 0.21]], s * 0.016, ink, rnd, 1);
  g.fillStyle = ink; g.beginPath(); g.arc(hx + s * 0.035, hy - s * 0.03, s * 0.012, 0, Math.PI * 2); g.fill();
  // garras
  for (const k of [0.3, 0.62]) {
    const [x, y] = pts[Math.floor(k * pts.length)];
    for (const d of [-1, 1]) stroke(g, [[x, y], [x + d * s * 0.12, y + s * 0.04], [x + d * s * 0.15, y + s * 0.08]], s * 0.012, ink, rnd, 1);
  }
  g.restore();
}

/** Gato preto sentado, contorno claro e olhos acesos. */
export function cat(g: G, cx: number, cy: number, s: number, line: string, eyes: string, rnd: Rnd) {
  const P = (x: number, y: number): [number, number] => [cx + x * s, cy + y * s];
  const body: [number, number][] = [P(-0.05, -0.18), P(-0.2, -0.05), P(-0.26, 0.2), P(-0.22, 0.42), P(0.22, 0.42), P(0.26, 0.2), P(0.2, -0.05), P(0.05, -0.18)];
  stroke(g, body, s * 0.025, line, rnd, s * 0.006);
  const head: [number, number][] = [P(-0.15, -0.2), P(-0.17, -0.42), P(-0.08, -0.33), P(0.08, -0.33), P(0.17, -0.42), P(0.15, -0.2), P(0.08, -0.13), P(-0.08, -0.13), P(-0.15, -0.2)];
  stroke(g, head, s * 0.025, line, rnd, s * 0.006);
  stroke(g, [P(0.22, 0.4), P(0.38, 0.36), P(0.42, 0.18), P(0.34, 0.05)], s * 0.025, line, rnd, s * 0.006);   // rabo
  g.fillStyle = eyes;
  for (const k of [-1, 1]) { g.beginPath(); g.ellipse(cx + k * 0.065 * s, cy - 0.255 * s, 0.032 * s, 0.02 * s, k * 0.2, 0, Math.PI * 2); g.fill(); }
}

/**
 * Motivo da peça no tamanho `s` (px), centrado em (cx, cy). `paper` = cor do fundo (para contornos vazados).
 * Serve para a estampa da roupa e para a frente da caixa kraft.
 */
export function motif(g: G, m: Motif, cx: number, cy: number, s: number, ink: string, accent: string, paper: string, rnd: Rnd) {
  switch (m) {
    case 'clovers': {
      // trevos espalhados sem se tocar, para cada um ser lido como trevo
      const spots: [number, number, number][] = [[-0.3, -0.16, 0.36], [0.1, 0.02, 0.42], [0.38, -0.3, 0.24], [0.32, 0.36, 0.2], [-0.2, 0.3, 0.18]];
      spots.forEach(([x, y, k]) => clover(g, cx + x * s, cy + y * s, k * s, ink, (rnd() - 0.5) * 0.9, rnd() < 0.3 ? 3 : 4, paper));
      ladybug(g, cx + 0.12 * s, cy + 0.16 * s, s * 0.07, accent, ink === '#f1efe9' ? '#151517' : ink);
      break;
    }
    case 'clover': clover(g, cx, cy, s * 0.7, ink, 0.2, 4, paper); break;
    case 'ladybug': {
      if (accent === '#e8892a') {   // Sexta-feira: mancha verde atrás
        g.save(); g.fillStyle = '#5cbf4a'; g.globalAlpha = 0.9;
        g.beginPath(); g.ellipse(cx, cy + s * 0.1, s * 0.48, s * 0.2, -0.15, 0, Math.PI * 2); g.fill(); g.restore();
      }
      ladybug(g, cx, cy, s * 0.6, accent, ink === '#f1efe9' ? '#151517' : ink, -0.2);
      break;
    }
    case 'branches': {
      for (let i = 0; i < 4; i++) branches(g, cx + (i - 1.5) * s * 0.3, cy + s * 0.55, s * 0.55, -Math.PI / 2 + (rnd() - 0.5) * 0.6, s * 0.03, ink, rnd);
      ladybug(g, cx + s * 0.05, cy - s * 0.02, s * 0.1, accent, '#151517');
      break;
    }
    case 'dragon': dragon(g, cx, cy, s, ink, paper, rnd); break;
    case 'cat': cat(g, cx, cy, s, ink, accent, rnd); break;
    case 'word': {
      const size = s * 0.36;
      g.save(); g.font = `700 ${size}px "Barlow Condensed", system-ui, sans-serif`;
      const w = g.measureText('UNLUCKY').width * 0.96;
      handLetters(g, 'UNLUCKY', cx - w / 2, cy + size * 0.3, size, ink, rnd, { fill: false });
      g.restore();
      ladybug(g, cx + w * 0.42, cy - size * 0.55, s * 0.12, accent, '#151517', 0.4);
      break;
    }
  }
}
