// Costo del viaje en auto: lógica pura (sin DOM). Montos en centavos (enteros).
import { parsearMonto, formatear, repartir } from '../vaquita/logica.js';

export { parsearMonto, formatear, repartir };

export const VIGENCIA = 'diciembre 2026';

// Precios de referencia por unidad (litro o m³), en centavos. Varían por bandera,
// provincia y estación: son un punto de partida para editar con el del surtidor.
// Fuentes (consultadas dic. 2026):
// - Súper: IARAF, precio efectivo promedio YPF CABA en octubre 2026 ≈ $2.090/l.
// - Gasoil (grado 2): referencia CABA mayo 2026 ≈ $2.065/l (El Economista / La Nación).
// - GNC: AMBA julio 2026, rango $650–$900/m³ (iProfesional); tomamos ~$800.
export const COMBUSTIBLES = {
  super: { nombre: 'Nafta súper', unidad: 'l', precio: 209000 },
  gasoil: { nombre: 'Gasoil', unidad: 'l', precio: 206500 },
  gnc: { nombre: 'GNC', unidad: 'm³', precio: 80000 },
};

// Consumo típico EN RUTA (a ~100–110 km/h), por 100 km. Aproximado a partir de fichas
// oficiales y pruebas de consumo de medios argentinos (Autotest, Mercado Libre Autos,
// Parabrisas, 2025–2026): Cronos 1.3 ≈ 5,3 l a 100 km/h y 6 l mixto; Onix ≈ 6,7 l a 120 km/h;
// Hilux 2.8 diésel 7,3–7,9 l mixto. El GNC es una estimación (≈1,1 m³ por litro de nafta).
export const PRESETS = [
  { id: 'chico', nombre: 'Chico', ejemplo: 'Kwid, Mobi, 208', combustible: 'super', consumo: 6 },
  { id: 'sedan', nombre: 'Compacto o sedán', ejemplo: 'Cronos, Onix, Polo', combustible: 'super', consumo: 6.5 },
  { id: 'suv', nombre: 'SUV', ejemplo: 'T-Cross, Tracker, Territory', combustible: 'super', consumo: 8 },
  { id: 'pickup', nombre: 'Pick-up diésel', ejemplo: 'Hilux, Ranger, Amarok', combustible: 'gasoil', consumo: 9 },
  { id: 'gnc', nombre: 'Auto a GNC', ejemplo: 'compacto con equipo', combustible: 'gnc', consumo: 7.5 },
];

// "7,5" | "7.5" | "12" -> número > 0, o null.
export function parsearNumero(texto) {
  const t = String(texto ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  let s = t;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = parseFloat(s);
  return n > 0 && Number.isFinite(n) ? n : null;
}

// Convierte el consumo a "unidades cada 100 km". unidad: 'c100' (l o m³ / 100 km) | 'kmu' (km por l o m³).
export function cada100(valor, unidad) {
  if (!(valor > 0)) return null;
  return unidad === 'kmu' ? 100 / valor : valor;
}

// Cambia el número que se muestra cuando el usuario alterna la unidad de consumo.
export function convertirConsumo(valor, de, a) {
  if (!(valor > 0) || de === a) return valor;
  return Math.round((100 / valor) * 10) / 10;
}

// Calcula el costo del viaje.
// km: distancia de un tramo. idaVuelta: duplica km y peajes. peajes: por tramo (centavos).
// estacionamiento: total del viaje (centavos). personas: cuántos viajan.
// chofer: si es false, el que maneja no pone y se reparte entre el resto.
export function calcular({ km, idaVuelta = false, consumo, unidad = 'c100', precio, peajes = 0, estacionamiento = 0, personas = 1, chofer = true }) {
  const c100 = cada100(consumo, unidad);
  if (!(km > 0) || !c100 || !(precio > 0)) return null;
  const tramos = idaVuelta ? 2 : 1;
  const kmTotal = km * tramos;
  const cantidad = (kmTotal * c100) / 100; // litros o m³
  const combustible = Math.round(cantidad * precio);
  const peajesTotal = Math.round((peajes || 0) * tramos);
  const estac = Math.round(estacionamiento || 0);
  const total = combustible + peajesTotal + estac;
  const n = Math.max(1, Math.floor(personas) || 1);
  const pagan = chofer ? n : Math.max(1, n - 1);
  const partes = repartir(total, pagan);
  return {
    kmTotal,
    cantidad,
    combustible,
    peajes: peajesTotal,
    estacionamiento: estac,
    total,
    pagan,
    porPersona: partes[0],
    partes,
    porKm: total / kmTotal,
  };
}

// "12,5" con hasta `dec` decimales, formato argentino.
export function numero(n, dec = 1) {
  const f = Math.round(n * 10 ** dec) / 10 ** dec;
  const [e, d] = Math.abs(f).toFixed(dec).split('.');
  const miles = e.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dd = d ? d.replace(/0+$/, '') : '';
  return `${f < 0 ? '-' : ''}${miles}${dd ? ',' + dd : ''}`;
}

// Texto para mandar por WhatsApp.
export function resumen(r, { km, idaVuelta, combustible = 'super', personas, chofer = true }) {
  const comb = COMBUSTIBLES[combustible] ?? COMBUSTIBLES.super;
  const lineas = [
    `Viaje: ${numero(r.kmTotal, 0)} km (${idaVuelta ? `ida y vuelta, ${numero(km, 0)} km cada tramo` : 'solo ida'})`,
    `${comb.nombre}: ${numero(r.cantidad, 1)} ${comb.unidad} → ${formatear(r.combustible)}`,
  ];
  if (r.peajes) lineas.push(`Peajes: ${formatear(r.peajes)}`);
  if (r.estacionamiento) lineas.push(`Estacionamiento: ${formatear(r.estacionamiento)}`);
  lineas.push(`Total: ${formatear(r.total)}`);
  const quien = chofer ? `entre ${r.pagan}` : `entre ${r.pagan} (el que maneja no pone)`;
  lineas.push(r.pagan > 1 ? `Cada uno: ${formatear(r.porPersona)} (${quien})` : `Paga una sola persona`);
  return lineas.join('\n');
}

// Estado <-> hash para compartir. Solo números y claves conocidas.
const CLAVES = ['km', 'iv', 'co', 'un', 'cb', 'pr', 'pe', 'es', 'pa', 'ch'];
export function aHash(s) {
  const p = new URLSearchParams();
  for (const k of CLAVES) if (s[k] !== undefined && s[k] !== '') p.set(k, String(s[k]));
  return p.toString();
}
export function deHash(h) {
  const p = new URLSearchParams(String(h ?? '').replace(/^#/, ''));
  const s = {};
  for (const k of CLAVES) if (p.has(k)) s[k] = p.get(k).slice(0, 20);
  return s;
}
