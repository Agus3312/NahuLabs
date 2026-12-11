// Meta de ahorro: lógica pura. Montos en centavos (enteros), tasas como fracción mensual (0.02 = 2%).
// Fechas como texto "AAAA-MM-DD" (lo que da <input type="date">), siempre en hora local.
export { parsearMonto, formatear } from '../vaquita/logica.js';

// "2,5" | "2.5%" | "" -> 0.025 | 0. null si no es válido. Vacío = 0 (sin rendimiento).
export function parsearTasa(texto) {
  const t = String(texto ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!t) return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const v = parseFloat(t) / 100;
  return v <= 0.5 ? v : null;
}

export function formatearTasa(f) {
  return `${(f * 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')}%`;
}

export function aFecha(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto ?? ''));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : null;
}

export function aTextoFecha(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function sumarMeses(d, n) {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const ultimo = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(d.getDate(), ultimo));
  return r;
}

// Cuántos meses completos y semanas completas hay entre hoy y la fecha meta.
export function plazo(hoy, fecha) {
  const a = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const b = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const dias = Math.round((b - a) / 86400000);
  if (dias <= 0) return { dias: Math.max(dias, 0), meses: 0, semanas: 0 };
  let meses = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (sumarMeses(a, meses) > b) meses--;
  return { dias, meses: Math.max(meses, 0), semanas: Math.floor(dias / 7) };
}

// Tasa equivalente por semana a partir de la mensual (misma capitalización anual).
export function tasaSemanal(mensual) {
  return (1 + mensual) ** (12 / 52) - 1;
}

// Valor futuro de un saldo y n aportes iguales al final de cada período a la tasa i.
export function valorFuturo(saldo, aporte, n, i) {
  if (n <= 0) return saldo;
  if (i === 0) return saldo + aporte * n;
  const f = (1 + i) ** n;
  return saldo * f + aporte * ((f - 1) / i);
}

// Aporte por período (al final de cada uno) para llegar a `objetivo` en n períodos. 0 si ya alcanza.
export function aporteNecesario(objetivo, saldo, n, i) {
  if (n <= 0) return Math.max(objetivo - saldo, 0);
  const falta = objetivo - saldo * (1 + i) ** n;
  if (falta <= 0) return 0;
  return i === 0 ? falta / n : (falta * i) / ((1 + i) ** n - 1);
}

// Cuántos períodos hacen falta con un aporte fijo. null si nunca llega.
export function periodosParaLlegar(objetivo, saldo, aporte, i, tope = 1200) {
  for (let n = 0; n <= tope; n++) if (valorFuturo(saldo, aporte, n, i) >= objetivo - 0.5) return n;
  return null;
}

export function ahorrado(meta) {
  return Math.max((meta.inicial || 0) + (meta.depositos || []).reduce((s, d) => s + d.monto, 0), 0);
}

// Redondea hacia arriba a pesos enteros (nadie deposita centavos).
const aPesos = (c) => Math.ceil(Math.round(c) / 100) * 100;

// Resumen completo de una meta a la fecha `hoy`.
export function analizar(meta, hoy = new Date()) {
  const fecha = aFecha(meta.fecha);
  if (!(meta.objetivo > 0) || !fecha) return null;
  const tasa = meta.tasa || 0;
  const saldo = ahorrado(meta);
  const p = plazo(hoy, fecha);
  const falta = Math.max(meta.objetivo - saldo, 0);
  const porMes = aPesos(aporteNecesario(meta.objetivo, saldo, p.meses, tasa));
  const porSemana = aPesos(aporteNecesario(meta.objetivo, saldo, p.semanas, tasaSemanal(tasa)));
  const totalAportado = porMes * p.meses;
  const intereses = p.meses > 0 ? Math.max(Math.round((valorFuturo(saldo, porMes, p.meses, tasa) - saldo - totalAportado) / 100) * 100, 0) : 0;
  const crecimientoSolo = Math.round(saldo * (1 + tasa) ** p.meses - saldo);
  return {
    saldo,
    falta,
    progreso: Math.min(saldo / meta.objetivo, 1),
    cumplida: saldo >= meta.objetivo,
    soloConRendimiento: falta > 0 && porMes === 0 && p.meses > 0,
    vencida: p.dias === 0,
    ...p,
    porMes,
    porSemana,
    totalAportado,
    intereses,
    crecimientoSolo,
  };
}

export function nuevaMeta({ id, nombre, objetivo, fecha, inicial = 0, tasa = 0 }) {
  return {
    id,
    nombre: String(nombre ?? '').trim().slice(0, 40) || 'Mi meta',
    objetivo,
    fecha,
    inicial: Math.max(inicial || 0, 0),
    tasa,
    depositos: [],
  };
}

// monto > 0 = depósito, < 0 = retiro. No deja retirar más de lo ahorrado.
export function agregarDeposito(meta, { id, monto, fecha, nota = '' }) {
  if (!Number.isSafeInteger(monto) || monto === 0 || !aFecha(fecha)) return meta;
  if (monto < 0 && ahorrado(meta) + monto < 0) return meta;
  const d = { id, monto, fecha, nota: String(nota).trim().slice(0, 40) };
  const depositos = [...meta.depositos, d].sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0));
  return { ...meta, depositos };
}

export function quitarDeposito(meta, id) {
  return { ...meta, depositos: meta.depositos.filter((d) => d.id !== id) };
}

// Valida lo que viene de localStorage para no romper la página con datos viejos o tocados.
export function sanear(estado) {
  const metas = Array.isArray(estado?.metas) ? estado.metas : [];
  const limpias = metas
    .filter((m) => m && typeof m.id === 'string' && Number.isSafeInteger(m.objetivo) && m.objetivo >= 0 && aFecha(m.fecha))
    .map((m) => ({
      ...nuevaMeta({ ...m, tasa: Number.isFinite(m.tasa) && m.tasa >= 0 && m.tasa <= 0.5 ? m.tasa : 0, inicial: Number.isSafeInteger(m.inicial) ? m.inicial : 0 }),
      depositos: (Array.isArray(m.depositos) ? m.depositos : []).filter(
        (d) => d && typeof d.id === 'string' && Number.isSafeInteger(d.monto) && d.monto !== 0 && aFecha(d.fecha),
      ).map((d) => ({ id: d.id, monto: d.monto, fecha: d.fecha, nota: String(d.nota ?? '').slice(0, 40) })),
    }));
  const activa = limpias.some((m) => m.id === estado?.activa) ? estado.activa : limpias[0]?.id ?? null;
  return { metas: limpias, activa };
}
