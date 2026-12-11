import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../propina/logica.js';

test('caso típico: 10% entre 4 redondeando a $500', () => {
  const r = P.calcular({ consumo: 4860000, pct: 10, personas: 4, multiplo: 50000 });
  assert.equal(r.propina, 486000);
  assert.equal(r.total, 5346000);
  assert.equal(r.cadaUno, 1350000); // 13.365 -> 13.500
  assert.equal(r.juntan, 5400000);
  assert.equal(r.sobra, 54000);
  assert.equal(r.propinaFinal, 540000);
});

test('cubierto se cobra por persona y no lleva propina', () => {
  const r = P.calcular({ consumo: 2000000, pct: 10, cubierto: 150000, personas: 3, multiplo: 0 });
  assert.equal(r.propina, 200000);
  assert.equal(r.cubiertoTotal, 450000);
  assert.equal(r.total, 2650000);
  assert.equal(r.cadaUno, 883400); // 8.833,33 -> 8.834 (peso entero hacia arriba)
  assert.equal(r.sobra, 883400 * 3 - 2650000);
});

test('si ya da justo, no sobra nada', () => {
  const r = P.calcular({ consumo: 1000000, pct: 0, personas: 2, multiplo: 100000 });
  assert.equal(r.cadaUno, 500000);
  assert.equal(r.sobra, 0);
  assert.equal(r.pctFinal, 0);
});

test('nunca se junta menos que el total', () => {
  for (const multiplo of P.MULTIPLOS)
    for (const personas of [1, 2, 3, 7, 13]) {
      const r = P.calcular({ consumo: 3333333, pct: 15, cubierto: 99900, personas, multiplo });
      assert.ok(r.juntan >= r.total);
      assert.ok(r.sobra < Math.max(multiplo, 100) * personas);
      if (multiplo) assert.equal(r.cadaUno % multiplo, 0);
    }
});

test('entradas inválidas devuelven null', () => {
  assert.equal(P.calcular({ consumo: 0, personas: 2 }), null);
  assert.equal(P.calcular({ consumo: 1000, personas: 0 }), null);
  assert.equal(P.calcular({ consumo: 1000, pct: -1, personas: 1 }), null);
});

test('parsers de porcentaje y personas', () => {
  assert.equal(P.parsearPorcentaje('12,5'), 12.5);
  assert.equal(P.parsearPorcentaje('10%'), 10);
  assert.equal(P.parsearPorcentaje('150'), null);
  assert.equal(P.parsearPorcentaje('abc'), null);
  assert.equal(P.parsearPersonas('4'), 4);
  assert.equal(P.parsearPersonas('0'), null);
  assert.equal(P.parsearPersonas('2.5'), null);
});

test('redondearArriba y resumen', () => {
  assert.equal(P.redondearArriba(1336500, 100000), 1400000);
  assert.equal(P.redondearArriba(1400000, 100000), 1400000);
  const r = P.calcular({ consumo: 4860000, pct: 10, personas: 4, multiplo: 50000 });
  const t = P.resumenTexto(r);
  assert.match(t, /pone \$13\.500 cada uno/);
  assert.match(t, /Sobran \$540/);
  assert.equal(P.formatearPct(11.111), '11,1%');
});
