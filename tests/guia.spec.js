// Guía del seminario dentro de la app: objetivo visible, pestañas y que no se cierre ni se resetee cuando un compañero escribe.
const { test, expect } = require('@playwright/test');
const { Backend, abrir, datosVacios } = require('./helpers');

const COD = 'TEST0002';
const VIDEO = 'Pega aquí el enlace de YouTube o Vimeo...';
const URL_B = 'https://www.youtube.com/watch?v=zG12x6CQx2c';
const analisis = {
  id: 1, situation: '2 vs 1 (Superioridad) [Superioridad]', role: 'Jugador Con Bola (Portador)',
  problem: 'Problema', cause: 'Causa', solution: 'Solución', behavior: '',
};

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

const dialogo = (page) => page.getByRole('dialog', { name: 'Guía del seminario' });

test('Fase 1 enseña el objetivo y la guía recorre todas las pestañas', async ({ browser }) => {
  backend.seed(COD, datosVacios('Grupo'));
  const A = await alumno(browser);
  await expect(A.getByText('Objetivo del seminario')).toBeVisible();
  await expect(A.getByText('un ejercicio de cada tipo')).toBeVisible();

  await A.getByRole('button', { name: 'Ver guía completa' }).click();
  const g = dialogo(A);
  await expect(g.getByText('Paso a paso en la app')).toBeVisible();

  const pestañas = [
    ['Los 3 tipos de tarea', 'Ruta de pase con oposición pasiva'],
    ['Diseñar con criterio', 'Las 4 decisiones de cada tarea'],
    ['Comportamientos', 'Fijar y pasar'],
    ['Errores y evaluación', 'C2 · Coherencia del gradiente'],
  ];
  for (const [pestaña, texto] of pestañas) {
    await g.getByRole('button', { name: pestaña, exact: true }).click();
    await expect(g.getByText(texto)).toBeVisible();
  }
  // Sin ejemplo resuelto: el profesor quiere debate en la exposición
  await expect(g.getByRole('button', { name: /Ejemplo/ })).toHaveCount(0);

  await A.keyboard.press('Escape');
  await expect(g).toHaveCount(0);

  await A.getByRole('button', { name: 'Guía', exact: true }).click();
  await expect(g).toBeVisible();
  await A.mouse.click(5, 300); // fondo oscuro
  await expect(g).toHaveCount(0);
});

test('la guía sigue abierta y en su sitio cuando un compañero escribe', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MRC' });
  const A = await alumno(browser);
  const B = await alumno(browser);

  await A.getByRole('button', { name: 'Ver comportamientos de MRC' }).click();
  const g = dialogo(A);
  await expect(g.getByText('Presión tras pérdida (3 s)')).toBeVisible();
  await g.getByRole('button', { name: /^MTF/ }).click();
  await expect(g.getByText('Verticalidad tras robo')).toBeVisible();

  await B.getByPlaceholder(VIDEO).fill(URL_B);
  await expect(A.getByPlaceholder(VIDEO)).toHaveValue(URL_B);

  await expect(g.getByText('Verticalidad tras robo')).toBeVisible();
  await expect(g.getByText('Presión tras pérdida (3 s)')).toHaveCount(0);
});

test('el editor de tarea enseña los 3 ejes del tipo y abre la comparación de tipos', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MPP', analysis: [analisis] });
  const A = await alumno(browser);
  await A.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();
  await expect(A.getByText('el mismo problema')).toBeVisible();

  await A.getByText('Tarea Estructurada').first().click();
  await expect(A.getByText('Diseñando: Tarea Estructurada')).toBeVisible();
  await expect(A.getByText('3v2 con finalización y reinicio')).toBeVisible();

  await A.getByRole('button', { name: 'comparar los 3 tipos' }).click();
  await expect(dialogo(A).getByText('Los 3 ejes')).toBeVisible();
});

test('Planning pide 3 tareas: sin competitiva en la app ni en la guía', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MPP', analysis: [analisis] });
  const A = await alumno(browser);
  await A.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();
  await expect(A.getByText('0/3')).toBeVisible();
  await expect(A.getByText('Completad las 3 tareas')).toBeVisible();
  await expect(A.getByText('Tarea Especial').first()).toBeVisible();
  await A.getByRole('button', { name: 'Guía', exact: true }).click();
  for (const t of ['Los 3 tipos de tarea', 'Errores y evaluación']) {
    await dialogo(A).getByRole('button', { name: t, exact: true }).click();
    await expect(dialogo(A).getByText(/ompetitiva/)).toHaveCount(0);
  }
  await expect(A.getByText(/ompetitiva/)).toHaveCount(0);
});

test('«Volver» de Fase 1 lleva al análisis y no deja la pantalla en blanco', async ({ browser }) => {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MPP' });
  const A = await alumno(browser);
  await A.getByRole('button', { name: 'Atrás' }).click();
  await expect(A.getByText('Fase 1: Contexto Táctico')).toBeVisible();
  await A.getByRole('button', { name: 'Volver al análisis' }).click();
  await expect(A.getByText('Fase 2: Anatomía del Problema')).toBeVisible();
});
