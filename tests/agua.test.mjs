import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../agua/logica.js';

test('meta: 35 ml/kg redondeado a 50, con extras de actividad y calor', () => {
  assert.equal(A.calcularMeta({ peso: 70 }), 2450);
  assert.equal(A.calcularMeta({ peso: 63 }), 2200); // 2205 → 2200
  assert.equal(A.calcularMeta({ peso: 70, actividad: 'algo' }), 2800);
  assert.equal(A.calcularMeta({ peso: 70, actividad: 'mucha', calor: true }), 3650);
  assert.equal(A.calcularMeta({ peso: 70, actividad: 'inventada' }), 2450);
});

test('meta: pesos fuera de rango no dan meta', () => {
  assert.equal(A.calcularMeta({ peso: 10 }), null);
  assert.equal(A.calcularMeta({ peso: 400 }), null);
  assert.equal(A.calcularMeta({ peso: NaN }), null);
  assert.equal(A.calcularMeta({}), null);
});

test('metaEfectiva prioriza la manual válida y si no cae a la calculada', () => {
  assert.equal(A.metaEfectiva({ peso: 70, metaManual: 3000 }), 3000);
  assert.equal(A.metaEfectiva({ peso: 70, metaManual: 50 }), 2450);
  assert.equal(A.metaEfectiva({ peso: 5, metaManual: null }), 2000);
});

test('parsearNumero entiende coma y punto', () => {
  assert.equal(A.parsearNumero('70,5'), 70.5);
  assert.equal(A.parsearNumero('70.5 kg'), 70.5);
  assert.equal(A.parsearNumero(''), null);
  assert.equal(A.parsearNumero('abc'), null);
  assert.equal(A.parsearNumero('0'), null);
});

test('agregar, deshacer y total del día', () => {
  let e = A.vacio();
  e = A.agregar(e, '2026-12-11', 250, 1);
  e = A.agregar(e, '2026-12-11', 500, 2);
  e = A.agregar(e, '2026-12-11', -3, 3); // ignorado
  assert.equal(A.totalDia(e, '2026-12-11'), 750);
  const r = A.deshacer(e, '2026-12-11');
  assert.deepEqual(r.quitado, { ml: 500, t: 2 });
  assert.equal(A.totalDia(r.estado, '2026-12-11'), 250);
  const r2 = A.deshacer(A.deshacer(r.estado, '2026-12-11').estado, '2026-12-11');
  assert.equal(r2.quitado, null);
  assert.equal('2026-12-11' in r2.estado.dias, false);
});

test('el día nuevo arranca en cero (reinicio por clave de fecha local)', () => {
  let e = A.agregar(A.vacio(), A.claveDia(new Date(2026, 11, 11, 23, 59)), 1000);
  const manana = A.claveDia(new Date(2026, 11, 12, 0, 1));
  assert.equal(manana, '2026-12-12');
  assert.equal(A.totalDia(e, manana), 0);
});

test('moverDia cruza meses y años', () => {
  assert.equal(A.moverDia('2026-03-01', -1), '2026-02-28');
  assert.equal(A.moverDia('2026-12-31', 1), '2027-01-01');
  assert.equal(A.moverDia('2024-03-01', -1), '2024-02-29');
});

test('ultimosDias devuelve 7 días con huecos en cero, el más viejo primero', () => {
  let e = A.agregar(A.vacio(), '2026-12-05', 300);
  e = A.agregar(e, '2026-12-11', 800);
  e = A.agregar(e, '2026-12-04', 999); // fuera de la ventana
  const d = A.ultimosDias(e, '2026-12-11');
  assert.equal(d.length, 7);
  assert.equal(d[0].dia, '2026-12-05');
  assert.equal(d[0].total, 300);
  assert.equal(d[6].total, 800);
  assert.equal(d.reduce((s, x) => s + x.total, 0), 1100);
});

test('podar borra días viejos', () => {
  let e = A.agregar(A.vacio(), '2026-10-01', 300);
  e = A.agregar(e, '2026-12-10', 300);
  e = A.podar(e, '2026-12-11', 30);
  assert.deepEqual(Object.keys(e.dias), ['2026-12-10']);
});

test('normalizar descarta basura de localStorage', () => {
  const e = A.normalizar({ config: { peso: 'x', actividad: 'zzz' }, dias: { hola: [], '2026-12-11': [{ ml: 250, t: 1 }, { ml: -1 }, null] } });
  assert.equal(e.config.peso, 70);
  assert.equal(e.config.actividad, 'nada');
  assert.deepEqual(e.dias, { '2026-12-11': [{ ml: 250, t: 1 }] });
  assert.deepEqual(A.normalizar(null), A.vacio());
});

test('progreso, vasos faltantes, formato y racha', () => {
  assert.deepEqual(A.progreso(3000, 2450), { total: 3000, meta: 2450, falta: 0, fraccion: 1, cumplida: true });
  assert.equal(A.progreso(1225, 2450).fraccion, 0.5);
  assert.equal(A.vasosFaltantes(1200, 250), 5);
  assert.equal(A.vasosFaltantes(0, 250), 0);
  assert.equal(A.formatearMl(1250), '1.250 ml');
  assert.equal(A.formatearLitros(2450), '2,45 L');
  assert.equal(A.formatearLitros(2000), '2 L');
  let e = A.vacio();
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) e = A.agregar(e, d, 2000);
  assert.equal(A.racha(e, '2026-12-11', 2000), 3);
  e = A.agregar(e, '2026-12-11', 2000);
  assert.equal(A.racha(e, '2026-12-11', 2000), 4);
});
