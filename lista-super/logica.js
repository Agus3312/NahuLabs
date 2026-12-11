// Lista del súper: lógica pura (sin DOM). Categorías por palabras, cantidades,
// frecuentes, texto para WhatsApp y codificación para compartir por link.

// Orden aproximado de un recorrido por el súper (las góndolas frescas primero).
export const CATEGORIAS = [
  { id: 'verduleria', nombre: 'Verdulería' },
  { id: 'carniceria', nombre: 'Carnicería y pollería' },
  { id: 'fiambreria', nombre: 'Fiambrería' },
  { id: 'lacteos', nombre: 'Lácteos y frescos' },
  { id: 'panaderia', nombre: 'Panadería' },
  { id: 'almacen', nombre: 'Almacén' },
  { id: 'bebidas', nombre: 'Bebidas' },
  { id: 'congelados', nombre: 'Congelados' },
  { id: 'limpieza', nombre: 'Limpieza' },
  { id: 'perfumeria', nombre: 'Perfumería' },
  { id: 'mascotas', nombre: 'Mascotas' },
  { id: 'otros', nombre: 'Otros' },
];
const IDS = new Set(CATEGORIAS.map((c) => c.id));
export const nombreCategoria = (id) => CATEGORIAS.find((c) => c.id === id)?.nombre ?? 'Otros';

// Palabras clave (sin tildes, en singular o como raíz). Gana la coincidencia más larga,
// así "dulce de leche" va a Almacén y no a Lácteos.
const PALABRAS = {
  verduleria:
    'papa batata cebolla cebolla de verdeo ajo tomate lechuga zanahoria zapallo zapallito calabaza berenjena morron pimiento choclo acelga espinaca rucula repollo brocoli coliflor pepino apio puerro remolacha rabanito palta limon naranja mandarina pomelo manzana pera banana frutilla uva durazno ciruela kiwi anana melon sandia mango frambuesa arandano perejil albahaca cilantro verdura fruta champinon hongo jengibre',
  carniceria:
    'carne asado vacio matambre bife milanesa nalga cuadril peceto lomo colita entrana costilla falda osobuco paleta roast beef carne picada picada pollo pata muslo suprema pechuga alita chorizo morcilla molleja chinchulin mondongo hamburguesa cerdo bondiola pechito solomillo cordero pescado merluza salmon atun fresco langostino',
  fiambreria:
    'jamon jamon cocido jamon crudo salame salamin queso de maquina mortadela leberwurst bondiola feteada fiambre lomito panceta matambre arrollado aceituna',
  lacteos:
    'leche yogur yogurt manteca crema crema de leche queso queso rallado queso crema ricota mozzarella muzzarella cremoso reggianito postre flan huevo huevos tapa de empanada tapas tapa de tarta masa de tarta pascualina ravioles sorrentinos noquis fideos frescos tallarines frescos levadura',
  panaderia: 'pan pan lactal lactal baguette flauta felipe mignon factura medialuna bizcocho bizcochito galleta de arroz grisin prepizza pizzeta budin torta alfajor pan rallado',
  almacen:
    'yerba cafe te mate cocido azucar edulcorante harina harina leudante fideo fideos arroz polenta lenteja garbanzo poroto aceite aceite de oliva vinagre sal pimienta oregano pimenton comino condimento caldo sopa pure de tomate tomate triturado salsa mayonesa ketchup mostaza galletita galletitas cereal avena granola mermelada dulce de leche dulce de batata dulce de membrillo miel cacao chocolate atun en lata lata arveja choclo en lata durazno en almibar snack papas fritas mani palitos turron caramelo chicle pure instantaneo bizcochuelo gelatina premezcla maicena leche en polvo',
  bebidas:
    'agua agua mineral soda gaseosa coca coca cola sprite fanta pepsi cerveza vino fernet aperitivo jugo jugo en polvo tang clight isotonica gatorade powerade energizante sidra champagne espumante whisky vodka gin ron amargo terma',
  congelados: 'helado hielo congelado congelada papas congeladas papas noisette hamburguesas congeladas medallon nugget bocadito patita espinaca congelada vegetales congelados pizza congelada empanadas congeladas',
  limpieza:
    'lavandina detergente jabon en polvo jabon liquido para ropa suavizante limpiador desinfectante desengrasante cif mr musculo esponja virulana trapo rejilla escoba secador bolsa de residuo bolsas de residuo bolsa de consorcio papel de cocina rollo de cocina servilleta insecticida raid fosforo encendedor quitamanchas limpiavidrios lustramuebles cera aromatizante pastilla de inodoro guante',
  perfumeria:
    'shampoo champu acondicionador jabon jabon de tocador desodorante pasta dental dentifrico cepillo de dientes hilo dental enjuague bucal papel higienico papel toilet panuelo pañuelo toallita toalla femenina toallitas humedas tampon protector diario afeitadora maquinita espuma de afeitar crema de enjuague crema corporal protector solar repelente algodon hisopo panal pañal alcohol en gel curita',
  mascotas: 'alimento para perro alimento para gato balanceado comida de perro comida de gato piedras sanitarias arena para gato dog chow cat chow pedigree whiskas',
};

const LISTA = Object.entries(PALABRAS)
  .flatMap(([cat, txt]) => frasesDe(txt).map((k) => ({ cat, k })))
  .sort((a, b) => b.k.length - a.k.length);

// Separa la lista de palabras: frases conocidas de varias palabras + sueltas.
function frasesDe(txt) {
  const palabras = txt.split(/\s+/);
  const frases = new Set();
  // Toda secuencia de 1 a 4 palabras consecutivas que aparezca en el texto original
  // sería ambigua; por eso definimos las frases compuestas como las que contienen
  // conectores ("de", "en", "para") o que aparecen juntas a propósito.
  for (let i = 0; i < palabras.length; i++) {
    frases.add(palabras[i]);
    for (let j = i + 1; j < Math.min(palabras.length, i + 4); j++) frases.add(palabras.slice(i, j + 1).join(' '));
  }
  // Sacamos frases que no son conectadas (dos sustantivos sueltos pegados no son una frase real),
  // salvo combinaciones explícitas de dos palabras: solo dejamos multi-palabra si existe en el texto
  // como tal y la necesitamos. Para no generar falsos positivos, una frase multi-palabra solo puede
  // coincidir con un nombre que la contiene entera, lo cual es inocuo.
  return [...frases].filter((f) => f.length > 1 && !/^(de|en|para|con|la|el)$/.test(f));
}

export function normalizar(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Quita plurales simples para comparar: "tomates" -> "tomate", "limones" -> "limon".
function singular(p) {
  if (p.length > 4 && p.endsWith('es') && !/[aeiou]es$/.test(p)) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith('s')) return p.slice(0, -1);
  return p;
}
const formaBase = (s) => normalizar(s).split(' ').map(singular).join(' ');

// ¿La frase clave aparece como palabras completas dentro del nombre?
function contiene(nombreBase, clave) {
  const k = formaBase(clave);
  return (' ' + nombreBase + ' ').includes(' ' + k + ' ');
}

export function categorizar(nombre, aprendidas = {}) {
  const n = normalizar(nombre);
  if (!n) return 'otros';
  const base = formaBase(n);
  if (aprendidas[base] && IDS.has(aprendidas[base])) return aprendidas[base];
  for (const { cat, k } of LISTA) if (contiene(base, k)) return cat;
  return 'otros';
}

// "2 kg de papa" -> { nombre: "papa", cantidad: "2 kg" }
// "leche x3" -> { nombre: "leche", cantidad: "3" } · "3 yogures" -> { nombre: "yogures", cantidad: "3" }
const UNIDADES =
  'kg|kgs|kilo|kilos|g|gr|grs|gramos|l|lt|lts|litro|litros|ml|cc|u|un|unid|unidades|paq|paquete|paquetes|caja|cajas|lata|latas|botella|botellas|bolsa|bolsas|docena|docenas|media docena|maple|maples|pack|packs|sachet|sachets|frasco|frascos|rollo|rollos|atado|atados|planta|plantas|horma|feta|fetas|bandeja|bandejas';
const RE_INICIO = new RegExp(
  `^(?:(\\d+(?:[.,]\\d+)?|\\d+\\/\\d+|medio|media|un|una|dos|tres|cuatro|cinco|seis)\\s*(${UNIDADES})?\\.?|(${UNIDADES}))\\s+(?:de\\s+)?(.+)$`,
  'i',
);
const RE_FINAL = /^(.+?)\s+(?:x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|lt|ml|u|un)?$/i;
const PALABRAS_NUM = { un: '1', una: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', medio: '½', media: '½' };

export function parsearEntrada(texto) {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!t) return null;
  let m = t.match(RE_INICIO);
  if (m) {
    const num = m[1] ? (PALABRAS_NUM[m[1].toLowerCase()] ?? m[1]) : '';
    const uni = (m[2] || m[3] || '').toLowerCase();
    // "un pan" no es una cantidad útil: dejamos el nombre limpio y cantidad vacía.
    const cantidad = num === '1' && !uni ? '' : [num, uni].filter(Boolean).join(' ');
    const nombre = m[4].trim();
    if (nombre) return { nombre: capitalizar(nombre), cantidad };
  }
  m = t.match(RE_FINAL);
  if (m && !/\d/.test(m[1])) {
    return { nombre: capitalizar(m[1].replace(/\s+x$/i, '').trim()), cantidad: [m[2], m[3]?.toLowerCase()].filter(Boolean).join(' ') };
  }
  return { nombre: capitalizar(t), cantidad: '' };
}

const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- estado ----------

export const vacio = () => ({ items: [], historial: {}, aprendidas: {} });

const clave = (nombre) => formaBase(nombre);

export function agregar(e, texto, id) {
  const p = parsearEntrada(texto);
  if (!p) return e;
  const k = clave(p.nombre);
  const cat = categorizar(p.nombre, e.aprendidas);
  const hist = e.historial[k];
  const historial = {
    ...e.historial,
    [k]: { nombre: hist?.nombre ?? p.nombre, cat, veces: (hist?.veces ?? 0) + 1 },
  };
  const existente = e.items.find((it) => clave(it.nombre) === k);
  if (existente) {
    // Ya estaba: lo volvemos a "por comprar" y actualizamos la cantidad si vino una.
    const items = e.items.map((it) =>
      it === existente ? { ...it, comprado: false, cantidad: p.cantidad || it.cantidad } : it,
    );
    return { ...e, items, historial };
  }
  return { ...e, items: [...e.items, { id, nombre: p.nombre, cantidad: p.cantidad, cat, comprado: false }], historial };
}

export const alternar = (e, id) => ({ ...e, items: e.items.map((it) => (it.id === id ? { ...it, comprado: !it.comprado } : it)) });
export const quitar = (e, id) => ({ ...e, items: e.items.filter((it) => it.id !== id) });
export const borrarComprados = (e) => ({ ...e, items: e.items.filter((it) => !it.comprado) });

export function editar(e, id, { cantidad, cat }) {
  const it = e.items.find((i) => i.id === id);
  if (!it) return e;
  const nuevo = { ...it };
  if (cantidad !== undefined) nuevo.cantidad = String(cantidad).trim().slice(0, 20);
  let aprendidas = e.aprendidas;
  let historial = e.historial;
  if (cat !== undefined && IDS.has(cat)) {
    nuevo.cat = cat;
    const k = clave(it.nombre);
    // Se recuerda para la próxima vez que se cargue lo mismo.
    aprendidas = { ...aprendidas, [k]: cat };
    if (historial[k]) historial = { ...historial, [k]: { ...historial[k], cat } };
  }
  return { ...e, items: e.items.map((i) => (i.id === id ? nuevo : i)), aprendidas, historial };
}

// Agrupa por categoría en el orden del recorrido. Dentro de cada góndola, lo pendiente primero.
export function agrupar(items) {
  return CATEGORIAS.map((c) => ({
    ...c,
    items: items.filter((it) => it.cat === c.id).sort((a, b) => Number(a.comprado) - Number(b.comprado)),
  })).filter((g) => g.items.length);
}

export function contar(items) {
  const comprados = items.filter((i) => i.comprado).length;
  return { total: items.length, comprados, pendientes: items.length - comprados };
}

const BASICOS = ['Leche', 'Pan', 'Huevos', 'Yerba', 'Tomate', 'Papa', 'Banana', 'Fideos', 'Queso cremoso', 'Papel higiénico', 'Detergente', 'Agua'];

// Ítems frecuentes de un toque: los más cargados del historial, completados con básicos.
// No muestra lo que ya está pendiente en la lista.
export function frecuentes(e, n = 10) {
  const pendientes = new Set(e.items.filter((i) => !i.comprado).map((i) => clave(i.nombre)));
  const vistos = new Set();
  const salida = [];
  const usados = Object.entries(e.historial)
    .sort((a, b) => b[1].veces - a[1].veces || a[1].nombre.localeCompare(b[1].nombre))
    .map(([k, v]) => ({ k, nombre: v.nombre }));
  const basicos = BASICOS.map((nombre) => ({ k: clave(nombre), nombre }));
  for (const f of [...usados, ...basicos]) {
    if (salida.length >= n) break;
    if (pendientes.has(f.k) || vistos.has(f.k)) continue;
    vistos.add(f.k);
    salida.push(f.nombre);
  }
  return salida;
}

// Texto para pegar en WhatsApp (*negrita*). Solo lo que falta comprar.
export function textoWhatsApp(items) {
  const pendientes = items.filter((i) => !i.comprado);
  if (!pendientes.length) return '';
  const bloques = agrupar(pendientes).map(
    (g) => `*${g.nombre}*\n` + g.items.map((i) => `• ${i.nombre}${i.cantidad ? ` (${i.cantidad})` : ''}`).join('\n'),
  );
  return `🛒 *Lista del súper*\n\n${bloques.join('\n\n')}`;
}

// ---------- compartir por link ----------

export function codificar(items) {
  const datos = items.filter((i) => !i.comprado).map((i) => [i.nombre, i.cantidad || '', i.cat]);
  const bytes = new TextEncoder().encode(JSON.stringify(datos));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodificar(txt, nuevoId) {
  try {
    const b64 = String(txt).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const datos = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!Array.isArray(datos)) return null;
    return datos
      .filter((d) => Array.isArray(d) && typeof d[0] === 'string' && d[0].trim())
      .slice(0, 300)
      .map(([nombre, cantidad, cat]) => ({
        id: nuevoId(),
        nombre: nombre.trim().slice(0, 80),
        cantidad: String(cantidad ?? '').slice(0, 20),
        cat: IDS.has(cat) ? cat : categorizar(nombre),
        comprado: false,
      }));
  } catch {
    return null;
  }
}

// Suma ítems recibidos por link sin duplicar los que ya están.
export function fusionar(e, nuevos) {
  const ya = new Set(e.items.map((i) => clave(i.nombre)));
  const agregados = nuevos.filter((n) => !ya.has(clave(n.nombre)));
  return { ...e, items: [...e.items, ...agregados] };
}

// Valida lo que viene de localStorage.
export function sanear(d) {
  const e = vacio();
  if (!d || typeof d !== 'object') return e;
  if (Array.isArray(d.items))
    e.items = d.items
      .filter((i) => i && typeof i.nombre === 'string' && typeof i.id === 'string')
      .map((i) => ({ id: i.id, nombre: i.nombre, cantidad: String(i.cantidad ?? ''), cat: IDS.has(i.cat) ? i.cat : 'otros', comprado: !!i.comprado }));
  if (d.historial && typeof d.historial === 'object') e.historial = d.historial;
  if (d.aprendidas && typeof d.aprendidas === 'object') e.aprendidas = d.aprendidas;
  return e;
}
