// "Servidor" falso para los tests: grupos en memoria + reenvío del canal de tiempo real.
// Imita las RPC de supabase/schema.sql (mismos nombres, mismos errores).
const fs = require('fs');
const path = require('path');

const APP_DIR = process.env.APP_DIR ? path.resolve(process.env.APP_DIR) : path.resolve(__dirname, '..');
const ORIGIN = 'http://lab.test';
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const CLAVE_PROFESOR = 'clave-test';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));

const datosVacios = (nombre) => ({
  groupName: nombre, momentId: '', members: [], customBehaviors: [], analysis: [],
  tasks: { DIRIGIDA: null, ESTRUCTURADA: null, ESPECIAL: null, COMPETITIVA: null },
});

const tarea = (tipo) => ({
  objective: `Objetivo ${tipo}`, space: '20x20', players: '4v4', rules: 'Reglas',
  progression: '', regression: '', adaptMD4: '', adaptMD3: '', image: null,
  linkedAnalysisIds: [1], // como las que guarda «Finalizar»: sin problema vinculado la tarea cuenta como a medias
});

class Backend {
  constructor({ latency = 40 } = {}) {
    this.latency = latency;      // ms por RPC y por mensaje de tiempo real, para que haya carreras como en la red
    this.grupos = {};
    this.saves = [];             // historial de guardar_grupo aceptados
    this.subs = [];              // { page, name }
  }

  seed(codigo, data, { entregado = false } = {}) {
    this.grupos[codigo] = { codigo, nombre_grupo: data.groupName || codigo, data: clone(data), entregado, entregado_at: null, updated_at: new Date().toISOString() };
  }

  data(codigo) { return this.grupos[codigo] && this.grupos[codigo].data; }

  rpc(fn, a) {
    const ok = (data) => ({ data, error: null });
    const err = (message) => ({ data: null, error: { message } });
    const g = a && a.p_codigo ? this.grupos[String(a.p_codigo).trim().toUpperCase()] : null;
    const now = new Date().toISOString();
    switch (fn) {
      case 'cargar_grupo':
        return ok(g ? [{ nombre_grupo: g.nombre_grupo, data: clone(g.data), entregado: g.entregado, updated_at: g.updated_at }] : []);
      case 'guardar_grupo':
        if (!g) return err('CODIGO_INVALIDO');
        if (g.entregado) return err('YA_ENTREGADO');
        g.data = clone(a.p_data); g.updated_at = now;
        this.saves.push({ codigo: g.codigo, data: clone(a.p_data), at: Date.now() });
        return ok(now);
      case 'entregar_grupo':
        if (!g || g.entregado) return err('NO_ENTREGABLE');
        g.entregado = true; g.entregado_at = now; g.updated_at = now;
        return ok(now);
      case 'crear_grupo': {
        if (String(a.p_codigo_clase).trim().toUpperCase() !== 'CLASE26') return err('CLASE_INVALIDA');
        const codigo = 'NUEVO' + String(Object.keys(this.grupos).length).padStart(3, '0');
        this.seed(codigo, datosVacios(a.p_nombre.trim()));
        return ok(codigo);
      }
      case 'profesor_listar':
        if (a.p_clave !== CLAVE_PROFESOR) return err('CLAVE_INVALIDA');
        return ok(Object.values(this.grupos).map(({ codigo, nombre_grupo, entregado, entregado_at, updated_at }) => ({ codigo, nombre_grupo, entregado, entregado_at, updated_at })));
      case 'profesor_obtener':
        if (a.p_clave !== CLAVE_PROFESOR) return err('CLAVE_INVALIDA');
        return ok(g ? [clone(g)] : []);
      default:
        return err('RPC_DESCONOCIDA ' + fn);
    }
  }
}

// Abre la app en un contexto propio (localStorage propio = otro alumno / otro dispositivo)
async function abrir(browser, backend, { codigo, pagina = 'index.html' } = {}) {
  const context = await browser.newContext();
  await context.addInitScript(MOCK);
  if (codigo) await context.addInitScript((c) => localStorage.setItem('hockey_lab_codigo_v4', c), codigo);

  // supabase-js real fuera: el falso ya está en window.supabase
  await context.route(/supabase-js/, r => r.abort());
  await context.route(ORIGIN + '/**', async (r) => {
    const rel = decodeURIComponent(new URL(r.request().url()).pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.join(APP_DIR, rel);
    if (!file.startsWith(APP_DIR) || !fs.existsSync(file)) return r.fulfill({ status: 404, body: 'no' });
    return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file) });
  });

  await context.exposeBinding('__sbRpc', async (_src, fn, args) => { await sleep(backend.latency); return backend.rpc(fn, args); });
  await context.exposeBinding('__sbSubscribe', (src, name) => { backend.subs.push({ page: src.page, name }); });
  await context.exposeBinding('__sbUnsubscribe', (src, name) => { backend.subs = backend.subs.filter(s => !(s.page === src.page && s.name === name)); });
  await context.exposeBinding('__sbBroadcast', (src, name, event, payload) => {
    for (const s of backend.subs) {
      if (s.name !== name || s.page === src.page) continue;
      setTimeout(() => { s.page.evaluate(([n, e, p]) => window.__sbDeliver(n, e, p), [name, event, payload]).catch(() => {}); }, backend.latency);
    }
  });

  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  const errores = [];
  page.on('pageerror', e => errores.push(String(e)));
  await page.goto(`${ORIGIN}/${pagina}`);
  return { context, page, errores };
}

// Espera hasta que la condición sobre el backend se cumpla (o falla con el estado real)
async function esperar(cond, { timeout = 5000, msg = 'condición' } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (cond()) return; await sleep(50); }
  throw new Error('No se cumplió: ' + msg);
}

module.exports = { Backend, abrir, esperar, sleep, datosVacios, tarea, APP_DIR, CLAVE_PROFESOR };
