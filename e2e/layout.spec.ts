import { test, expect, asAdmin, openAcervo, openBox, expectHitSize, expectNoHorizontalScroll, expectReadableText, isTouch, sheet, shot } from './helpers';

/**
 * Regras de layout que valem para todas as telas (celular, dobrável, tablet, notebook, desktop, ultrawide).
 * Usam expect.soft: um teste lista todos os problemas da tela de uma vez.
 */
test.describe('Layout @layout', () => {
  test('acervo', async ({ page, errors }) => {
    await openAcervo(page);
    const vp = page.viewportSize()!;
    await expectNoHorizontalScroll(page, 'acervo');
    await expectReadableText(page, 'acervo');
    await expectHitSize(page, page.locator('header button, header a'), 'cabeçalho');
    await expectHitSize(page, page.locator('.tagbar button'), 'tags');

    // prateleira: slots com largura razoável e iguais por linha, conteúdo centralizado
    const boxes = await page.getByTestId('slot').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (const b of boxes) {
      expect.soft(b.width, 'slot largo o bastante').toBeGreaterThanOrEqual(88);
      expect.soft(b.width, 'slot não gigante').toBeLessThanOrEqual(320);
    }
    const left = Math.min(...boxes.map((b) => b.left)), right = Math.max(...boxes.map((b) => b.right));
    expect.soft(Math.abs(left - (vp.width - right)), 'prateleira centralizada').toBeLessThanOrEqual(24);
    await shot(page, 'acervo');
    void errors;
  });

  test('caixa aberta + folha', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    await page.waitForTimeout(900);
    const vp = page.viewportSize()!;
    const s = (await sheet(page).boundingBox())!;
    expect.soft(s.y, 'folha começa dentro da tela').toBeGreaterThanOrEqual(0);
    expect.soft(s.y + s.height, 'folha termina dentro da tela').toBeLessThanOrEqual(vp.height + 1);
    expect.soft(s.width, 'folha com largura de leitura (≤ 640px)').toBeLessThanOrEqual(640);
    // sobra espaço para a caixa 3D: acima da folha ou ao lado dela
    const free = Math.max(s.y * vp.width, s.x * vp.height, (vp.width - s.x - s.width) * vp.height);
    expect.soft(free / (vp.width * vp.height), 'área livre para a caixa ≥ 35% da tela').toBeGreaterThanOrEqual(0.35);
    await expectHitSize(page, sheet(page).getByRole('button'), 'folha');
    await expectHitSize(page, page.locator('.modes button'), 'modos');
    const mb = (await page.locator('.modes').boundingBox())!;
    expect.soft(mb.x, 'modos dentro da tela').toBeGreaterThanOrEqual(0);
    expect.soft(mb.x + mb.width, 'modos dentro da tela').toBeLessThanOrEqual(vp.width);
    await expectReadableText(page, 'folha');
    await expectNoHorizontalScroll(page, 'folha aberta');
    await shot(page, 'caixa-aberta');
    await page.getByTestId('lid').click();
    await page.waitForTimeout(1200);
    await shot(page, 'caixa-tampa-aberta');
    void errors;
  });

  test('painel', async ({ page, errors }) => {
    await asAdmin(page);
    await page.goto('/admin');
    await expect(page.getByTestId('hub')).toBeVisible();
    await expectNoHorizontalScroll(page, 'painel');
    await expectReadableText(page, 'painel');
    await expectHitSize(page, page.locator('.hub button:visible, .hub a:visible'), 'painel');
    await expect(page.getByTestId('hub-new').locator('visible=true')).toHaveCount(1);   // um só "Nova caixa" por tela
    await shot(page, 'painel');
    await page.getByRole('radio', { name: 'Cartas' }).click();
    await expectNoHorizontalScroll(page, 'painel cartas');
    await shot(page, 'painel-cartas');
    void errors;
  });

  test('tela da chave', async ({ page, errors }) => {
    await page.goto('/admin');
    await expect(page.getByTestId('admin-key')).toBeVisible();
    await expectNoHorizontalScroll(page, 'chave');
    await expectReadableText(page, 'chave');
    await expectHitSize(page, page.locator('.login button, .login a'), 'chave');
    void errors;
  });

  test('editor de caixa', async ({ page, errors }) => {
    await asAdmin(page);
    await page.goto('/admin/caixa/trovao');
    await expect(page.getByRole('heading', { name: 'Editar caixa' })).toBeVisible();
    await expect(page.getByTestId('box-preview')).toHaveAttribute('data-ready', '1', { timeout: 30_000 });
    const vp = page.viewportSize()!;
    const where = 'editor de caixa';
    await expectNoHorizontalScroll(page, where);
    await expectReadableText(page, where);
    await expectHitSize(page, page.locator('.ed button, .ed a'), where);
    // a tela nunca rola inteira e ocupa exatamente a área visível
    const m = await page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, ed: document.querySelector('.ed')!.getBoundingClientRect().toJSON() }));
    expect.soft(m.sh, `${where}: página não rola`).toBeLessThanOrEqual(m.ih + 1);
    expect.soft(Math.round(m.ed.height), `${where}: editor = altura visível`).toBe(m.ih);
    const save = page.getByTestId('box-save');
    const hit = await save.evaluate((el) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === el; });
    expect.soft(hit, `${where}: Salvar clicável (não coberto)`).toBe(true);
    const sc = (await page.locator('.ed-scroll').boundingBox())!, ft = (await page.locator('.ed-foot').boundingBox())!;
    expect.soft(sc.y + sc.height, `${where}: conteúdo termina onde o rodapé começa`).toBeLessThanOrEqual(ft.y + 1);
    const st = (await page.locator('.ed-stage').boundingBox())!;
    expect.soft(st.height, `${where}: prévia com altura útil`).toBeGreaterThanOrEqual(Math.min(140, vp.height * 0.2));
    if (await isTouch(page)) {
      const small = await page.locator('.ed-scroll input:not([type=checkbox]):not([type=color]), .ed-scroll textarea, .ed-scroll select')
        .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => (e as HTMLInputElement).name));
      expect.soft(small, `${where}: campos com fonte < 16px em toque`).toEqual([]);
    }
    await shot(page, 'editor-caixa');
    void errors;
  });
});
