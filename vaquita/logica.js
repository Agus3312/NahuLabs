// Vaquita: lógica pura para dividir gastos compartidos. Montos en centavos (enteros).

export function vacio() {
  return { titulo: '', personas: [], gastos: [] };
}

// "1.234,50" | "1234.5" | "$ 2000" -> centavos. Devuelve null si no es un monto válido > 0.
export function parsearMonto(texto) {
  let t = String(texto ?? '').replace(/[\s$]/g, '');
  if (!t) return null;
  const coma = t.lastIndexOf(',');
  const punto = t.lastIndexOf('.');
  if (coma > -1 && punto > -1) {
    // El último separador es el decimal.
    t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (coma > -1) {
    // "1,500" = miles; "12,5" o "12,50" = decimal.
    t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  } else if (punto > -1) {
    // "1.500" o "1.500.000" = miles; "12.5" o "12.50" = decimal.
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(parseFloat(t) * 100);
  return c > 0 && Number.isSafeInteger(c) ? c : null;
}

export function formatear(centavos) {
  const neg = centavos < 0;
  const abs = Math.abs(Math.round(centavos));
  const ent = Math.floor(abs / 100);
  const dec = abs % 100;
  const miles = String(ent).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}$${miles}${dec ? ',' + String(dec).padStart(2, '0') : ''}`;
}

// Reparte `monto` entre `n` partes enteras; los centavos que sobran van a las primeras.
export function repartir(monto, n) {
  if (n <= 0) return [];
  const base = Math.floor(monto / n);
  const resto = monto - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

const ids = (e) => new Set(e.personas.map((p) => p.id));

export function agregarPersona(e, { id, nombre }) {
  const n = String(nombre ?? '').trim().slice(0, 30);
  if (!n || e.personas.some((p) => p.nombre.toLowerCase() === n.toLowerCase())) return e;
  return { ...e, personas: [...e.personas, { id, nombre: n }] };
}

export function quitarPersona(e, id) {
  const personas = e.personas.filter((p) => p.id !== id);
  const gastos = e.gastos
    .filter((g) => g.pagador !== id)
    .map((g) => ({ ...g, entre: g.entre.filter((x) => x !== id) }))
    .filter((g) => g.entre.length);
  return { ...e, personas, gastos };
}

export function agregarGasto(e, { id, descripcion, monto, pagador, entre }) {
  const validos = ids(e);
  const lista = [...new Set(entre ?? [])].filter((x) => validos.has(x));
  if (!(monto > 0) || !validos.has(pagador) || !lista.length) return e;
  const g = { id, descripcion: String(descripcion ?? '').trim().slice(0, 60) || 'Gasto', monto, pagador, entre: lista };
  return { ...e, gastos: [...e.gastos, g] };
}

export function quitarGasto(e, id) {
  return { ...e, gastos: e.gastos.filter((g) => g.id !== id) };
}

export function total(e) {
  return e.gastos.reduce((s, g) => s + g.monto, 0);
}

// Saldo de cada persona: positivo = le deben, negativo = debe.
export function balances(e) {
  const b = Object.fromEntries(e.personas.map((p) => [p.id, { pago: 0, consumo: 0, saldo: 0 }]));
  for (const g of e.gastos) {
    if (b[g.pagador]) b[g.pagador].pago += g.monto;
    const partes = repartir(g.monto, g.entre.length);
    g.entre.forEach((x, i) => b[x] && (b[x].consumo += partes[i]));
  }
  for (const k in b) b[k].saldo = b[k].pago - b[k].consumo;
  return b;
}

// Transferencias para saldar todo: empareja al que más debe con al que más le deben.
export function transferencias(e) {
  const b = balances(e);
  const deudores = [];
  const acreedores = [];
  for (const p of e.personas) {
    const s = b[p.id].saldo;
    if (s < 0) deudores.push({ id: p.id, monto: -s });
    else if (s > 0) acreedores.push({ id: p.id, monto: s });
  }
  // Primero los pares que se cancelan exacto (una sola transferencia).
  const out = [];
  for (const d of deudores) {
    const a = acreedores.find((x) => x.monto === d.monto && x.monto > 0);
    if (a) {
      out.push({ de: d.id, a: a.id, monto: d.monto });
      a.monto = 0;
      d.monto = 0;
    }
  }
  const orden = (l) => l.filter((x) => x.monto > 0).sort((x, y) => y.monto - x.monto);
  let D = orden(deudores);
  let A = orden(acreedores);
  while (D.length && A.length) {
    const m = Math.min(D[0].monto, A[0].monto);
    out.push({ de: D[0].id, a: A[0].id, monto: m });
    D[0].monto -= m;
    A[0].monto -= m;
    D = orden(D);
    A = orden(A);
  }
  return out;
}

export function nombreDe(e, id) {
  return e.personas.find((p) => p.id === id)?.nombre ?? '¿?';
}

export function resumenTexto(e) {
  const tr = transferencias(e);
  const n = e.personas.length;
  const t = total(e);
  const l = [];
  l.push(`🐄 *${e.titulo || 'Vaquita'}*`);
  l.push(`Total: ${formatear(t)}${n ? ` · ${n} personas · ~${formatear(Math.round(t / n))} c/u` : ''}`);
  l.push('');
  if (!tr.length) l.push('✅ Están todos a mano.');
  else {
    l.push('💸 Quién le paga a quién:');
    for (const x of tr) l.push(`• ${nombreDe(e, x.de)} → ${nombreDe(e, x.a)}: ${formatear(x.monto)}`);
  }
  if (e.gastos.length) {
    l.push('');
    l.push('🧾 Gastos:');
    for (const g of e.gastos) l.push(`• ${g.descripcion}: ${formatear(g.monto)} (pagó ${nombreDe(e, g.pagador)})`);
  }
  return l.join('\n');
}

// ---------- compartir por link (sin servidor) ----------
// Formato compacto: [titulo, [nombres], [[desc, monto, iPagador, [iEntre]]]]

function b64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const x of bytes) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function desdeB64url(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function codificar(e) {
  const idx = new Map(e.personas.map((p, i) => [p.id, i]));
  const g = e.gastos.map((x) => [x.descripcion, x.monto, idx.get(x.pagador), x.entre.map((y) => idx.get(y))]);
  return b64url(JSON.stringify([e.titulo, e.personas.map((p) => p.nombre), g]));
}

export function decodificar(s, nuevoId = (i) => `p${i}`) {
  try {
    const [titulo, nombres, gastos] = JSON.parse(desdeB64url(String(s)));
    if (!Array.isArray(nombres) || !Array.isArray(gastos)) return null;
    let e = { ...vacio(), titulo: String(titulo ?? '').slice(0, 40) };
    const mapa = [];
    nombres.slice(0, 50).forEach((n, i) => {
      const id = nuevoId(i);
      const antes = e.personas.length;
      e = agregarPersona(e, { id, nombre: n });
      mapa[i] = e.personas.length > antes ? id : null;
    });
    gastos.slice(0, 500).forEach((g, i) => {
      if (!Array.isArray(g)) return;
      const [descripcion, monto, ip, ie] = g;
      if (!Number.isSafeInteger(monto)) return;
      e = agregarGasto(e, {
        id: `g${i}`,
        descripcion,
        monto,
        pagador: mapa[ip],
        entre: (Array.isArray(ie) ? ie : []).map((k) => mapa[k]),
      });
    });
    return e;
  } catch {
    return null;
  }
}
