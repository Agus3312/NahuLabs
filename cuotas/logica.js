// ¿Cuotas o contado? Lógica pura. Montos en centavos, tasas como fracción mensual (0.025 = 2,5%).
export { parsearMonto, formatear } from '../vaquita/logica.js';

// "2,5" | "2.5%" | "0" -> 0.025 | 0. null si no es válido.
export function parsearTasa(texto) {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = parseFloat(t) / 100;
  return v <= 1 ? v : null;
}

export function formatearTasa(f, dec = 1) {
  return `${(f * 100).toFixed(dec).replace('.', ',').replace(/,0+$/, '')}%`;
}

// Mes en que se paga cada cuota: 1..n (primera el mes que viene) o 0..n-1 (primera hoy).
const meses = (n, hoy) => Array.from({ length: n }, (_, k) => (hoy ? k : k + 1));

// Valor de hoy de n cuotas iguales, descontadas a la tasa mensual i.
export function valorPresente(cuota, n, i, hoy = false) {
  return meses(n, hoy).reduce((s, m) => s + cuota / (1 + i) ** m, 0);
}

// Tasa mensual implícita que iguala las cuotas al precio de contado (null si no tiene sentido).
export function tasaImplicita(contado, cuota, n, hoy = false) {
  if (!(contado > 0 && cuota > 0 && n > 0)) return null;
  const f = (r) => valorPresente(cuota, n, r, hoy) - contado;
  if (hoy && n === 1) return null;
  let lo = -0.99;
  let hi = 10;
  if (f(lo) < 0 || f(hi) > 0) return null;
  for (let k = 0; k < 200; k++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export function anual(mensual) {
  return (1 + mensual) ** 12 - 1;
}

export function analizar({ contado, totalCuotas, n, tasa, hoy = false }) {
  if (!(contado > 0 && totalCuotas > 0 && n >= 1 && tasa >= 0)) return null;
  const cuota = totalCuotas / n;
  const vp = valorPresente(cuota, n, tasa, hoy);
  const diferencia = Math.round(contado - vp); // > 0: las cuotas salen más baratas en plata de hoy
  const implicita = tasaImplicita(contado, cuota, n, hoy);
  const margen = Math.max(100, contado * 0.005); // menos de 0,5% (o $1) = da lo mismo
  const veredicto = Math.abs(diferencia) < margen ? 'igual' : diferencia > 0 ? 'cuotas' : 'contado';
  const detalle = meses(n, hoy).map((m, k) => ({ numero: k + 1, mes: m, nominal: cuota, hoy: cuota / (1 + tasa) ** m }));
  return {
    cuota: Math.round(cuota),
    recargo: totalCuotas / contado - 1,
    valorPresente: Math.round(vp),
    diferencia,
    implicita,
    implicitaAnual: implicita === null ? null : anual(implicita),
    veredicto,
    detalle,
  };
}
