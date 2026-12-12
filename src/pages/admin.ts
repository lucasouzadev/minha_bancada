import { buildTextures } from '../art';
import { buildBox, type BuiltBox } from '../box';
import {
  adminKey, api, ApiError, CARD_FINISH_LABEL, CONDITION_LABEL, setAdminKey,
  type CardFinish, type CardSummary, type Condition, type DeckBox, type DeckBoxInput, type Item, type ItemInput,
} from '../api';
import { emptyState } from '../empty';
import { go } from '../main';
import { action, confirmSheet, sheet, type Sheet } from '../sheet';
import { boxToDrop, ensureArt } from '../showcase';
import { createStage } from '../stage';
import { safeHex } from '../types';
import { announce, h, icon, toast } from '../ui';

/**
 * Painel da bancada (sem conta): a pessoa digita a chave de admin da API, que fica só neste navegador.
 *   /admin              caixas e cartas
 *   /admin/caixa/nova   nova caixa de deck
 *   /admin/caixa/:slug  editar caixa
 */
type Cleanup = () => void;

const SLUG = /^[a-z0-9-]+$/;
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

/** Mensagem curta para cada falha da API. */
function failText(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 0) return 'O servidor não respondeu. Ele pode estar acordando; tente de novo em um minuto.';
    if (e.status === 401) return 'A chave de admin não confere.';
    if (e.status === 503) return 'O servidor ainda não tem uma chave de admin configurada.';
    return e.message;
  }
  return 'Algo deu errado. Tente de novo.';
}
/** Chave recusada: esquece e volta para a tela da chave. */
function fail(e: unknown) {
  console.error(e);
  toast(failText(e), 'error');
  if (e instanceof ApiError && e.status === 401) { setAdminKey(''); go('/admin'); }
}

/* ---------------- chave ---------------- */

function keyGate(root: HTMLElement, done: () => void) {
  const msg = h('p', { class: 'err', role: 'alert' });
  const key = h('input', {
    type: 'password', name: 'admin-key', placeholder: 'chave de admin', autocomplete: 'current-password', required: true,
    ariaLabel: 'Chave de admin', autocapitalize: 'off', spellcheck: false, 'data-testid': 'admin-key',
  });
  const enter = h('button', { class: 'primary', type: 'submit' }, 'Entrar');
  const peek = h('button', { class: 'txt', type: 'button', ariaPressed: 'false', onclick: () => {
    const show = key.type === 'password';
    key.type = show ? 'text' : 'password'; peek.textContent = show ? 'Ocultar' : 'Mostrar'; peek.ariaPressed = String(show);
  } }, 'Mostrar');
  const gate = h('div', { class: 'gate' });
  const form = h('form', { class: 'login', noValidate: true, onsubmit: async (e: Event) => {
    e.preventDefault();
    msg.textContent = ''; key.ariaInvalid = 'false';
    const v = key.value.trim();
    if (!v) { msg.textContent = 'Digite a chave.'; key.focus(); return; }
    enter.disabled = true; enter.ariaBusy = 'true'; enter.textContent = 'Conferindo…';
    setAdminKey(v);
    try { await api.checkKey(); }
    catch (err) {
      setAdminKey('');
      msg.textContent = failText(err); key.ariaInvalid = 'true'; key.select();
      enter.disabled = false; enter.ariaBusy = 'false'; enter.textContent = 'Entrar';
      return;
    }
    gate.remove(); done();
  } },
    h('p', { class: 'eyebrow' }, 'Bancada'), h('h2', {}, 'Editor'),
    h('p', {}, 'A chave é o valor de ADMIN_KEY no servidor. Ela fica guardada somente nesta sessão do navegador.'),
    h('div', { class: 'key-in' }, key, peek), msg, enter, h('a', { class: 'txt', href: '/', 'data-link': true }, 'Voltar à bancada'));
  gate.append(form);
  root.append(gate);
  setTimeout(() => key.focus(), 0);
}

export async function adminPage(root: HTMLElement, sub: string[]): Promise<Cleanup> {
  let cleanup: Cleanup | undefined, gone = false;
  const open = async () => {
    const c = sub[0] === 'caixa' && sub[1] ? await boxEditor(root, sub[1] === 'nova' ? undefined : decodeURIComponent(sub[1])) : await hub(root);
    if (gone) c(); else cleanup = c;
  };
  if (!adminKey()) keyGate(root, () => void open());
  else await open();
  return () => { gone = true; cleanup?.(); };
}

/* ---------------- campos ---------------- */

const field = (label: string, input: HTMLElement, hint?: string) =>
  h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', { class: 'hint' }, hint) : null);
function select<T extends string>(name: string, opts: Record<T, string> | [T, string][], value: T) {
  const list = Array.isArray(opts) ? opts : (Object.entries(opts) as [T, string][]);
  const s = h('select', { name }, ...list.map(([v, l]) => h('option', { value: v }, l)));
  s.value = value;
  return s;
}
const num = (name: string, value: number, min: number, max: number, unit: string) =>
  h('span', { class: 'unit', 'data-unit': unit },
    h('input', { type: 'number', name, value: String(value), min: String(min), max: String(max), step: '1', inputMode: 'numeric', required: true }));
function swatch(name: string, value: string, label: string) {
  const code = h('code', {}, value);
  const input = h('input', { type: 'color', name, value, ariaLabel: label });
  input.addEventListener('input', () => { code.textContent = input.value; });
  return h('label', { class: 'swatch' }, input, code);
}
const lowImg = (u: string | null) =>
  u && /^https:\/\//.test(u) ? h('img', { src: u.replace(/\/high\.webp$/, '/low.webp'), alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }) : null;

/* ---------------- painel ---------------- */

async function hub(root: HTMLElement): Promise<Cleanup> {
  const sk = h('div', { class: 'hub sk', 'aria-busy': 'true' },
    h('div', { class: 'hub-top' }, h('span', { class: 'sk-b sk-ico' }), h('span', { class: 'sk-b sk-h' })),
    h('div', { class: 'hub-list' }, ...Array.from({ length: 4 }, () => h('span', { class: 'sk-b hub-sk-row' }))));
  root.append(sk);
  const sheets: Sheet[] = [];
  const keep = (s: Sheet) => { sheets.push(s); s.el.addEventListener('close', () => s.el.remove()); s.open(); return s; };

  let boxes: DeckBox[] = [], items: Item[] = [];
  const load = async () => { [boxes, items] = await Promise.all([api.boxes(), api.items()]); };
  try { await load(); }
  catch (e) {
    if (!sk.isConnected) return () => {};
    if (e instanceof ApiError && e.status === 401) {
      setAdminKey(''); sk.remove(); keyGate(root, () => { void hub(root); });
      return () => {};
    }
    sk.replaceWith(h('main', { class: 'fail', role: 'alert' }, icon('alert', 28), h('h1', {}, 'Não foi possível carregar'), h('p', {}, failText(e)),
      h('button', { class: 'primary', type: 'button', onclick: () => location.reload() }, 'Tentar de novo')));
    return () => {};
  }

  let tab: 'caixas' | 'cartas' = new URLSearchParams(location.search).get('aba') === 'cartas' ? 'cartas' : 'caixas';
  const count = h('p', { class: 'hub-count' });
  const list = h('div', { class: 'hub-list', role: 'list', 'data-testid': 'hub-list' });
  const segBtns = (['caixas', 'cartas'] as const).map((t) => h('button', {
    type: 'button', role: 'radio', 'data-tab': t,
    onclick: () => { tab = t; history.replaceState({}, '', t === 'cartas' ? '/admin?aba=cartas' : '/admin'); render(); },
  }, t === 'caixas' ? 'Caixas' : 'Cartas'));
  const seg = h('div', { class: 'seg hub-seg', role: 'radiogroup', ariaLabel: 'Mostrar' }, ...segBtns);
  const newBtn = () => h('button', { class: 'primary hub-new', type: 'button', 'data-testid': 'hub-new', onclick: () => (tab === 'caixas' ? go('/admin/caixa/nova') : addCard()) });
  const newBtns = [newBtn(), newBtn()];
  const out = h('button', { class: 'txt', type: 'button', 'data-testid': 'admin-out', onclick: () => { setAdminKey(''); go('/'); } }, 'Sair');
  const prices = h('button', { class: 'txt', type: 'button', 'data-testid': 'refresh-prices', onclick: () => void refreshPrices() }, 'Atualizar preços');

  const el = h('div', { class: 'hub', 'data-testid': 'hub' },
    h('header', { class: 'hub-top' },
      h('a', { class: 'ico', href: '/', 'data-link': true, ariaLabel: 'Ver a bancada pública', 'data-tip': 'Bancada pública' }, icon('back', 22)),
      h('div', { class: 'hub-title' }, h('h1', {}, 'Bancada'), count),
      prices, out, h('span', { class: 'hub-new-top' }, newBtns[0])),
    seg, list,
    h('div', { class: 'hub-foot' }, newBtns[1]));
  if (!sk.isConnected) return () => {};
  sk.replaceWith(el);

  const copiesIn = (b: DeckBox) => items.filter((i) => i.deckBoxId === b.id).reduce((n, i) => n + i.quantity, 0);
  const reload = async () => { try { await load(); render(); } catch (e) { fail(e); } };

  function boxRow(b: DeckBox) {
    const n = copiesIn(b);
    const thumb = h('span', { class: 'hub-thumb', 'aria-hidden': 'true', style: `--in:${safeHex(b.innerColor, '#1b1b22')};--ts:${safeHex(b.tissueColor, '#f2f2f2')}` });
    return h('div', { class: 'hub-row', role: 'listitem', 'data-slug': b.slug },
      h('a', { class: 'hub-main', href: `/admin/caixa/${encodeURIComponent(b.slug)}`, 'data-link': true, title: `Editar ${b.name}` }, thumb,
        h('span', { class: 'hub-tx' }, h('b', {}, b.name),
          h('small', {}, `${n} ${n === 1 ? 'carta' : 'cartas'} · ${b.widthMm}×${b.heightMm}×${b.depthMm} mm`),
          h('span', { class: 'hub-badges' }, h('span', { class: `badge ${b.published ? 'live' : 'draft'}` }, b.published ? 'Na bancada' : 'Rascunho')))),
      h('button', { class: 'ico', type: 'button', ariaLabel: `Opções de ${b.name}`, 'data-testid': 'box-more', onclick: () => boxMenu(b) }, icon('more', 22)));
  }
  function cardRow(i: Item) {
    const where = boxes.find((b) => b.id === i.deckBoxId)?.name;
    const bits = [i.card.setName, i.card.localId && `nº ${i.card.localId}`, CONDITION_LABEL[i.condition], i.finish !== 'NORMAL' ? CARD_FINISH_LABEL[i.finish] : null].filter(Boolean);
    return h('div', { class: 'hub-row', role: 'listitem', 'data-id': i.id },
      h('button', { class: 'hub-main', type: 'button', title: `Editar ${i.card.name}`, onclick: () => itemForm(i.card, i) },
        h('span', { class: 'hub-thumb card-thumb', 'aria-hidden': 'true' }, lowImg(i.card.imageUrl)),
        h('span', { class: 'hub-tx' }, h('b', {}, `${i.card.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`), h('small', {}, bits.join(' · ')),
          h('span', { class: 'hub-badges' }, h('span', { class: `badge ${where ? 'live' : 'draft'}` }, where ? `Na caixa ${where}` : 'Solta')))),
      h('button', { class: 'ico', type: 'button', ariaLabel: `Opções de ${i.card.name}`, 'data-testid': 'card-more', onclick: () => cardMenu(i) }, icon('more', 22)));
  }

  function render() {
    segBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tab === tab)));
    newBtns.forEach((b) => b.replaceChildren(icon('plus', 20), tab === 'caixas' ? 'Nova caixa' : 'Adicionar carta'));
    prices.hidden = tab !== 'cartas';
    const copies = items.reduce((n, i) => n + i.quantity, 0);
    count.textContent = `${boxes.length} ${boxes.length === 1 ? 'caixa' : 'caixas'} · ${copies} ${copies === 1 ? 'carta' : 'cartas'}`;
    list.replaceChildren();
    if (tab === 'caixas') {
      list.append(...boxes.map(boxRow));
      if (!boxes.length) list.append(emptyState({ art: 'box', title: 'Nenhuma caixa ainda', text: 'Dê nome, medidas e cores; ela vira uma caixa 3D.' }));
    } else {
      list.append(...items.map(cardRow));
      if (!items.length) list.append(emptyState({ art: 'cards', title: 'Nenhuma carta ainda', text: 'Busque pelo nome, em inglês, e diga quantas você tem.' }));
    }
  }
  render();

  function boxMenu(b: DeckBox) {
    const s = keep(sheet(b.name,
      action('Editar', 'Nome, medidas, cores e descrição', 'edit', () => { void s.close(); go(`/admin/caixa/${encodeURIComponent(b.slug)}`); }),
      action(b.published ? 'Tirar da bancada' : 'Pôr na bancada', b.published ? 'Some da página pública; nada é apagado' : 'Aparece para quem abrir a página pública', b.published ? 'minus' : 'check', async () => {
        await s.close();
        try { await api.updateBox(b.slug, { ...toInput(b), published: !b.published }); toast(b.published ? 'Caixa fora da bancada' : 'Caixa na bancada', 'ok'); await reload(); }
        catch (e) { fail(e); }
      }, { testid: 'toggle-published' }),
      action('Excluir', 'Apaga a caixa; as cartas dela ficam soltas', 'trash', async () => {
        await s.close();
        const n = copiesIn(b);
        if (!(await confirmSheet({ title: `Excluir ${b.name}?`, body: n ? `As ${n} cartas guardadas nela continuam na coleção, soltas. Não dá para desfazer.` : 'Não dá para desfazer.', confirm: 'Excluir', danger: true }))) return;
        try { await api.deleteBox(b.slug); toast('Caixa excluída', 'ok'); await reload(); } catch (e) { fail(e); }
      }, { danger: true, testid: 'delete-box' })));
  }

  function cardMenu(i: Item) {
    const where = boxes.find((b) => b.id === i.deckBoxId);
    const s = keep(sheet(i.card.name,
      action('Editar', 'Quantidade, estado, idioma e acabamento', 'edit', () => { void s.close(); itemForm(i.card, i); }),
      boxes.length ? action(where ? 'Trocar de caixa' : 'Guardar numa caixa', where ? `Hoje está na caixa ${where.name}` : 'Escolha a caixa de deck', 'list', () => { void s.close(); pickBox(i); }, { testid: 'store-item' }) : null,
      where ? action('Tirar da caixa', 'A carta fica solta na bancada', 'minus', async () => {
        await s.close();
        try { await api.takeOut(where.slug, i.id); toast('Carta solta', 'ok'); await reload(); } catch (e) { fail(e); }
      }, { testid: 'take-out' }) : null,
      action('Excluir', 'Tira esta carta da coleção', 'trash', async () => {
        await s.close();
        if (!(await confirmSheet({ title: `Excluir ${i.card.name}?`, body: 'Sai da coleção. Não dá para desfazer.', confirm: 'Excluir', danger: true }))) return;
        try { await api.deleteItem(i.id); toast('Carta excluída', 'ok'); await reload(); } catch (e) { fail(e); }
      }, { danger: true, testid: 'delete-item' })));
  }

  function pickBox(i: Item) {
    const s = keep(sheet('Guardar em', h('div', { class: 'act-list' }, ...boxes.map((b) => h('button', {
      type: 'button', 'aria-current': String(b.id === i.deckBoxId),
      onclick: async () => {
        await s.close();
        if (b.id === i.deckBoxId) return;
        try { await api.store(b.slug, i.id); toast(`Guardada na caixa ${b.name}`, 'ok'); await reload(); } catch (e) { fail(e); }
      },
    }, h('span', { class: 'pk' }, b.name, h('small', {}, `${copiesIn(b)} cartas`)))))));
  }

  function addCard() {
    const q = h('input', { type: 'search', name: 'q', placeholder: 'Nome da carta, ex.: Pikachu', autocomplete: 'off', ariaLabel: 'Buscar carta', 'data-testid': 'card-search' });
    const status = h('p', { class: 'hint', role: 'status' }, 'Busca no catálogo do TCGdex, pelo nome em inglês.');
    const results = h('div', { class: 'act-list', 'data-testid': 'search-results' });
    let timer = 0, seq = 0;
    const run = async () => {
      const name = q.value.trim(); const my = ++seq;
      if (name.length < 2) { results.replaceChildren(); status.textContent = 'Digite pelo menos 2 letras.'; return; }
      status.textContent = 'Buscando…';
      try {
        const found = await api.search(name);
        if (my !== seq) return;
        status.textContent = found.length ? `${found.length} ${found.length === 1 ? 'carta' : 'cartas'}` : 'Nada com esse nome. Tente o nome em inglês.';
        results.replaceChildren(...found.slice(0, 40).map((c) => h('button', { type: 'button', onclick: async () => { await s.close(); itemForm(c); } },
          h('span', { class: 'hub-thumb card-thumb', 'aria-hidden': 'true' }, lowImg(c.imageUrl)),
          h('span', { class: 'pk' }, c.name, h('small', {}, [c.id, c.localId && `nº ${c.localId}`].filter(Boolean).join(' · '))))));
      } catch (e) { if (my === seq) status.textContent = failText(e); }
    };
    q.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => void run(), 350); });
    const s = keep(sheet('Adicionar carta', h('div', { class: 'sheet-form' }, q, status), results));
    setTimeout(() => q.focus(), 50);
  }

  function itemForm(card: CardSummary, item?: Item) {
    const err = h('p', { class: 'field-err', role: 'alert' });
    const qty = num('quantity', item?.quantity ?? 1, 1, 9999, 'un.');
    const cond = select<Condition>('condition', CONDITION_LABEL, item?.condition ?? 'NEAR_MINT');
    const lang = h('input', { name: 'language', value: item?.language ?? 'en', maxLength: 5, autocapitalize: 'off', spellcheck: false });
    const fin = select<CardFinish>('finish', CARD_FINISH_LABEL, item?.finish ?? 'NORMAL');
    const box = select<string>('deckBoxId', [['', 'Solta (fora de caixa)'], ...boxes.map((b) => [b.id, b.name] as [string, string])], item?.deckBoxId ?? '');
    const notes = h('textarea', { name: 'notes', rows: 2, maxLength: 500 });
    notes.value = item?.notes ?? '';
    const save = h('button', { class: 'primary', type: 'submit', 'data-testid': 'item-save' }, item ? 'Salvar' : 'Adicionar');
    const form = h('form', { class: 'sheet-form', noValidate: true, onsubmit: async (e: Event) => {
      e.preventDefault(); err.textContent = '';
      const n = Number((qty.firstChild as HTMLInputElement).value);
      const l = lang.value.trim().toLowerCase();
      if (!Number.isInteger(n) || n < 1 || n > 9999) { err.textContent = 'Quantidade de 1 a 9999.'; return; }
      if (!/^[a-z]{2}(-[a-z]{2})?$/.test(l)) { err.textContent = 'Idioma com duas letras, ex.: en, pt, ja.'; return; }
      const input: ItemInput = { cardId: card.id, quantity: n, condition: cond.value as Condition, language: l, finish: fin.value as CardFinish, notes: notes.value.trim() || null, deckBoxId: box.value || null };
      save.disabled = true; save.ariaBusy = 'true';
      try {
        if (item) await api.updateItem(item.id, input); else await api.addItem(input);
        await s.close(); toast(item ? 'Carta salva' : `${card.name} na coleção`, 'ok'); await reload();
      } catch (e2) {
        save.disabled = false; save.ariaBusy = 'false';
        if (e2 instanceof ApiError && e2.status === 401) { await s.close(); fail(e2); } else err.textContent = failText(e2);
      }
    } },
      h('div', { class: 'grid2' }, field('Quantidade', qty), field('Estado', cond)),
      h('div', { class: 'grid2' }, field('Idioma', lang), field('Acabamento', fin)),
      field('Caixa', box), field('Notas', notes), err, save);
    const s = keep(sheet(card.name, form));
  }

  async function refreshPrices() {
    if (!(await confirmSheet({ title: 'Atualizar os preços agora?', body: 'O servidor busca o preço do dia de cada carta no TCGdex. Ele já faz isso sozinho todo dia às 6h; pode levar um minuto.', confirm: 'Atualizar' }))) return;
    prices.disabled = true; prices.textContent = 'Atualizando…';
    try { await api.refreshPrices(); toast('Preços atualizados', 'ok'); announce('Preços atualizados'); } catch (e) { fail(e); }
    prices.disabled = false; prices.textContent = 'Atualizar preços';
  }

  return () => { sheets.forEach((s) => s.el.remove()); };
}

const toInput = (b: DeckBox): DeckBoxInput => ({
  slug: b.slug, name: b.name, subtitle: b.subtitle, description: b.description, widthMm: b.widthMm, heightMm: b.heightMm, depthMm: b.depthMm,
  finish: b.finish, openMode: b.openMode, innerColor: b.innerColor, tissueColor: b.tissueColor, tags: b.tags ?? [], published: b.published,
});

/* ---------------- editor de caixa ---------------- */

const BLANK: DeckBoxInput = {
  slug: '', name: '', subtitle: null, description: null, widthMm: 72, heightMm: 96, depthMm: 40,
  finish: 'MATTE', openMode: 'TOP', innerColor: '#3a2a6b', tissueColor: '#f2f2f2', tags: [], published: false,
};

async function boxEditor(root: HTMLElement, slug?: string): Promise<Cleanup> {
  let base: DeckBoxInput = BLANK;
  if (slug) {
    try { base = toInput(await api.box(slug)); }
    catch (e) {
      const nf = e instanceof ApiError && e.status === 404;
      root.append(h('main', { class: 'fail', role: 'alert' }, icon('alert', 28), h('h1', {}, nf ? 'Caixa não encontrada' : 'Não foi possível carregar'),
        h('p', {}, nf ? 'Ela pode ter sido excluída ou mudado de endereço.' : failText(e)),
        h('a', { class: 'primary', href: '/admin', 'data-link': true }, 'Voltar ao painel')));
      return () => {};
    }
  }
  const isNew = !slug;
  let slugTouched = !isNew;

  const name = h('input', { name: 'name', value: base.name, maxLength: 120, required: true, autocomplete: 'off', 'data-testid': 'box-name' });
  const slugIn = h('input', { name: 'slug', value: base.slug, maxLength: 120, autocapitalize: 'off', spellcheck: false, 'data-testid': 'box-slug' });
  const subtitle = h('input', { name: 'subtitle', value: base.subtitle ?? '', maxLength: 160 });
  const desc = h('textarea', { name: 'description', rows: 4, maxLength: 4000 });
  desc.value = base.description ?? '';
  const wIn = num('widthMm', base.widthMm, 10, 2000, 'mm'), hIn = num('heightMm', base.heightMm, 10, 2000, 'mm'), dIn = num('depthMm', base.depthMm, 5, 2000, 'mm');
  const finish = select('finish', { MATTE: 'Fosca', SATIN: 'Acetinada', GLOSS: 'Brilhante' }, base.finish);
  const openMode = select('openMode', { TOP: 'Tampa em cima', BOOK: 'Abre como livro' }, base.openMode);
  const inner = swatch('innerColor', safeHex(base.innerColor, '#3a2a6b'), 'Cor da caixa');
  const tissue = swatch('tissueColor', safeHex(base.tissueColor, '#f2f2f2'), 'Cor de dentro');
  const tags = h('input', { name: 'tags', value: (base.tags ?? []).join(', '), autocomplete: 'off', placeholder: 'ex.: elétrico, competitivo' });
  const pub = h('input', { type: 'checkbox', name: 'published', checked: base.published, role: 'switch', 'data-testid': 'box-published' });
  const err = h('p', { class: 'field-err', role: 'alert' });
  const numOf = (el: HTMLElement) => Number((el.firstChild as HTMLInputElement).value);
  const colorOf = (el: HTMLElement) => (el.firstChild as HTMLInputElement).value;

  name.addEventListener('input', () => { if (!slugTouched) slugIn.value = slugify(name.value); });
  slugIn.addEventListener('input', () => { slugTouched = true; });

  const save = h('button', { class: 'primary', type: 'submit', 'data-testid': 'box-save' }, isNew ? 'Criar caixa' : 'Salvar');
  save.setAttribute('form', 'box-form');
  const stageHost = h('div', { class: 'stage', 'data-testid': 'box-preview' });
  const form = h('form', { id: 'box-form', class: 'step', noValidate: true, onsubmit: (e: Event) => { e.preventDefault(); void submit(); } },
    field('Nome', name), field('Endereço', slugIn, 'Letras minúsculas, números e hífen. Vira /c/endereço na bancada.'),
    field('Subtítulo', subtitle),
    h('div', { class: 'grid3' }, field('Largura', wIn), field('Altura', hIn), field('Fundo', dIn)),
    h('p', { class: 'hint' }, 'Uma caixa para 60 cartas com capa costuma ter perto de 72 × 96 × 40 mm.'),
    h('div', { class: 'grid2' }, field('Acabamento', finish), field('Abertura', openMode)),
    h('div', { class: 'grid2' }, field('Cor da caixa', inner), field('Cor de dentro', tissue)),
    field('Descrição', desc), field('Etiquetas', tags, 'Separadas por vírgula. Viram filtros na bancada.'),
    h('label', { class: 'switch' }, pub, h('span', {}, h('b', {}, 'Na bancada'), h('small', {}, 'Mostra a caixa na página pública'))),
    err);
  const ed = h('div', { class: 'ed', 'data-stage': '1', 'data-testid': 'box-editor' },
    h('header', { class: 'ed-top' },
      h('a', { class: 'ico', href: '/admin', 'data-link': true, ariaLabel: 'Voltar ao painel' }, icon('back', 22)),
      h('div', { class: 'ed-title' }, h('h2', {}, isNew ? 'Nova caixa' : 'Editar caixa'), h('small', {}, isNew ? 'Caixa de deck' : base.name))),
    h('div', { class: 'ed-steps' }),
    h('div', { class: 'ed-stage' }, stageHost),
    h('div', { class: 'ed-scroll' }, form),
    h('footer', { class: 'ed-foot' }, save));
  root.append(ed);

  /* prévia 3D com a arte procedural */
  let stage: ReturnType<typeof createStage> | null = null;
  try { stage = createStage(stageHost, { autoRotate: true }); } catch (e) { console.warn('sem WebGL', e); }
  let built: BuiltBox | null = null, gen = 0, timer = 0;
  const current = (): DeckBoxInput => ({
    slug: slugIn.value.trim(), name: name.value.trim(), subtitle: subtitle.value.trim() || null, description: desc.value.trim() || null,
    widthMm: numOf(wIn), heightMm: numOf(hIn), depthMm: numOf(dIn), finish: finish.value as DeckBoxInput['finish'], openMode: openMode.value as DeckBoxInput['openMode'],
    innerColor: colorOf(inner), tissueColor: colorOf(tissue),
    tags: [...new Set(tags.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 30), published: pub.checked,
  });
  const preview = async () => {
    if (!stage) return;
    const c = current(), my = ++gen;
    if (![c.widthMm, c.heightMm, c.depthMm].every((v) => v >= 5 && v <= 2000)) return;
    const drop = await ensureArt(boxToDrop({ ...c, slug: c.slug || 'nova', name: c.name || 'Caixa', id: '', createdAt: '', updatedAt: '' }));
    const tex = await buildTextures(drop, 8, 1024);
    if (my !== gen || !stage) { Object.values(tex).forEach((t) => t?.dispose()); return; }
    const next = buildBox({ ...drop, textures: tex });
    next.setOpen(0);
    stage.setObject(next.group, next.size, next.frameSize);
    built?.dispose(); built = next; stageHost.dataset.ready = '1';
  };
  const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void preview().catch(console.error), 300); };
  form.addEventListener('input', later); form.addEventListener('change', later);
  void preview().catch(console.error);

  async function submit() {
    err.textContent = '';
    const c = current();
    const bad = (msg: string, el: HTMLElement) => { err.textContent = msg; (el instanceof HTMLInputElement ? el : el.querySelector('input'))?.focus(); };
    if (!c.name) return bad('Dê um nome à caixa.', name);
    if (!c.slug) c.slug = slugify(c.name);
    if (!SLUG.test(c.slug)) return bad('Endereço só com letras minúsculas, números e hífen.', slugIn);
    if (!(c.widthMm >= 10 && c.widthMm <= 2000)) return bad('Largura de 10 a 2000 mm.', wIn);
    if (!(c.heightMm >= 10 && c.heightMm <= 2000)) return bad('Altura de 10 a 2000 mm.', hIn);
    if (!(c.depthMm >= 5 && c.depthMm <= 2000)) return bad('Fundo de 5 a 2000 mm.', dIn);
    save.disabled = true; save.ariaBusy = 'true';
    try {
      if (isNew) await api.createBox(c); else await api.updateBox(slug!, c);
      toast(isNew ? 'Caixa criada' : 'Caixa salva', 'ok');
      go('/admin');
    } catch (e) {
      save.disabled = false; save.ariaBusy = 'false';
      if (e instanceof ApiError && e.status === 401) return fail(e);
      err.textContent = e instanceof ApiError && e.status === 409 ? 'Já existe uma caixa com esse endereço.' : failText(e);
    }
  }

  return () => { gen++; clearTimeout(timer); built?.dispose(); stage?.dispose(); stage = null; };
}
