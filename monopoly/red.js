// Capa de red: Supabase (tiempo real) o, con ?local=1, un backend en el navegador
// (localStorage + BroadcastChannel) para probar sin internet entre pestañas.

const SUPABASE_URL = 'https://zroavleulcjysfinydof.supabase.co';
const SUPABASE_KEY = 'sb_publishable__95DkKasKyjbOIl9NM4_kg_mzstUOIi'; // clave pública (solo lectura + funciones permitidas)
const TABLA = 'monopoly_partidas';

export function crearRed({ local = false } = {}) {
  return local ? redLocal() : redSupabase();
}

function redSupabase() {
  if (!window.supabase?.createClient) throw new Error('No cargó la librería de Supabase');
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return {
    async cargar(codigo) {
      const { data, error } = await sb.from(TABLA).select('estado, version').eq('codigo', codigo).maybeSingle();
      if (error) throw new Error('No me pude conectar. Revisá internet.');
      return data;
    },
    async crear(codigo, estado) {
      const { data, error } = await sb.rpc('monopoly_crear', { p_codigo: codigo, p_estado: estado });
      if (error) throw new Error('No pude crear la partida. Revisá internet.');
      return data === true;
    },
    async guardar(codigo, version, estado) {
      const { data, error } = await sb.rpc('monopoly_guardar', { p_codigo: codigo, p_version: version, p_estado: estado });
      if (error) throw new Error('No se pudo guardar. Revisá internet.');
      return data ?? null;
    },
    async borrar(codigo) {
      const { error } = await sb.rpc('monopoly_borrar', { p_codigo: codigo });
      if (error) throw new Error('No se pudo borrar la partida');
    },
    suscribir(codigo, alCambiar, alEstado) {
      const canal = sb
        .channel(`monopoly-${codigo}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: TABLA, filter: `codigo=eq.${codigo}` }, (p) => {
          if (p.new?.estado) alCambiar({ estado: p.new.estado, version: p.new.version });
        })
        .subscribe((s) => alEstado?.(s === 'SUBSCRIBED' ? 'ok' : s === 'CLOSED' ? 'off' : 'reconectando'));
      return () => sb.removeChannel(canal);
    },
  };
}

function redLocal() {
  const clave = (c) => `monopoly-db:${c}`;
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('monopoly-db') : null;
  const leer = (c) => JSON.parse(localStorage.getItem(clave(c)) || 'null');
  const espera = () => new Promise((r) => setTimeout(r, 30));
  return {
    async cargar(codigo) {
      await espera();
      return leer(codigo);
    },
    async crear(codigo, estado) {
      await espera();
      if (leer(codigo)) return false;
      localStorage.setItem(clave(codigo), JSON.stringify({ estado, version: 1 }));
      return true;
    },
    async guardar(codigo, version, estado) {
      await espera();
      const fila = leer(codigo);
      if (!fila || fila.version !== version) return null;
      const nueva = { estado, version: version + 1 };
      localStorage.setItem(clave(codigo), JSON.stringify(nueva));
      bc?.postMessage({ codigo, ...nueva });
      return nueva.version;
    },
    async borrar(codigo) {
      await espera();
      if (leer(codigo)?.estado?.terminada) localStorage.removeItem(clave(codigo));
    },
    suscribir(codigo, alCambiar, alEstado) {
      const fn = (ev) => ev.data?.codigo === codigo && alCambiar({ estado: ev.data.estado, version: ev.data.version });
      bc?.addEventListener('message', fn);
      setTimeout(() => alEstado?.('ok'), 0);
      return () => bc?.removeEventListener('message', fn);
    },
  };
}
