// QA de micro-herramientas de "Hecho porque sí".
// Uso: node scripts/qa-herramientas.mjs slug1 slug2 ...   (sin args: todas las de proyectos.json + carpetas pasadas)
// Sirve el sitio con los headers de vercel.json (CSP incluida) y revisa cada página:
// archivos, chequeos estáticos, tests de lógica, errores de consola/CSP, overflow a 360px y captura 1280x800.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vercel = JSON.parse(await readFile(path.join(raiz, 'vercel.json'), 'utf8'));
const HEADERS = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };

const servidor = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(raiz, path.normalize(p));
  if (!f.startsWith(raiz)) return res.writeHead(403).end();
  try {
    const s = await stat(f);
    if (s.isDirectory()) return res.writeHead(301, { Location: p + '/' }).end();
    res.writeHead(200, { ...HEADERS, 'Content-Type': TIPOS[path.extname(f)] ?? 'application/octet-stream' });
    res.end(await readFile(f));
  } catch {
    res.writeHead(404).end('no');
  }
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${servidor.address().port}`;

let slugs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const sinCaptura = process.argv.includes('--sin-captura');
if (!slugs.length) {
  const d = JSON.parse(await readFile(path.join(raiz, 'proyectos.json'), 'utf8'));
  slugs = d.hobbies.map((h) => h.url).filter((u) => u?.startsWith('/')).map((u) => u.replace(/\//g, ''));
}

async function archivos(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name === 'vendor') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await archivos(f)));
    else out.push(f);
  }
  return out;
}

const browser = await chromium.launch();
const resultados = [];
for (const slug of slugs) {
  const problemas = [];
  const avisos = [];
  const dir = path.join(raiz, slug);
  // 1. Archivos
  for (const f of ['index.html', 'app.js', 'logica.js']) {
    try { await stat(path.join(dir, f)); } catch { problemas.push(`falta ${f}`); }
  }
  // 2. Estáticos
  try {
    for (const f of await archivos(dir)) {
      const ext = path.extname(f);
      if (!['.html', '.js', '.css', '.mjs'].includes(ext)) continue;
      const t = await readFile(f, 'utf8');
      const rel = path.relative(raiz, f);
      if (ext === '.html') {
        if (/<script(?![^>]*\bsrc=)[^>]*>\s*\S/i.test(t)) problemas.push(`${rel}: <script> inline`);
        if (/\son[a-z]+\s*=\s*["']/i.test(t)) problemas.push(`${rel}: handler inline on*=`);
        if (/(src|href)=["']https?:\/\//i.test(t.replace(/href=["']https?:\/\/[^"']*["'][^>]*>[^<]*<\/a>/gi, ''))) avisos.push(`${rel}: recurso externo`);
        if (!/<title>/.test(t)) problemas.push(`${rel}: sin <title>`);
        if (!/href=["']\/["']/.test(t)) avisos.push(`${rel}: sin link a /`);
      }
      if (ext === '.css' && /@import\s+url\(["']?https?:/i.test(t)) problemas.push(`${rel}: @import externo`);
      if ((ext === '.js' || ext === '.mjs') && /fetch\(\s*["'`]https?:/i.test(t)) problemas.push(`${rel}: fetch externo`);
      if ((ext === '.js' || ext === '.mjs') && /\beval\(|new Function\(/.test(t)) problemas.push(`${rel}: eval`);
    }
  } catch (e) {
    problemas.push(`no se pudo leer la carpeta: ${e.message}`);
  }
  // 3. Tests
  let tests = '—';
  try {
    const out = execFileSync('node', ['--test', `tests/${slug}.test.mjs`], { cwd: raiz, encoding: 'utf8', stdio: 'pipe' });
    const pass = out.match(/# pass (\d+)/)?.[1];
    tests = `${pass} ok`;
    if (Number(pass) < 5) avisos.push(`solo ${pass} tests`);
  } catch (e) {
    const s = String(e.stdout ?? '') + String(e.stderr ?? '');
    tests = 'FALLA';
    problemas.push(`tests: ${(s.match(/not ok .*/g) ?? [s.split('\n').find((l) => /Error/.test(l)) ?? 'error']).slice(0, 3).join(' | ')}`);
  }
  // 4. Navegador con CSP real
  for (const [ancho, alto] of [[360, 740], [1280, 800]]) {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: alto } });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errores.push(`console: ${m.text()}`));
    page.on('requestfailed', (r) => errores.push(`requestfailed: ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && errores.push(`HTTP ${r.status()}: ${r.url()}`));
    try {
      await page.goto(`${base}/${slug}/`, { waitUntil: 'networkidle', timeout: 15000 });
      await page.waitForTimeout(600);
      const info = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        texto: document.body.innerText.trim().length,
        h1: !!document.querySelector('h1, .titulo'),
        volver: !!document.querySelector('a[href="/"]'),
      }));
      if (info.texto < 40) problemas.push(`${ancho}px: página casi vacía`);
      if (ancho === 360 && info.sw > 362) problemas.push(`overflow horizontal a 360px (scrollWidth ${info.sw})`);
      if (!info.volver) avisos.push('sin link de vuelta a /');
      if (ancho === 360) await page.screenshot({ path: `/tmp/claude-0/s/755529342775/scratchpad/qa-${slug}.png`, fullPage: false });
      if (ancho === 1280 && !sinCaptura) await page.screenshot({ path: path.join(raiz, 'capturas', `${slug}.jpg`), type: 'jpeg', quality: 80 });
    } catch (e) {
      problemas.push(`${ancho}px: no cargó (${e.message.split('\n')[0]})`);
    }
    for (const e of [...new Set(errores)].slice(0, 4)) problemas.push(`${ancho}px ${e}`);
    await ctx.close();
  }
  resultados.push({ slug, tests, problemas: [...new Set(problemas)], avisos });
}
await browser.close();
servidor.close();

let mal = 0;
for (const r of resultados) {
  const ok = !r.problemas.length;
  if (!ok) mal++;
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${r.slug.padEnd(20)} tests: ${r.tests}`);
  for (const p of r.problemas) console.log(`      ✗ ${p}`);
  for (const a of r.avisos) console.log(`      · ${a}`);
}
console.log(`\n${resultados.length - mal}/${resultados.length} sin problemas`);
process.exit(mal ? 1 : 0);
