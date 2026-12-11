// Calculadora de aguinaldo: interfaz. Recalcula en vivo y recuerda la última consulta.
import * as A from './logica.js';

const CLAVE = 'aguinaldo:ultimo';
const $ = (id) => document.getElementById(id);
const MESES_CORTOS = [
  ['ene', 'feb', 'mar', 'abr', 'may', 'jun'],
  ['jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
];

const hoy = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const actual = A.semestreDe(hoy);
let n = actual.n;

const aTexto = (c) => A.formatear(c).replace('$', '');
const corta = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;

function renderAnios(sel) {
  const anios = [actual.anio - 1, actual.anio, actual.anio + 1];
  $('anio').innerHTML = anios.map((a) => `<option value="${a}"${a === sel ? ' selected' : ''}>${a}</option>`).join('');
}

function renderSemestre() {
  document.querySelectorAll('[data-semestre]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.semestre) === n)));
}

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ n, anio: $('anio').value, sueldo: $('sueldo').value, ingreso: $('ingreso').value, egreso: $('egreso').value }),
    );
  } catch {}
}

function cargar() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(CLAVE));
  } catch {}
  renderAnios(Number(s?.anio) || actual.anio);
  if (s) {
    if ([1, 2].includes(s.n)) n = s.n;
    $('sueldo').value = s.sueldo ?? '';
    $('ingreso').value = s.ingreso ?? '';
    $('egreso').value = s.egreso ?? '';
    if (s.ingreso || s.egreso) $('fechas').open = true;
  } else {
    $('sueldo').value = '1.000.000'; // ejemplo para que se vea algo útil apenas abre
  }
}

let ultimoTexto = '';

function calcular() {
  const anio = Number($('anio').value);
  const sueldo = A.parsearMonto($('sueldo').value);
  const ingreso = $('ingreso').value;
  const egreso = $('egreso').value;
  const r = A.calcular({ anio, n, sueldo, ingreso, egreso });
  const caja = $('recibo');
  $('ingreso').removeAttribute('aria-invalid');
  $('egreso').removeAttribute('aria-invalid');
  guardar();

  if (!r) {
    caja.innerHTML = `<p class="vacio"><strong>Cargá tu mejor sueldo bruto</strong>${
      $('sueldo').value.trim() ? 'Ese monto no se entiende. Probá con algo como 1.250.000 o 980000,50.' : 'Con eso ya te digo cuánto cobrás y hasta cuándo te lo tienen que pagar.'
    }</p>`;
    return;
  }
  if (r.error) {
    const msj = {
      ingreso: 'La fecha de ingreso no es válida.',
      egreso: 'La fecha de egreso no es válida.',
      orden: 'La fecha de egreso es anterior a la de ingreso. Revisalas.',
    }[r.error];
    if (r.error !== 'egreso') $('ingreso').setAttribute('aria-invalid', 'true');
    if (r.error !== 'ingreso') $('egreso').setAttribute('aria-invalid', 'true');
    caja.innerHTML = `<p class="vacio"><strong>Revisá las fechas</strong>${msj}</p>`;
    return;
  }

  const s = r.semestre;
  const izq = (A.diasEntre(s.inicio, r.inicioCuenta) / s.dias) * 100;
  const ancho = r.dias ? ((A.diasEntre(r.inicioCuenta, r.finCuenta) + 1) / s.dias) * 100 : 0;
  const nombre = `${n}º semestre ${anio}`;
  const tiempo = r.completo
    ? `Semestre completo: ${s.dias} días.`
    : r.dias === 0
      ? 'No trabajaste ningún día de este semestre, así que no corresponde aguinaldo.'
      : `Trabajaste ${r.dias} de ${s.dias} días (del ${corta(r.inicioCuenta)} al ${corta(r.finCuenta)}): cobrás el ${String(Math.round(r.proporcion * 1000) / 10).replace('.', ',')}% del medio aguinaldo.`;

  const venceTexto = r.porEgreso
    ? 'Como saliste en este semestre, se paga con la liquidación final.'
    : `Algunos empleadores lo estiran 4 días hábiles, hasta el <strong>${A.fechaLarga(r.tolerancia)}</strong> (criterio discutido).`;

  caja.innerHTML = `
    <div class="recibo-cab"><strong>Aguinaldo del ${nombre}</strong><span>SAC</span></div>
    <div class="tiempo" aria-hidden="true">
      <div class="barra">${'<i></i>'.repeat(6)}<span class="trabajado" style="left:${izq.toFixed(2)}%;width:${ancho.toFixed(2)}%"></span></div>
      <div class="meses">${MESES_CORTOS[n - 1].map((m) => `<span>${m}</span>`).join('')}</div>
    </div>
    <p class="leyenda-tiempo">${tiempo}</p>
    <dl class="renglones">
      <div><dt>Mejor sueldo bruto</dt><dd>${A.formatear(sueldo)}</dd></div>
      <div><dt>50%${r.completo ? '' : ` × ${r.dias}/${s.dias} días`}</dt><dd>${A.formatear(r.bruto)}</dd></div>
      <div class="resta"><dt>Aportes (11% jubilación, 3% PAMI, 3% obra social)</dt><dd>−${A.formatear(r.descuentos)}</dd></div>
    </dl>
    <div class="neto">
      <span class="neto-texto"><strong>Neto aproximado</strong>en mano</span>
      <span class="neto-monto">${A.formatear(r.neto)}</span>
    </div>
    <div class="pie-recibo">
      <p class="vence-texto">La ley dice que se paga hasta el <strong>${A.fechaLarga(s.vence, true)}</strong>. ${venceTexto}</p>
      <div class="sello" aria-hidden="true"><small>Vence</small><b>${corta(s.vence)}</b></div>
    </div>
    <button type="button" class="copiar" data-accion="copiar">Copiar resumen</button>`;

  ultimoTexto = `Aguinaldo ${nombre}: bruto ${A.formatear(r.bruto)}, neto aprox. ${A.formatear(r.neto)} (mejor sueldo ${A.formatear(sueldo)}${
    r.completo ? '' : `, ${r.dias} de ${s.dias} días`
  }). Vence el ${A.fechaLarga(s.vence, true)}.`;
}

document.addEventListener('click', async (ev) => {
  const seg = ev.target.closest('[data-semestre]');
  if (seg) {
    n = Number(seg.dataset.semestre);
    renderSemestre();
    calcular();
    return;
  }
  const btn = ev.target.closest('[data-accion="copiar"]');
  if (btn) {
    try {
      await navigator.clipboard.writeText(ultimoTexto);
      btn.textContent = 'Copiado';
    } catch {
      btn.textContent = 'No se pudo copiar';
    }
    btn.classList.add('ok');
    setTimeout(() => {
      btn.textContent = 'Copiar resumen';
      btn.classList.remove('ok');
    }, 1600);
  }
});

$('form').addEventListener('input', calcular);
$('form').addEventListener('change', calcular);
$('form').addEventListener('submit', (ev) => ev.preventDefault());
$('sueldo').addEventListener('blur', () => {
  const c = A.parsearMonto($('sueldo').value);
  if (c) $('sueldo').value = aTexto(c);
});

cargar();
renderSemestre();
calcular();
