// Propina y cuenta del bar: interfaz. Recalcula en vivo y recuerda la última mesa.
import * as P from './logica.js';

const CLAVE = 'propina:ultimo';
const $ = (id) => document.getElementById(id);

let pct = 10;
let multiplo = 50000;
let ultimoCadaUno = null;
let resultado = null;

// Centavos a texto editable: 123450 -> "1.234,50"
const aTexto = (c) => P.formatear(c).replace('$', '');

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ consumo: $('consumo').value, cubierto: $('cubierto').value, personas: $('personas').value, pct, multiplo }),
    );
  } catch {}
}

function cargar() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(CLAVE));
  } catch {}
  if (!s) {
    // Primera vez: un ejemplo realista para que se vea cómo funciona.
    $('consumo').value = '48.600';
    return;
  }
  $('consumo').value = String(s.consumo ?? '').slice(0, 20);
  $('cubierto').value = String(s.cubierto ?? '').slice(0, 20);
  if (P.parsearPersonas(s.personas)) $('personas').value = String(s.personas);
  if (P.PORCENTAJES.includes(s.pct)) pct = s.pct;
  if (P.MULTIPLOS.includes(s.multiplo)) multiplo = s.multiplo;
}

function marcarSegmentos() {
  document.querySelectorAll('[data-pct]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pct) === pct)));
  document
    .querySelectorAll('[data-multiplo]')
    .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.multiplo) === multiplo)));
}

function calcular() {
  marcarSegmentos();
  guardar();
  const textoConsumo = $('consumo').value.trim();
  const consumo = P.parsearMonto(textoConsumo);
  const cubierto = P.parsearMonto($('cubierto').value) ?? 0;
  const personas = P.parsearPersonas($('personas').value) ?? 1;
  $('errorConsumo').hidden = !textoConsumo || !!consumo;
  resultado = consumo ? P.calcular({ consumo, pct, cubierto, personas, multiplo }) : null;
  render(resultado);
}

function render(r) {
  const t = $('ticket');
  if (!r) {
    t.innerHTML = '<p class="vacio">Escribí el total de la cuenta y acá ves cuánto pone cada uno.</p>';
    ultimoCadaUno = null;
    return;
  }
  const f = P.formatear;
  const solo = r.personas === 1;
  const sobra =
    r.sobra > 0
      ? `<p class="sobra"><span>Sobran<small>Si lo dejan de propina, la propina queda en ${P.formatearPct(r.pctFinal)} (${f(r.propinaFinal)}).</small></span><strong>${f(r.sobra)}</strong></p>`
      : '';
  const lineas = [
    ['Consumo', f(r.consumo)],
    [`Propina ${P.formatearPct(r.pct)}`, f(r.propina)],
    r.cubiertoTotal ? [`Cubierto ${r.personas} × ${f(r.cubierto)}`, f(r.cubiertoTotal)] : null,
  ].filter(Boolean);
  const exacto = Math.round(r.exacto);
  t.innerHTML = `
    <p class="pone">${solo ? 'Pagás' : 'Cada uno pone'}</p>
    <strong class="pone-monto" id="poneMonto">${f(r.cadaUno)}</strong>
    <p class="juntan">${solo ? `La cuenta da ${f(r.total)}.` : `Entre ${r.personas} juntan ${f(r.juntan)}.`}</p>
    ${sobra}
    <ul class="lineas">
      ${lineas.map(([a, b]) => `<li><span>${a}</span><span>${b}</span></li>`).join('')}
      <li class="total-linea"><span>Total a pagar</span><span>${f(r.total)}</span></li>
      ${solo ? '' : `<li><span>Exacto por persona</span><span>${f(exacto)}</span></li>`}
    </ul>
    <button type="button" class="boton" data-accion="copiar">Copiar para el grupo</button>`;
  if (ultimoCadaUno !== null && ultimoCadaUno !== r.cadaUno) $('poneMonto').classList.add('imprime');
  ultimoCadaUno = r.cadaUno;
}

let avisoT;
function avisar(txt) {
  const a = $('aviso');
  a.textContent = txt;
  a.hidden = false;
  clearTimeout(avisoT);
  avisoT = setTimeout(() => (a.hidden = true), 2200);
}

async function copiar() {
  if (!resultado) return;
  try {
    await navigator.clipboard.writeText(P.resumenTexto(resultado));
    avisar('Copiado. Pegalo en el grupo.');
  } catch {
    avisar('No se pudo copiar en este navegador.');
  }
}

function cambiarPersonas(d) {
  const n = P.parsearPersonas($('personas').value) ?? 1;
  $('personas').value = String(Math.min(99, Math.max(1, n + d)));
  calcular();
}

// Prolijar montos al salir del campo: "48600" -> "48.600"
function prolijar(id) {
  const c = P.parsearMonto($(id).value);
  if (c) $(id).value = aTexto(c);
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.pct !== undefined) {
    pct = Number(b.dataset.pct);
    calcular();
  } else if (b.dataset.multiplo !== undefined) {
    multiplo = Number(b.dataset.multiplo);
    calcular();
  } else if (b.dataset.accion === 'menos') cambiarPersonas(-1);
  else if (b.dataset.accion === 'mas') cambiarPersonas(1);
  else if (b.dataset.accion === 'copiar') copiar();
});

$('form').addEventListener('input', calcular);
$('form').addEventListener('submit', (ev) => ev.preventDefault());
['consumo', 'cubierto'].forEach((id) => $(id).addEventListener('blur', () => prolijar(id)));
$('personas').addEventListener('blur', () => {
  if (!P.parsearPersonas($('personas').value)) $('personas').value = '1';
  calcular();
});

cargar();
calcular();
