// Propina y cuenta del bar: lógica pura. Montos en centavos (enteros).
import { parsearMonto, formatear } from '../vaquita/logica.js';

export { parsearMonto, formatear };

export const PORCENTAJES = [0, 10, 15, 20];
// Múltiplos para redondear lo que pone cada uno (en centavos). 0 = sin redondeo.
export const MULTIPLOS = [0, 10000, 50000, 100000];

// "10" | "12,5" | "7.5%" -> número de 0 a 100, o null.
export function parsearPorcentaje(texto) {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const n = parseFloat(t);
  return n >= 0 && n <= 100 ? n : null;
}

// Personas: entero de 1 a 99 (o null).
export function parsearPersonas(texto) {
  const t = String(texto ?? '').trim();
  if (!/^\d{1,2}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 ? n : null;
}

// Redondea hacia arriba al múltiplo indicado. Con multiplo 0 o 1 redondea al peso entero.
export function redondearArriba(centavos, multiplo) {
  const m = multiplo > 0 ? multiplo : 100;
  return Math.ceil(centavos / m) * m;
}

/**
 * Calcula la cuenta.
 * - consumo: lo que dice el ticket (centavos).
 * - pct: porcentaje de propina, se calcula sobre el consumo (no sobre el cubierto).
 * - cubierto: cargo por persona (centavos), opcional; se suma consumo aparte.
 * - personas: entre cuántos se divide.
 * - multiplo: a qué múltiplo se redondea lo que pone cada uno (centavos).
 */
export function calcular({ consumo, pct = 10, cubierto = 0, personas = 1, multiplo = 0 }) {
  if (!(consumo > 0) || !(personas >= 1) || !(pct >= 0)) return null;
  const n = Math.floor(personas);
  const cub = Math.max(0, Math.round(cubierto || 0));
  const propina = Math.round((consumo * pct) / 100);
  const cubiertoTotal = cub * n;
  const total = consumo + propina + cubiertoTotal;
  const exacto = total / n;
  const cadaUno = redondearArriba(Math.ceil(exacto), multiplo);
  const juntan = cadaUno * n;
  const sobra = juntan - total;
  // Si el vuelto queda de propina, cuánto termina siendo la propina real.
  const propinaFinal = propina + sobra;
  const pctFinal = (propinaFinal / consumo) * 100;
  return { consumo, pct, propina, cubierto: cub, cubiertoTotal, total, personas: n, exacto, cadaUno, juntan, sobra, propinaFinal, pctFinal };
}

export function formatearPct(n) {
  const r = Math.round(n * 10) / 10;
  return `${String(r).replace('.', ',')}%`;
}

export function resumenTexto(r) {
  const l = [];
  l.push(`Cuenta: ${formatear(r.consumo)}`);
  if (r.propina) l.push(`Propina ${formatearPct(r.pct)}: ${formatear(r.propina)}`);
  if (r.cubiertoTotal) l.push(`Cubierto: ${formatear(r.cubierto)} × ${r.personas} = ${formatear(r.cubiertoTotal)}`);
  l.push(`Total: ${formatear(r.total)}`);
  if (r.personas > 1) l.push(`Somos ${r.personas}: pone ${formatear(r.cadaUno)} cada uno.`);
  else l.push(`A pagar: ${formatear(r.cadaUno)}`);
  if (r.sobra > 0) l.push(`Sobran ${formatear(r.sobra)} (si quedan de propina, es un ${formatearPct(r.pctFinal)}).`);
  return l.join('\n');
}
