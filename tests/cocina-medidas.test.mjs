import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../cocina-medidas/logica.js';

const cerca = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parsearCantidad entiende comas, fracciones y mixtos', () => {
  assert.equal(M.parsearCantidad('1,5'), 1.5);
  assert.equal(M.parsearCantidad('1.5'), 1.5);
  assert.equal(M.parsearCantidad('3/4'), 0.75);
  assert.equal(M.parsearCantidad('1 1/2'), 1.5);
  assert.equal(M.parsearCantidad('1½'), 1.5);
  assert.equal(M.parsearCantidad('¼'), 0.25);
  assert.equal(M.parsearCantidad(''), null);
  assert.equal(M.parsearCantidad('abc'), null);
  assert.equal(M.parsearCantidad('-2'), null);
  assert.equal(M.parsearCantidad('1/0'), null);
});

test('agua: 1 taza argentina = 250 g = 250 ml', () => {
  const agua = M.porId('agua');
  assert.equal(M.convertir(1, 'taza', 'ml', agua), 250);
  assert.equal(M.convertir(1, 'taza', 'g', agua), 250);
  assert.equal(M.convertir(1, 'taza', 'g', agua, M.TAZAS.eeuu), 240);
  assert.equal(M.convertir(1, 'cda', 'cdta', agua), 3);
});

test('densidades: harina, azúcar y manteca coinciden con las tablas', () => {
  // Taza de EE.UU. (236,6 ml): harina 120 g, azúcar 198 g, manteca 227 g.
  cerca(M.convertir(236.6, 'ml', 'g', M.porId('harina')), 120);
  cerca(M.convertir(236.6, 'ml', 'g', M.porId('azucar')), 198);
  cerca(M.convertir(236.6, 'ml', 'g', M.porId('manteca')), 226);
  // Taza argentina de harina: unos 127 g.
  cerca(M.convertir(1, 'taza', 'g', M.porId('harina')), 126.8);
  // Una cucharada de miel pesa ~21 g.
  cerca(M.convertir(1, 'cda', 'g', M.porId('miel')), 21.3);
});

test('ida y vuelta g -> taza -> g no pierde nada', () => {
  for (const ing of M.INGREDIENTES) {
    const tazas = M.convertir(500, 'g', 'taza', ing);
    cerca(M.convertir(tazas, 'taza', 'g', ing), 500, 1e-9);
  }
});

test('medidaCasera arma tazas, fracciones y cucharadas', () => {
  assert.equal(M.medidaCasera(250).texto, '1 taza');
  assert.equal(M.medidaCasera(125).texto, '½ taza');
  assert.equal(M.medidaCasera(375).texto, '1 ½ tazas');
  assert.equal(M.medidaCasera(30).texto, '2 cdas');
  assert.equal(M.medidaCasera(5).texto, '1 cdta');
  assert.equal(M.medidaCasera(2.5).texto, '½ cdta');
  assert.equal(M.medidaCasera(0.3).texto, 'una pizca');
  assert.equal(M.medidaCasera(500 + 250 / 3).texto, '2 ⅓ tazas');
  assert.equal(M.medidaCasera(14.5).texto, '1 cda'); // tolerancia: no "2 ½ cdtas"
  assert.equal(M.medidaCasera(0), null);
  assert.equal(M.medidaCasera(NaN), null);
});

test('200 g de harina en medidas caseras', () => {
  const ml = M.convertir(200, 'g', 'ml', M.porId('harina'));
  const r = M.medidaCasera(ml);
  assert.equal(r.tazas, 1);
  assert.equal(r.fraccion, 0.5);
  assert.match(r.texto, /^1 ½ tazas \+ 1 cda/);
});

test('horno: conversión de temperaturas y marcas de gas', () => {
  assert.equal(M.aFahrenheit(180), 356);
  assert.equal(M.aCelsius(212), 100);
  assert.equal(M.marcaGas(180), '4');
  assert.equal(M.marcaGas(240), '9');
  assert.equal(M.marcaGas(120), '½');
  assert.equal(M.marcaGas(300), null);
  assert.equal(M.marcaGas(60), null);
});

test('horno: niveles en palabras', () => {
  assert.equal(M.nivelHorno(180).nombre, 'Moderado');
  assert.equal(M.nivelHorno(150).nombre, 'Suave');
  assert.equal(M.nivelHorno(220).nombre, 'Fuerte');
  assert.equal(M.nivelHorno(250).nombre, 'Muy fuerte');
  assert.equal(M.nivelHorno(100).nombre, 'Muy suave');
  assert.equal(M.horno(200).ventilador, 180);
  assert.equal(M.horno(NaN), null);
});

test('formatearNumero usa coma decimal y redondea según tamaño', () => {
  assert.equal(M.formatearNumero(126.8), '127');
  assert.equal(M.formatearNumero(1.5), '1,5');
  assert.equal(M.formatearNumero(1250), '1.250');
  assert.equal(M.formatearNumero(null), '—');
});
