import { h } from './ui';

/**
 * Telas vazias: ilustração + uma frase + (opcional) o próximo passo.
 * SVG em código, não imagem: usa as cores do tema, fica nítido em qualquer tela e não custa outra requisição.
 */
export type EmptyArt = 'box' | 'cards';

const BOARD = '<rect x="10" y="170" width="260" height="4" rx="2" fill="var(--line-2)"/>';
const GHOST = 'fill="none" stroke="var(--line-2)" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round"';
const face = (tf: string, cls = '') => `<g transform="${tf}"><g class="${cls}">
  <rect width="50" height="70" rx="5" fill="var(--fg)"/><rect x="5" y="5" width="40" height="34" rx="2" fill="var(--line-2)"/>
  <circle cx="25" cy="22" r="9" fill="var(--acc)"/><path d="M8 48h26M8 56h18" stroke="var(--mut)" stroke-width="3" stroke-linecap="round"/></g></g>`;

const ART: Record<EmptyArt, string> = {
  // caixa aberta com uma carta saindo, entre dois lugares vagos na tábua
  box: `<rect x="28" y="104" width="46" height="66" rx="5" ${GHOST}/><path d="M212 108h40v62h-40z" ${GHOST}/>
    <path d="M98 94l24-14h66l-24 14z" fill="#08080a"/><path d="M104 92l12-11 10 6 12-8 14 7 14-6 14 1-16 11z" fill="var(--acc)"/>
    ${face('translate(112 36) rotate(-7 25 35)', 'lift')}
    <path d="M98 94h66v76H98z" fill="#2a2a31"/><path d="M164 94l24-14v76l-24 14z" fill="#1b1b20"/>
    <path d="M98 94h66l24-14" fill="none" stroke="#4a4a54" stroke-width="2" stroke-linejoin="round"/>
    <path d="M98 148h66l24-14v8l-24 14H98z" fill="var(--acc)"/>
    <g transform="rotate(17 208 60)"><path d="M172 62l22-13h62l-22 13z" fill="#34343b"/><path d="M172 62h62v15h-62z" fill="#2a2a31"/><path d="M234 62l22-13v15l-22 13z" fill="#1b1b20"/></g>`,
  // uma carta de frente, com os lugares das próximas atrás
  cards: `<rect x="58" y="92" width="54" height="76" rx="6" transform="rotate(-9 85 130)" ${GHOST}/>
    <rect x="168" y="92" width="54" height="76" rx="6" transform="rotate(9 195 130)" ${GHOST}/>${face('translate(105 72) scale(1.4)', 'lift')}`,
};

export function emptyState(o: { art: EmptyArt; title: string; text: string; action?: HTMLElement }) {
  const pic = h('div', { class: 'empty-art', 'aria-hidden': 'true' });
  pic.innerHTML = `<svg viewBox="0 0 280 180" focusable="false">${BOARD}${ART[o.art]}</svg>`;   // texto fixo daqui, nunca dado da API
  return h('div', { class: 'empty', 'data-testid': 'empty' }, pic, h('h2', {}, o.title), h('p', {}, o.text), o.action);
}
