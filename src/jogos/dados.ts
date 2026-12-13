/** Acervo de exemplo da biblioteca de jogos: títulos, cartas e capas são todos fictícios (as capas saem de capas.ts). */

export type Console = 'ps2' | 'gcn' | 'n64' | 'nes';
export type Condicao = 'CIB' | 'Só a caixa' | 'Lacrado' | 'Avulso';

export interface Jogo {
  tipo: 'jogo';
  id: string; titulo: string; original: string;
  console: Console; regiao: 'NTSC-U' | 'NTSC-J' | 'PAL'; condicao: Condicao; ano: number; genero: string;
  nota: number; notaUsuario: number; descricao: string;
  cores: [string, string, string];   // céu, chão, destaque — dão o tom da capa e do brilho atrás do modelo
}

export interface Carta {
  tipo: 'carta';
  id: string; titulo: string; original: string;
  colecao: string; numero: number; raridade: 'Comum' | 'Incomum' | 'Rara' | 'Mítica';
  linha: string; texto: string; custo: number; cor: 'Verde' | 'Vermelho' | 'Azul' | 'Preto' | 'Branco';
  forca?: string; holo: boolean;
  cores: [string, string, string];
}

export type Item = Jogo | Carta;

export const CONSOLES: Record<Console, { nome: string; sigla: string }> = {
  ps2: { nome: 'PlayStation 2', sigla: 'PS2' },
  gcn: { nome: 'GameCube', sigla: 'GCN' },
  n64: { nome: 'Nintendo 64', sigla: 'N64' },
  nes: { nome: 'NES', sigla: 'NES' },
};

const j = (id: string, titulo: string, original: string, console: Console, regiao: Jogo['regiao'], condicao: Condicao, ano: number,
  genero: string, nota: number, notaUsuario: number, cores: Jogo['cores'], descricao: string): Jogo =>
  ({ tipo: 'jogo', id, titulo, original, console, regiao, condicao, ano, genero, nota, notaUsuario, cores, descricao });

export const JOGOS: Jogo[] = [
  j('aurora-tatica', 'Aurora Tática', 'オーロラ・タクティクス', 'ps2', 'NTSC-J', 'CIB', 2004, 'RPG tático', 86, 8.4, ['#f2b38a', '#3b2a5c', '#ff7a59'],
    'Um esquadrão de cartógrafos atravessa um continente que muda de forma a cada amanhecer. Batalhas em grade, mapas que se redesenham e um elenco que envelhece ao longo da campanha.'),
  j('barco-do-vento', 'Barco do Vento', 'かぜのふね', 'gcn', 'NTSC-J', 'CIB', 2002, 'Aventura', 96, 9.0, ['#7fd3e8', '#1c4f7a', '#f4d35e'],
    'Um mar inteiro para atravessar com uma vela e uma batuta que muda a direção do vento. Ilhas pequenas, cada uma com um segredo, e uma cidade que só aparece com a maré baixa.'),
  j('cometa-kid', 'Cometa Kid', 'コメットキッド', 'nes', 'NTSC-U', 'CIB', 1990, 'Plataforma', 88, 8.7, ['#ffd166', '#c1440e', '#ef476f'],
    'Oito mundos de pulos precisos, um macacão que dá voo curto e chefes que mudam de padrão quando você perde uma vida. Clássico de tarde de domingo.'),
  j('dinamo-rally', 'Dínamo Rally', 'ダイナモラリー', 'n64', 'PAL', 'Só a caixa', 1998, 'Corrida', 81, 7.9, ['#9ad1d4', '#2f3e46', '#e76f51'],
    'Rally em estradas de terra, neve e cascalho, com danos que mudam o comportamento do carro. Quatro jogadores em tela dividida.'),
  j('eco-de-cristal', 'Eco de Cristal', 'クリスタルエコー', 'ps2', 'NTSC-U', 'CIB', 2006, 'RPG', 84, 7.6, ['#c7d9ff', '#283b6e', '#a0c4ff'],
    'A quarta expansão de uma saga online: um passado alternativo do mundo, novas profissões e uma torre de cristal que canta quando chove.'),
  j('faroleiro', 'Faroleiro', 'とうだいもり', 'gcn', 'PAL', 'Lacrado', 2003, 'Quebra-cabeça', 79, 8.1, ['#ffcf99', '#14213d', '#fca311'],
    'Você cuida de um farol numa ilha de rochas que se movem. Cada noite, um navio diferente precisa da sua luz para chegar ao porto.'),
  j('guardioes-de-vidro', 'Guardiões de Vidro', 'ガラスのまもりびと', 'n64', 'NTSC-J', 'CIB', 1999, 'Luta', 83, 8.3, ['#ffb4a2', '#3d1a3a', '#ffcad4'],
    'Doze lutadores feitos de vidro, que racham a cada golpe forte. Quem quebra primeiro perde; quem se remenda ganha poder.'),
  j('hiato', 'Hiato', 'ハイアート', 'ps2', 'PAL', 'CIB', 2001, 'Ação', 77, 7.2, ['#d8e2dc', '#1d1e2c', '#ff4d6d'],
    'Um mensageiro que congela o tempo por três segundos atravessa uma cidade em greve. Corre, para, observa e corre de novo.'),
  j('ilha-turbo', 'Ilha Turbo', 'ターボアイランド', 'nes', 'PAL', 'Avulso', 1989, 'Corrida', 74, 7.0, ['#80ed99', '#22577a', '#ffd60a'],
    'Corrida de cima para baixo em volta de uma ilha tropical, com atalhos pela praia e um vulcão que muda a pista na última volta.'),
  j('jardim-lunar', 'Jardim Lunar', 'つきのにわ', 'gcn', 'NTSC-U', 'CIB', 2004, 'Simulação', 85, 8.8, ['#e0c3fc', '#2c2a4a', '#c4f1be'],
    'Plante, regue e colha sob a luz da lua. As flores só abrem à noite e cada fase da lua traz um visitante diferente para o jardim.'),
  j('kaiju-kart', 'Kaiju Kart', '怪獣カート', 'n64', 'NTSC-J', 'CIB', 1997, 'Corrida', 87, 8.5, ['#ffadad', '#3a0ca3', '#fdffb6'],
    'Monstros gigantes em karts minúsculos, pistas que eles mesmos destroem e um modo batalha em que a arena encolhe.'),
  j('lamina-ronin', 'Lâmina Ronin', 'ローニンブレード', 'ps2', 'NTSC-J', 'Só a caixa', 2005, 'Ação', 82, 8.0, ['#f5cac3', '#3d0c11', '#e63946'],
    'Duelos de um golpe só sob cerejeiras. Paciência vale mais que reflexo: quem ataca primeiro, normalmente perde.'),
  j('mundo-bolha', 'Mundo Bolha', 'バブルワールド', 'nes', 'NTSC-J', 'CIB', 1991, 'Plataforma', 80, 8.2, ['#a2d2ff', '#5e60ce', '#ffc8dd'],
    'Prenda inimigos em bolhas e use-as como plataformas. Cem fases curtas, duas pessoas no mesmo controle de turno.'),
  j('nebula-7', 'Nébula 7', 'ネビュラ7', 'n64', 'NTSC-U', 'CIB', 2000, 'Tiro', 89, 8.6, ['#b8c0ff', '#0b132b', '#ff9f1c'],
    'Uma esquadrilha de sete naves defende um cinturão de asteroides. Rotas que se dividem, alas que salvam você e um rádio sempre falando.'),
];

const c = (numero: number, titulo: string, original: string, raridade: Carta['raridade'], linha: string, cor: Carta['cor'], custo: number,
  texto: string, cores: Carta['cores'], holo = false, forca?: string): Carta =>
  ({ tipo: 'carta', id: `arcanos-${numero}`, titulo, original, colecao: 'ARC', numero, raridade, linha, cor, custo, texto, cores, holo, forca });

export const CARTAS: Carta[] = [
  c(12, 'Brotadora', 'ブロッサム', 'Mítica', 'Criatura — Elfa Druida', 'Verde', 2, 'Vívida: para cada cor entre as permanentes que você controla, gere uma energia daquela cor.', ['#b7e4c7', '#2d6a4f', '#f9c74f'], true, '1/1'),
  c(27, 'Travessura Goblin', 'ゴブリンのいたずら', 'Incomum', 'Encantamento — Goblin', 'Preto', 3, 'Quando entrar, crie duas fichas Goblin 1/1. Sempre que um Goblin seu morrer, cada oponente perde 1 vida.', ['#cdb4db', '#3c096c', '#ff6d00']),
  c(31, 'Agressor das Pedras', 'いわのしゅうげきしゃ', 'Rara', 'Criatura — Gigante Guerreiro', 'Vermelho', 4, 'Golpe duplo. Outros Gigantes que você controla têm golpe duplo.', ['#ffb5a7', '#9d0208', '#ffba08'], false, '2/5'),
  c(44, 'Abraço do Pântano', 'ぬまのほうよう', 'Comum', 'Feitiço', 'Preto', 2, 'Como custo adicional, coloque um marcador -1/-1 numa criatura sua. Exile a criatura alvo.', ['#b5c99a', '#283618', '#a7c957']),
  c(58, 'Sentinela da Maré', 'しおのばんにん', 'Incomum', 'Criatura — Tritão Soldado', 'Azul', 3, 'Lampejo. Quando entrar, devolva até uma criatura alvo à mão do dono.', ['#a9d6e5', '#012a4a', '#89c2d9'], false, '2/3'),
  c(63, 'Cartógrafa Errante', 'さすらいのちずし', 'Rara', 'Criatura — Humana Exploradora', 'Branco', 2, 'Sempre que um terreno entrar sob seu controle, ganhe 1 de vida e veja a carta do topo do seu grimório.', ['#fefae0', '#bc6c25', '#dda15e'], true, '2/2'),
  c(71, 'Faísca Tardia', 'おくれたひばな', 'Comum', 'Mágica Instantânea', 'Vermelho', 1, 'Cause 2 de dano a qualquer alvo. Se for o segundo feitiço que você conjura no turno, cause 4.', ['#ffd6a5', '#6a040f', '#fb8500']),
  c(80, 'Lua de Cobre', 'あかがねのつき', 'Mítica', 'Artefato Lendário', 'Branco', 5, 'Ao final de cada turno, se você controla três ou mais artefatos, compre uma carta.', ['#e9d8a6', '#5f0f40', '#ee9b00'], true),
];

export const ITENS: Item[] = [...JOGOS, ...CARTAS].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));

export function metaLinha(i: Item): string {
  return i.tipo === 'jogo'
    ? `${CONSOLES[i.console].sigla} · ${i.regiao} · ${i.condicao} · ${i.ano}`
    : `CARTA · ${i.colecao} · #${String(i.numero).padStart(3, '0')} · ${i.raridade}`;
}

/** Letra do índice A–Z: sem acento; números e símbolos vão para "#". */
export function letra(titulo: string): string {
  const l = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
  return /[A-Z]/.test(l) ? l : '#';
}
