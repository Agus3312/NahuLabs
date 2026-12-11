import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../respiracion/logica.js';

const { caja, coherente } = R.PATRONES;
const p478 = R.PATRONES['478'];

test('duración de cada ciclo', () => {
  assert.equal(R.duracionCiclo(caja), 16);
  assert.equal(R.duracionCiclo(p478), 19);
  assert.equal(R.duracionCiclo(coherente), 10);
});

test('ciclos para los minutos elegidos', () => {
  assert.equal(R.ciclosParaMinutos(coherente, 1), 6);
  assert.equal(R.ciclosParaMinutos(caja, 3), 11); // 180/16 = 11,25
  assert.equal(R.ciclosParaMinutos(p478, 1), 3); // 60/19 = 3,16
  assert.equal(R.ciclosParaMinutos(caja, 0), 1);
  assert.equal(R.ciclosParaMinutos(caja, 'x'), 1);
  assert.equal(R.duracionSesion(caja, 11), 176);
});

test('estadoEn ubica bien la fase dentro del ciclo', () => {
  let e = R.estadoEn(p478, 0, 2);
  assert.equal(e.fase.tipo, 'inhalar');
  assert.equal(e.ciclo, 1);
  assert.equal(e.restanteFase, 4);
  e = R.estadoEn(p478, 4, 2); // justo al terminar de inhalar
  assert.equal(e.fase.tipo, 'retener-lleno');
  e = R.estadoEn(p478, 12.5, 2);
  assert.equal(e.fase.tipo, 'exhalar');
  assert.equal(e.transcurridoFase, 1.5);
  e = R.estadoEn(p478, 19, 2); // arranca el segundo ciclo
  assert.equal(e.ciclo, 2);
  assert.equal(e.indiceFase, 0);
  assert.equal(e.restanteTotal, 19);
});

test('la sesión termina justo al completar los ciclos', () => {
  assert.equal(R.estadoEn(caja, 31.99, 2).terminado, false);
  const fin = R.estadoEn(caja, 32, 2);
  assert.equal(fin.terminado, true);
  assert.equal(fin.progresoTotal, 1);
  assert.equal(R.estadoEn(caja, -5, 2).fase.tipo, 'inhalar');
});

test('cuenta regresiva entera, nunca 0 durante la fase', () => {
  assert.equal(R.cuentaRegresiva(4), 4);
  assert.equal(R.cuentaRegresiva(3.2), 4);
  assert.equal(R.cuentaRegresiva(3), 3);
  assert.equal(R.cuentaRegresiva(0.01), 1);
});

test('llenado del círculo según la fase', () => {
  assert.equal(R.llenado('inhalar', 0), 0);
  assert.equal(R.llenado('inhalar', 1), 1);
  assert.ok(Math.abs(R.llenado('inhalar', 0.5) - 0.5) < 1e-12);
  assert.equal(R.llenado('exhalar', 0), 1);
  assert.ok(R.llenado('exhalar', 1) < 1e-12);
  assert.equal(R.llenado('retener-lleno', 0.3), 1);
  assert.equal(R.llenado('retener-vacio', 0.3), 0);
  assert.equal(R.llenado('inhalar', 2), 1);
});

test('formatear tiempo', () => {
  assert.equal(R.formatearTiempo(0), '0:00');
  assert.equal(R.formatearTiempo(65), '1:05');
  assert.equal(R.formatearTiempo(176), '2:56');
  assert.equal(R.formatearTiempo(-3), '0:00');
});

test('preferencias inválidas vuelven a los valores por defecto', () => {
  assert.deepEqual(R.validarPreferencias(null), R.PREFERENCIAS_POR_DEFECTO);
  assert.deepEqual(R.validarPreferencias({ patron: '478', minutos: '5', vibrar: true }), { patron: '478', minutos: 5, vibrar: true });
  assert.deepEqual(R.validarPreferencias({ patron: 'toString', minutos: 7, vibrar: 'si' }), { patron: 'caja', minutos: 3, vibrar: false });
});
