// Supabase falso para los tests: se inyecta antes que la app (addInitScript).
// Las RPC y el canal de tiempo real se reenvían al proceso de Node (helpers.js),
// que guarda los grupos en memoria y hace de "servidor" entre pestañas.
(() => {
  const channels = {};

  const makeChannel = (name) => {
    const handlers = [];
    const ch = {
      on(type, filter, cb) { handlers.push({ type, event: filter && filter.event, cb }); return ch; },
      subscribe(cb) {
        channels[name] = ch;
        window.__sbSubscribe(name);
        setTimeout(() => cb && cb('SUBSCRIBED'), 0);
        return ch;
      },
      send(msg) { window.__sbBroadcast(name, msg.event, msg.payload); return Promise.resolve('ok'); },
      track() { return Promise.resolve('ok'); },
      presenceState() { return {}; },
      _deliver(event, payload) {
        handlers.filter(h => h.type === 'broadcast' && h.event === event).forEach(h => h.cb({ payload }));
      },
      _name: name,
    };
    return ch;
  };

  const client = {
    rpc: (fn, args) => window.__sbRpc(fn, args),
    channel: (name) => makeChannel(name),
    removeChannel: (ch) => { if (ch && channels[ch._name] === ch) delete channels[ch._name]; window.__sbUnsubscribe(ch && ch._name); },
  };

  window.__sbDeliver = (name, event, payload) => { const ch = channels[name]; if (ch) ch._deliver(event, payload); };

  // No escribible: si el supabase-js real llegara a cargar, no puede sustituir al falso
  Object.defineProperty(window, 'supabase', { value: { createClient: () => client }, writable: false, configurable: false });
})();
