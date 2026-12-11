import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../plazo-fijo/logica.js';

const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parseo de tasas y días', () => {
  assert.equal(P.parsearTasa('19,25'), 0.1925);
  assert.equal(P.parsearTasa('24%'), 0.24);
  assert.equal(P.parsearTasa('0'), 0);
  assert.equal(P.parsearTasa('abc'), null);
  assert.equal(P.parsearTasa('150', 100), null);
  assert.equal(P.formatearTasa(0.1925), '19,25%');
  assert.equal(P.formatearTasa(0.18), '18%');
  assert.equal(P.formatearTasa(0.205), '20,5%');
  assert.equal(P.parsearDias('30'), 30);
  assert.equal(P.parsearDias('365'), 365);
  assert.equal(P.parsearDias('29'), null);
  assert.equal(P.parsearDias('366'), null);
  assert.equal(P.parsearDias('45,5'), null);
});

test('interés simple de $1.000.000 a 30 días al 19,25% (convención 365 días)', () => {
  // 1.000.000 × 0,1925 × 30 / 365 = 15.821,92
  assert.equal(P.interes(100000000, 0.1925, 30), 1582192);
  const r = P.simular({ capital: 100000000, tna: 0.1925, dias: 30 });
  assert.equal(r.interes, 1582192);
  assert.equal(r.montoPlazo, 101582192);
  assert.equal(r.plazos.length, 1);
  assert.equal(r.montoFinal, r.montoPlazo);
});

test('TEA: a 365 días es igual a la TNA; a 30 días es mayor', () => {
  cerca(P.tea(0.24, 365), 0.24);
  assert.ok(P.tea(0.24, 30) > 0.24);
  // (1 + 0,24 × 30/365)^(365/30) − 1 ≈ 26,82%
  cerca(P.tea(0.24, 30), (1 + (0.24 * 30) / 365) ** (365 / 30) - 1);
  assert.ok(Math.abs(P.tea(0.24, 30) - 0.2682) < 0.0005);
  cerca(P.tea(0, 90), 0);
});

test('renovar reinvirtiendo compone el interés plazo a plazo', () => {
  const r = P.simular({ capital: 100000000, tna: 0.2, dias: 30, renovaciones: 11 });
  assert.equal(r.plazos.length, 12);
  assert.equal(r.diasTotales, 360);
  // Cada plazo arranca con lo que terminó el anterior.
  for (let k = 1; k < r.plazos.length; k++) assert.equal(r.plazos[k].inicio, r.plazos[k - 1].monto);
  const esperado = 100000000 * (1 + (0.2 * 30) / 365) ** 12;
  assert.ok(Math.abs(r.montoFinal - esperado) < 12, `${r.montoFinal} vs ${esperado}`);
  assert.ok(r.gananciaTotal > 12 * r.interes, 'el interés compuesto supera al simple');
});

test('comparación con inflación: gana, pierde y empata', () => {
  const pierde = P.simular({ capital: 100000000, tna: 0.1925, dias: 30, inflacion: 0.022 });
  assert.equal(pierde.veredicto, 'pierde');
  assert.ok(pierde.real < 0 && pierde.gananciaReal < 0);

  const gana = P.simular({ capital: 100000000, tna: 0.24, dias: 30, inflacion: 0.01 });
  assert.equal(gana.veredicto, 'gana');
  assert.ok(gana.real > 0);

  // Con la TNA de empate el rendimiento real es ~0.
  const t = P.tnaEmpate(0.022, 30);
  const empate = P.simular({ capital: 100000000, tna: t, dias: 30, renovaciones: 5, inflacion: 0.022 });
  assert.equal(empate.veredicto, 'empata');
  cerca(empate.real, 0, 1e-6);

  const sin = P.simular({ capital: 100000000, tna: 0.2, dias: 30 });
  assert.equal(sin.veredicto, null);
  assert.equal(sin.real, null);
});

test('entradas inválidas y límites', () => {
  assert.equal(P.simular({ capital: 0, tna: 0.2, dias: 30 }), null);
  assert.equal(P.simular({ capital: 1000, tna: 0.2, dias: 29 }), null);
  assert.equal(P.simular({ capital: 1000, tna: -0.1, dias: 30 }), null);
  const r = P.simular({ capital: 1000, tna: 0.2, dias: 30, renovaciones: 999 });
  assert.equal(r.plazos.length, P.RENOVACIONES_MAX + 1);
});

test('vencimiento corre al lunes si cae en fin de semana', () => {
  // Jueves 10/12/2026 + 30 días = sábado 9/1/2027 -> lunes 11/1/2027
  const v = P.vencimiento(new Date(2026, 11, 10), 30);
  assert.equal(v.fecha.getDate(), 11);
  assert.equal(v.fecha.getMonth(), 0);
  assert.equal(v.corrido, true);
  const h = P.vencimiento(new Date(2026, 11, 11), 30); // domingo 10/1 -> lunes 11/1
  assert.equal(h.fecha.getDate(), 11);
  const lunes = P.vencimiento(new Date(2026, 11, 12), 30); // lunes 11/1
  assert.equal(lunes.corrido, false);
});

test('compartir por hash ida y vuelta', () => {
  const e = { capital: 250000000, tna: 0.1925, dias: 90, renovaciones: 3, inflacion: 0.022 };
  assert.deepEqual(P.decodificar('#' + P.codificar(e)), e);
  assert.equal(P.decodificar('#c=abc&t=20&d=30'), null);
  assert.equal(P.decodificar('#c=100&t=20&d=10'), null);
  assert.equal(P.decodificar(''), null);
  assert.equal(P.decodificar('#c=100&t=20&d=30').inflacion, null);
});
