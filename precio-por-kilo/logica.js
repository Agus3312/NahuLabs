// Precio por kilo: lógica pura para comparar presentaciones de un mismo producto.
// Precios en centavos (enteros). Contenidos en números decimales.
import { parsearMonto, formatear } from '../vaquita/logica.js';

export { parsearMonto, formatear };

// Cada unidad se lleva a su base: kilo, litro o unidad.
export const UNIDADES = {
  g: { dim: 'masa', factor: 0.001, nombre: 'g' },
  kg: { dim: 'masa', factor: 1, nombre: 'kg' },
  ml: { dim: 'volumen', factor: 0.001, nombre: 'ml' },
  l: { dim: 'volumen', factor: 1, nombre: 'l' },
  un: { dim: 'unidad', factor: 1, nombre: 'u.' },
};

export const BASE = {
  masa: { sufijo: 'kg', nombre: 'kilo' },
  volumen: { sufijo: 'l', nombre: 'litro' },
  unidad: { sufijo: 'u.', nombre: 'unidad' },
};

// "1,5" | "1.5" | "500" | "1.000" -> número > 0, o null.
export function parsearCantidad(texto) {
  let t = String(texto ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  else t = t.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = parseFloat(t);
  return n > 0 && Number.isFinite(n) ? n : null;
}

// Packs: entero de 1 a 999. Vacío cuenta como 1.
export function parsearPacks(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return 1;
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 999 ? n : null;
}

// Cantidad total en la unidad base (kg, l o unidades), o null si algo no cierra.
export function cantidadBase(contenido, unidad, packs = 1) {
  const u = UNIDADES[unidad];
  if (!u || !(contenido > 0) || !(packs >= 1)) return null;
  return contenido * u.factor * packs;
}

// Centavos por unidad base (sin redondear).
export function precioPorBase(precio, contenido, unidad, packs = 1) {
  const q = cantidadBase(contenido, unidad, packs);
  if (!(precio > 0) || !q) return null;
  return precio / q;
}

/*
  opciones: [{ id, nombre, precio (centavos), contenido (número), unidad, packs }]
  Devuelve grupos por dimensión (masa / volumen / unidad), cada uno ordenado de más barata a más cara.
  El grupo principal es el que tiene más opciones válidas (empate: el de la primera opción cargada).
*/
export function comparar(opciones) {
  const validas = [];
  const incompletas = [];
  opciones.forEach((o, i) => {
    const ppu = precioPorBase(o.precio, o.contenido, o.unidad, o.packs ?? 1);
    if (ppu === null) incompletas.push(o.id);
    else validas.push({ ...o, orden: i, dim: UNIDADES[o.unidad].dim, ppu, cantidad: cantidadBase(o.contenido, o.unidad, o.packs ?? 1) });
  });

  const porDim = new Map();
  for (const v of validas) {
    if (!porDim.has(v.dim)) porDim.set(v.dim, []);
    porDim.get(v.dim).push(v);
  }

  const grupos = [...porDim.entries()].map(([dim, items]) => {
    const orden = [...items].sort((a, b) => a.ppu - b.ppu || a.orden - b.orden);
    const min = orden[0].ppu;
    const max = orden[orden.length - 1].ppu;
    const ranking = orden.map((it, idx) => ({
      ...it,
      puesto: idx + 1,
      masBarata: it.ppu === min,
      masCara: orden.length > 1 && it.ppu === max && max > min,
      sobreMin: min > 0 ? it.ppu / min - 1 : 0, // 0,12 = 12% más cara que la más barata
      relativo: max > 0 ? it.ppu / max : 1, // para dibujar barras
    }));
    const cara = ranking[ranking.length - 1];
    const barata = ranking[0];
    const ahorro =
      ranking.length > 1 && max > min
        ? {
            barata: barata.id,
            cara: cara.id,
            porBase: Math.round(max - min), // centavos por kilo/litro/unidad
            porcentaje: 1 - min / max, // cuánto menos pagás vs la más cara
            // Llevándote la misma cantidad que trae la más cara, pero al precio de la más barata.
            enLaCantidadDeLaCara: Math.round((max - min) * cara.cantidad),
          }
        : null;
    return { dim, ranking, ahorro, primera: Math.min(...items.map((x) => x.orden)) };
  });

  grupos.sort((a, b) => b.ranking.length - a.ranking.length || a.primera - b.primera);
  return { grupos, incompletas, mezcla: grupos.length > 1 };
}

// Precio por base formateado: 520000.4 -> "$5.200"; si es chico muestra centavos.
export function formatearPorBase(centavos) {
  return formatear(Math.round(centavos));
}

// "0,123" -> "12%" ; con un decimal si es menor a 10%.
export function formatearPorcentaje(p) {
  const v = p * 100;
  const txt = v < 10 ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString();
  return txt.replace('.', ',') + '%';
}

// Texto plano para copiar y mandar por WhatsApp.
export function resumen(resultado, nombrar) {
  const lineas = [];
  for (const g of resultado.grupos) {
    const b = BASE[g.dim];
    g.ranking.forEach((it) => {
      lineas.push(`${it.puesto}. ${nombrar(it)}: ${formatearPorBase(it.ppu)} por ${b.nombre}${it.masBarata && g.ranking.length > 1 ? ' (la más barata)' : ''}`);
    });
    if (g.ahorro) {
      lineas.push(`Ahorrás ${formatearPorcentaje(g.ahorro.porcentaje)} vs la más cara (${formatearPorBase(g.ahorro.porBase)} por ${b.nombre}).`);
    }
  }
  return lineas.join('\n');
}
