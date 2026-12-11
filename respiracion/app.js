// Respiración guiada: interfaz. Preferencias en localStorage (respiracion:prefs).
import * as R from './logica.js';

const CLAVE = 'respiracion:prefs';
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TRAZOS = {
  // Caja: arranca abajo a la izquierda y sube; cada lado es una fase.
  caja: 'M40 260 L40 40 L260 40 L260 260 Z',
  // Círculo: arranca arriba y gira en sentido horario.
  circulo: 'M150 14 A136 136 0 0 1 150 286 A136 136 0 0 1 150 14',
};
const R_MIN = 46;
const R_MAX = 98;
const R_QUIETO = 78;

const puedeVibrar = typeof navigator.vibrate === 'function';
const movimiento = matchMedia('(prefers-reduced-motion: reduce)');

let prefs = cargar();
let patron = R.PATRONES[prefs.patron];
let ciclos = R.ciclosParaMinutos(patron, prefs.minutos);
// estado: 'listo' | 'corriendo' | 'pausa' | 'fin'
let estado = 'listo';
let acumulado = 0; // segundos ya respirados antes de la última reanudación
let inicio = 0; // performance.now() de la última reanudación
let raf = 0;
let ultimaFase = -1;
let ultimaCuenta = -1;
let wakeLock = null;
let trazo = null;
let largoTrazo = 0;

function cargar() {
  try {
    return R.validarPreferencias(JSON.parse(localStorage.getItem(CLAVE)));
  } catch {
    return R.validarPreferencias(null);
  }
}
function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(prefs));
  } catch {}
}

const quieto = () => movimiento.matches;

/* ---------- Render estático ---------- */

function renderPatrones() {
  const bloqueado = estado === 'corriendo';
  $('patrones').innerHTML = Object.values(R.PATRONES)
    .map(
      (p) =>
        `<button type="button" role="radio" class="patron" data-patron="${esc(p.id)}" aria-checked="${p.id === patron.id}"${bloqueado ? ' disabled' : ''}><b>${esc(p.nombre)}</b><small>${esc(p.ritmo)}</small></button>`,
    )
    .join('');
}

function renderDuraciones() {
  const bloqueado = estado === 'corriendo';
  $('duraciones').innerHTML = R.DURACIONES.map(
    (m) =>
      `<button type="button" role="radio" class="duracion" data-minutos="${m}" aria-checked="${m === prefs.minutos}"${bloqueado ? ' disabled' : ''}>${m} min</button>`,
  ).join('');
}

function renderFigura() {
  const total = R.duracionCiclo(patron);
  const d = patron.id === 'caja' ? TRAZOS.caja : TRAZOS.circulo;
  let desde = 0;
  $('tramos').innerHTML = patron.fases
    .map((f, i) => {
      const largo = (f.seg / total) * 100;
      // Un pequeño hueco entre tramos para que se lean como pasos.
      const hueco = patron.fases.length > 1 ? 1.2 : 0;
      const html = `<path class="tramo" data-i="${i}" data-tipo="${f.tipo}" d="${d}" pathLength="100" stroke-dasharray="${Math.max(0, largo - hueco)} 100" stroke-dashoffset="${-(desde + hueco / 2)}"></path>`;
      desde += largo;
      return html;
    })
    .join('');
  trazo = $('tramos').querySelector('path');
  largoTrazo = trazo.getTotalLength();
}

function renderPasos(indice = -1) {
  $('pasos').innerHTML = patron.fases
    .map((f, i) => `<li${i === indice ? ' aria-current="step"' : ''}><b>${R.TEXTOS[f.tipo].verbo}</b> ${f.seg} s</li>`)
    .join('');
  $('nota').textContent = patron.nota;
}

function textoResumen() {
  const dur = R.formatearTiempo(R.duracionSesion(patron, ciclos));
  return `${ciclos} ${ciclos === 1 ? 'ciclo' : 'ciclos'} en ${dur} min`;
}

function renderMandos() {
  const principal = $('principal');
  principal.textContent = { listo: 'Empezar', corriendo: 'Pausar', pausa: 'Seguir', fin: 'Otra vez' }[estado];
  $('terminar').hidden = !(estado === 'corriendo' || estado === 'pausa');
  renderPatrones();
  renderDuraciones();
}

/* ---------- Cuadro a cuadro ---------- */

function moverPunto(fraccion) {
  if (!trazo) return;
  const p = trazo.getPointAtLength(largoTrazo * (fraccion % 1));
  $('punto').setAttribute('cx', p.x.toFixed(2));
  $('punto').setAttribute('cy', p.y.toFixed(2));
}

function radioDisco(lleno) {
  return quieto() ? R_QUIETO : R_MIN + (R_MAX - R_MIN) * lleno;
}

function pintar(t) {
  const e = R.estadoEn(patron, t, ciclos);
  if (e.terminado) return terminar(true);

  const tipo = e.fase.tipo;
  if (e.indiceFase !== ultimaFase || ultimaFase === -1) {
    ultimaFase = e.indiceFase;
    document.body.dataset.fase = tipo;
    const txt = R.TEXTOS[tipo];
    $('fase').textContent = txt.verbo;
    $('detalle').textContent = txt.detalle;
    $('tramos').querySelectorAll('.tramo').forEach((el) => el.classList.toggle('activo', Number(el.dataset.i) === e.indiceFase));
    renderPasos(e.indiceFase);
    $('anuncio').textContent = `${txt.verbo}, ${e.fase.seg} segundos`;
    if (prefs.vibrar && puedeVibrar) navigator.vibrate(R.vibracionPara(tipo));
  }

  const cuenta = R.cuentaRegresiva(e.restanteFase);
  if (cuenta !== ultimaCuenta) {
    ultimaCuenta = cuenta;
    $('cuenta').textContent = cuenta;
    $('estado').textContent = `Ciclo ${e.ciclo} de ${ciclos}, quedan ${R.formatearTiempo(e.restanteTotal)}`;
  }

  $('disco').setAttribute('r', radioDisco(R.llenado(tipo, e.progresoFase)).toFixed(2));
  if (!quieto()) {
    const largo = R.duracionCiclo(patron);
    moverPunto(((t % largo) + largo) % largo / largo);
  }
}

function bucle() {
  pintar(acumulado + (performance.now() - inicio) / 1000);
  if (estado === 'corriendo') raf = requestAnimationFrame(bucle);
}

/* ---------- Acciones ---------- */

async function pedirPantalla() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch {}
}
function soltarPantalla() {
  try {
    wakeLock?.release();
  } catch {}
  wakeLock = null;
}

function empezar() {
  if (estado === 'listo' || estado === 'fin') {
    acumulado = 0;
    ultimaFase = -1;
    ultimaCuenta = -1;
  }
  estado = 'corriendo';
  inicio = performance.now();
  renderMandos();
  pedirPantalla();
  cancelAnimationFrame(raf);
  bucle();
}

function pausar() {
  if (estado !== 'corriendo') return;
  acumulado += (performance.now() - inicio) / 1000;
  estado = 'pausa';
  cancelAnimationFrame(raf);
  soltarPantalla();
  renderMandos();
  $('fase').textContent = 'En pausa';
  $('detalle').textContent = 'Seguí cuando quieras';
  $('anuncio').textContent = 'En pausa';
}

function terminar(completo) {
  const hecho = completo ? R.duracionSesion(patron, ciclos) : acumulado + (estado === 'corriendo' ? (performance.now() - inicio) / 1000 : 0);
  cancelAnimationFrame(raf);
  soltarPantalla();
  estado = completo ? 'fin' : 'listo';
  delete document.body.dataset.fase;
  ultimaFase = -1;
  $('tramos').querySelectorAll('.tramo').forEach((el) => el.classList.remove('activo'));
  renderPasos();
  $('cuenta').textContent = '';
  $('disco').setAttribute('r', radioDisco(0.5).toFixed(2));
  moverPunto(0);
  if (completo) {
    $('fase').textContent = 'Listo';
    $('detalle').textContent = 'Quedate un ratito así';
    $('estado').textContent = `Hiciste ${ciclos} ${ciclos === 1 ? 'ciclo' : 'ciclos'} en ${R.formatearTiempo(hecho)} min`;
    $('anuncio').textContent = 'Sesión terminada';
    if (prefs.vibrar && puedeVibrar) navigator.vibrate([80, 120, 80, 120, 80]);
  } else {
    reiniciarVista();
    if (hecho >= 1) $('estado').textContent = `Cortaste a los ${R.formatearTiempo(hecho)}. ${textoResumen()}`;
  }
  renderMandos();
}

function reiniciarVista() {
  estado = 'listo';
  $('fase').textContent = 'Listo';
  $('detalle').textContent = 'Tocá Empezar cuando quieras';
  $('cuenta').textContent = '';
  $('estado').textContent = textoResumen();
  $('disco').setAttribute('r', radioDisco(0.5).toFixed(2));
  moverPunto(0);
}

function cambiarPatron(id) {
  if (!Object.hasOwn(R.PATRONES, id) || estado === 'corriendo') return;
  patron = R.PATRONES[id];
  prefs.patron = id;
  ciclos = R.ciclosParaMinutos(patron, prefs.minutos);
  guardar();
  acumulado = 0;
  renderFigura();
  renderPasos();
  reiniciarVista();
  renderMandos();
}

function cambiarMinutos(m) {
  if (!R.DURACIONES.includes(m) || estado === 'corriendo') return;
  prefs.minutos = m;
  ciclos = R.ciclosParaMinutos(patron, m);
  guardar();
  if (estado !== 'pausa') reiniciarVista();
  else $('estado').textContent = textoResumen();
  renderMandos();
}

document.addEventListener('click', (ev) => {
  const p = ev.target.closest('[data-patron]');
  if (p) return cambiarPatron(p.dataset.patron);
  const d = ev.target.closest('[data-minutos]');
  if (d) return cambiarMinutos(Number(d.dataset.minutos));
  const a = ev.target.closest('[data-accion]');
  if (!a) return;
  if (a.dataset.accion === 'principal') {
    if (estado === 'corriendo') pausar();
    else empezar();
  } else if (a.dataset.accion === 'terminar') {
    terminar(false);
  }
});

// Flechas dentro de los grupos de opciones (patrón radiogroup).
document.addEventListener('keydown', (ev) => {
  const btn = ev.target.closest?.('[role="radio"]');
  if (!btn || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;
  const hermanos = [...btn.parentElement.querySelectorAll('[role="radio"]:not(:disabled)')];
  const i = hermanos.indexOf(btn);
  const paso = ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 1;
  const sig = hermanos[(i + paso + hermanos.length) % hermanos.length];
  if (!sig) return;
  ev.preventDefault();
  sig.click();
  const grupo = sig.dataset.patron ? `[data-patron="${sig.dataset.patron}"]` : `[data-minutos="${sig.dataset.minutos}"]`;
  document.querySelector(grupo)?.focus();
});

$('vibrar').addEventListener('change', (ev) => {
  prefs.vibrar = ev.target.checked;
  guardar();
  if (prefs.vibrar && puedeVibrar) navigator.vibrate(60);
});

// Si cambiás de app o bloqueás el teléfono, se pausa sola.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pausar();
  else if (estado === 'corriendo') pedirPantalla();
});

function aplicarMovimiento() {
  document.body.classList.toggle('quieto', quieto());
  if (estado !== 'corriendo') $('disco').setAttribute('r', radioDisco(0.5).toFixed(2));
}
movimiento.addEventListener?.('change', aplicarMovimiento);

/* ---------- Arranque ---------- */
$('vibrar').checked = prefs.vibrar && puedeVibrar;
$('vibrar').disabled = !puedeVibrar;
$('sinVibrar').hidden = puedeVibrar;
aplicarMovimiento();
renderFigura();
renderPasos();
reiniciarVista();
renderMandos();
