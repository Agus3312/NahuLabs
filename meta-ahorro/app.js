// Meta de ahorro: interfaz. Varias metas, recalcula en vivo y guarda todo en localStorage.
import * as M from './logica.js';

const CLAVE = 'meta-ahorro:estado';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const aTexto = (c) => (c ? M.formatear(c).replace('$', '') : '');
const plata = (c) => M.formatear(c);
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hoyTexto = () => M.aTextoFecha(new Date());
const fechaLarga = (t) => M.aFecha(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
const fechaCorta = (t) => M.aFecha(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '');
const mesCorto = (d) => d.toLocaleDateString('es-AR', { month: 'short', year: '2-digit' }).replace('.', '');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

let estado = { metas: [], activa: null };

function cargar() {
  try {
    estado = M.sanear(JSON.parse(localStorage.getItem(CLAVE)));
  } catch {
    estado = { metas: [], activa: null };
  }
  if (!estado.metas.length) {
    const m = M.nuevaMeta({
      id: nuevoId(),
      nombre: 'Vacaciones',
      objetivo: 1500000_00,
      fecha: M.aTextoFecha(M.sumarMeses(new Date(), 8)),
      inicial: 250000_00,
    });
    estado = { metas: [m], activa: m.id };
  }
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(estado));
  } catch {}
}

const activa = () => estado.metas.find((m) => m.id === estado.activa);

function actualizar(cambio) {
  estado.metas = estado.metas.map((m) => (m.id === estado.activa ? cambio(m) : m));
  guardar();
}

let temporizador;
function avisar(texto) {
  const a = $('aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => (a.hidden = true), 2200);
}

function renderMetas() {
  $('listaMetas').innerHTML = estado.metas
    .map((m) => {
      const r = M.analizar(m);
      const pct = r ? Math.floor(r.progreso * 100) : 0;
      return `<button type="button" role="tab" class="meta-pill" data-meta="${esc(m.id)}" aria-selected="${m.id === estado.activa}">
        <span class="meta-pill-nombre">${esc(m.nombre)}</span><span class="meta-pill-pct">${pct}%</span></button>`;
    })
    .join('');
}

function renderForm() {
  const m = activa();
  $('nombre').value = m.nombre === 'Mi meta' && !m.objetivo ? '' : m.nombre;
  $('objetivo').value = aTexto(m.objetivo);
  $('fecha').value = m.fecha;
  $('fecha').min = hoyTexto();
  $('inicial').value = aTexto(m.inicial);
  $('tasa').value = m.tasa ? M.formatearTasa(m.tasa).replace('%', '') : '';
  $('metaError').textContent = '';
}

function frasco(r, objetivo) {
  const pct = Math.round(r.progreso * 1000) / 10;
  const marcas = [25, 50, 75].map((p) => `<span class="marca${r.progreso * 100 >= p ? ' pasada' : ''}" style="left:${p}%"></span>`).join('');
  return `
    <div class="frasco" role="progressbar" aria-label="Progreso de la meta" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(pct)}">
      <div class="frasco-relleno" style="width:${pct}%"></div>${marcas}
    </div>
    <p class="frasco-leyenda"><span>Tenés <strong>${plata(r.saldo)}</strong> de ${plata(objetivo)}</span><span class="pct">${String(Math.floor(pct)).replace('.', ',')}%</span></p>`;
}

function cronograma(m, r) {
  if (!(r.meses > 1 && r.porMes > 0)) return '';
  const hoy = new Date();
  const filas = Array.from({ length: Math.min(r.meses, 120) }, (_, k) => {
    const n = k + 1;
    const saldo = M.valorFuturo(r.saldo, r.porMes, n, m.tasa);
    return `<tr><td>${mesCorto(M.sumarMeses(hoy, n))}</td><td>${plata(Math.round(saldo / 100) * 100)}</td></tr>`;
  }).join('');
  return `<details class="cronograma"><summary>Cómo crece mes a mes</summary>
    <table><thead><tr><th>Mes</th><th>Tendrías</th></tr></thead><tbody>${filas}</tbody></table></details>`;
}

function renderResumen() {
  const m = activa();
  const caja = $('resumen');
  const r = M.analizar(m);
  if (!r) {
    caja.innerHTML = `<h2 class="resumen-nombre">${esc(m.nombre)}</h2><p class="vacio">Cargá abajo cuánto querés juntar y para qué fecha, y te digo cuánto guardar.</p>`;
    return;
  }
  const cuando = r.vencida
    ? `La fecha era el ${fechaLarga(m.fecha)}`
    : `Para el ${fechaLarga(m.fecha)}, faltan ${r.meses ? plural(r.meses, 'mes', 'meses') : plural(r.dias, 'día', 'días')}`;
  let principal;
  if (r.cumplida) {
    principal = `<p class="cifra-texto">Llegaste. Juntaste ${plata(r.saldo)}${r.saldo > m.objetivo ? `, ${plata(r.saldo - m.objetivo)} de más` : ''}.</p>`;
  } else if (r.vencida) {
    principal = `<p class="cifra-texto">Te quedaron ${plata(r.falta)} por juntar. Cambiá la fecha para armar un plan nuevo.</p>`;
  } else if (r.soloConRendimiento) {
    principal = `<p class="cifra-texto">No hace falta poner más: con lo que rinde, ${plata(r.saldo)} se convierten en ${plata(r.saldo + r.crecimientoSolo)} para esa fecha.</p>`;
  } else if (r.meses === 0) {
    principal = r.semanas
      ? `<p class="cifra"><strong>${plata(r.porSemana)}</strong><span>por semana durante ${plural(r.semanas, 'semana', 'semanas')}</span></p>`
      : `<p class="cifra"><strong>${plata(r.falta)}</strong><span>es lo que falta, y quedan ${plural(r.dias, 'día', 'días')}</span></p>`;
  } else {
    principal = `
      <p class="cifra"><strong>${plata(r.porMes)}</strong><span>por mes durante ${plural(r.meses, 'mes', 'meses')}</span></p>
      <p class="alternativa">o <strong>${plata(r.porSemana)}</strong> por semana (${plural(r.semanas, 'semana', 'semanas')})</p>`;
  }
  const rinde =
    !r.cumplida && !r.vencida && !r.soloConRendimiento && m.tasa > 0 && r.intereses > 0 && r.meses > 0
      ? `<p class="rinde">Al ${M.formatearTasa(m.tasa)} mensual, el rendimiento pone unos <strong>${plata(r.intereses)}</strong> y vos ${plata(r.totalAportado)}.</p>`
      : '';
  caja.innerHTML = `
    <h2 class="resumen-nombre">${esc(m.nombre)}</h2>
    <p class="cuando">${cuando}</p>
    ${principal}
    ${frasco(r, m.objetivo)}
    ${rinde}
    ${r.cumplida || r.vencida ? '' : cronograma(m, r)}`;
}

function renderMovimientos() {
  const m = activa();
  const items = m.depositos.map(
    (d) => `<li class="mov ${d.monto < 0 ? 'mov-sale' : 'mov-entra'}">
      <span class="mov-fecha">${fechaCorta(d.fecha)}</span>
      <span class="mov-monto">${d.monto < 0 ? '−' : '+'}${plata(Math.abs(d.monto))}</span>
      <button type="button" class="quitar" data-accion="quitar-mov" data-id="${esc(d.id)}" aria-label="Borrar movimiento de ${plata(Math.abs(d.monto))} del ${fechaCorta(d.fecha)}">×</button>
    </li>`,
  );
  if (m.inicial) {
    items.push(`<li class="mov mov-inicial"><span class="mov-fecha">Antes</span><span class="mov-monto">${plata(m.inicial)}</span><span class="mov-nota">ya ahorrado</span></li>`);
  }
  $('movimientos').innerHTML = items.length ? items.join('') : '<li class="vacio">Cada vez que guardes plata para esta meta, anotala acá y la barra se va llenando.</li>';
}

function renderTodo() {
  renderMetas();
  renderForm();
  renderResumen();
  renderMovimientos();
}

function leerForm() {
  const objetivo = $('objetivo').value.trim() ? M.parsearMonto($('objetivo').value) : 0;
  const inicial = $('inicial').value.trim() ? M.parsearMonto($('inicial').value) : 0;
  const tasa = M.parsearTasa($('tasa').value);
  const fecha = $('fecha').value;
  const errores = [];
  if (objetivo === null) errores.push('El monto a juntar no es válido (ej: 1.500.000).');
  if (inicial === null) errores.push('Lo ya ahorrado no es un monto válido.');
  if (tasa === null) errores.push('El rendimiento tiene que ser un porcentaje mensual entre 0 y 50 (ej: 2,5).');
  if (!M.aFecha(fecha)) errores.push('Elegí una fecha.');
  $('metaError').textContent = errores.join(' ');
  if (errores.length) return;
  actualizar((m) => ({
    ...m,
    nombre: $('nombre').value.trim().slice(0, 40) || 'Mi meta',
    objetivo,
    inicial,
    tasa,
    fecha,
  }));
  renderMetas();
  renderResumen();
  renderMovimientos();
}

$('formMeta').addEventListener('input', leerForm);
$('formMeta').addEventListener('submit', (ev) => ev.preventDefault());

$('formMov').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const tipo = ev.submitter?.dataset.tipo ?? 'guardar';
  const monto = M.parsearMonto($('movMonto').value);
  const fecha = $('movFecha').value || hoyTexto();
  const err = $('movError');
  if (!monto) {
    err.textContent = 'Poné un monto (ej: 50.000).';
    $('movMonto').focus();
    return;
  }
  const m = activa();
  const firmado = tipo === 'sacar' ? -monto : monto;
  const nueva = M.agregarDeposito(m, { id: nuevoId(), monto: firmado, fecha });
  if (nueva === m) {
    err.textContent = tipo === 'sacar' ? `No podés sacar más de lo que tenés (${plata(M.ahorrado(m))}).` : 'Revisá el monto y la fecha.';
    return;
  }
  err.textContent = '';
  actualizar(() => nueva);
  $('movMonto').value = '';
  renderMetas();
  renderResumen();
  renderMovimientos();
  avisar(tipo === 'sacar' ? `Anotado: sacaste ${plata(monto)}` : `Anotado: guardaste ${plata(monto)}`);
});

document.addEventListener('click', (ev) => {
  const pill = ev.target.closest('[data-meta]');
  if (pill) {
    estado.activa = pill.dataset.meta;
    guardar();
    renderTodo();
    return;
  }
  const acc = ev.target.closest('[data-accion]')?.dataset.accion;
  if (acc === 'nueva') {
    const m = M.nuevaMeta({ id: nuevoId(), nombre: '', objetivo: 0, fecha: M.aTextoFecha(M.sumarMeses(new Date(), 12)) });
    estado.metas.push(m);
    estado.activa = m.id;
    guardar();
    renderTodo();
    $('nombre').focus();
    $('nombre').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } else if (acc === 'quitar-mov') {
    actualizar((m) => M.quitarDeposito(m, ev.target.closest('[data-id]').dataset.id));
    renderMetas();
    renderResumen();
    renderMovimientos();
    avisar('Movimiento borrado');
  } else if (acc === 'borrar-meta') {
    const m = activa();
    if (!confirm(`¿Borrar “${m.nombre}” y todos sus movimientos?`)) return;
    estado.metas = estado.metas.filter((x) => x.id !== m.id);
    estado.activa = estado.metas[0]?.id ?? null;
    if (!estado.metas.length) {
      localStorage.removeItem(CLAVE);
      cargar();
    }
    guardar();
    renderTodo();
    avisar('Meta borrada');
  }
});

cargar();
$('movFecha').value = hoyTexto();
$('movFecha').max = hoyTexto();
renderTodo();
