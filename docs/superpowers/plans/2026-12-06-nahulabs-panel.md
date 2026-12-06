# NahuLabs Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la web comercial por un panel personal blanco/Aurora con pestañas Webs | Softwares y tarjetas generadas desde `proyectos.json`.

**Architecture:** Sitio estático sin build. `proyectos.json` es la fuente de datos; `js/render.js` (módulo ES, funciones puras) convierte proyectos en HTML; `main.js` hace fetch, maneja pestañas por hash y pinta. Capturas generadas offline con Playwright.

**Tech Stack:** HTML, CSS, JS (ES modules), Node `node:test` para unit tests, Playwright (preinstalado) para smoke test y capturas.

**Spec:** `docs/superpowers/specs/2026-12-06-nahulabs-panel-design.md`

## Global Constraints
- Sin dependencias npm ni paso de build. Playwright se usa vía `require('playwright')` global.
- CSP de `vercel.json` sin cambios: nada de scripts/estilos inline nuevos salvo `style-src 'unsafe-inline'` ya permitido; sin recursos externos salvo GA.
- Estados válidos: `en-vivo` (🟢 "En vivo"), `en-desarrollo` (🟡 "En desarrollo"), `archivado` (⚪ "Archivado").
- Colores: fondo `#fbfbfd`, texto `#1d1d1f`, secundario `#6e6e73`, manchas `#c7b8ff`, `#a8d8ff`, `#b8f0dc`.
- Vidrio: `rgba(255,255,255,.6)` + `backdrop-filter: blur(20px) saturate(180%)` + borde `rgba(0,0,0,.06)`.
- Fuente: `-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif`.
- Textos de UI en español rioplatense.

## Review Focus
- Texto de proyecto con `<`, `&` o comillas → se muestra literal, nunca se interpreta como HTML (test en Task 1).
- `url` que no es http(s) (p. ej. `javascript:`) → tarjeta sin link, no ejecutable (test en Task 1).
- `estado` desconocido o ausente → se trata como `en-desarrollo` (test en Task 1).
- Hash desconocido (`#foo`) o vacío → muestra Webs (test en Task 2).
- `proyectos.json` no carga o es inválido → mensaje visible "No pude cargar los proyectos", no página en blanco (test en Task 2).

---

### Task 1: Datos y render

**Files:**
- Create: `proyectos.json`, `js/render.js`, `tests/render.test.mjs`

**Interfaces:**
- Produces (`js/render.js`, export nombrado):
  - `normalizar(p: object) -> {nombre, descripcion, url|null, estado, etiquetas: string[] (máx 3), captura|null, slug}`
  - `tarjetaHTML(p: object) -> string` (acepta crudo; normaliza internamente)
  - `estadoInfo(estado: string) -> {clase, texto}`
  - `slugify(nombre: string) -> string`

- [ ] **Step 1: Tests** en `tests/render.test.mjs` (`node:test` + `assert`):
  - `tarjetaHTML({nombre:'<b>x</b>', ...})` contiene `&lt;b&gt;` y no `<b>`.
  - `normalizar({url:'javascript:alert(1)'}).url === null`; `tarjetaHTML` de ese proyecto no contiene `href`.
  - `normalizar({estado:'raro'}).estado === 'en-desarrollo'`; `estadoInfo('en-vivo').texto === 'En vivo'`.
  - `normalizar({etiquetas:['a','b','c','d']}).etiquetas.length === 3`.
  - Sin `captura`: HTML contiene clase `tarjeta-placeholder` y la inicial en mayúscula.
  - Con url válida: HTML contiene `target="_blank" rel="noopener"`.
  - `slugify('JobSwipe App') === 'jobswipe-app'`.
- [ ] **Step 2:** `node --test tests/` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `js/render.js`. Tarjeta = `<a class="tarjeta">` (o `<div>` si url null) con `.tarjeta-captura` (img `loading="lazy"` + `alt`, con `onerror` NO — usar clase fallback desde main.js), `.tarjeta-estado`, `h3`, `p`, `ul.tarjeta-etiquetas`.
- [ ] **Step 4:** Crear `proyectos.json` con Aramburu (`en-vivo`, url https://aramburu-base-de-datos.vercel.app/, etiquetas Restaurantes/POS/Reservas) y JobSwipe (`en-vivo`, url https://tinder-jobs-three.vercel.app/candidate/swipe, descripción "Búsqueda de empleo con mecánica de swipe y matches inteligentes.", etiquetas Empleo/App/Matching), `captura: capturas/<slug>.webp`; `softwares: []`.
- [ ] **Step 5:** `node --test tests/` → PASS. Commit `feat: datos y render de tarjetas`.

### Task 2: Página, estilos y pestañas

**Files:**
- Rewrite: `index.html`, `styles.css`, `main.js`
- Create: `ga.js`, `tests/smoke.mjs`
- Delete: `gracias.html`, `fonts/eb-garamond-*.ttf`; edit `fonts/fonts.css` para dejar solo Inter.

**Interfaces:**
- Consumes: `tarjetaHTML` de `js/render.js`.
- `main.js` es `type="module"`; expone nada. Pestañas: botones `[data-tab="webs"|"softwares"]` con `role="tab"`, `aria-selected`; panel `#panel` con `role="tabpanel"`.

- [ ] **Step 1: Smoke test** `tests/smoke.mjs` (Playwright, levanta `python3 -m http.server` en puerto libre):
  - `/` → 2 `.tarjeta` visibles; título de sección "Webs"; contador "2 proyectos".
  - click en Softwares → hash `#softwares`, estado vacío con texto "Pronto, algo nuevo por acá".
  - `/#foo` → muestra Webs.
  - con `proyectos.json` interceptado devolviendo 500 → texto "No pude cargar los proyectos".
  - `getComputedStyle(header).backdropFilter` contiene `blur`.
  - viewport 390×844: sin scroll horizontal, pestañas visibles.
- [ ] **Step 2:** `node tests/smoke.mjs` → FAIL.
- [ ] **Step 3:** `index.html`: head con meta descripción personal, `theme-color #fbfbfd`, `<script async src=gtag>` + `<script src="ga.js">`; `.fondo-aurora` con 3 `.mancha`; header de vidrio (logo "NahuLabs" + control segmentado); `<main>` con `h1#titulo-seccion`, `#contador`, `#panel`; footer "© 2026 NahuLabs".
- [ ] **Step 4:** `styles.css` desde cero con los valores de Global Constraints. Grilla `repeat(auto-fill,minmax(300px,1fr))` → 3/2/1 columnas. Descripción con `-webkit-line-clamp: 2`. Hover: `translateY(-4px)` + zoom 1.03 en captura. Manchas animadas lentas (≥20s), apagadas con `prefers-reduced-motion`. `@supports not (backdrop-filter: blur(1px))` → fondo `rgba(255,255,255,.95)`.
- [ ] **Step 5:** `main.js`: fetch `proyectos.json`, render según hash (default `webs`), `hashchange`, contador "N proyecto(s)", estado vacío, estado de error; imágenes que fallan → reemplazar por placeholder (listener `error` en captura). `ga.js`: init gtag movido del HTML.
- [ ] **Step 6:** `node tests/smoke.mjs` y `node --test tests/` → PASS. Captura visual 1440×900 y 390×844 para revisión. Commit `feat: panel blanco con vidrio y pestañas`.

### Task 3: Capturas automáticas

**Files:**
- Create: `scripts/capturas.js`, `capturas/*.webp`

- [ ] **Step 1:** `scripts/capturas.js`: lee `proyectos.json`, por cada proyecto con url http(s) abre Chromium 1280×800, espera `networkidle` (timeout 20s), guarda `capturas/<slug>.png` y convierte a webp si hay herramienta (`cwebp`/`sharp` no disponibles → guardar `.png` y actualizar `captura` en JSON a `.png`). Proyecto que falla: loguea y sigue.
- [ ] **Step 2:** `node scripts/capturas.js` → archivos en `capturas/`; si la red bloquea, queda placeholder (aceptable, se informa).
- [ ] **Step 3:** `node tests/smoke.mjs` → PASS. Commit `feat: capturas de proyectos` y push.
