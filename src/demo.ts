import type { Card, DeckBox, Item, PricePoint, Value } from './api';

const date = '2026-12-01';
const now = `${date}T12:00:00Z`;
const box = (id: string, name: string, color: string, tags: string[]): DeckBox => ({
  id, slug: id, name, subtitle: 'Coleção de demonstração', description: 'Dados fictícios para explorar a bancada. Nenhuma peça pertence à coleção real.',
  widthMm: 72, heightMm: 96, depthMm: 40, finish: 'SATIN', openMode: 'BOOK', innerColor: color, tissueColor: '#f2f2f2', tags,
  published: true, createdAt: now, updatedAt: now,
});
const boxes = [box('aurora', 'Aurora', '#b3122b', ['coleção']), box('mare', 'Maré', '#225d83', ['coleção'])];
const card = (id: string, name: string): Card => ({ id, localId: id.slice(-3), name, setId: 'demo', setName: 'Bancada · exemplos', rarity: 'Exemplo', imageUrl: null });
const item = (id: string, name: string, deckBoxId: string | null, quantity = 1): Item => ({
  id, card: card(`demo-${id}`, name), quantity, condition: 'NEAR_MINT', language: 'pt', finish: 'NORMAL', notes: null, deckBoxId, createdAt: now, updatedAt: now,
});
const items = [item('001', 'Sol nascente', 'aurora', 2), item('002', 'Jardim', 'aurora'), item('005', 'Farol', 'aurora'), item('006', 'Brasa', 'aurora', 3),
  item('007', 'Neblina', 'aurora'), item('008', 'Cometa', 'aurora'), item('009', 'Raiz', 'aurora', 2), item('003', 'Onda', 'mare'), item('010', 'Recife', 'mare'),
  item('004', 'Horizonte', null)];
const points = (cardId: string): PricePoint[] => ['2026-11-29', '2026-11-30', date].flatMap((day, index) => [
  { date: day, source: 'CARDMARKET', finish: 'NORMAL', currency: 'EUR', amount: Number(cardId.slice(-3)) + index / 2 },
  { date: day, source: 'TCGPLAYER', finish: 'NORMAL', currency: 'USD', amount: Number(cardId.slice(-3)) + 1 + index / 2 },
]);
const value = (list: Item[]): Value => ({ copies: list.reduce((n, i) => n + i.quantity, 0), totals: (['CARDMARKET', 'TCGPLAYER'] as const).map((source) => ({
  source, currency: source === 'CARDMARKET' ? 'EUR' : 'USD', amount: list.reduce((n, i) => n + points(i.card.id).filter((p) => p.source === source).at(-1)!.amount * i.quantity, 0),
  pricedCopies: list.reduce((n, i) => n + i.quantity, 0), unpricedCopies: 0, pricedOn: date,
})) });

/** Somente leituras locais. Retorna cópias para que nenhuma tela altere os exemplos. */
export function demoRead(path: string): unknown {
  const url = new URL(path, location.origin), p = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  let result: unknown;
  if (p[1] === 'deck-boxes') {
    const b = boxes.find((b) => b.slug === p[2]);
    const list = items.filter((i) => i.deckBoxId === b?.id);
    if (!p[2]) result = boxes;
    else if (!b) throw new Error('Exemplo não encontrado.');
    else result = p[3] === 'cards' ? list : p[3] === 'value' ? value(list) : b;
  } else if (p[1] === 'collection') {
    const list = items.filter((i) => url.searchParams.get('loose') === 'true' ? !i.deckBoxId : url.searchParams.has('deckBoxId') ? i.deckBoxId === url.searchParams.get('deckBoxId') : true);
    result = p[2] === 'value' ? value(list) : p[2] ? items.find((i) => i.id === p[2]) : list;
  } else if (p[1] === 'cards' && p[3] === 'prices') result = points(p[2]);
  else throw new Error('Esta operação não faz parte da demonstração.');
  return structuredClone(result);
}
