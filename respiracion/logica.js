// Respiración guiada: lógica pura (sin DOM). Tiempos en segundos.
//
// Patrones:
// - Caja (box breathing) 4-4-4-4: inhalar, retener lleno, exhalar, retener vacío.
// - 4-7-8 (técnica popularizada por Andrew Weil): inhalar 4, retener 7, exhalar 8.
//   Se suele recomendar pocos ciclos al principio (unos 4).
// - Coherente 5-5: unas 6 respiraciones por minuto, sin retenciones.

export const PATRONES = {
  caja: {
    id: 'caja',
    nombre: 'Caja',
    ritmo: '4 · 4 · 4 · 4',
    nota: 'Parejo y estable. Sirve para bajar un cambio antes de algo que te pone nervioso.',
    fases: [
      { tipo: 'inhalar', seg: 4 },
      { tipo: 'retener-lleno', seg: 4 },
      { tipo: 'exhalar', seg: 4 },
      { tipo: 'retener-vacio', seg: 4 },
    ],
  },
  '478': {
    id: '478',
    nombre: '4-7-8',
    ritmo: '4 · 7 · 8',
    nota: 'Exhalación larga, ideal para aflojar antes de dormir. Si te mareás, volvé a respirar normal.',
    fases: [
      { tipo: 'inhalar', seg: 4 },
      { tipo: 'retener-lleno', seg: 7 },
      { tipo: 'exhalar', seg: 8 },
    ],
  },
  coherente: {
    id: 'coherente',
    nombre: 'Coherente',
    ritmo: '5 · 5',
    nota: 'Seis respiraciones por minuto, sin pausas. Para cualquier momento del día.',
    fases: [
      { tipo: 'inhalar', seg: 5 },
      { tipo: 'exhalar', seg: 5 },
    ],
  },
};

export const DURACIONES = [1, 3, 5, 10]; // minutos

export const TEXTOS = {
  inhalar: { verbo: 'Inhalá', detalle: 'por la nariz' },
  'retener-lleno': { verbo: 'Retené', detalle: 'con los pulmones llenos' },
  exhalar: { verbo: 'Exhalá', detalle: 'despacio, por la boca' },
  'retener-vacio': { verbo: 'Esperá', detalle: 'con los pulmones vacíos' },
};

export function duracionCiclo(patron) {
  return patron.fases.reduce((s, f) => s + f.seg, 0);
}

// Cantidad de ciclos completos que más se acerca a los minutos pedidos (mínimo 1).
export function ciclosParaMinutos(patron, minutos) {
  const m = Number(minutos);
  if (!Number.isFinite(m) || m <= 0) return 1;
  return Math.max(1, Math.round((m * 60) / duracionCiclo(patron)));
}

export function duracionSesion(patron, ciclos) {
  return duracionCiclo(patron) * ciclos;
}

// Dónde estamos a los t segundos de una sesión de n ciclos.
export function estadoEn(patron, t, ciclos) {
  const largo = duracionCiclo(patron);
  const total = largo * ciclos;
  const tt = Math.max(0, Number(t) || 0);
  if (tt >= total) {
    return { terminado: true, ciclo: ciclos, indiceFase: patron.fases.length - 1, fase: null, transcurridoFase: 0, restanteFase: 0, progresoFase: 1, progresoTotal: 1, restanteTotal: 0 };
  }
  const ciclo = Math.floor(tt / largo);
  let dentro = tt - ciclo * largo;
  let i = 0;
  while (i < patron.fases.length - 1 && dentro >= patron.fases[i].seg) {
    dentro -= patron.fases[i].seg;
    i++;
  }
  const fase = patron.fases[i];
  return {
    terminado: false,
    ciclo: ciclo + 1,
    indiceFase: i,
    fase,
    transcurridoFase: dentro,
    restanteFase: fase.seg - dentro,
    progresoFase: dentro / fase.seg,
    progresoTotal: tt / total,
    restanteTotal: total - tt,
  };
}

// Número que se muestra en la cuenta regresiva de la fase (4, 3, 2, 1).
export function cuentaRegresiva(restanteFase) {
  return Math.max(1, Math.ceil(restanteFase - 1e-9));
}

// Qué tan "lleno" se ve el círculo (0 vacío, 1 lleno), con curva suave.
export function llenado(tipo, progreso) {
  const p = Math.min(1, Math.max(0, progreso));
  const suave = (1 - Math.cos(Math.PI * p)) / 2;
  if (tipo === 'inhalar') return suave;
  if (tipo === 'exhalar') return 1 - suave;
  if (tipo === 'retener-lleno') return 1;
  return 0;
}

export function formatearTiempo(seg) {
  const s = Math.max(0, Math.round(seg));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

// Patrón de vibración para cada tipo de fase (ms). Inhalar: un toque; retener: dos cortos; exhalar: uno largo.
export function vibracionPara(tipo) {
  if (tipo === 'inhalar') return [60];
  if (tipo === 'exhalar') return [180];
  return [40, 70, 40];
}

export const PREFERENCIAS_POR_DEFECTO = { patron: 'caja', minutos: 3, vibrar: false };

export function validarPreferencias(p) {
  const d = PREFERENCIAS_POR_DEFECTO;
  if (!p || typeof p !== 'object') return { ...d };
  return {
    patron: Object.hasOwn(PATRONES, p.patron) ? p.patron : d.patron,
    minutos: DURACIONES.includes(Number(p.minutos)) ? Number(p.minutos) : d.minutos,
    vibrar: p.vibrar === true,
  };
}
