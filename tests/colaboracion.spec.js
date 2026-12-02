// Varios alumnos del mismo grupo a la vez: lo que uno escribe no puede borrar lo del otro.
const { test, expect } = require('@playwright/test');
const { Backend, abrir, esperar, sleep, datosVacios, tarea } = require('./helpers');

const COD = 'TEST0001';
const VIDEO = 'Pega aquí el enlace de YouTube o Vimeo...';
const URL_A = 'https://www.youtube.com/watch?v=zG12x6CQx2c';

const analisis = (id, problem) => ({
  id, situation: '2 vs 1 (Superioridad) [Superioridad]', role: 'Jugador Con Bola (Portador)',
  problem, cause: 'Causa', solution: 'Solución', behavior: '',
});

let backend; let abiertos;
test.beforeEach(() => { backend = new Backend(); abiertos = []; });
test.afterEach(async () => {
  for (const a of abiertos) expect(a.errores, 'errores de JS en la página').toEqual([]);
  await Promise.all(abiertos.map(a => a.context.close()));
});

async function alumno(browser) {
  const a = await abrir(browser, backend, { codigo: COD });
  abiertos.push(a);
  await expect(a.page.getByText(COD).first()).toBeVisible();
  return a.page;
}

async function rellenarAnalisis(page, problema) {
  await page.locator('select').nth(0).selectOption({ index: 1 });
  await page.locator('select').nth(1).selectOption({ index: 1 });
  await page.getByPlaceholder('Ej: El apoyo se esconde...').fill(problema);
  await page.getByPlaceholder('Ej: El rival cierra pasillo...').fill('Causa');
  await page.getByPlaceholder('Ej: Desmarque de ruptura...').fill('Solución');
}

test('abrir un grupo no lo vuelve a guardar', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF' });
  await alumno(browser);
  await sleep(1500);
  expect(backend.saves).toHaveLength(0);
});

test('dos cambios a la vez desde dos alumnos: los dos quedan en la nube', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF' });
  const A = await alumno(browser);
  const B = await alumno(browser);
  await rellenarAnalisis(B, 'Problema de B');

  await Promise.all([
    A.getByPlaceholder(VIDEO).fill(URL_A),
    B.getByRole('button', { name: 'Añadir Análisis' }).click(),
  ]);

  await sleep(2500); // que terminen todos los guardados diferidos y no haya uno tardío que pise
  const d = backend.data(COD);
  expect(d.videoUrl).toBe(URL_A);
  expect(d.analysis.map(x => x.problem)).toEqual(['Problema de B']);
  await expect(A.getByText('Problema de B')).toBeVisible();
  await expect(B.getByPlaceholder(VIDEO)).toHaveValue(URL_A);
});

test('si un compañero cambia el análisis que estoy editando, mi siguiente cambio no deshace el suyo', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'Original')] });
  const A = await alumno(browser);
  const B = await alumno(browser);

  await A.getByTitle('Editar').click();
  await expect(A.getByPlaceholder('Ej: El apoyo se esconde...')).toHaveValue('Original');

  await B.getByTitle('Editar').click();
  await B.getByPlaceholder('Ej: El apoyo se esconde...').fill('Cambiado por B');
  await B.getByRole('button', { name: 'Actualizar Análisis' }).click();
  await esperar(() => backend.data(COD).analysis[0].problem === 'Cambiado por B', { msg: 'guardado de B' });
  await sleep(500);

  // A no pierde lo que tiene en el formulario
  await expect(A.getByPlaceholder('Ej: El apoyo se esconde...')).toHaveValue('Original');

  // Cambio de A en otra cosa: tiene que guardarse y no devolver el análisis a "Original"
  await A.getByPlaceholder(VIDEO).fill(URL_A);
  await esperar(() => backend.data(COD).videoUrl === URL_A, { msg: 'guardado del vídeo de A' });
  await sleep(1000);
  expect(backend.data(COD).analysis[0].problem).toBe('Cambiado por B');
});

test('al pulsar "Actualizar" gana lo que tengo en el formulario', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'Original')] });
  const A = await alumno(browser);
  const B = await alumno(browser);

  await A.getByTitle('Editar').click();
  await A.getByPlaceholder('Ej: El apoyo se esconde...').fill('Versión de A');
  await B.getByTitle('Editar').click();
  await B.getByPlaceholder('Ej: El apoyo se esconde...').fill('Versión de B');
  await B.getByRole('button', { name: 'Actualizar Análisis' }).click();
  await esperar(() => backend.data(COD).analysis[0].problem === 'Versión de B');
  await sleep(300);

  await A.getByRole('button', { name: 'Actualizar Análisis' }).click();
  await esperar(() => backend.data(COD).analysis[0].problem === 'Versión de A', { msg: 'guardado de A' });
  await expect(B.getByText('Versión de A')).toBeVisible();
});

test('tarea: el borrador de A no se pierde cuando B guarda la misma tarea', async ({ browser }) => {
  backend.seed(COD, {
    ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'Original')],
    tasks: { DIRIGIDA: { ...tarea('DIRIGIDA'), objective: 'Original', linkedAnalysisIds: [1] }, ESTRUCTURADA: null, ESPECIAL: null, COMPETITIVA: null },
  });
  const A = await alumno(browser);
  const B = await alumno(browser);
  for (const p of [A, B]) {
    await p.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();
    await p.getByText('DIRIGIDA', { exact: true }).click();
  }
  const OBJ = 'Ej: Mejorar la salida de 4...';
  await A.getByPlaceholder(OBJ).fill('Borrador de A');
  await B.getByPlaceholder(OBJ).fill('Versión de B');
  await B.getByRole('button', { name: 'Finalizar y Guardar Tarea' }).click();
  await esperar(() => backend.data(COD).tasks.DIRIGIDA.objective === 'Versión de B', { msg: 'guardado de B' });
  await sleep(500);

  await expect(A.getByPlaceholder(OBJ)).toHaveValue('Borrador de A');
  await A.getByRole('button', { name: 'Finalizar y Guardar Tarea' }).click();
  await esperar(() => backend.data(COD).tasks.DIRIGIDA.objective === 'Borrador de A', { msg: 'guardado de A' });
});

test('entregar justo después de escribir: lo último también se entrega', async ({ browser }) => {
  // COMPETITIVA: null como la crea la BD (crear_grupo): ya no se pide y no puede bloquear la entrega
  const tasks = { DIRIGIDA: tarea('DIRIGIDA'), ESTRUCTURADA: tarea('ESTRUCTURADA'), ESPECIAL: tarea('ESPECIAL'), COMPETITIVA: null };
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'P')], tasks });
  const A = await alumno(browser);
  const B = await alumno(browser);
  await A.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();

  await A.getByPlaceholder('Nombre', { exact: true }).fill('Última');
  await A.getByPlaceholder('Apellidos').fill('Alumna');
  await A.getByRole('button', { name: 'Añadir', exact: true }).click();
  await A.getByRole('button', { name: 'Entregar trabajo final' }).click(); // el confirm se acepta solo

  await esperar(() => backend.grupos[COD].entregado, { msg: 'entrega' });
  await sleep(1500);
  expect(backend.data(COD).members.map(m => `${m.nombre} ${m.apellidos}`)).toEqual(['Última Alumna']);
  await expect(A.getByText('ENTREGADO').first()).toBeVisible();

  // El compañero pasa a solo lectura: lo que intente escribir no cambia nada
  await B.getByPlaceholder(VIDEO).fill(URL_A);
  await sleep(1000);
  expect(backend.data(COD).videoUrl).toBeFalsy();
});

test('no se puede entregar sin integrantes con nombre y apellidos', async ({ browser }) => {
  const tasks = { DIRIGIDA: tarea('DIRIGIDA'), ESTRUCTURADA: tarea('ESTRUCTURADA'), ESPECIAL: tarea('ESPECIAL'), COMPETITIVA: null };
  // grupo antiguo con un integrante sin apellidos
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'P')], tasks, members: [{ id: 1, nombre: 'Ana', apellidos: '' }] });
  const A = await alumno(browser);
  await A.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();
  const entregarBtn = A.getByRole('button', { name: 'Entregar trabajo final' });
  await expect(entregarBtn).toBeDisabled();
  await expect(A.getByText('Para entregar falta: apellidos de algún integrante.')).toBeVisible();

  await A.getByTitle('Quitar').click();
  await expect(A.getByText('Para entregar falta: los integrantes del grupo.')).toBeVisible();

  await A.getByPlaceholder('Nombre', { exact: true }).fill('Ana');
  const anadir = A.getByRole('button', { name: 'Añadir', exact: true });
  await expect(anadir).toBeDisabled(); // sin apellidos no se puede añadir
  await A.getByPlaceholder('Apellidos').fill('Pérez Gil');
  await anadir.click();
  await expect(entregarBtn).toBeEnabled();
  await expect(A.getByText(/Para entregar falta/)).toHaveCount(0);
});

test('salir desde un grupo entregado (pantalla del informe) vuelve al inicio', async ({ browser }) => {
  // entrega antigua con competitiva: el informe la ignora sin romperse
  const tasks = { DIRIGIDA: tarea('DIRIGIDA'), ESTRUCTURADA: tarea('ESTRUCTURADA'), ESPECIAL: tarea('ESPECIAL'), COMPETITIVA: tarea('COMPETITIVA') };
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF', analysis: [analisis(1, 'P')], tasks }, { entregado: true });
  const A = await alumno(browser);
  await expect(A.getByText('Informe Técnico Final')).toBeVisible();
  await A.getByRole('button', { name: 'Salir' }).click(); // el confirm se acepta solo
  await expect(A.getByRole('button', { name: /Crear grupo nuevo/ })).toBeVisible();
  expect(await A.evaluate(() => localStorage.getItem('hockey_lab_codigo_v4'))).toBeNull();
});

test('salir justo después de escribir guarda antes el último cambio', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MTF' });
  const A = await alumno(browser);
  await A.getByPlaceholder(VIDEO).fill(URL_A);
  await A.getByRole('button', { name: 'Salir' }).click();
  await expect(A.getByRole('button', { name: /Crear grupo nuevo/ })).toBeVisible();
  expect(backend.data(COD).videoUrl).toBe(URL_A);
});

test('crear grupo con el código de clase y abrirlo desde otro dispositivo', async ({ browser }) => {
  const a = await abrir(browser, backend); abiertos.push(a);
  const p = a.page;
  await p.getByRole('button', { name: /Crear grupo nuevo/ }).click();
  await p.getByPlaceholder('Nombre del grupo / staff').fill('Los Tácticos');
  await p.getByPlaceholder('Código de clase (del profesor)').fill('clase26');
  await p.getByRole('button', { name: 'Crear grupo', exact: true }).click();
  await esperar(() => Object.keys(backend.grupos).length === 1, { msg: 'grupo creado' });
  const codigo = Object.keys(backend.grupos)[0];
  await expect(p.getByText(codigo).first()).toBeVisible();
  await p.getByRole('button', { name: 'Entrar al grupo' }).click();
  await expect(p.getByText('Fase 1: Contexto Táctico')).toBeVisible();

  const b = await abrir(browser, backend); abiertos.push(b);
  await b.page.getByRole('button', { name: /Abrir grupo con código/ }).click();
  await b.page.getByPlaceholder('Código del grupo (8 letras/números)').fill(codigo.toLowerCase());
  await b.page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(b.page.getByText('Fase 1: Contexto Táctico')).toBeVisible();
  expect(backend.saves).toHaveLength(0);
});
