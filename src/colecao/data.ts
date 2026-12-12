/**
 * Coleção de exemplo para a demo da loja (sem API: abre na hora).
 * Peças, nomes e artes foram criados para a demonstração, inspirados nos temas da marca
 * (trevo, joaninha, traço à mão, caixa kraft). Nada aqui é peça real da loja.
 */
export type PieceKind = 'tee' | 'hoodie' | 'cap';
export type Motif = 'clovers' | 'clover' | 'ladybug' | 'branches' | 'dragon' | 'cat' | 'word';
export type Rarity = 0 | 1 | 2 | 3;

export interface CDrop {
  id: string; n: number; name: string;
  kind: PieceKind; color: string; ink: string; accent: string;
  motif: Motif; rarity: Rarity; note: string;
}

export const RARITY: { name: string; color: string }[] = [
  { name: 'Comum', color: '#9a9aa2' },
  { name: 'Incomum', color: '#8fd5a6' },
  { name: 'Rara', color: '#e8a33d' },
  { name: 'Ultrarrara', color: '#c8173a' },
];

export const KIND_LABEL: Record<PieceKind, string> = { tee: 'Camiseta', hoodie: 'Moletom', cap: 'Boné' };

export const DROPS: CDrop[] = [
  { id: 'trevo-branco', n: 1, name: 'Trevo branco', kind: 'tee', color: '#141416', ink: '#f1efe9', accent: '#c8173a', motif: 'clovers', rarity: 0, note: 'Trevos espalhados no peito.' },
  { id: 'trevo-preto', n: 2, name: 'Trevo preto', kind: 'tee', color: '#eeece6', ink: '#151517', accent: '#c8173a', motif: 'clovers', rarity: 0, note: 'A mesma estampa, em negativo.' },
  { id: 'joaninha', n: 3, name: 'Joaninha bordada', kind: 'cap', color: '#cdb388', ink: '#151517', accent: '#c8173a', motif: 'ladybug', rarity: 1, note: 'Joaninha bordada na frente.' },
  { id: 'galhos', n: 4, name: 'Galhos', kind: 'hoodie', color: '#efede7', ink: '#1d2a4a', accent: '#c8173a', motif: 'branches', rarity: 2, note: 'Galhos em traço que sobem pelo corpo.' },
  { id: 'sexta', n: 5, name: 'Sexta-feira', kind: 'tee', color: '#f2f0ea', ink: '#151517', accent: '#e8892a', motif: 'ladybug', rarity: 1, note: 'Joaninha laranja sobre uma mancha verde.' },
  { id: 'dragao', n: 6, name: 'Dragão', kind: 'hoodie', color: '#efede7', ink: '#18181a', accent: '#c8173a', motif: 'dragon', rarity: 3, note: 'Dragão em traço fino que dá a volta no moletom.' },
  { id: 'gato-preto', n: 7, name: 'Gato preto', kind: 'hoodie', color: '#151517', ink: '#f1efe9', accent: '#f2c84b', motif: 'cat', rarity: 2, note: 'O azar em pessoa, de olhos amarelos.' },
  { id: 'trevo-verde', n: 8, name: 'Trevo verde', kind: 'cap', color: '#18181a', ink: '#6fcf6a', accent: '#6fcf6a', motif: 'clover', rarity: 0, note: 'Um trevo só, bordado em verde.' },
  { id: 'letreiro', n: 9, name: 'Letreiro', kind: 'tee', color: '#141416', ink: '#f1efe9', accent: '#c8173a', motif: 'word', rarity: 1, note: 'O nome escrito à mão, com uma joaninha.' },
];

/** Com o que a pessoa começa a demo: 5 de 9, para sobrar o que abrir na caixa misteriosa. */
export const START_OWNED = ['trevo-branco', 'trevo-preto', 'joaninha', 'galhos', 'sexta'];
export const pad3 = (n: number) => String(n).padStart(3, '0');
