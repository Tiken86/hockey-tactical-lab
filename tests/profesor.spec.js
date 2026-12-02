const { test, expect } = require('@playwright/test');
const { Backend, abrir, datosVacios, CLAVE_PROFESOR } = require('./helpers');

test('panel del profesor: clave, lista de grupos y ver una entrega', async ({ browser }) => {
  const backend = new Backend();
  backend.seed('ENTR0001', { ...datosVacios('Grupo Entregado'), momentId: 'MPP', members: [{ id: 1, nombre: 'Ana', apellidos: 'Pérez' }] }, { entregado: true });
  backend.seed('BORR0001', datosVacios('Grupo Borrador'));
  const { context, page, errores } = await abrir(browser, backend, { pagina: 'profesor.html' });

  await page.getByPlaceholder('Clave de profesor').fill('mala');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('Clave incorrecta.')).toBeVisible();

  await page.getByPlaceholder('Clave de profesor').fill(CLAVE_PROFESOR);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByText('2 grupos · 1 entregados')).toBeVisible();

  await page.getByRole('row', { name: /Grupo Entregado/ }).getByRole('button', { name: 'Ver' }).click();
  await expect(page.getByText('Ana Pérez')).toBeVisible();
  await expect(page.getByText('Momento Posesión-Posición', { exact: false })).toBeVisible();

  expect(errores).toEqual([]);
  await context.close();
});
