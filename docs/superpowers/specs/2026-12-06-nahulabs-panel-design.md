# NahuLabs: panel personal de proyectos (diseño)

## Para qué
NahuLabs deja de ser una web comercial y pasa a ser el laboratorio/portfolio personal de su dueño, hecho "con amor y cariño, para mí". Es un panel donde viven todas sus **webs** y **softwares**: cada proyecto aparece como una tarjeta linda que lleva al proyecto.

## Objetivos
- Ver todos los proyectos desde un mismo panel, separados en **Webs** (vista inicial) y **Softwares** (se cambia desde la barra de navegación), con las mismas tarjetas.
- Estética blanca con degradés, barra y menús con efecto vidrio estilo Apple.
- Agregar un proyecto nuevo es sumar una entrada a un archivo de lista.

## Fuera de alcance
- Panel de administración, login y base de datos.
- Ver los proyectos embebidos dentro del panel. Las tarjetas abren el proyecto en una pestaña nueva.
- Búsqueda, filtros por etiqueta y página "Sobre mí". Se pueden sumar más adelante.

## Anti-objetivos
- Que parezca una web de agencia que vende servicios.
- Que agregar un proyecto obligue a tocar HTML.
- Que el vidrio y los degradés hagan ilegible el texto o lenta la página.

## Restricciones
- Hosting en Vercel como hoy. Sin paso de compilación.
- Se respeta la CSP de `vercel.json` (todo `'self'`). `fetch('proyectos.json')` está permitido.
- Se mantiene Google Analytics (G-2M05JFQLHE).

## Enfoques considerados
1. **HTML/CSS/JS puro + `proyectos.json` (elegido).** Construye sobre lo que existe, no tiene dependencias y carga al instante.
2. Astro o Next.js. Sobra para un panel de tarjetas: suma dependencias y un paso de compilación.
3. Lista escrita dentro del HTML. Cada proyecto exige copiar un bloque de HTML y es fácil romper algo.

## Decisiones del dueño
- Tarjeta: captura de pantalla, nombre, una línea de descripción, 2 o 3 etiquetas y **estado**.
- Estados: 🟢 En vivo · 🟡 En desarrollo · ⚪ Archivado.
- Proyectos en un archivo de lista.
- Paleta **Aurora fría**: lavanda, celeste y un toque de menta sobre blanco.
- Tipografía del sistema (SF en Apple) con Inter como respaldo.

## Diseño
**Estructura (una sola página, `index.html`)**
- Barra fija de vidrio con el logo NahuLabs a la izquierda y las pestañas `Webs | Softwares` (control segmentado estilo Apple). En móvil, las pestañas siguen visibles (son solo dos), así que no hace falta el menú hamburguesa.
- La pestaña activa se refleja en la URL (`#webs`, `#softwares`), así funciona volver atrás y compartir el link. Por defecto se muestra `#webs`.
- Encabezado corto de sección (título + cantidad de proyectos) y una grilla de tarjetas: 3 columnas en escritorio, 2 en tablet y 1 en móvil.
- Si una sección no tiene proyectos, se muestra un estado vacío amable ("Pronto, algo nuevo por acá").
- Pie mínimo: © 2026 NahuLabs.

**`proyectos.json`**
```json
{
  "webs": [
    {
      "nombre": "Aramburu",
      "descripcion": "Gestión integral para restaurantes: mesas, pedidos, cocina, caja y reservas.",
      "url": "https://aramburu-base-de-datos.vercel.app/",
      "estado": "en-vivo",
      "etiquetas": ["Restaurantes", "POS", "Reservas"],
      "captura": "capturas/aramburu.webp"
    }
  ],
  "softwares": []
}
```
- `estado` acepta `en-vivo`, `en-desarrollo` o `archivado`. Si falta `captura`, la tarjeta muestra un degradé de la paleta con la inicial del proyecto.
- Contenido inicial: Aramburu y JobSwipe (https://tinder-jobs-three.vercel.app/candidate/swipe) en Webs. Softwares arranca vacío hasta que el dueño sume los suyos.

**Capturas**
- Script `scripts/capturas.js` (Playwright, ya disponible en el entorno). Lee `proyectos.json`, saca una captura de 1280×800 de cada `url` y la guarda en `capturas/<slug>.webp`. Se corre a mano cuando se agrega un proyecto.

**Estilo**
- Fondo blanco (#fbfbfd). Detrás, 3 manchas difuminadas de lavanda (#c7b8ff), celeste (#a8d8ff) y menta (#b8f0dc) con un movimiento muy lento. Se desactiva con `prefers-reduced-motion`.
- Vidrio: `background: rgba(255,255,255,.6)`, `backdrop-filter: blur(20px) saturate(180%)`, borde de 1px `rgba(0,0,0,.06)` y sombra sutil. Con fallback opaco si el navegador no soporta `backdrop-filter`.
- Tarjetas: blancas y semitranslúcidas, radio de 20px, captura arriba con radio interno. Al pasar el mouse se elevan un poco y la captura hace un zoom leve. Toda la tarjeta es un link (`target="_blank" rel="noopener"`).
- Texto #1d1d1f y secundario #6e6e73, con contraste AA. Fuente: `-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif`.

## Lo que queda a criterio del constructor
- Se eliminan las secciones Nosotros/Contacto, el CTA "Hablemos", el menú hamburguesa, `gracias.html` y las fuentes EB Garamond, porque quedan sin uso. Se conserva Inter.
- El script inline de Google Analytics se mueve a un archivo (`ga.js`), porque la CSP actual bloquea scripts inline.
- `theme-color` pasa a blanco. Se actualizan el título y la meta descripción en tono personal.
- Detalles finos de animaciones y espaciados.
