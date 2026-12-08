// Smoke test de la página con Playwright. Correr: node tests/smoke.mjs
import { createRequire } from 'module';
import { spawn } from 'child_process';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function puertoLibre() {
  return new Promise((ok, mal) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
    s.on('error', mal);
  });
}

async function esperarServidor(url) {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('El servidor no levantó');
}

const puerto = await puertoLibre();
const servidor = spawn('python3', ['-m', 'http.server', String(puerto), '--bind', '127.0.0.1'], {
  cwd: raiz,
  stdio: 'ignore',
});
const base = `http://127.0.0.1:${puerto}`;
let fallos = 0;
let navegador;

async function caso(nombre, fn) {
  try {
    await fn();
    console.log(`ok - ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`not ok - ${nombre}\n  ${String(e.message).split('\n').join('\n  ')}`);
  }
}

try {
  await esperarServidor(base + '/');
  navegador = await chromium.launch();

  async function pagina(opts = {}) {
    const ctx = await navegador.newContext(opts);
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    p.errores = errores;
    return p;
  }

  await caso('/ muestra Webs con 2 tarjetas y contador', async () => {
    const p = await pagina();
    await p.goto(base + '/');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    assert.equal(await p.locator('.tarjeta:visible').count(), 2);
    assert.equal((await p.locator('#titulo-seccion').textContent()).trim(), 'Webs');
    assert.equal((await p.locator('#contador').textContent()).trim(), '2 proyectos');
    assert.equal(await p.locator('[data-tab="webs"]').getAttribute('aria-selected'), 'true');
    assert.equal(await p.locator('#panel').getAttribute('role'), 'tabpanel');
    assert.deepEqual(p.errores, []);
    await p.context().close();
  });

  await caso('las capturas que fallan pasan a placeholder', async () => {
    const p = await pagina();
    await p.route('**/capturas/**', (r) => r.fulfill({ status: 404, body: '' }));
    await p.goto(base + '/');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    await p.waitForFunction(() => document.querySelectorAll('.tarjeta-captura img').length === 0, null, { timeout: 5000 });
    assert.equal(await p.locator('.tarjeta-captura .tarjeta-placeholder').count(), 2);
    await p.context().close();
  });

  await caso('click en Softwares → #softwares y estado vacío', async () => {
    const p = await pagina();
    await p.goto(base + '/');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    await p.click('[data-tab="softwares"]');
    await p.waitForFunction(() => location.hash === '#softwares');
    await p.getByText('Pronto, algo nuevo por acá').waitFor({ timeout: 5000 });
    assert.equal((await p.locator('#titulo-seccion').textContent()).trim(), 'Softwares');
    assert.equal((await p.locator('#contador').textContent()).trim(), '0 proyectos');
    assert.equal(await p.locator('[data-tab="softwares"]').getAttribute('aria-selected'), 'true');
    assert.equal(await p.locator('[data-tab="webs"]').getAttribute('aria-selected'), 'false');
    await p.goBack();
    await p.waitForFunction(() => document.querySelectorAll('.tarjeta').length === 2);
    await p.context().close();
  });

  await caso('#hobbies muestra el contador de Monopoly con link interno', async () => {
    const p = await pagina();
    await p.goto(base + '/#hobbies');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    assert.equal((await p.locator('#titulo-seccion').textContent()).trim(), 'Hecho porque sí');
    const t = p.locator('.tarjeta', { hasText: 'Monopoly' });
    assert.equal(await t.getAttribute('href'), '/monopoly/');
    assert.equal(await t.getAttribute('target'), null);
    assert.equal(await p.locator('[data-tab="hobbies"]').getAttribute('aria-selected'), 'true');
    await p.context().close();
  });

  await caso('/#foo muestra Webs', async () => {
    const p = await pagina();
    await p.goto(base + '/#foo');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    assert.equal((await p.locator('#titulo-seccion').textContent()).trim(), 'Webs');
    await p.context().close();
  });

  await caso('proyectos.json con 500 → mensaje de error', async () => {
    const p = await pagina();
    await p.route('**/proyectos.json', (r) => r.fulfill({ status: 500, body: 'x' }));
    await p.goto(base + '/');
    await p.getByText('No pude cargar los proyectos').waitFor({ timeout: 5000 });
    await p.context().close();
  });

  await caso('header de vidrio (backdrop-filter con blur)', async () => {
    const p = await pagina();
    await p.goto(base + '/');
    const bf = await p.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('header'));
      return cs.backdropFilter || cs.webkitBackdropFilter || '';
    });
    assert.match(bf, /blur/);
    await p.context().close();
  });

  await caso('390×844: sin scroll horizontal y pestañas visibles', async () => {
    const p = await pagina({ viewport: { width: 390, height: 844 } });
    await p.goto(base + '/');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    const anchos = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(anchos[0] <= anchos[1], `scrollWidth ${anchos[0]} > ${anchos[1]}`);
    assert.ok(await p.locator('[data-tab="webs"]').isVisible());
    assert.ok(await p.locator('[data-tab="softwares"]').isVisible());
    assert.ok(await p.locator('[data-tab="hobbies"]').isVisible());
    await p.context().close();
  });

  await caso('sin scripts inline ni atributos on*', async () => {
    const p = await pagina();
    await p.goto(base + '/');
    await p.locator('.tarjeta').first().waitFor({ timeout: 5000 });
    const malos = await p.evaluate(() => {
      const inline = [...document.scripts].filter((s) => !s.src).length;
      const on = [...document.querySelectorAll('*')].filter((el) =>
        [...el.attributes].some((a) => a.name.startsWith('on'))
      ).length;
      return { inline, on };
    });
    assert.deepEqual(malos, { inline: 0, on: 0 });
    await p.context().close();
  });

  await caso('Google Tag Manager: arranque en dataLayer y script del contenedor', async () => {
    const p = await pagina();
    await p.goto(base + '/');
    const r = await p.evaluate(() => ({
      arranque: (window.dataLayer || []).some((e) => e && e.event === 'gtm.js' && typeof e['gtm.start'] === 'number'),
      script: [...document.scripts].some((s) => s.src === 'https://www.googletagmanager.com/gtm.js?id=GTM-N9S4DP58'),
    }));
    assert.deepEqual(r, { arranque: true, script: true });
    await p.context().close();
  });
} finally {
  if (navegador) await navegador.close();
  servidor.kill();
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo ok');
process.exit(fallos ? 1 : 0);
