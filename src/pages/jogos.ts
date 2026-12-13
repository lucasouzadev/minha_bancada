/**
 * /jogos — biblioteca de jogos e cartas (nova identidade).
 *   /jogos            biblioteca: um item em destaque por vez, índice A–Z, abas em pílula embaixo
 *   /jogos/:id        folha do jogo: o estojo 3D fica no topo e encolhe conforme a folha sobe
 *   /jogos/carta/:id  visor de cartas: carta 3D e a faixa de miniaturas (arrastar o dedo mostra a prévia)
 * Os dados são de exemplo (src/jogos/dados.ts) e as capas são desenhadas por código (src/jogos/capas.ts).
 */
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '../jogos/jogos.css';
import { h } from '../ui';
import { demoPath } from '../demo-mode';
import { CARTAS, CONSOLES, ITENS, letra, metaLinha, type Carta, type Item, type Jogo } from '../jogos/dados';
import { capaUrl, lombadaUrl, proporcao } from '../jogos/capas';
import { Palco, webglDisponivel } from '../jogos/palco3d';
import type { Page } from './acervo';

const SVG: Record<string, string> = {
  biblioteca: '<path d="M5 4h4v16H5zM11 4h4v16h-4z" fill="currentColor"/><path d="m16.5 5.2 3.6-1 3 15.5-3.6 1z" fill="currentColor" transform="translate(-2.4 .2) scale(.98)"/>',
  coracao: '<path d="M12 20.3 4.6 13a4.7 4.7 0 0 1 6.7-6.6l.7.7.7-.7a4.7 4.7 0 0 1 6.7 6.6z" fill="currentColor"/>',
  coracaoVazio: '<path d="M12 20.3 4.6 13a4.7 4.7 0 0 1 6.7-6.6l.7.7.7-.7a4.7 4.7 0 0 1 6.7 6.6z" fill="none" stroke="currentColor" stroke-width="2"/>',
  perfil: '<circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="9.5" r="3.4" fill="#0c0c12"/><path d="M5.8 18.2a7.4 7.4 0 0 1 12.4 0" fill="#0c0c12"/>',
  busca: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  mais: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  ordem: '<path d="M4 7h16M7 12h10M10 17h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  pontos: '<circle cx="5.5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18.5" cy="12" r="1.8" fill="currentColor"/>',
  baixo: '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  voltar: '<path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  cubo: '<path d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2z M4.5 7.2 12 11.4l7.5-4.2M12 11.4V21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  capa: '<rect x="5" y="4" width="14" height="16" rx="1.6" fill="currentColor"/><rect x="5" y="4" width="3" height="16" rx="1" fill="#0c0c12" opacity=".45"/>',
  compartilhar: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v9h14v-9h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  lapis: '<path d="m4 20 4.2-1 10-10-3.2-3.2-10 10zM13.5 7.3l3.2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};
const ico = (n: string, s = 22) => {
  const e = document.createElement('span'); e.className = 'jg-ico'; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}">${SVG[n]}</svg>`; return e;
};

const FAV = 'jogos:favoritos';
const favoritos = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(FAV) ?? '[]'); } catch { return []; } })());
const salvarFav = () => { try { localStorage.setItem(FAV, JSON.stringify([...favoritos])); } catch { /* modo privado */ } };

const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const LETRAS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'];

export async function jogosPage(root: HTMLElement): Promise<Page> {
  // as capas são desenhadas em canvas: as fontes precisam estar prontas antes
  await Promise.all(['800 20px Inter', '700 20px Inter', '600 20px Inter', '500 20px Inter', '400 20px Inter', '500 20px "JetBrains Mono"']
    .map((f) => document.fonts.load(f).catch(() => undefined)));
  const has3d = webglDisponivel();
  const app = h('div', { class: 'jg' });
  const tela = h('div', { class: 'jg-tela' });
  const toast = h('div', { class: 'jg-toast', role: 'status', 'aria-live': 'polite' });
  app.append(tela, toast);
  root.append(app);
  document.documentElement.classList.add('jg-root');
  let toastT = 0;
  const avisar = (msg: string) => {
    toast.textContent = msg; toast.classList.add('on'); clearTimeout(toastT);
    toastT = window.setTimeout(() => toast.classList.remove('on'), 2200);
  };

  // ───────────────────────── biblioteca ─────────────────────────
  type Aba = 'biblioteca' | 'desejos' | 'perfil';
  let aba: Aba = 'biblioteca', busca = '', ordem: 'az' | 'ano' = 'az';
  const lista = h('ul', { class: 'jg-lista', 'aria-label': 'Itens da coleção' });
  const titulo = h('h1', { class: 'jg-cab-titulo' });
  const campo = h('input', { class: 'jg-busca', type: 'search', placeholder: 'Buscar na coleção', 'aria-label': 'Buscar na coleção', hidden: true }) as HTMLInputElement;
  const cab = h('header', { class: 'jg-cab' },
    h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Adicionar item', onclick: () => avisar('Cadastro de itens chega com a API') }, ico('mais', 20)),
    titulo, campo,
    h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Ordenar', onclick: () => { ordem = ordem === 'az' ? 'ano' : 'az'; avisar(ordem === 'az' ? 'Ordem alfabética' : 'Ordem por ano'); montarLista(); } }, ico('ordem', 20)));
  const indice = h('nav', { class: 'jg-indice', 'aria-label': 'Índice alfabético' });
  const bolha = h('div', { class: 'jg-bolha', 'aria-hidden': 'true' });
  const vazio = h('p', { class: 'jg-vazio', hidden: true });
  const perfil = h('section', { class: 'jg-perfil', hidden: true, 'aria-label': 'Perfil' });
  const biblioteca = h('section', { class: 'jg-biblio' }, cab, lista, indice, bolha, vazio, perfil);

  const botaoAba = (id: Aba | 'busca', rotulo: string, icone: string) => h('button', {
    class: `jg-aba${id === 'busca' ? ' jg-aba-busca' : ''}`, type: 'button', 'aria-label': rotulo, 'data-aba': id,
    onclick: () => {
      if (id === 'busca') { campo.hidden = !campo.hidden; titulo.hidden = !campo.hidden; if (!campo.hidden) campo.focus(); else { busca = ''; campo.value = ''; montarLista(); } return; }
      aba = id; montarLista();
    },
  }, ico(icone, 22), id === 'busca' ? null : h('span', {}, rotulo));
  const abas = h('nav', { class: 'jg-abas', 'aria-label': 'Seções' },
    h('div', { class: 'jg-pilula' }, botaoAba('biblioteca', 'Biblioteca', 'biblioteca'), botaoAba('desejos', 'Desejos', 'coracao'), botaoAba('perfil', 'Perfil', 'perfil')),
    botaoAba('busca', 'Buscar', 'busca'));
  campo.addEventListener('input', () => { busca = campo.value.trim().toLowerCase(); montarLista(); });
  tela.append(biblioteca, abas);

  let visiveis: Item[] = [];
  function filtrar(): Item[] {
    let v = aba === 'desejos' ? ITENS.filter((i) => favoritos.has(i.id)) : ITENS.slice();
    if (busca) v = v.filter((i) => `${i.titulo} ${i.original} ${metaLinha(i)}`.toLowerCase().includes(busca));
    if (ordem === 'ano') v.sort((a, b) => ano(a) - ano(b));
    return v;
  }
  const ano = (i: Item) => (i.tipo === 'jogo' ? i.ano : 2026);

  function visual(i: Item) {
    // a capa em 2D, com uma lombada em perspectiva (CSS 3D): leve, e lembra o modelo que abre na folha
    const r = proporcao(i);
    const box = h('div', { class: `jg-caixa jg-${i.tipo === 'jogo' ? i.console : 'carta'}`, style: `--r:${r}` },
      h('img', { class: 'jg-caixa-frente', src: capaUrl(i), alt: '', decoding: 'async', draggable: false }));
    if (i.tipo === 'jogo') box.append(h('img', { class: 'jg-caixa-lombada', src: lombadaUrl(i), alt: '', decoding: 'async', draggable: false }));
    return box;
  }

  function montarLista() {
    for (const b of abas.querySelectorAll<HTMLButtonElement>('.jg-aba[data-aba]')) b.setAttribute('aria-current', String(b.dataset.aba === aba));
    perfil.hidden = aba !== 'perfil'; lista.hidden = indice.hidden = aba === 'perfil';
    if (aba === 'perfil') { titulo.textContent = 'Perfil'; montarPerfil(); vazio.hidden = true; return; }
    visiveis = filtrar();
    titulo.textContent = `${aba === 'desejos' ? 'Desejos' : 'Biblioteca'} (${visiveis.length})`;
    lista.replaceChildren(...visiveis.map((i, k) => h('li', { class: 'jg-item', 'data-letra': letra(i.titulo), 'data-k': k },
      h('button', { class: 'jg-item-btn', type: 'button', 'aria-label': `${i.titulo}, ${metaLinha(i)}`, onclick: (e: Event) => abrir(i, e.currentTarget as HTMLElement) },
        visual(i),
        h('span', { class: 'jg-item-txt' },
          h('strong', {}, i.titulo),
          h('span', { class: 'jg-original' }, `“${i.original}”`),
          h('span', { class: 'jg-meta' }, metaLinha(i)))))));
    vazio.hidden = visiveis.length > 0;
    vazio.textContent = aba === 'desejos' && !busca ? 'Nada na lista de desejos ainda. Toque no coração de um item para guardá-lo aqui.' : 'Nada encontrado.';
    const tem = new Set(visiveis.map((i) => letra(i.titulo)));
    indice.replaceChildren(...LETRAS.map((l) => h('button', { type: 'button', class: tem.has(l) ? '' : 'off', tabIndex: tem.has(l) ? 0 : -1, 'aria-label': `Ir para ${l}`, 'data-l': l, onclick: () => irPara(l) }, l)));
    lista.scrollTop = 0; requestAnimationFrame(destacar);
  }

  function montarPerfil() {
    const jogos = ITENS.filter((i): i is Jogo => i.tipo === 'jogo');
    const por = (Object.keys(CONSOLES) as (keyof typeof CONSOLES)[]).map((c) => [CONSOLES[c].nome, jogos.filter((j) => j.console === c).length] as const);
    const cib = jogos.filter((j) => j.condicao === 'CIB' || j.condicao === 'Lacrado').length;
    perfil.replaceChildren(
      h('div', { class: 'jg-perfil-topo' }, h('span', { class: 'jg-avatar', 'aria-hidden': 'true' }, 'L'), h('div', {}, h('strong', {}, 'Minha coleção'), h('span', { class: 'jg-meta' }, `${ITENS.length} itens · ${favoritos.size} desejos`))),
      h('div', { class: 'jg-numeros' },
        h('div', {}, h('b', {}, String(jogos.length)), h('span', {}, 'jogos')),
        h('div', {}, h('b', {}, String(CARTAS.length)), h('span', {}, 'cartas')),
        h('div', {}, h('b', {}, `${Math.round(cib / jogos.length * 100)}%`), h('span', {}, 'completos'))),
      h('ul', { class: 'jg-por' }, ...por.map(([n, q]) => h('li', {}, h('span', {}, n), h('span', { class: 'jg-barra', style: `--p:${q / jogos.length}` }), h('b', {}, String(q))))));
  }

  // item mais perto do centro fica em destaque; os outros diminuem e apagam
  let rafD = 0;
  function destacar() {
    rafD = 0;
    const r = lista.getBoundingClientRect(), meio = r.top + r.height * 0.46;
    for (const li of lista.children as HTMLCollectionOf<HTMLElement>) {
      const b = li.getBoundingClientRect(); const d = Math.min(1, Math.abs(b.top + b.height / 2 - meio) / (r.height * 0.55));
      li.style.setProperty('--d', d.toFixed(3));
    }
  }
  lista.addEventListener('scroll', () => { if (!rafD) rafD = requestAnimationFrame(destacar); }, { passive: true });

  function irPara(l: string) {
    const alvo = [...lista.children].find((li) => (li as HTMLElement).dataset.letra! >= l) as HTMLElement | undefined;
    if (!alvo) return;
    lista.scrollTo({ top: alvo.offsetTop - (lista.clientHeight - alvo.offsetHeight) * 0.46, behavior: calmo() ? 'auto' : 'smooth' });
  }
  // arrastar o dedo no índice: pula de letra em letra, com a letra grande ao lado
  indice.addEventListener('pointerdown', (e) => {
    indice.setPointerCapture(e.pointerId);
    const passo = (ev: PointerEvent) => {
      const el = document.elementFromPoint(indice.getBoundingClientRect().left + 8, ev.clientY) as HTMLElement | null;
      const l = el?.dataset?.l; if (!l) return;
      bolha.textContent = l; bolha.style.top = `${ev.clientY - biblioteca.getBoundingClientRect().top}px`; bolha.classList.add('on');
      irPara(l);
    };
    passo(e);
    const fim = () => { bolha.classList.remove('on'); indice.removeEventListener('pointermove', passo); indice.removeEventListener('pointerup', fim); indice.removeEventListener('pointercancel', fim); };
    indice.addEventListener('pointermove', passo); indice.addEventListener('pointerup', fim); indice.addEventListener('pointercancel', fim);
  });

  // ───────────────────────── navegação ─────────────────────────
  let origem: HTMLElement | null = null;
  const navegar = (p: string) => { history.pushState({}, '', demoPath(p)); sync(); };
  function abrir(i: Item, el?: HTMLElement) {
    origem = el ?? null;
    navegar(i.tipo === 'carta' ? `/jogos/carta/${i.id}` : `/jogos/${i.id}`);
  }
  function fechar() {
    // se a folha foi aberta daqui, volta no histórico (o botão voltar do aparelho faz o mesmo); senão, troca a URL
    if (history.state?.jg) history.back(); else { history.replaceState({}, '', demoPath('/jogos')); sync(); }
  }

  // ───────────────────────── folha do jogo ─────────────────────────
  let folha: ReturnType<typeof criarFolha> | undefined;
  let visor: ReturnType<typeof criarVisor> | undefined;

  function criarFolha(jogo: Jogo) {
    const fav = () => favoritos.has(jogo.id);
    const canvas = h('canvas', { class: 'jg-canvas', 'aria-label': `Estojo de ${jogo.titulo} em 3D. Arraste para girar.`, role: 'img' });
    const capa2d = h('img', { class: 'jg-capa2d', src: capaUrl(jogo), alt: `Capa de ${jogo.titulo}` });
    const modelo = h('div', { class: 'jg-modelo' }, canvas, capa2d);
    let palco: Palco | undefined;
    if (has3d) { try { palco = new Palco(canvas); void palco.mostrar(jogo); } catch { palco = undefined; } }
    modelo.classList.toggle('sem3d', !palco);
    const seg = (m: '3d' | '2d') => h('button', { type: 'button', 'aria-pressed': String(m === '3d' && !!palco || m === '2d' && !palco), 'aria-label': m === '3d' ? 'Ver em 3D' : 'Ver a capa', 'data-m': m, disabled: !palco && m === '3d',
      onclick: () => {
        palco?.definirModo(m);
        for (const b of alternar.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.m === m));
      } }, ico(m === '3d' ? 'cubo' : 'capa', 18));
    const alternar = h('div', { class: 'jg-alternar', role: 'group', 'aria-label': 'Modo de visualização' }, seg('3d'), seg('2d'));
    const palcoEl = h('div', { class: 'jg-palco', style: `--c1:${jogo.cores[2]};--c2:${jogo.cores[1]}` }, modelo, alternar);

    const compacto = h('div', { class: 'jg-compacto' }, h('strong', {}, jogo.titulo), h('span', {}, `“${jogo.original}” · ${jogo.ano}`));
    const fecharBtn = h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Fechar', onclick: fechar }, ico('baixo', 20));
    const topo = h('header', { class: 'jg-folha-cab' }, h('span', { class: 'jg-alca', 'aria-hidden': 'true' }), fecharBtn, compacto,
      h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Mais opções', onclick: () => compartilhar() }, ico('pontos', 20)));

    const desc = h('p', { class: 'jg-desc' }, jogo.descricao);
    const mais = h('button', { class: 'jg-vermais', type: 'button', onclick: () => { desc.classList.add('aberta'); mais.remove(); } }, 'ver mais');
    const coracao = h('button', { class: 'jg-fav', type: 'button', 'aria-label': 'Lista de desejos', 'aria-pressed': String(fav()),
      onclick: () => { if (fav()) favoritos.delete(jogo.id); else favoritos.add(jogo.id); salvarFav(); coracao.setAttribute('aria-pressed', String(fav())); coracao.replaceChildren(ico(fav() ? 'coracao' : 'coracaoVazio', 24)); avisar(fav() ? 'Guardado nos desejos' : 'Tirado dos desejos'); } },
      ico(fav() ? 'coracao' : 'coracaoVazio', 24));
    const nota = (v: string, r: string) => h('div', { class: 'jg-nota' }, h('b', {}, v), h('span', {}, r));
    const condicao = ({ Lacrado: 4, CIB: 3, 'Só a caixa': 2, Avulso: 1 } as const)[jogo.condicao];
    const conteudo = h('div', { class: 'jg-conteudo' },
      h('h2', { class: 'jg-titulo' }, jogo.titulo),
      h('p', { class: 'jg-sub' }, `“${jogo.original}”`),
      h('ul', { class: 'jg-chips', 'aria-label': 'Ficha' },
        h('li', { class: 'jg-chip jg-chip-console' }, h('span', { class: `jg-mini jg-${jogo.console}`, 'aria-hidden': 'true' }), CONSOLES[jogo.console].sigla),
        h('li', { class: 'jg-chip' }, String(jogo.ano)), h('li', { class: 'jg-chip' }, jogo.genero.toUpperCase())),
      h('div', { class: 'jg-notas' }, h('span', { class: 'jg-selo', 'aria-hidden': 'true' }, h('i', {}, 'N')), nota(String(jogo.nota), 'crítica'), nota(jogo.notaUsuario.toFixed(1), 'jogadores')),
      h('div', { class: 'jg-acoes' },
        h('button', { class: 'jg-acao principal', type: 'button', onclick: () => compartilhar() }, ico('compartilhar', 17), 'Compartilhar'),
        h('button', { class: 'jg-acao', type: 'button', onclick: () => coracao.click() }, ico('mais', 17), 'Desejos'),
        h('button', { class: 'jg-acao', type: 'button', onclick: () => avisar('Edição chega com a API') }, ico('lapis', 17), 'Editar')),
      h('dl', { class: 'jg-dono' }, h('div', {}, h('dt', {}, 'Na coleção de'), h('dd', {}, 'Você')), h('div', {}, h('dt', {}, 'Para o'), h('dd', {}, CONSOLES[jogo.console].nome))),
      h('div', { class: 'jg-desc-box' }, desc, mais),
      h('dl', { class: 'jg-campos' },
        h('div', {}, h('dt', {}, 'Região'), h('dd', {}, jogo.regiao)),
        h('div', {}, h('dt', {}, 'Condição ', h('span', { class: 'jg-pontos', style: `--n:${condicao}`, 'aria-label': `${condicao} de 4` })), h('dd', {}, jogo.condicao)),
        h('div', {}, h('dt', {}, 'Ano'), h('dd', {}, String(jogo.ano)))),
      h('figure', { class: 'jg-sobre' }, h('img', { src: capaUrl(jogo), alt: '' }), h('figcaption', {}, h('span', { class: 'jg-rotulo' }, 'Sobre o jogo'), h('strong', {}, jogo.titulo), h('span', { class: 'jg-meta' }, metaLinha(jogo)))));
    const rolagem = h('div', { class: 'jg-rolagem' }, palcoEl, conteudo);
    const el = h('section', { class: 'jg-folha', role: 'dialog', 'aria-modal': 'true', 'aria-label': jogo.titulo }, topo, rolagem, coracao);

    function compartilhar() {
      const url = location.href;
      if (navigator.share) navigator.share({ title: jogo.titulo, url }).catch(() => undefined);
      else navigator.clipboard?.writeText(url).then(() => avisar('Link copiado'), () => avisar(url));
    }

    // a folha sobe sobre o palco: o modelo encolhe para caber no espaço que sobra em cima (e o título vai para o cabeçalho)
    let rafR = 0;
    const rolou = () => {
      rafR = 0;
      const alto = palcoEl.offsetHeight, y = rolagem.scrollTop;
      const k = Math.min(1, Math.max(0, y / (alto * 0.7)));
      palcoEl.style.setProperty('--k', k.toFixed(3));
      el.classList.toggle('compacta', y > alto * 0.62);
    };
    rolagem.addEventListener('scroll', () => { if (!rafR) rafR = requestAnimationFrame(rolou); }, { passive: true });
    arrastarParaFechar(el, topo);
    return { el, foco: fecharBtn, dispose: () => palco?.dispose() };
  }

  // ───────────────────────── visor de cartas ─────────────────────────
  function criarVisor(inicial: Carta) {
    let atual = inicial;
    const canvas = h('canvas', { class: 'jg-canvas', role: 'img', 'aria-label': 'Carta em 3D. Arraste para girar.' });
    const capa2d = h('img', { class: 'jg-capa2d', alt: '' });
    const modelo = h('div', { class: 'jg-modelo carta' }, canvas, capa2d);
    let palco: Palco | undefined;
    if (has3d) { try { palco = new Palco(canvas); palco.repouso.set(0.05, -0.18, 0); } catch { palco = undefined; } }
    modelo.classList.toggle('sem3d', !palco);
    const info = h('div', { class: 'jg-carta-info', 'aria-live': 'polite' });
    const fundo = h('div', { class: 'jg-carta-fundo', 'aria-hidden': 'true' });
    const voltar = h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Voltar', onclick: fechar }, ico('voltar', 20));

    // faixa de miniaturas; arrastar o dedo amplia as vizinhas e mostra a carta inteira flutuando acima
    const tiras = CARTAS.map((c) => h('button', { class: 'jg-tira', type: 'button', 'aria-label': c.titulo, 'data-id': c.id, onclick: () => trocar(c) }, h('img', { src: capaUrl(c), alt: '', draggable: false })));
    const faixa = h('div', { class: 'jg-tiras' }, ...tiras);
    const previa = h('img', { class: 'jg-previa', alt: '', 'aria-hidden': 'true' });
    const doca = h('nav', { class: 'jg-doca', 'aria-label': 'Cartas da coleção' },
      h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Ver na biblioteca', onclick: fechar }, ico('menu', 20)),
      faixa,
      h('button', { class: 'jg-redondo', type: 'button', 'aria-label': 'Adicionar carta', onclick: () => avisar('Cadastro de cartas chega com a API') }, ico('mais', 20)));
    const el = h('section', { class: 'jg-visor', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cartas' },
      fundo, h('header', { class: 'jg-visor-cab' }, voltar), h('div', { class: 'jg-visor-palco' }, modelo), info, previa, doca);

    function trocar(c: Carta, virar = true) {
      const muda = c.id !== atual.id; atual = c;
      if (muda) history.replaceState(history.state, '', demoPath(`/jogos/carta/${c.id}`));
      capa2d.src = capaUrl(c);
      fundo.style.backgroundImage = `url(${capaUrl(c)})`;
      el.style.setProperty('--c1', c.cores[2]); el.style.setProperty('--c2', c.cores[1]);
      void palco?.mostrar(c, virar && muda);
      el.setAttribute('aria-label', c.titulo);
      info.replaceChildren(
        h('div', { class: 'jg-carta-nome' }, h('h2', {}, c.titulo), h('span', { class: 'jg-custo', 'aria-label': `custo ${c.custo}` }, ...Array.from({ length: Math.min(c.custo, 5) }, () => h('i', {})))),
        h('p', { class: 'jg-linha' }, c.linha),
        h('p', { class: 'jg-texto' }, c.texto),
        h('h3', {}, 'Informações'),
        h('ul', { class: 'jg-infos' },
          h('li', {}, h('b', { class: `jg-rar jg-rar-${c.raridade.toLowerCase()}` }, c.colecao), h('span', {}, c.raridade)),
          h('li', {}, h('b', {}, `#${String(c.numero).padStart(3, '0')}`), h('span', {}, 'Número')),
          h('li', {}, h('b', {}, c.cor), h('span', {}, 'Cor')),
          h('li', {}, h('b', {}, `${c.custo}.0`), h('span', {}, 'Custo')),
          c.forca ? h('li', {}, h('b', {}, c.forca), h('span', {}, 'Força')) : null));
      for (const t of tiras) t.setAttribute('aria-current', String(t.dataset.id === c.id));
      const ativa = tiras.find((t) => t.dataset.id === c.id);
      ativa?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calmo() ? 'auto' : 'smooth' });
    }

    let segurando = false;
    faixa.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const x0 = e.clientX; let arrastou = false, escolhida: HTMLElement | null = null;
      const marcar = (x: number) => {
        let perto: HTMLElement | null = null, melhor = 1e9;
        for (const t of tiras) {
          const r = t.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x);
          t.style.setProperty('--z', Math.max(0, 1 - d / 70).toFixed(3));
          if (d < melhor) { melhor = d; perto = t; }
        }
        escolhida = perto;
        if (perto) {
          const c = CARTAS.find((k) => k.id === perto!.dataset.id)!;
          previa.src = capaUrl(c);
          const r = el.getBoundingClientRect();
          previa.style.left = `${Math.min(r.width - 70, Math.max(70, x - r.left))}px`;
        }
      };
      const move = (ev: PointerEvent) => {
        if (!arrastou && Math.abs(ev.clientX - x0) < 6) return;
        if (!arrastou) { arrastou = segurando = true; faixa.setPointerCapture(ev.pointerId); el.classList.add('folheando'); }
        ev.preventDefault(); marcar(ev.clientX);
      };
      const fim = () => {
        faixa.removeEventListener('pointermove', move); faixa.removeEventListener('pointerup', fim); faixa.removeEventListener('pointercancel', fim);
        if (!arrastou) return;
        el.classList.remove('folheando'); for (const t of tiras) t.style.removeProperty('--z');
        setTimeout(() => { segurando = false; }, 0);
        const c = escolhida && CARTAS.find((k) => k.id === escolhida!.dataset.id); if (c) trocar(c);
      };
      faixa.addEventListener('pointermove', move); faixa.addEventListener('pointerup', fim); faixa.addEventListener('pointercancel', fim);
    });
    // o clique que encerra um arrasto não deve trocar de novo
    faixa.addEventListener('click', (e) => { if (segurando) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      if ((e.target as HTMLElement).closest('input')) return;
      const k = CARTAS.findIndex((c) => c.id === atual.id), n = (k + (e.key === 'ArrowRight' ? 1 : -1) + CARTAS.length) % CARTAS.length;
      e.preventDefault(); trocar(CARTAS[n]);
    });
    trocar(inicial, false);
    return { el, foco: voltar, mostrar: (c: Carta) => trocar(c), dispose: () => palco?.dispose() };
  }

  /** Arrastar o cabeçalho para baixo fecha a folha (como no iOS); soltar antes do limite devolve. */
  function arrastarParaFechar(el: HTMLElement, alca: HTMLElement) {
    alca.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      alca.setPointerCapture(e.pointerId); const y0 = e.clientY; let dy = 0;
      el.style.transition = 'none';
      const move = (ev: PointerEvent) => { dy = Math.max(0, ev.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
      const fim = () => {
        alca.removeEventListener('pointermove', move); alca.removeEventListener('pointerup', fim); alca.removeEventListener('pointercancel', fim);
        el.style.transition = ''; el.style.transform = '';
        if (dy > Math.min(140, innerHeight * 0.18)) fechar();
      };
      alca.addEventListener('pointermove', move); alca.addEventListener('pointerup', fim); alca.addEventListener('pointercancel', fim);
    });
  }

  // ───────────────────────── abrir e fechar camadas ─────────────────────────
  function tirar(camada: { el: HTMLElement; dispose: () => void } | undefined) {
    if (!camada) return;
    const { el } = camada;
    el.classList.remove('on'); tela.classList.remove('atras');
    const ir = () => { camada.dispose(); el.remove(); };
    if (calmo()) ir(); else setTimeout(ir, 420);
  }
  function por(camada: { el: HTMLElement; foco: HTMLElement }) {
    app.append(camada.el);
    tela.inert = true; tela.classList.add('atras');
    requestAnimationFrame(() => requestAnimationFrame(() => { camada.el.classList.add('on'); camada.foco.focus({ preventScroll: true }); }));
  }

  function sync() {
    const partes = location.pathname.split('/').filter(Boolean);   // ['jogos', ...]
    const cartaId = partes[1] === 'carta' ? partes[2] : undefined, jogoId = partes[1] && partes[1] !== 'carta' ? partes[1] : undefined;
    const jogo = jogoId ? ITENS.find((i): i is Jogo => i.tipo === 'jogo' && i.id === jogoId) : undefined;
    const carta = cartaId ? CARTAS.find((c) => c.id === cartaId) : undefined;
    if (!history.state?.jg && (jogo || carta) && origem) history.replaceState({ jg: true }, '');
    if (folha && (!jogo || folha.el.getAttribute('aria-label') !== jogo.titulo)) { tirar(folha); folha = undefined; }
    if (visor && !carta) { tirar(visor); visor = undefined; }
    if (jogo && !folha) { folha = criarFolha(jogo); por(folha); }
    if (carta) { if (!visor) { visor = criarVisor(carta); por(visor); } else visor.mostrar(carta); }
    if (!folha && !visor) {
      tela.inert = false;
      if (origem?.isConnected) origem.focus({ preventScroll: true });
      origem = null;
    }
  }
  const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && (folha || visor)) { e.preventDefault(); fechar(); } };
  addEventListener('keydown', tecla);
  const redimensionar = () => destacar();
  addEventListener('resize', redimensionar);

  montarLista();
  sync();
  return {
    sync,
    cleanup() {
      removeEventListener('keydown', tecla); removeEventListener('resize', redimensionar);
      folha?.dispose(); visor?.dispose(); clearTimeout(toastT);
      document.documentElement.classList.remove('jg-root');
    },
  };
}
