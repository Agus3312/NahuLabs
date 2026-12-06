// Genera capturas (JPEG) de los proyectos de proyectos.json y actualiza `captura`.
// Uso: edita proyectos.json y ejecuta `node scripts/capturas.mjs`.
// Requiere Playwright: `npm i -g playwright && npx playwright install chromium`.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { slugify } from '../js/render.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jsonPath = path.join(raiz, 'proyectos.json');
const data = JSON.parse(await readFile(jsonPath, 'utf8'));
await mkdir(path.join(raiz, 'capturas'), { recursive: true });

const browser = await chromium.launch();
let cambios = 0;
try {
  for (const grupo of Object.keys(data)) {
    if (!Array.isArray(data[grupo])) continue;
    for (const p of data[grupo]) {
      if (!/^https?:\/\//i.test(String(p.url || ''))) continue;
      const rel = `capturas/${slugify(p.slug || p.nombre)}.jpg`;
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      try {
        let resp = null;
        try {
          resp = await page.goto(p.url, { waitUntil: 'networkidle', timeout: 20000 });
        } catch (e) {
          if (!/Timeout/i.test(e.message)) throw e;
          resp = await page.goto(p.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        }
        if (!resp || !resp.ok()) throw new Error(`HTTP ${resp ? resp.status() : 'sin respuesta'}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(raiz, rel), type: 'jpeg', quality: 80 });
        if (p.captura !== rel) { p.captura = rel; cambios++; }
        console.log(`OK    ${p.nombre} -> ${rel}`);
      } catch (e) {
        console.log(`FALLO ${p.nombre}: ${e.message.split('\n')[0]}`);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
if (cambios) {
  // El archivo es JSON con sangría de 2 espacios: se reescribe entero (añade `captura` si faltaba).
  // Los arrays de cadenas se mantienen en una sola línea, como en el original.
  const txt = JSON.stringify(data, null, 2).replace(/\[\s*("(?:[^"\\]|\\.)*"(?:,\s*"(?:[^"\\]|\\.)*")*)\s*\]/g, (_, items) => `[${items.replace(/,\s*/g, ', ')}]`);
  await writeFile(jsonPath, txt + '\n');
}
