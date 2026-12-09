/* Mis finanzas — app personal de Marco.
   Todo vive en este archivo: datos (localStorage), cálculos (proyección, tarjetas) y pantallas.
   Los montos se guardan en pesos (o dólares si moneda = 'USD'). Fechas en formato AAAA-MM-DD. */
'use strict';

/* ============ Utilidades ============ */
const KEY = 'mis-finanzas-v1';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const hoy = () => iso(new Date());
const addDias = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const diasDelMes = (y, m) => new Date(y, m, 0).getDate(); // m: 1-12
const claveMes = s => s.slice(0, 7);
const sumarMeses = (k, n) => { let [y, m] = k.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; };
const mesesEntre = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const fechaEnMes = (k, dia) => { const [y, m] = k.split('-').map(Number); return `${k}-${pad(Math.min(dia, diasDelMes(y, m)))}`; };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fFecha = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const fCorta = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
const fMes = k => { const [y, m] = k.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
const fDia = s => { const d = parse(s); const dd = diasEntre(hoy(), s); const rel = dd === 0 ? 'hoy' : dd === 1 ? 'mañana' : dd === -1 ? 'ayer' : ''; return (rel ? rel + ', ' : '') + `${DIAS[d.getDay()]} ${fCorta(s)}`; };
const $$ = n => (n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n)).toLocaleString('es-AR');
const us = n => 'U$S ' + (Math.round(n * 100) / 100).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = v => { if (typeof v === 'number') return v; const s = String(v ?? '').trim().replace(/\$|U\$S|\s/g, ''); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : (s.split('.').length > 2 || /\.\d{3}$/.test(s) ? s.replace(/\./g, '') : s)) || 0; };

/* ============ Datos ============ */
const CATS = ['Supermercado', 'Verdulería', 'Comida afuera / delivery', 'Café / salidas', 'Nafta / GNC', 'Estacionamiento / peajes', 'Auto (seguro, service, arreglos)', 'Transporte', 'Salud', 'Psicología', 'Gimnasio', 'Ropa', 'Cuidado personal', 'Hogar', 'Alquiler / expensas', 'Servicios', 'Celular / internet', 'Suscripciones', 'Impuestos', 'Regalos', 'Mascotas', 'Educación / cursos', 'Viajes', 'ÉBANO insumos', 'ÉBANO pauta', 'Intereses / comisiones', 'Otros'];
const ORIGENES = ['ÉBANO', 'Uber', 'Cabify', 'Fletes', 'Futsal', 'Reintegro mamá', 'Reintegro pareja', 'Regalo', 'Otro'];
const CATS_AUTO = ['Nafta / GNC', 'Estacionamiento / peajes', 'Auto (seguro, service, arreglos)'];
const ORIG_AUTO = ['Uber', 'Cabify', 'Fletes'];

function estadoVacio() {
  return {
    version: 1,
    config: { inicio: hoy(), colchon: 200000, diasAviso: 5, inflacion: 2.5, mep: null, mepFecha: null, escenario: 'pesimista', horizonte: 90, parejaReintegra: true, impUSD: 23, metaUberHoras: 30, metaTartas: 12, costoHoraAuto: 2700 },
    cuentas: [], tarjetas: [], movs: [], recs: [], hechos: {}, cobros: {}, ingresosEst: [], gastosEst: [], deudas: [], turnos: [], tartas: []
  };
}
let S = cargar();
function cargar() {
  try { const t = localStorage.getItem(KEY); if (t) return Object.assign(estadoVacio(), JSON.parse(t)); } catch (e) { }
  return estadoVacio();
}
function guardarLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('No se pudo guardar en este navegador'); } }
function guardar() { asegurarIds(); marcarCambios(); guardarLocal(); }

/* ============ Sincronización con la planilla de Google ============ */
// La URL y la clave se guardan solo en este dispositivo (nunca en la planilla).
const KEY_SYNC = 'mis-finanzas-sync';
const COLS = ['cuentas', 'tarjetas', 'movs', 'recs', 'ingresosEst', 'gastosEst', 'deudas', 'turnos', 'tartas'];
let SY = (() => { try { return JSON.parse(localStorage.getItem(KEY_SYNC)) || {}; } catch (e) { return {}; } })();
let estadoSyncTxt = '';
function guardarSync() { try { localStorage.setItem(KEY_SYNC, JSON.stringify(SY)); } catch (e) { } }
function asegurarIds() { for (const k of COLS) for (const x of (S[k] || [])) if (!x.id) x.id = uid(); }
const sinMod = x => { const { mod, ...resto } = x; return JSON.stringify(resto); };
// Compara con la última versión sincronizada y marca qué cambió (para poder unir cambios de dos dispositivos).
function marcarCambios() {
  if (!SY.url) return;
  const base = SY.base ? JSON.parse(SY.base) : null, ahora = Date.now();
  let cambio = !base;
  S.borrados = S.borrados || {};
  for (const k of COLS) {
    const prev = new Map(((base && base[k]) || []).map(x => [x.id, sinMod(x)]));
    const ids = new Set();
    for (const x of S[k]) { ids.add(x.id); if (prev.get(x.id) !== sinMod(x)) { x.mod = ahora; cambio = true; } }
    for (const id of prev.keys()) if (!ids.has(id)) { S.borrados[id] = ahora; cambio = true; }
  }
  if (base && (JSON.stringify(base.config) !== JSON.stringify(S.config) || JSON.stringify(base.hechos) !== JSON.stringify(S.hechos) || JSON.stringify(base.cobros) !== JSON.stringify(S.cobros))) cambio = true;
  if (base && JSON.stringify(base.config) !== JSON.stringify(S.config)) S.configMod = ahora;
  if (cambio) { SY.pendiente = true; guardarSync(); programarSubida(); }
}
function fusionar(loc, rem) {
  const out = Object.assign(estadoVacio(), rem);
  const borr = Object.assign({}, rem.borrados || {}, loc.borrados || {});
  for (const k of COLS) {
    const m = new Map();
    for (const x of (rem[k] || [])) m.set(x.id, x);
    for (const x of (loc[k] || [])) { const r = m.get(x.id); if (!r || (x.mod || 0) >= (r.mod || 0)) m.set(x.id, x); }
    out[k] = [...m.values()].filter(x => !(borr[x.id] && borr[x.id] >= (x.mod || 0)));
  }
  out.hechos = Object.assign({}, rem.hechos, loc.hechos);
  out.cobros = Object.assign({}, rem.cobros, loc.cobros);
  out.config = Object.assign(estadoVacio().config, (loc.configMod || 0) >= (rem.configMod || 0) ? loc.config : rem.config);
  out.configMod = Math.max(loc.configMod || 0, rem.configMod || 0);
  out.borrados = borr;
  return out;
}
async function llamar(accion, extra = {}) {
  const r = await fetch(SY.url, { method: 'POST', body: JSON.stringify({ accion, clave: SY.clave, ...extra }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j;
}
let subiendo = false, otraVez = false, timerSubida;
function programarSubida() { clearTimeout(timerSubida); timerSubida = setTimeout(sincronizar, 1500); }
function estadoSync(t) { estadoSyncTxt = t; const el = $('#estado-mep'); if (el) el.textContent = textoCabecera(); }
const textoCabecera = () => [SY.url ? estadoSyncTxt : '', S.config.mep ? `MEP ${$$(S.config.mep)}` : ''].filter(Boolean).join(' · ');
async function sincronizar() {
  if (!SY.url) return;
  if (subiendo) { otraVez = true; return; }
  if (!navigator.onLine) { estadoSync(SY.pendiente ? '⏳ sin señal' : 'sin señal'); return; }
  subiendo = true; estadoSync('☁ …');
  try {
    const rem = await llamar('leer');
    if (rem.updatedAt && rem.updatedAt !== SY.ultima && rem.datos) {
      S = SY.pendiente ? fusionar(S, rem.datos) : Object.assign(estadoVacio(), rem.datos, { config: Object.assign(estadoVacio().config, rem.datos.config) });
      SY.ultima = rem.updatedAt;
      if (!SY.pendiente) SY.base = JSON.stringify(S);
    }
    if (rem.parches && rem.parches.length) aplicarParches(rem.parches);
    if (SY.pendiente || !rem.updatedAt) {
      let res = await llamar('guardar', { datos: S, base: SY.ultima || '', parchesAplicados: SY.parchesPend || [] });
      if (res.conflicto) { S = fusionar(S, res.datos || {}); if (res.parches) aplicarParches(res.parches); res = await llamar('guardar', { datos: S, base: res.updatedAt, parchesAplicados: SY.parchesPend || [] }); }
      if (res.ok) { SY.ultima = res.updatedAt; SY.pendiente = false; SY.base = JSON.stringify(S); SY.parchesHechos = (SY.parchesHechos || []).concat(SY.parchesPend || []).slice(-1000); SY.parchesPend = []; }
    }
    guardarLocal(); guardarSync(); render();
    estadoSync(SY.pendiente ? '⏳ pendiente' : '☁ ok');
  } catch (e) {
    estadoSync(e.message === 'clave' ? '⚠ clave incorrecta' : e.message === 'sin-clave' ? '⚠ falta la CLAVE en la planilla' : (SY.pendiente ? '⏳ sin conexión' : 'sin conexión'));
  } finally {
    subiendo = false;
    if (otraVez) { otraVez = false; programarSubida(); }
  }
}
// Correcciones que deja Claude en la planilla (pestaña "parches"). Cada una se aplica una sola vez.
// Operaciones: borrar {col,id} · cambiar {col,id,set} · agregar {col,item} · hecho {key,mov} · config {set}
function aplicarParches(lista) {
  const ya = new Set([...(SY.parchesHechos || []), ...(SY.parchesPend || [])]);
  const nuevos = lista.filter(p => !ya.has(p.id));
  if (!nuevos.length) return;
  for (const p of nuevos) {
    const o = p.op || {}, col = S[o.col];
    try {
      if (o.op === 'borrar' && col) { S[o.col] = col.filter(x => x.id !== o.id); for (const k in S.hechos) if (S.hechos[k] === o.id) delete S.hechos[k]; }
      else if (o.op === 'cambiar' && col) { const x = col.find(x => x.id === o.id); if (x) Object.assign(x, o.set || {}); }
      else if (o.op === 'agregar' && col && o.item) { if (!col.some(x => x.id === o.item.id)) col.push(Object.assign({ creado: Date.now() }, o.item)); }
      else if (o.op === 'hecho') { if (o.mov) S.hechos[o.key] = o.mov; else delete S.hechos[o.key]; }
      else if (o.op === 'config') Object.assign(S.config, o.set || {});
    } catch (e) { }
    SY.parchesPend = (SY.parchesPend || []).concat(p.id);
  }
  guardar();
  setTimeout(() => toast(`Claude aplicó ${nuevos.length} ${nuevos.length === 1 ? 'corrección' : 'correcciones'}`), 300);
}
function modalSync() {
  formulario({
    titulo: 'Conectar con la planilla de Google',
    campos: [
      { k: 'url', l: 'Dirección de la aplicación web (termina en /exec)', v: SY.url || '' },
      { k: 'clave', l: 'Clave', tipo: 'password', v: SY.clave || '', ayuda: 'La misma que pusiste como CLAVE en Apps Script.' }
    ],
    extra: '<div class="ayuda">Si en este dispositivo ya tenés datos y la planilla está vacía, se suben. Si la planilla ya tiene datos, se bajan a este dispositivo (y se unen con lo que hayas cargado acá).</div>',
    ok: v => {
      const url = v.url.trim();
      if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { toast('La dirección tiene que empezar con https://script.google.com y terminar en /exec'); return false; }
      if (!v.clave) { toast('Falta la clave'); return false; }
      SY = { url, clave: v.clave, pendiente: S.cuentas.length > 0 };
      guardarSync(); sincronizar();
    }
  });
}
function desconectarSync() { if (confirm('¿Desconectar este dispositivo de la planilla? Los datos quedan en los dos lados.')) { SY = {}; guardarSync(); estadoSync(''); render(); } }
const cuenta = id => S.cuentas.find(c => c.id === id);
const tarjeta = id => S.tarjetas.find(t => t.id === id);
const nombreMedio = m => m.pagoNovia ? 'Pagó mi novia' + (m.saldadoNovia ? ' (saldado)' : '') : m.cuenta ? (cuenta(m.cuenta)?.nombre || '¿cuenta?') : m.tarjeta ? (tarjeta(m.tarjeta)?.nombre || '¿tarjeta?') : '';
const mep = () => S.config.mep || 1500;
const enPesos = (monto, moneda) => moneda === 'USD' ? monto * mep() : monto;

/* ============ Saldos de cuentas ============ */
function saldoCuenta(c) {
  let s = c.saldo || 0;
  for (const m of S.movs) {
    if (!(m.fecha >= (c.saldoFecha || '0000') && (m.creado || 0) > (c.saldoTs || 0))) continue;
    if (m.fecha > hoy()) continue; // con fecha futura: todavía no salió de la cuenta (lo cuenta la proyección)
    if (m.tipo === 'ingreso' && m.cuenta === c.id) s += m.monto;
    else if (m.tipo === 'gasto' && m.cuenta === c.id) s -= m.monto;
    else if (m.tipo === 'pagoTarjeta' && m.cuenta === c.id) s -= m.monto;
    else if (m.tipo === 'transferencia') { if (m.cuenta === c.id) s -= m.monto; if (m.destino === c.id) s += (m.montoDestino ?? m.monto); }
  }
  return s;
}
const liquidezHoy = () => S.cuentas.filter(c => c.moneda !== 'USD' && c.tipo !== 'inversion').reduce((a, c) => a + saldoCuenta(c), 0);

/* ============ Recurrentes ============ */
// Devuelve las fechas en que ocurre un recurrente entre a y b (inclusive).
function ocurrencias(r, a, b) {
  const out = [];
  if (r.activo === false) return out;
  const desde = r.desde && r.desde > a ? r.desde : a, hasta = r.hasta && r.hasta < b ? r.hasta : b;
  if (desde > hasta) return out;
  if (r.frec === 'unico') { if (r.fecha >= desde && r.fecha <= hasta) out.push(r.fecha); return out; }
  if (r.frec === 'semanal' || r.frec === 'quincenal') {
    const paso = r.frec === 'semanal' ? 7 : 14;
    let d = parse(desde);
    if (r.frec === 'quincenal' && r.ancla) { let f = r.ancla; while (f < desde) f = addDias(f, 14); d = parse(f); }
    else while (d.getDay() !== Number(r.dow)) d.setDate(d.getDate() + 1);
    for (let f = iso(d); f <= hasta; f = addDias(f, paso)) out.push(f);
    return out;
  }
  for (let k = claveMes(desde); k <= claveMes(hasta); k = sumarMeses(k, 1)) {
    const mes = Number(k.slice(5));
    if (r.frec === 'anual' && !(r.meses || []).map(Number).includes(mes)) continue;
    const f = fechaEnMes(k, Number(r.dia) || 1);
    if (f >= desde && f <= hasta) out.push(f);
  }
  return out;
}
function montoRec(r, fecha) {
  let m = r.monto;
  if (r.tipo === 'gasto' && r.ajusta !== false && S.config.inflacion) {
    const n = Math.max(0, Math.floor(diasEntre(hoy(), fecha) / 30.4)); // meses completos desde hoy
    m = m * Math.pow(1 + S.config.inflacion / 100, n);
  }
  return m;
}
const claveHecho = (r, f) => r.id + '|' + f;

/* ============ Tarjetas ============ */
// Cada resumen se identifica por el mes de cierre (AAAA-MM).
function ciclo(t, k) {
  const c = (t.ciclos || {})[k] || {};
  return {
    clave: k,
    cierre: c.cierre || fechaEnMes(k, Number(t.cierreDia) || 24),
    vto: c.vto || fechaEnMes(t.vtoMismoMes ? k : sumarMeses(k, 1), Number(t.vtoDia) || 3),
    total: c.total, totalUSD: c.totalUSD, minimo: c.minimo, mama: c.mama, pareja: c.pareja, noPagar: c.noPagar || 0, cargado: c.total != null
  };
}
function claveDeCompra(t, fecha) {
  let k = sumarMeses(claveMes(fecha), -1);
  for (let i = 0; i < 4; i++, k = sumarMeses(k, 1)) if (fecha <= ciclo(t, k).cierre) return k;
  return k;
}
// Todos los cargos que caen en el resumen k de la tarjeta t (compras, cuotas y débitos automáticos).
function cargosResumen(t, k) {
  const out = [];
  const c = ciclo(t, k), ant = ciclo(t, sumarMeses(k, -1));
  for (const m of S.movs) {
    if (m.tipo !== 'gasto' || m.tarjeta !== t.id) continue;
    const n = Number(m.cuotas) || 1;
    const k0 = m.cicloInicio || claveDeCompra(t, m.fecha);
    const i = mesesEntre(k0, k);
    if (i < 0 || i >= n) continue;
    const monto = m.cuotaMonto || m.monto / n;
    out.push({ desc: m.nota || m.cat, cat: m.cat, monto, moneda: m.moneda || 'ARS', cuota: n > 1 ? `${i + 1}/${n}` : '', quien: m.quien, miParte: m.miParte ?? 1, mov: m.id });
  }
  for (const r of S.recs) {
    if (r.tipo !== 'gasto' || r.tarjeta !== t.id) continue;
    const n = Number(r.cuotas) || 1;
    for (let j = 0; j < n; j++) {
      const kk = sumarMeses(k, -j), cc = ciclo(t, kk), aa = ciclo(t, sumarMeses(kk, -1));
      for (const f of ocurrencias(r, addDias(aa.cierre, 1), cc.cierre)) {
        if (f < S.config.inicio) continue; // lo anterior ya está en los resúmenes reales o cargado como compra
        const monto = montoRec(r, f) / n;
        out.push({ desc: r.nombre, cat: r.cat, monto, moneda: r.moneda || 'ARS', cuota: n > 1 ? `${j + 1}/${n}` : '', quien: r.quien, miParte: r.miParte ?? 1, rec: r.id, fecha: f });
      }
    }
  }
  return out;
}
function pagosResumen(t, k) {
  return S.movs.filter(m => m.tipo === 'pagoTarjeta' && m.tarjeta === t.id && m.ciclo === k);
}
// Resumen con totales: si se cargó el resumen real se usa ese total; si no, se estima.
function resumen(t, k) {
  const c = ciclo(t, k), cargos = cargosResumen(t, k), pagos = pagosResumen(t, k);
  const estARS = cargos.filter(x => x.moneda !== 'USD').reduce((a, x) => a + x.monto, 0);
  const estUSD = cargos.filter(x => x.moneda === 'USD').reduce((a, x) => a + x.monto, 0);
  const total = c.cargado ? c.total : estARS + estUSD * mep() * (S.config.impUSD / 100); // impuestos en pesos sobre consumos en dólares
  const totalUSD = c.cargado ? (c.totalUSD || 0) : estUSD;
  const pagadoARS = pagos.filter(p => p.moneda !== 'USD').reduce((a, p) => a + p.monto, 0);
  const pagadoUSD = pagos.filter(p => p.moneda === 'USD').reduce((a, p) => a + (p.montoUSD ?? p.monto), 0);
  const mama = c.mama != null ? c.mama : cargos.filter(x => x.quien === 'mama').reduce((a, x) => a + enPesos(x.monto, x.moneda), 0);
  const pareja = c.pareja != null ? c.pareja : cargos.filter(x => x.quien === 'pareja').reduce((a, x) => a + enPesos(x.monto, x.moneda) * (1 - (x.miParte ?? .5)), 0);
  return { ...c, tarjeta: t, cargos, pagos, total, totalUSD, pagadoARS, pagadoUSD, faltaARS: Math.max(0, total - pagadoARS - (c.noPagar || 0)), faltaUSD: Math.max(0, totalUSD - pagadoUSD), mama, pareja, estimado: !c.cargado };
}
// Resúmenes que todavía hay que pagar (o que vencen desde hoy).
function resumenesPendientes(t, hastaFecha) {
  const out = [];
  let k = sumarMeses(claveMes(hoy()), -3);
  for (let i = 0; i < 16; i++, k = sumarMeses(k, 1)) {
    const r = resumen(t, k);
    if (r.vto > hastaFecha) break;
    if (r.vto < S.config.inicio && !r.cargado) continue;
    if (r.vto < hoy() && r.faltaARS < 1 && r.faltaUSD < .01) continue;
    if (r.total < 1 && r.totalUSD < .01) continue;
    out.push(r);
  }
  return out;
}

/* ============ Proyección ============ */
// Lista de eventos futuros (y atrasados) que mueven la plata disponible.
function eventos(dias, escenario) {
  const h = hoy(), fin = addDias(h, dias), ev = [];
  const inicio = S.config.inicio > addDias(h, -35) ? S.config.inicio : addDias(h, -35);
  // Recurrentes que se pagan desde una cuenta (o en efectivo)
  for (const r of S.recs) {
    if (r.tarjeta) continue;
    for (const f of ocurrencias(r, inicio, fin)) {
      if (S.hechos[claveHecho(r, f)]) continue;
      const atrasado = f < h;
      const monto = montoRec(r, f), signo = r.tipo === 'ingreso' ? 1 : -1;
      ev.push({ fecha: atrasado ? h : f, fechaReal: f, monto: signo * enPesos(monto, r.moneda), desc: r.nombre, tipo: r.tipo === 'ingreso' ? 'cobro' : 'pago', rec: r, atrasado, prioridad: r.prioridad || 9 });
      if (r.tipo === 'gasto' && S.config.parejaReintegra && r.quien === 'pareja') {
        const parte = enPesos(monto, r.moneda) * (1 - (r.miParte ?? .5));
        ev.push({ fecha: atrasado ? h : f, monto: parte, desc: `Parte de tu pareja: ${r.nombre}`, tipo: 'reintegro' });
      }
      if (r.tipo === 'gasto' && r.quien === 'mama') ev.push({ fecha: atrasado ? h : f, monto: enPesos(monto, r.moneda), desc: `Te lo devuelve tu mamá: ${r.nombre}`, tipo: 'reintegro' });
    }
  }
  // Lo que le debés a tu novia por gastos que pagó ella (se cuenta como pago pendiente hoy)
  const dn = deudaNovia();
  if (dn > 0) ev.push({ fecha: h, monto: -dn, desc: 'Le debés a tu novia (gastos que pagó ella)', tipo: 'pago' });
  // Movimientos ya cargados con fecha futura (por ejemplo, un pago que vas a hacer el 26/01)
  for (const m of S.movs) {
    if (m.fecha <= h || m.fecha > fin || m.tarjeta || m.historico) continue;
    const c = m.cuenta ? cuenta(m.cuenta) : null;
    if (c && (c.moneda === 'USD' || c.tipo === 'inversion')) continue;
    if (m.tipo === 'gasto' || m.tipo === 'ingreso') ev.push({ fecha: m.fecha, monto: (m.tipo === 'ingreso' ? 1 : -1) * enPesos(m.monto, m.moneda), desc: m.nota || m.cat || m.origen, tipo: m.tipo === 'ingreso' ? 'cobro' : 'pago' });
    if (m.tipo === 'gasto' && S.config.parejaReintegra && m.quien === 'pareja') ev.push({ fecha: m.fecha, monto: enPesos(m.monto, m.moneda) * (1 - (m.miParte ?? .5)), desc: `Parte de tu pareja: ${m.nota || m.cat}`, tipo: 'reintegro' });
  }
  // Resúmenes de tarjeta
  for (const t of S.tarjetas) {
    for (const r of resumenesPendientes(t, fin)) {
      const atrasado = r.vto < h;
      const monto = r.faltaARS + r.faltaUSD * mep();
      if (monto < 1) continue;
      ev.push({ fecha: atrasado ? h : r.vto, fechaReal: r.vto, monto: -monto, desc: `Resumen ${t.nombre}` + (r.estimado ? ' (estimado)' : ''), tipo: 'tarjeta', resumen: r, atrasado, prioridad: 2 });
      const kc = 'mama|' + t.id + '|' + r.clave;
      if (r.mama > 0 && !S.cobros[kc]) ev.push({ fecha: atrasado ? h : (addDias(r.vto, -1) < h ? h : addDias(r.vto, -1)), monto: r.mama, desc: `Te pasa tu mamá (${t.nombre})`, tipo: 'reintegro', clave: kc });
      const kp = 'pareja|' + t.id + '|' + r.clave;
      if (S.config.parejaReintegra && r.pareja > 0 && !S.cobros[kp]) ev.push({ fecha: atrasado ? h : r.vto, monto: r.pareja, desc: `Parte de tu pareja (${t.nombre})`, tipo: 'reintegro', clave: kp });
    }
  }
  // Ingresos estimados (los variables: ÉBANO, Uber, etc.)
  const enPausa = f => (S.config.pausas || []).some(p => f >= p.desde && f <= p.hasta); // vacaciones: no hay ingresos estimados
  for (const ie of S.ingresosEst) {
    const mensual = escenario === 'normal' ? ie.normal : ie.pesimista;
    if (!mensual) continue;
    for (let f = addDias(h, 1); f <= fin; f = addDias(f, 1)) {
      if (ie.hasta && f > ie.hasta) break;
      if (enPausa(f)) continue;
      if (ie.patron === 'lunes') { if (parse(f).getDay() === 1) ev.push({ fecha: f, monto: mensual * 12 / 52, desc: `${ie.origen} (estimado)`, tipo: 'estimado' }); }
      else ev.push({ fecha: f, monto: mensual / 30.4, desc: `${ie.origen} (estimado)`, tipo: 'estimado', diario: true });
    }
  }
  // Gastos variables estimados (súper, comida, GNC...): se reparten día a día
  for (const ge of (S.gastosEst || [])) {
    if (!ge.mensual) continue;
    for (let f = addDias(h, 1); f <= fin; f = addDias(f, 1)) {
      if (ge.pausa && enPausa(f)) continue;
      const n = Math.max(0, Math.floor(diasEntre(h, f) / 30.4));
      ev.push({ fecha: f, monto: -(ge.mensual / 30.4) * Math.pow(1 + (S.config.inflacion || 0) / 100, n), desc: `${ge.nombre} (estimado)`, tipo: 'estimado', diario: true });
    }
  }
  return ev.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
}
function proyectar(dias, escenario = S.config.escenario) {
  const ev = eventos(dias, escenario), h = hoy(), serie = [];
  let saldo = liquidezHoy(), i = 0;
  for (let d = 0; d <= dias; d++) {
    const f = addDias(h, d);
    while (i < ev.length && ev[i].fecha === f) { saldo += ev[i].monto; i++; }
    serie.push({ fecha: f, saldo });
  }
  return { serie, ev };
}
// Cuánto podés gastar sin bajar del colchón en los próximos 35 días (escenario pesimista).
function libreParaGastar() {
  const { serie } = proyectar(35, 'pesimista');
  const min = Math.min(...serie.map(s => s.saldo));
  return { libre: min - S.config.colchon, min, fechaMin: serie.find(s => s.saldo === min)?.fecha };
}

/* ============ Avisos ============ */
function avisos() {
  const out = [], h = hoy(), lim = addDias(h, S.config.diasAviso);
  const dn = deudaNovia();
  if (dn > 0) out.push({ cls: 'ambar', html: `<b>Le debés a tu novia ${$$(dn)}</b>: tu parte de ${pendientesNovia().length} ${pendientesNovia().length === 1 ? 'gasto que pagó ella' : 'gastos que pagó ella'}.`, btn: 'Ya se lo pagué', act: modalPagarNovia });
  const ultRev = S.config.ultimaRevision;
  if (!ultRev || diasEntre(ultRev, h) >= 7) out.push({ cls: 'azul', html: `<b>Revisión semanal</b>${ultRev ? ` (la última fue el ${fFecha(ultRev)})` : ''}: cargá los consumos de tarjeta y de efectivo que falten, los turnos de Uber, las tartas, los pedidos confirmados y ajustá los saldos.`, btn: 'Hecha', act: () => { S.config.ultimaRevision = h; guardar(); render(); toast('Revisión anotada'); } });
  for (const t of S.tarjetas) for (const r of resumenesPendientes(t, addDias(h, S.config.diasAviso + 4))) {
    const kc = 'mama|' + t.id + '|' + r.clave;
    if (r.mama > 0 && !S.cobros[kc]) out.push({ cls: 'ambar', html: `<b>Pedile a tu mamá ${$$(r.mama)}</b> para la ${esc(t.nombre)}. Vence el ${fFecha(r.vto)}.`, btn: 'Ya me lo pasó', act: () => cobrarReintegro(kc, r.mama, t, 'Reintegro mamá') });
    if (r.faltaUSD > .009 && r.vto >= h) out.push({ cls: 'azul', html: `<b>Comprá ${us(r.faltaUSD)}</b> para pagar en dólares la ${esc(t.nombre)} antes del ${fFecha(r.vto)}. Así no pagás la percepción del 30%.` });
    if (r.vto < h && r.faltaARS > 1) out.push({ cls: 'rojo', html: `<b>${esc(t.nombre)} vencida</b> el ${fFecha(r.vto)}: faltan ${$$(r.faltaARS)}. Cada día suma interés (6% mensual).` });
  }
  const { serie } = proyectar(Math.max(45, S.config.horizonte), 'pesimista');
  const rojo = serie.find(s => s.saldo < 0);
  if (rojo) out.push({ cls: 'rojo', html: (rojo.fecha === h ? `<b>Hoy estás en ${$$(rojo.saldo)}</b>.` : `<b>El ${fFecha(rojo.fecha)} quedarías en ${$$(rojo.saldo)}</b> si no entra más plata que la estimada.`) + ` Si entrás en descubierto, el banco cobra un 155% anual: es más caro que financiar la tarjeta.`, btn: 'Qué hacer', act: () => modalQueHacer(rojo) });
  else { const bajo = serie.find(s => s.saldo < S.config.colchon); if (bajo) out.push({ cls: 'ambar', html: `El ${fFecha(bajo.fecha)} bajarías del colchón (${$$(bajo.saldo)}).` }); }
  const reserva = reservaVencimientos();
  if (reserva.falta > 0) out.push({ cls: 'azul', html: `<b>Separá ${$$(reserva.falta)}</b> de lo que cobres hasta el ${fFecha(reserva.hasta)}: es lo que te falta para lo que vence en 10 días.` });
  return out;
}
function reservaVencimientos() {
  const h = hoy(), hasta = addDias(h, 10);
  const ev = eventos(10, 'pesimista').filter(e => e.monto < 0 && e.fecha <= hasta);
  const total = -ev.reduce((a, e) => a + e.monto, 0);
  return { total, falta: Math.max(0, total - liquidezHoy()), hasta };
}
function vencimientos(dias) {
  const h = hoy(), fin = addDias(h, dias);
  return eventos(dias, 'pesimista').filter(e => (e.tipo === 'pago' || e.tipo === 'tarjeta') && e.fecha <= fin);
}

/* ============ Acciones ============ */
function nuevoMov(m) { m.id = uid(); m.creado = Date.now(); S.movs.push(m); guardar(); return m; }
function cobrarReintegro(clave, monto, t, origen) {
  const destino = t?.cuentaPago || S.cuentas[0]?.id;
  nuevoMov({ tipo: 'ingreso', fecha: hoy(), monto, moneda: 'ARS', origen, cuenta: destino, nota: `${origen} ${t ? t.nombre : ''}`.trim() });
  S.cobros[clave] = hoy(); guardar(); render(); toast('Listo, anotado');
}
function marcarPagado(ev) {
  const r = ev.rec, monto = Math.abs(ev.monto);
  // Evita marcar por error el de la semana que viene (así se duplicó el peluquero)
  if (ev.fechaReal > addDias(hoy(), 1) && !confirm(`Este pago es del ${fDia(ev.fechaReal)}, todavía no llegó. ¿Ya lo pagaste por adelantado?`)) return;
  formulario({
    titulo: `Pagar: ${r.nombre}`,
    campos: [
      { k: 'monto', l: 'Monto pagado', tipo: 'monto', v: Math.round(monto) },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: hoy() },
      { k: 'cuenta', l: 'Desde', tipo: 'select', ops: S.cuentas.map(c => [c.id, c.nombre]), v: r.cuenta || S.cuentas[0]?.id }
    ],
    ok: v => {
      const m = nuevoMov({ tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto', fecha: v.fecha, monto: numero(v.monto), moneda: r.moneda || 'ARS', cat: r.cat, origen: r.origen, cuenta: v.cuenta, nota: r.nombre, quien: r.quien, miParte: r.miParte, recId: r.id });
      S.hechos[claveHecho(r, ev.fechaReal)] = m.id; guardar(); render(); toast('Marcado como pagado');
    }
  });
}

/* ============ Pantallas ============ */
let vista = 'inicio', calMes = claveMes(hoy()), calSel = hoy(), movMes = claveMes(hoy());
const TITULOS = { inicio: 'Inicio', calendario: 'Calendario', movimientos: 'Movimientos', tarjetas: 'Tarjetas', ajustes: 'Ajustes' };
function render() {
  $('#titulo').textContent = TITULOS[vista];
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('act', b.dataset.v === vista));
  $('#estado-mep').textContent = textoCabecera();
  const v = $('#vista');
  if (!S.cuentas.length && vista !== 'ajustes') { v.innerHTML = pantallaBienvenida(); enlazar(v); return; }
  v.innerHTML = ({ inicio: pInicio, calendario: pCalendario, movimientos: pMovimientos, tarjetas: pTarjetas, ajustes: pAjustes })[vista]();
  enlazar(v);
}
const acciones = {}; let nAcc = 0;
function acc(fn) { const id = 'a' + (nAcc++); acciones[id] = fn; return `data-acc="${id}"`; }
function enlazar(el) {
  el.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); acciones[b.dataset.acc]?.(); }));
  el.querySelectorAll('input[data-importar]').forEach(i => i.addEventListener('change', () => { if (i.files[0]) importarDe(i.files[0]); i.value = ''; }));
}
// Botón de importar: un selector de archivos real dentro de una etiqueta (funciona en todos los navegadores, también en el celu).
const botonImportar = (texto, clase = 'btn') => `<label class="${clase}" style="display:inline-block;cursor:pointer">${texto}<input type="file" accept=".json,application/json" data-importar style="display:none"></label>`;

function pantallaBienvenida() {
  return `<div class="card"><h2>Bienvenido</h2><p>Para empezar, importá tus datos iniciales (el archivo <b>datos-iniciales.json</b>) o cargá tus cuentas a mano desde Ajustes.</p>
  <div class="btns">${botonImportar('Importar datos')}<button class="btn sec" ${acc(() => { vista = 'ajustes'; render(); })}>Ir a Ajustes</button></div></div>`;
}

function pInicio() {
  const liq = liquidezHoy(), lib = libreParaGastar(), avs = avisos();
  const sinSaldo = S.cuentas.some(c => !c.saldoTs);
  let h = '';
  if (sinSaldo) h += `<div class="aviso ambar"><span><b>Cargá el saldo de hoy</b> de cada cuenta para que los números sean reales.</span><button class="btn chico" ${acc(modalSaldos)}>Cargar</button></div>`;
  h += `<div class="card"><h2>Plata disponible hoy <button class="btn chico sec acc" ${acc(modalSaldos)}>Ajustar</button></h2><div class="grande ${liq < 0 ? 'neg' : ''}">${$$(liq)}</div>`;
  h += S.cuentas.map(c => `<div class="fila"><div class="izq"><div class="t">${esc(c.nombre)}</div></div><div class="num ${saldoCuenta(c) < 0 ? 'neg' : ''}">${c.moneda === 'USD' ? us(saldoCuenta(c)) : $$(saldoCuenta(c))}</div></div>`).join('') + '</div>';
  h += `<div class="card"><h2>Podés gastar libremente</h2><div class="medio ${lib.libre < 0 ? 'neg' : 'pos'}">${lib.libre < 0 ? 'Nada por ahora' : $$(lib.libre)}</div>
    <div class="sub">${lib.libre < 0 ? `En los próximos 35 días te faltan ${$$(-lib.libre)} para cubrir los vencimientos y mantener el colchón de ${$$(S.config.colchon)}.` : `Sin bajar del colchón de ${$$(S.config.colchon)} en los próximos 35 días, contando solo los ingresos del escenario pesimista.`}</div></div>`;
  h += cardMetas();
  if (avs.length) h += `<div class="card"><h2>Avisos</h2>${avs.map(a => `<div class="aviso ${a.cls}"><span>${a.html}</span>${a.btn ? `<button class="btn chico sec" ${acc(a.act)}>${a.btn}</button>` : ''}</div>`).join('')}</div>`;
  const vs = vencimientos(7);
  h += `<div class="card"><h2>Vence en los próximos 7 días</h2>${vs.length ? vs.map(e => filaEvento(e, true)).join('') : '<div class="vacio">Nada por ahora.</div>'}</div>`;
  h += cardGrafico();
  h += cardAuto();
  h += cardRendimiento();
  h += cardCategorias();
  return h;
}

/* --- Metas de la semana: horas de Uber y tartas de ÉBANO --- */
const lunesDe = f => { const d = parse(f); return addDias(f, -((d.getDay() + 6) % 7)); };
const fHoras = h => { const t = Math.round(h * 60); return `${Math.floor(t / 60)} h ${pad(t % 60)} m`; };
function leerHoras(v) { // acepta "5:30", "5h30", "5,5" o "5.5"
  const s = String(v || '').trim().toLowerCase().replace(/\s/g, '');
  const m = s.match(/^(\d+)(?:[:h](\d{1,2})m?)?$/);
  if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
  return Number(s.replace(',', '.')) || 0;
}
function semana(f = hoy()) {
  const desde = lunesDe(f), hasta = addDias(desde, 6);
  const turnos = S.turnos.filter(t => t.fecha >= desde && t.fecha <= hasta);
  const tartas = S.tartas.filter(t => t.fecha >= desde && t.fecha <= hasta);
  return { desde, hasta, turnos, horas: turnos.reduce((a, t) => a + (t.horas || 0), 0), ganado: turnos.reduce((a, t) => a + (t.ganado || 0), 0), tartas: tartas.reduce((a, t) => a + (Number(t.cantidad) || 0), 0), listaTartas: tartas };
}
function barraMeta(valor, meta) { const p = meta ? Math.min(100, valor / meta * 100) : 0; return `<div class="barra"><i style="width:${p.toFixed(1)}%;${p >= 100 ? 'background:var(--verde)' : ''}"></i></div>`; }
function cardMetas() {
  const c = S.config, s = semana(), h = hoy();
  const diasRestantes = diasEntre(h, s.hasta) + 1;
  const faltaH = Math.max(0, (c.metaUberHoras || 0) - s.horas), faltaT = Math.max(0, (c.metaTartas || 0) - s.tartas);
  const porHora = s.horas ? s.ganado / s.horas : null;
  const netoSemana = s.ganado - s.horas * (c.costoHoraAuto || 0);
  return `<div class="card"><h2>Metas de la semana <span class="acc">${fCorta(s.desde)} al ${fCorta(s.hasta)}</span></h2>
   <div class="fila" style="display:block"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="t">AUTO</div><div class="d">Uber, Cabify y fletes · ${fHoras(s.horas)} de ${c.metaUberHoras} h${s.ganado ? ` · ${$$(s.ganado)}${porHora ? ` (${$$(porHora)}/h)` : ''}` : ''}</div></div><button class="btn chico" ${acc(() => modalTurno())}>+ Turno</button></div>
    ${barraMeta(s.horas, c.metaUberHoras)}
    <div class="d" style="margin-top:4px">${faltaH > 0 ? `Faltan ${fHoras(faltaH)} en ${diasRestantes} ${diasRestantes === 1 ? 'día' : 'días'} (unas ${fHoras(faltaH / diasRestantes)} por día).` : 'Meta cumplida.'}${s.ganado ? ` Neto estimado: ${$$(netoSemana)}.` : ''}</div></div>
   <div class="fila" style="display:block"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><div class="t">ÉBANO</div><div class="d">${s.tartas} de ${c.metaTartas} tartas</div></div><button class="btn chico" ${acc(() => modalTartas())}>+ Tartas</button></div>
    ${barraMeta(s.tartas, c.metaTartas)}
    <div class="d" style="margin-top:4px">${faltaT > 0 ? `Faltan ${faltaT} ${faltaT === 1 ? 'tarta' : 'tartas'} esta semana.` : 'Meta cumplida.'}</div></div>
   ${s.turnos.length || s.listaTartas.length ? `<div class="d" style="margin-top:6px">${[...s.turnos.map(t => ({ f: t.fecha, txt: `${t.plataforma || 'Uber'} ${fHoras(t.horas)}${t.ganado ? ' · ' + $$(t.ganado) : ''}`, ed: () => modalTurno(t) })), ...s.listaTartas.map(t => ({ f: t.fecha, txt: `${t.cantidad} ${Number(t.cantidad) === 1 ? 'tarta' : 'tartas'}${t.nota ? ' · ' + t.nota : ''}`, ed: () => modalTartas(t) }))].sort((a, b) => a.f.localeCompare(b.f)).map(x => `<span class="tag" style="cursor:pointer;margin:2px 4px 2px 0" ${acc(x.ed)}>${DIAS[parse(x.f).getDay()].slice(0, 3)} ${esc(x.txt)}</span>`).join('')}</div>` : ''}
  </div>`;
}
function cardRendimiento() {
  const tur = S.turnos.filter(t => t.horas > 0 && t.ganado > 0 && t.plataforma !== 'Fletes'); // los fletes son por encargo: no sirven para elegir días
  if (tur.length < 3) return '';
  const por = Array.from({ length: 7 }, () => ({ h: 0, g: 0, n: 0 }));
  for (const t of tur) { const d = parse(t.fecha).getDay(); por[d].h += t.horas; por[d].g += t.ganado; por[d].n++; }
  const orden = [1, 2, 3, 4, 5, 6, 0].filter(d => por[d].n);
  const mejor = orden.reduce((a, d) => (por[d].g / por[d].h > por[a].g / por[a].h ? d : a), orden[0]);
  const totH = tur.reduce((a, t) => a + t.horas, 0), totG = tur.reduce((a, t) => a + t.ganado, 0);
  const costo = S.config.costoHoraAuto || 0;
  return `<div class="card"><h2>Cuánto rinde cada día (Uber y Cabify)</h2>
   <div class="sub">Promedio general: ${$$(totG / totH)} por hora (neto ~${$$(totG / totH - costo)}), con ${tur.length} días cargados.</div>
   <table class="t" style="margin-top:6px"><tr><th>Día</th><th class="r">Días</th><th class="r">Horas</th><th class="r">Por hora</th><th class="r">Neto/h</th></tr>
   ${orden.map(d => { const x = por[d], ph = x.g / x.h; return `<tr${d === mejor ? ' style="font-weight:600"' : ''}><td>${DIAS[d]}</td><td class="r">${x.n}</td><td class="r">${x.h.toFixed(1)}</td><td class="r num">${$$(ph)}</td><td class="r num">${$$(ph - costo)}</td></tr>`; }).join('')}</table>
   <div class="ayuda">Neto = por hora menos ${$$(costo)} de GNC y desgaste (se cambia en Ajustes). Cuantos más turnos cargues, más preciso.</div></div>`;
}
function modalTurno(t) {
  const nuevo = !t; t = t || { fecha: hoy(), plataforma: 'Uber' };
  formulario({
    titulo: nuevo ? 'Turno de auto' : 'Editar turno',
    campos: [
      { k: 'plataforma', tipo: 'chips', v: t.plataforma || 'Uber', ops: [['Uber', 'Uber'], ['Cabify', 'Cabify'], ['Fletes', 'Flete']] },
      { k: 'horas', l: 'Horas conectado', v: t.horas ? fHoras(t.horas).replace(' h ', ':').replace(' m', '') : '', ayuda: 'Como aparece en la app: por ejemplo 5:30 o 5h30.' },
      { k: 'ganado', l: 'Ganado ese día (lo que dice la app)', tipo: 'monto', v: t.ganado || '' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: t.fecha }
    ],
    extra: '<div class="ayuda">Esto mide horas y rendimiento. La plata cargala como ingreso el día que te la pagan (Uber y Cabify pagan por semana).</div>',
    ok: v => { const horas = leerHoras(v.horas); if (!horas) { toast('Poné las horas'); return false; } Object.assign(t, { plataforma: v.plataforma, horas, ganado: numero(v.ganado), fecha: v.fecha }); if (nuevo) { t.id = uid(); S.turnos.push(t); } guardar(); toast('Turno guardado'); },
    borrar: nuevo ? null : () => { S.turnos = S.turnos.filter(x => x.id !== t.id); guardar(); }
  });
}
function modalTartas(t) {
  const nuevo = !t; t = t || { fecha: hoy(), cantidad: 1 };
  formulario({
    titulo: nuevo ? 'Tartas vendidas' : 'Editar tartas',
    campos: [
      { k: 'cantidad', l: 'Cantidad de tartas', tipo: 'number', v: t.cantidad },
      { k: 'fecha', l: 'Fecha de entrega', tipo: 'date', v: t.fecha },
      { k: 'nota', l: 'Nota (opcional: cliente o N° de pedido)', v: t.nota || '' }
    ],
    extra: '<div class="ayuda">Contá solo las vendidas, no los regalos. La plata cargala como ingreso de ÉBANO cuando la cobres.</div>',
    ok: v => { const n = Math.round(numero(v.cantidad)); if (!n) { toast('Poné la cantidad'); return false; } Object.assign(t, { cantidad: n, fecha: v.fecha, nota: v.nota.trim() }); if (nuevo) { t.id = uid(); S.tartas.push(t); } guardar(); toast('Anotado'); },
    borrar: nuevo ? null : () => { S.tartas = S.tartas.filter(x => x.id !== t.id); guardar(); }
  });
}
function filaEvento(e, conBoton) {
  const tag = e.atrasado ? '<span class="tag venc">atrasado</span>' : '';
  let btn = '';
  if (conBoton && e.tipo === 'pago' && e.rec) btn = `<button class="btn chico sec" ${acc(() => marcarPagado(e))}>Pagado</button>`;
  if (conBoton && e.tipo === 'tarjeta') btn = `<button class="btn chico sec" ${acc(() => modalPagoTarjeta(e.resumen))}>Pagar</button>`;
  const extra = e.tipo === 'tarjeta' && e.resumen.faltaUSD > .009 ? `<div class="d">incluye ${us(e.resumen.faltaUSD)}</div>` : '';
  return `<div class="fila"><div class="izq"><div class="t">${esc(e.desc)}${tag}</div><div class="d">${fDia(e.fechaReal || e.fecha)}</div>${extra}</div><div class="num ${e.monto < 0 ? '' : 'pos'}">${$$(e.monto)}</div>${btn}</div>`;
}
let grafDias = null, grafEsc = null;
function cardGrafico() {
  const dias = grafDias || S.config.horizonte, esc_ = grafEsc || S.config.escenario;
  const { serie } = proyectar(dias, esc_);
  const W = 600, H = 170, P = 6;
  const vals = serie.map(s => s.saldo).concat([0, S.config.colchon]);
  const max = Math.max(...vals), min = Math.min(...vals), rango = (max - min) || 1;
  const x = i => P + i * (W - 2 * P) / (serie.length - 1), y = v => P + (max - v) * (H - 2 * P) / rango;
  const pts = serie.map((s, i) => `${x(i).toFixed(1)},${y(s.saldo).toFixed(1)}`).join(' ');
  const minS = serie.reduce((a, s) => s.saldo < a.saldo ? s : a, serie[0]);
  const fin = serie[serie.length - 1];
  const marcas = [];
  for (let i = 1; i < serie.length; i++) if (serie[i].fecha.endsWith('-01')) marcas.push(`<line x1="${x(i)}" x2="${x(i)}" y1="${P}" y2="${H - P}" stroke="#e3e8ee"/><text x="${x(i) + 3}" y="${H - 8}" font-size="11" fill="#8896a6">${MESES[Number(serie[i].fecha.slice(5, 7)) - 1].slice(0, 3)}</text>`);
  return `<div class="card"><h2>Saldo proyectado <span class="acc"><span class="seg">${[30, 90, 365].map(d => `<button class="${d === dias ? 'on' : ''}" ${acc(() => { grafDias = d; render(); })}>${d === 365 ? '12 m' : d + ' d'}</button>`).join('')}</span></span></h2>
  <div class="seg" style="margin-bottom:6px">${['pesimista', 'normal'].map(e => `<button class="${e === esc_ ? 'on' : ''}" ${acc(() => { grafEsc = e; render(); })}>${e === 'pesimista' ? 'Pesimista' : 'Normal'}</button>`).join('')}</div>
  <svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${marcas.join('')}
   <line x1="${P}" x2="${W - P}" y1="${y(0)}" y2="${y(0)}" stroke="#b3261e" stroke-width="1" opacity=".5"/>
   <line x1="${P}" x2="${W - P}" y1="${y(S.config.colchon)}" y2="${y(S.config.colchon)}" stroke="#9a6700" stroke-width="1" stroke-dasharray="4 4"/>
   <polyline points="${pts}" fill="none" stroke="#4a6785" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>
  <div class="leyenda"><span><i style="background:#4a6785"></i>Saldo</span><span><i style="background:#9a6700"></i>Colchón</span><span><i style="background:#b3261e"></i>Cero</span></div>
  <div class="fila"><div class="izq"><div class="t">Punto más bajo</div><div class="d">${fFecha(minS.fecha)}</div></div><div class="num ${minS.saldo < 0 ? 'neg' : ''}">${$$(minS.saldo)}</div></div>
  <div class="fila"><div class="izq"><div class="t">Al final del período</div><div class="d">${fFecha(fin.fecha)}</div></div><div class="num ${fin.saldo < 0 ? 'neg' : ''}">${$$(fin.saldo)}</div></div></div>`;
}
function gastosDelMes(k) {
  // Gastos del mes por categoría (tu parte). Incluye compras con tarjeta en la fecha de compra.
  const out = {};
  for (const m of S.movs) {
    if (m.tipo !== 'gasto' || claveMes(m.fecha) !== k) continue;
    if (m.cicloInicio && (Number(m.cuotas) || 1) > 1 && m.fecha < S.config.inicio) continue; // cuotas viejas importadas
    const parte = m.quien === 'mama' ? 0 : (m.miParte ?? 1);
    out[m.cat || 'Otros'] = (out[m.cat || 'Otros'] || 0) + enPesos(m.monto, m.moneda) * parte;
  }
  for (const r of S.recs) {
    if (r.tipo !== 'gasto' || !r.tarjeta || r.quien === 'mama') continue;
    const [y, mm] = k.split('-').map(Number);
    for (const f of ocurrencias(r, `${k}-01`, `${k}-${pad(diasDelMes(y, mm))}`)) {
      if (f > hoy() || f < S.config.inicio) continue;
      out[r.cat || 'Otros'] = (out[r.cat || 'Otros'] || 0) + enPesos(montoRec(r, f), r.moneda) * (r.miParte ?? 1);
    }
  }
  return out;
}
function cardCategorias() {
  const k = claveMes(hoy()), g = gastosDelMes(k), ant = gastosDelMes(sumarMeses(k, -1));
  const filas = Object.entries(g).sort((a, b) => b[1] - a[1]);
  const total = filas.reduce((a, x) => a + x[1], 0), totAnt = Object.values(ant).reduce((a, x) => a + x, 0);
  if (!filas.length) return '';
  const max = filas[0][1];
  return `<div class="card"><h2>Gastos de ${fMes(k)} (tu parte)</h2><div class="medio">${$$(total)}</div>${totAnt ? `<div class="sub">El mes pasado: ${$$(totAnt)}</div>` : ''}
  ${filas.map(([c, v]) => `<div class="fila" style="display:block"><div style="display:flex;justify-content:space-between"><span>${esc(c)}</span><span class="num">${$$(v)}</span></div><div class="barra"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>`;
}
function cardAuto() {
  const k = claveMes(hoy());
  const ing = S.movs.filter(m => m.tipo === 'ingreso' && ORIG_AUTO.includes(m.origen) && claveMes(m.fecha) === k).reduce((a, m) => a + m.monto, 0);
  const gas = S.movs.filter(m => m.tipo === 'gasto' && CATS_AUTO.includes(m.cat) && claveMes(m.fecha) === k).reduce((a, m) => a + enPesos(m.monto, m.moneda) * (m.miParte ?? 1), 0)
    + S.recs.filter(r => r.tipo === 'gasto' && CATS_AUTO.includes(r.cat)).reduce((a, r) => a + ocurrencias(r, `${k}-01`, hoy()).filter(f => f >= S.config.inicio).reduce((b, f) => b + montoRec(r, f), 0), 0);
  if (!ing && !gas) return '';
  return `<div class="card"><h2>Auto este mes (Uber, Cabify, fletes)</h2><div class="grid2"><div><div class="sub">Cobrado</div><div class="medio">${$$(ing)}</div></div><div><div class="sub">Gastos del auto</div><div class="medio">${$$(gas)}</div></div></div>
  <div class="fila"><div class="izq"><div class="t">Te deja</div></div><div class="num medio ${ing - gas < 0 ? 'neg' : 'pos'}">${$$(ing - gas)}</div></div></div>`;
}

/* --- Calendario --- */
function pCalendario() {
  const [y, m] = calMes.split('-').map(Number);
  const primero = new Date(y, m - 1, 1), desde = addDias(iso(primero), -((primero.getDay() + 6) % 7));
  const finMes = `${calMes}-${pad(diasDelMes(y, m))}`;
  const h = hoy();
  const dias = Math.max(0, diasEntre(h, addDias(finMes, 7)));
  const { serie, ev } = proyectar(Math.min(400, dias + 1));
  const saldoDe = f => serie.find(s => s.fecha === f)?.saldo;
  const porDia = {};
  for (const e of ev) if (!e.diario && e.tipo !== 'estimado') (porDia[e.fecha] = porDia[e.fecha] || []).push(e);
  for (const mv of S.movs) if (mv.fecha < h && !(mv.cicloInicio && mv.fecha < S.config.inicio)) (porDia[mv.fecha] = porDia[mv.fecha] || []).push({ desc: mv.nota || mv.cat || mv.origen || mv.tipo, monto: (mv.tipo === 'ingreso' ? 1 : -1) * mv.monto, real: true, mov: mv });
  let celdas = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => `<div class="dn">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const f = addDias(desde, i); if (i >= 35 && claveMes(f) !== calMes) break;
    const lista = porDia[f] || [], neto = lista.reduce((a, e) => a + e.monto, 0), s = saldoDe(f);
    celdas += `<div class="dia ${claveMes(f) !== calMes ? 'fuera' : ''} ${f === h ? 'hoy' : ''} ${f === calSel ? 'sel' : ''} ${s != null && s < 0 ? 'rojo' : ''}" ${acc(() => { calSel = f; render(); })}><span class="n">${Number(f.slice(8))}</span>${lista.length ? `<span class="m ${neto < 0 ? 'neg' : 'pos'}">${neto < 0 ? '−' : '+'}${Math.round(Math.abs(neto) / 1000).toLocaleString('es-AR')}k</span>` : ''}</div>`;
  }
  const sel = porDia[calSel] || [], sS = saldoDe(calSel);
  return `<div class="card"><div class="cal-cab"><button class="btn sec chico" ${acc(() => { calMes = sumarMeses(calMes, -1); render(); })}>‹</button><b>${fMes(calMes)}</b><button class="btn sec chico" ${acc(() => { calMes = sumarMeses(calMes, 1); render(); })}>›</button></div><div class="cal">${celdas}</div>
  <div class="sub" style="margin-top:6px">Rojo: días en que el saldo proyectado queda negativo.</div></div>
  <div class="card"><h2>${fDia(calSel)} ${sS != null ? `<span class="acc">saldo proyectado: <b class="${sS < 0 ? 'neg' : ''}">${$$(sS)}</b></span>` : ''}</h2>
  ${sel.length ? sel.map(e => e.real ? `<div class="fila click" ${acc(() => editarMov(e.mov))}><div class="izq"><div class="t">${esc(e.desc)}</div><div class="d">registrado</div></div><div class="num ${e.monto > 0 ? 'pos' : ''}">${$$(e.monto)}</div></div>` : filaEvento(e, true)).join('') : '<div class="vacio">Sin movimientos.</div>'}</div>`;
}

/* --- Movimientos --- */
function pMovimientos() {
  const lista = S.movs.filter(m => claveMes(m.fecha) === movMes && !(m.cicloInicio && m.fecha < S.config.inicio)).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado - a.creado));
  const ing = lista.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + enPesos(m.monto, m.moneda), 0);
  const gas = lista.filter(m => m.tipo === 'gasto').reduce((a, m) => a + enPesos(m.monto, m.moneda) * (m.quien === 'mama' ? 0 : (m.miParte ?? 1)), 0);
  let h = `<div class="card"><div class="cal-cab"><button class="btn sec chico" ${acc(() => { movMes = sumarMeses(movMes, -1); render(); })}>‹</button><b>${fMes(movMes)}</b><button class="btn sec chico" ${acc(() => { movMes = sumarMeses(movMes, 1); render(); })}>›</button></div>
  <div class="grid2"><div><div class="sub">Ingresos</div><div class="medio pos">${$$(ing)}</div></div><div><div class="sub">Gastos (tu parte)</div><div class="medio">${$$(gas)}</div></div></div></div>`;
  if (!lista.length) return h + '<div class="card"><div class="vacio">No hay movimientos este mes. Tocá + para cargar uno.</div></div>';
  let dia = '';
  h += '<div class="card">';
  for (const m of lista) {
    if (m.fecha !== dia) { dia = m.fecha; h += `<h2 style="margin-top:10px">${fDia(dia)}</h2>`; }
    const tags = (m.quien === 'mama' ? '<span class="tag mama">mamá</span>' : m.quien === 'pareja' ? '<span class="tag pareja">½ pareja</span>' : '') + (m.cuotas > 1 ? `<span class="tag">${m.cuotas} cuotas</span>` : '');
    const desc = m.tipo === 'ingreso' ? (m.origen || 'Ingreso') : m.tipo === 'pagoTarjeta' ? `Pago ${tarjeta(m.tarjeta)?.nombre || 'tarjeta'}` : m.tipo === 'transferencia' ? (m.destino ? `Transferencia a ${cuenta(m.destino)?.nombre || ''}` : 'Pago a otra persona') : (m.cat || 'Gasto');
    const signo = m.tipo === 'ingreso' ? 1 : -1;
    h += `<div class="fila click" ${acc(() => editarMov(m))}><div class="izq"><div class="t">${esc(desc)}${tags}</div><div class="d">${esc([m.nota, nombreMedio(m)].filter(Boolean).join(' · '))}</div></div><div class="num ${signo > 0 ? 'pos' : ''}">${m.moneda === 'USD' ? (signo < 0 ? '-' : '') + us(m.monto) : $$(signo * m.monto)}</div></div>`;
  }
  return h + '</div>';
}

/* --- Tarjetas --- */
function pTarjetas() {
  if (!S.tarjetas.length) return '<div class="card"><div class="vacio">No hay tarjetas cargadas. Agregalas en Ajustes.</div></div>';
  return S.tarjetas.map(t => {
    const pend = resumenesPendientes(t, addDias(hoy(), 70));
    const actual = pend[0] || resumen(t, claveDeCompra(t, hoy()));
    const prox = [];
    for (let i = 0, k = actual.clave; i < 6; i++, k = sumarMeses(k, 1)) {
      const r = resumen(t, k);
      const cuotas = r.cargos.filter(c => c.cuota).reduce((a, c) => a + enPesos(c.monto, c.moneda), 0);
      prox.push({ r, cuotas });
    }
    const cuotasVivas = S.movs.filter(m => m.tarjeta === t.id && (Number(m.cuotas) || 1) > 1).map(m => {
      const k0 = m.cicloInicio || claveDeCompra(t, m.fecha), n = Number(m.cuotas), i = mesesEntre(k0, actual.clave);
      return { m, i, n, resta: n - i - 1, cuota: m.cuotaMonto || m.monto / n };
    }).filter(x => x.i < x.n && x.resta >= 0 && x.i >= 0 || (x.i < 0));
    return `<div class="card"><h2>${esc(t.nombre)} <span class="acc"><button class="btn chico sec" ${acc(() => modalResumen(t, actual.clave))}>Cargar resumen</button></span></h2>
     ${pend.map(r => `<div class="fila"><div class="izq"><div class="t">Resumen ${r.estimado ? '<span class="tag">estimado</span>' : ''}${r.vto < hoy() && r.faltaARS > 1 ? '<span class="tag venc">vencido</span>' : ''}</div>
       <div class="d">Cierre ${fFecha(r.cierre)} · vence ${fFecha(r.vto)}${r.minimo ? ` · mínimo ${$$(r.minimo)}` : ''}</div>
       <div class="d">Total ${$$(r.total)}${r.totalUSD ? ' + ' + us(r.totalUSD) : ''} · pagado ${$$(r.pagadoARS)}${r.pagadoUSD ? ' + ' + us(r.pagadoUSD) : ''}</div>
       ${r.noPagar > 0 ? `<div class="d">Sin pagar a propósito: ${$$(r.noPagar)} (se acredita el mes que viene)</div>` : ''}
       ${r.mama > 0 ? `<div class="d">Parte de tu mamá: ${$$(r.mama)} ${S.cobros['mama|' + t.id + '|' + r.clave] ? '(ya te la pasó)' : '(pendiente)'}</div>` : ''}</div>
       <div style="text-align:right"><div class="num medio">${$$(r.faltaARS)}</div>${r.faltaUSD > .009 ? `<div class="num">+ ${us(r.faltaUSD)}</div>` : ''}<button class="btn chico" style="margin-top:4px" ${acc(() => modalPagoTarjeta(r))}>Registrar pago</button></div></div>`).join('') || '<div class="vacio">Sin resúmenes pendientes.</div>'}
     <h2 style="margin-top:14px">Próximos resúmenes</h2>
     <table class="t"><tr><th>Vence</th><th class="r">Cuotas</th><th class="r">Total</th></tr>${prox.map(p => `<tr><td>${fFecha(p.r.vto)}${p.r.estimado ? '' : ' ✓'}</td><td class="r num">${$$(p.cuotas)}</td><td class="r num">${$$(p.r.total + p.r.totalUSD * mep())}</td></tr>`).join('')}</table>
     <div class="ayuda">"Total" incluye cuotas, débitos automáticos y compras ya cargadas. ✓ = resumen real cargado.</div>
     ${cuotasVivas.length ? `<h2 style="margin-top:14px">Compras en cuotas</h2>${cuotasVivas.map(x => `<div class="fila click" ${acc(() => editarMov(x.m))}><div class="izq"><div class="t">${esc(x.m.nota || x.m.cat)}${x.m.quien === 'mama' ? '<span class="tag mama">mamá</span>' : x.m.quien === 'pareja' ? '<span class="tag pareja">½ pareja</span>' : ''}</div><div class="d">${x.i < 0 ? 'empieza más adelante' : `cuota ${x.i + 1} de ${x.n} en este resumen · quedan ${x.resta}`}</div></div><div class="num">${$$(x.cuota)}</div></div>`).join('')}` : ''}
    </div>`;
  }).join('');
}

/* --- Ajustes --- */
function pAjustes() {
  const c = S.config;
  return `<div class="card"><h2>Cuentas <button class="btn chico sec acc" ${acc(() => editarCuenta())}>+ Agregar</button></h2>
   ${S.cuentas.map(x => `<div class="fila click" ${acc(() => editarCuenta(x))}><div class="izq"><div class="t">${esc(x.nombre)}</div><div class="d">${esc(x.tipo)} · ${x.moneda}${x.descubierto ? ` · descubierto hasta ${$$(x.descubierto)}` : ''}</div></div><div class="num">${x.moneda === 'USD' ? us(saldoCuenta(x)) : $$(saldoCuenta(x))}</div></div>`).join('') || '<div class="vacio">Sin cuentas.</div>'}</div>
  <div class="card"><h2>Tarjetas <button class="btn chico sec acc" ${acc(() => editarTarjeta())}>+ Agregar</button></h2>
   ${S.tarjetas.map(t => `<div class="fila click" ${acc(() => editarTarjeta(t))}><div class="izq"><div class="t">${esc(t.nombre)}</div><div class="d">Cierre ~día ${t.cierreDia} · vence ~día ${t.vtoDia} · se paga desde ${esc(cuenta(t.cuentaPago)?.nombre || '—')}</div></div></div>`).join('') || '<div class="vacio">Sin tarjetas.</div>'}</div>
  <div class="card"><h2>Gastos e ingresos fijos <button class="btn chico sec acc" ${acc(() => editarRec())}>+ Agregar</button></h2>
   ${S.recs.slice().sort((a, b) => (a.activo === false) - (b.activo === false) || a.nombre.localeCompare(b.nombre)).map(r => `<div class="fila click" ${acc(() => editarRec(r))} style="${r.activo === false ? 'opacity:.5' : ''}"><div class="izq"><div class="t">${esc(r.nombre)}${r.quien === 'mama' ? '<span class="tag mama">mamá</span>' : r.quien === 'pareja' ? '<span class="tag pareja">½ pareja</span>' : ''}</div><div class="d">${descFrec(r)} · ${esc(nombreMedio(r) || 'efectivo')}</div></div><div class="num ${r.tipo === 'ingreso' ? 'pos' : ''}">${r.moneda === 'USD' ? us(r.monto) : $$(r.monto)}</div></div>`).join('') || '<div class="vacio">Sin fijos.</div>'}</div>
  <div class="card"><h2>Ingresos estimados (variables) <button class="btn chico sec acc" ${acc(() => editarIngEst())}>+ Agregar</button></h2>
   <div class="ayuda" style="margin-bottom:6px">Lo que esperás cobrar por mes. La proyección usa el pesimista para los avisos.</div>
   ${S.ingresosEst.map(ie => `<div class="fila click" ${acc(() => editarIngEst(ie))}><div class="izq"><div class="t">${esc(ie.origen)}</div><div class="d">${ie.patron === 'lunes' ? 'cobro semanal (lunes)' : 'día a día'}${ie.hasta ? ' · hasta ' + fFecha(ie.hasta) : ''}</div></div><div class="num">${$$(ie.pesimista)} / ${$$(ie.normal)}</div></div>`).join('') || '<div class="vacio">Sin estimaciones.</div>'}</div>
  <div class="card"><h2>Gastos variables estimados <button class="btn chico sec acc" ${acc(() => editarGastoEst())}>+ Agregar</button></h2>
   <div class="ayuda" style="margin-bottom:6px">Lo que gastás por mes en el día a día (súper, comida, GNC...). La proyección lo reparte día a día.</div>
   ${(S.gastosEst || []).map(ge => `<div class="fila click" ${acc(() => editarGastoEst(ge))}><div class="izq"><div class="t">${esc(ge.nombre)}</div><div class="d">${ge.pausa ? 'se pausa en vacaciones' : 'todo el año'}</div></div><div class="num">${$$(ge.mensual)}</div></div>`).join('') || '<div class="vacio">Sin estimaciones.</div>'}</div>
  <div class="card"><h2>Configuración</h2>
   <div class="fila click" ${acc(modalConfig)}><div class="izq"><div class="t">Colchón, avisos e inflación</div><div class="d">Colchón ${$$(c.colchon)} · aviso ${c.diasAviso} días antes · inflación ${c.inflacion}% mensual · parte de la pareja: ${c.parejaReintegra ? 'se cuenta como reintegro' : 'no se cuenta'}</div></div></div>
   <div class="fila"><div class="izq"><div class="t">Dólar MEP</div><div class="d">${c.mep ? `${$$(c.mep)} (${fFecha(c.mepFecha)})` : 'sin dato'}</div></div><button class="btn chico sec" ${acc(() => traerMEP(true))}>Actualizar</button><button class="btn chico sec" ${acc(modalMEP)}>A mano</button></div>
   ${S.deudas.map(d => `<div class="fila"><div class="izq"><div class="t">Deuda: ${esc(d.nombre)}</div><div class="d">${esc(d.nota || '')}</div></div><div class="num">${d.moneda === 'USD' ? us(d.monto) : $$(d.monto)}</div></div>`).join('')}
  </div>
  <div class="card"><h2>Planilla de Google</h2>
   ${SY.url ? `<div class="fila"><div class="izq"><div class="t">Conectado</div><div class="d">${esc(estadoSyncTxt || '')}${SY.pendiente ? ' · hay cambios sin subir' : ''}</div></div><button class="btn chico sec" ${acc(sincronizar)}>Sincronizar ahora</button><button class="btn chico peligro" ${acc(desconectarSync)}>Desconectar</button></div>`
    : `<div class="ayuda">Conectá la app con tu planilla para ver lo mismo en el celu y en la compu, y tener un respaldo en tu Drive.</div><div class="btns"><button class="btn" ${acc(modalSync)}>Conectar</button></div>`}</div>
  <div class="card"><h2>Respaldo</h2><div class="ayuda">Además de la planilla, podés bajarte una copia en un archivo cada tanto.</div>
   <div class="btns"><button class="btn sec" ${acc(exportar)}>Descargar copia</button>${botonImportar('Importar', 'btn sec')}<button class="btn peligro" ${acc(borrarTodo)}>Borrar todo</button></div></div>`;
}
const descFrec = r => r.frec === 'mensual' ? `mensual, día ${r.dia}` : r.frec === 'semanal' ? `cada ${DIAS[r.dow]}` : r.frec === 'quincenal' ? `cada 15 días (${DIAS[parse(r.ancla || hoy()).getDay()]})` : r.frec === 'anual' ? `${(r.meses || []).map(m => MESES[m - 1].slice(0, 3)).join(', ')}, día ${r.dia}` : `una vez, ${fFecha(r.fecha)}`;

/* ============ Formularios ============ */
function abrir(html) { $('#hoja').innerHTML = html; $('#modal').hidden = false; enlazar($('#hoja')); }
function cerrar() { $('#modal').hidden = true; $('#hoja').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrar(); });
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2200); }

// Formulario genérico: campos [{k,l,tipo,v,ops,ayuda,si}] → ok(valores)
function formulario({ titulo, campos, ok, borrar, extra = '' }) {
  const html = `<h3>${esc(titulo)}</h3><form id="f">${campos.map(c => campoHTML(c)).join('')}${extra}
   <div class="btns"><button class="btn" type="submit">Guardar</button><button class="btn sec" type="button" ${acc(cerrar)}>Cancelar</button>${borrar ? `<button class="btn peligro" type="button" ${acc(() => { if (confirm('¿Borrar?')) { borrar(); cerrar(); render(); } })}>Borrar</button>` : ''}</div></form>`;
  abrir(html);
  const f = $('#f');
  const leer = () => { const v = {}; campos.forEach(c => { const el = f.elements[c.k]; if (!el) return; v[c.k] = c.tipo === 'check' ? el.checked : c.tipo === 'chips' ? (f.querySelector(`[data-chips="${c.k}"] .on`)?.dataset.v ?? '') : c.tipo === 'multi' ? [...f.querySelectorAll(`[data-multi="${c.k}"] input:checked`)].map(i => i.value) : el.value; }); return v; };
  const visibilidad = () => { const v = leer(); campos.forEach(c => { if (c.si) { const w = f.querySelector(`[data-campo="${c.k}"]`); if (w) w.hidden = !c.si(v); } }); };
  f.querySelectorAll('[data-chips] button').forEach(b => b.addEventListener('click', () => { b.parentNode.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); f.elements[b.parentNode.dataset.chips].value = b.dataset.v; visibilidad(); }));
  f.addEventListener('change', visibilidad); f.addEventListener('input', visibilidad); visibilidad();
  f.addEventListener('submit', e => { e.preventDefault(); const v = leer(); if (ok(v) !== false) { cerrar(); render(); } });
  const pri = f.querySelector('input.monto'); if (pri) setTimeout(() => pri.focus(), 50);
}
function campoHTML(c) {
  const v = c.v ?? '';
  let inner = '';
  if (c.tipo === 'monto') inner = `<input class="monto" name="${c.k}" inputmode="decimal" value="${v === '' ? '' : esc(String(v).replace('.', ','))}" placeholder="0" autocomplete="off">`;
  else if (c.tipo === 'select') inner = `<select name="${c.k}">${c.ops.map(([val, txt]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
  else if (c.tipo === 'chips') inner = `<input type="hidden" name="${c.k}" value="${esc(v)}"><div class="chips" data-chips="${c.k}">${c.ops.map(([val, txt]) => `<button type="button" data-v="${esc(val)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(txt)}</button>`).join('')}</div>`;
  else if (c.tipo === 'multi') inner = `<div class="chips" data-multi="${c.k}">${c.ops.map(([val, txt]) => `<label style="display:flex;gap:4px;align-items:center;font-size:14px"><input type="checkbox" value="${esc(val)}" ${(v || []).map(String).includes(String(val)) ? 'checked' : ''}>${esc(txt)}</label>`).join('')}</div><input type="hidden" name="${c.k}">`;
  else if (c.tipo === 'check') inner = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="${c.k}" ${v ? 'checked' : ''} style="width:20px;height:20px">${esc(c.txt || '')}</label>`;
  else inner = `<input name="${c.k}" type="${c.tipo || 'text'}" value="${esc(v)}" ${c.tipo === 'number' ? 'step="any" inputmode="decimal"' : ''} autocomplete="off">`;
  return `<div class="campo" data-campo="${c.k}">${c.l ? `<label>${esc(c.l)}</label>` : ''}${inner}${c.ayuda ? `<div class="ayuda">${esc(c.ayuda)}</div>` : ''}</div>`;
}
const opsMedios = (conNovia = false) => [...S.cuentas.map(c => ['c:' + c.id, c.nombre]), ...S.tarjetas.map(t => ['t:' + t.id, t.nombre]), ...(conNovia ? [['n:novia', 'Lo pagó mi novia']] : []), ['', 'Efectivo (sin cuenta)']];
const medioDe = s => s?.startsWith('c:') ? { cuenta: s.slice(2), tarjeta: null } : s?.startsWith('t:') ? { tarjeta: s.slice(2), cuenta: null } : s === 'n:novia' ? { cuenta: null, tarjeta: null, pagoNovia: true } : { cuenta: null, tarjeta: null };

/* --- Gastos que pagó la novia: tu parte queda como deuda con ella hasta que se la pagás --- */
const parteMia = m => m.quien === 'mama' ? 0 : (m.miParte ?? 1);
const pendientesNovia = () => S.movs.filter(m => m.tipo === 'gasto' && m.pagoNovia && !m.saldadoNovia);
const deudaNovia = () => pendientesNovia().reduce((a, m) => a + enPesos(m.monto, m.moneda) * parteMia(m), 0);
function modalPagarNovia() {
  const lista = pendientesNovia(), total = deudaNovia();
  formulario({
    titulo: 'Pagarle a tu novia',
    campos: [
      { k: 'monto', l: 'Monto que le pagaste', tipo: 'monto', v: Math.round(total) },
      { k: 'cuenta', l: 'Desde', tipo: 'select', v: S.cuentas[0]?.id, ops: S.cuentas.map(c => [c.id, c.nombre]) },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: hoy() }
    ],
    extra: `<div class="ayuda">Tu parte de ${lista.length} ${lista.length === 1 ? 'gasto que pagó ella' : 'gastos que pagó ella'}: ${$$(total)}. Al guardar quedan saldados. Si arreglan por Tricount, poné lo que le transferiste.</div>`,
    ok: v => {
      const n = numero(v.monto); if (!n) { toast('Falta el monto'); return false; }
      nuevoMov({ tipo: 'transferencia', fecha: v.fecha, monto: n, moneda: 'ARS', cuenta: v.cuenta, destino: null, nota: 'Pago a mi novia (gastos que pagó ella)' });
      lista.forEach(m => m.saldadoNovia = v.fecha); guardar(); toast('Listo, saldado');
    }
  });
}

/* --- Cargar / editar movimiento --- */
function nuevoMovimiento(tipo = 'gasto') { editarMov({ tipo, fecha: hoy(), moneda: 'ARS' }, true); }
function editarMov(m, nuevo = false) {
  if (m.tipo === 'pagoTarjeta') return modalPagoTarjeta(resumen(tarjeta(m.tarjeta), m.ciclo), m);
  const medioV = m.pagoNovia ? 'n:novia' : m.cuenta ? 'c:' + m.cuenta : m.tarjeta ? 't:' + m.tarjeta : (nuevo ? 'c:' + (S.cuentas[0]?.id || '') : '');
  formulario({
    titulo: nuevo ? 'Nuevo movimiento' : 'Editar movimiento',
    campos: [
      { k: 'tipo', tipo: 'chips', v: m.tipo, ops: [['gasto', 'Gasto'], ['ingreso', 'Ingreso'], ['transferencia', 'Transferencia']] },
      { k: 'monto', l: 'Monto', tipo: 'monto', v: m.monto ?? '' },
      { k: 'moneda', tipo: 'chips', v: m.moneda || 'ARS', ops: [['ARS', 'Pesos'], ['USD', 'Dólares']] },
      { k: 'cat', l: 'Categoría', tipo: 'chips', v: m.cat || '', ops: CATS.map(c => [c, c]), si: v => v.tipo === 'gasto' },
      { k: 'origen', l: 'De dónde viene', tipo: 'chips', v: m.origen || '', ops: ORIGENES.map(c => [c, c]), si: v => v.tipo === 'ingreso' },
      { k: 'medio', l: 'Cuenta o tarjeta', tipo: 'select', v: medioV, ops: opsMedios(true), ayuda: '"Lo pagó mi novia": no sale de tus cuentas; tu parte queda como deuda con ella hasta que se la pagás.' },
      { k: 'destino', l: 'Hacia', tipo: 'select', v: m.destino || '', ops: S.cuentas.map(c => [c.id, c.nombre]), si: v => v.tipo === 'transferencia' },
      { k: 'cuotas', l: 'Cuotas', tipo: 'number', v: m.cuotas || 1, si: v => v.tipo === 'gasto' && v.medio?.startsWith('t:'), ayuda: 'El monto es el total de la compra. La app reparte las cuotas en cada resumen.' },
      { k: 'quien', l: '¿De quién es el gasto?', tipo: 'chips', v: m.quien || '', ops: [['', 'Mío'], ['pareja', 'Mitad con mi pareja'], ['mama', 'Lo paga mi mamá']], si: v => v.tipo === 'gasto' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: m.fecha || hoy() },
      { k: 'nota', l: 'Nota (opcional)', tipo: 'text', v: m.nota || '' }
    ],
    ok: v => {
      const monto = numero(v.monto);
      if (!monto) { toast('Falta el monto'); return false; }
      if (v.tipo === 'gasto' && !v.cat) { toast('Elegí una categoría'); return false; }
      const md = medioDe(v.medio);
      if (md.pagoNovia && v.tipo !== 'gasto') { toast('"Lo pagó mi novia" es solo para gastos'); return false; }
      const datos = { tipo: v.tipo, monto, moneda: v.moneda, fecha: v.fecha, nota: v.nota.trim(), cuenta: md.cuenta, tarjeta: v.tipo === 'gasto' ? md.tarjeta : null, pagoNovia: !!md.pagoNovia };
      if (v.tipo === 'gasto') Object.assign(datos, { cat: v.cat, quien: v.quien || null, miParte: v.quien === 'pareja' ? .5 : v.quien === 'mama' ? 0 : 1, cuotas: md.tarjeta ? Math.max(1, Math.round(numero(v.cuotas))) : 1 });
      if (v.tipo === 'ingreso') datos.origen = v.origen || 'Otro';
      if (v.tipo === 'transferencia') { datos.destino = v.destino; if (!md.cuenta) { toast('Elegí la cuenta de origen'); return false; } }
      if (nuevo) {
        // 1) ¿Es el pago de un gasto fijo que todavía no marcaste? Se vincula en lugar de duplicarlo.
        if (v.tipo === 'gasto' && !md.tarjeta) {
          const desde = addDias(datos.fecha, -4), hasta = addDias(datos.fecha, 4);
          for (const r of S.recs) {
            if (r.tipo !== 'gasto' || r.tarjeta || r.activo === false || Math.abs(r.monto - monto) > Math.max(1, r.monto * 0.02)) continue;
            const f = ocurrencias(r, desde, hasta).find(f => !S.hechos[claveHecho(r, f)]);
            if (f && confirm(`¿Esto es el pago de "${r.nombre}" del ${fFecha(f)}? Si tocás Aceptar, lo marco como pagado en lugar de cargar un gasto aparte.`)) {
              Object.assign(datos, { recId: r.id, cat: r.cat || datos.cat, quien: r.quien || datos.quien, miParte: r.miParte ?? datos.miParte });
              const mv = nuevoMov(datos); S.hechos[claveHecho(r, f)] = mv.id; guardar(); toast(`Marcado como pagado: ${r.nombre}`); return;
            }
          }
        }
        // 2) ¿Ya hay uno igual (mismo monto, misma cuenta o tarjeta, un día antes o después)?
        const igual = S.movs.find(x => x.tipo === datos.tipo && Math.abs(x.monto - monto) < 1 && (x.cuenta || null) === (datos.cuenta || null) && (x.tarjeta || null) === (datos.tarjeta || null) && Math.abs(diasEntre(x.fecha, datos.fecha)) <= 1);
        if (igual && !confirm(`Ya hay un movimiento igual: ${igual.nota || igual.cat || igual.origen || ''} de ${$$(igual.monto)} el ${fFecha(igual.fecha)}. ¿Lo cargo igual?`)) return false;
        nuevoMov(datos); toast('Guardado');
      } else { Object.assign(m, datos); guardar(); toast('Actualizado'); }
    },
    borrar: nuevo ? null : () => { S.movs = S.movs.filter(x => x.id !== m.id); for (const k in S.hechos) if (S.hechos[k] === m.id) delete S.hechos[k]; guardar(); }
  });
}
function modalPagoTarjeta(r, existente) {
  const t = r.tarjeta;
  formulario({
    titulo: `Pago ${t.nombre}`,
    campos: [
      { k: 'moneda', tipo: 'chips', v: existente?.moneda || (r.faltaARS < 1 && r.faltaUSD > 0 ? 'USD' : 'ARS'), ops: [['ARS', 'En pesos'], ['USD', 'En dólares']] },
      { k: 'monto', l: 'Monto', tipo: 'monto', v: existente ? (existente.montoUSD ?? existente.monto) : (Math.round(r.faltaARS) || '') },
      { k: 'cuenta', l: 'Desde', tipo: 'select', v: existente?.cuenta || t.cuentaPago, ops: S.cuentas.map(c => [c.id, c.nombre]) },
      { k: 'costo', l: 'Lo que te costaron esos dólares, en pesos', tipo: 'monto', v: existente?.moneda === 'USD' ? existente.monto : '', si: v => v.moneda === 'USD' && cuenta(v.cuenta)?.moneda !== 'USD', ayuda: 'Si los compraste en el momento desde una cuenta en pesos. Si salen de una cuenta en dólares, dejalo vacío.' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: existente?.fecha || hoy() }
    ],
    extra: `<div class="ayuda">Resumen que vence el ${fFecha(r.vto)}: faltan ${$$(r.faltaARS)}${r.faltaUSD > .009 ? ' + ' + us(r.faltaUSD) : ''}.${r.minimo ? ` Mínimo: ${$$(r.minimo)}.` : ''}</div>`,
    ok: v => {
      const n = numero(v.monto); if (!n) { toast('Falta el monto'); return false; }
      const c = cuenta(v.cuenta);
      const datos = { tipo: 'pagoTarjeta', tarjeta: t.id, ciclo: r.clave, cuenta: v.cuenta, fecha: v.fecha, moneda: v.moneda };
      if (v.moneda === 'USD') { datos.montoUSD = n; datos.monto = c?.moneda === 'USD' ? n : (numero(v.costo) || n * mep()); }
      else datos.monto = n;
      if (existente) { Object.assign(existente, datos); guardar(); } else nuevoMov(datos);
      toast('Pago registrado');
    },
    borrar: existente ? () => { S.movs = S.movs.filter(x => x.id !== existente.id); guardar(); } : null
  });
}
function modalResumen(t, k) {
  const c = ciclo(t, k);
  formulario({
    titulo: `Resumen ${t.nombre}`,
    campos: [
      { k: 'cierre', l: 'Cierre', tipo: 'date', v: c.cierre },
      { k: 'vto', l: 'Vencimiento', tipo: 'date', v: c.vto },
      { k: 'total', l: 'Total en pesos', tipo: 'monto', v: c.total ?? '' },
      { k: 'totalUSD', l: 'Total en dólares', tipo: 'number', v: c.totalUSD ?? '' },
      { k: 'minimo', l: 'Pago mínimo', tipo: 'monto', v: c.minimo ?? '' },
      { k: 'mama', l: 'Parte de tu mamá (en pesos)', tipo: 'monto', v: c.mama ?? '', ayuda: 'Sus consumos más lo que le pagás vos con esta tarjeta (por ejemplo, LaCaja). Vacío = la app lo calcula.' },
      { k: 'noPagar', l: 'Pesos que no vas a pagar (se acreditan el mes que viene)', tipo: 'monto', v: c.noPagar || '', ayuda: 'Por ejemplo, la percepción del 30% cuando pagás los dólares con dólares. Ojo: el IVA y los IIBB no se devuelven; si no los pagás, pasan al resumen siguiente con interés.' },
      { k: 'proxCierre', l: 'Próximo cierre', tipo: 'date', v: ciclo(t, sumarMeses(k, 1)).cierre },
      { k: 'proxVto', l: 'Próximo vencimiento', tipo: 'date', v: ciclo(t, sumarMeses(k, 1)).vto }
    ],
    extra: '<div class="ayuda">Copiá los datos de la primera hoja del resumen. Desde ahí la app usa el total real en lugar del estimado.</div>',
    ok: v => {
      const kk = claveMes(v.cierre); t.ciclos = t.ciclos || {};
      if (kk !== k) delete t.ciclos[k];
      t.ciclos[kk] = { cierre: v.cierre, vto: v.vto, total: v.total === '' ? null : numero(v.total), totalUSD: numero(v.totalUSD), minimo: numero(v.minimo) || null, mama: v.mama === '' ? null : numero(v.mama), noPagar: numero(v.noPagar) || 0 };
      if (t.ciclos[kk].total == null) delete t.ciclos[kk].total;
      const kp = sumarMeses(kk, 1); t.ciclos[kp] = Object.assign(t.ciclos[kp] || {}, { cierre: v.proxCierre, vto: v.proxVto });
      guardar(); toast('Resumen guardado');
    }
  });
}
function modalSaldos() {
  formulario({
    titulo: 'Saldo de hoy en cada cuenta',
    campos: S.cuentas.map(c => ({ k: c.id, l: `${c.nombre}${c.moneda === 'USD' ? ' (U$S)' : ''}`, tipo: 'monto', v: c.saldoTs ? Math.round(saldoCuenta(c) * 100) / 100 : '' })),
    extra: '<div class="ayuda">Mirá el saldo en la app del banco o de Mercado Pago. Si estás en descubierto, poné el número en negativo (por ejemplo -150000). Los movimientos que cargues desde ahora se suman o restan solos.</div>',
    ok: v => { const ts = Date.now(); S.cuentas.forEach(c => { if (v[c.id] !== '') { c.saldo = numero(v[c.id]); c.saldoFecha = hoy(); c.saldoTs = ts; } }); guardar(); toast('Saldos actualizados'); }
  });
}
function editarCuenta(c) {
  const nueva = !c; c = c || { id: uid(), nombre: '', tipo: 'banco', moneda: 'ARS' };
  formulario({
    titulo: nueva ? 'Nueva cuenta' : 'Editar cuenta',
    campos: [
      { k: 'nombre', l: 'Nombre', v: c.nombre },
      { k: 'tipo', l: 'Tipo', tipo: 'select', v: c.tipo, ops: [['banco', 'Banco'], ['billetera', 'Billetera virtual'], ['efectivo', 'Efectivo'], ['inversion', 'Inversión (no cuenta como disponible)']] },
      { k: 'moneda', l: 'Moneda', tipo: 'chips', v: c.moneda, ops: [['ARS', 'Pesos'], ['USD', 'Dólares']] },
      { k: 'descubierto', l: 'Límite de descubierto (si tiene)', tipo: 'monto', v: c.descubierto || '' }
    ],
    ok: v => { if (!v.nombre.trim()) { toast('Poné un nombre'); return false; } Object.assign(c, { nombre: v.nombre.trim(), tipo: v.tipo, moneda: v.moneda, descubierto: numero(v.descubierto) || null }); if (nueva) S.cuentas.push(c); guardar(); },
    borrar: nueva ? null : () => { S.cuentas = S.cuentas.filter(x => x.id !== c.id); guardar(); }
  });
}
function editarTarjeta(t) {
  const nueva = !t; t = t || { id: uid(), nombre: '', cierreDia: 24, vtoDia: 3, ciclos: {} };
  formulario({
    titulo: nueva ? 'Nueva tarjeta' : 'Editar tarjeta',
    campos: [
      { k: 'nombre', l: 'Nombre', v: t.nombre },
      { k: 'cierreDia', l: 'Día de cierre habitual', tipo: 'number', v: t.cierreDia },
      { k: 'vtoDia', l: 'Día de vencimiento habitual', tipo: 'number', v: t.vtoDia },
      { k: 'vtoMismoMes', tipo: 'check', txt: 'Vence el mismo mes del cierre (como Mercado Pago)', v: !!t.vtoMismoMes },
      { k: 'cuentaPago', l: 'Se paga desde', tipo: 'select', v: t.cuentaPago, ops: S.cuentas.map(c => [c.id, c.nombre]) }
    ],
    extra: '<div class="ayuda">Cuando llega cada resumen, cargá las fechas reales en Tarjetas → Cargar resumen.</div>',
    ok: v => { Object.assign(t, { nombre: v.nombre.trim(), cierreDia: Number(v.cierreDia) || 24, vtoDia: Number(v.vtoDia) || 3, vtoMismoMes: v.vtoMismoMes, cuentaPago: v.cuentaPago }); if (nueva) S.tarjetas.push(t); guardar(); },
    borrar: nueva ? null : () => { S.tarjetas = S.tarjetas.filter(x => x.id !== t.id); guardar(); }
  });
}
function editarRec(r) {
  const nuevo = !r; r = r || { id: uid(), nombre: '', tipo: 'gasto', frec: 'mensual', dia: 1, dow: 1, monto: 0, moneda: 'ARS', activo: true };
  formulario({
    titulo: nuevo ? 'Nuevo fijo' : 'Editar fijo',
    campos: [
      { k: 'tipo', tipo: 'chips', v: r.tipo, ops: [['gasto', 'Gasto'], ['ingreso', 'Ingreso']] },
      { k: 'nombre', l: 'Nombre', v: r.nombre },
      { k: 'monto', l: 'Monto (total)', tipo: 'monto', v: r.monto },
      { k: 'moneda', tipo: 'chips', v: r.moneda || 'ARS', ops: [['ARS', 'Pesos'], ['USD', 'Dólares']] },
      { k: 'frec', l: 'Cada cuánto', tipo: 'select', v: r.frec, ops: [['mensual', 'Todos los meses'], ['semanal', 'Todas las semanas'], ['quincenal', 'Cada 15 días'], ['anual', 'Algunos meses del año'], ['unico', 'Una sola vez']] },
      { k: 'dia', l: 'Día del mes', tipo: 'number', v: r.dia, si: v => v.frec === 'mensual' || v.frec === 'anual' },
      { k: 'dow', l: 'Día de la semana', tipo: 'select', v: r.dow, ops: DIAS.map((d, i) => [i, d]), si: v => v.frec === 'semanal' },
      { k: 'ancla', l: 'Próxima fecha', tipo: 'date', v: r.ancla || hoy(), si: v => v.frec === 'quincenal' },
      { k: 'meses', l: 'Meses', tipo: 'multi', v: r.meses || [], ops: MESES.map((m, i) => [i + 1, m.slice(0, 3)]), si: v => v.frec === 'anual' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: r.fecha || hoy(), si: v => v.frec === 'unico' },
      { k: 'medio', l: 'Se paga / cobra en', tipo: 'select', v: r.cuenta ? 'c:' + r.cuenta : r.tarjeta ? 't:' + r.tarjeta : '', ops: opsMedios(), ayuda: 'Si es con tarjeta (débito automático), entra solo en el resumen y no hace falta marcarlo como pagado.' },
      { k: 'cuotas', l: 'Cuotas', tipo: 'number', v: r.cuotas || 1, si: v => v.medio?.startsWith('t:') },
      { k: 'cat', l: 'Categoría', tipo: 'select', v: r.cat || 'Otros', ops: CATS.map(c => [c, c]), si: v => v.tipo === 'gasto' },
      { k: 'origen', l: 'Origen', tipo: 'select', v: r.origen || 'Otro', ops: ORIGENES.map(c => [c, c]), si: v => v.tipo === 'ingreso' },
      { k: 'quien', l: '¿De quién es?', tipo: 'chips', v: r.quien || '', ops: [['', 'Mío'], ['pareja', 'Mitad con mi pareja'], ['mama', 'Lo paga mi mamá']], si: v => v.tipo === 'gasto' },
      { k: 'ajusta', l: '', tipo: 'check', txt: 'Ajusta por inflación en la proyección', v: r.ajusta !== false, si: v => v.tipo === 'gasto' },
      { k: 'hasta', l: 'Hasta (opcional)', tipo: 'date', v: r.hasta || '' },
      { k: 'activo', l: '', tipo: 'check', txt: 'Activo', v: r.activo !== false }
    ],
    ok: v => {
      if (!v.nombre.trim()) { toast('Poné un nombre'); return false; }
      const md = medioDe(v.medio);
      Object.assign(r, { tipo: v.tipo, nombre: v.nombre.trim(), monto: numero(v.monto), moneda: v.moneda, frec: v.frec, dia: Number(v.dia) || 1, dow: Number(v.dow), ancla: v.ancla, meses: (v.meses || []).map(Number), fecha: v.fecha, cuenta: md.cuenta, tarjeta: md.tarjeta, cuotas: md.tarjeta ? Math.max(1, Number(v.cuotas) || 1) : 1, cat: v.cat, origen: v.origen, quien: v.quien || null, miParte: v.quien === 'pareja' ? .5 : v.quien === 'mama' ? 0 : 1, ajusta: v.ajusta, hasta: v.hasta || null, activo: v.activo });
      if (nuevo) S.recs.push(r); guardar();
    },
    borrar: nuevo ? null : () => { S.recs = S.recs.filter(x => x.id !== r.id); guardar(); }
  });
}
function editarIngEst(ie) {
  const nuevo = !ie; ie = ie || { origen: 'ÉBANO', normal: 0, pesimista: 0, patron: 'diario' };
  formulario({
    titulo: nuevo ? 'Nuevo ingreso estimado' : 'Ingreso estimado',
    campos: [
      { k: 'origen', l: 'Origen', tipo: 'select', v: ie.origen, ops: ORIGENES.map(c => [c, c]) },
      { k: 'pesimista', l: 'Por mes, escenario pesimista', tipo: 'monto', v: ie.pesimista },
      { k: 'normal', l: 'Por mes, escenario normal', tipo: 'monto', v: ie.normal },
      { k: 'patron', l: 'Cómo entra la plata', tipo: 'chips', v: ie.patron, ops: [['diario', 'Día a día'], ['lunes', 'Semanal (lunes)']] },
      { k: 'hasta', l: 'Hasta (opcional)', tipo: 'date', v: ie.hasta || '' }
    ],
    ok: v => { Object.assign(ie, { origen: v.origen, pesimista: numero(v.pesimista), normal: numero(v.normal), patron: v.patron, hasta: v.hasta || null }); if (nuevo) S.ingresosEst.push(ie); guardar(); },
    borrar: nuevo ? null : () => { S.ingresosEst = S.ingresosEst.filter(x => x !== ie); guardar(); }
  });
}
function editarGastoEst(ge) {
  const nuevo = !ge; ge = ge || { nombre: '', mensual: 0, pausa: false };
  formulario({
    titulo: nuevo ? 'Nuevo gasto variable' : 'Gasto variable',
    campos: [
      { k: 'nombre', l: 'Nombre', v: ge.nombre },
      { k: 'mensual', l: 'Por mes (tu parte)', tipo: 'monto', v: ge.mensual },
      { k: 'pausa', tipo: 'check', txt: 'No corre durante las vacaciones', v: !!ge.pausa }
    ],
    ok: v => { if (!v.nombre.trim()) { toast('Poné un nombre'); return false; } Object.assign(ge, { nombre: v.nombre.trim(), mensual: numero(v.mensual), pausa: v.pausa }); if (nuevo) { ge.id = uid(); S.gastosEst.push(ge); } guardar(); },
    borrar: nuevo ? null : () => { S.gastosEst = S.gastosEst.filter(x => x !== ge); guardar(); }
  });
}
function modalConfig() {
  const c = S.config;
  formulario({
    titulo: 'Configuración',
    campos: [
      { k: 'colchon', l: 'Colchón mínimo', tipo: 'monto', v: c.colchon, ayuda: 'La plata que la proyección nunca debería tocar.' },
      { k: 'diasAviso', l: 'Avisar vencimientos con cuántos días', tipo: 'number', v: c.diasAviso },
      { k: 'inflacion', l: 'Inflación mensual estimada (%)', tipo: 'number', v: c.inflacion, ayuda: 'Se aplica a los gastos fijos en la proyección. Más adelante la traemos del INDEC.' },
      { k: 'impUSD', l: 'Impuestos en pesos sobre consumos en dólares pagados en dólares (%)', tipo: 'number', v: c.impUSD, ayuda: 'IVA 21% + IIBB 2% = 23%. Solo para estimar resúmenes.' },
      { k: 'metaUberHoras', l: 'Meta semanal de horas de AUTO (Uber, Cabify y fletes)', tipo: 'number', v: c.metaUberHoras },
      { k: 'metaTartas', l: 'Meta semanal de tartas de ÉBANO', tipo: 'number', v: c.metaTartas },
      { k: 'costoHoraAuto', l: 'Costo del auto por hora de Uber (GNC y desgaste)', tipo: 'monto', v: c.costoHoraAuto, ayuda: 'Hoy: GNC a $800 el m³, unos 22 km por hora, más desgaste.' },
      { k: 'parejaReintegra', tipo: 'check', txt: 'Contar la parte de mi pareja como plata que vuelve', v: c.parejaReintegra },
      { k: 'inicio', l: 'Fecha de inicio de la app', tipo: 'date', v: c.inicio }
    ],
    ok: v => { Object.assign(c, { colchon: numero(v.colchon), diasAviso: Number(v.diasAviso) || 5, inflacion: Number(String(v.inflacion).replace(',', '.')) || 0, impUSD: Number(v.impUSD) || 0, metaUberHoras: Number(v.metaUberHoras) || 0, metaTartas: Number(v.metaTartas) || 0, costoHoraAuto: numero(v.costoHoraAuto), parejaReintegra: v.parejaReintegra, inicio: v.inicio || c.inicio }); guardar(); }
  });
}
function modalMEP() { formulario({ titulo: 'Dólar MEP', campos: [{ k: 'mep', l: 'Cotización (venta)', tipo: 'monto', v: S.config.mep || '' }], ok: v => { S.config.mep = numero(v.mep) || null; S.config.mepFecha = hoy(); guardar(); } }); }
function modalQueHacer(rojo) {
  const ev = eventos(Math.max(1, diasEntre(hoy(), rojo.fecha)), 'pesimista').filter(e => e.monto < 0 && (e.tipo === 'pago' || e.tipo === 'tarjeta'));
  const orden = { 'Alquiler / expensas': 1, tarjeta: 2, Servicios: 3, 'Celular / internet': 3, Impuestos: 4 };
  const prio = e => e.tipo === 'tarjeta' ? 2 : (orden[e.rec?.cat] || 6);
  const lista = ev.slice().sort((a, b) => prio(a) - prio(b));
  const mover = ev.filter(e => e.rec?.flexHasta);
  abrir(`<h3>Qué hacer si no alcanza</h3>
   <p class="sub">Hasta el ${fFecha(rojo.fecha)} vencen estos pagos, en el orden en que conviene cubrirlos (según tu prioridad: alquiler, tarjeta, servicios, impuestos):</p>
   ${lista.map(e => `<div class="fila"><div class="izq"><div class="t">${esc(e.desc)}</div><div class="d">${fFecha(e.fechaReal || e.fecha)}</div></div><div class="num">${$$(e.monto)}</div></div>`).join('')}
   ${mover.length ? `<p class="sub"><b>Se pueden mover sin recargo:</b> ${mover.map(e => `${esc(e.desc)} (hasta el día ${e.rec.flexHasta})`).join(', ')}.</p>` : ''}
   <p class="sub"><b>Tarjeta:</b> si no llegás al total, pagá como mínimo el pago mínimo para evitar el recargo por atraso. Lo que quede sin pagar genera un 6% mensual.</p>
   <p class="sub"><b>Descubierto:</b> evitalo. En diciembre cuesta un 155% anual (más del doble que financiar la tarjeta).</p>
   <div class="btns"><button class="btn" ${acc(cerrar)}>Entendido</button></div>`);
}

/* ============ Dólar MEP ============ */
async function traerMEP(manual) {
  try {
    const r = await fetch('https://dolarapi.com/v1/dolares/bolsa', { cache: 'no-store' });
    const j = await r.json();
    if (j && j.venta) { S.config.mep = j.venta; S.config.mepFecha = hoy(); guardar(); render(); if (manual) toast('MEP actualizado'); }
  } catch (e) { if (manual) toast('No se pudo traer el MEP. Cargalo a mano.'); }
}

/* ============ Respaldo ============ */
function exportar() {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mis-finanzas-${hoy()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importarDe(archivo) {
  try {
    const texto = (await archivo.text()).replace(/^﻿/, '');
    const datos = JSON.parse(texto);
    if (!datos.cuentas) throw new Error('formato');
    if (S.cuentas.length && !confirm('Esto reemplaza todos los datos actuales por los del archivo. ¿Seguir?')) return;
    S = Object.assign(estadoVacio(), datos); S.config = Object.assign(estadoVacio().config, datos.config || {});
    guardar(); vista = 'inicio'; render(); toast('Datos importados');
  } catch (e) { toast('No se pudo leer el archivo. Elegí datos-iniciales.json o una copia descargada desde la app.'); }
}
function borrarTodo() { if (confirm('¿Borrar todos los datos de este navegador? Si no bajaste una copia, se pierden.')) { S = estadoVacio(); guardar(); render(); } }

/* ============ Arranque ============ */
document.querySelectorAll('.nav button').forEach(b => b.addEventListener('click', () => { vista = b.dataset.v; render(); window.scrollTo(0, 0); }));
$('#fab').addEventListener('click', () => { if (!S.cuentas.length) { toast('Primero cargá tus cuentas'); return; } nuevoMovimiento(); });
render();
sincronizar();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
window.addEventListener('online', sincronizar);
if (!S.config.mepFecha || S.config.mepFecha !== hoy()) traerMEP(false);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
