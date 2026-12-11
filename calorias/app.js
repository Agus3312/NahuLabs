// Calorías y peso: interfaz. Recalcula en vivo y recuerda la última consulta.
import * as K from './logica.js';

const CLAVE = 'calorias:ultimo';
const $ = (id) => document.getElementById(id);
const form = $('form');
let actividad = 'ligera';

const radio = (nombre) => form.ownerDocument.querySelector(`input[name="${nombre}"]:checked`)?.value;
const marcar = (nombre, valor) => {
  const el = document.querySelector(`input[name="${nombre}"][value="${valor}"]`);
  if (el) el.checked = true;
};
const n0 = (n) => K.formatearNumero(n);
const n1 = (n) => K.formatearNumero(n, 1);

function guardar() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({
        sexo: radio('sexo'),
        edad: $('edad').value,
        altura: $('altura').value,
        peso: $('peso').value,
        actividad,
        objetivo: radio('objetivo'),
      }),
    );
  } catch {}
}

function cargar() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (!s) return;
    if (s.sexo) marcar('sexo', s.sexo);
    if (s.objetivo) marcar('objetivo', s.objetivo);
    for (const k of ['edad', 'altura', 'peso']) if (typeof s[k] === 'string') $(k).value = s[k];
    if (K.ACTIVIDADES.some((a) => a.clave === s.actividad)) actividad = s.actividad;
  } catch {}
}

function renderActividad() {
  $('opcionesActividad').innerHTML = K.ACTIVIDADES.map(
    (a) =>
      `<button type="button" class="chip" data-actividad="${a.clave}" aria-pressed="${a.clave === actividad}">${a.nombre}</button>`,
  ).join('');
  const a = K.ACTIVIDADES.find((x) => x.clave === actividad);
  $('detalleActividad').textContent = `${a.detalle}. Multiplica tu basal por ${K.formatearNumero(a.factor, a.factor * 100 % 10 ? 3 : 2).replace(/0$/, '')}.`;
}

function textoObjetivo(r, objetivo) {
  const o = r.objetivos;
  if (objetivo === 'bajar') {
    if (r.categoria.clave === 'bajo')
      return `Con un IMC de ${n1(r.imc)} bajar de peso no suele recomendarse. Si es lo que buscás, charlalo antes con un profesional.`;
    if (o.topeBasal)
      return `Tu gasto ya está cerca de tu basal, así que el recorte queda en ${n0(o.deficit)} kcal para no comer por debajo de ${n0(r.tmb)}. Mejor sumar movimiento que recortar más.`;
    return `Tu gasto (${n0(r.gasto)}) menos ${n0(o.deficit)} kcal. Es un ritmo tranquilo: alrededor de medio kilo por semana, que se sostiene mejor que una dieta estricta.`;
  }
  if (objetivo === 'subir')
    return `Tu gasto (${n0(r.gasto)}) más ${n0(K.SUPERAVIT_KCAL)} kcal. Sumado a ejercicios de fuerza, ayuda a que lo que subas sea más músculo.`;
  return 'Lo que gastás en un día típico. Comiendo cerca de esto, tu peso tiende a mantenerse.';
}

function render() {
  const datos = {
    sexo: radio('sexo'),
    edad: K.parsearNumero($('edad').value),
    altura: K.parsearNumero($('altura').value),
    peso: K.parsearNumero($('peso').value),
    actividad,
  };
  const objetivo = radio('objetivo') || 'mantener';
  const r = K.calcular(datos);
  guardar();

  for (const k of ['edad', 'altura', 'peso']) $(k).setAttribute('aria-invalid', r.errores?.[k] ? 'true' : 'false');
  const err = $('errores');
  if (r.errores) {
    err.hidden = false;
    err.textContent = Object.values(r.errores).join(' ');
    $('resultado').classList.add('apagado');
    $('cifra').innerHTML = '<p class="vacio">Completá edad, altura y peso para ver tus calorías.</p>';
    $('base').innerHTML = '';
    $('seccionImc').innerHTML = '';
    $('seccionImc').hidden = true;
    return;
  }
  err.hidden = true;
  $('resultado').classList.remove('apagado');
  $('seccionImc').hidden = false;

  const kcal = r.objetivos[objetivo];
  $('cifra').innerHTML = `
    <p class="numero"><strong>${n0(kcal)}</strong> <span>kcal por día</span></p>
    <p class="explica">${textoObjetivo(r, objetivo)}</p>`;
  $('base').innerHTML = `
    <div><dt>Metabolismo basal</dt><dd>${n0(r.tmb)} kcal</dd></div>
    <div><dt>Gasto con tu actividad</dt><dd>${n0(r.gasto)} kcal</dd></div>`;

  const pos = K.posicionEnRegla(r.imc) * 100;
  const tramos = K.CATEGORIAS.map((c) => {
    const ini = K.posicionEnRegla(Math.max(c.min, K.REGLA.min)) * 100;
    const fin = K.posicionEnRegla(Math.min(c.max, K.REGLA.max)) * 100;
    return `<span class="tramo t-${c.clave}${c === r.categoria ? ' activo' : ''}" style="left:${ini}%;width:${fin - ini}%"></span>`;
  }).join('');
  const marcas = [18.5, 25, 30, 35, 40]
    .map((v) => `<span class="marca" style="left:${K.posicionEnRegla(v) * 100}%">${n1(v).replace(',0', '')}</span>`)
    .join('');
  const s = r.saludable;
  $('seccionImc').innerHTML = `
    <div class="imc-cabeza">
      <p class="imc-valor">IMC <strong>${n1(r.imc)}</strong></p>
      <p class="imc-cat">${r.categoria.nombre}</p>
    </div>
    <div class="regla" role="img" aria-label="Tu IMC de ${n1(r.imc)} en la escala de la OMS: ${r.categoria.nombre}">
      <div class="cinta">${tramos}</div>
      <span class="puntero" style="left:${pos}%"></span>
      <div class="marcas" aria-hidden="true">${marcas}</div>
    </div>
    <p class="leve">Para ${n0(datos.altura)} cm, el rango que la OMS considera normal (IMC 18,5 a 24,9) va de ${n1(s.min)} a ${n1(s.max)} kg. El IMC no distingue músculo de grasa: es una referencia, no un diagnóstico.</p>`;
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-actividad]');
  if (!b) return;
  actividad = b.dataset.actividad;
  renderActividad();
  render();
});
form.addEventListener('input', render);
form.addEventListener('submit', (ev) => ev.preventDefault());
$('grupoObjetivo').addEventListener('change', render);

cargar();
renderActividad();
render();
