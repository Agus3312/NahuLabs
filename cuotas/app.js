// ¿Cuotas o contado?: interfaz. Recalcula en vivo y recuerda la última consulta.
import * as C from './logica.js';

const CLAVE = 'cuotas:ultimo';
const OPCIONES = [1, 3, 6, 9, 12, 18, 24];
const $ = (id) => document.getElementById(id);
let n = 6;

// Muestra centavos como texto editable: 123450 -> "1.234,50"
const aTexto = (c) => C.formatear(c).replace('$', '');

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ contado: $('contado').value, total: $('total').value, tasa: $('tasa').value, hoy: $('hoy').checked, n }),
    );
  } catch {}
}

function cargar() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (!s) return;
    $('contado').value = s.contado ?? '';
    $('tasa').value = s.tasa ?? '2,5';
    $('hoy').checked = !!s.hoy;
    if (OPCIONES.includes(s.n)) n = s.n;
    $('total').value = s.total ?? '';
    sincronizar('total');
  } catch {}
}

function renderOpciones() {
  $('opcionesCuotas').innerHTML = OPCIONES.map(
    (k) => `<button type="button" class="chip chip-boton" data-n="${k}" aria-pressed="${k === n}">${k}</button>`,
  ).join('');
}

// Mantiene "total" y "cuota" en sintonía según cuál se editó.
function sincronizar(origen) {
  if (origen === 'cuota') {
    const c = C.parsearMonto($('cuota').value);
    $('total').value = c ? aTexto(c * n) : '';
  } else {
    const t = C.parsearMonto($('total').value);
    $('cuota').value = t ? aTexto(Math.round(t / n)) : '';
  }
}

function calcular() {
  const contado = C.parsearMonto($('contado').value);
  const totalCuotas = C.parsearMonto($('total').value);
  const tasa = C.parsearTasa($('tasa').value);
  const hoy = $('hoy').checked;
  const r = contado && totalCuotas && tasa !== null ? C.analizar({ contado, totalCuotas, n, tasa, hoy }) : null;
  const caja = $('resultado');
  caja.className = 'tarjeta veredicto';
  $('seccionDetalle').hidden = !r;
  guardar();

  if (!r) {
    caja.innerHTML =
      tasa === null
        ? '<p class="vacio">La tasa mensual no es válida (ej: 2,5).</p>'
        : '<p class="vacio">Completá el precio de contado y el de cuotas.</p>';
    return;
  }

  caja.classList.add(r.veredicto);
  const ahorro = C.formatear(Math.abs(r.diferencia));
  const titulos = {
    cuotas: ['💳', 'Conviene en cuotas', `Te ahorrás unos <strong>${ahorro}</strong> en plata de hoy.`],
    contado: ['💵', 'Conviene de contado', `Pagar en cuotas te sale unos <strong>${ahorro}</strong> más en plata de hoy.`],
    igual: ['🤝', 'Da prácticamente lo mismo', 'Elegí lo que te quede más cómodo.'],
  };
  const [emoji, titulo, bajada] = titulos[r.veredicto];
  const recargo = r.recargo > 0.0005 ? `+${C.formatearTasa(r.recargo)}` : r.recargo < -0.0005 ? C.formatearTasa(r.recargo) : 'Sin interés';
  const implicita =
    r.implicita === null || Math.abs(r.implicita) < 0.00005
      ? '0%'
      : `${C.formatearTasa(r.implicita, 2)} mensual · ${C.formatearTasa(r.implicitaAnual, 0)} anual`;

  caja.innerHTML = `
    <div class="emoji" aria-hidden="true">${emoji}</div>
    <h2>${titulo}</h2>
    <p class="bajada">${bajada}</p>
    <dl class="datos">
      <div><dt>${n} ${n === 1 ? 'cuota' : 'cuotas'} de</dt><dd>${C.formatear(r.cuota)}</dd></div>
      <div><dt>Recargo vs. contado</dt><dd>${recargo}</dd></div>
      <div><dt>Las cuotas valen hoy</dt><dd>${C.formatear(r.valorPresente)}</dd></div>
      <div><dt>Contado</dt><dd>${C.formatear(contado)}</dd></div>
    </dl>
    <p class="bajada nota-tasa">Interés real de las cuotas: ${implicita}. ${
      r.implicita !== null && r.implicita < tasa ? 'Es menos que tu tasa de referencia.' : r.implicita !== null && r.implicita > tasa ? 'Es más que tu tasa de referencia.' : ''
    }</p>`;

  $('detalle').innerHTML = r.detalle
    .map(
      (d) =>
        `<tr><td>${d.numero} · ${d.mes === 0 ? 'hoy' : d.mes === 1 ? 'en 1 mes' : `en ${d.mes} meses`}</td><td>${C.formatear(Math.round(d.nominal))}</td><td>${C.formatear(Math.round(d.hoy))}</td></tr>`,
    )
    .join('');
}

document.addEventListener('click', (ev) => {
  const op = ev.target.closest('[data-n]');
  if (op) {
    n = Number(op.dataset.n);
    renderOpciones();
    sincronizar('total');
    calcular();
    return;
  }
  if (ev.target.closest('[data-accion="sin-interes"]')) {
    const c = C.parsearMonto($('contado').value);
    if (!c) return $('contado').focus();
    $('total').value = aTexto(c);
    sincronizar('total');
    calcular();
  }
});

$('form').addEventListener('input', (ev) => {
  if (ev.target.id === 'total' || ev.target.id === 'cuota') sincronizar(ev.target.id);
  calcular();
});
$('form').addEventListener('submit', (ev) => ev.preventDefault());

cargar();
renderOpciones();
calcular();
