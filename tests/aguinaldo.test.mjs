import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../aguinaldo/logica.js';

test('semestres y fechas de pago', () => {
  const s1 = A.semestre(2026, 1);
  const s2 = A.semestre(2026, 2);
  assert.equal(s1.dias, 181);
  assert.equal(A.semestre(2028, 1).dias, 182); // bisiesto
  assert.equal(s2.dias, 184);
  assert.equal(s1.vence, '2026-06-30');
  assert.equal(s2.vence, '2026-12-18');
});

test('semestre completo: 50% del mejor sueldo y neto -17%', () => {
  const r = A.calcular({ anio: 2026, n: 2, sueldo: 100000000 });
  assert.equal(r.completo, true);
  assert.equal(r.bruto, 50000000);
  assert.equal(r.descuentos, 8500000);
  assert.equal(r.neto, 41500000);
});

test('ingreso antes del semestre cuenta como completo', () => {
  const r = A.calcular({ anio: 2026, n: 2, sueldo: 100000000, ingreso: '2019-03-04' });
  assert.equal(r.dias, 184);
  assert.equal(r.bruto, 50000000);
});

test('proporcional por fecha de ingreso', () => {
  // Entró el 1/10: 92 días de 184 -> exactamente la mitad.
  const r = A.calcular({ anio: 2026, n: 2, sueldo: 100000000, ingreso: '2026-10-01' });
  assert.equal(r.dias, 92);
  assert.equal(r.bruto, 25000000);
  assert.equal(r.completo, false);
});

test('proporcional por egreso y ambos extremos', () => {
  const r = A.calcular({ anio: 2026, n: 1, sueldo: 181000000, egreso: '2026-01-31' });
  assert.equal(r.dias, 31);
  assert.equal(r.bruto, Math.round((90500000 * 31) / 181));
  assert.equal(r.porEgreso, true);
  const r2 = A.calcular({ anio: 2026, n: 1, sueldo: 181000000, ingreso: '2026-03-01', egreso: '2026-03-01' });
  assert.equal(r2.dias, 1);
});

test('fuera del semestre o datos inválidos', () => {
  assert.equal(A.calcular({ anio: 2026, n: 1, sueldo: 100000, ingreso: '2026-08-01' }).bruto, 0);
  assert.equal(A.calcular({ anio: 2026, n: 2, sueldo: 0 }), null);
  assert.deepEqual(A.calcular({ anio: 2026, n: 2, sueldo: 1, ingreso: '2026-02-30' }), { error: 'ingreso' });
  assert.deepEqual(A.calcular({ anio: 2026, n: 2, sueldo: 1, ingreso: '2026-09-01', egreso: '2026-08-01' }), { error: 'orden' });
});

test('4 días hábiles saltan fines de semana y feriados', () => {
  assert.equal(A.sumarHabiles('2026-12-18', 4), '2026-12-24'); // vie 18 -> jue 24
  assert.equal(A.sumarHabiles('2026-06-30', 4), '2026-07-06'); // mar 30 -> lun 6
  assert.equal(A.sumarHabiles('2027-12-18', 4), '2027-12-23'); // sáb 18 -> jue 23
  assert.equal(A.sumarHabiles('2026-07-08', 1), '2026-07-10'); // salta el 9 de julio
});

test('formatos', () => {
  assert.equal(A.fechaLarga('2026-12-18'), 'viernes 18 de diciembre');
  assert.equal(A.formatear(41500000), '$415.000');
  assert.deepEqual(A.semestreDe('2026-12-11'), { anio: 2026, n: 2 });
  assert.deepEqual(A.semestreDe('2027-03-01'), { anio: 2027, n: 1 });
});
