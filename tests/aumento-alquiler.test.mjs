import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../aumento-alquiler/logica.js';

const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parsea porcentajes e índices en formato argentino', () => {
  assert.equal(A.parsearPorcentaje('2,5'), 0.025);
  assert.equal(A.parsearPorcentaje('3%'), 0.03);
  cerca(A.parsearPorcentaje('-0,4'), -0.004);
  assert.equal(A.parsearPorcentaje(''), null);
  assert.equal(A.parsearPorcentaje('abc'), null);
  assert.equal(A.parsearPorcentaje('-100'), null);
  assert.equal(A.parsearIndice('19,4527'), 19.4527);
  assert.equal(A.parsearIndice('1.234,5'), 1234.5);
  assert.equal(A.parsearIndice('0'), null);
  assert.equal(A.formatearPorcentaje(0.06121), '6,12%');
  assert.equal(A.formatearPorcentaje(0.1), '10%');
  assert.equal(A.formatearPorcentaje(0.1, 0), '10%');
  assert.equal(A.formatearPorcentaje(0.025), '2,5%');
});

test('el aumento por IPC es compuesto, no la suma', () => {
  const r = A.calcular({ monto: 50000000, modo: 'ipc', tasas: [0.02, 0.03, 0.025] });
  cerca(r.factor, 1.02 * 1.03 * 1.025);
  assert.ok(r.aumento > 0.075); // la suma simple daría 7,5%
  assert.equal(r.nuevo, Math.round(50000000 * 1.02 * 1.03 * 1.025));
  assert.equal(r.diferencia, r.nuevo - 50000000);
});

test('un mes con inflación negativa resta', () => {
  const r = A.calcular({ monto: 100000, modo: 'ipc', tasas: [0.01, -0.01] });
  assert.equal(r.nuevo, Math.round(100000 * 1.01 * 0.99));
  assert.ok(r.diferencia < 0);
});

test('porcentaje total e ICL', () => {
  assert.equal(A.calcular({ monto: 40000000, modo: 'total', total: 0.1 }).nuevo, 44000000);
  const icl = A.calcular({ monto: 40000000, modo: 'icl', icl0: 20, icl1: 23 });
  cerca(icl.aumento, 0.15);
  assert.equal(icl.nuevo, 46000000);
});

test('datos faltantes devuelven error, no números falsos', () => {
  assert.deepEqual(A.calcular({ monto: null, modo: 'total', total: 0.1 }), { error: 'monto' });
  assert.deepEqual(A.calcular({ monto: 1000, modo: 'ipc', tasas: [0.02, null] }), { error: 'tasas' });
  assert.deepEqual(A.calcular({ monto: 1000, modo: 'ipc', tasas: [] }), { error: 'tasas' });
  assert.deepEqual(A.calcular({ monto: 1000, modo: 'icl', icl0: 0, icl1: 5 }), { error: 'icl' });
});

test('sumarMeses respeta fin de mes y años bisiestos', () => {
  assert.equal(A.sumarMeses('2026-01-31', 1), '2026-02-28');
  assert.equal(A.sumarMeses('2027-11-30', 3), '2028-02-29');
  assert.equal(A.sumarMeses('2025-10-15', 12), '2026-10-15');
  assert.equal(A.sumarMeses('2026-02-30', 1), null);
  assert.equal(A.diasEntre('2026-12-11', '2027-01-01'), 21);
  assert.equal(A.formatearFecha('2027-03-01'), '1 de marzo de 2027');
});

test('cronograma: próximo ajuste y fechas del contrato', () => {
  const c = A.cronograma({ inicio: '2025-06-01', periodo: 4, duracion: 24, hoy: '2026-12-11' });
  // Ajustes a los 4, 8, 12, 16 y 20 meses (no en la fecha de fin, a los 24)
  assert.deepEqual(
    c.ajustes.map((a) => a.fecha),
    ['2025-10-01', '2026-02-01', '2026-06-01', '2026-10-01', '2027-02-01'],
  );
  assert.equal(c.proximo.numero, 5);
  assert.equal(c.proximo.fecha, '2027-02-01');
  assert.equal(c.proximo.dias, 52);
  assert.equal(c.fin, '2027-06-01');
  assert.equal(c.terminado, false);
  assert.deepEqual(c.ajustes.map((a) => a.estado), ['hecho', 'hecho', 'hecho', 'hecho', 'proximo']);
});

test('cronograma: el ajuste de hoy cuenta como próximo; contrato vencido no tiene próximo', () => {
  const hoy = A.cronograma({ inicio: '2026-09-11', periodo: 3, duracion: 24, hoy: '2026-12-11' });
  assert.equal(hoy.proximo.fecha, '2026-12-11');
  assert.equal(hoy.proximo.dias, 0);
  const viejo = A.cronograma({ inicio: '2023-01-10', periodo: 12, duracion: 36, hoy: '2026-12-11' });
  assert.equal(viejo.proximo, null);
  assert.equal(viejo.terminado, true);
  assert.equal(A.cronograma({ inicio: 'x', periodo: 3, duracion: 24, hoy: '2026-12-11' }), null);
});
