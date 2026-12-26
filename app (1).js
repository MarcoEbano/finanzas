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
  // Un pago marcado cuyo movimiento se borró vuelve a quedar pendiente
  const idsMov = new Set(out.movs.map(m => m.id));
  for (const k in out.hechos) if (!k.startsWith('pareja|') && !idsMov.has(out.hechos[k])) delete out.hechos[k];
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
const nombreMedio = m => m.pagoNovia ? 'Pagó Debi' + (m.saldadoNovia ? ' (saldado)' : '') : m.cuenta ? (cuenta(m.cuenta)?.nombre || '¿cuenta?') : m.tarjeta ? (tarjeta(m.tarjeta)?.nombre || '¿tarjeta?') : '';
const mep = () => S.config.mep || 1500;
const enPesos = (monto, moneda) => moneda === 'USD' ? monto * mep() : monto;

/* ============ Saldos de cuentas ============ */
function saldoCuenta(c) {
  let s = c.saldo || 0;
  for (const m of S.movs) {
    // Cuenta lo posterior al último ajuste de saldo. Lo de ese mismo día, solo si se cargó después del ajuste.
    const sf = c.saldoFecha || '0000';
    if (!(m.fecha > sf || (m.fecha === sf && (m.creado || 0) > (c.saldoTs || 0)))) continue;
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
/* Gastos de la casa: monto real de cada mes y alquiler con aumento por IPC.
   r.reales = { 'AAAA-MM': { monto, extra, fuente } } → lo que vino en la factura o el resumen de ese mes.
   r.base   = alquiler sin descontar las expensas extraordinarias; r.tramos = [{ desde: 'AAAA-MM', ipc: ['AAAA-MM', …] }].
   config.ipc = { 'AAAA-MM': % }. Si falta un mes, usa la inflación estimada de Ajustes. */
const ipcFaltante = (r, k) => (r.tramos || []).filter(t => t.desde <= k).flatMap(t => t.ipc).filter(m => S.config.ipc?.[m] == null);
const conIPC = (r, k) => (r.tramos || []).filter(t => t.desde <= k).flatMap(t => t.ipc).reduce((a, m) => a * (1 + (S.config.ipc?.[m] ?? S.config.inflacion ?? 0) / 100), r.base);
const recExpensas = () => S.recs.find(x => x.extra != null);
function extraordinarias(k) { // las del mes; si no llegó la liquidación, las últimas conocidas
  const e = recExpensas(); if (!e) return 0;
  const ult = Object.keys(e.reales || {}).filter(m => m <= k && e.reales[m].extra != null).sort().pop();
  return ult ? e.reales[ult].extra : e.extra;
}
// ¿El monto de ese mes es real o estimado?
function estadoRec(r, f, mov) {
  const k = claveMes(f), real = r.reales?.[k];
  if (real) return { ok: true, txt: real.fuente || 'cargado a mano' };
  if (mov) return { ok: true, txt: 'pagado' };
  if (r.base) {
    const faltan = ipcFaltante(r, k);
    if (faltan.length) return { ok: false, txt: `falta el IPC de ${faltan.map(m => MESES[Number(m.slice(5)) - 1]).join(' y ')}` };
    const e = recExpensas();
    return e && !e.reales?.[k] ? { ok: false, txt: 'falta la liquidación de expensas' } : { ok: true, txt: 'según contrato' };
  }
  return { ok: false, txt: r.tarjeta ? 'falta verlo en el resumen' : 'último monto conocido' };
}
function montoRec(r, fecha) {
  const kr = claveMes(fecha);
  if (r.reales?.[kr]) return r.reales[kr].monto;
  if (r.base) return conIPC(r, kr) - extraordinarias(kr);
  let m = r.monto;
  if (r.tipo === 'gasto' && r.ajusta !== false && S.config.inflacion) {
    // Casa: el mes que se le pide a Debi va con el último monto conocido; la inflación corre desde el siguiente.
    const n = Math.max(0, esCasa(r) ? mesesEntre(mesAPedir(), kr) : Math.floor(diasEntre(hoy(), fecha) / 30.4)); // meses completos desde hoy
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

/* ============ Cuentas con Debi ============ */
// 1) Casa y cuotas: una liquidación por mes (alquiler, servicios y cuotas, menos las cuotas que pagó ella).
// 2) Tricount: gastos diarios en un pago. Se parte del saldo real de Tricount y se suma lo cargado después.
const parteMia = m => m.quien === 'mama' ? 0 : (m.miParte ?? 1);
const esCasa = r => !!r && r.tipo === 'gasto' && r.quien === 'pareja' && (r.casa ?? (r.frec === 'mensual' && r.cat !== 'Psicología'));
const proxTricount = f => fechaEnMes(sumarMeses(claveMes(f), 1), S.config.tricountDia || 5);
const nCuotas = m => Number(m.cuotas) || 1;
function movsTricount() {
  const t = S.config.tricount; if (!t) return [];
  return S.movs.filter(m => {
    if (m.fecha > hoy() || !(m.fecha > t.fecha || (m.creado || 0) > t.ts)) return false;
    if (m.novia === 'tricount') return true;
    return m.tipo === 'gasto' && m.quien !== 'mama' && (m.quien === 'pareja' || m.pagoNovia) && nCuotas(m) === 1 && !esCasa(S.recs.find(r => r.id === m.recId));
  }).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
// Positivo: Debi te debe. Negativo: le debés.
function efectoTricount(m) {
  const n = enPesos(m.monto, m.moneda);
  if (m.novia === 'tricount') return m.tipo === 'ingreso' ? -n : n;
  return m.pagoNovia ? -n * parteMia(m) : n * (1 - (m.miParte ?? .5));
}
const saldoTricount = () => (S.config.tricount?.saldo || 0) + movsTricount().reduce((a, m) => a + efectoTricount(m), 0);
// Desde este mes, la diferencia que queda pasa sola al siguiente. La de un mes anterior pasa solo si se toca "Sumarlo".
const CASA_NUEVA = '2027-01';
function liquidacion(k) {
  const h = hoy(), [y, mm] = k.split('-').map(Number), fin = `${k}-${pad(diasDelMes(y, mm))}`;
  const casa = [], mias = [], suyas = [], vtos = [];
  for (const r of S.recs) {
    if (!esCasa(r)) continue;
    for (const f of ocurrencias(r, `${k}-01`, fin).slice(0, 1)) {
      const mov = S.movs.find(m => m.id === S.hechos[claveHecho(r, f)]);
      const total = mov && !r.reales?.[claveMes(f)] ? enPesos(mov.monto, mov.moneda) : enPesos(montoRec(r, f), r.moneda);
      casa.push({ desc: r.nombre, total, parte: total * (1 - (r.miParte ?? .5)), rec: r, mov, f, est: estadoRec(r, f, mov) });
    }
  }
  // Diferencia del mes anterior: pasa cuando ya se pagó ese mes y pasó la fecha de pago
  const ant = sumarMeses(k, -1), cierra = m => fechaEnMes(m, S.config.casaDia || 4);
  const LA = k >= CASA_NUEVA && h > cierra(ant) ? liquidacion(ant) : null, ajuste = LA?.traslada ? LA.diferencia : 0;
  for (const t of S.tarjetas) for (const kk of [sumarMeses(k, -1), k]) {
    const vto = ciclo(t, kk).vto; if (claveMes(vto) !== k) continue;
    for (const x of cargosResumen(t, kk)) {
      if (!x.mov || !x.cuota || x.quien !== 'pareja') continue;
      const total = enPesos(x.monto, x.moneda);
      mias.push({ desc: x.desc, cuota: x.cuota, total, parte: total * (1 - x.miParte), tarjeta: t.nombre, mov: S.movs.find(m => m.id === x.mov) });
      vtos.push(vto);
    }
  }
  for (const m of S.movs) {
    if (m.tipo !== 'gasto' || !m.pagoNovia || nCuotas(m) < 2 && !m.cicloInicio) continue;
    const i = mesesEntre(m.cicloInicio || sumarMeses(claveMes(m.fecha), 1), k), n = nCuotas(m);
    if (i < 0 || i >= n) continue;
    const total = enPesos(m.cuotaMonto || m.monto / n, m.moneda);
    suyas.push({ desc: m.nota || m.cat, cuota: n > 1 ? `${i + 1}/${n}` : '', total, parte: total * parteMia(m), mov: m });
  }
  const suma = l => l.reduce((a, x) => a + x.parte, 0);
  const neto = suma(casa) + suma(mias) - suma(suyas) + ajuste;
  const pagado = S.movs.filter(m => m.novia === 'casa' && m.mesCasa === k).reduce((a, m) => a + (m.tipo === 'ingreso' ? 1 : -1) * m.monto, 0);
  const cerrado = !!S.cobros['casa|' + k];
  let fecha = fechaEnMes(k, S.config.casaDia || 4);
  if (fecha < h) fecha = vtos.filter(v => v >= h).sort().pop() || h;
  const diferencia = neto - pagado, traslada = !cerrado && Math.abs(pagado) >= 1 && (k >= CASA_NUEVA || !!S.cobros['casaPasa|' + k]) && h > cierra(k);
  return { k, casa, mias, suyas, tCasa: suma(casa), tMias: suma(mias), tSuyas: suma(suyas), ajuste, neto, pagado, cerrado, diferencia, traslada, falta: cerrado || traslada ? 0 : diferencia, fecha };
}
/* Deudas: se descuentan con los pagos que tengan su deudaId. Con "fecha" entran en la proyección (en una o más cuotas). */
const pagadoDeuda = d => S.movs.filter(m => m.deudaId === d.id).reduce((a, m) => a + (m.montoDeuda ?? m.monto), 0);
const saldoDeuda = d => Math.max(0, (d.monto || 0) - pagadoDeuda(d));
function cuotasDeuda(d) {
  if (!d.fecha) return [];
  const n = nCuotas(d), out = []; let pagado = pagadoDeuda(d);
  for (let i = 0; i < n; i++) {
    const cubre = Math.min(pagado, d.monto / n); pagado -= cubre;
    const monto = d.monto / n - cubre;
    if (monto >= .01) out.push({ n: i + 1, fecha: fechaEnMes(sumarMeses(claveMes(d.fecha), i), Number(d.fecha.slice(8))), monto });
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
      // Lo de la casa se cobra en la liquidación mensual; el resto compartido va a Tricount y vuelve cuando se salda.
      if (r.tipo === 'gasto' && S.config.parejaReintegra && r.quien === 'pareja' && !esCasa(r)) {
        ev.push({ fecha: proxTricount(atrasado ? h : f), monto: enPesos(monto, r.moneda) * (1 - (r.miParte ?? .5)), desc: `Debi (Tricount): ${r.nombre}`, tipo: 'reintegro' });
      }
      if (r.tipo === 'gasto' && r.quien === 'mama') ev.push({ fecha: atrasado ? h : f, monto: enPesos(monto, r.moneda), desc: `Te lo devuelve tu mamá: ${r.nombre}`, tipo: 'reintegro' });
    }
  }
  // Cuentas con Debi: el saldo de Tricount y la liquidación mensual de casa y cuotas
  if (S.config.parejaReintegra) {
    const st = saldoTricount();
    if (Math.abs(st) >= 1) ev.push({ fecha: proxTricount(h), monto: st, desc: 'Saldar Tricount con Debi', tipo: st > 0 ? 'reintegro' : 'pago' });
    for (let k = claveMes(h); k <= claveMes(fin); k = sumarMeses(k, 1)) {
      const L = liquidacion(k);
      if (Math.abs(L.falta) >= 1 && L.fecha <= fin) ev.push({ fecha: L.fecha, monto: L.falta, desc: `Debi: casa y cuotas de ${MESES[Number(k.slice(5)) - 1]}`, tipo: L.falta > 0 ? 'reintegro' : 'pago' });
    }
  }
  // Deudas con fecha de devolución
  for (const d of S.deudas) for (const q of cuotasDeuda(d)) {
    if (q.fecha > fin) continue;
    const debo = d.sentido !== 'medeben', atrasado = q.fecha < h;
    ev.push({ fecha: atrasado ? h : q.fecha, fechaReal: q.fecha, monto: (debo ? -1 : 1) * enPesos(q.monto, d.moneda), desc: `${debo ? 'Devolver' : 'Te devuelven'}: ${d.nombre}`, tipo: debo ? 'pago' : 'cobro', atrasado, deuda: d });
  }
  // Movimientos ya cargados con fecha futura (por ejemplo, un pago que vas a hacer el 26/01)
  for (const m of S.movs) {
    if (m.fecha <= h || m.fecha > fin || m.tarjeta || m.historico) continue;
    const c = m.cuenta ? cuenta(m.cuenta) : null;
    if (c && (c.moneda === 'USD' || c.tipo === 'inversion')) continue;
    if (m.tipo === 'gasto' || m.tipo === 'ingreso') ev.push({ fecha: m.fecha, monto: (m.tipo === 'ingreso' ? 1 : -1) * enPesos(m.monto, m.moneda), desc: m.nota || m.cat || m.origen, tipo: m.tipo === 'ingreso' ? 'cobro' : 'pago' });
    if (m.tipo === 'gasto' && S.config.parejaReintegra && m.quien === 'pareja') ev.push({ fecha: proxTricount(m.fecha), monto: enPesos(m.monto, m.moneda) * (1 - (m.miParte ?? .5)), desc: `Debi (Tricount): ${m.nota || m.cat}`, tipo: 'reintegro' });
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
  return ev.filter(e => e.fecha <= fin).sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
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
  for (const d of S.deudas) {
    const q = cuotasDeuda(d)[0];
    if (q && d.sentido !== 'medeben' && q.fecha <= lim) out.push({ cls: 'ambar', html: `<b>Devolver ${d.moneda === 'USD' ? us(q.monto) : $$(q.monto)}</b>: ${esc(d.nombre)}, ${fDia(q.fecha)}.`, btn: 'Ya pagué', act: () => modalPagarDeuda(d) });
  }
  const ultRev = S.config.ultimaRevision;
  if (!ultRev || diasEntre(ultRev, h) >= 7) out.push({ cls: 'azul', html: `<b>Revisión semanal</b>${ultRev ? ` (la última fue el ${fFecha(ultRev)})` : ''}: cargá los consumos de tarjeta y de efectivo que falten, los turnos de Uber, las tartas, los pedidos confirmados y ajustá los saldos.`, btn: 'Hecha', act: () => { S.config.ultimaRevision = h; guardar(); render(); toast('Revisión anotada'); } });
  for (const t of S.tarjetas) for (const r of resumenesPendientes(t, addDias(h, S.config.diasAviso + 4))) {
    const kc = 'mama|' + t.id + '|' + r.clave;
    if (r.mama > 0 && !S.cobros[kc]) out.push({ cls: 'ambar', html: `<b>Pedile a tu mamá ${$$(r.mama)}</b> para la ${esc(t.nombre)}. Vence el ${fFecha(r.vto)}.`, btn: 'Ya me lo pasó', act: () => cobrarReintegro(kc, r.mama, t, 'Reintegro mamá') });
    if (r.faltaUSD > .009 && r.vto >= h) out.push({ cls: 'azul', html: `<b>Comprá ${us(r.faltaUSD)}</b> para pagar en dólares la ${esc(t.nombre)} antes del ${fFecha(r.vto)}. Así no pagás la percepción del 30%.` });
    if (r.vto < h && r.faltaARS > 1) out.push({ cls: 'rojo', html: `<b>${esc(t.nombre)} vencida</b> el ${fFecha(r.vto)}: faltan ${$$(r.faltaARS)}. Cada día suma interés (6% mensual).` });
  }
  return out.concat(sugerencias()).sort((a, b) => NIVEL[a.cls] - NIVEL[b.cls]);
}
const NIVEL = { rojo: 0, ambar: 1, azul: 2, verde: 3 };
const limiteDescubierto = () => S.cuentas.filter(c => c.moneda !== 'USD').reduce((a, c) => a + (c.descubierto || 0), 0);
// Consejos que la app calcula sola con tus datos (siempre con el escenario pesimista).
function sugerencias() {
  const out = [], h = hoy(), { serie, ev } = proyectar(35, 'pesimista'), lim = limiteDescubierto();
  const add = (cls, html, btn, act) => out.push({ cls, html, btn, act });
  // Descubierto: margen e interés por día
  for (const c of S.cuentas) {
    const s = saldoCuenta(c); if (c.moneda === 'USD' || s >= 0) continue;
    const otras = S.cuentas.filter(x => x !== c && x.moneda !== 'USD' && x.tipo !== 'inversion').reduce((a, x) => a + Math.max(0, saldoCuenta(x)), 0);
    const margen = c.descubierto ? c.descubierto + s : null, dia = -s * (S.config.tnaDescubierto || 155) / 100 / 365;
    const pasar = otras >= 5000 ? ` Tenés ${$$(otras)} en otras cuentas: si no los necesitás, pasalos acá.` : '';
    if (margen != null && margen < 0) add('rojo', `<b>${esc(c.nombre)} se pasa del descubierto por ${$$(-margen)}</b> según lo cargado. Revisá el saldo en el banco antes de pagar algo más.${pasar}`, 'Ajustar', modalSaldos);
    else add(margen != null && margen < 100000 ? 'rojo' : 'ambar', `<b>Estás en descubierto en ${esc(c.nombre)}</b>: te cuesta unos ${$$(dia)} por día${margen != null ? ` y te quedan ${$$(margen)} de margen` : ''}.${pasar}`);
  }
  // Cuánto falta en los próximos 35 días y cuánto es por semana
  const min = serie.reduce((a, s) => s.saldo < a.saldo ? s : a, serie[0]);
  if (min.saldo < 0 && min.fecha > h) {
    const sem = Math.max(1, diasEntre(h, min.fecha) / 7);
    add(min.saldo < -lim ? 'rojo' : 'ambar', `<b>Hasta el ${fFecha(min.fecha)} te faltarían ${$$(-min.saldo)}</b> si no entra más de lo estimado. Son unos ${$$(-min.saldo / sem)} extra por semana desde hoy.`, 'Qué hacer', () => modalQueHacer(min));
  } else if (min.saldo >= 0 && min.saldo < S.config.colchon) add('ambar', `El ${fFecha(min.fecha)} bajarías del colchón: te quedarían ${$$(min.saldo)}.`);
  // ¿Qué pasa si un cobro grande se atrasa una semana?
  for (const c of ev.filter(e => e.tipo === 'cobro' && !e.atrasado && e.monto >= 100000 && e.fecha > h && e.fecha <= addDias(h, 14))) {
    const hasta = addDias(c.fecha, 7);
    const peor = serie.filter(s => s.fecha >= c.fecha && s.fecha < hasta).find(s => s.saldo >= -lim && s.saldo - c.monto < -lim);
    if (!peor) continue;
    const pago = ev.filter(e => e.monto < 0 && (e.tipo === 'pago' || e.tipo === 'tarjeta') && e.fecha >= c.fecha && e.fecha <= hasta).sort((a, b) => a.monto - b.monto)[0];
    add('ambar', `<b>Confirmá que el ${fCorta(c.fecha)} entre: ${esc(c.desc)} (${$$(c.monto)})</b>. Si se atrasa, te pasarías del descubierto${pago ? ` y ahí vence ${esc(pago.desc)} (${$$(-pago.monto)})` : ''}.`);
  }
  // Plata para reclamar
  for (const e of ev.filter(e => e.tipo === 'cobro' && e.atrasado)) add('ambar', `<b>Cobrá ${$$(e.monto)}</b>: ${esc(e.desc)}. Lo esperabas para el ${fFecha(e.fechaReal)}.`, 'Cobrado', e.rec ? () => marcarPagado(e) : () => modalPagarDeuda(e.deuda));
  for (const k of [claveMes(h), sumarMeses(claveMes(h), 1)]) {
    const L = liquidacion(k);
    if (S.config.parejaReintegra && L.falta > 1000 && L.fecha <= addDias(h, 10)) add('ambar', `<b>Pedile a Debi ${$$(L.falta)}</b> de casa y cuotas de ${MESES[Number(k.slice(5)) - 1]}, para el ${fCorta(L.fecha)}.`, 'Ver', () => { vista = 'debi'; sub.debi = 'casa'; casaMes = k; render(); window.scrollTo(0, 0); });
  }
  // Tarjetas: cierres cercanos y resúmenes sin cargar
  for (const t of S.tarjetas) for (const k of [sumarMeses(claveMes(h), -1), claveMes(h)]) {
    const c = ciclo(t, k), dias = diasEntre(h, c.cierre);
    if (dias >= 0 && dias <= 4) add('azul', `<b>${esc(t.nombre)} cierra ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : 'el ' + fCorta(c.cierre)}</b>. Lo que compres después se paga recién el ${fCorta(ciclo(t, sumarMeses(k, 1)).vto)}.`);
    else if (dias < 0 && c.vto >= h && !c.cargado && resumen(t, k).total > 1) add('azul', `<b>Ya cerró la ${esc(t.nombre)}</b>: cargá el resumen real para no depender del estimado.`, 'Cargar', () => modalResumen(t, k));
  }
  const viejo = Math.min(...S.cuentas.filter(c => c.moneda !== 'USD' && c.tipo !== 'inversion').map(c => c.saldoTs || 0));
  if (viejo && Date.now() - viejo > 3 * 864e5) add('azul', '<b>Hace más de 3 días que no revisás los saldos.</b> Comparalos con el banco para que todo esto sea exacto.', 'Ajustar', modalSaldos);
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
      if (esCasa(r) && !r.base) r.monto = m.monto; // el próximo mes se estima con lo último que se pagó
      S.hechos[claveHecho(r, ev.fechaReal)] = m.id; guardar(); render(); toast('Marcado como pagado');
    }
  });
}

/* ============ Pantallas ============ */
let vista = 'inicio', calMes = claveMes(hoy()), calSel = hoy(), movMes = claveMes(hoy());
const TITULOS = { inicio: 'Inicio', calendario: 'Calendario', movimientos: 'Movimientos', debi: 'Debi y deudas', tarjetas: 'Tarjetas', ajustes: 'Ajustes' };
const sub = { inicio: 'hoy', debi: 'casa', ajustes: 'cuentas' }; // sub-pestaña abierta en cada pantalla
const subTabs = (g, ops) => `<div class="tabs">${ops.map(([id, txt]) => `<button class="${sub[g] === id ? 'on' : ''}" ${acc(() => { sub[g] = id; render(); window.scrollTo(0, 0); })}>${esc(txt)}</button>`).join('')}</div>`;
function render() {
  $('#titulo').textContent = TITULOS[vista];
  document.body.dataset.vista = vista; // define el color de la pantalla
  document.querySelectorAll('.nav button, #btn-ajustes').forEach(b => b.classList.toggle('act', b.dataset.v === vista));
  $('#estado-mep').textContent = textoCabecera();
  const v = $('#vista');
  if (!S.cuentas.length && vista !== 'ajustes') { v.innerHTML = pantallaBienvenida(); enlazar(v); return; }
  v.innerHTML = ({ inicio: pInicio, calendario: pCalendario, movimientos: pMovimientos, debi: pDebi, tarjetas: pTarjetas, ajustes: pAjustes })[vista]();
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
  const tabs = subTabs('inicio', [['hoy', 'Hoy'], ['proyeccion', 'Proyección'], ['metas', 'Metas'], ['gastos', 'Gastos']]);
  if (sub.inicio === 'proyeccion') return tabs + cardGrafico();
  if (sub.inicio === 'metas') return tabs + cardPlan() + cardMetas() + cardAuto() + cardRendimiento();
  if (sub.inicio === 'gastos') return tabs + (cardCategorias() || '<div class="card"><div class="vacio">Todavía no hay gastos este mes.</div></div>');
  const liq = liquidezHoy(), lib = libreParaGastar(), avs = avisos();
  const sinSaldo = S.cuentas.some(c => !c.saldoTs);
  let h = tabs;
  if (sinSaldo) h += `<div class="aviso ambar"><span><b>Cargá el saldo de hoy</b> de cada cuenta para que los números sean reales.</span><button class="btn chico" ${acc(modalSaldos)}>Cargar</button></div>`;
  h += `<div class="card hero"><h2>Plata disponible hoy <button class="btn chico sec acc" ${acc(modalSaldos)}>Ajustar</button></h2><div class="grande ${liq < 0 ? 'neg' : ''}">${$$(liq)}</div>
   <div class="cuentas">${S.cuentas.filter(c => Math.abs(saldoCuenta(c)) >= .01 || c.tipo === 'efectivo').map(c => `<span>${esc(c.nombre)} <b class="num ${saldoCuenta(c) < 0 ? 'neg' : ''}">${c.moneda === 'USD' ? us(saldoCuenta(c)) : $$(saldoCuenta(c))}</b></span>`).join('')}</div></div>`;
  const htmlAviso = a => `<div class="aviso ${a.cls}"><span>${a.html}</span>${a.btn ? `<button class="btn chico sec" ${acc(a.act)}>${a.btn}</button>` : ''}</div>`;
  h += avs.filter(a => a.cls === 'rojo').map(htmlAviso).join(''); // lo urgente, arriba de todo
  h += avisoPlan();
  h += cardAgenda();
  const otros = avs.filter(a => a.cls !== 'rojo');
  if (otros.length) {
    const ver = verAvisos ? otros : otros.slice(0, 4);
    h += `<div class="card"><h2>Sugerencias <span class="acc">${otros.length}</span></h2>${ver.map(htmlAviso).join('')}${otros.length > 4 ? `<div class="btns"><button class="btn chico sec" ${acc(() => { verAvisos = !verAvisos; render(); })}>${verAvisos ? 'Ver menos' : `Ver las otras ${otros.length - 4}`}</button></div>` : ''}</div>`;
  }
  h += `<div class="card"><h2>Podés gastar libremente</h2><div class="medio ${lib.libre < 0 ? 'neg' : 'pos'}">${lib.libre < 0 ? 'Nada por ahora' : $$(lib.libre)}</div>
    <div class="sub">${lib.libre < 0 ? `En los próximos 35 días te faltan ${$$(-lib.libre)} para cubrir los vencimientos y mantener el colchón de ${$$(S.config.colchon)}.` : `Sin bajar del colchón de ${$$(S.config.colchon)} en los próximos 35 días, contando solo los ingresos del escenario pesimista.`}</div></div>`;
  return h;
}

/* --- Agenda: próximos pagos y cobros, con detalle --- */
let verAvisos = false, agTodos = false, agDias = 15, agTipo = 'pagos';
function cardAgenda() {
  const h = hoy(), { serie, ev } = proyectar(agDias, 'pesimista'), lim = limiteDescubierto();
  const pagos = agTipo === 'pagos';
  const lista = ev.filter(e => e.tipo !== 'estimado' && (pagos ? e.monto < 0 : e.monto > 0)).sort((a, b) => (a.fechaReal || a.fecha).localeCompare(b.fechaReal || b.fecha));
  const total = lista.reduce((a, e) => a + Math.abs(e.monto), 0);
  const seg = (ops, val, poner) => `<span class="seg">${ops.map(([v, txt]) => `<button class="${v === val ? 'on' : ''}" ${acc(() => { poner(v); render(); })}>${txt}</button>`).join('')}</span>`;
  const fila = e => {
    const f = e.fechaReal || e.fecha, d = diasEntre(h, f), s = serie.find(x => x.fecha === e.fecha)?.saldo ?? 0;
    const cuando = e.atrasado ? 'atrasado' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`;
    const estado = !pagos || s >= 0 ? '' : s < -lim ? '<span class="tag venc">no alcanza</span>' : '<span class="tag ambar">con descubierto</span>';
    let btn = '';
    if (e.tipo === 'tarjeta') btn = `<button class="btn chico sec" ${acc(() => modalPagoTarjeta(e.resumen))}>Pagar</button>`;
    else if (e.rec && e.tipo !== 'reintegro') btn = `<button class="btn chico sec" ${acc(() => marcarPagado(e))}>${pagos ? 'Pagado' : 'Cobrado'}</button>`;
    else if (e.deuda) btn = `<button class="btn chico sec" ${acc(() => modalPagarDeuda(e.deuda))}>${pagos ? 'Pagado' : 'Cobrado'}</button>`;
    return `<div class="fila pago"><div class="fch ${d <= 3 ? 'ya' : ''}"><b>${Number(f.slice(8))}</b>${MESES[Number(f.slice(5, 7)) - 1].slice(0, 3)}</div><div class="izq"><div class="t">${esc(e.desc)}</div><div class="d">${[`<b class="${e.atrasado ? 'neg' : ''}">${cuando}</b>`, ...detalleEvento(e)].join(' · ')}</div>${estado ? `<div class="est">${estado}</div>` : ''}</div><div class="der"><div class="num">${$$(Math.abs(e.monto))}</div>${btn}</div></div>`;
  };
  return `<div class="card"><h2>${pagos ? 'Próximos pagos' : 'Lo que te entra'} <span class="acc num">${$$(total)}</span></h2>
   <div class="segs">${seg([['pagos', 'Pagos'], ['cobros', 'Cobros']], agTipo, v => agTipo = v)}${seg([[7, '7 d'], [15, '15 d'], [30, '30 d']], agDias, v => agDias = v)}</div>
   ${lista.length ? (agTodos ? lista : lista.slice(0, 5)).map(fila).join('') + (lista.length > 5 ? `<div class="btns"><button class="btn chico sec" ${acc(() => { agTodos = !agTodos; render(); })}>${agTodos ? 'Ver menos' : `Ver los ${lista.length}`}</button></div>` : '') : `<div class="vacio">${pagos ? 'No tenés pagos' : 'No hay cobros previstos'} en los próximos ${agDias} días.</div>`}
   ${pagos ? '' : '<div class="ayuda">No incluye lo estimado de ÉBANO ni del auto.</div>'}</div>`;
}
function detalleEvento(e) {
  const out = [];
  if (e.resumen && e.tipo === 'tarjeta') {
    const r = e.resumen;
    out.push(`desde ${esc(cuenta(r.tarjeta.cuentaPago)?.nombre || '')}`);
    if (r.estimado) out.push(r.cierre >= hoy() ? `estimado, cierra el ${fCorta(r.cierre)}` : 'estimado');
    if (r.faltaUSD > .009) out.push(`incluye ${us(r.faltaUSD)}`);
    if (r.minimo) out.push(`mínimo ${$$(r.minimo)}`);
    if (r.mama > 0) out.push(`tu mamá pone ${$$(r.mama)}`);
  } else if (e.rec && e.tipo !== 'reintegro') {
    const r = e.rec;
    out.push(`${e.monto < 0 ? 'desde' : 'en'} ${esc(nombreMedio(r) || 'efectivo')}`);
    if (e.monto < 0 && r.quien === 'pareja') out.push(`Debi pone ${$$(-e.monto * (1 - (r.miParte ?? .5)))}${esCasa(r) ? '' : ' (Tricount)'}`);
    if (e.monto < 0 && r.quien === 'mama') out.push('lo paga tu mamá');
  } else if (e.deuda && nCuotas(e.deuda) > 1) out.push(`quedan ${cuotasDeuda(e.deuda).length} cuotas`);
  return out;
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
/* --- Plan de manejo: cuántas horas por día hacen falta para llegar a los pagos ---
   Los datos vienen de config.plan (los deja Claude con un "parche"):
   { hasta, fin, inicial, inicialTxt, porHora, margen, pagos: [{f, d, m}], cobros: [{f, desde, hasta}], reparto: {fecha: horas} }
   pagos: m positivo = entra, negativo = sale. porHora ya es neto de GNC y desgaste. reparto: peso de cada día. */
function calcularPlan() {
  const p = S.config.plan; if (!p || !p.pagos || !p.porHora || hoy() > p.fin) return null;
  const h = hoy(), costo = S.config.costoHoraAuto || 0, margen = p.margen || 1;
  const falta = Math.max(0, -(p.inicial + p.pagos.reduce((a, x) => a + x.m, 0)));
  const desde = p.cobros[0].desde;
  const turnos = S.turnos.filter(t => t.fecha >= desde && t.fecha <= p.hasta && t.plataforma !== 'Fletes');
  const neto = l => l.reduce((a, t) => a + (t.ganado || 0) - (t.horas || 0) * costo, 0);
  const hechas = turnos.reduce((a, t) => a + (t.horas || 0), 0), juntado = neto(turnos);
  const horas = Math.max(0, falta - juntado) / p.porHora * margen;
  // Reparte lo que falta entre los días que quedan. Si hoy ya hay un turno cargado, hoy no cuenta.
  const conTurno = new Set(turnos.map(t => t.fecha));
  const quedan = Object.keys(p.reparto).sort().filter(f => f > h || (f === h && !conTurno.has(f)));
  const peso = quedan.reduce((a, f) => a + p.reparto[f], 0);
  const porDia = {}; for (const f of quedan) porDia[f] = peso ? horas * p.reparto[f] / peso : 0;
  const cobros = p.cobros.map(c => {
    const planH = quedan.filter(f => f >= c.desde && f <= c.hasta).reduce((a, f) => a + porDia[f], 0);
    return { f: c.f, d: `Cabify, viajes del ${fCorta(c.desde)} al ${fCorta(c.hasta)}`, m: neto(turnos.filter(t => t.fecha >= c.desde && t.fecha <= c.hasta)) + planH / margen * p.porHora, cabify: true };
  });
  return { p, falta, turnos, hechas, juntado, horas, quedan, porDia, cobros };
}
const fHorasCuarto = h => fHoras(Math.max(1, Math.round(h * 4)) / 4); // redondea de a 15 minutos (mínimo 15)
function avisoPlan() {
  const x = calcularPlan(); if (!x || hoy() > x.p.hasta) return '';
  const h = hoy(), hoyH = x.porDia[h], sig = x.quedan.find(f => f > h);
  const txt = x.horas <= 0 ? '<b>Llegaste a la meta de manejo.</b> Lo que sumes ahora baja la Visa.'
    : hoyH ? `<b>Hoy: ${fHorasCuarto(hoyH)} de Cabify.</b> En total faltan ${fHorasCuarto(x.horas)} hasta el ${fCorta(x.p.hasta)}.`
      : sig ? `<b>Próxima salida: ${fDia(sig)}, ${fHorasCuarto(x.porDia[sig])}.</b> En total faltan ${fHorasCuarto(x.horas)} hasta el ${fCorta(x.p.hasta)}.`
        : `<b>Quedaron ${fHorasCuarto(x.horas)} sin hacer.</b> Avisale a Claude para rehacer el plan.`;
  return `<div class="aviso ${x.horas <= 0 ? 'verde' : 'azul'}"><span>${txt}</span><button class="btn chico sec" ${acc(() => { sub.inicio = 'metas'; render(); window.scrollTo(0, 0); })}>Ver plan</button></div>`;
}
function cardPlan() {
  const x = calcularPlan(); if (!x) return '';
  const { p } = x, h = hoy();
  const dias = [...new Set([...Object.keys(p.reparto), ...x.turnos.map(t => t.fecha)])].sort();
  const filaDia = f => {
    const t = x.turnos.filter(t => t.fecha === f), hs = t.reduce((a, t) => a + (t.horas || 0), 0), g = t.reduce((a, t) => a + (t.ganado || 0), 0);
    const plan = x.porDia[f];
    const der = t.length ? `<b class="pos">${fHoras(hs)}</b>` : plan > 0 ? fHorasCuarto(plan) : '—';
    return `<tr${f === h ? ' style="font-weight:600"' : ''}><td>${fDia(f)}</td><td class="r">${der}</td><td class="r num">${t.length ? $$(g) : plan > 0 ? '~' + $$(plan * (p.porHora + (S.config.costoHoraAuto || 0)) / (p.margen || 1)) : ''}</td></tr>`;
  };
  let s = p.inicial;
  const movs = [...p.pagos, ...x.cobros].map((m, i) => ({ ...m, i })).sort((a, b) => a.f.localeCompare(b.f) || (b.m > 0) - (a.m > 0) || a.i - b.i);
  const filas = movs.map(m => { s += m.m; return `<tr><td>${fCorta(m.f)}</td><td>${esc(m.d)}${m.cabify ? ' <span class="tag">según las horas</span>' : ''}</td><td class="r num ${m.m > 0 ? 'pos' : ''}">${m.m > 0 ? '+' : ''}${$$(m.m)}</td><td class="r num ${s < -1000 ? 'neg' : ''}">${$$(s)}</td></tr>`; }).join('');
  return `<div class="card"><h2>Plan de manejo <span class="acc">hasta el ${fCorta(p.hasta)}</span></h2>
   <div class="medio">${x.horas > 0 ? `Faltan ${fHorasCuarto(x.horas)}` : 'Meta cumplida'}</div>
   <div class="sub">Juntaste ${$$(x.juntado)} de ${$$(x.falta)}, ya descontado el gasto del auto.</div>
   ${barraMeta(Math.max(0, x.juntado), x.falta)}
   <table class="t" style="margin-top:8px"><tr><th>Día</th><th class="r">Horas</th><th class="r">Ganado</th></tr>${dias.map(filaDia).join('')}</table>
   <div class="btns"><button class="btn chico" ${acc(() => modalTurno())}>+ Turno</button></div>
   <div class="ayuda">Si un día hacés más o menos, lo que falta se reparte solo entre los días que quedan. Calculado con ${$$(p.porHora)} netos por hora${p.margen > 1 ? ` y un ${Math.round((p.margen - 1) * 100)}% de horas de más, por las dudas` : ''}.</div></div>
  <div class="card"><h2>Pagos y saldo del plan</h2>
   <div class="sub">${esc(p.inicialTxt || 'Saldo inicial')}: ${$$(p.inicial)}</div>
   <table class="t" style="margin-top:6px"><tr><th>Fecha</th><th>Qué</th><th class="r">Monto</th><th class="r">Queda</th></tr>${filas}</table>
   <div class="ayuda">Es el plan, no lo que ya pagaste. Claude lo corrige en cada actualización.</div></div>`;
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
  const nuevo = !t; t = t || { fecha: hoy(), plataforma: 'Cabify' };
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
  if (conBoton && e.deuda) btn = `<button class="btn chico sec" ${acc(() => modalPagarDeuda(e.deuda))}>Pagado</button>`;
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
   <polygon points="${x(0).toFixed(1)},${y(0).toFixed(1)} ${pts} ${x(serie.length - 1).toFixed(1)},${y(0).toFixed(1)}" fill="var(--acento)" opacity=".1"/>
   <polyline points="${pts}" fill="none" stroke="var(--acento)" stroke-width="2.4" vector-effect="non-scaling-stroke"/></svg>
  <div class="leyenda"><span><i style="background:var(--acento)"></i>Saldo</span><span><i style="background:#9a6700"></i>Colchón</span><span><i style="background:#b3261e"></i>Cero</span></div>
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
    const tags = (m.quien === 'mama' ? '<span class="tag mama">mamá</span>' : m.quien === 'pareja' ? '<span class="tag pareja">½ Debi</span>' : '') + (m.cuotas > 1 ? `<span class="tag">${m.cuotas} cuotas</span>` : '');
    const desc = m.tipo === 'ingreso' ? (m.origen || 'Ingreso') : m.tipo === 'pagoTarjeta' ? `Pago ${tarjeta(m.tarjeta)?.nombre || 'tarjeta'}` : m.tipo === 'transferencia' ? (m.destino ? (m.cuenta ? `Transferencia a ${cuenta(m.destino)?.nombre || ''}` : 'Plata que te pasaron') : 'Pago a otra persona') : (m.cat || 'Gasto');
    const signo = m.tipo === 'ingreso' || (m.tipo === 'transferencia' && !m.cuenta) ? 1 : -1;
    h += `<div class="fila click" ${acc(() => editarMov(m))}><div class="izq"><div class="t">${esc(desc)}${tags}</div><div class="d">${esc([m.nota, nombreMedio(m)].filter(Boolean).join(' · '))}</div></div><div class="num ${signo > 0 ? 'pos' : ''}">${m.moneda === 'USD' ? (signo < 0 ? '-' : '') + us(m.monto) : $$(signo * m.monto)}</div></div>`;
  }
  return h + '</div>';
}

/* --- Debi (casa y cuotas, Tricount) y deudas --- */
// Mes que hay que pedirle a Debi: hasta el día de pago (casaDia) es el actual; después, el que viene.
const mesAPedir = () => Number(hoy().slice(8)) <= (S.config.casaDia || 4) ? claveMes(hoy()) : sumarMeses(claveMes(hoy()), 1);
let casaMes = mesAPedir();
// Tarjetas que vencen en el mes k y todavía no cerraron: ahí pueden sumarse compras nuevas.
function tarjetasAbiertas(k) {
  const out = [];
  for (const t of S.tarjetas) for (const kk of [sumarMeses(k, -1), k]) { const c = ciclo(t, kk); if (claveMes(c.vto) === k && c.cierre >= hoy()) out.push(`${t.nombre} (cierra el ${fCorta(c.cierre)})`); }
  return out;
}
const filaParte = (x, signo = 1) => `<div class="fila click" ${acc(() => x.rec ? modalReal(x) : editarMov(x.mov))}><div class="izq"><div class="t">${esc(x.desc)}${x.cuota ? `<span class="tag">${x.cuota}</span>` : ''}${x.est ? `<span class="tag ${x.est.ok ? '' : 'ambar'}">${x.est.ok ? 'confirmado' : 'estimado'}</span>` : ''}</div><div class="d">Total ${$$(x.total)}${x.tarjeta ? ' · ' + esc(x.tarjeta) : ''}${x.est ? ' · ' + esc(x.est.txt) : ''}</div></div><div class="num ${signo < 0 ? 'neg' : ''}">${$$(signo * x.parte)}</div></div>`;
// Cargar el monto real de un gasto de la casa en un mes (factura, liquidación o resumen)
function modalReal(x) {
  const r = x.rec, k = claveMes(x.f), usd = r.moneda === 'USD', actual = r.reales?.[k]?.monto ?? (x.mov ? x.mov.monto : montoRec(r, x.f));
  formulario({
    titulo: `${r.nombre}, ${fMes(k)}`,
    campos: [
      { k: 'monto', l: `Monto real (total${usd ? ', en dólares' : ''})`, tipo: usd ? 'text' : 'monto', v: Math.round(actual * 100) / 100, ayuda: x.est.ok ? `Hoy figura confirmado: ${x.est.txt}.` : `Hoy es un estimado: ${x.est.txt}.` },
      ...(r.extra != null ? [{ k: 'extra', l: 'De ese total, expensas extraordinarias', tipo: 'monto', v: extraordinarias(k), ayuda: 'Se descuentan solas del alquiler de este mes.' }] : [])
    ],
    extra: `<div class="btns"><button class="btn chico sec" type="button" ${acc(() => editarRec(r))}>Editar el gasto fijo</button>${x.mov ? `<button class="btn chico sec" type="button" ${acc(() => editarMov(x.mov))}>Ver el pago</button>` : ''}${r.reales?.[k] ? `<button class="btn chico sec" type="button" ${acc(() => { delete r.reales[k]; guardar(); cerrar(); render(); })}>Volver a estimado</button>` : ''}</div>`,
    ok: v => {
      const monto = usd ? Number(String(v.monto).replace(',', '.')) || 0 : numero(v.monto); if (!monto) { toast('Falta el monto'); return false; }
      r.reales = { ...(r.reales || {}), [k]: { monto, ...(r.extra != null ? { extra: numero(v.extra) } : {}), fuente: 'cargado a mano' } };
      if (!r.base && k === Object.keys(r.reales).sort().pop()) r.monto = monto;
      if (r.extra != null) r.extra = extraordinarias(k);
      guardar(); toast('Monto confirmado');
    }
  });
}
function pDebi() {
  return subTabs('debi', [['casa', 'Casa y cuotas'], ['tricount', 'Tricount'], ['deudas', 'Deudas']]) + ({ casa: pCasa, tricount: pTricount, deudas: pDeudas })[sub.debi]();
}
function pCasa() {
  const L = liquidacion(casaMes), mover = n => acc(() => { casaMes = sumarMeses(casaMes, n); render(); });
  const listo = Math.abs(L.falta) < 1, mes = MESES[Number(casaMes.slice(5)) - 1];
  const bloque = (titulo, lista, total, signo = 1) => lista.length ? `<div class="card"><h2>${titulo}<span class="acc num">${$$(signo * total)}</span></h2>${lista.map(x => filaParte(x, signo)).join('')}</div>` : '';
  const pedir = casaMes === mesAPedir(), st = saldoTricount(), abiertas = tarjetasAbiertas(casaMes);
  // Si el mes anterior quedó con diferencia, avisa para no perderla
  const ant = sumarMeses(casaMes, -1), LA = pedir ? liquidacion(ant) : null;
  const avisoAnt = LA && Math.abs(LA.falta) >= 1000 ? `<div class="aviso ambar"><span><b>En ${fMes(ant)} quedaron ${$$(Math.abs(LA.falta))} sin saldar</b> (${LA.falta > 0 ? 'a tu favor' : 'a favor de Debi'}). No está sumado acá.</span>${Math.abs(LA.pagado) >= 1 && casaMes >= CASA_NUEVA ? `<button class="btn chico" ${acc(() => { S.cobros['casaPasa|' + ant] = hoy(); guardar(); render(); toast('Sumado como ajuste'); })}>Sumarlo</button>` : ''}<button class="btn chico sec" ${acc(() => { casaMes = ant; render(); })}>Ver</button></div>` : '';
  const juntos = pedir && !listo && Math.abs(st) >= 1 ? `<tr><td>${st < 0 ? 'Menos lo que le debés de Tricount' : 'Más lo que te debe de Tricount'}</td><td class="r num ${st < 0 ? 'neg' : ''}">${$$(st)}</td></tr><tr><td><b>${L.falta + st >= 0 ? 'Total a pedirle' : 'Total a pasarle'}, todo junto</b></td><td class="r num"><b>${$$(Math.abs(L.falta + st))}</b></td></tr>` : '';
  const cierre = pedir ? `<div class="sub" style="margin-top:8px">${abiertas.length ? `Todavía se pueden sumar compras en cuotas de: ${esc(abiertas.join(', '))}. Las otras tarjetas ya cerraron.` : 'Las tarjetas de este mes ya cerraron: no se suman más cuotas.'}</div>` : '';
  const sinConf = L.casa.filter(x => !x.est.ok), info = [
    sinConf.length && !L.cerrado ? `Falta confirmar: ${esc([...new Set(sinConf.map(x => x.desc.toLowerCase()))].join(', '))}. Si cambia después de que te pague, la diferencia pasa sola al mes siguiente.` : '',
    L.traslada && Math.abs(L.diferencia) >= 1 ? `La diferencia de ${$$(Math.abs(L.diferencia))} ${L.diferencia > 0 ? 'a tu favor' : 'a favor de Debi'} pasó a ${fMes(sumarMeses(casaMes, 1))}.` : ''
  ].filter(Boolean).map(t => `<div class="sub" style="margin-top:8px">${t}</div>`).join('');
  return avisoAnt + `<div class="card hero"><div class="cal-cab"><button class="btn sec chico" aria-label="Mes anterior" ${mover(-1)}>‹</button><b>${fMes(casaMes)}</b><button class="btn sec chico" aria-label="Mes siguiente" ${mover(1)}>›</button></div>
    <div class="sub">${listo ? `${mes[0].toUpperCase() + mes.slice(1)} está saldado` : L.falta > 0 ? `Debi te tiene que pasar${pedir ? ` antes del ${fCorta(fechaEnMes(casaMes, S.config.casaDia || 4))}` : ''}` : 'Le tenés que pasar a Debi'}</div>
    <div class="grande">${listo ? '$0' : $$(Math.abs(L.falta))}</div>
    <table class="t" style="margin-top:10px"><tr><td>Su mitad de la casa</td><td class="r num">${$$(L.tCasa)}</td></tr><tr><td>Su mitad de tus cuotas</td><td class="r num">${$$(L.tMias)}</td></tr><tr><td>Tu mitad de las cuotas de ella</td><td class="r num neg">${$$(-L.tSuyas)}</td></tr>${Math.abs(L.ajuste) >= 1 ? `<tr><td>Ajuste de ${MESES[Number(ant.slice(5)) - 1]}</td><td class="r num ${L.ajuste < 0 ? 'neg' : ''}">${$$(L.ajuste)}</td></tr>` : ''}<tr><td><b>Total del mes</b></td><td class="r num"><b>${$$(L.neto)}</b></td></tr>${L.pagado ? `<tr><td>Ya te pasó</td><td class="r num pos">${$$(-L.pagado)}</td></tr>` : ''}${juntos}</table>${info}${cierre}
    <div class="btns">${L.traslada && Math.abs(L.diferencia) >= 1 ? `<button class="btn sec" ${acc(() => { if (confirm('¿Dar el mes por saldado? La diferencia deja de contarse.')) { S.cobros['casa|' + casaMes] = hoy(); guardar(); render(); } })}>Dar por saldado</button>` : L.cerrado ?`<button class="btn sec" ${acc(() => { delete S.cobros['casa|' + casaMes]; guardar(); render(); })}>Reabrir el mes</button>` : listo ? '' : `<button class="btn" ${acc(() => modalSaldar('casa', L.falta, casaMes, juntos ? st : 0))}>Anotar pago</button><button class="btn sec" ${acc(() => { if (confirm('¿Dar el mes por saldado? La diferencia deja de contarse.')) { S.cobros['casa|' + casaMes] = hoy(); guardar(); render(); } })}>Dar por saldado</button>`}</div></div>`
    + bloque('Casa · su mitad', L.casa, L.tCasa) + bloque('Tus cuotas · su mitad', L.mias, L.tMias) + bloque('Cuotas de ella · tu mitad', L.suyas, L.tSuyas, -1)
    + `<div class="ayuda">Tocá cualquier renglón para corregirlo. Para sumar una cuota que pagó ella: botón +, "Lo pagó Debi" y la cantidad de cuotas.</div>`;
}
function pTricount() {
  const t = S.config.tricount, st = saldoTricount(), lista = movsTricount();
  return `<div class="card hero"><div class="sub">${!t ? 'Todavía no cargaste el saldo' : Math.abs(st) < 1 ? 'Están a mano' : st > 0 ? 'Debi te debe' : 'Le debés a Debi'}</div><div class="grande">${$$(Math.abs(st))}</div>
    ${t ? `<div class="sub">Igualado con Tricount el ${fFecha(t.fecha)}</div>` : ''}
    <div class="btns"><button class="btn" ${acc(modalIgualarTricount)}>Igualar con Tricount</button>${Math.abs(st) >= 1 ? `<button class="btn sec" ${acc(() => modalSaldar('tricount', st))}>Saldamos</button>` : ''}</div></div>
   <div class="card"><h2>Cargado desde entonces</h2>${lista.length ? lista.map(m => `<div class="fila click" ${acc(() => editarMov(m))}><div class="izq"><div class="t">${esc(m.nota || m.cat || 'Saldado')}</div><div class="d">${fCorta(m.fecha)} · ${m.novia ? 'pago entre ustedes' : `${m.pagoNovia ? 'pagó Debi' : 'pagaste vos'} · total ${$$(enPesos(m.monto, m.moneda))}`}</div></div><div class="num ${efectoTricount(m) < 0 ? 'neg' : 'pos'}">${$$(efectoTricount(m))}</div></div>`).join('') : '<div class="vacio">Nada nuevo.</div>'}</div>
   <div class="ayuda">Acá van los gastos compartidos en un pago. Si el número no coincide con Tricount, tocá "Igualar con Tricount".</div>`;
}
function pDeudas() {
  const m = (d, n) => d.moneda === 'USD' ? us(n) : $$(n);
  const grupo = (titulo, lista) => lista.length ? `<div class="card"><h2>${titulo}</h2>${lista.map(d => { const q = cuotasDeuda(d), s = saldoDeuda(d); return `<div class="fila click" ${acc(() => editarDeuda(d))}><div class="izq"><div class="t">${esc(d.nombre)}</div><div class="d">${s < .01 ? 'Saldada' : q.length ? `${nCuotas(d) > 1 ? `${m(d, q[0].monto)} el ` : 'vence el '}${fFecha(q[0].fecha)}${nCuotas(d) > 1 ? ` · quedan ${q.length} cuotas` : ''}` : 'sin fecha'}</div>${d.nota ? `<div class="d">${esc(d.nota)}</div>` : ''}${s < d.monto ? `<div class="barra"><i style="width:${((1 - s / d.monto) * 100).toFixed(1)}%"></i></div>` : ''}</div><div class="num">${m(d, s)}</div>${s >= .01 ? `<button class="btn chico sec" ${acc(() => modalPagarDeuda(d))}>Pagar</button>` : ''}</div>`; }).join('')}</div>` : '';
  const debo = S.deudas.filter(d => d.sentido !== 'medeben'), meDeben = S.deudas.filter(d => d.sentido === 'medeben');
  const tot = (l, usd) => l.filter(d => (d.moneda === 'USD') === usd).reduce((a, d) => a + saldoDeuda(d), 0);
  return `<div class="card hero"><div class="sub">Debés en total</div><div class="grande">${$$(tot(debo, false))}</div>${tot(debo, true) ? `<div class="medio">+ ${us(tot(debo, true))}</div>` : ''}<div class="btns"><button class="btn" ${acc(() => editarDeuda())}>+ Agregar</button></div></div>` + grupo('Lo que debés', debo) + grupo('Lo que te deben', meDeben);
}
function modalIgualarTricount() {
  const st = saldoTricount();
  formulario({
    titulo: 'Igualar con Tricount',
    campos: [
      { k: 'sentido', tipo: 'chips', v: st < 0 ? 'debo' : 'debe', ops: [['debo', 'Le debo a Debi'], ['debe', 'Debi me debe']] },
      { k: 'monto', l: 'Saldo que muestra Tricount hoy', tipo: 'monto', v: Math.round(Math.abs(st) * 100) / 100 }
    ],
    ok: v => { S.config.tricount = { saldo: (v.sentido === 'debo' ? -1 : 1) * numero(v.monto), fecha: hoy(), ts: Date.now() }; guardar(); toast('Igualado'); }
  });
}
// conTri: saldo de Tricount que se compensa en el mismo pago (0 = no se ofrece)
function modalSaldar(tipo, saldo, mes, conTri = 0) {
  formulario({
    titulo: tipo === 'casa' ? `Casa y cuotas de ${fMes(mes)}` : 'Saldar Tricount',
    campos: [
      { k: 'dir', tipo: 'chips', v: saldo + conTri >= 0 ? 'entra' : 'sale', ops: [['entra', 'Debi me pasó'], ['sale', 'Yo le pasé']] },
      { k: 'monto', l: 'Monto', tipo: 'monto', v: Math.round(Math.abs(saldo + conTri)), ayuda: conTri ? `Con Tricount incluido. Sin Tricount serían ${$$(Math.abs(saldo))}.` : '' },
      ...(conTri ? [{ k: 'tri', tipo: 'check', l: '', txt: `Incluye saldar Tricount (${conTri < 0 ? 'le debías' : 'te debía'} ${$$(Math.abs(conTri))})`, v: true }] : []),
      { k: 'cuenta', l: 'Cuenta', tipo: 'select', v: S.cuentas[0]?.id, ops: S.cuentas.filter(c => c.moneda !== 'USD').map(c => [c.id, c.nombre]) },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: hoy() }
    ],
    ok: v => {
      const n = numero(v.monto); if (!n) { toast('Falta el monto'); return false; }
      const base = { fecha: v.fecha, monto: n, moneda: 'ARS', cuenta: v.cuenta, novia: tipo, nota: tipo === 'casa' ? `Debi: casa y cuotas de ${fMes(mes)}` : 'Debi: Tricount' };
      if (mes) base.mesCasa = mes;
      const anotar = (b, entra, monto) => { if (monto >= .01) nuevoMov(entra ? { ...b, monto, tipo: 'ingreso', origen: 'Reintegro pareja' } : { ...b, monto, tipo: 'transferencia', destino: null }); };
      if (v.tri) { // un solo pago que cubre las dos cuentas: se anota por separado y en la cuenta entra la suma
        const casa = (v.dir === 'entra' ? n : -n) - conTri, { mesCasa, ...resto } = base;
        anotar(base, casa >= 0, Math.abs(casa));
        anotar({ ...resto, novia: 'tricount', nota: 'Debi: Tricount, junto con casa y cuotas' }, conTri > 0, Math.abs(conTri));
        toast('Anotado. Marcá el reembolso también en Tricount'); return;
      }
      anotar(base, v.dir === 'entra', n);
      toast('Listo, anotado');
    }
  });
}
function editarDeuda(d) {
  const nueva = !d; d = d || { nombre: '', monto: '', moneda: 'ARS', sentido: 'debo', cuotas: 1 };
  formulario({
    titulo: nueva ? 'Nueva deuda' : 'Editar deuda',
    campos: [
      { k: 'sentido', tipo: 'chips', v: d.sentido || 'debo', ops: [['debo', 'Yo debo'], ['medeben', 'Me deben']] },
      { k: 'nombre', l: 'A quién y por qué', v: d.nombre },
      { k: 'monto', l: 'Monto total', tipo: 'monto', v: d.monto },
      { k: 'moneda', tipo: 'chips', v: d.moneda || 'ARS', ops: [['ARS', 'Pesos'], ['USD', 'Dólares']] },
      { k: 'cuotas', l: 'Cuotas', tipo: 'number', v: nCuotas(d) },
      { k: 'fecha', l: 'Fecha de pago (o de la primera cuota)', tipo: 'date', v: d.fecha || '', ayuda: 'Vacío: no entra en la proyección.' },
      { k: 'nota', l: 'Nota (opcional)', v: d.nota || '' }
    ],
    ok: v => {
      if (!v.nombre.trim() || !numero(v.monto)) { toast('Faltan el nombre o el monto'); return false; }
      Object.assign(d, { sentido: v.sentido, nombre: v.nombre.trim(), monto: numero(v.monto), moneda: v.moneda, cuotas: Math.max(1, Math.round(numero(v.cuotas))), fecha: v.fecha || null, nota: v.nota.trim() });
      if (nueva) { d.id = uid(); S.deudas.push(d); } guardar();
    },
    borrar: nueva ? null : () => { S.deudas = S.deudas.filter(x => x.id !== d.id); guardar(); }
  });
}
function modalPagarDeuda(d) {
  const q = cuotasDeuda(d)[0], debo = d.sentido !== 'medeben', esUSD = d.moneda === 'USD';
  formulario({
    titulo: `${debo ? 'Pagar' : 'Cobrar'}: ${d.nombre}`,
    campos: [
      { k: 'monto', l: esUSD ? 'Monto en dólares' : 'Monto', tipo: 'monto', v: Math.round((q ? q.monto : saldoDeuda(d)) * 100) / 100 },
      { k: 'cuenta', l: debo ? 'Desde' : 'En qué cuenta entra', tipo: 'select', v: esUSD ? 'usd' : S.cuentas[0]?.id, ops: S.cuentas.map(c => [c.id, c.nombre]) },
      { k: 'costo', l: 'Cuánto fue en pesos', tipo: 'monto', v: '', si: v => esUSD && cuenta(v.cuenta)?.moneda !== 'USD' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: hoy() }
    ],
    ok: v => {
      const n = numero(v.monto), c = cuenta(v.cuenta); if (!n) { toast('Falta el monto'); return false; }
      if (!esUSD && c?.moneda === 'USD') { toast('Elegí una cuenta en pesos'); return false; }
      const enUSD = esUSD && c?.moneda === 'USD';
      const base = { fecha: v.fecha, monto: esUSD && !enUSD ? (numero(v.costo) || n * mep()) : n, moneda: enUSD ? 'USD' : 'ARS', montoDeuda: n, deudaId: d.id, cuenta: v.cuenta, nota: d.nombre };
      nuevoMov(debo ? { ...base, tipo: 'transferencia', destino: null } : { ...base, tipo: 'ingreso', origen: 'Otro' });
      toast('Listo, anotado');
    }
  });
}

/* --- Tarjetas --- */
function pTarjetas() {
  if (!S.tarjetas.length) return '<div class="card"><div class="vacio">No hay tarjetas cargadas. Agregalas en Ajustes.</div></div>';
  if (!S.tarjetas.some(t => t.id === sub.tarjetas)) sub.tarjetas = S.tarjetas[0].id;
  return subTabs('tarjetas', S.tarjetas.map(t => [t.id, t.nombre.replace(' Santander', '').replace('Tarjeta ', '')])) + S.tarjetas.filter(t => t.id === sub.tarjetas).map(t => {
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
     ${cuotasVivas.length ? `<h2 style="margin-top:14px">Compras en cuotas</h2>${cuotasVivas.map(x => `<div class="fila click" ${acc(() => editarMov(x.m))}><div class="izq"><div class="t">${esc(x.m.nota || x.m.cat)}${x.m.quien === 'mama' ? '<span class="tag mama">mamá</span>' : x.m.quien === 'pareja' ? '<span class="tag pareja">½ Debi</span>' : ''}</div><div class="d">${x.i < 0 ? 'empieza más adelante' : `cuota ${x.i + 1} de ${x.n} en este resumen · quedan ${x.resta}`}</div></div><div class="num">${$$(x.cuota)}</div></div>`).join('')}` : ''}
    </div>`;
  }).join('');
}

/* --- Ajustes --- */
function pAjustes() {
  const c = S.config;
  const tabs = subTabs('ajustes', [['cuentas', 'Cuentas'], ['fijos', 'Fijos'], ['estimados', 'Estimados'], ['app', 'App']]);
  if (sub.ajustes === 'cuentas') return tabs + `<div class="card"><h2>Cuentas <button class="btn chico sec acc" ${acc(() => editarCuenta())}>+ Agregar</button></h2>
   ${S.cuentas.map(x => `<div class="fila click" ${acc(() => editarCuenta(x))}><div class="izq"><div class="t">${esc(x.nombre)}</div><div class="d">${esc(x.tipo)} · ${x.moneda}${x.descubierto ? ` · descubierto hasta ${$$(x.descubierto)}` : ''}</div></div><div class="num">${x.moneda === 'USD' ? us(saldoCuenta(x)) : $$(saldoCuenta(x))}</div></div>`).join('') || '<div class="vacio">Sin cuentas.</div>'}</div>
  <div class="card"><h2>Tarjetas <button class="btn chico sec acc" ${acc(() => editarTarjeta())}>+ Agregar</button></h2>
   ${S.tarjetas.map(t => `<div class="fila click" ${acc(() => editarTarjeta(t))}><div class="izq"><div class="t">${esc(t.nombre)}</div><div class="d">Cierre ~día ${t.cierreDia} · vence ~día ${t.vtoDia} · se paga desde ${esc(cuenta(t.cuentaPago)?.nombre || '—')}</div></div></div>`).join('') || '<div class="vacio">Sin tarjetas.</div>'}</div>`;
  if (sub.ajustes === 'fijos') return tabs + `
  <div class="card"><h2>Gastos e ingresos fijos <button class="btn chico sec acc" ${acc(() => editarRec())}>+ Agregar</button></h2>
   ${S.recs.slice().sort((a, b) => (a.activo === false) - (b.activo === false) || a.nombre.localeCompare(b.nombre)).map(r => `<div class="fila click" ${acc(() => editarRec(r))} style="${r.activo === false ? 'opacity:.5' : ''}"><div class="izq"><div class="t">${esc(r.nombre)}${r.quien === 'mama' ? '<span class="tag mama">mamá</span>' : r.quien === 'pareja' ? '<span class="tag pareja">½ Debi</span>' : ''}</div><div class="d">${descFrec(r)} · ${esc(nombreMedio(r) || 'efectivo')}</div></div><div class="num ${r.tipo === 'ingreso' ? 'pos' : ''}">${r.moneda === 'USD' ? us(r.monto) : $$(r.base ? montoRec(r, hoy()) : r.monto)}</div></div>`).join('') || '<div class="vacio">Sin fijos.</div>'}</div>`;
  if (sub.ajustes === 'estimados') return tabs + `
  <div class="card"><h2>Ingresos estimados (variables) <button class="btn chico sec acc" ${acc(() => editarIngEst())}>+ Agregar</button></h2>
   <div class="ayuda" style="margin-bottom:6px">Lo que esperás cobrar por mes. La proyección usa el pesimista para los avisos.</div>
   ${S.ingresosEst.map(ie => `<div class="fila click" ${acc(() => editarIngEst(ie))}><div class="izq"><div class="t">${esc(ie.origen)}</div><div class="d">${ie.patron === 'lunes' ? 'cobro semanal (lunes)' : 'día a día'}${ie.hasta ? ' · hasta ' + fFecha(ie.hasta) : ''}</div></div><div class="num">${$$(ie.pesimista)} / ${$$(ie.normal)}</div></div>`).join('') || '<div class="vacio">Sin estimaciones.</div>'}</div>
  <div class="card"><h2>Gastos variables estimados <button class="btn chico sec acc" ${acc(() => editarGastoEst())}>+ Agregar</button></h2>
   <div class="ayuda" style="margin-bottom:6px">Lo que gastás por mes en el día a día (súper, comida, GNC...). La proyección lo reparte día a día.</div>
   ${(S.gastosEst || []).map(ge => `<div class="fila click" ${acc(() => editarGastoEst(ge))}><div class="izq"><div class="t">${esc(ge.nombre)}</div><div class="d">${ge.pausa ? 'se pausa en vacaciones' : 'todo el año'}</div></div><div class="num">${$$(ge.mensual)}</div></div>`).join('') || '<div class="vacio">Sin estimaciones.</div>'}</div>
`;
  return tabs + `
  <div class="card"><h2>Configuración</h2>
   <div class="fila click" ${acc(modalConfig)}><div class="izq"><div class="t">Colchón, avisos e inflación</div><div class="d">Colchón ${$$(c.colchon)} · aviso ${c.diasAviso} días antes · inflación ${c.inflacion}% mensual</div></div></div>
   <div class="fila"><div class="izq"><div class="t">Dólar MEP</div><div class="d">${c.mep ? `${$$(c.mep)} (${fFecha(c.mepFecha)})` : 'sin dato'}</div></div><button class="btn chico sec" ${acc(() => traerMEP(true))}>Actualizar</button><button class="btn chico sec" ${acc(modalMEP)}>A mano</button></div>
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
const opsMedios = (conNovia = false) => [...S.cuentas.map(c => ['c:' + c.id, c.nombre]), ...S.tarjetas.map(t => ['t:' + t.id, t.nombre]), ...(conNovia ? [['n:novia', 'Lo pagó Debi']] : []), ['', 'Efectivo (sin cuenta)']];
const medioDe = s => s?.startsWith('c:') ? { cuenta: s.slice(2), tarjeta: null } : s?.startsWith('t:') ? { tarjeta: s.slice(2), cuenta: null } : s === 'n:novia' ? { cuenta: null, tarjeta: null, pagoNovia: true } : { cuenta: null, tarjeta: null };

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
      { k: 'medio', l: 'Cuenta o tarjeta', tipo: 'select', v: medioV, ops: opsMedios(true), ayuda: '"Lo pagó Debi": no sale de tus cuentas. En un pago va a Tricount; en cuotas, se resta de lo que ella te pasa cada mes.' },
      { k: 'destino', l: 'Hacia', tipo: 'select', v: m.destino || '', ops: S.cuentas.map(c => [c.id, c.nombre]), si: v => v.tipo === 'transferencia' },
      { k: 'cuotas', l: 'Cuotas', tipo: 'number', v: m.cuotas || 1, si: v => v.tipo === 'gasto' && (v.medio?.startsWith('t:') || v.medio === 'n:novia'), ayuda: 'El monto es el total de la compra. La app reparte las cuotas mes a mes.' },
      { k: 'quien', l: '¿De quién es el gasto?', tipo: 'chips', v: m.quien || '', ops: [['', 'Mío'], ['pareja', 'Mitad con Debi'], ['mama', 'Lo paga mi mamá']], si: v => v.tipo === 'gasto' },
      { k: 'fecha', l: 'Fecha', tipo: 'date', v: m.fecha || hoy() },
      { k: 'nota', l: 'Nota (opcional)', tipo: 'text', v: m.nota || '' }
    ],
    ok: v => {
      const monto = numero(v.monto);
      if (!monto) { toast('Falta el monto'); return false; }
      if (v.tipo === 'gasto' && !v.cat) { toast('Elegí una categoría'); return false; }
      const md = medioDe(v.medio);
      if (md.pagoNovia && v.tipo !== 'gasto') { toast('"Lo pagó Debi" es solo para gastos'); return false; }
      const datos = { tipo: v.tipo, monto, moneda: v.moneda, fecha: v.fecha, nota: v.nota.trim(), cuenta: md.cuenta, tarjeta: v.tipo === 'gasto' ? md.tarjeta : null, pagoNovia: !!md.pagoNovia };
      if (v.tipo === 'gasto') Object.assign(datos, { cat: v.cat, quien: v.quien || null, miParte: v.quien === 'pareja' ? .5 : v.quien === 'mama' ? 0 : 1, cuotas: md.tarjeta || md.pagoNovia ? Math.max(1, Math.round(numero(v.cuotas))) : 1 });
      if (datos.pagoNovia && datos.cuotas > 1 && !m.cicloInicio) datos.cicloInicio = sumarMeses(claveMes(datos.fecha), 1);
      if (v.tipo === 'ingreso') datos.origen = v.origen || 'Otro';
      if (v.tipo === 'transferencia') { datos.destino = v.destino; if (!md.cuenta) { toast('Elegí la cuenta de origen'); return false; } }
      if (nuevo) {
        // 1) ¿Es el pago de un gasto fijo que todavía no marcaste? Se vincula en lugar de duplicarlo.
        if (v.tipo === 'gasto' && !md.tarjeta) {
          const desde = addDias(datos.fecha, -4), hasta = addDias(datos.fecha, 4);
          for (const r of S.recs) {
            const esperado = r.base ? montoRec(r, datos.fecha) : r.monto;
            if (r.tipo !== 'gasto' || r.tarjeta || r.activo === false || Math.abs(esperado - monto) > Math.max(1, esperado * 0.02)) continue;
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
      { k: 'monto', l: r.base ? 'Monto base, sin aumento ni descuento de extraordinarias' : 'Monto (total)', tipo: 'monto', v: r.base ?? r.monto, ayuda: r.base ? 'El aumento por IPC y el descuento los calcula la app.' : '' },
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
      { k: 'quien', l: '¿De quién es?', tipo: 'chips', v: r.quien || '', ops: [['', 'Mío'], ['pareja', 'Mitad con Debi'], ['mama', 'Lo paga mi mamá']], si: v => v.tipo === 'gasto' },
      { k: 'ajusta', l: '', tipo: 'check', txt: 'Ajusta por inflación en la proyección', v: r.ajusta !== false, si: v => v.tipo === 'gasto' },
      { k: 'hasta', l: 'Hasta (opcional)', tipo: 'date', v: r.hasta || '' },
      { k: 'activo', l: '', tipo: 'check', txt: 'Activo', v: r.activo !== false }
    ],
    ok: v => {
      if (!v.nombre.trim()) { toast('Poné un nombre'); return false; }
      const md = medioDe(v.medio);
      Object.assign(r, { tipo: v.tipo, nombre: v.nombre.trim(), monto: numero(v.monto), moneda: v.moneda, frec: v.frec, dia: Number(v.dia) || 1, dow: Number(v.dow), ancla: v.ancla, meses: (v.meses || []).map(Number), fecha: v.fecha, cuenta: md.cuenta, tarjeta: md.tarjeta, cuotas: md.tarjeta ? Math.max(1, Number(v.cuotas) || 1) : 1, cat: v.cat, origen: v.origen, quien: v.quien || null, miParte: v.quien === 'pareja' ? .5 : v.quien === 'mama' ? 0 : 1, ajusta: v.ajusta, hasta: v.hasta || null, activo: v.activo });
      if (r.base) r.base = r.monto;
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
      { k: 'casaDia', l: 'Día del mes en que Debi te pasa casa y cuotas', tipo: 'number', v: c.casaDia || 4 },
      { k: 'tricountDia', l: 'Día del mes en que saldan Tricount (aproximado)', tipo: 'number', v: c.tricountDia || 5 },
      { k: 'parejaReintegra', tipo: 'check', txt: 'Contar en la proyección lo que Debi te pasa', v: c.parejaReintegra },
      { k: 'inicio', l: 'Fecha de inicio de la app', tipo: 'date', v: c.inicio }
    ],
    ok: v => { Object.assign(c, { colchon: numero(v.colchon), diasAviso: Number(v.diasAviso) || 5, inflacion: Number(String(v.inflacion).replace(',', '.')) || 0, impUSD: Number(v.impUSD) || 0, metaUberHoras: Number(v.metaUberHoras) || 0, metaTartas: Number(v.metaTartas) || 0, costoHoraAuto: numero(v.costoHoraAuto), casaDia: Number(v.casaDia) || 4, tricountDia: Number(v.tricountDia) || 5, parejaReintegra: v.parejaReintegra, inicio: v.inicio || c.inicio }); guardar(); }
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
document.querySelectorAll('.nav button, #btn-ajustes').forEach(b => b.addEventListener('click', () => { vista = b.dataset.v; if (vista === 'debi') casaMes = mesAPedir(); render(); window.scrollTo(0, 0); }));
$('#fab').addEventListener('click', () => { if (!S.cuentas.length) { toast('Primero cargá tus cuentas'); return; } nuevoMovimiento(); });
render();
sincronizar();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
window.addEventListener('online', sincronizar);
if (!S.config.mepFecha || S.config.mepFecha !== hoy()) traerMEP(false);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
