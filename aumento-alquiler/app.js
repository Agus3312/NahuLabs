// Aumento de alquiler: interfaz. Recalcula en vivo y recuerda la última consulta.
import * as A from './logica.js';

const CLAVE = 'aumento-alquiler:ultimo';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const estado = { periodo: 3, modo: 'ipc', tasas: Array(12).fill('2') };

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        ...estado,
        monto: $('monto').value,
        total: $('total').value,
        icl0: $('icl0').value,
        icl1: $('icl1').value,
        inicio: $('inicio').value,
        duracion: $('duracion').value,
      }),
    );
  } catch {}
}

function cargar() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (!s) return;
    if (A.PERIODOS.some((p) => p.meses === s.periodo)) estado.periodo = s.periodo;
    if (['ipc', 'total', 'icl'].includes(s.modo)) estado.modo = s.modo;
    if (Array.isArray(s.tasas) && s.tasas.length === 12) estado.tasas = s.tasas.map((t) => String(t ?? ''));
    for (const id of ['monto', 'total', 'icl0', 'icl1', 'inicio']) if (typeof s[id] === 'string') $(id).value = s[id];
    if (['12', '24', '36'].includes(s.duracion)) $('duracion').value = s.duracion;
  } catch {}
}

function renderPeriodos() {
  $('periodos').innerHTML = A.PERIODOS.map(
    (p) =>
      `<button type="button" data-periodo="${p.meses}" aria-pressed="${p.meses === estado.periodo}">${p.meses} meses<small>${p.nombre.toLowerCase()}</small></button>`,
  ).join('');
}

function renderModo() {
  for (const b of document.querySelectorAll('[data-modo]')) b.setAttribute('aria-pressed', String(b.dataset.modo === estado.modo));
  $('panelIpc').hidden = estado.modo !== 'ipc';
  $('panelTotal').hidden = estado.modo !== 'total';
  $('panelIcl').hidden = estado.modo !== 'icl';
}

function renderMeses() {
  $('meses').innerHTML = Array.from(
    { length: estado.periodo },
    (_, k) => `<label class="mes">
      <span>Mes ${k + 1}</span>
      <span class="con-sufijo"><input type="text" inputmode="decimal" data-mes="${k}" value="${esc(estado.tasas[k])}" aria-label="Inflación del mes ${k + 1}, en porcentaje"><span aria-hidden="true">%</span></span>
    </label>`,
  ).join('');
}

let ultimo = null;

function calcular() {
  const monto = A.parsearMonto($('monto').value);
  $('errMonto').hidden = monto !== null;
  const tasas = estado.tasas.slice(0, estado.periodo).map((t) => A.parsearPorcentaje(t));
  for (const inp of document.querySelectorAll('[data-mes]')) {
    inp.setAttribute('aria-invalid', String(tasas[+inp.dataset.mes] === null));
  }
  const r = A.calcular({
    monto,
    modo: estado.modo,
    tasas,
    total: A.parsearPorcentaje($('total').value),
    icl0: A.parsearIndice($('icl0').value),
    icl1: A.parsearIndice($('icl1').value),
  });
  const caja = $('cartel');
  guardar();
  renderCalendario(r.error ? null : r);

  if (r.error) {
    ultimo = null;
    const msj = {
      monto: 'Cargá cuánto pagás hoy de alquiler.',
      tasas: 'Completá la inflación de cada mes (por ejemplo 2,3).',
      total: 'Cargá el porcentaje total de aumento (por ejemplo 12,5).',
      icl: 'Cargá los dos valores del ICL: el del inicio y el del ajuste.',
    }[r.error];
    caja.className = 'cartel cartel-vacio';
    caja.innerHTML = `<p>${msj}</p>`;
    return;
  }

  ultimo = r;
  const sube = r.diferencia >= 0;
  const periodo = A.PERIODOS.find((p) => p.meses === estado.periodo);
  const como = { ipc: `IPC compuesto de ${estado.periodo} meses`, total: 'porcentaje total', icl: 'variación del ICL' }[estado.modo];
  caja.className = 'cartel';
  caja.innerHTML = `
    <p class="cartel-rotulo">Nuevo alquiler</p>
    <p class="cartel-monto">${A.formatear(r.nuevo)}</p>
    <p class="cartel-linea"><strong>${sube ? '+' : ''}${A.formatearPorcentaje(r.aumento)}</strong>, ${A.formatear(Math.abs(r.diferencia))} ${sube ? 'más' : 'menos'} por mes</p>
    <p class="cartel-chico">Ajuste ${periodo.nombre.toLowerCase()} por ${como}.${
      estado.modo === 'ipc' ? ` Sumando los meses daría ${A.formatearPorcentaje(tasas.reduce((s, t) => s + t, 0))}, pero el aumento se acumula.` : ''
    }</p>
    <button type="button" class="copiar" data-accion="copiar">Copiar resultado</button>`;
}

function renderCalendario(r) {
  const caja = $('calendario');
  const inicio = $('inicio').value;
  if (!inicio) {
    caja.innerHTML = '<p class="nota">Cargá la fecha en que empezó el contrato y te mostramos cuándo cae cada ajuste.</p>';
    return;
  }
  const hoy = hoyISO();
  const c = A.cronograma({ inicio, periodo: estado.periodo, duracion: +$('duracion').value, hoy });
  if (!c) {
    caja.innerHTML = '<p class="nota">La fecha no es válida.</p>';
    return;
  }
  if (inicio > hoy) {
    caja.innerHTML = `<p class="nota">El contrato todavía no empezó: arranca el ${esc(A.formatearFecha(inicio))}.</p>`;
  }
  let destacado;
  if (c.terminado) {
    destacado = `<p class="proximo">El contrato terminó el <strong>${A.formatearFecha(c.fin)}</strong>. Si renovás, el nuevo se rige por lo que pacten (DNU 70/2023).</p>`;
  } else if (!c.proximo) {
    destacado = `<p class="proximo">No quedan ajustes: el contrato termina el <strong>${A.formatearFecha(c.fin)}</strong>, en ${c.diasAlFin} días.</p>`;
  } else {
    const p = c.proximo;
    const cuando = p.dias === 0 ? 'hoy' : p.dias === 1 ? 'mañana' : `en ${p.dias} días`;
    const monto = r ? ` y pasarías a pagar <strong>${A.formatear(r.nuevo)}</strong>` : '';
    destacado = `<p class="proximo">Próximo ajuste: <strong>${A.formatearFecha(p.fecha)}</strong>, ${cuando}${monto}.</p>`;
  }
  const lista = c.ajustes
    .map(
      (a) =>
        `<li class="${a.estado}"><span>Ajuste ${a.numero}</span><span>${A.formatearFecha(a.fecha)}</span>${
          a.estado === 'proximo' ? '<em>próximo</em>' : a.estado === 'hecho' ? '<em>pasó</em>' : ''
        }</li>`,
    )
    .join('');
  caja.innerHTML =
    (inicio > hoy ? caja.innerHTML : '') +
    destacado +
    `<ol class="linea">${lista}<li class="fin"><span>Fin</span><span>${A.formatearFecha(c.fin)}</span></li></ol>`;
}

async function copiar(boton) {
  if (!ultimo) return;
  const texto = `Nuevo alquiler: ${A.formatear(ultimo.nuevo)} (${ultimo.diferencia >= 0 ? '+' : ''}${A.formatearPorcentaje(ultimo.aumento)}, antes ${A.formatear(ultimo.nuevo - ultimo.diferencia)})`;
  try {
    await navigator.clipboard.writeText(texto);
    boton.textContent = 'Copiado';
  } catch {
    boton.textContent = 'No se pudo copiar';
  }
  setTimeout(() => (boton.textContent = 'Copiar resultado'), 1800);
}

document.addEventListener('click', (ev) => {
  const per = ev.target.closest('[data-periodo]');
  if (per) {
    estado.periodo = +per.dataset.periodo;
    renderPeriodos();
    renderMeses();
    return calcular();
  }
  const modo = ev.target.closest('[data-modo]');
  if (modo) {
    estado.modo = modo.dataset.modo;
    renderModo();
    return calcular();
  }
  const cp = ev.target.closest('[data-accion="copiar"]');
  if (cp) copiar(cp);
});

document.addEventListener('input', (ev) => {
  const m = ev.target.dataset?.mes;
  if (m !== undefined) estado.tasas[+m] = ev.target.value;
  calcular();
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'duracion' || ev.target.id === 'inicio') calcular();
});
$('form').addEventListener('submit', (ev) => ev.preventDefault());

cargar();
renderPeriodos();
renderModo();
renderMeses();
calcular();
