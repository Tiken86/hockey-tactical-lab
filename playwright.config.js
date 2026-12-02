// Tests sin tocar el Supabase real: tests/mock-supabase.js lo sustituye en el navegador.
// Necesitan internet (React, Babel y Tailwind salen del CDN, igual que en clase).
// APP_DIR=<carpeta> permite pasar los mismos tests a otra versión de la app.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  reporter: 'list',
  use: { channel: 'chrome', headless: true },
});
