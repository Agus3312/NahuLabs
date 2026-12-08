// Render puro de tarjetas de proyecto. Sin DOM, sin handlers inline (CSP).

const ESTADOS = {
  'en-vivo': { clase: 'estado-en-vivo', texto: 'En vivo', icono: '🟢' },
  'en-desarrollo': { clase: 'estado-en-desarrollo', texto: 'En desarrollo', icono: '🟡' },
  'archivado': { clase: 'estado-archivado', texto: 'Archivado', icono: '⚪' },
};

export function escapar(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(nombre) {
  return String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function estadoInfo(estado) {
  const e = ESTADOS[estado] ? estado : 'en-desarrollo';
  return { ...ESTADOS[e] };
}

function urlSegura(u) {
  if (typeof u !== 'string') return null;
  const t = u.trim();
  if (/^\/(?![\/\\])[^\s]*$/.test(t)) return t; // ruta interna del sitio, p. ej. /monopoly/
  try {
    const x = new URL(u.trim());
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : null;
  } catch {
    return null;
  }
}

export function normalizar(p) {
  p = p && typeof p === 'object' ? p : {};
  const nombre = String(p.nombre ?? '').trim();
  const captura = typeof p.captura === 'string' && p.captura.trim() ? p.captura.trim() : null;
  return {
    nombre,
    descripcion: String(p.descripcion ?? '').trim(),
    url: urlSegura(p.url),
    estado: ESTADOS[p.estado] ? p.estado : 'en-desarrollo',
    etiquetas: (Array.isArray(p.etiquetas) ? p.etiquetas : [])
      .map((t) => String(t ?? '').trim())
      .filter(Boolean)
      .slice(0, 3),
    captura,
    slug: slugify(p.slug || nombre),
  };
}

// Marcado del placeholder; main.js lo reutiliza si la imagen falla.
export function placeholderHTML(nombre) {
  const inicial = String(nombre ?? '').trim().charAt(0).toUpperCase() || '?';
  return `<div class="tarjeta-placeholder" aria-hidden="true">${escapar(inicial)}</div>`;
}

export function tarjetaHTML(p) {
  const n = normalizar(p);
  const est = estadoInfo(n.estado);
  const captura = n.captura
    ? `<img src="${escapar(n.captura)}" alt="" loading="lazy">`
    : placeholderHTML(n.nombre);
  const etiquetas = n.etiquetas.map((t) => `<li>${escapar(t)}</li>`).join('');
  const cuerpo =
    `<div class="tarjeta-captura">${captura}</div>` +
    `<span class="tarjeta-estado ${est.clase}"><span aria-hidden="true">${est.icono}</span> ${est.texto}</span>` +
    `<h2>${escapar(n.nombre)}</h2>` +
    `<p>${escapar(n.descripcion)}</p>` +
    `<ul class="tarjeta-etiquetas">${etiquetas}</ul>`;
  if (n.url && n.url.startsWith('/')) return `<a class="tarjeta" href="${escapar(n.url)}">${cuerpo}</a>`;
  return n.url
    ? `<a class="tarjeta" href="${escapar(n.url)}" target="_blank" rel="noopener">${cuerpo}</a>`
    : `<div class="tarjeta">${cuerpo}</div>`;
}
