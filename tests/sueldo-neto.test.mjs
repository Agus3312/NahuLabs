import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../sueldo-neto/logica.js';

test('bruto común: descuenta 17%', () => {
  const r = S.deBruto(100000000); // $1.000.000
  assert.equal(r.descuentos, 17000000);
  assert.equal(r.neto, 83000000);
  assert.equal(r.topeAplicado, false);
  assert.deepEqual(r.lineas.map((l) => l.monto), [11000000, 3000000, 3000000]);
});

test('cuota sindical suma sobre el bruto', () => {
  const r = S.deBruto(100000000, { sindical: 0.02 });
  assert.equal(r.lineas.length, 4);
  assert.equal(r.neto, 81000000);
});

test('por encima del tope los aportes quedan fijos (la sindical no)', () => {
  const tope = S.TOPE.maxima;
  const a = S.deBruto(tope * 2);
  assert.equal(a.topeAplicado, true);
  assert.equal(a.descuentos, S.deBruto(tope).descuentos);
  assert.equal(a.neto, tope * 2 - Math.round(tope * 0.11) - 2 * Math.round(tope * 0.03));
  const b = S.deBruto(tope * 2, { sindical: 0.03 });
  assert.equal(b.lineas.at(-1).monto, Math.round(tope * 2 * 0.03));
});

test('justo en el tope no se marca como topeado', () => {
  assert.equal(S.deBruto(S.TOPE.maxima).topeAplicado, false);
  assert.equal(S.deBruto(S.TOPE.maxima + 1).topeAplicado, true);
});

test('modo inverso es el bruto mínimo que alcanza el neto', () => {
  for (const [neto, sindical] of [[83000000, 0], [123456789, 0.025], [800000000, 0], [600000000, 0.02], [1, 0]]) {
    const r = S.aBruto(neto, { sindical });
    assert.ok(r.neto >= neto, `${r.neto} >= ${neto}`);
    assert.ok(S.deBruto(r.bruto - 1, { sindical }) === null || S.deBruto(r.bruto - 1, { sindical }).neto < neto);
  }
  assert.equal(S.aBruto(83000000).bruto, 100000000);
});

test('inverso cruza el tope sin saltos', () => {
  const t = S.TOPE.maxima;
  const netoTope = S.deBruto(t).neto;
  assert.equal(S.aBruto(netoTope).bruto, t);
  assert.equal(S.aBruto(netoTope + 100).bruto, t + 100);
});

test('entradas inválidas', () => {
  assert.equal(S.deBruto(0), null);
  assert.equal(S.deBruto(-5), null);
  assert.equal(S.aBruto(0), null);
  assert.equal(S.parsearPorcentaje('2,5'), 0.025);
  assert.equal(S.parsearPorcentaje('abc'), null);
  assert.equal(S.parsearPorcentaje('50'), null);
});

test('hash ida y vuelta', () => {
  const h = S.aHash({ modo: 'neto', monto: 150000000, sindical: 0.025 });
  assert.equal(h, '#neto=1500000&s=2.5');
  assert.deepEqual(S.deHash(h), { modo: 'neto', monto: 150000000, sindical: 0.025 });
  assert.equal(S.deHash('#nada=1'), null);
  assert.equal(S.deHash('#bruto=-3'), null);
});
