import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../temporizadores/logica.js';

const { SEG, MIN, HORA } = T;

test('parsearDuracion entiende minutos sueltos, m:s, h:m:s y unidades', () => {
  assert.equal(T.parsearDuracion('10'), 10 * MIN);
  assert.equal(T.parsearDuracion('2,5'), 2 * MIN + 30 * SEG);
  assert.equal(T.parsearDuracion('1:30'), 90 * SEG);
  assert.equal(T.parsearDuracion('1:20:00'), HORA + 20 * MIN);
  assert.equal(T.parsearDuracion('45s'), 45 * SEG);
  assert.equal(T.parsearDuracion('1h20'), HORA + 20 * MIN);
  assert.equal(T.parsearDuracion('1 h 20 min'), HORA + 20 * MIN);
  assert.equal(T.parsearDuracion('2hs'), 2 * HORA);
  assert.equal(T.parsearDuracion("10'"), 10 * MIN);
  assert.equal(T.parsearDuracion('5m30'), 5 * MIN + 30 * SEG);
});

test('parsearDuracion rechaza lo inválido o fuera de rango', () => {
  for (const x of ['', '   ', 'abc', '0', '1:75', '10 kg', '25h', '-3', null, undefined]) {
    assert.equal(T.parsearDuracion(x), null, `debería rechazar ${x}`);
  }
});

test('formatearTiempo redondea hacia arriba y agrega horas cuando hace falta', () => {
  assert.equal(T.formatearTiempo(10 * MIN), '10:00');
  assert.equal(T.formatearTiempo(400), '0:01');
  assert.equal(T.formatearTiempo(0), '0:00');
  assert.equal(T.formatearTiempo(-5000), '0:00');
  assert.equal(T.formatearTiempo(HORA + 2 * MIN + 3 * SEG), '1:02:03');
  assert.equal(T.describirDuracion(HORA + 20 * MIN), '1 h 20 min');
  assert.equal(T.describirDuracion(150 * SEG), '2 min 30 s');
  assert.equal(T.duracionEditable(10 * MIN), '10');
  assert.equal(T.duracionEditable(90 * SEG), '1:30');
});

test('el tiempo restante sale de timestamps: no importa cada cuánto se consulte', () => {
  const t = T.crear({ id: 'a', nombre: 'Fideos', ms: 9 * MIN, ahora: 1000 });
  assert.equal(T.restante(t, 1000), 9 * MIN);
  // Pestaña en segundo plano: el próximo "tick" llega 5 minutos tarde
  assert.equal(T.restante(t, 1000 + 5 * MIN), 4 * MIN);
  assert.equal(T.estado(t, 1000 + 9 * MIN - 1), 'corriendo');
  assert.equal(T.estado(t, 1000 + 9 * MIN), 'listo');
  assert.equal(T.restante(t, 1000 + 20 * MIN), 0);
  assert.equal(T.fraccion(t, 1000 + 4.5 * MIN), 0.5);
});

test('pausar congela el resto y reanudar lo retoma desde ahí', () => {
  let t = T.crear({ id: 'a', nombre: 'Huevo', ms: 10 * MIN, ahora: 0 });
  t = T.pausar(t, 3 * MIN);
  assert.equal(T.estado(t, 3 * MIN), 'pausado');
  assert.equal(T.restante(t, 50 * MIN), 7 * MIN);
  t = T.reanudar(t, 50 * MIN);
  assert.equal(T.restante(t, 51 * MIN), 6 * MIN);
  // pausar algo que ya sonó no cambia nada
  const listo = T.crear({ id: 'b', nombre: 'x', ms: MIN, ahora: 0 });
  assert.deepEqual(T.pausar(listo, 2 * MIN), listo);
});

test('sumar y reiniciar', () => {
  let t = T.crear({ id: 'a', nombre: 'Horno', ms: 40 * MIN, ahora: 0 });
  t = T.sumar(t, MIN, 10 * MIN);
  assert.equal(T.restante(t, 10 * MIN), 31 * MIN);
  // si ya sonó, "+1 min" lo vuelve a poner en marcha desde ahora
  const sonando = { ...t, avisado: true };
  const extra = T.sumar(sonando, MIN, 45 * MIN);
  assert.equal(T.estado(extra, 45 * MIN), 'corriendo');
  assert.equal(T.restante(extra, 45 * MIN), MIN);
  assert.equal(extra.avisado, false);
  // pausado: suma al resto congelado
  const p = T.sumar(T.pausar(T.crear({ id: 'c', nombre: 'x', ms: 5 * MIN, ahora: 0 }), MIN), MIN, 2 * MIN);
  assert.equal(T.restante(p, 99 * MIN), 5 * MIN);
  // reiniciar vuelve a la duración original, no a la extendida
  const r = T.reiniciar(t, 100 * MIN);
  assert.equal(T.restante(r, 100 * MIN), 40 * MIN);
});

test('recienTerminados avisa una sola vez y ordenar pone primero lo que suena', () => {
  const a = T.crear({ id: 'a', nombre: 'Arroz', ms: 18 * MIN, ahora: 0 });
  const b = T.crear({ id: 'b', nombre: 'Té', ms: 4 * MIN, ahora: 0 });
  const c = T.pausar(T.crear({ id: 'c', nombre: 'Horno', ms: MIN, ahora: 0 }), 1);
  const ahora = 5 * MIN;
  assert.deepEqual(T.recienTerminados([a, b, c], ahora).map((t) => t.id), ['b']);
  assert.deepEqual(T.recienTerminados([a, { ...b, avisado: true }, c], ahora), []);
  assert.deepEqual(T.ordenar([c, a, b], ahora).map((t) => t.id), ['b', 'a', 'c']);
});

test('tituloPestana muestra lo próximo o lo que está listo', () => {
  const a = T.crear({ id: 'a', nombre: 'Arroz', ms: 18 * MIN, ahora: 0 });
  const b = T.crear({ id: 'b', nombre: 'Fideos', ms: 9 * MIN, ahora: 0 });
  assert.equal(T.tituloPestana([], 0), 'Temporizadores de cocina');
  assert.equal(T.tituloPestana([a, b], MIN), '8:00 Fideos');
  assert.equal(T.tituloPestana([a, b], 10 * MIN), '¡Listo: Fideos!');
  assert.equal(T.tituloPestana([a, b], 20 * MIN), '¡2 listos! Fideos, Arroz');
});

test('nombreUnico numera repetidos sin distinguir mayúsculas', () => {
  assert.equal(T.nombreUnico('Fideos', []), 'Fideos');
  assert.equal(T.nombreUnico('fideos', ['Fideos']), 'fideos 2');
  assert.equal(T.nombreUnico('Fideos', ['Fideos', 'Fideos 2']), 'Fideos 3');
  assert.equal(T.nombreUnico('   ', []), 'Temporizador');
});

test('validar descarta datos rotos de localStorage', () => {
  const ok = T.crear({ id: 'a', nombre: 'Arroz', ms: MIN, ahora: 0 });
  const lista = T.validarTimers([ok, null, { id: 3 }, { id: 'x', duracion: 5, finEn: 'mañana' }, { id: 'p', duracion: MIN, finEn: null, pausaRestante: 2000 }]);
  assert.deepEqual(lista.map((t) => t.id), ['a', 'p']);
  assert.deepEqual(T.validarTimers('basura'), []);
  assert.equal(T.validarPresets(null).length, T.PRESETS_INICIALES.length);
  assert.deepEqual(T.validarPresets([{ nombre: ' Polenta ', ms: 5 * MIN }, { nombre: '', ms: MIN }, { nombre: 'x', ms: 0 }]), [{ nombre: 'Polenta', ms: 5 * MIN }]);
});
