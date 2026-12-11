// Calorías y peso: lógica pura (sin DOM).
//
// Fuentes (consultadas en diciembre 2026):
// - IMC y categorías: OMS, nota descriptiva "Obesidad y sobrepeso"
//   (who.int/es/news-room/fact-sheets/detail/obesity-and-overweight) y tabla OMS
//   de grados de obesidad: bajo peso < 18,5 · normal 18,5–24,9 · sobrepeso 25–29,9 ·
//   obesidad I 30–34,9 · II 35–39,9 · III ≥ 40. Válido para adultos (18 años o más).
// - TMB: ecuación de Mifflin-St Jeor (1990): 10·kg + 6,25·cm − 5·edad + 5 (hombre) / −161 (mujer).
// - Factores de actividad habituales: 1,2 · 1,375 · 1,55 · 1,725 · 1,9.
// - Déficit moderado: unos 500 kcal/día (≈ 0,5 kg por semana, NIH/NHLBI), acotado al 20%
//   del gasto y nunca por debajo de la TMB. Superávit moderado para subir: 300 kcal/día.

export const ACTIVIDADES = [
  { clave: 'sedentaria', factor: 1.2, nombre: 'Casi nada', detalle: 'Trabajo sentado, poco movimiento' },
  { clave: 'ligera', factor: 1.375, nombre: 'Ligera', detalle: 'Caminás o entrenás 1 a 3 veces por semana' },
  { clave: 'moderada', factor: 1.55, nombre: 'Moderada', detalle: 'Entrenás 3 a 5 veces por semana' },
  { clave: 'alta', factor: 1.725, nombre: 'Alta', detalle: 'Entrenás fuerte 6 o 7 veces por semana' },
  { clave: 'muy-alta', factor: 1.9, nombre: 'Muy alta', detalle: 'Trabajo físico pesado o doble turno de entrenamiento' },
];

export const CATEGORIAS = [
  { clave: 'bajo', nombre: 'Bajo peso', min: 0, max: 18.5 },
  { clave: 'normal', nombre: 'Peso normal', min: 18.5, max: 25 },
  { clave: 'sobrepeso', nombre: 'Sobrepeso', min: 25, max: 30 },
  { clave: 'obesidad-1', nombre: 'Obesidad grado I', min: 30, max: 35 },
  { clave: 'obesidad-2', nombre: 'Obesidad grado II', min: 35, max: 40 },
  { clave: 'obesidad-3', nombre: 'Obesidad grado III', min: 40, max: Infinity },
];

export const DEFICIT_KCAL = 500;
export const DEFICIT_MAX_PROPORCION = 0.2;
export const SUPERAVIT_KCAL = 300;

export const LIMITES = {
  edad: [18, 100],
  altura: [120, 230],
  peso: [30, 300],
};

// "72,5" | "72.5" | " 72 kg" -> 72.5 ; vacío o basura -> null
export function parsearNumero(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  const limpio = String(texto ?? '')
    .trim()
    .replace(/[^\d.,-]/g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

export function imc(peso, alturaCm) {
  const m = alturaCm / 100;
  return peso / (m * m);
}

// Se compara contra el IMC redondeado a 1 decimal, como se informa (24,96 -> 25,0 -> sobrepeso).
export function categoriaImc(valor) {
  const v = Math.round(valor * 10) / 10;
  return CATEGORIAS.find((c) => v >= c.min && v < c.max);
}

export function tmb({ sexo, peso, altura, edad }) {
  const base = 10 * peso + 6.25 * altura - 5 * edad;
  return sexo === 'hombre' ? base + 5 : base - 161;
}

// Rango de peso con IMC entre 18,5 y 24,9 para una altura.
export function pesoSaludable(alturaCm) {
  const m2 = (alturaCm / 100) ** 2;
  return { min: Math.ceil(18.5 * m2 * 10) / 10, max: Math.floor(24.9 * m2 * 10) / 10 };
}

const a10 = (n) => Math.round(n / 10) * 10;

export function objetivos(gasto, basal) {
  const deficit = Math.min(DEFICIT_KCAL, gasto * DEFICIT_MAX_PROPORCION);
  const bajarCrudo = gasto - deficit;
  const topeBasal = bajarCrudo < basal;
  return {
    mantener: a10(gasto),
    bajar: a10(topeBasal ? basal : bajarCrudo),
    subir: a10(gasto + SUPERAVIT_KCAL),
    deficit: a10(gasto - (topeBasal ? basal : bajarCrudo)),
    topeBasal,
  };
}

export function validar({ sexo, edad, altura, peso }) {
  const errores = {};
  if (sexo !== 'mujer' && sexo !== 'hombre') errores.sexo = 'Elegí una opción.';
  if (edad === null || edad === undefined) errores.edad = 'Cargá tu edad.';
  else if (edad < LIMITES.edad[0])
    errores.edad = 'Estas fórmulas son para adultos. En menores de 18 el peso se evalúa con tablas de crecimiento.';
  else if (edad > LIMITES.edad[1]) errores.edad = 'Revisá la edad (hasta 100 años).';
  if (altura === null || altura === undefined) errores.altura = 'Cargá tu altura en centímetros.';
  else if (altura < LIMITES.altura[0] || altura > LIMITES.altura[1])
    errores.altura = 'Va en centímetros, entre 120 y 230 (ej: 168).';
  if (peso === null || peso === undefined) errores.peso = 'Cargá tu peso en kilos.';
  else if (peso < LIMITES.peso[0] || peso > LIMITES.peso[1]) errores.peso = 'Va en kilos, entre 30 y 300.';
  return errores;
}

export function calcular(datos) {
  const errores = validar(datos);
  if (Object.keys(errores).length) return { errores };
  const act = ACTIVIDADES.find((a) => a.clave === datos.actividad) ?? ACTIVIDADES[1];
  const valorImc = imc(datos.peso, datos.altura);
  const basal = tmb(datos);
  const gasto = basal * act.factor;
  return {
    imc: Math.round(valorImc * 10) / 10,
    categoria: categoriaImc(valorImc),
    tmb: a10(basal),
    gasto: a10(gasto),
    actividad: act,
    objetivos: objetivos(gasto, basal),
    saludable: pesoSaludable(datos.altura),
  };
}

// Posición (0 a 1) de un IMC en la regla visual que va de 15 a 42.
export const REGLA = { min: 15, max: 42 };
export function posicionEnRegla(valor) {
  return Math.min(1, Math.max(0, (valor - REGLA.min) / (REGLA.max - REGLA.min)));
}

const fmt = (dec) => new Intl.NumberFormat('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
export function formatearNumero(n, decimales = 0) {
  return fmt(decimales).format(n);
}
