import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../vaquita/logica.js';

function grupo(...nombres) {
  let e = V.vacio();
  nombres.forEach((n, i) => (e = V.agregarPersona(e, { id: `p${i}`, nombre: n })));
  return e;
}

test('parsearMonto entiende formatos argentinos', () => {
  assert.equal(V.parsearMonto('1.234,50'), 123450);
  assert.equal(V.parsearMonto('$ 2000'), 200000);
  assert.equal(V.parsearMonto('1.500'), 150000);
  assert.equal(V.parsearMonto('12,5'), 1250);
  assert.equal(V.parsearMonto('12.50'), 1250);
  assert.equal(V.parsearMonto('1,500'), 150000);
  assert.equal(V.parsearMonto('1,234.5'), 123450);
  assert.equal(V.parsearMonto('0'), null);
  assert.equal(V.parsearMonto('abc'), null);
  assert.equal(V.parsearMonto(''), null);
});

test('formatear usa puntos de miles y coma decimal', () => {
  assert.equal(V.formatear(123450), '$1.234,50');
  assert.equal(V.formatear(1500000), '$15.000');
  assert.equal(V.formatear(-505), '-$5,05');
});

test('repartir no pierde centavos', () => {
  assert.deepEqual(V.repartir(1000, 3), [334, 333, 333]);
  assert.equal(V.repartir(99999, 7).reduce((a, b) => a + b), 99999);
});

test('no se repiten nombres', () => {
  const e = V.agregarPersona(grupo('Ana'), { id: 'x', nombre: ' ana ' });
  assert.equal(e.personas.length, 1);
});

test('asado: los saldos suman cero y las transferencias saldan todo', () => {
  let e = grupo('Ana', 'Beto', 'Caro', 'Dani');
  const todos = ['p0', 'p1', 'p2', 'p3'];
  e = V.agregarGasto(e, { id: 'g1', descripcion: 'Carne', monto: 4000000, pagador: 'p0', entre: todos });
  e = V.agregarGasto(e, { id: 'g2', descripcion: 'Bebida', monto: 1000000, pagador: 'p1', entre: ['p0', 'p1', 'p2'] });
  e = V.agregarGasto(e, { id: 'g3', descripcion: 'Hielo', monto: 100001, pagador: 'p2', entre: todos });
  const b = V.balances(e);
  assert.equal(Object.values(b).reduce((s, x) => s + x.saldo, 0), 0);
  const tr = V.transferencias(e);
  const saldo = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.saldo]));
  for (const t of tr) {
    saldo[t.de] += t.monto;
    saldo[t.a] -= t.monto;
  }
  assert.ok(Object.values(saldo).every((s) => s === 0));
  assert.ok(tr.length <= e.personas.length - 1);
});

test('pares exactos se resuelven en una transferencia', () => {
  let e = grupo('A', 'B', 'C', 'D');
  e = V.agregarGasto(e, { id: 'g1', monto: 1000, pagador: 'p0', entre: ['p1'] });
  e = V.agregarGasto(e, { id: 'g2', monto: 500, pagador: 'p2', entre: ['p3'] });
  assert.deepEqual(V.transferencias(e), [
    { de: 'p1', a: 'p0', monto: 1000 },
    { de: 'p3', a: 'p2', monto: 500 },
  ]);
});

test('quitar persona limpia sus gastos', () => {
  let e = grupo('A', 'B');
  e = V.agregarGasto(e, { id: 'g1', monto: 1000, pagador: 'p0', entre: ['p0', 'p1'] });
  e = V.agregarGasto(e, { id: 'g2', monto: 1000, pagador: 'p1', entre: ['p1'] });
  e = V.quitarPersona(e, 'p0');
  assert.deepEqual(e.gastos.map((g) => g.id), ['g2']);
});

test('gastos inválidos se ignoran', () => {
  const e = grupo('A');
  assert.equal(V.agregarGasto(e, { id: 'g', monto: 0, pagador: 'p0', entre: ['p0'] }).gastos.length, 0);
  assert.equal(V.agregarGasto(e, { id: 'g', monto: 10, pagador: 'zz', entre: ['p0'] }).gastos.length, 0);
  assert.equal(V.agregarGasto(e, { id: 'g', monto: 10, pagador: 'p0', entre: [] }).gastos.length, 0);
});

test('codificar/decodificar conserva el resultado', () => {
  let e = grupo('Ñandú', 'José');
  e.titulo = 'Viaje 🏖️';
  e = V.agregarGasto(e, { id: 'g1', descripcion: 'Nafta', monto: 5000050, pagador: 'p1', entre: ['p0', 'p1'] });
  const d = V.decodificar(V.codificar(e));
  assert.equal(d.titulo, 'Viaje 🏖️');
  assert.deepEqual(d.personas.map((p) => p.nombre), ['Ñandú', 'José']);
  assert.deepEqual(V.transferencias(d), V.transferencias(e));
  assert.equal(V.decodificar('basura!!'), null);
});

test('resumen para WhatsApp', () => {
  let e = grupo('A', 'B');
  e = V.agregarGasto(e, { id: 'g1', descripcion: 'Pizza', monto: 2000000, pagador: 'p0', entre: ['p0', 'p1'] });
  const t = V.resumenTexto(e);
  assert.match(t, /B → A: \$10\.000/);
  assert.match(t, /Pizza: \$20\.000 \(pagó A\)/);
});
