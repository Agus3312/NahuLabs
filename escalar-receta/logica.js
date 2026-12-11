// Escalar receta: lógica pura. Lee renglones de ingredientes en texto libre,
// detecta la cantidad (3, 1,5, 1/2, 1 y 1/2, ½, "media", "una"...) y la unidad,
// y la reescala con redondeos de cocina: huevos enteros, tazas en cuartos y tercios,
// gramos de a 5, kilos que bajan a gramos, etc.

const FRACS = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const FR = '[½¼¾⅓⅔⅛⅜⅝⅞]';
const PALABRAS = { medio: 0.5, media: 0.5, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };

const UNIDADES = {
  g: ['g', 'gr', 'grs', 'grm', 'gramo', 'gramos'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogramo', 'kilogramos'],
  ml: ['ml', 'cc', 'cm3', 'mililitro', 'mililitros'],
  l: ['l', 'lt', 'lts', 'litro', 'litros'],
  taza: ['taza', 'tazas', 'tz', 'pocillo', 'pocillos'],
  cda: ['cda', 'cdas', 'cucharada', 'cucharadas'],
  cdta: ['cdta', 'cdtas', 'cdita', 'cditas', 'cucharadita', 'cucharaditas'],
  pizca: ['pizca', 'pizcas'],
};
const TIPO_DE = {};
for (const [tipo, lista] of Object.entries(UNIDADES)) for (const w of lista) TIPO_DE[w] = tipo;
const ABREVIATURAS = new Set(['g', 'gr', 'grs', 'grm', 'kg', 'kgs', 'ml', 'cc', 'cm3', 'l', 'lt', 'lts', 'tz', 'cda', 'cdas', 'cdta', 'cdtas', 'cdita', 'cditas']);

// ---------- números ----------

function numero(t) {
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t.replace(',', '.'));
}

// Formato argentino: 1.250 · 7,5 · 0,25
export function formatearNumero(v, dec = 2) {
  const r = Number(v.toFixed(dec));
  const [ent, frac] = String(Math.abs(r)).split('.');
  const miles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (r < 0 ? '-' : '') + miles + (frac ? ',' + frac : '');
}

export function formatearFactor(f) {
  return '×' + formatearNumero(f, 2);
}

// "4", "2,5", " 6 " -> número > 0; si no, null.
export function parsearPositivo(t) {
  const s = String(t ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n < 100000 ? n : null;
}

// Lee una cantidad al principio de `s`. Devuelve { valor, largo, fraccion } o null.
const REGLAS = [
  [new RegExp(`^(\\d+)(?:\\s+y\\s+|\\s+)(\\d+)\\s*/\\s*(\\d+)`), (m) => +m[1] + +m[2] / +m[3], true],
  [new RegExp(`^(\\d+)\\s*(?:y\\s+)?(${FR})`), (m) => +m[1] + FRACS[m[2]], true],
  [/^(\d+)\s+y\s+(medio|media)\b/i, (m) => +m[1] + 0.5, true],
  [/^(\d+)\s*\/\s*(\d+)/, (m) => +m[1] / +m[2], true],
  [new RegExp(`^(${FR})`), (m) => FRACS[m[1]], true],
  [/^(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)/, (m) => numero(m[1]), false],
];

function leerCantidad(s, conPalabras) {
  for (const [re, valor, fraccion] of REGLAS) {
    const m = s.match(re);
    if (m) {
      const v = valor(m);
      if (!Number.isFinite(v) || v <= 0) return null;
      if (/^0{3,}$/.test(m[0])) return null; // harina 000 / 0000
      return { valor: v, largo: m[0].length, fraccion };
    }
  }
  if (conPalabras) {
    const m = s.match(/^(medio|media|una|uno|un|dos|tres|cuatro|cinco|seis)(?=\s)/i);
    if (m) return { valor: PALABRAS[m[1].toLowerCase()], largo: m[0].length, fraccion: /^med/i.test(m[1]) };
  }
  return null;
}

// Busca la cantidad del renglón (con rango opcional "2 a 3", "2-3").
function encontrar(linea) {
  const inicio = linea.match(/^\s*(?:[-•*·–]\s*)?/)[0].length;
  for (let i = inicio; i < linea.length; i++) {
    const c = linea[i];
    if (i !== inicio && !/[\d½¼¾⅓⅔⅛⅜⅝⅞]/.test(c)) continue;
    if (i > 0 && /[\p{L}\d.,/]/u.test(linea[i - 1])) continue;
    const q = leerCantidad(linea.slice(i), i === inicio);
    if (!q) continue;
    let fin = i + q.largo;
    // Temperaturas y tiempos no son cantidades de ingredientes.
    if (/^\s*(°|º|grados\b|min\b|minutos\b|hs\b|horas?\b|seg)/i.test(linea.slice(fin))) continue;
    let hasta = null;
    let sep = '';
    const r = linea.slice(fin).match(/^(\s*(?:-|–|a)\s*)/);
    if (r) {
      const q2 = leerCantidad(linea.slice(fin + r[1].length), false);
      if (q2 && q2.valor > q.valor) {
        hasta = q2;
        sep = r[1];
        fin += r[1].length + q2.largo;
      }
    }
    return { pos: i, fin, q, hasta, sep };
  }
  return null;
}

// ---------- redondeos ----------

function fraccionTexto(ent, num, den) {
  if (!num) return String(ent);
  return ent ? `${ent} y ${num}/${den}` : `${num}/${den}`;
}

// Cuartos y tercios (y octavos para cantidades chicas): "1 y 1/2", "2/3", "1/8".
export function aFraccionCocina(v) {
  if (v >= 10) {
    const r = Math.round(v);
    return { valor: r, texto: formatearNumero(r, 0) };
  }
  const ent = Math.floor(v);
  const fracs = v >= 3 ? [[0, 1], [1, 2]] : [[0, 1], [1, 4], [1, 3], [1, 2], [2, 3], [3, 4]];
  if (v < 1) fracs.push([1, 8]);
  let mejor = null;
  for (const e of [ent, ent + 1]) {
    for (const [n, d] of fracs) {
      const val = e + n / d;
      if (val <= 0) continue;
      const dif = Math.abs(val - v);
      if (!mejor || dif < mejor.dif - 1e-9) mejor = { dif, val, e, n, d };
    }
  }
  return { valor: mejor.val, texto: fraccionTexto(mejor.e, mejor.n, mejor.d) };
}

// Medios: para cebollas, latas, dientes de ajo...
function aMedios(v) {
  if (v >= 10) return { valor: Math.round(v), texto: formatearNumero(Math.round(v), 0) };
  const r = Math.max(0.5, Math.round(v * 2) / 2);
  return { valor: r, texto: fraccionTexto(Math.floor(r), r % 1 ? 1 : 0, 2) };
}

// Gramos y mililitros: de a 0,5 / 1 / 5 / 10 según el tamaño.
export function redondearMetrico(v) {
  const paso = v < 10 ? 0.5 : v < 100 ? 1 : v < 1000 ? 5 : 10;
  const r = Math.max(paso, Math.round(v / paso) * paso);
  return { valor: r, texto: formatearNumero(r, 1) };
}

// ---------- plurales ----------

const esPlural = (w) => /s$/i.test(w) && !/(ás|és|ís|ós|ús)$/i.test(w);

export function pluralizar(w) {
  if (esPlural(w)) return w;
  if (/z$/i.test(w)) return w.slice(0, -1) + 'ces';
  if (/ón$/i.test(w)) return w.slice(0, -2) + 'ones';
  if (/[aeiouáéó]$/i.test(w)) return w + 's';
  return w + 'es';
}

export function singularizar(w) {
  if (!esPlural(w)) return w;
  if (/ces$/i.test(w)) return w.slice(0, -3) + 'z';
  if (/ones$/i.test(w)) return w.slice(0, -4) + 'ón';
  if (w.length > 4 && /[dlnr]es$/i.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

const concordar = (w, valor) => (valor > 1 ? pluralizar(w) : singularizar(w));

// ---------- escalar un renglón ----------

function redondear(tipo, v, fraccion) {
  switch (tipo) {
    case 'g':
    case 'ml':
      return redondearMetrico(v);
    case 'kg':
    case 'l': {
      const q = Math.round(v * 4) / 4;
      if (fraccion && q > 0 && Math.abs(q - v) / v <= 0.04) return aFraccionCocina(q);
      if (v < 1) return { ...redondearMetrico(v * 1000), cambiaUnidad: tipo === 'kg' ? 'g' : 'ml' };
      const r = Math.round(v * 100) / 100;
      return { valor: r, texto: formatearNumero(r, 2) };
    }
    case 'huevo': {
      const r = Math.max(1, Math.round(v));
      return { valor: r, texto: String(r) };
    }
    case 'unidad':
      return aMedios(v);
    default:
      return aFraccionCocina(v);
  }
}

export function escalarLinea(linea, factor) {
  const original = String(linea ?? '');
  if (!original.trim()) return { tipo: 'vacia', texto: '', original };
  const f = encontrar(original);
  if (!f) {
    const titulo = /:\s*$/.test(original.trim());
    return { tipo: titulo ? 'titulo' : 'texto', texto: original.trim(), original };
  }
  const prefijo = original.slice(0, f.pos).replace(/^\s*(?:[-•*·–]\s*)?/, '');
  let resto = original.slice(f.fin);

  // Unidad o sustantivo que sigue a la cantidad.
  const mu = resto.match(/^(\s*)([\p{L}][\p{L}\d]*)(\.?)/u);
  const palabra = mu ? mu[2] : '';
  let tipo = TIPO_DE[palabra.toLowerCase()] || 'unidad';
  if (tipo === 'unidad' && /huev|yema|clara/i.test(original)) tipo = 'huevo';

  const fraccion = f.q.fraccion || (f.hasta?.fraccion ?? false);
  const a = redondear(tipo, f.q.valor * factor, fraccion);
  const b = f.hasta ? redondear(tipo, f.hasta.valor * factor, fraccion) : null;
  if (b && a.cambiaUnidad !== b.cambiaUnidad) delete b.cambiaUnidad, delete a.cambiaUnidad;

  let cantidad = b ? `${a.texto}${f.sep}${b.texto}` : a.texto;
  const valorFinal = b ? b.valor : a.valor;

  // Ajustar la palabra siguiente: cambio de unidad (kg -> g) o singular/plural.
  if (mu) {
    let nueva = palabra;
    if (a.cambiaUnidad) nueva = a.cambiaUnidad;
    else if (!ABREVIATURAS.has(palabra.toLowerCase()) && palabra.length >= 3 && !/^(de|del|con|para|y)$/i.test(palabra))
      nueva = concordar(palabra, valorFinal);
    const punto = a.cambiaUnidad ? '' : mu[3];
    resto = mu[1] + nueva + punto + resto.slice(mu[0].length);
  }

  let nota = '';
  const exacto = f.q.valor * factor;
  if (tipo === 'huevo' && !b && Math.abs(exacto - a.valor) >= 0.2)
    nota = `da ${formatearNumero(exacto, 1)}: ${exacto < a.valor ? 'elegí huevos chicos' : 'elegí huevos grandes'}`;

  const pre = prefijo.trim() ? prefijo : '';
  return { tipo: 'ingrediente', prefijo: pre, cantidad, resto, texto: (pre + cantidad + resto).trim(), nota, original };
}

export function escalarReceta(texto, factor) {
  const lineas = String(texto ?? '').replace(/\r/g, '').split('\n');
  // Sacar renglones vacíos del principio y del final.
  while (lineas.length && !lineas[0].trim()) lineas.shift();
  while (lineas.length && !lineas[lineas.length - 1].trim()) lineas.pop();
  return lineas.map((l) => escalarLinea(l, factor));
}

// ---------- moldes ----------

// Superficie en cm²: redondo { diametro } o rectangular { largo, ancho }.
export function superficie(m) {
  if (!m) return null;
  if (m.forma === 'redondo') return m.diametro > 0 ? Math.PI * (m.diametro / 2) ** 2 : null;
  return m.largo > 0 && m.ancho > 0 ? m.largo * m.ancho : null;
}

export function factorMolde(original, nuevo) {
  const a = superficie(original);
  const b = superficie(nuevo);
  return a && b ? b / a : null;
}

export function factorPorciones(original, nuevas) {
  return original > 0 && nuevas > 0 ? nuevas / original : null;
}

export function textoParaCopiar(lineas, encabezado) {
  const cuerpo = lineas.map((l) => {
    if (l.tipo === 'vacia') return '';
    if (l.tipo === 'titulo') return l.texto;
    return `- ${l.texto}`;
  });
  return [encabezado, '', ...cuerpo].join('\n').trim();
}
