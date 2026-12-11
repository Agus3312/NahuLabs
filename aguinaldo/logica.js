// Calculadora de aguinaldo (SAC): lógica pura. Montos en centavos, fechas como "AAAA-MM-DD".
//
// Normativa (vigente a diciembre de 2026):
// - LCT arts. 121 y 122 (texto según Ley 27.073): el SAC es el 50% de la mayor remuneración
//   mensual devengada en cada semestre. 1ª cuota hasta el 30/6, 2ª cuota hasta el 18/12.
// - Si la relación empezó o terminó dentro del semestre, se cobra proporcional al tiempo
//   trabajado: (mejor sueldo / 2) × días trabajados / días del semestre.
// - Neto aproximado: descuentos de ley del trabajador sobre el SAC = 17%
//   (11% jubilación + 3% PAMI/Ley 19.032 + 3% obra social). No incluye Ganancias ni cuota sindical.
// - Muchos empleadores usan además los 4 días hábiles del art. 128 LCT; es un criterio discutido.
export { parsearMonto, formatear } from '../vaquita/logica.js';

export const DESCUENTOS = 0.17;

// Feriados nacionales que pueden caer en los 4 días hábiles posteriores (fuente: calendario
// oficial argentina.gob.ar/interior/feriados). Fijos: 9/7, 25/12, 1/1.
const FERIADOS_FIJOS = ['07-09', '12-25', '01-01'];

const DIA = 86400000;
const aUTC = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null;
};
const aISO = (t) => new Date(t).toISOString().slice(0, 10);

export function esFechaValida(iso) {
  return aUTC(iso) !== null;
}

// Semestre: 1 = enero-junio, 2 = julio-diciembre.
export function semestre(anio, n) {
  const inicio = n === 1 ? `${anio}-01-01` : `${anio}-07-01`;
  const fin = n === 1 ? `${anio}-06-30` : `${anio}-12-31`;
  const vence = n === 1 ? `${anio}-06-30` : `${anio}-12-18`;
  return { anio, n, inicio, fin, vence, dias: (aUTC(fin) - aUTC(inicio)) / DIA + 1 };
}

// Semestre "en curso" para una fecha: el que todavía no se cobró.
// Del 1/1 al 30/6 -> 1º; del 1/7 al 31/12 -> 2º.
export function semestreDe(iso) {
  const [a, m] = iso.split('-').map(Number);
  return { anio: a, n: m <= 6 ? 1 : 2 };
}

const esHabil = (t) => {
  const d = new Date(t);
  const dow = d.getUTCDay();
  return dow !== 0 && dow !== 6 && !FERIADOS_FIJOS.includes(aISO(t).slice(5));
};

// Suma n días hábiles (lunes a viernes, sin feriados fijos) a una fecha.
export function sumarHabiles(iso, n) {
  let t = aUTC(iso);
  let k = 0;
  while (k < n) {
    t += DIA;
    if (esHabil(t)) k++;
  }
  return aISO(t);
}

// Días trabajados dentro del semestre (ambos extremos incluidos). ingreso/egreso opcionales.
export function diasTrabajados(sem, ingreso, egreso) {
  const ini = Math.max(aUTC(sem.inicio), ingreso ? aUTC(ingreso) : -Infinity);
  const fin = Math.min(aUTC(sem.fin), egreso ? aUTC(egreso) : Infinity);
  if (!(fin >= ini)) return 0;
  return Math.round((fin - ini) / DIA) + 1;
}

export function calcular({ anio, n, sueldo, ingreso = '', egreso = '' }) {
  if (!(sueldo > 0) || ![1, 2].includes(n) || !Number.isInteger(anio)) return null;
  if (ingreso && !esFechaValida(ingreso)) return { error: 'ingreso' };
  if (egreso && !esFechaValida(egreso)) return { error: 'egreso' };
  if (ingreso && egreso && aUTC(egreso) < aUTC(ingreso)) return { error: 'orden' };
  const sem = semestre(anio, n);
  const dias = diasTrabajados(sem, ingreso, egreso);
  const completo = dias === sem.dias;
  const bruto = Math.round(((sueldo / 2) * dias) / sem.dias);
  const descuentos = Math.round(bruto * DESCUENTOS);
  return {
    semestre: sem,
    dias,
    completo,
    proporcion: dias / sem.dias,
    bruto,
    descuentos,
    neto: bruto - descuentos,
    vence: sem.vence,
    tolerancia: sumarHabiles(sem.vence, 4),
    // Si egresó en el semestre, el SAC proporcional se paga con la liquidación final.
    porEgreso: !!egreso && aUTC(egreso) <= aUTC(sem.fin) && dias > 0,
    inicioCuenta: aISO(Math.max(aUTC(sem.inicio), ingreso ? aUTC(ingreso) : -Infinity)),
    finCuenta: aISO(Math.min(aUTC(sem.fin), egreso ? aUTC(egreso) : Infinity)),
  };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// "2026-12-18" -> "viernes 18 de diciembre"
export function fechaLarga(iso, conAnio = false) {
  const d = new Date(aUTC(iso));
  return `${SEMANA[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}${conAnio ? ` de ${d.getUTCFullYear()}` : ''}`;
}

// Días entre dos fechas ISO (b - a).
export function diasEntre(a, b) {
  return Math.round((aUTC(b) - aUTC(a)) / DIA);
}
