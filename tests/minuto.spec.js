// Minuto del vídeo en cada análisis: lo marcan los alumnos y el profesor salta a él al proyectar.
const { test, expect } = require('@playwright/test');
const { Backend, abrir, esperar, datosVacios, CLAVE_PROFESOR } = require('./helpers');

// YouTube falso: contesta al «listening» de la app con el segundo en que está el vídeo, como el de verdad
const YT_FALSO = `<!doctype html><html><body>vídeo<script>
  addEventListener('message', (e) => {
    let d; try { d = JSON.parse(e.data); } catch (x) { return; }
    if (d.event === 'listening') parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 83.4 } }), '*');
  });
</script></body></html>`;

test('los alumnos marcan el minuto del vídeo en cada análisis y saltan a él', async ({ browser }) => {
  const backend = new Backend();
  backend.seed('MINU0001', { ...datosVacios('Grupo'), momentId: 'MPP', videoUrl: 'https://youtu.be/AbCdEfGhIjK' });
  const a = await abrir(browser, backend, { codigo: 'MINU0001' });
  await a.context.route('https://www.youtube.com/embed/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: YT_FALSO }));
  const p = a.page;
  await p.reload();

  const video = p.locator('iframe[title="Vídeo a analizar"]');
  await expect(video).toHaveAttribute('src', /^https:\/\/www\.youtube\.com\/embed\/AbCdEfGhIjK\?enablejsapi=1/);

  const rellenar = async (problema) => {
    await p.locator('select').nth(0).selectOption({ index: 2 });
    await p.locator('select').nth(1).selectOption({ index: 1 });
    await p.getByPlaceholder('Ej: El apoyo se esconde...').fill(problema);
    await p.getByPlaceholder('Ej: El rival cierra pasillo...').fill('Causa');
    await p.getByPlaceholder('Ej: Desmarque de ruptura...').fill('Solución');
  };

  // 1) Con el botón: coge el segundo en que está el vídeo
  await rellenar('Se esconde el apoyo');
  await p.getByRole('button', { name: 'Marcar minuto actual (1:23)' }).click();
  await expect(p.getByLabel(/Minuto del vídeo/)).toHaveValue('1:23');
  await p.getByRole('button', { name: 'Añadir Análisis' }).click();
  await esperar(() => (backend.data('MINU0001').analysis || []).length === 1, { msg: 'análisis guardado' });
  expect(backend.data('MINU0001').analysis[0].minuto).toBe('1:23');

  // 2) Escrito a mano en otro formato: se guarda como m:ss; si no se entiende, no deja añadir
  await rellenar('Pierde la bola');
  await p.getByLabel(/Minuto del vídeo/).fill('nada');
  await expect(p.getByText('No se entiende el minuto. Escribidlo así: 1:25')).toBeVisible();
  await expect(p.getByRole('button', { name: 'Añadir Análisis' })).toBeDisabled();
  await p.getByLabel(/Minuto del vídeo/).fill('2m5s');
  await p.getByRole('button', { name: 'Añadir Análisis' }).click();
  await esperar(() => (backend.data('MINU0001').analysis || []).length === 2, { msg: 'segundo análisis' });
  expect(backend.data('MINU0001').analysis[1].minuto).toBe('2:05');

  // 3) Sin minuto sigue valiendo (es opcional)
  await rellenar('Sin minuto');
  await p.getByRole('button', { name: 'Añadir Análisis' }).click();
  await esperar(() => (backend.data('MINU0001').analysis || []).length === 3, { msg: 'tercer análisis' });
  expect(backend.data('MINU0001').analysis[2].minuto).toBe('');

  // 4) ▶ 2:05 pone el vídeo en ese punto
  await p.getByRole('button', { name: '▶ 2:05' }).click();
  await expect(video).toHaveAttribute('src', /start=125&autoplay=1/);
  await expect(p.getByRole('button', { name: /^▶/ })).toHaveCount(2);

  expect(a.errores).toEqual([]);
  await a.context.close();
});

test('el profesor salta al minuto marcado y el proyector arranca ahí', async ({ browser }) => {
  const backend = new Backend();
  const analisis = [
    { id: 1, situation: '2 vs 1', role: 'Portador', problem: 'Pierde la bola en la salida', cause: 'c', solution: 's', behavior: '', minuto: '1:25' },
    { id: 2, situation: '1 vs 1', role: 'Apoyo', problem: 'Sin minuto', cause: 'c', solution: 's', behavior: '' },
  ];
  backend.seed('PROF0001', { ...datosVacios('Los Tigres'), momentId: 'MPP', videoUrl: 'https://youtu.be/AbCdEfGhIjK', analysis: analisis }, { entregado: true });
  const { context, page, errores } = await abrir(browser, backend, { pagina: 'profesor.html' });
  await context.route('https://www.youtube.com/embed/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>vídeo</p>' }));
  await page.getByPlaceholder('Clave de profesor').fill(CLAVE_PROFESOR);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('row', { name: /Los Tigres/ }).getByRole('button', { name: 'Evaluar' }).click();
  const dlg = page.getByRole('dialog', { name: 'Evaluar exposición' });
  const [proy] = await Promise.all([context.waitForEvent('page'), dlg.getByRole('button', { name: 'Proyectar' }).click()]);
  await expect(proy.getByRole('heading', { name: 'Los Tigres' })).toBeVisible();

  await expect(dlg.getByText('Momentos que marcaron')).toBeVisible();
  await expect(dlg.getByRole('button', { name: /^▶/ })).toHaveCount(1);

  // Desde el análisis: va a la pestaña Vídeo y al minuto. En el portátil sin autoplay; en el proyector, con.
  await dlg.getByRole('tab', { name: /Análisis/ }).click();
  await dlg.getByRole('button', { name: '▶ 1:25' }).click();
  await expect(dlg.getByRole('tab', { name: 'Vídeo' })).toHaveAttribute('aria-selected', 'true');
  await expect(dlg.locator('iframe[title="Vídeo analizado"]')).toHaveAttribute('src', 'https://www.youtube.com/embed/AbCdEfGhIjK?start=85');
  await expect(proy.locator('iframe[title="Vídeo analizado"]')).toHaveAttribute('src', 'https://www.youtube.com/embed/AbCdEfGhIjK?start=85&autoplay=1');

  expect(errores).toEqual([]);
  await context.close();
});
