import '@fontsource/instrument-serif/400-italic.css';
import * as THREE from 'three';
import { Spring } from '../anim';
import { buildBox, type BuiltBox } from '../box';
import { DROPS, KIND_LABEL, pad3, RARITY, START_OWNED, type CDrop } from '../colecao/data';
import { dropFaces, KBOX, mysteryFaces } from '../colecao/kraft';
import { carregarModelos } from '../colecao/modelos';
import { buildPiece, type Piece } from '../colecao/pieces';
import { buildRail, wallShadow } from '../colecao/rack';
import { GL } from '../gl';
import { createStage, type Stage } from '../stage';
import { announce, h, icon, reducedMotion, share, toast } from '../ui';
import type { Page } from './acervo';

/**
 * /colecao — demo de coleção para lojas (feita para a The Unlucky Cass).
 *
 * Uma arara: as peças pendem de cabides num trilho cromado, viradas de lado como numa loja de verdade.
 * Passou o mouse (ou o dedo, ou o foco do teclado): a peça gira de frente, cresce e as vizinhas abrem espaço.
 * Clicou: a peça vem para o centro, num vidro fosco, com setas para folhear. De lá dá para ver a caixa kraft.
 * As que a pessoa tem aparecem com cor; as que faltam, como fantasma. A caixa misteriosa revela uma que falta.
 * Dados fixos, sem API: abre na hora.
 */

const STORE = 'minha-bancada.colecao-demo';
const loadOwned = (): Set<string> => {
  try { const v = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (Array.isArray(v)) return new Set(v.filter((x) => DROPS.some((d) => d.id === x))); } catch { /* sem storage */ }
  return new Set(START_OWNED);
};
const saveOwned = (s: Set<string>) => { try { localStorage.setItem(STORE, JSON.stringify([...s])); } catch { /* modo privado */ } };

const TICKER = ['Demo feita para a The Unlucky Cass', 'Peças e artes de exemplo', 'Passe o mouse e abra a peça', 'Abra a caixa misteriosa'];
const IDLE_ROT = 1.32;          // rad: quase de lado, a peça vira uma fatia fina, como na arara
const PUSH = [0, 30, 13, 5];    // cm que as vizinhas se afastam da peça aberta (1ª, 2ª, 3ª…)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Slot {
  d: CDrop; i: number; row: number; col: number;
  btn: HTMLButtonElement; piece: Piece; holder: THREE.Group;
  shadow: ReturnType<typeof wallShadow>;
  hov: Spring; dx: Spring; phase: number; rest: number;
}
interface Row { root: THREE.Group; rail: ReturnType<typeof buildRail> | null; railY: number; first: number; n: number }

export async function colecaoPage(root: HTMLElement): Promise<Page> {
  const owned = loadOwned();
  const calm = reducedMotion();
  const has = (d: CDrop) => owned.has(d.id);
  const theme = document.querySelector('meta[name="theme-color"]');
  const themeWas = theme?.getAttribute('content') ?? null;
  theme?.setAttribute('content', '#e4e3df');

  /* ---------- DOM ---------- */
  const canvasEl = h('canvas', { class: 'gl rk-gl', 'aria-hidden': 'true' });
  const count = h('span', { class: 'rk-n', 'data-testid': 'count' });
  const shareBtn = h('button', { class: 'rk-link rk-share', type: 'button', ariaLabel: 'Compartilhar coleção' }, h('span', { class: 'lbl' }, 'Compartilhar'), icon('share', 16), icon('check', 16));
  const resetBtn = h('button', { class: 'rk-link', type: 'button', onclick: () => resetDemo() }, 'Recomeçar');
  const header = h('header', { class: 'rk-top' },
    h('div', { class: 'rk-side' }, h('h2', { class: 'rk-count' }, count)),
    h('h1', { class: 'rk-logo' }, h('small', {}, 'The'), h('span', {}, 'Unlucky'), h('em', {}, 'Cass')),
    h('nav', { class: 'rk-side end', ariaLabel: 'Ações' }, resetBtn, shareBtn));
  const rack = h('main', { class: 'rk-rack', ariaLabel: 'Arara da coleção' });
  const capName = h('b', {}), capMeta = h('span', {});
  const caption = h('p', { class: 'rk-cap', 'aria-hidden': 'true' }, capName, capMeta);
  const mysteryBtn = h('button', { class: 'rk-pill', type: 'button', 'data-testid': 'misteriosa', onclick: () => openMystery() }, h('span', {}, 'Caixa misteriosa'));
  const cta = h('div', { class: 'rk-cta' }, mysteryBtn);
  const tickRun = () => TICKER.flatMap((t) => [h('span', {}, t), h('i', {}, '•')]);
  const ticker = h('div', { class: 'rk-ticker', 'aria-hidden': 'true' }, h('div', { class: 'rk-track' },
    h('div', {}, ...tickRun(), ...tickRun()), h('div', {}, ...tickRun(), ...tickRun())));
  const el = h('div', { class: 'colecao' }, canvasEl, rack, caption, header, cta, ticker);
  root.append(el);

  /* ---------- cena: câmera quase ortográfica (peças longe do centro não mostram o lado errado) ---------- */
  const gl = new GL(canvasEl);
  gl.D = 380; gl.camera.fov = 7.2; gl.resize();
  gl.scene.environmentIntensity = 0.3;
  for (const o of [...gl.scene.children]) if ((o as THREE.DirectionalLight).isDirectionalLight) gl.scene.remove(o);
  const key = new THREE.DirectionalLight(0xfff6ec, 1.75); key.position.set(-5, 7, 4.5);
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.35); fill.position.set(6, 0, 3);
  gl.scene.add(key, fill);

  await carregarModelos();   // malhas simuladas no Blender; sem elas, o gerador procedural
  const rows: Row[] = [];
  const slots: Slot[] = DROPS.map((d, i) => {
    const piece = buildPiece(d, { ppc: 12 });
    const holder = new THREE.Group(); holder.add(piece.group);
    const shadow = wallShadow(piece.shadow);
    const label = `${d.name}, ${KIND_LABEL[d.kind].toLowerCase()}, ${RARITY[d.rarity].name.toLowerCase()}`;
    const btn = h('button', { class: 'rk-slot', type: 'button', 'data-testid': 'peca', 'data-id': d.id, ariaLabel: label, onclick: () => openDrop(s) });
    const s: Slot = { d, i, row: 0, col: 0, btn, piece, holder, shadow, hov: new Spring(0, 170, 17), dx: new Spring(0, 120, 15), phase: i * 1.7, rest: 0 };
    btn.addEventListener('focus', () => { focused = i; syncHover(); });
    btn.addEventListener('blur', () => { if (focused === i) focused = -1; syncHover(); });
    rack.append(btn);
    return s;
  });
  const maxH = Math.max(...slots.map((s) => s.piece.height));

  function paint(s: Slot) {
    const own = has(s.d);
    s.piece.setGhost(!own);
    s.shadow.mesh.material.opacity = own ? 0.4 : 0.14;
    s.btn.ariaLabel = `${s.d.name}, ${KIND_LABEL[s.d.kind].toLowerCase()}, ${RARITY[s.d.rarity].name.toLowerCase()}, ${own ? 'você tem' : 'falta'}`;
  }
  function refresh() {
    slots.forEach(paint);
    const n = DROPS.filter(has).length, full = n === DROPS.length;
    count.innerHTML = `<b>${n}</b>/${DROPS.length} peças`;
    count.classList.toggle('full', full);
    count.ariaLabel = `Você tem ${n} de ${DROPS.length} peças`;
    mysteryBtn.disabled = full;
    (mysteryBtn.firstChild as HTMLElement).textContent = full ? 'Coleção completa' : 'Caixa misteriosa';
  }
  refresh();

  /* ---------- layout: uma arara no desktop, duas empilhadas em tela de pé ---------- */
  let k = 1, pitchPx = 80, perRow = DROPS.length, cxPx = 0, rowH = 0;
  function layout() {
    const W = gl.W, H = gl.H, ppc = gl.ppc;
    const portrait = H > W * 1.05;
    const nRows = portrait ? 2 : 1;
    perRow = Math.ceil(DROPS.length / nRows);
    const railPx = Math.min(W * (portrait ? 0.94 : 0.74), 1040);
    pitchPx = (railPx * 0.88) / perRow;
    const idleW = 59 * Math.abs(Math.cos(IDLE_ROT)) + 6 * Math.sin(IDLE_ROT);   // cm que uma peça ocupa de lado
    const byH = ((portrait ? 0.33 : 0.43) * H) / (maxH * ppc);
    const byW = (2.15 * pitchPx) / (idleW * ppc);
    k = Math.min(byH, byW);
    cxPx = W / 2;
    rowH = maxH * k * ppc;
    const top = Math.max(portrait ? 92 : 108, H * (portrait ? 0.15 : 0.25));
    const step = portrait ? Math.min(rowH * 1.16 + 24, (H - top - 150) / 1) : 0;
    rows.forEach((r) => { gl.scene.remove(r.root); r.rail?.dispose(); });
    rows.length = 0;
    for (let r = 0; r < nRows; r++) {
      const g = new THREE.Group();
      const railY = top + r * step;
      g.scale.setScalar(k); g.position.set(0, gl.toWorld(0, railY).y, 0);
      const rail = buildRail(railPx / (k * ppc)); g.add(rail.group);
      gl.scene.add(g);
      rows.push({ root: g, rail, railY, first: r * perRow, n: Math.min(perRow, DROPS.length - r * perRow) });
    }
    slots.forEach((s) => {
      s.row = Math.floor(s.i / perRow); s.col = s.i % perRow;
      const row = rows[s.row];
      s.rest = (s.col - (row.n - 1) / 2) * (pitchPx / (k * ppc));
      row.root.add(s.holder);
      row.root.add(s.shadow.mesh);
      // área de toque de cada peça: a fatia da arara onde ela fica
    });
  }
  gl.onResize = () => { layout(); };
  layout();

  /* ---------- foco, mouse e toque ---------- */
  let hover = -1, focused = -1, pointerIdx = -1, hideCap = 0;
  const wantIdx = () => (pointerIdx >= 0 ? pointerIdx : focused);
  function slotAt(cx: number, cy: number): number {
    const box = canvasEl.getBoundingClientRect();
    const x = cx - box.left, y = cy - box.top, ppc = gl.ppc;
    for (const r of rows) {
      if (y < r.railY - 34 || y > r.railY + rowH * 1.22 + 26) continue;
      const col = Math.round((x - cxPx) / pitchPx + (r.n - 1) / 2);
      if (col < 0 || col >= r.n) continue;
      void ppc;
      return r.first + col;
    }
    return -1;
  }
  function syncHover() {
    const i = wantIdx();
    if (i === hover) return;
    hover = i;
    clearTimeout(hideCap);
    if (i >= 0) {
      const d = slots[i].d, own = has(d);
      capName.textContent = d.name;
      capMeta.textContent = `${KIND_LABEL[d.kind]} · ${RARITY[d.rarity].name}${own ? '' : ' · falta'}`;
      caption.classList.add('on');
    } else caption.classList.remove('on');
    rack.classList.toggle('over', i >= 0);
  }
  rack.addEventListener('pointermove', (e) => { pointerIdx = slotAt(e.clientX, e.clientY); syncHover(); });
  rack.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { pointerIdx = slotAt(e.clientX, e.clientY); syncHover(); } });
  rack.addEventListener('pointerleave', () => { pointerIdx = -1; syncHover(); });
  rack.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button.rk-slot')) return;
    const i = slotAt(e.clientX, e.clientY);
    if (i >= 0) void openDrop(slots[i]);
  });

  /* ---------- quadro a quadro ---------- */
  let raf = 0, last = performance.now(), paused = false, t0 = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t0 += dt;
    if (paused) return;
    const hs = hover >= 0 ? slots[hover] : null;
    const ppc = gl.ppc;
    for (const s of slots) {
      const own = s === hs;
      const near = hs && hs.row === s.row ? s.col - hs.col : 0;
      s.hov.t = own ? 1 : 0;
      s.dx.t = near ? Math.sign(near) * PUSH[Math.min(3, Math.abs(near))] : 0;
      if (calm) { s.hov.snap(s.hov.t); s.dx.snap(s.dx.t); } else { s.hov.step(dt); s.dx.step(dt); }
      const e = s.hov.x, ec = clamp(e, 0, 1);
      const sway = calm ? 0 : Math.sin(t0 * 0.8 + s.phase);
      s.holder.position.set(s.rest + s.dx.x, 0, e * 14);
      s.holder.scale.setScalar(1 + 0.13 * e);
      // a peça balança como num pêndulo quando a vizinha a empurra
      s.holder.rotation.z = clamp(-s.dx.v * 0.004, -0.16, 0.16) + sway * 0.012 * (1 - ec);
      s.piece.spin.rotation.y = (IDLE_ROT + sway * 0.045 + (s.i % 2 ? 0.04 : -0.04)) * (1 - ec) + (-0.02 * sway) * ec;
      // sombra na parede: acompanha a peça, afasta e suaviza quando ela sobe
      const m = s.shadow.mesh, [cx, cy] = m.userData.center as [number, number];
      const sc = 1 + 0.13 * e, narrow = Math.abs(Math.cos(s.piece.spin.rotation.y)) * 0.8 + 0.2;
      m.scale.set(sc * narrow, sc, 1);
      m.position.set(s.rest + s.dx.x + (cx * narrow + 3.2 + 4.5 * ec) * sc, (cy - 2 - 3.5 * ec) * sc, -12);
      m.rotation.z = s.holder.rotation.z;
      (m.material as THREE.MeshBasicMaterial).opacity = (has(s.d) ? 0.4 : 0.14) * (1 - 0.25 * ec);
    }
    if (hs) {
      const row = rows[hs.row];
      const x = cxPx + (hs.rest + hs.dx.x) * k * ppc, y = row.railY + hs.piece.height * k * ppc * 1.13 + 16;
      caption.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translateX(-50%)`;
    }
    gl.render();
  };
  raf = requestAnimationFrame(tick);

  /* ---------- visualizador: a peça no centro, num vidro fosco; a caixa abre dali ---------- */
  const vCount = h('p', { class: 'rk-vcount' });
  const vTitle = h('h2', { id: 'cv-title', class: 'rk-vtitle' });
  const vMeta = h('p', { class: 'rk-vmeta' });
  const vText = h('p', { class: 'rk-vtext' });
  const vModeBtns = (['piece', 'box'] as const).map((m) => h('button', { type: 'button', role: 'radio', 'data-mode': m, 'aria-checked': String(m === 'piece'), onclick: () => void setMode(m) }, m === 'box' ? 'Caixa' : 'Peça'));
  const vModes = h('div', { class: 'rk-modes', role: 'radiogroup', ariaLabel: 'Ver' }, ...vModeBtns);
  const vMain = h('button', { class: 'rk-pill', type: 'button', 'data-testid': 'acao' });
  const vClose = h('button', { class: 'rk-close', type: 'button', ariaLabel: 'Fechar (Esc)', onclick: () => closeViewer() }, 'Fechar');
  const vPrev = h('button', { class: 'rk-arrow prev', type: 'button', ariaLabel: 'Peça anterior', 'data-testid': 'anterior', onclick: () => step(-1) }, icon('back', 15));
  const vNext = h('button', { class: 'rk-arrow next', type: 'button', ariaLabel: 'Próxima peça', 'data-testid': 'proxima', onclick: () => step(1) }, icon('chev', 15));
  const vStage = h('div', { class: 'cv-stage' });
  const vFoot = h('section', { class: 'rk-vfoot' }, vCount, vTitle, vMeta, vText, h('div', { class: 'rk-vactions' }, vModes, vMain));
  const view = h('div', { class: 'cv-view', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cv-title', hidden: true, 'data-testid': 'viewer' }, vStage, vClose, vPrev, vNext, vFoot);
  el.append(view);

  let stage: Stage | null = null;
  let built: { box: BuiltBox; piece: Piece; textures: THREE.Texture[] } | null = null;
  let solo: Piece | null = null;
  let openS = new Spring(0, 90, 13), rise = new Spring(0, 70, 11);
  let lastFocus: HTMLElement | null = null;
  let onMain: () => void = () => {};
  let current: { kind: 'drop'; s: Slot } | { kind: 'mystery'; s: Slot | null } | null = null;
  let sway = 1, vt = 0;
  vMain.addEventListener('click', () => onMain());

  function ensureStage() {
    if (stage) return stage;
    stage = createStage(vStage, { autoRotate: false, shadow: false, light: 0.8 });
    stage.controls.addEventListener('start', () => { sway = 0; });
    stage.onTick((dt) => {
      vt += dt;
      if (solo) solo.spin.rotation.y = calm ? 0 : Math.sin(vt * 0.9) * 0.1 * sway;   // de frente, só um respiro
      if (!built) return;
      if (calm) { openS.snap(openS.t); rise.snap(rise.t); } else { openS.step(dt); rise.step(dt); }
      built.box.setOpen(Math.max(0, openS.x));
      // peça revelada: sai da caixa para a frente, cresce e gira
      const pg = built.piece.group.parent!;
      const r = Math.max(0, rise.x);
      pg.position.z = pg.userData.z0 + r * KBOX.d * 0.22;
      pg.position.y = pg.userData.y0 + r * KBOX.h * 0.04;
      pg.scale.setScalar(1 + r * 0.35);
      built.piece.spin.rotation.y = r * Math.PI * 2;
    });
    return stage;
  }
  function clearStage() {
    if (built) { built.box.dispose(); built.textures.forEach((t) => t.dispose()); built.piece.dispose(); built = null; }
    if (solo) { solo.dispose(); solo = null; }
  }
  /** Caixa kraft (box.ts, abre como livro) com a peça dentro, encaixada no espaço interno. */
  async function makeBox(d: CDrop | null, inside: CDrop) {
    const { faces, textures } = d ? await dropFaces(d) : await mysteryFaces();
    const piece = buildPiece(inside, { hung: false, ppc: 10 });
    const box = buildBox({
      w: KBOX.w, h: KBOX.h, d: KBOX.d, finish: 'matte', openMode: 'book', inner: '#8f6a43', tissue: '#e9dfcc', textures: faces,
      inside: (w, hh, dd) => {
        const kk = Math.min((w * 0.82) / piece.size.x, (hh * 0.8) / piece.size.y, (dd * 0.8) / piece.size.z);
        const holder = new THREE.Group(); holder.add(piece.group);
        piece.group.scale.setScalar(kk);
        holder.userData.y0 = (piece.size.y * kk) / 2 + hh * 0.06; holder.userData.z0 = 0;
        holder.position.y = holder.userData.y0;
        // papel de seda amassado embaixo da peça
        const tissue = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, hh * 0.05, dd * 0.92), new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: 1 }));
        tissue.position.y = hh * 0.025;
        const g = new THREE.Group(); g.add(tissue, holder);
        return { object: g };
      },
    });
    return { box, piece, textures };
  }
  function showBox() {
    if (!built || !stage) return;
    stage.setShadow(true, 0.4);
    stage.controls.minPolarAngle = 0; stage.controls.maxPolarAngle = Math.PI;
    stage.setObject(built.box.group, built.box.size, built.box.frameSize);
  }
  function showSolo(d: CDrop, ghost: boolean) {
    if (!stage) return;
    if (solo) solo.dispose();
    solo = buildPiece(d, { ppc: 22 }); solo.setGhost(ghost);
    sway = 1;
    // a peça pende do eixo do trilho; o palco centraliza o que recebe, então desce metade da altura
    const wrap = new THREE.Group(); solo.group.position.y = solo.height / 2 - 1; wrap.add(solo.group);
    stage.setShadow(false);
    // só gira na horizontal: roupa pendurada não se vira de cabeça para baixo
    stage.controls.minPolarAngle = stage.controls.maxPolarAngle = Math.PI / 2;
    const tall = vStage.clientWidth < vStage.clientHeight * 0.85;   // tela de pé: a largura manda, então enquadra mais perto
    // enquadramento com folga, como na referência: a peça ocupa ~60% da altura do palco
    stage.setObject(wrap, new THREE.Vector3(solo.width, solo.height, 12), new THREE.Vector3(solo.width * (tall ? 0.9 : 1.15), solo.height * (tall ? 1.0 : 1.3), 12));
  }
  async function setMode(m: 'box' | 'piece') {
    if (current?.kind !== 'drop') return;
    const my = current;
    vModeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
    vMain.hidden = m !== 'box';
    if (m === 'piece') { if (built) { built.box.dispose(); built.textures.forEach((t) => t.dispose()); built.piece.dispose(); built = null; } showSolo(my.s.d, false); return; }
    if (solo) { solo.dispose(); solo = null; }
    openS = new Spring(0, 90, 13); rise = new Spring(0, 70, 11);
    lidLabel();
    const b = await makeBox(my.s.d, my.s.d);
    if (current !== my || vModeBtns.find((x) => x.dataset.mode === 'box')?.getAttribute('aria-checked') !== 'true') { b.box.dispose(); b.piece.dispose(); b.textures.forEach((t) => t.dispose()); return; }
    built = b; showBox();
    stage!.controls.autoRotate = true;
    onMain = () => { openS.t = openS.t > 0.5 ? 0 : 1; if (stage) stage.controls.autoRotate = false; lidLabel(); };
  }
  function lidLabel() { vMain.textContent = openS.t > 0.5 ? 'Fechar caixa' : 'Abrir caixa'; }

  const lockable = [rack, header, cta, ticker, caption];
  async function show() {
    if (!view.hidden) return;
    lastFocus = document.activeElement as HTMLElement | null;
    view.hidden = false; document.body.classList.add('locked'); el.classList.add('focus');
    for (const n of lockable) n.inert = true;
    requestAnimationFrame(() => view.classList.add('in'));
    paused = true;
    vClose.focus({ preventScroll: true });
  }
  function closeViewer() {
    if (view.hidden) return;
    view.classList.remove('in'); el.classList.remove('focus');
    for (const n of lockable) n.inert = false;
    document.body.classList.remove('locked');
    paused = false;
    const done = () => { view.hidden = true; clearStage(); current = null; };
    if (calm) done(); else setTimeout(done, 280);
    lastFocus?.focus({ preventScroll: true });
  }
  function eyebrow(d: CDrop) {
    return `Nº ${pad3(d.n)} · ${KIND_LABEL[d.kind]} · ${RARITY[d.rarity].name}`;
  }
  function step(dir: number) {
    if (current?.kind !== 'drop') return;
    const n = slots.indexOf(current.s) + dir;
    if (n >= 0 && n < slots.length) void openDrop(slots[n]);
  }

  async function openDrop(s: Slot) {
    current = { kind: 'drop', s };
    const d = s.d, own = has(d), idx = slots.indexOf(s);
    vCount.textContent = `${pad3(idx + 1).slice(1)} / ${pad3(slots.length).slice(1)}`;
    vTitle.textContent = d.name;
    vPrev.hidden = vNext.hidden = false;
    vPrev.disabled = idx === 0; vNext.disabled = idx === slots.length - 1;
    vModes.hidden = !own;
    vModeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === 'piece')));
    await show(); ensureStage(); clearStage();
    openS = new Spring(0, 90, 13); rise = new Spring(0, 70, 11);
    vMeta.textContent = `${eyebrow(d)}${own ? '' : ' · falta'}`;
    vText.textContent = own ? d.note : `Falta na sua coleção. ${d.note} Pode sair na caixa misteriosa.`;
    if (!own) {
      vMain.hidden = false; vMain.textContent = 'Tentar a caixa misteriosa';
      onMain = () => openMystery();
      showSolo(d, true);
      return;
    }
    vMain.hidden = true;
    showSolo(d, false);
  }

  async function openMystery() {
    const missing = slots.filter((s) => !has(s.d));
    if (!missing.length) { toast('Coleção completa: não falta nenhuma peça'); return; }
    const pick = missing[Math.floor(Math.random() * missing.length)];
    current = { kind: 'mystery', s: pick };
    vCount.textContent = 'Caixa misteriosa';
    vTitle.textContent = 'O que tem dentro?';
    vMeta.textContent = '';
    vText.textContent = 'Abra a caixa para revelar uma peça que ainda falta na sua coleção.';
    vPrev.disabled = vNext.disabled = true; vPrev.hidden = vNext.hidden = true;
    vModes.hidden = true; vMain.hidden = false; vMain.textContent = 'Abrir';
    if (view.hidden) await show();
    ensureStage(); clearStage();
    openS = new Spring(0, 90, 13); rise = new Spring(0, 70, 11);
    const my = current;
    const b = await makeBox(null, pick.d);
    if (current !== my) { b.box.dispose(); b.piece.dispose(); b.textures.forEach((t) => t.dispose()); return; }
    built = b; showBox();
    stage!.controls.autoRotate = true;
    onMain = () => {
      if (!built || openS.t) return;
      stage!.controls.autoRotate = false;
      openS.t = 1; vMain.disabled = true;
      setTimeout(() => {
        if (current !== my) return;
        rise.t = 1;
        owned.add(pick.d.id); saveOwned(owned); refresh();
        pick.hov.v = 6;   // a peça "pula" na arara quando você voltar
        vCount.textContent = 'Caixa misteriosa';
        vTitle.textContent = pick.d.name;
        vMeta.textContent = eyebrow(pick.d);
        vText.textContent = `Saiu ${KIND_LABEL[pick.d.kind].toLowerCase()} ${RARITY[pick.d.rarity].name.toLowerCase()}! ${pick.d.note} Ela já está na sua arara.`;
        announce(`Você tirou ${pick.d.name}, ${RARITY[pick.d.rarity].name}`);
        vMain.disabled = false;
        const more = slots.some((s) => !has(s.d));
        vMain.textContent = more ? 'Abrir outra' : 'Ver a coleção';
        onMain = () => { if (more) void openMystery(); else closeViewer(); };
      }, calm ? 0 : 750);
    };
  }
  function resetDemo() {
    owned.clear(); START_OWNED.forEach((id) => owned.add(id)); saveOwned(owned);
    refresh();
    toast('Demo recomeçada: 5 de 9 peças', 'ok');
  }

  shareBtn.addEventListener('click', async () => {
    const n = DROPS.filter(has).length;
    const r = await share('Minha coleção', `Tenho ${n} de ${DROPS.length} peças da coleção.`, `${location.origin}/colecao`);
    if (r !== 'cancel') { shareBtn.classList.add('done'); setTimeout(() => shareBtn.classList.remove('done'), 1600); }
  });
  const onKey = (e: KeyboardEvent) => {
    if (view.hidden) return;
    if (e.key === 'Escape') closeViewer();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  };
  addEventListener('keydown', onKey);
  /* o rodapé do visualizador ocupa parte da tela: o palco 3D fica no espaço que sobra (medido) */
  const pro = new ResizeObserver(() => { view.style.setProperty('--fh', `${vFoot.offsetHeight + 28}px`); });
  pro.observe(vFoot);

  return {
    cleanup() {
      cancelAnimationFrame(raf); pro.disconnect(); removeEventListener('keydown', onKey);
      clearStage(); stage?.dispose();
      rows.forEach((r) => r.rail?.dispose());
      slots.forEach((s) => { s.piece.dispose(); s.shadow.dispose(); });
      gl.dispose();
      document.body.classList.remove('locked');
      if (themeWas != null) theme?.setAttribute('content', themeWas);
    },
  };
}
