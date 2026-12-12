# Engenharia da Minha Bancada

Este repositório é a interface de uma coleção de um único dono. [A API Java](https://github.com/lucasouzadev/minha-bancada-api) mantém caixas, cartas e preços; o navegador apresenta a coleção e o editor. O objetivo é permitir explorar peças e reconhecer o que existe em cada caixa, com visualização 3D quando possível.

## Fluxo de dados

```mermaid
flowchart TD
  Visitante["Visitante"] --> Vitrine["Vitrine e ficha"]
  Vitrine --> Cache["Cache público local"]
  Vitrine --> API["API Java"]
  Editor["Editor da sessão"] --> API
  API --> Banco["PostgreSQL"]
  API --> Catalogo["TCGdex"]
```

`src/api.ts` reúne as requisições. Leituras da vitrine são anônimas; leituras em `/admin` incluem a chave da sessão. A autorização e a separação entre publicado e privado pertencem ao servidor. O front precisa ser entregue com a versão compatível da API; o filtro de interface sozinho não garante privacidade.

`src/showcase.ts` combina caixas publicadas e cartas soltas no modelo `Thing`. Guarda apenas a resposta pública em `minha-bancada.vitrine.v2` e atualiza por trás. Escritas invalidam a vitrine. A mudança de versão remove o cache anterior; a chave antiga persistida em localStorage é descartada e não é migrada.

## Escolhas e limites

| Decisão | Motivo e custo | Onde verificar |
|---|---|---|
| TypeScript sem framework de UI | Uma aplicação pequena pode construir seus elementos diretamente. Em troca, ciclo de vida, rotas, foco e limpeza precisam ser explícitos. | `src/main.ts`, `src/ui.ts`, `src/pages/` |
| Arte e caixa procedurais | Medidas, cores e acabamento geram um objeto sem depender de modelos externos para cada caixa. O custo de GPU/texturas exige descarte e comportamento alternativo. | `src/deckart.ts`, `src/box.ts`, `src/gl.ts` |
| Dois renderizadores, os mesmos dados | 3D é a experiência principal. `flatPage` mantém exploração, filtros, carta, ficha e preço quando não há WebGL ou o contexto é perdido. | `src/pages/acervo.ts`, `src/pages/flat.ts`, `e2e/fallback.spec.ts` |
| Demonstração local e somente leitura | Um visitante consegue experimentar sem servidor ou credencial. Os exemplos não testam a integração real nem são valores de mercado. | `src/demo-mode.ts`, `src/demo.ts`, `e2e/fallback.spec.ts` |
| Cache público e chave de sessão | A vitrine abre com dados guardados; credenciais não persistem entre sessões da aba. Notas/rascunhos dependem de autenticação no servidor e não entram na resposta pública compatível. | `src/api.ts`, `src/showcase.ts`, testes de isolamento |
| Testes com API simulada | Fluxos e falhas ficam determinísticos, sem alterar a coleção real. Esse teste não substitui executar o front contra a API Java e a TCGdex. | `e2e/mockapi.ts`, `playwright.config.ts` |

## Roteiro para avaliar o código

1. Siga a navegação em `src/main.ts`, a conversão de dados em `src/showcase.ts` e os limites de leitura/escrita em `src/api.ts`.
2. Compare `buildBox`, `deckDieline` e o ciclo de vida de `GL` com a alternativa `flatPage`. Forçar `webglcontextlost` ou iniciar sem WebGL deve manter a rota atual.
3. Leia os testes de comportamento em `e2e/acervo.spec.ts`, de editor em `e2e/admin.spec.ts` e de isolamento/demo em `e2e/fallback.spec.ts`.
4. Consulte `e2e/security.spec.ts` para texto não interpretado como HTML, acessibilidade e falhas de carregamento. O teste da API usa o mesmo contrato, mas não prova a segurança do servidor.

## Validação e operação

`npm run build` faz a checagem TypeScript e o bundle. `npm run test:e2e` compila uma variante que aponta para `https://api.test`; Playwright intercepta as requisições, sem acessar a coleção de produção. A configuração distribui fluxos por celular, tablet e desktop e regras de layout por dez viewports. A matriz em Chromium não equivale a validar Safari físico, bateria, memória ou GPU real.

O CI roda build, auditoria de dependências de produção e Playwright. Relatórios e traces ficam nos artefatos quando disponíveis. [MVP_STATUS](MVP_STATUS.md) registra o que foi executado nesta entrega. O alerta de bundle grande continua aberto: Three.js participa do núcleo 3D e a redução de peso precisa de medição comparável antes de uma alteração.

A publicação exige alinhar `VITE_API_URL`, `API_URL`, CORS da API e `connect-src` na CSP. Nunca colocar `ADMIN_KEY` em variável `VITE_*`, código, screenshot ou exemplo público. `supabase/` e a [auditoria antiga](auditoria.md) são histórico da implementação anterior.
