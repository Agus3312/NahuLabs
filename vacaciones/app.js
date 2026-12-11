// Días de vacaciones: interfaz. Recalcula en vivo y recuerda la última consulta.
import * as V from './logica.js';
import { parsearMonto, formatear } from '../vaquita/logica.js';

const CLAVE = 'vacaciones:ultimo';
const $ = (id) => document.getElementById(id);
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
let jornada = 'lv';

// La temporada de vacaciones arranca el 1/10: de octubre en adelante, el año actual; antes, el anterior.
const hoy = new Date();
const anioTemporada = hoy.getMonth() >= 9 ? hoy.getFullYear() : hoy.getFullYear() - 1;

function primerLunesDeEnero(anio) {
  const f = new Date(Date.UTC(anio, 0, 1));
  while (f.getUTCDay() !== 1) f.setUTCDate(f.getUTCDate() + 1);
  return V.aTexto(f);
}

function renderAnios(sel) {
  const anios = [anioTemporada - 1, anioTemporada, anioTemporada + 1];
  $('anio').innerHTML = anios
    .map((a) => `<option value="${a}"${a === sel ? ' selected' : ''}>${a}</option>`)
    .join('');
}

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        ingreso: $('ingreso').value,
        anio: Number($('anio').value),
        sueldo: $('sueldo').value,
        inicio: $('inicio').value,
        trabajados: $('trabajados').value,
        jornada,
      }),
    );
  } catch {}
}

function cargar() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(CLAVE));
  } catch {}
  const anio = s && Number.isInteger(s.anio) ? s.anio : anioTemporada;
  renderAnios(anio);
  $('ingreso').value = s?.ingreso ?? '2019-03-11';
  $('sueldo').value = s?.sueldo ?? '1.200.000';
  $('inicio').value = s?.inicio ?? primerLunesDeEnero(anio + 1);
  $('trabajados').value = s?.trabajados ?? '';
  jornada = s?.jornada === 'ls' ? 'ls' : 'lv';
  if ($('trabajados').value || jornada === 'ls') $('mas').open = true;
  marcarJornada();
}

function marcarJornada() {
  document.querySelectorAll('[data-jornada]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.jornada === jornada)));
}

// Almanaque: semanas de lunes a domingo con los días de descanso pintados.
function almanaque(f, dias) {
  if (!f) {
    const fichas = Array.from({ length: dias }, (_, i) => `<span class="dia de-vacaciones">${i + 1}</span>`).join('');
    return `<div class="almanaque sin-fecha" aria-hidden="true">${fichas}</div>`;
  }
  const corrimiento = (f.inicio.getUTCDay() + 6) % 7; // lunes = 0
  const total = Math.ceil((corrimiento + dias) / 7) * 7;
  const celdas = [];
  for (let i = 0; i < total; i++) {
    const d = V.sumarDias(f.inicio, i - corrimiento);
    const dentro = i >= corrimiento && i < corrimiento + dias;
    const finde = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const marca = d.getUTCDate() === 1 || i === corrimiento ? `<small>${MES_CORTO[d.getUTCMonth()]}</small>` : '';
    celdas.push(`<span class="dia${dentro ? ' de-vacaciones' : ''}${finde ? ' finde' : ''}">${marca}${d.getUTCDate()}</span>`);
  }
  const cab = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l) => `<span class="cab">${l}</span>`).join('');
  return `<div class="almanaque" aria-hidden="true">${cab}${celdas.join('')}</div>`;
}

function calcular() {
  guardar();
  const anio = Number($('anio').value);
  const textoTrab = $('trabajados').value.trim();
  const trabajados = textoTrab === '' ? null : /^\d+$/.test(textoTrab) ? Number(textoTrab) : -1;
  const r = V.calcularDias({ ingreso: $('ingreso').value, anio, sabados: jornada === 'ls', trabajados });
  const caja = $('resultado');
  $('plata').hidden = true;
  $('plazos').hidden = true;

  if (r.error) {
    const msj = {
      fecha: 'Cargá la fecha en que entraste a trabajar.',
      futuro: `Entraste después del 31/12/${anio}: todavía no te tocan vacaciones de ese año. Elegí otro año.`,
      trabajados: 'Los días trabajados tienen que ser un número entero (ej: 120).',
    }[r.error];
    caja.innerHTML = `<p class="vacio">${msj}</p>`;
    return;
  }

  if (r.dias === 0) {
    caja.innerHTML = `<p class="cifra"><span class="numero">0</span><span class="unidad">días</span></p>
      <p class="explica">Trabajaste ${r.efectivos} días hábiles en ${anio}. Con menos de 20 todavía no sumás ningún día de vacaciones (1 cada 20 trabajados).</p>`;
    return;
  }

  const f = V.fechas({ inicio: $('inicio').value, dias: r.dias, anio });
  const porque = r.completo
    ? `Al 31 de diciembre de ${anio} vas a tener ${V.textoAntiguedad(r.antiguedad)} de antigüedad.`
    : `Trabajaste ${r.efectivos} de ${r.habilesAnio} días hábiles de ${anio}: no llegás a la mitad (${r.minimo}), así que te toca 1 día cada 20 trabajados. Con el año completo serían ${r.completos}.`;
  const rango = f
    ? `<p class="rango">Del ${V.fechaLarga(f.inicio, { anio: false })} al ${V.fechaLarga(f.fin)}. Volvés el ${V.fechaLarga(f.vuelta, { anio: false })}.</p>`
    : '<p class="rango">Elegí cuándo empezás para ver las fechas.</p>';

  caja.innerHTML = `
    <p class="cifra"><span class="numero">${r.dias}</span><span class="unidad">días corridos</span></p>
    <p class="explica">${porque}</p>
    ${almanaque(f, r.dias)}
    ${rango}`;

  const sueldo = parsearMonto($('sueldo').value);
  const p = sueldo ? V.plata(sueldo, r.dias) : null;
  if (p) {
    $('plata').hidden = false;
    $('cuentas').innerHTML = `
      <div><dt>Vacaciones (${r.dias} × sueldo/25)</dt><dd>${formatear(p.pago)}</dd></div>
      <div><dt>Esos días trabajando (sueldo/30)</dt><dd>${formatear(p.normal)}</dd></div>
      <div class="plus"><dt>Diferencia a tu favor</dt><dd>+${formatear(p.plus)}</dd></div>`;
  } else if ($('sueldo').value.trim()) {
    $('plata').hidden = false;
    $('cuentas').innerHTML = '<p class="vacio">El sueldo no es un monto válido (ej: 1.200.000).</p>';
  }

  const items = [];
  if (f) {
    items.push(
      `<li><strong>Te lo tienen que avisar por escrito a más tardar el ${V.fechaLarga(f.aviso)}</strong>. Son ${V.AVISO_DIAS} días antes desde la Ley 27.802; antes eran ${V.AVISO_DIAS_ANTERIOR} (hubiera sido el ${V.fechaLarga(f.avisoAnterior, { semana: false })}).</li>`,
    );
    items.push(
      f.dentroDelPeriodo
        ? `<li>Caen dentro del período legal, del ${V.fechaLarga(f.desdeLegal, { semana: false })} al ${V.fechaLarga(f.hastaLegal, { semana: false })}.</li>`
        : `<li class="alerta">Quedan fuera del período legal (${V.fechaLarga(f.desdeLegal, { semana: false })} al ${V.fechaLarga(f.hastaLegal, { semana: false })}). Solo se puede de mutuo acuerdo.</li>`,
    );
    if (!f.lunes) items.push('<li class="alerta">La ley pide que empiecen un lunes (o el hábil siguiente si es feriado).</li>');
  }
  items.push(`<li>Si las partes lo acuerdan, se pueden partir en tramos de 7 días o más.</li>`);
  items.push(`<li>Si nadie te las da, podés avisar vos y tomarlas para que terminen antes del 31 de mayo de ${anio + 1}.</li>`);
  $('plazos').hidden = false;
  $('listaPlazos').innerHTML = items.join('');
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-jornada]');
  if (!b) return;
  jornada = b.dataset.jornada;
  marcarJornada();
  calcular();
});

$('anio').addEventListener('change', () => {
  // Al cambiar de año, mové el inicio sugerido a enero de la temporada nueva.
  $('inicio').value = primerLunesDeEnero(Number($('anio').value) + 1);
});
$('form').addEventListener('input', calcular);
$('form').addEventListener('change', calcular);
$('form').addEventListener('submit', (ev) => ev.preventDefault());

cargar();
calcular();
