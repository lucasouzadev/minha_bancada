import { test, expect, expectNoHorizontalScroll } from './helpers';

test.describe('/jogos — biblioteca de jogos e cartas @flow', () => {
  test('abre a folha do jogo pelo teclado, rola e fecha com Esc devolvendo o foco', async ({ page, errors }) => {
    await page.goto('/jogos');
    await expect(page.getByRole('heading', { name: 'Biblioteca (22)' })).toBeVisible();
    const item = page.getByRole('button', { name: /^Barco do Vento,/ });
    await item.focus(); await page.keyboard.press('Enter');
    const folha = page.getByRole('dialog', { name: 'Barco do Vento' });
    await expect(folha).toBeVisible();
    await expect(page).toHaveURL(/\/jogos\/barco-do-vento$/);
    await expect(folha.getByRole('heading', { name: 'Barco do Vento' })).toBeVisible();
    const canvas = page.locator('canvas.jg-palco3d');
    await expect(canvas).toHaveCount(1);   // um canvas só, o mesmo na lista e na folha
    await expect(canvas).toBeVisible();
    await folha.getByRole('button', { name: 'Ver a capa' }).click();
    await expect(folha.getByRole('button', { name: 'Ver a capa' })).toHaveAttribute('aria-pressed', 'true');
    await folha.locator('.jg-rolagem').evaluate((e) => { e.scrollTop = 600; });
    await expect(folha.locator('.jg-compacto strong')).toBeVisible();   // o título do cabeçalho já está lá desde o primeiro quadro
    await expectNoHorizontalScroll(page, 'folha do jogo');
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    await expect(page).toHaveURL(/\/jogos$/);
    await expect(item).toBeFocused();
    await expect(page.locator('canvas.jg-palco3d')).toBeHidden();   // sem modelo: o canvas único descansa escondido
    await expect(page.getByRole('navigation', { name: 'Seções' })).not.toHaveClass(/fora/);
    void errors;
  });

  test('visor de cartas: miniaturas e setas trocam a carta', async ({ page, errors }) => {
    await page.goto('/jogos/carta/arcanos-12');
    const visor = page.getByRole('dialog', { name: 'Brotadora' });
    await expect(visor).toBeVisible();
    await page.getByRole('navigation', { name: 'Cartas da coleção' }).getByRole('button', { name: 'Agressor das Pedras' }).click();
    await expect(page.getByRole('dialog', { name: 'Agressor das Pedras' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Agressor das Pedras' })).toBeVisible();   // depois de soltar, a carta sobe para a tela
    await expect(page.locator('.jg-previa')).toHaveCSS('opacity', '0');
    await expect(page).toHaveURL(/arcanos-31$/);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog', { name: 'Abraço do Pântano' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('heading', { name: 'Biblioteca (22)' })).toBeVisible();
    void errors;
  });

  test('coração guarda nos desejos', async ({ page, errors }) => {
    await page.goto('/jogos/hiato');
    await page.getByRole('button', { name: 'Lista de desejos' }).click();
    await expect(page.getByRole('button', { name: 'Lista de desejos' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Desejos', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Desejos (1)' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Hiato,/ })).toBeVisible();
    void errors;
  });
});
