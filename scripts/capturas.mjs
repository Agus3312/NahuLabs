// Genera capturas de los proyectos de proyectos.json y actualiza `captura`.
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
const renombres = [];
try {
  for (const grupo of Object.keys(data)) {
    for (const p of data[grupo]) {
      if (!/^https?:\/\//i.test(String(p.url || ''))) continue;
      const rel = `capturas/${slugify(p.nombre)}.png`;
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
        await page.screenshot({ path: path.join(raiz, rel) });
        if (p.captura !== rel) { renombres.push([p.captura, rel]); p.captura = rel; cambios++; }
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
  // Edición textual para conservar el formato del archivo (solo cambia `captura`).
  let txt = await readFile(jsonPath, 'utf8');
  for (const [viejo, nuevo] of renombres) txt = txt.split(`"captura": "${viejo}"`).join(`"captura": "${nuevo}"`);
  await writeFile(jsonPath, txt);
}
