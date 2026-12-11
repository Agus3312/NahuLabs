// Hábitos de la semana: interfaz. Todo se guarda en localStorage.
import * as H from './logica.js';

const CLAVE = 'habitos:datos';
const SUGERENCIAS = ['Tomar 2 litros de agua', 'Caminar 30 min', 'Leer 20 min', 'Dormir antes de las 12'];
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const $ = (id) => document.getElementById(id);

const escapar = (t) =>
  String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const hoy = () => H.clave(new Date());
let estado = H.estadoVacio();
let lunes = H.inicioSemana(hoy());
let editando = false;
let porBorrar = null;
let temporizadorAviso;

function cargar() {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) estado = H.normalizar(JSON.parse(crudo), hoy());
  } catch {
    estado = H.estadoVacio();
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch {
    avisar('No se pudo guardar en este navegador (¿modo privado?).', true);
  }
}

function avisar(texto, error = false) {
  const a = $('aviso');
  a.textContent = texto;
  a.classList.toggle('error', error);
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => (a.textContent = ''), 4000);
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function render() {
  const h = hoy();
  const lunesHoy = H.inicioSemana(h);
  const dias = H.diasSemana(lunes);
  const anio = H.aFecha(h).getFullYear();

  $('etiquetaSemana').textContent = lunes === lunesHoy ? `Esta semana, ${H.etiquetaSemana(lunes, anio)}` : H.etiquetaSemana(lunes, anio);
  $('irHoy').hidden = lunes === lunesHoy;
  document.querySelector('[data-accion="semana-siguiente"]').disabled = lunes >= lunesHoy;

  $('dias').innerHTML = dias
    .map((d) => `<div class="dia${d.clave === h ? ' hoy' : ''}${d.clave > h ? ' futuro' : ''}">${d.corto}<b>${d.numero}</b></div>`)
    .join('');

  const mes = H.nombreMes(h);
  $('lista').innerHTML = estado.habitos
    .map((hab, i) => {
      const nombre = escapar(hab.nombre);
      const racha = H.rachaActual(hab.marcas, h);
      const mejor = Math.max(H.mejorRacha(hab.marcas, h), racha);
      const pm = H.progresoMes(hab.marcas, h, hab.creado);
      const casillas = dias
        .map((d, j) => {
          const hecho = hab.marcas.includes(d.clave);
          const futuro = d.clave > h;
          const clases = ['casilla', d.clave === h ? 'hoy' : '', d.clave < hab.creado && !hecho ? 'antes' : ''].join(' ').trim();
          const etiqueta = `${nombre}, ${DIAS_LARGOS[j]} ${d.numero}${futuro ? ', todavía no llegó' : hecho ? ': hecho' : ': sin hacer'}`;
          return `<button type="button" class="${clases}" data-accion="tildar" data-id="${hab.id}" data-dia="${d.clave}" aria-pressed="${hecho}" aria-label="${etiqueta}"${futuro ? ' disabled' : ''}></button>`;
        })
        .join('');
      const edicion = editando
        ? `<div class="edicion">
            <button type="button" class="mini" data-accion="subir" data-id="${hab.id}" aria-label="Subir ${nombre}"${i === 0 ? ' disabled' : ''}>↑</button>
            <button type="button" class="mini" data-accion="bajar" data-id="${hab.id}" aria-label="Bajar ${nombre}"${i === estado.habitos.length - 1 ? ' disabled' : ''}>↓</button>
            <button type="button" class="mini borrar${porBorrar === hab.id ? ' confirmar' : ''}" data-accion="borrar" data-id="${hab.id}" aria-label="${porBorrar === hab.id ? `Confirmar borrar ${nombre}` : `Borrar ${nombre}`}">${porBorrar === hab.id ? '¿Seguro?' : 'Borrar'}</button>
          </div>`
        : `<span class="racha${racha ? '' : ' cero'}">${racha ? plural(racha, 'día seguido', 'días seguidos') : 'Sin racha'}</span>`;
      return `<li class="habito">
        <div class="habito-cabeza"><h3 class="habito-nombre">${nombre}</h3>${edicion}</div>
        <div class="casillas">${casillas}</div>
        <p class="datos">
          <span>Mejor racha: <strong>${plural(mejor, 'día', 'días')}</strong></span>
          <span>En ${mes}: <strong>${pm.porcentaje}%</strong> (${pm.hechos} de ${pm.posibles})</span>
          <span class="barra" aria-hidden="true"><span style="width:${pm.porcentaje}%"></span></span>
        </p>
      </li>`;
    })
    .join('');

  const vacio = estado.habitos.length === 0;
  $('vacio').hidden = !vacio;
  if (vacio) {
    $('sugerencias').innerHTML = SUGERENCIAS.map(
      (s) => `<button type="button" class="sugerencia" data-accion="sugerencia" data-nombre="${escapar(s)}">+ ${escapar(s)}</button>`,
    ).join('');
  }
  $('botonEditar').hidden = vacio && !editando;
  $('botonEditar').setAttribute('aria-pressed', String(editando));
  $('botonEditar').textContent = editando ? 'Listo' : 'Ordenar o borrar';

  renderResumen(dias, h);
}

function renderResumen(dias, h) {
  const n = estado.habitos.length;
  if (!n) {
    $('resumen').innerHTML = '';
    return;
  }
  const pasados = dias.filter((d) => d.clave <= h);
  const hechos = pasados.reduce((acc, d) => acc + H.cumplidosDelDia(estado, d.clave), 0);
  const posibles = pasados.length * n;
  const enHoy = dias.some((d) => d.clave === h);
  const deHoy = enHoy ? H.cumplidosDelDia(estado, h) : null;
  const pct = posibles ? Math.round((hechos / posibles) * 100) : 0;
  $('resumen').innerHTML = posibles
    ? `<p>${enHoy ? `Hoy llevás <strong>${deHoy} de ${n}</strong>. ` : ''}En la semana: <strong>${hechos} de ${posibles}</strong> tildes (${pct}%).</p>`
    : '';
}

function agregar(nombre) {
  const limpio = H.limpiarNombre(nombre);
  if (!limpio) {
    avisar('Escribí un nombre para el hábito.', true);
    return false;
  }
  const antes = estado;
  estado = H.agregarHabito(estado, limpio, hoy());
  if (estado === antes) {
    avisar(`“${limpio}” ya está en la lista.`, true);
    return false;
  }
  guardar();
  render();
  avisar(`Agregaste “${limpio}”. Tildá los días que lo cumplas.`);
  return true;
}

function exportarArchivo() {
  if (!estado.habitos.length) return avisar('Todavía no hay hábitos para exportar.', true);
  const blob = new Blob([H.exportar(estado)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `habitos-${hoy()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  avisar('Copia descargada. Guardala donde la encuentres.');
}

async function importarArchivo(archivo) {
  try {
    if (archivo.size > 2_000_000) throw new Error('El archivo es demasiado grande.');
    const datos = H.normalizar(JSON.parse(await archivo.text()), hoy());
    if (!datos.habitos.length) throw new Error('El archivo no tiene hábitos.');
    const antes = estado.habitos.length;
    estado = H.combinar(estado, datos);
    guardar();
    render();
    const nuevos = estado.habitos.length - antes;
    avisar(`Importado: ${plural(datos.habitos.length, 'hábito', 'hábitos')} (${plural(nuevos, 'nuevo', 'nuevos')}, el resto se unió con los que ya tenías).`);
  } catch (e) {
    avisar(e instanceof SyntaxError ? 'Ese archivo no es un JSON válido.' : e.message, true);
  }
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-accion]');
  if (!el || el.disabled) return;
  const { accion, id } = el.dataset;
  if (accion !== 'borrar') porBorrar = null;

  switch (accion) {
    case 'tildar':
      estado = H.alternarDia(estado, id, el.dataset.dia, hoy());
      guardar();
      render();
      document.querySelector(`[data-accion="tildar"][data-id="${id}"][data-dia="${el.dataset.dia}"]`)?.focus();
      break;
    case 'semana-anterior':
      lunes = H.sumarDias(lunes, -7);
      render();
      break;
    case 'semana-siguiente':
      if (lunes < H.inicioSemana(hoy())) lunes = H.sumarDias(lunes, 7);
      render();
      break;
    case 'ir-hoy':
      lunes = H.inicioSemana(hoy());
      render();
      break;
    case 'sugerencia':
      agregar(el.dataset.nombre);
      break;
    case 'editar':
      editando = !editando;
      render();
      break;
    case 'subir':
    case 'bajar':
      estado = H.moverHabito(estado, id, accion === 'subir' ? -1 : 1);
      guardar();
      render();
      document.querySelector(`[data-accion="${accion}"][data-id="${id}"]:not(:disabled)`)?.focus();
      break;
    case 'borrar': {
      if (porBorrar !== id) {
        porBorrar = id;
        render();
        document.querySelector(`[data-accion="borrar"][data-id="${id}"]`)?.focus();
        break;
      }
      const nombre = estado.habitos.find((x) => x.id === id)?.nombre ?? '';
      estado = H.borrarHabito(estado, id);
      porBorrar = null;
      if (!estado.habitos.length) editando = false;
      guardar();
      render();
      avisar(`Borraste “${nombre}”.`);
      break;
    }
    case 'exportar':
      exportarArchivo();
      break;
  }
});

$('form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (agregar($('nombre').value)) $('nombre').value = '';
});

$('archivo').addEventListener('change', (ev) => {
  const f = ev.target.files?.[0];
  if (f) importarArchivo(f);
  ev.target.value = '';
});

// Si la pestaña queda abierta de un día para otro, se actualiza "hoy".
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});
window.addEventListener('storage', (ev) => {
  if (ev.key === CLAVE) {
    cargar();
    render();
  }
});

cargar();
render();
