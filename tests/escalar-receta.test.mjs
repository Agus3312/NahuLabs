import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../escalar-receta/logica.js';

const t = (linea, f) => R.escalarLinea(linea, f).texto;

test('huevos siempre enteros, con nota si no da justo', () => {
  assert.equal(t('3 huevos', 2), '6 huevos');
  const l = R.escalarLinea('3 huevos', 1.5);
  assert.equal(l.texto, '5 huevos');
  assert.match(l.nota, /4,5/);
  assert.equal(t('1 huevo', 0.25), '1 huevo'); // nunca cero huevos
  assert.equal(t('2 yemas', 1.5), '3 yemas');
});

test('fracciones de cocina y plurales', () => {
  assert.equal(t('1/2 taza de leche', 1.5), '3/4 taza de leche');
  assert.equal(t('1 y 1/2 taza de azúcar', 1.5), '2 y 1/4 tazas de azúcar');
  assert.equal(t('1 1/2 tazas de harina', 0.5), '3/4 taza de harina');
  assert.equal(t('½ cdta de sal', 2), '1 cdta de sal');
  assert.equal(t('una cebolla', 1.5), '1 y 1/2 cebollas');
  assert.equal(t('2 dientes de ajo', 0.5), '1 diente de ajo');
  assert.equal(t('1 limón', 2), '2 limones');
});

test('métrico: gramos redondeados y kilos que bajan a gramos', () => {
  assert.equal(t('250 g de harina 0000', 1.5), '375 g de harina 0000');
  assert.equal(t('100g manteca', 1.37), '135g manteca');
  assert.equal(t('1 kg de papas', 0.3), '300 g de papas');
  assert.equal(t('medio kilo de carne', 1.5), '3/4 kilo de carne');
  assert.equal(t('1.500 g de harina', 2), '3.000 g de harina');
  assert.equal(t('1,5 l de agua', 2), '3 l de agua');
});

test('renglones sin cantidad, temperaturas y rangos', () => {
  assert.deepEqual(
    R.escalarReceta('\nPara la masa:\nSal a gusto\nHorno a 180° 40 minutos\n\n', 2).map((l) => [l.tipo, l.texto]),
    [['titulo', 'Para la masa:'], ['texto', 'Sal a gusto'], ['texto', 'Horno a 180° 40 minutos']],
  );
  assert.equal(t('2 a 3 cdas de aceite', 2), '4 a 6 cdas de aceite');
  assert.equal(t('- 200 ml de crema', 0.5), '100 ml de crema');
});

test('factores por porciones y por molde', () => {
  assert.equal(R.factorPorciones(4, 6), 1.5);
  assert.equal(R.factorPorciones(0, 6), null);
  // Redondo de 20 a 24 cm: (24/20)^2 = 1,44
  const f = R.factorMolde({ forma: 'redondo', diametro: 20 }, { forma: 'redondo', diametro: 24 });
  assert.ok(Math.abs(f - 1.44) < 1e-9);
  // Rectangular 20x30 a redondo de 26
  const g = R.factorMolde({ forma: 'rectangular', largo: 30, ancho: 20 }, { forma: 'redondo', diametro: 26 });
  assert.ok(Math.abs(g - (Math.PI * 169) / 600) < 1e-9);
  assert.equal(R.factorMolde({ forma: 'redondo', diametro: 0 }, { forma: 'redondo', diametro: 20 }), null);
  assert.equal(R.formatearFactor(1.44), '×1,44');
  assert.equal(R.parsearPositivo('2,5'), 2.5);
  assert.equal(R.parsearPositivo('-3'), null);
});

test('aFraccionCocina y texto para copiar', () => {
  assert.equal(R.aFraccionCocina(0.3).texto, '1/3');
  assert.equal(R.aFraccionCocina(0.1).texto, '1/8');
  assert.equal(R.aFraccionCocina(3.3).texto, '3 y 1/2');
  const l = R.escalarReceta('Masa:\n2 huevos\nsal', 1);
  assert.equal(R.textoParaCopiar(l, 'Para 4 porciones'), 'Para 4 porciones\n\nMasa:\n- 2 huevos\n- sal');
});
