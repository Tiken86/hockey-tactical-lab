// Pizarra del editor de tarea: colocar fichas, dibujar flechas, mover, deshacer, borrar y guardar como imagen + dibujo editable.
const { test, expect } = require('@playwright/test');
const { Backend, abrir, esperar, datosVacios } = require('./helpers');

const COD = 'TEST0004';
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

async function editorDirigida(browser) {
  backend.seed(COD, { ...datosVacios('Grupo'), momentId: 'MPP', analysis: [analisis] });
  const a = await abrir(browser, backend, { codigo: COD });
  abiertos.push(a);
  const p = a.page;
  await p.getByRole('button', { name: 'Ir al Diseño de Tareas' }).click();
  await p.getByText('Tarea Dirigida').first().click();
  await expect(p.getByText('Diseñando: Tarea Dirigida')).toBeVisible();
  return p;
}

const pizarra = (p) => p.getByRole('dialog', { name: 'Pizarra' });
const herramienta = (p, nombre) => pizarra(p).getByRole('button', { name: nombre, exact: true });

// Punto relativo (0-1) dentro del svg de la pizarra
async function en(p, fx, fy) {
  const box = await pizarra(p).locator('svg').last().boundingBox();
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}
async function tocar(p, fx, fy) { const q = await en(p, fx, fy); await p.mouse.click(q.x, q.y); }
async function arrastrar(p, [fx1, fy1], [fx2, fy2]) {
  const a = await en(p, fx1, fy1); const b = await en(p, fx2, fy2);
  await p.mouse.move(a.x, a.y); await p.mouse.down();
  await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await p.mouse.move(b.x, b.y, { steps: 4 }); await p.mouse.up();
}
const nElementos = (p) => pizarra(p).locator('svg [data-id]').count();

test('dibujar y guardar: la tarea lleva imagen JPEG y el dibujo editable', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  await expect(pizarra(p)).toBeVisible();

  await herramienta(p, 'Atacante').click();
  await tocar(p, 0.3, 0.4); await tocar(p, 0.5, 0.3); await tocar(p, 0.6, 0.6);
  await herramienta(p, 'Defensor').click();
  await tocar(p, 0.45, 0.5);
  await herramienta(p, 'Bola').click();
  await tocar(p, 0.33, 0.43);
  await herramienta(p, 'Pase').click();
  await arrastrar(p, [0.3, 0.4], [0.5, 0.3]);
  await herramienta(p, 'Conducción').click();
  await arrastrar(p, [0.5, 0.3], [0.7, 0.2]);
  await herramienta(p, 'Desplazamiento').click();
  await arrastrar(p, [0.6, 0.6], [0.75, 0.45]);
  await herramienta(p, 'Zona').click();
  await arrastrar(p, [0.15, 0.15], [0.85, 0.8]);
  expect(await nElementos(p)).toBe(9);
  await expect(pizarra(p).locator('svg text', { hasText: '3' })).toHaveCount(1); // atacantes numerados 1, 2, 3

  await pizarra(p).getByRole('button', { name: 'Guardar dibujo' }).click();
  await expect(pizarra(p)).toHaveCount(0);
  await expect(p.getByAltText('Diagrama')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);

  await p.getByPlaceholder('Ej: Mejorar la salida de 4...').fill('Objetivo');
  await p.getByPlaceholder('Desarrollo de la tarea y reglas...').fill('Reglas');
  await p.getByText('Problema', { exact: true }).click();
  await p.getByRole('button', { name: /Finalizar y Guardar Tarea/ }).click();

  await esperar(() => backend.data(COD).tasks.DIRIGIDA, { msg: 'tarea guardada' });
  const t = backend.data(COD).tasks.DIRIGIDA;
  expect(t.image).toMatch(/^data:image\/jpeg;base64,/);
  expect(t.image.length).toBeLessThan(400000);
  expect(t.diagram.vista).toBe('medio');
  expect(t.diagram.elementos.map(e => e.tipo).sort()).toEqual(['atk', 'atk', 'atk', 'bola', 'conduccion', 'def', 'mov', 'pase', 'zona']);
});

test('editar: el dibujo vuelve, se mueve, se deshace y se borra', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  await herramienta(p, 'Atacante').click();
  await tocar(p, 0.3, 0.3); await tocar(p, 0.6, 0.6);
  await pizarra(p).getByRole('button', { name: 'Guardar dibujo' }).click();

  await p.getByRole('button', { name: 'Editar dibujo' }).click();
  expect(await nElementos(p)).toBe(2);

  await herramienta(p, 'Mover').click();
  const ficha = pizarra(p).locator('svg [data-id]').first();
  const antes = await ficha.locator('circle').first().getAttribute('cx');
  await arrastrar(p, [0.3, 0.3], [0.5, 0.8]);
  const despues = await ficha.locator('circle').first().getAttribute('cx');
  expect(Number(despues)).toBeGreaterThan(Number(antes));

  await pizarra(p).getByRole('button', { name: 'Deshacer' }).click();
  expect(await ficha.locator('circle').first().getAttribute('cx')).toBe(antes);

  await tocar(p, 0.6, 0.6);
  await pizarra(p).getByRole('button', { name: 'Eliminar' }).click();
  expect(await nElementos(p)).toBe(1);

  await pizarra(p).getByRole('button', { name: 'Campo entero' }).click();
  await pizarra(p).getByRole('button', { name: 'Espacio libre' }).click();
  await pizarra(p).getByRole('button', { name: 'Cancelar' }).click(); // confirm se acepta solo
  await expect(pizarra(p)).toHaveCount(0);
});

test('color de lo nuevo y de lo seleccionado, y tamaño de todo el dibujo', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  const color = (n) => pizarra(p).getByRole('group', { name: 'Color' }).getByRole('button', { name: n, exact: true });

  await herramienta(p, 'Cono').click();
  await color('Azul').click();
  await tocar(p, 0.3, 0.3);
  const cono = pizarra(p).locator('svg [data-id] polygon').first();
  await expect(cono).toHaveAttribute('fill', '#2563EB');

  await herramienta(p, 'Atacante').click(); // al cambiar de herramienta vuelve el color de cada tipo
  await tocar(p, 0.6, 0.6);
  const ficha = pizarra(p).locator('svg [data-id]').nth(1).locator('circle').nth(1);
  await expect(ficha).toHaveAttribute('fill', '#D94650');

  await herramienta(p, 'Mover').click();
  await tocar(p, 0.3, 0.3);
  await color('Amarillo neón').click();
  await expect(cono).toHaveAttribute('fill', '#fcff2e');

  const r0 = Number(await ficha.getAttribute('r'));
  await pizarra(p).getByRole('button', { name: 'Más grande' }).click();
  expect(Number(await ficha.getAttribute('r'))).toBeGreaterThan(r0);
  await pizarra(p).getByRole('button', { name: 'Más pequeño' }).click();
  await pizarra(p).getByRole('button', { name: 'Más pequeño' }).click();
  expect(Number(await ficha.getAttribute('r'))).toBeLessThan(r0);

  await pizarra(p).getByRole('button', { name: 'Guardar dibujo' }).click();
  await p.getByRole('button', { name: 'Editar dibujo' }).click();
  await expect(cono).toHaveAttribute('fill', '#fcff2e');
  expect(Number(await ficha.getAttribute('r'))).toBeLessThan(r0); // el tamaño se guarda con el dibujo
});

test('llevar un elemento al fondo o al frente', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  await herramienta(p, 'Atacante').click();
  await tocar(p, 0.5, 0.5);
  await herramienta(p, 'Zona').click();
  await arrastrar(p, [0.3, 0.3], [0.7, 0.7]); // la zona queda encima del atacante
  const orden = () => pizarra(p).locator('svg [data-id]').evaluateAll(n => n.map(x => x.tagName.toLowerCase()));
  expect(await orden()).toEqual(['g', 'rect']);

  await herramienta(p, 'Mover').click();
  await tocar(p, 0.35, 0.35);
  await pizarra(p).getByRole('button', { name: 'Al fondo' }).click();
  expect(await orden()).toEqual(['rect', 'g']);
  await pizarra(p).getByRole('button', { name: 'Al frente' }).click();
  expect(await orden()).toEqual(['g', 'rect']);
});

test('el dibujo se guarda en el grupo aunque falten campos, y la tarea queda a medias', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  await herramienta(p, 'Cono').click();
  await tocar(p, 0.5, 0.5);
  await pizarra(p).getByRole('button', { name: 'Guardar dibujo' }).click();

  // Sin objetivo, reglas ni problema: antes no llegaba nada al grupo
  await esperar(() => backend.data(COD).tasks.DIRIGIDA && backend.data(COD).tasks.DIRIGIDA.diagram, { msg: 'dibujo autoguardado' });
  expect(backend.data(COD).tasks.DIRIGIDA.image).toMatch(/^data:image\/jpeg;base64,/);
  await expect(p.getByText('objetivo, reglas, problema que ataca')).toBeVisible();

  await p.getByPlaceholder('Ej: Mejorar la salida de 4...').fill('Objetivo a medias');
  await p.getByRole('button', { name: 'Volver a las tareas' }).click(); // sale antes del autoguardado: se manda igual
  await esperar(() => backend.data(COD).tasks.DIRIGIDA.objective === 'Objetivo a medias', { msg: 'pendiente guardado al salir' });
  await expect(p.getByText('A medias: falta reglas, problema que ataca')).toBeVisible();
  await expect(p.getByText('¡Diseñada!')).toHaveCount(0);

  // Al volver a entrar, el dibujo sigue ahí
  await p.getByText('Tarea Dirigida').first().click();
  await expect(p.getByRole('button', { name: 'Editar dibujo' })).toBeVisible();
  await expect(p.getByPlaceholder('Ej: Mejorar la salida de 4...')).toHaveValue('Objetivo a medias');
});

test('subir foto después de dibujar sustituye el dibujo', async ({ browser }) => {
  const p = await editorDirigida(browser);
  await p.getByRole('button', { name: 'Dibujar en la pizarra' }).click();
  await herramienta(p, 'Cono').click();
  await tocar(p, 0.5, 0.5);
  await pizarra(p).getByRole('button', { name: 'Guardar dibujo' }).click();
  await expect(p.getByRole('button', { name: 'Editar dibujo' })).toBeVisible();

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.locator('input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png });
  await expect(p.getByRole('button', { name: 'Dibujar en la pizarra' })).toBeVisible();
  await expect(p.getByText('Es una foto: si dibujáis en la pizarra, la sustituye.')).toBeVisible();
});
