import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, tarjetaHTML, estadoInfo, slugify, placeholderHTML } from '../js/render.js';

test('escapa HTML en el nombre', () => {
  const html = tarjetaHTML({ nombre: '<b>x</b>', descripcion: 'd' });
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(!html.includes('<b>'));
});

test('escapa atributos (comillas)', () => {
  const html = tarjetaHTML({ nombre: 'a"b', url: 'https://x.test/?q="1"', captura: 'x.webp' });
  assert.ok(html.includes('alt=""'));
  assert.ok(html.includes('<h2>a&quot;b</h2>'));
  assert.match(html, /href="[^"]*"/);
  assert.ok(!html.includes('q="1"'));
});

test('url no http(s) se descarta y no hay href', () => {
  assert.equal(normalizar({ url: 'javascript:alert(1)' }).url, null);
  assert.ok(!tarjetaHTML({ nombre: 'x', url: 'javascript:alert(1)' }).includes('href'));
});

test('estado desconocido cae a en-desarrollo; estadoInfo', () => {
  assert.equal(normalizar({ estado: 'raro' }).estado, 'en-desarrollo');
  assert.equal(normalizar({}).estado, 'en-desarrollo');
  assert.equal(estadoInfo('en-vivo').texto, 'En vivo');
  assert.equal(estadoInfo('archivado').texto, 'Archivado');
  assert.equal(estadoInfo('nada').texto, 'En desarrollo');
});

test('etiquetas máximo 3', () => {
  assert.equal(normalizar({ etiquetas: ['a', 'b', 'c', 'd'] }).etiquetas.length, 3);
});

test('sin captura: placeholder con inicial en mayúscula', () => {
  const html = tarjetaHTML({ nombre: 'jobswipe' });
  assert.ok(html.includes('tarjeta-placeholder'));
  assert.ok(html.includes('>J<'));
  assert.ok(placeholderHTML('zeta').includes('>Z<'));
});

test('con captura: img lazy sin handlers on*', () => {
  const html = tarjetaHTML({ nombre: 'x', captura: 'capturas/x.webp' });
  assert.ok(html.includes('loading="lazy"'));
  assert.ok(!/\son\w+=/i.test(html));
});

test('url válida: target _blank y rel noopener', () => {
  const html = tarjetaHTML({ nombre: 'x', url: 'https://example.com/' });
  assert.ok(html.includes('target="_blank" rel="noopener"'));
  assert.ok(html.startsWith('<a class="tarjeta"'));
});

test('url null: div', () => {
  assert.ok(tarjetaHTML({ nombre: 'x' }).startsWith('<div class="tarjeta"'));
});

test('slugify', () => {
  assert.equal(slugify('JobSwipe App'), 'jobswipe-app');
  assert.equal(slugify('Ñandú Éxito!'), 'nandu-exito');
});

test('ruta interna: link en la misma pestaña; // y \\ se descartan', () => {
  const html = tarjetaHTML({ nombre: 'x', url: '/monopoly/' });
  assert.ok(html.startsWith('<a class="tarjeta" href="/monopoly/">'));
  assert.ok(!html.includes('_blank'));
  assert.equal(normalizar({ url: '//evil.test' }).url, null);
  assert.equal(normalizar({ url: '/\\evil.test' }).url, null);
});
