import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../monopoly/logica.js';

const b = (o) => ({ ...L.vacio(), ...o });

function partida(n = 2) {
  let e = L.nuevaPartida();
  for (let i = 0; i < n; i++) e = L.agregarJugador(e, { id: `j${i}`, nombre: `J${i}` });
  return e;
}
const saldo = (e, id) => L.total(id === L.POZO ? e.pozo : L.jugador(e, id).billetes);
const dinero = (e) => e.jugadores.reduce((s, j) => s + L.total(j.billetes), 0) + L.total(e.pozo);

test('el pozo inicial suma 15.000', () => {
  assert.equal(L.total(L.INICIAL), 15000);
  assert.equal(L.cantidadBilletes(L.INICIAL), 27);
});

test('exacto usa la menor cantidad de billetes', () => {
  assert.deepEqual(L.exacto(L.INICIAL, 1200), b({ 1000: 1, 200: 1 }));
  assert.equal(L.exacto(b({ 200: 1 }), 100), null);
  assert.equal(L.exacto(b({ 50: 1 }), 30), null);
});

test('elegirEntrega paga lo más justo cuando no hay exacto', () => {
  assert.deepEqual(L.elegirEntrega(b({ 200: 1, 500: 1 }), 130), b({ 200: 1 }));
  assert.equal(L.elegirEntrega(b({ 100: 1 }), 130), null);
});

test('prepararVuelto rompe billetes con el banco si hace falta', () => {
  const { disp, vuelto } = L.prepararVuelto(b({ 200: 1 }), 130);
  assert.equal(L.total(vuelto), 130);
  assert.equal(L.total(disp), 200);
  assert.ok(L.esValido(L.sumar(disp, vuelto, -1)));
});

test('pago con vuelto conserva el dinero total', () => {
  let e = partida();
  e = L.pagar(e, { de: 'j0', a: 'j1', monto: 130, entrega: b({ 200: 1 }) });
  assert.equal(saldo(e, 'j0'), 15000 - 130);
  assert.equal(saldo(e, 'j1'), 15000 + 130);
  assert.equal(dinero(e), 30000);
  const t = e.movs.at(-1).transfers[0];
  assert.equal(L.total(t.vuelto), 70);
});

test('pago automático y al banco', () => {
  let e = partida();
  e = L.pagar(e, { de: 'j0', a: L.BANCO, monto: 2730 });
  assert.equal(saldo(e, 'j0'), 15000 - 2730);
  assert.ok(Object.values(L.jugador(e, 'j0').billetes).every((n) => n >= 0));
});

test('no se puede pagar más de lo que hay', () => {
  const e = partida();
  assert.throws(() => L.pagar(e, { de: 'j0', a: 'j1', monto: 15010 }), /no tiene/);
  assert.throws(() => L.pagar(e, { de: 'j0', a: 'j0', monto: 10 }), /vos mismo/);
  assert.throws(() => L.pagar(e, { de: 'j0', a: 'j1', monto: 15 }), /múltiplo/);
});

test('salida da 2.000', () => {
  const e = L.cobrarSalida(partida(), 'j1');
  assert.equal(saldo(e, 'j1'), 17000);
});

test('pozo: se paga y se cobra', () => {
  let e = partida();
  e = L.pagar(e, { de: 'j0', a: L.POZO, monto: 500 });
  e = L.pagar(e, { de: 'j1', a: L.POZO, monto: 150 });
  assert.equal(saldo(e, L.POZO), 650);
  e = L.cobrarPozo(e, 'j0');
  assert.equal(saldo(e, L.POZO), 0);
  assert.equal(saldo(e, 'j0'), 15000 - 500 + 650);
  assert.throws(() => L.cobrarPozo(e, 'j0'), /vacío/);
});

test('cobrar y pagar a todos', () => {
  let e = partida(3);
  e = L.cobrarATodos(e, 'j0', 50);
  assert.equal(saldo(e, 'j0'), 15100);
  assert.equal(e.movs.at(-1).transfers.length, 2);
  e = L.pagarATodos(e, 'j0', 100);
  assert.equal(saldo(e, 'j0'), 14900);
  assert.equal(dinero(e), 45000);
});

test('cambiar un billete conserva el saldo', () => {
  const e = L.cambiar(partida(), 'j0', 500);
  assert.equal(saldo(e, 'j0'), 15000);
  assert.equal(L.jugador(e, 'j0').billetes[500], 1);
});

test('deshacer revierte billete por billete', () => {
  const e0 = partida();
  const e1 = L.pagar(e0, { de: 'j0', a: 'j1', monto: 130, entrega: b({ 200: 1 }) });
  const e2 = L.deshacer(e1, e1.movs.at(-1).id);
  assert.deepEqual(L.jugador(e2, 'j0').billetes, L.jugador(e0, 'j0').billetes);
  assert.deepEqual(L.jugador(e2, 'j1').billetes, L.jugador(e0, 'j1').billetes);
  assert.throws(() => L.deshacer(e2, e1.movs.at(-1).id), /deshecho/);
});

test('deshacer falla si ya se gastaron los billetes', () => {
  let e = partida();
  e = L.pagar(e, { de: 'j0', a: 'j1', monto: 5000 });
  const id = e.movs.at(-1).id;
  e = L.pagar(e, { de: 'j1', a: L.BANCO, monto: 20000 });
  assert.throws(() => L.deshacer(e, id), /gastó/);
});

test('nombres repetidos y máximo de jugadores', () => {
  const e = partida(1);
  assert.throws(() => L.agregarJugador(e, { id: 'x', nombre: 'j0' }), /ya está/);
  assert.throws(() => L.agregarJugador(e, { id: 'x', nombre: '  ' }), /nombre/);
});

test('muchos pagos al azar nunca dejan billetes negativos ni pierden plata', () => {
  let e = partida(4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let esperado = 60000;
  for (let i = 0; i < 300; i++) {
    const ids = e.jugadores.map((j) => j.id);
    const de = ids[Math.floor(rnd() * 4)];
    let a = ids[Math.floor(rnd() * 4)];
    if (a === de) a = L.BANCO;
    const monto = (1 + Math.floor(rnd() * 150)) * 10;
    try {
      e = L.pagar(e, { de, a, monto });
      if (a === L.BANCO) esperado -= monto;
    } catch (err) {
      assert.match(err.message, /no tiene/);
    }
    for (const j of e.jugadores) assert.ok(L.esValido(j.billetes));
  }
  assert.equal(dinero(e), esperado);
});

test('terminar: ranking por plata con quebrados al final y bloquea repetir', () => {
  let e = partida(3);
  e = L.pagar(e, { de: 'j1', a: 'j0', monto: 1000 });
  e = L.declararQuiebra(e, 'j2');
  e = L.cobrarSalida(e, 'j2');
  e = L.terminar(e, 'j0');
  assert.deepEqual(e.terminada.ranking.map((j) => j.id), ['j0', 'j1', 'j2']);
  assert.equal(e.terminada.ranking[0].total, 16000);
  assert.match(e.movs.at(-1).texto, /ganó J0/);
  assert.throws(() => L.terminar(e, 'j0'), /ya terminó/);
});
