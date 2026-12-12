import * as THREE from 'three';
import type { Face } from '../types';
import { pad3, RARITY, type CDrop } from './data';
import { canvas, handLetters, kraft, ladybug, motif, rng, seedOf, stroke, type Rnd } from './draw';

/**
 * Faces da caixa kraft (frente, verso, laterais, topo, fundo) desenhadas em canvas, no tamanho real da caixa.
 * Vão direto para o gerador de caixas (box.ts): é o mesmo motor da bancada, só com outra arte.
 */
export const KBOX = { w: 220, h: 300, d: 70 };  // mm, formato das caixas "livro" da loja
const PX = 2.4;                                  // px por mm
const INK = '#1c1712';

export async function fontsReady() {
  try { await document.fonts.load('700 64px "Barlow Condensed"'); } catch { /* sem fonte: cai no system-ui */ }
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Tamanho em px de cada face, pelas medidas da caixa (BoxGeometry: frente w×h, lateral d×h, topo w×d). */
const faceSize = (f: Face): [number, number] => {
  const { w, h, d } = KBOX;
  return f === 'front' || f === 'back' ? [w * PX, h * PX] : f === 'left' || f === 'right' ? [d * PX, h * PX] : [w * PX, d * PX];
};

/** Letreiro da marca em pilha, à mão: "THE" pequeno, "UNLUCKY" grande, assinatura colorida. */
function brand(g: CanvasRenderingContext2D, x: number, y: number, size: number, accent: string, rnd: Rnd) {
  handLetters(g, 'THE', x + size * 0.06, y - size * 0.86, size * 0.36, INK, rnd);
  handLetters(g, 'UNLUCKY', x, y, size, INK, rnd, { fill: false, spacing: 0.92 });
  g.save(); g.font = `italic 600 ${size * 0.3}px "Barlow Condensed", system-ui, sans-serif`; g.fillStyle = accent;
  g.translate(x + size * 2.55, y + size * 0.3); g.rotate(-0.12); g.fillText('cass', 0, 0); g.restore();
}

function spine(g: CanvasRenderingContext2D, w: number, h: number, text: string, rnd: Rnd) {
  g.save(); g.translate(w / 2 + w * 0.14, h * 0.92); g.rotate(-Math.PI / 2);
  handLetters(g, text, 0, 0, w * 0.42, INK, rnd, { fill: false, spacing: 0.94 });
  g.restore();
}

/** Caixa de uma peça: frente com letreiro + o motivo da peça em marcador, número e raridade. */
export async function dropFaces(d: CDrop) {
  await fontsReady();
  const out: Partial<Record<Face, THREE.Texture>> = {};
  const all: THREE.Texture[] = [];
  for (const f of ['front', 'back', 'left', 'right', 'top', 'bottom'] as Face[]) {
    const [w, h] = faceSize(f);
    const { c, g } = canvas(w, h);
    const rnd = rng(seedOf(d.id + f));
    kraft(g, w, h, rnd);
    if (f === 'front') {
      brand(g, w * 0.09, h * 0.2, w * 0.24, d.accent, rnd);
      // motivo em "papel" kraft; se a peça é escura, a tinta vira o traço preto da caneta
      const ink = d.ink === '#f1efe9' ? INK : d.ink;
      motif(g, d.motif, w * 0.52, h * 0.58, w * 0.66, ink, d.accent, '#c29669', rnd);
      handLetters(g, `Nº ${pad3(d.n)}`, w * 0.08, h * 0.94, w * 0.08, INK, rnd);
      ladybug(g, w * 0.86, h * 0.91, w * 0.075, RARITY[d.rarity].color, INK, 0.3);
      // grampos da dobradiça, como as caixas costuradas da loja
      g.fillStyle = 'rgba(40,30,20,.55)';
      for (const y of [0.18, 0.5, 0.82]) g.fillRect(w * 0.012, h * y - 9, 5, 18);
    } else if (f === 'left' || f === 'right') {
      spine(g, w, h, `UNLUCKY · ${pad3(d.n)}`, rnd);
    } else if (f === 'back') {
      g.fillStyle = INK; g.globalAlpha = 0.75; g.font = `600 ${w * 0.045}px "Barlow Condensed", system-ui, sans-serif`; g.textAlign = 'center';
      g.fillText('PEÇA DE EXEMPLO · DEMO MINHA-BANCADA', w / 2, h * 0.9); g.globalAlpha = 1;
      for (let i = 0; i < 3; i++) stroke(g, [[w * 0.3, h * (0.4 + i * 0.05)], [w * 0.7, h * (0.4 + i * 0.05)]], 3, 'rgba(28,23,18,.45)', rnd, 4);
    }
    out[f] = tex(c); all.push(out[f]!);
  }
  return { faces: out, textures: all };
}

/** Caixa misteriosa: kraft com fita, "?" grande e joaninhas de interrogação. */
export async function mysteryFaces() {
  await fontsReady();
  const out: Partial<Record<Face, THREE.Texture>> = {};
  const all: THREE.Texture[] = [];
  for (const f of ['front', 'back', 'left', 'right', 'top', 'bottom'] as Face[]) {
    const [w, h] = faceSize(f);
    const { c, g } = canvas(w, h);
    const rnd = rng(seedOf('misterio' + f));
    kraft(g, w, h, rnd, '#b98d60');
    // fita adesiva atravessando
    g.save(); g.fillStyle = 'rgba(232,214,170,.55)'; g.fillRect(0, h * 0.44, w, h * 0.09);
    g.strokeStyle = 'rgba(120,90,50,.25)'; g.lineWidth = 2; g.strokeRect(-2, h * 0.44, w + 4, h * 0.09); g.restore();
    if (f === 'front') {
      g.save(); g.font = `700 ${w * 0.56}px "Barlow Condensed", system-ui, sans-serif`; g.textAlign = 'center';
      // "?" mais baixo e menor, para não cobrir o "MISTERIOSA"
      g.fillStyle = '#c8173a'; g.globalAlpha = 0.92; g.fillText('?', w / 2 + 6, h * 0.74 + 6);
      g.globalAlpha = 1; g.lineWidth = 7; g.strokeStyle = INK; g.strokeText('?', w / 2, h * 0.74); g.restore();
      handLetters(g, 'CAIXA', w * 0.1, h * 0.16, w * 0.17, INK, rnd);
      handLetters(g, 'MISTERIOSA', w * 0.1, h * 0.27, w * 0.15, INK, rnd, { fill: false });
      for (const [x, y, r] of [[0.16, 0.8, 0.3], [0.84, 0.74, -0.4], [0.78, 0.9, 0.9]] as const) ladybug(g, w * x, h * y, w * 0.08, '#c8173a', INK, r);
    } else if (f === 'left' || f === 'right') {
      spine(g, w, h, '? ? ? ? ?', rnd);
    }
    out[f] = tex(c); all.push(out[f]!);
  }
  return { faces: out, textures: all };
}
