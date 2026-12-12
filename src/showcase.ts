import { demoMode, demoPath } from './demo-mode';
import { api, SHOWCASE_CACHE, writeSeq, type DeckBox, type Item } from './api';
import { CARD_H, CARD_W } from './card';
import { deckDieline, seedOf } from './deckart';
import { safeHex, type Drop } from './types';

export interface BoxThing { kind: 'box'; key: string; name: string; tags: string[]; w: number; h: number; d: number; box: DeckBox; drop: Drop; count: number }
export interface CardThing { kind: 'card'; key: string; name: string; tags: string[]; w: number; h: number; d: number; item: Item }
export type Thing = BoxThing | CardThing;

export const KIND_TAG = { box: 'caixas', card: 'cartas' } as const;
export const pathOf = (t: Thing) => demoPath(t.kind === 'box' ? `/c/${encodeURIComponent(t.key)}` : `/carta/${encodeURIComponent(t.key)}`);

/** Caixa de deck da API no formato que o motor 3D (box.ts/art.ts) já entende. */
export function boxToDrop(b: DeckBox): Drop {
  return {
    id: b.id, slug: b.slug, name: b.name, subtitle: b.subtitle ?? '', date: (b.createdAt ?? '').slice(0, 10),
    artist: '', items: [], tags: b.tags ?? [], concept: b.description ?? '',
    w: b.widthMm, h: b.heightMm, d: b.depthMm,
    finish: (b.finish ?? 'MATTE').toLowerCase() as Drop['finish'],
    openMode: (b.openMode ?? 'TOP').toLowerCase() as Drop['openMode'],
    inner: safeHex(b.innerColor, '#1b1b22'), tissue: safeHex(b.tissueColor, '#f2f2f2'),
    artMode: 'dieline', art: {}, published: b.published, updatedAt: Date.parse(b.updatedAt) || 0,
  };
}

/** Gera a arte procedural da caixa (uma vez por caixa). */
export async function ensureArt(d: Drop) {
  if (!d.art.dieline) d.art.dieline = await deckDieline(d.w, d.h, d.d, d.name, d.inner, seedOf(d.slug));
  return d;
}

type Raw = [DeckBox[], Item[], Item[]];
const CACHE = SHOWCASE_CACHE;
const readCache = (): string | null => { try { return localStorage.getItem(CACHE); } catch { return null; } };
const writeCache = (v: string) => { try { localStorage.setItem(CACHE, v); } catch { /* modo privado ou cheio */ } };
/** Dados novos que chegaram depois da última vitrine montada: a próxima montagem usa sem esperar a rede. */
let primed: { things: Thing[]; seq: number } | null = null;

function toThings([boxes, loose, all]: Raw): Thing[] {
  const inBox = new Map<string, number>();
  for (const i of all) if (i.deckBoxId) inBox.set(i.deckBoxId, (inBox.get(i.deckBoxId) ?? 0) + i.quantity);
  const things: Thing[] = boxes.filter((b) => b.published).map((b) => ({
    kind: 'box', key: b.slug, name: b.name, tags: [KIND_TAG.box, ...(b.tags ?? [])],
    w: b.widthMm, h: b.heightMm, d: b.depthMm, box: b, drop: boxToDrop(b), count: inBox.get(b.id) ?? 0,
  }));
  for (const i of loose) things.push({
    kind: 'card', key: i.id, name: i.card.name, tags: [KIND_TAG.card],
    w: CARD_W * 10, h: CARD_H * 10, d: 1, item: i,
  });
  return things;
}

/** Keep only the public projection, even when a preview points to an older API. */
function publicProjection([boxes, loose, all]: Raw): Raw {
  const published = boxes.filter((box) => box.published);
  const visibleIds = new Set(published.map((box) => box.id));
  return [
    published,
    loose.filter((item) => !item.deckBoxId).map((item) => ({ ...item, notes: null })),
    all.filter((item) => !item.deckBoxId || visibleIds.has(item.deckBoxId))
      .map((item) => ({ ...item, notes: null })),
  ];
}

async function fetchRaw(): Promise<Raw> {
  return publicProjection(await Promise.all([api.boxes(true), api.items({ loose: true }), api.items()]));
}

/**
 * Mostruário: caixas publicadas e cartas soltas (fora de qualquer caixa).
 * Abre na hora com a última vitrine guardada neste navegador e confere a API por trás;
 * se algo mudou, guarda e chama `onFresh` (a página decide se remonta já ou só na próxima visita).
 * Sem vitrine guardada (primeira visita), espera a API.
 */
export async function loadShowcase(onFresh?: () => void): Promise<Thing[]> {
  if (demoMode) return toThings(await fetchRaw());
  if (primed) { const p = primed; primed = null; if (p.seq === writeSeq) return p.things; }
  const cached = readCache();
  let fromCache: Thing[] | null = null;
  if (cached) { try { fromCache = toThings(publicProjection(JSON.parse(cached) as Raw)); } catch { fromCache = null; } }
  if (!fromCache) {
    const raw = await fetchRaw();
    writeCache(JSON.stringify(raw));
    return toThings(raw);
  }
  const seq = writeSeq;
  void fetchRaw().then((raw) => {
    const v = JSON.stringify(raw);
    if (v === cached || seq !== writeSeq) return;
    writeCache(v);
    primed = { things: toThings(raw), seq };
    onFresh?.();
  }, () => { /* servidor fora: fica a vitrine guardada */ });
  return fromCache;
}
