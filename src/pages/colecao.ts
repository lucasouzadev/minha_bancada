import * as THREE from 'three';
import { Spring } from '../anim';
import { buildBox, type BuiltBox } from '../box';
import { DROPS, KIND_LABEL, pad3, RARITY, START_OWNED, type CDrop } from '../colecao/data';
import { dropFaces, KBOX, mysteryFaces } from '../colecao/kraft';
import { buildPiece, type Piece } from '../colecao/pieces';
import { GL } from '../gl';
import { createStage, type Stage } from '../stage';
import { announce, h, icon, reducedMotion, share, toast } from '../ui';
import type { Page } from './acervo';

/**
 * /colecao — demo de coleção para lojas (feita para a The Unlucky Cass).
 * Mesma linguagem da bancada: prateleira com tábuas, peças em 3D vivas no mesmo motor (GL + Spring),
 * folha de detalhes e a caixa gerada pelo box.ts. Dados fixos, sem API: abre na hora.
 *
 * Prateleira: as peças que a pessoa tem aparecem com cor; as que faltam, como silhueta apagada.
 * Caixa misteriosa: abre e revela uma peça que falta, que entra na prateleira.
 */

const STORE = 'minha-bancada.colecao-demo';
const loadOwned = (): Set<string> => {
  try { const v = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (Array.isArray(v)) return new Set(v.filter((x) => DROPS.some((d) => d.id === x))); } catch { /* sem storage */ }
  return new Set(START_OWNED);
};
const saveOwned = (s: Set<string>) => { try { localStorage.setItem(STORE, JSON.stringify([...s])); } catch { /* modo privado */ } };
const colsOf = (el: Element) => Math.max(1, parseInt(getComputedStyle(el).getPropertyValue('--cols')) || 3);
type Filter = 'all' | 'have' | 'miss';
const FILTERS: [Filter, string][] = [['all', 'Todas'], ['have', 'Tenho'], ['miss', 'Faltam']];

interface Slot { d: CDrop; el: HTMLButtonElement; piece: Piece; holder: THREE.Group; lift: Spring; phase: number }

export async function colecaoPage(root: HTMLElement): Promise<Page> {
  const owned = loadOwned();
  const calm = reducedMotion();
  const has = (d: CDrop) => owned.has(d.id);

  /* ---------- DOM ---------- */
  const shelfCanvas = h('canvas', { class: 'gl shelf-gl', 'aria-hidden': 'true' });
  const count = h('span', { class: 'count', 'data-testid': 'count' });
  const shareBtn = h('button', { class: 'ico', type: 'button', ariaLabel: 'Compartilhar coleção', 'data-tip': 'Compartilhar' }, icon('share'), icon('check'));
  const header = h('header', { class: 'top' },
    h('div', { class: 'brand' }, h('h1', {}, 'Coleção'), count),
    h('nav', { class: 'row-r', ariaLabel: 'Ações' }, shareBtn));
  const intro = h('p', { class: 'cv-intro' }, 'Demo feita para a The Unlucky Cass. As peças, artes e números são de exemplo, criados só para esta demonstração.');
  let filter: Filter = 'all';
  const filterBtns = FILTERS.map(([v, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === filter), 'data-testid': `filtro-${v}`, onclick: () => setFilter(v) }, l));
  const mysteryBtn = h('button', { class: 'pill cv-mystery', type: 'button', 'data-testid': 'misteriosa', onclick: () => openMystery() }, icon('spark', 18), h('span', {}, 'Caixa misteriosa'));
  const bar = h('div', { class: 'cv-bar' }, h('div', { class: 'seg', role: 'radiogroup', ariaLabel: 'Mostrar' }, ...filterBtns), mysteryBtn);
  const rowsEl = h('main', { class: 'rows', ariaLabel: 'Prateleira da coleção' });
  const resetBtn = h('button', { class: 'txt cv-reset', type: 'button', onclick: () => resetDemo() }, 'Recomeçar a demo');
  const el = h('div', { class: 'acervo colecao' }, shelfCanvas, header, intro, bar, rowsEl, h('footer', { class: 'cv-foot' }, resetBtn));
  root.append(el);

  /* ---------- prateleira 3D ---------- */
  const gl = new GL(shelfCanvas);
  gl.scene.environmentIntensity = 0.55;
  const slots: Slot[] = DROPS.map((d, i) => {
    const piece = buildPiece(d);
    const holder = new THREE.Group(); holder.add(piece.group); gl.scene.add(holder);
    const label = h('span', { class: 'cv-tag' }, h('b', {}, d.name),
      h('small', {}, h('i', { class: 'cv-dot', style: `--c:${RARITY[d.rarity].color}` }), RARITY[d.rarity].name));
    const btn = h('button', { class: 'slot ready', type: 'button', 'data-testid': 'peca', 'data-id': d.id, onclick: () => openDrop(s) }, label);
    const s: Slot = { d, el: btn, piece, holder, lift: new Spring(0, 260, 20), phase: i * 1.7 };
    for (const ev of ['pointerenter', 'focus'] as const) btn.addEventListener(ev, () => { s.lift.t = 1; });
    for (const ev of ['pointerleave', 'blur'] as const) btn.addEventListener(ev, () => { s.lift.t = 0; });
    return s;
  });
  function paint(s: Slot) {
    const own = has(s.d);
    s.piece.setGhost(!own);
    s.el.classList.toggle('falta', !own);
    s.el.ariaLabel = `${s.d.name}, ${KIND_LABEL[s.d.kind].toLowerCase()}, ${RARITY[s.d.rarity].name.toLowerCase()}, ${own ? 'você tem' : 'falta'}`;
  }
  function refresh() {
    slots.forEach(paint);
    const n = DROPS.filter(has).length, full = n === DROPS.length;
    count.innerHTML = `<b>${n}</b>/${DROPS.length}`;
    count.classList.toggle('full', full);
    count.ariaLabel = `Você tem ${n} de ${DROPS.length} peças`;
    mysteryBtn.disabled = full;
    (mysteryBtn.lastChild as HTMLElement).textContent = full ? 'Coleção completa' : 'Caixa misteriosa';
  }

  let cols = 0;
  const shown = () => slots.filter((s) => filter === 'all' || (filter === 'have') === has(s.d));
  function groupRows(force = false) {
    const vis = shown();
    const c = Math.max(1, Math.min(colsOf(el), vis.length || 1));
    if (c === cols && !force) return;
    cols = c;
    rowsEl.style.setProperty('--c', String(c));
    rowsEl.replaceChildren();
    for (let i = 0; i < vis.length; i += c) rowsEl.append(h('div', { class: 'row' }, ...vis.slice(i, i + c).map((s) => s.el)));
    if (!vis.length) rowsEl.append(h('p', { class: 'cv-none' }, filter === 'miss' ? 'Nada faltando: a coleção está completa.' : 'Nenhuma peça ainda.'));
    slots.forEach((s) => { s.holder.visible = vis.includes(s); });
  }
  function setFilter(v: Filter) {
    filter = v;
    filterBtns.forEach((b, i) => b.setAttribute('aria-checked', String(FILTERS[i][0] === v)));
    groupRows(true);
  }
  const ro = new ResizeObserver(() => groupRows()); ro.observe(el);
  refresh(); groupRows(true);

  /* pose de vitrine: um pouco de lado, balançando devagar; ao passar o mouse, sobe e vira de frente */
  let raf = 0, last = performance.now(), paused = false, t0 = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t0 += dt;
    if (paused) return;
    for (const s of slots) {
      if (!s.holder.visible) continue;
      const r = s.el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > gl.H + 200) { s.holder.visible = false; continue; }
      s.lift.step(dt);
      const k = Math.min((r.width * 0.78) / s.piece.size.x, (r.height * 0.8) / s.piece.size.y) / gl.ppc;
      const p = gl.toWorld(r.left + r.width / 2, r.bottom - 4);
      const lift = s.lift.x * s.piece.size.y * k * 0.08;
      s.holder.scale.setScalar(k);
      s.holder.position.set(p.x, p.y + (s.piece.size.y * k) / 2 + lift, 0);
      const sway = calm ? 0 : Math.sin(t0 * 0.7 + s.phase) * 0.14;
      s.piece.group.rotation.set(0.06, (-0.42 + sway) * (1 - s.lift.x), 0);
    }
    gl.render();
    slots.forEach((s) => { s.holder.visible = shown().includes(s); });
  };
  raf = requestAnimationFrame(tick);

  /* ---------- visualizador: caixa que abre, peça girando ---------- */
  const vTitle = h('h2', { id: 'cv-title' });
  const vEye = h('p', { class: 'eyebrow cv-eye' });
  const vText = h('p', { class: 'cv-text' });
  const vModeBtns = (['box', 'piece'] as const).map((m) => h('button', { type: 'button', role: 'radio', 'data-mode': m, 'aria-checked': String(m === 'box'), onclick: () => setMode(m) }, m === 'box' ? 'Caixa' : 'Peça'));
  const vModes = h('div', { class: 'seg', role: 'radiogroup', ariaLabel: 'Ver' }, ...vModeBtns);
  const vMain = h('button', { class: 'pill', type: 'button', 'data-testid': 'acao' });
  const vClose = h('button', { class: 'ico cv-close', type: 'button', ariaLabel: 'Fechar', 'data-tip': 'Fechar · Esc', onclick: () => closeViewer() }, icon('close'));
  const vStage = h('div', { class: 'cv-stage' });
  const vPanel = h('section', { class: 'cv-panel' }, vEye, vTitle, vText, h('div', { class: 'cv-actions' }, vModes, vMain));
  const view = h('div', { class: 'cv-view', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cv-title', hidden: true, 'data-testid': 'viewer' }, vStage, vClose, vPanel);
  el.append(view);

  let stage: Stage | null = null;
  let built: { box: BuiltBox; piece: Piece; textures: THREE.Texture[] } | null = null;
  let solo: Piece | null = null;            // peça sozinha (modo Peça ou peça que falta)
  let openS = new Spring(0, 90, 13), rise = new Spring(0, 70, 11);
  let lastFocus: HTMLElement | null = null;
  let onMain: () => void = () => {};
  let current: { kind: 'drop'; s: Slot } | { kind: 'mystery'; s: Slot | null } | null = null;
  vMain.addEventListener('click', () => onMain());

  function ensureStage() {
    if (stage) return stage;
    stage = createStage(vStage, { autoRotate: true });
    stage.onTick((dt) => {
      if (!built) return;
      if (calm) { openS.snap(openS.t); rise.snap(rise.t); } else { openS.step(dt); rise.step(dt); }
      built.box.setOpen(Math.max(0, openS.x));
      // peça revelada: sai da caixa para a frente, cresce e gira
      const pg = built.piece.group.parent!;
      const r = Math.max(0, rise.x);
      pg.position.z = pg.userData.z0 + r * KBOX.d * 0.22;
      pg.position.y = pg.userData.y0 + r * KBOX.h * 0.04;
      pg.scale.setScalar(1 + r * 0.35);
      built.piece.group.rotation.y = r * Math.PI * 2;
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
    const piece = buildPiece(inside);
    const box = buildBox({
      w: KBOX.w, h: KBOX.h, d: KBOX.d, finish: 'matte', openMode: 'book', inner: '#8f6a43', tissue: '#e9dfcc', textures: faces,
      inside: (w, h, dd) => {
        const k = Math.min((w * 0.82) / piece.size.x, (h * 0.8) / piece.size.y, (dd * 0.8) / piece.size.z);
        const holder = new THREE.Group(); holder.add(piece.group);
        piece.group.scale.setScalar(k);
        holder.userData.y0 = (piece.size.y * k) / 2 + h * 0.06; holder.userData.z0 = 0;
        holder.position.y = holder.userData.y0;
        // papel de seda amassado embaixo da peça
        const tissue = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.05, dd * 0.92), new THREE.MeshStandardMaterial({ color: '#efe6d4', roughness: 1 }));
        tissue.position.y = h * 0.025;
        const g = new THREE.Group(); g.add(tissue, holder);
        return { object: g };
      },
    });
    return { box, piece, textures };
  }
  function showBox() {
    if (!built || !stage) return;
    stage.setObject(built.box.group, built.box.size, built.box.frameSize);
  }
  function showSolo(d: CDrop, ghost: boolean) {
    if (!stage) return;
    if (solo) solo.dispose();
    solo = buildPiece(d); solo.setGhost(ghost);
    stage.setObject(solo.group, solo.size, solo.size.clone().multiplyScalar(1.05));
    stage.controls.autoRotate = true;
  }
  function setMode(m: 'box' | 'piece') {
    if (current?.kind !== 'drop') return;

    vModeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
    vMain.hidden = m !== 'box';
    if (m === 'box') showBox(); else showSolo(current.s.d, false);
  }
  function eyebrow(d: CDrop) {
    vEye.replaceChildren(h('i', { class: 'cv-dot', style: `--c:${RARITY[d.rarity].color}` }), `Nº ${pad3(d.n)} · ${KIND_LABEL[d.kind]} · ${RARITY[d.rarity].name}`);
  }
  function lidLabel() { vMain.textContent = openS.t > 0.5 ? 'Fechar caixa' : 'Abrir caixa'; }

  async function show() {
    if (!view.hidden) return;
    lastFocus = document.activeElement as HTMLElement | null;
    view.hidden = false; document.body.classList.add('locked');
    for (const n of [header, intro, bar, rowsEl]) n.inert = true;
    requestAnimationFrame(() => view.classList.add('in'));
    paused = true;
    vClose.focus({ preventScroll: true });
  }
  function closeViewer() {
    if (view.hidden) return;
    view.classList.remove('in');
    for (const n of [header, intro, bar, rowsEl]) n.inert = false;
    document.body.classList.remove('locked');
    paused = false;
    const done = () => { view.hidden = true; clearStage(); current = null; };
    if (calm) done(); else setTimeout(done, 260);
    lastFocus?.focus({ preventScroll: true });
  }

  async function openDrop(s: Slot) {
    current = { kind: 'drop', s };
    const d = s.d, own = has(d);
    vTitle.textContent = d.name; eyebrow(d);
    await show(); ensureStage(); clearStage();
    openS = new Spring(0, 90, 13); rise = new Spring(0, 70, 11);
    vModes.hidden = !own;
    if (!own) {
      vText.textContent = `Falta na sua coleção. ${d.note} Ela pode sair na caixa misteriosa.`;
      vMain.hidden = false; vMain.textContent = 'Tentar a caixa misteriosa';
      onMain = () => openMystery();
      showSolo(d, true);
      return;
    }
    vText.textContent = `Na sua coleção. ${d.note}`;
    vModeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === 'box')));
    vMain.hidden = false; lidLabel();
    onMain = () => { openS.t = openS.t > 0.5 ? 0 : 1; if (stage) stage.controls.autoRotate = false; lidLabel(); };
    const my = current;
    const b = await makeBox(d, d);
    if (current !== my) { b.box.dispose(); b.piece.dispose(); b.textures.forEach((t) => t.dispose()); return; }
    built = b; showBox();
  }

  async function openMystery() {
    const missing = slots.filter((s) => !has(s.d));
    if (!missing.length) { toast('Coleção completa: não falta nenhuma peça'); return; }
    const pick = missing[Math.floor(Math.random() * missing.length)];
    current = { kind: 'mystery', s: pick };
    vEye.replaceChildren('Caixa misteriosa');
    vTitle.textContent = 'O que tem dentro?';
    vText.textContent = 'Abra a caixa para revelar uma peça que ainda falta na sua coleção.';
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
        owned.add(pick.d.id); saveOwned(owned); refresh(); groupRows(true);
        pick.lift.v = 14;   // a peça "pula" na prateleira quando você voltar
        eyebrow(pick.d);
        vTitle.textContent = pick.d.name;
        vText.textContent = `Saiu ${KIND_LABEL[pick.d.kind].toLowerCase()} ${RARITY[pick.d.rarity].name.toLowerCase()}! ${pick.d.note} Ela já está na sua prateleira.`;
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
    refresh(); groupRows(true);
    toast('Demo recomeçada: 5 de 9 peças', 'ok');
  }

  shareBtn.addEventListener('click', async () => {
    const n = DROPS.filter(has).length;
    const r = await share('Minha coleção', `Tenho ${n} de ${DROPS.length} peças da coleção.`, `${location.origin}/colecao`);
    if (r !== 'cancel') { shareBtn.classList.add('done'); setTimeout(() => shareBtn.classList.remove('done'), 1600); }
  });
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !view.hidden) closeViewer(); };
  addEventListener('keydown', onKey);
  /* o painel cobre parte da tela: o palco 3D fica no espaço que sobra (medido) */
  const pro = new ResizeObserver(() => { view.style.setProperty('--ph', `${vPanel.offsetHeight}px`); });
  pro.observe(vPanel);

  return {
    cleanup() {
      cancelAnimationFrame(raf); ro.disconnect(); pro.disconnect(); removeEventListener('keydown', onKey);
      clearStage(); stage?.dispose(); slots.forEach((s) => s.piece.dispose()); gl.dispose();
      document.body.classList.remove('locked');
    },
  };
}
