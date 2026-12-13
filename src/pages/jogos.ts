/**
 * /jogos — biblioteca de jogos e cartas, na identidade da Bancada.
 *   /jogos            biblioteca: um item em destaque por vez, índice A–Z (só aparece ao mexer), abas de vidro embaixo
 *   /jogos/:id        folha do jogo: o MESMO modelo 3D da lista voa para dentro da folha (um canvas só, nada é refeito)
 *   /jogos/carta/:id  visor de cartas: carta plana, doca de vidro com lente, prévia centrada que sobe para a tela ao soltar
 * Os dados são de exemplo (src/jogos/dados.ts) e as capas são desenhadas por código (src/jogos/capas.ts).
 */
import '../jogos/jogos.css';
import { h } from '../ui';
import { demoPath } from '../demo-mode';
import { arrastarParaFechar } from '../ui/drag';
import { CARTAS, CONSOLES, ITENS, letra, metaLinha, type Carta, type Item, type Jogo } from '../jogos/dados';
import { capaUrl, lombadaUrl, proporcao } from '../jogos/capas';
import { Palco, precarregar, webglDisponivel } from '../jogos/palco3d';
import type { Page } from './acervo';

const SVG: Record<string, string> = {
  biblioteca: '<path d="M5 4h4v16H5zM11 4h4v16h-4z" fill="currentColor"/><path d="m16.5 5.2 3.6-1 3 15.5-3.6 1z" fill="currentColor" transform="translate(-2.4 .2) scale(.98)"/>',
  coracao: '<path d="M12 20.3 4.6 13a4.7 4.7 0 0 1 6.7-6.6l.7.7.7-.7a4.7 4.7 0 0 1 6.7 6.6z" fill="currentColor"/>',
  coracaoVazio: '<path d="M12 20.3 4.6 13a4.7 4.7 0 0 1 6.7-6.6l.7.7.7-.7a4.7 4.7 0 0 1 6.7 6.6z" fill="none" stroke="currentColor" stroke-width="2"/>',
  perfil: '<circle cx="12" cy="12" r="10" fill="currentColor"/><circle cx="12" cy="9.5" r="3.4" fill="#0d0d0f"/><path d="M5.8 18.2a7.4 7.4 0 0 1 12.4 0" fill="#0d0d0f"/>',
  busca: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  mais: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  ordem: '<path d="M4 7h16M7 12h10M10 17h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  pontos: '<circle cx="5.5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18.5" cy="12" r="1.8" fill="currentColor"/>',
  baixo: '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  voltar: '<path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  cubo: '<path d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2z M4.5 7.2 12 11.4l7.5-4.2M12 11.4V21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  capa: '<rect x="5" y="4" width="14" height="16" rx="1.6" fill="currentColor"/><rect x="5" y="4" width="3" height="16" rx="1" fill="#0d0d0f" opacity=".45"/>',
  compartilhar: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v9h14v-9h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  lapis: '<path d="m4 20 4.2-1 10-10-3.2-3.2-10 10zM13.5 7.3l3.2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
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
const EASE = 'cubic-bezier(.2,.8,.2,1)';

interface Camada { el: HTMLElement; foco: HTMLElement; dispose: () => void; saindo?: boolean; morta?: boolean }

export async function jogosPage(root: HTMLElement): Promise<Page> {
  // as capas são desenhadas em canvas: a fonte dos títulos (Barlow Condensed, já carregada pelo app) precisa estar pronta
  await Promise.all(['700 20px "Barlow Condensed"', '600 20px "Barlow Condensed"'].map((f) => document.fonts.load(f).catch(() => undefined)));
  const app = h('div', { class: 'jg' });
  const tela = h('div', { class: 'jg-tela' });
  const toast = h('div', { class: 'jg-toast', role: 'status', 'aria-live': 'polite' });
  app.append(tela, toast);
  root.append(app);
  let palco: Palco | undefined;
  if (webglDisponivel()) {
    try { palco = new Palco(); app.append(palco.canvas); precarregar(); } catch { palco = undefined; }
  }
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
  const vidro = (rotulo: string, icone: string, aoClicar: () => void) =>
    h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': rotulo, onclick: aoClicar }, ico(icone, 20));
  const cab = h('header', { class: 'jg-cab' },
    vidro('Adicionar item', 'mais', () => avisar('Cadastro de itens chega com a API')),
    titulo, campo,
    vidro('Ordenar', 'ordem', () => { ordem = ordem === 'az' ? 'ano' : 'az'; avisar(ordem === 'az' ? 'Ordem alfabética' : 'Ordem por ano'); montarLista(); }));
  const indice = h('nav', { class: 'jg-indice', 'aria-label': 'Índice alfabético' });
  const previaLetra = h('div', { class: 'jg-previa-letra', 'aria-hidden': 'true' });
  const vazio = h('p', { class: 'jg-vazio', hidden: true });
  const perfil = h('section', { class: 'jg-perfil', hidden: true, 'aria-label': 'Perfil' });
  const biblioteca = h('section', { class: 'jg-biblio' }, cab, lista, indice, previaLetra, vazio, perfil);

  const botaoAba = (id: Aba | 'busca', rotulo: string, icone: string) => h('button', {
    class: id === 'busca' ? 'jg-aba-busca jg-vidro' : 'jg-aba', type: 'button', 'aria-label': rotulo, 'data-aba': id === 'busca' ? undefined : id,
    onclick: () => {
      if (id === 'busca') { campo.hidden = !campo.hidden; titulo.hidden = !campo.hidden; if (!campo.hidden) campo.focus(); else { busca = ''; campo.value = ''; montarLista(); } return; }
      aba = id; montarLista();
    },
  }, ico(icone, 22), id === 'busca' ? null : h('span', {}, rotulo));
  const abas = h('nav', { class: 'jg-abas', 'aria-label': 'Seções' },
    h('div', { class: 'jg-pilula jg-vidro' }, botaoAba('biblioteca', 'Biblioteca', 'biblioteca'), botaoAba('desejos', 'Desejos', 'coracao'), botaoAba('perfil', 'Perfil', 'perfil')),
    botaoAba('busca', 'Buscar', 'busca'));
  campo.addEventListener('input', () => { busca = campo.value.trim().toLowerCase(); montarLista(); });
  tela.append(biblioteca, abas);

  let visiveis: Item[] = [];
  const ano = (i: Item) => (i.tipo === 'jogo' ? i.ano : 2026);
  function filtrar(): Item[] {
    let v = aba === 'desejos' ? ITENS.filter((i) => favoritos.has(i.id)) : ITENS.slice();
    if (busca) v = v.filter((i) => `${i.titulo} ${i.original} ${metaLinha(i)}`.toLowerCase().includes(busca));
    if (ordem === 'ano') v.sort((a, b) => ano(a) - ano(b));
    return v;
  }

  function visual(i: Item) {
    // a capa em 2D, com uma lombada em perspectiva (CSS 3D): leve, e lembra o modelo que assume ao abrir a folha
    const r = proporcao(i);
    const box = h('div', { class: `jg-caixa jg-${i.tipo === 'jogo' ? i.console : 'carta'}`, style: `--r:${r}` },
      h('img', { class: 'jg-caixa-frente', src: capaUrl(i), alt: '', decoding: 'async', draggable: false }));
    if (i.tipo === 'jogo') box.append(h('img', { class: 'jg-caixa-lombada', src: lombadaUrl(i), alt: '', decoding: 'async', draggable: false }));
    return box;
  }
  const caixaDe = (id: string) => lista.querySelector<HTMLElement>(`[data-id="${id}"] .jg-caixa`);

  function montarLista() {
    for (const b of abas.querySelectorAll<HTMLButtonElement>('.jg-aba[data-aba]')) b.setAttribute('aria-current', String(b.dataset.aba === aba));
    perfil.hidden = aba !== 'perfil'; lista.hidden = indice.hidden = aba === 'perfil';
    if (aba === 'perfil') { titulo.textContent = 'Perfil'; montarPerfil(); vazio.hidden = true; return; }
    visiveis = filtrar();
    titulo.textContent = `${aba === 'desejos' ? 'Desejos' : 'Biblioteca'} (${visiveis.length})`;
    lista.replaceChildren(...visiveis.map((i, k) => h('li', { class: 'jg-item', 'data-letra': letra(i.titulo), 'data-id': i.id, 'data-k': k },
      h('button', { class: 'jg-item-btn', type: 'button', 'aria-label': `${i.titulo}, ${metaLinha(i)}`, onclick: (e: Event) => abrir(i, e.currentTarget as HTMLElement) },
        visual(i),
        h('span', { class: 'jg-item-txt' },
          h('strong', {}, i.titulo),
          h('span', { class: 'jg-original' }, `“${i.original}”`),
          h('span', { class: 'jg-meta' }, metaLinha(i)))))));
    vazio.hidden = visiveis.length > 0;
    vazio.textContent = aba === 'desejos' && !busca ? 'Nada na lista de desejos ainda. Toque em “Desejos” na ficha de um item para guardá-lo aqui.' : 'Nada encontrado.';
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

  // item mais perto de ~46% da altura fica em destaque; os vizinhos quase somem
  let rafD = 0, indiceT = 0;
  function destacar() {
    rafD = 0;
    const r = lista.getBoundingClientRect(), meio = r.top + r.height * 0.46;
    for (const li of lista.children as HTMLCollectionOf<HTMLElement>) {
      const b = li.getBoundingClientRect(); const d = Math.min(1, Math.abs(b.top + b.height / 2 - meio) / (r.height * 0.5));
      li.style.setProperty('--d', d.toFixed(3));
    }
  }
  const mostrarIndice = () => { indice.classList.add('on'); clearTimeout(indiceT); indiceT = window.setTimeout(() => indice.classList.remove('on'), 1400); };
  lista.addEventListener('scroll', () => { if (!rafD) rafD = requestAnimationFrame(destacar); mostrarIndice(); }, { passive: true });

  function irPara(l: string) {
    const alvo = [...lista.children].find((li) => (li as HTMLElement).dataset.letra! >= l) as HTMLElement | undefined;
    if (!alvo) return;
    lista.scrollTo({ top: alvo.offsetTop - (lista.clientHeight - alvo.offsetHeight) * 0.46, behavior: calmo() ? 'auto' : 'smooth' });
    const item = ITENS.find((i) => i.id === alvo.dataset.id);
    if (item) { previaLetra.replaceChildren(h('img', { src: capaUrl(item), alt: '' }), h('b', {}, l)); previaLetra.classList.add('on'); }
  }
  // arrastar o dedo no índice: pula de letra em letra; no lugar da bolha, a capa do item e a letra aparecem no canto
  indice.addEventListener('pointerdown', (e) => {
    indice.setPointerCapture(e.pointerId); indice.classList.add('on'); clearTimeout(indiceT);
    const passo = (ev: PointerEvent) => {
      const el = document.elementFromPoint(indice.getBoundingClientRect().left + 8, ev.clientY) as HTMLElement | null;
      const l = el?.dataset?.l; if (l) irPara(l);
    };
    passo(e);
    const fim = () => {
      previaLetra.classList.remove('on'); mostrarIndice();
      indice.removeEventListener('pointermove', passo); indice.removeEventListener('pointerup', fim); indice.removeEventListener('pointercancel', fim);
    };
    indice.addEventListener('pointermove', passo); indice.addEventListener('pointerup', fim); indice.addEventListener('pointercancel', fim);
  });

  // ───────────────────────── navegação ─────────────────────────
  let origem: HTMLElement | null = null;
  const navegar = (p: string) => { history.pushState({ jg: true }, '', demoPath(p)); sync(); };
  function abrir(i: Item, el?: HTMLElement) {
    origem = el ?? null;
    navegar(i.tipo === 'carta' ? `/jogos/carta/${i.id}` : `/jogos/${i.id}`);
  }
  /** Fecha a camada de cima: ela já começa a descer agora (a URL acompanha), sem esperar o histórico. */
  function fechar() {
    if (folha) saida(folha); if (visor) saida(visor);
    if (history.state?.jg) history.back(); else { history.replaceState({}, '', demoPath('/jogos')); sync(); }
  }

  // ───────────────────────── folha do jogo ─────────────────────────
  type Folha = Camada & ReturnType<typeof criarFolha>;
  let folha: Folha | undefined;
  let visor: (Camada & ReturnType<typeof criarVisor>) | undefined;

  function criarFolha(jogo: Jogo) {
    const fav = () => favoritos.has(jogo.id);
    const capa2d = h('img', { class: 'jg-capa2d', src: capaUrl(jogo), alt: `Capa de ${jogo.titulo}` });
    const slot = h('div', { class: 'jg-slot', role: 'img', 'aria-label': `Estojo de ${jogo.titulo} em 3D. Arraste para girar.` }, capa2d);
    let modo: '3d' | '2d' = '3d';
    const seg = (m: '3d' | '2d') => h('button', { type: 'button', 'aria-pressed': String(m === '3d' && !!palco || m === '2d' && !palco), 'aria-label': m === '3d' ? 'Ver em 3D' : 'Ver a capa', 'data-m': m, disabled: !palco && m === '3d',
      onclick: () => {
        modo = m; palco?.definirPose(m);
        for (const b of alternar.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.m === m));
      } }, ico(m === '3d' ? 'cubo' : 'capa', 18));
    const alternar = h('div', { class: 'jg-alternar', role: 'group', 'aria-label': 'Modo de visualização' }, seg('3d'), seg('2d'));

    const alca = h('span', { class: 'sh-handle', 'aria-hidden': 'true' });
    const fecharBtn = h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': 'Fechar', onclick: fechar }, ico('baixo', 20));
    const topo = h('header', { class: 'jg-folha-cab' }, alca, fecharBtn,
      h('div', { class: 'jg-compacto' }, h('strong', {}, jogo.titulo), h('span', {}, `“${jogo.original}” · ${jogo.ano}`)),
      h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': 'Mais opções', onclick: () => compartilhar() }, ico('pontos', 20)));

    const desc = h('p', { class: 'jg-desc' }, jogo.descricao);
    const mais = h('button', { class: 'jg-vermais', type: 'button', onclick: () => { desc.classList.add('aberta'); mais.remove(); } }, 'ver mais');
    const desejo = h('button', { class: 'jg-acao', type: 'button', 'aria-label': 'Lista de desejos', 'aria-pressed': String(fav()),
      onclick: () => {
        if (fav()) favoritos.delete(jogo.id); else favoritos.add(jogo.id);
        salvarFav(); desejo.setAttribute('aria-pressed', String(fav())); desejo.replaceChildren(ico(fav() ? 'coracao' : 'mais', 17), 'Desejos');
        avisar(fav() ? 'Guardado nos desejos' : 'Tirado dos desejos');
      } }, ico(fav() ? 'coracao' : 'mais', 17), 'Desejos');
    const nota = (v: string, r: string) => h('div', { class: 'jg-nota' }, h('b', {}, v), h('span', {}, r));
    const condicao = ({ Lacrado: 4, CIB: 3, 'Só a caixa': 2, Avulso: 1 } as const)[jogo.condicao];
    const midia = h('figure', { class: 'jg-midia' },
      h('div', { class: 'jg-cena' }, h('span', { class: 'jg-eyebrow' }, 'Sobre o jogo'),
        h('button', { class: 'jg-play jg-vidro', type: 'button', 'aria-label': 'Ver o vídeo do jogo', onclick: () => avisar('O vídeo do jogo chega com a API') }, ico('play', 24))),
      h('figcaption', { class: 'jg-midia-corpo' }, h('img', { src: capaUrl(jogo), alt: '' }),
        h('div', {}, h('strong', {}, jogo.titulo), h('span', { class: 'jg-original' }, `“${jogo.original}”`), h('span', { class: 'jg-meta' }, `${CONSOLES[jogo.console].sigla} · ${jogo.ano}`),
          h('p', {}, jogo.descricao.split('.')[0] + '.'))));
    const conteudo = h('div', { class: 'jg-conteudo' },
      h('h2', { class: 'jg-titulo' }, jogo.titulo),
      h('p', { class: 'jg-sub' }, `“${jogo.original}”`),
      h('ul', { class: 'jg-chips', 'aria-label': 'Ficha' }, h('li', { class: 'jg-chip' }, CONSOLES[jogo.console].sigla), h('li', { class: 'jg-chip' }, String(jogo.ano)), h('li', { class: 'jg-chip' }, jogo.genero)),
      h('div', { class: 'jg-notas' }, h('span', { class: 'jg-selo', 'aria-hidden': 'true' }, h('i', {}, 'N')), nota(String(jogo.nota), 'crítica'), nota(jogo.notaUsuario.toFixed(1), 'jogadores')),
      h('div', { class: 'jg-acoes' },
        h('button', { class: 'jg-acao principal', type: 'button', onclick: () => compartilhar() }, ico('compartilhar', 17), 'Compartilhar'),
        desejo,
        h('button', { class: 'jg-acao', type: 'button', onclick: () => avisar('Edição chega com a API') }, ico('lapis', 17), 'Editar')),
      h('dl', { class: 'jg-dono' }, h('div', {}, h('dt', {}, 'Na coleção de'), h('dd', {}, 'Você')), h('div', {}, h('dt', {}, 'Para o'), h('dd', {}, CONSOLES[jogo.console].nome))),
      h('div', { class: 'jg-desc-box' }, desc, mais),
      h('dl', { class: 'jg-campos' },
        h('div', {}, h('dt', {}, 'Região'), h('dd', {}, jogo.regiao)),
        h('div', {}, h('dt', {}, 'Condição ', h('span', { class: 'jg-pontos', style: `--n:${condicao}`, 'aria-label': `${condicao} de 4` })), h('dd', {}, jogo.condicao)),
        h('div', {}, h('dt', {}, 'Ano'), h('dd', {}, String(jogo.ano)))),
      midia);
    const rolagem = h('div', { class: 'jg-rolagem' }, slot, alternar, conteudo);
    const el = h('section', { class: `jg-folha${palco ? '' : ' sem3d'}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': jogo.titulo,
      style: `--c1:${jogo.cores[0]};--c2:${jogo.cores[1]};--c3:${jogo.cores[2]}` }, rolagem, topo);

    function compartilhar() {
      const url = location.href;
      if (navigator.share) navigator.share({ title: jogo.titulo, url }).catch(() => undefined);
      else navigator.clipboard?.writeText(url).then(() => avisar('Link copiado'), () => avisar(url));
    }

    // onde o modelo deve ficar: "assentado" ignora o deslize da folha (o modelo voa até o lugar final enquanto ela sobe);
    // "real" segue o espaço onde ele está agora (rolagem 1:1 e arrasto para fechar)
    const real = () => { const r = slot.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; };
    const assentado = () => ({ x: el.offsetLeft + el.clientWidth / 2, y: el.offsetTop + el.clientTop + slot.offsetTop - rolagem.scrollTop + slot.offsetHeight / 2, h: slot.offsetHeight });
    const recorteTopo = () => el.offsetTop + el.clientTop + 66;
    const desligarArrasto = palco?.ligarArrasto(slot);
    const desligarFecho = arrastarParaFechar(el, topo, alca, fechar);
    return { el, foco: fecharBtn, jogo, slot, real, assentado, recorteTopo, modo: () => modo, dispose: () => { desligarArrasto?.(); desligarFecho(); } };
  }

  async function subirFolha(f: Folha, caixa: HTMLElement | null) {
    app.append(f.el);
    tela.inert = true; abas.classList.add('fora');
    if (palco) {
      palco.alvo = caixa ? () => { const r = caixa.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; } : f.assentado;
      palco.rigidez = 14; palco.definirPose(caixa ? 'lista' : f.modo());
      await palco.mostrar(f.jogo);
      if (f.morta) return;
      palco.pular(); palco.recorte(f.recorteTopo());
      if (caixa) { caixa.classList.add('oculta'); ocultas.push(caixa); }
    }
    requestAnimationFrame(() => {
      if (f.morta) return;
      f.el.classList.add('on'); f.foco.focus({ preventScroll: true });
      if (!palco) return;
      palco.alvo = f.assentado; palco.definirPose(f.modo());
      setTimeout(() => { if (!f.morta && !f.saindo) { palco!.alvo = f.real; palco!.rigidez = 60; } }, calmo() ? 0 : 520);
    });
  }

  // ───────────────────────── visor de cartas ─────────────────────────
  function criarVisor(inicial: Carta) {
    let atual = inicial;
    const cartaDe = (id?: string) => CARTAS.find((c) => c.id === id)!;
    const imgCartao = h('img', { src: capaUrl(inicial), alt: '', draggable: false });
    const cartao = h('div', { class: `jg-cartao${inicial.holo ? ' holo' : ''}`, 'aria-hidden': 'true' }, imgCartao);
    const info = h('div', { class: 'jg-carta-info', 'aria-live': 'polite' });
    const tomA = h('div', { class: 'jg-tom on', 'aria-hidden': 'true' }), tomB = h('div', { class: 'jg-tom', 'aria-hidden': 'true' });
    let tomVivo = tomA;
    const voltar = h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': 'Voltar', onclick: fechar }, ico('voltar', 20));
    const corpo = h('div', { class: 'jg-visor-corpo' }, cartao, info);

    // doca: três peças de vidro (≡ · trilho com lente · +); a faixa passa por baixo da lente fixa do meio
    const tiras = CARTAS.map((c) => h('button', { class: 'jg-tira', type: 'button', 'aria-label': c.titulo, 'data-id': c.id, onclick: () => centrar(tira(c.id), true) }, h('img', { src: capaUrl(c), alt: '', draggable: false })));
    const tira = (id: string) => tiras.find((t) => t.dataset.id === id)!;
    const faixa = h('div', { class: 'jg-faixa' }, ...tiras);
    const previaImg = h('img', { alt: '', draggable: false });
    const previa = h('div', { class: 'jg-previa', 'aria-hidden': 'true' }, previaImg);
    const doca = h('nav', { class: 'jg-doca', 'aria-label': 'Cartas da coleção' },
      h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': 'Ver na biblioteca', onclick: fechar }, ico('menu', 20)),
      h('div', { class: 'jg-trilho jg-vidro' }, faixa, h('span', { class: 'jg-lente', 'aria-hidden': 'true' })),
      h('button', { class: 'jg-redondo jg-vidro', type: 'button', 'aria-label': 'Adicionar carta', onclick: () => avisar('Cadastro de cartas chega com a API') }, ico('mais', 20)));
    const el = h('section', { class: 'jg-visor', role: 'dialog', 'aria-modal': 'true', 'aria-label': inicial.titulo }, tomA, tomB, corpo, h('header', { class: 'jg-visor-cab' }, voltar), previa, doca);

    function centrar(t: HTMLElement, suave: boolean) {
      faixa.scrollTo({ left: t.offsetLeft - (faixa.clientWidth - t.offsetWidth) / 2, behavior: suave && !calmo() ? 'smooth' : 'auto' });
    }
    const embaixoDaLente = () => {
      const r = faixa.getBoundingClientRect(), meio = r.left + r.width / 2; let melhor = tiras[0], d = 1e9;
      for (const t of tiras) { const b = t.getBoundingClientRect(), x = Math.abs(b.left + b.width / 2 - meio); if (x < d) { d = x; melhor = t; } }
      return cartaDe(melhor.dataset.id);
    };

    function montarInfo(c: Carta) {
      info.classList.remove('sem');
      info.replaceChildren(
        h('div', { class: 'jg-carta-nome' }, h('h2', {}, c.titulo), h('span', { class: 'jg-custo', 'aria-label': `custo ${c.custo}` }, ...Array.from({ length: Math.min(c.custo, 5) }, () => h('i', {})))),
        h('p', { class: 'jg-linha' }, c.linha),
        h('p', { class: 'jg-texto' }, c.texto),
        h('h3', {}, 'Informações'),
        h('ul', { class: 'jg-infos' },
          h('li', {}, h('b', { class: `jg-rar-${c.raridade.toLowerCase()}` }, c.colecao), h('span', {}, c.raridade)),
          h('li', {}, h('b', {}, `#${String(c.numero).padStart(3, '0')}`), h('span', {}, 'Número')),
          h('li', {}, h('b', {}, c.cor), h('span', {}, 'Cor')),
          h('li', {}, h('b', {}, `${c.custo}.0`), h('span', {}, 'Custo')),
          c.forca ? h('li', {}, h('b', {}, c.forca), h('span', {}, 'Força')) : null));
      // a animação de entrada roda de novo a cada troca
      info.style.animation = 'none'; void info.offsetWidth; info.style.animation = '';
    }
    function tingir(c: Carta) {
      const novo = tomVivo === tomA ? tomB : tomA;
      novo.style.setProperty('--c1', c.cores[2]); novo.style.setProperty('--c2', c.cores[1]);
      novo.classList.add('on'); tomVivo.classList.remove('on'); tomVivo = novo;   // as duas camadas fazem o cruzamento (≈400 ms)
    }
    function marcar(c: Carta) {
      atual = c; el.setAttribute('aria-label', c.titulo);
      history.replaceState(history.state, '', demoPath(`/jogos/carta/${c.id}`));
      for (const t of tiras) t.setAttribute('aria-current', String(t.dataset.id === c.id));
      cartao.classList.toggle('holo', c.holo);
    }

    // ── prévia: aparece centrada na lente enquanto a faixa se move; ao soltar, sobe para o lugar da carta
    let previaId: string | undefined, atrasoPrevia = 0, assentou = 0, ponteiro = false, voando = false;
    function mostrarPrevia(c: Carta) {
      if (previaId === c.id) return;
      const primeira = !previaId; previaId = c.id; previaImg.src = capaUrl(c);
      if (calmo()) { previa.style.opacity = '1'; return; }
      if (primeira) {
        clearTimeout(atrasoPrevia);
        atrasoPrevia = window.setTimeout(() => { previa.style.opacity = '1'; previa.animate([{ opacity: .3, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], { duration: 120, easing: EASE }); }, 70);
      } else {
        const lado = Math.random() < 0.5 ? -3 : 3;   // um tranco de ±3° só na troca
        previa.animate([{ transform: `rotate(${lado}deg) scale(.96)`, filter: 'blur(6px) brightness(1.15)' }, { transform: 'none', filter: 'none' }], { duration: 180, easing: EASE });
      }
    }
    function esconderPrevia(rapido = false) {
      clearTimeout(atrasoPrevia); previaId = undefined;
      if (!rapido && !calmo() && previa.style.opacity === '1') previa.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90 });
      previa.style.opacity = '0';
    }
    /** Voo de uma imagem de um retângulo ao outro (a carta "só sobe para a tela", sem etapa no meio). */
    function voar(src: string, de: DOMRect, para: DOMRect, ms: number, fim: () => void) {
      const voo = h('img', { class: 'jg-voo', src, alt: '', style: `width:${de.width}px;height:${de.height}px` });
      app.append(voo);
      const t = (r: DOMRect, k: number) => `translate(${r.left}px,${r.top}px) scale(${k})`;
      const a = voo.animate([{ transform: t(de, 1) }, { transform: t(para, para.width / de.width) }], { duration: calmo() ? 0 : ms, easing: EASE, fill: 'forwards' });
      const acabou = () => { voo.remove(); fim(); };
      a.finished.then(acabou, acabou);
    }
    function selecionar(c: Carta, voo = true) {
      if (c.id === atual.id) { esconderPrevia(); return; }
      const de = previa.style.opacity === '1' ? previa.getBoundingClientRect() : cartao.getBoundingClientRect();
      marcar(c); tingir(c);
      info.classList.add('sem');   // o texto antigo some no mesmo quadro
      const pronto = () => { imgCartao.src = capaUrl(c); cartao.classList.remove('troca'); montarInfo(c); voando = false; };
      esconderPrevia(true);
      if (!voo) { pronto(); return; }
      voando = true; cartao.classList.add('troca');
      voar(capaUrl(c), de, cartao.getBoundingClientRect(), 220, pronto);
    }
    const armar = () => { clearTimeout(assentou); assentou = window.setTimeout(() => { if (!ponteiro) selecionar(embaixoDaLente()); }, 140); };
    faixa.addEventListener('scroll', () => {
      const c = embaixoDaLente();
      if (c.id !== atual.id) mostrarPrevia(c); else esconderPrevia();
      armar();
    }, { passive: true });
    faixa.addEventListener('pointerdown', (e) => {
      ponteiro = true;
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
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const k = CARTAS.findIndex((c) => c.id === atual.id), n = (k + (e.key === 'ArrowRight' ? 1 : -1) + CARTAS.length) % CARTAS.length;
      e.preventDefault(); selecionar(CARTAS[n], false); centrar(tira(CARTAS[n].id), false);
    });
    // a carta inclina um pouco com o ponteiro (mouse e caneta; no toque a página é quem rola)
    corpo.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || calmo() || voando) return;
      const r = cartao.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return;
      cartao.style.setProperty('--rx', `${(x * 10).toFixed(2)}deg`); cartao.style.setProperty('--ry', `${(-y * 10).toFixed(2)}deg`); cartao.style.setProperty('--gx', `${(30 + x * 60).toFixed(0)}%`);
    });
    corpo.addEventListener('pointerleave', () => { cartao.style.removeProperty('--rx'); cartao.style.removeProperty('--ry'); cartao.style.removeProperty('--gx'); });

    el.style.setProperty('--c1', inicial.cores[2]);
    tomA.style.setProperty('--c1', inicial.cores[2]); tomA.style.setProperty('--c2', inicial.cores[1]);
    marcar(inicial); montarInfo(inicial);
    // posição "assentada" da carta (sem o deslize da folha), para o voo de entrada partir da lista
    const cartaoAssentada = () => {
      const r = cartao.getBoundingClientRect(), s = el.getBoundingClientRect();
      return new DOMRect(r.left - s.left + el.offsetLeft, r.top - s.top + el.offsetTop + el.clientTop, r.width, r.height);
    };
    return {
      el, foco: voltar, carta: () => atual,
      mostrar: (c: Carta) => { selecionar(c, false); centrar(tira(c.id), false); },
      centralizar: () => centrar(tira(atual.id), false),
      cartaoAssentada, cartaoRect: () => cartao.getBoundingClientRect(), segurar: () => cartao.classList.add('troca'), soltar: () => cartao.classList.remove('troca'),
      dispose: () => { clearTimeout(assentou); clearTimeout(atrasoPrevia); },
    };
  }

  // ───────────────────────── abrir e fechar camadas ─────────────────────────
  let ocultas: HTMLElement[] = [];
  const mostrarCaixas = () => { for (const c of ocultas) c.classList.remove('oculta'); ocultas = []; };
  let finalizar: (() => void) | undefined;

  /** Faz a camada descer (mola de saída da folha original) e, no caso do jogo, devolve o modelo ao lugar dele na lista. */
  function saida(c: Camada) {
    if (c.saindo) return;
    c.saindo = true; c.morta = true;
    c.el.classList.remove('on'); c.el.classList.add('saindo'); c.el.style.transform = '';
    const t0 = performance.now();
    let caixa: HTMLElement | null = null;
    if (c === folha && palco) {
      const f = folha;
      caixa = caixaDe(f.jogo.id);
      palco.recorte(0); palco.rigidez = 14; palco.definirPose('lista');
      if (caixa) { const cx = caixa; palco.alvo = () => { const r = cx.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; }; }
      else palco.alvo = () => ({ ...f.real(), y: innerHeight + 200 });
    }
    if (c === visor && visor) {
      const v = visor, caixaCarta = caixaDe(v.carta().id);
      if (caixaCarta && !calmo()) {
        // a carta volta ao lugar dela na lista enquanto a folha desce
        const img = h('img', { class: 'jg-voo', src: capaUrl(v.carta()), alt: '' });
        const de = v.cartaoRect(), para = caixaCarta.getBoundingClientRect();
        img.style.width = `${de.width}px`; img.style.height = `${de.height}px`; app.append(img); v.segurar();
        img.animate([{ transform: `translate(${de.left}px,${de.top}px) scale(1)` }, { transform: `translate(${para.left}px,${para.top}px) scale(${para.width / de.width})` }], { duration: 260, easing: EASE, fill: 'forwards' }).finished.then(() => img.remove(), () => img.remove());
        caixaCarta.classList.add('oculta'); ocultas.push(caixaCarta);
        setTimeout(() => caixaCarta.classList.remove('oculta'), 270);
      }
    }
    const terminar = () => {
      finalizar = undefined;
      c.dispose(); c.el.remove();
      if (palco && c === folha) palco.esconder();
      mostrarCaixas();
      if (c === folha) folha = undefined; if (c === visor) visor = undefined;
      if (!folha && !visor) {
        tela.inert = false; abas.classList.remove('fora');
        if (origem?.isConnected) origem.focus({ preventScroll: true });
        origem = null;
      }
    };
    finalizar = terminar;
    if (calmo()) { terminar(); return; }
    const espera = () => {
      if (finalizar !== terminar) return;
      const dt = performance.now() - t0, chegou = !palco || c !== folha || !caixa || palco.chegou();
      if ((dt > 270 && chegou) || dt > 1200) terminar(); else requestAnimationFrame(espera);
    };
    requestAnimationFrame(espera);
  }

  function sync() {
    const partes = location.pathname.split('/').filter(Boolean);   // ['jogos', ...]
    const cartaId = partes[1] === 'carta' ? partes[2] : undefined, jogoId = partes[1] && partes[1] !== 'carta' ? partes[1] : undefined;
    const jogo = jogoId ? ITENS.find((i): i is Jogo => i.tipo === 'jogo' && i.id === jogoId) : undefined;
    const carta = cartaId ? CARTAS.find((c) => c.id === cartaId) : undefined;
    if (folha && (!jogo || folha.jogo.id !== jogo.id)) { saida(folha); if (jogo) finalizar?.(); }
    if (visor && !carta) saida(visor);
    if (jogo && (!folha || folha.saindo)) {
      finalizar?.();
      const f = Object.assign(criarFolha(jogo), { saindo: false, morta: false }) as Folha; folha = f;
      void subirFolha(f, caixaDe(jogo.id));
    }
    if (carta && (!visor || visor.saindo)) {
      finalizar?.();
      const v = Object.assign(criarVisor(carta), { saindo: false, morta: false }); visor = v;
      app.append(v.el); tela.inert = true; abas.classList.add('fora'); v.centralizar();
      const caixa = origem ? caixaDe(carta.id) : null;
      if (caixa && !calmo()) {
        // a carta da lista voa para o lugar dela no visor enquanto a folha sobe
        v.segurar(); const de = caixa.getBoundingClientRect(); caixa.classList.add('oculta'); ocultas.push(caixa);
        const img = h('img', { class: 'jg-voo', src: capaUrl(carta), alt: '', style: `width:${de.width}px;height:${de.height}px` }); app.append(img);
        requestAnimationFrame(() => {
          const para = v.cartaoAssentada();
          img.animate([{ transform: `translate(${de.left}px,${de.top}px) scale(1)` }, { transform: `translate(${para.left}px,${para.top}px) scale(${para.width / de.width})` }], { duration: 380, easing: EASE, fill: 'forwards' })
            .finished.then(() => { img.remove(); v.soltar(); mostrarCaixas(); }, () => { img.remove(); v.soltar(); mostrarCaixas(); });
        });
      }
      requestAnimationFrame(() => requestAnimationFrame(() => { v.el.classList.add('on'); v.foco.focus({ preventScroll: true }); }));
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
      folha?.dispose(); visor?.dispose(); palco?.dispose(); clearTimeout(toastT); clearTimeout(indiceT);
    },
  };
}
