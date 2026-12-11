// Simulador de plazo fijo: lógica pura. Montos en centavos, tasas como fracción (0.1925 = 19,25%).
export { parsearMonto, formatear } from '../vaquita/logica.js';

// Tasas de referencia para precargar. Fuente: tasas informadas por los bancos al BCRA para
// plazo fijo online a 30 días, relevadas al 3/12/2026 (calcularsueldo.com.ar, "Plazo fijo
// diciembre 2026"). Inflación: IPC INDEC de octubre 2026 = 2,2% mensual (publicado el 12/11/2026).
export const VIGENCIA = 'diciembre 2026';
export const REFERENCIAS = [
  { id: 'nacion', nombre: 'Banco Nación', tna: 0.1925 },
  { id: 'grandes', nombre: 'Galicia / Santander', tna: 0.18 },
  { id: 'provincia', nombre: 'Provincia (Cuenta DNI)', tna: 0.21 },
  { id: 'chicos', nombre: 'Bancos chicos', tna: 0.24 },
];
export const TNA_DEFECTO = 0.1925;
export const INFLACION_DEFECTO = 0.022;
export const DIAS_MIN = 30;
export const DIAS_MAX = 365;
export const RENOVACIONES_MAX = 24;

// Meses que tiene un plazo de `dias` días, con año de 365 días = 12 meses.
export const meses = (dias) => (dias * 12) / 365;

// "19,25" | "19.25%" | "0" -> 0.1925 | 0. null si no es válido. `max` en porcentaje.
export function parsearTasa(texto, max = 1000) {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = parseFloat(t);
  return v <= max ? +(v / 100).toFixed(10) : null;
}

export function formatearTasa(f, dec = 2) {
  const s = (f * 100).toFixed(dec).replace('.', ',');
  return `${dec > 0 ? s.replace(/,?0+$/, '') : s}%`;
}

// Días válidos: entero entre 30 y 365. null si no.
export function parsearDias(texto) {
  const t = String(texto ?? '').trim();
  if (!/^\d+$/.test(t)) return null;
  const d = Number(t);
  return d >= DIAS_MIN && d <= DIAS_MAX ? d : null;
}

// Interés simple de un plazo fijo tradicional (convención BCRA: año de 365 días).
export function interes(capital, tna, dias) {
  return Math.round((capital * tna * dias) / 365);
}

// Tasa efectiva anual si renovás el mismo plazo todo el año reinvirtiendo los intereses.
export function tea(tna, dias) {
  return (1 + (tna * dias) / 365) ** (365 / dias) - 1;
}

// Tasa efectiva mensual equivalente.
export function tem(tna, dias) {
  return (1 + (tna * dias) / 365) ** (30 / dias) - 1;
}

// TNA que tendría que pagar un plazo de `dias` días para empatarle a la inflación mensual dada.
export function tnaEmpate(inflacionMensual, dias) {
  return (((1 + inflacionMensual) ** meses(dias) - 1) * 365) / dias;
}

// Simula 1 + `renovaciones` plazos seguidos reinvirtiendo capital + intereses.
export function simular({ capital, tna, dias, renovaciones = 0, inflacion = null }) {
  if (!(capital > 0 && tna >= 0 && dias >= DIAS_MIN && dias <= DIAS_MAX)) return null;
  const n = Math.min(Math.max(0, Math.floor(renovaciones)), RENOVACIONES_MAX) + 1;
  const plazos = [];
  let monto = capital;
  for (let k = 1; k <= n; k++) {
    const i = interes(monto, tna, dias);
    const inicio = monto;
    monto += i;
    const infl = inflacion === null ? null : (1 + inflacion) ** meses(dias * k) - 1;
    plazos.push({
      numero: k,
      dia: dias * k,
      inicio,
      interes: i,
      monto,
      // Lo que vale ese monto en plata de hoy (descontando la inflación acumulada).
      montoReal: infl === null ? null : Math.round(monto / (1 + infl)),
      // Lo que tendría que valer el capital para no perder contra la inflación.
      capitalAjustado: infl === null ? null : Math.round(capital * (1 + infl)),
    });
  }
  const primero = plazos[0];
  const ultimo = plazos[n - 1];
  const diasTotales = dias * n;
  const rendimiento = ultimo.monto / capital - 1;
  const inflacionTotal = inflacion === null ? null : (1 + inflacion) ** meses(diasTotales) - 1;
  const real = inflacionTotal === null ? null : (1 + rendimiento) / (1 + inflacionTotal) - 1;
  return {
    plazos,
    interes: primero.interes,
    montoPlazo: primero.monto,
    tea: tea(tna, dias),
    tem: tem(tna, dias),
    diasTotales,
    montoFinal: ultimo.monto,
    gananciaTotal: ultimo.monto - capital,
    rendimiento,
    inflacionTotal,
    real,
    gananciaReal: real === null ? null : Math.round(ultimo.monto / (1 + inflacionTotal) - capital),
    tnaEmpate: inflacion === null ? null : tnaEmpate(inflacion, dias),
    // Margen de 0,05 puntos para no decir "ganás" por redondeos.
    veredicto: real === null ? null : real > 0.0005 ? 'gana' : real < -0.0005 ? 'pierde' : 'empata',
  };
}

// Fecha de vencimiento (si cae sábado o domingo, el banco lo paga el lunes siguiente).
export function vencimiento(desde, dias) {
  const f = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + dias);
  const dia = f.getDay();
  const corrido = dia === 6 ? 2 : dia === 0 ? 1 : 0;
  if (corrido) f.setDate(f.getDate() + corrido);
  return { fecha: f, corrido: corrido > 0 };
}

// Estado <-> hash para compartir: "c=100000000&t=19.25&d=30&r=11&i=2.2"
export function codificar({ capital, tna, dias, renovaciones, inflacion }) {
  const p = new URLSearchParams();
  p.set('c', String(capital));
  p.set('t', String(+(tna * 100).toFixed(4)));
  p.set('d', String(dias));
  p.set('r', String(renovaciones));
  if (inflacion !== null) p.set('i', String(+(inflacion * 100).toFixed(4)));
  return p.toString();
}

export function decodificar(hash) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const capital = Number(p.get('c'));
  const tna = parsearTasa(p.get('t'));
  const dias = parsearDias(p.get('d'));
  const r = Number(p.get('r') ?? 0);
  const inflacion = p.has('i') ? parsearTasa(p.get('i'), 100) : null;
  if (!(Number.isSafeInteger(capital) && capital > 0) || tna === null || dias === null) return null;
  const renovaciones = Number.isInteger(r) && r >= 0 && r <= RENOVACIONES_MAX ? r : 0;
  return { capital, tna, dias, renovaciones, inflacion };
}
