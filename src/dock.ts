/**
 * Doca do deck: trilho de vidro com miniaturas que passam por baixo de uma lente fixa no meio.
 * Enquanto a faixa anda (dedo, mouse ou roda), a peça sob a lente aparece em prévia, centrada acima da lente;
 * quando a faixa para (ou o dedo solta), a escolha é entregue com o retângulo da prévia, para ela "subir" para a tela.
 */
import { h, reducedMotion } from './ui';

export interface DockItem { label: string; thumb: string; full: string }
export interface Dock {
  /** Trilho (vai no rodapé da folha). */
  rail: HTMLElement;
  set(items: DockItem[], active: number): void;
  /** Marca a peça ativa sem avisar (quando a escolha veio de fora). */
  mark(i: number): void;
  hidePreview(): void;
  dispose(): void;
}

const EASE = 'cubic-bezier(.2,.8,.2,1)';

export function createDock(o: { label: string; host: HTMLElement; onPick: (i: number, from: DOMRect | null) => void }): Dock {
  const calm = reducedMotion();
  let items: DockItem[] = [], atual = 0, tiras: HTMLButtonElement[] = [];
  const faixa = h('div', { class: 'dk-faixa' });
  const lente = h('span', { class: 'dk-lente', 'aria-hidden': 'true' });
  const rail = h('div', { class: 'dk-trilho glass', role: 'group', ariaLabel: o.label, 'data-testid': 'dock' }, faixa, lente);
  const pimg = h('img', { alt: '', draggable: false });
  const preview = h('div', { class: 'dk-previa', 'aria-hidden': 'true', 'data-testid': 'dock-preview' }, pimg);
  o.host.append(preview);

  function centrar(i: number, suave: boolean) {
    const t = tiras[i]; if (!t) return;
    faixa.scrollTo({ left: t.offsetLeft - (faixa.clientWidth - t.offsetWidth) / 2, behavior: suave && !calm ? 'smooth' : 'auto' });
  }
  const sob = () => {
    const r = faixa.getBoundingClientRect(), meio = r.left + r.width / 2; let k = 0, d = Infinity;
    tiras.forEach((t, i) => { const b = t.getBoundingClientRect(), x = Math.abs(b.left + b.width / 2 - meio); if (x < d) { d = x; k = i; } });
    return k;
  };
  function mark(i: number) { atual = i; tiras.forEach((t, k) => t.setAttribute('aria-current', String(k === i))); }

  // ── prévia: centrada na lente, entra crescendo; na troca, um tranco de ±3° com um embaçado rápido
  let previaI = -1, atraso = 0;
  const visivel = () => preview.classList.contains('on');
  function mostrar(i: number) {
    if (previaI === i) return;
    const primeira = previaI < 0; previaI = i; pimg.src = items[i].full;
    const r = lente.getBoundingClientRect(), w = preview.offsetWidth, hh = preview.offsetHeight;
    preview.style.left = `${Math.round(r.left + r.width / 2 - w / 2)}px`;
    preview.style.top = `${Math.round(r.top - 16 - hh)}px`;
    if (calm) { preview.classList.add('on'); return; }
    if (primeira) {
      clearTimeout(atraso);
      atraso = window.setTimeout(() => {
        preview.classList.add('on');
        preview.animate([{ opacity: 0.3, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], { duration: 120, easing: EASE });
      }, 70);
    } else {
      const lado = i > atual ? 3 : -3;
      preview.animate([{ transform: `rotate(${lado}deg) scale(.96)`, filter: 'blur(6px) brightness(1.15)' }, { transform: 'none', filter: 'none' }], { duration: 180, easing: EASE });
    }
  }
  function hidePreview(rapido = false) {
    clearTimeout(atraso); previaI = -1;
    if (!rapido && !calm && visivel()) preview.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90 });
    preview.classList.remove('on');
  }
  function pick(i: number) {
    if (i === atual) { hidePreview(); return; }
    const from = visivel() ? preview.getBoundingClientRect() : null;
    hidePreview(true); mark(i);
    o.onPick(i, from);
  }

  // ── a faixa parou (ou o dedo soltou): escolhe o que está sob a lente
  let assentou = 0, ponteiro = false, programado = false;
  const armar = () => { clearTimeout(assentou); assentou = window.setTimeout(() => { if (!ponteiro && !programado) pick(sob()); programado = false; }, 140); };
  faixa.addEventListener('scroll', () => {
    if (programado) { armar(); return; }
    const i = sob();
    if (i !== atual) mostrar(i); else hidePreview();
    armar();
  }, { passive: true });
  faixa.addEventListener('pointerdown', (e) => {
    ponteiro = true; programado = false;
    const solta = () => { ponteiro = false; armar(); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta); };
    addEventListener('pointerup', solta); addEventListener('pointercancel', solta);
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    // com o mouse, arrastar a faixa também rola (no toque quem rola é o navegador)
    const x0 = e.clientX, s0 = faixa.scrollLeft; let arrastou = false;
    const move = (ev: PointerEvent) => {
      if (!arrastou && Math.abs(ev.clientX - x0) < 5) return;
      if (!arrastou) { arrastou = true; faixa.style.scrollSnapType = 'none'; faixa.setPointerCapture(ev.pointerId); }
      faixa.scrollLeft = s0 - (ev.clientX - x0);
    };
    const fim = () => {
      faixa.removeEventListener('pointermove', move); faixa.removeEventListener('pointerup', fim); faixa.removeEventListener('pointercancel', fim);
      if (arrastou) { faixa.style.scrollSnapType = ''; setTimeout(() => { arrastou = false; }, 0); }
    };
    faixa.addEventListener('pointermove', move); faixa.addEventListener('pointerup', fim); faixa.addEventListener('pointercancel', fim);
    faixa.addEventListener('click', (ev) => { if (arrastou) { ev.stopPropagation(); ev.preventDefault(); } }, { capture: true, once: true });
  });
  // teclado: setas trocam direto (sem prévia); Enter/clique numa miniatura leva ela até a lente
  faixa.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const n = Math.max(0, Math.min(items.length - 1, atual + (e.key === 'ArrowRight' ? 1 : -1)));
    if (n === atual) return;
    programado = true; centrar(n, false); tiras[n].focus({ preventScroll: true }); hidePreview(true); mark(n); o.onPick(n, null);
  });

  function set(list: DockItem[], active: number) {
    items = list; previaI = -1;
    tiras = list.map((it, i) => h('button', { class: 'dk-tira', type: 'button', ariaLabel: it.label, 'aria-current': String(i === active), onclick: () => centrar(i, true) },
      h('img', { src: it.thumb, alt: '', draggable: false, loading: 'lazy', referrerPolicy: 'no-referrer' })));
    faixa.replaceChildren(...tiras);
    mark(active);
    programado = true; requestAnimationFrame(() => centrar(active, false));
    setTimeout(() => { programado = false; }, 60);
  }

  return {
    rail, set, mark, hidePreview: () => hidePreview(true),
    dispose: () => { clearTimeout(assentou); clearTimeout(atraso); preview.remove(); },
  };
}
