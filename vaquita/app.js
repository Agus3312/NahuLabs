// Vaquita: interfaz. Estado en localStorage; se comparte por link (#d=...).
import * as V from './logica.js';

const CLAVE = 'vaquita:estado';
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nuevoId = () => (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/-/g, '').slice(0, 10);

let E = V.vacio();
let entreSel = new Set(); // personas tildadas en el formulario de gasto
let entreTocado = false; // si el usuario cambió la selección a mano

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(E));
  } catch {}
}

function cargar() {
  const h = new URLSearchParams(location.hash.slice(1)).get('d');
  if (h) {
    const d = V.decodificar(h, () => nuevoId());
    history.replaceState(null, '', location.pathname + location.search);
    if (d) {
      E = d;
      guardar();
      avisar('Vaquita cargada desde el link');
      return;
    }
  }
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    if (s && Array.isArray(s.personas) && Array.isArray(s.gastos)) E = { ...V.vacio(), ...s };
  } catch {}
}

let avisoT;
function avisar(txt) {
  const a = $('aviso');
  a.textContent = txt;
  a.hidden = false;
  clearTimeout(avisoT);
  avisoT = setTimeout(() => (a.hidden = true), 2200);
}

function actualizar() {
  guardar();
  render();
}

// ---------- render ----------

function render() {
  const n = E.personas.length;
  const t = V.total(E);
  if (document.activeElement !== $('titulo')) $('titulo').value = E.titulo;
  $('total').textContent = V.formatear(t);
  $('porPersona').textContent = n && t ? V.formatear(Math.round(t / n)) : '—';

  $('personas').innerHTML = E.personas
    .map(
      (p) =>
        `<li class="chip"><span>${esc(p.nombre)}</span><button type="button" class="chip-x" data-accion="quitar-persona" data-id="${p.id}" aria-label="Quitar a ${esc(p.nombre)}">×</button></li>`,
    )
    .join('');

  // Formulario de gasto
  const pocas = n < 2;
  $('formGasto').hidden = pocas;
  $('faltanPersonas').hidden = !pocas;
  const sel = $('pagador');
  const previo = sel.value;
  sel.innerHTML = E.personas.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('');
  if (E.personas.some((p) => p.id === previo)) sel.value = previo;
  const vivos = new Set(E.personas.map((p) => p.id));
  entreSel = entreTocado ? new Set([...entreSel].filter((x) => vivos.has(x))) : vivos;
  $('entre').innerHTML = E.personas
    .map(
      (p) =>
        `<button type="button" class="chip chip-boton" data-accion="entre" data-id="${p.id}" aria-pressed="${entreSel.has(p.id)}">${esc(p.nombre)}</button>`,
    )
    .join('');

  // Transferencias
  const tr = V.transferencias(E);
  $('transferencias').innerHTML = !E.gastos.length
    ? '<li class="vacio">Cargá gastos y acá aparece quién le paga a quién.</li>'
    : !tr.length
      ? '<li class="vacio">✅ Están todos a mano.</li>'
      : tr
          .map(
            (x) =>
              `<li class="transferencia"><span class="quien">${esc(V.nombreDe(E, x.de))}</span><span class="flecha" aria-label="le paga a">→</span><span class="quien">${esc(V.nombreDe(E, x.a))}</span><strong class="cuanto">${V.formatear(x.monto)}</strong></li>`,
          )
          .join('');

  const b = V.balances(E);
  $('saldos').innerHTML = E.personas
    .map((p) => {
      const s = b[p.id];
      const clase = s.saldo > 0 ? 'pos' : s.saldo < 0 ? 'neg' : '';
      const txt = s.saldo > 0 ? `le deben ${V.formatear(s.saldo)}` : s.saldo < 0 ? `debe ${V.formatear(-s.saldo)}` : 'a mano';
      return `<li><span>${esc(p.nombre)}</span><small>puso ${V.formatear(s.pago)} · consumió ${V.formatear(s.consumo)}</small><strong class="${clase}">${txt}</strong></li>`;
    })
    .join('');

  $('gastos').innerHTML = E.gastos.length
    ? [...E.gastos]
        .reverse()
        .map((g) => {
          const entre = g.entre.length === n ? 'todos' : g.entre.map((x) => V.nombreDe(E, x)).join(', ');
          return `<li class="gasto"><div><strong>${esc(g.descripcion)}</strong><small>Pagó ${esc(V.nombreDe(E, g.pagador))} · entre ${esc(entre)}</small></div><span class="gasto-monto">${V.formatear(g.monto)}</span><button type="button" class="chip-x" data-accion="quitar-gasto" data-id="${g.id}" aria-label="Borrar ${esc(g.descripcion)}">×</button></li>`;
        })
        .join('')
    : '<li class="vacio">Todavía no hay gastos.</li>';

  document.querySelectorAll('[data-accion="copiar"],[data-accion="link"]').forEach((b) => (b.disabled = !E.gastos.length));
}

// ---------- acciones ----------

async function copiar(texto, ok) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(ok);
  } catch {
    prompt('Copiá esto:', texto);
  }
}

const acciones = {
  'quitar-persona'(id) {
    const tiene = E.gastos.some((g) => g.pagador === id || g.entre.includes(id));
    if (tiene && !confirm(`¿Quitar a ${V.nombreDe(E, id)}? Se borran los gastos que pagó y se lo saca de los repartos.`)) return;
    E = V.quitarPersona(E, id);
    actualizar();
  },
  'quitar-gasto'(id) {
    E = V.quitarGasto(E, id);
    actualizar();
    avisar('Gasto borrado');
  },
  entre(id) {
    entreTocado = true;
    entreSel.has(id) ? entreSel.delete(id) : entreSel.add(id);
    render();
  },
  todos() {
    entreTocado = false;
    render();
  },
  nueva() {
    if ((E.personas.length || E.gastos.length) && !confirm('¿Empezar una vaquita nueva? Se borra la actual.')) return;
    E = V.vacio();
    entreTocado = false;
    actualizar();
    $('nombre').focus();
  },
  copiar() {
    copiar(V.resumenTexto(E), 'Resumen copiado. ¡Pegalo en el grupo!');
  },
  async link() {
    const url = `${location.origin}${location.pathname}#d=${V.codificar(E)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: E.titulo || 'Vaquita', text: 'Así quedan las cuentas:', url });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
      }
    }
    copiar(url, 'Link copiado');
  },
};

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-accion]');
  if (!b || b.tagName === 'FORM') return;
  acciones[b.dataset.accion]?.(b.dataset.id);
});

$('formPersona').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const inp = $('nombre');
  const antes = E.personas.length;
  E = V.agregarPersona(E, { id: nuevoId(), nombre: inp.value });
  if (E.personas.length === antes) {
    if (inp.value.trim()) avisar('Ese nombre ya está');
    return;
  }
  inp.value = '';
  actualizar();
  inp.focus();
});

$('formGasto').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const monto = V.parsearMonto($('monto').value);
  if (!monto) {
    avisar('Poné un monto válido');
    $('monto').focus();
    return;
  }
  if (!entreSel.size) {
    avisar('Elegí entre quiénes se divide');
    return;
  }
  const antes = E.gastos.length;
  E = V.agregarGasto(E, {
    id: nuevoId(),
    descripcion: $('descripcion').value,
    monto,
    pagador: $('pagador').value,
    entre: [...entreSel],
  });
  if (E.gastos.length === antes) return;
  $('descripcion').value = '';
  $('monto').value = '';
  entreTocado = false;
  actualizar();
  avisar(`Agregado: ${V.formatear(monto)}`);
  $('descripcion').focus();
});

$('titulo').addEventListener('input', (ev) => {
  E.titulo = ev.target.value.slice(0, 40);
  guardar();
});

cargar();
render();
