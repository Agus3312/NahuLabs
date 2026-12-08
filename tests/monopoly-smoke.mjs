// Smoke test del contador de Monopoly en modo ?local=1 (sin red). Correr: node tests/monopoly-smoke.mjs [carpeta-capturas]
import { createRequire } from 'module';
import { spawn } from 'child_process';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const capturas = process.argv[2] || null;

const puerto = await new Promise((ok) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => ok(port));
  });
});
const servidor = spawn('python3', ['-m', 'http.server', String(puerto), '--bind', '127.0.0.1'], { cwd: raiz, stdio: 'ignore' });
const base = `http://127.0.0.1:${puerto}/monopoly/`;
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 100));
}

let fallos = 0;
async function caso(nombre, fn) {
  try {
    await fn();
    console.log(`ok - ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`not ok - ${nombre}\n  ${String(e.stack || e.message).split('\n').slice(0, 6).join('\n  ')}`);
  }
}

const nav = await chromium.launch();
const ctx = await nav.newContext({ ...devices['iPhone 13'] });
const errores = [];
async function pagina(url) {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await p.goto(url);
  return p;
}
const saldo = async (p) => (await p.locator('#mi-saldo').textContent()).replace(/\D/g, '');
const esperarSaldo = (p, n) =>
  p
    .waitForFunction((n) => document.querySelector('#mi-saldo')?.textContent.replace(/\D/g, '') === n, n, { timeout: 8000 })
    .catch(async () => assert.equal(await saldo(p), n));
const foto = async (p, n) => capturas && p.screenshot({ path: path.join(capturas, `${n}.png`) });
const tipear = async (p, n) => {
  for (const c of String(n)) await p.locator(`.teclado [data-t="${c}"]`).click();
};
const sinEscena = (p) => p.waitForSelector('#escena', { state: 'hidden', timeout: 10000 });

let codigo;
let a;
let b;

try {
  await caso('crear partida', async () => {
    a = await pagina(base + '?local=1');
    await foto(a, '01-inicio');
    await a.fill('[data-form="crear"] input[name="nombre"]', 'Agus');
    await a.click('[data-form="crear"] button[type="submit"]');
    await a.locator('.codigo-grande').waitFor();
    codigo = (await a.locator('.codigo-grande').textContent()).trim();
    assert.match(codigo, /^[A-Z0-9]{5}$/);
    assert.ok(await a.locator('.qr svg').isVisible());
    await foto(a, '02-compartir');
    await a.click('[data-accion="cerrar"]');
    await esperarSaldo(a, '15000');
  });

  await caso('segundo jugador se suma', async () => {
    b = await pagina(`${base}?p=${codigo}&local=1`);
    await b.fill('[data-form="unirse"] input[name="nombre"]', 'Nahu');
    await b.click('[data-form="unirse"] button[type="submit"]');
    await b.locator('#mi-saldo').waitFor();
    await esperarSaldo(b, '15000');
    await a.locator('.cuenta', { hasText: 'Nahu' }).waitFor({ timeout: 5000 });
  });

  await caso('pago con billetes manuales, vuelto y animación del otro lado', async () => {
    await a.locator('.cuenta', { hasText: 'Nahu' }).locator('[data-accion="pagar"]').click();
    await tipear(a, 130);
    await a.click('.entrega [data-den="200"]');
    await a.getByText('te vuelven').waitFor();
    await foto(a, '03-pagar');
    await a.click('[data-accion="confirmar-pago"]');
    await b.locator('#escena.visible').waitFor({ timeout: 5000 });
    await b.waitForTimeout(700);
    await foto(b, '04-animacion-recibe');
    await sinEscena(b);
    await sinEscena(a);
    await esperarSaldo(a, '14870');
    await esperarSaldo(b, '15130');
    await foto(a, '05-juego');
  });

  await caso('salida +2000 y deshacer', async () => {
    await b.click('[data-accion="salida"]');
    await sinEscena(b);
    await esperarSaldo(b, '17130');
    await b.locator('.mov', { hasText: 'Salida' }).locator('[data-accion="deshacer"]').click();
    await b.waitForFunction(() => document.querySelector('#mi-saldo')?.textContent.replace(/\D/g, '') === '15130', null, { timeout: 8000 });
    await sinEscena(b);
  });

  await caso('pozo y cobrar a todos', async () => {
    await a.click('[data-accion="pagar"]');
    await a.locator('.destino', { hasText: 'Pozo' }).click();
    await tipear(a, 500);
    await a.click('[data-accion="confirmar-pago"]');
    await sinEscena(a);
    await b.locator('[data-accion="cobrar-pozo"]:not([disabled])').waitFor({ timeout: 5000 });
    await sinEscena(b);
    await b.click('[data-accion="cobrar-pozo"]');
    await sinEscena(b);
    await esperarSaldo(b, '15630');
    await a.click('[data-accion="cobrar-todos"]');
    await a.click('.atajos [data-n="100"]');
    await a.click('[data-accion="confirmar-monto"]');
    await sinEscena(a);
    await esperarSaldo(a, '14470');
    await b.waitForFunction(() => document.querySelector('#mi-saldo')?.textContent.replace(/\D/g, '') === '15530', null, { timeout: 8000 });
  });

  await caso('no alcanza: avisa con error', async () => {
    await sinEscena(a);
    await a.click('[data-accion="pagar"]');
    await tipear(a, 99990);
    assert.ok(await a.getByText('No te alcanza').isVisible());
    assert.ok(await a.locator('[data-accion="confirmar-pago"]').isDisabled());
    await a.click('[data-accion="cerrar"]');
  });

  await caso('cambiar un billete', async () => {
    await a.click('.mis-billetes [data-den="5000"]');
    await a.click('[data-accion="confirmar-cambio"]');
    await a.locator('.mis-billetes [data-den="1000"]', { hasText: '×' }).waitFor();
    await esperarSaldo(a, '14470');
  });

  await caso('modo mesa muestra a todos', async () => {
    const m = await pagina(`${base}?p=${codigo}&mesa=1&local=1`);
    await m.locator('.mesa-jugador', { hasText: 'Agus' }).waitFor();
    assert.equal(await m.locator('.mesa-jugador').count(), 3);
    await foto(m, '06-mesa');
    await m.close();
  });

  await caso('terminar partida: todos ven el podio y se borra', async () => {
    await sinEscena(a);
    await sinEscena(b);
    a.once('dialog', (d) => d.accept());
    await a.click('[data-accion="menu"]');
    await a.click('[data-accion="terminar"]');
    await a.locator('.final-titulo', { hasText: 'Ganó Nahu' }).waitFor({ timeout: 8000 });
    await b.locator('.final-titulo', { hasText: 'Ganó Nahu' }).waitFor({ timeout: 8000 });
    await b.waitForTimeout(1500);
    await foto(b, '07-final');
    await a.waitForFunction((c) => !localStorage.getItem('monopoly-db:' + c), codigo, { timeout: 10000 });
  });

  await caso('390 px: sin scroll horizontal', async () => {
    const r = await a.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(r[0] <= r[1], `scrollWidth ${r[0]} > ${r[1]}`);
  });

  await caso('sin errores en consola', async () => {
    assert.deepEqual(errores, []);
  });
} finally {
  await nav.close();
  servidor.kill();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo ok');
process.exit(fallos ? 1 : 0);
