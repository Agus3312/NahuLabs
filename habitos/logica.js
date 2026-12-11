// Hábitos de la semana: lógica pura (sin DOM). Fechas como claves locales "AAAA-MM-DD".

export const VERSION = 1;
export const MAX_NOMBRE = 40;
const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const RE_CLAVE = /^(\d{4})-(\d{2})-(\d{2})$/;

const dos = (n) => String(n).padStart(2, '0');

/** Date (hora local) -> "AAAA-MM-DD". */
export function clave(fecha) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** "AAAA-MM-DD" -> Date a las 12:00 locales (evita saltos por cambio de horario). */
export function aFecha(c) {
  const m = RE_CLAVE.exec(c);
  if (!m) return null;
  const f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return clave(f) === c ? f : null;
}

export const esClaveValida = (c) => typeof c === 'string' && aFecha(c) !== null;

export function sumarDias(c, n) {
  const f = aFecha(c);
  f.setDate(f.getDate() + n);
  return clave(f);
}

/** Lunes de la semana que contiene la fecha. */
export function inicioSemana(c) {
  const dia = (aFecha(c).getDay() + 6) % 7; // lunes = 0
  return sumarDias(c, -dia);
}

/** Los 7 días (lunes a domingo) de la semana que empieza en `lunes`. */
export function diasSemana(lunes) {
  return DIAS_CORTOS.map((corto, i) => {
    const c = sumarDias(lunes, i);
    return { clave: c, corto, numero: aFecha(c).getDate() };
  });
}

/** "8 – 14 dic" o "29 dic – 4 ene 2027" si cambia de año respecto de `anioActual`. */
export function etiquetaSemana(lunes, anioActual) {
  const a = aFecha(lunes);
  const b = aFecha(sumarDias(lunes, 6));
  const fin = `${b.getDate()} ${MESES[b.getMonth()]}${b.getFullYear() !== anioActual ? ` ${b.getFullYear()}` : ''}`;
  const ini = a.getMonth() === b.getMonth() ? `${a.getDate()}` : `${a.getDate()} ${MESES[a.getMonth()]}`;
  return `${ini} – ${fin}`;
}

export const nombreMes = (c) => MESES_LARGOS[aFecha(c).getMonth()];

/** Días seguidos cumplidos hasta hoy. Si hoy todavía no se tildó, la racha sigue viva desde ayer. */
export function rachaActual(marcas, hoy) {
  const set = marcas instanceof Set ? marcas : new Set(marcas);
  let dia = set.has(hoy) ? hoy : sumarDias(hoy, -1);
  let n = 0;
  while (set.has(dia)) {
    n++;
    dia = sumarDias(dia, -1);
  }
  return n;
}

/** La tira más larga de días consecutivos marcados (sin contar días futuros a `hoy` si se pasa). */
export function mejorRacha(marcas, hoy) {
  const dias = [...new Set(marcas)].filter((c) => esClaveValida(c) && (!hoy || c <= hoy)).sort();
  let mejor = 0;
  let actual = 0;
  let previo = null;
  for (const c of dias) {
    actual = previo && sumarDias(previo, 1) === c ? actual + 1 : 1;
    if (actual > mejor) mejor = actual;
    previo = c;
  }
  return mejor;
}

/**
 * Porcentaje cumplido en el mes de `hoy`, contando solo los días que ya pasaron (hoy incluido)
 * y desde que el hábito existe. Devuelve { hechos, posibles, porcentaje } (porcentaje 0-100, entero).
 */
export function progresoMes(marcas, hoy, creado) {
  const primero = `${hoy.slice(0, 8)}01`;
  const desde = creado && creado > primero && creado <= hoy ? creado : primero;
  const posibles = Math.round((aFecha(hoy) - aFecha(desde)) / 86400000) + 1;
  const set = new Set(marcas);
  let hechos = 0;
  for (const c of set) if (c >= desde && c <= hoy) hechos++;
  return { hechos, posibles, porcentaje: posibles ? Math.round((hechos / posibles) * 100) : 0 };
}

export function limpiarNombre(texto) {
  return String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE);
}

export function nuevoId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function estadoVacio() {
  return { version: VERSION, habitos: [] };
}

/** Agrega un hábito. Devuelve un estado nuevo, o el mismo si el nombre está vacío o repetido. */
export function agregarHabito(estado, nombre, hoy, id = nuevoId()) {
  const limpio = limpiarNombre(nombre);
  if (!limpio) return estado;
  if (estado.habitos.some((h) => h.nombre.toLowerCase() === limpio.toLowerCase())) return estado;
  return { ...estado, habitos: [...estado.habitos, { id, nombre: limpio, creado: hoy, marcas: [] }] };
}

/** Tilda o destilda un día. No permite marcar días futuros. */
export function alternarDia(estado, id, dia, hoy) {
  if (!esClaveValida(dia) || dia > hoy) return estado;
  return {
    ...estado,
    habitos: estado.habitos.map((h) => {
      if (h.id !== id) return h;
      const marcas = h.marcas.includes(dia) ? h.marcas.filter((c) => c !== dia) : [...h.marcas, dia].sort();
      // Si marcás un día anterior a la creación, el hábito "existe" desde ese día.
      return { ...h, marcas, creado: dia < h.creado ? dia : h.creado };
    }),
  };
}

export function borrarHabito(estado, id) {
  return { ...estado, habitos: estado.habitos.filter((h) => h.id !== id) };
}

export function moverHabito(estado, id, delta) {
  const lista = [...estado.habitos];
  const i = lista.findIndex((h) => h.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= lista.length) return estado;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return { ...estado, habitos: lista };
}

/** Valida y normaliza datos importados (o leídos de localStorage). Tira Error con un mensaje claro si no sirven. */
export function normalizar(datos, hoy) {
  if (!datos || typeof datos !== 'object' || !Array.isArray(datos.habitos)) {
    throw new Error('El archivo no tiene una lista de hábitos.');
  }
  const vistos = new Set();
  const habitos = [];
  for (const h of datos.habitos) {
    if (!h || typeof h !== 'object') continue;
    const nombre = limpiarNombre(h.nombre);
    if (!nombre || vistos.has(nombre.toLowerCase())) continue;
    vistos.add(nombre.toLowerCase());
    const marcas = [...new Set(Array.isArray(h.marcas) ? h.marcas : [])].filter(esClaveValida).sort();
    let creado = esClaveValida(h.creado) ? h.creado : marcas[0] || hoy;
    if (marcas[0] && marcas[0] < creado) creado = marcas[0];
    const id = typeof h.id === 'string' && /^[\w-]{1,40}$/.test(h.id) ? h.id : nuevoId();
    habitos.push({ id, nombre, creado, marcas });
  }
  return { version: VERSION, habitos };
}

/** Une un estado importado con el actual: los hábitos con el mismo nombre suman sus marcas. */
export function combinar(actual, importado) {
  const habitos = actual.habitos.map((h) => ({ ...h, marcas: [...h.marcas] }));
  for (const nuevo of importado.habitos) {
    const igual = habitos.find((h) => h.nombre.toLowerCase() === nuevo.nombre.toLowerCase());
    if (igual) {
      igual.marcas = [...new Set([...igual.marcas, ...nuevo.marcas])].sort();
      if (nuevo.creado < igual.creado) igual.creado = nuevo.creado;
    } else {
      const id = habitos.some((h) => h.id === nuevo.id) ? nuevoId() : nuevo.id;
      habitos.push({ ...nuevo, id });
    }
  }
  return { version: VERSION, habitos };
}

export function exportar(estado, ahora = new Date()) {
  return JSON.stringify({ app: 'habitos-nahulabs', version: VERSION, exportado: ahora.toISOString(), habitos: estado.habitos }, null, 2);
}

/** Cuántos hábitos se cumplieron en un día. */
export function cumplidosDelDia(estado, dia) {
  return estado.habitos.filter((h) => h.marcas.includes(dia)).length;
}
