// Contador virtual de Monopoly: pantallas, hojas, sincronización y animaciones.
import * as L from './logica.js';
import { crearRed } from './red.js';
import qrcode from './vendor/qrcode.mjs';

const $app = document.getElementById('app');
const $hoja = document.getElementById('hoja');
const $hojaTitulo = document.getElementById('hoja-titulo');
const $hojaCuerpo = document.getElementById('hoja-cuerpo');
const $escena = document.getElementById('escena');
const $aviso = document.getElementById('aviso');

const params = new URLSearchParams(location.search);
const LOCAL = params.get('local') === '1';
const REDUCIR = matchMedia('(prefers-reduced-motion: reduce)').matches;

const S = {
  codigo: null,
  yo: null,
  mesa: params.get('mesa') === '1',
  estado: null,
  version: 0,
  visto: 0,
  ocupado: false,
  conexion: 'reconectando',
  verTodo: false,
};
let red = null;
let desuscribir = null;
let hojaActual = null; // { tipo, ...datos } para re-render

// ---------- utilidades ----------

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (n) => L.formatear(n);
const corto = (n) => (n >= 1000 ? `${n / 1000}k` : String(n));

function nuevoId() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, '').slice(0, 12);
}

// En modo ?local=1 la identidad y los recientes van por pestaña, para probar varios jugadores en una compu.
const almacen = () => (LOCAL ? sessionStorage : localStorage);
function guardarLocal(k, v) {
  try {
    if (v === null) almacen().removeItem(k);
    else almacen().setItem(k, JSON.stringify(v));
  } catch {}
}
function leerLocal(k, def = null) {
  try {
    return JSON.parse(almacen().getItem(k)) ?? def;
  } catch {
    return def;
  }
}
const claveYo = (c) => `monopoly:yo:${c}`;

function recordarPartida(codigo, nombre) {
  const lista = leerLocal('monopoly:recientes', []).filter((r) => r.codigo !== codigo);
  lista.unshift({ codigo, nombre, ts: Date.now() });
  guardarLocal('monopoly:recientes', lista.slice(0, 5));
}

let avisoTimer;
function avisar(texto, tipo = 'info') {
  $aviso.textContent = texto;
  $aviso.className = `aviso aviso-${tipo}`;
  $aviso.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => ($aviso.hidden = true), tipo === 'error' ? 4200 : 2600);
}

function vibrar(p) {
  try {
    navigator.vibrate?.(p);
  } catch {}
}

// Sonido de caja registradora sintetizado (sin archivos).
let audio;
function desbloquearAudio() {
  if (!audio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) audio = new C();
  }
  if (audio?.state === 'suspended') audio.resume();
}
function sonar(tipo) {
  if (!audio || audio.state !== 'running') return;
  const t0 = audio.currentTime;
  const notas = tipo === 'recibe' ? [[1318, 0], [1760, 0.09], [2637, 0.18]] : [[660, 0], [440, 0.08]];
  for (const [f, dt] of notas) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + dt);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + dt + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.35);
    o.connect(g).connect(audio.destination);
    o.start(t0 + dt);
    o.stop(t0 + dt + 0.4);
  }
}

// ---------- datos de cuentas ----------

function yoJugador() {
  return S.estado && S.yo ? L.jugador(S.estado, S.yo) : null;
}

function infoCuenta(id) {
  if (id === L.BANCO) return { nombre: 'Banco', color: '#1f6f4a', icono: '🏦' };
  if (id === L.POZO) return { nombre: 'Pozo', color: '#c98a1b', icono: '🅿️' };
  const j = L.jugador(S.estado, id);
  return { nombre: j?.nombre ?? '¿?', color: j?.color ?? '#888', icono: (j?.nombre ?? '?').charAt(0).toUpperCase() };
}

function avatar(id, clase = '') {
  const c = infoCuenta(id);
  return `<span class="avatar ${clase}" style="--c:${c.color}" aria-hidden="true">${esc(c.icono)}</span>`;
}

function billeteHTML(d, extra = '') {
  return `<span class="billete b-${d}" ${extra}><span class="billete-valor">${corto(d)}</span></span>`;
}

// ---------- red y sincronización ----------

async function ejecutar(op, { exito } = {}) {
  if (S.ocupado) return false;
  S.ocupado = true;
  document.body.classList.add('ocupado');
  try {
    for (let intento = 0; intento < 6; intento++) {
      if (S.estado?.terminada) throw new Error('La partida ya terminó');
      const nuevo = op(S.estado); // puede lanzar Error con mensaje para el usuario
      const v = await red.guardar(S.codigo, S.version, nuevo);
      if (v) {
        aplicar({ estado: nuevo, version: v });
        if (exito) avisar(exito, 'ok');
        return true;
      }
      const fila = await red.cargar(S.codigo); // otro jugador escribió antes: recargo y reintento
      if (fila) aplicar(fila);
    }
    throw new Error('Mucha gente tocando a la vez; probá de nuevo');
  } catch (e) {
    avisar(e.message || 'Algo salió mal', 'error');
    vibrar([30, 40, 30]);
    return false;
  } finally {
    S.ocupado = false;
    document.body.classList.remove('ocupado');
  }
}

function aplicar({ estado, version }) {
  if (!estado || version <= S.version) return;
  const primera = !S.estado;
  S.estado = estado;
  S.version = version;
  if (primera) S.visto = estado.sec || 0;
  const nuevos = (estado.movs || []).filter((m) => m.id > S.visto);
  S.visto = Math.max(S.visto, estado.sec || 0);
  render();
  if (hojaActual) renderHoja();
  for (const m of nuevos) encolarAnimacion(m);
}

async function conectar(codigo) {
  S.codigo = codigo;
  S.yo = leerLocal(claveYo(codigo));
  const fila = await red.cargar(codigo);
  if (!fila) {
    guardarLocal(claveYo(codigo), null);
    throw new Error(`No existe la partida ${codigo} (o ya terminó)`);
  }
  S.estado = null;
  S.version = 0;
  aplicar(fila);
  if (S.yo && !L.jugador(S.estado, S.yo)) {
    S.yo = null;
    guardarLocal(claveYo(codigo), null);
  }
  desuscribir?.();
  desuscribir = red.suscribir(codigo, aplicar, (c) => {
    const antes = S.conexion;
    S.conexion = c;
    if (c === 'ok' && antes !== 'ok') refrescar();
    pintarConexion();
  });
  render();
}

async function refrescar() {
  if (!S.codigo) return;
  try {
    const fila = await red.cargar(S.codigo);
    if (fila) aplicar(fila);
  } catch {}
}

document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refrescar());
setInterval(() => S.conexion !== 'ok' && document.visibilityState === 'visible' && refrescar(), 8000);

function pintarConexion() {
  const p = document.querySelector('.conexion');
  if (!p) return;
  p.dataset.estado = S.conexion;
  p.title = S.conexion === 'ok' ? 'En vivo' : 'Reconectando…';
}

function irA(codigo, extra = {}) {
  const u = new URL(location.href);
  u.search = '';
  if (codigo) u.searchParams.set('p', codigo);
  for (const [k, v] of Object.entries(extra)) if (v) u.searchParams.set(k, v);
  if (LOCAL) u.searchParams.set('local', '1');
  history.replaceState(null, '', u);
}

// ---------- pantallas ----------

function render() {
  if (!S.codigo || !S.estado) return renderInicio();
  if (S.estado.terminada) return renderFinal();
  if (S.mesa) return renderMesa();
  if (!yoJugador()) return renderUnirse();
  renderJuego();
}

function marcaHTML() {
  return `<a class="marca" href="../#hobbies" aria-label="Volver a NahuLabs"><span class="marca-logo" aria-hidden="true"></span>NahuLabs</a>`;
}

function renderInicio(error = '') {
  const recientes = leerLocal('monopoly:recientes', []);
  $app.innerHTML = `
    <div class="portada">
      ${marcaHTML()}
      <div class="portada-billetes" aria-hidden="true">${[5000, 1000, 500, 200, 100].map((d) => billeteHTML(d)).join('')}</div>
      <h1>Contador de Monopoly</h1>
      <p class="bajada">Los billetes de tu Monopoly de mesa, en el celular de cada uno y en tiempo real.</p>
      ${error ? `<p class="error-linea">${esc(error)}</p>` : ''}
      <form class="caja" data-form="crear">
        <h2>Nueva partida</h2>
        <label class="campo"><span>Tu nombre</span><input name="nombre" maxlength="18" autocomplete="nickname" placeholder="Ej: Agus" required></label>
        <label class="interruptor"><input type="checkbox" name="pozo" checked><span>Pozo del estacionamiento libre</span></label>
        <button class="boton boton-principal" type="submit">Crear partida</button>
        <p class="nota">Cada jugador arranca con ${$(L.total(L.INICIAL))}. Salida: ${$(L.SALIDA)}.</p>
      </form>
      <form class="caja" data-form="codigo">
        <h2>Unirme a una partida</h2>
        <label class="campo"><span>Código</span><input name="codigo" maxlength="5" autocapitalize="characters" autocomplete="off" placeholder="ABCDE" required pattern="[A-Za-z0-9]{5}"></label>
        <div class="fila-botones">
          <button class="boton" type="submit">Entrar</button>
          <button class="boton boton-suave" type="submit" data-mesa="1">Modo mesa</button>
        </div>
      </form>
      ${
        recientes.length
          ? `<div class="caja"><h2>Seguir jugando</h2>${recientes
              .map(
                (r) =>
                  `<button type="button" class="fila-reciente" data-accion="reciente" data-codigo="${esc(r.codigo)}"><b>${esc(r.codigo)}</b><span>como ${esc(r.nombre)}</span><span aria-hidden="true">›</span></button>`
              )
              .join('')}</div>`
          : ''
      }
    </div>`;
}

function renderUnirse() {
  const e = S.estado;
  const libres = e.jugadores;
  $app.innerHTML = `
    <div class="portada">
      ${marcaHTML()}
      <h1>Partida ${esc(S.codigo)}</h1>
      <p class="bajada">${e.jugadores.length ? `${e.jugadores.length} jugando` : 'Todavía no hay nadie'}</p>
      ${
        libres.length
          ? `<div class="caja"><h2>¿Ya estabas? Elegí quién sos</h2><div class="lista-jugadores">${libres
              .map(
                (j) =>
                  `<button type="button" class="fila-jugador" data-accion="soy" data-id="${esc(j.id)}">${avatar(j.id)}<span class="fila-nombre">${esc(j.nombre)}</span><span class="fila-saldo">${$(L.total(j.billetes))}</span></button>`
              )
              .join('')}</div></div>`
          : ''
      }
      <form class="caja" data-form="unirse">
        <h2>Sumarme como jugador nuevo</h2>
        <label class="campo"><span>Tu nombre</span><input name="nombre" maxlength="18" autocomplete="nickname" required></label>
        <button class="boton boton-principal" type="submit">Sumarme con ${$(L.total(L.INICIAL))}</button>
      </form>
      <div class="fila-botones centrado">
        <button type="button" class="boton boton-suave" data-accion="mesa">Ver en modo mesa</button>
        <button type="button" class="boton boton-suave" data-accion="salir">Otra partida</button>
      </div>
    </div>`;
}

function filaCuenta(id, saldo, extra = '') {
  const c = infoCuenta(id);
  return `<li class="cuenta ${extra}" style="--c:${c.color}">
    ${avatar(id)}
    <span class="cuenta-nombre">${esc(c.nombre)}</span>
    <span class="cuenta-saldo">${saldo === null ? '∞' : $(saldo)}</span>
    ${id !== S.yo ? `<button type="button" class="boton boton-chico" data-accion="pagar" data-a="${esc(id)}">Pagar</button>` : ''}
  </li>`;
}

function historialHTML(limite) {
  const movs = [...(S.estado.movs || [])].reverse();
  const lista = limite ? movs.slice(0, limite) : movs;
  if (!lista.length) return '<p class="vacio">Todavía no hubo movimientos.</p>';
  return `<ol class="historial">${lista
    .map((m) => {
      const hora = new Date(m.ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
      const puede = m.deshacible && !m.deshecho && !S.mesa;
      return `<li class="mov ${m.deshecho ? 'mov-deshecho' : ''}">
        <span class="mov-texto">${esc(m.texto)}</span>
        <span class="mov-hora">${hora}</span>
        ${puede ? `<button type="button" class="boton-texto" data-accion="deshacer" data-id="${m.id}">Deshacer</button>` : ''}
      </li>`;
    })
    .join('')}</ol>`;
}

function renderJuego() {
  const e = S.estado;
  const yo = yoJugador();
  const saldo = L.total(yo.billetes);
  const pozo = L.total(e.pozo);
  const otros = e.jugadores.filter((j) => j.id !== yo.id);
  $app.innerHTML = `
    <header class="barra">
      ${marcaHTML()}
      <button type="button" class="chip-codigo" data-accion="compartir" aria-label="Compartir partida ${esc(S.codigo)}">
        <span class="conexion" data-estado="${S.conexion}"></span>${esc(S.codigo)}<span aria-hidden="true">⤴</span>
      </button>
      <button type="button" class="boton-icono" data-accion="menu" aria-label="Más opciones">⋯</button>
    </header>

    <section class="saldo-tarjeta ${yo.quebrado ? 'quebrado' : ''}" style="--c:${yo.color}" data-cuenta="${esc(yo.id)}">
      <div class="saldo-quien">${avatar(yo.id, 'avatar-grande')}<span>${esc(yo.nombre)}</span></div>
      <p class="saldo-monto" id="mi-saldo">${$(saldo)}</p>
      ${yo.quebrado ? '<p class="saldo-alerta">💥 En quiebra</p>' : saldo === 0 ? '<p class="saldo-alerta">Te quedaste sin plata</p>' : ''}
      <div class="mis-billetes" role="list" aria-label="Tus billetes">
        ${L.DENOMINACIONES.map(
          (d) => `<button type="button" role="listitem" class="pila ${yo.billetes[d] ? '' : 'pila-vacia'}" data-accion="cambiar" data-den="${d}" aria-label="${yo.billetes[d]} billetes de ${d}">
            ${billeteHTML(d)}<span class="pila-n">×${yo.billetes[d]}</span></button>`
        ).join('')}
      </div>
      <p class="pista">Tocá un billete para cambiarlo por más chicos</p>
    </section>

    <section class="acciones" aria-label="Acciones">
      <button type="button" class="accion accion-pagar" data-accion="pagar"><span class="accion-ico">💸</span>Pagar</button>
      <button type="button" class="accion accion-salida" data-accion="salida"><span class="accion-ico">🏁</span>Salida <b>+${$(e.config.salida || L.SALIDA)}</b></button>
      <button type="button" class="accion" data-accion="cobrar-banco"><span class="accion-ico">🏦</span>Cobrar al banco</button>
      <button type="button" class="accion" data-accion="cobrar-todos"><span class="accion-ico">🫴</span>Cobrar a todos</button>
      <button type="button" class="accion" data-accion="pagar-todos"><span class="accion-ico">🎁</span>Pagar a todos</button>
      ${
        e.config.pozoLibre
          ? `<button type="button" class="accion accion-pozo" data-accion="cobrar-pozo" ${pozo ? '' : 'disabled'}><span class="accion-ico">🅿️</span>Cobrar pozo <b>${$(pozo)}</b></button>`
          : ''
      }
    </section>

    <section class="bloque">
      <h2>Jugadores</h2>
      <ul class="cuentas">
        ${otros.map((j) => filaCuenta(j.id, L.total(j.billetes), j.quebrado ? 'cuenta-quebrada' : '')).join('') || '<li class="vacio">Compartí el código para que se sumen.</li>'}
        ${filaCuenta(L.BANCO, null)}
        ${e.config.pozoLibre ? filaCuenta(L.POZO, pozo) : ''}
      </ul>
    </section>

    <section class="bloque">
      <h2>Movimientos</h2>
      ${historialHTML(S.verTodo ? 0 : 8)}
      ${(e.movs || []).length > 8 ? `<button type="button" class="boton-texto" data-accion="ver-todo">${S.verTodo ? 'Ver menos' : 'Ver todos'}</button>` : ''}
    </section>
    <footer class="pie-app">Partida ${esc(S.codigo)} · versión ${S.version}</footer>`;
}

function renderMesa() {
  const e = S.estado;
  const pozo = L.total(e.pozo);
  const url = linkPartida();
  $app.innerHTML = `
    <div class="mesa">
      <header class="mesa-cabecera">
        <div>
          <p class="mesa-sub">Partida</p>
          <h1 class="mesa-codigo"><span class="conexion" data-estado="${S.conexion}"></span>${esc(S.codigo)}</h1>
        </div>
        <div class="mesa-qr" aria-label="QR para unirse">${qrSVG(url)}</div>
      </header>
      <ul class="mesa-grilla">
        ${e.jugadores
          .map(
            (j) => `<li class="mesa-jugador ${j.quebrado ? 'cuenta-quebrada' : ''}" style="--c:${j.color}" data-cuenta="${esc(j.id)}">
              ${avatar(j.id, 'avatar-grande')}<span class="mesa-nombre">${esc(j.nombre)}</span>
              <span class="mesa-saldo">${$(L.total(j.billetes))}</span></li>`
          )
          .join('') || '<li class="vacio">Escaneen el QR para sumarse.</li>'}
        ${e.config.pozoLibre ? `<li class="mesa-jugador mesa-pozo" style="--c:#c98a1b" data-cuenta="pozo">${avatar(L.POZO, 'avatar-grande')}<span class="mesa-nombre">Pozo</span><span class="mesa-saldo">${$(pozo)}</span></li>` : ''}
      </ul>
      <section class="bloque mesa-movs"><h2>Últimos movimientos</h2>${historialHTML(6)}</section>
      <div class="fila-botones centrado"><button type="button" class="boton boton-suave" data-accion="salir-mesa">Salir del modo mesa</button></div>
    </div>`;
}

function renderFinal() {
  if (hojaActual) cerrarHoja();
  const rk = S.estado.terminada.ranking || [];
  const medallas = ['🥇', '🥈', '🥉'];
  const podio = rk.slice(0, 3);
  const orden = [1, 0, 2].filter((i) => podio[i]); // 2º, 1º, 3º
  $app.innerHTML = `
    <div class="final">
      <div class="lluvia" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => {
        const d = L.DENOMINACIONES[i % L.DENOMINACIONES.length];
        return `<span style="--x:${(i * 37) % 100}%;--d:${(i % 6) * 0.35}s;--t:${3 + (i % 4) * 0.6}s">${billeteHTML(d)}</span>`;
      }).join('')}</div>
      ${marcaHTML()}
      <p class="final-sub">Partida ${esc(S.codigo)} · terminada</p>
      <h1 class="final-titulo">${podio[0] ? `¡Ganó ${esc(podio[0].nombre)}!` : 'Fin de la partida'}</h1>
      <ol class="podio" style="--n:${orden.length}">
        ${orden
          .map((i) => {
            const j = podio[i];
            return `<li class="podio-lugar podio-${i + 1}" style="--c:${j.color}">
              <span class="podio-medalla" aria-hidden="true">${medallas[i]}</span>
              <span class="avatar avatar-grande" style="--c:${j.color}" aria-hidden="true">${esc(j.nombre.charAt(0).toUpperCase())}</span>
              <span class="podio-nombre">${esc(j.nombre)}</span>
              <span class="podio-total">${$(j.total)}</span>
              <span class="podio-escalon">${i + 1}º</span>
            </li>`;
          })
          .join('')}
      </ol>
      ${
        rk.length > 3
          ? `<ol class="resto" start="4">${rk
              .slice(3)
              .map((j) => `<li><span>${esc(j.nombre)}${j.quebrado ? ' · quebró' : ''}</span><b>${$(j.total)}</b></li>`)
              .join('')}</ol>`
          : ''
      }
      <p class="nota-final">La partida se borró del servidor.</p>
      <button type="button" class="boton boton-principal boton-ancho" data-accion="salir">Jugar otra</button>
    </div>`;
}

// ---------- hojas (bottom sheets) ----------

function abrirHoja(datos) {
  hojaActual = datos;
  $hoja.hidden = false;
  requestAnimationFrame(() => $hoja.classList.add('abierta'));
  renderHoja();
}

function cerrarHoja() {
  hojaActual = null;
  $hoja.classList.remove('abierta');
  setTimeout(() => {
    if (!hojaActual) {
      $hoja.hidden = true;
      $hojaCuerpo.innerHTML = '';
    }
  }, 220);
}

function renderHoja() {
  const h = hojaActual;
  if (!h) return;
  const fn = { pago: hojaPago, monto: hojaMonto, compartir: hojaCompartir, menu: hojaMenu, cambio: hojaCambio }[h.tipo];
  fn?.(h);
}

function tecladoHTML() {
  return `<div class="teclado">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫']
    .map((t) => `<button type="button" data-accion="tecla" data-t="${t}" ${t === '⌫' ? 'aria-label="Borrar"' : ''}>${t}</button>`)
    .join('')}</div>`;
}

function montoDe(h) {
  return parseInt(h.monto || '0', 10) || 0;
}

function atajosHTML(lista) {
  return `<div class="atajos">${lista.map((n) => `<button type="button" class="chip" data-accion="atajo" data-n="${n}">${$(n)}</button>`).join('')}</div>`;
}

function hojaPago(h) {
  const e = S.estado;
  const yo = yoJugador();
  if (!yo) return cerrarHoja();
  $hojaTitulo.textContent = 'Pagar';
  const destinos = [...e.jugadores.filter((j) => j.id !== yo.id && !j.quebrado).map((j) => j.id), L.BANCO, ...(e.config.pozoLibre ? [L.POZO] : [])];
  if (!destinos.includes(h.a)) h.a = destinos[0];
  const monto = montoDe(h);
  const valido = monto > 0 && monto % 10 === 0;
  let entrega = null;
  let error = '';
  if (h.manual) entrega = h.manual;
  else if (valido) {
    entrega = L.elegirEntrega(yo.billetes, monto);
    if (!entrega) error = `No te alcanza: tenés ${$(L.total(yo.billetes))}`;
  }
  const dado = entrega ? L.total(entrega) : 0;
  const vuelto = valido && dado > monto ? dado - monto : 0;
  const falta = valido && h.manual && dado < monto ? monto - dado : 0;
  if (monto && !valido) error = 'El monto tiene que terminar en 0';
  const listo = valido && entrega && dado >= monto && !error;
  const nombreA = infoCuenta(h.a).nombre;
  $hojaCuerpo.innerHTML = `
    <div class="destinos" role="radiogroup" aria-label="A quién le pagás">
      ${destinos
        .map(
          (id) => `<button type="button" role="radio" aria-checked="${id === h.a}" class="destino" data-accion="destino" data-id="${esc(id)}">${avatar(id)}<span>${esc(infoCuenta(id).nombre)}</span></button>`
        )
        .join('')}
    </div>
    <p class="monto-grande" aria-live="polite">${$(monto)}</p>
    ${tecladoHTML()}
    <div class="entrega">
      <div class="entrega-cabecera">
        <span>Billetes que entregás ${h.manual ? '' : '<em>(automático)</em>'}</span>
        ${h.manual ? '<button type="button" class="boton-texto" data-accion="auto">Automático</button>' : ''}
      </div>
      <div class="entrega-billetes">
        ${L.DENOMINACIONES.map((d) => {
          const usados = entrega?.[d] || 0;
          const tengo = yo.billetes[d];
          return `<button type="button" class="pila pila-chica ${usados ? 'pila-usada' : ''} ${tengo ? '' : 'pila-vacia'}" data-accion="poner" data-den="${d}" ${tengo ? '' : 'disabled'} aria-label="Agregar billete de ${d}, entregás ${usados} de ${tengo}">
            ${billeteHTML(d)}<span class="pila-n">${usados}/${tengo}</span></button>`;
        }).join('')}
      </div>
      ${h.manual ? '<button type="button" class="boton-texto" data-accion="limpiar">Sacar todos</button>' : ''}
      <p class="entrega-resumen">${
        error
          ? `<span class="error-linea">${esc(error)}</span>`
          : falta
          ? `Faltan ${$(falta)}`
          : entrega && valido
          ? `Entregás ${$(dado)}${vuelto ? ` · te vuelven <b>${$(vuelto)}</b>` : ''}`
          : 'Escribí el monto'
      }</p>
    </div>
    <button type="button" class="boton boton-principal boton-ancho" data-accion="confirmar-pago" ${listo ? '' : 'disabled'}>
      ${listo ? `Pagar ${$(monto)} a ${esc(nombreA)}` : 'Pagar'}
    </button>`;
}

function hojaMonto(h) {
  $hojaTitulo.textContent = h.titulo;
  const monto = montoDe(h);
  $hojaCuerpo.innerHTML = `
    ${h.detalle ? `<p class="nota">${esc(h.detalle)}</p>` : ''}
    <p class="monto-grande" aria-live="polite">${$(monto)}</p>
    ${h.atajos ? atajosHTML(h.atajos) : ''}
    ${tecladoHTML()}
    <button type="button" class="boton boton-principal boton-ancho" data-accion="confirmar-monto" ${monto > 0 && monto % 10 === 0 ? '' : 'disabled'}>
      ${esc(h.boton(monto))}
    </button>`;
}

function linkPartida() {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('p', S.codigo);
  if (LOCAL) u.searchParams.set('local', '1');
  return u.toString();
}

function qrSVG(texto) {
  const q = qrcode(0, 'M');
  q.addData(texto);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

function hojaCompartir() {
  const url = linkPartida();
  $hojaTitulo.textContent = `Partida ${S.codigo}`;
  $hojaCuerpo.innerHTML = `
    <div class="qr">${qrSVG(url)}</div>
    <p class="codigo-grande">${esc(S.codigo)}</p>
    <p class="nota centrado">Escaneá el QR o entrá con el código</p>
    <div class="fila-botones centrado">
      ${navigator.share ? '<button type="button" class="boton" data-accion="share">Compartir link</button>' : ''}
      <button type="button" class="boton boton-suave" data-accion="copiar">Copiar link</button>
    </div>`;
}

function hojaMenu() {
  const e = S.estado;
  const yo = yoJugador();
  $hojaTitulo.textContent = 'Opciones';
  $hojaCuerpo.innerHTML = `
    <div class="menu">
      <label class="interruptor"><input type="checkbox" data-accion="pozo-libre" ${e.config.pozoLibre ? 'checked' : ''}><span>Pozo del estacionamiento libre</span></label>
      <button type="button" class="menu-item" data-accion="mesa">📺 Modo mesa (tablet en el medio)</button>
      <button type="button" class="menu-item" data-accion="compartir">🔗 Invitar jugadores</button>
      ${
        yo?.quebrado
          ? '<button type="button" class="menu-item" data-accion="volver-jugar">🔄 Volver a jugar</button>'
          : '<button type="button" class="menu-item menu-peligro" data-accion="quiebra">💥 Declararme en quiebra</button>'
      }
      <button type="button" class="menu-item" data-accion="salir">🚪 Salir de esta partida</button>
      <button type="button" class="menu-item menu-peligro" data-accion="terminar">🏁 Terminar partida para todos</button>
    </div>`;
}

function hojaCambio(h) {
  const yo = yoJugador();
  $hojaTitulo.textContent = `Cambiar ${$(h.den)}`;
  const tengo = yo.billetes[h.den];
  const chico = h.den === 10;
  $hojaCuerpo.innerHTML = chico
    ? '<p class="nota">El billete de $10 es el más chico; no se puede cambiar.</p>'
    : `<p class="nota">El banco te da billetes más chicos por uno de ${$(h.den)}. Tenés ${tengo}.</p>
       <div class="cambio-visual">${billeteHTML(h.den)}<span aria-hidden="true">→</span>${(() => {
         const r = L.romper({ ...L.vacio(), [h.den]: 1 }, h.den);
         return L.DENOMINACIONES.filter((d) => r[d]).map((d) => `${billeteHTML(d)}<span class="pila-n">×${r[d]}</span>`).join('');
       })()}</div>
       <button type="button" class="boton boton-principal boton-ancho" data-accion="confirmar-cambio" ${tengo ? '' : 'disabled'}>Cambiar</button>`;
}

// ---------- animaciones ----------

const cola = [];
let animando = false;

function encolarAnimacion(m) {
  if (!m.transfers?.length) {
    if (m.tipo === 'quiebra') avisar(m.texto, 'error');
    return;
  }
  cola.push(m);
  if (!animando) siguiente();
}

async function siguiente() {
  const m = cola.shift();
  if (!m) {
    animando = false;
    return;
  }
  animando = true;
  for (const t of m.transfers) await animarTransfer(t, m, cola.length > 2);
  siguiente();
}

function frase(t) {
  const de = infoCuenta(t.de).nombre;
  const a = infoCuenta(t.a).nombre;
  if (S.mesa || !S.yo) return `${de} → ${a}`;
  if (t.de === S.yo) return `Le pagaste a ${a}`;
  if (t.a === S.yo) return t.de === L.BANCO ? 'El banco te pagó' : `${de} te pagó`;
  return `${de} le pagó a ${a}`;
}

function billetesLista(b, max = 14) {
  const r = [];
  for (const d of L.DENOMINACIONES) for (let i = 0; i < (b?.[d] || 0); i++) r.push(d);
  return r.slice(0, max);
}

function animarTransfer(t, m, rapido) {
  const meToca = t.a === S.yo || t.de === S.yo;
  if (t.a === S.yo) {
    vibrar([40, 50, 90]);
    sonar('recibe');
  } else if (t.de === S.yo) {
    vibrar(25);
    sonar('paga');
  }
  if (REDUCIR || (!meToca && !S.mesa && rapido)) {
    avisar(`${frase(t)}: ${$(t.monto)}`, t.a === S.yo ? 'ok' : 'info');
    return new Promise((r) => setTimeout(r, REDUCIR ? 400 : 150));
  }
  return new Promise((listo) => {
    const vuelto = L.total(t.vuelto);
    $escena.innerHTML = `
      <div class="escena-caja ${m.tipo === 'deshacer' ? 'escena-deshacer' : ''}">
        <div class="escena-cuenta" data-lado="de">${avatar(t.de, 'avatar-grande')}<span>${esc(infoCuenta(t.de).nombre)}</span></div>
        <div class="escena-centro">
          <p class="escena-frase">${esc(m.tipo === 'deshacer' ? 'Deshaciendo…' : frase(t))}</p>
          <p class="escena-monto">${$(t.monto)}</p>
          ${vuelto ? `<p class="escena-vuelto">vuelto ${$(vuelto)}</p>` : ''}
        </div>
        <div class="escena-cuenta" data-lado="a">${avatar(t.a, 'avatar-grande')}<span>${esc(infoCuenta(t.a).nombre)}</span></div>
      </div>`;
    $escena.hidden = false;
    $escena.classList.add('visible');
    const desde = $escena.querySelector('[data-lado="de"] .avatar').getBoundingClientRect();
    const hasta = $escena.querySelector('[data-lado="a"] .avatar').getBoundingClientRect();
    const ida = billetesLista(t.entrega);
    const vuelta = billetesLista(t.vuelto, 8);
    const anims = [];
    const volar = (d, origen, destino, demora) => {
      const el = document.createElement('div');
      el.innerHTML = billeteHTML(d);
      const b = el.firstElementChild;
      b.classList.add('billete-volador');
      $escena.appendChild(b);
      const w = b.offsetWidth;
      const h = b.offsetHeight;
      const x0 = origen.left + origen.width / 2 - w / 2;
      const y0 = origen.top + origen.height / 2 - h / 2;
      const x1 = destino.left + destino.width / 2 - w / 2 + (Math.random() * 24 - 12);
      const y1 = destino.top + destino.height / 2 - h / 2 + (Math.random() * 12 - 6);
      const giro = Math.random() * 40 - 20;
      const curva = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 50);
      const a = b.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) rotate(0deg) scale(.6)`, opacity: 0 },
          { transform: `translate(${x0}px, ${y0}px) rotate(${giro / 2}deg) scale(1)`, opacity: 1, offset: 0.12 },
          { transform: `translate(${(x0 + x1) / 2 + curva}px, ${(y0 + y1) / 2}px) rotate(${giro}deg) scale(1.08)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${x1}px, ${y1}px) rotate(${-giro / 3}deg) scale(.85)`, opacity: 1, offset: 0.92 },
          { transform: `translate(${x1}px, ${y1}px) rotate(0deg) scale(.6)`, opacity: 0 },
        ],
        { duration: 900, delay: demora, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'both' }
      );
      anims.push(a.finished.catch(() => {}));
    };
    const paso = Math.max(55, Math.min(130, 900 / Math.max(ida.length, 1)));
    ida.forEach((d, i) => volar(d, desde, hasta, 250 + i * paso));
    const finIda = 250 + ida.length * paso + 700;
    vuelta.forEach((d, i) => volar(d, hasta, desde, finIda + i * 110));
    let terminado = false;
    const cerrar = () => {
      if (terminado) return;
      terminado = true;
      $escena.classList.remove('visible');
      setTimeout(() => {
        $escena.hidden = true;
        $escena.innerHTML = '';
        listo();
      }, 180);
    };
    Promise.all(anims).then(() => setTimeout(cerrar, 350));
    $escena.addEventListener('click', cerrar, { once: true });
    setTimeout(cerrar, 6000);
  });
}

// ---------- acciones ----------

const acciones = {
  async reciente(el) {
    await entrarA(el.dataset.codigo, false);
  },
  soy(el) {
    S.yo = el.dataset.id;
    guardarLocal(claveYo(S.codigo), S.yo);
    recordarPartida(S.codigo, yoJugador()?.nombre ?? '');
    render();
  },
  mesa() {
    cerrarHoja();
    S.mesa = true;
    irA(S.codigo, { mesa: '1' });
    render();
  },
  'salir-mesa'() {
    S.mesa = false;
    irA(S.codigo);
    render();
  },
  salir() {
    cerrarHoja();
    if (S.estado?.terminada) guardarLocal('monopoly:recientes', leerLocal('monopoly:recientes', []).filter((r) => r.codigo !== S.codigo));
    guardarLocal(claveYo(S.codigo), null);
    desuscribir?.();
    desuscribir = null;
    Object.assign(S, { codigo: null, yo: null, estado: null, version: 0, mesa: false });
    irA(null);
    render();
  },
  compartir() {
    abrirHoja({ tipo: 'compartir' });
  },
  menu() {
    abrirHoja({ tipo: 'menu' });
  },
  cerrar() {
    cerrarHoja();
  },
  'ver-todo'() {
    S.verTodo = !S.verTodo;
    render();
  },
  async share() {
    try {
      await navigator.share({ title: 'Monopoly', text: `Sumate a la partida ${S.codigo}`, url: linkPartida() });
    } catch {}
  },
  async copiar() {
    try {
      await navigator.clipboard.writeText(linkPartida());
      avisar('Link copiado', 'ok');
    } catch {
      avisar(linkPartida());
    }
  },
  pagar(el) {
    abrirHoja({ tipo: 'pago', a: el.dataset.a || null, monto: '', manual: null });
  },
  destino(el) {
    hojaActual.a = el.dataset.id;
    renderHoja();
  },
  tecla(el) {
    const h = hojaActual;
    const t = el.dataset.t;
    if (t === '⌫') h.monto = (h.monto || '').slice(0, -1);
    else if ((h.monto || '').length < 6) h.monto = ((h.monto || '') + t).replace(/^0+/, '');
    renderHoja();
  },
  atajo(el) {
    hojaActual.monto = el.dataset.n;
    renderHoja();
  },
  poner(el) {
    const h = hojaActual;
    const yo = yoJugador();
    const d = +el.dataset.den;
    const base = h.manual ?? L.vacio();
    if ((base[d] || 0) >= yo.billetes[d]) {
      base[d] = 0; // al pasarse, vuelve a cero
    } else base[d] = (base[d] || 0) + 1;
    h.manual = base;
    if (!montoDe(h)) h.monto = String(L.total(base));
    renderHoja();
  },
  auto() {
    hojaActual.manual = null;
    renderHoja();
  },
  limpiar() {
    hojaActual.manual = L.vacio();
    renderHoja();
  },
  async 'confirmar-pago'() {
    const h = hojaActual;
    const monto = montoDe(h);
    const ok = await ejecutar((e) => L.pagar(e, { de: S.yo, a: h.a, monto, entrega: h.manual || undefined }));
    if (ok) cerrarHoja();
  },
  async 'confirmar-monto'() {
    const h = hojaActual;
    const ok = await ejecutar((e) => h.op(e, montoDe(h)));
    if (ok) cerrarHoja();
  },
  async salida() {
    await ejecutar((e) => L.cobrarSalida(e, S.yo));
  },
  'cobrar-banco'() {
    abrirHoja({
      tipo: 'monto',
      titulo: 'Cobrar al banco',
      detalle: 'Premios, tarjetas, hipotecas… el banco te paga.',
      atajos: [50, 100, 200, 500, 1000],
      monto: '',
      boton: (n) => (n ? `Cobrar ${$(n)}` : 'Cobrar'),
      op: (e, n) => L.pagar(e, { de: L.BANCO, a: S.yo, monto: n }),
    });
  },
  'cobrar-todos'() {
    const n = S.estado.jugadores.filter((j) => j.id !== S.yo && !j.quebrado).length;
    abrirHoja({
      tipo: 'monto',
      titulo: 'Cobrar a todos',
      detalle: `Cada uno de los otros ${n} jugadores te paga este monto.`,
      atajos: [50, 100, 200, 500],
      monto: '',
      boton: (m) => (m ? `Cobrar ${$(m)} a cada uno (${$(m * n)})` : 'Cobrar'),
      op: (e, m) => L.cobrarATodos(e, S.yo, m),
    });
  },
  'pagar-todos'() {
    const n = S.estado.jugadores.filter((j) => j.id !== S.yo && !j.quebrado).length;
    abrirHoja({
      tipo: 'monto',
      titulo: 'Pagar a todos',
      detalle: `Le pagás este monto a cada uno de los otros ${n} jugadores.`,
      atajos: [50, 100, 200, 500],
      monto: '',
      boton: (m) => (m ? `Pagar ${$(m)} a cada uno (${$(m * n)})` : 'Pagar'),
      op: (e, m) => L.pagarATodos(e, S.yo, m),
    });
  },
  async 'cobrar-pozo'() {
    await ejecutar((e) => L.cobrarPozo(e, S.yo));
  },
  cambiar(el) {
    abrirHoja({ tipo: 'cambio', den: +el.dataset.den });
  },
  async 'confirmar-cambio'() {
    const d = hojaActual.den;
    const ok = await ejecutar((e) => L.cambiar(e, S.yo, d), { exito: `Cambiaste ${$(d)}` });
    if (ok) cerrarHoja();
  },
  async deshacer(el) {
    await ejecutar((e) => L.deshacer(e, +el.dataset.id), { exito: 'Movimiento deshecho' });
  },
  async terminar() {
    if (!confirm('¿Terminar la partida para todos? Se muestra quién ganó y se borra del servidor.')) return;
    const codigo = S.codigo;
    const ok = await ejecutar((e) => L.terminar(e, S.yo));
    if (!ok) return;
    vibrar([60, 60, 60, 60, 200]);
    // Le damos unos segundos al tiempo real para que todos vean el resultado antes de borrar.
    setTimeout(() => red.borrar(codigo).catch(() => {}), 4000);
  },
  async quiebra() {
    if (!confirm('¿Seguro que querés declararte en quiebra?')) return;
    const ok = await ejecutar((e) => L.declararQuiebra(e, S.yo));
    if (ok) cerrarHoja();
  },
  async 'volver-jugar'() {
    const ok = await ejecutar((e) => L.volverAJugar(e, S.yo));
    if (ok) cerrarHoja();
  },
};

document.addEventListener('click', (ev) => {
  desbloquearAudio();
  const el = ev.target.closest('[data-accion]');
  if (!el || el.disabled) return;
  if (el.tagName === 'INPUT') return;
  const fn = acciones[el.dataset.accion];
  if (fn) {
    ev.preventDefault();
    fn(el);
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset?.accion === 'pozo-libre') {
    ejecutar((e) => L.configurarPozo(e, el.checked)).then((ok) => ok || (el.checked = !el.checked));
  }
});

$hoja.addEventListener('click', (ev) => {
  if (ev.target === $hoja) cerrarHoja();
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && hojaActual) cerrarHoja();
  if (!hojaActual || !['pago', 'monto'].includes(hojaActual.tipo)) return;
  if (/^[0-9]$/.test(ev.key) || ev.key === 'Backspace') {
    const t = ev.key === 'Backspace' ? '⌫' : ev.key;
    acciones.tecla({ dataset: { t } });
  }
});

async function entrarA(codigo, mesa) {
  codigo = String(codigo || '').trim().toUpperCase();
  S.mesa = !!mesa;
  try {
    await conectar(codigo);
    irA(codigo, { mesa: S.mesa ? '1' : '' });
    if (S.yo) recordarPartida(codigo, yoJugador()?.nombre ?? '');
  } catch (e) {
    S.codigo = null;
    S.estado = null;
    irA(null);
    renderInicio(e.message);
  }
}

document.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  desbloquearAudio();
  const f = ev.target;
  const datos = new FormData(f);
  const boton = ev.submitter;
  const textoBoton = boton?.textContent;
  if (boton) { boton.disabled = true; boton.textContent = 'Conectando…'; }
  try {
    if (f.dataset.form === 'crear') {
      const nombre = String(datos.get('nombre') || '').trim();
      const id = nuevoId();
      let estado = L.agregarJugador(L.nuevaPartida({ pozoLibre: datos.get('pozo') === 'on' }), { id, nombre });
      let codigo;
      for (let i = 0; i < 5 && !codigo; i++) {
        const c = L.generarCodigo();
        if (await red.crear(c, estado)) codigo = c;
      }
      if (!codigo) throw new Error('No pude crear la partida, probá de nuevo');
      guardarLocal(claveYo(codigo), id);
      recordarPartida(codigo, nombre);
      await entrarA(codigo, false);
      abrirHoja({ tipo: 'compartir' });
    } else if (f.dataset.form === 'codigo') {
      await entrarA(datos.get('codigo'), boton?.dataset.mesa === '1');
    } else if (f.dataset.form === 'unirse') {
      const nombre = String(datos.get('nombre') || '').trim();
      const id = nuevoId();
      const ok = await ejecutar((e) => L.agregarJugador(e, { id, nombre }));
      if (ok) {
        S.yo = id;
        guardarLocal(claveYo(S.codigo), id);
        recordarPartida(S.codigo, nombre);
        render();
      }
    }
  } catch (e) {
    avisar(e.message || 'Algo salió mal', 'error');
  } finally {
    if (boton?.isConnected) { boton.disabled = false; boton.textContent = textoBoton; }
  }
});

// ---------- arranque ----------

async function iniciar() {
  try {
    red = crearRed({ local: LOCAL });
  } catch (e) {
    $app.innerHTML = `<div class="portada"><h1>Ups</h1><p class="bajada">${esc(e.message)}</p></div>`;
    return;
  }
  const codigo = params.get('p');
  if (codigo) await entrarA(codigo, S.mesa);
  else renderInicio();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
else iniciar();
