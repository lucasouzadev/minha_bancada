import { demoMode } from './demo-mode';
/**
 * Cliente da API Java (minha-bancada-api). Leitura é aberta; gravar pede a chave de admin,
 * que a pessoa digita em /admin e fica apenas nesta sessão (sessionStorage), nunca no código nem no build.
 */
const DEFAULT_API = 'https://zb3v7znjscrdbvu5s7iaisak.179.197.76.202.sslip.io';
export const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_API).replace(/\/+$/, '');

export type BoxFinish = 'MATTE' | 'SATIN' | 'GLOSS';
export type BoxOpen = 'TOP' | 'BOOK';
export type Condition = 'MINT' | 'NEAR_MINT' | 'EXCELLENT' | 'GOOD' | 'LIGHT_PLAYED' | 'PLAYED' | 'POOR';
export type CardFinish = 'NORMAL' | 'HOLO' | 'REVERSE_HOLO';
export type PriceSource = 'CARDMARKET' | 'TCGPLAYER';

export interface DeckBox {
  id: string; slug: string; name: string; subtitle: string | null; description: string | null;
  widthMm: number; heightMm: number; depthMm: number; finish: BoxFinish; openMode: BoxOpen;
  innerColor: string | null; tissueColor: string | null; tags: string[]; published: boolean;
  createdAt: string; updatedAt: string;
}
export type DeckBoxInput = Omit<DeckBox, 'id' | 'createdAt' | 'updatedAt'>;
export interface Card { id: string; localId: string | null; name: string; setId: string | null; setName: string | null; rarity: string | null; imageUrl: string | null }
export interface CardSummary { id: string; localId: string | null; name: string; imageUrl: string | null }
export interface Item {
  id: string; card: Card; quantity: number; condition: Condition; language: string; finish: CardFinish;
  notes: string | null; deckBoxId: string | null; createdAt: string; updatedAt: string;
}
export interface ItemInput { cardId: string; quantity: number; condition: Condition; language: string; finish: CardFinish; notes?: string | null; deckBoxId?: string | null }
export interface Total { source: PriceSource; currency: string; amount: number; pricedCopies: number; unpricedCopies: number; pricedOn: string | null }
export interface Value { copies: number; totals: Total[] }
export interface PricePoint { date: string; source: PriceSource; finish: CardFinish; currency: string; amount: number }

export const CONDITION_LABEL: Record<Condition, string> = {
  MINT: 'Mint', NEAR_MINT: 'Near mint', EXCELLENT: 'Excelente', GOOD: 'Boa', LIGHT_PLAYED: 'Pouco jogada', PLAYED: 'Jogada', POOR: 'Danificada',
};
export const CARD_FINISH_LABEL: Record<CardFinish, string> = { NORMAL: 'Normal', HOLO: 'Holo', REVERSE_HOLO: 'Reverse holo' };
export const SOURCE_LABEL: Record<PriceSource, string> = { CARDMARKET: 'Cardmarket', TCGPLAYER: 'TCGplayer' };

/* ---------- chave de admin (só neste navegador) ---------- */
const KEY = 'minha-bancada.admin-key';
// Uma chave antiga persistida nunca é migrada: pedir novamente reduz a exposição.
try { localStorage.removeItem(KEY); localStorage.removeItem('minha-bancada.vitrine.v1'); } catch { /* armazenamento bloqueado */ }
export const adminKey = () => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const setAdminKey = (k: string) => { try { if (k) sessionStorage.setItem(KEY, k); else sessionStorage.removeItem(KEY); } catch { /* modo privado */ } };

/* ---------- vitrine guardada (abre a bancada na hora enquanto o servidor acorda) ---------- */
export const SHOWCASE_CACHE = 'minha-bancada.vitrine.v2';
/** Conta as gravações desta aba: vitrine montada antes de uma gravação não vale mais. */
export let writeSeq = 0;
function forgetShowcase() { writeSeq++; try { localStorage.removeItem(SHOWCASE_CACHE); } catch { /* modo privado */ } }

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/** Quanto tempo esperar o servidor acordar (o plano grátis do Render leva até ~2 min para subir). */
const WAKE_MS = Number(import.meta.env.VITE_API_WAKE_MS) || 180_000;
/** Respostas do Render enquanto o serviço ainda está subindo: vale tentar de novo. */
const WAKING = new Set([0, 502, 503, 504]);
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Avisa a página de quanto tempo já se passou esperando o servidor acordar. */
export const WAKE_EVENT = 'api:acordando';

async function attempt(url: string, init: RequestInit, ms: number): Promise<Response | 0> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal, credentials: 'omit' }); }
  catch { return 0; }
  finally { clearTimeout(timer); }
}

async function call<T>(path: string, init: RequestInit & { admin?: boolean } = {}): Promise<T> {
  const read = !init.method || init.method === 'GET';
  if (demoMode) {
    if (!read) throw new ApiError(403, 'A demonstração é somente leitura.');
    const { demoRead } = await import('./demo');
    return demoRead(path) as T;
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  // Só o painel identifica leituras. A vitrine/cache nunca recebem respostas privadas.
  const key = adminKey();
  if (init.admin || (read && /^\/admin(?:\/|$)/.test(location.pathname) && key)) headers['X-Admin-Key'] = key;
  // leituras: enquanto o servidor acorda, tenta de novo até WAKE_MS em vez de desistir no meio
  const start = Date.now();
  let r: Response | 0;
  for (let n = 0; ; n++) {
    const left = WAKE_MS - (Date.now() - start);
    r = await attempt(`${API_URL}${path}`, { ...init, headers }, read ? Math.max(1000, Math.min(75_000, left)) : 75_000);
    const status = r === 0 ? 0 : r.status;
    if (!read || !WAKING.has(status) || Date.now() - start + 3000 >= WAKE_MS) break;
    dispatchEvent(new CustomEvent(WAKE_EVENT, { detail: Date.now() - start }));
    await pause(Math.min(5000, 1000 + n * 1000));
  }
  if (r === 0) throw new ApiError(0, 'O servidor não respondeu.');
  if (r.ok && init.method && init.method !== 'GET') forgetShowcase();
  if (r.status === 204) return undefined as T;
  const body = await r.json().catch(() => null);
  if (!r.ok) {
    const fields = body?.campos && typeof body.campos === 'object' ? Object.values(body.campos).join(' ') : '';
    throw new ApiError(r.status, String(fields || body?.detail || body?.title || `Erro ${r.status}`).slice(0, 200));
  }
  return body as T;
}
const json = (v: unknown) => JSON.stringify(v);
const enc = encodeURIComponent;

export const api = {
  boxes: (published = false) => call<DeckBox[]>(`/api/deck-boxes${published ? '?published=true' : ''}`),
  box: (slug: string) => call<DeckBox>(`/api/deck-boxes/${enc(slug)}`),
  boxCards: (slug: string) => call<Item[]>(`/api/deck-boxes/${enc(slug)}/cards`),
  boxValue: (slug: string) => call<Value>(`/api/deck-boxes/${enc(slug)}/value`),
  createBox: (b: DeckBoxInput) => call<DeckBox>('/api/deck-boxes', { method: 'POST', body: json(b), admin: true }),
  updateBox: (slug: string, b: DeckBoxInput) => call<DeckBox>(`/api/deck-boxes/${enc(slug)}`, { method: 'PUT', body: json(b), admin: true }),
  deleteBox: (slug: string) => call<void>(`/api/deck-boxes/${enc(slug)}`, { method: 'DELETE', admin: true }),
  store: (slug: string, itemId: string) => call<Item>(`/api/deck-boxes/${enc(slug)}/cards/${enc(itemId)}`, { method: 'PUT', admin: true }),
  takeOut: (slug: string, itemId: string) => call<Item>(`/api/deck-boxes/${enc(slug)}/cards/${enc(itemId)}`, { method: 'DELETE', admin: true }),

  items: (q: { loose?: boolean; deckBoxId?: string } = {}) =>
    call<Item[]>(`/api/collection${q.loose ? '?loose=true' : q.deckBoxId ? `?deckBoxId=${enc(q.deckBoxId)}` : ''}`),
  item: (id: string) => call<Item>(`/api/collection/${enc(id)}`),
  addItem: (i: ItemInput) => call<Item>('/api/collection', { method: 'POST', body: json(i), admin: true }),
  updateItem: (id: string, i: ItemInput) => call<Item>(`/api/collection/${enc(id)}`, { method: 'PUT', body: json(i), admin: true }),
  deleteItem: (id: string) => call<void>(`/api/collection/${enc(id)}`, { method: 'DELETE', admin: true }),
  value: () => call<Value>('/api/collection/value'),

  search: (name: string) => call<CardSummary[]>(`/api/catalog/search?name=${enc(name)}`),
  prices: (cardId: string) => call<PricePoint[]>(`/api/cards/${enc(cardId)}/prices`),
  refreshPrices: () => call<unknown>('/api/prices/refresh', { method: 'POST', admin: true }),
  checkKey: () => call<void>('/api/admin/check', { method: 'POST', admin: true }),
};

export const itemInput = (i: Item, patch: Partial<ItemInput> = {}): ItemInput => ({
  cardId: i.card.id, quantity: i.quantity, condition: i.condition, language: i.language, finish: i.finish, notes: i.notes, deckBoxId: i.deckBoxId, ...patch,
});

/** Valor em texto curto: "€ 12,40 · US$ 13,10". */
export function money(amount: number, currency: string) {
  try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(amount); } catch { return `${currency} ${amount.toFixed(2)}`; }
}
export const valueText = (v: Value | null | undefined) =>
  v?.totals.filter((t) => t.pricedCopies > 0).map((t) => money(t.amount, t.currency)).join(' · ') ?? '';
