import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../pomodoro/logica.js';

const MIN = 60_000;
const A = P.normalizarAjustes({});

test('normalizarAjustes usa 25/5/15 cada 4 y acota valores raros', () => {
  assert.deepEqual(A, { foco: 25, corto: 5, largo: 15, cada: 4, auto: false, sonido: true });
  const r = P.normalizarAjustes({ foco: '0', corto: 999, largo: 'abc', cada: -3, auto: 'sí' });
  assert.equal(r.foco, 1);
  assert.equal(r.corto, 60);
  assert.equal(r.largo, 15);
  assert.equal(r.cada, 1);
  assert.equal(r.auto, false);
});

test('siguiente: descanso corto, y largo al cuarto foco; el largo reinicia el ciclo', () => {
  let f = 'foco';
  let c = 0;
  const vistos = [];
  for (let i = 0; i < 9; i++) {
    ({ fase: f, enCiclo: c } = P.siguiente(f, c, A));
    vistos.push(f);
  }
  assert.deepEqual(vistos, ['corto', 'foco', 'corto', 'foco', 'corto', 'foco', 'largo', 'foco', 'corto']);
  assert.deepEqual(P.siguiente('largo', 4, A), { fase: 'foco', enCiclo: 0 });
  assert.equal(P.siguiente('foco', 1, { ...A, cada: 2 }).fase, 'largo');
});

test('iniciar/pausar conserva el tiempo restante por timestamps', () => {
  let e = P.estadoInicial(A);
  e = P.iniciar(e, 1000);
  assert.equal(e.finEn, 1000 + 25 * MIN);
  assert.equal(P.restante(e, 1000 + 10 * MIN), 15 * MIN);
  e = P.pausar(e, 1000 + 10 * MIN);
  assert.equal(e.corriendo, false);
  assert.equal(P.restante(e, 999_999_999), 15 * MIN); // en pausa el reloj no avanza
  e = P.iniciar(e, 5_000_000);
  assert.equal(e.finEn, 5_000_000 + 15 * MIN);
  assert.equal(P.restante(e, e.finEn + 5000), 0); // nunca negativo
});

test('alcanzar cierra la fase vencida aunque la pestaña haya dormido', () => {
  const e = P.iniciar(P.estadoInicial(A), 0);
  const nada = P.alcanzar(e, 25 * MIN - 1, A);
  assert.equal(nada.terminadas.length, 0);
  const { estado, terminadas } = P.alcanzar(e, 3 * 60 * MIN, A); // volvió 3 horas después
  assert.deepEqual(terminadas, [{ fase: 'foco', en: 25 * MIN }]);
  assert.equal(estado.fase, 'corto');
  assert.equal(estado.corriendo, false);
  assert.equal(estado.restante, 5 * MIN);
  assert.equal(estado.enCiclo, 1);
});

test('alcanzar con auto-arranque encadena fases sin perder tiempo', () => {
  const aj = { ...A, auto: true };
  const e = P.iniciar(P.estadoInicial(aj), 0);
  // 25 foco + 5 corto + 25 foco = 55 min; a los 57 min va 2 min del segundo descanso
  const { estado, terminadas } = P.alcanzar(e, 57 * MIN, aj);
  assert.deepEqual(terminadas.map((t) => t.fase), ['foco', 'corto', 'foco']);
  assert.equal(estado.fase, 'corto');
  assert.equal(estado.corriendo, true);
  assert.equal(P.restante(estado, 57 * MIN), 3 * MIN);
  assert.equal(estado.enCiclo, 2);
});

test('saltear un foco no lo cuenta en el ciclo', () => {
  const e = { ...P.estadoInicial(A), enCiclo: 3 };
  const s = P.saltear(e, A);
  assert.equal(s.fase, 'largo'); // igual va al descanso que tocaba
  assert.equal(s.enCiclo, 3);
  assert.equal(P.saltear(s, A).enCiclo, 0);
});

test('formatearTiempo redondea para arriba y soporta horas', () => {
  assert.equal(P.formatearTiempo(25 * MIN), '25:00');
  assert.equal(P.formatearTiempo(1), '00:01');
  assert.equal(P.formatearTiempo(0), '00:00');
  assert.equal(P.formatearTiempo(-500), '00:00');
  assert.equal(P.formatearTiempo(299_001), '05:00');
  assert.equal(P.formatearTiempo(90 * MIN), '1:30:00');
});

test('registrar cuenta por día local y descarta días viejos', () => {
  let h = {};
  const hoy = new Date(2026, 11, 11, 23, 59);
  const manana = new Date(2026, 11, 12, 0, 1);
  h = P.registrar(h, hoy);
  h = P.registrar(h, hoy);
  h = P.registrar(h, manana);
  assert.equal(P.contarDia(h, hoy), 2);
  assert.equal(P.contarDia(h, manana), 1);
  assert.equal(P.contarDia(h, new Date(2026, 0, 1)), 0);
  for (let d = 1; d <= 40; d++) h = P.registrar(h, new Date(2026, 9, d), 30);
  assert.equal(Object.keys(h).length, 30);
});

test('tareas: la actual es la primera sin terminar y se lleva el pomodoro', () => {
  let t = [];
  t = P.agregarTarea(t, '  Responder mails ', 'a');
  t = P.agregarTarea(t, '   ', 'x'); // vacía, se ignora
  t = P.agregarTarea(t, 'Informe', 'b');
  assert.equal(t.length, 2);
  assert.equal(t[0].texto, 'Responder mails');
  t = P.sumarPomoATareaActual(t);
  assert.equal(t[0].pomos, 1);
  t = P.alternarTarea(t, 'a');
  assert.equal(P.tareaActual(t).id, 'b');
  t = P.sumarPomoATareaActual(t);
  assert.equal(t[1].pomos, 1);
  t = P.moverTarea(t, 'b', -1);
  assert.deepEqual(t.map((x) => x.id), ['b', 'a']);
  assert.equal(P.moverTarea(t, 'b', -1), t);
  assert.deepEqual(P.limpiarHechas(t).map((x) => x.id), ['b']);
  t = P.alternarTarea(t, 'b');
  assert.equal(P.tareaActual(t), null); // todas hechas
  assert.equal(P.sumarPomoATareaActual(t), t);
});

test('tituloPestana muestra el tiempo y si está en pausa', () => {
  const e = P.estadoInicial(A);
  assert.equal(P.tituloPestana(e, 0), 'Pausa · 25:00 Foco · Pomodoro');
  const c = P.iniciar(e, 0);
  assert.equal(P.tituloPestana(c, 60_000), '24:00 Foco · Pomodoro');
});
