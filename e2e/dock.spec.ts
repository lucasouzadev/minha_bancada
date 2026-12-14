import { test, expect, openAcervo, openBox, expectClosed, sheet, acervo } from './helpers';

test.describe('Navegação do deck na folha @flow', () => {
  test('a caixa aberta mostra o deck embaixo; escolher uma carta troca a ficha e a lista volta à caixa', async ({ page, errors }) => {
    await openAcervo(page);
    await openBox(page, 'trovao');
    const dock = page.getByTestId('dock');
    await expect(dock).toBeVisible();
    const tiras = dock.getByRole('button');
    await expect(tiras).toHaveCount(3); // caixa + 2 cartas guardadas
    await expect(tiras.first()).toHaveAttribute('aria-current', 'true');

    await tiras.nth(1).click();
    await expect(sheet(page).getByRole('heading').first()).not.toHaveText('Trovão');
    await expect(acervo(page)).toHaveClass(/card-shown/);
    await expect(page.getByTestId('lid')).toBeHidden();
    await expect(tiras.nth(1)).toHaveAttribute('aria-current', 'true');

    await page.getByTestId('dock-list').click();
    await expect(sheet(page).getByRole('heading').first()).toHaveText('Trovão');
    await expect(acervo(page)).not.toHaveClass(/card-shown/);

    await tiras.nth(2).click();
    await expect(acervo(page)).toHaveClass(/card-shown/);
    await sheet(page).getByRole('button', { name: 'Fechar', exact: true }).click();
    await expectClosed(page);
    void errors;
  });

  test('carta solta não mostra o deck', async ({ page, errors }) => {
    await openAcervo(page);
    await page.locator('[data-testid="slot"][data-kind="card"]').first().click();
    await expect(sheet(page)).toBeInViewport({ ratio: 0.95 });
    await expect(page.getByTestId('dock')).toBeHidden();
    void errors;
  });
});
