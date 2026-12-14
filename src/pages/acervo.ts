import * as THREE from 'three';
import { Spring } from '../anim';
import { adminKey, api, WAKE_EVENT, CARD_FINISH_LABEL, CONDITION_LABEL, SOURCE_LABEL, money, type Item, type PricePoint, type Value } from '../api';
import { buildTextures, templateCanvas } from '../art';
import { buildBox, type BuiltBox } from '../box';
import { buildCard, cardFace, safeImage } from '../card';
import { createDock, type DockItem } from '../dock';
import { deckInside, lookOf } from '../deck';
import { emptyState } from '../empty';
import { demoMode, demoPath } from '../demo-mode';
import { GL } from '../gl';
import { dielineRects } from '../layout';
import { ensureArt, KIND_TAG, loadShowcase, pathOf, type Thing } from '../showcase';
import { FACES, safeHex, type Drop, type Face } from '../types';
import { zoomable, type Zoom } from '../zoom';
import { announce, h, icon, reducedMotion, share, usingKeyboard } from '../ui';

export interface Page { cleanup(): void; sync?(): void }

type Tex = Awaited<ReturnType<typeof buildTextures>>;
interface Slot { it: Thing; el: HTMLButtonElement; box?: BuiltBox; tex?: Tex; intro?: number; lift: Spring }

const SHELF_POSE = { rx: 0.1, ry: -0.4 };
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, t), 3);
const TAU = Math.PI * 2;
type Mode = 'box' | 'art' | 'pano';
const MODES: [Mode, string][] = [['box', 'Caixa'], ['art', 'Arte'], ['pano', 'Planificada']];
const FACE_SHORT: Record<Face, string> = { front: 'Frente', back: 'Verso', left: 'Esquerda', right: 'Direita', top: 'Topo', bottom: 'Fundo' };
const FACE_ORDER: Face[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];
const canvasUrl = (c: HTMLCanvasElement) => new Promise<string>((res) => c.toBlob((b) => res(URL.createObjectURL(b!)), 'image/jpeg', 0.92));
const FINISH: Record<Drop['finish'], string> = { matte: 'Fosco', satin: 'Acetinado', gloss: 'Brilho (verniz)' };
/** Número de colunas da prateleira definido no CSS para a tela atual. */
const colsOf = (el: Element) => Math.max(1, parseInt(getComputedStyle(el).getPropertyValue('--cols')) || 3);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const LANG: Record<string, string> = { pt: 'Português', en: 'Inglês', ja: 'Japonês', es: 'Espanhol', fr: 'Francês', de: 'Alemão', it: 'Italiano', ko: 'Coreano', zh: 'Chinês' };
const langName = (l: string) => LANG[l.slice(0, 2)] ?? l.toUpperCase();
const fmtDay = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
/** Miniatura da TCGdex (low.webp) no lugar da imagem grande, só para listas. */
const thumbOf = (u: string | null) => safeImage(u)?.replace(/\/high\.(webp|png|jpg)$/, '/low.$1') ?? null;

export async function acervoPage(root: HTMLElement): Promise<Page> {
  // casca imediata (cabeçalho + esqueletos) enquanto a coleção chega
  const shellRows = h('div', { class: 'rows' });
  const wake = h('p', { class: 'wake', role: 'status', hidden: true }, 'Acordando o servidor… depois de um tempo parado, ele leva até 2 minutos para subir.');
  const shell = h('div', { class: 'acervo', 'aria-busy': 'true' },
    h('header', { class: 'top' }, h('div', { class: 'brand' }, h('h1', {}, 'Bancada')), h('i', { class: 'ico' })), shellRows, wake);
  root.append(shell);
  { const c = colsOf(shell); const n = c >= 6 ? c : c * 2; for (let i = 0; i < n; i += c) shellRows.append(h('div', { class: 'row' }, ...Array.from({ length: c }, () => h('div', { class: 'slot' })))); }
  const wakeT = setTimeout(() => { wake.hidden = false; }, 3500);
  // a API avisa quando está tentando de novo: troca o texto para mostrar que segue esperando
  const onWake = (e: Event) => {
    const s = (e as CustomEvent<number>).detail / 1000;
    wake.hidden = false;
    wake.textContent = s < 50 ? 'Acordando o servidor… depois de um tempo parado, ele leva até 2 minutos para subir.'
      : s < 100 ? 'Ainda acordando o servidor… continuo tentando, já deve estar quase.'
        : 'Está demorando mais que o normal, mas continuo tentando.';
  };
  addEventListener(WAKE_EVENT, onWake);
  // dados novos chegando depois de abrir com a vitrine guardada: remonta se ninguém está com uma caixa aberta
  // (ou se o endereço aponta para algo que a vitrine guardada ainda não tinha); senão ficam para a próxima visita
  const onFresh = () => {
    let restart = true;
    try {
      const m = location.pathname.match(/^\/(c|carta)\/([^/]+)/);
      const missing = m && !find(m[1] === 'c' ? 'box' : 'card', decodeURIComponent(m[2]));
      restart = !current || !!missing;
    } catch { /* a página ainda está montando */ }
    if (restart) dispatchEvent(new Event('bancada:stale'));
  };
  const things = await loadShowcase(onFresh).finally(() => { clearTimeout(wakeT); removeEventListener(WAKE_EVENT, onWake); shell.remove(); });
  const nBoxes = things.filter((t) => t.kind === 'box').length, nCards = things.length - nBoxes;

  /* ---------- DOM ---------- */
  const calm = reducedMotion();
  const shelfCanvas = h('canvas', { class: 'gl shelf-gl', 'aria-hidden': 'true' });
  const heroCanvas = h('canvas', { class: 'gl hero-gl', 'aria-hidden': 'true' });
  const veil = h('div', { class: 'veil' });
  const count = h('span', { class: 'count', 'data-testid': 'count' });
  const rowsEl = h('main', { class: 'rows', ariaLabel: 'Prateleira de caixas e cartas' });

  const slots: Slot[] = things.map((it) => ({
    it, lift: new Spring(0, 260, 22),
    el: h('button', { class: `slot ${it.kind}`, ariaLabel: `${it.kind === 'box' ? 'Caixa' : 'Carta'} ${it.name}`, ariaBusy: 'true', 'data-testid': 'slot', 'data-kind': it.kind, 'data-slug': it.key, 'data-tip': it.name }),
  }));
  /** Colunas vêm do CSS (--cols por classe de tela); cada fileira é uma tábua. Reagrupa só quando muda. */
  let cols = 0;
  let tagSel = '';   // '' = todas as caixas
  const shown = () => (tagSel ? slots.filter((s) => s.it.tags.includes(tagSel)) : slots);
  function groupRows(force = false) {
    const vis = shown();
    const c = Math.max(1, Math.min(colsOf(acervoEl), vis.length || 1));
    if (c === cols && !force) return;
    cols = c;
    const focused = slots.find((s) => s.el === document.activeElement);
    rowsEl.style.setProperty('--c', String(c));
    rowsEl.querySelectorAll('.row').forEach((r) => r.remove());
    const n = Math.max(1, Math.ceil(vis.length / c));
    for (let i = 0; i < n; i++) rowsEl.append(h('div', { class: 'row' }, ...vis.slice(i * c, i * c + c).map((s) => s.el)));
    focused?.el.focus({ preventScroll: true });
  }

  const shareBtn = h('button', { class: 'ico', ariaLabel: 'Compartilhar', 'data-tip': 'Compartilhar' }, icon('share'), icon('check'));
  const closeBtn = h('button', { class: 'ico', ariaLabel: 'Fechar', 'data-tip': 'Fechar · Esc' }, icon('close'));
  const openBtn = h('button', { class: 'pill', 'data-testid': 'lid', ariaLabel: 'Abrir tampa' }, 'Abrir');
  const titleEl = h('h2', { class: 'title', id: 'sheet-title' });
  const metaEl = h('p', { class: 'meta' });
  const itemsEl = h('ul', { class: 'cards', ariaLabel: 'Cartas na caixa', 'data-testid': 'box-cards' });
  const itemsBox = h('section', { class: 'sec' }, h('p', { class: 'eyebrow' }, 'Cartas na caixa'), itemsEl);
  const valueEl = h('div', { class: 'value', 'data-testid': 'value' });
  const valueBox = h('section', { class: 'sec', ariaLabel: 'Valor estimado' }, h('p', { class: 'eyebrow' }, 'Valor estimado'), valueEl);
  // ficha técnica: só aparece no painel lateral de telas grandes (o CSS esconde no resto)
  const specsEl = h('dl', { class: 'specs' });
  const fichaEl = h('section', { class: 'sec ficha', ariaLabel: 'Ficha técnica' }, h('p', { class: 'eyebrow' }, 'Ficha técnica'), specsEl);
  const conceptEl = h('p', { class: 'concept' });
  const conceptMore = h('button', { class: 'txt sm', type: 'button', ariaExpanded: 'false', onclick: () => {
    const open = conceptEl.classList.toggle('open'); conceptMore.ariaExpanded = String(open); conceptMore.textContent = open ? 'Ler menos' : 'Ler mais';
  } }, 'Ler mais');
  const aboutLabel = h('p', { class: 'eyebrow' }, 'Sobre');
  const aboutBox = h('section', { class: 'sec', hidden: true, ariaLabel: 'Sobre' }, aboutLabel, conceptEl, conceptMore);
  // alternar recolhida/aberta: um botão acessível; o cabeçalho inteiro também arrasta
  const grab = h('button', { class: 'ico sh-toggle', type: 'button', ariaLabel: 'Recolher detalhes', ariaExpanded: 'true', 'data-testid': 'grab', 'data-tip': 'Recolher' }, icon('chev'));
  const peekTab = h('button', { class: 'peek-tab', type: 'button', hidden: true, 'data-testid': 'peek-tab' }, icon('chev'), 'Detalhes');
  /* ---------- modos: Caixa · Arte · Planificada (no cabeçalho da folha) ---------- */
  const modeBtns = MODES.map(([v, l]) => h('button', { type: 'button', role: 'radio', 'data-mode': v, 'data-testid': `mode-${v}`, 'aria-checked': String(v === 'box'), onclick: () => { void setMode(v); } }, l));
  const modes = h('div', { class: 'modes seg', role: 'radiogroup', ariaLabel: 'Modo de visualização' }, ...modeBtns);
  const head = h('div', { class: 'sh-head' },
    h('span', { class: 'sh-handle', 'aria-hidden': 'true' }),
    h('div', { class: 'sh-row' }, h('div', { class: 'sh-tt' }, titleEl, metaEl), h('div', { class: 'pill-ctl' }, grab, h('span', { class: 'pill-sep', 'aria-hidden': 'true' }), closeBtn)),
    modes);
  const body = h('div', { class: 'sh-body', tabIndex: 0, role: 'region', ariaLabel: 'Detalhes' }, valueBox, aboutBox, itemsBox, fichaEl);
  // rodapé: doca do deck (lista · trilho com lente · compartilhar), três peças de vidro; carta solta fica só com compartilhar
  const listBtn = h('button', { class: 'ico glass dk-btn', type: 'button', ariaLabel: 'Cartas na caixa', 'data-tip': 'Cartas na caixa', 'data-testid': 'dock-list' }, icon('list', 20));
  const foot = h('div', { class: 'sh-foot' }, listBtn, shareBtn);
  shareBtn.classList.add('glass', 'dk-btn');
  const sheet = h('section', { class: 'sheet', 'data-testid': 'sheet', role: 'dialog', 'aria-labelledby': 'sheet-title', tabIndex: -1 }, head, body, foot, openBtn);
  openBtn.classList.add('lid-fab');   // "Abrir" fica acima da folha (só no modo Caixa, com a folha aberta)
  /* ---------- espaço da caixa: folha some, sobra a caixa com zoom, tampa e fundo ---------- */
  const zOut = h('button', { class: 'ico', type: 'button', ariaLabel: 'Diminuir zoom', 'data-testid': 'zoom-out' }, icon('minus', 20));
  const zIn = h('button', { class: 'ico', type: 'button', ariaLabel: 'Aumentar zoom', 'data-testid': 'zoom-in' }, icon('plus', 20));
  const lidBar = h('button', { class: 'bar-btn', type: 'button', 'data-testid': 'lid-toggle' }, 'Fechar tampa');
  const themeBtn = h('button', { class: 'ico', type: 'button', ariaLabel: 'Fundo claro', ariaPressed: 'false', 'data-testid': 'theme', 'data-tip': 'Fundo claro/escuro' }, icon('contrast', 20));
  const fichaBtn = h('button', { class: 'bar-btn', type: 'button', 'data-testid': 'ficha' }, h('span', { class: 'up' }, icon('chev', 18)), 'Ficha');
  const boxBar = h('div', { class: 'box-bar', role: 'toolbar', ariaLabel: 'Caixa aberta', 'data-testid': 'box-bar' },
    zOut, zIn, h('span', { class: 'pill-sep', 'aria-hidden': 'true' }), lidBar, themeBtn, h('span', { class: 'pill-sep', 'aria-hidden': 'true' }), fichaBtn);
  boxBar.inert = true;
  sheet.inert = true;

  const header = h('header', { class: 'top' },
    h('div', { class: 'brand' }, h('h1', {}, 'Bancada'), count),
    h('nav', { class: 'row-r', ariaLabel: 'Ações' },
      h('a', { class: 'chip', href: demoMode ? '/' : '/?demo=1' }, demoMode ? 'Sair da demonstração' : 'Demonstração'),
      !demoMode ? h('a', { class: 'ico', href: '/admin', 'data-link': true, ariaLabel: 'Editor', 'data-tip': 'Editor' }, icon('edit')) : null));

  const artImg = h('img', { class: 'art-img', alt: '', draggable: false });
  const guidesSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  guidesSvg.setAttribute('class', 'art-guides'); guidesSvg.setAttribute('aria-hidden', 'true'); guidesSvg.setAttribute('preserveAspectRatio', 'none');
  const artLabels = h('div', { class: 'art-labels', 'aria-hidden': 'true' });
  const artWrap = h('div', { class: 'art-wrap' }, artImg, guidesSvg, artLabels);
  const artEmpty = h('p', { class: 'art-empty', hidden: true }, 'Sem arte nesta face.');
  const artHost = h('div', { class: 'art-host', 'data-testid': 'art-host' }, artWrap, artEmpty);
  const faceTabs = h('div', { class: 'face-tabs', role: 'tablist', ariaLabel: 'Face da caixa' },
    ...FACE_ORDER.map((f) => h('button', { type: 'button', role: 'tab', 'data-face': f, 'data-testid': `face-${f}`, onclick: () => { void showFace(f); } }, FACE_SHORT[f])));
  const guidesBtn = h('button', { class: 'chip guides-btn', type: 'button', ariaPressed: 'false', 'data-testid': 'guides', onclick: () => {
    const on = !artView.classList.contains('guides'); artView.classList.toggle('guides', on); guidesBtn.ariaPressed = String(on);
  } }, 'Guias de dobra');
  const artNote = h('p', { class: 'art-note', hidden: true });
  const artView = h('div', { class: 'artview', 'data-testid': 'artview', hidden: true }, artHost, faceTabs, guidesBtn, artNote);
  // filtro: "caixas" e "cartas" primeiro (quando há dos dois), depois as tags das caixas, da mais comum para a menos
  const tagCount = new Map<string, number>();
  const kinds = new Set<string>(Object.values(KIND_TAG));
  for (const t of things) for (const x of t.tags) if (!kinds.has(x)) tagCount.set(x, (tagCount.get(x) ?? 0) + 1);
  const tagList = [...(nBoxes && nCards ? [KIND_TAG.box, KIND_TAG.card] : []),
    ...[...tagCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([t]) => t)];
  const tagBtns = ['', ...tagList].map((t) => h('button', { class: 'chip', type: 'button', 'data-tag': t, 'data-testid': t ? 'tag-chip' : 'tag-all', 'aria-pressed': String(t === ''), onclick: () => applyTag(t) }, t || 'Todas'));
  const tagbar = h('nav', { class: 'tagbar', ariaLabel: 'Filtrar por tag', 'data-testid': 'tagbar', hidden: tagList.length === 0 }, ...tagBtns);
  const acervoEl = h('div', { class: 'acervo', 'data-testid': 'acervo' },
      shelfCanvas, header, tagbar, rowsEl,
      h('footer', { class: 'legal' }, h('a', { href: '/privacidade.html' }, 'Privacidade e termos')),
      veil, heroCanvas, artView, sheet, boxBar, peekTab);
  if (calm) acervoEl.classList.add('calm');
  root.append(acervoEl);
  const dock = createDock({ label: 'Caixa e cartas do deck', host: acervoEl, onPick: (i, from) => pickFromDock(i, from) });
  foot.insertBefore(dock.rail, shareBtn);
  if (demoMode) acervoEl.append(h('p', { class: 'demo-notice', 'data-testid': 'demo-notice' }, 'Demonstração · peças e preços fictícios, somente leitura.'));
  groupRows();

  count.textContent = [nBoxes && plural(nBoxes, 'caixa', 'caixas'), nCards && plural(nCards, 'carta', 'cartas')].filter(Boolean).join(' · ');
  if (!things.length) { count.hidden = true; 
    // quem já entrou no editor vai direto criar; quem não entrou passa antes pela chave
    const mine = !!adminKey();
    rowsEl.replaceChildren(emptyState({ art: 'box', title: 'A bancada está vazia', text: 'As caixas e cartas publicadas aparecem aqui, em 3D.',
      action: h('a', { class: 'primary', href: mine ? '/admin/caixa/nova' : '/admin', 'data-link': true }, mine ? 'Criar a primeira caixa' : 'Entrar no editor') }));
  }

  /** Confirmação curta no próprio botão (ícone vira ✓ por 1,6 s). */
  function flashDone(btn: HTMLElement) {
    btn.classList.add('done'); setTimeout(() => btn.classList.remove('done'), 1600);
  }

  /* ---------- camadas WebGL ---------- */
  let A: GL | undefined;
  let B: GL;
  try {
    A = new GL(shelfCanvas);
    B = new GL(heroCanvas);
  } catch (error) {
    A?.dispose();
    acervoEl.remove();
    throw error;
  }
  const shelf = A;

  let dirtyA = true;
  let k = 1; // escala cm -> mundo, igual para todas as caixas (tamanhos relativos reais)

  const dim = (box: BuiltBox, on: boolean, f = 1) => {
    const seen = new Set<THREE.Material>();
    box.group.traverse((n) => {
      const m = n as THREE.Mesh; if (!m.isMesh) return;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => {
        if (seen.has(mt)) return; seen.add(mt);
        const c = (mt as THREE.MeshStandardMaterial).color; if (!c) return;
        mt.userData.c0 ??= c.clone();
        c.copy(mt.userData.c0).multiplyScalar((on ? 0.3 : 1) * f);
      });
    });
  };

  /** Entrada na prateleira: a caixa "acende" do escuro (sem transparência, que mostraria o interior). */
  const fade = (sl: Slot, f: number) => dim(sl.box!, false, f);

  function shelfPx(s: Slot) {
    const r = s.el.getBoundingClientRect();
    const hpx = s.box!.size.y * k * shelf.ppc;
    return { x: r.left + r.width / 2, y: r.bottom - hpx / 2 - 5 };
  }
  function placeAll() {
    const vis = new Set(shown());
    const first = shown()[0]?.el.getBoundingClientRect();
    if (first) {
      const mw = Math.max(...things.map((d) => d.w * 0.1)), mh = Math.max(...things.map((d) => d.h * 0.1));
      k = Math.min((first.width * 0.8) / (mw * shelf.ppc), (first.height * 0.86) / (mh * shelf.ppc));
    }
    for (const s of slots) {
      if (!vis.has(s)) continue;
      if (!s.box) {
        // silhueta do esqueleto com o tamanho aproximado da caixa (vista a -0,4 rad)
        const d = s.it, pw = (d.w * Math.cos(0.4) + d.d * Math.sin(0.4)) * 0.1 * k * shelf.ppc;
        s.el.style.setProperty('--sk-w', `${Math.round(pw)}px`);
        s.el.style.setProperty('--sk-h', `${Math.round(d.h * 0.1 * k * shelf.ppc)}px`);
        continue;
      }
      pose(s);
    }
    dirtyA = true;
  }
  /** Pose na prateleira: posição do slot + leve "levantar" no hover/foco. */
  function pose(s: Slot) {
    const p = shelfPx(s), l = s.lift.x, w = shelf.toWorld(p.x, p.y - l * 6);
    s.box!.group.position.set(w.x, w.y, 0); s.box!.group.scale.setScalar(k * introScale(s));
    s.box!.group.rotation.set(SHELF_POSE.rx, SHELF_POSE.ry + l * 0.22, 0);
  }
  const introScale = (s: Slot) => (s.intro === undefined ? 1 : 0.94 + 0.06 * easeOut(s.intro));
  shelf.onResize = () => { groupRows(); placeAll(); };
  const onScroll = () => placeAll();
  addEventListener('scroll', onScroll, { passive: true });

  const aniso = shelf.renderer.capabilities.getMaxAnisotropy();
  const loading = slots.map(async (s) => {
    if (s.it.kind === 'box') {
      s.tex = await buildTextures(await ensureArt(s.it.drop), aniso, 768);
      s.box = buildBox({ ...s.it.drop, textures: s.tex });
    } else {
      const c = buildCard(lookOf(s.it.item));
      void c.ready.then(() => { dirtyA = true; });
      s.box = c;
    }
    if (!calm) { s.intro = 0; fade(s, 0); }
    shelf.scene.add(s.box.group); placeAll();
    s.el.classList.add('ready'); s.el.dataset.state = 'ready'; s.el.removeAttribute('aria-busy');
  });

  /* ---------- herói ---------- */
  let current: Slot | null = null, closing = false;
  let hero: BuiltBox | null = null, heroTex: Tex | null = null;
  // com "reduzir movimento": molas rígidas e criticamente amortecidas (sem balanço), sem giro automático
  const sp = (k0: number, c0: number) => (calm ? new Spring(0, 400, 40) : new Spring(0, k0, c0));
  const hx = sp(110, 15), hy = sp(110, 15), hs = sp(120, 14);
  const rx = sp(90, 14), ry = sp(70, 11), lid = sp(90, 15);
  let lidOn = false, idleAt = 0, closeAt = 0, sc = 1;
  let peek = false, autoPeek = false, focus = false, zoomK = 1, zoomT = 1, mode: Mode = 'box';
  let heroTexP: Promise<Tex> | null = null;

  /* ---------- doca do deck: a caixa e as cartas dela; a escolhida sobe para a tela (e a ficha vira a dela) ---------- */
  let shownCard: Item | null = null, boxHero: BuiltBox | null = null, deckItems: Item[] = [], dragOff = 0;
  const cardThing = (i: Item): Thing => ({ kind: 'card', key: i.id, name: i.card.name, tags: [], w: 63, h: 88, d: 1, item: i });
  const cardArt = (i: Item) => {
    const u = safeImage(i.card.imageUrl);
    if (u) return { full: u, thumb: thumbOf(u) ?? u };
    const d = cardFace(lookOf(i)).toDataURL('image/jpeg', 0.85); return { full: d, thumb: d };
  };
  /** Miniatura da caixa: a arte da frente redesenhada pequena (a textura pode ser canvas ou bitmap). */
  function boxDockItem(s: Slot): DockItem {
    const src = s.tex?.front?.image as CanvasImageSource & { width: number; height: number } | undefined;
    let u: string;
    if (src?.width) {
      const c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * src.height / src.width);
      c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height); u = c.toDataURL('image/jpeg', 0.85);
    } else u = cardFace({ name: s.it.name }).toDataURL('image/jpeg', 0.85);
    return { label: `Caixa ${s.it.name}`, thumb: u, full: u };
  }
  function setupDock(s: Slot) {
    shownCard = null; deckItems = []; acervoEl.classList.remove('card-shown');
    const isBox = s.it.kind === 'box';
    dock.rail.hidden = listBtn.hidden = !isBox;
    if (!isBox) return;
    const boxItem = boxDockItem(s);
    dock.set([boxItem], 0);
    cardsOf(s.it.key).then((items) => {
      if (current !== s || closing) return;
      deckItems = items;
      dock.set([boxItem, ...items.map((i) => ({ label: `${i.card.name}${i.quantity > 1 ? `, ${i.quantity} cópias` : ''}`, ...cardArt(i) }))], 0);
    }, () => undefined);
  }
  /** Troca o que está em tela (caixa ⇄ carta do deck). Com a prévia, o novo modelo nasce no lugar dela, de frente, e sobe. */
  function pickFromDock(i: number, from: DOMRect | null) {
    if (!current || closing || !hero || current.it.kind !== 'box') return;
    const target = i === 0 ? null : deckItems[i - 1] ?? null;
    if ((target?.id ?? null) === (shownCard?.id ?? null)) return;
    if (focus) setFocus(false);
    if (mode !== 'box') void setMode('box');
    if (lidOn) setLidUi(false);
    lid.snap(0);
    B.scene.remove(hero.group);
    if (shownCard) hero.dispose(); else boxHero = hero;
    const next = target ? buildCard(lookOf(target)) : boxHero!;
    if (!target) boxHero = null;
    shownCard = target; hero = next; hero.setOpen(0); B.scene.add(hero.group);
    acervoEl.classList.toggle('card-shown', !!target);
    if (from && !calm) {
      hx.snap(from.left + from.width / 2); hy.snap(from.top + from.height / 2);
      hs.snap(from.height / (hero.size.y * B.ppc)); rx.snap(0); ry.snap(0);
    } else { rx.snap(0.1); ry.snap(0); }
    sc = 0; fitHero(); rx.t = 0.1; ry.t = target ? 0 : SHELF_POSE.ry * 0.6;
    idleAt = performance.now() + 2600;
    fillSheet(target ? cardThing(target) : current.it);
    if (!calm) body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    announce(target ? `Carta ${target.card.name}` : `Caixa ${current.it.name}`);
  }
  listBtn.onclick = () => {
    if (shownCard) { dock.mark(0); pickFromDock(0, null); }
    if (peek) setPeek(false);
    requestAnimationFrame(() => body.scrollTo({ top: itemsBox.offsetTop - body.offsetTop, behavior: calm ? 'auto' : 'smooth' }));
  };

  /** Região livre para a caixa aberta: acima da folha (folha embaixo) ou à esquerda dela (painel lateral). */
  function freeRegion() {
    const W = B.W, H = B.H, v = getComputedStyle(veil);
    const sa = { t: parseFloat(v.paddingTop) || 0, r: parseFloat(v.paddingRight) || 0, b: parseFloat(v.paddingBottom) || 0, l: parseFloat(v.paddingLeft) || 0 };
    const m = Math.round(Math.max(14, Math.min(40, Math.min(W, H) * 0.04)));
    const imm = acervoEl.classList.contains('immersive');
    if (focus) return { x0: sa.l + m, y0: sa.t + m, x1: W - sa.r - m, y1: H - sa.b - 84 };
    if (docked() === 'side')
      return { x0: sa.l + m, y0: sa.t + m, x1: (peek || imm ? W - sa.r : sheet.offsetLeft) - m, y1: H - sa.b - m };
    const bottom = imm ? H - sa.b : peek ? H - head.offsetHeight - sa.b : sheet.offsetTop;
    return { x0: sa.l + m, y0: sa.t + m, x1: W - sa.r - m, y1: bottom - m };
  }
  const tmpPos = new THREE.Vector3(), tmpRot = new THREE.Euler(), tmpScale = new THREE.Vector3();
  /** Retângulo na tela da caixa numa pose hipotética (centro em px, escala, giro, tampa). */
  function rectAt(cx: number, cy: number, s: number, rxv: number, ryv: number, open: number) {
    const g = hero!.group, w = B.toWorld(cx, cy);
    g.position.set(w.x, w.y, 0); g.scale.setScalar(s); g.rotation.set(rxv, ryv, 0); hero!.setOpen(open);
    return heroRect(0);
  }
  /**
   * Alvo da caixa aberta: cabe na região livre com margem (perspectiva incluída, medindo a projeção real),
   * centralizada nela. Tampa fechada: mede vários ângulos do giro; tampa aberta: a pose de frente.
   */
  function fitHero() {
    if (!hero || !current || closing) return;
    const R = freeRegion();
    const rw = Math.max(40, R.x1 - R.x0), rh = Math.max(40, R.y1 - R.y0);
    const gx = (R.x0 + R.x1) / 2, gy = (R.y0 + R.y1) / 2;
    const maxW = Math.min(rw * (lidOn ? 0.96 : 0.84), 1100), maxH = Math.min(rh * (lidOn ? 0.92 : 0.84), 860);
    const angles = lidOn ? [0] : [0, 0.4, 0.8, 1.2, Math.PI / 2];
    const rxv = lidOn ? 0.08 : 0.1, open = lidOn ? 1 : 0;
    const g = hero.group;
    B.camera.updateMatrixWorld(); // a projeção abaixo não pode depender de já ter havido um render
    tmpPos.copy(g.position); tmpRot.copy(g.rotation); tmpScale.copy(g.scale);
    let s = sc > 0 ? sc : k, cx = gx, cy = gy;
    for (let i = 0; i < 5; i++) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const a of angles) {
        const r = rectAt(cx, cy, s, rxv, a, open);
        x0 = Math.min(x0, r.x0); y0 = Math.min(y0, r.y0); x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1);
      }
      const f = Math.min(maxW / (x1 - x0), maxH / (y1 - y0));
      // o desvio do retângulo em relação ao pivô escala junto com a caixa
      const ox = (x0 + x1) / 2 - cx, oy = (y0 + y1) / 2 - cy;
      s *= f; cx = gx - ox * f; cy = gy - oy * f;
    }
    g.position.copy(tmpPos); g.rotation.copy(tmpRot); g.scale.copy(tmpScale); hero.setOpen(lid.x);
    if (!lidOn) sc = s;
    hx.t = cx; hy.t = cy; hs.t = s;
  }
  // mudou o tamanho da tela/folha com a caixa aberta: reposiciona (nada fica fora da tela)
  let refitRaf = 0;
  const refit = () => {
    cancelAnimationFrame(refitRaf);
    refitRaf = requestAnimationFrame(() => {
      if (!current || !hero) return;
      if (closing) { const p = shelfPx(current); hx.t = p.x; hy.t = p.y; hs.t = k; }
      else { fitHero(); if (mode !== 'box') placeArt(); }
    });
  };
  B.onResize = refit;
  const safeB = () => parseFloat(getComputedStyle(veil).paddingBottom) || 0;
  const sheetRO = new ResizeObserver(() => { sheet.style.setProperty('--peek', `${head.offsetHeight + safeB()}px`); refit(); });
  sheetRO.observe(sheet); sheetRO.observe(head);

  /** Cartas de cada caixa (uma busca por abertura, compartilhada pela ficha e pela caixa 3D). */
  const boxItems = new Map<string, Promise<Item[]>>();
  const cardsOf = (slug: string) => {
    let p = boxItems.get(slug);
    if (!p) { p = api.boxCards(slug); p.catch(() => boxItems.delete(slug)); boxItems.set(slug, p); }
    return p;
  };
  const note = (t: string) => h('p', { class: 'muted' }, t);
  const dot = (raw: string, label: string, hex = safeHex(raw)) => h('i', { class: 'sw', style: `background:${hex}`, title: `${label} ${hex}`, role: 'img', 'aria-label': `${label} ${hex}` });
  const cell = (k: string, v: Node | string | null | undefined, wide = false) => v ? h('div', { class: `spec${wide ? ' wide' : ''}` }, h('dt', {}, k), h('dd', {}, v)) : null;
  function cardRow(i: Item) {
    const src = thumbOf(i.card.imageUrl);
    const img = src ? h('img', { src, alt: '', loading: 'lazy', draggable: false, referrerPolicy: 'no-referrer' }) : null;
    if (img) img.onerror = () => img.remove();
    return h('li', { class: 'card-row' }, h('span', { class: 'card-thumb', 'aria-hidden': 'true' }, img),
      h('span', { class: 'card-tx' }, h('b', {}, i.card.name), h('small', {}, [i.card.setName, i.card.localId && `nº ${i.card.localId}`, i.finish !== 'NORMAL' && CARD_FINISH_LABEL[i.finish]].filter(Boolean).join(' · '))),
      h('span', { class: 'qty', 'aria-label': plural(i.quantity, 'cópia', 'cópias') }, `×${i.quantity}`));
  }
  /** Valor da caixa: um total por fonte de preço (cada uma na sua moeda, sem somar entre si). */
  function renderValue(v: Value) {
    const priced = v.totals.filter((t) => t.pricedCopies > 0);
    if (!v.copies) return valueEl.replaceChildren(note('Caixa vazia por enquanto.'));
    if (!priced.length) return valueEl.replaceChildren(note('Ainda sem preço. Os preços chegam todo dia às 6h.'));
    valueEl.replaceChildren(h('dl', { class: 'totals' }, ...priced.map((t) => h('div', {},
      h('dt', {}, SOURCE_LABEL[t.source]),
      h('dd', {}, h('b', {}, money(t.amount, t.currency)),
        h('small', {}, [t.unpricedCopies ? `${t.pricedCopies} de ${t.pricedCopies + t.unpricedCopies} cópias com preço` : '', t.pricedOn ? `preço de ${fmtDay(t.pricedOn)}` : ''].filter(Boolean).join(' · ')))))));
  }
  /** Preço da carta: último valor de cada fonte (no acabamento dela) e a linha dos últimos 90 dias. */
  function renderPrices(points: PricePoint[], i: Item) {
    const mine = points.some((p) => p.finish === i.finish) ? points.filter((p) => p.finish === i.finish) : points;
    if (!mine.length) return valueEl.replaceChildren(note('Ainda sem preço. Os preços chegam todo dia às 6h.'));
    const bySource = new Map<string, PricePoint[]>();
    for (const p of [...mine].sort((a, b) => a.date.localeCompare(b.date))) { const l = bySource.get(p.source) ?? []; l.push(p); bySource.set(p.source, l); }
    const rows = [...bySource.values()].map((l) => {
      const last = l[l.length - 1], each = money(last.amount, last.currency);
      return h('div', {}, h('dt', {}, SOURCE_LABEL[last.source]),
        h('dd', {}, h('b', {}, i.quantity > 1 ? money(last.amount * i.quantity, last.currency) : each),
          h('small', {}, [i.quantity > 1 ? `${each} cada` : '', `preço de ${fmtDay(last.date)}`].filter(Boolean).join(' · '))));
    });
    const series = [...bySource.values()].find((l) => l.length > 1);
    valueEl.replaceChildren(h('dl', { class: 'totals' }, ...rows), series ? spark(series) : '');
  }
  function spark(l: PricePoint[]) {
    const W = 300, H = 64, vs = l.map((p) => p.amount), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
    const pts = l.map((p, n) => `${((n / (l.length - 1)) * W).toFixed(1)},${(H - 4 - ((p.amount - lo) / span) * (H - 8)).toFixed(1)}`).join(' ');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'spark');
    svg.setAttribute('role', 'img');
    const first = l[0], last = l[l.length - 1];
    svg.setAttribute('aria-label', `${SOURCE_LABEL[last.source]}: de ${money(first.amount, first.currency)} em ${fmtDay(first.date)} para ${money(last.amount, last.currency)} em ${fmtDay(last.date)}`);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('points', pts); line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', '2'); line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(line);
    return h('figure', { class: 'spark-box' }, svg, h('figcaption', {}, `${SOURCE_LABEL[last.source]} · ${fmtDay(first.date)} a ${fmtDay(last.date)}`));
  }

  /** A folha é uma ficha: caixa (cartas, valor, medidas) ou carta solta (estado, idioma, preço e histórico). */
  let sheetTok = 0;
  function fillSheet(it: Thing) {
    const tok = ++sheetTok;
    body.scrollTop = 0;   // a ficha anterior pode ter ficado rolada
    titleEl.textContent = it.name;
    const isBox = it.kind === 'box';
    modes.hidden = !isBox; lidBar.hidden = !isBox;
    openBtn.textContent = isBox ? 'Abrir' : 'De perto'; openBtn.ariaLabel = isBox ? 'Abrir tampa' : 'Ver a carta de perto';
    valueEl.replaceChildren(note('Carregando…'));
    const about = isBox ? it.box.description ?? '' : it.item.notes ?? '';
    aboutLabel.textContent = isBox ? 'Sobre' : 'Notas';
    conceptEl.textContent = about; conceptEl.classList.remove('open');
    aboutBox.hidden = !about; conceptMore.hidden = about.length <= 150; conceptMore.textContent = 'Ler mais'; conceptMore.ariaExpanded = 'false';
    const fail = () => { if (tok === sheetTok) valueEl.replaceChildren(note('Não foi possível ler os preços agora.')); };
    if (isBox) {
      const d = it.drop;
      metaEl.replaceChildren(...[it.box.subtitle, plural(it.count, 'carta', 'cartas')].filter(Boolean).map((t) => h('span', {}, t!)));
      itemsBox.hidden = false; itemsEl.replaceChildren(h('li', { class: 'muted' }, 'Carregando…'));
      cardsOf(it.key).then((items) => {
        if (tok !== sheetTok) return;
        itemsEl.replaceChildren(...(items.length ? items.map(cardRow) : [h('li', { class: 'muted' }, 'Nenhuma carta guardada ainda.')]));
      }, () => { if (tok === sheetTok) itemsEl.replaceChildren(h('li', { class: 'muted' }, 'Não foi possível carregar as cartas.')); });
      api.boxValue(it.key).then((v) => { if (tok === sheetTok) renderValue(v); }, fail);
      specsEl.replaceChildren(...[
        cell('Medidas', `${d.w} × ${d.h} × ${d.d} mm`),
        cell('Abertura', d.openMode === 'book' ? 'Livro (capa lateral)' : 'Tampa no topo'),
        cell('Acabamento', FINISH[d.finish]),
        cell('Cores', h('span', { class: 'sw-row' }, dot(d.inner, 'Interior'), dot(d.tissue, 'Forro'))),
        cell('Tags', d.tags.length ? h('span', { class: 'tags' }, ...d.tags.map((t) => h('span', { class: 'tag' }, t))) : null, true),
      ].filter((c): c is HTMLDivElement => !!c));
    } else {
      const i = it.item, c = i.card;
      metaEl.replaceChildren(...[c.setName, c.localId && `nº ${c.localId}`, c.rarity].filter(Boolean).map((t) => h('span', {}, t!)));
      itemsBox.hidden = true;
      api.prices(c.id).then((p) => { if (tok === sheetTok) renderPrices(p, i); }, fail);
      specsEl.replaceChildren(...[
        cell('Cópias', String(i.quantity)),
        cell('Estado', CONDITION_LABEL[i.condition]),
        cell('Idioma', langName(i.language)),
        cell('Acabamento', CARD_FINISH_LABEL[i.finish]),
        cell('Coleção', c.setName),
        cell('Raridade', c.rarity),
      ].filter((x): x is HTMLDivElement => !!x));
    }
    setLidUi(false);
  }
  function setLidUi(on: boolean) {
    lidOn = on;
    lidBar.textContent = on ? 'Fechar tampa' : 'Abrir tampa'; lidBar.ariaPressed = String(on);
  }

  /** Filtra a prateleira por tag (tocar na tag ativa, ou em "Todas", mostra tudo de novo). */
  function applyTag(t: string) {
    if (current) return;
    tagSel = t === tagSel ? '' : t;
    tagBtns.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.tag ?? '') === tagSel)));
    const vis = new Set(shown());
    for (const sl of slots) if (sl.box) sl.box.group.visible = vis.has(sl);
    groupRows(true);
    scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    placeAll();
    announce(tagSel ? `${vis.size} ${vis.size === 1 ? 'item' : 'itens'} com a tag ${tagSel}` : 'Tudo à mostra');
  }

  /* ---------- folha recolhida: só a caixa em tela ---------- */
  const docked = () => getComputedStyle(sheet).getPropertyValue('--dock').trim();
  function setPeek(on: boolean) {
    if (!current || closing || peek === on) return;
    peek = on;
    sheet.classList.toggle('peek', on); acervoEl.classList.toggle('peeked', on);
    grab.ariaExpanded = String(!on); grab.ariaLabel = on ? 'Mostrar detalhes' : 'Recolher detalhes';
    // o que está fora da faixa visível não recebe foco nem leitor de tela
    body.inert = foot.inert = on;
    grab.dataset.tip = on ? 'Mostrar detalhes' : 'Recolher';
    peekTab.hidden = !(on && docked() === 'side');
    announce(on ? 'Detalhes recolhidos' : 'Detalhes à mostra');
    refit();
    if (!on) setTimeout(() => { if (current === slotNow() && !closing && !peek) sheet.focus({ preventScroll: true }); }, 0);
  }
  const slotNow = () => current;
  grab.onclick = () => { if (!justDragged) { autoPeek = false; setPeek(!peek); } };
  peekTab.onclick = () => setPeek(false);
  let justDragged = false;

  /* ---------- modos Caixa · Arte · Planificada ---------- */
  let artUrls: string[] = [];
  let facesSrc: Partial<Record<Face, Promise<string | undefined>>> = {}, panoSrc: string | null = null;
  let face: Face = 'front';
  let zoom: Zoom | null = null;
  let panoRatio = 1, buildToken = 0;
  const releaseArt = () => { artUrls.forEach((u) => URL.revokeObjectURL(u)); artUrls = []; facesSrc = {}; panoSrc = null; };
  const own = (u: string) => { artUrls.push(u); return u; };

  /** O quadro da arte ocupa exatamente a região livre (acima da folha / ao lado do painel). */
  function placeArt() {
    const R = freeRegion();
    Object.assign(artView.style, { left: `${R.x0}px`, top: `${R.y0 - 6}px`, width: `${Math.max(80, R.x1 - R.x0)}px`, height: `${Math.max(80, R.y1 - R.y0 + 6)}px` });
    fitArt();
  }
  /** Imagem "contida" no quadro, em px (o SVG das guias acompanha o mesmo retângulo). */
  function fitArt() {
    const W = artHost.clientWidth, H = artHost.clientHeight; if (!W || !H) return;
    const r = mode === 'pano' ? panoRatio : (artImg.naturalWidth && artImg.naturalHeight ? artImg.naturalWidth / artImg.naturalHeight : 1);
    let w = W, hh = W / r; if (hh > H) { hh = H; w = H * r; }
    artWrap.style.width = `${Math.round(w)}px`; artWrap.style.height = `${Math.round(hh)}px`;
  }
  artImg.addEventListener('load', fitArt);

  async function texSet() { return heroTexP ? await heroTexP : null; }
  /** Uma face por vez, sob demanda: converter as seis antes de mostrar a primeira atrasava a Arte em aparelhos lentos. */
  function faceUrl(f: Face): Promise<string | undefined> {
    return (facesSrc[f] ??= texSet().then(async (t) => {
      const c = t?.[f]?.image as HTMLCanvasElement | undefined;
      return c ? own(await canvasUrl(c)) : undefined;
    }));
  }
  /** Planificada: a faca como foi enviada; no modo "uma imagem por face", compõe a cruz; sem arte, mostra o gabarito. */
  async function panoUrl(d: Drop): Promise<{ url: string; note: string }> {
    if (panoSrc) return { url: panoSrc, note: '' };
    const { rects, totalW, totalH } = dielineRects(d.w, d.h, d.d);
    panoRatio = totalW / totalH;
    const fullArt = d.fullArt ? await d.fullArt().catch(() => d.art) : d.art;
    if (d.artMode === 'dieline' && fullArt.dieline) return { url: (panoSrc = own(URL.createObjectURL(fullArt.dieline))), note: '' };
    const t = await texSet();
    const has = !!t && FACES.some((f) => t[f]);
    if (!has) return { url: (panoSrc = own(await canvasUrl(templateCanvas(d.w, d.h, d.d)))), note: 'Sem arte enviada: mostrando o gabarito.' };
    const k = 2400 / Math.max(totalW, totalH), c = document.createElement('canvas');
    c.width = Math.round(totalW * k); c.height = Math.round(totalH * k);
    const g = c.getContext('2d')!; g.fillStyle = '#17171b'; g.fillRect(0, 0, c.width, c.height);
    for (const f of FACES) { const im = t![f]?.image as HTMLCanvasElement | undefined, r = rects[f]; if (im) g.drawImage(im, r.x * k, r.y * k, r.w * k, r.h * k); }
    return { url: (panoSrc = own(await canvasUrl(c))), note: '' };
  }
  /** Guias de dobra: retângulos no SVG (traço fino que não escala) e nomes das faces em HTML (sempre ≥ 12 px). */
  function drawGuides(d: Drop) {
    const { rects, totalW, totalH } = dielineRects(d.w, d.h, d.d);
    guidesSvg.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);
    const ns = 'http://www.w3.org/2000/svg';
    guidesSvg.replaceChildren(...FACES.map((f) => {
      const r = rects[f], rc = document.createElementNS(ns, 'rect');
      for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.h, fill: 'none', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 1.4, 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke' })) rc.setAttribute(k, String(v));
      return rc;
    }));
    artLabels.replaceChildren(...FACES.map((f) => {
      const r = rects[f];
      // faces estreitas (laterais): nome na vertical, para caber dentro da face
      return h('span', { class: r.w < r.h * 0.5 ? 'v' : '', style: `left:${((r.x + r.w / 2) / totalW) * 100}%;top:${((r.y + r.h / 2) / totalH) * 100}%` }, FACE_SHORT[f]);
    }));
  }
  async function showFace(f: Face) {
    if (!current) return;
    face = f; zoom?.reset();
    faceTabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.face === f; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' as ScrollBehavior }); });
    const tok = ++buildToken, src = await faceUrl(f);
    if (tok !== buildToken || mode !== 'art') return;
    artEmpty.hidden = !!src; artWrap.style.visibility = src ? '' : 'hidden';
    artImg.alt = `${FACE_SHORT[f]} da caixa ${current.it.name}`;
    if (src) artImg.src = src; else artImg.removeAttribute('src');
    announce(FACE_SHORT[f]);
  }
  function stepFace(dir: -1 | 1) {
    const i = FACE_ORDER.indexOf(face), n = (i + dir + FACE_ORDER.length) % FACE_ORDER.length;
    void showFace(FACE_ORDER[n]);
  }
  async function setMode(m: Mode, instant = false) {
    if (!current || (closing && !instant) || mode === m || current.it.kind !== 'box' || shownCard) return;
    const tok = ++buildToken; mode = m;
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
    acervoEl.dataset.mode = m;
    const art = m !== 'box';
    artView.hidden = !art; artView.classList.toggle('pano', m === 'pano'); artView.classList.toggle('face', m === 'art');
    heroCanvas.style.visibility = art ? 'hidden' : '';
    zoom?.reset();
    if (!art) { artNote.hidden = true; setImmersive(false); if (autoPeek) { autoPeek = false; setPeek(false); } if (hero) fitHero(); announce('Caixa em 3D'); return; }
    if (docked() !== 'side' && !peek) { setPeek(true); autoPeek = true; }   // celular: a folha recolhe sozinha para a arte ganhar espaço
    placeArt();
    if (m === 'art') { guidesSvg.replaceChildren(); artLabels.replaceChildren(); artNote.hidden = true; await showFace(face); announce('Arte da caixa'); }
    else {
      artEmpty.hidden = true; artWrap.style.visibility = '';
      const d = current.it.drop, r = await panoUrl(d);
      if (tok !== buildToken || mode !== 'pano') return;
      drawGuides(d); artImg.alt = `Planificação da caixa ${d.name}`; artImg.src = r.url;
      artNote.textContent = r.note; artNote.hidden = !r.note; fitArt(); announce('Planificada');
    }
  }
  /** Volta ao estado inicial (caixa 3D, folha aberta) ao abrir ou fechar uma caixa. */
  function resetView(dropArt = false) {
    peek = false; sheet.classList.remove('peek'); acervoEl.classList.remove('peeked'); peekTab.hidden = true;
    grab.ariaExpanded = 'true'; grab.ariaLabel = 'Recolher detalhes';
    body.inert = foot.inert = false; acervoEl.classList.remove('immersive', 'focus'); faceTabs.inert = guidesBtn.inert = false;
    focus = false; autoPeek = false; zoomT = 1; boxBar.inert = true; setTheme(false);
    mode = 'box'; ++buildToken; delete acervoEl.dataset.mode;
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === 'box')));
    artView.hidden = true; heroCanvas.style.visibility = ''; artView.classList.remove('guides', 'pano', 'face'); guidesBtn.ariaPressed = 'false';
    zoom?.reset(); face = 'front';
    if (dropArt) { artImg.removeAttribute('src'); releaseArt(); }
  }
  /** Espaço da caixa: a folha desce inteira; ficam a caixa e uma barra com zoom, tampa, fundo e "Ficha". */
  function setFocus(on: boolean) {
    if (!current || closing || focus === on) return;
    focus = on; acervoEl.classList.toggle('focus', on);
    boxBar.inert = !on; sheet.inert = on;
    if (!on) { zoomT = 1; sheet.focus({ preventScroll: true }); } else lidBar.focus({ preventScroll: true });
    announce(on ? 'Caixa em tela cheia. Barra com zoom, tampa e fundo embaixo.' : 'Ficha à mostra');
    refit();
  }
  function setTheme(light: boolean) {
    if (light) acervoEl.dataset.theme = 'light'; else delete acervoEl.dataset.theme;
    themeBtn.ariaPressed = String(light); themeBtn.ariaLabel = light ? 'Fundo escuro' : 'Fundo claro';
  }
  const zoomBy = (f: number) => { zoomT = Math.max(0.6, Math.min(3, zoomT * f)); idleAt = performance.now() + 3000; };
  openBtn.onclick = () => { if (!lidOn) toggleLid(); setFocus(true); };
  lidBar.onclick = () => toggleLid();
  fichaBtn.onclick = () => setFocus(false);
  zIn.onclick = () => zoomBy(1.25); zOut.onclick = () => zoomBy(0.8);
  themeBtn.onclick = () => setTheme(acervoEl.dataset.theme !== 'light');

  /** Tela cheia na Arte/Planificada: um toque esconde folha e controles (como o app Fotos); outro toque traz de volta. */
  function setImmersive(on: boolean) {
    if (acervoEl.classList.contains('immersive') === on) return;
    acervoEl.classList.toggle('immersive', on);
    faceTabs.inert = guidesBtn.inert = on;   // escondidos não recebem foco nem leitor de tela
    artHost.setAttribute('aria-label', on ? 'Toque para mostrar os controles' : 'Toque para ver em tela cheia');
    refit();
  }
  zoom = zoomable(artHost, artWrap, {
    onSwipe: (dir) => { if (mode === 'art') stepFace(dir); },
    onTap: () => { if (mode !== 'box') setImmersive(!acervoEl.classList.contains('immersive')); },
  });

  function openSlot(s: Slot) {
    if (current || !s.box || (s.it.kind === 'box' && !s.tex)) return;
    const r0 = s.el.getBoundingClientRect();
    if (r0.top < 40 || r0.bottom > innerHeight - 40) { scrollBy({ top: r0.top - innerHeight / 2 + r0.height / 2, behavior: 'instant' as ScrollBehavior }); placeAll(); shelf.render(); }
    current = s; closing = false; s.lift.snap(0);
    resetView();
    document.body.classList.add('locked');
    fillSheet(s.it);
    setupDock(s);
    const it = s.it;
    hero = it.kind === 'box' ? buildBox({ ...it.drop, textures: s.tex! }) : buildCard(lookOf(it.item));
    B.scene.add(hero.group);
    const p0 = shelfPx(s);
    hx.snap(p0.x); hy.snap(p0.y); hs.snap(k); rx.snap(SHELF_POSE.rx); ry.snap(SHELF_POSE.ry); lid.snap(0);
    s.box.group.visible = false; shelf.render();
    sc = 0; fitHero();
    // o modelo voa inteiro da prateleira para cima da folha (sem dar a volta), e a folha entra por baixo dele
    rx.t = 0.1; ry.t = SHELF_POSE.ry * 0.6;
    idleAt = performance.now() + 1900;
    veil.classList.add('on'); heroCanvas.classList.add('live'); acervoEl.classList.add('open'); acervoEl.dataset.open = s.it.key;
    header.inert = rowsEl.inert = tagbar.inert = true; sheet.inert = false;
    setTimeout(() => {
      if (current !== s || closing) return;
      sheet.classList.add('in');
      body.scrollTop = 0;
      sheet.focus({ preventScroll: true });
    }, calm ? 0 : 60);
    // caixa: textura em alta e as cartas por dentro, trocadas quando chegarem
    if (it.kind !== 'box') { heroTexP = null; return; }
    heroTexP = buildTextures(it.drop, B.renderer.capabilities.getMaxAnisotropy(), 2048);
    void Promise.all([heroTexP, cardsOf(it.key).catch(() => [] as Item[])]).then(([t, items]) => {
      if (current !== s || !hero) { Object.values(t).forEach((x) => x!.dispose()); return; }
      const nb = buildBox({ ...it.drop, textures: t, inside: deckInside(items) });
      heroTex = t;
      if (shownCard && boxHero) { boxHero.dispose(); boxHero = nb; return; }   // uma carta está em tela: a caixa nova espera a vez
      nb.group.position.copy(hero.group.position); nb.group.rotation.copy(hero.group.rotation); nb.group.scale.copy(hero.group.scale);
      nb.setOpen(lid.x); B.scene.remove(hero.group); hero.dispose(); B.scene.add(nb.group); hero = nb;
    });
  }

  function beginClose() {
    if (!current || closing) return;
    dock.hidePreview(); dragOff = 0;
    if (shownCard && boxHero && hero) {   // a carta do deck volta para dentro da caixa, e é a caixa que desce para a prateleira
      B.scene.remove(hero.group); hero.dispose(); hero = boxHero; boxHero = null; shownCard = null; B.scene.add(hero.group);
      acervoEl.classList.remove('card-shown');
    }
    closing = true; sheet.style.transform = ''; sheet.classList.remove('in', 'peek'); veil.classList.remove('on'); acervoEl.classList.remove('open');
    peekTab.hidden = true; resetView(true);
    header.inert = rowsEl.inert = tagbar.inert = false;
    if (sheet.contains(document.activeElement) || document.activeElement === sheet) current.el.focus({ preventScroll: true });
    sheet.inert = true;
    setLidUi(false); lid.t = 0;
    const n = Math.round(ry.x / TAU); ry.x -= n * TAU; ry.t = SHELF_POSE.ry;
    rx.t = SHELF_POSE.rx;
    const p = shelfPx(current); hx.t = p.x; hy.t = p.y; hs.t = k;
    closeAt = performance.now();
  }
  function finishClose() {
    const s = current!; B.scene.remove(hero!.group); hero!.dispose(); hero = null;
    boxHero?.dispose(); boxHero = null; shownCard = null;
    if (heroTex) { Object.values(heroTex).forEach((t) => t!.dispose()); heroTex = null; }
    s.box!.group.visible = true; dirtyA = true;
    heroCanvas.classList.remove('live'); document.body.classList.remove('locked');
    current = null; closing = false; B.renderer.clear(); delete acervoEl.dataset.open; heroTexP = null;
  }

  /* ---------- interações ---------- */
  slots.forEach((s) => {
    const up = (on: boolean) => { if (!calm) s.lift.t = on ? 1 : 0; };
    s.el.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && up(true));
    s.el.addEventListener('pointerleave', () => up(false));
    s.el.addEventListener('focus', () => usingKeyboard() && s.el.matches(':focus-visible') && up(true));
    s.el.addEventListener('blur', () => up(false));
  });
  slots.forEach((s) => s.el.addEventListener('click', () => {
    if (!s.box || current) return;
    history.pushState({ open: true }, '', pathOf(s.it));
    openSlot(s);
  }));
  const uiClose = () => {
    if (!current || closing) return;
    if (history.state?.open) history.back();
    else { history.replaceState({}, '', demoPath('/'));  beginClose(); }
  };
  closeBtn.onclick = uiClose; veil.onclick = uiClose;
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;   // a doca já tratou (setas na faixa)
    if (e.key === 'Escape') { if (focus) setFocus(false); else uiClose(); }
    // setas giram a caixa aberta (teclado)
    else if (!current && /^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key)) {
      // setas navegam entre as caixas da prateleira (grade de --c colunas)
      const vis = shown();
      const i = vis.findIndex((s) => s.el === document.activeElement);
      if (i < 0) return;
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? vis.length - 1
        : i + ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols } as Record<string, number>)[e.key];
      if (vis[j]) { vis[j].el.focus(); e.preventDefault(); }
    }
    else if (current && !closing && mode === 'art' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target as HTMLElement).closest('input,textarea,select')) {
      stepFace(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault();
    }
    else if (current && !closing && mode === 'box' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target as HTMLElement).closest('input,textarea,select')) {
      ry.t += (e.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 4; idleAt = performance.now() + 3500; e.preventDefault();
    }
  };
  addEventListener('keydown', onKey);

  const toggleLid = () => {
    if (!hero || closing || mode !== 'box' || current?.it.kind !== 'box' || shownCard) return;
    setLidUi(!lidOn); lid.t = lidOn ? 1 : 0;
    if (lidOn) { ry.t = Math.round(ry.x / TAU) * TAU; rx.t = 0.08; }
    fitHero(); idleAt = performance.now() + 2500;
  };

  shareBtn.onclick = async () => {
    if (!current) return;
    const it = current.it;
    const r = await share(it.name, it.kind === 'box' ? `Veja a caixa ${it.name} em 3D` : `Veja a carta ${it.name} em 3D`, `${location.origin}${pathOf(it)}`);
    if (r !== 'cancel') flashDone(shareBtn);
  };

  // arrastar para girar; toque curto fora da caixa fecha; toque duplo na caixa abre a tampa
  const TAP_MOVE = 6, TAP_MS = 350;
  let drag: { x: number; y: number; dx: number; x0: number; y0: number; t0: number; moved: boolean } | null = null;
  let lastTap = 0;
  const corner = new THREE.Vector3(), bb = new THREE.Box3();
  /** Retângulo da caixa na tela (projeção dos 8 cantos), com folga para o dedo. */
  function heroRect(pad = 18) {
    hero!.group.updateMatrixWorld(true); bb.setFromObject(hero!.group);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).project(B.camera);
      const px = (corner.x + 1) / 2 * B.W, py = (1 - corner.y) / 2 * B.H;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }
  const onHero = (x: number, y: number) => { const r = heroRect(); return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; };

  // pinça (dois dedos) e roda do mouse dão zoom na caixa; um dedo gira
  const pts = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; z: number } | null = null;
  const pdist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  heroCanvas.addEventListener('pointerdown', (e) => {
    if (!hero || closing) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    heroCanvas.setPointerCapture(e.pointerId);
    if (pts.size === 2) { pinch = { d: pdist(), z: zoomT }; drag = null; heroCanvas.classList.remove('grabbing'); return; }
    drag = { x: e.clientX, y: e.clientY, dx: 0, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false };
  });
  heroCanvas.addEventListener('wheel', (e) => { if (!hero || closing || mode !== 'box') return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  heroCanvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch && pts.size === 2) { zoomT = Math.max(0.6, Math.min(3, pinch.z * pdist() / pinch.d)); idleAt = performance.now() + 3000; return; }
    if (!drag) {
      if (hero && !closing && e.pointerType === 'mouse') heroCanvas.style.cursor = onHero(e.clientX, e.clientY) ? 'grab' : '';
      return;
    }
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < TAP_MOVE) return;
    if (!drag.moved) { drag.moved = true; heroCanvas.classList.add('grabbing'); }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.dx = dx;
    ry.x += dx * 0.012; ry.t = ry.x; ry.v = 0;
    rx.x = Math.max(-0.6, Math.min(0.9, rx.x + dy * 0.008)); rx.t = rx.x; rx.v = 0;
    idleAt = performance.now() + 2500;
  });
  const endDrag = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!drag) return;
    const d = drag; drag = null; heroCanvas.classList.remove('grabbing');
    if (d.moved) { ry.t = ry.x + d.dx * 0.012 * (calm ? 2 : 7); idleAt = performance.now() + 2500; return; }
    if (e.type !== 'pointerup' || performance.now() - d.t0 > TAP_MS || !hero || closing) return;
    if (!onHero(e.clientX, e.clientY)) { lastTap = 0; uiClose(); return; }
    const now = performance.now();
    if (now - lastTap < 380) { lastTap = 0; toggleLid(); } else lastTap = now;
  };
  heroCanvas.addEventListener('pointerup', endDrag); heroCanvas.addEventListener('pointercancel', endDrag);

  // A alça (ou qualquer ponto da folha) arrasta: para baixo RECOLHE a folha (só a caixa fica em tela) e, já recolhida,
  // para baixo de novo fecha; para cima traz a folha de volta. No painel lateral o arrasto para a direita recolhe.
  // Distância ou "peteleco" rápido; no sentido sem efeito há resistência elástica. O toque vertical no painel lateral continua rolando.
  let sd: { x: number; y: number; d: number; t: number; v: number; axis: '' | 'x' | 'y'; onGrab: boolean } | null = null;
  const shift = (d: number, axis: 'x' | 'y') => axis === 'x' ? `translateX(${d}px)` : peek ? `translateY(calc(100% - var(--peek, 120px) + ${d}px))` : `translateY(${d}px)`;
  head.addEventListener('pointerdown', (e) => {
    const btn = (e.target as HTMLElement).closest('button,a');
    if ((btn && btn !== grab) || !current || closing || e.button > 0) return;
    sd = { x: e.clientX, y: e.clientY, d: 0, t: performance.now(), v: 0, axis: '', onGrab: btn === grab };
  });
  head.addEventListener('pointermove', (e) => {
    if (!sd) return;
    const rx0 = e.clientX - sd.x, ry0 = e.clientY - sd.y, now = performance.now();
    if (!sd.axis) {
      if (Math.hypot(rx0, ry0) < 6) return;
      sd.axis = docked() === 'side' && Math.abs(rx0) > Math.abs(ry0) ? 'x' : 'y';
      head.setPointerCapture(e.pointerId); sheet.classList.add('drag');
    }
    const raw = sd.axis === 'x' ? rx0 : ry0;
    const d = peek || raw >= 0 ? raw : -Math.sqrt(-raw) * 2.2;
    sd.v = (d - sd.d) / Math.max(1, now - sd.t); sd.t = now; sd.d = d;
    sheet.style.transform = shift(d, sd.axis);
    if (sd.axis === 'y') dragOff = d;
  });
  const sheetUp = () => {
    const g = sd; sd = null; sheet.classList.remove('drag');
    if (!g) return;
    sheet.style.transform = '';
    if (dragOff) { hy.x += dragOff; dragOff = 0; refit(); }   // solta: a caixa sai de onde está e a mola leva ao lugar novo
    if (!g.axis) { if (peek && !g.onGrab) setPeek(false); return; }   // toque na faixa recolhida: abre (a alça tem o próprio clique)
    justDragged = true; setTimeout(() => { justDragged = false; }, 50);
    const down = g.d > 60 || (g.d > 20 && g.v > 0.6);
    if (peek) { if (g.d < -40 || g.v < -0.5) setPeek(false); else if (down) uiClose(); }
    else if (down) setPeek(true);
  };
  head.addEventListener('pointerup', sheetUp); head.addEventListener('pointercancel', sheetUp);

  /* ---------- loop ---------- */
  let raf = 0, last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    if (current && hero) {
      if (!calm && !closing && !drag && !lidOn && now > idleAt) { ry.t += dt * 0.7; rx.t = 0.1; }
      [hx, hy, hs, rx, ry, lid].forEach((s) => {
        if (drag?.moved && (s === rx || s === ry)) return; s.step(dt);
      });
      const pw = B.toWorld(hx.x, hy.x + dragOff);   // dragOff: a caixa anda junto com a folha enquanto ela é arrastada
      zoomK += (zoomT - zoomK) * Math.min(1, dt * 10);
      hero.group.position.set(pw.x, pw.y, 0); hero.group.scale.setScalar(hs.x * zoomK);
      hero.group.rotation.set(rx.x, ry.x, 0); hero.setOpen(lid.x);
      if (mode === 'box' || closing) B.render();
      if (closing && ((hx.done && hy.done && hs.done && ry.done && rx.done) || now - closeAt > 1100)) finishClose();
    }
    for (const s of slots) {
      if (!s.box) continue;
      let moved = false;
      if (s.intro !== undefined) {
        s.intro = Math.min(1, s.intro + dt / 0.45);
        fade(s, easeOut(s.intro));
        if (s.intro >= 1) { s.intro = undefined; fade(s, 1); }
        moved = true;
      }
      if (!s.lift.done) { s.lift.step(dt); if (s.lift.done) s.lift.snap(s.lift.t); moved = true; }
      if (moved && s !== current) { pose(s); dirtyA = true; }
    }
    if (dirtyA) { shelf.render(); dirtyA = false; }
  };
  raf = requestAnimationFrame(frame);

  /* ---------- rota ---------- */
  const find = (kind: Thing['kind'], key: string) => slots.find((s) => s.it.kind === kind && s.it.key === key);
  const sync = () => {
    const m = location.pathname.match(/^\/(c|carta)\/([^/]+)/);
    if (m) { const s = find(m[1] === 'c' ? 'box' : 'card', decodeURIComponent(m[2])); if (s && !current) openSlot(s); }
    else if (current && !closing) beginClose();
  };
  void Promise.allSettled(loading).then(() => { sync(); });

  return {
    sync,
    cleanup() {
      cancelAnimationFrame(raf); cancelAnimationFrame(refitRaf); dock.dispose(); sheetRO.disconnect(); removeEventListener('scroll', onScroll); removeEventListener('keydown', onKey);
      document.body.classList.remove('locked'); shelf.dispose(); B.dispose();
    },
  };
}
