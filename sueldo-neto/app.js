// Sueldo bruto a neto: interfaz. Recalcula en vivo, recuerda la última consulta y comparte por #hash.
import * as S from './logica.js';

const CLAVE = 'sueldo-neto:ultimo';
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const aTexto = (c) => S.formatear(c).replace('$', '');
let ultimo = null;

const modo = () => document.querySelector('input[name="modo"]:checked').value;
const sindical = () => ($('conSindical').checked ? S.parsearPorcentaje($('sindical').value) : 0);

function aplicarModo() {
  const neto = modo() === 'neto';
  $('etiquetaMonto').textContent = neto ? 'Lo que querés cobrar en mano por mes' : 'Sueldo bruto mensual';
  $('ayudaMonto').textContent = neto
    ? 'Te decimos qué bruto pedir para que te depositen eso.'
    : 'Lo remunerativo del mes: básico, antigüedad, presentismo, horas extra.';
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ modo: modo(), monto: $('monto').value, con: $('conSindical').checked, s: $('sindical').value }));
  } catch {}
}

function poner(estado) {
  document.querySelector(`input[name="modo"][value="${estado.modo === 'neto' ? 'neto' : 'bruto'}"]`).checked = true;
  $('monto').value = estado.monto ?? '';
  $('conSindical').checked = !!estado.con;
  if (estado.s) $('sindical').value = estado.s;
}

function cargar() {
  const h = S.deHash(location.hash);
  if (h) {
    poner({ modo: h.modo, monto: aTexto(h.monto), con: h.sindical > 0, s: h.sindical > 0 ? String(h.sindical * 100).replace('.', ',') : null });
    return;
  }
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (s) poner(s);
  } catch {}
}

function fila(nombre, detalle, monto, clase = '') {
  return `<div class="fila ${clase}"><dt>${nombre}${detalle ? `<small>${detalle}</small>` : ''}</dt><dd class="num">${monto}</dd></div>`;
}

function barra(r) {
  const parte = (v, clase, titulo) =>
    `<span class="${clase}" style="flex-grow:${v}" title="${esc(titulo)}"></span>`;
  return `<div class="barra" aria-hidden="true">${parte(r.neto, 'b-neto', 'Neto')}${r.lineas
    .map((l) => parte(l.monto, `b-${l.id}`, l.nombre))
    .join('')}</div>`;
}

function calcular() {
  const inverso = modo() === 'neto';
  const monto = S.parsearMonto($('monto').value);
  const s = sindical();
  $('cajaSindical').hidden = !$('conSindical').checked;
  guardar();
  const caja = $('recibo');
  ultimo = null;

  if (s === null) {
    caja.innerHTML = '<p class="vacio">La cuota sindical tiene que ser un porcentaje entre 0 y 20 (ej: 2 o 2,5).</p>';
    return;
  }
  if (!monto) {
    caja.innerHTML = `<p class="vacio">Cargá ${inverso ? 'cuánto querés cobrar en mano' : 'tu sueldo bruto'} para ver el recibo.</p>`;
    return;
  }
  const r = inverso ? S.aBruto(monto, { sindical: s }) : S.deBruto(monto, { sindical: s });
  if (!r) {
    caja.innerHTML = '<p class="vacio">No se puede calcular con esos datos.</p>';
    return;
  }
  ultimo = { r, inverso, s, monto };

  const lineas = r.lineas
    .map((l) => {
      const sobre = l.id !== 'sindical' && r.topeAplicado ? ' · sobre el tope' : '';
      return fila(`${l.nombre} <span class="alic num">${S.formatearPorcentaje(l.alicuota)}</span>`, `${l.ley}${sobre}`, `−${S.formatear(l.monto)}`, 'menos');
    })
    .join('');

  const cabeza = inverso
    ? `<p class="pedido">Para cobrar ${S.formatear(monto)} en mano, el bruto tiene que ser</p>
       <p class="cifra num">${S.formatear(r.bruto)}</p>`
    : `<p class="pedido">Te depositan</p>
       <p class="cifra num">${S.formatear(r.neto)}</p>`;

  caja.innerHTML = `
    <div class="recibo-cabeza">
      ${cabeza}
      <p class="resumen">Se va el <strong class="num">${S.formatearPorcentaje(Math.round(r.porcentaje * 10000) / 10000)}</strong> del bruto en descuentos${
        r.topeAplicado ? ', menos que el 17% porque tu sueldo pasa el tope de aportes' : ''
      }.</p>
      ${barra(r)}
    </div>
    <dl class="detalle">
      ${fila('Sueldo bruto', inverso ? 'lo que tenés que pedir' : '', S.formatear(r.bruto), 'bruto')}
      ${lineas}
      ${fila('Total descuentos', '', `−${S.formatear(r.descuentos)}`, 'total')}
      ${fila('Neto a cobrar', '', S.formatear(r.neto), 'neto')}
    </dl>`;
}

function textoDetalle() {
  const { r } = ultimo;
  return [
    `Sueldo bruto: ${S.formatear(r.bruto)}`,
    ...r.lineas.map((l) => `${l.nombre} (${S.formatearPorcentaje(l.alicuota)}): −${S.formatear(l.monto)}`),
    `Neto a cobrar: ${S.formatear(r.neto)}`,
    `(Sin Ganancias. Tope de aportes ${S.TOPE.vigencia}.)`,
  ].join('\n');
}

let timer;
function avisar(texto) {
  $('aviso').textContent = texto;
  clearTimeout(timer);
  timer = setTimeout(() => ($('aviso').textContent = ''), 2200);
}

async function copiar(texto, ok) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(ok);
  } catch {
    avisar('No se pudo copiar desde este navegador.');
  }
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-accion]');
  if (!b) return;
  if (!ultimo) return avisar('Primero cargá un monto.');
  if (b.dataset.accion === 'copiar') copiar(textoDetalle(), 'Detalle copiado.');
  if (b.dataset.accion === 'link') {
    const h = S.aHash({ modo: ultimo.inverso ? 'neto' : 'bruto', monto: ultimo.monto, sindical: ultimo.s });
    history.replaceState(null, '', h);
    copiar(location.href, 'Link copiado.');
  }
});

$('form').addEventListener('input', (ev) => {
  if (ev.target.name !== 'modo') calcular();
});
$('form').addEventListener('change', (ev) => {
  if (ev.target.name === 'modo') {
    // Al cambiar de modo, el resultado anterior pasa a ser la entrada: misma persona, otra pregunta.
    if (ultimo) $('monto').value = aTexto(ev.target.value === 'neto' ? ultimo.r.neto : ultimo.r.bruto);
    aplicarModo();
  }
  calcular();
});
$('form').addEventListener('submit', (ev) => ev.preventDefault());
$('conSindical').addEventListener('change', () => {
  if ($('conSindical').checked) $('sindical').focus();
});

$('tope').textContent = S.formatear(S.TOPE.maxima);
$('norma').textContent = S.TOPE.norma;
$('vigencia').textContent = S.TOPE.vigencia;
cargar();
aplicarModo();
calcular();
