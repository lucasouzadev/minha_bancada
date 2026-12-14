# Análise da interface: de duas UIs para uma

Base: o código em `main` + a branch `jogos` (rota `/jogos`), os três vídeos de celular mais recentes (biblioteca nova, painel de administração, bancada pública) e as referências de jogos que você trouxe. Números medidos no repositório, não estimados.

## 1. Resumo

O projeto hoje fala **três dialetos visuais**, não dois:

| | Bancada (`/`, `/admin`) | Coleção (`/colecao`) | Jogos (`/jogos`) |
|---|---|---|---|
| Domínio | Caixas de deck e cartas Pokémon, com preço (API Java) | Peças de loja sobre uma arara 3D | Jogos e cartas, em biblioteca (dados de exemplo) |
| Título | Barlow Condensed, caixa alta | tipografia própria da peça (canvas 3D) | Inter 800, caixa mista |
| Corpo | `system-ui` | `system-ui` | Inter + JetBrains Mono nos metadados |
| Cor de ação | vermelho `#b3122b` | vermelho (herdado) | branco; roxo `#8f7cff` só em seleção |
| Fundo | `#0d0d0f` | `#0d0d0f` (a caixa kraft é um objeto 3D) | `#07070a` com grade de pontos |
| Navegação | cabeçalho + filtros em chips | rota própria | abas em pílula de vidro + índice A–Z |
| CSS | `style.css`, 733 linhas, global, sem prefixo | embutido | `jogos.css`, 275 linhas, prefixo `.jg-` |

O dialeto de **Jogos é o mais forte** (é o que você gostou) e também o mais **solto do resto do código**: ele não reaproveita nada que a Bancada já tinha resolvido. O resultado é duplicação em todas as camadas (item 3). A boa notícia: a Bancada tem muita coisa que vale manter (item 4), então o caminho é **re-vestir e re-arquitetar**, não recomeçar.

## 2. O que os vídeos mostram

**Biblioteca nova (`/jogos`).** Fluxo redondo: lista com item em destaque, folha subindo, modelo 3D encolhendo, faixa de cartas. Problemas visíveis na gravação:
- O botão de coração flutuante cobre a linha *Compartilhar / Desejos / Editar* quando a folha abre (no celular de 384 px de largura isso fica pior).
- O modo "2D" só vira o estojo de frente: não é a capa plana da referência, e o botão não deixa claro o que muda.
- "Editar" e "+" só mostram um aviso: são telas que não existem, porque não há API para esse domínio.
- A abertura não nasce da capa na lista (sobe da base), então falta a sensação de "o objeto virou a folha".

**Painel (`/admin`).** Mostra padrões de produto que a biblioteca nova **não tem**: botão de ação fixo em vermelho embaixo (`Salvar`, `Adicionar carta`, `Nova caixa`), alternador `Caixas | Cartas`, linhas com miniatura + etiqueta de estado (`Na bancada`, `Rascunho`), folha de ações com explicação de cada ação (`Excluir · Apaga a caixa; as cartas dela ficam soltas`), confirmação em folha, aviso curto de sucesso.

**Bancada pública.** Folha com abas internas `Caixa | Arte | Planificada`, valor estimado com gráfico de preço, ficha técnica, botão `Abrir` sobre o modelo, modo de demonstração somente leitura. É a parte com **mais funcionalidade real** do produto.

Leitura honesta: os dois fluxos usam a mesma ideia (folha de baixo sobre um objeto 3D), mas com layout, tipografia, cores e animações diferentes. Isso é o que dá a sensação de dois apps.

## 3. Onde há duplicação hoje

| Peça | Versão antiga | Versão nova |
|---|---|---|
| Tokens de cor | `--bg --panel --raise --line --fg --mut --acc` | `--bg --painel --painel2 --linha --tx --tx2 --acento` (nomes e valores diferentes) |
| Folha de baixo | `sheet.ts` com `<dialog>` nativo, arrasto com inércia, `showModal` | `div role=dialog` à mão em `jogos.ts`, arrasto simplificado |
| Aviso (toast) | `ui.toast()` + `announce()` para leitor de tela | `.jg-toast` próprio, sem `announce` |
| Ícones | 21 ícones em `ui.ts` (`icon()`) | mapa `SVG` próprio em `jogos.ts` |
| Compartilhar | `ui.share()` com retorno `shared/copied/cancel` | função própria sem retorno |
| Movimento reduzido | `ui.reducedMotion()` | `calmo()` redefinida em 2 arquivos |
| Cena 3D | `gl.ts` e `stage.ts`: cada um cria `WebGLRenderer` + `RoomEnvironment` | `palco3d.ts` cria um terceiro |
| Roteamento | `main.ts` com `pushState` | `jogos.ts` faz o próprio `navegar` e usa `history.state.jg` |
| Foco/teclado | `data-input`, `usingKeyboard()`, anel só no teclado | `:focus-visible` simples |
| Limite de toque | `--hit: 40px / 44px` (pointer:coarse) | alturas soltas (38, 40, 42, 46 px) |

Sinais de dívida no CSS: **27 `!important` somando os dois arquivos** (12 + 15), 28 cores hexadecimais soltas em `jogos.css` e 40 em `style.css`, cerca de 576 blocos de regra sem prefixo em `style.css` (qualquer classe nova pode colidir).

Outros pontos de arquitetura:
- **Idioma do código.** O repositório antigo usa identificadores em inglês (`sheet`, `stage`, `box`, `card`). O código novo que escrevi usa português (`criarFolha`, `montarLista`, `abrir`). Precisa de uma regra única.
- **Fontes.** Barlow Condensed carrega em todas as rotas; Inter e JetBrains Mono carregam só em `/jogos`. O build empacota todos os subconjuntos de idioma (cirílico, grego, vietnamita): 49 arquivos `.woff2` no total, dos quais só os `latin` são usados em pt-BR. O navegador baixa só o que precisa, mas é lixo no build e na cache do PWA.
- **Modelos de dados.** `types.ts` descreve caixas e cartas vindas da API Java. `jogos/dados.ts` descreve jogos e cartas de exemplo, com outro formato de carta. Os dois "Carta" são entidades diferentes.
- **Peso.** Bundle principal: 664 KB (171 KB gzip), quase todo three.js. Chunk de `/jogos`: 26 KB gzip. Modelos 3D: 8–16 KB cada. Pesos aceitáveis; o problema é arquitetural, não de desempenho.

## 4. O que a Bancada tem de bom e não deve se perder

- **Acessibilidade e testes.** axe (WCAG 2.1 AA) em 10 tamanhos de tela, foco devolvido ao fechar, anel de foco só no teclado, alvos de toque de 40/44 px. 1.345 linhas de e2e. A rota `/jogos` já tem testes, mas só 3.
- **`<dialog>` nativo.** `sheet.ts` resolve foco preso, Esc, `inert` do fundo e leitor de tela sem código extra. O arrasto com inércia é melhor que o meu.
- **Camada de dados.** Cache da vitrine pública, validação de tudo que vem da API, chave de admin só no navegador, CSP restrita.
- **Modo demonstração** somente leitura e **fallback 2D** quando não há WebGL (`flat.ts`).
- **Valor estimado, histórico de preço e planificação da caixa** (arte aberta, guias de dobra): são o diferencial do produto.
- **Gerador procedural de caixas** (`box.ts`): cria o 3D a partir de medidas. Combina bem com os estojos do Blender (jogos) e com as cartas.

## 5. O que o dialeto novo traz e deve virar padrão

- Fundo quase preto com grade de pontos e brilho colorido atrás do objeto (cor derivada de cada item).
- Hierarquia tipográfica: título grande em peso 800, subtítulo em japonês/original, metadados em monoespaçada.
- Controles em pílula de vidro (abas, alternador 3D/2D, botões redondos).
- Modelo 3D que continua na tela enquanto a folha sobe e encolhe.
- Lista com um item em destaque e índice A–Z arrastável.
- Estojos em `.glb` (Blender) com materiais de nome fixo (`frente`, `verso`, `lombada`, `borda`), capas por código.

## 6. Decisões que só você pode tomar

1. **Qual é o produto?** (a) Só jogos e cartas; (b) Jogos, cartas **e caixas de deck**, tudo como "itens de coleção"; (c) manter Pokémon como produto e `/jogos` como outro. A minha recomendação é **(b)**: o gerador de caixas, o preço e a planificação ficam, e um item passa a ter `tipo: jogo | carta | caixa`.
2. **Cor de marca.** Vermelho `#b3122b` (identidade antiga), roxo `#8f7cff` (nova) ou nenhuma, com ação principal em branco e destaque vindo da capa de cada item. Recomendo **ação em branco + acento de cada item + um único acento de sistema** (um dos dois, a sua escolha).
3. **Idioma do código.** Recomendo identificadores em **inglês**, textos da interface em **pt-BR** (num arquivo de textos, pronto para outro idioma) e comentários em pt-BR, como já é.
4. **Framework.** Hoje: TypeScript puro + Vite + three.js, helper `h()` de 13 linhas, 4.800 linhas no total. Recomendo **manter**, e criar uma camada de componentes própria (item 7). Vale reavaliar um framework (Preact ou Lit) só se o painel de administração crescer muito em formulários. Trocar agora custaria reescrever as duas UIs sem ganho visível.
5. **O que acontece com `/colecao`** (a demo de loja com arara). Ela é um terceiro dialeto. Recomendo congelar e decidir depois, fora do escopo da unificação.

## 7. Proposta de arquitetura

```
src/
  styles/        tokens.css · base.css · components/*.css   (em @layer: reset, tokens, base, components, features)
  ui/            Sheet · Toast · Icon · Button · Chip · TabBar · Segmented · Share · focus.ts
  three/         renderer.ts (um só, com dispose) · environment.ts · modelLoader.ts · Viewer3D (girar, inércia, 3D/2D)
  data/          api.ts · types.ts (Item = Game | Card | DeckBox) · demo.ts · covers.ts
  features/
    library/     lista, índice A–Z, busca, desejos
    item/        folha do item, visor de cartas
    showcase/    bancada pública
    admin/       painel
  app/           router.ts · main.ts · strings.pt-BR.ts
```

Regras para o time (de uma página, para pôr no `CONTRIBUTING.md`):
- **Nenhuma cor, tamanho de fonte, raio ou duração fora dos tokens.** Hexadecimal só em `tokens.css`.
- **Uma só folha, um só aviso, um só ícone:** componentes de `ui/`. Nada de reimplementar.
- **Alvos de toque ≥ `--hit` (40 px; 44 px em toque).** Todo componente novo entra no teste de tamanho.
- **Movimento:** durações e curvas em tokens; `prefers-reduced-motion` tratado numa regra global, não em cada tela.
- **3D:** um renderer por tela, sempre `dispose()`, sempre com alternativa 2D, modelos até 50 KB cada, JS por rota até 30 KB gzip fora do three.
- **A11y:** cada diálogo é `<dialog>` ou tem foco preso e devolvido; todo fluxo novo tem teste e2e e passa no axe.
- **Dados:** a interface nunca fala com a API direto; passa por `data/`, e tudo que chega é validado. O modo demonstração usa a mesma interface de dados.
- **Identificadores em inglês; textos em pt-BR vindos do arquivo de textos.**

## 8. Plano em etapas (do menos arriscado ao mais)

| # | Etapa | Tamanho | Entrega |
|---|---|---|---|
| 0 | Decisões do item 6 | – | Princípios fechados |
| 1 | `tokens.css` único, mesclando os dois conjuntos; `@layer`; remover `!important` | P | Mesmo visual, uma fonte de verdade |
| 2 | Extrair `ui/`: `Sheet` (de `sheet.ts`, ganha o visual novo), `Toast`, `Icon`, `Button`, `TabBar`, `Segmented`; apagar duplicatas de `jogos.ts` | M | Um componente por coisa |
| 3 | `three/`: renderer único + `Viewer3D`; `gl.ts`, `stage.ts` e `palco3d.ts` passam a usá-lo | M | Menos GPU, 3D uniforme |
| 4 | Roteador único com histórico das folhas | P | Voltar do aparelho igual em todas as telas |
| 5 | Portar a Bancada para a linguagem nova: lista, folha do item (abas Caixa/Arte/Planificada, valor, gráfico), `Abrir` | G | O produto real na UI nova |
| 6 | Portar o painel `/admin` para os mesmos componentes | M | Uma UI só |
| 7 | Modelo de dados unificado (`Item`) e extensão da API Java para jogos | G | `/jogos` com dados reais |
| 8 | Apagar `style.css` antigo, rotas e CSS mortos; ampliar o e2e visual | P | Uma base de código só |

P = poucas horas, M = um dia, G = vários dias. As etapas 1 a 4 não mudam nada visível para quem usa; são elas que tornam as outras seguras.

## 9. Riscos

- **A API.** O modelo de jogos não existe no backend. A etapa 7 mexe em `minha-bancada-api` (banco, endpoints, preços); é a parte mais cara e deve entrar só depois da UI fechada, com dados de exemplo no meio.
- **Direitos de imagem.** Capas reais de jogos e cartas pertencem a terceiros. Capas por código servem para demonstração; para um acervo real é preciso decidir de onde vêm as imagens (fotos suas, APIs com licença).
- **Regressão de acessibilidade.** A UI nova é mais "de vidro e gesto". Deve passar pelos mesmos testes axe e de tamanho de toque antes de substituir a antiga.
- **Escopo.** Cada item novo (nova rota, modelo 3D, componente) deve entrar pelo kit; sem isso o projeto volta a ter vários dialetos.
