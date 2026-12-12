import { api, ApiError, CARD_FINISH_LABEL, CONDITION_LABEL, money, SOURCE_LABEL, type Item, type PricePoint, type Value } from '../api';
import { cardFace, safeImage } from '../card';
import { demoMode, demoPath } from '../demo-mode';
import { emptyState } from '../empty';
import { KIND_TAG, loadShowcase, pathOf, type Thing } from '../showcase';
import { safeHex } from '../types';
import { h, icon, share } from '../ui';
import type { Page } from './acervo';

const text = (tag: string, value: string) => h('div', {}, h('dt', {}, tag), h('dd', {}, value));
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR');

function picture(it: Thing): HTMLElement {
  if (it.kind === 'box') {
    const el = h('div', { class: 'flat-box', 'aria-hidden': 'true' }, h('span', {}, it.name));
    el.style.setProperty('--box-color', safeHex(it.box.innerColor, '#3a2a6b'));
    return el;
  }
  const host = h('div', { class: 'flat-card', 'aria-hidden': 'true' });
  const fallback = () => host.replaceChildren(cardFace({ name: it.name, set: it.item.card.setName, number: it.item.card.localId }));
  fallback();
  const src = safeImage(it.item.card.imageUrl);
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy' });
    img.onerror = fallback;
    img.onload = () => host.replaceChildren(img);
  }
  return host;
}

function totals(value: Value): HTMLElement {
  if (!value.totals.length) return h('p', { class: 'muted' }, 'Ainda sem valores disponíveis para esta caixa.');
  return h('div', {}, h('dl', { class: 'flat-specs' }, ...value.totals.map((t) => text(SOURCE_LABEL[t.source],
    t.pricedCopies ? `${money(t.amount, t.currency)} · ${t.pricedOn ? `preço de ${dateLabel(t.pricedOn)}` : 'data indisponível'}` : 'Sem preço disponível'))),
  value.totals.some((t) => t.unpricedCopies) ? h('p', { class: 'muted' }, 'Algumas cópias ainda não têm preço.') : null,
  h('p', { class: 'muted' }, demoMode ? 'Valores fictícios para demonstrar a interface.' : 'Referências de mercado, sem conversão entre moedas.'));
}

function history(points: PricePoint[], item: Item): HTMLElement {
  const list = points.filter((p) => p.finish === item.finish);
  if (!list.length) return h('p', { class: 'muted' }, 'Ainda sem preço para este acabamento.');
  return h('table', { class: 'flat-history' },
    h('caption', {}, demoMode ? 'Histórico ilustrativo de preços' : 'Histórico de preços'),
    h('thead', {}, h('tr', {}, ...['Data', 'Mercado', 'Por cópia'].map((title) => h('th', { scope: 'col' }, title)))),
    h('tbody', {}, ...[...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map((p) => h('tr', {},
      h('td', {}, dateLabel(p.date)), h('td', {}, SOURCE_LABEL[p.source]), h('td', {}, money(p.amount, p.currency))))));
}

/** Alternativa funcional sem WebGL: usa os mesmos dados, rotas e preços da vitrine 3D. */
export async function flatPage(root: HTMLElement): Promise<Page> {
  let disposed = false, token = 0, selected = '';
  const things = await loadShowcase();
  const list = h('div', { class: 'flat-grid', 'data-testid': 'flat-grid' });
  const details = h('section', { class: 'flat-detail', hidden: true, 'aria-label': 'Detalhes da peça', 'data-testid': 'flat-detail' });
  const info = h('p', { class: 'flat-notice', role: 'status' }, 'Visualização 2D ativada. Você pode explorar a coleção e consultar os detalhes normalmente.');
  const tags = ['', ...new Set(things.flatMap((t) => t.tags))];
  const filterButtons = tags.map((tag) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!tag), onclick: () => {
    selected = tag;
    filterButtons.forEach((b, i) => b.ariaPressed = String(tags[i] === tag));
    renderList();
  } }, tag || 'Todas'));
  function renderList() {
    const shown = selected ? things.filter((t) => t.tags.includes(selected)) : things;
    list.replaceChildren(...shown.map((it) => h('a', { class: 'flat-tile', href: pathOf(it), 'data-link': true, 'data-testid': 'flat-item' },
      picture(it), h('h2', {}, it.name), h('p', { class: 'muted' }, it.kind === 'box'
        ? `${it.count} ${it.count === 1 ? 'carta' : 'cartas'} · caixa`
        : `${it.item.quantity} ${it.item.quantity === 1 ? 'cópia' : 'cópias'} · carta`))));
    if (!shown.length) list.append(emptyState({ art: 'box', title: 'A bancada está vazia', text: 'As caixas e cartas publicadas aparecem aqui.' }));
  }
  const host = h('div', { class: 'flat-page', 'data-testid': 'flat-page' },
    h('header', { class: 'top' }, h('h1', {}, 'Bancada'), h('nav', { class: 'row-r', ariaLabel: 'Ações' },
      h('a', { class: 'chip', href: demoMode ? '/' : '/?demo=1' }, demoMode ? 'Sair da demonstração' : 'Explorar demonstração'),
      !demoMode ? h('a', { class: 'ico', href: '/admin', 'data-link': true, ariaLabel: 'Editor' }, icon('edit')) : null)),
    h('main', { class: 'flat-main' },
      demoMode ? h('p', { class: 'demo-notice' }, 'Demonstração · peças e preços fictícios, somente leitura.') : null,
      info, h('nav', { class: 'flat-filters', ariaLabel: 'Filtrar coleção' }, ...filterButtons), list, details),
    h('footer', { class: 'flat-footer' }, h('a', { href: '/privacidade.html' }, 'Privacidade e termos')));
  root.append(host);
  renderList();

  async function sync() {
    const ownToken = ++token;
    const match = location.pathname.match(/^\/(c|carta)\/([^/]+)/);
    details.hidden = !match;
    list.hidden = !!match;
    if (!match) return;
    details.replaceChildren(h('p', { role: 'status' }, 'Carregando detalhes…'));
    try {
      const key = decodeURIComponent(match[2]);
      let it = things.find((t) => t.key === key && t.kind === (match[1] === 'c' ? 'box' : 'card'));
      if (!it && match[1] === 'carta') {
        const item = await api.item(key);
        it = { kind: 'card', key, name: item.card.name, tags: [KIND_TAG.card], w: 63, h: 88, d: 1, item };
      }
      if (!it) throw new ApiError(404, 'Peça não encontrada.');
      const [cards, value, prices] = it.kind === 'box'
        ? await Promise.all([api.boxCards(it.key), api.boxValue(it.key), Promise.resolve([] as PricePoint[])])
        : [[], null, await api.prices(it.item.card.id)];
      if (disposed || ownToken !== token) return;
      const title = h('h2', { tabIndex: -1 }, it.name);
      const selectedThing = it;
      details.replaceChildren(
        h('a', { class: 'chip', href: demoPath('/'), 'data-link': true }, icon('back', 16), 'Voltar à bancada'),
        h('div', { class: 'flat-detail-head' }, picture(it), h('div', {}, title,
          h('p', { class: 'muted' }, it.kind === 'box' ? it.box.subtitle ?? 'Caixa de deck' : it.item.card.setName ?? 'Carta'),
          h('button', { class: 'chip', type: 'button', onclick: () => { void share(selectedThing.name, 'Veja esta peça na Minha Bancada', `${location.origin}${pathOf(selectedThing)}`); } }, icon('share', 16), 'Compartilhar'))),
        it.kind === 'box' ? h('div', { class: 'flat-detail-body' },
          h('section', {}, h('h3', {}, 'Valor estimado'), totals(value!)),
          h('section', {}, h('h3', {}, 'Cartas na caixa'), cards.length ? h('ul', { class: 'flat-card-list' }, ...cards.map((i) => h('li', {},
            h('a', { href: demoPath(`/carta/${encodeURIComponent(i.id)}`), 'data-link': true }, `${i.card.name} ×${i.quantity}`)))) : h('p', {}, 'Nenhuma carta guardada ainda.')),
          h('section', {}, h('h3', {}, 'Ficha técnica'), h('dl', { class: 'flat-specs' }, text('Medidas', `${it.box.widthMm} × ${it.box.heightMm} × ${it.box.depthMm} mm`),
            text('Abertura', it.box.openMode === 'BOOK' ? 'Livro (capa lateral)' : 'Tampa no topo'), text('Etiquetas', it.box.tags.join(' · ') || 'Nenhuma'))),
          it.box.description ? h('section', {}, h('h3', {}, 'Sobre'), h('p', {}, it.box.description)) : null)
          : h('div', { class: 'flat-detail-body' }, h('section', {}, h('h3', {}, 'Ficha técnica'), h('dl', { class: 'flat-specs' },
            text('Cópias', String(it.item.quantity)), text('Estado', CONDITION_LABEL[it.item.condition]), text('Idioma', it.item.language.toUpperCase()), text('Acabamento', CARD_FINISH_LABEL[it.item.finish]))),
          h('section', {}, history(prices, it.item))));
      title.focus({ preventScroll: true });
    } catch (error) {
      if (disposed || ownToken !== token) return;
      details.replaceChildren(h('h2', {}, error instanceof ApiError && error.status === 404 ? 'Peça não encontrada' : 'Não foi possível carregar os detalhes'),
        h('a', { class: 'chip', href: demoPath('/'), 'data-link': true }, 'Voltar à bancada'));
    }
  }
  void sync();
  return { sync() { void sync(); }, cleanup() { disposed = true; token++; host.remove(); } };
}
