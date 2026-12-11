// Temporizadores de cocina: lógica pura (sin DOM).
// Todo se calcula con marcas de tiempo absolutas (ms desde epoch), así el
// conteo no se atrasa aunque el navegador frene los intervalos en segundo plano.

export const SEG = 1000;
export const MIN = 60 * SEG;
export const HORA = 60 * MIN;
export const MAX_DURACION = 24 * HORA;
export const MAX_NOMBRE = 30;

export const PRESETS_INICIALES = [
  { nombre: 'Huevo duro', ms: 10 * MIN },
  { nombre: 'Huevo pasado por agua', ms: 6 * MIN },
  { nombre: 'Fideos', ms: 9 * MIN },
  { nombre: 'Arroz', ms: 18 * MIN },
  { nombre: 'Horno', ms: 40 * MIN },
  { nombre: 'Té', ms: 4 * MIN },
];

/**
 * Interpreta lo que escribe la persona y devuelve milisegundos (o null).
 *  "10" → 10 min · "1:30" → 1 min 30 s · "1:20:00" → 1 h 20 min
 *  "45s" · "1h20" · "1 h 20 min" · "2,5" → 2 min 30 s
 */
export function parsearDuracion(texto) {
  const t = String(texto ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!t) return null;
  let ms = null;

  if (/^\d+(?::\d{1,2}){1,2}$/.test(t)) {
    const partes = t.split(':').map(Number);
    if (partes.slice(1).some((p) => p >= 60)) return null;
    const [a, b, c] = partes;
    ms = partes.length === 2 ? a * MIN + b * SEG : a * HORA + b * MIN + c * SEG;
  } else if (/^\d+([.,]\d+)?$/.test(t)) {
    ms = Math.round(parseFloat(t.replace(',', '.')) * MIN);
  } else {
    const re = /(\d+(?:[.,]\d+)?) ?(horas|hora|hs|h|minutos|minuto|mins|min|m|'|segundos|segundo|segs|seg|s|")?/g;
    const limpio = t.replace(/ /g, '');
    let total = 0;
    let consumido = '';
    let m;
    let ultimaUnidad = null;
    while ((m = re.exec(limpio)) && m[0]) {
      consumido += m[0];
      const n = parseFloat(m[1].replace(',', '.'));
      let u = m[2];
      if (!u) u = ultimaUnidad === 'h' ? 'm' : ultimaUnidad === 'm' ? 's' : null;
      else u = u[0] === 'h' ? 'h' : u[0] === 'm' || u === "'" ? 'm' : 's';
      if (!u) return null;
      total += n * (u === 'h' ? HORA : u === 'm' ? MIN : SEG);
      ultimaUnidad = u;
    }
    if (consumido !== limpio) return null;
    ms = Math.round(total);
  }
  if (!Number.isFinite(ms) || ms < SEG || ms > MAX_DURACION) return null;
  return ms;
}

/** "9:05", "1:02:03". Redondea hacia arriba: con 0,4 s restantes muestra 0:01. */
export function formatearTiempo(ms) {
  const s = Math.max(0, Math.ceil(ms / SEG));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Etiqueta corta para presets: "10 min", "1 h 20 min", "45 s", "2 min 30 s". */
export function describirDuracion(ms) {
  const s = Math.round(ms / SEG);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const partes = [];
  if (h) partes.push(`${h} h`);
  if (m) partes.push(`${m} min`);
  if (r) partes.push(`${r} s`);
  return partes.join(' ') || '0 s';
}

/** Para editar: 600000 → "10", 90000 → "1:30", 4800000 → "1:20:00". */
export function duracionEditable(ms) {
  const s = Math.round(ms / SEG);
  if (s % 60 === 0 && s < 3600) return String(s / 60);
  return formatearTiempo(ms);
}

export function limpiarNombre(nombre) {
  return String(nombre ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE);
}

/** Si ya hay un "Fideos", el nuevo se llama "Fideos 2" (y así). */
export function nombreUnico(nombre, existentes) {
  const base = limpiarNombre(nombre) || 'Temporizador';
  const usados = new Set(existentes.map((n) => n.toLowerCase()));
  if (!usados.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const cand = `${base} ${i}`;
    if (!usados.has(cand.toLowerCase())) return cand;
  }
}

// ---------- temporizadores ----------
// Forma: { id, nombre, duracion, finEn, pausaRestante, avisado }
//  - corriendo: finEn = número, pausaRestante = null
//  - pausado:   finEn = null,   pausaRestante = ms que faltaban

export function crear({ id, nombre, ms, ahora }) {
  return { id, nombre: limpiarNombre(nombre) || 'Temporizador', duracion: ms, finEn: ahora + ms, pausaRestante: null, avisado: false, duracionOriginal: ms };
}

export function restante(t, ahora) {
  if (t.finEn == null) return Math.max(0, t.pausaRestante ?? 0);
  return Math.max(0, t.finEn - ahora);
}

export function estado(t, ahora) {
  if (t.finEn == null) return 'pausado';
  return t.finEn <= ahora ? 'listo' : 'corriendo';
}

/** Fracción que falta (1 = recién arranca, 0 = terminado). */
export function fraccion(t, ahora) {
  if (!t.duracion) return 0;
  return Math.min(1, Math.max(0, restante(t, ahora) / t.duracion));
}

export function pausar(t, ahora) {
  if (estado(t, ahora) !== 'corriendo') return t;
  return { ...t, finEn: null, pausaRestante: t.finEn - ahora };
}

export function reanudar(t, ahora) {
  if (t.finEn != null) return t;
  return { ...t, finEn: ahora + (t.pausaRestante ?? 0), pausaRestante: null };
}

/** Suma tiempo. Si ya había sonado, vuelve a correr desde ahora con ese extra. */
export function sumar(t, ms, ahora) {
  const st = estado(t, ahora);
  if (st === 'pausado') return { ...t, pausaRestante: t.pausaRestante + ms, duracion: t.duracion + ms };
  if (st === 'listo') return { ...t, finEn: ahora + ms, duracion: ms, avisado: false };
  return { ...t, finEn: t.finEn + ms, duracion: t.duracion + ms };
}

/** Vuelve a la duración original del preset y arranca de nuevo. */
export function reiniciar(t, ahora, ms = t.duracionOriginal ?? t.duracion) {
  return { ...t, finEn: ahora + ms, pausaRestante: null, duracion: ms, avisado: false };
}

/** Los que terminaron y todavía no avisaron (para disparar la alarma una sola vez). */
export function recienTerminados(timers, ahora) {
  return timers.filter((t) => !t.avisado && estado(t, ahora) === 'listo');
}

/** Orden en pantalla: primero los que suenan, después por lo que falta; pausados al final. */
export function ordenar(timers, ahora) {
  const peso = { listo: 0, corriendo: 1, pausado: 2 };
  return [...timers].sort((a, b) => {
    const ea = estado(a, ahora);
    const eb = estado(b, ahora);
    if (ea !== eb) return peso[ea] - peso[eb];
    if (ea === 'listo') return a.finEn - b.finEn;
    return restante(a, ahora) - restante(b, ahora);
  });
}

/** Título de la pestaña: avisa lo que está sonando o lo que termina primero. */
export function tituloPestana(timers, ahora, base = 'Temporizadores de cocina') {
  const listos = timers.filter((t) => estado(t, ahora) === 'listo');
  if (listos.length === 1) return `¡Listo: ${listos[0].nombre}!`;
  if (listos.length > 1) return `¡${listos.length} listos! ${listos.map((t) => t.nombre).join(', ')}`;
  const corriendo = timers.filter((t) => estado(t, ahora) === 'corriendo');
  if (!corriendo.length) return base;
  const prox = ordenar(corriendo, ahora)[0];
  return `${formatearTiempo(restante(prox, ahora))} ${prox.nombre}`;
}

// ---------- persistencia ----------

const esNum = (n) => typeof n === 'number' && Number.isFinite(n);

/** Valida lo que viene de localStorage; descarta lo roto sin romper la app. */
export function validarTimers(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter(
      (t) =>
        t &&
        typeof t.id === 'string' &&
        esNum(t.duracion) &&
        t.duracion > 0 &&
        (esNum(t.finEn) || (t.finEn == null && esNum(t.pausaRestante))),
    )
    .slice(0, 30)
    .map((t) => ({
      id: t.id,
      nombre: limpiarNombre(t.nombre) || 'Temporizador',
      duracion: t.duracion,
      duracionOriginal: esNum(t.duracionOriginal) ? t.duracionOriginal : t.duracion,
      finEn: esNum(t.finEn) ? t.finEn : null,
      pausaRestante: esNum(t.finEn) ? null : t.pausaRestante,
      avisado: !!t.avisado,
    }));
}

export function validarPresets(lista) {
  if (!Array.isArray(lista)) return PRESETS_INICIALES.map((p) => ({ ...p }));
  return lista
    .filter((p) => p && esNum(p.ms) && p.ms >= SEG && p.ms <= MAX_DURACION && limpiarNombre(p.nombre))
    .slice(0, 24)
    .map((p) => ({ nombre: limpiarNombre(p.nombre), ms: Math.round(p.ms) }));
}
