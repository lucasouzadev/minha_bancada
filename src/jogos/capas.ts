/** Capas desenhadas por código (canvas): frente, verso e lombada dos estojos, e frente/verso das cartas.
 *  Tudo original: paisagem gerada a partir do id do item, tipografia e cores do item. Os tamanhos seguem a área
 *  que cada face ocupa no modelo 3D (tools/modelos/estojos.py), para a arte não esticar. */
import { CONSOLES, type Carta, type Console, type Item, type Jogo } from './dados';

// largura/altura da janela da arte e da lombada, em cm (iguais aos modelos)
const FACE: Record<Console | 'carta', { w: number; h: number; spine: number }> = {
  ps2: { w: 12.7, h: 18.2, spine: 1.0 },
  gcn: { w: 11.7, h: 15.2, spine: 1.36 },
  n64: { w: 13.18, h: 18.48, spine: 4.28 },
  nes: { w: 13.56, h: 18.06, spine: 2.76 },
  carta: { w: 6.3, h: 8.8, spine: 0 },
};
export const proporcao = (i: Item) => { const f = FACE[i.tipo === 'jogo' ? i.console : 'carta']; return f.w / f.h; };

const SANS = '"Barlow Condensed", system-ui, sans-serif', BODY = 'system-ui, -apple-system, "Segoe UI", sans-serif', MONO = BODY;

function rng(seed: string) {
  let s = 2166136261;
  for (const ch of seed) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => { s = Math.imul(s ^ (s >>> 15), 2246822507); s = Math.imul(s ^ (s >>> 13), 3266489909); return ((s ^= s >>> 16) >>> 0) / 4294967296; };
}

function tela(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

const mix = (a: string, b: string, t: number) => {
  const p = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
};

/** Paisagem: céu em degradê, sol, estrelas e três camadas de serras; a semente muda o relevo e a posição do sol. */
function paisagem(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cores: string[], seed: string) {
  const r = rng(seed); const [ceu, chao, luz] = cores;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const sky = g.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, mix(chao, '#000000', 0.35)); sky.addColorStop(0.55, ceu); sky.addColorStop(1, mix(ceu, '#ffffff', 0.4));
  g.fillStyle = sky; g.fillRect(x, y, w, h);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.6})`; g.fillRect(x + r() * w, y + r() * h * 0.45, 1.5, 1.5); }
  const sx = x + w * (0.25 + r() * 0.5), sy = y + h * (0.3 + r() * 0.15), sr = w * (0.12 + r() * 0.08);
  const halo = g.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 3);
  halo.addColorStop(0, luz); halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo; g.globalAlpha = 0.55; g.fillRect(x, y, w, h); g.globalAlpha = 1;
  g.fillStyle = luz; g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
  for (let k = 0; k < 3; k++) {
    const base = y + h * (0.5 + k * 0.14), amp = h * (0.16 - k * 0.035), freq = 2 + r() * 3 + k, ph = r() * 9;
    g.fillStyle = mix(chao, k === 2 ? '#000000' : ceu, k === 2 ? 0.35 : 0.45 - k * 0.2);
    g.beginPath(); g.moveTo(x, y + h);
    for (let i = 0; i <= 64; i++) {
      const t = i / 64, n = Math.sin(t * freq * Math.PI + ph) * 0.6 + Math.sin(t * freq * 2.7 + ph * 2) * 0.3 + (r() - 0.5) * 0.12;
      g.lineTo(x + t * w, base - amp * (0.5 + n * 0.5));
    }
    g.lineTo(x + w, y + h); g.closePath(); g.fill();
  }
  g.restore();
}

function quebra(g: CanvasRenderingContext2D, texto: string, larg: number): string[] {
  const linhas: string[] = []; let atual = '';
  for (const p of texto.split(' ')) {
    const t = atual ? `${atual} ${p}` : p;
    if (g.measureText(t).width > larg && atual) { linhas.push(atual); atual = p; } else atual = t;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function faixa(g: CanvasRenderingContext2D, w: number, h: number, jogo: Jogo) {
  // faixa da plataforma, como nas caixas reais, mas só com o nome (sem logotipos)
  const alto = Math.round(h * 0.07), nome = CONSOLES[jogo.console].nome.toUpperCase();
  const cor = jogo.console === 'ps2' ? '#0b0b0f' : jogo.console === 'gcn' ? '#4b3f9e' : jogo.console === 'n64' ? '#b3121b' : '#1a1a1a';
  g.fillStyle = cor; g.fillRect(0, 0, w, alto);
  g.fillStyle = '#ffffff'; g.font = `700 ${alto * 0.42}px ${SANS}`; g.textBaseline = 'middle';
  g.fillText(nome, w * 0.05, alto / 2);
  g.font = `500 ${alto * 0.32}px ${MONO}`; g.textAlign = 'right'; g.fillText(jogo.regiao, w * 0.95, alto / 2); g.textAlign = 'left';
  return alto;
}

const cache = new Map<string, HTMLCanvasElement>();
const memo = (k: string, f: () => HTMLCanvasElement) => { let c = cache.get(k); if (!c) { c = f(); cache.set(k, c); } return c; };

export function frente(i: Item): HTMLCanvasElement {
  return memo(`f:${i.id}`, () => i.tipo === 'carta' ? cartaFrente(i) : jogoFrente(i));
}
export function verso(i: Item): HTMLCanvasElement {
  return memo(`v:${i.id}`, () => i.tipo === 'carta' ? cartaVerso() : jogoVerso(i));
}
export function lombada(i: Jogo): HTMLCanvasElement { return memo(`l:${i.id}`, () => jogoLombada(i)); }

const urls = new Map<string, string>();
/** Capa em JPEG (data URL) para as imagens 2D da lista; gerada uma vez por item. */
export function capaUrl(i: Item): string {
  let u = urls.get(i.id);
  if (!u) { u = frente(i).toDataURL('image/jpeg', 0.86); urls.set(i.id, u); }
  return u;
}
export function lombadaUrl(i: Jogo): string {
  const k = `l:${i.id}`; let u = urls.get(k);
  if (!u) { u = lombada(i).toDataURL('image/jpeg', 0.86); urls.set(k, u); }
  return u;
}

function jogoFrente(jogo: Jogo) {
  const W = 640, f = FACE[jogo.console], H = Math.round(W * f.h / f.w);
  const [c, g] = tela(W, H);
  const topo = faixa(g, W, H, jogo);
  paisagem(g, 0, topo, W, H - topo, jogo.cores, jogo.id);
  const sombra = g.createLinearGradient(0, H * 0.55, 0, H);
  sombra.addColorStop(0, 'rgba(0,0,0,0)'); sombra.addColorStop(1, 'rgba(0,0,0,0.72)');
  g.fillStyle = sombra; g.fillRect(0, H * 0.55, W, H * 0.45);
  g.fillStyle = '#ffffff'; g.textBaseline = 'alphabetic';
  let size = W * 0.13; g.font = `800 ${size}px ${SANS}`;
  let linhas = quebra(g, jogo.titulo.toUpperCase(), W * 0.88);
  if (linhas.length > 2) { size *= 0.8; g.font = `800 ${size}px ${SANS}`; linhas = quebra(g, jogo.titulo.toUpperCase(), W * 0.88); }
  linhas.forEach((l, k) => g.fillText(l, W * 0.06, H * 0.86 - (linhas.length - 1 - k) * size * 1.0));
  g.font = `500 ${W * 0.042}px ${BODY}`; g.fillStyle = 'rgba(255,255,255,0.82)'; g.fillText(jogo.original, W * 0.06, H * 0.93);
  g.fillStyle = jogo.cores[2]; g.fillRect(W * 0.06, H * 0.955, W * 0.18, H * 0.006);
  return c;
}

function jogoVerso(jogo: Jogo) {
  const W = 640, f = FACE[jogo.console], H = Math.round(W * f.h / f.w);
  const [c, g] = tela(W, H);
  g.fillStyle = mix(jogo.cores[1], '#000000', 0.55); g.fillRect(0, 0, W, H);
  const topo = faixa(g, W, H, jogo);
  g.fillStyle = '#ffffff'; g.font = `800 ${W * 0.07}px ${SANS}`; g.fillText(jogo.titulo, W * 0.06, topo + H * 0.07);
  g.font = `400 ${W * 0.032}px ${BODY}`; g.fillStyle = 'rgba(255,255,255,0.8)';
  quebra(g, jogo.descricao, W * 0.88).slice(0, 6).forEach((l, k) => g.fillText(l, W * 0.06, topo + H * 0.13 + k * W * 0.046));
  for (let k = 0; k < 3; k++) {   // três "telas" do jogo
    const x = W * (0.06 + k * 0.302), y = H * 0.5, w = W * 0.278, hh = w * 0.75;
    paisagem(g, x, y, w, hh, jogo.cores, `${jogo.id}:${k}`);
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.strokeRect(x, y, w, hh);
  }
  g.font = `500 ${W * 0.026}px ${MONO}`; g.fillStyle = 'rgba(255,255,255,0.65)';
  g.fillText(`${jogo.genero.toUpperCase()} · ${jogo.ano} · 1–2 JOGADORES`, W * 0.06, H * 0.78);
  g.fillStyle = '#ffffff'; g.fillRect(W * 0.62, H * 0.84, W * 0.32, H * 0.11);
  const r = rng(jogo.id); g.fillStyle = '#111111';
  for (let x = W * 0.64; x < W * 0.92;) { const b = 1 + Math.floor(r() * 4); g.fillRect(x, H * 0.85, b, H * 0.08); x += b + 1 + Math.floor(r() * 3); }
  return c;
}

function jogoLombada(jogo: Jogo) {
  const H = 1024, f = FACE[jogo.console], W = Math.max(48, Math.round(H * f.spine / f.h));
  const [c, g] = tela(W, H);
  const fundo = g.createLinearGradient(0, 0, W, 0);
  fundo.addColorStop(0, mix(jogo.cores[1], '#000000', 0.3)); fundo.addColorStop(1, jogo.cores[1]);
  g.fillStyle = fundo; g.fillRect(0, 0, W, H);
  g.fillStyle = jogo.console === 'ps2' ? '#0b0b0f' : jogo.console === 'gcn' ? '#4b3f9e' : jogo.console === 'n64' ? '#b3121b' : '#1a1a1a';
  g.fillRect(0, 0, W, H * 0.09);
  g.save(); g.translate(W / 2, H * 0.12); g.rotate(Math.PI / 2);
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.font = `800 ${Math.min(W * 0.5, 44)}px ${SANS}`;
  g.fillText(jogo.titulo.toUpperCase(), 0, 0); g.restore();
  g.fillStyle = jogo.cores[2]; g.fillRect(W * 0.2, H * 0.94, W * 0.6, H * 0.01);
  return c;
}

const TINTA: Record<Carta['cor'], string> = { Verde: '#3a7d44', Vermelho: '#b23a2b', Azul: '#2a6f97', Preto: '#3b3446', Branco: '#cfc6a8' };

function cartaFrente(carta: Carta) {
  const W = 630, H = 880;
  const [c, g] = tela(W, H);
  g.fillStyle = '#121014'; g.fillRect(0, 0, W, H);
  const moldura = TINTA[carta.cor];
  g.fillStyle = moldura; g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 26); g.fill();
  const barra = (y: number, alto: number) => { g.fillStyle = mix(moldura, '#ffffff', 0.72); g.beginPath(); g.roundRect(38, y, W - 76, alto, 10); g.fill(); };
  barra(40, 60);
  g.fillStyle = '#16131a'; g.font = `700 30px ${SANS}`; g.textBaseline = 'middle'; g.fillText(carta.titulo, 56, 71);
  for (let k = 0; k < Math.min(carta.custo, 5); k++) {   // custo em bolinhas
    g.fillStyle = mix(moldura, '#000000', 0.15); g.beginPath(); g.arc(W - 64 - k * 30, 71, 12, 0, Math.PI * 2); g.fill();
  }
  paisagem(g, 44, 110, W - 88, 400, carta.cores, carta.id);
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3; g.strokeRect(44, 110, W - 88, 400);
  barra(518, 46);
  g.fillStyle = '#16131a'; g.font = `600 22px ${BODY}`; g.fillText(carta.linha, 56, 541);
  g.fillStyle = mix(moldura, '#ffffff', 0.85); g.beginPath(); g.roundRect(44, 574, W - 88, 220, 8); g.fill();
  g.fillStyle = '#1b1820'; g.font = `400 23px ${BODY}`; g.textBaseline = 'alphabetic';
  quebra(g, carta.texto, W - 130).slice(0, 7).forEach((l, k) => g.fillText(l, 62, 612 + k * 30));
  if (carta.forca) {
    g.fillStyle = mix(moldura, '#ffffff', 0.72); g.beginPath(); g.roundRect(W - 150, 776, 104, 46, 10); g.fill();
    g.fillStyle = '#16131a'; g.font = `700 26px ${SANS}`; g.textAlign = 'center'; g.fillText(carta.forca, W - 98, 808); g.textAlign = 'left';
  }
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = `500 16px ${MONO}`;
  g.fillText(`${String(carta.numero).padStart(3, '0')} · ${carta.colecao} · ${carta.raridade.toUpperCase()}`, 50, 846);
  return c;
}

function cartaVerso() {
  const W = 630, H = 880;
  const [c, g] = tela(W, H);
  g.fillStyle = '#121014'; g.fillRect(0, 0, W, H);
  const fundo = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.6);
  fundo.addColorStop(0, '#5b4bc4'); fundo.addColorStop(1, '#1a1440');
  g.fillStyle = fundo; g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 26); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
  for (let k = 1; k < 9; k++) { g.beginPath(); g.ellipse(W / 2, H / 2, k * 30, k * 42, 0, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = '#ffffff'; g.font = `800 64px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ARCANOS', W / 2, H / 2);
  return c;
}
