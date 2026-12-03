import * as THREE from 'three';
import type { BuiltBox } from './box';

/** Carta padrão (63 × 88 mm), em cm como o resto da cena. */
export const CARD_W = 6.3, CARD_H = 8.8, CARD_T = 0.06;
const R = 0.32; // raio do canto

export interface CardLook { name: string; set?: string | null; number?: string | null; image?: string | null; holo?: boolean }

function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function tex(c: HTMLCanvasElement | ImageBitmap | HTMLImageElement) {
  const t = c instanceof HTMLCanvasElement ? new THREE.CanvasTexture(c) : new THREE.Texture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  // a geometria usa coordenadas em cm como UV: centraliza e normaliza para 0..1
  t.repeat.set(1 / CARD_W, 1 / CARD_H); t.offset.set(0.5, 0.5); t.needsUpdate = true;
  return t;
}

/** Verso próprio (sem marca de terceiros): anéis e o nome da coleção. */
let backCanvas: HTMLCanvasElement | null = null;
export function cardBack() {
  if (backCanvas) return backCanvas;
  const c = document.createElement('canvas'); c.width = 630; c.height = 880;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(315, 440, 40, 315, 440, 520);
  gr.addColorStop(0, '#2b3a8f'); gr.addColorStop(1, '#0c1233');
  g.fillStyle = gr; g.fillRect(0, 0, 630, 880);
  g.strokeStyle = '#e8c35a'; g.lineWidth = 14; g.strokeRect(22, 22, 586, 836);
  g.lineWidth = 4;
  for (let k = 0; k < 7; k++) { g.globalAlpha = 0.85 - k * 0.1; g.beginPath(); g.arc(315, 440, 70 + k * 34, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1; g.fillStyle = '#e8c35a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 54px "Barlow Condensed", sans-serif'; g.fillText('MINHA', 315, 410); g.fillText('BANCADA', 315, 466);
  return (backCanvas = c);
}

/** Frente desenhada quando a imagem da carta não carrega (ou ainda não chegou). */
export function cardFace(l: CardLook) {
  const c = document.createElement('canvas'); c.width = 630; c.height = 880;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e9e4d4'; g.fillRect(0, 0, 630, 880);
  g.fillStyle = '#c9b46a'; g.fillRect(24, 24, 582, 832);
  g.fillStyle = '#f4f0e4'; g.fillRect(40, 120, 550, 400);
  g.fillStyle = '#1a1a1a'; g.textBaseline = 'middle';
  let fs = 50; g.font = `700 ${fs}px "Barlow Condensed", sans-serif`;
  while (g.measureText(l.name).width > 540 && fs > 20) { fs -= 2; g.font = `700 ${fs}px "Barlow Condensed", sans-serif`; }
  g.textAlign = 'left'; g.fillText(l.name, 44, 72);
  g.font = '600 30px "Barlow Condensed", sans-serif';
  const sub = [l.set, l.number && `nº ${l.number}`].filter(Boolean).join(' · ');
  if (sub) g.fillText(sub, 44, 570);
  g.strokeStyle = '#8f7f45'; g.lineWidth = 3;
  for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(315, 320, 40 + k * 36, 0, Math.PI * 2); g.stroke(); }
  return c;
}

const imgCache = new Map<string, Promise<HTMLImageElement>>();
/** Imagem da carta com CORS (para virar textura); a promessa falha se o servidor não deixar. */
export function cardImage(url: string) {
  let p = imgCache.get(url);
  if (!p) {
    p = new Promise<HTMLImageElement>((res, rej) => {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => res(im); im.onerror = () => rej(new Error('imagem'));
      im.src = url;
    });
    p.catch(() => imgCache.delete(url));
    imgCache.set(url, p);
  }
  return p;
}

/** Só endereços https (ou blob/data de teste) viram imagem. */
export const safeImage = (u?: string | null) => {
  if (!u) return null;
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; }
};

let backTex: THREE.Texture | null = null;

export interface BuiltCard extends BuiltBox { ready: Promise<void> }

/** Carta 3D: placa fina de cantos arredondados, frente com a imagem da carta e verso próprio. */
export function buildCard(l: CardLook): BuiltCard {
  const shape = rounded(CARD_W, CARD_H, R);
  const edge = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: CARD_T, bevelEnabled: false, curveSegments: 6 }), edge);
  body.position.z = -CARD_T / 2;
  const plane = new THREE.ShapeGeometry(shape, 6);
  const frontMat = l.holo
    ? new THREE.MeshPhysicalMaterial({ map: tex(cardFace(l)), roughness: 0.28, iridescence: 0.7, iridescenceIOR: 1.5, clearcoat: 0.6 })
    : new THREE.MeshStandardMaterial({ map: tex(cardFace(l)), roughness: 0.45 });
  const front = new THREE.Mesh(plane, frontMat); front.position.z = CARD_T / 2 + 0.002;
  const back = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: (backTex ??= tex(cardBack())), roughness: 0.5 }));
  back.rotation.y = Math.PI; back.position.z = -CARD_T / 2 - 0.002;
  const group = new THREE.Group(); group.add(body, front, back);
  let gone = false;
  const url = safeImage(l.image);
  const ready = url
    ? cardImage(url).then((im) => {
        if (gone) return;
        const old = frontMat.map; frontMat.map = tex(im); frontMat.needsUpdate = true; old?.dispose();
      }).catch(() => { /* fica a frente desenhada */ })
    : Promise.resolve();
  const size = new THREE.Vector3(CARD_W, CARD_H, CARD_T);
  return {
    group, size, frameSize: size.clone(), ready,
    setOpen() { /* carta não abre */ },
    dispose() {
      gone = true;
      body.geometry.dispose(); plane.dispose();
      for (const m of [edge, frontMat, back.material as THREE.MeshStandardMaterial]) { if (m.map && m.map !== backTex) m.map.dispose(); m.dispose(); }
    },
  };
}
