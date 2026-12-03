const { test, expect } = require('@playwright/test');
const { Backend, abrir, datosVacios, tarea, CLAVE_PROFESOR } = require('./helpers');

async function entrar(page) {
  await page.getByPlaceholder('Clave de profesor').fill(CLAVE_PROFESOR);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

test('evaluar mientras exponen: ver el trabajo, puntuar la rúbrica y descargar las notas', async ({ browser }) => {
  const backend = new Backend();
  const analisis = [{ id: 1, situation: '2 vs 1', role: 'Portador', problem: 'Pierde la bola en la salida', cause: 'c', solution: 's', behavior: '' }];
  const tasks = { DIRIGIDA: tarea('DIRIGIDA'), ESTRUCTURADA: { ...tarea('ESTRUCTURADA'), objective: 'Salir con superioridad' }, ESPECIAL: tarea('ESPECIAL'), COMPETITIVA: null };
  backend.seed('ENTR0001', { ...datosVacios('Los Tigres'), momentId: 'MPP', analysis: analisis, tasks,
    members: [{ id: 1, nombre: 'Ana', apellidos: 'Pérez Gil' }, { id: 2, nombre: 'Luis', apellidos: 'Soler' }] }, { entregado: true });
  backend.seed('BORR0001', datosVacios('Grupo Borrador'));
  const { context, page, errores } = await abrir(browser, backend, { pagina: 'profesor.html' });
  await entrar(page);

  await page.getByLabel('Solo entregados').check();
  await expect(page.getByRole('row', { name: /Grupo Borrador/ })).toHaveCount(0);

  await page.getByRole('row', { name: /Los Tigres/ }).getByRole('button', { name: 'Evaluar' }).click();
  const dlg = page.getByRole('dialog', { name: 'Evaluar exposición' });
  await expect(dlg.getByText('Ana Pérez Gil · Luis Soler')).toBeVisible();
  await dlg.getByRole('tab', { name: 'Tarea Estructurada' }).click();
  await expect(dlg.getByText('Salir con superioridad')).toBeVisible();
  await expect(dlg.getByText('Pierde la bola en la salida')).toBeVisible(); // el problema que ataca la tarea

  const puntos = { C1: 8, C2: 6, C3: 7, C4: 9, C5: 10 }; // 8·15+6·30+7·25+9·15+10·15 = 760 → 7,6
  for (const [c, v] of Object.entries(puntos)) {
    await expect(dlg.getByLabel('Nota')).toHaveText('—');
    await dlg.getByRole('group', { name: c }).getByRole('button', { name: String(v), exact: true }).click();
  }
  await expect(dlg.getByLabel('Nota')).toHaveText('7,6');
  await dlg.getByPlaceholder('Comentarios para el grupo…').fill('Buen gradiente; "C2" justo');
  await dlg.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('row', { name: /Los Tigres/ })).toContainText('7,6');

  // Las notas siguen ahí tras recargar el panel (este navegador)
  await page.reload();
  await entrar(page);
  await expect(page.getByText('1 evaluados')).toBeVisible();
  await expect(page.getByRole('row', { name: /Los Tigres/ })).toContainText('7,6');

  const [descarga] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar notas (CSV)' }).click()]);
  const csv = require('fs').readFileSync(await descarga.path(), 'utf8');
  const lineas = csv.replace(/^﻿/, '').split('\r\n');
  expect(lineas).toHaveLength(3); // cabecera + un alumno por fila
  expect(lineas[1]).toBe('"Los Tigres";"ENTR0001";"Ana";"Pérez Gil";"8";"6";"7";"9";"10";"7,6";"Buen gradiente; ""C2"" justo"');
  expect(lineas[2]).toContain('"Luis";"Soler"');

  expect(errores).toEqual([]);
  await context.close();
});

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
