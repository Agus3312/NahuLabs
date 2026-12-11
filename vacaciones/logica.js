// Días de vacaciones: lógica pura (sin DOM). Fechas como "AAAA-MM-DD", montos en centavos.
//
// Fuente: Ley de Contrato de Trabajo 20.744, arts. 150, 151, 152, 153, 154 y 155,
// con los cambios de la Ley 27.802 de Modernización Laboral (2026), vigente tras el
// levantamiento de la cautelar de la CGT (Cámara Contencioso Administrativo Federal, 2026).
// Datos vigentes a diciembre de 2026.
//  - Art. 150 (sin cambios): 14 / 21 / 28 / 35 días corridos según antigüedad al 31/12
//    del año al que corresponden las vacaciones.
//  - Art. 151 y 153 (sin cambios): hay que haber trabajado al menos la mitad de los días
//    hábiles del año; si no, 1 día de vacaciones cada 20 días trabajados.
//  - Art. 155 (sin cambios): el día de vacaciones de un mensualizado vale sueldo / 25.
//  - Art. 154 (cambió con la Ley 27.802): el período sigue siendo del 1/10 al 30/4,
//    pero el aviso por escrito pasó de 45 a 30 días antes. Se puede fraccionar en tramos
//    de 7 días o más y tomar fuera de temporada, siempre de mutuo acuerdo.

export const AVISO_DIAS = 30;
export const AVISO_DIAS_ANTERIOR = 45;
export const VIGENCIA = 'diciembre de 2026';

const DIA_MS = 86400000;

// "2026-03-01" -> Date en UTC (o null si no es una fecha real).
export function aFecha(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto ?? '').trim());
  if (!m) return null;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(a, me - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === me - 1 && f.getUTCDate() === d ? f : null;
}

export function aTexto(f) {
  return f.toISOString().slice(0, 10);
}

export function sumarDias(f, n) {
  return new Date(f.getTime() + n * DIA_MS);
}

// Años, meses y días cumplidos entre dos fechas (desde <= hasta).
export function antiguedad(desde, hasta) {
  let anios = hasta.getUTCFullYear() - desde.getUTCFullYear();
  let meses = hasta.getUTCMonth() - desde.getUTCMonth();
  let dias = hasta.getUTCDate() - desde.getUTCDate();
  if (dias < 0) {
    meses -= 1;
    dias += new Date(Date.UTC(hasta.getUTCFullYear(), hasta.getUTCMonth(), 0)).getUTCDate();
  }
  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }
  return { anios, meses, dias, exacta: meses === 0 && dias === 0 };
}

// Art. 150: "no exceda de 5 años" = 14; "mayor de 5 y no exceda de 10" = 21; etc.
// Con exactamente 5 años cumplidos todavía corresponden 14.
export function diasPorAntiguedad(a) {
  const masDe = (n) => a.anios > n || (a.anios === n && !a.exacta);
  if (masDe(20)) return 35;
  if (masDe(10)) return 28;
  if (masDe(5)) return 21;
  return 14;
}

// Días hábiles entre dos fechas inclusive. sabados=true cuenta lunes a sábado.
// No descuenta feriados (es una aproximación).
export function diasHabiles(desde, hasta, sabados = false) {
  let n = 0;
  for (let t = desde.getTime(); t <= hasta.getTime(); t += DIA_MS) {
    const d = new Date(t).getUTCDay();
    if (d !== 0 && (sabados || d !== 6)) n++;
  }
  return n;
}

// Cálculo principal.
// ingreso: "AAAA-MM-DD"; anio: año al que corresponden las vacaciones;
// sabados: si la jornada incluye sábados; trabajados: días realmente trabajados en el año
// (opcional; si no se da, se asumen todos los hábiles desde el ingreso).
export function calcularDias({ ingreso, anio, sabados = false, trabajados = null }) {
  const fIngreso = aFecha(ingreso);
  if (!fIngreso || !Number.isInteger(anio)) return { error: 'fecha' };
  const cierre = new Date(Date.UTC(anio, 11, 31));
  if (fIngreso > cierre) return { error: 'futuro' };
  const inicioAnio = new Date(Date.UTC(anio, 0, 1));
  const ant = antiguedad(fIngreso, cierre);
  const completos = diasPorAntiguedad(ant);
  const habilesAnio = diasHabiles(inicioAnio, cierre, sabados);
  const desde = fIngreso > inicioAnio ? fIngreso : inicioAnio;
  const posibles = diasHabiles(desde, cierre, sabados);
  let efectivos = posibles;
  if (trabajados !== null && trabajados !== undefined) {
    if (!Number.isInteger(trabajados) || trabajados < 0) return { error: 'trabajados' };
    efectivos = Math.min(trabajados, posibles);
  }
  const minimo = Math.ceil(habilesAnio / 2);
  const completo = efectivos >= minimo;
  const dias = completo ? completos : Math.floor(efectivos / 20);
  return { dias, completo, completos, antiguedad: ant, habilesAnio, minimo, efectivos };
}

// Art. 155: cada día de vacaciones vale sueldo/25; trabajando valdría sueldo/30.
export function plata(sueldo, dias) {
  if (!Number.isFinite(sueldo) || sueldo <= 0 || dias <= 0) return null;
  const pago = Math.round((sueldo * dias) / 25);
  const normal = Math.round((sueldo * dias) / 30);
  return { pago, normal, plus: pago - normal, porDia: Math.round(sueldo / 25) };
}

// Fechas: fin del descanso, fecha límite de aviso y chequeos del período legal.
export function fechas({ inicio, dias, anio }) {
  const fInicio = aFecha(inicio);
  if (!fInicio || dias <= 0) return null;
  const fin = sumarDias(fInicio, dias - 1);
  const desdeLegal = new Date(Date.UTC(anio, 9, 1));
  const hastaLegal = new Date(Date.UTC(anio + 1, 3, 30));
  return {
    inicio: fInicio,
    fin,
    vuelta: sumarDias(fin, 1),
    aviso: sumarDias(fInicio, -AVISO_DIAS),
    avisoAnterior: sumarDias(fInicio, -AVISO_DIAS_ANTERIOR),
    desdeLegal,
    hastaLegal,
    dentroDelPeriodo: fInicio >= desdeLegal && fin <= hastaLegal,
    lunes: fInicio.getUTCDay() === 1,
  };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Date -> "lunes 4 de enero de 2027" (o sin día de semana / sin año).
export function fechaLarga(f, { semana = true, anio = true } = {}) {
  const base = `${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}${anio ? ` de ${f.getUTCFullYear()}` : ''}`;
  return semana ? `${DIAS_SEM[f.getUTCDay()]} ${base}` : base;
}

export function textoAntiguedad(a) {
  const partes = [];
  if (a.anios) partes.push(`${a.anios} ${a.anios === 1 ? 'año' : 'años'}`);
  if (a.meses) partes.push(`${a.meses} ${a.meses === 1 ? 'mes' : 'meses'}`);
  if (!a.anios && !a.meses) partes.push(`${a.dias + 1} ${a.dias === 0 ? 'día' : 'días'}`);
  return partes.join(' y ');
}
