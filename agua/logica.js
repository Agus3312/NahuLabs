// Agua del día: lógica pura (sin DOM).
//
// Referencias (consultadas en diciembre 2026):
// - EFSA (2010), Dietary Reference Values for water: ingesta adecuada de agua TOTAL
//   2,0 L/día mujeres y 2,5 L/día hombres; los alimentos aportan ~20 % de ese total.
// - La regla de ~35 ml por kg de peso coincide con la mediana de ingesta total de
//   adultos (35,5 ml/kg/día, encuesta nacional de Australia) y con rangos prácticos
//   de 30–40 ml/kg. No es una prescripción médica: es un punto de partida.
// - Ejercicio y calor suben la necesidad; se suma un extra fijo y aproximado.

export const ML_POR_KG = 35;
export const EXTRA_ACTIVIDAD = { nada: 0, algo: 350, mucha: 700 }; // ~30-60 min / >1 h de ejercicio
export const EXTRA_CALOR = 500; // día de calor fuerte
export const PESO_MIN = 30;
export const PESO_MAX = 250;
export const META_MIN = 1000;
export const META_MAX = 6000;
export const DIAS_GUARDADOS = 30;

const redondear50 = (n) => Math.round(n / 50) * 50;

/** "70,5" / "70.5" / " 70 kg" → número, o null. */
export function parsearNumero(txt) {
  const s = String(txt ?? '').replace(/[^\d.,]/g, '').replace(',', '.');
  if (!s || !/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Meta diaria en ml (múltiplo de 50) o null si el peso no es razonable. */
export function calcularMeta({ peso, actividad = 'nada', calor = false } = {}) {
  if (!(peso >= PESO_MIN && peso <= PESO_MAX)) return null;
  const base = peso * ML_POR_KG;
  const extra = (EXTRA_ACTIVIDAD[actividad] ?? 0) + (calor ? EXTRA_CALOR : 0);
  return redondear50(base + extra);
}

/** Meta efectiva: la manual si es válida, si no la calculada. */
export function metaEfectiva(config) {
  const m = config?.metaManual;
  if (Number.isFinite(m) && m >= META_MIN && m <= META_MAX) return redondear50(m);
  return calcularMeta(config) ?? 2000;
}

/** Fecha local → "AAAA-MM-DD" (el día cambia a medianoche local, no UTC). */
export function claveDia(fecha = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}`;
}

/** Suma (o resta) días a una clave "AAAA-MM-DD". */
export function moverDia(clave, delta) {
  const [a, m, d] = clave.split('-').map(Number);
  return claveDia(new Date(a, m - 1, d + delta, 12));
}

export function vacio() {
  return { config: { peso: 70, actividad: 'nada', calor: false, metaManual: null }, dias: {} };
}

/** Repara un estado leído de localStorage (o devuelve uno vacío). */
export function normalizar(crudo) {
  const base = vacio();
  if (!crudo || typeof crudo !== 'object') return base;
  const c = crudo.config && typeof crudo.config === 'object' ? crudo.config : {};
  const config = {
    peso: Number.isFinite(c.peso) ? c.peso : base.config.peso,
    actividad: c.actividad in EXTRA_ACTIVIDAD ? c.actividad : 'nada',
    calor: c.calor === true,
    metaManual: Number.isFinite(c.metaManual) ? c.metaManual : null,
  };
  const dias = {};
  if (crudo.dias && typeof crudo.dias === 'object') {
    for (const [k, lista] of Object.entries(crudo.dias)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(lista)) continue;
      const ok = lista.filter((r) => r && Number.isFinite(r.ml) && r.ml > 0 && r.ml <= 5000);
      if (ok.length) dias[k] = ok.map((r) => ({ ml: Math.round(r.ml), t: Number.isFinite(r.t) ? r.t : 0 }));
    }
  }
  return { config, dias };
}

/** Agrega un vaso al día indicado. ml inválido → estado sin cambios. */
export function agregar(estado, dia, ml, t = Date.now()) {
  ml = Math.round(ml);
  if (!(ml > 0 && ml <= 5000)) return estado;
  const lista = [...(estado.dias[dia] ?? []), { ml, t }];
  return { ...estado, dias: { ...estado.dias, [dia]: lista } };
}

/** Quita el último vaso del día. Devuelve { estado, quitado } (quitado = null si no había). */
export function deshacer(estado, dia) {
  const lista = estado.dias[dia] ?? [];
  if (!lista.length) return { estado, quitado: null };
  const quitado = lista[lista.length - 1];
  return { estado: quitarIndice(estado, dia, lista.length - 1), quitado };
}

export function quitarIndice(estado, dia, i) {
  const lista = [...(estado.dias[dia] ?? [])];
  if (i < 0 || i >= lista.length) return estado;
  lista.splice(i, 1);
  const dias = { ...estado.dias };
  if (lista.length) dias[dia] = lista;
  else delete dias[dia];
  return { ...estado, dias };
}

export function totalDia(estado, dia) {
  return (estado.dias[dia] ?? []).reduce((s, r) => s + r.ml, 0);
}

/** Últimos n días terminando en hoy (el más viejo primero), con total. */
export function ultimosDias(estado, hoy, n = 7) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const dia = moverDia(hoy, -i);
    out.push({ dia, total: totalDia(estado, dia) });
  }
  return out;
}

/** Borra días más viejos que `conservar` días antes de hoy. */
export function podar(estado, hoy, conservar = DIAS_GUARDADOS) {
  const limite = moverDia(hoy, -(conservar - 1));
  const dias = {};
  for (const [k, v] of Object.entries(estado.dias)) if (k >= limite) dias[k] = v;
  return { ...estado, dias };
}

/** Resumen del día frente a la meta. */
export function progreso(total, meta) {
  const falta = Math.max(0, meta - total);
  return { total, meta, falta, fraccion: meta > 0 ? Math.min(1, total / meta) : 0, cumplida: total >= meta };
}

/** Cuántos vasos de `tam` ml faltan (redondeando para arriba). */
export function vasosFaltantes(falta, tam) {
  return falta > 0 && tam > 0 ? Math.ceil(falta / tam) : 0;
}

const miles = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** 1250 → "1.250 ml" */
export function formatearMl(ml) {
  return `${miles(ml)} ml`;
}

/** 1250 → "1,25 L"; 2000 → "2 L" */
export function formatearLitros(ml) {
  const l = Math.round(ml / 10) / 100;
  return `${String(l).replace('.', ',')} L`;
}

/** Días seguidos cumpliendo la meta, contando hacia atrás desde ayer (y hoy si ya se cumplió). */
export function racha(estado, hoy, meta) {
  let n = totalDia(estado, hoy) >= meta ? 1 : 0;
  let d = moverDia(hoy, -1);
  while (totalDia(estado, d) >= meta) {
    n++;
    d = moverDia(d, -1);
  }
  return n;
}
