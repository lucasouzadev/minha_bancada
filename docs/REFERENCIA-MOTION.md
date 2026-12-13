# Referência de UI/motion (v1) — biblioteca de jogos/cartas

Fonte: três gravações de tela de iPhone (somente leitura). **Nada foi implementado; este documento só descreve.**
Convenções: "css px" = pixel do vídeo ÷ 3 (os vídeos de 1170×2414 correspondem a uma tela de **390×805 css**; o de 682×1404 é ≈ 2× de 341×702). Onde escrevo "≈" o valor foi lido em quadros (erro típico ±2–4 px, ±1 quadro). "Estimado" = deduzido do formato do movimento, não medido por instrumento. Tempos = nº de quadros ÷ fps real do vídeo.

> Cores/valores de vidro foram amostrados de vídeo comprimido (H.264/HEVC): use como ordem de grandeza, não como constante exata.

---

## 1. Inventário dos vídeos

| # | Arquivo | Conteúdo real | Resolução | fps | Duração |
|---|---|---|---|---|---|
| A | `9e10a830-…12-53-07_1.mov` | **Biblioteca de jogos** (lista com um item em destaque, índice A–Z, abas) + **folha/ficha do jogo** (Zelda: The Wind Waker, GameCube) com caixa 3D, rolagem, mídia "About the game". (O texto do pedido dizia "cartas de Magic" aqui: **não é**; Magic está no vídeo B.) | 1170×2414 (3×) | VFR ≈ 60 (917 quadros de 16,7 ms, 441 de 33 ms) | 30,07 s |
| B | `3da88cd9-…12-53-07_1.mov` | **Visor de cartas de Magic** (Bloom Tender → Boggart Mischief → Bogslither's Embrace → Bloom Tender): carta grande, texto, chips "Information", **doca de vidro com faixa de miniaturas**, prévia flutuante, seleção. | 1170×2414 (3×) | 30 (420 quadros de 33 ms) | 14,46 s |
| C | `56c3ec43-…12-33-26_1.mov` | **Ficha Final Fantasy XI – Wings of the Goddess (PS2)** com a caixa 3D girando, alternador 3D/2D, chips, Metascore/User score, descrição com "see more", coração flutuante. Cabeçalho "PlayStation Archive". | 682×1404 (2×) | ≈ 59 (862 quadros de 16,7 ms) | 14,78 s |

Observações: nos três vídeos a barra de status do iOS fica **acima** do app (corte no topo, ~0–50 px do vídeo A/B); não escondeu nada relevante, mas em A e B o canto superior mostra o relógio/ícones sobre o fundo do app. Não aparece barra de URL do Safari (são apps/PWA em tela cheia). Não há indicador de toque (sem "bolinha" do dedo), então **a posição do dedo é inferida** pelo movimento.

### 1.1 Linha do tempo resumida

**A (30 s)** — timestamps em s
- 0,0–3,3 ficha do Zelda no topo; a caixa 3D gira (giro com inércia, ~2 voltas, desacelera até ≈1,3 s e segue em giros menores).
- 3,3–5,6 rolagem para baixo: botões, "Owned by/For the", descrição (3 linhas), Region/Condition/Year, mídia "About the game" (screenshot) + cartão com mini-capa, título, descrição e "see more". Cabeçalho compacto de vidro fica fixo.
- 5,6–6,5 rolagem de volta ao topo (a caixa volta à vista, já em outro ângulo).
- **6,45–7,75 FECHAR**: folha desce, a caixa vira de frente e vai para o slot da lista; biblioteca aparece.
- 7,6–8,6 abas aparecem (barra de vidro) e a lista em repouso mostra Zelda (centro), Tech Romancer (acima).
- 8,6–9,6 **arrasto no índice A–Z**: a lista salta (Dreamcast → Smash Bros → Yoshi's Island → Mario 64 → Super Mario Bros. 3); miniatura em foto aparece no canto superior direito.
- 9,6–13,3 Mario Bros. 3 em destaque, parado; índice visível.
- 13,4 salto/corte para Zelda centrado (sem índice, botões do cabeçalho visíveis).
- 16,0–16,7 toque no Zelda; **16,67–17,0 ABRIR**: caixa cresce/sobe, folha sobe de baixo.
- 17,0–24,0 ficha: giros da caixa, rolagem até a mídia (≈22,7–24,0) e volta (24,0–26,2).
- 26,45–27,8 fecha de novo (mesma coreografia); 28,2–30 novo salto pelo índice até Mario 3.

**B (14,5 s)**
- 0,00–0,20 repouso (Bloom Tender); 0,13–0,23 dedo entra na faixa, a faixa passa a rolar sob a "lente".
- 0,23–0,40 prévia nasce (pequena, translúcida) e cresce até ≈155–163 px de largura.
- 0,40–0,93 dedo arrasta; a prévia troca de carta passando por um **retângulo de vidro fosco** (cross-fade), nova carta a 0,47–0,60 s.
- 0,93 solta → 0,93–1,13 prévia sobe até a posição da carta principal; 1,03 texto antigo some; 1,10–1,23 texto novo aparece.
- 1,2–9,9 repouso e 2 outras trocas parecidas (3,5–9,5 s: várias prévias, ver tabela 4); 10,0–10,3 2ª seleção (Bogslither's Embrace); 12,1–12,4 3ª seleção (volta ao Bloom Tender); 13,7–14,4 nova prévia começando (vídeo termina durante o arrasto).

**C (14,8 s)**: tela estática (cabeçalho, título, chips, notas, texto) enquanto a caixa PS2 gira sozinha/por gesto: frente 0 s → 3/4 → de lado ≈5,5 s → verso 6–12,5 s (balançando) → de lado ≈13 s → frente 14 s. O alternador 3D/2D **não é acionado** neste vídeo (permanece em 3D).

---

## 2. Item prioritário 1 — Botões de vidro

(Imagens: `ref/botao-vidro-doca.jpg`, `ref/ficha-topo-glass.jpg`, `ref/carta-repouso.jpg`.)

Linguagem: **iOS "Liquid Glass" escuro** — botões e barras translúcidos, com leve desfoque do que passa por trás, realce interno na borda superior, sem sombra externa dura.

### 2.1 Medidas (vídeo B, 3×; css px entre parênteses)

| Elemento | Posição/tamanho medido | Observação |
|---|---|---|
| Botão voltar (círculo) | x 19–59, y 22–63 → **Ø 40** | chevron "‹" branco ≈ 2,2 px de traço, cantos arredondados; fica a 19–20 px da borda |
| Botão esquerdo da doca (≡) | Ø 45 css (135 px), centro y ≈ 760, x 19–64 | 3 linhas brancas, traço ≈ 2 css, ≈ 15 css de largura |
| Botão direito da doca (+) | Ø 44 css (133 px), x 326–370 | cruz branca ≈ 2 css |
| Pílula da faixa (trilho) | x 81–309 (228 css), altura ≈ 43,5 css, raio = metade (pílula) | vão de ≈ 17 css até cada botão |
| Miniatura selecionada ("lente") | 63×50 css, raio ≈ 10, borda clara ≈ 1,3 css | centrada na tela (x≈195) |
| Miniaturas vizinhas | 41×31 css (recorte paisagem da arte), vão ≈ 4 css | desbotam/borram perto das pontas do trilho |
| Chips "Information" | altura ≈ 42 css, raio pílula; a ativa (ECL, laranja) tem gradiente laranja com realce | rótulo embaixo (13 css, cinza) |
| Em % da largura (390) | botão 40–45 = **10,3–11,5 %**; trilho 58 %; lente 16 %; margens laterais 20 css = **5,1 %** | |

Vídeo A (abas): pílula x 20–301 (≈ 281 css), **altura ≈ 58 css**; aba ativa = sub-pílula 98×53 css; botão de busca separado **Ø 60 css**, x 310–370; margem inferior ≈ 17 css (+ safe area). Botões do cabeçalho (+, filtro, …): **Ø ≈ 43 css**, em x 14–57 / 278–321 / 332–375, y ≈ 20–63.
Vídeo A (folha): botões chevron/… no cabeçalho **Ø ≈ 42 css**; botões de ação **altura ≈ 45 css**, largura ≈ 108 / 108 / 108 css, vão ≈ 12 css (ocupam 20→370 css).
Vídeo C: coração **Ø ≈ 56 css**; botões de cabeçalho (voltar, …) **Ø ≈ 36–38 css**.

### 2.2 Composição (amostras de pixel, RGB)

| Onde | Fundo atrás | Botão | Leitura |
|---|---|---|---|
| B – botão ≡ / + sobre fundo escuro quente | ≈ (45,43,42) | ≈ (89,91,85) / (74,65,71) | clareia ≈ +30…45 por canal ⇒ **branco ~10–16 % de opacidade** sobre o fundo + desfoque |
| B – chip "#400" | ≈ (54,48,42) | ≈ (76,69,63) | branco ≈ 10 % |
| B – botão voltar | – | ≈ (59,57,56) | idem |
| A – chevron/… no cabeçalho da folha | (13,16,22) | ≈ (24,29,37) | ≈ **branco 6–8 %** (mais escuro, mais azulado) |
| A – botões Add/Edit | (13,16,22) | **(36,36,36)** opaco | não é vidro: cinza #242424 |
| A – botão Share | – | **(217,217,218)** ≈ #D9D9DA | primário claro, texto escuro |
| C – alternador: thumb ativa | – | (205,206,208) | cinza-claro; trilho (36,37,41) |

Propriedades estimadas (como reproduzir): `background: rgba(255,255,255,.10–.16)` (em vitrines com conteúdo atrás) ou `rgba(255,255,255,.07)` sobre azul-marinho; `backdrop-filter: blur(≈20px) saturate(≈1.4)`; **borda/realce de 1 px**: o topo do botão tem aresta clara (amostra (94,94,90) vs. centro (89,91,85) e vs. fundo (45,43,42)), isto é, `box-shadow: inset 0 1px 0 rgba(255,255,255,.18)` + uma borda 0,5–1 px `rgba(255,255,255,.08)`; sombra externa praticamente ausente (os botões "flutuam" sem sombra; a doca tem escurecimento sutil embaixo — ver §3). Ícones **brancos**, traço ≈ 2 css px (≈ 5 % do diâmetro do botão), terminações arredondadas.
O que está **atrás** do vidro aparece borrado (ex.: texto "Identity" e chips verdes de uma seção abaixo ficam visíveis, borrados, atrás da doca em `ref/botao-vidro-doca.jpg`): o vidro é **real backdrop blur**, não só cor chapada. Na ficha (vídeo A) o cabeçalho compacto mostra "Share / Add / Edit" borrados atrás dele ao rolar (ref `ref/ficha-midia-sobre.jpg`, topo).

### 2.3 Estados
- **Pressionado/ativo**: nos vídeos não há quadro de botão sendo apertado de forma clara; **não dá para medir** escala/escurecimento de press. (Único estado visível: a aba ativa "Library" tem sub-pílula mais clara e ícone/rótulo lilás ≈ #8E7CF5.)
- Aba inativa: ícone e rótulo brancos (≈ 85–100 %), sem sub-pílula. Rótulo 10–11 css, peso 600.
- Alternador 3D/2D (C): thumb ativa = pílula clara com ícone escuro; inativa = ícone cinza em trilho escuro; ver §7.

---

## 3. Item prioritário 2 — Navegação de cartas embaixo + prévia (vídeo B)

Imagens: `ref/carta-repouso.jpg` (repouso), `ref/carta-previa-sequencia.jpg` (quadros 6–21, 200–700 ms), `ref/carta-selecao-subida.jpg` (quadros 26–39).

### 3.1 Doca e faixa
1. Doca = **3 peças em linha**: botão ≡ (esquerda, Ø45), **trilho de miniaturas** (pílula 228×43,5 css) e botão + (direita, Ø44). Altura total da linha ≈ 50 css (lente), centro vertical em y ≈ 760 css (≈ 94 % da altura). **Não há uma "doca" única envolvendo os três**: cada peça é de vidro próprio. O que parece uma doca é o fundo borrado (a lista de conteúdo rola por trás e tem uma faixa escurecida/gradiente na base: ≈ 30 css acima do bordo inferior o conteúdo some em fade).
2. Miniaturas: **recortes paisagem da ARTE da carta** (não a carta inteira): 41×31 css, raio ≈ 6 css. São ≈ **5 visíveis** (1 central grande + 2 de cada lado, as externas parcialmente cortadas/desbotadas pelo trilho). Vão ≈ 4 css.
3. **A seleção é uma "lente" fixa no centro** (x≈195 css, centro da tela): a faixa **rola por baixo** dela. Ela cresce a miniatura sob si para **63×50 css (≈ 1,5×)**, com borda clara de ≈ 1,3 css e raio ≈ 10; o recorte dentro da lente mostra mais da carta (menos "achatado" que os vizinhos).
4. Vizinhas: **não crescem** gradualmente (diferente de dock macOS); só a lente é grande. Nos quadros em movimento as vizinhas mostram **borrão horizontal leve** (motion blur do vídeo) e as das pontas somem sob a máscara do trilho.

### 3.2 O que acontece enquanto o dedo toca/arrasta (linha do tempo B, 30 fps)
| Quadro | t (ms) | Evento |
|---|---|---|
| 1–5 | 0–133 | repouso; lente na carta atual (Bloom Tender) |
| 6 | 166 | faixa já em movimento (miniaturas deslocadas ≈ 20 css) — o dedo começou a arrastar entre 100 e 166 ms |
| 7 | 200 | **nasce** um retângulo translúcido minúsculo ≈ 55×75 css, x≈190–250, y≈ 555–630 (sobre os chips), acima da lente |
| 8 | 233 | ≈ 85×120 css, já com a imagem (carta verde), **inclinado ≈ −3°** |
| 9 | 266 | ≈ 112×160 css, inclinado ≈ +2° |
| 10 | 300 | ≈ 155×215 css (quase final), cor amarela (Boggart Cursecrafter) |
| 11–14 | 333–433 | prévia vira **retângulo de vidro fosco** (cartão em branco, fill ≈ branco 10–14 % + desfoque; mostra o texto de trás borrado) = estado "carregando/trocando"; opacidade do conteúdo ≈ 0 |
| 14–19 | 433–600 | **cross-fade** para a nova imagem (Boggart Mischief): fantasma a 433–533 ms, 100 % a 600 ms |
| 19–28 | 600–900 | prévia **estável**, ≈ 163×227 css, x 106–269 (**centro x ≈ 187**), y 498–725 (base ≈ 20 css acima do topo da doca), reta (0°) |
| 29 | 933 | dedo solta (a faixa já parou há ≈ 400 ms) |

Resumo da prévia:
- **Tamanho** ≈ 160×225 css (≈ 41 % da largura; proporção de carta 0,716). Final da carta principal é 260×364 (≈ 1,6×).
- **Posição**: centrada na lente (x≈187–195, **não segue o x do dedo**: o dedo move a faixa, a prévia fica no centro), base ≈ 725 css, ou seja, **flutua logo acima da doca, sobre o conteúdo** (cobre os chips "Information"); z acima do conteúdo e abaixo da doca.
- **De onde nasce**: da lente (pequena, y ≈ 700 → sobe e cresce), animação de **entrada ≈ 100–130 ms** (3–4 quadros): escala ≈ 0,3→1, opacidade ≈ 0,3→1, ease-out (sem overshoot visível).
- **Sombra**: sombra escura suave embaixo, raio ≈ 20–30 css, opacidade ≈ .5 (visível como halo escuro ao redor da carta, ver quadro 19–28).
- **Rotação**: leve, ≈ ±3°, aparece só na entrada e na troca (sugere rotateZ ∝ velocidade horizontal); em repouso 0°.
- **Atraso**: ≈ 70 ms entre a faixa começar a mexer e a prévia aparecer.
- Raio da carta na prévia ≈ 10 css; moldura preta de carta (real, da imagem).
- **Some**: ao soltar, a prévia **não encolhe**; ela **sobe** (item 3). Se o dedo soltasse sem trocar de carta, **não há quadro** que mostre isso → não determinado.

---

## 4. Item prioritário 3 — Seleção da carta (soltar)

Dados do quadro 29–40 (B), medidos nas imagens `ref/carta-selecao-subida.jpg`:

| Quadro | t (ms) | topo (css) | altura | largura | x (esq–dir) | Notas |
|---|---|---|---|---|---|---|
| 29 | 933 | ≈ 490 | ≈ 237 | ≈ 163 | 108–271 | último quadro parado |
| 30 | 966 | ≈ 468 | ≈ 242 | ≈ 172 | 106–278 | começou a subir (−22 px) |
| 31 | 1000 | ≈ 345 | ≈ 276 | ≈ 204 | 91–295 | −123 px |
| 32 | 1033 | ≈ 230 | ≈ 318 | ≈ 226 | 82–308 | −115 px |
| 33 | 1066 | ≈ 160 | ≈ 340 | ≈ 242 | 73–315 | −70 px; carta antiga (Bloom Tender) quase coberta |
| 34 | 1100 | ≈ 120 | ≈ 353 | ≈ 253 | 67–320 | −40 px |
| 35 | 1133 | ≈ 88 | ≈ 369 | ≈ 255 | 65–320 | quase no alvo |
| 36–38 | 1166–1233 | 86→83 | ≈ 364 | ≈ 260 | 65–325 | assenta (≤ 3 px de acomodação; sem overshoot perceptível) |
Alvo = retângulo da carta principal: **x 65–325, y 83–447 (260×364 css; ≈ 67 % da largura)**, centro x = 195.

1. **Sem outro fluxo**: não há tela de carregamento, nem recriação da tela, nem corte; o cabeçalho (botão voltar), a doca e a faixa **ficam imóveis**. A prévia **é** a carta nova: sobe e cresce até coincidir com a carta principal.
2. **Trajetória**: reta vertical, com escala ≈ 0,63 → 1,0 acoplada à subida (largura cresce junto com a posição ⇒ o centro sobe e o tamanho cresce em proporção; o vão "x" é simétrico ao redor de 190–195).
3. **Duração**: ≈ **200–230 ms** (quadros 30→36); perfil de deslocamento por quadro: 22, 123, 115, 70, 40, 32, ~3 ⇒ **ease-out forte** com saída rápida. Estimativa: `cubic-bezier(.2,.8,.2,1)` ≈ 240 ms, ou mola com amortecimento crítico (sem overshoot) de rigidez alta. Há um "primeiro quadro lento" (22 px) que é só o atraso até soltar.
4. **Carta anterior**: **permanece parada, sem fade e sem escala**, sendo coberta pela nova. Quando a nova a cobre (quadro 34–35) o troca de imagem é imperceptível (pode ter sido trocada por baixo).
5. **Texto abaixo**: o texto antigo **desaparece em 1 quadro** (entre 933 e 966 ms: no quadro 30 já não há "Mana Value/2.0"); no quadro 33 (1066 ms) a região está **vazia**; o **texto novo aparece por fade-in** de 1100 ms (opacidade ≈ 0,15) → 1133 (≈ 0,45) → 1166 (≈ 0,75) → 1233 ms (1,0), **≈ 130–170 ms**, sem deslocamento perceptível (nem translate). Título/tipo/linhas "Information"/chips já ficam nas mesmas posições.
6. **Fundo**: a cor de fundo (gradiente tingido pela arte) **troca em ≈ 300–500 ms** acompanhando a carta: Bloom Tender = oliva/verde escuro (≈ (54,48,42) lados, topo verde-azulado), Boggart = roxo escuro, Bogslither = cinza-esverdeado escuro. O brilho colorido na base (verde "glow" visível na borda inferior em 0–0,9 s) vira roxo/rosa depois (quadros 33–40).
7. **Duas outras seleções no vídeo** (mesma coreografia): 10,03–10,33 s (→ Bogslither's Embrace; texto antigo some em 1 quadro, novo aparece em ≈ 200 ms) e 12,1–12,4 s (→ Bloom Tender, carta holo de tela cheia).
8. O que **não** foi possível determinar: a carta 3D (se há rotação/holo animado na principal) — nesta tela a carta parece **imagem plana** com brilho holográfico estático, sem giro.

---

## 5. Item prioritário 4 — Transição folha ⇄ tela normal com o modelo 3D intacto (vídeo A)

Imagens: `ref/transicao-lista-ficha-abrir.jpg`, `ref/transicao-ficha-lista-fechar.jpg`, `ref/ficha-topo-glass.jpg`.

### 5.1 Arquitetura inferida (a mais plausível pelos quadros)
- **Uma só caixa 3D persistente** (o mesmo objeto, mesma iluminação, mesma pose) que **voa** entre dois "slots": slot da lista (≈ 133×193 css, centrado) e slot da ficha (≈ 196×274 css, topo). Ela fica **acima** (z-index) tanto da lista quanto da folha: nos quadros 1003–1009 a caixa cobre o texto "Th…" do cabeçalho da folha e o botão chevron (ver ficha-topo e abrir).
- A **folha** é uma camada separada (superfície escura #0D1016, raio superior ≈ 30 css, alça central) que desliza de baixo; **a lista fica atrás**, sem escurecer de forma nítida e sem encolher visivelmente (o topo da lista com "Library (805)" ainda aparece por trás da folha e acima dela, ~19 css).

### 5.2 Abrir (A, 16,65–17,15 s; quadro = 60 fps)
| t (s) | Evento |
|---|---|
| 16,65 | lista em repouso; caixa 2D (≈ 133 css de largura) no centro y≈ 330 css |
| 16,70 | caixa **já cresce (≈ 171 css) e sobe**; texto da lista (título/meta) some; cabeçalho da folha aparece em y ≈ 507 |
| 16,75 | caixa ≈ 190 css; cabeçalho da folha em y ≈ 364; título grande da folha em y ≈ 650 |
| 16,80 | folha y ≈ 181 (−183 px em 50 ms: velocidade máx.) |
| 16,85–16,90 | y 133 → 83; cabeçalho da lista ("+ Library (805) ≡ …") some por baixo |
| 16,95–17,05 | y 68 → 53 (assenta); caixa assentada no slot da ficha (196×274, topo ≈ 153) |
| ≈ 17,10 | **tudo parado** |
Duração total ≈ **400–450 ms**; deslocamento da folha ≈ 510 css; perfil: arranque quase instantâneo, **desaceleração longa** ⇒ `cubic-bezier(.2,.9,.2,1)` ≈ 420 ms (ou mola crit. amortecida). **Sem overshoot** visível. Caixa e folha **não têm o mesmo curso**: a caixa termina antes (≈ 330 ms).
Detalhes: o título grande (3 linhas, 800) e os botões entram **com a folha** (deslocados juntos, sem escalonamento — o stagger de ≈ 1 quadro é imperceptível). O rodapé (abas) **desaparece** antes da folha chegar (nos quadros 1003+ a barra de abas já não aparece).

### 5.3 Fechar (A, 6,45–7,75 s e 26,45–27,8 s)
| t (s) | Evento |
|---|---|
| 6,45–6,60 | folha começa a descer (cabeçalho sai de y≈ 50 → 105 css, **lento no início** — parece seguir um gesto/arrasto); a **caixa fica no lugar** (3D na mesma posição, já girando/estabilizando) |
| 6,65 | lista visível por trás ("Library (805)", Tech Romancer apagado) |
| 6,70–7,10 | folha acelera para baixo; a caixa **gira até ficar de frente** (≈ 0,45 s) e **encolhe** (196→133 css) mantendo a posição do topo |
| 7,10–7,45 | caixa **desce** para o slot central da lista; o título "grande" da folha já saiu |
| 7,45–7,55 | título de 1 linha ("The Legend of Zelda: The Wind Waker") e meta aparecem sob a caixa; cabeçalho da folha ainda resta no pé da tela |
| 7,55–7,75 | **abas sobem/aparecem** (fade+slide) ≈ 150–200 ms; tudo assenta |
Total ≈ **1,3 s** (mais longo que abrir). Há indícios de ser **fechamento arrastado** (movimento inicial lento e contínuo, sem "estalo"), porém **sem indicador de toque não se pode confirmar** o arrasto da alça; a folha é arrastável (a alça está presente).

### 5.4 O que NÃO se move / muda
- **A lista de trás não encolhe, não desfoca e quase não escurece** (diferente do `.jg-tela.atras` atual com `scale(.93)`, `brightness(.55)`). Pelas amostras, o fundo da lista vira o mesmo #0D1016 do fundo da folha; a única mudança de trás é que ela é coberta.
- A folha é **opaca**; não há backdrop translúcido.
- **Iluminação/pose** do modelo: a pose é **a mesma** antes e depois da abertura (mesma face, sem reinicialização de textura/flash). O único ajuste é a pose final (de frente ao fechar).

### 5.5 Rolagem dentro da folha (A, 3,3–5,6 s e 22,7–26,2 s)
- A **caixa rola junto com o conteúdo (1:1)**, sai por baixo do cabeçalho de vidro (clipada) — **não** é sticky e **não** encolhe. (Ref.: A/s1 quadros 205–280.)
- O **título grande NÃO vira cabeçalho**: o cabeçalho compacto já mostra "The Legend of Zelda: The Wind…" (bold 13 css) + "“ゼルダの伝説 風のタクト” · 2002" (cinza, 11 css) **desde o primeiro quadro**; nada anima em um ponto de rolagem. Ao rolar, o fundo de vidro do cabeçalho fica visível porque o conteúdo passa borrado por trás.
- Rolagem tem **inércia nativa de iOS** (barra de rolagem cinza fina à direita, ≈ 3 css); rolou ≈ 1100 css em ≈ 2,3 s.
- O vídeo "Sobre o jogo" **não anima** nos quadros disponíveis (imagem estática; sem parallax, sem play) — ver §8.

---

## 6. Item prioritário 5 — Transições "invisíveis"

| Transição | Contínuo | Cross-fade | Desliza/voa | Evidência |
|---|---|---|---|---|
| Lista → ficha | **a caixa 3D** (mesmo objeto) | texto da lista (some em ≈ 50–100 ms) | **folha** de baixo (≈ 420 ms); caixa voa e cresce | §5.2 |
| Ficha → lista | a caixa | título grande → título de 1 linha | folha desce; caixa gira/encolhe/desce | §5.3 |
| Carta A → carta B (B) | cabeçalho, doca, posição da carta | **texto** (corte + fade-in 150 ms); **fundo colorido** (300–500 ms) | **a prévia sobe e vira a carta** | §3–4 |
| Troca de miniatura na prévia (B) | posição da prévia | imagem → vidro → imagem (≈ 150–200 ms) | – | §3.2 |
| Índice A–Z (A) | lista, abas | – | a lista **salta** de item em item (ver §9.1) | A/s2 |
| 3D ↔ 2D (C) | – (não há no vídeo) | – | – | **não observado** |
| Abas / busca / teclado | – | – | – | **não observado** (nenhuma troca de aba nem busca nos vídeos) |

---

## 7. Item prioritário 6 — Informações da ficha

### 7.1 Vídeo A — ficha de jogo (ordem de cima para baixo; larguras em css de 390)
1. **Cabeçalho fixo** (sempre visível): chevron ⌄ (Ø42, vidro) | título centrado "The Legend of Zelda: The Wind…" (Inter ≈ 700, ≈ 13 css, branco, 1 linha, elipse) + subtítulo "“ゼルダの伝説 風のタクト” · 2002" (≈ 11 css, cinza ≈ #8E9199) | "…" (Ø42, vidro). Alça (grabber) 35×5 css no topo, y ≈ 6 css; a folha começa em y ≈ 19 css (cantos ≈ 30 css).
2. **Caixa 3D** (196×274 css em repouso, topo y ≈ 153?) — toque/arraste gira. Sem sombra de contato visível.
3. **Título** em 3 linhas: "The Legend of / Zelda: The Wind / Waker", sans pesada (parece Inter/Mona-Sans ExtraBold/Black), **≈ 38–40 css (≈ 10 % da largura)**, entrelinha **≈ 51 css (1,3)**, branco, tracking ≈ 0, alinhado à esquerda com margem 20 css (5,1 %).
4. **Subtítulo JP**: `"ゼルダの伝説 風のタクト"` ≈ 19–20 css, bold, **#92949A** (cinza médio), aspas retas.
5. **Ações** (3 botões pílula, altura 45, vão 12): **Share** (claro #D9D9DA, ícone ⬆ + texto escuro 700 ≈ 15 css) · **+ Add** · **✎ Edit** (fundo #242424, texto branco).
6. **Owned by / For the**: rótulos cinza (#585B61…#8B8D94, ≈ 16 css, 500) e valores: avatar redondo 18 css + "You" (branco 600, 16 css) / "GameCube" (branco 600).
7. **Descrição**: 3 linhas truncadas com "…", cinza (#5F6268 → texto "The Legend of Zelda: The Wind Waker is the first Zelda game for the Nintendo GameCube and also the first in the series to employ cel…"), ≈ 17 css, entrelinha ≈ 24; filete 1 px #212429 abaixo.
8. **Region / Condition / Year** (3 colunas, rótulos cinza ≈ 14 css, valores branco 600 ≈ 16 css): "NTSC-J", "Complete-in-box" + **indicador de 4 barras** (3 acesas azul-ciano #2D7FB5-ish, 1 apagada) ao lado do rótulo, "2002". Colunas começam em x 20, 130, 312.
9. **Cartão de mídia "About the game"**: largura ≈ 371 css (sangra além da margem de 20: x 9–380), raio ≈ 14, fundo **#16191F**; topo = **screenshot 16:9 do jogo** (≈ 371×188 css) com rótulo branco bold "About the game" no canto sup. esq. (sobre a imagem, com leve sombra). Abaixo: **mini-capa** 53×82 css (raio 6) + título bold 2 linhas ("The Legend of Zelda: The Wind Waker", ≈ 19 css, 800) + JP cinza bold + "GCN · 2002" (mono, cinza) + descrição 3 linhas cinza com "**see more**" inline branco bold.
10. (Fim da rolagem: o cartão termina ≈ 40 css acima da base; não há itens relacionados/avaliações/Wishlist nos quadros — **a ficha acaba no cartão**).
Interativos: chevron (fecha), "…", alça (arrasto), 3 ações, caixa (gira), "see more" (expande), screenshot (provável galeria — **não demonstrado**).
**Mídia**: no vídeo disponível é **imagem estática** (não há movimento em ≥ 2,3 s de exposição: nem autoplay perceptível nem parallax); cabeçalho "About the game" é só um rótulo sobre a imagem. Não é possível saber se vira vídeo ao toque.

### 7.2 Vídeo C — ficha de jogo (tela estreita 341×702 equivalentes; valores em % da largura)
1. Cabeçalho: voltar (Ø ≈ 38 css, vidro) | logo PlayStation + "Archive" centrado (texto mono/leve cinza) | "…" (vidro).
2. **Caixa PS2 3D** (≈ 143 css de largura (medido sobre o quadro 2) numa tela de 341 ⇒ ≈ 42 % da largura; altura ≈ 195–200 estimada pela proporção do estojo), girando; sombras sutis; fundo preto com **brilho roxo/magenta** muito suave atrás (radial, ≈ #2A0F2E a 25 %) e **grade de pontos** discreta.
3. **Alternador 3D/2D**: pílula ≈ 70×30 css; thumb ativa clara (≈ #CDCED0) com ícone de cubo (preto) à esquerda, ícone de capa/retângulo cinza à direita em trilho escuro (#242529) com contorno claro 1 px.
4. **Título** "Final Fantasy XI" ≈ 27 css (≈ 8 % da largura), peso 600, branco; subtítulo "Wings of the Goddess" ≈ 15 css, peso 500, cinza claro.
5. **Chips** (altura ≈ 30 css, pílulas): [mini-console PS2] "PS2" · "2006" · "MMORPG" (mono, cinza, fundo ≈ #111) · **selo "Play Online"** (azul, gráfico da marca; é logotipo, não chip comum).
6. **Notas**: selo circular Metacritic (amarelo) em cápsula escura; "**84**" "**7.6**" ≈ 44 css (≈ 13 % da largura) peso 500 branco; legendas "metascore" / "user score" ≈ 10 css **mono** cinza.
7. **Descrição** em monoespaçada ≈ 13 css, cinza (#4A4A4A), 4 linhas com **fade para baixo** (última linha mais apagada) terminando em "...**see more**" (branco bold).
8. **Coração flutuante** (Ø 56 css) no canto inferior direito sobre o texto, vidro com brilho especular (o texto atrás aparece distorcido/borrado dentro do círculo = refração/desfoque forte), ícone ♡ branco de traço ≈ 2 css.

### 7.3 Vídeo B — ficha de carta (ordem)
Botão voltar → **carta** (260×364, x 65–325, y 83–447, raio ≈ 12) → filetes → linha 1 **"Bloom Tender"** (≈ 16 css, 600) + à direita símbolos de mana (círculos ≈ 15 css) → **tipo** "Creature — Elf Druid" (≈ 16 css, 600) → **texto de regras** (≈ 16 css, 400, sublinhados em palavras-chave, itálico cinza para texto de lembrete) → **"Information"** (≈ 16 css, 600) → carrossel horizontal de chips (altura 42): **[ECL] Mythic** (laranja), **#400 Collector Number** (mono), **Color Identity** (ícone de árvore verde), **2.0 Mana Value**, **T… Type** (cortado) → mais seções (chips verdes "Legal/Standard") rolam por trás da doca → **doca de vidro** (§3). Padding lateral 18–20 css (5 %); separadores 1 px rgba(255,255,255,.08).

---

## 8. Biblioteca/lista, 3D, cores e tipografia

### 8.1 Lista (A)
- **Um item em destaque por vez**, centrado verticalmente em ≈ 46 % da altura (centro da caixa ≈ y 345 css); caixa em destaque **≈ 133×193 css (34 % da largura)**, ligeiramente em perspectiva (2D com giro leve/render do modelo 3D, sombra suave).
- Texto do item **à esquerda, sob a caixa**: título (≈ 18 css, **800**, branco, 1 linha, cortada com máscara no fim), JP (bold ≈ 16 css, cinza #6F727A), meta mono em caixa-alta "GCN · NTSC-J · CIB · 2002" (≈ 12–13 css, cinza #50535A, tracking ≈ .04em).
- **Vizinhos**: opacidade ≈ 0,25–0,35 (os de texto) e **a caixa do vizinho some/borra** muito mais (≈ 0,15); escala: o vizinho da imagem 12,5 s parece ≈ 0,9–1,0 do tamanho (a diferença principal é a opacidade e a distância); cada slot ≈ 0,6 da altura da tela (≈ 480 css entre centros).
- **Snap**: ao parar, o item centraliza (nos quadros 9,6–13,3 s o Mario está fixo no centro). Ao soltar o índice há **salto direto** (sem rolagem contínua perceptível).
- **Cabeçalho**: "**+**" (esq., Ø43) · "Library (805)" (centro, ≈ 17 css, 700) · filtro "≡" (Ø43) · "…" (Ø43). O topo da lista é coberto por um gradiente do fundo (a imagem do vizinho some atrás do título).
- **Índice A–Z**: coluna vertical no extremo direito (x ≈ 379 css), letras "A…Z #" ≈ 11 css, 700, branco ≈ 70 %, passo ≈ 13,7 css, y 207–560 css; **só aparece durante a interação** (A, 8,6–13,3 s) e some junto com o salto de volta; sem bolha de letra — em vez disso aparece uma **miniatura (foto do item) no canto superior direito**: ≈ 126×125 css, raio ≈ 14, borda 1,5 px lilás (≈ #6D55C9), cobrindo os botões do cabeçalho.
- **Abas**: pílula de vidro (3 abas: Library/Wishlist/Profile; ícones 22 css, rótulo 10 css 600) + **botão de busca separado** Ø 60 css; aba ativa = sub-pílula clara com ícone e rótulo **lilás** (#8E7CF5). Abas aparecem com fade+sobem ≈ 7,55–7,75 s após a folha sumir e **somem antes** da folha subir.
- **Teclado/busca**: não aparece.

### 8.2 3D
- **Giro com inércia**: A 0–3 s, ≈ 2 voltas em Y, velocidade inicial ≳ 540 °/s decaindo para ≈ 60–90 °/s (dados grosseiros: 0,2 s entre quadros mostrados ≈ 60–70° de giro nos primeiros 2 s); sem "salto". C: giro mais lento (≈ 25–50 °/s), com **inclinação (pitch) de ≈ 10–25°** variando (quadros 2,0–2,5 s mostram a caixa de topo).
- **Repouso**: na lista = de frente (levemente em perspectiva); na ficha = de frente com ≈ 5–12° de yaw; o "balanço" em repouso **não é claro** (quadros 0–1 s de A/C mostram giro ativo).
- **Iluminação**: luz difusa/ambiente + **brilho especular suave** nas arestas (borda branca da lombada); sem reflexos ocultos, sem sombra de contato visível; as faces escuras/ruidosas (compressão).
- **Brilho colorido atrás**: C tem **halo roxo-magenta** muito sutil; A tem apenas o azul-marinho uniforme (#0D1016); B tem **tom derivado da carta** (gradiente do topo: cor da arte desfocada; muda entre cartas).
- "Assentar" 2D: ao fechar a ficha (A) a caixa gira até a frente e permanece reta no slot. Modo 2D de C **não demonstrado**.

### 8.3 Paleta (amostras)
| Uso | Valor |
|---|---|
| Fundo ficha/lista (A) | **#0D1016** (13,16,22) |
| Cartão de mídia (A) | #16191F |
| Botão Share (A) | #D9D9DA |
| Botões Add/Edit (A) | #242424 |
| Texto secundário (A) | ≈ #92949A (JP), ≈ #5F6268 (descrição), ≈ #585B61 (rótulos) |
| Fundo C | ≈ #010002 (quase preto), halo ≈ #2A0F2E |
| Chip C | ≈ #121212; trilho do alternador #242529 |
| Fundo B | gradiente tingido pela arte; base ≈ (45,43,42)…(54,48,42); topo esverdeado ≈ (53,112,82) (Bloom) |
| Acento (aba ativa) | lilás ≈ #8E7CF5 |
| Chip laranja ECL (B) | gradiente laranja (≈ (244,181,127) claro a ≈ #E8602C) |
| Grade de pontos | pontos ≈ 1,5 px, espaçamento ≈ 22–24 css, branco ≈ 6–8 % (visível em C) |

Fontes: títulos = sans pesada (800+) geométrica/neo-grotesca; metadados = **monoespaçada** (JetBrains-like) em caixa-alta com tracking; japonês em bold. Proporções: título da ficha ≈ 10 % da largura (A), 8 % (C), 4 % (B); subtítulo ≈ 5 %; rótulos ≈ 3–4 %.

---

## 9. Peculiaridades e microdetalhes
1. **Corte/jump** em A aos 13,4 s (Mario → Zelda sem animação, índice e miniatura somem num quadro) e aos 28,2 s — pode ser edição do vídeo; não dá para saber se o app volta sozinho.
2. Em B quadro 29 (933 ms) a prévia fica **≈ 4 px mais baixa/maior** que nos 26–28 (relaxamento antes de subir): é o "toque soltando".
3. Em C quadro 2 aparecem **duas barras translúcidas verticais** logo abaixo do alternador (≈ 30×50 css cada) — resíduo do indicador de toque/animação de pressionar do alternador (some em 1–2 quadros). Não identificado com certeza.
4. Texto do item na lista **é mascarado no lado direito** (fade) em vez de reticências (A).
5. Em B, as miniaturas nas pontas do trilho têm **desfoque de movimento + máscara**.
6. Quadros duplicados/quedas (A 441 quadros de 33 ms) — não confundir com microatrasos do app.

---

## 10. Tabela "Linha do tempo quadro a quadro" (principais)

| Vídeo | t (ms) | Elemento | Mudança |
|---|---|---|---|
| B | 0–133 | tudo | repouso |
| B | 166 | faixa | começa a deslizar (≈ 20 css) |
| B | 200 | prévia | aparece (55×75 css, translúcida) |
| B | 233–300 | prévia | 85×120 → 112×160 → 155×215; tilt −3° → +2° → 0° |
| B | 333–433 | prévia | vidro fosco (conteúdo 0 %) |
| B | 466–600 | prévia | nova imagem 0 → 100 % |
| B | 600–900 | prévia | estável 163×227 |
| B | 933 | prévia | solta; inicia subida |
| B | 966 | texto | sumiu (opacidade 0) |
| B | 966–1133 | prévia | sobe 245 css e cresce 163→255 de largura (ease-out) |
| B | 1100–1233 | texto novo | opacidade 0,15 → 1,0 |
| B | 1100–1500 | fundo | troca tinta (verde → roxo) |
| A | 16 650 | caixa | lista, 133 css |
| A | 16 700 | caixa / folha | caixa 171 css; folha y=507 |
| A | 16 750 | caixa / folha | 190 css; y=364 |
| A | 16 800 | folha | y=181 |
| A | 16 850–16 900 | folha | y=133 → 83 |
| A | 16 950–17 050 | folha | y=68 → 53; assenta |
| A | 6 450–7 750 | fechar | ver §5.3 |
| A | 8 600–9 600 | lista | salto por letras; miniatura 126×125 no canto |
| C | 0–14 780 | caixa | gira; alternador parado em 3D |

---

## 11. Mapa para o código (sem implementar)

| Detalhe | Técnica sugerida |
|---|---|
| Botões de vidro | `backdrop-filter: blur(20px) saturate(1.4)` + `background: rgba(255,255,255,.08–.14)` + `box-shadow: inset 0 1px 0 rgba(255,255,255,.18), inset 0 0 0 .5px rgba(255,255,255,.08)`; ícones SVG traço 2 px, `stroke-linecap: round`. Para "refração" do coração: `backdrop-filter: blur(12px) brightness(1.2) contrast(1.1)` e um `radial-gradient` especular. |
| Faixa de miniaturas (lente central) | contêiner `overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: 50%` com miniaturas em *snap center*; a "lente" é um elemento `position:absolute` central com `border`, ou o item atual muda de largura via `--sel`; `mask-image: linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)` nas pontas. |
| Prévia flutuante | elemento único `position:absolute; left:50%` fora do fluxo, animado com Web Animations (`transform: translate(-50%, y) scale(s) rotate(r)`); crossfade de imagem via 2 `<img>` empilhadas + fundo de vidro; `rotate` proporcional à velocidade do dedo (clamp ±3°). |
| Seleção (subir e virar a carta) | **FLIP**: medir `getBoundingClientRect()` da prévia e da carta principal; animar a prévia com `translate+scale` para o retângulo alvo (≈ 220–240 ms, `cubic-bezier(.2,.8,.2,1)`), então `swap` da imagem principal por baixo; texto: `opacity:0` imediato → fade-in 150 ms em `opacity` (sem translate). Fundo: duas camadas de gradiente com cross-fade 300–400 ms. |
| Caixa 3D persistente entre lista e folha | **um único `<canvas>` WebGL fora das duas telas** (z-index acima das duas), movido por FLIP de um *slot* para outro (transform do próprio canvas ou `camera`/`viewport` via `renderer.setViewport`); o `Palco` não é recriado — só `mostrar(item)` quando muda o item. Folha como `<section>` com `translateY(100%)→0` (≈ 420 ms), `will-change: transform`, sem `scale` na lista de trás. |
| Rolagem na ficha | folha com `overflow-y: auto; overscroll-behavior: contain`; caixa dentro do conteúdo (rola 1:1) e canvas único apenas acompanha o *slot* via `ResizeObserver`/`scroll`; cabeçalho `position: sticky` com `backdrop-filter`. Sem estado "compacto" por rolagem. |
| Fechar com arrasto | `pointer` events na alça/cabeçalho; durante o arrasto o canvas gira para a frente e encolhe proporcionalmente a `dy / altura`; ao soltar, mola (velocidade → `spring`). |
| Índice A–Z | `pointermove` com `elementFromPoint`; miniatura/foto do item em overlay no canto superior direito (`position:absolute; top:27px; right:15px`) em vez de bolha de letra; `scrollTo({behavior:'auto'})` (salto, sem suavização). |
| Abas | pílula de vidro + botão de busca separado; esconder com `transform:translateY(120%) + opacity` durante folha aberta (150–200 ms). |
| Fundo dinâmico por carta | extrair 2 cores do canvas da arte (média/quantização), `background: radial-gradient(...)` + transição de `--c1/--c2` via 2 camadas com `opacity`. |
| 3D | giro por quaternion com inércia (já existe), `slerp` para repouso, sombra de contato falsa com `radial-gradient` sob a caixa, halo colorido com `radial-gradient` derivado da capa. |

---

## 12. Comparação rápida com o que já existe

Arquivos lidos: `src/pages/jogos.ts`, `src/jogos/palco3d.ts`, `src/jogos/jogos.css`, `src/sheet.ts`, `src/style.css` (identidade original — folha com alça e `sheetin`/`closing`, `--ease-spring`, tokens #0d0d0f/#141417, **a preservar fora de /jogos**).

Lacunas e divergências objetivas (referência × implementação atual de /jogos):

1. **Canvas 3D recriado**: `criarFolha` instancia `new Palco(canvas)` a cada abertura (e `criarVisor` outro); a referência mantém **a mesma caixa** voando da lista para a ficha. Lista usa `<img>`/CSS 3D, não o modelo → há troca visual entre lista e folha.
2. **Folha**: entra com `translateY(105%)→0` em .52 s `cubic-bezier(.32,.72,0,1)`, com `.jg-tela.atras` aplicando `scale(.93)`, `border-radius 22px`, `brightness(.55)` na tela de trás; a referência **não encolhe nem escurece** a lista (≈ 0,42 s, desaceleração mais agressiva) e a caixa **voa** em paralelo.
3. **Palco sticky** (`.jg-palco{position:sticky}` + `--k` encolhe o modelo para 45 % e `.compacta` mostra título no cabeçalho): a referência **rola a caixa junto (1:1)**, **sem sticky, sem encolher** e com título de cabeçalho **sempre visível**.
4. **Ficha**: faltam o cartão de mídia "About the game" (screenshot 16:9 + mini-capa + descrição "see more") e o texto "Owned by/For the" está em `<dl>` mas sem avatar; há `jg-sobre` com só imagem 64 px; Region/Condition/Year **existem** (OK) mas o título é `clamp(32px, 9vw, 44px)` (aprox. 35 px a 390 px) vs ≈ 38–40; há chips, selo "N" e notas (Metacritic) que **não aparecem no vídeo A** (aparecem no C): reproduzir o C só se a ficha de console for outra variante.
5. **Alternador 3D/2D** existe (`.jg-alternar`), mas é **ícone-segmento branco** 46×32; a referência (C) é pílula ≈ 70×30 com thumb clara e trilho escuro; **2D**: `definirModo('2d')` alinha o quaternion a `identity` e a câmera muda (`folga 1.12`), vs. referência — não demonstrada.
6. **Botões de vidro**: `.jg-redondo` = `rgba(30,30,38,.72)` + borda 1 px **`var(--linha)` (.08) com `!important`**, `blur(14px)`, Ø40. A referência: fill **claro** (branco 8–14 %), **sem borda dura**, realce inset de 1 px, Ø 42–45; os botões de ação em A são **cinza sólido #242424** (hoje `--painel2`).
7. **Doca de cartas** (`.jg-doca`): **uma pílula única** `rgba(24,20,30,.72)` com 3 filhos; a referência tem **3 peças de vidro separadas** (botão ≡, trilho 228×43,5, botão +) e **lente fixa no centro** com a faixa rolando sob ela. A atual rola `overflow-x` livre e usa `scrollIntoView` na seleção; as miniaturas são 38×38 **quadradas** (`object-position:50% 30%`) vs. recortes **paisagem 41×31** (lente 63×50).
8. **Prévia**: `.jg-previa` é `<img>` 128 px, `opacity` + `translateY(14px) scale(.9)` em .15 s, **segue o x do dedo** (`style.left`); referência: ≈ 160×225, **centrada**, entrada ≈ 120 ms de escala 0,3→1, com **estado de vidro fosco** na troca, cross-fade de imagem e leve tilt.
9. **Seleção**: `fim()` chama `trocar(c)` — recria `info`, troca `capa2d`, chama `palco.mostrar(c, virar)` com **meia-volta 3D** (`giro`), sem animação de subida da prévia; a referência **sobe a prévia até a carta** (≈ 230 ms), sem giro 3D (a carta principal é plana), texto corta e faz fade-in 150 ms.
10. **Carta principal em 3D**: o visor usa o `Palco` (carta 3D com holo/`iridescence`); no vídeo B a carta é **imagem plana** (260×364, 67 % da largura) com brilho holo estático. Divergência de modelo.
11. **Fundo do visor**: `.jg-carta-fundo` blur(46px) + `brightness(.42)` da imagem **inteira** + `::after` gradiente; a referência tinge o fundo **com a cor da arte** no topo e um **glow colorido na base**, trocando em ≈ 300–500 ms.
12. **Lista**: `.jg-item-btn` escala `1 - d*.22` e opacidade `1 - d*.72`, **snap mandatory** (OK); a referência tem vizinhos **bem mais apagados e fora de centro**, título **mascarado no fim** (hoje `text-overflow: ellipsis`), caixa **133×193** (hoje `min(34vh, 300px)` ≈ 274 px a 805 → **maior**), cabeçalho com 3 botões (+, filtro, …) e "Library (805)" (OK).
13. **Índice A–Z**: `.jg-bolha` (balão com letra, lilás) existe; a referência usa **miniatura da foto do item (126×125)** no canto superior direito, sem bolha; o índice atual fica **sempre visível**, a referência o mostra **só durante a interação**.
14. **Abas**: `.jg-pilula` + `.jg-aba-busca` (58 px) próximos da referência (58/60); ativa `rgba(255,255,255,.1)` + cor `#b8aaff` ≈ lilás — OK. Falta **esconder/mostrar** com a folha (hoje escondida por `inert` + `.atras`, não animam saída própria).
15. **Fechar**: botão chevron chama `history.back()`; **arrastar para fechar** existe em `arrastarParaFechar` mas **só move a folha** (translateY), sem girar/encolher a caixa para o slot; `tirar()` espera 420 ms fixos e **destrói** o palco (`dispose`), enquanto a referência reaproveita o objeto.
16. **Palco3D**: repouso `Euler(0.08,-0.42,0)` com **balanço** `sin` (±0,32 rad em Y) — a referência na lista fica **de frente**; atual `slerp 0.035` e atraso 1400 ms: sem medida de comparação no vídeo para o balanço.
17. **Identidade original** (`sheet.ts`/`style.css`): a folha `dialog.sheet-dlg` usa `showModal`, `::backdrop rgba(0,0,0,.55)`, alça 36×5, animações `sheetin .38s var(--ease-spring)` e `closing .24s var(--ease-in)` com `translateY(105%)` — **distintas** da folha de /jogos (.52 s, sem backdrop). Preservar `sheet.ts` como está; a nova folha de /jogos não deve reaproveitar suas classes.

---

## 13. Lacunas e incertezas
1. **Sem indicador de toque**: não se sabe onde o dedo estava; "arrasto" e "solto" são inferidos pelo movimento.
2. **Estado pressionado** dos botões: não aparece em nenhum quadro.
3. **Vídeo (mídia)**: nenhum vídeo/trailer em reprodução foi observado em A; não há parallax medido; capturas de tela extras (carrossel) não aparecem.
4. **Troca 3D↔2D**, busca (teclado), abas "Wishlist/Profile": **não ocorrem** nos vídeos (C só mostra o alternador em 3D).
5. **Valores de vidro**: de vídeo comprimido; blur exato não mensurável (estimado 16–24 px).
6. **Perfil exato de easing**: só 30 fps (B) / 60 fps com quedas (A, C); curvas estimadas.
7. **Ângulos do 3D**: não houve calibração; velocidades de giro são aproximadas.
8. **Fontes**: não identificáveis com certeza (títulos parecem Inter/Mona Sans ExtraBold; mono tipo JetBrains/SF Mono).
9. **Cortes/saltos** (A 13,4 s; 28,2 s) podem ser edição do vídeo.
10. **Itens relacionados / compras / cabeçalho "About the game" como seção**: não existem além do cartão mostrado.
11. **Z-order exato** entre caixa e folha: inferido (caixa visível por cima do cabeçalho nos quadros 16,70–16,80 s); não foi possível ver o canvas separado.

## 14. Imagens-chave (em `ref/`)
`botao-vidro-doca.jpg`, `carta-repouso.jpg`, `carta-previa-sequencia.jpg`, `carta-selecao-subida.jpg`, `ficha-topo-glass.jpg`, `ficha-titulo-botoes.jpg`, `ficha-midia-sobre.jpg`, `biblioteca-repouso.jpg`, `biblioteca-indice-bolha.jpg`, `transicao-lista-ficha-abrir.jpg`, `transicao-ficha-lista-fechar.jpg`, `ffxi-toggle-chips.jpg` (12 imagens; as folhas de contato têm rótulos "quadro tempo-ms" no canto de cada quadro).
