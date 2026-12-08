# Minha bancada: cartas e caixas de deck em 3D

[![CI](https://github.com/lucasouzadev/minha_bancada/actions/workflows/ci.yml/badge.svg)](https://github.com/lucasouzadev/minha_bancada/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
![three.js](https://img.shields.io/badge/three.js-WebGL-black)
![TypeScript](https://img.shields.io/badge/TypeScript-Vite-3178c6)

Mostruário da minha coleção de cartas Pokémon: as caixas de deck aparecem em 3D numa bancada, junto das cartas soltas, com o valor de cada caixa calculado pelos preços do dia.

**Ao vivo:** https://caixas-3d.vercel.app

> **In English:** a 3D showcase for a Pokémon TCG collection. Deck boxes sit on a shelf rendered with three.js (their art is generated from the box dimensions, colors and finish), and opening one shows its cards, its estimated value from daily prices and a spec sheet. A password-protected admin panel manages boxes and cards. Vanilla TypeScript + Vite (no UI framework); the data comes from the Java/Spring Boot API [minha-bancada-api](https://github.com/lucasouzadev/minha-bancada-api).

| Bancada | Caixa aberta | Desktop |
| :---: | :---: | :---: |
| <img src="docs/screenshots/bancada.png" width="210" alt="Prateleira com caixas de deck em 3D"> | <img src="docs/screenshots/caixa.png" width="210" alt="Caixa aberta com valor estimado e cartas guardadas"> | <img src="docs/screenshots/desktop.png" width="420" alt="Caixa Trovão em 3D com painel de valor, cartas e ficha técnica"> |

<sub>Capturas feitas com dados de exemplo (a mesma API simulada dos testes E2E); as cartas aparecem como espaços em branco porque as imagens do TCGdex não carregam nesse ambiente.</sub>

- `/` bancada (caixas e cartas) · `/c/:slug` caixa aberta · `/carta/:id` carta · `/admin` painel
- Vite + TypeScript + three.js (sem framework). Os dados vêm da API Java [minha-bancada-api](https://github.com/lucasouzadev/minha-bancada-api) (Spring Boot, PostgreSQL, preços diários do TCGdex).

## Destaques técnicos

- **Caixas geradas por código:** a arte e o modelo 3D saem das medidas em mm, das cores e do acabamento (fosco, acetinado, brilho), com abertura de topo ou de livro.
- **Abre na hora:** a vitrine pública é guardada no navegador e a API é conferida por trás; se algo mudou, a bancada remonta.
- **Segurança:** CSP restrita, cabeçalhos de segurança, validação de tudo que vem da API, chave de admin só no navegador (nunca no código). Veja a [auditoria](docs/auditoria.md).
- **Testes E2E em 10 tamanhos de tela** (celular, dobrável, tablet, desktop, ultrawide), com checagem de acessibilidade (axe, WCAG 2.1 AA) e de XSS.
- **Preview de compartilhamento:** `api/og.ts` injeta as tags `og:*` para o WhatsApp mostrar a caixa ou a carta.

> **Status:** MVP no ar. Os pontos abertos estão no [Roadmap](#roadmap).

## Bancada (`/`)

Filtros por tipo (caixas, cartas) e por etiqueta. Abrir uma caixa mostra a caixa em 3D, as cartas guardadas nela, o valor (Cardmarket em EUR e TCGplayer em USD) com a variação dos últimos dias, e a ficha técnica.
A arte das caixas é gerada a partir das medidas, das cores e do acabamento; as cartas usam as imagens do TCGdex.

A bancada pública abre na hora a partir da segunda visita: a última vitrine fica guardada no navegador e a API é conferida por trás (se algo mudou, a bancada remonta). Qualquer gravação no painel apaga essa cópia. Só a primeira visita, com o servidor dormindo, mostra o aviso "Acordando o servidor".

## Painel (`/admin`)

Pede a **chave de admin** do servidor (a mesma do `ADMIN_KEY` da API). Ela fica guardada só neste navegador e é mandada no cabeçalho `X-Admin-Key` em cada gravação; nunca vai para o código nem para variáveis do front. "Sair" apaga a chave do navegador.

- **Caixas:** criar e editar (nome, endereço, medidas em mm, acabamento, abertura, cores, etiquetas) com prévia 3D ao vivo; pôr ou tirar da bancada; excluir (as cartas ficam soltas).
- **Cartas:** buscar no catálogo, adicionar com quantidade, estado, idioma e acabamento, guardar numa caixa, tirar da caixa, excluir; "Atualizar preços" busca os preços do dia na hora.

## Rodar

```bash
npm install
cp .env.example .env   # aponte VITE_API_URL para a API (local: http://localhost:8080)
npm run dev            # http://localhost:5173
npm run build          # tsc + vite build
```

Variáveis (veja `.env.example`):

- `VITE_API_URL`: endereço da API usado pelo navegador (entra no build).
- `API_URL`: o mesmo endereço, usado por `api/og.ts` no servidor da Vercel.

Se mudar o endereço da API, troque também o `connect-src` da CSP em `vercel.json`. A API precisa liberar a origem do site no CORS (`app.cors.allowed-origins` no servidor).

Preview do WhatsApp: `api/og.ts` injeta as tags `og:*` em `/c/:slug` (caixas publicadas) e em `/carta/:id` (com a imagem da carta).

## Testes E2E (Playwright)

```bash
npx playwright install chromium     # ou CHROME_PATH=/usr/bin/google-chrome
npm run test:e2e                    # 10 tamanhos de tela (@flow funções, @layout regras de layout)
npm run test:e2e:report
```

Os testes não falam com a API de verdade: `e2e/mockapi.ts` simula a API Java em memória (com a mesma regra da chave de admin) e as imagens do TCGdex.
Telas: celular pequeno/normal/grande, celular deitado, dobrável, tablet em pé/deitado, notebook, desktop, ultrawide.
WebGL por software é lento: se houver timeout em paralelo, rode com `--workers=1`.

## Histórico

A primeira versão usava Supabase (drops da AlternaZero). A pasta `supabase/` ficou só como registro; a versão atual usa a [API Java](https://github.com/lucasouzadev/minha-bancada-api). A auditoria de segurança e performance dessa fase está em [`docs/auditoria.md`](docs/auditoria.md).

## Roadmap

- [ ] E2E no GitHub Actions (hoje só o build e a auditoria de dependências rodam no CI; os testes rodam localmente, e o WebGL por software é lento).
- [ ] Domínio próprio para a API (hoje ela responde num endereço `sslip.io`; trocar exige atualizar a CSP em `vercel.json` e `api/og.ts`).
- [ ] Login de verdade no painel, no lugar da chave de admin (acompanha a API).
- [ ] Gerar miniaturas das caixas já publicadas (ponto em aberto da auditoria).

## Licença

[MIT](LICENSE) © 2026 Lucas Souza.
