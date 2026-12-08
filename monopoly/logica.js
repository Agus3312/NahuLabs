// Lógica pura del contador de Monopoly: billetes, pagos, vuelto, cambio y deshacer.
// Sin DOM ni red: todo recibe un estado y devuelve uno nuevo (o lanza un Error con mensaje para el usuario).

export const DENOMINACIONES = [5000, 1000, 500, 200, 100, 50, 10];
export const INICIAL = { 5000: 2, 1000: 2, 500: 2, 200: 6, 100: 5, 50: 5, 10: 5 };
export const SALIDA = 2000;
export const BANCO = 'banco';
export const POZO = 'pozo';
export const COLORES = ['#e5484d', '#0090ff', '#30a46c', '#f76b15', '#8e4ec6', '#d6409f', '#12a594', '#ad7f58'];
const MAX_MOVIMIENTOS = 80;

// Cómo cambia el banco un billete por otros más chicos.
const ROMPER = {
  5000: { 1000: 5 },
  1000: { 500: 2 },
  500: { 200: 2, 100: 1 },
  200: { 100: 2 },
  100: { 50: 2 },
  50: { 10: 5 },
};

export function vacio() {
  return Object.fromEntries(DENOMINACIONES.map((d) => [d, 0]));
}

export function normalizarBilletes(b) {
  const r = vacio();
  for (const d of DENOMINACIONES) {
    const n = Math.floor(Number(b?.[d]) || 0);
    r[d] = n > 0 ? n : 0;
  }
  return r;
}

export function total(b) {
  return DENOMINACIONES.reduce((s, d) => s + d * (b?.[d] || 0), 0);
}

export function cantidadBilletes(b) {
  return DENOMINACIONES.reduce((s, d) => s + (b?.[d] || 0), 0);
}

export function sumar(a, b, signo = 1) {
  const r = vacio();
  for (const d of DENOMINACIONES) r[d] = (a?.[d] || 0) + signo * (b?.[d] || 0);
  return r;
}

export function esValido(b) {
  return DENOMINACIONES.every((d) => (b[d] || 0) >= 0);
}

export function formatear(n) {
  return '$' + Math.round(n).toLocaleString('es-AR');
}

// Descomposición ideal (banco con billetes infinitos).
export function descomponer(monto) {
  const r = vacio();
  let resto = monto;
  for (const d of DENOMINACIONES) {
    r[d] = Math.floor(resto / d);
    resto -= r[d] * d;
  }
  return r;
}

// Mochila acotada: para cada suma alcanzable con los billetes disponibles, la forma con menos billetes.
// Trabaja en unidades de 10. Devuelve { minimos, elegir(suma) }.
function mochila(disp, tope) {
  const T = Math.floor(tope / 10);
  const INF = 1e9;
  const min = new Array(T + 1).fill(INF);
  min[0] = 0;
  const items = []; // [den, cantidad] por división binaria
  for (const d of DENOMINACIONES) {
    let n = disp[d] || 0;
    let k = 1;
    while (n > 0) {
      const c = Math.min(k, n);
      items.push([d, c]);
      n -= c;
      k *= 2;
    }
  }
  const tomado = items.map(() => null);
  items.forEach(([d, c], i) => {
    const w = (d / 10) * c;
    const usa = new Uint8Array(T + 1);
    for (let s = T; s >= w; s--) {
      if (min[s - w] + c < min[s]) {
        min[s] = min[s - w] + c;
        usa[s] = 1;
      }
    }
    tomado[i] = usa;
  });
  function elegir(suma) {
    let s = Math.floor(suma / 10);
    if (s > T || min[s] >= INF) return null;
    const r = vacio();
    for (let i = items.length - 1; i >= 0; i--) {
      if (tomado[i][s]) {
        const [d, c] = items[i];
        r[d] += c;
        s -= (d / 10) * c;
      }
    }
    return s === 0 ? r : null;
  }
  return { min, elegir, T };
}

// Combinación exacta con la menor cantidad de billetes, o null.
export function exacto(disp, monto) {
  if (monto < 0 || monto % 10 !== 0) return null;
  if (monto === 0) return vacio();
  if (total(disp) < monto) return null;
  return mochila(disp, monto).elegir(monto);
}

// Qué billetes entregar para pagar `monto`: exacto si se puede; si no, lo más justo posible (y después hay vuelto).
export function elegirEntrega(disp, monto) {
  const t = total(disp);
  if (monto <= 0) return vacio();
  if (t < monto) return null;
  const m = mochila(disp, t);
  for (let s = Math.floor(monto / 10); s <= m.T; s++) {
    if (m.min[s] < 1e9) return m.elegir(s * 10);
  }
  return null;
}

// Rompe un billete en otros más chicos (cambio con el banco).
export function romper(b, d) {
  if (!ROMPER[d] || !(b[d] > 0)) throw new Error('No hay billete para cambiar');
  const r = { ...b };
  r[d] -= 1;
  for (const [m, n] of Object.entries(ROMPER[d])) r[m] = (r[m] || 0) + n;
  return r;
}

// El que tiene `disp` tiene que devolver `cantidad`. Si no tiene el cambio justo,
// cambia billetes con el banco hasta poder. Devuelve { disp: billetes tras los cambios, vuelto }.
export function prepararVuelto(disp, cantidad) {
  let b = normalizarBilletes(disp);
  if (cantidad <= 0) return { disp: b, vuelto: vacio() };
  if (total(b) < cantidad) throw new Error('No alcanza para dar el vuelto');
  for (let vueltas = 0; vueltas < 200; vueltas++) {
    const v = exacto(b, cantidad);
    if (v) return { disp: b, vuelto: v };
    const candidatos = DENOMINACIONES.filter((d) => ROMPER[d] && b[d] > 0).reverse(); // de menor a mayor
    const sirve = candidatos.find((d) => exacto(romper(b, d), cantidad));
    const d = sirve ?? candidatos.find((x) => x >= cantidad) ?? candidatos[candidatos.length - 1];
    if (!d) break;
    b = romper(b, d);
  }
  throw new Error('No pude armar el vuelto');
}

// ---------- Estado de partida ----------

export function nuevaPartida({ pozoLibre = true } = {}) {
  return { v: 1, config: { salida: SALIDA, pozoLibre }, jugadores: [], pozo: vacio(), movs: [], sec: 0 };
}

export function clonar(e) {
  return JSON.parse(JSON.stringify(e));
}

export function jugador(e, id) {
  return e.jugadores.find((j) => j.id === id) || null;
}

export function nombreCuenta(e, id) {
  if (id === BANCO) return 'Banco';
  if (id === POZO) return 'Pozo';
  return jugador(e, id)?.nombre ?? '¿?';
}

function billetesDe(e, id) {
  if (id === POZO) return e.pozo;
  const j = jugador(e, id);
  if (!j) throw new Error('Ese jugador no existe');
  return j.billetes;
}

function setBilletes(e, id, b) {
  if (id === BANCO) return;
  if (id === POZO) e.pozo = b;
  else jugador(e, id).billetes = b;
}

export function agregarJugador(e, { id, nombre }) {
  const n = String(nombre ?? '').trim().slice(0, 18);
  if (!n) throw new Error('Poné un nombre');
  if (e.jugadores.some((j) => j.nombre.toLowerCase() === n.toLowerCase())) throw new Error('Ese nombre ya está en la partida');
  if (e.jugadores.length >= 8) throw new Error('Máximo 8 jugadores');
  const r = clonar(e);
  const usados = new Set(r.jugadores.map((j) => j.color));
  const color = COLORES.find((c) => !usados.has(c)) ?? COLORES[r.jugadores.length % COLORES.length];
  r.jugadores.push({ id, nombre: n, color, billetes: { ...vacio(), ...INICIAL }, quebrado: false });
  return registrar(r, e, { tipo: 'entra', texto: `${n} se sumó con ${formatear(total(INICIAL))}`, transfers: [] }, false);
}

// Agrega el movimiento con los deltas por cuenta (para deshacer) respecto del estado anterior.
function registrar(nuevo, anterior, mov, deshacible = true) {
  const deltas = {};
  const cuentas = [POZO, ...nuevo.jugadores.map((j) => j.id)];
  for (const c of cuentas) {
    const antes = c === POZO ? anterior.pozo : jugador(anterior, c)?.billetes;
    if (!antes) continue;
    const despues = c === POZO ? nuevo.pozo : jugador(nuevo, c).billetes;
    const dl = sumar(despues, antes, -1);
    if (DENOMINACIONES.some((d) => dl[d] !== 0)) deltas[c] = Object.fromEntries(DENOMINACIONES.filter((d) => dl[d]).map((d) => [d, dl[d]]));
  }
  nuevo.sec = (anterior.sec || 0) + 1;
  nuevo.movs = [...(nuevo.movs || []), { id: nuevo.sec, ts: Date.now(), deshacible, deltas, ...mov }].slice(-MAX_MOVIMIENTOS);
  return nuevo;
}

// Transfiere `monto` de una cuenta a otra, con billetes y vuelto. Modifica `e` (ya clonado).
function transferir(e, de, a, monto, entregaManual) {
  if (de === a) throw new Error('No te podés pagar a vos mismo');
  if (!(monto > 0) || monto % 10 !== 0) throw new Error('El monto tiene que ser múltiplo de 10');
  let entrega;
  if (de === BANCO) {
    entrega = descomponer(monto);
  } else {
    const disp = billetesDe(e, de);
    if (entregaManual) {
      entrega = normalizarBilletes(entregaManual);
      if (!esValido(sumar(disp, entrega, -1))) throw new Error('No tenés esos billetes');
      if (total(entrega) < monto) throw new Error('Con esos billetes no llegás al monto');
    } else {
      entrega = elegirEntrega(disp, monto);
    }
    if (!entrega) {
      const quien = de === POZO ? 'El pozo' : nombreCuenta(e, de);
      throw new Error(`${quien} no tiene ${formatear(monto)} (tiene ${formatear(total(disp))})`);
    }
    setBilletes(e, de, sumar(disp, entrega, -1));
  }
  const exceso = total(entrega) - monto;
  let vuelto = vacio();
  if (a !== BANCO) {
    let recibe = sumar(billetesDe(e, a), entrega);
    if (exceso > 0) {
      const p = prepararVuelto(recibe, exceso);
      vuelto = p.vuelto;
      recibe = sumar(p.disp, vuelto, -1);
    }
    setBilletes(e, a, recibe);
  } else if (exceso > 0) {
    vuelto = descomponer(exceso);
  }
  if (exceso > 0 && de !== BANCO) setBilletes(e, de, sumar(billetesDe(e, de), vuelto));
  return { de, a, monto, entrega, vuelto };
}

function activo(e, id) {
  const j = jugador(e, id);
  if (!j) throw new Error('Ese jugador no existe');
  return j;
}

export function pagar(e, { de, a, monto, entrega }) {
  const r = clonar(e);
  if (a === POZO && !r.config.pozoLibre) throw new Error('El pozo está desactivado');
  const t = transferir(r, de, a, monto, entrega);
  return registrar(r, e, { tipo: 'pago', transfers: [t], texto: `${nombreCuenta(e, de)} → ${nombreCuenta(e, a)}: ${formatear(monto)}` });
}

export function cobrarSalida(e, id) {
  activo(e, id);
  const r = clonar(e);
  const t = transferir(r, BANCO, id, r.config.salida || SALIDA);
  return registrar(r, e, { tipo: 'salida', transfers: [t], texto: `${nombreCuenta(e, id)} pasó por la Salida: +${formatear(t.monto)}` });
}

export function cobrarPozo(e, id) {
  activo(e, id);
  const monto = total(e.pozo);
  if (!monto) throw new Error('El pozo está vacío');
  const r = clonar(e);
  const t = transferir(r, POZO, id, monto, e.pozo);
  return registrar(r, e, { tipo: 'pozo', transfers: [t], texto: `${nombreCuenta(e, id)} se llevó el pozo: ${formatear(monto)}` });
}

// Todos los demás jugadores (no quebrados) le pagan `monto` a `id`.
export function cobrarATodos(e, id, monto) {
  activo(e, id);
  const r = clonar(e);
  const otros = r.jugadores.filter((j) => j.id !== id && !j.quebrado);
  if (!otros.length) throw new Error('No hay otros jugadores');
  const faltan = otros.filter((j) => total(j.billetes) < monto).map((j) => j.nombre);
  if (faltan.length) throw new Error(`No les alcanza a: ${faltan.join(', ')}`);
  const transfers = otros.map((j) => transferir(r, j.id, id, monto));
  return registrar(r, e, { tipo: 'cobra-todos', transfers, texto: `${nombreCuenta(e, id)} cobró ${formatear(monto)} a cada uno` });
}

// `id` le paga `monto` a cada uno de los demás jugadores.
export function pagarATodos(e, id, monto) {
  const j = activo(e, id);
  const r = clonar(e);
  const otros = r.jugadores.filter((x) => x.id !== id && !x.quebrado);
  if (!otros.length) throw new Error('No hay otros jugadores');
  if (total(j.billetes) < monto * otros.length) throw new Error(`Necesitás ${formatear(monto * otros.length)}`);
  const transfers = otros.map((x) => transferir(r, id, x.id, monto));
  return registrar(r, e, { tipo: 'paga-todos', transfers, texto: `${nombreCuenta(e, id)} pagó ${formatear(monto)} a cada uno` });
}

// Cambia un billete por otros más chicos con el banco.
export function cambiar(e, id, den) {
  activo(e, id);
  const r = clonar(e);
  setBilletes(r, id, romper(billetesDe(r, id), den));
  return registrar(r, e, { tipo: 'cambio', transfers: [], texto: `${nombreCuenta(e, id)} cambió un billete de ${formatear(den)}` });
}

export function declararQuiebra(e, id) {
  activo(e, id);
  const r = clonar(e);
  jugador(r, id).quebrado = true;
  return registrar(r, e, { tipo: 'quiebra', transfers: [], texto: `💥 ${nombreCuenta(e, id)} quebró` }, false);
}

export function volverAJugar(e, id) {
  activo(e, id);
  const r = clonar(e);
  jugador(r, id).quebrado = false;
  return registrar(r, e, { tipo: 'vuelve', transfers: [], texto: `${nombreCuenta(e, id)} volvió al juego` }, false);
}

export function configurarPozo(e, activado) {
  const r = clonar(e);
  r.config.pozoLibre = !!activado;
  return registrar(r, e, { tipo: 'config', transfers: [], texto: `Pozo del estacionamiento libre ${activado ? 'activado' : 'desactivado'}` }, false);
}

// Revierte un movimiento aplicando sus deltas al revés (si esos billetes siguen estando).
export function deshacer(e, movId) {
  const m = e.movs.find((x) => x.id === movId);
  if (!m) throw new Error('Ese movimiento ya no está en el historial');
  if (m.deshecho) throw new Error('Ya estaba deshecho');
  if (!m.deshacible) throw new Error('Ese movimiento no se puede deshacer');
  const r = clonar(e);
  for (const [cuenta, dl] of Object.entries(m.deltas || {})) {
    if (cuenta !== POZO && !jugador(r, cuenta)) throw new Error('Un jugador de ese movimiento ya no está');
    const nuevo = sumar(billetesDe(r, cuenta), dl, -1);
    if (!esValido(nuevo)) {
      throw new Error(`${nombreCuenta(r, cuenta)} ya gastó esos billetes; no se puede deshacer`);
    }
    setBilletes(r, cuenta, nuevo);
  }
  r.movs = r.movs.map((x) => (x.id === movId ? { ...x, deshecho: true } : x));
  const inv = (m.transfers || []).map((t) => ({ de: t.a, a: t.de, monto: t.monto, entrega: descomponer(t.monto), vuelto: vacio() }));
  return registrar(r, e, { tipo: 'deshacer', ref: movId, transfers: inv, texto: `↩︎ Deshecho: ${m.texto}` }, false);
}

// Ranking final: más plata primero; los quebrados al final.
export function ranking(e) {
  return e.jugadores
    .map((j) => ({ id: j.id, nombre: j.nombre, color: j.color, total: total(j.billetes), quebrado: !!j.quebrado }))
    .sort((a, b) => a.quebrado - b.quebrado || b.total - a.total);
}

export function terminar(e, quien) {
  if (e.terminada) throw new Error('La partida ya terminó');
  const r = clonar(e);
  const rk = ranking(r);
  r.terminada = { ts: Date.now(), por: quien ?? null, ranking: rk };
  const ganador = rk[0]?.nombre;
  return registrar(r, e, { tipo: 'fin', transfers: [], texto: ganador ? `🏆 Fin de la partida: ganó ${ganador}` : 'Fin de la partida' }, false);
}

export function generarCodigo(rand = Math.random) {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 5; i++) c += letras[Math.floor(rand() * letras.length)];
  return c;
}
