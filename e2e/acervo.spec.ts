import { test, expect, openAcervo, openBox, expectClosed, expectHitSize, slot, sheet, acervo, isTouch } from './helpers';

test.describe('Acervo — funções @flow', () => {
  test('mostra 4 caixas publicadas e 2 cartas soltas; o rascunho fica de fora', async ({ page, errors }) => {
    await openAcervo(page);
    await expect(page.getByTestId('count')).toHaveText('4 caixas · 2 cartas');
    await expect(page.locator('[data-testid="slot"][data-kind="box"]')).toHaveCount(4);
    await expect(page.locator('[data-testid="slot"][data-kind="card"]')).toHaveCount(2);
    await expect(slot(page, 'rascunho')).toHaveCount(0);
    void errors;
  });

  test('"Abrir" só aparece com uma caixa aberta', async ({ page, errors }) => {
    await openAcervo(page);
    await expect(page.getByTestId('lid')).toBeHidden();
    await openBox(page, 'trovao');
    await expect(page.getByTestId('lid')).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click();
    await expectClosed(page);
    await expect(page.getByTestId('lid')).toBeHidden();
    void errors;
  });

  test('abre a caixa: cartas guardadas, valor e ficha técnica; fecha pelo botão', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    const sh = sheet(page);
    await expect(sh.getByRole('heading')).toHaveText('Trovão');
    await expect(sh.locator('.meta')).toContainText('Deck elétrico');
    await expect(sh.locator('.meta')).toContainText('6 cartas');
    const cards = sh.getByTestId('box-cards');
    await expect(cards.locator('.card-row')).toHaveCount(2);
    await expect(cards).toContainText('Miraidon ex');
    await expect(cards).toContainText('×4');
    // valor pelo preço do dia: 2 × 4,48 + 4 × 0,56 em euro
    await expect(sh.getByTestId('value')).toContainText('11,20');
    await expect(sh).toContainText('Miraidon e Pikachu para partidas rápidas.');
    const ficha = sh.getByLabel('Ficha técnica');
    await expect(ficha).toContainText('72 × 96 × 40 mm');
    await expect(ficha).toContainText('Livro (capa lateral)');
    await expect(ficha.getByRole('img')).toHaveCount(2);
    await expect(ficha.locator('.tag', { hasText: 'elétrico' })).toBeAttached();
    await expect(sh.getByRole('button', { name: 'Fechar', exact: true })).toBeInViewport();
    await expect(sh.getByRole('button', { name: 'Compartilhar', exact: true })).toBeInViewport();
    await sh.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expectClosed(page);
    await expect(page).toHaveURL(/\/$/);
    void errors;
  });

  test('caixa vazia diz que não tem cartas', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'vazia');
    await expect(sheet(page).getByTestId('box-cards')).toContainText('Nenhuma carta guardada ainda.');
    void errors;
  });

  test('abre a carta solta: estado, notas, preço e histórico; link /carta/:id', async ({ page, api, errors }) => {
    await openAcervo(page);
    const charizard = api.items.find((i) => i.card.name === 'Charizard ex')!;
    await slot(page, charizard.id).click();
    await expect(acervo(page)).toHaveAttribute('data-open', charizard.id);
    await expect(page).toHaveURL(new RegExp(`/carta/${charizard.id}$`));
    const sh = sheet(page);
    await expect(sh.getByRole('heading')).toHaveText('Charizard ex');
    await expect(sh).not.toContainText('Da primeira caixa de booster.'); // notas ficam apenas no editor autenticado
    const ficha = sh.getByLabel('Ficha técnica');
    await expect(ficha).toContainText('Near mint');
    await expect(ficha).toContainText('Holo');
    await expect(sh.getByTestId('value')).toContainText('89,60');
    await expect(sh.locator('svg.spark')).toHaveCount(1);
    // carta não tem tampa nem modos de arte
    await expect(page.getByTestId('mode-art')).toBeHidden();
    await expect(page.getByTestId('lid')).toHaveText('De perto');
    await page.goBack();
    await expectClosed(page);
    // link direto
    await page.goto(`/carta/${charizard.id}`);
    await expect(acervo(page)).toHaveAttribute('data-open', charizard.id, { timeout: 60_000 });
    void errors;
  });

  test('filtro: Caixas, Cartas e tags no topo filtram a prateleira', async ({ page, errors }) => {
    await openAcervo(page);
    const bar = page.getByTestId('tagbar');
    await expect(bar).toBeVisible();
    await expectHitSize(page, bar.getByRole('button'), 'tags');
    await expect(bar.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true');
    await bar.getByRole('button', { name: 'cartas' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(2);
    await bar.getByRole('button', { name: 'caixas' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(4);
    await bar.getByRole('button', { name: 'competitivo' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(2);                       // Trovão e Abismo
    await expect(bar.getByRole('button', { name: 'competitivo' })).toHaveAttribute('aria-pressed', 'true');
    // abrir uma caixa filtrada e fechar mantém o filtro
    await openBox(page, 'abismo');
    await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click();
    await expectClosed(page);
    await expect(page.getByTestId('slot')).toHaveCount(2);
    // tocar de novo na tag (ou em "Todas") mostra tudo
    await bar.getByRole('button', { name: 'competitivo' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(6);
    await bar.getByRole('button', { name: 'planta' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(2);                       // Jardim e Caixa vazia
    await bar.getByRole('button', { name: 'Todas' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(6);
    void errors;
  });

  test('servidor lento: aviso de que está acordando', async ({ page, errors }) => {
    await page.route(/deck-boxes\?published=true/, async (r) => { await new Promise((ok) => setTimeout(ok, 5000)); await r.fallback(); });
    await page.goto('/');
    await expect(page.getByRole('status').filter({ hasText: 'Acordando o servidor' })).toBeVisible();
    await expect(page.getByTestId('slot')).toHaveCount(6, { timeout: 60_000 });
    await expect(page.getByText('Acordando o servidor')).toHaveCount(0);
    void errors;
  });

  test('servidor subindo (502/503 e quedas): tenta de novo sozinho, sem tela de erro', async ({ page, errors }) => {
    let n = 0;
    await page.route('https://api.test/api/collection**', async (r) => {
      n++;
      if (n === 1) return r.abort();
      if (n <= 3) return r.fulfill({ status: n === 2 ? 502 : 503, body: 'subindo' });
      return r.fallback();
    });
    await page.goto('/');
    await expect(page.getByRole('status').filter({ hasText: 'Acordando o servidor' })).toBeVisible();
    await expect(page.getByTestId('slot')).toHaveCount(6, { timeout: 60_000 });
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(n).toBeGreaterThan(3);
    void errors;
  });

  test('servidor fora: aviso com "Tentar de novo"', async ({ page }) => {
    let down = true;
    await page.route('https://api.test/api/collection**', (r) => (down ? r.abort() : r.fallback()));
    await page.goto('/');
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar', { timeout: 60_000 });
    down = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByTestId('slot')).toHaveCount(6, { timeout: 60_000 });
  });

  test('segunda visita abre na hora com a vitrine guardada e atualiza quando a API responde', async ({ page, api, errors }) => {
    await openAcervo(page);
    api.boxes.find((b) => b.slug === 'jardim')!.name = 'Jardim Novo';
    let release!: () => void;
    const gate = new Promise<void>((ok) => { release = ok; });
    await page.route(/deck-boxes\?published=true/, async (r) => { await gate; await r.fallback(); });
    await page.reload();
    // a API ainda não respondeu, mas a bancada já está montada com o que veio na visita anterior
    await expect(page.getByTestId('slot')).toHaveCount(6, { timeout: 15_000 });
    await expect(slot(page, 'jardim')).toHaveAttribute('aria-label', 'Caixa Jardim');
    await page.waitForTimeout(4000);
    await expect(page.getByText('Acordando o servidor')).toHaveCount(0);
    release();
    await expect(slot(page, 'jardim')).toHaveAttribute('aria-label', 'Caixa Jardim Novo', { timeout: 30_000 });
    await expect(page.getByTestId('slot')).toHaveCount(6);
    void errors;
  });

  test('servidor fora com vitrine guardada: a bancada continua aberta', async ({ page, errors }) => {
    await openAcervo(page);
    await page.route('https://api.test/api/**', (r) => r.abort());
    await page.reload();
    await expect(page.getByTestId('slot')).toHaveCount(6, { timeout: 15_000 });
    await expect(page.getByRole('alert')).toHaveCount(0);
    void errors;
  });

  test('botão Abrir alterna a tampa', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'jardim');
    const lid = page.getByTestId('lid');
    await expect(lid).toHaveText('Abrir');
    // "Abrir" leva ao espaço da caixa: folha desce inteira, barra com zoom, tampa, fundo e "Ficha"
    await lid.click();
    await expect(acervo(page)).toHaveClass(/focus/);
    await expect(sheet(page)).not.toBeInViewport();
    const bar = page.getByTestId('box-bar');
    await expect(bar).toBeVisible();
    await expectHitSize(page, bar.getByRole('button'), 'barra da caixa');
    const t = page.getByTestId('lid-toggle');
    await expect(t).toHaveText('Fechar tampa');
    await t.click(); await expect(t).toHaveText('Abrir tampa');
    await t.click(); await expect(t).toHaveText('Fechar tampa');
    await page.getByTestId('theme').click();
    await expect(acervo(page)).toHaveAttribute('data-theme', 'light');
    await page.getByTestId('zoom-in').click();
    await page.getByTestId('ficha').click();
    await expect(acervo(page)).not.toHaveClass(/focus/);
    await expect(sheet(page)).toBeInViewport({ ratio: 0.9 });
    // Esc no espaço da caixa volta à ficha (não fecha a caixa)
    await lid.click();
    await expect(acervo(page)).toHaveClass(/focus/);
    await page.keyboard.press('Escape');
    await expect(acervo(page)).not.toHaveClass(/focus/);
    await expect(acervo(page)).toHaveAttribute('data-open', 'jardim');
    void errors;
  });

  test('voltar do navegador fecha a caixa', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'abismo');
    await page.goBack();
    await expectClosed(page);
    void errors;
  });

  test('Esc e clique fora fecham (desktop)', async ({ page, errors }) => {
    test.skip(await isTouch(page), 'só com teclado/mouse');
    await openAcervo(page);
    await openBox(page, 'jardim');
    await page.keyboard.press('Escape');
    await expectClosed(page);
    await openBox(page, 'jardim');
    await page.mouse.click(8, 8 + (page.viewportSize()!.height / 2));
    await expectClosed(page);
    void errors;
  });

  /** Alça (celular/tablet em pé) ou botão de recolher (painel lateral): o que existir na tela. */
  const toggler = async (page: import('@playwright/test').Page) => page.getByTestId('grab');

  test('a alça recolhe a folha (só a caixa em tela) e traz de volta', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'abismo');
    const vp = page.viewportSize()!;
    await (await toggler(page)).click();
    await expect(sheet(page)).toHaveClass(/peek/);
    await expect(acervo(page)).toHaveClass(/peeked/);
    await expect(acervo(page)).toHaveAttribute('data-open', 'abismo');
    await page.waitForTimeout(900);
    const bar = await page.getByTestId('peek-tab').isVisible();
    if (bar) {
      // painel lateral: sai da tela e sobra um botão "Detalhes"
      await expect(sheet(page)).not.toBeInViewport();
    } else {
      // folha de baixo: só a faixa (alça + nome) fica visível
      // recolhida: só o cabeçalho (nome, Abrir, recolher/fechar e modos) fica à vista
      const headH = (await sheet(page).locator('.sh-head').boundingBox())!.height;
      await expect.poll(async () => vp.height - (await sheet(page).boundingBox())!.y, { message: 'só o cabeçalho visível', timeout: 8000 }).toBeLessThanOrEqual(headH + 2);
      expect(headH, 'cabeçalho recolhido compacto (≤ 24% da tela)').toBeLessThanOrEqual(vp.height * 0.24);
      // recolher e fechar numa pílula só; "Abrir" só com a folha aberta
      await expect(sheet(page).locator('.pill-ctl').getByRole('button')).toHaveCount(2);
      await expect(page.getByTestId('lid')).toHaveCSS('opacity', '0');
    }
    await (bar ? page.getByTestId('peek-tab') : page.getByTestId('grab')).click();
    await expect(sheet(page)).not.toHaveClass(/peek/);
    await expect(sheet(page)).toBeInViewport({ ratio: 0.95 });
    void errors;
  });

  test('arrastar a folha para baixo recolhe; arrastar de novo (faixa) fecha', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'abismo');
    const drag = async (dy: number) => {
      // mede só depois que a folha parou de deslizar (senão o toque cai fora dela)
      const head = sheet(page).getByRole('heading');
      let b = (await head.boundingBox())!;
      for (let i = 0; i < 20; i++) {
        await page.waitForTimeout(100);
        const n = (await head.boundingBox())!;
        if (Math.abs(n.y - b.y) < 0.5) break;
        b = n;
      }
      await page.mouse.move(b.x + b.width / 2, b.y + 4);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + 4 + dy / 3, { steps: 5 });
      await page.mouse.move(b.x + b.width / 2, b.y + 4 + dy, { steps: 5 });
      await page.mouse.up();
    };
    await drag(180);
    await expect(sheet(page)).toHaveClass(/peek/);
    await expect(acervo(page)).toHaveAttribute('data-open', 'abismo');
    if (await page.getByTestId('peek-tab').isVisible()) { await page.keyboard.press('Escape'); }
    else await drag(120);
    await expectClosed(page);
    void errors;
  });

  test('modos Caixa · Arte · Planificada', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    const vp = page.viewportSize()!;
    await expectHitSize(page, page.locator('.modes button'), 'modos');
    await expect(page.getByTestId('mode-box')).toHaveAttribute('aria-checked', 'true');
    // ---- Arte: só a arte, por face
    await page.getByTestId('mode-art').click();
    const view = page.getByTestId('artview');
    await expect(view).toBeVisible();
    const img = view.locator('.art-img');
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 20_000 }).toBe(true);
    await expect(page.getByTestId('face-front')).toHaveAttribute('aria-selected', 'true');
    const src1 = await img.getAttribute('src');
    await page.getByTestId('face-back').click();
    await expect(page.getByTestId('face-back')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => img.getAttribute('src')).not.toBe(src1);
    await expect(page.getByTestId('lid')).toBeHidden();                       // "Abrir tampa" não faz sentido aqui
    // a arte fica dentro da tela e não invade a folha
    const v = (await view.boundingBox())!, s = (await sheet(page).boundingBox())!;
    expect(v.x).toBeGreaterThanOrEqual(-1); expect(v.y).toBeGreaterThanOrEqual(0);
    expect(v.x + v.width).toBeLessThanOrEqual(vp.width + 1); expect(v.y + v.height).toBeLessThanOrEqual(vp.height + 1);
    expect(v.y + v.height <= s.y + 2 || v.x + v.width <= s.x + 2, 'arte não fica por baixo da folha').toBe(true);
    // zoom: toque duplo amplia e volta; roda do mouse amplia
    const host = page.getByTestId('art-host'), hb = (await host.boundingBox())!;
    const wrap = view.locator('.art-wrap');
    const scale = async () => wrap.evaluate((el) => { const m = /scale\(([\d.]+)\)/.exec((el as HTMLElement).style.transform); return m ? +m[1] : 1; });
    await page.mouse.dblclick(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await expect.poll(scale).toBeGreaterThan(2);
    await page.mouse.dblclick(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await expect.poll(scale).toBe(1);
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.wheel(0, -400);
    await expect.poll(scale).toBeGreaterThan(1.2);
    // ---- Planificada: a faca inteira, com guias de dobra
    await page.getByTestId('mode-pano').click();
    await expect(view).toHaveClass(/pano/);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 20_000 }).toBe(true);
    await expect(view.locator('.art-guides rect')).toHaveCount(6);
    await expect(page.getByTestId('guides')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('guides').click();
    await expect(view).toHaveClass(/guides/);
    await expect(page.getByTestId('guides')).toHaveAttribute('aria-pressed', 'true');
    // ---- voltar à caixa 3D
    await page.getByTestId('mode-box').click();
    await expect(view).toBeHidden();
    await expect(page.getByTestId('lid')).toBeVisible();
    void errors;
  });

  test('Esc fecha estando em Arte, e a próxima caixa abre em 3D', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'jardim');
    await page.getByTestId('mode-art').click();
    await expect(page.getByTestId('artview')).toBeVisible();
    await page.keyboard.press('Escape');
    await expectClosed(page);
    await openBox(page, 'abismo');
    await expect(page.getByTestId('mode-box')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('artview')).toBeHidden();
    await expect(sheet(page)).not.toHaveClass(/peek/);
    void errors;
  });

  test('folha: cabeçalho e rodapé fixos enquanto o corpo rola; rodapé sem vão', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    const sh = sheet(page), vp = page.viewportSize()!;
    // abre no começo da ficha (a frase é o primeiro bloco)
    const body = sh.locator('.sh-body');
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await page.waitForTimeout(500);
    await expect(sh.getByRole('heading')).toBeInViewport();                       // título continua à vista
    await expect(page.getByTestId('grab')).toBeInViewport();                       // recolher continua à vista
    await expect(sh.getByRole('button', { name: 'Fechar', exact: true })).toBeInViewport();
    await expect(page.getByTestId('lid')).toBeInViewport();                        // ações do rodapé à vista
    const b = (await body.boundingBox())!, f = (await sh.locator('.sh-foot').boundingBox())!, s = (await sh.boundingBox())!;
    expect(b.y + b.height, 'corpo termina onde o rodapé começa').toBeLessThanOrEqual(f.y + 1);
    expect(Math.abs((f.y + f.height) - (s.y + s.height)), 'rodapé encosta no fim da folha').toBeLessThanOrEqual(1);
    if (await sh.evaluate((el) => getComputedStyle(el).getPropertyValue('--dock').trim() === 'bottom'))
      expect(Math.abs(s.y + s.height - vp.height), 'folha presa à borda de baixo').toBeLessThanOrEqual(1);
    // sem barra de rolagem visível
    expect(await body.evaluate((el) => el.offsetWidth - el.clientWidth)).toBe(0);
    void errors;
  });

  test('Arte: folha recolhe sozinha, toque na arte = tela cheia, ações centralizadas sem o "Abrir"', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    await page.getByTestId('mode-art').click();
    const docked = await sheet(page).evaluate((el) => getComputedStyle(el).getPropertyValue('--dock').trim());
    if (docked === 'bottom') await expect(sheet(page)).toHaveClass(/peek/);
    // ações sem o "Abrir" ficam centralizadas no rodapé
    if (docked === 'side') {
      const foot = (await sheet(page).locator('.sh-foot').boundingBox())!;
      const btns = await sheet(page).locator('.sh-foot button:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      const mid = (Math.min(...btns.map((r) => r.left)) + Math.max(...btns.map((r) => r.right))) / 2;
      expect(Math.abs(mid - (foot.x + foot.width / 2)), 'ações centralizadas').toBeLessThanOrEqual(12);
    }
    // um toque na arte esconde folha e controles; outro traz de volta
    const host = page.getByTestId('art-host');
    await expect.poll(() => host.evaluate((el) => (el.querySelector('img') as HTMLImageElement).naturalWidth > 0), { timeout: 20_000 }).toBe(true);
    const hb = (await host.boundingBox())!;
    await page.mouse.click(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await expect(acervo(page)).toHaveClass(/immersive/);
    await expect(sheet(page)).not.toBeInViewport();
    await expect(page.locator('.face-tabs')).toHaveCSS('opacity', '0');
    const full = (await host.boundingBox())!;
    expect(full.height, 'a arte ganha a tela').toBeGreaterThan(hb.height);
    await page.mouse.click(full.x + full.width / 2, full.y + full.height / 2);
    await expect(acervo(page)).not.toHaveClass(/immersive/);
    // planificada: nomes das faces nas guias com pelo menos 12 px
    await page.getByTestId('mode-pano').click();
    await page.getByTestId('guides').click();
    const sizes = await page.locator('.art-labels span').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(sizes.length).toBe(6);
    for (const f of sizes) expect(f).toBeGreaterThanOrEqual(12);
    void errors;
  });

  test('arrastar a caixa gira sem fechar', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'vazia');
    const vp = page.viewportSize()!;
    await page.mouse.move(vp.width / 2, vp.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(vp.width / 2 + 120, vp.height * 0.3, { steps: 8 });
    await page.mouse.up();
    await expect(acervo(page)).toHaveAttribute('data-open', 'vazia');
    void errors;
  });

  test('link direto /c/:slug abre a caixa', async ({ page, errors }) => {
    await page.goto('/c/jardim');
    await expect(acervo(page)).toHaveAttribute('data-open', 'jardim', { timeout: 60_000 });
    await expect(sheet(page).getByRole('heading')).toHaveText(/jardim/i);
    void errors;
  });

  test('compartilhar a caixa envia o link /c/:slug', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'abismo');
    await sheet(page).getByRole('button', { name: 'Compartilhar', exact: true }).click();
    const shared = await page.evaluate(() => (window as any).__shared);
    expect(shared.at(-1).url).toMatch(/\/c\/abismo$/);
    void errors;
  });

  test('fechar pelo toque/clique não deixa contorno de foco no slot', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click();
    await expectClosed(page);
    const s = slot(page, 'trovao');
    await expect(s).toBeFocused();
    expect(await s.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
    // pelo teclado o anel continua
    await page.keyboard.press('ArrowRight');
    await expect(slot(page, 'trovao')).not.toBeFocused();
    const focusedOutline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    expect(focusedOutline).not.toBe('none');
    void errors;
  });
});
