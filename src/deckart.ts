import { dielineRects } from './layout';
import { FACES } from './types';

/** Semente estável a partir do slug: a mesma caixa sempre ganha a mesma arte. */
export function seedOf(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function rng(seed: number) { let a = seed >>> 0; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); }

/**
 * Arte procedural da caixa de deck, desenhada na faca em cruz (a API não guarda imagens).
 * Fundo em degradê na cor da caixa, faixas diagonais, anéis e o nome na frente, no topo e nas laterais.
 */
export async function deckDieline(w: number, h: number, d: number, name: string, accent: string, seed: number): Promise<Blob> {
  const { rects, totalW, totalH } = dielineRects(w, h, d);
  const s = Math.min(8, 2600 / totalW);
  const c = document.createElement('canvas');
  c.width = Math.round(totalW * s); c.height = Math.round(totalH * s);
  const g = c.getContext('2d')!;
  const R = rng(seed);
  const hue = Math.round(R() * 360);
  const base = `hsl(${hue} 42% 16%)`, deep = `hsl(${(hue + 30) % 360} 50% 8%)`, ink = `hsl(${hue} 30% 92%)`;
  const acc = /^#([0-9a-f]{3}){1,2}$/i.test(accent) && accent.toLowerCase() !== '#111111' ? accent : `hsl(${(hue + 160) % 360} 70% 58%)`;
  g.fillStyle = deep; g.fillRect(0, 0, c.width, c.height);

  const label = (name || 'Caixa').toUpperCase();
  for (const f of FACES) {
    const r = rects[f], x = r.x * s, y = r.y * s, pw = r.w * s, ph = r.h * s;
    g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.translate(x, y);
    const gr = g.createLinearGradient(0, 0, pw, ph); gr.addColorStop(0, base); gr.addColorStop(1, deep);
    g.fillStyle = gr; g.fillRect(0, 0, pw, ph);
    // faixas diagonais finas
    g.strokeStyle = acc; g.globalAlpha = 0.16; g.lineWidth = Math.max(1, s * 0.6);
    const step = s * (5 + R() * 3);
    for (let i = -ph; i < pw + ph; i += step) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i - ph, ph); g.stroke(); }
    g.globalAlpha = 1;
    if (f === 'front' || f === 'back') {
      // anéis concêntricos deslocados
      const cx = pw * (0.25 + R() * 0.5), cy = ph * (f === 'front' ? 0.3 : 0.55), rr = Math.min(pw, ph) * 0.42;
      g.strokeStyle = acc; g.lineWidth = Math.max(1.5, s * 0.8);
      for (let k = 0; k < 5; k++) { g.globalAlpha = 0.55 - k * 0.09; g.beginPath(); g.arc(cx, cy, rr * (1 - k * 0.17), 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1;
    }
    // borda interna
    g.strokeStyle = acc; g.globalAlpha = 0.7; g.lineWidth = Math.max(1, s * 0.5);
    const m = Math.min(pw, ph) * 0.06; g.strokeRect(m, m, pw - 2 * m, ph - 2 * m); g.globalAlpha = 1;
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (txt: string, max: number, size: number, weight = 700) => {
      let fs = size; g.font = `${weight} ${fs}px "Barlow Condensed", sans-serif`;
      while (g.measureText(txt).width > max && fs > 6) { fs *= 0.92; g.font = `${weight} ${fs}px "Barlow Condensed", sans-serif`; }
    };
    if (f === 'front') {
      const bh = ph * 0.16;
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, ph * 0.66 - bh / 2, pw, bh);
      g.fillStyle = ink; fit(label, pw * 0.84, bh * 0.66); g.fillText(label, pw / 2, ph * 0.66);
      g.fillStyle = acc; fit('DECK BOX', pw * 0.5, bh * 0.28, 600); g.fillText('DECK BOX', pw / 2, ph * 0.66 + bh * 0.72);
    } else if (f === 'top' || f === 'bottom') {
      fit(label, pw * 0.86, ph * 0.5); g.fillText(label, pw / 2, ph / 2);
    } else if (f === 'left' || f === 'right') {
      g.save(); g.translate(pw / 2, ph / 2); g.rotate(f === 'left' ? -Math.PI / 2 : Math.PI / 2);
      fit(label, ph * 0.8, pw * 0.5); g.fillText(label, 0, 0); g.restore();
    } else if (f === 'back') {
      g.fillStyle = ink; fit('MINHA BANCADA', pw * 0.7, ph * 0.06, 600); g.fillText('MINHA BANCADA', pw / 2, ph * 0.86);
      g.fillStyle = acc; fit(`${w} × ${h} × ${d} mm`, pw * 0.6, ph * 0.04, 600); g.fillText(`${w} × ${h} × ${d} mm`, pw / 2, ph * 0.92);
    }
    g.restore();
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/webp', 0.9));
}

