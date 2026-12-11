// Liquidación final: lógica pura. Montos en centavos, fechas ISO "AAAA-MM-DD".
//
// Normativa usada (vigente a diciembre de 2026):
// - LCT art. 245, texto según art. 51 de la Ley 27.802 de Modernización Laboral (B.O. 6/3/2026,
//   aplica a despidos desde esa fecha): 1 mes de la mejor remuneración mensual, normal y habitual
//   del último año por cada año de servicio o fracción mayor de 3 meses. Quedan fuera de la base
//   los rubros no mensuales (SAC, vacaciones, bonos anuales). Tope: 3 veces el promedio del
//   convenio, pero la base nunca baja del 67% de la mejor remuneración (doctrina "Vizzoti",
//   ahora en la ley). Mínimo: un mes de sueldo.
// - LCT arts. 231/232: preaviso de 1 mes (hasta 5 años de antigüedad) o 2 meses (más de 5).
//   Durante el período de prueba no corresponde preaviso (art. 231 según Ley 27.802).
// - LCT art. 233: integración del mes de despido si no se preavisó y el despido no cae el
//   último día del mes. No corresponde en período de prueba.
// - LCT art. 92 bis (Ley 27.742): período de prueba general de 6 meses, sin indemnización.
// - LCT arts. 150, 155 y 156: vacaciones de 14/21/28/35 días según antigüedad al 31/12;
//   las no gozadas se pagan proporcionales, a razón de sueldo / 25 por día.
// - Ley 23.041: SAC proporcional del semestre. La jurisprudencia mayoritaria suma SAC sobre
//   preaviso, integración y vacaciones no gozadas, pero no sobre la indemnización del art. 245.
// Fuentes: texto de la Ley 27.802 resumido por Estudio Cravaroli y El Cronista (2026); LCT 20.744.
import { formatear as fmt } from '../vaquita/logica.js';
export { parsearMonto, formatear } from '../vaquita/logica.js';

export const VIGENCIA = 'diciembre 2026';
export const MESES_PRUEBA = 6;

const DIA = 86400000;

export function parsearFecha(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ''));
  if (!m) return null;
  const [a, me, d] = [+m[1], +m[2], +m[3]];
  const t = Date.UTC(a, me - 1, d);
  const f = new Date(t);
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== me - 1 || f.getUTCDate() !== d) return null;
  return { a, m: me, d, t };
}

const diasDelMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const entre = (t1, t2) => Math.round((t2 - t1) / DIA) + 1; // días inclusive

// Antigüedad en años, meses y días cumplidos entre dos fechas.
export function antiguedad(ingreso, egreso) {
  const i = parsearFecha(ingreso);
  const e = parsearFecha(egreso);
  if (!i || !e || e.t < i.t) return null;
  let anios = e.a - i.a;
  let meses = e.m - i.m;
  let dias = e.d - i.d;
  if (dias < 0) {
    meses -= 1;
    dias += diasDelMes(e.a, e.m - 1 || 12);
  }
  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }
  return { anios, meses, dias, totalMeses: anios * 12 + meses };
}

// Años que computa el art. 245: la fracción de más de 3 meses suma un año.
export function aniosIndemnizables(ant) {
  if (!ant) return 0;
  const fraccion = ant.meses > 3 || (ant.meses === 3 && ant.dias > 0);
  return ant.anios + (fraccion ? 1 : 0);
}

export function mesesPreaviso(ant) {
  if (!ant || ant.totalMeses < MESES_PRUEBA) return 0;
  const masDe5 = ant.anios > 5 || (ant.anios === 5 && (ant.meses > 0 || ant.dias > 0));
  return masDe5 ? 2 : 1;
}

// Días de vacaciones anuales según la antigüedad que se tendría al 31/12 del año de egreso.
export function diasVacacionesAnuales(ingreso, anioEgreso) {
  const ant = antiguedad(ingreso, `${anioEgreso}-12-31`);
  const a = ant ? ant.anios : 0;
  return a < 5 ? 14 : a < 10 ? 21 : a < 20 ? 28 : 35;
}

// Base del art. 245 con tope de convenio opcional y piso del 67%.
export function baseIndemnizatoria(sueldo, tope = 0) {
  if (!(tope > 0) || sueldo <= tope) return { base: sueldo, topeAplicado: false, piso: false };
  const piso = Math.round(sueldo * 0.67);
  return tope >= piso ? { base: tope, topeAplicado: true, piso: false } : { base: piso, topeAplicado: true, piso: true };
}

/**
 * Calcula la liquidación final.
 * @param {object} p
 * @param {'despido'|'renuncia'} p.modo
 * @param {string} p.ingreso fecha ISO
 * @param {string} p.egreso  fecha ISO (último día trabajado)
 * @param {number} p.sueldo  mejor remuneración mensual, normal y habitual (centavos)
 * @param {number} [p.tope]  tope de convenio (3 × promedio), centavos. 0 = sin tope.
 * @param {boolean} [p.conPreaviso] si el empleador ya preavisó (no se paga preaviso ni integración)
 * @param {number} [p.vacacionesTomadas] días de vacaciones ya gozados en el año de egreso
 */
export function liquidar({ modo = 'despido', ingreso, egreso, sueldo, tope = 0, conPreaviso = false, vacacionesTomadas = 0 }) {
  const i = parsearFecha(ingreso);
  const e = parsearFecha(egreso);
  if (!i || !e) return { error: 'fechas' };
  if (e.t < i.t) return { error: 'orden' };
  if (!(sueldo > 0)) return { error: 'sueldo' };

  const ant = antiguedad(ingreso, egreso);
  const enPrueba = ant.totalMeses < MESES_PRUEBA;
  const dm = diasDelMes(e.a, e.m);
  const items = [];
  const agregar = (id, concepto, articulo, detalle, monto, tipo) => {
    monto = Math.round(monto);
    if (monto > 0) items.push({ id, concepto, articulo, detalle, monto, tipo });
  };

  // Días trabajados del mes de egreso.
  const desdeDia = i.a === e.a && i.m === e.m ? i.d : 1;
  const diasMes = e.d - desdeDia + 1;
  agregar('dias', `Sueldo de ${diasMes} ${diasMes === 1 ? 'día' : 'días'} de ${nombreMes(e.m)}`, 'art. 128', `${diasMes}/${dm} del sueldo`, (sueldo * diasMes) / dm, 'remunerativo');

  // SAC proporcional del semestre.
  const inicioSem = Date.UTC(e.a, e.m <= 6 ? 0 : 6, 1);
  const finSem = Date.UTC(e.a, e.m <= 6 ? 5 : 11, e.m <= 6 ? 30 : 31);
  const diasSem = entre(inicioSem, finSem);
  const diasSac = entre(Math.max(inicioSem, i.t), e.t);
  agregar('sac', 'Aguinaldo proporcional', 'Ley 23.041', `${diasSac} de ${diasSem} días del semestre`, ((sueldo / 2) * diasSac) / diasSem, 'remunerativo');

  // Vacaciones no gozadas proporcionales.
  const anuales = diasVacacionesAnuales(ingreso, e.a);
  const inicioAnio = Date.UTC(e.a, 0, 1);
  const diasAnio = entre(inicioAnio, Date.UTC(e.a, 11, 31));
  const trabajadosAnio = entre(Math.max(inicioAnio, i.t), e.t);
  const proporcionales = (anuales * trabajadosAnio) / diasAnio;
  const tomadas = Math.max(0, Number(vacacionesTomadas) || 0);
  const vacDias = Math.max(0, Math.round((proporcionales - tomadas) * 100) / 100);
  const vac = (sueldo / 25) * vacDias;
  agregar('vac', 'Vacaciones no gozadas', 'art. 156', `${formatearDias(vacDias)} días × sueldo/25 (te tocan ${anuales} al año)`, vac, 'no-remunerativo');
  agregar('sacVac', 'Aguinaldo sobre vacaciones', 'art. 156', '1/12 de las vacaciones', vac / 12, 'no-remunerativo');

  let preavisoMeses = 0;
  let anios = 0;
  let base = null;
  if (modo === 'despido' && !enPrueba) {
    base = baseIndemnizatoria(sueldo, tope);
    anios = Math.max(1, aniosIndemnizables(ant));
    agregar(
      'indem',
      'Indemnización por antigüedad',
      'art. 245',
      `${anios} ${anios === 1 ? 'sueldo' : 'sueldos'} de ${fmt(base.base)}${base.topeAplicado ? (base.piso ? ' (tope, con piso del 67%)' : ' (con tope de convenio)') : ''}`,
      base.base * anios,
      'indemnizatorio',
    );
    if (!conPreaviso) {
      preavisoMeses = mesesPreaviso(ant);
      const pre = sueldo * preavisoMeses;
      agregar('pre', 'Preaviso no otorgado', 'arts. 231 y 232', `${preavisoMeses} ${preavisoMeses === 1 ? 'mes' : 'meses'} de sueldo`, pre, 'indemnizatorio');
      agregar('sacPre', 'Aguinaldo sobre preaviso', 'art. 232', '1/12 del preaviso', pre / 12, 'indemnizatorio');
      const restan = dm - e.d;
      const integ = (sueldo * restan) / dm;
      agregar('integ', 'Integración del mes de despido', 'art. 233', `${restan} ${restan === 1 ? 'día' : 'días'} que faltaban del mes`, integ, 'indemnizatorio');
      agregar('sacInteg', 'Aguinaldo sobre integración', 'art. 233', '1/12 de la integración', integ / 12, 'indemnizatorio');
    }
  }

  const total = items.reduce((s, x) => s + x.monto, 0);
  const indemnizatorio = items.filter((x) => x.tipo === 'indemnizatorio').reduce((s, x) => s + x.monto, 0);
  return { ant, enPrueba, anios, preavisoMeses, base, vacacionesAnuales: anuales, items, total, indemnizatorio };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = (m) => MESES[m - 1];

export function formatearDias(x) {
  return (Math.round(x * 10) / 10).toString().replace('.', ',');
}

export function textoAntiguedad(ant) {
  if (!ant) return '';
  const p = [];
  if (ant.anios) p.push(`${ant.anios} ${ant.anios === 1 ? 'año' : 'años'}`);
  if (ant.meses) p.push(`${ant.meses} ${ant.meses === 1 ? 'mes' : 'meses'}`);
  if (ant.dias || !p.length) p.push(`${ant.dias} ${ant.dias === 1 ? 'día' : 'días'}`);
  return p.length > 1 ? `${p.slice(0, -1).join(', ')} y ${p.at(-1)}` : p[0];
}

