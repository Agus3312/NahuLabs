// Aumento de alquiler: lógica pura (sin DOM). Montos en centavos, porcentajes como fracción (0.025 = 2,5%).
//
// Normativa (revisada en diciembre de 2026):
// - El DNU 70/2023 (vigente desde el 29/12/2023) derogó la Ley 27.551 de Alquileres. En los contratos
//   firmados desde entonces, inquilino y propietario pactan libremente el índice, la frecuencia de
//   ajuste y la moneda. En vivienda lo más común es ajustar cada 3 o 4 meses por IPC (INDEC) o por ICL.
// - Los contratos firmados antes siguen con su regla hasta que vencen: los de la Ley 27.551 (jul/2020 a
//   oct/2023) ajustan una vez por año por ICL; los de la Ley 27.737 (oct a dic/2023), cada 6 meses.
// - ICL: Índice para Contratos de Locación que publica el BCRA a diario. Nuevo alquiler =
//   alquiler × ICL(fecha del ajuste) / ICL(fecha de inicio o del ajuste anterior).
// Fuentes: Boletín Oficial (DNU 70/2023), BCRA (serie ICL), Chequeado e iProfesional (2024-2026).
export { parsearMonto, formatear } from '../vaquita/logica.js';

export const PERIODOS = [
  { meses: 3, nombre: 'Trimestral' },
  { meses: 4, nombre: 'Cuatrimestral' },
  { meses: 6, nombre: 'Semestral' },
  { meses: 12, nombre: 'Anual' },
];

const numero = (texto) => {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
};

// "2,5" | "2.5%" | "-0,3" -> 0.025 | -0.003. null si está vacío o no tiene sentido.
export function parsearPorcentaje(texto, { max = 1000 } = {}) {
  const v = numero(texto);
  if (v === null || v <= -100 || v > max) return null;
  return v / 100;
}

// Valor de índice ICL: "19,4527" -> 19.4527. Tiene que ser > 0. Acepta "1.234,56".
export function parsearIndice(texto) {
  let t = String(texto ?? '').trim();
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '');
  const v = numero(t);
  return v !== null && v > 0 ? v : null;
}

export function formatearPorcentaje(f, dec = 2) {
  const s = (f * 100).toFixed(dec).replace('.', ',').replace(/,(\d*?)0+$/, ',$1').replace(/,$/, '');
  return `${s}%`;
}

// Aumento compuesto de una lista de tasas mensuales: (1+a)(1+b)... - 1
export function compuesto(tasas) {
  return tasas.reduce((f, t) => f * (1 + t), 1) - 1;
}

// Calcula el nuevo alquiler.
// modo 'ipc': tasas = [fracciones] (una por mes del período).
// modo 'total': total = fracción.
// modo 'icl': icl0 = índice al inicio, icl1 = índice al ajuste.
// Devuelve { factor, aumento, nuevo, diferencia } o { error }.
export function calcular({ monto, modo, tasas = [], total = null, icl0 = null, icl1 = null }) {
  if (!(monto > 0)) return { error: 'monto' };
  let factor;
  if (modo === 'ipc') {
    if (!tasas.length || tasas.some((t) => t === null || t === undefined)) return { error: 'tasas' };
    factor = 1 + compuesto(tasas);
  } else if (modo === 'total') {
    if (total === null || total === undefined) return { error: 'total' };
    factor = 1 + total;
  } else if (modo === 'icl') {
    if (!(icl0 > 0 && icl1 > 0)) return { error: 'icl' };
    factor = icl1 / icl0;
  } else {
    return { error: 'modo' };
  }
  const nuevo = Math.round((monto * factor) / 100) * 100; // a pesos enteros, como se paga un alquiler
  return { factor, aumento: factor - 1, nuevo, diferencia: nuevo - monto };
}

// --- Fechas (ISO "AAAA-MM-DD", sin zona horaria) ---

const aPartes = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return null;
  const [a, me, d] = [+m[1], +m[2], +m[3]];
  if (me < 1 || me > 12 || d < 1 || d > diasDelMes(a, me)) return null;
  return [a, me, d];
};
const diasDelMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const aISO = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const fechaValida = (iso) => aPartes(iso) !== null;

// Suma meses respetando fin de mes: 31/01 + 1 mes = 28/02 (o 29/02).
export function sumarMeses(iso, n) {
  const p = aPartes(iso);
  if (!p) return null;
  const total = p[0] * 12 + (p[1] - 1) + n;
  const a = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return aISO(a, m, Math.min(p[2], diasDelMes(a, m)));
}

export function diasEntre(desdeISO, hastaISO) {
  const a = aPartes(desdeISO);
  const b = aPartes(hastaISO);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function formatearFecha(iso, { anio = true } = {}) {
  const p = aPartes(iso);
  if (!p) return '';
  return `${p[2]} de ${MESES[p[1] - 1]}${anio ? ` de ${p[0]}` : ''}`;
}

// Fechas de ajuste dentro del contrato. El ajuste k cae a los k×periodo meses del inicio;
// no hay ajuste en la fecha de fin. Estado: 'hecho' (antes de hoy), 'proximo' (el primero desde hoy), 'futuro'.
export function cronograma({ inicio, periodo, duracion, hoy }) {
  if (!fechaValida(inicio) || !fechaValida(hoy) || !(periodo > 0) || !(duracion > 0)) return null;
  const fin = sumarMeses(inicio, duracion);
  const ajustes = [];
  for (let k = 1; k * periodo < duracion; k++) {
    ajustes.push({ numero: k, fecha: sumarMeses(inicio, k * periodo) });
  }
  let proximo = null;
  for (const a of ajustes) {
    if (a.fecha < hoy) a.estado = 'hecho';
    else if (!proximo) {
      a.estado = 'proximo';
      proximo = { ...a, dias: diasEntre(hoy, a.fecha) };
    } else a.estado = 'futuro';
  }
  const terminado = fin <= hoy;
  return { ajustes, proximo, fin, terminado, diasAlFin: diasEntre(hoy, fin) };
}
