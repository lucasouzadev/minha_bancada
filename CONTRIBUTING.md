# Contribuir com a Minha Bancada

O produto está fechando seu MVP: explorar caixas e cartas, consultar valores e editar a coleção de um único dono. Priorize falhas reproduzíveis e acessibilidade. Ideias maiores entram no roadmap depois de esclarecer o problema de uso.

## Rodar e validar

Requisitos: Node 22 ou mais recente e npm. Para a coleção real local, rode também a [API Java](https://github.com/lucasouzadev/minha-bancada-api). Para explorar sem servidor, abra `/?demo=1`.

```bash
npm ci
cp .env.example .env
npm run dev
npm run build
npx playwright install chromium
npm run test:e2e
```

`VITE_API_URL=http://localhost:8080` conecta ao servidor local; use apenas dados de teste. A chave é digitada no editor e fica na sessão, nunca no `.env` do front. Os testes E2E usam uma API simulada e não precisam de senha, banco ou acesso à coleção real. Para um Chromium já instalado, passe `CHROME_PATH=/caminho/do/chromium`. Em máquina lenta, use `npm run test:e2e -- --workers=1`.

## Uma mudança revisável

Explique o sintoma e o comportamento esperado. Altere apenas os arquivos necessários e inclua teste de regressão quando o risco justificar. Para uma mudança visual, anexe capturas de celular e desktop, sem informações privadas. Confira teclado, foco, movimento reduzido, texto longo e safe areas. Para fluxos 3D, teste também a alternativa sem WebGL.

O PR deve indicar os comandos realmente executados e o que ficou pendente. Não apresente E2E com mock como integração com a API real. Mudanças no contrato da API precisam de PR coordenado nos dois repositórios. Preserve licença e histórico; não inclua build, credenciais, coleções pessoais ou dependências de teste não utilizadas pelo projeto.

## Reportar bugs ou sugerir melhorias

Use os formulários de [issues](https://github.com/lucasouzadev/minha_bancada/issues). Informe sistema/navegador, tamanho aproximado da tela, se ocorreu na demonstração ou na coleção real, passos, esperado e observado. Imagens são úteis depois de remover dados pessoais. Nunca envie a chave admin ou um dump da coleção. Para suspeita de vulnerabilidade, use um canal privado de segurança disponível no GitHub antes de expor detalhes publicamente.

Pontos de entrada: [guia de engenharia](docs/ENGINEERING.md), [estado da entrega](docs/MVP_STATUS.md) e [roadmap no README](README.md#roadmap).
