import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../cuotas/logica.js';

const cerca = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parsearTasa', () => {
  assert.equal(C.parsearTasa('2,5'), 0.025);
  assert.equal(C.parsearTasa('3%'), 0.03);
  assert.equal(C.parsearTasa('0'), 0);
  assert.equal(C.parsearTasa('abc'), null);
  assert.equal(C.parsearTasa('500'), null);
  assert.equal(C.formatearTasa(0.025), '2,5%');
  assert.equal(C.formatearTasa(0.03), '3%');
});

test('sin inflación, cuotas sin interés = contado', () => {
  const r = C.analizar({ contado: 1200000, totalCuotas: 1200000, n: 6, tasa: 0 });
  assert.equal(r.veredicto, 'igual');
  assert.equal(r.cuota, 200000);
});

test('cuotas sin interés con inflación convienen', () => {
  const r = C.analizar({ contado: 1200000, totalCuotas: 1200000, n: 6, tasa: 0.03 });
  assert.equal(r.veredicto, 'cuotas');
  assert.ok(r.diferencia > 0);
  cerca(r.valorPresente, Math.round(C.valorPresente(200000, 6, 0.03)), 0);
});

test('descuento fuerte de contado gana', () => {
  // 20% off contado vs 6 cuotas sin interés, inflación 2%
  const r = C.analizar({ contado: 800000, totalCuotas: 1000000, n: 6, tasa: 0.02 });
  assert.equal(r.veredicto, 'contado');
  assert.ok(r.implicita > 0.02);
});

test('la tasa implícita recupera la tasa usada', () => {
  const cuota = 100000;
  const contado = C.valorPresente(cuota, 12, 0.04);
  cerca(C.tasaImplicita(contado, cuota, 12), 0.04, 1e-9);
  cerca(C.anual(0.04), 1.04 ** 12 - 1);
});

test('primera cuota hoy pesa más', () => {
  const a = C.analizar({ contado: 600000, totalCuotas: 600000, n: 3, tasa: 0.05 });
  const b = C.analizar({ contado: 600000, totalCuotas: 600000, n: 3, tasa: 0.05, hoy: true });
  assert.ok(b.valorPresente > a.valorPresente);
  assert.deepEqual(b.detalle.map((d) => d.mes), [0, 1, 2]);
});

test('entradas inválidas', () => {
  assert.equal(C.analizar({ contado: 0, totalCuotas: 100, n: 3, tasa: 0.02 }), null);
  assert.equal(C.analizar({ contado: 100, totalCuotas: 100, n: 0, tasa: 0.02 }), null);
});
