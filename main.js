// Panel de proyectos: pestañas Webs | Softwares sobre proyectos.json.
import { tarjetaHTML, placeholderHTML, escapar } from './js/render.js';

const SECCIONES = { webs: 'Webs', softwares: 'Softwares', hobbies: 'Hecho porque sí' };
const POR_DEFECTO = 'webs';

const panel = document.getElementById('panel');
const titulo = document.getElementById('titulo-seccion');
const contador = document.getElementById('contador');
const nav = document.querySelector('.segmentado');
const tabs = [...document.querySelectorAll('[data-tab]')];

let datos = null; // null = cargando, false = error

function seccionActual() {
  const h = location.hash.slice(1);
  return Object.prototype.hasOwnProperty.call(SECCIONES, h) ? h : POR_DEFECTO;
}

function textoContador(n) {
  return `${n} ${n === 1 ? 'proyecto' : 'proyectos'}`;
}

function mensaje(clase, tituloMsg, detalle) {
  return (
    `<div class="mensaje ${clase}">` +
    `<span class="mensaje-icono" aria-hidden="true"></span>` +
    `<p class="mensaje-titulo">${escapar(tituloMsg)}</p>` +
    (detalle ? `<p class="mensaje-detalle">${escapar(detalle)}</p>` : '') +
    `</div>`
  );
}

function render() {
  const sec = seccionActual();
  titulo.textContent = SECCIONES[sec];
  nav.dataset.activo = sec;
  for (const t of tabs) {
    const activo = t.dataset.tab === sec;
    t.setAttribute('aria-selected', String(activo));
    t.tabIndex = activo ? 0 : -1;
    if (activo) panel.setAttribute('aria-labelledby', t.id);
  }

  if (datos === null) return;
  panel.removeAttribute('aria-busy');

  if (datos === false) {
    contador.textContent = '';
    panel.innerHTML = mensaje('mensaje-error', 'No pude cargar los proyectos', 'Probá recargar la página en un rato.');
    return;
  }

  const lista = Array.isArray(datos[sec]) ? datos[sec] : [];
  contador.textContent = textoContador(lista.length);
  panel.innerHTML = lista.length
    ? lista.map(tarjetaHTML).join('')
    : mensaje('mensaje-vacio', 'Pronto, algo nuevo por acá', 'Estoy cocinando el próximo proyecto.');
}

// Si una captura no carga, se cambia por el placeholder con la inicial.
// El evento 'error' no burbujea, por eso se escucha en fase de captura.
panel.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest('.tarjeta-captura')) return;
    const nombre = img.closest('.tarjeta')?.querySelector('h2')?.textContent ?? '';
    img.outerHTML = placeholderHTML(nombre);
  },
  true
);

nav.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]');
  if (t && t.dataset.tab !== seccionActual()) location.hash = t.dataset.tab;
});

// Flechas, Inicio y Fin para moverse entre pestañas (patrón ARIA de tabs).
nav.addEventListener('keydown', (e) => {
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  let j = null;
  if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
  else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') j = 0;
  else if (e.key === 'End') j = tabs.length - 1;
  if (j === null) return;
  e.preventDefault();
  tabs[j].focus();
  location.hash = tabs[j].dataset.tab;
});

window.addEventListener('hashchange', render);

render();

fetch('proyectos.json')
  .then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  })
  .then((json) => {
    datos = json && typeof json === 'object' ? json : false;
  })
  .catch(() => {
    datos = false;
  })
  .finally(render);
