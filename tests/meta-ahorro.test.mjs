import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../meta-ahorro/logica.js';

const cerca = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
const hoy = new Date(2026, 0, 15); // 15/01/2026

test('parsearTasa y formatearTasa', () => {
  assert.equal(M.parsearTasa('2,5'), 0.025);
  assert.equal(M.parsearTasa(''), 0);
  assert.equal(M.parsearTasa('1.75%'), 0.0175);
  assert.equal(M.parsearTasa('abc'), null);
  assert.equal(M.parsearTasa('80'), null);
  assert.equal(M.formatearTasa(0.0175), '1,75%');
  assert.equal(M.formatearTasa(0.02), '2%');
});

test('plazo cuenta meses y semanas completos', () => {
  assert.deepEqual(M.plazo(hoy, new Date(2026, 6, 15)), { dias: 181, meses: 6, semanas: 25 });
  assert.equal(M.plazo(hoy, new Date(2026, 6, 14)).meses, 5);
  assert.deepEqual(M.plazo(hoy, new Date(2026, 0, 10)), { dias: 0, meses: 0, semanas: 0 });
  // 31/01 + 1 mes = 28/02 (no se pasa a marzo)
  assert.equal(M.plazo(new Date(2026, 0, 31), new Date(2026, 1, 28)).meses, 1);
});

test('sin rendimiento: reparte lo que falta en partes iguales', () => {
  const r = M.analizar({ objetivo: 1200000_00, fecha: '2026-07-15', inicial: 200000_00, tasa: 0, depositos: [] }, hoy);
  assert.equal(r.meses, 6);
  assert.equal(r.porMes, 166667_00); // redondeado hacia arriba a pesos
  assert.equal(r.porSemana, 40000_00);
  assert.equal(r.intereses, 0);
  cerca(r.progreso, 200000 / 1200000, 1e-9);
});

test('con interés compuesto el aporte baja y llega justo al objetivo', () => {
  const sin = M.aporteNecesario(1000000, 100000, 12, 0);
  const con = M.aporteNecesario(1000000, 100000, 12, 0.03);
  assert.ok(con < sin);
  cerca(M.valorFuturo(100000, con, 12, 0.03), 1000000, 1e-6);
  // Fórmula de anualidad vencida conocida: VF de 12 aportes de 1 al 3% = 14,19202956...
  cerca(M.valorFuturo(0, 1, 12, 0.03), 14.19202956, 1e-8);
});

test('si el saldo solo con rendimiento alcanza, no hace falta aportar', () => {
  const r = M.analizar({ objetivo: 110000, fecha: '2027-01-15', inicial: 100000, tasa: 0.02, depositos: [] }, hoy);
  assert.equal(r.porMes, 0);
  assert.equal(r.soloConRendimiento, true);
  assert.equal(r.cumplida, false);
});

test('depósitos, retiros y meta cumplida', () => {
  let m = M.nuevaMeta({ id: 'a', nombre: '  Bici  ', objetivo: 50000, fecha: '2026-03-01', inicial: 10000 });
  assert.equal(m.nombre, 'Bici');
  m = M.agregarDeposito(m, { id: 'd1', monto: 15000, fecha: '2026-01-10' });
  m = M.agregarDeposito(m, { id: 'd2', monto: -5000, fecha: '2026-01-12' });
  assert.equal(M.ahorrado(m), 20000);
  assert.equal(m.depositos[0].id, 'd2'); // más nuevo primero
  // No deja sacar más de lo que hay ni montos inválidos
  assert.equal(M.agregarDeposito(m, { id: 'x', monto: -999999, fecha: '2026-01-12' }), m);
  assert.equal(M.agregarDeposito(m, { id: 'x', monto: 100, fecha: 'ayer' }), m);
  m = M.agregarDeposito(m, { id: 'd3', monto: 40000, fecha: '2026-01-14' });
  const r = M.analizar(m, hoy);
  assert.equal(r.cumplida, true);
  assert.equal(r.progreso, 1);
  assert.equal(r.porMes, 0);
  assert.equal(M.ahorrado(M.quitarDeposito(m, 'd3')), 20000);
});

test('fecha vencida: falta todo de una', () => {
  const r = M.analizar({ objetivo: 90000, fecha: '2026-01-01', inicial: 30000, tasa: 0.03, depositos: [] }, hoy);
  assert.equal(r.vencida, true);
  assert.equal(r.porMes, 60000);
});

test('periodosParaLlegar', () => {
  assert.equal(M.periodosParaLlegar(1000, 0, 100, 0), 10);
  assert.equal(M.periodosParaLlegar(1000, 1000, 0, 0), 0);
  assert.equal(M.periodosParaLlegar(1000, 0, 0, 0), null);
});

test('sanear descarta basura de localStorage', () => {
  const e = M.sanear({
    activa: 'zzz',
    metas: [
      { id: 'ok', nombre: '<b>Auto</b>', objetivo: 100, fecha: '2027-01-01', tasa: 9, depositos: [{ id: 'd', monto: 'x', fecha: '2026-01-01' }, { id: 'e', monto: 5, fecha: '2026-01-01' }] },
      { id: 'mal', objetivo: -1, fecha: '2027-01-01' },
      null,
    ],
  });
  assert.equal(e.metas.length, 1);
  assert.equal(e.activa, 'ok');
  assert.equal(e.metas[0].tasa, 0);
  assert.equal(e.metas[0].depositos.length, 1);
  assert.deepEqual(M.sanear(null), { metas: [], activa: null });
});
