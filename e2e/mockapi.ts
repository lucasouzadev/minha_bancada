import type { Page, Route } from '@playwright/test';

/**
 * API Java de mentira para os testes: o build do E2E aponta VITE_API_URL para https://api.test,
 * e cada teste ganha um estado próprio em memória. Escrever exige a chave KEY no cabeçalho X-Admin-Key,
 * como no servidor de verdade. As imagens do TCGdex viram um PNG pequeno servido localmente.
 */
export const API = 'https://api.test';
export const KEY = 'chave-certa';

const now = '2026-12-01T12:00:00Z';
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface Box { id: string; slug: string; name: string; subtitle: string | null; description: string | null; widthMm: number; heightMm: number; depthMm: number;
  finish: string; openMode: string; innerColor: string | null; tissueColor: string | null; tags: string[]; published: boolean; createdAt: string; updatedAt: string }
interface Card { id: string; localId: string | null; name: string; setId: string | null; setName: string | null; rarity: string | null; imageUrl: string | null }
interface Item { id: string; card: Card; quantity: number; condition: string; language: string; finish: string; notes: string | null; deckBoxId: string | null; createdAt: string; updatedAt: string }
interface Price { date: string; source: string; finish: string; currency: string; amount: number }

const img = (set: string, n: string) => `https://assets.tcgdex.net/en/sv/${set}/${n}/high.webp`;
export const CATALOG: Card[] = [
  { id: 'sv03.5-025', localId: '025', name: 'Pikachu', setId: 'sv03.5', setName: '151', rarity: 'Common', imageUrl: img('sv03.5', '025') },
  { id: 'sv03.5-006', localId: '006', name: 'Charizard ex', setId: 'sv03.5', setName: '151', rarity: 'Double rare', imageUrl: img('sv03.5', '006') },
  { id: 'sv01-081', localId: '081', name: 'Miraidon ex', setId: 'sv01', setName: 'Scarlet & Violet', rarity: 'Double rare', imageUrl: img('sv01', '081') },
  { id: 'sv02-086', localId: '086', name: 'Gardevoir ex', setId: 'sv02', setName: 'Paldea Evolved', rarity: 'Double rare', imageUrl: img('sv02', '086') },
  { id: 'sv04-123', localId: '123', name: 'Pikachu ex', setId: 'sv04', setName: 'Paradox Rift', rarity: 'Ultra rare', imageUrl: img('sv04', '123') },
];
const card = (id: string) => CATALOG.find((c) => c.id === id)!;

function box(n: number, slug: string, name: string, o: Partial<Box> = {}): Box {
  return { id: uid(n), slug, name, subtitle: null, description: null, widthMm: 72, heightMm: 96, depthMm: 40, finish: 'MATTE', openMode: 'TOP',
    innerColor: '#3a2a6b', tissueColor: '#f2f2f2', tags: [], published: true, createdAt: now, updatedAt: now, ...o };
}
function item(n: number, cardId: string, o: Partial<Item> = {}): Item {
  return { id: uid(100 + n), card: card(cardId), quantity: 1, condition: 'NEAR_MINT', language: 'en', finish: 'NORMAL', notes: null, deckBoxId: null, createdAt: now, updatedAt: now, ...o };
}

/** Seis coisas na bancada: quatro caixas publicadas (uma vazia) e duas cartas soltas; mais uma caixa em rascunho. */
export function seed() {
  const boxes = [
    box(1, 'trovao', 'Trovão', { subtitle: 'Deck elétrico', description: 'Miraidon e Pikachu para partidas rápidas.', openMode: 'BOOK', finish: 'SATIN', innerColor: '#f2c230', tags: ['elétrico', 'competitivo'] }),
    box(2, 'jardim', 'Jardim', { tags: ['planta'], innerColor: '#2f7a3a' }),
    box(3, 'abismo', 'Abismo', { tags: ['sombrio', 'competitivo'], innerColor: '#1d1d2b', finish: 'GLOSS' }),
    box(4, 'vazia', 'Caixa vazia', { tags: ['planta'] }),
    box(5, 'rascunho', 'Rascunho', { published: false }),
  ];
  const items = [
    item(1, 'sv01-081', { deckBoxId: boxes[0].id, quantity: 2 }),
    item(2, 'sv03.5-025', { deckBoxId: boxes[0].id, quantity: 4 }),
    item(3, 'sv02-086', { deckBoxId: boxes[2].id }),
    item(4, 'sv03.5-006', { finish: 'HOLO', notes: 'Da primeira caixa de booster.' }),
    item(5, 'sv04-123', { condition: 'LIGHT_PLAYED' }),
  ];
  const prices: Record<string, Price[]> = {};
  for (const [id, base] of [['sv03.5-006', 80], ['sv01-081', 4], ['sv03.5-025', 0.5], ['sv04-123', 12]] as const) {
    prices[id] = Array.from({ length: 5 }, (_, d) => ({ date: `2026-11-${String(27 + d).padStart(2, '0')}`, source: 'CARDMARKET', finish: 'NORMAL', currency: 'EUR', amount: +(base * (1 + d * 0.03)).toFixed(2) }));
    prices[id].push({ date: '2026-12-01', source: 'TCGPLAYER', finish: 'NORMAL', currency: 'USD', amount: +(base * 1.1).toFixed(2) });
  }
  return { boxes, items, prices, next: 200, writes: [] as string[] };
}
export type MockState = ReturnType<typeof seed>;

// 1×1 cinza
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGO4c+cOAAU7AqWo1gTFAAAAAElFTkSuQmCC', 'base64');
const CORS = { 'access-control-allow-origin': '*' };

function value(s: MockState, list: Item[]) {
  const totals = new Map<string, { source: string; currency: string; amount: number; pricedCopies: number; unpricedCopies: number; pricedOn: string | null }>();
  for (const src of ['CARDMARKET', 'TCGPLAYER']) totals.set(src, { source: src, currency: src === 'CARDMARKET' ? 'EUR' : 'USD', amount: 0, pricedCopies: 0, unpricedCopies: 0, pricedOn: null });
  for (const i of list) for (const t of totals.values()) {
    const last = (s.prices[i.card.id] ?? []).filter((p) => p.source === t.source).at(-1);
    if (last) { t.amount = +(t.amount + last.amount * i.quantity).toFixed(2); t.pricedCopies += i.quantity; t.pricedOn = last.date; } else t.unpricedCopies += i.quantity;
  }
  return { copies: list.reduce((n, i) => n + i.quantity, 0), totals: [...totals.values()] };
}

export async function mockApi(page: Page, s: MockState = seed()) {
  await page.route('https://assets.tcgdex.net/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: CORS, body: PNG }));
  await page.route(`${API}/**`, (r) => handle(r, s));
  return s;
}

async function handle(route: Route, s: MockState) {
  const req = route.request();
  const url = new URL(req.url());
  const m = req.method(), p = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); // ['api', ...]
  const cors = { ...CORS, 'access-control-allow-headers': 'content-type,x-admin-key', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' };
  const send = (status: number, body?: unknown) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
  const problem = (status: number, detail: string, campos?: Record<string, string>) => send(status, { title: 'Erro', status, detail, ...(campos ? { campos } : {}) });
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const sentKey = req.headers()['x-admin-key'];
  const admin = sentKey === KEY;
  if (sentKey && !admin) return problem(401, 'Chave de admin ausente ou inválida.');
  const visible = (i: Item) => !i.deckBoxId || s.boxes.some((b) => b.id === i.deckBoxId && b.published);
  const publicItem = (i: Item) => admin ? i : { ...i, notes: null };
  const readableItems = () => admin ? s.items : s.items.filter(visible);
  if (m !== 'GET') {
    if (!admin) return problem(401, 'Chave de admin ausente ou inválida.');
    s.writes.push(`${m} ${url.pathname}`);
  }
  const body = () => req.postDataJSON() as any;
  const boxBy = (slug: string) => s.boxes.find((b) => b.slug === slug);
  const itemBy = (id: string) => s.items.find((i) => i.id === id);
  const stamp = new Date().toISOString();

  if (p[1] === 'admin' && p[2] === 'check' && m === 'POST') return send(204);

  if (p[1] === 'deck-boxes') {
    const slug = p[2];
    if (!slug) {
      if (m === 'GET') return send(200, s.boxes.filter((b) => (!admin || url.searchParams.get('published') === 'true') ? b.published : true));
      if (m === 'POST') {
        const b = body();
        if (!/^[a-z0-9-]+$/.test(b.slug ?? '')) return problem(400, 'Dados inválidos.', { slug: 'use letras minúsculas, números e hífen' });
        if (boxBy(b.slug)) return problem(409, `Já existe uma caixa com o slug ${b.slug}.`);
        const nb = { ...b, id: uid(s.next++), createdAt: stamp, updatedAt: stamp };
        s.boxes.push(nb); return send(201, nb);
      }
    }
    const b = boxBy(slug);
    if (!b || (m === 'GET' && !admin && !b.published)) return problem(404, 'Caixa não encontrada.');
    if (!p[3]) {
      if (m === 'GET') return send(200, b);
      if (m === 'PUT') {
        const nb = body();
        if (nb.slug !== b.slug && boxBy(nb.slug)) return problem(409, `Já existe uma caixa com o slug ${nb.slug}.`);
        Object.assign(b, nb, { id: b.id, updatedAt: stamp }); return send(200, b);
      }
      if (m === 'DELETE') { s.items.forEach((i) => { if (i.deckBoxId === b.id) i.deckBoxId = null; }); s.boxes.splice(s.boxes.indexOf(b), 1); return send(204); }
    }
    if (p[3] === 'cards') {
      if (!p[4] && m === 'GET') return send(200, s.items.filter((i) => i.deckBoxId === b.id).map(publicItem));
      const i = itemBy(p[4]);
      if (!i) return problem(404, 'Carta não encontrada.');
      if (m === 'PUT') { i.deckBoxId = b.id; return send(200, i); }
      if (m === 'DELETE') { i.deckBoxId = null; return send(200, i); }
    }
    if (p[3] === 'value' && m === 'GET') return send(200, value(s, s.items.filter((i) => i.deckBoxId === b.id)));
  }

  if (p[1] === 'collection') {
    if (p[2] === 'value') return send(200, value(s, readableItems()));
    if (!p[2]) {
      if (m === 'GET') {
        const loose = url.searchParams.get('loose') === 'true', inBox = url.searchParams.get('deckBoxId');
        return send(200, readableItems().filter((i) => (loose ? !i.deckBoxId : inBox ? i.deckBoxId === inBox : true)).map(publicItem));
      }
      if (m === 'POST') {
        const b = body(), c = CATALOG.find((x) => x.id === b.cardId);
        if (!c) return problem(404, 'Carta não encontrada no catálogo.');
        const ni: Item = { ...b, id: uid(s.next++), card: c, createdAt: stamp, updatedAt: stamp };
        s.items.push(ni); return send(201, ni);
      }
    }
    const i = itemBy(p[2]);
    if (!i || (m === 'GET' && !admin && !visible(i))) return problem(404, 'Carta não encontrada.');
    if (m === 'GET') return send(200, publicItem(i));
    if (m === 'PUT') { const { cardId: _c, ...rest } = body(); void _c; Object.assign(i, rest, { updatedAt: stamp }); return send(200, i); }
    if (m === 'DELETE') { s.items.splice(s.items.indexOf(i), 1); return send(204); }
  }

  if (p[1] === 'catalog' && p[2] === 'search') {
    const q = (url.searchParams.get('name') ?? '').toLowerCase();
    return send(200, CATALOG.filter((c) => c.name.toLowerCase().includes(q)).map(({ id, localId, name, imageUrl }) => ({ id, localId, name, imageUrl })));
  }
  if (p[1] === 'cards' && p[3] === 'prices') return send(200, s.prices[p[2]] ?? []);
  if (p[1] === 'prices' && p[2] === 'refresh' && m === 'POST') return send(200, { date: '2026-12-03', cards: s.items.length, saved: 0, failed: 0 });

  return problem(404, `Rota de teste não existe: ${m} ${url.pathname}`);
}
