const SECURITY: Record<string, string> = Object.fromEntries([["Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://assets.tcgdex.net; font-src 'self' data:; connect-src 'self' blob: data: https://zb3v7znjscrdbvu5s7iaisak.179.197.76.202.sslip.io https://assets.tcgdex.net; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests"], ["X-Content-Type-Options", "nosniff"], ["X-Frame-Options", "DENY"], ["Referrer-Policy", "strict-origin-when-cross-origin"], ["Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"], ["Strict-Transport-Security", "max-age=63072000; includeSubDomains"], ["Cross-Origin-Opener-Policy", "same-origin"]]);

// Serve o app (index.html) com as tags Open Graph da caixa ou da carta — é o que o WhatsApp lê.
// Os dados vêm da API Java (só leitura, sem chave). API_URL troca o endereço do servidor.
const esc = (v: unknown) => String(v ?? '').slice(0, 300).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const API = (process.env.API_URL || process.env.VITE_API_URL || 'https://zb3v7znjscrdbvu5s7iaisak.179.197.76.202.sslip.io').replace(/\/+$/, '');

async function get(path: string): Promise<any> {
  // o servidor grátis pode estar dormindo: não segura o WhatsApp esperando, cai no index.html sem tags
  const r = await fetch(`${API}${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  return r.ok ? r.json() : null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').slice(0, 120).replace(/[^a-z0-9-]/gi, '');
  const card = (url.searchParams.get('card') || '').slice(0, 64).replace(/[^a-f0-9-]/gi, '');
  const shell = await fetch(new URL('/index.html', url.origin)).then((r) => r.text());
  const headers = { ...SECURITY, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=60, stale-while-revalidate=600' };
  if (!slug && !card) return new Response(shell, { headers });

  try {
    let title = '', desc = '', img = '', page = '';
    if (slug) {
      const b = await get(`/api/deck-boxes/${encodeURIComponent(slug)}`);
      if (!b || b.published !== true) return new Response(shell, { headers });
      title = text(b.name) || 'Caixa de deck';
      desc = text(b.subtitle) || text(b.description).slice(0, 160) || 'Caixa de deck em 3D: gire e abra para ver as cartas.';
      page = `${url.origin}/c/${slug}`;
    } else {
      const i = await get(`/api/collection/${encodeURIComponent(card)}`);
      if (!i?.card) return new Response(shell, { headers });
      title = text(i.card.name) || 'Carta';
      desc = [text(i.card.setName), text(i.card.localId) && `nº ${text(i.card.localId)}`].filter(Boolean).join(' · ') || 'Carta da coleção.';
      const im = text(i.card.imageUrl);
      if (/^https:\/\/assets\.tcgdex\.net\//.test(im)) img = im.replace(/\.webp$/, '.png');
      page = `${url.origin}/carta/${card}`;
    }
    const tags = `<title>${esc(title)} — Minha bancada</title>
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Minha bancada" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${esc(page)}" />${img ? `
  <meta property="og:image" content="${esc(img)}" />` : ''}
  <meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}" />`;
    return new Response(shell.replace(/<!--og:start-->[\s\S]*<!--og:end-->/, () => tags), { headers });
  } catch {
    return new Response(shell, { headers });
  }
}
