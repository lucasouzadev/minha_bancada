import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import { acervoPage, type Page } from './pages/acervo';
import { h, icon } from './ui';

const root = document.getElementById('app')!;
let page: Page | undefined, kind = '', seq = 0;

export function go(path: string) { history.pushState({}, '', path); route(); }

/** /admin = painel (caixas e cartas) · /admin/caixa/nova · /admin/caixa/:slug · /colecao = demo de coleção · resto = bancada pública. */
async function route() {
  const [, top, ...sub] = location.pathname.split('/').filter((p, i) => i === 0 || p);
  const k = top === 'admin' ? `admin:${sub.join('/')}` : top === 'colecao' ? 'colecao' : 'acervo';
  if (page && kind === k && page.sync) { page.sync(); return; }
  page?.cleanup(); page = undefined; root.replaceChildren(); kind = k;
  const my = ++seq;
  // o painel só baixa o próprio código quando alguém entra em /admin
  let next: Page;
  try {
  if (top === 'admin') { const { adminPage } = await import('./pages/admin'); next = { cleanup: await adminPage(root, sub) }; }
  else if (top === 'colecao') { const { colecaoPage } = await import('./pages/colecao'); next = await colecaoPage(root); }
  else next = await acervoPage(root);
  } catch (e) {
    // rede caiu, servidor fora ou código novo publicado (chunk antigo sumiu): explica e oferece tentar de novo
    console.error(e);
    if (my !== seq) return;
    const chunk = e instanceof TypeError && /dynamically imported module|Importing a module/i.test(e.message);
    root.replaceChildren(h('main', { class: 'fail', role: 'alert' },
      icon('alert', 28),
      h('h1', {}, 'Não foi possível carregar'),
      h('pre', { class: 'dbg' }, String((e as Error)?.stack ?? e)), h('p', {}, navigator.onLine ? 'O servidor não respondeu. Tente de novo em instantes.' : 'Você está sem internet. Conecte-se e tente de novo.'),
      h('button', { class: 'primary', type: 'button', onclick: () => { if (chunk) location.reload(); else { kind = ''; void route(); } } }, 'Tentar de novo')));
    page = undefined; kind = '';
    return;
  }
  // navegou de novo enquanto esta página carregava: descarta a que ficou para trás
  if (my !== seq) next.cleanup(); else page = next;
}
addEventListener('popstate', route);
// a vitrine abriu com dados guardados e a API trouxe novidade: monta de novo a bancada
addEventListener('bancada:stale', () => { if (kind === 'acervo') { kind = ''; void route(); } });
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('a[data-link]') as HTMLAnchorElement | null;
  if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(a.getAttribute('href')!); }
});
route();
