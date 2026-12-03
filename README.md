# Minha bancada: cartas e caixas de deck em 3D

Mostruário da minha coleção de cartas Pokémon: as caixas de deck aparecem em 3D numa bancada, junto das cartas soltas, com o valor de cada caixa calculado pelos preços do dia.

- `/` bancada (caixas e cartas) · `/c/:slug` caixa aberta · `/carta/:id` carta · `/admin` painel
- Vite + TypeScript + three.js (sem framework). Os dados vêm da API Java [minha-bancada-api](https://github.com/lucasouzadev/minha-bancada-api) (Spring Boot, PostgreSQL, preços diários do TCGdex).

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
