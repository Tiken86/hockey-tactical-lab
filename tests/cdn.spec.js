// Librerías de CDN con versión exacta y su hash (SRI) correcto. Si un CDN sin versión cambia de
// mayor el día de clase, la app deja de cargar; y un hash mal copiado bloquea el script.
const { test, expect } = require('@playwright/test');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { APP_DIR } = require('./helpers');

const PAGINAS = ['index.html', 'profesor.html'];
const scripts = (html) => [...html.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)]
  .map(m => ({ src: m[2], attrs: m[1] + m[3] }));

for (const pagina of PAGINAS) {
  test(`${pagina}: todos los scripts externos llevan versión exacta`, () => {
    const html = fs.readFileSync(path.join(APP_DIR, pagina), 'utf8');
    const ext = scripts(html).filter(s => /^https?:/.test(s.src));
    expect(ext.length).toBeGreaterThan(0);
    for (const s of ext) {
      expect(s.src, 'versión x.y.z en la URL').toMatch(/(@|\/)\d+\.\d+\.\d+(\/|$)/);
    }
  });

  test(`${pagina}: los hashes SRI coinciden con lo que sirve el CDN`, async ({ request }) => {
    const html = fs.readFileSync(path.join(APP_DIR, pagina), 'utf8');
    const conSri = scripts(html).filter(s => /integrity="/.test(s.attrs));
    expect(conSri.length).toBeGreaterThanOrEqual(4);
    for (const s of conSri) {
      expect(s.attrs, 'SRI necesita crossorigin').toMatch(/crossorigin="anonymous"/);
      const esperado = s.attrs.match(/integrity="([^"]+)"/)[1];
      const res = await request.get(s.src);
      expect(res.ok(), s.src).toBeTruthy();
      const real = 'sha384-' + crypto.createHash('sha384').update(await res.body()).digest('base64');
      expect(real, s.src).toBe(esperado);
    }
  });
}

test('las dos páginas tienen las mismas versiones', () => {
  const [a, b] = PAGINAS.map(p => scripts(fs.readFileSync(path.join(APP_DIR, p), 'utf8')).map(s => s.src + s.attrs).sort());
  expect(a).toEqual(b);
});
