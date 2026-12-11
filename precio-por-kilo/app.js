// Precio por kilo: interfaz. Recalcula en vivo y recuerda las opciones cargadas.
import * as P from './logica.js';

const CLAVE = 'precio-por-kilo:opciones';
const $ = (id) => document.getElementById(id);
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const MAX = 8;

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const nueva = (datos = {}) => ({
  id: Math.random().toString(36).slice(2, 9),
  nombre: '',
  precio: '',
  contenido: '',
  unidad: 'g',
  packs: '1',
  ...datos,
});

const EJEMPLO = () => [
  nueva({ nombre: 'Paquete de 500 g', precio: '2.800', contenido: '500', unidad: 'g', packs: '1' }),
  nueva({ nombre: 'Paquete de 1 kg', precio: '5.200', contenido: '1', unidad: 'kg', packs: '1' }),
  nueva({ nombre: 'Promo 3 × 500 g', precio: '7.500', contenido: '500', unidad: 'g', packs: '3' }),
];

let opciones = [];
let esEjemplo = false;

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ opciones, esEjemplo }));
  } catch {}
}

function cargar() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (s && Array.isArray(s.opciones) && s.opciones.length) {
      opciones = s.opciones
        .slice(0, MAX)
        .map((o) => nueva({
          nombre: String(o.nombre ?? '').slice(0, 40),
          precio: String(o.precio ?? ''),
          contenido: String(o.contenido ?? ''),
          unidad: P.UNIDADES[o.unidad] ? o.unidad : 'g',
          packs: String(o.packs ?? '1'),
        }));
      esEjemplo = !!s.esEjemplo;
      return;
    }
  } catch {}
  opciones = EJEMPLO();
  esEjemplo = true;
}

const letra = (i) => LETRAS[i] ?? '?';
const nombrar = (o) => {
  const i = opciones.findIndex((x) => x.id === o.id);
  return o.nombre?.trim() || `Opción ${letra(i)}`;
};

function aCalculo(o) {
  return {
    id: o.id,
    nombre: o.nombre,
    precio: P.parsearMonto(o.precio),
    contenido: P.parsearCantidad(o.contenido),
    unidad: o.unidad,
    packs: P.parsearPacks(o.packs),
  };
}

function renderOpciones() {
  const unidades = Object.keys(P.UNIDADES)
    .map((u) => `<option value="${u}">${u === 'un' ? 'unidades' : u}</option>`)
    .join('');
  $('opciones').innerHTML = opciones
    .map((o, i) => {
      const L = letra(i);
      return `<li class="opcion" data-id="${o.id}">
        <div class="opcion-cabeza">
          <span class="letra" aria-hidden="true">${L}</span>
          <label class="sr" for="n-${o.id}">Nombre de la opción ${L}</label>
          <input id="n-${o.id}" class="nombre" data-campo="nombre" type="text" maxlength="40" placeholder="Opción ${L} (marca, tamaño…)" value="${esc(o.nombre)}">
          ${opciones.length > 2 ? `<button type="button" class="quitar" data-accion="quitar" aria-label="Quitar opción ${L}">×</button>` : ''}
        </div>
        <div class="frase">
          <label class="campo campo-packs"><span>Paquetes</span>
            <input data-campo="packs" type="text" inputmode="numeric" value="${esc(o.packs)}" aria-label="Cantidad de paquetes de la opción ${L}"></label>
          <span class="por" aria-hidden="true">×</span>
          <label class="campo campo-contenido"><span>Contenido de cada uno</span>
            <input data-campo="contenido" type="text" inputmode="decimal" placeholder="500" value="${esc(o.contenido)}" aria-label="Contenido de cada paquete de la opción ${L}"></label>
          <label class="campo campo-unidad"><span class="sr">Unidad</span>
            <select data-campo="unidad" aria-label="Unidad de la opción ${L}">${unidades}</select></label>
        </div>
        <label class="campo campo-precio"><span>Pagás en total</span>
          <span class="con-signo"><span aria-hidden="true">$</span><input data-campo="precio" type="text" inputmode="decimal" placeholder="0" value="${esc(o.precio)}" aria-label="Precio total de la opción ${L}"></span></label>
        <p class="estado" id="e-${o.id}"></p>
      </li>`;
    })
    .join('');
  opciones.forEach((o) => {
    const sel = document.querySelector(`[data-id="${o.id}"] select`);
    if (sel) sel.value = o.unidad;
  });
  document.querySelector('[data-accion="agregar"]').hidden = opciones.length >= MAX;
}

function filaRanking(it, g) {
  const b = P.BASE[g.dim];
  const extra = it.masBarata
    ? '<span class="marca marca-barata">la más barata</span>'
    : `<span class="marca${it.masCara ? ' marca-cara' : ''}">+${P.formatearPorcentaje(it.sobreMin)}</span>`;
  return `<li class="fila${it.masBarata ? ' es-barata' : ''}">
    <span class="fila-letra" aria-hidden="true">${letra(opciones.findIndex((x) => x.id === it.id))}</span>
    <span class="fila-nombre">${esc(nombrar(it))}</span>
    <span class="fila-precio">${P.formatearPorBase(it.ppu)}<small>/${b.sufijo}</small></span>
    ${extra}
    <span class="barra" aria-hidden="true"><span style="width:${Math.max(4, Math.round(it.relativo * 100))}%"></span></span>
  </li>`;
}

function renderGrupo(g, principal) {
  const b = P.BASE[g.dim];
  const top = g.ranking[0];
  const cara = g.ranking[g.ranking.length - 1];
  const empate = g.ranking.length > 1 && !g.ahorro;
  let ahorro = '';
  if (g.ahorro) {
    const cant = cara.cantidad;
    const cantTxt =
      g.dim === 'unidad' ? `${String(+cant.toFixed(2)).replace('.', ',')} unidades` : cant < 1 ? `${Math.round(cant * 1000)} ${g.dim === 'masa' ? 'g' : 'ml'}` : `${String(+cant.toFixed(3)).replace('.', ',')} ${b.sufijo}`;
    ahorro = `<p class="ahorro">Pagás <strong>${P.formatearPorcentaje(g.ahorro.porcentaje)} menos</strong> que con ${esc(nombrar(cara))}: ${P.formatearPorBase(g.ahorro.porBase)} menos por ${b.nombre}. Por ${cantTxt}, son <strong>${P.formatear(g.ahorro.enLaCantidadDeLaCara)}</strong> que te quedan en el bolsillo.</p>`;
  } else if (empate) {
    ahorro = '<p class="ahorro">Salen lo mismo: elegí la que te resulte más cómoda.</p>';
  } else {
    ahorro = '<p class="ahorro">Cargá otra presentación para comparar.</p>';
  }
  if (!principal) {
    return `<div class="grupo-extra">
      <h3>En ${b.nombre === 'unidad' ? 'unidades' : b.nombre + 's'} (no se compara con lo de arriba)</h3>
      <ol class="ranking">${g.ranking.map((it) => filaRanking(it, g)).join('')}</ol>
    </div>`;
  }
  return `<div class="cartel">
      <p class="cartel-rotulo">${empate ? 'Empatan' : g.ranking.length > 1 ? 'Sale más barata' : 'Precio por ' + b.nombre}</p>
      <p class="cartel-nombre">${esc(nombrar(top))}</p>
      <p class="cartel-precio">${P.formatearPorBase(top.ppu)}<span class="cartel-base">por ${b.nombre}</span></p>
      ${ahorro}
    </div>
    ${g.ranking.length > 1 ? `<ol class="ranking" aria-label="Ranking por precio por ${b.nombre}">${g.ranking.map((it) => filaRanking(it, g)).join('')}</ol>` : ''}`;
}

let ultimo = null;

function calcular() {
  const datos = opciones.map(aCalculo);
  const r = P.comparar(datos);
  ultimo = r;

  // Estado de cada opción, al lado de sus campos.
  const pos = new Map();
  r.grupos.forEach((g, gi) => g.ranking.forEach((it) => pos.set(it.id, { it, g, gi })));
  datos.forEach((d) => {
    const el = $(`e-${d.id}`);
    if (!el) return;
    const p = pos.get(d.id);
    if (p) {
      const b = P.BASE[p.g.dim];
      const tag = p.it.masBarata && p.g.ranking.length > 1 ? ' <span class="marca marca-barata">la más barata</span>' : '';
      el.innerHTML = `${P.formatearPorBase(p.it.ppu)} el ${b.nombre}${tag}`;
      el.className = 'estado';
    } else {
      const falta = [];
      if (d.packs === null) falta.push('una cantidad de paquetes entera');
      if (d.contenido === null) falta.push('el contenido');
      if (d.precio === null) falta.push('el precio');
      el.textContent = `Falta ${falta.join(' y ')}.`;
      el.className = 'estado estado-falta';
    }
  });

  const res = $('resultado');
  if (!r.grupos.length) {
    res.innerHTML = '<div class="cartel cartel-vacio"><p class="cartel-rotulo">Todavía nada</p><p class="ahorro">Cargá el precio y el contenido de al menos dos presentaciones y te digo cuál conviene.</p></div>';
  } else {
    res.innerHTML =
      r.grupos.map((g, i) => renderGrupo(g, i === 0)).join('') +
      (r.grupos.some((g) => g.ranking.length > 1) ? '<button type="button" class="boton-copiar" data-accion="copiar">Copiar comparación</button>' : '');
  }
  $('notaEjemplo').hidden = !esEjemplo;
}

let tAviso;
function avisar(txt) {
  const a = $('aviso');
  a.textContent = txt;
  a.hidden = false;
  clearTimeout(tAviso);
  tAviso = setTimeout(() => (a.hidden = true), 2000);
}

document.addEventListener('input', (ev) => {
  const campo = ev.target.dataset?.campo;
  const li = ev.target.closest('[data-id]');
  if (!campo || !li) return;
  const o = opciones.find((x) => x.id === li.dataset.id);
  if (!o) return;
  o[campo] = ev.target.value;
  esEjemplo = false;
  guardar();
  calcular();
});

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-accion]');
  if (!b) return;
  const accion = b.dataset.accion;
  if (accion === 'agregar' && opciones.length < MAX) {
    opciones.push(nueva());
    esEjemplo = false;
    renderOpciones();
    guardar();
    calcular();
    document.querySelector(`[data-id="${opciones.at(-1).id}"] [data-campo="packs"]`)?.closest('.opcion').querySelector('[data-campo="contenido"]').focus();
  } else if (accion === 'quitar') {
    const id = b.closest('[data-id]').dataset.id;
    opciones = opciones.filter((x) => x.id !== id);
    esEjemplo = false;
    renderOpciones();
    guardar();
    calcular();
  } else if (accion === 'vaciar') {
    opciones = [nueva(), nueva()];
    esEjemplo = false;
    renderOpciones();
    guardar();
    calcular();
    document.querySelector('[data-campo="contenido"]')?.focus();
  } else if (accion === 'copiar' && ultimo) {
    const txt = P.resumen(ultimo, nombrar);
    try {
      await navigator.clipboard.writeText(txt);
      avisar('Comparación copiada');
    } catch {
      avisar('No se pudo copiar');
    }
  }
});

cargar();
renderOpciones();
calcular();
