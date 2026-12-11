import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../calorias/logica.js';

const cerca = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('parsearNumero acepta coma, punto y unidades', () => {
  assert.equal(K.parsearNumero('72,5'), 72.5);
  assert.equal(K.parsearNumero('72.5'), 72.5);
  assert.equal(K.parsearNumero(' 168 cm'), 168);
  assert.equal(K.parsearNumero(''), null);
  assert.equal(K.parsearNumero('abc'), null);
  assert.equal(K.parsearNumero('-5'), null);
});

test('IMC y categorías OMS en los bordes', () => {
  cerca(K.imc(70, 175), 70 / 1.75 ** 2);
  assert.equal(K.categoriaImc(18.44).clave, 'bajo');
  assert.equal(K.categoriaImc(18.46).clave, 'normal'); // se informa 18,5
  assert.equal(K.categoriaImc(18.5).clave, 'normal');
  assert.equal(K.categoriaImc(24.9).clave, 'normal');
  assert.equal(K.categoriaImc(24.96).clave, 'sobrepeso'); // se informa 25,0
  assert.equal(K.categoriaImc(29.9).clave, 'sobrepeso');
  assert.equal(K.categoriaImc(30).clave, 'obesidad-1');
  assert.equal(K.categoriaImc(35).clave, 'obesidad-2');
  assert.equal(K.categoriaImc(40).clave, 'obesidad-3');
  assert.equal(K.categoriaImc(55).clave, 'obesidad-3');
});

test('TMB Mifflin-St Jeor: valores de referencia', () => {
  // Hombre 80 kg, 180 cm, 30 años: 800 + 1125 - 150 + 5 = 1780
  assert.equal(K.tmb({ sexo: 'hombre', peso: 80, altura: 180, edad: 30 }), 1780);
  // Mujer 60 kg, 165 cm, 40 años: 600 + 1031,25 - 200 - 161 = 1270,25
  cerca(K.tmb({ sexo: 'mujer', peso: 60, altura: 165, edad: 40 }), 1270.25);
});

test('calcular arma gasto y objetivos redondeados a 10', () => {
  const r = K.calcular({ sexo: 'hombre', peso: 80, altura: 180, edad: 30, actividad: 'moderada' });
  assert.equal(r.tmb, 1780);
  assert.equal(r.gasto, 2760); // 1780 * 1,55 = 2759
  assert.equal(r.objetivos.mantener, 2760);
  assert.equal(r.objetivos.bajar, 2260);
  assert.equal(r.objetivos.subir, 3060);
  assert.equal(r.objetivos.topeBasal, false);
  assert.equal(r.categoria.clave, 'normal');
  assert.equal(r.imc, 24.7);
});

test('el déficit se achica con gastos bajos y nunca baja de la TMB', () => {
  // gasto 1500 -> 20% = 300 < 500
  const o = K.objetivos(1500, 1000);
  assert.equal(o.bajar, 1200);
  assert.equal(o.deficit, 300);
  // gasto 1300 con TMB 1250 -> 1040 quedaría debajo de la TMB
  const t = K.objetivos(1300, 1250);
  assert.equal(t.topeBasal, true);
  assert.equal(t.bajar, 1250);
});

test('actividad desconocida cae en ligera; peso saludable por altura', () => {
  const r = K.calcular({ sexo: 'mujer', peso: 60, altura: 165, edad: 40, actividad: 'xx' });
  assert.equal(r.actividad.clave, 'ligera');
  const s = K.pesoSaludable(165);
  assert.equal(s.min, 50.4); // 18,5 * 2,7225 = 50,37 -> 50,4
  assert.equal(s.max, 67.7); // 24,9 * 2,7225 = 67,79 -> 67,7
});

test('validación: menores, unidades y vacíos', () => {
  assert.match(K.calcular({ sexo: 'mujer', peso: 50, altura: 160, edad: 15 }).errores.edad, /adultos/);
  assert.ok(K.validar({ sexo: 'mujer', peso: 60, altura: 1.65, edad: 30 }).altura);
  assert.ok(K.validar({ sexo: 'mujer', peso: null, altura: 165, edad: 30 }).peso);
  assert.ok(K.validar({ sexo: 'x', peso: 60, altura: 165, edad: 30 }).sexo);
  assert.deepEqual(K.validar({ sexo: 'hombre', peso: 60, altura: 165, edad: 30 }), {});
});

test('posición en la regla queda acotada', () => {
  assert.equal(K.posicionEnRegla(10), 0);
  assert.equal(K.posicionEnRegla(50), 1);
  cerca(K.posicionEnRegla(28.5), 0.5);
  assert.equal(K.formatearNumero(2760), '2.760');
  assert.equal(K.formatearNumero(24.7, 1), '24,7');
});
