// Pomodoro: lógica pura (sin DOM). Todo el tiempo se calcula con timestamps
// absolutos (finEn), así que no importa si el navegador frena los intervalos
// cuando la pestaña queda en segundo plano.

export const FASES = ['foco', 'corto', 'largo'];
export const NOMBRES = { foco: 'Foco', corto: 'Descanso', largo: 'Descanso largo' };
export const AJUSTES_BASE = { foco: 25, corto: 5, largo: 15, cada: 4, auto: false, sonido: true };

const MIN = 60_000;
const entero = (v, min, max, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** Deja los ajustes dentro de rangos razonables. */
export function normalizarAjustes(a = {}) {
  const b = AJUSTES_BASE;
  return {
    foco: entero(a.foco, 1, 180, b.foco),
    corto: entero(a.corto, 1, 60, b.corto),
    largo: entero(a.largo, 1, 90, b.largo),
    cada: entero(a.cada, 1, 12, b.cada),
    auto: typeof a.auto === 'boolean' ? a.auto : b.auto,
    sonido: typeof a.sonido === 'boolean' ? a.sonido : b.sonido,
  };
}

/** Duración en ms de una fase. */
export function duracion(fase, ajustes) {
  const a = normalizarAjustes(ajustes);
  return (a[fase] ?? a.foco) * MIN;
}

/** Estado inicial: foco listo para arrancar. */
export function estadoInicial(ajustes) {
  return { fase: 'foco', enCiclo: 0, corriendo: false, finEn: null, restante: duracion('foco', ajustes) };
}

/**
 * Qué viene después de terminar `fase`. `enCiclo` = focos completados desde el último descanso largo.
 * Después de cada foco: descanso corto, salvo que se completen `cada` focos → descanso largo.
 */
export function siguiente(fase, enCiclo, ajustes) {
  const { cada } = normalizarAjustes(ajustes);
  if (fase === 'foco') {
    const hechos = enCiclo + 1;
    return hechos >= cada ? { fase: 'largo', enCiclo: hechos } : { fase: 'corto', enCiclo: hechos };
  }
  return { fase: 'foco', enCiclo: fase === 'largo' ? 0 : enCiclo };
}

/** Milisegundos que faltan, a partir de un instante `ahora`. */
export function restante(e, ahora) {
  if (e.corriendo && e.finEn != null) return Math.max(0, e.finEn - ahora);
  return Math.max(0, e.restante ?? 0);
}

export function iniciar(e, ahora) {
  if (e.corriendo) return e;
  return { ...e, corriendo: true, finEn: ahora + restante(e, ahora) };
}

export function pausar(e, ahora) {
  if (!e.corriendo) return e;
  return { ...e, corriendo: false, finEn: null, restante: restante(e, ahora) };
}

/** Vuelve la fase actual a su duración completa, sin correr. */
export function reiniciar(e, ajustes) {
  return { ...e, corriendo: false, finEn: null, restante: duracion(e.fase, ajustes) };
}

/** Salta a una fase concreta (pestañas). No toca el ciclo, salvo que vaya al descanso largo. */
export function irA(e, fase, ajustes) {
  return { ...e, fase, corriendo: false, finEn: null, restante: duracion(fase, ajustes) };
}

/**
 * Pone al día el estado: si el reloj ya pasó `finEn`, cierra la fase (y, con auto-arranque,
 * las siguientes que también hayan vencido). Devuelve el estado nuevo y las fases terminadas,
 * cada una con el instante en que terminó (`en`).
 */
export function alcanzar(e, ahora, ajustes) {
  const a = normalizarAjustes(ajustes);
  const terminadas = [];
  let s = e;
  let vueltas = 0;
  while (s.corriendo && s.finEn != null && s.finEn <= ahora && vueltas++ < 100) {
    terminadas.push({ fase: s.fase, en: s.finEn });
    const sig = siguiente(s.fase, s.enCiclo, a);
    const dur = duracion(sig.fase, a);
    s = a.auto
      ? { fase: sig.fase, enCiclo: sig.enCiclo, corriendo: true, finEn: s.finEn + dur, restante: dur }
      : { fase: sig.fase, enCiclo: sig.enCiclo, corriendo: false, finEn: null, restante: dur };
  }
  return { estado: s, terminadas };
}

/** Saltear la fase actual sin contarla como completada (un foco salteado no suma pomodoro). */
export function saltear(e, ajustes) {
  const sig = siguiente(e.fase, e.enCiclo, ajustes);
  const enCiclo = e.fase === 'foco' ? e.enCiclo : sig.enCiclo;
  return { fase: sig.fase, enCiclo, corriendo: false, finEn: null, restante: duracion(sig.fase, ajustes) };
}

/** "25:00", "04:59", "1:30:00". Redondea para arriba: nunca muestra 00:00 si falta algo. */
export function formatearTiempo(ms) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const dd = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${dd(m)}:${dd(s)}` : `${dd(m)}:${dd(s)}`;
}

/** Texto para la pestaña del navegador. */
export function tituloPestana(e, ahora) {
  const t = formatearTiempo(restante(e, ahora));
  const marca = e.corriendo ? '' : 'Pausa · ';
  return `${marca}${t} ${e.fase === 'foco' ? 'Foco' : 'Descanso'} · Pomodoro`;
}

/** Fecha local como "AAAA-MM-DD". */
export function claveDia(fecha) {
  const d = new Date(fecha);
  const dd = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dd(d.getMonth() + 1)}-${dd(d.getDate())}`;
}

/** Suma un pomodoro al día del instante `en`. Guarda solo los últimos `dias` días. */
export function registrar(historial, en, dias = 30) {
  const h = { ...(historial || {}) };
  const k = claveDia(en);
  h[k] = (h[k] || 0) + 1;
  const claves = Object.keys(h).sort();
  for (const viejo of claves.slice(0, Math.max(0, claves.length - dias))) delete h[viejo];
  return h;
}

export function contarDia(historial, fecha) {
  return (historial || {})[claveDia(fecha)] || 0;
}

// ---------- tareas ----------

export function agregarTarea(tareas, texto, id) {
  const t = String(texto ?? '').trim().slice(0, 80);
  if (!t) return tareas;
  return [...tareas, { id, texto: t, hecha: false, pomos: 0 }];
}

export function alternarTarea(tareas, id) {
  return tareas.map((t) => (t.id === id ? { ...t, hecha: !t.hecha } : t));
}

export function quitarTarea(tareas, id) {
  return tareas.filter((t) => t.id !== id);
}

/** Mueve una tarea un lugar arriba (-1) o abajo (+1). */
export function moverTarea(tareas, id, delta) {
  const i = tareas.findIndex((t) => t.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= tareas.length) return tareas;
  const r = [...tareas];
  [r[i], r[j]] = [r[j], r[i]];
  return r;
}

/** La tarea en curso es la primera sin terminar. */
export function tareaActual(tareas) {
  return tareas.find((t) => !t.hecha) ?? null;
}

/** Al terminar un foco, se lo anota a la tarea en curso. */
export function sumarPomoATareaActual(tareas) {
  const actual = tareaActual(tareas);
  if (!actual) return tareas;
  return tareas.map((t) => (t.id === actual.id ? { ...t, pomos: t.pomos + 1 } : t));
}

export function limpiarHechas(tareas) {
  return tareas.filter((t) => !t.hecha);
}
