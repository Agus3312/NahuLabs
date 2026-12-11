// Medidas de cocina: lógica pura (sin DOM).
//
// Densidades en gramos por mililitro, calculadas a partir de pesos por taza/cucharada de:
//   - King Arthur Baking, "Ingredient Weight Chart" (taza de EE.UU. = 236,6 ml), consultado dic. 2026.
//   - USDA FoodData Central (leche, aceite, crema, yogur, avena: g por taza), consultado dic. 2026.
// Los secos dependen mucho de cómo se llena la taza: estos valores son con el ingrediente
// suelto, echado con cuchara y enrasado con un cuchillo (sin apretar), salvo que diga otra cosa.
// El dulce de leche no figura en esas tablas: usamos 1,3 g/ml, parecido a la leche condensada (1,32).

const TAZA_EEUU = 236.6;
const CDA_EEUU = 14.79;
const CDTA_EEUU = 4.93;

export const INGREDIENTES = [
  { id: 'harina', nombre: 'Harina 0000', densidad: 120 / TAZA_EEUU, nota: 'sin tamizar ni apretar' },
  { id: 'leudante', nombre: 'Harina leudante', densidad: 113 / TAZA_EEUU },
  { id: 'azucar', nombre: 'Azúcar común', densidad: 198 / TAZA_EEUU },
  { id: 'impalpable', nombre: 'Azúcar impalpable', densidad: 113 / TAZA_EEUU },
  { id: 'rubia', nombre: 'Azúcar rubia o negra', densidad: 213 / TAZA_EEUU, nota: 'apretada' },
  { id: 'manteca', nombre: 'Manteca', densidad: 113 / (TAZA_EEUU / 2) },
  { id: 'leche', nombre: 'Leche', densidad: 244 / TAZA_EEUU },
  { id: 'agua', nombre: 'Agua', densidad: 1 },
  { id: 'aceite', nombre: 'Aceite', densidad: 218 / TAZA_EEUU },
  { id: 'crema', nombre: 'Crema de leche', densidad: 238 / TAZA_EEUU },
  { id: 'yogur', nombre: 'Yogur', densidad: 245 / TAZA_EEUU },
  { id: 'miel', nombre: 'Miel', densidad: 21 / CDA_EEUU },
  { id: 'dulce', nombre: 'Dulce de leche', densidad: 1.3, nota: 'aproximado' },
  { id: 'condensada', nombre: 'Leche condensada', densidad: 78 / (TAZA_EEUU / 4) },
  { id: 'cacao', nombre: 'Cacao amargo', densidad: 42 / (TAZA_EEUU / 2) },
  { id: 'maicena', nombre: 'Maicena', densidad: 28 / (TAZA_EEUU / 4) },
  { id: 'arroz', nombre: 'Arroz crudo', densidad: 99 / (TAZA_EEUU / 2) },
  { id: 'avena', nombre: 'Avena arrollada', densidad: 81 / TAZA_EEUU },
  { id: 'coco', nombre: 'Coco rallado', densidad: 85 / TAZA_EEUU },
  { id: 'sal', nombre: 'Sal fina', densidad: 18 / CDA_EEUU },
  { id: 'polvo', nombre: 'Polvo de hornear', densidad: 4 / CDTA_EEUU },
];

export const porId = (id) => INGREDIENTES.find((i) => i.id === id) ?? null;

// Tazas: en Argentina la taza medidora es de 250 ml; las recetas de EE.UU. usan 240 ml.
export const TAZAS = { ar: 250, eeuu: 240 };
export const CDA = 15;
export const CDTA = 5;

export const UNIDADES = ['g', 'ml', 'taza', 'cda', 'cdta'];

// Mililitros que ocupa una unidad de volumen.
export function mlPorUnidad(unidad, tazaMl = TAZAS.ar) {
  return { ml: 1, taza: tazaMl, cda: CDA, cdta: CDTA }[unidad] ?? null;
}

const FRACCIONES = { '¼': 0.25, '⅓': 1 / 3, '½': 0.5, '⅔': 2 / 3, '¾': 0.75, '⅛': 0.125 };

// "1,5" | "1.5" | "1 1/2" | "1½" | "3/4" | "½" -> número. null si no es válido o es negativo.
export function parsearCantidad(texto) {
  let t = String(texto ?? '').trim().replace(',', '.');
  if (!t) return null;
  for (const [s, v] of Object.entries(FRACCIONES)) {
    if (t.includes(s)) t = t.replace(s, ` ${v}`);
  }
  t = t.replace(/\s*\+\s*/g, ' ').trim();
  let total = 0;
  for (const parte of t.split(/\s+/)) {
    let v;
    if (/^\d+\/\d+$/.test(parte)) {
      const [a, b] = parte.split('/').map(Number);
      if (b === 0) return null;
      v = a / b;
    } else if (/^\d*\.?\d+$/.test(parte) || /^\d+\.$/.test(parte)) {
      v = parseFloat(parte);
    } else if (/^0?\.\d+$/.test(parte)) {
      v = parseFloat(parte);
    } else return null;
    total += v;
  }
  return Number.isFinite(total) ? total : null;
}

// Convierte una cantidad entre unidades usando la densidad del ingrediente.
export function convertir(cantidad, desde, hacia, ingrediente, tazaMl = TAZAS.ar) {
  if (!(cantidad >= 0) || !ingrediente) return null;
  const d = ingrediente.densidad;
  const ml = desde === 'g' ? cantidad / d : cantidad * (mlPorUnidad(desde, tazaMl) ?? NaN);
  if (!Number.isFinite(ml)) return null;
  if (hacia === 'g') return ml * d;
  const m = mlPorUnidad(hacia, tazaMl);
  return m ? ml / m : null;
}

// Todas las unidades a la vez (para la lista de equivalencias).
export function equivalencias(cantidad, desde, ingrediente, tazaMl = TAZAS.ar) {
  const r = {};
  for (const u of UNIDADES) r[u] = convertir(cantidad, desde, u, ingrediente, tazaMl);
  return r;
}

const SIMBOLO = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

// Expresa un volumen como lo mediría alguien en la cocina: tazas (con ¼ ⅓ ½ ⅔ ¾),
// cucharadas y cucharaditas (de a media). Devuelve { tazas, fraccion, cdas, cdtas, texto }.
export function medidaCasera(ml, tazaMl = TAZAS.ar) {
  if (!(ml > 0) || !Number.isFinite(ml)) return null;
  const tol = 2.5; // ml de tolerancia: nadie mide más fino que eso
  let tazas = Math.floor((ml + tol) / tazaMl);
  let resto = Math.max(0, ml - tazas * tazaMl);
  let fraccion = null;
  for (let k = SIMBOLO.length - 1; k >= 0; k--) {
    const [f, s] = SIMBOLO[k];
    if (f * tazaMl <= resto + tol) {
      fraccion = { valor: f, simbolo: s };
      resto = Math.max(0, resto - f * tazaMl);
      break;
    }
  }
  let cdas = Math.floor((resto + 1) / CDA);
  resto = Math.max(0, resto - cdas * CDA);
  let cdtas = Math.round(resto / CDTA * 2) / 2;
  if (cdtas >= 3) {
    cdas += 1;
    cdtas = 0;
  }
  const pizca = !tazas && !fraccion && !cdas && !cdtas;
  const partes = [];
  if (tazas || fraccion) {
    const n = `${tazas || ''}${tazas && fraccion ? ' ' : ''}${fraccion ? fraccion.simbolo : ''}`;
    partes.push(`${n} ${tazas > 1 || (tazas === 1 && fraccion) ? 'tazas' : 'taza'}`);
  }
  if (cdas) partes.push(`${cdas} ${cdas === 1 ? 'cda' : 'cdas'}`);
  if (cdtas) partes.push(`${numeroMedio(cdtas)} ${cdtas > 1 ? 'cdtas' : 'cdta'}`);
  return {
    tazas,
    fraccion: fraccion ? fraccion.valor : 0,
    cdas,
    cdtas,
    texto: pizca ? 'una pizca' : partes.join(' + '),
  };
}

function numeroMedio(x) {
  const e = Math.floor(x);
  const m = x - e >= 0.5;
  return `${e || ''}${e && m ? ' ' : ''}${m ? '½' : ''}` || '0';
}

// Número con formato argentino y pocos decimales según el tamaño.
export function formatearNumero(x) {
  if (x === null || !Number.isFinite(x)) return '—';
  const dec = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  const r = Number(x.toFixed(dec));
  return r.toLocaleString('es-AR', { maximumFractionDigits: dec });
}

// ---------- Horno ----------
// Marcas de gas (escala británica Gas Mark) y su temperatura de referencia en °C y °F.
// Fuente: tablas de conversión usuales (p. ej. hacecuentas.com/cocina/temperatura-del-horno, 2026).
export const MARCAS_GAS = [
  { marca: '¼', c: 110, f: 225 },
  { marca: '½', c: 120, f: 250 },
  { marca: '1', c: 140, f: 275 },
  { marca: '2', c: 150, f: 300 },
  { marca: '3', c: 170, f: 325 },
  { marca: '4', c: 180, f: 350 },
  { marca: '5', c: 190, f: 375 },
  { marca: '6', c: 200, f: 400 },
  { marca: '7', c: 220, f: 425 },
  { marca: '8', c: 230, f: 450 },
  { marca: '9', c: 240, f: 475 },
];

export const aFahrenheit = (c) => (c * 9) / 5 + 32;
export const aCelsius = (f) => ((f - 32) * 5) / 9;

// Marca de gas más cercana (null si está fuera de la escala por más de 10 °C).
export function marcaGas(c) {
  if (!Number.isFinite(c)) return null;
  let mejor = null;
  for (const m of MARCAS_GAS) {
    if (!mejor || Math.abs(m.c - c) < Math.abs(mejor.c - c)) mejor = m;
  }
  return Math.abs(mejor.c - c) <= 10 ? mejor.marca : null;
}

// Cómo lo diría una receta argentina. Rangos habituales: suave 140–160, moderado 170–190,
// fuerte 200–230, muy fuerte 240 o más.
export const NIVELES = [
  { id: 'muy-suave', nombre: 'Muy suave', desde: -Infinity, hasta: 135, tipico: 120 },
  { id: 'suave', nombre: 'Suave', desde: 135, hasta: 165, tipico: 150 },
  { id: 'moderado', nombre: 'Moderado', desde: 165, hasta: 195, tipico: 180 },
  { id: 'fuerte', nombre: 'Fuerte', desde: 195, hasta: 235, tipico: 210 },
  { id: 'muy-fuerte', nombre: 'Muy fuerte', desde: 235, hasta: Infinity, tipico: 250 },
];

export function nivelHorno(c) {
  if (!Number.isFinite(c)) return null;
  return NIVELES.find((n) => c >= n.desde && c < n.hasta) ?? null;
}

// Resumen completo de una temperatura en °C.
export function horno(c) {
  if (!Number.isFinite(c)) return null;
  return { c, f: aFahrenheit(c), gas: marcaGas(c), nivel: nivelHorno(c), ventilador: c - 20 };
}
