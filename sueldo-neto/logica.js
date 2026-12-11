// Sueldo bruto a neto: lógica pura. Montos en centavos, alícuotas como fracción (0.11 = 11%).
export { parsearMonto, formatear } from '../vaquita/logica.js';

// Tope de la base imponible (art. 9 Ley 24.241), actualizado por movilidad cada mes.
// Fuente: ANSES, Resolución 327/2026 (Boletín Oficial 01/12/2026), art. 3:
// mínima $152.838,61 y máxima $4.967.183,95 a partir del devengado diciembre de 2026 (movilidad 2,17%).
export const TOPE = {
  maxima: 496718395,
  minima: 15283861,
  vigencia: 'diciembre 2026',
  norma: 'Res. ANSES 327/2026',
};

// Aportes del trabajador en relación de dependencia.
// Jubilación (SIPA, Ley 24.241), PAMI (INSSJP, Ley 19.032) y obra social (Ley 23.660) se calculan
// sobre la remuneración hasta el tope. La cuota sindical se aplica sobre el bruto completo, sin tope.
export const APORTES = [
  { id: 'jubilacion', nombre: 'Jubilación', ley: 'SIPA · Ley 24.241', alicuota: 0.11 },
  { id: 'pami', nombre: 'PAMI', ley: 'Ley 19.032', alicuota: 0.03 },
  { id: 'obraSocial', nombre: 'Obra social', ley: 'Ley 23.660', alicuota: 0.03 },
];
const CON_TOPE = APORTES.reduce((s, a) => s + a.alicuota, 0); // 0.17

// "2,5" | "2.5%" | "0" -> 0.025. null si no es válido (máx. 20%).
export function parsearPorcentaje(texto) {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = parseFloat(t) / 100;
  return v <= 0.2 ? v : null;
}

export function formatearPorcentaje(f) {
  return `${(Math.round(f * 10000) / 100).toString().replace('.', ',')}%`;
}

// Calcula el recibo a partir del bruto mensual (centavos). sindical: fracción (0 si no aplica).
export function deBruto(bruto, { sindical = 0, tope = TOPE.maxima } = {}) {
  if (!(bruto > 0) || !(sindical >= 0)) return null;
  const base = Math.min(bruto, tope);
  const lineas = APORTES.map((a) => ({ ...a, base, monto: Math.round(base * a.alicuota) }));
  if (sindical > 0) {
    lineas.push({ id: 'sindical', nombre: 'Cuota sindical', ley: 'según tu convenio', alicuota: sindical, base: bruto, monto: Math.round(bruto * sindical) });
  }
  const descuentos = lineas.reduce((s, l) => s + l.monto, 0);
  return {
    bruto,
    base,
    topeAplicado: bruto > tope,
    lineas,
    descuentos,
    neto: bruto - descuentos,
    porcentaje: descuentos / bruto,
  };
}

// Modo inverso: el bruto mínimo (centavos) cuyo neto alcanza `neto`.
export function aBruto(neto, { sindical = 0, tope = TOPE.maxima } = {}) {
  if (!(neto > 0) || !(sindical >= 0) || CON_TOPE + sindical >= 1) return null;
  // Bajo el tope: neto = b·(1 − 0,17 − s). Sobre el tope: neto = b·(1 − s) − 0,17·tope.
  let b = neto / (1 - CON_TOPE - sindical);
  if (b > tope) b = (neto + CON_TOPE * tope) / (1 - sindical);
  b = Math.round(b);
  // Ajuste fino por el redondeo a centavos de cada línea.
  const netoDe = (x) => deBruto(x, { sindical, tope }).neto;
  while (b > 1 && netoDe(b - 1) >= neto) b--;
  while (netoDe(b) < neto) b++;
  return deBruto(b, { sindical, tope });
}

// Estado <-> hash para compartir: "#neto=1500000&s=2" (montos en pesos enteros).
export function aHash({ modo, monto, sindical }) {
  const p = new URLSearchParams();
  p.set(modo === 'neto' ? 'neto' : 'bruto', String(Math.round(monto / 100)));
  if (sindical > 0) p.set('s', String(Math.round(sindical * 10000) / 100));
  return '#' + p.toString();
}

export function deHash(hash) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const modo = p.has('neto') ? 'neto' : p.has('bruto') ? 'bruto' : null;
  if (!modo) return null;
  const pesos = Number(p.get(modo));
  if (!(pesos > 0) || !Number.isFinite(pesos)) return null;
  const s = p.has('s') ? parsearPorcentaje(p.get('s')) : 0;
  return { modo, monto: Math.round(pesos * 100), sindical: s ?? 0 };
}
