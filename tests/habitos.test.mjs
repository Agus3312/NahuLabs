import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../habitos/logica.js';

test('fechas: claves, suma de días y cruce de año', () => {
  assert.equal(H.sumarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(H.sumarDias('2024-03-01', -1), '2024-02-29');
  assert.equal(H.esClaveValida('2026-02-30'), false);
  assert.equal(H.esClaveValida('hola'), false);
  // 11/12/2026 es viernes: la semana arranca el lunes 7
  assert.equal(H.inicioSemana('2026-12-11'), '2026-12-07');
  assert.equal(H.inicioSemana('2026-12-07'), '2026-12-07');
  assert.equal(H.inicioSemana('2026-12-13'), '2026-12-07'); // domingo
  const dias = H.diasSemana('2026-12-28');
  assert.equal(dias.length, 7);
  assert.equal(dias[6].clave, '2027-01-03');
  assert.equal(H.etiquetaSemana('2026-12-07', 2026), '7 – 13 dic');
  assert.equal(H.etiquetaSemana('2026-12-28', 2026), '28 dic – 3 ene 2027');
});

test('racha actual: cuenta hasta hoy y sigue viva si hoy falta tildar', () => {
  const m = ['2026-12-08', '2026-12-09', '2026-12-10'];
  assert.equal(H.rachaActual(m, '2026-12-11'), 3); // hoy sin tildar todavía
  assert.equal(H.rachaActual([...m, '2026-12-11'], '2026-12-11'), 4);
  assert.equal(H.rachaActual(m, '2026-12-12'), 0); // ayer se cortó
  assert.equal(H.rachaActual([], '2026-12-11'), 0);
  assert.equal(H.rachaActual(['2026-12-31', '2027-01-01'], '2027-01-01'), 2);
});

test('mejor racha: tira más larga, ignora duplicados y basura', () => {
  const m = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-02', 'x'];
  assert.equal(H.mejorRacha(m), 3);
  assert.equal(H.mejorRacha([]), 0);
  assert.equal(H.mejorRacha(['2026-02-28', '2026-03-01']), 2);
  assert.equal(H.mejorRacha(['2026-12-10', '2026-12-11', '2026-12-12'], '2026-12-11'), 2);
});

test('progreso del mes: días transcurridos y desde la creación', () => {
  const m = ['2026-12-01', '2026-12-02', '2026-12-05', '2026-11-30'];
  assert.deepEqual(H.progresoMes(m, '2026-12-10'), { hechos: 3, posibles: 10, porcentaje: 30 });
  // creado el 6: solo cuentan del 6 al 10
  assert.deepEqual(H.progresoMes(['2026-12-06', '2026-12-07'], '2026-12-10', '2026-12-06'), { hechos: 2, posibles: 5, porcentaje: 40 });
  // primer día del mes
  assert.equal(H.progresoMes(['2026-12-01'], '2026-12-01').porcentaje, 100);
});

test('agregar, alternar, borrar y mover hábitos', () => {
  let e = H.estadoVacio();
  e = H.agregarHabito(e, '  Leer   20 min ', '2026-12-11', 'a');
  e = H.agregarHabito(e, 'leer 20 min', '2026-12-11', 'dup'); // repetido
  e = H.agregarHabito(e, '   ', '2026-12-11', 'vacio');
  e = H.agregarHabito(e, 'Caminar', '2026-12-11', 'b');
  assert.deepEqual(e.habitos.map((h) => h.nombre), ['Leer 20 min', 'Caminar']);
  e = H.alternarDia(e, 'a', '2026-12-12', '2026-12-11'); // futuro: no
  assert.deepEqual(e.habitos[0].marcas, []);
  e = H.alternarDia(e, 'a', '2026-12-09', '2026-12-11');
  assert.deepEqual(e.habitos[0].marcas, ['2026-12-09']);
  assert.equal(e.habitos[0].creado, '2026-12-09');
  e = H.alternarDia(e, 'a', '2026-12-09', '2026-12-11');
  assert.deepEqual(e.habitos[0].marcas, []);
  e = H.moverHabito(e, 'b', -1);
  assert.equal(e.habitos[0].id, 'b');
  assert.equal(H.moverHabito(e, 'b', -1), e);
  e = H.borrarHabito(e, 'a');
  assert.equal(e.habitos.length, 1);
});

test('importar: normaliza, rechaza basura y combina por nombre', () => {
  assert.throws(() => H.normalizar({ foo: 1 }, '2026-12-11'), /lista de hábitos/);
  assert.throws(() => H.normalizar(null, '2026-12-11'));
  const imp = H.normalizar(
    {
      habitos: [
        { id: 'x', nombre: 'Agua', marcas: ['2026-12-01', '2026-12-01', 'mal', '2026-13-01'] },
        { nombre: 'agua', marcas: [] }, // duplicado
        { nombre: '<img src=x>', marcas: 'no' },
        'basura',
      ],
    },
    '2026-12-11',
  );
  assert.equal(imp.habitos.length, 2);
  assert.deepEqual(imp.habitos[0].marcas, ['2026-12-01']);
  assert.equal(imp.habitos[0].creado, '2026-12-01');
  assert.deepEqual(imp.habitos[1].marcas, []);

  const actual = { version: 1, habitos: [{ id: 'x', nombre: 'AGUA', creado: '2026-12-05', marcas: ['2026-12-05'] }] };
  const c = H.combinar(actual, imp);
  assert.equal(c.habitos.length, 2);
  assert.deepEqual(c.habitos[0].marcas, ['2026-12-01', '2026-12-05']);
  assert.equal(c.habitos[0].creado, '2026-12-01');
  // ida y vuelta por JSON
  const vuelta = H.normalizar(JSON.parse(H.exportar(c)), '2026-12-11');
  assert.deepEqual(vuelta.habitos, c.habitos);
});
