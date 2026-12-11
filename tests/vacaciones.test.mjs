import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../vacaciones/logica.js';

test('aFecha valida fechas reales', () => {
  assert.equal(V.aTexto(V.aFecha('2026-03-01')), '2026-03-01');
  assert.equal(V.aFecha('2026-02-30'), null);
  assert.equal(V.aFecha('hola'), null);
});

test('escala del art. 150 con antigüedad al 31/12', () => {
  const d = (ingreso) => V.calcularDias({ ingreso, anio: 2026 }).dias;
  assert.equal(d('2024-01-02'), 14);
  assert.equal(d('2021-12-31'), 14); // exactamente 5 años: todavía 14
  assert.equal(d('2021-12-30'), 21); // un día más de 5 años
  assert.equal(d('2016-12-30'), 28);
  assert.equal(d('2006-12-31'), 28); // exactamente 20 años
  assert.equal(d('2000-05-10'), 35);
});

test('entrar en diciembre del año pasado ya cuenta el año completo', () => {
  const r = V.calcularDias({ ingreso: '2025-12-01', anio: 2026 });
  assert.equal(r.completo, true);
  assert.equal(r.dias, 14);
});

test('quien entró a mitad de año y no llega a la mitad: 1 día cada 20', () => {
  // Lunes a viernes en 2026: 261 hábiles; mínimo 131.
  const r = V.calcularDias({ ingreso: '2026-09-01', anio: 2026 });
  assert.equal(r.habilesAnio, 261);
  assert.equal(r.completo, false);
  assert.equal(r.efectivos, 88);
  assert.equal(r.dias, 4);
});

test('días trabajados cargados a mano mandan (licencias largas)', () => {
  const r = V.calcularDias({ ingreso: '2015-01-01', anio: 2026, trabajados: 100 });
  assert.equal(r.completo, false);
  assert.equal(r.dias, 5);
  const ok = V.calcularDias({ ingreso: '2015-01-01', anio: 2026, trabajados: 131 });
  assert.equal(ok.dias, 28);
  assert.equal(V.calcularDias({ ingreso: '2015-01-01', anio: 2026, trabajados: -1 }).error, 'trabajados');
});

test('ingreso posterior al año pedido da error', () => {
  assert.equal(V.calcularDias({ ingreso: '2027-02-01', anio: 2026 }).error, 'futuro');
});

test('plata: sueldo/25 contra sueldo/30', () => {
  const p = V.plata(150000000, 14); // $1.500.000
  assert.equal(p.pago, 84000000); // $840.000
  assert.equal(p.normal, 70000000); // $700.000
  assert.equal(p.plus, 14000000);
  assert.equal(p.porDia, 6000000);
  assert.equal(V.plata(0, 14), null);
});

test('fechas: aviso 30 días antes, fin y período legal', () => {
  const f = V.fechas({ inicio: '2027-01-04', dias: 21, anio: 2026 });
  assert.equal(V.aTexto(f.fin), '2027-01-24');
  assert.equal(V.aTexto(f.vuelta), '2027-01-25');
  assert.equal(V.aTexto(f.aviso), '2026-12-05');
  assert.equal(V.aTexto(f.avisoAnterior), '2026-11-20');
  assert.equal(f.dentroDelPeriodo, true);
  assert.equal(f.lunes, true);
  const fuera = V.fechas({ inicio: '2027-04-26', dias: 14, anio: 2026 });
  assert.equal(fuera.dentroDelPeriodo, false);
});

test('textos', () => {
  assert.equal(V.fechaLarga(V.aFecha('2027-01-04')), 'lunes 4 de enero de 2027');
  assert.equal(V.textoAntiguedad({ anios: 7, meses: 1, dias: 0 }), '7 años y 1 mes');
});
