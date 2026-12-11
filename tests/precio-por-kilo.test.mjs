import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../precio-por-kilo/logica.js';

const cerca = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parsearCantidad y parsearPacks', () => {
  assert.equal(P.parsearCantidad('500'), 500);
  assert.equal(P.parsearCantidad('1,5'), 1.5);
  assert.equal(P.parsearCantidad('2.25'), 2.25);
  assert.equal(P.parsearCantidad('1.000'), 1000);
  assert.equal(P.parsearCantidad('0'), null);
  assert.equal(P.parsearCantidad('abc'), null);
  assert.equal(P.parsearCantidad(''), null);
  assert.equal(P.parsearPacks(''), 1);
  assert.equal(P.parsearPacks('3'), 3);
  assert.equal(P.parsearPacks('0'), null);
  assert.equal(P.parsearPacks('1,5'), null);
});

test('precio por kilo con gramos, kilos y packs', () => {
  // $2.800 por 500 g = $5.600/kg
  cerca(P.precioPorBase(280000, 500, 'g'), 560000);
  // $5.200 por 1 kg
  cerca(P.precioPorBase(520000, 1, 'kg'), 520000);
  // 3 paquetes de 500 g por $7.500 = 1,5 kg -> $5.000/kg
  cerca(P.precioPorBase(750000, 500, 'g', 3), 500000);
  // ml y litros
  cerca(P.precioPorBase(150000, 1.5, 'l'), 100000);
  cerca(P.precioPorBase(90000, 750, 'ml'), 120000);
  assert.equal(P.precioPorBase(0, 500, 'g'), null);
  assert.equal(P.precioPorBase(100, 500, 'oz'), null);
});

test('ordena de más barata a más cara y calcula el ahorro', () => {
  const r = P.comparar([
    { id: 'a', precio: 280000, contenido: 500, unidad: 'g', packs: 1 },
    { id: 'b', precio: 520000, contenido: 1, unidad: 'kg', packs: 1 },
    { id: 'c', precio: 750000, contenido: 500, unidad: 'g', packs: 3 },
  ]);
  assert.equal(r.mezcla, false);
  const g = r.grupos[0];
  assert.equal(g.dim, 'masa');
  assert.deepEqual(g.ranking.map((x) => x.id), ['c', 'b', 'a']);
  assert.equal(g.ranking[0].masBarata, true);
  assert.equal(g.ranking[2].masCara, true);
  cerca(g.ranking[1].sobreMin, 0.04);
  assert.equal(g.ahorro.barata, 'c');
  assert.equal(g.ahorro.cara, 'a');
  assert.equal(g.ahorro.porBase, 60000); // $600 por kilo
  cerca(g.ahorro.porcentaje, 600 / 5600);
  // En 500 g (lo que trae la más cara) ahorrás $300
  assert.equal(g.ahorro.enLaCantidadDeLaCara, 30000);
});

test('unidades: precio por unidad', () => {
  const r = P.comparar([
    { id: 'maple', precio: 420000, contenido: 30, unidad: 'un', packs: 1 },
    { id: 'docena', precio: 200000, contenido: 12, unidad: 'un', packs: 1 },
  ]);
  const g = r.grupos[0];
  assert.equal(g.dim, 'unidad');
  assert.equal(g.ranking[0].id, 'maple');
  cerca(g.ranking[0].ppu, 14000);
});

test('empate: no hay ahorro y ambas son la más barata', () => {
  const r = P.comparar([
    { id: 'a', precio: 100000, contenido: 500, unidad: 'g' },
    { id: 'b', precio: 200000, contenido: 1, unidad: 'kg' },
  ]);
  const g = r.grupos[0];
  assert.equal(g.ahorro, null);
  assert.ok(g.ranking.every((x) => x.masBarata && !x.masCara));
  assert.deepEqual(g.ranking.map((x) => x.id), ['a', 'b']); // conserva el orden de carga
});

test('mezcla de kilos y litros: grupos separados, incompletas aparte', () => {
  const r = P.comparar([
    { id: 'l1', precio: 150000, contenido: 1.5, unidad: 'l' },
    { id: 'k1', precio: 300000, contenido: 1, unidad: 'kg' },
    { id: 'k2', precio: 250000, contenido: 750, unidad: 'g' },
    { id: 'x', precio: null, contenido: 1, unidad: 'kg' },
  ]);
  assert.equal(r.mezcla, true);
  assert.deepEqual(r.incompletas, ['x']);
  assert.equal(r.grupos[0].dim, 'masa'); // el grupo con más opciones va primero
  assert.equal(r.grupos[1].dim, 'volumen');
  assert.equal(r.grupos[1].ahorro, null);
});

test('una sola opción: sin ranking que comparar', () => {
  const r = P.comparar([{ id: 'a', precio: 100000, contenido: 250, unidad: 'g' }]);
  assert.equal(r.grupos[0].ranking.length, 1);
  assert.equal(r.grupos[0].ahorro, null);
  assert.equal(r.grupos[0].ranking[0].masCara, false);
  assert.equal(P.comparar([]).grupos.length, 0);
});

test('formatos y resumen', () => {
  assert.equal(P.formatearPorBase(560000), '$5.600');
  assert.equal(P.formatearPorBase(14000.4), '$140');
  assert.equal(P.formatearPorcentaje(0.1071), '11%');
  assert.equal(P.formatearPorcentaje(0.04), '4%');
  assert.equal(P.formatearPorcentaje(0.045), '4,5%');
  const r = P.comparar([
    { id: 'a', precio: 280000, contenido: 500, unidad: 'g' },
    { id: 'b', precio: 520000, contenido: 1, unidad: 'kg' },
  ]);
  const txt = P.resumen(r, (it) => it.id.toUpperCase());
  assert.match(txt, /^1\. B: \$5\.200 por kilo \(la más barata\)/);
  assert.match(txt, /Ahorrás 7,1% vs la más cara \(\$400 por kilo\)/);
});
