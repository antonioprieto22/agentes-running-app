'use strict';
// Compatibilidad con Safari/iPadOS antiguos (< 15.4): Array.prototype.at
if (!Array.prototype.at) {
  Object.defineProperty(Array.prototype, 'at', { value(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }, configurable: true, writable: true });
}
// APEX — PWA. Lee y escribe los CSV del repo privado vía API de GitHub.
// Fotos: Gemini (plan gratuito, clave del usuario). Códigos de barras: Open Food Facts.

const VERSION = '2.38.0';
const TZ = 'Europe/Madrid';
const FILES = {
  perfil: 'perfil.md', plan: 'running/plan.md',
  comidas: 'nutricion/comidas.csv', alimentos: 'nutricion/alimentos.csv', actividad: 'nutricion/actividad.csv',
  entrenos: 'running/entrenos.csv', peso: 'peso.csv', analisis: 'running/analisis.md',
  stravaEstado: 'running/strava-estado.json', stravaReg: 'running/strava.csv', intervalos: 'running/intervalos.json',
  fuerza: 'fuerza/sesiones.csv', rutinas: 'fuerza/rutinas.md', valoraciones: 'nutricion/valoraciones.csv',
  recuperacion: 'running/recuperacion.csv', cargaCfg: 'running/carga-externa.json', ajustes: 'running/ajustes-carga.json',
};
const OPCIONALES = new Set(['analisis', 'stravaEstado', 'stravaReg', 'intervalos', 'fuerza', 'rutinas', 'valoraciones', 'recuperacion', 'cargaCfg', 'ajustes']);   // pueden no existir todavía
const RG = window.APEXReglas;   // reglas compartidas (app/reglas.js): actividades sustitutas y carga externa
const CLAUDE_URL = 'https://claude.ai/code';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const COMIDAS = ['desayuno', 'almuerzo', 'comida', 'merienda', 'cena', 'snack'];
// Iconos de línea (sustituyen a los emojis)
const L = p => `<svg viewBox="0 0 24 24" class="li">${p}</svg>`;
const EMOJI = {
  desayuno: L('<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M12 3.5v2.5"/>'),
  almuerzo: L('<path d="M4 15c0-4 3.6-7 8-7s8 3 8 7z"/><path d="M3 15h18M8 11.5l1 3.5M12 10.5v4.5M16 11.5l-1 3.5"/>'),
  comida: L('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.5"/><path d="M2.5 4v5M2.5 9v11M21.5 4c-1.5 1-2 3.5-2 6h2M21.5 4v16"/>'),
  merienda: L('<path d="M12 7c-1.5-2.5-6-3-7.5 1C3 12 6 20 9.5 20c1 0 1.5-.5 2.5-.5s1.5.5 2.5.5C18 20 21 12 19.5 8 18 4 13.5 4.5 12 7z"/><path d="M12 7c0-2 1-3.5 2.5-4"/>'),
  cena: L('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  snack: L('<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M5 9.5h14M5 14.5h14M12 4v16"/>'),
};
const ICO = {
  apex: L('<path d="M4.5 19.5 12 5l7.5 14.5"/>'),
  barras: L('<path d="M5 20V11M12 20V5M19 20v-6M3 20h18"/>'),
  medalla: L('<circle cx="12" cy="15" r="5"/><path d="M8.5 3.5 11 10M15.5 3.5 13 10M7 3.5h3.5M13.5 3.5H17"/>'),
  pesa: L('<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'),
  meta: L('<path d="M5 21V4M5 4h11l-2 3.5L16 11H5"/>'),
  mapa: L('<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>'),
  llave: L('<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/>'),
  aviso: L('<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>'),
  ok: L('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>'),
  medio: L('<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>'),
  mejora: L('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>'),
  reloj: L('<rect x="7" y="6.5" width="10" height="11" rx="3"/><path d="M9 6.5l1-3.5h4l1 3.5M9 17.5l1 3.5h4l1-3.5M12 10v2.2l1.3 1"/>'),
  trofeo: L('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/>'),
  balon: L('<circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 3v4.5M15.6 10.1l4.6-1.5M14.2 14.3l2.8 3.9M9.8 14.3 7 18.2M8.4 10.1 3.8 8.6"/>'),
  rodilla: L('<path d="M9 3v7a3 3 0 0 0 3 3h0a3 3 0 0 1 3 3v5M15 3v4"/><circle cx="12" cy="13" r="1.6"/>'),
  play: '<svg viewBox="0 0 24 24" class="li fill"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  pausa: '<svg viewBox="0 0 24 24" class="li fill"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
  saltar: '<svg viewBox="0 0 24 24" class="li fill"><path d="M5 5.5v13l9-6.5zM16 5.5h3v13h-3z"/></svg>',
};

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = x => { const n = parseFloat(String(x ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const r1 = x => Math.round(x * 10) / 10;
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const NF_ES = new Intl.NumberFormat('es-ES');   // un único formateador (crear uno por número es caro)
const fmt = n => NF_ES.format(Math.round(n));

// ---------- configuración ----------
let cfg = {};
try { cfg = JSON.parse(localStorage.getItem('cfg') || '{}'); } catch { cfg = {}; }
cfg = { owner: 'antonioprieto22', repo: 'agentes-running', token: '', gemini: '', gModels: [], ...cfg };
const saveCfg = () => { try { localStorage.setItem('cfg', JSON.stringify(cfg)); } catch { /* sin almacenamiento */ } };

// ---------- fechas ----------
// Formateadores de hora de Madrid creados una sola vez (ahora() se llama decenas de veces por pantalla y el contador cada segundo).
const DT_MADRID = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const partesMadrid = () => Object.fromEntries(DT_MADRID.formatToParts(new Date()).map(x => [x.type, x.value]));
function ahora() {
  const p = partesMadrid();
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, h: +p.hour };
}
const addDays = (f, n) => { const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = f => new Date(f + 'T00:00:00Z').getUTCDay();
const lunes = f => addDays(f, -((dow(f) + 6) % 7));
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const FECHA_LARGA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fechaLarga = f => FECHA_LARGA.format(new Date(f + 'T12:00:00Z'));
const diasEntre = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
const comidaPorHora = h => (h < 12 ? 'desayuno' : h < 17 ? 'comida' : h < 20 ? 'merienda' : 'cena');

// ---------- CSV ----------
function parseLine(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out.map(s => s.trim());
}
const fmtField = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = parseLine(lines[0] || '');
  const rows = lines.slice(1).filter(l => l.trim()).map(l => {
    const f = parseLine(l), o = { _raw: l };
    header.forEach((h, i) => (o[h] = f[i] ?? ''));
    return o;
  });
  return { header, rows };
}
const toLine = (header, r) => header.map(h => fmtField(r[h])).join(',');
// Sin comas (van en CSV): la coma decimal pasa a punto ("6,0 km" → "6.0 km", no "6 0 km").
// Detalle del plan que escribe la IA: las comas de una lista pasan a « · » (y a «;» dentro de un paréntesis) para no juntar los bloques.
const detallePlan = s => limpio(String(s ?? '').replace(/,\s+(?![^(]*\))/g, ' · ').replace(/,\s+/g, '; '));
const limpio = s => String(s ?? '').replace(/(\d),(?=\d)/g, '$1.').replace(/[,"\n]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- GitHub ----------
const b64dec = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\n/g, '')), c => c.charCodeAt(0)));
function b64enc(s) {
  const bytes = new TextEncoder().encode(s); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function api(path, opts = {}) {
  const res = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}`, {
    ...opts, cache: 'no-store',
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', ...(opts.headers || {}) },
  });
  if (res.status === 401) throw new Error('Clave de GitHub no válida o caducada (Ajustes)');
  if (res.status === 404) throw new Error(`No encuentro ${path}: revisa usuario/repo y permisos de la clave`);
  return res;
}
const etags = new Map();   // ruta → { etag, text, sha } (solo en memoria)
async function getFile(path) {
  const prev = etags.get(path);
  const res = await api(`${path}?ref=main`, prev ? { headers: { 'If-None-Match': prev.etag } } : {});
  if (res.status === 304 && prev) return { text: prev.text, sha: prev.sha };   // sin cambios: no se descarga
  if (!res.ok) throw new Error(`GitHub ${res.status} al leer ${path}`);
  const j = await res.json();
  const out = { text: b64dec(j.content), sha: j.sha };
  const et = res.headers.get('ETag');
  if (et) etags.set(path, { etag: et, ...out }); else etags.delete(path);
  return out;
}
// Escritura con cola sin conexión: si no hay red, el cambio se aplica ya en el móvil y se sube al volver la conexión.
// Al subir, cada cambio se reaplica sobre la versión fresca de GitHub (fn transforma el texto), así no se duplica ni se pisa nada.
const colaRed = [];
const esErrorRed = e => e instanceof TypeError || /failed to fetch|networkerror|load failed|network/i.test(e?.message || '');
async function modify(key, fn, message) {
  if (!navigator.onLine) return encolar(key, fn, message);
  try { return await modifyRed(key, fn, message); }
  catch (e) { if (esErrorRed(e)) return encolar(key, fn, message); throw e; }
}
function encolar(key, fn, message) {
  const prev = D[key] || { text: '', sha: undefined };
  let text = fn(prev.text);
  if (!text.endsWith('\n')) text += '\n';
  D[key] = { ...prev, text };
  colaRed.push({ key, fn, message });
  estadoRed();
}
let vaciando = null;
function vaciarCola() {
  if (vaciando || !colaRed.length || !navigator.onLine) return vaciando || Promise.resolve();
  vaciando = (async () => {
    estadoRed('Sincronizando…');
    const frescas = new Set();
    try {
      while (colaRed.length && navigator.onLine) {
        const op = colaRed[0];
        await modifyRed(op.key, op.fn, op.message, !frescas.has(op.key));   // la 1.ª de cada archivo parte de la versión del servidor
        frescas.add(op.key); colaRed.shift();
      }
      if (!colaRed.length) toast('Cambios sincronizados ✓');
    } catch (e) { if (!esErrorRed(e)) { toast(e.message); colaRed.length = 0; } }
    finally { vaciando = null; estadoRed(); render(); }
  })();
  return vaciando;
}
function estadoRed(texto) {
  let el = $('#red');
  if (!el) { el = document.createElement('div'); el.id = 'red'; el.className = 'red-pill'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  const n = colaRed.length;
  const msg = texto || (!navigator.onLine ? `Sin conexión${n ? ` · ${n} ${n === 1 ? 'cambio pendiente' : 'cambios pendientes'}` : ''}` : n ? `${n} ${n === 1 ? 'cambio' : 'cambios'} por subir` : '');
  el.textContent = msg;
  el.hidden = !msg;
}
window.addEventListener('online', () => { estadoRed(); vaciarCola(); });
window.addEventListener('offline', () => estadoRed());
async function modifyRed(key, fn, message, fresco = false) {
  for (let intento = 0; intento < 3; intento++) {
    const f = intento === 0 && D[key] && !fresco ? D[key] : await getFile(FILES[key]);
    let text = fn(f.text);
    if (!text.endsWith('\n')) text += '\n';
    const res = await api(FILES[key], {
      method: 'PUT',
      body: JSON.stringify({ message: `app: ${message}`, content: b64enc(text), sha: f.sha, branch: 'main' }),
    });
    if (res.ok) { const j = await res.json(); D[key] = { text, sha: j.content.sha }; etags.delete(FILES[key]); return; }
    if (res.status !== 409 && res.status !== 422) throw new Error(`GitHub ${res.status} al guardar`);
    D[key] = null;
  }
  throw new Error('Conflicto al guardar; actualiza e inténtalo de nuevo');
}
const appendLines = (key, lines, msg) => modify(key, t => (t.endsWith('\n') || !t ? t : t + '\n') + lines.join('\n') + '\n', msg);
const upsert = (key, fecha, linea, msg) =>
  modify(key, t => t.split('\n').filter(l => !l.startsWith(fecha + ',')).join('\n').replace(/\n*$/, '\n') + linea + '\n', msg);

// ---------- estado ----------
let D = {};
let seccion = 'nutri';
let ultimaCarga = 0;   // marca de la última carga completa de datos
let abiertas = new Set();      // comidas desplegadas
let macrosAbiertos = false;
let balDia = null;
let balVolteado = false;    // día cerrado: se ve la rueda (true) o el balance (false)

// silencioso: comprobación periódica en segundo plano (sin icono girando y sin repintar si nada ha cambiado).
async function cargar(silencioso) {
  if (!cfg.token) { if (!silencioso) irA('ajustes'); return; }
  if (colaRed.length) await vaciarCola();       // primero se suben los cambios hechos sin conexión
  if (colaRed.length) { estadoRed(); return; }   // sigue sin red: no se pisan los datos locales
  const b = $('#btn-sync'); if (!silencioso) b.classList.add('spin');
  try {
    const pares = await Promise.all(Object.entries(FILES).map(async ([k, p]) =>
      [k, OPCIONALES.has(k) ? await getFile(p).catch(() => ({ text: '', sha: undefined })) : await getFile(p)]));
    const cambio = pares.some(([k, v]) => v.text !== D[k]?.text);
    D = Object.fromEntries(pares);
    ultimaCarga = Date.now();
    if (!silencioso || cambio) render();
  } catch (e) { if (!silencioso) { toast(e.message); if (!Object.keys(D).length) irA('ajustes'); } }
  finally { b.classList.remove('spin'); }
}
function perfil() { return memoizar('perfil', D.perfil?.text || '', leerPerfil); }
function leerPerfil() {
  const o = {};
  for (const m of (D.perfil?.text || '').matchAll(/^\s*-\s*([a-z_]+)\s*:\s*(.*)$/gim)) o[m[1].toLowerCase()] = m[2].replace(/\s+#.*$/, '').trim();
  return o;
}
function planRows() { return memoizar('plan', D.plan?.text || '', leerPlan); }
function leerPlan() {
  return (D.plan?.text || '').split(/\r?\n/).filter(l => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l)).map(l => {
    const [fecha, dia, sesion, detalle] = l.split('|').slice(1).map(s => s.trim());
    return { fecha, dia, sesion, detalle };
  });
}
// Memo: cada archivo se procesa una vez y se reutiliza mientras su texto no cambie.
const memo = new Map();
const memoizar = (clave, texto, fn) => { const m = memo.get(clave); if (m && m.t === texto) return m.v; const v = fn(texto); memo.set(clave, { t: texto, v }); return v; };
const csv = k => memoizar('csv:' + k, D[k]?.text || '', parseCsv);

// ---------- cálculos ----------
// Índice fecha → filas de una tabla, recalculado solo cuando cambia su texto (el historial consulta decenas de días).
const porFecha = k => memoizar('idx:' + k, D[k]?.text || '', () => {
  const m = new Map();
  for (const r of csv(k).rows) { const l = m.get(r.fecha); if (l) l.push(r); else m.set(r.fecha, [r]); }
  return m;
});
const filasDe = (k, f) => porFecha(k).get(f) || [];
function nutriDia(f) {
  const rows = filasDe('comidas', f);
  const t = { kcal: 0, P: 0, HC: 0, G: 0 };
  rows.forEach(r => { t.kcal += num(r.kcal); t.P += num(r.prot_g); t.HC += num(r.hc_g); t.G += num(r.grasa_g); });
  const p = perfil(), act = filasDe('actividad', f).at(-1);
  const tmb = num(p.tmb_kcal) || 1880;
  return {
    rows, t, tmb, act,
    gasto: act ? tmb + num(act.kcal_activas) : null,
    protRef: Math.round(num(p.proteina_g_kg) * num(p.peso_kg)) || 0,
  };
}
function runInfo(hoy) {
  const all = csv('entrenos').rows.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const rango = (a, b) => all.filter(e => e.fecha >= a && e.fecha <= b);
  const suma = (rs, k) => rs.reduce((s, e) => s + num(e[k]), 0);
  const l0 = lunes(hoy), semanas = [];
  for (let k = 4; k >= 0; k--) {
    const a = addDays(l0, -7 * k), rs = rango(a, addDays(a, 6));
    semanas.push({ lunes: a, km: r1(suma(rs, 'distancia_km')), carga: Math.round(suma(rs, 'carga')), n: rs.length, now: k === 0 });
  }
  const ag = suma(rango(addDays(hoy, -6), hoy), 'carga'), cr = suma(rango(addDays(hoy, -27), hoy), 'carga') / 4;
  const fiable = all.length && all[0].fecha <= addDays(hoy, -21);
  return { all, semanas, acwr: cr > 0 ? r1(ag / cr) : null, fiable, hoyE: all.filter(e => e.fecha === hoy) };
}

// ---------- render ----------
function render() {
  const { fecha } = ahora();
  $('#fecha').textContent = fechaLarga(fecha);
  const g = $('#goal'), p = perfil();
  g.hidden = seccion !== 'run' || !p.objetivo_carrera;
  if (!g.hidden) {
    const lugar = (p.objetivo_carrera.match(/ de ([^~(]+?) en/) || [])[1] || p.objetivo_carrera;
    const marca = (p.objetivo_carrera.match(/~\s*([\dh:']+)/) || [])[1];
    const dias = /^\d{4}/.test(p.fecha_objetivo || '') ? diasEntre(fecha, p.fecha_objetivo) : null;
    g.innerHTML = `${ICO.meta}<span>${esc(lugar)}${marca ? ' · ' + esc(marca) : ''}${dias != null ? ' · ' + dias + ' días' : ''}</span>`;
    // Carrera intermedia (perfil: carrera_previa + fecha_previa): se añade al contador hasta que pase.
    const dp = /^\d{4}/.test(p.fecha_previa || '') && p.carrera_previa ? diasEntre(fecha, p.fecha_previa) : null;
    if (dp != null && dp >= 0) g.innerHTML += `<span class="goal-previa">${esc((p.carrera_previa.match(/^(\d+K)/i) || [])[1] || 'Carrera')} ${esc((p.carrera_previa.match(/\(([^)]+)\)/) || [])[1] || '')} · ${dp ? dp + ' días' : 'hoy'}</span>`;
  }
  if (seccion === 'nutri') renderNutri(fecha);
  if (seccion === 'run') renderRun(fecha);
  if (seccion === 'fuerza') renderFuerza(fecha);
  if (seccion === 'ajustes') renderAjustes();
  setTimeout(() => celebrarPendientes(fecha), 350);
}

const ICON_RUN = '<svg viewBox="0 0 24 24"><circle cx="14" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v4M6 12l3-4 4 1 2 4 3 1M11 15l-2-3"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_DOWN = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';

const R = 92, CIRC = 2 * Math.PI * R;

function renderNutri(hoy) {
  const n = nutriDia(hoy);
  const ref = n.gasto ?? n.tmb;
  const bal = n.gasto != null ? Math.round(n.t.kcal - n.gasto) : null;
  const restante = Math.round(ref - n.t.kcal);
  const porComida = COMIDAS.map(c => ({ c, rs: n.rows.filter(r => r.comida === c) })).filter(x => x.rs.length);
  const vals = Object.fromEntries(csv('valoraciones').rows.filter(v => v.fecha === hoy && v.texto).map(v => [v.comida, v]));
  const vistas = valVistas();

  // Día cerrado → el balance es lo principal de la pantalla.
  const def = bal != null && bal < 0;
  const balanceHero = bal == null ? '' : `
    <button class="balance ${def ? 'def' : 'sup'}" id="bal-hero">
      <span class="bal-label">${def ? 'Déficit' : 'Superávit'} del día</span>
      <b class="bal-num"><span id="bal-num">0</span><small>kcal</small></b>
      <div class="bal-bars">
        <div><span>Ingesta</span><i><em style="width:${Math.min(100, (n.t.kcal / Math.max(n.gasto, n.t.kcal, 1)) * 100)}%"></em></i><b>${fmt(n.t.kcal)}</b></div>
        <div><span>Gasto</span><i><em class="g" style="width:${Math.min(100, Math.max(0, n.gasto / Math.max(n.gasto, n.t.kcal, 1)) * 100)}%"></em></i><b>${fmt(n.gasto)}</b></div>
      </div>
      <span class="bal-eq">${def ? '≈ ' + (Math.abs(bal) / 7700).toFixed(2).replace('.', ',') + ' kg de grasa' : 'Mañana compensa con un día más ligero'}</span>
    </button>`;

  const cerrado = bal != null;
  // El giro de la tarjeta es solo del día en curso: un día nuevo empieza mostrando el balance.
  if (balDia !== hoy) { balDia = hoy; balVolteado = false; }
  const ringCard = `
    <div class="card hero2 ${cerrado ? 'fc-face fc-back' : ''}">
      <button class="ring2" id="ring" aria-label="${cerrado ? 'Volver al balance' : 'Ver macros'}">
        <svg viewBox="0 0 220 220">
          <defs>
            <linearGradient id="gArc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#22d3ee"/><stop offset=".55" stop-color="#2f7bff"/><stop offset="1" stop-color="#6d28d9"/>
            </linearGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
          </defs>
          <g transform="rotate(-90 110 110)">
            <circle class="track" cx="110" cy="110" r="${R}"/>
            <circle class="arc" id="arc" cx="110" cy="110" r="${R}" stroke="url(#gArc)" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC}"/>
            <circle class="tip-glow" id="tipg" cx="${110 + R}" cy="110" r="11" filter="url(#glow)"/>
            <circle class="tip" id="tip" cx="${110 + R}" cy="110" r="7"/>
          </g>
        </svg>
        <div class="ring-lbl">
          <b id="ring-num">0</b>
          <small>de ${fmt(ref)} kcal</small>
          <span class="ring-hint">${cerrado ? '↺' : ICON_DOWN}</span>
        </div>
      </button>
      <div class="pill-row">
        ${bal != null
          ? `<button class="pill soft" id="btn-cierre">${ICO.reloj}Editar cierre</button>`
          : `<span class="pill soft">${restante >= 0 ? `Quedan ${fmt(restante)}` : `+${fmt(-restante)} sobre TMB`}</span>
             <button class="pill action" id="btn-cierre">${ICO.reloj}Cerrar día</button>`}
      </div>
      <div class="macros-panel ${macrosAbiertos || cerrado ? 'open' : ''}" id="macros">
        <div class="macro-rings">
          ${miniRing('Proteína', n.t.P, n.protRef || 150, '#22c55e')}
          ${miniRing('Hidratos', n.t.HC, Math.max(n.t.HC, 250), '#3b82f6')}
          ${miniRing('Grasa', n.t.G, Math.max(n.t.G, 80), '#eab308')}
        </div>
        <div class="stat-row">
          <div><span>TMB</span><b>${fmt(n.tmb)}</b></div>
          <div><span>Activas</span><b>${n.act ? fmt(num(n.act.kcal_activas)) : '—'}</b></div>
          <div><span>Gasto</span><b>${n.gasto != null ? fmt(n.gasto) : '—'}</b></div>
        </div>
      </div>
    </div>`;

  // Día cerrado: tarjeta giratoria → delante el balance (lo único visible), detrás la rueda.
  $('#v-nutri').innerHTML = `${cerrado
    ? `<div class="flipcard ${balVolteado ? 'flipped' : ''}" id="bal-flip"><div class="fc-inner">
        <div class="fc-face fc-front">${balanceHero}</div>${ringCard}
      </div></div>`
    : ringCard}
    <div id="pend-fotos"></div>
    ${porComida.length ? porComida.map(({ c, rs }) => {
      const sub = rs.reduce((s, r) => s + num(r.kcal), 0), open = abiertas.has(c), v = vals[c];
      const m = rs.reduce((s, r) => ({ P: s.P + num(r.prot_g), HC: s.HC + num(r.hc_g), G: s.G + num(r.grasa_g) }), { P: 0, HC: 0, G: 0 });
      const k = v ? `${hoy}|${c}|${v.texto.length}|${v.texto.slice(0, 12)}` : '';
      return `<div class="meal-card ${open ? 'open' : ''} ${v && !vistas.includes(k) ? 'nuevo' : ''}">
        <button class="meal-top" data-meal="${c}" aria-expanded="${open}">
          <span class="meal-ico">${EMOJI[c] || EMOJI.comida}</span>
          <span class="grow"><b>${c}</b><small>${rs.length} ${rs.length === 1 ? 'alimento' : 'alimentos'}</small></span>
          <span class="meal-kcal">${fmt(sub)}<small>kcal</small></span>
          <span class="meal-chev">${ICON_DOWN}</span>
        </button>
        <div class="meal-items"><div class="mi-in">
          ${v ? `<p class="meal-val t-${esc(v.tono)}" data-k="${esc(k)}"><span class="mv-ico">${ICO.apex}</span><span class="mv-txt">${esc(v.texto)}</span></p>` : ''}
          <div class="meal-macros"><span><i class="dot p"></i>Prot. <b>${Math.round(m.P)} g</b></span><span><i class="dot h"></i>Hidr. <b>${Math.round(m.HC)} g</b></span><span><i class="dot g"></i>Grasa <b>${Math.round(m.G)} g</b></span></div>
          ${rs.map(r => `<div class="item"><span class="grow name">${esc(r.alimento)}${r.fuente === 'estimado' ? ' <span class="tag">est.</span>' : ''}<small class="muted"> · ${esc(r.cantidad_g)} g</small></span>
          <b>${esc(r.kcal)}</b><button class="del" data-del="${encodeURIComponent(r._raw)}" aria-label="Borrar">${ICON_X}</button></div>`).join('')}
        </div></div>
      </div>`;
    }).join('') : `<button class="empty-cta" id="empty-add"><span><svg viewBox="0 0 24 24" class="ti-svg"><path d="M3.5 8.5h3.2l1.8-2.5h7l1.8 2.5h3.2v10.5h-17z"/><circle cx="12" cy="13.5" r="3.6"/></svg></span><b>Registra tu primera comida</b><small>Haz una foto del plato</small></button>`}
    ${histCta(hoy)}`;

  if (cerrado) {
    contar($('#bal-num'), Math.abs(bal), def ? '−' : '+');
    if (balVolteado) animarAnillo(n.t.kcal, ref);
    const girar = () => {
      balVolteado = !balVolteado;
      $('#bal-flip').classList.toggle('flipped', balVolteado);
      if (balVolteado) animarAnillo(n.t.kcal, ref); else contar($('#bal-num'), Math.abs(bal), def ? '−' : '+');
    };
    $('#bal-hero').addEventListener('click', girar);
    $('#ring').addEventListener('click', girar);
  } else {
    animarAnillo(n.t.kcal, ref);
    $('#ring').addEventListener('click', () => { macrosAbiertos = !macrosAbiertos; $('#macros').classList.toggle('open', macrosAbiertos); });
  }
  $('#btn-cierre')?.addEventListener('click', () => abrirSheet('cierre'));
  $('#empty-add')?.addEventListener('click', () => abrirSheet());
  $('#btn-hist')?.addEventListener('click', abrirHistorial);
  $$('[data-meal]').forEach(b => b.addEventListener('click', () => {
    const c = b.dataset.meal; abiertas.has(c) ? abiertas.delete(c) : abiertas.add(c);
    const abierta = b.parentElement.classList.toggle('open');
    b.setAttribute('aria-expanded', abierta);
    if (abierta) escribirValoraciones(b.parentElement);
  }));
  $$('[data-del]').forEach(b => b.addEventListener('click', () => borrarComida(decodeURIComponent(b.dataset.del))));
  pintarPendientes();
  escribirValoraciones();
  completarValoraciones(hoy);
}

// Valoración de APEX: vive dentro del desglose. La primera vez que se abre la comida, "APEX está escribiendo…"
// y se teclea; las siguientes, aparece con un fundido. Una comida con comentario sin leer lleva un punto en la flechita.
function valVistas() { try { return JSON.parse(localStorage.getItem('valVistas') || '[]'); } catch { return []; } }
function escribirValoraciones(ambito = document) {
  if ($('#splash:not(.fuera)')) return;
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let vistas = valVistas();
  const els = ambito === document ? $$('.meal-card.open .meal-val[data-k]') : $$('.meal-val[data-k]', ambito);
  els.filter(el => !el.dataset.anim).forEach((el, i) => {
    const span = $('.mv-txt', el), txt = span.textContent, k = el.dataset.k, card = el.closest('.meal-card');
    if (reducido || vistas.includes(k)) {                     // ya leída: fundido suave
      el.classList.remove('fade'); void el.offsetWidth; el.classList.add('fade');
      card.classList.remove('nuevo'); return;
    }
    el.dataset.anim = '1';
    span.textContent = ''; el.classList.add('pensando');
    setTimeout(() => {
      if (!el.isConnected) return;
      el.classList.replace('pensando', 'typing');
      let j = 0;
      const paso = () => {
        if (!el.isConnected) return;
        j = Math.min(txt.length, j + 2); span.textContent = txt.slice(0, j);
        if (j < txt.length) return setTimeout(paso, 24);
        el.classList.remove('typing'); delete el.dataset.anim; card.classList.remove('nuevo');
        vistas = [...valVistas().filter(x => x !== k), k].slice(-80);
        try { localStorage.setItem('valVistas', JSON.stringify(vistas)); } catch { /* sin almacenamiento */ }
      };
      paso();
    }, 650 + i * 500);
  });
}

// ---------- Historial de balance ----------
// Semanas: bloques lunes→domingo, deslizables (lo anterior a la izquierda). Debajo, el balance mensual por semanas.
const MES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const kcalTxt = v => `${v < 0 ? '−' : '+'}${fmt(Math.abs(v))}`;
const kgTxt = v => (Math.abs(v) / 7700).toFixed(2).replace('.', ',');
const diaMes = f => `${+f.slice(8)} ${MES_C[+f.slice(5, 7) - 1]}`;
const sigMes = m => { let [y, mo] = m.split('-').map(Number); if (++mo > 12) { mo = 1; y++; } return `${y}-${String(mo).padStart(2, '0')}`; };
function balanceDia(f) {
  const n = nutriDia(f);
  return { bal: n.gasto != null ? Math.round(n.t.kcal - n.gasto) : null, kcal: Math.round(n.t.kcal), comidas: n.rows.length };
}
function primerDia() {
  const fs = [...csv('comidas').rows, ...csv('actividad').rows].map(r => r.fecha).filter(f => /^\d{4}-/.test(f)).sort();
  return fs[0] || ahora().fecha;
}
function balanceRango(a, b, hoy) {
  let tot = 0, n = 0;
  for (let f = a; f <= b && f <= hoy; f = addDays(f, 1)) { const d = balanceDia(f); if (d.bal != null) { tot += d.bal; n++; } }
  return { tot, n };
}
// Semanas del mes en curso (si es su primera semana, también las 2 anteriores), desde que hay datos.
function semanasHist(hoy) {
  const lHoy = lunes(hoy), ini = lunes(primerDia());
  let l = lunes(hoy.slice(0, 8) + '01');
  if (l === lHoy) l = addDays(l, -14);
  const out = [];
  for (; l <= lHoy; l = addDays(l, 7)) if (l >= ini) out.push(l);
  return out.length ? out : [lHoy];
}
// Casillas tipo emoji: ✅ verde con check (déficit) / roja con flecha (superávit).
const HB_OK = '<svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg>';
const HB_KO = '<svg viewBox="0 0 24 24"><path d="M12 18V6M6.5 11.5 12 6l5.5 5.5"/></svg>';
function bloqueSemana(l, hoy) {
  const dias = Array.from({ length: 7 }, (_, i) => addDays(l, i)).map(f => ({ f, ...(f > hoy ? { bal: null, fut: true } : balanceDia(f)) }));
  const cerr = dias.filter(d => d.bal != null), tot = cerr.reduce((s, d) => s + d.bal, 0);
  const enDef = cerr.filter(d => d.bal < 0).length, max = Math.max(500, ...cerr.map(d => Math.abs(d.bal)));
  const cajas = dias.map((d, i) => {
    const et = `<span class="hb-d">${DIAS[dow(d.f)]} <em>${+d.f.slice(8)}</em></span>`;
    if (d.fut) return `<div class="hb-dia fut"><span class="hb-ic vacio"></span>${et}<b class="hb-txt">—</b></div>`;
    // Día pasado con comidas pero sin datos del reloj → se puede cerrar desde aquí.
    if (d.bal == null && d.f < hoy && d.comidas) return `<button class="hb-dia vacio cerrable" data-cerrar="${d.f}"><span class="hb-ic vacio"></span>${et}<b class="hb-txt">Sin cerrar</b><span class="hb-cta">Cerrar ›</span></button>`;
    // Día pasado sin nada registrado → tarjeta para meter el total del día (consumidas, gastadas y pasos).
    if (d.bal == null && d.f < hoy) return `<button class="hb-dia vacio cerrable" data-manual="${d.f}"><span class="hb-ic vacio"></span>${et}<b class="hb-txt">Sin datos</b><span class="hb-cta">Completar ›</span></button>`;
    if (d.bal == null) return `<div class="hb-dia hoy"><span class="hb-ic vacio"></span>${et}<b class="hb-txt">En curso · ${fmt(d.kcal)} kcal</b></div>`;
    const def = d.bal < 0, gasto = d.kcal - d.bal, tope = Math.max(d.kcal, gasto, 1);
    // Al tocarla, la tarjeta muestra dos barras (ingesta y gasto) a escala para ver el balance de un vistazo.
    return `<div class="hb-dia ${def ? 'def' : 'sup'}" data-ver data-f="${d.f}" role="button" style="--w:${Math.round(Math.abs(d.bal) / max * 100)}%;--d:${i * 60}ms">
      <i class="hb-fill"></i><span class="hb-ic">${def ? HB_OK : HB_KO}</span>${et}<b>${kcalTxt(d.bal)}<small> kcal</small></b>
      <span class="hb-cmp" aria-hidden="true">
        <span class="hb-cb in" style="--p:${Math.round(d.kcal / tope * 100)}%"><span>Ingesta</span><b>${fmt(d.kcal)}</b></span>
        <span class="hb-cb ga" style="--p:${Math.max(0, Math.round(gasto / tope * 100))}%"><span>Gasto</span><b>${fmt(gasto)}</b></span>
      </span></div>`;
  }).join('');
  const puntos = dias.map(d => `<i class="${d.bal == null ? '' : d.bal < 0 ? 'def' : 'sup'}"></i>`).join('');
  return `<section class="hb-sem">
    <header><span><b>${diaMes(l)} – ${diaMes(addDays(l, 6))}</b><small>${cerr.length ? `${enDef} de ${cerr.length} ${cerr.length === 1 ? 'día' : 'días'} en déficit` : 'Aún sin días cerrados'}</small></span>
      <span class="hb-puntos">${puntos}</span></header>
    <div class="hb-dias">${cajas}</div>
    <footer class="hb-tot ${cerr.length ? (tot < 0 ? 'def' : 'sup') : ''}">
      <span class="hb-ic">${cerr.length ? (tot < 0 ? HB_OK : HB_KO) : ''}</span>
      <span class="grow">Balance semanal<small>${cerr.length ? (tot < 0 ? `≈ ${kgTxt(tot)} kg de grasa` : 'Superávit esta semana') : '—'}</small></span>
      <b>${cerr.length ? `${kcalTxt(tot)}<small> kcal</small>` : '—'}</b></footer>
  </section>`;
}
function bloqueMes(ym, hoy) {
  const ini = ym + '-01', fin = addDays(sigMes(ym) + '-01', -1), sems = [];
  for (let l = lunes(ini), k = 1; l <= fin; l = addDays(l, 7), k++) {
    const a = l < ini ? ini : l, b = addDays(l, 6) > fin ? fin : addDays(l, 6);
    sems.push({ k, a, b, ...balanceRango(a, b, hoy) });
  }
  const total = sems.reduce((s, x) => s + x.tot, 0), dias = sems.reduce((s, x) => s + x.n, 0);
  const max = Math.max(1, ...sems.map(s => Math.abs(s.tot)));
  const col = s => {
    const h = s.n ? Math.max(3, Math.round(Math.abs(s.tot) / max * 82)) : 0, sup = s.tot > 0;
    const bar = s.n ? `<i class="hm-bar ${sup ? 'sup' : 'def'}" style="height:${h}%"></i>` : '';
    const val = `<em class="hm-val">${s.n ? kcalTxt(s.tot) : ''}</em>`;
    return `<button class="hm-col" data-hm="${esc(`${diaMes(s.a)} – ${diaMes(s.b)} · ${s.n ? `${kcalTxt(s.tot)} kcal · ${s.n} ${s.n === 1 ? 'día cerrado' : 'días cerrados'}` : 'sin días cerrados'}`)}">
      <span class="hm-up">${sup ? val + bar : ''}</span><span class="hm-dn">${sup ? '' : bar + (s.n ? val : '')}</span>
      <span class="hm-x">S${s.k}<small>${+s.a.slice(8)}–${+s.b.slice(8)}</small></span></button>`;
  };
  return `<section class="hm-mes">
    <header><h2>${MES_L[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</h2>
      <div class="hm-total">${dias ? `<b>${kcalTxt(total)}<small> kcal</small></b><span class="hm-pill ${total < 0 ? 'def' : 'sup'}">${total < 0 ? `Déficit · ≈ ${kgTxt(total)} kg` : 'Superávit'}</span>` : '<b>—</b>'}</div>
      <small class="muted">${dias} ${dias === 1 ? 'día cerrado' : 'días cerrados'} · por semanas del mes</small></header>
    <div class="hm-chart">${sems.map(col).join('')}</div>
    <div class="hm-leg"><span><i class="def"></i>Déficit</span><span><i class="sup"></i>Superávit</span></div>
    <p class="hm-det">Toca una barra para ver el detalle</p>
  </section>`;
}
function histCta(hoy) {
  const { tot, n } = balanceRango(lunes(hoy), hoy, hoy);
  return `<button class="hist-cta" id="btn-hist"><span class="meal-ico">${ICO.barras}</span>
    <span class="grow"><b>Historial de balance</b><small>${n ? `Esta semana: ${kcalTxt(tot)} kcal · ${n} ${n === 1 ? 'día cerrado' : 'días cerrados'}` : 'Déficit y superávit por día, semana y mes'}</small></span>
    <span class="meal-chev rot">${ICON_DOWN}</span></button>`;
}
function paginar(track, dots) {
  const n = track.children.length;
  dots.innerHTML = n > 1 ? '<i></i>'.repeat(n) : '';
  const upd = () => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); };
  track.addEventListener('scroll', upd, { passive: true }); upd();
}
// foco: fecha cuya semana se muestra al abrir (por defecto, la actual). recargar: re-pinta sin añadir otra entrada de «atrás».
function abrirHistorial(foco, recargar) {
  const hoy = ahora().fecha, meses = [];
  const sems = semanasHist(hoy), iFoco = foco ? sems.findIndex(l => foco >= l && foco <= addDays(l, 6)) : -1;
  for (let m = primerDia().slice(0, 7); m <= hoy.slice(0, 7); m = sigMes(m)) meses.push(m);
  let el = $('#hist');
  if (!el) { el = document.createElement('div'); el.id = 'hist'; el.className = 'hist'; document.body.appendChild(el); }
  el.innerHTML = `
    <div class="hist-bar"><button class="icon-btn" id="hist-x" aria-label="Cerrar">${ICON_X}</button><b id="hist-tit">Historial de balance</b></div>
    <div class="hist-pages" id="hist-pages">
      <section class="hist-page"><div class="hist-track" id="hb-track">${sems.map(l => bloqueSemana(l, hoy)).join('')}</div>
        <div class="hist-dots" id="hb-dots"></div>
        <p class="hist-hint">${ICON_DOWN}Desliza hacia abajo · balance mensual</p></section>
      <section class="hist-page"><div class="hist-track" id="hm-track">${meses.map(m => bloqueMes(m, hoy)).join('')}</div>
        <div class="hist-dots" id="hm-dots"></div></section>
    </div>`;
  el.hidden = false; document.body.classList.add('hist-on');
  if (!recargar) navPush();
  // Se abre en la semana y el mes actuales (o en la semana del día recién cerrado); lo anterior queda a la izquierda.
  requestAnimationFrame(() => {
    for (const [t, d] of [['#hb-track', '#hb-dots'], ['#hm-track', '#hm-dots']]) {
      const tr = $(t);
      tr.scrollLeft = t === '#hb-track' && iFoco >= 0 ? iFoco * tr.clientWidth : tr.scrollWidth;
      paginar(tr, $(d));
    }
  });
  // Toques en los días: cerrar uno pendiente o ver sus barras de ingesta/gasto.
  el.onclick = e => {
    const c = e.target.closest('[data-cerrar]');
    if (c) return cerrarDiaPasado(c.dataset.cerrar);
    const m = e.target.closest('[data-manual]');
    if (m) return cerrarDiaPasado(m.dataset.manual, vistaDiaManual);
    const v = e.target.closest('.hb-dia[data-ver]');
    if (v) v.classList.toggle('ver');
  };
  const pages = $('#hist-pages');
  pages.addEventListener('scroll', () => {
    $('#hist-tit').textContent = pages.scrollTop > pages.clientHeight / 2 ? 'Balance mensual' : 'Historial de balance';
  }, { passive: true });
  $$('[data-hm]', el).forEach(b => b.addEventListener('click', () => {
    const mes = b.closest('.hm-mes');
    $$('.hm-col', mes).forEach(x => x.classList.toggle('sel', x === b));
    $('.hm-det', mes).textContent = b.dataset.hm;
  }));
  $('#hist-x').addEventListener('click', cerrarHistorial);
}
function cerrarHistorial() { const el = $('#hist'); if (el) el.hidden = true; document.body.classList.remove('hist-on'); }
// Cierre de un día anterior desde el historial: la hoja se abre por encima y, al guardar, el historial se actualiza en esa semana.
function cerrarDiaPasado(f, vista = vistaCierre) {
  $('#sheet').hidden = false; $('#sheet').classList.add('sobre');
  navPush();
  vista(f, () => abrirHistorial(f, true));
}

// ---------- «Atrás» del sistema (gesto lateral de Android / botón atrás) ----------
// Cada sección, subpestaña o capa abierta deja una entrada en el historial: «atrás» la deshace en vez de salir de la app.
// Si una entrada ya no cambia nada (p. ej. la hoja se cerró con la X), se salta sola hasta la anterior que sí lo haga.
let navPop = false;
function capaAbierta() {
  if (!$('#sheet').hidden && $('#sheet').classList.contains('sobre')) return 'sheet';   // cierre de un día pasado, encima del historial
  if ($('#hist') && !$('#hist').hidden) return 'hist';
  if (!$('#inmersion').hidden) return 'inm';
  if (!$('#sheet').hidden) return 'sheet';
  return '';
}
const navEstado = () => ({ apex: 1, sec: seccion, rt: runTab, ov: capaAbierta() });
function navPush() {
  if (navPop) return;
  const st = navEstado(), cur = history.state;
  if (!cur?.apex) return history.replaceState(st, '');     // primera pantalla al abrir la app
  if (cur.sec === st.sec && cur.rt === st.rt && cur.ov === st.ov) return;
  history.pushState(st, '');
}
window.addEventListener('popstate', e => {
  const st = e.state?.apex ? e.state : { sec: 'nutri', rt: 'resumen', ov: '' };
  let cambio = false;
  navPop = true;
  try {
    if (st.ov !== 'hist' && $('#hist') && !$('#hist').hidden) { cerrarHistorial(); cambio = true; }
    if (st.ov !== 'inm' && !$('#inmersion').hidden && $('#inmersion').classList.contains('open')) {
      const x = $('#im-close');
      if (x) x.click(); else { $('#inmersion').hidden = true; document.body.classList.remove('inmerso'); }
      cambio = true;
    }
    if (st.ov !== 'sheet' && !$('#sheet').hidden) { cerrarSheet(); cambio = true; }
    if (st.sec !== seccion) {
      if (st.sec === 'run' && st.rt) runTab = st.rt;
      irA(st.sec, ORDEN.indexOf(st.sec) < ORDEN.indexOf(seccion) ? 'right' : 'left');
      cambio = true;
    } else if (st.sec === 'run' && st.rt && st.rt !== runTab) { irRunTab(st.rt); cambio = true; }
  } finally { navPop = false; }
  // Entrada "vacía" (nada que deshacer): se salta a la anterior. Desde la primera, «atrás» sale de la app.
  if (!cambio) history.back();
});

// ---------- Fotos pendientes (IndexedDB, solo en este dispositivo) ----------
// La foto se guarda antes de analizarla y se borra al terminar bien: si Gemini falla o se cierra la app, sigue aquí.
function fotosDB(modo, fn) {
  return new Promise((ok, ko) => {
    const rq = indexedDB.open('apex', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('fotos', { keyPath: 'id' });
    rq.onerror = () => ko(rq.error);
    rq.onsuccess = () => {
      const tx = rq.result.transaction('fotos', modo), q = fn(tx.objectStore('fotos'));
      tx.oncomplete = () => ok(q.result); tx.onerror = () => ko(tx.error);
    };
  });
}
const fotosPend = () => fotosDB('readonly', s => s.getAll()).catch(() => []);
const guardarFoto = f => fotosDB('readwrite', s => s.put(f)).catch(() => toast('No he podido guardar la foto en el móvil'));
const borrarFoto = id => fotosDB('readwrite', s => s.delete(id)).catch(() => {});

async function pintarPendientes() {
  const box = $('#pend-fotos'); if (!box) return;
  const fs = (await fotosPend()).sort((a, b) => a.id - b.id), hoy = ahora().fecha;
  box.innerHTML = fs.length ? `<div class="card pend"><h3>Fotos sin analizar<span class="tag">${fs.length}</span></h3>
    ${fs.map(f => `<div class="pend-row"><img src="${f.dataUrl}" alt="">
      <span class="grow"><b>${esc(f.comida)}</b><small>${f.fecha === hoy ? 'hoy' : f.fecha === addDays(hoy, -1) ? 'ayer' : esc(f.fecha)} · ${esc(f.hora)}${f.nota ? ` · “${esc(f.nota)}”` : ''}</small></span>
      <button class="pill action" data-pf="${f.id}">Analizar</button>
      <button class="del" data-pfx="${f.id}" aria-label="Descartar">${ICON_X}</button></div>`).join('')}
    <p class="muted">Se guardan en este dispositivo hasta que se analizan.</p></div>` : '';
  $$('[data-pf]', box).forEach(b => b.addEventListener('click', () => {
    const f = fs.find(x => String(x.id) === b.dataset.pf); if (!f) return;
    $('#sheet').hidden = false; analizarFoto(f);
  }));
  $$('[data-pfx]', box).forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Descartar esta foto?')) return;
    await borrarFoto(+b.dataset.pfx); pintarPendientes();
  }));
}

function miniRing(nombre, v, ref, color) {
  const r = 26, c = 2 * Math.PI * r, pct = Math.min(1, v / ref);
  return `<div class="mini"><svg viewBox="0 0 64 64"><g transform="rotate(-90 32 32)">
    <circle cx="32" cy="32" r="${r}" stroke="${color}" stroke-opacity=".18" stroke-width="7" fill="none"/>
    <circle cx="32" cy="32" r="${r}" stroke="${color}" stroke-width="7" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" class="mini-arc"/></g></svg>
    <b>${Math.round(v)}<small>g</small></b><span>${nombre}</span></div>`;
}

// Contador animado genérico (número grande del balance / logro).
function contar(el, valor, prefijo = '', dec = 0) {
  if (!el) return;
  const t0 = performance.now(), dur = 1200;
  const paso = now => {
    const t = Math.min(1, (now - t0) / dur), v = valor * (1 - Math.pow(1 - t, 3));
    el.textContent = prefijo + (dec ? v.toFixed(dec).replace('.', ',') : fmt(v));
    if (t < 1 && el.isConnected !== false) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

// Llenado elástico + contador.
let animId = 0;
function animarAnillo(total, ref) {
  const id = ++animId, pct = Math.min(1, total / ref), t0 = performance.now(), dur = 1400;
  const back = t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const cubic = t => 1 - Math.pow(1 - t, 3);
  const arc = $('#arc'), tip = $('#tip'), tipg = $('#tipg'), numEl = $('#ring-num');
  const frame = now => {
    if (id !== animId || !arc) return;
    const t = Math.min(1, (now - t0) / dur);
    const f = Math.max(0, pct * back(t));
    arc.setAttribute('stroke-dashoffset', CIRC * (1 - Math.min(f, 1.02)));
    const a = 2 * Math.PI * Math.min(f, 1);
    [tip, tipg].forEach(el => { el.setAttribute('cx', 110 + R * Math.cos(a)); el.setAttribute('cy', 110 + R * Math.sin(a)); });
    numEl.textContent = fmt(total * cubic(t));
    if (t < 1) requestAnimationFrame(frame);
  };
  if (total <= 0) { [tip, tipg].forEach(el => (el.style.opacity = 0)); numEl.textContent = '0'; return; }
  requestAnimationFrame(frame);
}

// ---------- Running ----------
let runTab = 'resumen';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const esSesion = x => !/^(descanso|fuerza)/.test(norm(x.sesion));

// km estimados de una sesión del plan (≈7,3 min/km en Z2).
const kmPlan = x => RG.kmPlan(x);   // misma estimación que APEX (app/reglas.js)

// Análisis guardados en running/analisis.md
const refDe = e => e.strava_id || `${e.fecha}|${e.distancia_km}`;
// Referencia de un análisis: una sesión o una revisión semanal ("semana-AAAA-MM-DD").
const refAn = e => typeof e === 'string' ? e : refDe(e);
function analisisDe(e) {
  const txt = D.analisis?.text || '';
  const i = txt.indexOf(`<!-- ref:${refAn(e)} -->`);
  if (i < 0) return null;
  const fin = txt.indexOf('\n## ', i);
  return txt.slice(txt.lastIndexOf('## ', i), fin < 0 ? undefined : fin).trim();
}

const ICON_STRAVA = '<svg viewBox="0 0 24 24" class="strava-svg"><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/></svg>';
const ICON_GAUGE = '<svg viewBox="0 0 24 24"><path d="M12 14l4-4M3.3 17a9 9 0 1 1 17.4 0"/></svg>';
const ICON_LIST = '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
const RUN_TABS = [['resumen', 'Resumen', ICON_GAUGE], ['sesiones', 'Sesiones', ICON_LIST], ['strava', 'Strava', ICON_STRAVA]];
let ruedaIdx = 0, ruedaN = 0;

function renderRun(hoy, dir) {
  const ent7 = csv('entrenos').rows.filter(e => e.fecha >= addDays(hoy, -7));
  const porDia = ent7.reduce((m, e) => m.set(e.fecha, (m.get(e.fecha) || 0) + 1), new Map());
  for (const e of ent7) if (e.strava_id && porDia.get(e.fecha) === 1) {   // solo sesiones ya únicas
    registrarSeries(e);
    if (seriesCaducadas(e)) reanalizarSeries(e);
  }
  const r = runInfo(hoy), plan = planRows();
  const hechos = new Set(r.all.map(e => e.fecha));
  // La semana va arriba del todo (misma altura que en Fuerza), encima de los tres botones.
  $('#v-run').innerHTML = `${semanaHTML(hoy)}
    <div class="subtabs">${RUN_TABS.map(([k, l, ic]) => `<button data-rt="${k}" class="${runTab === k ? 'on' : ''} ${k}">${ic}<span>${l}</span></button>`).join('')}</div>
    <div id="run-body" class="${dir ? 'slide-' + dir : ''}"></div>`;
  $$('[data-rt]').forEach(b => b.addEventListener('click', () => irRunTab(b.dataset.rt)));
  bindSemana(hoy);
  const body = $('#run-body');

  if (runTab === 'sesiones') {
    body.innerHTML = `<div class="card">${r.all.slice().reverse().map((e, i) => {
      const d = new Date(e.fecha + 'T12:00:00Z'), a = analisisDe(e);
      return `<button class="session as-btn" data-ses="${r.all.length - 1 - i}">
        <div class="date"><small>${DIAS[d.getUTCDay()]}</small><b>${d.getUTCDate()}</b></div>
        ${(() => { const rs = resumenSeries(e); return rs
          ? `<div><b class="cap">${esc(e.tipo)} · ${rs.ritmo}/km de serie</b>
              <div class="muted">${rs.n} series · ${kmTxt(e.distancia_km)} km en total · ${esc(e.ritmo_min_km)}/km medio</div></div>`
          : `<div><b class="cap">${esc(e.tipo)} · ${esc(e.distancia_km)} km</b>
              <div class="muted">${esc(e.ritmo_min_km)}/km · ${esc(e.duracion_min)} min${e.fc_media ? ' · ' + esc(e.fc_media) + ' ppm' : ''}</div></div>`; })()}
        <span class="tag">${a ? valIcon(a) : e.rpe ? 'RPE ' + esc(e.rpe) : '—'}</span></button>`;
    }).join('') || '<div class="empty">Sin sesiones.</div>'}</div>`;
    $$('[data-ses]').forEach(b => b.addEventListener('click', ev => inmersion(r.all[+b.dataset.ses], ev)));
    return;
  }
  if (runTab === 'strava') { renderStrava(body, r); return; }

  // Resumen
  const pend = plan.filter(x => esSesion(x) && (x.fecha > hoy || (x.fecha === hoy && !hechos.has(hoy)))).slice(0, 12);
  const lun = lunes(hoy), dom = addDays(lun, 6);
  const semPlan = r1(plan.filter(x => x.fecha >= lun && x.fecha <= dom && esSesion(x)).reduce((s, x) => s + kmPlan(x), 0));
  const semAct = r.semanas.at(-1), maxKm = Math.max(5, semPlan, ...r.semanas.map(s => s.km));
  const pct = semPlan ? Math.min(1, semAct.km / semPlan) : 0;
  // La última sesión hecha es la tarjeta principal hasta 12 h antes de la siguiente. Resumen y análisis, solo al tocarla.
  const ultima = r.all.filter(e => e.fecha <= hoy).at(-1), reciente = ultima && ultima.fecha >= addDays(hoy, -3);
  const aUlt = ultima && analisisDe(ultima), fallo = ultima && fallidos.get(refDe(ultima));
  const principal = ultima && vigente(ultima.fecha, plan.filter(esSesion)) ? ultima : null;
  const tarjeta = (x, i) => tarjetaHTML(x, i, hoy);

  // Próximas sesiones: una tarjeta que abre el carrusel a pantalla completa.
  const sig = pend[0];
  body.innerHTML = `${principal ? logroHTML(principal, aUlt, fallo, hoy, reciente) : ''}${recuperacionHTML()}${cierreMesHTML(hoy)}${revisionHTML(hoy)}${ajusteHTML(hoy)}${testCargaHTML(hoy)}
    ${sig ? `<button class="btn-negro prox-card" id="btn-prox">
        <span class="bn-sym">${SIMBOLO[tipoSesion(`${sig.sesion} ${sig.detalle}`)]}</span>
        <span class="grow"><b class="sec-txt">Próximas sesiones</b></span>
        <span class="bn-arrow">›</span></button>`
    : '<div class="empty card">Sin sesiones pendientes. Pide un plan nuevo al agente.</div>'}
    <div class="card vol">
      <div class="vol-head"><span>Esta semana</span><span class="pill soft">ACWR ${r.acwr ?? '—'}${r.fiable ? '' : '*'}</span></div>
      <div class="vol-num"><b>${semAct.km}</b><span>/ ${semPlan || '—'} km</span></div>
      <div class="vol-track"><i style="width:${pct * 100}%"></i><span class="runner" style="left:${pct * 100}%">${ICON_RUN}</span></div>
      <div class="weeks2">${r.semanas.map(s => `<div class="wk2 ${s.now ? 'now' : ''}">
        <div class="col2"><i style="height:${(s.km / maxKm) * 100}%"></i>${s.now && semPlan ? `<em style="bottom:${(semPlan / maxKm) * 100}%"></em>` : ''}</div>
        <b>${s.km}</b><span>${s.now ? 'hoy' : new Date(s.lunes + 'T12:00:00Z').getUTCDate() + ' ' + MESES[new Date(s.lunes + 'T12:00:00Z').getUTCMonth()]}</span></div>`).join('')}</div>
    </div>`;

  $('#btn-prox')?.addEventListener('click', ev => abrirProximas(pend.map(tarjeta).join(''), pend.length, ev));
  bindAjuste(hoy);
  $('#chip-rev')?.addEventListener('click', ev => { const b = revisionPendiente(hoy); if (b) verRevision(ev, b); });
  arrancarRecuperacion();
  $('#chip-mes')?.addEventListener('click', ev => { const m = mesPendiente(hoy); if (m) verCierreMes(ev, m); });
  const pedirAnalisis = reciente && !aUlt && cfg.gemini;
  if (principal) {
    $('#logro').addEventListener('click', ev => {
      if (!pedirAnalisis || !fallo) return inmersion(ultima, ev);
      fallidos.delete(refDe(ultima)); renderRun(hoy); analizarAuto(ultima);
    });
    if ($('#logro-km')) contar($('#logro-km'), num(ultima.distancia_km), '', 2);
  }
  if (pedirAnalisis && !fallo) analizarAuto(ultima);
}
// ¿Sigue mandando en pantalla lo hecho el día f? Hasta 12 h antes de la siguiente sesión (hora habitual: perfil, «hora_entreno»).
function vigente(f, siguientes) {
  const { fecha, hora } = ahora(), h = (perfil().hora_entreno || '').match(/^\d{2}:\d{2}/);
  return RG.logroVigente({ fecha: f, siguientes: siguientes.map(x => x.fecha), hora: h ? h[0] : undefined, ahora: `${fecha} ${hora}` });
}
const tagLogro = (f, hoy) => f === hoy ? 'Logro del día' : f === addDays(hoy, -1) ? 'Logro de ayer' : `Último logro · ${DIAS[dow(f)]} ${diaMes(f)}`;

// ---------- Crear ruta: recorrido circular desde donde estés con los km del día, para correrlo con Google Maps ----------
// Las rutas a pie salen del servidor público de OpenStreetMap (OSRM, perfil a pie, sin clave). Cada alternativa es un lazo:
// puntos sobre un círculo que pasa por la salida, en una dirección distinta; el radio se corrige hasta clavar los km.
// Google Maps recibe 8 puntos de paso tomados del propio recorrido y guía por voz (y en el reloj Wear OS) con la pantalla apagada.
const RUTA_SRV = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/';
let leafletP = null;
const cargarLeaflet = () => leafletP ??= new Promise((ok, ko) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css';
  const cssOk = new Promise(r => { css.onload = r; css.onerror = r; }); document.head.appendChild(css);
  const s = document.createElement('script'); s.src = LEAFLET + 'leaflet.js';
  s.onload = () => cssOk.then(() => ok(window.L)); s.onerror = () => { leafletP = null; ko(new Error('No he podido cargar el mapa: revisa la conexión')); };
  document.head.appendChild(s);
});
const desplaza = ([la, ln], km, grados) => {
  const a = (grados * Math.PI) / 180;
  return [la + (km / 111.32) * Math.cos(a), ln + (km / (111.32 * Math.cos((la * Math.PI) / 180))) * Math.sin(a)];
};
const distKm = ([a, b], [c, d]) => {
  const R = 6371, r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
// Quita los tramos de ida y vuelta (calles sin salida en las que un punto del lazo obliga a entrar y salir por el mismo sitio):
// al volver sobre el punto anterior se deshace el último paso; así «A B C D C B A E» queda en «A E».
function sinEspolones(cs) {
  const out = [];
  for (const p of cs) {
    if (out.length >= 2 && distKm(p, out[out.length - 2]) < 0.012) { out.pop(); continue; }
    if (out.length && distKm(p, out[out.length - 1]) < 0.002) continue;
    out.push(p);
  }
  return out;
}
// El servidor público limita la frecuencia: peticiones en serie y, si responde 429, reintento con espera creciente.
async function rutaOSRM(pts, senal, intento = 0) {
  const url = RUTA_SRV + pts.map(([la, ln]) => `${ln.toFixed(6)},${la.toFixed(6)}`).join(';') + '?overview=full&geometries=geojson&continue_straight=true&steps=true';
  const r = await fetch(url, { signal: senal }).catch(() => { throw senal?.aborted ? errCancelado() : new Error('Sin conexión con el servidor de rutas'); });
  if (r.status === 429 && intento < 4) { await conCancel(dormir(1200 * (intento + 1)), senal); return rutaOSRM(pts, senal, intento + 1); }
  if (!r.ok) throw new Error(r.status === 429 ? 'El servidor de rutas está saturado: prueba en un minuto' : 'El servidor de rutas no responde');
  const j = await r.json();
  if (j.code !== 'Ok' || !j.routes?.length) throw new Error('No encuentro calles para correr por aquí');
  const coords = sinEspolones(j.routes[0].geometry.coordinates.map(([ln, la]) => [la, ln]));
  const porCalle = {};
  for (const leg of j.routes[0].legs || []) for (const st of leg.steps || []) if (st.name) porCalle[st.name] = (porCalle[st.name] || 0) + st.distance;
  const calles = Object.entries(porCalle).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);
  return { km: coords.reduce((t, c, i) => (i ? t + distKm(coords[i - 1], c) : 0), 0), coords, calles };
}
// Un lazo de «objetivo» km hacia «rumbo». La ruta que se enseña es la que pasa por los 8 puntos de paso que recibe Google Maps
// (así el mapa y los km coinciden con lo que guiará Google); el radio se corrige hasta quedar a ±3 % y se queda la más cercana.
async function lazo(origen, objetivo, rumbo, n, senal) {
  let radio = objetivo / (2 * Math.PI * 1.3), mejor = null, corto = null, largo = null;   // corto/largo: [radio, km] a cada lado
  for (let i = 0; i < 6; i++) {
    const centro = desplaza(origen, radio, rumbo);
    const pts = Array.from({ length: n }, (_, k) => desplaza(centro, radio, rumbo + 180 + ((k + 1) * 360) / (n + 1)));
    const base = await rutaOSRM([origen, ...pts, origen], senal);
    const wp = puntosDePaso(base.coords), r = await rutaOSRM([origen, ...wp, origen], senal);
    r.wp = wp;
    if (!mejor || Math.abs(r.km - objetivo) < Math.abs(mejor.km - objetivo)) mejor = r;
    if (Math.abs(r.km - objetivo) / objetivo < 0.03) break;
    if (r.km < objetivo) corto = [radio, r.km]; else largo = [radio, r.km];
    // Con un intento por cada lado se interpola entre ambos; si no, se escala en proporción.
    radio = corto && largo ? corto[0] + ((objetivo - corto[1]) * (largo[0] - corto[0])) / (largo[1] - corto[1])
      : radio * Math.min(2, Math.max(0.5, objetivo / r.km));
  }
  return mejor;
}
// 8 puntos de paso repartidos por distancia a lo largo del recorrido (Google Maps los une por el mismo camino).
function puntosDePaso(coords, n = 8) {
  const acum = [0];
  for (let i = 1; i < coords.length; i++) acum.push(acum[i - 1] + distKm(coords[i - 1], coords[i]));
  const total = acum.at(-1), out = [];
  for (let k = 1; k <= n; k++) {
    const obj = (total * k) / (n + 1), i = acum.findIndex(d => d >= obj);
    out.push(coords[Math.max(0, i)]);
  }
  return out;
}
const enlaceMaps = (origen, ruta) => {
  const p = ([la, ln]) => `${la.toFixed(6)},${ln.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${p(origen)}&destination=${p(origen)}&waypoints=${ruta.wp.map(p).join('%7C')}&travelmode=walking`;
};
// Ritmo suave reciente, para pasar minutos a km.
function ritmoSuave() {
  const rs = csv('entrenos').rows.filter(e => /rodaje|tirada/.test(e.tipo) && num(e.distancia_km) && num(e.duracion_min)).slice(-6);
  const v = rs.map(e => num(e.duracion_min) / num(e.distancia_km)).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 7;
}
const posicion = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error('Este móvil no da la ubicación'));
  navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]),
    () => ko(new Error('Activa la ubicación para diseñar la ruta desde donde estás')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});
let rutaSt = null;   // { origen, rutas, sel, mapa, capas, giro }
// Se abre desde el dorso de una sesión de running, con sus km (se pueden cambiar).
function abrirRuta(p) {
  $('#sheet').hidden = false; navPush();
  const d = p && { km: kmPlan(p), sesion: nombreSesion(p.sesion), dia: p.fecha === ahora().fecha ? 'Hoy' : `El ${DIAS_LARGOS[dow(p.fecha)]} ${diaMes(p.fecha)}` }, ult = num(localStorage.getItem('rutaKm')) || 6;
  rutaSt = { origen: null, rutas: [], sel: 0, mapa: null, capas: [], giro: Math.floor(Math.random() * 360), modo: 'km' };
  $('#sheet-title').textContent = 'Crear ruta';
  $('#sheet-body').innerHTML = `<div class="stack ruta">
    ${d ? `<p class="muted">${d.dia} toca <b>${esc(d.sesion)}</b>: ${kmTxt(d.km)} km. Puedes cambiar la distancia.</p>` : ''}
    <div class="ruta-ent"><div class="chips"><button class="chip on" data-rm="km">km</button><button class="chip" data-rm="min">min</button></div>
      <input id="ruta-v" type="number" inputmode="decimal" step="0.5" min="1" value="${d?.km || ult}"><button class="btn primary" id="ruta-go">Diseñar</button></div>
    <div id="ruta-mapa" class="ruta-mapa"></div>
    <div id="ruta-alt" class="ruta-alt"></div>
    <p class="muted ruta-nota">Toca el mapa para cambiar la salida. En Google Maps pulsa «Iniciar»: te guía por voz y en el reloj con la pantalla apagada.</p>
    <a class="btn primary ruta-maps" id="ruta-maps" target="_blank" rel="noopener" hidden>${ICO.mapa} Correr con Google Maps</a>
    <button class="btn" id="ruta-otra" hidden>Otras rutas</button></div>`;
  $$('[data-rm]').forEach(b => b.addEventListener('click', () => {
    const v = num($('#ruta-v').value), ritmo = ritmoSuave();
    if (b.dataset.rm === rutaSt.modo) return;
    rutaSt.modo = b.dataset.rm;
    $$('[data-rm]').forEach(x => x.classList.toggle('on', x === b));
    $('#ruta-v').value = rutaSt.modo === 'min' ? Math.round(v * ritmo) : r1(v / ritmo);
    $('#ruta-v').step = rutaSt.modo === 'min' ? 5 : 0.5;
  }));
  $('#ruta-go').addEventListener('click', () => disenarRutas());
  $('#ruta-otra').addEventListener('click', () => { rutaSt.giro += 47; disenarRutas(); });
  disenarRutas();
}
async function disenarRutas() {
  const v = num($('#ruta-v').value), km = rutaSt.modo === 'min' ? v / ritmoSuave() : v;
  if (km < 1 || km > 45) return toast('Indica entre 1 y 45 km');
  localStorage.setItem('rutaKm', r1(km));
  const ca = cargaApex('corre', 'Diseñando', { cancelar: true, sub: `Buscando rutas de ${kmTxt(r1(km))} km…` });
  try {
    const [LF, origen] = await conCancel(Promise.all([cargarLeaflet(), rutaSt.origen || posicion()]), ca.senal);
    rutaSt.origen = origen;
    // Tres direcciones distintas (y lazos de 3 o 4 puntos) para que las alternativas no se parezcan.
    // Hasta 3 rutas a ±5 % de los km: se prueban direcciones alternas (0°, 120°, 240°, luego las intermedias) y se descartan las que se desvían.
    const rs = [], buenas = () => rs.filter(x => x.value && Math.abs(x.value.km - km) / km <= 0.05).length;
    for (const [i, a] of [0, 120, 240, 60, 180, 300].entries()) {
      if (buenas() >= 3) break;
      rs.push(await lazo(origen, km, rutaSt.giro + a, i % 2 ? 4 : 3, ca.senal).then(value => ({ value }), reason => ({ reason })));
      if (ca.senal.aborted) throw errCancelado();
      ca.sub(`Ruta ${Math.min(3, buenas())} de 3 lista…`);
    }
    const ok = rs.filter(x => x.value && Math.abs(x.value.km - km) / km <= 0.05);
    rutaSt.rutas = (ok.length ? ok : rs.filter(x => x.value)).map(x => x.value).sort((a, b) => Math.abs(a.km - km) - Math.abs(b.km - km));
    if (!rutaSt.rutas.length) throw rs[0].reason;
    rutaSt.rutas = rutaSt.rutas.slice(0, 3);
    rutaSt.sel = 0; rutaSt.km = km;
    ca.escribir();
    await ca.fin(true, 'Listo');
    pintarRutas(LF);
  } catch (e) { ca.fin(false); $('#ruta-mapa')?.classList.add('quieto'); toast(e.message); }
}
function pintarRutas(LF) {
  const st = rutaSt, cont = $('#ruta-mapa');
  if (!cont) return;
  if (!st.mapa) {
    st.mapa = LF.map(cont, { zoomControl: false, attributionControl: true });
    LF.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(st.mapa);
    st.mapa.on('click', ev => { st.origen = [ev.latlng.lat, ev.latlng.lng]; disenarRutas(); });
  }
  st.capas.forEach(c => c.remove()); st.capas = [];
  st.rutas.forEach((r, i) => { if (i !== st.sel) st.capas.push(LF.polyline(r.coords, { color: '#8f8a86', weight: 3, opacity: 0.55 }).addTo(st.mapa).on('click', () => { st.sel = i; pintarRutas(LF); })); });
  const r = st.rutas[st.sel];
  // Ruta elegida en naranja sobre el mapa: halo, borde blanco y trazo naranja (se ve bien encima de cualquier calle).
  st.capas.push(LF.polyline(r.coords, { color: '#ff8a3d', weight: 14, opacity: 0.28 }).addTo(st.mapa));
  st.capas.push(LF.polyline(r.coords, { color: '#fff', weight: 8, opacity: 0.95 }).addTo(st.mapa));
  st.capas.push(LF.polyline(r.coords, { color: '#fc4c02', weight: 5 }).addTo(st.mapa));
  st.capas.push(LF.circleMarker(st.origen, { radius: 7, color: '#fff', weight: 3, fillColor: '#fc4c02', fillOpacity: 1 }).addTo(st.mapa).bindTooltip('Salida y llegada'));
  setTimeout(() => { st.mapa.invalidateSize(); st.mapa.fitBounds(LF.polyline(r.coords).getBounds(), { padding: [18, 18] }); }, 60);
  $('#ruta-alt').innerHTML = st.rutas.map((x, i) => `<button class="ruta-op ${i === st.sel ? 'on' : ''}" data-ri="${i}"><b>${kmTxt(r1(x.km))} km</b><small>Ruta ${i + 1}</small></button>`).join('')
    + (r.calles?.length ? `<p class="ruta-calles">Por: ${r.calles.map(esc).join(' · ')}</p>` : '');
  $$('[data-ri]').forEach(b => b.addEventListener('click', () => { st.sel = +b.dataset.ri; pintarRutas(LF); }));
  $('#ruta-maps').href = enlaceMaps(st.origen, r); $('#ruta-maps').hidden = false; $('#ruta-otra').hidden = false;
}

// ---------- Exceso de carga por actividad externa (el sync de Strava lo propone; aquí se confirma y se hace el test de carga) ----------
const leerJSON = (t, def) => { try { return t ? JSON.parse(t) : def; } catch { return def; } };
const ajustesLog = () => memoizar('ajustes', D.ajustes?.text || '', t => leerJSON(t, []));
const cargaCfg = () => memoizar('cargaCfg', D.cargaCfg?.text || '', t => leerJSON(t, {}));
// Ajuste vigente: el último que aún afecta a hoy o a días siguientes.
// Sin "estado" = ajustes antiguos (ya aplicados). "propuesto" espera confirmación; "mantenido" = lo rechazaste.
const estadoAj = a => a.estado || 'aplicado';
const ajusteVigente = hoy => { const a = ajustesLog().at(-1); return a && estadoAj(a) !== 'mantenido' && a.cambios.some(c => c.fecha >= hoy) ? a : null; };
const testPendiente = hoy => planRows().find(x => x.fecha >= hoy && /test de (carga|rodillas) antes de salir/i.test(x.detalle));
const kmDe = det => num((det.match(/(\d+(?:[.,]\d+)?)\s*km/) || [])[1]);
const ddmm = f => `${+f.slice(8, 10)} ${MESES[+f.slice(5, 7) - 1]}`;
const ratioTxt = a => a.ratio != null ? `×${String(a.ratio.toFixed(1)).replace('.', ',')} tu última tirada` : 'ratio n/d';

function ajusteHTML(hoy) {
  const a = ajusteVigente(hoy);
  if (!a) return '';
  const min = a.actividades.reduce((s, x) => s + num(x.min), 0);
  return `<button class="analysis-chip mid aj-chip ${a.nivel === 'muy alta' ? 'muy' : ''}" id="chip-aj">${ICO.aviso}
    <span class="grow"><b>${estadoAj(a) === 'propuesto' ? 'Ajuste propuesto' : 'Plan reajustado'} · ${esc(RG.nombreNivel(a.nivel).toLowerCase())}</b><small>${a.actividades.length} ${a.actividades.length > 1 ? 'actividades' : 'actividad'} · ${min}' · ${ratioTxt(a)}</small></span><span class="bn-arrow">›</span></button>`;
}
function testCargaHTML(hoy) {
  const p = testPendiente(hoy);
  if (!p) return '';
  return `<button class="btn-negro test-rod" id="btn-test"><span class="bn-sym">${ICO.rodilla}</span>
    <span class="grow"><b>Test de carga</b><small>Antes de la tirada del ${p.fecha === hoy ? 'hoy' : DIAS_LARGOS[dow(p.fecha)]} · ${kmTxt(kmDe(p.detalle))} km en juego</small></span><span class="bn-arrow">›</span></button>`;
}
function bindAjuste(hoy) {
  $('#chip-aj')?.addEventListener('click', ev => verAjuste(ev, ajusteVigente(hoy)));
  $('#btn-test')?.addEventListener('click', () => { abrirSheet(); formTestCarga(testPendiente(hoy)); });
}
// Capa a pantalla completa: qué se detectó y cómo queda la semana (solo lo nuevo, una línea por día), test de carga e historial.
function verAjuste(ev, a) {
  if (!a) a = ajustesLog().at(-1);
  if (!a) return toast('Aún no hay ajustes por exceso de carga');
  const { fecha: hoy } = ahora(), p = testPendiente(hoy), log = ajustesLog();
  const lun = lunes(a.cambios[0]?.fecha || hoy), cambiados = new Set(a.cambios.map(c => c.fecha));
  const prop = estadoAj(a) === 'propuesto';
  // Propuesta: se ve la semana como quedaría (el plan aún no se ha tocado).
  const semana = Array.from({ length: 7 }, (_, i) => addDays(lun, i)).map(f => {
    const c = prop ? a.cambios.filter(k => k.fecha === f).at(-1) : null;
    const x = c ? { sesion: c.despues.sesion, detalle: c.despues.detalle } : planRows().find(r => r.fecha === f);
    const det = x && esSesion(x) ? RG.textoClaro(RG.limpiarDetalle(x.detalle)).split(/\s+·\s+/)[0] : '';
    return `<div class="im-item aj-dia ${cambiados.has(f) ? 'cambiado' : ''}"><span class="im-day">${DIAS[dow(f)]} ${ddmm(f)}</span>
      <span><b class="cap">${esc(x ? x.sesion : 'descanso')}</b>${det ? ` · ${esc(det)}` : ''}</span></div>`;
  }).join('');
  const cerrar = abrirCapa(ev, 'im-aj', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${ICO.aviso}</span><b class="im-km" style="font-size:36px">${esc(RG.nombreNivel(a.nivel))}</b>
        <span class="im-sub">${esc(ratioTxt(a))}${a.tirada ? ` (${a.re_total} / ${a.tirada.re})` : ''}</span></div>
      <section class="im-sec"><h4>${ic('corazon')} Qué detecté (Strava)</h4>
        ${a.actividades.map(x => `<div class="im-item"><span class="im-day">${DIAS[dow(x.inicio.slice(0, 10))]} ${ddmm(x.inicio)}</span>
          <span><b>${x.min}'</b> · FC ${x.fc_media ?? '?'}/${x.fc_max ?? '?'} · esfuerzo ${x.re ?? '?'}</span></div>`).join('')}
      </section>
      <section class="im-sec plan"><h4>${ic('calendario')} ${prop ? 'Semana propuesta' : 'Semana reajustada'}</h4>${semana}
        ${prop ? `<p class="im-preg">${PREGUNTA_AJUSTE}</p>
          <button class="im-btn" id="aj-apply">Aplicar al plan</button>
          <div class="im-links"><button class="im-link" id="aj-keep">Mantener plan original</button><button class="im-link" id="aj-pers">Personalizar plan</button></div>
          <div class="pers-ops" id="aj-pers-ops" hidden>
            <button class="pers-op aumentar" disabled><span class="pers-sym">↑</span><span class="grow"><b>Aumentar la carga</b><small>No disponible justo después de un exceso de carga</small></span></button>
            <button class="pers-op mantener" data-aj="mantener"><span class="pers-sym">=</span><span class="grow"><b>Mantener la carga</b><small>Sigue el plan original, sin el ajuste</small></span></button>
            <button class="pers-op reducir" data-aj="reducir"><span class="pers-sym">↓</span><span class="grow"><b>Reducir la carga</b><small>Aplica el ajuste de protección propuesto</small></span></button>
          </div>` : ''}
      </section>
      ${p || a.test_carga ? `<section class="im-sec falta"><h4>${ICO.rodilla} Test de carga</h4>
        ${a.test_carga ? `<p class="im-mot">Hecho el ${ddmm(a.test_carga.fecha)}: ${a.test_carga.nota}/10 → <b>${esc(a.test_carga.texto)}</b></p>` : ''}
        ${p ? '<button class="btn primary" id="aj-test">Hacer el test de carga</button>' : ''}
      </section>` : ''}
      ${log.length > 1 ? `<section class="im-sec"><h4>${ic('nota')} Historial</h4>
        ${log.slice(0, -1).reverse().map(x => `<div class="im-item"><span class="im-day">${ddmm(x.fecha)}</span><span><b>${esc(RG.nombreNivel(x.nivel))}</b> · ${x.actividades.reduce((s, y) => s + num(y.min), 0)}'</span></div>`).join('')}
      </section>` : ''}
    </div>`);
  $('#aj-test')?.addEventListener('click', () => { cerrar(); abrirSheet(); formTestCarga(p); });
  $('#aj-pers')?.addEventListener('click', () => { $('#aj-pers-ops').hidden = !$('#aj-pers-ops').hidden; });
  const decidir = async (b, fechas) => {
    b.disabled = true;
    try { await confirmarAjuste(a, fechas); toast(fechas.length ? 'Plan actualizado ✓' : 'Plan original mantenido'); cerrar(); render(); }
    catch (err) { toast(err.message); b.disabled = false; }
  };
  const todas = a.cambios.map(c => c.fecha);
  $('#aj-apply')?.addEventListener('click', () => decidir($('#aj-apply'), todas));
  $$('#aj-pers-ops [data-aj]').forEach(x => x.addEventListener('click', () => decidir(x, x.dataset.aj === 'reducir' ? todas : [])));
  $('#aj-keep')?.addEventListener('click', () => decidir($('#aj-keep'), []));
}
// Confirmación del ajuste por exceso de carga: aplica al plan solo los días elegidos (ninguno = mantener el plan original).
async function confirmarAjuste(a, fechas) {
  const cambios = a.cambios.filter(c => fechas.includes(c.fecha));
  if (cambios.length) await modify('plan', t => RG.aplicarCambios(t, cambios), `plan: ajuste por ${RG.nombreNivel(a.nivel).toLowerCase()} confirmado`);
  await modify('ajustes', t => {
    const log = leerJSON(t, []), x = log.find(y => y.detectado === a.detectado && y.clave === a.clave);
    if (x) { x.estado = cambios.length ? 'aplicado' : 'mantenido'; x.cambios = cambios; x.confirmado = ahora().fecha; }
    return JSON.stringify(log, null, 1) + '\n';
  }, cambios.length ? 'ajuste de carga aplicado' : 'ajuste de carga rechazado');
}
// Botones de una propuesta de plan (análisis de sesión o revisión semanal): Aplicar · Mantener plan original · Personalizar plan.
// «e» = la sesión o la referencia de la revisión ("semana-AAAA-MM-DD"). Nada se escribe en el plan sin pulsar.
// «rehacer» = vuelve a pintar la capa con la propuesta nueva tras personalizar.
function bindPropuesta(e, a, cerrar, rehacer) {
  $('#im-apply')?.addEventListener('click', async () => {
    const b = $('#im-apply'); b.disabled = true; b.textContent = 'Aplicando…';
    try { await aplicarAjuste(e, a); toast('Plan actualizado ✓'); cerrar(); render(); }
    catch (err) { toast(err.message); b.disabled = false; b.textContent = 'Aplicar al plan'; }
  });
  $('#im-keep')?.addEventListener('click', async () => {
    const b = $('#im-keep'); b.disabled = true;
    try { await mantenerPlan(e); toast('Plan original mantenido'); cerrar(); render(); }
    catch (err) { toast(err.message); b.disabled = false; }
  });
  // Personalizar: según tus sensaciones eliges aumentar, mantener o reducir la carga y APEX rehace la propuesta.
  $('#im-pers')?.addEventListener('click', () => { $('#im-pers-ops').hidden = !$('#im-pers-ops').hidden; });
  $$('#im-pers-ops [data-pref]').forEach(btn => btn.addEventListener('click', async () => {
    if (!cfg.gemini) return toast('Añade la clave de Gemini en Ajustes');
    $$('#im-pers-ops [data-pref]').forEach(x => { x.disabled = true; });
    const ca = cargaAnalisis('Rehaciendo', ['Leyendo tus sensaciones…', 'Ajustando la carga…', 'Escribiendo la propuesta…']);
    try { await personalizarPropuesta(e, btn.dataset.pref, ca); await ca.fin(true); rehacer(); }
    catch (err) { ca.fin(false); toast(err.message); $$('#im-pers-ops [data-pref]').forEach(x => { x.disabled = false; }); }
  }));
}
const PREGUNTA_AJUSTE = '¿Te parece bien este ajuste o prefieres mantener el plan original / personalizar el plan?';
const PREFS = {
  aumentar: ['↑', 'Aumentar la carga', 'Me noto bien: aprieta un poco más'],
  mantener: ['=', 'Mantener la carga', 'Misma carga, solo reordenar o ajustar ritmos'],
  reducir: ['↓', 'Reducir la carga', 'Voy cargado: baja volumen o intensidad'],
};
function propuestaHTML(prop, motivo, aplicado, mantenido) {
  return `<p class="im-mot">${esc(motivo)}</p>
    ${prop.map(s => `<div class="im-item im-prop"><span class="im-day">${esc(s.dia)} ${new Date(s.fecha + 'T12:00:00Z').getUTCDate()}</span><span><b>${esc(s.sesion)}</b><br><small>${esc(s.detalle)}</small></span></div>`).join('')}
    ${aplicado ? '<p class="im-ok">✓ Ajuste aplicado</p>'
      : mantenido ? '<p class="im-mot">Plan original mantenido.</p>'
      : `<p class="im-preg">${PREGUNTA_AJUSTE}</p>
        <button class="im-btn" id="im-apply">Aplicar al plan</button>
        <div class="im-links"><button class="im-link" id="im-keep">Mantener plan original</button><button class="im-link" id="im-pers">Personalizar plan</button></div>
        <div class="pers-ops" id="im-pers-ops" hidden>${Object.entries(PREFS).map(([k, [s, t, d]]) =>
          `<button class="pers-op ${k}" data-pref="${k}"><span class="pers-sym">${s}</span><span class="grow"><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>`}`;
}
// Sesiones válidas de una respuesta de Gemini dentro del rango que se puede tocar.
const sesionesValidas = (out, desde, hasta) => (out.ajuste?.necesario && Array.isArray(out.ajuste.sesiones) ? out.ajuste.sesiones : [])
  .filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s.fecha) && s.fecha >= desde && s.fecha <= hasta && s.sesion).slice(0, 21);
// Rehace la propuesta con tu preferencia y sustituye en analisis.md solo las líneas de la propuesta (el resto del análisis queda).
async function personalizarPropuesta(e, pref, ca) {
  const { fecha: hoy } = ahora();
  const base = typeof e === 'string'
    ? promptSemana(RG.balanceSemana({ plan: planRows(), entrenos: csv('entrenos').rows, lunes: e.replace('semana-', '') }), hoy)
    : { prompt: promptCoach(e), desde: addDays(hoy, 1), hasta: addDays(hoy, 21) };
  const out = await geminiJSON(`${base.prompt}

PERSONALIZACIÓN POR SENSACIONES: el atleta ha elegido «${PREFS[pref][1].toUpperCase()}» respecto a su plan actual. Rehaz la propuesta con esa preferencia ("necesario": true y sesiones concretas):
- Aumentar: sube volumen o intensidad (máximo +10 % semanal sobre la última semana completa bien cumplida; sin subir el impacto articular: alarga Z2 o tirada, o bloques de umbral).
- Mantener: la misma carga que el plan actual; solo reordena o ajusta ritmos si hace falta.
- Reducir: baja un 20–30 % el volumen o quita intensidad.
Si las notas muestran dolor o molestias y elige aumentar, NO aumentes: mantén la carga y explícalo en el motivo.`, null, null, { senal: ca.senal });
  ca.escribir();
  const ses = sesionesValidas(out, base.desde, base.hasta);
  if (!ses.length) throw new Error('No he podido rehacer la propuesta: prueba otra vez');
  const ref = refAn(e), lineas = [
    `**Ajuste propuesto:** (${PREFS[pref][1].toLowerCase()}) ${limpio(out.ajuste.motivo || '')}`,
    ...ses.map(s => `<!-- plan:${s.fecha}|${limpio(s.dia)}|${limpio(s.sesion)}|${detallePlan(s.detalle)} -->`),
  ];
  await modify('analisis', t => {
    const i = t.indexOf(`<!-- ref:${ref} -->`);
    if (i < 0) return t;
    const ini = t.lastIndexOf('## ', i), finI = t.indexOf('\n## ', i), fin = finI < 0 ? t.length : finI;
    const quedan = t.slice(ini, fin).replace(/\s+$/, '').split('\n')
      .filter(l => !/^\*\*(Ajuste propuesto|Ajuste del plan):\*\*/.test(l) && !l.startsWith('<!-- plan:'));
    return t.slice(0, ini) + [...quedan, ...lineas].join('\n') + '\n' + t.slice(fin);
  }, `plan personalizado: ${pref} la carga`);
}

// ---------- Revisión semanal: al cerrar la semana o al completar sus 3 entrenos de running ----------
// Compara lo previsto con lo hecho, lee las NOTAS (caso A/B) y pide a Gemini la propuesta para la semana siguiente.
// Motivo externo + buenas sensaciones = no es fatiga: se reactiva o se redistribuye el volumen, no se descansa.
const refSemana = lun => `semana-${lun}`;
function revisionPendiente(hoy) {
  const entr = csv('entrenos').rows, plan = planRows();
  for (const lun of [lunes(addDays(hoy, -7)), lunes(hoy)]) {
    if (!RG.revisionToca({ entrenos: entr, lunes: lun, hoy })) continue;
    const b = RG.balanceSemana({ plan, entrenos: entr, lunes: lun });
    if (!b.sesPrev) continue;
    const a = analisisDe(refSemana(lun));
    if (a && (a.includes('ajuste aplicado') || a.includes('plan original mantenido') || !propuestaDe(a).length)) continue;
    return b;
  }
  return null;
}
function revisionHTML(hoy) {
  if (mesPendiente(hoy)) return '';   // el cierre del mes ya replanifica lo siguiente
  const b = revisionPendiente(hoy);
  if (!b) return '';
  return `<button class="analysis-chip mid rev-chip" id="chip-rev">${ic('calendario')}
    <span class="grow"><b>Revisión semanal · semana del ${ddmm(b.lunes)}</b><small>${kmTxt(b.kmHecho)} de ${kmTxt(b.kmPrev)} km · ${b.sesHechas}/${b.sesPrev} sesiones${b.caso !== 'normal' ? ` · caso ${b.caso}` : ''}</small></span><span class="bn-arrow">›</span></button>`;
}
function verRevision(ev, b) {
  const ref = refSemana(b.lunes), a = analisisDe(ref), { fecha: hoy } = ahora();
  const prop = a ? propuestaDe(a) : [];
  const diag = a ? (a.match(/\*\*Diagnóstico:\*\* (.+)/) || [])[1] || '' : '';
  const motivo = a ? (a.match(/\*\*Ajuste propuesto:\*\* (.+)/) || [])[1] || '' : '';
  const cerrar = abrirCapa(ev, 'im-rev', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${ic('calendario')}</span>
        <b class="im-km">${kmTxt(b.kmHecho)}<small>/ ${kmTxt(b.kmPrev)} km</small></b>
        <span class="im-sub">Semana del ${ddmm(b.lunes)} al ${ddmm(b.domingo)} · ${b.sesHechas} de ${b.sesPrev} sesiones · ${Math.round(b.cumplimiento * 100)} %</span></div>
      <section class="im-sec"><h4>${ic('nota')} Qué dicen tus notas</h4>
        ${b.notas.length ? b.notas.map(n => `<div class="im-item">${ic('nota')}<span>${esc(n)}</span></div>`).join('') : '<p class="im-mot">Sin notas esta semana.</p>'}
        <p class="im-diag">${b.caso === 'normal' ? '' : `Caso ${b.caso} · `}${esc(b.motivo)}</p>
      </section>
      <section class="im-sec plan"><h4>${ic('calendario')} Próxima semana</h4>
        ${!a ? `<button class="im-btn" id="rev-go">${cfg.gemini ? 'Preparar propuesta' : 'Añade la clave de Gemini en Ajustes'}</button>`
          : `${diag ? `<p class="im-diag">${esc(diag)}</p>` : ''}
            ${prop.length ? propuestaHTML(prop, motivo, a.includes('ajuste aplicado'), a.includes('plan original mantenido'))
              : '<p class="im-mot">El plan sigue igual: no hace falta ajustar nada.</p>'}`}
      </section>
    </div>`);
  bindPropuesta(ref, a, cerrar, () => verRevision(null, b));
  $('#rev-go')?.addEventListener('click', async () => {
    if (!cfg.gemini) { cerrar(); irA('ajustes'); return; }
    const btn = $('#rev-go'); btn.disabled = true; btn.textContent = 'Revisando la semana…';
    const ca = cargaAnalisis('Revisando', ['Kilómetros de la semana…', 'Leyendo tus notas…', 'Preparando la próxima…']);
    try { await revisarSemana(b, hoy, ca); await ca.fin(true); verRevision(null, b); }
    catch (err) { ca.fin(false); toast(err.message); btn.disabled = false; btn.textContent = 'Preparar propuesta'; }
  });
}
// Prompt de la revisión semanal y el rango de fechas que puede tocar (se reutiliza al personalizar).
function promptSemana(b, hoy) {
  const p = perfil(), ini = addDays(b.lunes, 7);
  const hoyLibre = filasDe('entrenos', hoy).length ? addDays(hoy, 1) : hoy;
  const desde = ini > hoyLibre ? ini : hoyLibre, hasta = addDays(ini, 13);
  const fila = x => `${x.fecha} ${x.dia}: ${x.sesion} — ${x.detalle}`;
  const hist = csv('entrenos').rows.filter(x => x.fecha >= addDays(hoy, -35)).map(x =>
    `${x.fecha} ${x.tipo} ${x.distancia_km}km ${x.duracion_min}min ${x.ritmo_min_km}/km FC${x.fc_media || '?'} RPE${x.rpe || '?'} ${x.notas}`).join('\n');
  const prompt = `Eres APEX, mi entrenador de running (media distancia, prevención de lesiones). Hoy es ${hoy}.
Atleta: ${p.peso_kg} kg, ${p.edad} años. Objetivo: ${p.objetivo_carrera} el ${p.fecha_objetivo}.${p.carrera_previa && p.fecha_previa >= ahora().fecha ? ` Carrera intermedia: ${p.carrera_previa} el ${p.fecha_previa}.` : ""} Días: ${p.dias_entreno}. Molestias: ${p.molestias}.
Zonas: rodajes Z2 con alerta de FC en 148–152 ppm. Sin consejos médicos.

REVISIÓN SEMANAL (se hace al cerrar la semana o al completar sus 3 entrenos) de la semana ${b.lunes} a ${b.domingo}:
- Previsto: ${b.sesPrev} sesiones de running, ${b.kmPrev} km. Hecho: ${b.sesHechas} sesiones, ${b.kmHecho} km (${Math.round(b.cumplimiento * 100)} %).
- Notas de la semana: ${b.notas.join(' | ') || 'ninguna'}
- Lectura automática de las notas: caso ${b.caso} (${b.motivo}).
Plan previsto esa semana:
${planRows().filter(x => x.fecha >= b.lunes && x.fecha <= b.domingo).map(fila).join('\n')}

Historial 5 semanas:
${hist}

Fuerza y otras actividades de los últimos 7 días:
${fzRows().filter(x => x.fecha >= addDays(hoy, -7)).map(x => `${x.fecha} ${x.rutina} ${x.duracion_min}min RPE${x.rpe || '?'} ${x.notas || ''}`).join('\n') || 'ninguna'}

Plan actual de ${desde} a ${hasta} (lo que puedes ajustar):
${planRows().filter(x => x.fecha >= desde && x.fecha <= hasta).map(fila).join('\n') || '(vacío)'}

REGLAS OBLIGATORIAS:
- Lee SIEMPRE las notas antes de reducir carga o intensidad.
- Caso A (molestias, fatiga, pulso anormalmente alto en rodajes suaves; prioridad máxima con ${p.peso_kg} kg) → descarga o ajuste conservador.
- Caso B (volumen incumplido por motivo externo: falta de tiempo, agenda, clima, con buenas sensaciones; o semana casi en blanco sin señales de sobrecarga) → NO es fatiga ni sobrecarga: NO propongas descanso ni descarga. Si la semana siguiente era de descarga, conviértela en carga normal/activación (también la fuerza: sin el −30 %). Redistribuye el volumen perdido en la siguiente sesión clave (tirada o calidad) y alarga progresivamente el rodaje Z2; cambia series cortas de velocidad por bloques de umbral de media; sin subir el impacto articular.
- Tope: el volumen semanal de running no supera en más de un 10 % el de la última semana completa bien cumplida del historial.
- Normal → progresión prudente; propón cambios solo si los datos lo justifican.
- Mantén los días: martes rodaje, jueves calidad, domingo tirada; fuerza L/X/V. Fechas solo entre ${desde} y ${hasta}. Detalle listo para el Xiaomi Watch 2 (ritmos en min/km y alerta de FC).
- Es una PROPUESTA: el atleta la confirma antes de aplicarla.
- ${FORMATO_DETALLE}
Responde SOLO JSON:
{"titulo":"frase corta","diagnostico":{"caso":"A|B|normal","texto":"máx 2 frases: qué pasó la semana y por qué descargas, mantienes o aprietas"},
"ajuste":{"necesario":true,"motivo":"una frase","sesiones":[{"fecha":"AAAA-MM-DD","dia":"mar","sesion":"rodaje Z2","detalle":"..."}]}}`;
  return { prompt, desde, hasta };
}
async function revisarSemana(b, hoy, ca) {
  const { prompt, desde, hasta } = promptSemana(b, hoy);
  const out = await geminiJSON(prompt, null, null, { senal: ca.senal });
  ca.escribir();
  const ses = sesionesValidas(out, desde, hasta);
  const caso = ['A', 'B'].includes(out.diagnostico?.caso) ? out.diagnostico.caso : b.caso;
  const bloque = [
    `## Revisión semana ${b.lunes} <!-- ref:${refSemana(b.lunes)} -->`,
    `**Balance:** ${b.kmHecho}/${b.kmPrev} km · ${b.sesHechas}/${b.sesPrev} sesiones · ${limpio(out.titulo || '')}`,
    `**Diagnóstico:** ${caso !== 'normal' ? `caso ${caso} · ` : ''}${limpio(out.diagnostico?.texto || b.motivo)}`,
    ses.length ? `**Ajuste propuesto:** ${limpio(out.ajuste.motivo || '')}` : '**Ajuste del plan:** no necesario',
    ...ses.map(s => `<!-- plan:${s.fecha}|${limpio(s.dia)}|${limpio(s.sesion)}|${detallePlan(s.detalle)} -->`),
  ].join('\n');
  await modify('analisis', t => t.replace(/\n*$/, '\n\n') + bloque + '\n', `revisión semana ${b.lunes}`);
}

// ---------- Cierre del bloque mensual: encuesta de 3 preguntas → APEX crea el plan del mes siguiente y lo implanta ----------
// Al terminar la última sesión de running del mes (o el propio mes). Aquí la confirmación es la encuesta: el plan se escribe
// directamente (petición del atleta) y se puede deshacer desde el resultado. Topes de km y validación: app/reglas.js.
const MES_PREG = [
  ['carga', '¿Cómo has terminado el mes?', [['ganas', 'Con ganas de más', 'Me ha sobrado energía'], ['justa', 'Bien · carga justa', 'Cansado a ratos, pero recupero'],
    ['cansado', 'Cansado', 'Me cuesta llegar fresco a las sesiones'], ['limite', 'Al límite', 'Arrastro fatiga: necesito bajar']]],
  ['molestia', '¿Tienes alguna molestia ahora mismo?', [['no', 'Ninguna', 'Corro sin notar nada'], ['leve', 'Leve', 'La noto, pero no me cambia la zancada'],
    ['limita', 'Me limita al correr', 'Me hace parar o correr distinto']]],
  ['tiempo', '¿Cuánto podrás entrenar el próximo mes?', [['normal', '3 días, como ahora', 'Martes, jueves y domingo'], ['cortos', '3 días, pero cortos', 'Entre semana, máximo 45 minutos'],
    ['dos', 'Solo 2 días por semana', 'Mejor la calidad y la tirada']]],
];
const nombreMes = ym => MES_L[+ym.slice(5) - 1].toLowerCase();
const mesesCerrados = () => [...(D.analisis?.text || '').matchAll(/<!-- ref:mes-(\d{4}-\d{2}) -->/g)].map(m => m[1]);
function mesPendiente(hoy) {
  return RG.mesPorCerrar({ plan: planRows(), entrenos: csv('entrenos').rows, hoy, objetivo: perfil().fecha_objetivo, cerrados: mesesCerrados() });
}
function cierreMesHTML(hoy) {
  const m = mesPendiente(hoy);
  return m ? `<button class="analysis-chip rev-chip mes-chip" id="chip-mes">${ic('trofeo')}
    <span class="grow"><b>Has terminado el bloque de ${nombreMes(m.mes)}</b><small>3 preguntas y te preparo el plan de ${nombreMes(m.sig)}</small></span><span class="bn-arrow">›</span></button>` : '';
}
function verCierreMes(ev, m) {
  const ses = csv('entrenos').rows.filter(e => e.fecha.startsWith(m.mes)), km = r1(ses.reduce((s, e) => s + num(e.distancia_km), 0));
  const resp = {};
  const cerrar = abrirCapa(ev, 'im-rev', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${ic('trofeo')}</span><b class="im-km">${kmTxt(km)}<small>km</small></b>
        <span class="im-sub">Bloque de ${nombreMes(m.mes)} · ${ses.length} sesiones</span></div>
      ${MES_PREG.map(([k, tit, ops], i) => `<section class="im-sec plan"><h4>${i + 1} · ${tit}</h4><div class="pers-ops mes-ops">${ops.map(([v, t, d]) =>
        `<button class="pers-op" data-mp="${k}" data-v="${v}" aria-pressed="false"><span class="grow"><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>
        ${k === 'molestia' ? '<input id="mes-donde" class="mes-txt" maxlength="60" placeholder="¿Dónde? p. ej. pretibial derecho" hidden>' : ''}</section>`).join('')}
      <input id="mes-extra" class="mes-txt" maxlength="200" placeholder="Opcional: viajes, días sin poder correr, qué quieres mejorar…">
      <div class="mes-pie"><p class="im-mot">Al pulsar, sustituyo el running del plan entre el ${ddmm(m.desde)} y el ${ddmm(m.hasta)}. Las carreras y la fuerza ya planificada se respetan.</p>
      <button class="im-btn" id="mes-go" disabled>${cfg.gemini ? `Crear el plan de ${nombreMes(m.sig)}` : 'Añade la clave de Gemini en Ajustes'}</button></div>
    </div>`);
  const go = $('#mes-go');
  if (!cfg.gemini) go.disabled = false;
  $$('[data-mp]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.mp;
    resp[k] = b.dataset.v;
    $$(`[data-mp="${k}"]`).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    if (k === 'molestia') $('#mes-donde').hidden = b.dataset.v === 'no';
    if (cfg.gemini) go.disabled = MES_PREG.some(([q]) => !resp[q]);
  }));
  go.addEventListener('click', async () => {
    if (!cfg.gemini) { cerrar(); irA('ajustes'); return; }
    resp.donde = resp.molestia === 'no' ? '' : limpio($('#mes-donde').value);
    resp.extra = limpio($('#mes-extra').value);
    const bloquear = v => $$('#inmersion .im-content button, #inmersion .im-content input').forEach(x => { x.disabled = v; });
    bloquear(true); go.textContent = 'Creando tu plan…';
    const ca = cargaAnalisis('Creando plan', ['Leyendo tu encuesta…', 'Repartiendo los kilómetros…', 'Eligiendo ritmos…', 'Comprobando la carga…', 'Puede tardar un minuto…']);
    try { const r = await crearPlanMes(m, resp, ca); await ca.fin(true); verMesCreado(m, r); }
    catch (err) { ca.fin(false); toast(err.message); bloquear(false); go.textContent = `Crear el plan de ${nombreMes(m.sig)}`; }
  });
}
function promptMes(m, resp, semanas, carreras) {
  const p = perfil(), { fecha: hoy } = ahora();
  const elegido = k => { const [, tit, ops] = MES_PREG.find(q => q[0] === k), o = ops.find(x => x[0] === resp[k]); return `${tit} → ${o[1]} (${o[2]})`; };
  const cabecera = (D.plan?.text || '').split('\n').filter(l => l.trim() && !l.startsWith('|')).join('\n');
  return `Eres APEX, mi entrenador de running (media distancia, prevención de lesiones). Hoy es ${hoy}.
Atleta: ${p.peso_kg} kg, ${p.edad} años. Objetivo: ${p.objetivo_carrera} el ${p.fecha_objetivo}. Molestias en el perfil: ${p.molestias}.

He terminado el bloque de ${nombreMes(m.mes)}. Crea MI PLAN DE RUNNING del ${m.desde} al ${m.hasta}.

ENCUESTA DE CIERRE (manda sobre todo lo demás):
- ${elegido('carga')}
- ${elegido('molestia')}${resp.donde ? ` · zona: ${resp.donde}` : ''}
- ${elegido('tiempo')}
${resp.extra ? `- Comentario: ${resp.extra}` : ''}

Cabecera del plan (macrociclo y carreras; sigue sus indicaciones):
${cabecera}

Entrenos de las últimas 6 semanas:
${csv('entrenos').rows.filter(x => x.fecha >= addDays(hoy, -42)).map(x => `${x.fecha} ${x.tipo} ${x.distancia_km}km ${x.duracion_min}min ${x.ritmo_min_km}/km FC${x.fc_media || '?'} RPE${x.rpe || '?'} ${x.notas}`).join('\n')}

SEMANAS Y MÁXIMO DE KM DE RUNNING QUE PUEDES PLANIFICAR EN CADA UNA (suma de tus sesiones; no lo superes):
${semanas.map(s => `- ${s.lunes} a ${s.domingo}: máx. ${s.quedan} km · ${s.tipo}${s.carrera ? ` (carrera el ${s.carrera}: ya está en el plan, NO la incluyas; sus km no cuentan)` : ''}`).join('\n')}

REGLAS:
- Solo martes (rodaje Z2), jueves (calidad) y domingo (tirada), entre ${m.desde} y ${m.hasta}. ${resp.tiempo === 'dos' ? 'Solo 2 sesiones por semana: jueves y domingo.' : 'Las 3 sesiones cada semana.'}${resp.tiempo === 'cortos' ? ' Martes y jueves: máximo 45 minutos en total.' : ''}
- ${resp.molestia === 'limita' ? 'Molestia que limita: SOLO rodajes Z2 suaves y cortos. Nada de series, umbral, progresivos ni cambios de ritmo.' : 'Alrededor del 80 % suave (Z2, alerta FC 148–152 ppm) y 20 % calidad; ritmos de calidad según mis entrenos reales y el objetivo. En semanas de descarga o recuperación, calidad mínima o ninguna.'}
- ${carreras.length ? 'Semana de carrera sin tirada; tras la carrera, 48–72 h antes de volver a la calidad.' : 'La tirada crece de forma progresiva.'}
- "detalle" empieza SIEMPRE por los km totales de la sesión con ese formato exacto, "8.0 km totales · …" (calentamiento y enfriamiento incluidos), y sigue con los bloques, ritmos en min/km y la alerta para el Xiaomi Watch 2. Sin comas ni barras verticales. No pongas km en "sesion". ${FORMATO_DETALLE}
- Sin consejos médicos.
Responde SOLO JSON:
{"resumen":"máx 2 frases: enfoque del mes y cómo responde a mi encuesta","fase":"máx 12 palabras","sesiones":[{"fecha":"AAAA-MM-DD","sesion":"rodaje Z2","detalle":"8.0 km totales · Z2 a 6:50–7:10/km · alerta FC 150 ppm"}]}`;
}
async function crearPlanMes(m, resp, ca) {
  const p = perfil(), { fecha: hoy } = ahora(), plan = planRows(), entrenos = csv('entrenos').rows;
  // Carreras del rango: las que ya están en el plan y las del perfil (si falta su fila, se añade).
  const enRango = f => f >= m.desde && f <= m.hasta, texto = s => limpio(s).replace(/\|/g, '/');
  const delPlan = plan.filter(x => /competici/.test(norm(x.sesion))).map(x => x.fecha);
  const delPerfil = [[p.fecha_previa, p.carrera_previa], [p.fecha_objetivo, p.objetivo_carrera]].filter(([f, n]) => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && n);
  const carreras = [...new Set([...delPlan, ...delPerfil.map(x => x[0])])];
  const filasCarrera = delPerfil.filter(([f]) => enRango(f) && !delPlan.includes(f)).map(([f, n]) => ({ fecha: f, dia: DIAS[dow(f)], sesion: 'competicion', detalle: texto(n) }));
  const semanas = RG.semanasMes({ entrenos, desde: m.desde, hasta: m.hasta, resp, carreras });
  const prompt = promptMes(m, resp, semanas, carreras.filter(enRango));
  // El plan solo se escribe si cumple fechas, días y km máximos; si no, se pide una corrección (una vez).
  let out, filas, errores = [];
  for (let i = 0; i < 2; i++) {
    out = await geminiJSON(i ? `${prompt}\n\nTu respuesta anterior NO valía. Corrige y devuelve el plan completo:\n- ${errores.join('\n- ')}\nRespuesta anterior: ${JSON.stringify(out.sesiones || [])}` : prompt, null, null, { largo: true, senal: ca.senal });
    filas = (Array.isArray(out.sesiones) ? out.sesiones : []).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s?.fecha) && s.sesion && !carreras.includes(s.fecha))
      .map(s => ({ fecha: s.fecha, dia: DIAS[dow(s.fecha)], sesion: texto(s.sesion), detalle: texto(detallePlan(s.detalle)) }));
    errores = RG.erroresMes(filas, { ...m, semanas, resp });
    if (!errores.length) break;
  }
  ca.escribir();
  if (errores.length) throw new Error('El plan generado no cumplía los límites de carga: no he cambiado nada. Inténtalo de nuevo');
  const fuerza = RG.fuerzaMes({ plan, desde: m.desde, hasta: m.hasta, semanas, rutinas: D.rutinas?.text, resp, carreras });
  const resumen = texto(out.resumen), fase = `${nombreMes(m.sig)} ${m.sig.slice(0, 4)}: ${texto(out.fase)}`;
  let previo = '', nuevo = '';
  await modify('plan', t => {
    previo = t;
    return (nuevo = RG.implantarMes(t, { ...m, hoy, fase, motivo: `plan de ${nombreMes(m.sig)} tras la encuesta de cierre. ${resumen}`, filas: [...filas, ...fuerza, ...filasCarrera] }));
  }, `plan de ${m.sig} tras la encuesta de cierre`);
  const r = k => MES_PREG.find(q => q[0] === k)[2].find(x => x[0] === resp[k])[1];
  const bloque = [`## Cierre del bloque ${m.mes} <!-- ref:mes-${m.mes} -->`,
    `**Encuesta (${hoy}):** carga: ${r('carga')} · molestia: ${r('molestia')}${resp.donde ? ` (${resp.donde})` : ''} · disponibilidad: ${r('tiempo')}${resp.extra ? ` · comentario: ${resp.extra}` : ''}`,
    `**Plan de ${nombreMes(m.sig)} implantado (${m.desde} a ${m.hasta}):** ${resumen}`].join('\n');
  await modify('analisis', t => t.replace(/\n*$/, '\n\n') + bloque + '\n', `cierre del bloque ${m.mes}`);
  return { previo, nuevo, bloque, resumen, semanas };
}
function verMesCreado(m, x) {
  const filas = planRows().filter(f => f.fecha >= m.desde && f.fecha <= m.hasta && esSesion(f));
  const cerrar = abrirCapa(null, 'im-rev', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${ic('calendario')}</span><b class="im-km cap mes-tit">${nombreMes(m.sig)}</b>
        <span class="im-sub">Plan implantado · ${filas.length} sesiones de running</span></div>
      <p class="im-diag">${esc(x.resumen)}</p>
      ${x.semanas.map(s => {
        const fs = filas.filter(f => f.fecha >= s.lunes && f.fecha <= s.domingo);
        return fs.length ? `<section class="im-sec plan"><h4>${ic('calendario')} ${ddmm(s.lunes)} – ${ddmm(s.domingo)} · ${s.tipo}</h4>
          ${fs.map(f => `<div class="im-item im-prop"><span class="im-day">${esc(f.dia)} ${+f.fecha.slice(8)}</span><span><b>${esc(f.sesion)}</b><br><small>${esc(f.detalle)}</small></span></div>`).join('')}</section>` : '';
      }).join('')}
      <button class="im-btn" id="mes-ok">Empezar ${nombreMes(m.sig)}</button>
      <div class="im-links"><button class="im-link" id="mes-undo">Deshacer y volver al plan anterior</button></div>
    </div>`);
  $('#inmersion').scrollTop = 0;
  render();
  $('#mes-ok').addEventListener('click', cerrar);
  $('#mes-undo').addEventListener('click', async () => {
    const b = $('#mes-undo'); b.disabled = true;
    try {
      await modify('plan', t => { if (t.trim() !== x.nuevo.trim()) throw new Error('El plan ha cambiado desde entonces: no lo piso'); return x.previo; }, `deshace el plan de ${m.sig}`);
      await modify('analisis', t => t.replace(x.bloque, '').replace(/\n{3,}/g, '\n\n'), `reabre el cierre de ${m.mes}`);
      toast('Plan anterior recuperado ✓'); cerrar(); render();
    } catch (err) { toast(err.message); b.disabled = false; }
  });
}

// Test de carga antes de la tirada: tres notas 0–10; manda la peor. Se guarda en el plan y en el registro de ajustes.
const PREGUNTAS_CARGA = [['piernas', 'Piernas cargadas o fatiga'], ['escalones', 'Molestia bajando escalones'], ['sentadilla', 'Molestia en sentadilla a una pierna']];
function formTestCarga(p) {
  if (!p) return toast('No hay tirada pendiente de test');
  const km = kmDe(p.detalle);
  $('#sheet-title').textContent = 'Test de carga';
  $('#sheet-body').innerHTML = `<div class="stack">
    <p class="muted">Antes de la ${esc(p.sesion)} del ${DIAS_LARGOS[dow(p.fecha)]} (${kmTxt(km)} km). Puntúa de 0 (nada) a 10 (máximo).</p>
    ${PREGUNTAS_CARGA.map(([k, l]) => `<label>${l} · <b id="t-v-${k}">0</b>/10<input id="t-${k}" type="range" min="0" max="10" step="1" value="0"></label>`).join('')}
    <div class="card test-res" id="t-res"></div>
    <button class="btn primary" id="t-save">Aplicar a la tirada</button></div>`;
  const calc = () => {
    const notas = Object.fromEntries(PREGUNTAS_CARGA.map(([k]) => [k, +$(`#t-${k}`).value]));
    PREGUNTAS_CARGA.forEach(([k]) => ($(`#t-v-${k}`).textContent = notas[k]));
    const nota = Math.max(...Object.values(notas)), r = RG.testCarga(nota, km, cargaCfg());
    $('#t-res').className = `card test-res ${r.accion === 'completa' ? 'ok' : r.accion === 'reducir' ? 'mid' : 'bad'}`;
    $('#t-res').innerHTML = `<b>${nota}/10 → ${esc(r.texto)}</b>`;
    return { notas, nota, r };
  };
  PREGUNTAS_CARGA.forEach(([k]) => $(`#t-${k}`).addEventListener('input', calc));
  calc();
  $('#t-save').addEventListener('click', async () => {
    const { notas, nota, r } = calc(), { fecha } = ahora();
    const marca = /test de (carga|rodillas) antes de salir/i;
    const nueva = r.accion === 'no correr'
      ? { ...p, sesion: 'descanso', detalle: `test de carga ${nota}/10: no correr · ${RG.MARCA} (era ${p.sesion} ${kmTxt(km)} km)` }
      : { ...p, detalle: p.detalle.replace(/(\d+(?:[.,]\d+)?)\s*km/, `${String(r.km.toFixed(1)).replace('.', ',')} km`).replace(marca, `test de carga ${nota}/10 → ${r.accion === 'completa' ? 'completa' : '−25 %'}`) };
    try {
      await modify('plan', t => RG.cambiarFilas(t, [nueva]), `test de carga ${nota}/10 (${r.accion})`);
      await modify('ajustes', t => {
        const log = leerJSON(t, []), a = [...log].reverse().find(x => x.cambios.some(c => c.fecha === p.fecha));
        if (a) a.test_carga = { fecha, ...notas, nota, accion: r.accion, km: r.km, texto: r.texto };
        return JSON.stringify(log, null, 1);
      }, 'registro del test de carga');
      cerrarSheet(); toast(`Tirada: ${r.texto}`); render();
    } catch (e) { toast(e.message); }
  });
}

// ---------- Tiempo de recuperación (Mi Fitness o estimado por APEX) ----------
// running/recuperacion.csv: fecha (de la sesión), hasta (AAAA-MM-DD HH:MM, hora de Madrid), horas, fuente.
// Las horas se comparan como "hora de Madrid sin zona" (mismo reloj en ambos lados).
const RECUP_COLS = ['fecha', 'hasta', 'horas', 'fuente'];
const tsMadrid = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13) || 0, +s.slice(14, 16) || 0, +s.slice(17, 19) || 0);
function ahoraTs() {
  const p = partesMadrid();
  return tsMadrid(`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`);
}
const fmtTs = ts => new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
// Momento desde el que cuenta: la hora de fin si se conoce; si la sesión es de hoy, ahora; si no, ese día a las 20:00.
function baseRecuperacion(fecha, fin) {
  if (/^\d{1,2}:\d{2}$/.test(fin || '')) return tsMadrid(`${fecha} ${fin.padStart(5, '0')}`);
  return fecha === ahora().fecha ? ahoraTs() : tsMadrid(`${fecha} 20:00`);
}
const guardarRecuperacion = (fecha, horas, fuente, fin) => {
  const h = Math.round(num(horas) * 10) / 10;
  if (!(h > 0 && h <= 120)) return Promise.resolve();
  const hasta = fmtTs(baseRecuperacion(fecha, fin) + h * 36e5);
  return modify('recuperacion', t => {
    const ls = (t.trim() ? t : RECUP_COLS.join(',')).split('\n').filter(l => l.trim() && !l.startsWith(fecha + ','));
    return [...ls, toLine(RECUP_COLS, { fecha, hasta, horas: h, fuente })].join('\n');
  }, `recuperación ${fecha} (${h} h)`);
};
// Recuperación vigente (la más reciente; tras completarse se muestra 6 h más) o null.
function recupActual() {
  const r = csv('recuperacion').rows.filter(x => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(x.hasta)).sort((a, b) => a.hasta.localeCompare(b.hasta)).at(-1);
  if (!r) return null;
  const fin = tsMadrid(r.hasta), ini = fin - (num(r.horas) || 24) * 36e5;
  return ahoraTs() > fin + 6 * 36e5 ? null : { fecha: r.fecha, ini, fin };
}
const recupAttrs = rc => `data-ini="${rc.ini}" data-fin="${rc.fin}"`;
// Franja del contador: reloj de arena + 00:00:00 + barra.
const recupFranja = () => `<span class="rc-ic"><svg viewBox="0 0 24 24"><path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5"/></svg></span>
    <span class="grow"><small>Recuperación</small><b class="rc-t" id="rc-t">--:--:--</b></span>
    <i class="rc-bar"><em id="rc-bar"></em></i>`;
// Caja amarilla del contador, justo debajo del análisis.
function recuperacionHTML(rc = recupActual()) {
  return rc ? `<div class="recup js-recup" ${recupAttrs(rc)}>${recupFranja()}</div>` : '';
}
let recupTimer = 0;
function arrancarRecuperacion() {
  clearInterval(recupTimer);
  const el = $('.js-recup'); if (!el) return;
  const ini = +el.dataset.ini, fin = +el.dataset.fin, dos = n => String(n).padStart(2, '0');
  const tic = () => {
    if (!el.isConnected) return clearInterval(recupTimer);
    if (document.hidden) return;                               // app en segundo plano: no se repinta
    const ahoraMs = ahoraTs(), falta = fin - ahoraMs;
    if (falta <= 0) {
      el.classList.add('listo');
      $('#rc-t').textContent = 'Recuperado';
      $('#rc-bar').style.width = '100%';
      return clearInterval(recupTimer);
    }
    const s = Math.floor(falta / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sg = s % 60;
    $('#rc-t').textContent = `${dos(h)}:${dos(m)}:${dos(sg)}`;
    $('#rc-bar').style.width = `${Math.max(0, Math.min(100, (ahoraMs - ini) / (fin - ini) * 100))}%`;
  };
  tic(); recupTimer = setInterval(tic, 1000);
}

// «competicion» se guarda sin tilde en el plan; en pantalla, bien escrita.
const nombreSesion = s => String(s).replace(/competicion/i, m => (m[0] === 'C' ? 'Competición' : 'competición'));
const esCarrera = x => /^competic/.test(norm(x.sesion));
// Tarjeta de sesión de la noria (cara: día + símbolo + nombre; dorso: detalle).
function tarjetaHTML(x, i, hoy) {
  const d = new Date(x.fecha + 'T12:00:00Z'), t = tipoSesion(`${x.sesion} ${x.detalle}`), comp = esCarrera(x), km = t === 'fuerza' || comp ? 0 : kmPlan(x);
  const cuando = x.fecha === hoy ? 'Hoy' : x.fecha === addDays(hoy, 1) ? 'Mañana' : DIAS_LARGOS[d.getUTCDay()];
  const { bloques, notas } = RG.bloquesSesion(x);
  const porTiempo = /\d+\s*s\b|rondas/.test(norm(x.detalle)) && t === 'fuerza';
  return `<div class="next t-${t}" data-i="${i}"><div class="flip">
    <div class="face cara">
      <span class="next-when">${cuando} · ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}</span>
      <span class="sym">${SIMBOLO[t]}</span>
      <b class="next-what">${esc(nombreSesion(x.sesion))}</b>
      <span class="tap-hint">Toca para ver la sesión</span>
    </div>
    <div class="face dorso">
      <span class="dorso-tit">${SIMBOLO[t]}<b>${esc(nombreSesion(x.sesion))}</b></span>
      ${bloquesHTML(bloques, comp ? [] : notas)}
      ${km ? `<button class="ruta-go" data-ruta="${x.fecha}">${ICO.mapa} Crear ruta · ${kmTxt(km)} km</button>` : ''}
      ${porTiempo ? `<button class="tabata-go" data-tabata="${encodeURIComponent(x.sesion + '|' + x.detalle)}">⏱ Iniciar con temporizador</button>` : ''}
    </div>
  </div></div>`;
}
// Bloques de una sesión (RG.bloquesSesion) en filas alineadas: qué es a la izquierda y la cifra que manda a la derecha.
function bloquesHTML(bloques, notas = []) {
  return `<div class="bqs ${bloques.length > 5 ? 'prieto' : ''}">${bloques.map(b => `<div class="bq ${b.tipo}">
      <span class="bq-n"><b>${esc(b.nombre)}</b>${b.nota ? `<small>${esc(b.nota)}</small>` : ''}</span>${b.dato ? `<strong>${esc(b.dato)}</strong>` : ''}</div>`).join('')}
    ${notas.length ? `<p class="bq-notas">${notas.map(esc).join(' · ')}</p>` : ''}</div>`;
}
const pendRun = hoy => {
  const hechos = new Set(csv('entrenos').rows.map(e => e.fecha));
  return planRows().filter(x => esSesion(x) && (x.fecha > hoy || (x.fecha === hoy && !hechos.has(hoy)))).slice(0, 12);
};

// ---------- Semana unificada (running + fuerza) ----------
const esFuerza = x => /fuerza/.test(norm(x.sesion));
// Sesión de fuerza u otra actividad (fútbol, pádel…) valorada frente al plan de ese día.
const planDia = f => planRows().find(x => x.fecha === f && esFuerza(x)) || planRows().find(x => x.fecha === f);
// Filas de fuerza/otras actividades: las descartadas no cuentan; las de Strava sin identificar esperan a que las clasifiques.
const fzRows = () => csv('fuerza').rows.filter(r => r.fuente !== 'strava-descartada');
const pendienteFz = r => r.fuente === 'strava' && RG.actividadDe(r.rutina).id === 'otra';
const porClasificar = () => fzRows().filter(pendienteFz);
const fechaPlanFz = s => s.sustituye || s.fecha;   // día de fuerza al que sustituye (puede ser el anterior o el siguiente)
const valorarFz = s => RG.valorarSesion({ fila: s, planHoy: planDia(fechaPlanFz(s)), planManana: planDia(addDays(s.fecha, 1)), molestias: perfil().molestias });
const cuentaFz = s => !pendienteFz(s) && valorarFz(s).estado !== 'parcial';   // prevista, cambio que cumple o actividad extra
const fzOk = () => memoizar('fzOk', (D.fuerza?.text || '') + (D.plan?.text || ''), () => new Set(fzRows().filter(cuentaFz).flatMap(s => [s.fecha, fechaPlanFz(s)])));
const ESTADO_FZ = { prevista: ['ok', 'Rutina prevista'], cumple: ['ok', 'Cumple el día'], parcial: ['mid', 'Parcial: no llega'], extra: ['ok', 'Actividad extra'] };
const MINI = {
  run: '<svg viewBox="0 0 24 24" class="mini-ico"><circle cx="15" cy="4" r="2" class="f"/><path d="M13.5 7.5l-3 6 3.5 2.5-1.5 5M10.5 13.5l-4 2-2.5-1M7.5 10l3.5-2.5 3.5 1.5 2 3"/></svg>',
  fuerza: '<svg viewBox="0 0 24 24" class="mini-ico"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>',
};
function semanaHTML(hoy) {
  const plan = planRows(), lun = lunes(hoy);
  const runH = new Set(csv('entrenos').rows.map(e => e.fecha)), fzH = new Set(fzRows().flatMap(s => [s.fecha, fechaPlanFz(s)])), fzC = fzOk();
  return `<div class="semana">${[...'LMXJVSD'].map((l, i) => {
    const f = addDays(lun, i), rows = plan.filter(x => x.fecha === f);
    const run = rows.some(esSesion) || runH.has(f), fz = rows.some(esFuerza) || fzH.has(f);
    // Fuerza cambiada por otra actividad: ✓ si es suficiente ejercicio, ◐ si se queda corta.
    // Cumplido = lo que tocaba está hecho (la carrera, si había; la fuerza o su cambio suficiente, si había).
    const fzPlan = rows.some(esFuerza);
    const hecho = (run || fz) && (!run || runH.has(f)) && (!fzPlan || fzC.has(f)) && (run ? runH.has(f) : fzH.has(f));
    const parcial = !hecho && fzH.has(f) && !(run && !runH.has(f) && !fzPlan);
    const k = run ? 'run' : fz ? 'fuerza' : '';
    return `<button class="sd ${f === hoy ? 'hoy' : ''} ${f < hoy ? 'pasado' : ''} ${k}" data-sd="${f}" data-k="${k}">
      <span>${l}</span><i>${run ? MINI.run : ''}${fz ? MINI.fuerza : ''}${!run && !fz ? '·' : ''}</i><em class="${parcial ? 'parcial' : ''}">${hecho ? '✓' : parcial ? '◐' : ''}</em></button>`;
  }).join('')}</div>`;
}
function bindSemana(hoy) {
  $$('[data-sd]').forEach(b => b.addEventListener('click', ev => {
    const f = b.dataset.sd, k = b.dataset.k;
    if (k === 'fuerza') { fuerzaSel = f; if (seccion !== 'fuerza') irA('fuerza', 'left'); else render(); return; }
    if (k !== 'run') return;
    const hecho = filasDe('entrenos', f).at(-1);
    if (seccion !== 'run') { runTab = 'resumen'; irA('run', 'right'); }
    if (hecho) return inmersion(hecho, ev);
    const pend = pendRun(hoy), idx = pend.findIndex(x => x.fecha === f);
    if (idx >= 0) abrirProximas(pend.map((x, i) => tarjetaHTML(x, i, hoy)).join(''), pend.length, ev, idx);
  }));
}

// ---------- Fuerza ----------
let fuerzaSel = null;
function rutinas() {
  return [...(D.rutinas?.text || '').matchAll(/^## (.+)$/gm)].map(m => m[1].trim()).filter(n => !n.startsWith('<'));
}
// Pestaña Fuerza con la misma estructura que Running:
//  semana · logro del día (rutina o actividad de Strava) · análisis (qué ganas / qué pierdes) · próximas sesiones en tarjeta
//  · entrenar con temporizador · otra actividad (Strava) · mis rutinas · historial.
// Día que se muestra: el elegido en la semana; si no, lo último hecho hasta 12 h antes de la siguiente sesión de fuerza.
function diaFuerzaVer(hoy, fz) {
  if (fuerzaSel) return fuerzaSel;
  const ult = fz.filter(s => !pendienteFz(s) && s.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1);
  if (!ult) return hoy;
  const cubre = fechaPlanFz(ult) > ult.fecha ? fechaPlanFz(ult) : ult.fecha;   // si sustituye a la del día siguiente, esa ya está hecha
  return ult.fecha === hoy || vigente(cubre, planRows().filter(esFuerza)) ? ult.fecha : hoy;
}
// Resumen de un día: actividad principal (la que cuenta como la fuerza) y minutos de esa misma actividad.
function logroFuerza(fz, d) {
  const delDia = fz.filter(s => !pendienteFz(s) && (s.fecha === d || s.sustituye === d));
  if (!delDia.length) return null;
  const vals = delDia.map(s => ({ s, v: valorarFz(s) }));
  const prin = vals.find(x => ['prevista', 'cumple'].includes(x.v.estado)) || vals[0];
  const igual = delDia.filter(s => s.fecha === prin.s.fecha && s.rutina === prin.s.rutina);
  return { ...prin, min: igual.reduce((a, s) => a + num(s.duracion_min), 0), n: igual.length, filas: delDia };
}
function renderFuerza(hoy) {
  const plan = planRows(), fz = fzRows(), pend = porClasificar(), hechas = fzOk();
  const dVer = diaFuerzaVer(hoy, fz), lg = logroFuerza(fz, dVer);
  const prox = plan.filter(x => esFuerza(x) && (x.fecha > hoy || (x.fecha === hoy && !hechas.has(hoy)))).slice(0, 12);
  const sel = (fuerzaSel && plan.find(x => x.fecha === fuerzaSel && esFuerza(x) && !hechas.has(x.fecha))) || prox[0];
  // Si la sesión es por tiempo (core), el contador se abre ya programado con ella.
  const porTiempo = sel && /\brondas?\b/.test(norm(sel.detalle));
  const cambio = lg && lg.v.estado !== 'prevista';
  const tarjetas = () => prox.map((x, i) => tarjetaHTML({ ...x, sesion: x.sesion.replace(/^descanso \+ /, '') }, i, hoy)).join('');
  const sig = prox[0];
  const cuando = f => f === hoy ? 'Hoy' : f === addDays(hoy, 1) ? 'Mañana' : DIAS_LARGOS[dow(f)];
  $('#v-fuerza').innerHTML = `
    ${semanaHTML(hoy)}
    ${lg ? `<button class="logro fz-logro ${cambio ? 'fz-otra' : ''}" id="fz-logro">
        <span class="logro-tag">${ICO.medalla}${tagLogro(dVer, hoy)}</span>
        <span class="sym big">${cambio ? ICO.balon : MINI.fuerza}</span>
        <b class="logro-km cap" style="font-size:38px">${esc(lg.s.rutina)}</b>
        <span class="tap-hint">Toca para ver análisis</span></button>` : ''}
    ${lg && sig ? `<button class="btn-negro prox-card fz" id="fz-prox">
        <span class="bn-sym">${SIMBOLO.fuerza}</span>
        <span class="grow"><b class="sec-txt">Próximas sesiones</b></span>
        <span class="bn-arrow">›</span></button>`
      : sel ? `<p class="sec-title">${sel.fecha === hoy ? 'Hoy' : 'Próxima sesión de fuerza'}</p>
        <div class="rueda fz-una" id="rueda">${tarjetaHTML({ ...sel, sesion: sel.sesion.replace(/^descanso \+ /, '') }, 0, hoy)}</div>
        ${prox.length > 1 ? `<button class="btn-negro prox-card fz" id="fz-prox">
        <span class="bn-sym">${SIMBOLO.fuerza}</span>
        <span class="grow"><b class="sec-txt">Próximas sesiones</b></span>
        <span class="bn-arrow">›</span></button>` : ''}`
      : '<div class="empty card">Sin sesiones de fuerza en el plan.</div>'}
    <button class="btn-negro tb-acceso" id="btn-tabata"><span class="bn-sym">${ICO.play}</span><span class="grow"><b>Comienza tu entrenamiento</b></span><span class="bn-arrow">›</span></button>
    <button class="btn-negro" id="btn-otras"><span class="bn-sym strava-sym">${ICON_STRAVA}</span>
      <span class="grow"><b>Otra actividad</b><small>${pend.length ? `${pend.length} por clasificar · ` : ''}Fuerza y deportes desde Strava</small></span><span class="bn-arrow">›</span></button>
    <div class="fz-botones">
      <button class="btn-negro fz-b" id="btn-rutinas"><span class="bn-sym">${SIMBOLO.fuerza}</span><b>Mis rutinas</b></button>
      <button class="btn-negro fz-b" id="btn-historial"><span class="bn-sym">${ic('calendario')}</span><b>Historial</b></button>
    </div>`;
  bindSemana(hoy);
  $('#fz-logro')?.addEventListener('click', ev => verLogroFuerza(ev, lg, dVer));
  $('#fz-prox')?.addEventListener('click', ev => abrirProximas(tarjetas(), prox.length, ev, 0, 'prox-fz'));
  $('#btn-tabata').addEventListener('click', ev => porTiempo ? abrirTabata(ev, presetDesdeDetalle(sel.sesion, sel.detalle)) : abrirTabata(ev));
  $('#btn-otras').addEventListener('click', () => verOtras());
  $('#btn-rutinas').addEventListener('click', ev => verRutinas(ev));
  $('#btn-historial').addEventListener('click', ev => verHistorialFuerza(ev, fz));
  $$('#rueda .next').forEach(c => { c.classList.add('pos0'); c.addEventListener('click', () => c.classList.toggle('flipped')); });
}
// Al pulsar el logro: inmersión (la animación de círculo de la app) con el análisis del intercambio tal cual
// (en lugar de qué · si cumple · carga · ganas · pierdes · ojo · reclasificar). Si fue la rutina prevista, su resumen.
function verLogroFuerza(ev, lg, d) {
  const v = lg.v, cambio = v.estado !== 'prevista';
  const cerrar = abrirCapa(ev, 'im-fz', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${cambio ? ICO.balon : SIMBOLO.fuerza}</span><b class="im-km cap" style="font-size:40px">${esc(lg.s.rutina)}</b>
        <span class="im-sub">${DIAS_LARGOS[dow(d)]} ${diaMes(d)} · ${lg.min}'${lg.n > 1 ? ` en ${lg.n} sesiones` : ''}${lg.s.fc_media ? ` · ${esc(lg.s.fc_media)} ppm` : ''}${lg.s.rpe ? ` · RPE ${esc(lg.s.rpe)}` : ''}</span></div>
      ${cambio ? cambioHTML(lg.s, v) : `<section class="im-sec ok"><h4>${ic('check')} Fuerza completada</h4>
        <div class="im-item">${ic('check')}<span>${esc(lg.s.duracion_min)}'${lg.s.rpe ? ` · RPE ${esc(lg.s.rpe)}` : ''}${lg.s.notas ? ` · ${esc(lg.s.notas)}` : ''}</span></div></section>`}
    </div>`);
  $('#cb-reclas')?.addEventListener('click', () => { cerrar(); pantallaClasificar(lg.s, 1); });
}
// Análisis de una sesión recién guardada: se valora frente al plan (RG.valorarSesion, al instante y sin IA) y se abre el resultado;
// si es de hoy, antes se celebra. La espera es solo la de la animación.
let analizandoFz = false;
async function analizarFuerza(s) {
  const nueva = s.fecha === ahora().fecha && !celebrados.has(refFz(s));
  if (nueva) marcarCelebrado(refFz(s));                     // la celebración va después del análisis, no al repintar
  analizandoFz = true;
  if (seccion !== 'fuerza') irA('fuerza', 'left'); else render();
  const ca = cargaApex('levanta', 'Analizando', { sub: 'Vamos…', cancelar: true });
  try { await conCancel(dormir(3000), ca.senal); await ca.fin(true, 'Analizado'); }
  catch { analizandoFz = false; return; }
  analizandoFz = false;
  const lg = logroFuerza(fzRows(), s.fecha), abrir = () => lg && verLogroFuerza(null, lg, s.fecha);
  if (nueva) celebrarFuerza(s, abrir); else abrir();
}
// Otra actividad: solo por Strava (como el running). Estado de la conexión, actividades llegadas y sincronizar ahora.
function verOtras() {
  abrirSheet();
  const todas = csv('fuerza').rows.filter(r => String(r.fuente || '').startsWith('strava')).reverse().slice(0, 15);
  const esFz = x => RG.esRutina(x.rutina) || valorarFz(x).estado === 'prevista';
  const ETQ = { strava: ['st', 'por clasificar'], 'strava-ok': ['', 'clasificada'], 'strava-descartada': ['', 'descartada'] };
  $('#sheet-title').textContent = 'Otra actividad';
  $('#sheet-body').innerHTML = `<div class="card strava">
      <div class="strava-head"><a class="strava-logo" href="https://www.strava.com/dashboard" target="_blank" rel="noopener">${ICON_STRAVA}</a>
        <div><b>Strava conectado</b><span class="muted">Fuerza, fútbol, pádel… llegan solos cada 3 h</span></div>
        <i class="st-dot big on"></i></div>
      <button class="btn strava-btn" id="st-sync">${ICON_STRAVA} Sincronizar ahora</button>
      <div class="stat-row">
        <div><span>Recibidas</span><b>${csv('fuerza').rows.filter(r => String(r.fuente || '').startsWith('strava')).length}</b></div>
        <div><span>Por clasificar</span><b>${porClasificar().length}</b></div>
        <div><span>Comprobado</span><b id="st-run">—</b></div>
      </div>
      ${todas.length ? `<div class="st-list">${todas.map((x, i) => {
        const [cls, txt] = pendienteFz(x) ? ETQ.strava : x.fuente === 'strava-descartada' ? ETQ[x.fuente] : esFz(x) ? ['', 'fuerza ✓'] : ETQ['strava-ok'];
        return `<button class="item as-btn" data-ot="${i}">
          <span class="date mini-date"><small>${DIAS[dow(x.fecha)]}</small><b>${+x.fecha.slice(8)}</b></span>
          <span class="grow"><b class="cap">${esc(x.rutina)}</b> · ${esc(x.duracion_min)}'<br><small class="muted">${x.fc_media ? `FC ${esc(x.fc_media)}/${esc(x.fc_max || '?')}` : 'sin pulso'}${x.esfuerzo_rel ? ` · esfuerzo ${esc(x.esfuerzo_rel)}` : ''}</small></span>
          <span class="tag ${cls}">${txt}</span></button>`;
      }).join('')}</div>` : '<p class="muted">Aún no ha llegado ninguna actividad que no sea running.</p>'}
      <p class="muted">Graba la sesión con el reloj. La fuerza cuenta como la rutina que tocaba; si Strava no dice qué era, te pediré clasificarla.</p>
    </div>`;
  $$('[data-ot]').forEach(b => b.addEventListener('click', () => { const x = todas[+b.dataset.ot]; if (x.fuente === 'strava-descartada') return; cerrarSheet(); pantallaClasificar(x, 1); }));
  ultimaSyncStrava();
  $('#st-sync').addEventListener('click', sincronizarStrava);
}
// Comparten Running y Fuerza: última comprobación y sincronización bajo demanda (lanza el sync de GitHub Actions).
function ultimaSyncStrava() {
  repoApi('actions/workflows/strava-sync.yml/runs?per_page=1').then(async res => {
    if (!res.ok) return;
    const run = (await res.json()).workflow_runs?.[0]; if (!run || !$('#st-run')) return;
    const min = Math.round((Date.now() - new Date(run.updated_at)) / 60000);
    $('#st-run').textContent = run.conclusion && run.conclusion !== 'success' ? 'error' : min < 60 ? `${min} min` : `${Math.round(min / 60)} h`;
  }).catch(() => {});
}
// Sincronización bajo demanda con barra de progreso naranja. Lanza el sync de GitHub Actions, sigue sus pasos reales
// (en cola → preparando → importando de Strava → guardando), recarga los datos SIN recargar la página y enseña lo nuevo:
// animación completa del logro y, al terminar, la actividad analizada en el centro de la pantalla.
let syncEnCurso = false;
let abrirTrasCelebrar = null;   // ref de la carrera recién sincronizada: tras su celebración se abre analizada
const PASOS_SYNC = [[/checkout|set up|setup|node|token|recuperar/i, 'Preparando la conexión'], [/sincronizar/i, 'Importando de Strava'], [/guardar|commit|push|post/i, 'Guardando tus actividades']];
// ---------- Pantallas de carga APEX (una animación por sección, con la tipografía del logo) ----------
// El monigote blanco es siempre el protagonista, sobre caja negra y en el centro de la pantalla.
// Nutrición: en primer plano y de frente se come lo que toca según la comida (CA_COMIDAS); al analizar ('lupa'), de espaldas y pegado a la lupa.
// Running: calienta mientras guarda o sincroniza ('calienta') y corre con estela mientras analiza ('corre'); al terminar, sale de la pantalla.
// Fuerza: monta discos en la barra mientras guarda o sincroniza ('monta') y la levanta con mucho esfuerzo mientras analiza ('levanta'); solo al terminar la sube por encima de la cabeza.
// cargaApex(tipo, titulo, { sub, pct, libre, cancelar, comida, foto, datos }) → { set(pct, sub), sub(txt), fin(ok, final) → Promise, senal, escribir() }.
// cancelar: muestra el botón y corta la tarea con «senal»; escribir() lo retira cuando ya se está guardando.
// Sin set() avanza solo (curva asintótica hasta ~92 %); con set() muestra el progreso real (p. ej. el sync de GitHub).
// Comidas vistas de frente en un cuadro de 100×100. come = lo que desaparece · resto = lo que queda (hueso, corazón, envoltorio) · manos = por dónde se agarra · boc = altura hasta la que llega cada bocado, de arriba abajo; el último se lo acaba.
const CA_COMIDAS = {
  tostada: { manos: [[7, 76], [93, 76]], boc: [29, 47, 66], come: `<path fill="#a85e24" d="M11 38C3 18 25 7 50 7S97 18 89 38C87 45 85 47 85 54V86Q85 95 76 95H24Q15 95 15 86V54C15 47 13 45 11 38Z"/>
    <path fill="#f6d08a" d="M20 37C13 22 31 15 50 15S87 22 80 37C78 44 77 47 77 54V81Q77 87 71 87H29Q23 87 23 81V54C23 47 22 44 20 37Z"/><g fill="#e3ab5c"><circle cx="34" cy="34" r="2"/><circle cx="66" cy="30" r="2"/><circle cx="37" cy="70" r="2"/><circle cx="65" cy="74" r="2"/></g><rect x="37" y="42" width="27" height="23" rx="5" fill="#fff3b8" transform="rotate(-10 50 53)"/><path d="M42 48L56 45" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` },
  pollo: { manos: [[37, 101], [64, 97]], boc: [10, 26, 43], resto: '<g stroke="#fbf1df" fill="#fbf1df"><path d="M50 24V114" stroke-width="13" stroke-linecap="round"/><circle cx="41" cy="121" r="10"/><circle cx="59" cy="121" r="10"/></g>',
    come: '<path fill="#b85f22" d="M46 -10C18 -10 4 12 12 33C18 48 36 52 41 68Q50 74 59 68C64 54 84 48 89 29C95 6 74 -10 46 -10Z"/><path fill="#d8843c" d="M46 -4C26 -3 14 12 20 30C24 41 38 46 44 58C36 38 32 14 46 -4Z"/><path d="M27 16C29 9 33 5 39 3" fill="none" stroke="#ffd9a3" stroke-width="5" stroke-linecap="round"/>' },
  manzana: { manos: [[9, 66], [91, 66]], boc: [47, 62, 78], resto: '<path fill="#d3e3ff" stroke="#6f9ff0" stroke-width="2" d="M40 30C45 48 45 76 39 95Q50 101 61 95C55 76 55 48 60 30Q50 37 40 30Z"/><ellipse cx="47" cy="62" rx="2.4" ry="4" fill="#1e3a8a"/><ellipse cx="54" cy="66" rx="2.4" ry="4" fill="#1e3a8a"/><path d="M50 31C50 21 52 14 57 8" fill="none" stroke="#9cc3ff" stroke-width="4.5" stroke-linecap="round"/><path fill="#22b8ff" d="M56 18C61 6 74 4 79 8C74 18 63 20 56 18Z"/>',
    come: '<path fill="#2f7bff" d="M50 30C37 21 13 23 9 46C5 69 19 95 35 101C42 103 46 100 50 99C54 100 58 103 65 101C81 95 95 69 91 46C87 23 63 21 50 30Z"/><path fill="#1f5fd8" d="M91 46C95 69 81 95 65 101C58 103 54 100 50 99C74 94 84 68 80 32C86 35 90 40 91 46Z"/><path d="M20 50C20 41 25 35 32 34" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round"/>' },
  hamburguesa: { manos: [[3, 62], [97, 62]], boc: [27, 45, 64], come: `<path d="M8 80H92V84Q92 96 78 96H22Q8 96 8 84Z" fill="#d28a38"/><rect x="5" y="66" width="90" height="17" rx="8" fill="#5f3219"/>
    <path fill="#ffc83d" d="M7 60H93L80 73L67 62H7Z"/><rect x="8" y="54" width="84" height="8" rx="4" fill="#e5483b"/><path fill="none" stroke="#57c255" stroke-width="7" stroke-linecap="round" d="M8 52q7 7 14 0t14 0 14 0 14 0 14 0 14 0"/>
    <path fill="#e39c45" d="M7 48C7 18 28 5 50 5S93 18 93 48Z"/><path d="M19 34C22 23 30 17 39 14" fill="none" stroke="#ffd596" stroke-width="5" stroke-linecap="round"/><g fill="#fff3d6"><ellipse cx="47" cy="16" rx="3.4" ry="2.2"/><ellipse cx="64" cy="20" rx="3.4" ry="2.2"/><ellipse cx="55" cy="30" rx="3.4" ry="2.2"/><ellipse cx="75" cy="34" rx="3.4" ry="2.2"/><ellipse cx="37" cy="33" rx="3.4" ry="2.2"/></g>` },
  barrita: { manos: [[35, 82], [66, 86]], boc: [11, 27, 43], encima: true, come: '<rect x="30" y="-4" width="40" height="80" rx="8" fill="#7d4a27"/><path d="M36 2V60" stroke="#a56a3c" stroke-width="4" stroke-linecap="round"/><g fill="#edcb92"><circle cx="45" cy="8" r="3.6"/><circle cx="60" cy="17" r="4"/><circle cx="46" cy="28" r="3.8"/><circle cx="61" cy="38" r="3.6"/><circle cx="47" cy="46" r="3.6"/><circle cx="62" cy="3" r="2.8"/></g>',
    resto: '<path fill="#2f7bff" d="M27 54L32 48L38 54L44 48L50 54L56 48L62 54L68 48L73 54V104L68 98L62 104L56 98L50 104L44 98L38 104L32 98L27 104Z"/><path fill="#5b98ff" d="M31 56H37V96H31Z"/><path fill="#fff" d="M54 58L42 78H50L46 93L60 73H52Z"/>' },
};
const CA_PLATO = { desayuno: 'tostada', almuerzo: 'pollo', comida: 'pollo', merienda: 'manzana', cena: 'hamburguesa', snack: 'barrita' };
// Brazo o pierna de dos tramos: punto del codo entre a y b (l = largo de cada tramo, s = lado hacia el que dobla).
const caCodo = ([ax, ay], [bx, by], l, s = 1) => {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, l * l - d * d / 4));
  return [(ax + bx) / 2 - dy / d * h * s, (ay + by) / 2 + dx / d * h * s];
};
// Extremidad del monigote en primer plano: trazo grueso blanco con borde oscuro, para que se distinga sobre el cuerpo.
const caMiembro = (g, ...p) => { const d = 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L'); return `<path class="ca-bo" stroke-width="${g + 6}" d="${d}"/><path class="ca-bl" stroke-width="${g}" d="${d}"/>`; };
// --- Monigote de cuerpo entero (running) ---
// Postura: an = medio ancho de hombros · inc = inclinación del tronco · br/pi = [izq, der] con ángulos [tramo 1, tramo 2] en grados
// (0 = hacia abajo, + = hacia la derecha de la pantalla) · y = altura extra (saltos).
const caPunto = ([x, y], g, l) => [x + Math.sin(g * Math.PI / 180) * l, y + Math.cos(g * Math.PI / 180) * l];
function caHuesos(P, cx, suelo) {
  const lado = s => [cx + s * P.an * 0.5, 0], pi = P.pi.map(([a, b], i) => { const c = lado(i ? 1 : -1), r = caPunto(c, a, 46); return [c, r, caPunto(r, b, 44)]; });
  const base = suelo != null ? suelo - (P.fijo ?? Math.max(pi[0][2][1], pi[1][2][1])) - P.y : 0;
  pi.forEach(l => l.forEach(p => { p[1] += base; }));
  const cad = [cx, base], pecho = caPunto(cad, 180 - P.inc, 62), cuello = caPunto(cad, 180 - P.inc, 72), cab = caPunto(cad, 180 - P.inc * 0.8, 96);
  const br = P.br.map(([a, b], i) => { const h = [pecho[0] + (i ? 1 : -1) * P.an, pecho[1]], c = caPunto(h, a, 36); return [h, c, caPunto(c, b, 34)]; });
  if (P.manos) br.forEach((b, i) => { b[2] = P.manos[i]; b[1] = caCodo(b[0], P.manos[i], 37, P.codo[i]); });               // manos en un punto fijo (discos, barra)
  if (P.agarra) br[0] = [br[0][0], caCodo(br[0][0], pi[0][2], 37, -1), pi[0][2]];      // la mano sujeta el pie (cuádriceps)
  return { pi, br, cad, pecho, cuello, cab };
}
function caCuerpo(P, cx, suelo, sombra) {
  const h = caHuesos(P, cx, suelo), d = pts => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  if (sombra) return `<path d="${d(h.pi[0])}${d(h.pi[1])}${d(h.br[0])}${d(h.br[1])}"/><path stroke-width="24" d="${d([h.pecho, h.cad])}"/><circle cx="${h.cab[0].toFixed(1)}" cy="${h.cab[1].toFixed(1)}" r="18"/>`;
  const zap = ([, r, p]) => { const v = P.an > 12 ? [Math.sign(p[0] - cx) * 7, 1] : caPunto([0, 0], Math.atan2(p[0] - r[0], p[1] - r[1]) * 180 / Math.PI + 90, 11); return `<path class="ca-bo" stroke-width="17" d="${d([p, [p[0] + v[0], p[1] + v[1]]])}"/><path class="ca-zap" stroke-width="11" d="${d([p, [p[0] + v[0], p[1] + v[1]]])}"/>`; };
  const pierna = i => caMiembro(15, ...h.pi[i]) + zap(h.pi[i]), brazo = i => caMiembro(13, ...h.br[i]);
  const hom = [[h.pecho[0] - P.an * 0.72, h.pecho[1] + 3], [h.pecho[0] + P.an * 0.72, h.pecho[1] + 3]], cd = [[h.cad[0] + P.an * 0.45, h.cad[1] - 3], [h.cad[0] - P.an * 0.45, h.cad[1] - 3]];
  const tronco = `<path class="ca-bo" stroke-width="26" d="${d([...hom, ...cd])}Z"/><path class="ca-bl" stroke-width="20" style="fill:#fff" d="${d([...hom, ...cd])}Z"/>`;
  const cabeza = caMiembro(11, h.pecho, h.cuello) + `<circle class="ca-bola" cx="${h.cab[0].toFixed(1)}" cy="${h.cab[1].toFixed(1)}" r="19"/>`;
  // De perfil, el lado izquierdo queda detrás (más apagado) salvo cuando agarra el pie.
  return P.an > 12 ? pierna(0) + pierna(1) + cabeza + tronco + brazo(0) + brazo(1)
    : `<g class="ca-lejos">${brazo(P.agarra ? 1 : 0)}${pierna(P.agarra ? 1 : 0)}</g>${cabeza}${tronco}${pierna(P.agarra ? 0 : 1)}${brazo(P.agarra ? 0 : 1)}`;
}
// Calentamiento: [segundos, postura según el tiempo]. Las posturas se enlazan suavizando cada ángulo.
const CA_CALIENTA = [
  [3.2, s => { const k = (1 - Math.cos(s * 6.6)) / 2, l = (a, b) => a + (b - a) * k; return { an: 21, inc: 0, y: 13 * Math.sin(Math.PI * k), br: [[l(-14, -148), l(-6, -168)], [l(14, 148), l(6, 168)]], pi: [[l(-3, -25), l(-1, -22)], [l(3, 25), l(1, 22)]] }; }],                 // saltos de tijera
  [3, s => { const a = Math.sin(s * 5.6), u = Math.max(0, a), v = Math.max(0, -a); return { an: 7, inc: 3, y: 0, br: [[-30 + 75 * u, 60 + 60 * u], [-30 + 75 * v, 60 + 60 * v]], pi: [[88 * v, -4 * v], [88 * u, -4 * u]] }; }],          // rodillas arriba
  [2.8, s => ({ an: 7, inc: 4, y: 0, agarra: true, br: [[-30, -40], [78 + 4 * Math.sin(s * 3), 88 + 6 * Math.sin(s * 3)]], pi: [[-10, -158 + 4 * Math.sin(s * 3)], [2, 0]] })],                                                               // estira cuádriceps
  [2.8, s => { const b = 3 * Math.sin(s * 4); return { an: 7, inc: 58 + b, y: 0, br: [[34, 30], [40 + b, 36 + b]], pi: [[16, -22], [38, 38]] }; }],                                                                                             // estira isquios
];
// Zancada de perfil hacia la derecha en la fase f.
const caZancada = f => {
  const pierna = g => { const m = 12 + 40 * Math.sin(g); return [m, m - 14 - 88 * Math.max(0, Math.cos(g + 0.35)) ** 1.4]; };
  const brazo = g => { const a = -6 - 44 * Math.sin(g); return [a, a + 84]; };
  return { an: 6, inc: 13, y: 7 * Math.abs(Math.cos(f)), fijo: 84, pi: [pierna(f + Math.PI), pierna(f)], br: [brazo(f + Math.PI), brazo(f)] };
};
// Texto escrito a mano → renglones para la animación de análisis.
const caRenglones = t => {
  const out = [];
  for (const parte of String(t).split(/\n|,|;/).map(x => x.trim()).filter(Boolean)) {
    let l = '';
    for (const w of parte.split(/\s+/)) { if (l && (l + ' ' + w).length > 25) { out.push([l, !out.length || out.nueva]); out.nueva = false; l = w; } else l = l ? l + ' ' + w : w; }
    out.push([l, out.nueva !== false]); out.nueva = true;
  }
  return out.slice(0, 7);
};
// Disco de la barra visto de canto (centro x, y · alto · tono). Los de la pila y los de la barra son los mismos.
const CA_DISCOS = [[100, '#6d3fd0'], [88, '#8b5cf6'], [74, '#a68bd8'], [60, '#d8cbf5']];
const caDisco = (x, y, h, color, g = 15) => `<rect x="${(x - g / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${g}" height="${h}" rx="5" fill="${color}" stroke="#0c0d10" stroke-width="2.5"/><rect x="${(x - g / 2 + 3).toFixed(1)}" y="${(y - h / 2 + 7).toFixed(1)}" width="2.6" height="${h - 14}" rx="1.3" fill="#fff" opacity=".35"/>`;
const CA_ANIMO = ['Vamos…', '¡Aguanta!', 'Un poco más…', '¡Empuja!', 'Casi…'];
const letrasApex = t => [...t].map((c, i) => `<i style="animation-delay:${(i * 0.05).toFixed(2)}s">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('');
// Luces del monigote: cabeza redondeada y cuerpo con un poco de volumen.
const CA_LUZ = '<radialGradient id="ca-luz" cx=".38" cy=".3" r=".8"><stop offset=".35" stop-color="#fff"/><stop offset="1" stop-color="#c3cbdb"/></radialGradient><linearGradient id="ca-luz2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#aeb7ca"/></linearGradient>';
function cargaApex(tipo, titulo, { sub = '', pct = false, libre = false, cancelar = false, comida = '', foto = '', datos = '' } = {}) {
  const plt = CA_COMIDAS[CA_PLATO[comida] || 'manzana'], boc = [...plt.boc, 145];
  $('#carga-apex')?.remove();
  const el = document.createElement('div');
  el.id = 'carga-apex'; el.className = `carga-apex ca-${tipo}${libre ? ' libre' : ''}`;
  const escena = {
    nutri: `<defs><mask id="ca-mask" maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140"><rect x="-20" y="-20" width="140" height="140" fill="#fff"/>
        ${boc.map((y, i) => `<g data-b="${i}" fill="#000" visibility="hidden"><circle cx="50" cy="${y - 66}" r="60"/>${i === boc.length - 1 ? '<rect x="-20" y="-20" width="140" height="140"/>' : [-56, -34, -12, 12, 34, 56].map(g => `<circle cx="${(50 + 59 * Math.sin(g * Math.PI / 180)).toFixed(1)}" cy="${(y - 66 + 59 * Math.cos(g * Math.PI / 180)).toFixed(1)}" r="12"/>`).join('')}</g>`).join('')}</mask>${CA_LUZ}</defs>
      <path class="ca-tronco" d="M34 250C36 200 72 178 122 170V150H178V170C228 178 264 200 266 250Z"/>
      <g class="ca-cab"><circle class="ca-bola" cx="150" cy="86" r="54"/><g class="ca-ojos"><ellipse cx="130" cy="78" rx="5.5" ry="8"/><ellipse cx="170" cy="78" rx="5.5" ry="8"/></g><g class="ca-boca"></g></g>
      <g class="ca-plato">${plt.resto && !plt.encima ? plt.resto : ''}<g mask="url(#ca-mask)">${plt.come}</g>${plt.encima ? plt.resto : ''}</g><g class="ca-brazos"></g>`,
    lupa: `<defs><clipPath id="ca-marco"><rect width="300" height="225" rx="18"/></clipPath><clipPath id="ca-lente"><circle r="68"/></clipPath>${CA_LUZ}
        <linearGradient id="ca-brillo"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <g id="ca-lienzo"><rect width="300" height="225" fill="#1b1e26"/>${foto ? `<image href="${esc(foto)}" width="300" height="225" preserveAspectRatio="xMidYMid slice"/>`
          : caRenglones(datos).map(([l, nueva], i) => `${nueva ? `<circle cx="24" cy="${31 + i * 27}" r="3.5" fill="#2f7bff"/>` : ''}<text x="38" y="${37 + i * 27}" fill="#eef2fb" font-size="17" font-weight="600">${esc(l)}</text>`).join('')}</g></defs>
      <g clip-path="url(#ca-marco)"><use href="#ca-lienzo"/><rect width="300" height="225" fill="#000" opacity="${foto ? 0.3 : 0}"/>
        <g class="ca-todo"><g class="ca-lupa"><g clip-path="url(#ca-lente)"><g class="ca-aumento"><use href="#ca-lienzo"/></g><rect class="ca-destello" x="-22" y="-90" width="44" height="180" fill="url(#ca-brillo)"/></g>
            <path class="ca-mango" d="M50 54L78 85"/><circle class="ca-aro" r="68"/><path class="ca-reflejo" d="M-50 -18A53 53 0 0 1 -18 -50"/></g>
          <g class="ca-cuerpo"><path class="ca-tronco" d="M28 262C30 206 70 184 120 176V150H180V176C230 184 270 206 272 262Z"/></g><g class="ca-brazos"></g><g class="ca-cab"><circle class="ca-bola" cx="150" cy="122" r="50"/></g></g></g>`,
    calienta: `<defs>${CA_LUZ}</defs><ellipse class="ca-sombra" cx="150" cy="229" rx="62" ry="7"/><g class="ca-figura"></g>`,
    corre: `<defs>${CA_LUZ}<clipPath id="ca-caja"><rect x="-14" y="0" width="328" height="240"/></clipPath><linearGradient id="ca-vel"><stop offset="0" stop-color="#fc4c02" stop-opacity="0"/><stop offset="1" stop-color="#ff7a2e"/></linearGradient></defs>
      <g class="ca-piso"><path d="M-10 231H310"/></g><g class="ca-rayas" clip-path="url(#ca-caja)">${[[52, 7, 0.9], [84, 12, 1.25], [118, 6, 1.05], [146, 10, 1.4], [178, 6, 0.95], [205, 8, 1.2]].map(([y, h, v]) => `<rect data-v="${v}" y="${y}" width="120" height="${h}" rx="${h / 2}" fill="url(#ca-vel)"/>`).join('')}</g>
      <g class="ca-huye"><g class="ca-eco" opacity=".16"></g><g class="ca-eco" opacity=".3"></g><g class="ca-eco" opacity=".5"></g><g class="ca-figura"></g></g>`,
    monta: `<defs>${CA_LUZ}<clipPath id="ca-caja"><rect x="-14" y="-10" width="328" height="250"/></clipPath></defs><g clip-path="url(#ca-caja)"><path class="ca-suelo" d="M-10 224H312"/><g class="ca-pila"></g><g class="ca-rack"></g><g class="ca-figura"></g><g class="ca-frente"></g></g>`,
    levanta: `<defs>${CA_LUZ}</defs><path class="ca-suelo" d="M6 226H294"/><g transform="translate(30 45) scale(.8)"><g class="ca-figura"></g><g class="ca-hierro"></g>
      <g class="ca-cara"></g><g class="ca-sudor"><ellipse cx="-25" cy="-6" rx="2.6" ry="4.2"/><ellipse cx="25" cy="-10" rx="2.6" ry="4.2"/></g></g>`,
  }[tipo];
  el.innerHTML = `<div class="ca-caja"><svg class="ca-svg" viewBox="${{ nutri: '0 0 300 232', lupa: '0 0 300 225', calienta: '0 0 300 240', corre: '0 0 300 240', monta: '0 0 300 236', levanta: '0 0 300 236' }[tipo]}">${escena}</svg>
    <b class="ca-tit">${letrasApex(titulo.toUpperCase())}<em>…</em></b>
    <span class="ca-sub"><span class="ca-txt">${esc(sub)}</span>${pct ? '<b class="ca-pct">0 %</b>' : ''}</span>${cancelar ? '<button class="ca-cancelar">Cancelar</button>' : ''}</div>`;
  document.body.appendChild(el);
  // El análisis puede tardar: tocar fuera aparta la animación y sigue por detrás.
  if (tipo === 'lupa') el.addEventListener('click', e => { if (e.target === el) el.classList.add('aparte'); });
  requestAnimationFrame(() => el.classList.add('on'));
  const q = s => el.querySelector(s), t0 = performance.now(), ctl = new AbortController();
  q('.ca-cancelar')?.addEventListener('click', () => { vibrar(); ctl.abort(); quitar(0); });
  let objetivo = 0, visto = 0, auto = true, acabando = false, final = null, vivo = true;   // final = instante del remate (fuerza)
  // --- dibujo por sección ---
  const bocados = [...el.querySelectorAll('#ca-mask [data-b]')], N = bocados.length;
  let comido = 0, antes = t0;   // bocados dados: van a su ritmo y el último se guarda para el final
  let postura = null, huida = null;   // calienta: postura suavizada · corre: instante en que sale de la pantalla
  const lerp = (a, b, k) => a + (b - a) * k;
  let subida = 0, desde = 0;   // levanta: 0 = suelo · 1 = hombros · 2 = por encima de la cabeza
  const dibuja = (p, ahora) => {   // el primer fotograma puede llevar una hora anterior a t0: el tiempo nunca es negativo
    const s = Math.max(0, ahora - t0) / 1000, dt = Math.max(0, Math.min(80, ahora - antes)); antes = ahora;
    const suave = k => { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); };
    if (tipo === 'nutri') {   // de frente: solo sube la comida a la boca y mastica
      comido = Math.min(acabando ? N : N - 1, comido + dt / (acabando ? 480 : 1000));
      const i = Math.min(N - 1, Math.floor(comido)), f = comido >= N ? 1 : comido - i, espera = comido >= N - 1 && !acabando;   // f: sube · 0,42 muerde · baja y mastica
      const cerca = espera || comido >= N ? 0 : f < 0.42 ? suave(f / 0.42) : 1 - suave((f - 0.42) / 0.4), fuera = comido >= N;
      bocados.forEach((g, k) => g.setAttribute('visibility', k < i || fuera || (k === i && f >= 0.42) ? 'visible' : 'hidden'));
      const K = 0.92, by = i < N - 1 ? boc[i] - 14 : 62, P = [150, lerp(180, 112 - (by - 50) * K, cerca)];
      q('.ca-plato').setAttribute('transform', `translate(${(P[0] - 50 * K).toFixed(1)} ${(P[1] - 50 * K).toFixed(1)}) scale(${K})`);
      const mastica = !cerca || f > 0.42 ? Math.sin(ahora / 85) : 0, abre = f < 0.42 && !espera && !fuera ? suave((cerca - 0.25) / 0.6) : 0;
      q('.ca-cab').setAttribute('transform', `translate(0 ${(3 * cerca + mastica * 0.6).toFixed(1)})`);
      q('.ca-ojos').setAttribute('transform', `translate(0 ${(78 + 3 * (1 - cerca)).toFixed(1)}) scale(1 ${s % 2.7 < 0.13 ? 0.12 : 1}) translate(0 -78)`);
      q('.ca-boca').innerHTML = abre > 0.03 ? `<ellipse class="ca-hueco" cx="150" cy="110" rx="${(9 + 7 * abre).toFixed(1)}" ry="${(2 + 12 * abre).toFixed(1)}"/>`
        : fuera && mastica > -2 && el.classList.contains('hecho') ? '<path class="ca-labio" d="M133 105Q150 122 167 105"/>' : `<path class="ca-labio" d="M140 110Q150 ${(112 + 4 * mastica).toFixed(1)} 160 110"/>`;
      q('.ca-brazos').innerHTML = plt.manos.map(([mx, my], j) => { const m = [P[0] + (mx - 50) * K, P[1] + (my - 50) * K], h = [j ? 246 : 54, 216], c = [j ? Math.max(m[0] + 40, 226 + 8 * cerca) : Math.min(m[0] - 40, 74 - 8 * cerca), 238 - 14 * cerca]; return caMiembro(25, h, c, m) + `<circle class="ca-bola" cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="15"/>`; }).join('');
    }
    if (tipo === 'lupa') {   // de espaldas, pegado a la lupa: se acerca y mira despacio a los lados
      const paso = [0, 1, 1, -1, -1, 0], u = Math.max(0, s - 1) / 1.15, n = Math.floor(u) % (paso.length - 1), mira = lerp(paso[n], paso[n + 1], suave((u % 1) * 1.25)), e = lerp(0.74, 1.04, suave(s / 1.3));
      const L = [174 + 34 * mira, 84 + 3 * Math.sin(s * 1.3)], Z = 1.55;
      q('.ca-todo').setAttribute('transform', `translate(150 232) scale(${e.toFixed(3)}) translate(-150 -232)`);
      q('.ca-lupa').setAttribute('transform', `translate(${L[0].toFixed(1)} ${L[1].toFixed(1)})`);
      q('.ca-aumento').setAttribute('transform', `scale(${Z}) translate(${(-L[0]).toFixed(1)} ${(-L[1]).toFixed(1)})`);
      q('.ca-destello').setAttribute('transform', `rotate(24) translate(${(-130 + ((s * 0.42) % 1) * 260).toFixed(1)} 0)`);
      q('.ca-cuerpo').setAttribute('transform', `translate(${(8 * mira).toFixed(1)} 0)`);
      q('.ca-cab').setAttribute('transform', `translate(${(20 * mira).toFixed(1)} ${(1.5 * Math.sin(s * 1.3)).toFixed(1)})`);
      const m = [L[0] + 74, L[1] + 81], h = [240 + 8 * mira, 218];
      q('.ca-brazos').innerHTML = caMiembro(27, h, caCodo(h, m, 42, -1), m) + `<circle class="ca-bola" cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="16"/>`;
    }
    if (tipo === 'calienta') {
      const total = CA_CALIENTA.reduce((a, x) => a + x[0], 0); let r = s % total, j = 0;
      while (r > CA_CALIENTA[j][0]) r -= CA_CALIENTA[j++][0];
      const D = CA_CALIENTA[j][1](r), k = 1 - Math.exp(-dt / (r < 0.45 ? 110 : 28)), va = (a, b) => (Array.isArray(b) ? b.map((x, n) => va(a[n], x)) : typeof b === 'number' ? a + (b - a) * k : b);
      postura = postura ? { an: va(postura.an, D.an), inc: va(postura.inc, D.inc), y: va(postura.y, D.y), br: va(postura.br, D.br), pi: va(postura.pi, D.pi), agarra: D.agarra && r > 0.4 } : D;
      q('.ca-figura').innerHTML = caCuerpo(postura, 150 - postura.inc * 0.55, 222);
      q('.ca-sombra').setAttribute('rx', (62 - postura.y * 1.5).toFixed(1));
    }
    if (tipo === 'corre') {
      const f = ahora / 105, k = huida == null ? 0 : Math.min(1, (ahora - huida) / 750);
      q('.ca-huye').setAttribute('transform', `translate(${(8 + 5 * Math.sin(s * 1.7) + 560 * k * k).toFixed(1)} 0)`);
      q('.ca-figura').innerHTML = caCuerpo(caZancada(f), 160, 222);
      el.querySelectorAll('.ca-eco').forEach((g, n) => { const a = 3 - n; g.innerHTML = caCuerpo(caZancada(f - a * 0.24), 160 - a * (15 + 14 * k), 222, true); });
      el.querySelectorAll('.ca-rayas rect').forEach((g, n) => { const v = +g.dataset.v; g.setAttribute('x', (300 - ((s * 330 * v + n * 97) % 460)).toFixed(1)); g.setAttribute('opacity', (0.75 * (1 - k)).toFixed(2)); });
      q('.ca-piso path').style.strokeDashoffset = (s * 330).toFixed(0);
    }
    if (tipo === 'monta') {   // coge un disco del suelo, lo sube y lo mete en la barra; con los cuatro puestos llega otra barra
      const T = 1.65, vuelta = CA_DISCOS.length * T + 1.1, r = s % vuelta, i = Math.min(CA_DISCOS.length, Math.floor(r / T)), f = i < CA_DISCOS.length ? (r % T) / T : 0;
      const cambio = i === CA_DISCOS.length ? (r - i * T) / 1.1 : 1, dx = cambio < 0.5 ? 230 * suave(cambio * 2) : 230 * (1 - suave(cambio * 2 - 1)), puestos = cambio < 0.5 ? CA_DISCOS.length : i % CA_DISCOS.length;
      const B = 122, hueco = k => 208 - k * 16.5, [alto, color] = CA_DISCOS[i % CA_DISCOS.length], y0 = 222 - alto / 2, X0 = 112;
      const baja = f < 0.2 ? suave(f / 0.2) : f < 0.46 ? 1 - suave((f - 0.24) / 0.22) : 0, mete = f < 0.46 ? 0 : f < 0.8 ? suave((f - 0.46) / 0.34) : 1 - suave((f - 0.8) / 0.2);
      const lleva = f >= 0.2 && f < 0.8 && i < CA_DISCOS.length, px = lerp(X0, hueco(i % CA_DISCOS.length), mete), py = lerp(B, y0, f < 0.2 ? 1 : baja);
      const m = lleva ? [px - 5, py + 4] : [px - 6, lerp(B + 6, y0, baja)], cx = px - 56 - 6 * baja, zan = 15 * Math.sin(mete * Math.PI * 2);
      const P = { an: 7, inc: 6 + 50 * baja, y: 0, br: [[0, 0], [0, 0]], pi: [[34 * baja - zan - 5, -30 * baja - zan * 0.6 - 5], [40 * baja + zan + 5, -24 * baja + zan * 0.6 + 2]], manos: [[m[0], m[1] - 13], m], codo: [-1, -1] };
      const enSuelo = CA_DISCOS.slice(puestos + (lleva || f >= 0.8 ? 1 : 0));
      q('.ca-pila').innerHTML = cambio < 1 && cambio < 0.5 ? '' : enSuelo.map(([h, c], k) => caDisco(X0 - k * 17 - (f >= 0.2 && i < 4 ? 17 * (1 - suave((f - 0.8) / 0.2)) : 0), 222 - h / 2, h, c)).reverse().join('');
      q('.ca-rack').innerHTML = `<g transform="translate(${dx.toFixed(1)} 0)"><path class="ca-poste" d="M262 224V${B + 10}M246 224H280"/><path class="ca-barra" stroke-width="9" d="M134 ${B}H330"/><path class="ca-barra" stroke-width="17" d="M222 ${B}H228"/>${CA_DISCOS.slice(0, puestos + (f >= 0.8 ? 1 : 0)).map(([h, c], k) => caDisco(hueco(k), B, h, c)).join('')}</g>`;
      q('.ca-figura').innerHTML = (lleva ? caDisco(px, py, alto, color) : '') + caCuerpo(P, cx, 222);
      q('.ca-frente').innerHTML = `<circle class="ca-bola" cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="8.5"/>`;
    }
    if (tipo === 'levanta') {
      let tiembla = 1, k = 0;
      if (final == null) {   // del suelo a los hombros y, desde ahí, intentos que se quedan a medias
        const a = Math.max(0, s - 1.75) % 2.3;
        subida = s < 0.45 ? 0 : s < 1.75 ? suave((s - 0.45) / 1.3) : 1 + 0.26 * (a < 1.7 ? suave(a / 1.7) : 1 - suave((a - 1.7) / 0.6)); desde = subida;
      } else {               // ¡por fin!
        k = Math.min(1, (ahora - final) / 620); subida = lerp(desde, 2, 1 - Math.pow(1 - k, 3)); tiembla = 1 - k;
      }
      const u1 = Math.min(1, subida), u2 = Math.max(0, subida - 1), jit = Math.sin(ahora / 27) * (0.6 + 1.1 * u2) * tiembla;
      const agacha = subida < 1 ? 1 - suave(u1 * 1.15) : 0.3 * (1 - u2) * (final == null ? 1 : 1 - k), hombro = 222 - (46 * Math.cos((10 + 56 * agacha) * Math.PI / 180) + 44 * Math.cos((10 + 12 * agacha) * Math.PI / 180)) - 62;
      const yb = (subida < 1 ? lerp(167, hombro + 4, u1) : lerp(hombro + 4, hombro - 64, u2)) + jit * 0.6;
      const codo = lerp(1, -1, suave((subida - 0.5) / 0.4));   // al recibir la barra en los hombros, los codos pasan por debajo
      const P = { an: 21, inc: 0, y: 0, br: [[0, 0], [0, 0]], pi: [[-10 - 56 * agacha, -10 + 22 * agacha], [10 + 56 * agacha, 10 - 22 * agacha]], manos: [[104 + jit, yb], [196 + jit, yb]], codo: [codo, -codo] };
      const h = caHuesos(P, 150 + jit * 0.5, 222), dobla = subida < 0.02 ? 0 : final != null && k >= 1 ? 7 * Math.cos((ahora - final - 620) / 55) * Math.exp(-(ahora - final - 620) / 240) + 3 : 7 + Math.sin(ahora / 60) * 1.5;
      q('.ca-figura').innerHTML = caCuerpo(P, 150 + jit * 0.5, 222);
      const pesos = CA_DISCOS.slice(0, 3).map(([d, c], n) => [n * 17, d + 10, c]);
      q('.ca-hierro').innerHTML = `<path class="ca-barra" stroke-width="8" d="M${-22 + jit} ${(yb + dobla).toFixed(1)}Q${150 + jit} ${(yb - dobla).toFixed(1)} ${322 + jit} ${(yb + dobla).toFixed(1)}"/>`
        + pesos.map(([o, d, c]) => caDisco(42 - o + jit, yb + dobla * (0.45 + o / 70), d, c, 16) + caDisco(258 + o + jit, yb + dobla * (0.45 + o / 70), d, c, 16)).join('')
        + [104, 196].map(x => `<circle class="ca-bola" cx="${(x + jit).toFixed(1)}" cy="${yb.toFixed(1)}" r="10"/>`).join('');
      // Cara: ojos apretados y dientes mientras lucha; ojos abiertos y sonrisa al conseguirlo.
      const [x, y] = h.cab, rojo = final == null ? Math.min(0.55, 0.1 + s / 7 + 0.2 * u2) : 0.55 * (1 - k), logrado = final != null && k > 0.75;
      q('.ca-cara').innerHTML = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="18" fill="#ef4444" opacity="${rojo.toFixed(2)}"/><g class="ca-gesto" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${logrado
        ? '<path d="M-7 -5V-2M7 -5V-2M-7 5Q0 13 7 5"/>' : subida < 0.05 ? '<path d="M-7 -5V-2M7 -5V-2M-4 8H4"/>' : '<path d="M-11 -7L-5 -3L-11 0M11 -7L5 -3L11 0"/><rect x="-6" y="5" width="12" height="6" rx="2" fill="#fff"/><path stroke-width="1.4" d="M-2 5V11M2 5V11"/>'}</g>`;
      q('.ca-sudor').setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      q('.ca-sudor').style.opacity = final == null && subida > 0.3 ? '' : '0';
    }
    const pc = q('.ca-pct'); if (pc) pc.textContent = Math.round(p) + ' %';
  };
  let ultimoAnimo = 0;
  const bucle = ahora => {
    if (!vivo) return;
    if (auto && !acabando) objetivo = 92 * (1 - Math.exp(-(ahora - t0) / 4500));
    visto += (objetivo - visto) * (acabando ? 0.16 : 0.07);
    if (objetivo - visto < 0.3) visto = objetivo;
    if (tipo === 'levanta' && !pct && final == null && ahora - ultimoAnimo > 1300) { ultimoAnimo = ahora; q('.ca-txt').textContent = CA_ANIMO[Math.floor(Math.random() * CA_ANIMO.length)]; }
    dibuja(visto, ahora);
    requestAnimationFrame(bucle);
  };
  requestAnimationFrame(bucle);
  const quitar = ms => new Promise(r => setTimeout(() => { el.classList.remove('on'); setTimeout(() => { vivo = false; el.remove(); r(); }, 300); }, ms));
  return {
    set(p, txt) { auto = false; objetivo = Math.max(objetivo, Math.min(100, p)); if (txt != null) q('.ca-txt').textContent = txt; },
    sub(txt) { q('.ca-txt').textContent = txt; },
    senal: ctl.signal,
    escribir() { if (ctl.signal.aborted) throw errCancelado(); q('.ca-cancelar')?.remove(); },   // a partir de aquí se guarda: ya no se puede cancelar
    async fin(ok = true, rotulo) {
      if (ctl.signal.aborted) return;                          // ya la cerró el botón Cancelar
      q('.ca-cancelar')?.remove();
      if (!ok) { el.classList.add('error'); q('.ca-tit').innerHTML = letrasApex(rotulo || 'ERROR'); return quitar(1300); }
      const minimo = 1400 - (performance.now() - t0);         // que se vea la animación aunque guardar sea instantáneo
      if (minimo > 0) await dormir(minimo);
      acabando = true; auto = false; objetivo = 100;
      while (visto < 99.7 || comido < N) await dormir(40);
      if (tipo === 'levanta') { final = performance.now(); q('.ca-txt').textContent = '¡Arriba!'; await dormir(900); }
      if (tipo === 'corre') { huida = performance.now(); await dormir(760); }
      el.classList.add('hecho');
      q('.ca-tit').innerHTML = letrasApex((rotulo || (['corre', 'lupa', 'levanta'].includes(tipo) ? 'Listo' : 'Guardado')).toUpperCase()) + '<em class="ok">✓</em>';
      return quitar(tipo === 'levanta' ? 900 : 550);
    },
  };
}
function cargaAnalisis(titulo = 'Analizando', fases = ['Leyendo tu sesión…', 'Ritmo y parciales…', 'Frecuencia cardíaca y deriva…', 'Cadencia y carga en rodillas…', 'Revisando el plan…', 'Escribiendo el análisis…']) {
  const ca = cargaApex('corre', titulo, { sub: fases[0], cancelar: true });
  let i = 1; const tm = setInterval(() => ca.sub(fases[Math.min(i++, fases.length - 1)]), 1800);
  ca.senal.addEventListener('abort', () => clearInterval(tm));
  return { ...ca, fin: (ok, r) => { clearInterval(tm); return ca.fin(ok, r); } };
}
async function sincronizarStrava() {
  if (syncEnCurso) return toast('Ya estoy sincronizando con Strava');
  syncEnCurso = true;
  const ca = cargaApex(seccion === 'fuerza' ? 'monta' : 'calienta', 'Sincronizando', { sub: 'Pidiendo la sincronización…', pct: true, libre: true, cancelar: true });
  let pct = 0, techo = 8;               // lo que se ve y hasta dónde puede avanzar sin noticias nuevas
  const pinta = (txt, objetivo, nuevoTecho) => {
    if (objetivo != null) pct = Math.max(pct, objetivo);
    if (nuevoTecho != null) techo = Math.max(techo, nuevoTecho);
    ca.set(pct, txt || null);
  };
  const avance = setInterval(() => { if (pct < techo - 1) pinta(null, pct + Math.max(0.15, (techo - pct) / 40)); }, 250);
  const fin = async (ok, msg) => {
    clearInterval(avance);
    if (msg) toast(msg);
    await ca.fin(ok, ok ? 'Listo' : 'Sin sincronizar');
    syncEnCurso = false;
  };
  pinta('Pidiendo la sincronización…', 2, 8);
  const t0 = Date.now() - 15000;
  // Cancelar deja de esperar; lo que GitHub ya haya empezado termina solo (pararlo a medias podría perder el permiso de Strava).
  const cancelada = () => fin(false, 'Sincronización cancelada: si había algo nuevo, lo verás al recargar');
  const res = await conCancel(repoApi('actions/workflows/strava-sync.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main' }) }), ca.senal).catch(() => null);
  if (ca.senal.aborted) return cancelada();
  if (res?.status !== 204) return fin(false, 'Para sincronizar desde aquí, añade a tu clave de GitHub el permiso "Actions: Read and write"');
  pinta('En cola en GitHub…', 8, 18);
  // Antes de cargar: qué carreras había, para saber cuál es la nueva.
  const antes = new Set(csv('entrenos').rows.map(refDe)), antesFz = new Set(csv('fuerza').rows.map(r => r.strava_id));
  const espera = ms => conCancel(dormir(ms), ca.senal);
  let run = null;
  try {
    for (let i = 0; i < 100; i++) {        // máx. ≈5 min
      await espera(3000);
      if (!run) {
        const r = await repoApi('actions/workflows/strava-sync.yml/runs?event=workflow_dispatch&per_page=5');
        run = r.ok ? (await r.json()).workflow_runs?.find(x => Date.parse(x.created_at) >= t0) : null;
        if (!run) continue;
      } else {
        const r = await repoApi(`actions/runs/${run.id}`);
        if (r.ok) run = await r.json();
      }
      if (run.status === 'completed') break;
      if (run.status !== 'in_progress') { pinta('En cola en GitHub…', 12, 20); continue; }
      // Progreso real: pasos terminados del trabajo / pasos totales.
      const j = await repoApi(`actions/runs/${run.id}/jobs`).then(r => r.ok ? r.json() : null).catch(() => null);
      const pasos = j?.jobs?.[0]?.steps || [];
      const hechos = pasos.filter(s => s.status === 'completed').length, actual = pasos.find(s => s.status === 'in_progress');
      const txt = actual ? (PASOS_SYNC.find(([re]) => re.test(actual.name)) || [0, 'Sincronizando'])[1] + '…' : 'Sincronizando…';
      const base = 20 + 65 * (pasos.length ? hechos / pasos.length : 0.3);
      pinta(txt, base, Math.min(85, 20 + 65 * (pasos.length ? (hechos + 1) / pasos.length : 0.6)));
    }
    if (run?.status !== 'completed') return fin(false, 'La sincronización está tardando demasiado: lo verás en la próxima carga');
    if (run.conclusion !== 'success') return fin(false, 'La sincronización con Strava ha fallado: inténtalo en un rato');
    if (ca.senal.aborted) throw errCancelado();
    ca.escribir();
    pinta('Cargando tus datos…', 88, 97);
    await cargar(true);
  } catch (e) { return e.cancelado ? cancelada() : fin(false, esErrorRed(e) ? 'Sin conexión: no he podido sincronizar' : e.message); }
  const nuevas = csv('entrenos').rows.filter(e => !antes.has(refDe(e)));
  ca.sub('Datos al día');
  await fin(true);
  // Lo nuevo, sin recargar: se cierran hojas y capas y se celebra como al entrar en la app.
  cerrarSheet();
  if (!$('#inmersion').hidden) { $('#inmersion').classList.remove('open'); $('#inmersion').hidden = true; document.body.classList.remove('inmerso'); }
  const e = nuevas.sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1);
  if (!e) {
    const fz = fzRows().filter(r => r.strava_id && !antesFz.has(r.strava_id)), lista = fz.filter(r => !pendienteFz(r)).at(-1);
    if (lista) { fuerzaSel = lista.fecha; toast(`${lista.rutina} · ${lista.duracion_min} min desde Strava ✓`); return analizarFuerza(lista); }
    render();                                        // lo que falte por clasificar se pregunta al repintar
    if (!fz.length) toast('Strava al día: no hay actividades nuevas');
    return;
  }
  abrirTrasCelebrar = refRun(e);
  runTab = 'resumen';
  if (seccion !== 'run') irA('run', 'left'); else render();
  // Si es antigua (no se celebra), se abre directamente analizada.
  if (e.fecha < addDays(ahora().fecha, -1) || celebrados.has(refRun(e))) { abrirTrasCelebrar = null; setTimeout(() => mostrarAnalizada(e), 700); }
}
// Simulación (sin tocar Strava ni los datos): mismo recorrido que una sincronización real con una carrera ya registrada.
async function simularSync(e) {
  if (syncEnCurso) return;
  syncEnCurso = true;
  const ca = cargaApex('calienta', 'Sincronizando', { sub: 'Pidiendo la sincronización…', pct: true, libre: true, cancelar: true });
  for (const [t, p] of [['Pidiendo la sincronización…', 6], ['En cola en GitHub…', 15], ['Preparando la conexión…', 34], ['Importando de Strava…', 61], ['Guardando tus actividades…', 82], ['Cargando tus datos…', 95]]) {
    ca.set(p, t); await conCancel(dormir(1300), ca.senal).catch(() => {});
    if (ca.senal.aborted) { syncEnCurso = false; return toast('Cancelado'); }
  }
  ca.sub('Datos al día'); await ca.fin(true, 'Listo'); syncEnCurso = false;
  cerrarSheet();
  runTab = 'resumen';
  if (seccion !== 'run') irA('run', 'left'); else render();
  setTimeout(() => celebrarRun(e, () => mostrarAnalizada(e)), 700);
}
// La actividad analizada en el centro: espera a que termine el análisis automático (máx. ≈1 min) y abre la inmersión.
async function mostrarAnalizada(e) {
  if (cfg.gemini && !analisisDe(e)) {
    // Si ya se estaba analizando en segundo plano, «Cancelar» solo deja de esperar.
    const ca = cargaAnalisis();
    if (!enCurso.has(refDe(e))) analizarAuto(e, ca);
    for (let i = 0; i < 120 && !analisisDe(e) && !fallidos.has(refDe(e)) && !ca.senal.aborted; i++) await dormir(500);
    if (ca.senal.aborted) return toast('Cancelado');
    await ca.fin(!!analisisDe(e), analisisDe(e) ? 'Analizado' : undefined);
  }
  if (!celebrando && $('#inmersion').hidden) inmersion(e);
}
// Apartado "Cambio de actividad": si el día cuenta, qué ganas, qué pierdes y a qué vigilar.
function cambioHTML(s, v) {
  const [cls, txt] = ESTADO_FZ[v.estado];
  const lista = (tit, xs, k) => xs.length ? `<div class="cb-grupo ${k}"><b>${tit}</b>${xs.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : '';
  return `<div class="card cambio">
    <div class="cb-head"><span>${v.prevista ? `En lugar de <b class="cap">${esc(v.prevista)}</b>${s.sustituye && s.sustituye !== s.fecha ? ` del ${DIAS_LARGOS[dow(s.sustituye)]} ${diaMes(s.sustituye)}` : ''}` : 'No había fuerza prevista'}</span>
      <span class="pill cb-${cls}">${cls === 'ok' ? '✓' : '◐'} ${txt}</span></div>
    ${v.prevista ? `<p class="muted">Carga ${fmt(v.carga)} frente a ~${fmt(v.cargaPrevista)} de la rutina prevista${v.estado === 'parcial' ? ': no es suficiente para dar el día por cumplido' : ''}.</p>` : ''}
    ${lista('Ganas', v.gana, 'gana')}${lista('Pierdes', v.pierde, 'pierde')}${lista('Ojo', v.ojo, 'ojo')}
    ${String(s.fuente || '').startsWith('strava') ? '<button class="btn ghost cb-reclas" id="cb-reclas">Reclasificar esta actividad</button>' : ''}
  </div>`;
}

// ---------- Actividades de Strava sin identificar: pantalla de clasificación al abrir la app ----------
// Tres opciones: clasificar (fuerza, running o deporte), descartar o guardar para más tarde.
//  · Running → pasa a tus entrenos y la sesión de ese tipo de la semana se adelanta o pospone a ese día.
//  · Deporte → sustituye a la fuerza de ese día (o la del anterior o el siguiente).
let clasificando = false;
const aplazadasFz = new Set();   // «Más tarde»: no se vuelve a preguntar hasta reabrir la app
function revisarClasificar() {
  if (clasificando) return true;
  const p = porClasificar().filter(r => !aplazadasFz.has(r.strava_id));
  if (!p.length) return false;
  pantallaClasificar(p[0], p.length);
  return true;
}
const DEPORTES = ['fútbol', 'pádel', 'tenis', 'baloncesto', 'gimnasio', 'bici', 'natación', 'yoga'];
const RUNNING = [['rodaje', 'Rodaje'], ['series', 'Series'], ['tirada', 'Tirada']];
// Días de fuerza ya cubiertos (rutina hecha o ya sustituida por otra actividad), sin contar la actividad s.
const fuerzaCubierta = s => fzRows().filter(r => r.strava_id !== s.strava_id && !pendienteFz(r))
  .map(r => r.sustituye || (RG.esRutina(r.rutina) ? r.fecha : '')).filter(Boolean);
function pantallaClasificar(s, n) {
  clasificando = true;
  const v = document.createElement('div');
  v.className = 'enc';
  const destino = RG.fuerzaASustituir(planRows(), s.fecha, fuerzaCubierta(s));
  // La rutina que tocaba, primero; después el resto de tus rutinas activas.
  const opsFz = [...new Set([destino && RG.rutinaDePlan(destino), ...rutinas().filter(r => !/pausa|comod/i.test(r))].filter(Boolean))];
  v.innerHTML = `<div class="enc-card cl-card">
      <span class="enc-tag">Nueva actividad de Strava · ${DIAS_LARGOS[dow(s.fecha)]} ${diaMes(s.fecha)}${n > 1 ? ` · 1 de ${n}` : ''}</span>
      <h3 class="cap">${esc(s.rutina)}</h3>
      <p>${esc(s.duracion_min)}'${s.fc_media ? ` · FC ${esc(s.fc_media)}/${esc(s.fc_max || '?')}` : ''}${s.esfuerzo_rel ? ` · esfuerzo ${esc(s.esfuerzo_rel)}` : ''}${num(s.km) ? ` · ${kmTxt(s.km)} km` : ''}</p>
      <div class="cl-paso" id="cl-1">
        <button class="enc-ok" id="cl-clas">Clasificar entrenamiento</button>
        <button class="enc-no" id="cl-desc">Descartar entrenamiento</button>
        <button class="enc-no" id="cl-luego">Guardar para más tarde</button>
      </div>
      <div class="cl-paso" id="cl-2" hidden>
        <span class="cl-grupo">Fuerza${destino ? ` · tocaba <b>${esc(RG.rutinaDePlan(destino))}</b> (${DIAS_LARGOS[dow(destino.fecha)]})` : ''}</span>
        <div class="cl-ops">${opsFz.map(r => `<button class="cl-op" data-fz="${esc(r)}"><b>${esc(r)}</b></button>`).join('')}</div>
        <span class="cl-grupo">Running · se adelanta o pospone la sesión de la semana</span>
        <div class="cl-ops tres">${RUNNING.map(([k, l]) => `<button class="cl-op" data-run="${k}"><b>${l}</b></button>`).join('')}</div>
        <div class="cl-km" id="cl-km" hidden>
          <label>Distancia (km)<input id="cl-km-v" type="number" inputmode="decimal" step="0.01" value="${num(s.km) || ''}" placeholder="8,5"></label>
          <button class="enc-ok" id="cl-run-ok">Guardar</button>
        </div>
        <span class="cl-grupo">Otro deporte · ${destino ? `sustituye a <b>${esc(destino.sesion)}</b> (${DIAS_LARGOS[dow(destino.fecha)]})` : 'sin fuerza cerca: cuenta como extra'}</span>
        <div class="cl-ops">${DEPORTES.map(d => `<button class="cl-op" data-dep="${d}"><b>${d}</b></button>`).join('')}<button class="cl-op" data-dep="otra"><b>otra…</b></button></div>
        <button class="enc-no" id="cl-atras">Volver</button>
      </div>
    </div>`;
  document.body.appendChild(v);
  requestAnimationFrame(() => v.classList.add('on'));
  navigator.vibrate?.(30);
  const cerrar = (luego = render) => { v.classList.remove('on'); setTimeout(() => { v.remove(); clasificando = false; luego(); }, 300); };
  const ocupado = txt => { $$('button', v).forEach(b => (b.disabled = true)); if (txt) toast(txt); };
  // Guarda como fuerza u otro deporte y analiza si el día cuenta (si quedan más por clasificar, primero se preguntan).
  const guardarFz = async (rutina, sustituye, msg, aviso) => {
    ocupado();
    const ca = cargaApex('monta', 'Guardando', { sub: rutina });
    let hecha = null;
    try {
      await cambiarFilaFz(s, { rutina, fuente: 'strava-ok', sustituye }, msg);
      await ca.fin(true); toast(aviso);
      if (!porClasificar().some(r => !aplazadasFz.has(r.strava_id))) hecha = csv('fuerza').rows.find(r => r.strava_id === s.strava_id);
    } catch (e) { ca.fin(false); toast(e.message); }
    cerrar(hecha ? () => analizarFuerza(hecha) : undefined);
  };
  $('#cl-clas', v).addEventListener('click', () => { $('#cl-1', v).hidden = true; $('#cl-2', v).hidden = false; });
  $('#cl-atras', v).addEventListener('click', () => { $('#cl-2', v).hidden = true; $('#cl-1', v).hidden = false; });
  $('#cl-luego', v).addEventListener('click', () => { aplazadasFz.add(s.strava_id); cerrar(); });
  $('#cl-desc', v).addEventListener('click', async () => {
    ocupado('Descartando…');
    try { await cambiarFilaFz(s, { fuente: 'strava-descartada' }, `descarta actividad ${s.fecha}`); toast('Actividad descartada ✓'); } catch (e) { toast(e.message); }
    cerrar();
  });
  let tipoRun = null;
  $$('[data-run]', v).forEach(b => b.addEventListener('click', () => {
    tipoRun = b.dataset.run;
    $$('[data-run]', v).forEach(x => x.classList.toggle('on', x === b));
    $('#cl-km', v).hidden = false; $('#cl-km-v', v).focus();
  }));
  $('#cl-run-ok', v).addEventListener('click', async () => {
    const km = num($('#cl-km-v', v).value);
    if (!km) return toast('Indica los km');
    ocupado();
    const ca = cargaApex('calienta', 'Guardando', { sub: tipoRun });
    try { const t = await clasificarRunning(s, tipoRun, km); await ca.fin(true); toast(t); } catch (e) { ca.fin(false); toast(e.message); }
    cerrar();
  });
  $$('[data-fz]', v).forEach(b => b.addEventListener('click', () => guardarFz(b.dataset.fz, destino && destino.fecha !== s.fecha ? destino.fecha : '', `fuerza ${s.fecha}: ${b.dataset.fz}`, `Fuerza guardada: ${b.dataset.fz} ✓`)));
  $$('[data-dep]', v).forEach(b => b.addEventListener('click', async () => {
    const dep = b.dataset.dep === 'otra' ? limpio(prompt('¿Qué actividad era?') || '') : b.dataset.dep;
    if (!dep) return;
    guardarFz(dep, destino?.fecha || '', `actividad ${s.fecha}: ${dep}`, destino ? `${dep}: sustituye a ${destino.sesion} ✓` : `${dep}: actividad extra ✓`);
  }));
}
// Cambia campos de la fila de una actividad (por su id de Strava).
const cambiarFilaFz = (s, campos, msg) => modify('fuerza', t => {
  const { header, rows } = parseCsv(t);
  const r = rows.find(x => x.strava_id === s.strava_id);
  return r ? t.split('\n').map(l => (l === r._raw ? toLine(header, { ...r, ...campos }) : l)).join('\n') : t;
}, msg);
// Era running: pasa a entrenos (sale de fuerza) y la sesión de ese tipo de la semana se adelanta o pospone a ese día.
async function clasificarRunning(s, tipo, km) {
  const min = num(s.duracion_min), { header } = csv('entrenos');
  const est = /rpe est/.test(s.notas || '');
  const fila = {
    fecha: s.fecha, tipo, distancia_km: km, duracion_min: min, ritmo_min_km: segTxt((min / km) * 60), desnivel_m: '',
    fc_media: s.fc_media, rpe: s.rpe, carga: s.carga,
    notas: limpio(`${(s.notas || '').replace(/\s*·\s*rpe est\. por FC/, '')} · clasificada como ${tipo}${est ? ' (rpe est.)' : ''}`),
    fuente: 'strava', strava_id: s.strava_id,
  };
  await appendLines('entrenos', [toLine(header, fila)], `strava ${s.fecha}: ${tipo} ${km} km`);
  await modify('fuerza', t => { const r = parseCsv(t).rows.find(x => x.strava_id === s.strava_id); return r ? t.split('\n').filter(l => l !== r._raw).join('\n') : t; }, `actividad ${s.fecha} pasa a running`);
  const cambios = RG.moverRunning(planRows(), s.fecha, tipo, csv('entrenos').rows.map(e => e.fecha).filter(f => f !== s.fecha));
  if (cambios.length) {
    await modify('plan', t => RG.cambiarFilas(t, cambios), `plan: ${tipo} movido al ${s.fecha}`);
    return `${tipo} guardado ✓ · ${cambios[0].detalle}`;
  }
  return `${tipo} guardado ✓`;
}
// Mis rutinas a pantalla completa (inmersión): cada rutina con sus ejercicios en fichas.
function verRutinas(ev) {
  const txt = D.rutinas?.text || '';
  const secciones = [...txt.matchAll(/(?:^|\n)## ([^\n]+)\n([\s\S]*?)(?=\n## |$)/g)].map(m => {
    const lineas = m[2].split('\n').map(l => l.replace(/^-\s*/, '').trim()).filter(Boolean);
    // Solo se muestra el formato (sin días, duración ni impacto en piernas).
    const info = lineas.filter(l => /^(d[ií]as|formato|solo si)/i.test(l));
    const ej = lineas.filter(l => !info.includes(l)).flatMap(l => l.split(/\s+·\s+/));
    const formato = info.find(l => /^formato/i.test(l))?.replace(/^formato:?\s*/i, '')
      || (info.find(l => /^solo si/i.test(l))?.split(' · ').find(x => /trabajo|descanso/.test(x)))
      || (ej.some(x => /\d+\s*[x×]\s*\d+/.test(x)) ? 'Por repeticiones · 60–90 s de descanso entre series' : '');
    return { nombre: m[1], meta: formato, ej };
  }).filter(s => !/pausa/i.test(s.nombre));
  abrirCapa(ev, 'im-fz', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${SIMBOLO.fuerza}</span><b class="im-km" style="font-size:40px">Mis rutinas</b></div>
      ${secciones.length ? secciones.map(s => `<section class="im-sec rut">
        <h4>${esc(s.nombre)}</h4>${s.meta ? `<p class="im-mot">${esc(s.meta)}</p>` : ''}
        ${(({ bloques, notas }) => bloquesHTML(bloques, notas))(RG.bloquesSesion({ sesion: 'fuerza', detalle: s.ej.join(' · ') }))}
      </section>`).join('') : '<p class="im-mot">Aún no hay rutinas: pásaselas al agente de Claude.</p>'}
    </div>`);
}
function verHistorialFuerza(ev, fz) {
  abrirCapa(ev, 'im-fz', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      <div class="im-hero"><span class="sym big">${ic('calendario')}</span><b class="im-km" style="font-size:40px">Historial</b>
        <span class="im-sub">${fz.length} sesiones · ${fz.reduce((s, x) => s + num(x.duracion_min), 0)} min en total</span></div>
      ${fz.slice().reverse().map(s => {
        const d = new Date(s.fecha + 'T12:00:00Z'), v = valorarFz(s);
        const etiqueta = v.estado === 'prevista' ? '' : ` · ${v.estado === 'parcial' ? '◐' : '✓'} ${ESTADO_FZ[v.estado][1].toLowerCase()}${v.prevista ? ` (en lugar de ${esc(v.prevista)})` : ''}`;
        return `<div class="im-item"><span class="im-day">${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}</span>
          <span><b class="cap">${esc(s.rutina)}</b><br><small>${esc(s.duracion_min)} min${s.rpe ? ' · RPE ' + esc(s.rpe) : ''}${etiqueta}${s.notas ? ' · ' + esc(s.notas) : ''}</small></span></div>`;
      }).join('') || '<p class="im-mot">Aún no has registrado sesiones de fuerza.</p>'}
    </div>`);
}
function formFuerza() {
  const { fecha } = ahora(), plan = planRows().find(x => x.fecha === fecha && esFuerza(x));
  const opciones = [...new Set([...(plan ? [plan.sesion.replace(/^(descanso \+ )?fuerza\s*/i, '') || 'fuerza'] : []), ...rutinas(), 'core', 'tren superior', 'piernas', 'movilidad'])];
  $('#sheet-title').textContent = 'Registrar fuerza';
  $('#sheet-body').innerHTML = `<div class="stack">
    ${plan ? `<p class="muted">Plan de hoy: <b>${esc(plan.sesion)}</b> · ${esc(plan.detalle)}</p>` : ''}
    <label>Rutina<select id="z-rut">${opciones.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>
    <div class="row2"><label>Fecha<input id="z-f" type="date" value="${fecha}"></label>
      <label>Duración (min)<input id="z-min" type="number" inputmode="numeric" placeholder="35"></label></div>
    <label>Esfuerzo (RPE 1–10)<input id="z-rpe" type="number" inputmode="numeric" min="1" max="10"></label>
    <label>Notas / molestias<input id="z-notas" placeholder="p. ej. rodillas bien, plancha 3×45 s"></label>
    <button class="btn primary" id="z-save">Guardar sesión</button></div>`;
  $('#z-save').addEventListener('click', async () => {
    const min = Math.round(num($('#z-min').value)), rpe = Math.round(num($('#z-rpe').value));
    if (!min) return toast('Indica la duración');
    const { header } = csv('fuerza');
    const fila = { fecha: $('#z-f').value, rutina: limpio($('#z-rut').value), duracion_min: min, rpe: rpe || '', carga: rpe ? rpe * min : '', notas: limpio($('#z-notas').value), fuente: 'manual' };
    $('#z-save').disabled = true;
    const ca = cargaApex('monta', 'Guardando', { sub: fila.rutina });
    try { await appendLines('fuerza', [toLine(header, fila)], `fuerza ${fila.fecha} ${fila.rutina}`); await ca.fin(true); cerrarSheet(); analizarFuerza(csv('fuerza').rows.at(-1)); }
    catch (e) { ca.fin(false); toast(e.message); $('#z-save').disabled = false; }
  });
}

// ---------- Temporizador Tabata (sonido + voz + vibración) ----------
let tbPref = { sonido: true, voz: true };
try { Object.assign(tbPref, JSON.parse(localStorage.getItem('tabata') || '{}')); } catch { /* sin almacenamiento */ }
const TB = { seq: [], i: 0, t0: 0, quedaba: 0, pausa: false, timer: null, ctx: null, lock: null, seg: null, rutina: '' };

function beep(f = 880, d = 0.15, v = 0.3) {
  if (!tbPref.sonido) return;
  try {
    const c = TB.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d);
  } catch { /* sin audio */ }
}
function decir(t) {
  if (!tbPref.voz || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; u.rate = 1.05;
  speechSynthesis.speak(u);
}

// Secuencia de intervalos. modo 'ejercicio' = todas las rondas de un ejercicio antes del siguiente; 'circuito' = vuelta completa.
function secuencia({ ejercicios, rondas, trabajo, descanso, modo = 'ejercicio', finisher }) {
  const s = [{ tipo: 'prep', dur: 10, nombre: 'Prepárate' }];
  const bloques = [];
  if (modo === 'ejercicio') ejercicios.forEach((e, k) => { for (let r = 1; r <= rondas; r++) bloques.push({ nombre: e, info: `${k + 1}/${ejercicios.length} · serie ${r}/${rondas}` }); });
  else for (let r = 1; r <= rondas; r++) ejercicios.forEach((e, k) => bloques.push({ nombre: e, info: `vuelta ${r}/${rondas} · ${k + 1}/${ejercicios.length}` }));
  bloques.forEach((b, k) => {
    s.push({ tipo: 'trabajo', dur: trabajo, ...b });
    if (k < bloques.length - 1 || finisher) s.push({ tipo: 'descanso', dur: descanso, nombre: 'Descanso' });
  });
  if (finisher) s.push({ tipo: 'trabajo', dur: finisher.dur, nombre: finisher.nombre, info: 'finisher' });
  return s;
}
// Preset a partir de una sesión del plan (p. ej. core: "2 rondas × 20 s · Crunch… · Finisher plancha codos 30 s").
function presetDesdeDetalle(sesion, detalle) {
  const partes = detalle.split(/\s+·\s+/).map(p => p.trim()).filter(Boolean);
  const n = norm(detalle);
  const rondas = +((n.match(/(\d+)\s*rondas?/) || [])[1] || (/descarga/.test(n) ? 1 : 2));
  const trabajo = +((n.match(/rondas?\s*[x×]\s*(\d+)\s*s/) || [])[1] || 20);
  const finP = partes.find(p => /^finisher/i.test(p));
  const finisher = finP ? { nombre: finP.replace(/^finisher:?\s*/i, '').replace(/\s*\d+\s*s$/, ''), dur: +((finP.match(/(\d+)\s*s$/) || [])[1] || 30) } : null;
  const ejercicios = partes.filter(p => !/rondas?|^finisher|^descarga|^(sin|[ée]nfasis|carga) /i.test(p));
  return { titulo: sesion.replace(/^fuerza\s*/i, ''), ejercicios, rondas, trabajo, descanso: 20, modo: 'ejercicio', finisher };
}
function presetsRutinas() {
  const txt = D.rutinas?.text || '', out = [];
  for (const m of txt.matchAll(/(?:^|\n)## (core [^\n]+)\n([\s\S]*?)(?=\n## |$)/g)) {
    const lineas = m[2].split('\n').map(l => l.replace(/^-\s*/, '').trim());
    const ej = lineas.find(l => l.includes(' · ') && !/^d[ií]as|^formato/i.test(l));
    const fin = lineas.find(l => /^finisher/i.test(l));
    if (ej) out.push(presetDesdeDetalle(m[1], `2 rondas × 20 s · ${ej}${fin ? ' · ' + fin.replace(/,\s*/, ' ') : ''}`));
  }
  return out;
}

function abrirTabata(ev, preset) {
  const cerrar = abrirCapa(ev, 'im-timer', `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="tb" id="tb"></div>`);
  $('#im-close').addEventListener('click', tbParar);
  TB.cerrar = cerrar;
  preset ? tbPreparar(preset) : tbMenu();
}
function tbMenu() {
  const { fecha } = ahora();
  const prox = planRows().find(x => x.fecha >= fecha && /core/.test(norm(x.sesion)));
  const presets = [
    ...(prox ? [{ ...presetDesdeDetalle(prox.sesion, prox.detalle), etiqueta: `${prox.fecha === fecha ? 'Hoy' : 'Próximo'}: ${prox.sesion.replace(/^fuerza\s*/i, '')}` }] : []),
    ...presetsRutinas(),
    { titulo: 'Tabata clásico', ejercicios: ['Tabata'], rondas: 8, trabajo: 20, descanso: 10, modo: 'circuito' },
    { titulo: 'Isométrica en pared', ejercicios: ['Sentadilla isométrica en pared'], rondas: 2, trabajo: 30, descanso: 60, modo: 'circuito' },
  ];
  $('#tb').innerHTML = `
    <h2 class="tb-h">⏱ Temporizador</h2>
    <div class="tb-presets">${presets.map((p, k) => `<button class="tb-pre" data-pre="${k}">
      <b>${esc(p.etiqueta || p.titulo)}</b>
      <span>${p.ejercicios.length > 1 ? p.ejercicios.length + ' ejercicios · ' : ''}${p.rondas} × ${p.trabajo} s / ${p.descanso} s${p.finisher ? ' · finisher' : ''}</span></button>`).join('')}</div>
    <details class="tb-custom"><summary>Personalizado</summary>
      <div class="tb-grid">
        <label>Trabajo (s)<input id="tb-w" type="number" inputmode="numeric" value="20"></label>
        <label>Descanso (s)<input id="tb-r" type="number" inputmode="numeric" value="10"></label>
        <label>Rondas<input id="tb-n" type="number" inputmode="numeric" value="8"></label>
      </div>
      <label>Ejercicios (opcional, separados por comas)<input id="tb-e" placeholder="Plancha, Bicicleta, Nadador"></label>
      <button class="im-btn" id="tb-custom-go">Preparar</button>
    </details>
    <div class="tb-prefs">
      <label class="check"><input type="checkbox" id="tb-snd" ${tbPref.sonido ? 'checked' : ''}> Sonido</label>
      <label class="check"><input type="checkbox" id="tb-voz" ${tbPref.voz ? 'checked' : ''}> Voz</label>
    </div>`;
  const guardarPref = () => { tbPref = { sonido: $('#tb-snd').checked, voz: $('#tb-voz').checked }; try { localStorage.setItem('tabata', JSON.stringify(tbPref)); } catch { /* */ } };
  $('#tb-snd').addEventListener('change', guardarPref); $('#tb-voz').addEventListener('change', guardarPref);
  $$('[data-pre]').forEach(b => b.addEventListener('click', () => tbPreparar(presets[+b.dataset.pre])));
  $('#tb-custom-go').addEventListener('click', () => {
    const ej = $('#tb-e').value.split(',').map(s => s.trim()).filter(Boolean);
    tbPreparar({ titulo: 'Personalizado', ejercicios: ej.length ? ej : ['Trabajo'], rondas: Math.max(1, +$('#tb-n').value || 1),
      trabajo: Math.max(5, +$('#tb-w').value || 20), descanso: Math.max(0, +$('#tb-r').value || 0), modo: ej.length > 1 ? 'circuito' : 'circuito' });
  });
}
function tbPreparar(p) {
  TB.seq = secuencia(p); TB.rutina = p.titulo; TB.i = 0; TB.pausa = false;
  const total = TB.seq.reduce((s, x) => s + x.dur, 0);
  $('#tb').innerHTML = `
    <h2 class="tb-h">${esc(p.titulo)}</h2>
    <p class="tb-sub">${fmtSeg(total)} en total · ${TB.seq.filter(x => x.tipo === 'trabajo').length} intervalos de trabajo</p>
    <ol class="tb-lista">${p.ejercicios.map(e => `<li>${esc(e)}</li>`).join('')}${p.finisher ? `<li class="fin">Finisher: ${esc(p.finisher.nombre)} · ${p.finisher.dur} s</li>` : ''}</ol>
    <button class="tb-start" id="tb-start">${ICO.play}Empezar</button>
    <button class="tb-link" id="tb-back">‹ Otros temporizadores</button>`;
  $('#tb-start').addEventListener('click', tbEmpezar);
  $('#tb-back').addEventListener('click', tbMenu);
}
const fmtSeg = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const TB_R = 120, TB_C = 2 * Math.PI * TB_R;

async function tbEmpezar() {
  beep(1, 0.01, 0.001);   // desbloquea el audio con el toque del usuario
  try { TB.lock = await navigator.wakeLock?.request('screen'); } catch { TB.lock = null; }
  $('#tb').innerHTML = `
    <div class="tb-run">
      <span class="tb-fase" id="tb-fase"></span>
      <div class="tb-ring">
        <svg viewBox="0 0 260 260"><g transform="rotate(-90 130 130)">
          <circle cx="130" cy="130" r="${TB_R}" class="tb-track"/>
          <circle cx="130" cy="130" r="${TB_R}" class="tb-arc" id="tb-arc" stroke-dasharray="${TB_C}"/></g></svg>
        <div class="tb-num"><b id="tb-s">0</b><span id="tb-info"></span></div>
      </div>
      <b class="tb-ej" id="tb-ej"></b>
      <span class="tb-next" id="tb-next"></span>
      <div class="tb-ctrl">
        <button id="tb-pause" aria-label="Pausa">${ICO.pausa}</button>
        <button id="tb-skip" aria-label="Saltar">${ICO.saltar}</button>
      </div>
      <div class="tb-prog"><i id="tb-prog"></i></div>
    </div>`;
  $('#tb-pause').addEventListener('click', tbPausa);
  $('#tb-skip').addEventListener('click', () => tbEntrar(TB.i + 1));
  TB.inicio = Date.now();
  tbEntrar(0);
  clearInterval(TB.timer);
  TB.timer = setInterval(tbTick, 100);
}
function tbEntrar(i) {
  TB.i = i; TB.seg = null; TB.t0 = Date.now(); TB.pausa = false;
  const p = TB.seq[i];
  if (!p) return tbFin();
  const sig = TB.seq.slice(i + 1).find(x => x.tipo === 'trabajo');
  const ov = $('#inmersion'); ov.dataset.fase = p.tipo;
  $('#tb-fase').textContent = { prep: 'PREPÁRATE', trabajo: '¡DALE!', descanso: 'DESCANSO' }[p.tipo];
  $('#tb-ej').textContent = p.tipo === 'descanso' ? (sig ? sig.nombre : '') : p.nombre;
  $('#tb-next').textContent = p.tipo === 'trabajo' ? (sig ? `Siguiente: ${sig.nombre}` : 'Último intervalo') : p.tipo === 'descanso' ? 'Siguiente' : '';
  $('#tb-info').textContent = p.info || '';
  $('#tb-prog').style.width = `${(i / TB.seq.length) * 100}%`;
  $('#tb-pause').innerHTML = ICO.pausa;
  if (p.tipo === 'trabajo') { beep(1320, 0.45); navigator.vibrate?.([120, 60, 120]); decir(p.nombre); }
  else if (p.tipo === 'descanso') { beep(660, 0.45); navigator.vibrate?.(200); decir(sig ? `Descanso. Siguiente: ${sig.nombre}` : 'Descanso'); }
  else decir(`Prepárate. Empezamos con ${sig ? sig.nombre : 'el primer ejercicio'}`);
}
function tbTick() {
  const p = TB.seq[TB.i];
  if (!p || TB.pausa) return;
  const quedan = Math.max(0, p.dur - (Date.now() - TB.t0) / 1000);
  const seg = Math.ceil(quedan);
  if (seg !== TB.seg) {
    TB.seg = seg;
    $('#tb-s').textContent = seg;
    if (seg <= 3 && seg > 0) { beep(880, 0.12); navigator.vibrate?.(40); }
  }
  $('#tb-arc').setAttribute('stroke-dashoffset', TB_C * (1 - quedan / p.dur));
  if (quedan <= 0) tbEntrar(TB.i + 1);
}
function tbPausa() {
  const p = TB.seq[TB.i]; if (!p) return;
  if (!TB.pausa) { TB.pausa = true; TB.quedaba = p.dur - (Date.now() - TB.t0) / 1000; $('#tb-pause').innerHTML = ICO.play; speechSynthesis?.cancel(); }
  else { TB.pausa = false; TB.t0 = Date.now() - (p.dur - TB.quedaba) * 1000; $('#tb-pause').innerHTML = ICO.pausa; }
}
function tbFin() {
  clearInterval(TB.timer);
  const min = Math.max(1, Math.round((Date.now() - TB.inicio) / 60000));
  beep(1320, 0.2); setTimeout(() => beep(1320, 0.2), 260); setTimeout(() => beep(1760, 0.6), 520);
  navigator.vibrate?.([200, 100, 200, 100, 400]);
  decir('Entrenamiento completado. ¡Buen trabajo!');
  $('#inmersion').dataset.fase = 'fin';
  $('#tb').innerHTML = `<div class="tb-done"><span class="tb-trofeo">${ICO.trofeo}</span><b>¡Completado!</b><span>${esc(TB.rutina)} · ${min} min</span>
    <button class="tb-start" id="tb-reg">Registrar sesión</button><button class="tb-link" id="tb-otra">Otro temporizador</button></div>`;
  liberarPantalla();
  $('#tb-reg').addEventListener('click', () => {
    const rut = TB.rutina; TB.cerrar?.();
    setTimeout(() => {
      irA('fuerza'); abrirSheet();
      $('#z-min').value = min;
      const sel = $('#z-rut'); const op = [...sel.options].find(o => norm(o.value) === norm(rut));
      if (op) sel.value = op.value; else { sel.add(new Option(rut, rut, true, true)); }
    }, 600);
  });
  $('#tb-otra').addEventListener('click', tbMenu);
}
function liberarPantalla() { try { TB.lock?.release(); } catch { /* */ } TB.lock = null; }
function tbParar() { clearInterval(TB.timer); TB.timer = null; speechSynthesis?.cancel?.(); liberarPantalla(); }
document.addEventListener('visibilitychange', async () => {
  if (!document.hidden && TB.timer && !TB.lock) { try { TB.lock = await navigator.wakeLock?.request('screen'); } catch { /* */ } }
});
// Botón "Iniciar con temporizador" dentro de una tarjeta: no debe girar la tarjeta.
// «Crear ruta» en el dorso de una sesión: cierra las tarjetas y abre el mapa con los km de esa sesión.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ruta]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const p = planRows().find(x => x.fecha === b.dataset.ruta && esSesion(x)); if (!p) return;
  if (!$('#inmersion').hidden) $('#im-close')?.click();
  abrirRuta(p);
}, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tabata]'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  const [sesion, detalle] = decodeURIComponent(b.dataset.tabata).split('|');
  abrirTabata(e, presetDesdeDetalle(sesion, detalle));
}, true);

// Tipo de sesión → símbolo propio.
function tipoSesion(txt) {
  const s = norm(txt);
  if (/^competic/.test(s)) return 'carrera';
  if (/fuerza|core|full body|superior/.test(s)) return 'fuerza';   // antes que "series" (2×10 no son series de running)
  if (/series|interval|\d+\s*[x×]\s*\d+/.test(s)) return 'series';
  if (/tempo|umbral|progresiv/.test(s)) return 'tempo';
  if (/tirada|largo/.test(s)) return 'tirada';
  if (/competic|carrera popular|media maraton/.test(s)) return 'carrera';
  if (/z2|zona 2|suave|regenera/.test(s)) return 'z2';
  return 'rodaje';
}
const SIMBOLO = {
  // Fuerza: mancuerna
  fuerza: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M14 12v24M34 12v24M8 17v14M40 17v14M14 24h20M3 24h5M40 24h5"/></svg>',
  // Series: bloques de intensidad que suben y bajan
  series: '<svg viewBox="0 0 48 48" class="sym-svg"><rect x="5" y="26" width="6" height="16" rx="2"/><rect x="15" y="12" width="6" height="30" rx="2"/><rect x="25" y="26" width="6" height="16" rx="2"/><rect x="35" y="8" width="6" height="34" rx="2"/><path d="M4 6l4 4 4-4" class="ln"/></svg>',
  // Zona 2: corazón con pulso tranquilo
  z2: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M24 41S6 30 6 17a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 13-18 24-18 24z"/><path class="ln" d="M11 24h7l3-5 4 9 3-4h9"/></svg>',
  // Rodaje: camino continuo
  rodaje: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M8 40c10 0 6-12 16-12s6-12 16-12"/><circle cx="8" cy="40" r="3.5"/><circle cx="40" cy="16" r="3.5"/><path class="ln dash" d="M8 40c10 0 6-12 16-12s6-12 16-12" transform="translate(0 0)"/></svg>',
  // Tirada: ruta larga con bandera de meta
  tirada: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M6 38c6-8 12 2 18-6s10-10 16-6"/><path class="ln" d="M38 26V8"/><path d="M38 8h8l-3 4 3 4h-8z"/><circle cx="6" cy="38" r="3"/></svg>',
  // Tempo / progresivo: velocímetro
  tempo: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M8 34a16 16 0 1 1 32 0"/><path class="ln" d="M24 34l9-11"/><circle cx="24" cy="34" r="3"/></svg>',
  // Competición: medalla
  carrera: '<svg viewBox="0 0 48 48" class="sym-svg"><path class="ln" d="M16 4l8 14 8-14"/><circle class="ln" cx="24" cy="30" r="11"/><path d="M24 23l2 5h5l-4 3 1.5 5-4.5-3-4.5 3 1.5-5-4-3h5z"/></svg>',
};

function logroHTML(e, a, fallo, hoy, reciente) {
  const t = tipoSesion(`${e.tipo} ${e.notas}`);
  // Solo qué has hecho: el resumen y el análisis aparecen al tocar la tarjeta.
  return `<button class="logro t-${t} ${a ? valClase(a) : ''}" id="logro">
    <span class="logro-tag">${ICO.medalla}${tagLogro(e.fecha, hoy)}</span>
    <span class="sym big">${SIMBOLO[t]}</span>
    ${(() => { const rs = resumenSeries(e); return rs
      ? `<b class="logro-km">${rs.ritmo}<small>/km de serie</small></b>`
      : '<b class="logro-km"><span id="logro-km">0</span><small>km</small></b>'; })()}
    <span class="tap-hint">${a || !reciente || !cfg.gemini ? 'Toca para ver análisis' : fallo ? 'Análisis pendiente · toca para reintentar' : '<i class="spinner"></i> Preparando el análisis…'}</span>
  </button>`;
}

// Noria: cada tarjeta se coloca según su distancia a la seleccionada.
function colocarRueda() {
  $$('#rueda .next').forEach(c => {
    const o = +c.dataset.i - ruedaIdx;
    c.classList.remove('gone', 'pos0', 'pos1', 'pos2', 'hide', 'flipped');
    c.classList.add(o < 0 ? 'gone' : o === 0 ? 'pos0' : o === 1 ? 'pos1' : o === 2 ? 'pos2' : 'hide');
  });
  $$('#rueda-dots i, .rueda-dots i').forEach(d => d.classList.toggle('on', +d.dataset.d === ruedaIdx));
}
function girarRueda(paso) {
  const n = Math.max(0, Math.min(ruedaN - 1, ruedaIdx + paso));
  if (n === ruedaIdx) { $('#rueda')?.classList.add('tope'); setTimeout(() => $('#rueda')?.classList.remove('tope'), 300); return; }
  ruedaIdx = n; colocarRueda(); navigator.vibrate?.(8);
}
function irRunTab(k) {
  const a = RUN_TABS.findIndex(t => t[0] === runTab), b = RUN_TABS.findIndex(t => t[0] === k);
  if (a === b) return;
  runTab = k; renderRun(ahora().fecha, b > a ? 'left' : 'right');
  navPush();
}

// Gestos.
// - Horizontal entre secciones (Nutrición ⇄ Running ⇄ Fuerza): la vista sigue al dedo, se suelta por distancia o
//   velocidad, sale y entra animada, y el indicador de la barra inferior se desliza a la vez.
// - En Running, el horizontal cambia antes de subpestaña; solo en la primera/última (o sobre el calendario) cambia de sección.
// - Vertical sobre la noria = girarla.
const ORDEN = ['nutri', 'run', 'fuerza'];
function destinoGesto(dir, target) {
  if (!ORDEN.includes(seccion)) return null;
  if (seccion === 'run' && !target.closest('.semana') && RUN_TABS[RUN_TABS.findIndex(x => x[0] === runTab) + dir]) return 'subtab';
  return ORDEN[ORDEN.indexOf(seccion) + dir] || null;
}
function moverIndicador(pos, animar = true) {
  const ind = $('#tab-ind'); if (!ind) return;
  ind.style.transition = animar ? '' : 'none';
  ind.style.setProperty('--i', pos);
  ind.style.opacity = pos == null ? 0 : 1;
}
function gestos() {
  const main = $('main');
  // La noria solo usa el gesto vertical: el horizontal sobre ella también cambia de sección.
  const NO = '.meal-chips, .hist-track, input, textarea, select, [data-noswipe]';
  let x0 = 0, y0 = 0, t0 = 0, modo = null, destino = null, dir = 0, vista = null, objetivo = null;
  main.addEventListener('touchstart', e => {
    const t = e.touches[0];
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); objetivo = e.target;
    modo = e.touches.length > 1 || e.target.closest(NO) ? 'no' : null;
    vista = $(`#v-${seccion}`);
  }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (modo === 'no' || modo === 'v' || modo === 'sub') return;
    const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (!modo) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) { modo = 'v'; return; }
      dir = dx < 0 ? 1 : -1;
      destino = destinoGesto(dir, objetivo);
      if (destino === 'subtab') { modo = 'sub'; return; }     // lo resuelve el cambio de subpestaña al soltar
      modo = 'h';
      vista.style.transition = 'none';
      vista.style.willChange = 'transform, opacity';          // la vista va por GPU mientras se arrastra
    }
    e.preventDefault();                                       // sin scroll vertical mientras se arrastra en horizontal
    const ahoraDir = dx < 0 ? 1 : -1;                         // si cambia de sentido a mitad, se recalcula el destino
    if (ahoraDir !== dir) { dir = ahoraDir; destino = destinoGesto(dir, objetivo); }
    const libre = destino && destino !== 'subtab';
    const d = libre ? dx : dx / 4;                            // sin sección al lado: resistencia elástica
    vista.style.transform = `translateX(${d}px)`;
    vista.style.opacity = String(1 - Math.min(0.4, Math.abs(d) / innerWidth * 0.6));
    if (libre) moverIndicador(ORDEN.indexOf(seccion) + Math.max(-1, Math.min(1, -dx / innerWidth)), false);
  }, { passive: false });
  const soltar = e => {
    if (modo === 'sub') {
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) irRunTab(RUN_TABS[RUN_TABS.findIndex(x => x[0] === runTab) + (dx < 0 ? 1 : -1)][0]);
    }
    if (modo !== 'h') { modo = null; return; }
    modo = null;
    const dx = (e.changedTouches?.[0]?.clientX ?? x0) - x0, vel = Math.abs(dx) / Math.max(1, Date.now() - t0);
    const sec = destino;
    const va = sec && sec !== 'subtab' && (Math.abs(dx) > innerWidth * 0.25 || (vel > 0.45 && Math.abs(dx) > 40));
    vista.style.transition = 'transform .15s cubic-bezier(.4,0,1,1), opacity .15s';
    if (!va) {                                                // vuelve a su sitio
      vista.style.transition = 'transform .25s cubic-bezier(.2,.9,.3,1.2), opacity .25s';
      vista.style.transform = ''; vista.style.opacity = ''; vista.style.willChange = '';
      moverIndicador(ORDEN.indexOf(seccion));
      return;
    }
    vista.style.transform = `translateX(${dx < 0 ? -100 : 100}%)`; vista.style.opacity = '0';
    moverIndicador(ORDEN.indexOf(sec));
    const v = vista;
    setTimeout(() => {
      v.style.transition = 'none'; v.style.transform = ''; v.style.opacity = ''; v.style.willChange = '';
      if (sec === 'run') runTab = 'resumen';
      irA(sec, dx < 0 ? 'left' : 'right');
    }, 140);
  };
  main.addEventListener('touchend', soltar, { passive: true });
  main.addEventListener('touchcancel', soltar, { passive: true });

  // Noria: vertical (dedo) o rueda del ratón.
  const v = $('#v-run');
  let ry = 0, rx = 0, rt = 0;
  v.addEventListener('touchstart', e => { const t = e.touches[0]; rx = t.clientX; ry = t.clientY; rt = Date.now(); }, { passive: true });
  v.addEventListener('touchend', e => {
    if (!e.target.closest('#rueda') || Date.now() - rt > 800) return;
    const t = e.changedTouches[0], dx = t.clientX - rx, dy = t.clientY - ry;
    if (Math.abs(dy) > 35 && Math.abs(dy) > Math.abs(dx)) girarRueda(dy < 0 ? 1 : -1);
  }, { passive: true });
  let bloqueo = 0;
  v.addEventListener('wheel', e => {
    if (!e.target.closest('#rueda') || Date.now() < bloqueo) return;
    e.preventDefault(); bloqueo = Date.now() + 350; girarRueda(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
}

const valClase = a => (/Valoración:\*\* bien/.test(a) ? 'ok' : /Valoración:\*\* regular/.test(a) ? 'mid' : 'bad');
const valIcon = a => `<span class="val-ic ${valClase(a)}">${{ ok: ICO.ok, mid: ICO.medio, bad: ICO.mejora }[valClase(a)]}</span>`;
const tituloAn = a => (a.match(/\*\*Valoración:\*\* \w+ — (.+)/) || [])[1] || 'Ver análisis';

function renderStrava(body, r) {
  const sv = r.all.filter(e => e.fuente === 'strava');
  const reg = parseCsv(D.stravaReg?.text || 'x').rows;
  let st = null;
  try { st = JSON.parse(D.stravaEstado?.text || 'null'); } catch { st = null; }
  const fCorta = f => (f ? new Date(f + 'T12:00:00Z').getUTCDate() + ' ' + MESES[new Date(f + 'T12:00:00Z').getUTCMonth()] : '—');
  const u = st?.ultima;
  const usoSt = x => (/^desc/.test(x.uso) ? 'descartada' : /^dup/.test(x.uso) ? 'Mi Fitness' : 'importada');
  body.innerHTML = `
    <div class="card strava">
      <div class="strava-head"><a class="strava-logo" href="https://www.strava.com/dashboard" target="_blank" rel="noopener">${ICON_STRAVA}</a>
        <div><b>Strava conectado</b><span class="muted">Se sincroniza solo cada 3 h</span></div>
        <i class="st-dot big on"></i></div>
      <button class="btn strava-btn" id="st-sync">${ICON_STRAVA} Sincronizar ahora</button>
      ${u ? `<div class="strava-last">
          <span class="muted">Última actividad en tu Strava</span>
          <b>${fCorta(u.fecha)} · ${esc(u.km)} km</b>
          <span class="tag">${usoSt(reg.find(x => x.strava_id === u.id) || { uso: u.estado === 'importada' ? '' : 'dup' })}</span>
        </div>` : ''}
      <div class="stat-row">
        <div><span>En Strava</span><b>${reg.length || sv.length}</b></div>
        <div><span>Última</span><b>${fCorta((reg.at(-1) || sv.at(-1))?.fecha)}</b></div>
        <div><span>Comprobado</span><b id="st-run">—</b></div>
      </div>
      ${reg.length ? `<div class="st-list">${reg.slice().reverse().slice(0, 15).map(x => `<div class="item">
        <span class="date mini-date"><small>${DIAS[new Date(x.fecha + 'T12:00:00Z').getUTCDay()]}</small><b>${new Date(x.fecha + 'T12:00:00Z').getUTCDate()}</b></span>
        <span class="grow"><b>${esc(x.distancia_km)} km</b> · ${esc(x.ritmo_min_km)}/km<br><small class="muted">${esc(x.nombre)}</small></span>
        ${usoSt(x) === 'importada' ? `<button class="tag st st-desc" data-desc="${esc(x.strava_id)}" aria-label="Importada: toca para descartar">importada ${ICON_X}</button>` : `<span class="tag">${usoSt(x)}</span>`}</div>`).join('')}</div>` : ''}
      ${u && u.fecha < addDays(ahora().fecha, -2) && r.all.some(e => e.fecha > u.fecha)
        ? `<p class="aviso">${ICO.aviso}Tienes entrenos posteriores al ${fCorta(u.fecha)} que no han llegado a Strava. Revisa en Mi Fitness → Perfil → Cuentas vinculadas → Strava.</p>` : ''}
      <a class="btn ghost" href="https://www.strava.com/dashboard" target="_blank" rel="noopener">Abrir Strava</a>
    </div>`;
  ultimaSyncStrava();
  $('#st-sync').addEventListener('click', sincronizarStrava);
  $$('[data-desc]').forEach(b => b.addEventListener('click', () => { const x = reg.find(y => y.strava_id === b.dataset.desc); if (x) descartarDeStrava(x); }));
}
async function repoApi(path, opts = {}) {
  return fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/${path}`, {
    ...opts, cache: 'no-store', headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json' },
  });
}

// ---------- Análisis del entrenador (Gemini) ----------
const enCurso = new Set();
const fallidos = new Map();   // ref → motivo (no se reintenta solo hasta que lo pidas)
// Huella de las series con las que se hizo un análisis (si la detección mejora, el análisis se rehace solo).
const firmaSeries = rs => `<!-- series:${rs.n}@${rs.ritmo} -->`;
const reanalizados = new Set();
function seriesCaducadas(e) {
  const a = analisisDe(e), rs = a && resumenSeries(e);
  return !!(rs && !a.includes('ajuste aplicado') && !a.includes(firmaSeries(rs)));
}
async function reanalizarSeries(e) {
  const ref = refDe(e);
  if (!cfg.gemini || reanalizados.has(ref) || enCurso.has(ref)) return;
  reanalizados.add(ref);
  await borrarAnalisis(e).catch(() => {});
  analizarAuto(e);
}
async function analizarAuto(e, ca) {
  const ref = refDe(e);
  if (enCurso.has(ref)) return;
  // Si ese día hay varias actividades, se espera a resolver repetidas / unificarlas (no se analizan los trozos).
  if (csv('entrenos').rows.filter(r => r.fecha === e.fecha).length > 1) return;
  enCurso.add(ref);
  try { await analizarSesion(e, ca); }
  catch (err) { fallidos.set(ref, err.message); }
  finally { enCurso.delete(ref); if (seccion === 'run' && runTab === 'resumen') renderRun(ahora().fecha); }
}
// Series reales detectadas en Strava para una sesión (también si está unificada: "id1+id2").
let memoSeries = { txt: null, reg: null, J: {}, map: null, res: new Map() };
function seriesDe(e) {
  const txt = D.intervalos?.text || '', regRows = csv('stravaReg').rows;
  if (memoSeries.txt !== txt || memoSeries.reg !== regRows) {
    let J = {};
    try { J = JSON.parse(txt || '{}'); } catch { J = {}; }
    memoSeries = { txt, reg: regRows, J, map: new Map(regRows.map(r => [r.strava_id, r])), res: new Map() };
  }
  const clave = e.strava_id || '';
  if (!memoSeries.res.has(clave)) memoSeries.res.set(clave, calcSeries(e, memoSeries.J, memoSeries.map));
  return memoSeries.res.get(clave);
}
function calcSeries(e, J, reg) {
  // Actividades de la sesión en orden cronológico (los ids de Strava crecen con el tiempo).
  const ids = (e.strava_id || '').split('+').filter(Boolean).sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  const acts = ids.map(id => {
    const j = J[id] || {}, r = reg.get(id) || {};
    const km = num(j.km) || num(r.distancia_km), seg = num(j.seg) || num(r.duracion_min) * 60;
    return { id, j, km, seg, ritmoS: km ? seg / km : 0, fc: num(r.fc_media) || null };
  }).filter(a => a.km);
  // En una sesión unificada, una actividad corta y continua claramente más rápida que la más lenta (≥12 %) es una serie entera.
  const lenta = Math.max(0, ...acts.map(a => a.ritmoS));
  const reps = [], descansos = [];
  for (const a of acts) {
    const corta = acts.length > 1 && a.km <= 1.2 && a.ritmoS && a.ritmoS <= lenta * 0.88;   // actividad corta y rápida = una serie entera
    if (a.j.reps?.length && !corta) { reps.push(...a.j.reps); descansos.push(...(a.j.descansos || [])); }
    else if (corta || (acts.length > 1 && a.km <= 2.5 && a.ritmoS && a.ritmoS <= lenta * 0.88)) {
      reps.push({ km: a.km, seg: a.seg, ritmo: segTxt(a.ritmoS), fc: a.fc });
    }
  }
  return { reps: reps.length >= 2 ? reps : [], descansos: reps.length >= 2 ? descansos : [], analizada: acts.some(a => a.j.v) };
}
const segTxt = s => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
// Series de una sesión: de intervalos.json (Strava) o, si no, de la línea «Series: …» guardada en las notas.
function seriesSesion(e) {
  const sr = seriesDe(e);
  if (sr.reps.length) return sr;
  const m = (e.notas || '').match(/Series: \d+ a [\d:]+\/km \[([^\]]+)\]/);
  if (!m) return sr;
  const reps = m[1].split(' ').filter(Boolean).map(x => {
    const [mm, rit] = x.split('@'), km = num(mm) / 1000, [a, b] = (rit || '0:0').split(':').map(Number);
    return { km, seg: Math.round((a * 60 + b) * km), ritmo: rit, fc: null };
  });
  return { reps, descansos: [] };
}
// Resumen para mostrar: ritmo medio de serie (sin descansos) y nº de series.
function resumenSeries(e) {
  const sr = seriesSesion(e);
  if (!sr.reps.length) return null;
  const seg = sr.reps.reduce((a, r) => a + r.seg, 0), km = sr.reps.reduce((a, r) => a + r.km, 0);
  return { n: sr.reps.length, ritmo: segTxt(seg / km), reps: sr.reps,
    descanso: sr.descansos.length ? segTxt(sr.descansos.reduce((a, b) => a + b, 0) / sr.descansos.length) : '' };
}
const lineaSeries = rs => `Series: ${rs.n} a ${rs.ritmo}/km [${rs.reps.map(r => `${Math.round(r.km * 1000)}m@${r.ritmo}`).join(' ')}]`;
const kmTxt = v => String(Math.round(num(v) * 100) / 100).replace('.', ',');
// Guarda las series en las notas del entreno (una vez), para que queden en el historial y las vea el agente.
const seriesGuardadas = new Set();
async function registrarSeries(e) {
  const rs = resumenSeries(e);
  if (!rs || seriesGuardadas.has(e._raw)) return;
  const nueva = lineaSeries(rs), trozos = (e.notas || '').split(/\s+·\s+/).filter(Boolean);
  const k = trozos.findIndex(x => /^Series: \d/.test(x));
  if (k >= 0 && trozos[k] === nueva) return;                 // ya está al día
  if (k >= 0) trozos[k] = nueva; else trozos.push(nueva);    // nueva o actualizada (p. ej. tras mejorar la detección)
  seriesGuardadas.add(e._raw);
  const { header } = csv('entrenos');
  const linea = toLine(header, { ...e, notas: limpio(trozos.join(' · ')) });
  await modify('entrenos', t => t.split('\n').map(l => (l === e._raw ? linea : l)).join('\n'), `series registradas ${e.fecha}: ${rs.n} a ${rs.ritmo}`).catch(() => {});
}

// Regla común de los prompts que escriben el plan: así las tarjetas de sesión se entienden de un vistazo.
const FORMATO_DETALLE = 'En "detalle" usa palabras completas (calentamiento, enfriamiento, descanso; nunca cal., descal. ni rec.), une los bloques con " + " y el resto con " · ". Ejemplo de calidad: "2.0 km calentamiento Z2 + 3×1000 m a 5:30–5:35/km (descanso 2 min caminando) + 1.5 km enfriamiento · alerta FC 152 ppm". Fuerza: cada ejercicio con sus series, "Flexiones 3×13 · Remo 2×10".';
function promptCoach(e) {
  const p = perfil(), { fecha } = ahora();
  const planTxt = planRows().filter(x => x.fecha >= addDays(fecha, -7)).map(x => `${x.fecha} ${x.dia}: ${x.sesion} — ${x.detalle}`).join('\n');
  const hist = csv('entrenos').rows.filter(x => x.fecha >= addDays(fecha, -35)).map(x =>
    `${x.fecha} ${x.tipo} ${x.distancia_km}km ${x.duracion_min}min ${x.ritmo_min_km}/km FC${x.fc_media || '?'} RPE${x.rpe || '?'} ${x.notas} (${x.fuente})`).join('\n');
  const planHoy = planRows().find(x => x.fecha === e.fecha);
  return `Eres APEX, mi entrenador de running (media distancia, prevención de lesiones). Hoy es ${fecha}.
Atleta: ${p.peso_kg} kg, ${p.edad} años. Objetivo: ${p.objetivo_carrera} el ${p.fecha_objetivo}.${p.carrera_previa && p.fecha_previa >= ahora().fecha ? ` Carrera intermedia: ${p.carrera_previa} el ${p.fecha_previa}.` : ""} Días: ${p.dias_entreno}. Molestias: ${p.molestias}.
Zonas: rodajes Z2 con alerta de FC en 148–152 ppm. Mi Fitness es más fiable que Strava (Strava infla la distancia ~2–4 %).
Reglas: progresión prudente (≤10 % de volumen semanal), descarga cada 3–4 semanas, ACWR >1,3 = vigilar. Si hay dolor o molestia: no progresar y recomendar consultar a un profesional. Sin consejos médicos.

SESIÓN A ANALIZAR: ${e.fecha} ${e.tipo} ${e.distancia_km} km en ${e.duracion_min} min (${e.ritmo_min_km}/km), FC media ${e.fc_media || '?'}, desnivel ${e.desnivel_m || '?'}, RPE ${e.rpe || '?'}, notas: "${e.notas}", fuente ${e.fuente}.
${(() => { const sr = seriesSesion(e); return sr.reps.length ? `SERIES REALES (detectadas en Strava segundo a segundo, SIN los descansos): ${sr.reps.map((r, i) => `S${i + 1} ${Math.round(r.km * 1000)} m a ${r.ritmo}/km${r.fc ? ` (${r.fc} ppm)` : ''}`).join('; ')}${sr.descansos.length ? `; descansos de ~${segTxt(sr.descansos.reduce((a, b) => a + b, 0) / sr.descansos.length)}` : ''}. Valora el ritmo de las series con ESTOS datos, no con el ritmo medio total (que incluye calentamiento y descansos).\n` : ''; })()}Sesión planificada ese día: ${planHoy ? `${planHoy.sesion} — ${planHoy.detalle}` : 'ninguna'}.

Historial 5 semanas:
${hist}

Plan actual:
${planTxt}

Fuerza y otras actividades de los últimos 7 días:
${fzRows().filter(x => x.fecha >= addDays(fecha, -7)).map(x => `${x.fecha} ${x.rutina} ${x.duracion_min}min RPE${x.rpe || '?'} ${x.notas || ''}`).join('\n') || 'ninguna'}

Analiza si la sesión se hizo bien respecto a lo planificado (ritmo, FC/zona, volumen, sensaciones) y qué mejorar.
REPROGRAMACIÓN (evaluación previa): antes de proponer cualquier cambio, analiza los últimos 7 días completos y sus NOTAS y clasifica:
- Caso A · sobrecarga o molestias (fatiga acumulada, pulso anormalmente alto en rodajes suaves, dolor articular o muscular; prioridad máxima con ${p.peso_kg} kg) → descarga o ajuste conservador.
- Caso B · semana en blanco o muy bajo volumen por agenda (0–1 entrenos o volumen muy inferior al previsto por tiempo, trabajo o clima, con buenas sensaciones) → NO descargar: reactivación con carga controlada (si la semana siguiente era de descarga, pásala a carga normal/activación; alarga progresivamente el rodaje Z2; cambia series cortas de velocidad por bloques de umbral de media, sin subir el impacto articular).
- Sesión cortada o volumen incumplido: lee SIEMPRE las notas antes de reducir carga o intensidad. Si el motivo es externo (falta de tiempo, agenda, clima) y las sensaciones son buenas, NO lo trates como fatiga ni sobrecarga: mantén el plan o redistribuye el volumen perdido en la siguiente sesión clave (tirada o calidad), sin pasar de +10 % semanal.
- Normal → solo ajusta si los datos lo justifican; si no, "necesario": false.
Si ajustas: solo fechas posteriores a ${fecha}, máximo 3 semanas, mantén los días de entrenamiento (martes, jueves y domingo de running) y el estilo del detalle (ritmos en min/km y la alerta para el Xiaomi Watch 2). Es solo una PROPUESTA: el atleta la confirma antes de aplicarla.
${FORMATO_DETALLE}
Estima también el tiempo de recuperación en horas como lo haría Mi Fitness (rodaje suave 12–24 · rodaje exigente 24–36 · series o tempo 36–48 · tirada larga o competición 48–72), según intensidad, FC, RPE y carga reciente.
Responde SOLO JSON:
{"recuperacion_h":24,"valoracion":"bien|regular|mejorable","titulo":"frase corta (máx 8 palabras)","positivo":["máx 3, frases cortas"],"mejorar":["máx 3, frases cortas"],
"diagnostico":{"caso":"A|B|normal","texto":"máx 2 frases: qué ves en los últimos 7 días y por qué descargas, mantienes o reactivas"},
"ajuste":{"necesario":false,"motivo":"una frase","sesiones":[{"fecha":"AAAA-MM-DD","dia":"mar","sesion":"rodaje Z2","detalle":"..."}]}}`;
}
async function analizarSesion(e, ca) {
  // Otro dispositivo (móvil/iPad) puede haberla analizado ya: se comprueba antes de gastar una llamada a Gemini.
  try {
    const fresco = await getFile(FILES.analisis);
    D.analisis = fresco;
    if (fresco.text.includes(`<!-- ref:${refDe(e)} -->`)) return analisisDe(e);
  } catch { /* si falla la comprobación, se analiza igualmente */ }
  // Si lo cancelas, queda pendiente («toca para reintentar») y no se relanza solo.
  const out = await geminiJSON(promptCoach(e), null, null, { senal: ca?.senal }).catch(err => { if (err.cancelado) fallidos.set(refDe(e), err.message); throw err; });
  ca?.escribir();
  const v = ['bien', 'regular', 'mejorable'].includes(out.valoracion) ? out.valoracion : 'regular';
  const { fecha } = ahora();
  const ses = (out.ajuste?.necesario && Array.isArray(out.ajuste.sesiones) ? out.ajuste.sesiones : [])
    .filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s.fecha) && s.fecha > fecha && s.sesion).slice(0, 21);
  const rsA = resumenSeries(e);
  const bloque = [
    `## ${e.fecha} · ${e.tipo} ${e.distancia_km} km <!-- ref:${refDe(e)} -->${rsA ? ' ' + firmaSeries(rsA) : ''}`,
    `**Valoración:** ${v} — ${limpio(out.titulo || '')}`,
    ...(out.positivo || []).slice(0, 3).map(x => `- ✅ ${limpio(x)}`),
    ...(out.mejorar || []).slice(0, 3).map(x => `- 🔧 ${limpio(x)}`),
    ...(out.diagnostico?.texto ? [`**Diagnóstico:** ${['A', 'B'].includes(out.diagnostico.caso) ? `caso ${out.diagnostico.caso} · ` : ''}${limpio(out.diagnostico.texto)}`] : []),
    ses.length ? `**Ajuste propuesto:** ${limpio(out.ajuste.motivo || '')}` : '**Ajuste del plan:** no necesario',
    ...ses.map(s => `<!-- plan:${s.fecha}|${limpio(s.dia)}|${limpio(s.sesion)}|${detallePlan(s.detalle)} -->`),
  ].join('\n');
  await modify('analisis', t => t.replace(/\n*$/, '\n\n') + bloque + '\n', `análisis ${e.fecha} ${e.tipo}`);
  // Sin el dato de Mi Fitness, la recuperación la estima APEX (nunca pisa la de Mi Fitness).
  if (!csv('recuperacion').rows.some(r => r.fecha === e.fecha)) await guardarRecuperacion(e.fecha, out.recuperacion_h, 'estimado').catch(() => {});
  return bloque;
}
function propuestaDe(a) {
  return [...a.matchAll(/<!-- plan:([^|]+)\|([^|]*)\|([^|]*)\|(.*?) -->/g)].map(m => ({ fecha: m[1], dia: m[2], sesion: m[3], detalle: m[4] }));
}
// Regla de reprogramación: nada se escribe en el plan sin confirmación. «fechas» = días que el atleta deja marcados.
async function mantenerPlan(e) {
  await modify('analisis', t => t.replace(`<!-- ref:${refAn(e)} -->`, `<!-- ref:${refAn(e)} --> ✖️ plan original mantenido`), 'plan original mantenido');
}
async function aplicarAjuste(e, a, fechas) {
  const nuevas = propuestaDe(a).filter(s => !fechas || fechas.includes(s.fecha)), motivo = (a.match(/\*\*Ajuste propuesto:\*\* (.+)/) || [])[1] || '';
  const { fecha } = ahora();
  await modify('plan', t => {
    const ls = t.split('\n');
    const esFila = l => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l);
    const filas = new Map(ls.filter(esFila).map(l => [l.split('|')[1].trim(), l]));
    nuevas.forEach(s => filas.set(s.fecha, `| ${s.fecha} | ${s.dia} | ${s.sesion} | ${s.detalle} |`));
    const ordenadas = [...filas.keys()].sort().map(k => filas.get(k));
    const resto = ls.filter(l => !esFila(l) && !/^Último ajuste/.test(l));
    let iSep = resto.findIndex(l => /^\|\s*-{3}/.test(l));
    if (iSep < 0) { resto.push('', '| fecha | día | sesión | detalle |', '|---|---|---|---|'); iSep = resto.length - 1; }
    resto.splice(iSep + 1, 0, ...ordenadas);
    const iTitulo = resto.findIndex(l => l.startsWith('# '));
    resto.splice(iTitulo + 1, 0, `Último ajuste (${fecha}): ${motivo}`);
    return resto.join('\n');
  }, typeof e === 'string' ? `ajuste del plan tras la revisión ${e}` : `ajuste del plan tras ${e.tipo} del ${e.fecha}`);
  await modify('analisis', t => t.replace(`<!-- ref:${refAn(e)} -->`, `<!-- ref:${refAn(e)} --> ✔️ ajuste aplicado`), 'ajuste aplicado');
}

// ---------- Inmersión: análisis a pantalla completa sobre negro ----------
const IC = {
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ritmo: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/>',
  corazon: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M7.5 12h2.5l1.5-2 2 4 1.5-2h1.5"/>',
  llama: '<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-10 3 2 4 4 4 6 1-1 2-2 2-3 2 2 2 4 2 7 0 3-2 6-6 6z"/>',
  monte: '<path d="M3 19l6-10 4 6 3-4 5 8z"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  diana: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  nota: '<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/>',
  trofeo: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6"/>',
  regular: '<circle cx="12" cy="12" r="9"/><path d="M8 15h8M9 9.5h.01M15 9.5h.01"/>',
  llave: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>',
};
const ic = k => `<svg viewBox="0 0 24 24" class="im-ic">${IC[k]}</svg>`;

// Abre/cierra la capa negra con la animación de círculo desde el punto tocado.
function abrirCapa(ev, clase, html) {
  const ov = $('#inmersion');
  ov.style.setProperty('--x', (ev?.clientX ?? innerWidth / 2) + 'px');
  ov.style.setProperty('--y', (ev?.clientY ?? innerHeight / 3) + 'px');
  ov.className = clase;
  ov.ontouchstart = ov.ontouchend = ov.onwheel = null;
  ov.innerHTML = html;
  ov.hidden = false;
  document.body.classList.add('inmerso');
  navPush();
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('open')));
  const cerrar = () => {
    ov.classList.remove('open');
    setTimeout(() => { ov.hidden = true; ov.innerHTML = ''; document.body.classList.remove('inmerso'); }, 560);
  };
  $('#im-close').addEventListener('click', cerrar);
  return cerrar;
}

// Próximas sesiones a pantalla completa: solo la noria.
function abrirProximas(tarjetasHTML, n, ev, inicio = 0, tono = '') {
  ruedaIdx = inicio; ruedaN = n;
  abrirCapa(ev, `im-prox ${tono}`.trim(), `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="prox-wrap">
      <div class="rueda" id="rueda">${tarjetasHTML}
        ${n > 1 ? `<div class="rueda-dots">${Array.from({ length: n }, (_, i) => `<i data-d="${i}"></i>`).join('')}</div>` : ''}
      </div>
      ${n > 1 ? '<p class="rueda-hint">Desliza ↑↓ · toca para ver la sesión</p>' : ''}
    </div>`);
  colocarRueda();
  $$('#rueda .next').forEach(c => c.addEventListener('click', () => {
    const i = +c.dataset.i;
    if (i !== ruedaIdx) { ruedaIdx = i; colocarRueda(); } else c.classList.toggle('flipped');
  }));
  const ov = $('#inmersion');
  let y0 = 0, x0 = 0, bloqueo = 0;
  ov.ontouchstart = e => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; };
  ov.ontouchend = e => {
    const dy = e.changedTouches[0].clientY - y0, dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dy) > 35 && Math.abs(dy) > Math.abs(dx)) girarRueda(dy < 0 ? 1 : -1);
  };
  ov.onwheel = e => { if (Date.now() < bloqueo) return; e.preventDefault(); bloqueo = Date.now() + 350; girarRueda(e.deltaY > 0 ? 1 : -1); };
}

// ---------- Completar datos que faltan de una sesión (desde su análisis): foto, galería o manual ----------
const faltan = e => [!num(e.fc_media) && 'FC media', !num(e.rpe) && 'esfuerzo y sensaciones'].filter(Boolean);
const CF_ICO = {
  cam: '<svg viewBox="0 0 24 24" class="im-ic"><path d="M3.5 8.5h3.2l1.8-2.5h7l1.8 2.5h3.2v10.5h-17z"/><circle cx="12" cy="13.5" r="3.6"/></svg>',
  gal: '<svg viewBox="0 0 24 24" class="im-ic"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 15.5l-5-5-9.5 9"/></svg>',
  man: '<svg viewBox="0 0 24 24" class="im-ic"><path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
};
function faltanHTML(e) {
  const f = faltan(e);
  if (!f.length) return '';
  return `<section class="im-sec falta" id="cf">
    <h4>${ICO.aviso} Faltan datos</h4>
    <p class="im-mot">Falta: <b>${f.join(' · ')}</b>. Complétalo y rehago el análisis con todo.</p>
    <div class="cf-ops">
      <label class="cf-op" for="cf-cam">${CF_ICO.cam}<span>Foto</span><input type="file" id="cf-cam" accept="image/*" capture="environment" hidden></label>
      <label class="cf-op" for="cf-gal">${CF_ICO.gal}<span>Galería</span><input type="file" id="cf-gal" accept="image/*" hidden></label>
      <button class="cf-op" id="cf-man">${CF_ICO.man}<span>Manual</span></button>
    </div>
    <p class="im-mot cf-estado" id="cf-estado"></p>
    <div class="cf-form" id="cf-form" hidden>
      <div class="cf-grid">
        <label>FC media<input id="cf-fc" type="number" inputmode="numeric" value="${esc(e.fc_media || '')}" placeholder="145"></label>
        <label>FC máx.<input id="cf-fcmax" type="number" inputmode="numeric" placeholder="168"></label>
        <label>Distancia (km)<input id="cf-km" type="number" inputmode="decimal" step="0.01" value="${esc(e.distancia_km)}"></label>
        <label>Tiempo (min)<input id="cf-min" type="number" inputmode="decimal" step="0.1" value="${esc(e.duracion_min)}"></label>
        <label>Desnivel (m)<input id="cf-des" type="number" inputmode="numeric" value="${esc(e.desnivel_m || '')}"></label>
        <label>Cadencia<input id="cf-cad" type="number" inputmode="numeric" placeholder="165"></label>
      </div>
      <span class="cf-lbl">Esfuerzo percibido (RPE)</span>
      <div class="cf-rpe">${Array.from({ length: 10 }, (_, i) => `<button data-rpe="${i + 1}" class="${num(e.rpe) === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
      <label>Sensaciones<input id="cf-sens" placeholder="p. ej. piernas frescas, rodillas bien"></label>
      <button class="im-btn" id="cf-ok">Guardar y reanalizar</button>
    </div>
  </section>`;
}
function bindFaltan(e) {
  const box = $('#cf');
  if (!box) return;
  let rpe = num(e.rpe) || 0, extraFoto = '';
  const abrir = () => { $('#cf-form').hidden = false; };
  $('#cf-man').addEventListener('click', abrir);
  $$('[data-rpe]', box).forEach(b => b.addEventListener('click', () => { rpe = +b.dataset.rpe; $$('[data-rpe]', box).forEach(x => x.classList.toggle('on', x === b)); }));
  const leer = async file => {
    abrir();
    $('#cf-estado').textContent = 'Leyendo la captura…';
    const ca = cargaAnalisis('Leyendo', ['Buscando distancia y tiempo…', 'Buscando pulsaciones…', 'Últimos datos…']);
    try {
      const x = await geminiJSON(`Extrae los datos de esta captura de una app o reloj de running (Mi Fitness, Strava, Xiaomi…).
Responde SOLO JSON: {"distancia_km":null,"duracion_min":null,"fc_media":null,"fc_max":null,"cadencia":null,"desnivel_m":null,"extra":"parciales u otros datos útiles, breve"}
duracion_min en minutos decimales (tiempo en movimiento si aparece). Usa null si un dato no aparece.`, await fotoBase64(file), null, { senal: ca.senal });
      await ca.fin(true);
      const poner = (id, v, dec) => { if (v != null && num(v)) $(id).value = dec ? r1(num(v)) : Math.round(num(v)); };
      poner('#cf-fc', x.fc_media); poner('#cf-fcmax', x.fc_max); poner('#cf-cad', x.cadencia); poner('#cf-des', x.desnivel_m);
      if (num(x.distancia_km)) $('#cf-km').value = Math.round(num(x.distancia_km) * 100) / 100;
      poner('#cf-min', x.duracion_min, true);
      extraFoto = limpio(x.extra || '');
      $('#cf-estado').textContent = '✓ Datos leídos. Revísalos, marca tu esfuerzo y guarda.';
    } catch (err) { ca.fin(false); $('#cf-estado').textContent = err.message; }
  };
  ['#cf-cam', '#cf-gal'].forEach(s => $(s).addEventListener('change', ev => ev.target.files[0] && leer(ev.target.files[0])));
  $('#cf-ok').addEventListener('click', async () => {
    const b = $('#cf-ok');
    const km = num($('#cf-km').value) || num(e.distancia_km), min = num($('#cf-min').value) || num(e.duracion_min);
    if (!km || !min) return toast('Indica distancia y tiempo');
    b.disabled = true; b.textContent = 'Guardando…';
    const cg = cargaApex('calienta', 'Guardando', { sub: 'Tu sesión de running' });
    const seg = Math.round((min / km) * 60);
    const extras = [$('#cf-fcmax').value && `FC máx ${Math.round(num($('#cf-fcmax').value))}`, $('#cf-cad').value && `cadencia ${Math.round(num($('#cf-cad').value))}`,
      limpio($('#cf-sens').value), extraFoto].filter(Boolean);
    const { header } = csv('entrenos');
    const nuevo = { ...e,
      distancia_km: Math.round(km * 100) / 100, duracion_min: r1(min), ritmo_min_km: `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`,
      fc_media: Math.round(num($('#cf-fc').value)) || e.fc_media, desnivel_m: Math.round(num($('#cf-des').value)) || e.desnivel_m,
      rpe: rpe || e.rpe, carga: (rpe || num(e.rpe)) ? Math.round((rpe || num(e.rpe)) * min) : e.carga,
      notas: limpio([e.notas, ...extras].filter(Boolean).join(' · ')) };
    delete nuevo._raw;
    const linea = toLine(header, nuevo);
    try {
      await modify('entrenos', t => t.split('\n').map(l => (l === e._raw ? linea : l)).join('\n'), `completa datos ${e.fecha} ${nuevo.distancia_km} km`);
      await borrarAnalisis(e);
      await cg.fin(true);
      const guardado = csv('entrenos').rows.find(r => r._raw === linea) || { ...nuevo, _raw: linea };
      if (cfg.gemini) {
        b.textContent = 'Reanalizando con los datos nuevos…';
        const ca = cargaAnalisis();
        await analizarSesion(guardado, ca).then(() => ca.fin(true, 'Analizado'), err => { ca.fin(false); toast(err.message); });
      }
      toast('Datos completados ✓');
      render();
      inmersion(guardado);
    } catch (err) { cg.fin(false); toast(err.message); b.disabled = false; b.textContent = 'Guardar y reanalizar'; }
  });
}
// Quita el análisis anterior de una sesión (para rehacerlo con datos nuevos).
async function borrarAnalisis(e) {
  const marca = `<!-- ref:${refAn(e)} -->`;
  if (!(D.analisis?.text || '').includes(marca)) return;
  await modify('analisis', t => {
    const L = t.split('\n'), i = L.findIndex(l => l.startsWith('## ') && l.includes(marca));
    if (i < 0) return t;
    let j = i + 1;
    while (j < L.length && !L[j].startsWith('## ')) j++;
    L.splice(i, j - i);
    return L.join('\n');
  }, `análisis ${typeof e === 'string' ? e : e.fecha}: se rehace con datos nuevos`);
}

function inmersion(e, ev) {
  const ov = $('#inmersion'), a = analisisDe(e), t = tipoSesion(`${e.tipo} ${e.notas}`);
  const x = ev?.clientX ?? innerWidth / 2, y = ev?.clientY ?? innerHeight / 3;
  const pos = a ? a.split('\n').filter(l => l.startsWith('- ✅')).map(l => l.slice(4)) : [];
  const mej = a ? a.split('\n').filter(l => l.startsWith('- 🔧')).map(l => l.slice(4)) : [];
  const prop = a ? propuestaDe(a) : [], aplicado = a?.includes('ajuste aplicado'), mantenido = a?.includes('plan original mantenido');
  const motivo = a ? (a.match(/\*\*Ajuste propuesto:\*\* (.+)/) || [])[1] || '' : '';
  const diag = a ? (a.match(/\*\*Diagnóstico:\*\* (.+)/) || [])[1] || '' : '';
  const d = new Date(e.fecha + 'T12:00:00Z'), vc = a ? valClase(a) : '';
  const stat = (k, lbl, v) => v ? `<div class="im-stat">${ic(k)}<b>${esc(v)}</b><span>${lbl}</span></div>` : '';
  ov.style.setProperty('--x', x + 'px'); ov.style.setProperty('--y', y + 'px');
  ov.className = `t-${t}`;
  ov.ontouchstart = ov.ontouchend = ov.onwheel = null;
  ov.innerHTML = `
    <button class="im-close" id="im-close" aria-label="Cerrar">${ICON_X}</button>
    <div class="im-content">
      ${(() => { const rs = resumenSeries(e); return rs
        ? `<div class="im-hero"><span class="sym big">${SIMBOLO[t]}</span>
            <b class="im-km">${rs.ritmo}<small>/km de serie</small></b>
            <span class="im-sub">${rs.n} series${rs.descanso ? ` · descanso ~${rs.descanso}` : ''} · ${DIAS_LARGOS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}</span>
            <span class="im-total">Sesión completa · <b>${kmTxt(e.distancia_km)} km</b> · <b>${esc(e.ritmo_min_km)}/km</b> de media · ${String(e.duracion_min).replace('.', ',')}'</span></div>`
        : `<div class="im-hero"><span class="sym big">${SIMBOLO[t]}</span>
            <b class="im-km">${esc(e.distancia_km)}<small>km</small></b>
            <span class="im-sub">${esc(e.tipo)} · ${DIAS_LARGOS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}</span></div>`; })()}
      <div class="im-stats">
        ${resumenSeries(e) ? '' : stat('reloj', 'tiempo', e.duracion_min && e.duracion_min + "'") + stat('ritmo', 'ritmo', e.ritmo_min_km && e.ritmo_min_km + '/km')}
        ${stat('corazon', 'FC media', e.fc_media && e.fc_media + ' ppm')}${stat('llama', 'esfuerzo', e.rpe && 'RPE ' + e.rpe)}
        ${stat('monte', 'desnivel', e.desnivel_m && '+' + e.desnivel_m + ' m')}
      </div>
      ${(() => {
        const sr = seriesDe(e);
        if (!sr.reps.length) return '';
        const segT = sr.reps.reduce((a, r) => a + r.seg, 0), kmT = sr.reps.reduce((a, r) => a + r.km, 0);
        return `<section class="im-sec plan"><h4>${ic('ritmo')} Series reales · sin descansos</h4>
          <p class="im-mot">${sr.reps.length} series · ritmo medio de serie <b>${segTxt(segT / kmT)}/km</b>${sr.descansos.length ? ` · descanso ~${segTxt(sr.descansos.reduce((a, b) => a + b, 0) / sr.descansos.length)}` : ''}</p>
          ${sr.reps.map((r, i) => `<div class="im-item"><span class="im-day">S${i + 1}</span><span><b>${r.ritmo}/km</b><br><small>${Math.round(r.km * 1000)} m en ${segTxt(r.seg)}${r.fc ? ` · ${r.fc} ppm` : ''}</small></span></div>`).join('')}
        </section>`;
      })()}
      ${faltanHTML(e)}
      ${a ? `
        <div class="im-val ${vc}">${ic({ ok: 'trofeo', mid: 'regular', bad: 'llave' }[vc])}<b>${esc(tituloAn(a))}</b></div>
        ${pos.length ? `<section class="im-sec ok"><h4>${ic('check')} Lo que has hecho bien</h4>${pos.map(p => `<div class="im-item">${ic('check')}<span>${esc(p)}</span></div>`).join('')}</section>` : ''}
        ${mej.length ? `<section class="im-sec mej"><h4>${ic('diana')} A mejorar</h4>${mej.map(p => `<div class="im-item">${ic('diana')}<span>${esc(p)}</span></div>`).join('')}</section>` : ''}
        <section class="im-sec plan"><h4>${ic('calendario')} Plan</h4>
          ${diag ? `<p class="im-diag">${esc(diag)}</p>` : ''}
          ${prop.length ? propuestaHTML(prop, motivo, aplicado, mantenido)
          : '<p class="im-mot">El plan sigue igual: no hace falta ajustar nada.</p>'}
        </section>`
      : `<button class="im-btn" id="im-go">${cfg.gemini ? 'Analizar este entreno' : 'Añade la clave de Gemini en Ajustes'}</button>`}
      ${(() => {
        // Entrenamiento unificado: «Parciales: 2.2 km 15' a 6:55 · 1 km 5.3' a 5:18 · …» → una fila por parcial.
        const trozos = (e.notas || '').replace(/^Parciales:\s*/, '').split(/\s+·\s+/);
        const pars = /^Parciales:/.test(e.notas || '') ? trozos.filter(x => /^\d[\d.]*\s*km\s/.test(x)) : [];
        const resto = (pars.length ? trozos.filter(x => !pars.includes(x)) : (e.notas || '').split(/\s+·\s+/)).filter(x => !/^Series: \d/.test(x)).join(' · ');
        return ''   // los parciales por actividad no se muestran: el desglose útil son las series reales
          + (resto ? `<section class="im-sec"><h4>${ic('nota')} Notas</h4><p class="im-mot">${esc(resto)}</p></section>` : '');
      })()}
      <div class="im-links">${(e.strava_id || '').includes('+') ? '<button class="im-link" id="im-separar">Revisar las actividades de este día</button>' : ''}<button class="im-link" id="im-cele">Repetir celebración</button><button class="im-link" id="im-sim">Simular sincronización</button></div>
    </div>`;
  ov.hidden = false;
  document.body.classList.add('inmerso');
  navPush();
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('open')));
  const cerrar = () => {
    ov.classList.remove('open');
    setTimeout(() => { ov.hidden = true; document.body.classList.remove('inmerso'); }, 560);
  };
  $('#im-close').addEventListener('click', cerrar);
  bindFaltan(e);
  $('#im-cele')?.addEventListener('click', () => { cerrar(); setTimeout(() => celebrarRun(e), 600); });
  $('#im-sim')?.addEventListener('click', () => { cerrar(); setTimeout(() => simularSync(e), 600); });
  $('#im-separar')?.addEventListener('click', async () => {
    const b = $('#im-separar'); b.disabled = true; b.innerHTML = '<i class="spinner"></i> Separando…';
    try { await separarSesion(e); cerrar(); setTimeout(() => { render(); }, 600); }
    catch (err) { toast(err.message); b.disabled = false; b.textContent = 'Revisar las actividades de este día'; }
  });
  bindPropuesta(e, a, cerrar, () => inmersion(e));
  $('#im-go')?.addEventListener('click', async () => {
    if (!cfg.gemini) { cerrar(); irA('ajustes'); return; }
    const b = $('#im-go'); b.disabled = true; b.textContent = 'Analizando…';
    const ca = cargaAnalisis();
    try { await analizarSesion(e, ca); await ca.fin(true, 'Analizado'); inmersion(e); } catch (err) { ca.fin(false); toast(err.message); b.disabled = false; b.textContent = 'Analizar este entreno'; }
  });
}


function renderAjustes() {
  $('#v-ajustes').innerHTML = `
    <div class="card stack">
      <h3>Conexión con tus datos (GitHub)</h3>
      <label>Usuario<input id="c-owner" value="${esc(cfg.owner)}" autocapitalize="off"></label>
      <label>Repositorio<input id="c-repo" value="${esc(cfg.repo)}" autocapitalize="off"></label>
      <label>Clave (token)<input id="c-token" type="password" value="${esc(cfg.token)}" placeholder="github_pat_…" autocapitalize="off"></label>
    </div>
    <div class="card stack">
      <h3>Análisis de fotos (Gemini, gratis)</h3>
      <label>Clave de Gemini<input id="c-gem" type="password" value="${esc(cfg.gemini)}" placeholder="AIza…" autocapitalize="off"></label>
      <ol class="steps">
        <li>Abre <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> con tu cuenta de Google.</li>
        <li>Pulsa <b>Create API key</b> (no pide tarjeta), cópiala y pégala arriba.</li>
      </ol>
      <p class="muted">Plan gratuito: Google puede usar las fotos para mejorar sus productos.${cfg.gModels?.length ? ` Modelo: ${esc(cfg.gModels[0].replace('models/', ''))}.` : ''}</p>
    </div>
    <button class="btn primary" id="c-save">Guardar y conectar</button>
    ${(() => { const c = RG.conConfig(cargaCfg()), n = ajustesLog().length; return `<div class="card stack">
      <h3>Exceso de carga (fútbol y otros deportes)</h3>
      <p class="muted">Cada sincronización de Strava revisa las últimas ${c.ventana_horas} h. Si hay deporte no planificado de alto impacto, APEX te propone cómo reajustar la semana y no toca el plan hasta que lo confirmas.</p>
      <ul class="umbrales">
        <li>Esfuerzo relativo ≥ <b>${c.esfuerzo_relativo_actividad}</b> en una actividad o ≥ <b>${c.esfuerzo_relativo_dia}</b> en el día</li>
        <li>≥ <b>${c.duracion_con_fc_media_min}'</b> con FC media ≥ <b>${c.fc_media_lpm}</b></li>
        <li>FC máx. ≥ <b>${c.fc_max_lpm}</b> y ≥ <b>${c.duracion_con_fc_max_min}'</b></li>
        <li>Exceso de carga si supera <b>×${String(c.ratio_muy_alta).replace('.', ',')}</b> el esfuerzo de tu última tirada</li>
      </ul>
      <p class="muted">Umbrales en running/carga-externa.json (pídeselos cambiar a APEX).</p>
      <button class="btn ghost" id="c-ajustes">${n ? `Ver ajustes (${n})` : 'Sin ajustes todavía'}</button>
    </div>`; })()}
    <div class="card stack">
      <h3>Clave de GitHub (una vez)</h3>
      <ol class="steps">
        <li>Abre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a></li>
        <li>Repository access: <b>Only select repositories</b> → <b>agentes-running</b>.</li>
        <li>Permissions → Repository → <b>Contents: Read and write</b> → <b>Generate token</b>.</li>
      </ol>
    </div>
    ${cfg.gemini ? `<div class="card stack">
      <h3>Gemini: gasto y velocidad</h3>
      <div class="gasto-g">
        <div class="gg-top"><span>Gasto estimado este mes</span><b>${eur(gastoMes())} <small>de ${eur(topeGemini())}</small></b></div>
        <i class="gg-bar ${topeAlcanzado() ? 'lleno' : ''}"><em style="width:${Math.min(100, gastoMes() / Math.max(topeGemini(), 0.01) * 100)}%"></em></i>
        <label class="gg-tope">Tope mensual (€)<input id="c-gtope" type="number" inputmode="decimal" step="0.5" min="0" value="${topeGemini()}"></label>
        <p class="muted">Al llegar al tope la app deja de usar Gemini hasta el día 1 (0 = sin tope). Es una estimación con precios de pago; el plan gratuito no cuesta nada.</p>
      </div>
      <p class="muted">Mide cada modelo con tu clave. La app empieza siempre por el más rápido.</p>
      <div id="gp-res" class="gp-res"></div>
      <button class="btn ghost" id="c-gtest">Probar Gemini</button>
    </div>` : ''}
    <div class="card stack">
      <button class="btn ghost" id="c-install" hidden>Instalar en la pantalla de inicio</button>
      <a class="btn ghost" href="${CLAUDE_URL}" target="_blank" rel="noopener">Abrir el agente (Claude Code)</a>
      <p class="muted">APEX · versión ${VERSION} · ${ultimaCarga ? `datos actualizados ${haceCuanto(ultimaCarga)}` : 'sin datos cargados'}${colaRed.length ? ` · ${colaRed.length} cambios por subir` : ''}</p>
    </div>`;
  $('#c-ajustes')?.addEventListener('click', ev => verAjuste(ev));
  $('#c-gtope')?.addEventListener('change', e => {
    const v = Math.max(0, num(e.target.value)); cfg.gTope = v; saveCfg();
    toast(v ? `Tope de Gemini: ${eur(v)} al mes ✓` : 'Gemini sin tope de gasto ✓'); renderAjustes();
  });
  $('#c-gtest')?.addEventListener('click', async ev => {
    const b = ev.currentTarget;
    if (b.ctl) return b.ctl.abort();                 // mientras mide, el mismo botón cancela
    b.ctl = new AbortController(); b.textContent = 'Cancelar';
    try { await probarGemini($('#gp-res'), b.ctl.signal); } catch (e) { toast(e.message); }
    b.ctl = null; b.textContent = 'Volver a probar';
  });
  $('#c-save').addEventListener('click', () => {
    const gem = $('#c-gem').value.trim();
    if (gem !== cfg.gemini) cfg.gModels = [];
    Object.assign(cfg, { owner: $('#c-owner').value.trim(), repo: $('#c-repo').value.trim(), token: $('#c-token').value.trim(), gemini: gem });
    saveCfg(); toast('Conectando…'); cargar().then(() => { if (Object.keys(D).length) { toast('Conectado ✓'); irA('nutri'); } });
  });
  if (deferredInstall) { const b = $('#c-install'); b.hidden = false; b.onclick = () => deferredInstall.prompt(); }
}

// ---------- acciones ----------
async function borrarComida(raw) {
  if (!confirm('¿Borrar este alimento?')) return;
  try {
    await modify('comidas', t => { const ls = t.split('\n'); const i = ls.indexOf(raw); if (i > 0) ls.splice(i, 1); return ls.join('\n'); }, 'borra alimento');
    toast('Borrado'); render();
  } catch (e) { toast(e.message); }
}

// ---------- hoja "Añadir" ----------
let plato = [];            // alimentos pendientes de guardar
let comidaSel = null;
let valPend = null;        // valoración de APEX del plato pendiente { tono, texto }
let notaFoto = '';         // comentario de contexto para la próxima foto
// El plato sin guardar sobrevive a cerrar la app (la foto ya se ha borrado al analizarla).
try { const g = JSON.parse(localStorage.getItem('plato') || 'null'); if (g?.plato?.length) ({ plato, valPend, comidaSel } = g); } catch { /* nada guardado */ }
const recordarPlato = () => { try { localStorage.setItem('plato', JSON.stringify({ plato, valPend, comidaSel })); } catch { /* sin almacenamiento */ } };
let stream = null;

function abrirSheet(vista) {
  $('#sheet').hidden = false;
  navPush();
  if (seccion === 'fuerza') return formFuerza();
  if (seccion === 'run') { $('#sheet-title').textContent = 'Registrar entreno'; $('#sheet-body').innerHTML = '<div id="seg-body"></div>'; formEntreno(); return; }
  comidaSel ??= comidaPorHora(ahora().h);
  if (vista === 'cierre') return vistaCierre();
  if (vista === 'peso') return vistaPeso();
  vistaInicio();
}
function cerrarSheet() { pararCamara(); $('#sheet').hidden = true; $('#sheet').classList.remove('sobre'); }

function cabeceraComida() {
  return `<div class="chips meal-chips">${COMIDAS.map(c => `<button class="chip ${c === comidaSel ? 'on' : ''}" data-cs="${c}">${EMOJI[c]}${c}</button>`).join('')}</div>`;
}
function bindCabecera(rerender) {
  $$('[data-cs]').forEach(b => b.addEventListener('click', () => { comidaSel = b.dataset.cs; rerender(); }));
}

function vistaInicio() {
  $('#sheet-title').textContent = 'Añadir';
  $('#sheet-body').innerHTML = `
    ${cabeceraComida()}
    <p class="photo-title">Foto del plato · la IA detecta alimentos y kcal</p>
    <input id="foto-ctx" class="foto-ctx" maxlength="160" value="${esc(notaFoto)}" autocomplete="off"
      placeholder="Contexto opcional · p. ej. cena con amigos, compartido entre 3, frito en aceite">
    <div class="photo-pick">
      <label class="tile hero-tile" for="foto-in"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><path d="M3.5 8.5h3.2l1.8-2.5h7l1.8 2.5h3.2v10.5h-17z"/><circle cx="12" cy="13.5" r="3.6"/></svg></span><b>Hacer foto</b>
        <input type="file" id="foto-in" accept="image/*" capture="environment" hidden></label>
      <label class="tile hero-tile alt" for="gal-in"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 15.5l-5-5-9.5 9"/></svg></span><b>Galería</b>
        <input type="file" id="gal-in" accept="image/*" hidden></label>
    </div>
    <div class="tiles">
      <button class="tile" data-v="barras"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><path d="M4 5v14M7 5v14M9.5 5v14M13 5v14M15.5 5v14M20 5v14"/></svg></span><b>Código de barras</b></button>
      <button class="tile" data-v="texto"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></span><b>Describir</b></button>
      <button class="tile" data-v="base"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><path d="M5 4.5h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17.5a3 3 0 0 1 3-3h11"/></svg></span><b>Mi base</b></button>
      <button class="tile" data-v="peso"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 10a4.5 4.5 0 0 1 7 0l-3.5 3.5"/></svg></span><b>Peso</b></button>
      <button class="tile" data-v="cierre"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><rect x="7" y="6.5" width="10" height="11" rx="3"/><path d="M9 6.5l1-3.5h4l1 3.5M9 17.5l1 3.5h4l1-3.5M12 10v2.2l1.3 1"/></svg></span><b>Cerrar día</b></button>
    </div>
    ${platoHTML()}`;
  bindCabecera(vistaInicio);
  bindPlato(vistaInicio);
  $('#foto-ctx').addEventListener('input', e => (notaFoto = e.target.value));
  $('#foto-in').addEventListener('change', e => e.target.files[0] && analizarFoto(e.target.files[0]));
  $('#gal-in').addEventListener('change', e => e.target.files[0] && analizarFoto(e.target.files[0]));
  $$('[data-v]').forEach(b => b.addEventListener('click', () => ({
    barras: vistaBarras, texto: vistaTexto, base: vistaBase, peso: vistaPeso, cierre: vistaCierre,
  })[b.dataset.v]()));
}

function volver() { return `<button class="back" id="back">‹ Volver</button>`; }
function bindVolver() { $('#back')?.addEventListener('click', () => { pararCamara(); vistaInicio(); }); }

// Plato (carrito) compartido por todas las vías.
function platoHTML() {
  if (!plato.length) valPend = null;
  recordarPlato();
  if (!plato.length) return '';
  const tot = plato.reduce((s, x) => s + x.kcal, 0);
  return `<div class="plato">
    <div class="plato-head"><b>${EMOJI[comidaSel]}Tu ${comidaSel}</b><span>${fmt(tot)} kcal</span></div>
    ${valPend ? `<p class="meal-val t-${esc(valPend.tono)}"><span class="mv-ico">${ICO.apex}</span><span class="mv-txt">${esc(valPend.texto)}</span></p>` : ''}
    ${plato.map((x, i) => `<div class="item"><span class="grow name">${esc(x.alimento)}${x.fuente === 'estimado' ? ' <span class="tag">est.</span>' : ''}</span>
      <input class="g-in" type="number" inputmode="decimal" value="${x.cantidad_g}" data-gi="${i}" aria-label="gramos"><small class="muted">g</small>
      <b class="kc">${x.kcal}</b><button class="del" data-pi="${i}">${ICON_X}</button></div>`).join('')}
    <button class="btn primary" id="plato-save">Guardar ${comidaSel} · ${fmt(tot)} kcal</button>
  </div>`;
}
function bindPlato(rerender) {
  $$('[data-pi]').forEach(b => b.addEventListener('click', () => { plato.splice(+b.dataset.pi, 1); rerender(); }));
  $$('[data-gi]').forEach(inp => inp.addEventListener('change', () => { escalar(plato[+inp.dataset.gi], num(inp.value)); rerender(); }));
  $('#plato-save')?.addEventListener('click', guardarPlato);
}
function escalar(x, g) {
  if (!g || !x.cantidad_g) return;
  const k = g / x.cantidad_g;
  Object.assign(x, { cantidad_g: Math.round(g), kcal: Math.round(x.kcal * k), prot_g: r1(x.prot_g * k), hc_g: r1(x.hc_g * k), grasa_g: r1(x.grasa_g * k) });
}
async function guardarPlato() {
  const { fecha, hora } = ahora(), { header } = csv('comidas'), btn = $('#plato-save');
  btn.disabled = true; btn.textContent = 'Guardando…';
  const ca = cargaApex('nutri', 'Guardando', { comida: comidaSel, sub: comidaSel ? `${comidaSel[0].toUpperCase()}${comidaSel.slice(1)} · ${plato.length} alimento${plato.length > 1 ? 's' : ''}` : '' });
  try {
    await appendLines('comidas', plato.map(x => toLine(header, { fecha, hora, comida: comidaSel, ...x, alimento: limpio(x.alimento) })),
      `${comidaSel} (${plato.length} alimentos)`);
    // La valoración de la foto vale si el plato es toda la comida; si se suma a otra ya registrada, la app la rehace entera.
    const fv = plato[0].fecha || fecha, previas = csv('comidas').rows.filter(r => r.fecha === fv && r.comida === comidaSel).length;
    const kcalPlato = Math.round(plato.reduce((s, x) => s + x.kcal, 0));
    if (valPend && !previas) await guardarValoracion(fv, comidaSel, { ...valPend, kcal: kcalPlato }).catch(() => {});   // no bloquea la comida
    await ca.fin(true);
    plato = []; valPend = null; recordarPlato(); abiertas.add(comidaSel); cerrarSheet(); toast('Comida guardada ✓'); render();
  } catch (e) { ca.fin(false); toast(e.message); btn.disabled = false; }
}
// Una valoración por comida y día (la última sustituye a la anterior).
const VAL_COLS = ['fecha', 'comida', 'tono', 'texto', 'kcal'];   // kcal = subtotal de la comida al valorarla
const guardarValoracion = (f, c, v) => modify('valoraciones', t => {
  const ls = (t.trim() ? t : VAL_COLS.join(',')).split('\n').filter(l => l.trim() && !l.startsWith(`${f},${c},`));
  return [...ls, toLine(VAL_COLS, { fecha: f, comida: c, ...v })].join('\n');
}, `valoración ${c}`);
// Si el alimento está en la base, se usan sus valores (fuente=base).
function desdeBase(nombre, g) {
  const a = csv('alimentos').rows.find(x => norm(x.alimento) === norm(nombre) || x.alias.split('|').some(al => al && norm(al) === norm(nombre)));
  if (!a) return null;
  const k = g / 100;
  return { alimento: a.alimento, cantidad_g: Math.round(g), kcal: Math.round(num(a.kcal_100g) * k), prot_g: r1(num(a.prot_100g) * k),
    hc_g: r1(num(a.hc_100g) * k), grasa_g: r1(num(a.grasa_100g) * k), fuente: 'base' };
}

// ---------- Foto / texto con Gemini ----------
async function fotoBase64(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 896 / Math.max(img.width, img.height));   // 896 px: basta para reconocer el plato y sube antes
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
// Modelos Flash disponibles para la clave, del más nuevo al más ligero (respaldo si uno está saturado).
// Modelos a probar, en orden: el último que funcionó → alias estable "flash-latest" → Flash por versión → Flash-Lite.
// Si uno está saturado se salta al siguiente (la saturación es por modelo).
async function modelosGemini() {
  let lista = cfg.gModels;
  if (!lista?.length || cfg.gModelsV !== 3 || Date.now() - (cfg.gModelsT || 0) > 3 * 864e5) {
    const r = await fetch(`${GEMINI}/models?pageSize=200&key=${encodeURIComponent(cfg.gemini)}`);
    if (!r.ok) throw new Error('Clave de Gemini no válida (Ajustes)');
    const ms = ((await r.json()).models || [])
      .filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map(m => m.name).filter(n => /^models\/(gemini-(flash-latest|flash-lite-latest|[\d.]+-flash(-lite)?)|gemma-[\d.]+-(27|12)b-it)$/.test(n));
    const ver = n => parseFloat((n.match(/(?:gemini|gemma)-([\d.]+)/) || [])[1] || 0);
    // Flash (mejor calidad) → Flash-Lite (más cupo) → Gemma (cupo gratuito muy amplio, último recurso).
    const peso = n => (/gemma/.test(n) ? 5 + (/12b/.test(n) ? 1 : 0) : /flash-latest$/.test(n) ? 0 : /flash-lite-latest$/.test(n) ? 3 : n.includes('lite') ? 2 : 1);
    ms.sort((a, b) => peso(a) - peso(b) || ver(b) - ver(a));
    if (!ms.length) throw new Error('No encuentro un modelo Gemini Flash disponible para tu clave');
    const gemini = ms.filter(n => !/gemma/.test(n)).slice(0, 5), gemma = ms.filter(n => /gemma/.test(n)).slice(0, 2);
    lista = cfg.gModels = [...gemini, ...gemma]; cfg.gModelsT = Date.now(); cfg.gModelsV = 3; saveCfg();
  }
  return cfg.gOk && lista.includes(cfg.gOk) ? [cfg.gOk, ...lista.filter(m => m !== cfg.gOk)] : lista;
}
const dormir = ms => new Promise(r => setTimeout(r, ms));
// Cancelar: las tareas largas reciben la señal del botón «Cancelar» de la pantalla de carga (ca.senal).
const errCancelado = () => Object.assign(new Error('Cancelado'), { cancelado: true });
const conCancel = (p, senal) => !senal ? p : senal.aborted ? Promise.reject(errCancelado())
  : Promise.race([p, new Promise((_, ko) => senal.addEventListener('abort', () => ko(errCancelado()), { once: true }))]);
const REGLAS_VAL = `Además escribe "valoracion" como un nutricionista amable y cercano (tú eres APEX y me hablas de tú):
- 1 o 2 frases cortas (máx. 150 caracteres) sin comas y sin sermones ni consejos médicos.
- Di qué tipo de comida es (p. ej. "Desayuno ligero y alto en proteína") y cómo encaja en mi día según el contexto.
- Si es copiosa o parece social (con amigos o celebración) quita la culpa: celebra que la he disfrutado y si cabe en el gasto del día dilo ("Has disfrutado de un día libre sin salirte del déficit"); si no cabe propón compensar con suavidad.
- "tono": "ligero", "equilibrado" o "copioso".`;
// Toda comida del día lleva valoración: si falta (código de barras, base, chat sin ella) o la comida ha cambiado, se genera aquí.
const valIntentadas = new Set();
let valEnMarcha = false, valOtraVez = false;
async function completarValoraciones(f) {
  if (!cfg.gemini || !D.valoraciones) return;
  if (valEnMarcha) { valOtraVez = true; return; }
  valEnMarcha = true;
  try { await rondaValoraciones(f); } finally { valEnMarcha = false; }
  if (valOtraVez) { valOtraVez = false; completarValoraciones(ahora().fecha); }
}
// Todas las comidas que necesitan valoración se piden en UNA sola llamada (ahorra cupo y tiempo).
async function rondaValoraciones(f) {
  const vals = csv('valoraciones').rows.filter(v => v.fecha === f), pend = [];
  for (const c of COMIDAS) {
    const rs = filasDe('comidas', f).filter(r => r.comida === c);
    if (!rs.length) continue;
    const kc = Math.round(rs.reduce((s, r) => s + num(r.kcal), 0)), v = vals.find(x => x.comida === c);
    if (v && (v.kcal === '' || v.kcal == null || Math.round(num(v.kcal)) === kc)) continue;
    const clave = `${f}|${c}|${kc}`;
    if (valIntentadas.has(clave)) continue;     // un intento por sesión y versión de la comida
    valIntentadas.add(clave);
    pend.push({ c, rs, kc });
  }
  if (!pend.length) return;
  try {
    const out = await geminiJSON(`Eres APEX, mi nutricionista deportivo. Valora cada una de estas comidas completas de mi día:
${pend.map(p => `- ${p.c}: ${p.rs.map(r => `${r.alimento} ${r.cantidad_g} g (${r.kcal} kcal · P${r.prot_g} HC${r.hc_g} G${r.grasa_g})`).join('; ')}. Total ${p.kc} kcal.`).join('\n')}
${REGLAS_VAL}
${contextoDia(f)}
Responde SOLO con JSON: {"valoraciones":[{"comida":"${pend[0].c}","valoracion":"","tono":"equilibrado"}]} con una entrada por comida.`);
    const lista = Array.isArray(out.valoraciones) ? out.valoraciones : [out];
    let alguna = false;
    for (const p of pend) {
      const val = valoracionDe(lista.find(x => norm(x.comida) === p.c) || (pend.length === 1 ? lista[0] : {}));
      if (!val) continue;
      await guardarValoracion(f, p.c, { ...val, kcal: p.kc });
      alguna = true;
    }
    if (alguna && seccion === 'nutri' && $('#sheet').hidden) render();
  } catch { /* sin cupo o sin conexión: se reintenta en la próxima sesión */ }
}
// Contexto del día para que la valoración sepa cómo encaja la comida (déficit, entreno…).
function contextoDia(f, excluir) {
  const n = nutriDia(f), p = perfil();
  const otras = COMIDAS.filter(c => c !== excluir).map(c => [c, n.rows.filter(r => r.comida === c).reduce((s, r) => s + num(r.kcal), 0)]).filter(x => x[1]);
  const ya = otras.map(([c, k]) => `${c} ${Math.round(k)} kcal`).join('; ');
  n.t.kcal = otras.reduce((s, x) => s + x[1], 0);
  const act = csv('actividad').rows.slice(-14).map(r => num(r.kcal_activas)).filter(k => k > 0);   // negativas = ajuste a mano de comida sin registrar
  const media = act.length ? Math.round(act.reduce((a, b) => a + b, 0) / act.length) : 0;
  const run = filasDe('entrenos', f).map(e => `${e.distancia_km} km`).join(' + ');
  const fz = filasDe('fuerza', f).filter(r => r.fuente !== 'strava-descartada' && !pendienteFz(r)).map(s => `${s.rutina} ${s.duracion_min} min`).join(' + ');
  return `Contexto de mi día (${fechaLarga(f)}): sin contar esta comida llevo ${ya ? `${ya} (total ${Math.round(n.t.kcal)} kcal)` : '0 kcal'}.
Gasto: TMB ${n.tmb} kcal + kcal activas del reloj ${n.act ? `= ${Math.round(n.gasto)} kcal hoy` : `(aún sin cerrar el día; mi media es ${media || '≈600'} kcal activas)`}.
${run ? `Hoy he corrido ${run}.` : 'Hoy no he corrido.'}${fz ? ` Hoy he hecho: ${fz}.` : ''} Objetivo: ${p.objetivo || 'perder grasa'}${n.protRef ? `; proteína de referencia ${n.protRef} g/día` : ''}.`;
}
const TONOS = ['ligero', 'equilibrado', 'copioso'];
function valoracionDe(out) {
  const texto = String(out.valoracion || '').replace(/\s*,\s*/g, ' – ').replace(/["\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
  return texto ? { tono: TONOS.includes(out.tono) ? out.tono : 'equilibrado', texto } : null;
}
function promptNutri(texto, fecha = ahora().fecha, nota = '') {
  const base = csv('alimentos').rows.map(a => a.alimento).join(', ');
  return `Eres APEX, mi nutricionista deportivo. Analiza ${texto ? 'la descripción' : 'la foto'} de una comida y desglosa cada ingrediente.
Reglas:
- Gramos en el "tope alto realista" (mejor pasarse que quedarse corto).
- Recoge TODOS los ingredientes del plato, también los que no se ven: en platos cocinados (guisos, legumbres, arroces, pastas, salsas, rebozados, fritos…) desglosa la receta típica española completa para esa ración. Ej.: lentejas → lentejas cocidas + sofrito (aceite de oliva, cebolla, ajo, pimiento, tomate) + zanahoria, patata, chorizo o morcilla si es la versión habitual o se ve; tortilla → huevo, patata, aceite de freír absorbido; arroz → aceite del sofrito.
- El aceite de cocinado va siempre como ingrediente aparte con gramos realistas (sofrito de una ración ~10–15 g; frito: el absorbido).
- En alimentos sencillos (fruta, yogur, pan, plancha sin salsa visible) no inventes extras.
- Lo que diga el comentario o la descripción del usuario manda sobre la receta típica (p. ej. "sin chorizo", "sin aceite", "al vapor").
- La sal aporta 0 kcal.
- Si un ingrediente coincide con uno de esta base, usa exactamente ese nombre: ${base}.
- Nombres cortos en español, sin comas.
${texto ? `Descripción del usuario: "${texto}"` : ''}
${nota ? `Comentario del usuario sobre la foto (úsalo para raciones, ingredientes ocultos, cocinado y para la valoración): "${nota}"` : ''}
${REGLAS_VAL}
${contextoDia(fecha)}
Responde SOLO con JSON: {"plato":"nombre corto","items":[{"alimento":"","cantidad_g":0,"kcal":0,"prot_g":0,"hc_g":0,"grasa_g":0}],"valoracion":"","tono":"equilibrado"}`;
}
async function preguntarGemini(texto, dataUrl, onIntento, fecha, nota, senal) {
  const out = await geminiJSON(promptNutri(texto, fecha, nota), dataUrl, onIntento, { senal });
  if (!Array.isArray(out.items) || !out.items.length) throw new Error('No he reconocido alimentos; prueba con otra foto o descríbelo');
  return out;
}
// Petición a Gemini rápida, resistente y que ahorra cupo:
// - Sin "pensamiento" previo: Gemini 3 (y los alias "-latest") con thinkingLevel "minimal"; Gemini 2.x con thinkingBudget 0.
//   Si un modelo rechaza algún ajuste (400), se baja a una petición más sencilla hasta la básica. Gemma va siempre en básica.
// - Imagen a resolución media y salida JSON.
// - Memoria de cupo: un 429 deja ese modelo en reposo hasta que Google diga (retryDelay) o hasta el reinicio diario;
//   un 503 lo aparta 1 min. Así no se pierde tiempo llamando a modelos agotados.
// - Aprende la velocidad de cada modelo (media móvil) y empieza por el más rápido; Lite y Gemma llevan una pequeña
//   penalización para que, a igualdad, se prefiera la mejor calidad.
// - Cobertura: si el modelo en curso no responde en 4 s (texto) o 7 s (foto), se lanza el siguiente en paralelo (máx. 2).
// - Límite por modelo: 15 s (texto) o 25 s (foto). onIntento(n, total) permite mostrar el progreso.
// ---------- Tope de gasto mensual de Gemini (plan de pago) ----------
// Google solo avisa con los presupuestos; el corte real lo hace la app. Cada respuesta trae los tokens usados
// (usageMetadata): se calcula el coste con precios de pago conservadores (USD por millón de tokens, tratados como €,
// lo que deja margen) y se acumula por mes. Al llegar al tope, la app deja de llamar a Gemini hasta el día 1.
const PRECIO_GEM = m => (/gemma/.test(m) ? [0, 0] : /lite/.test(m) ? [0.10, 0.40] : [0.50, 3.00]);   // [entrada, salida]
const mesActual = () => ahora().fecha.slice(0, 7);
const topeGemini = () => (cfg.gTope ?? 1);
const gastoMes = () => (cfg.gGasto?.mes === mesActual() ? cfg.gGasto.eur : 0);
const topeAlcanzado = () => topeGemini() > 0 && gastoMes() >= topeGemini();
const eur = v => `${v.toFixed(v < 0.1 ? 3 : 2).replace('.', ',')} €`;
function anotarGasto(model, u) {
  if (!u) return;
  const [pin, pout] = PRECIO_GEM(model);
  const coste = ((u.promptTokenCount || 0) * pin + ((u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0)) * pout) / 1e6;
  cfg.gGasto = { mes: mesActual(), eur: gastoMes() + coste };
  saveCfg();
}
const enReposo = m => (cfg.gCool?.[m] || 0) > Date.now();
function reposar(model, hasta) { cfg.gCool = { ...(cfg.gCool || {}), [model]: hasta }; saveCfg(); }
// El cupo diario gratuito se reinicia a medianoche del Pacífico (08:00 UTC en invierno): margen hasta las 08:05 UTC.
const reinicioDiario = () => { const d = new Date(); d.setUTCHours(8, 5, 0, 0); if (d <= new Date()) d.setUTCDate(d.getUTCDate() + 1); return +d; };
function reposoPor429(err) {
  const det = err?.error?.details || [];
  if (det.some(x => /PerDay/i.test(JSON.stringify(x.violations || x.quotaId || '')))) return reinicioDiario();
  const s = parseFloat((det.find(x => x.retryDelay)?.retryDelay || '').replace('s', ''));
  return Date.now() + (s > 0 ? s * 1000 + 1000 : 60000);
}
// Velocidad aprendida por modelo (ms, media móvil).
function anotarLatencia(model, ms) {
  const prev = cfg.gLat?.[model];
  cfg.gLat = { ...(cfg.gLat || {}), [model]: Math.round(prev ? prev * 0.6 + ms * 0.4 : ms) };
}
const penalizacion = m => (/gemma/.test(m) ? 4000 : /lite/.test(m) ? 1500 : 0);
const coste = (m, i) => (cfg.gLat?.[m] ?? 6000 + i * 10) + penalizacion(m);   // sin medir: ~6 s y su orden de calidad
// Saca el JSON aunque venga con texto o ``` alrededor.
function extraerJSON(txt) {
  const t = txt.replace(/```json|```/g, '').trim();
  try { return JSON.parse(t); } catch { /* sigue */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('sin JSON');
}
// Variantes de petición de más completa a más básica, según la generación del modelo.
function variantes(model, conImagen) {
  if (/gemma/.test(model)) return [{}];
  const media = conImagen ? { mediaResolution: 'MEDIA_RESOLUTION_MEDIUM' } : {};
  const json = { responseMimeType: 'application/json' };
  const nivel = { thinkingConfig: { thinkingLevel: 'minimal' } }, presupuesto = { thinkingConfig: { thinkingBudget: 0 } };
  const v3 = /latest$/.test(model) || parseFloat((model.match(/gemini-([\d.]+)/) || [])[1] || 0) >= 3;
  const piensa = v3 ? [nivel, presupuesto] : [presupuesto, nivel];
  return [{ ...json, ...piensa[0], ...media }, { ...json, ...piensa[1], ...media }, { ...json, ...piensa[0] }, json, {}];
}
async function geminiJSON(prompt, dataUrl, onIntento, { soloModelo, largo, senal } = {}) {
  if (!cfg.gemini) throw new Error('Añade tu clave gratuita de Gemini en Ajustes');
  if (topeAlcanzado()) throw new Error(`Tope de gasto de Gemini alcanzado este mes (${eur(gastoMes())} de ${eur(topeGemini())}). Se reinicia el día 1; puedes subirlo en Ajustes.`);
  const parts = [{ text: prompt }];
  if (dataUrl) parts.push({ inline_data: { mime_type: 'image/jpeg', data: dataUrl.split(',')[1] } });
  const LIMITE = largo ? 60000 : dataUrl ? 25000 : 15000, COBERTURA = largo ? 20000 : dataUrl ? 7000 : 4000;   // largo = respuesta extensa (plan de un mes)
  const todos = await conCancel(modelosGemini(), senal);
  // Primero los que no están en reposo, del más rápido al más lento; si lo están todos, se prueban igual (el que antes se libera, primero).
  const libres = todos.filter(m => !enReposo(m)).map((m, i) => [m, coste(m, i)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const modelos = soloModelo ? [soloModelo]
    : (libres.length ? libres : [...todos].sort((a, b) => (cfg.gCool?.[a] || 0) - (cfg.gCool?.[b] || 0))).slice(0, 6);
  const fallos = [], ctls = new Set();

  // Un intento contra un modelo. Resuelve con el JSON; rechaza con { msg } (pasa al siguiente) o { fatal } (se para todo).
  const pedir = async (model, v = 0) => {
    const corto = model.replace('models/', ''), vars = variantes(model, !!dataUrl), ctl = new AbortController(); ctls.add(ctl);
    let caducado = false;
    const t0 = Date.now(), reloj = setTimeout(() => { caducado = true; ctl.abort(); }, LIMITE);
    let r;
    try {
      r = await fetch(`${GEMINI}/${model}:generateContent?key=${encodeURIComponent(cfg.gemini)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.2, maxOutputTokens: largo ? 8192 : 4096, ...vars[v] } }),
      });
    } catch (e) {
      if (e.name === 'AbortError') {
        if (caducado) { if (!largo) anotarLatencia(model, LIMITE * 1.5); throw { msg: `${corto}: sin respuesta en ${LIMITE / 1000} s` }; }
        throw { msg: '' };
      }
      throw { fatal: new Error('Sin conexión con Gemini') };
    } finally { clearTimeout(reloj); ctls.delete(ctl); }
    if (r.ok) {
      const j = await r.json().catch(() => ({}));
      const txt = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      anotarGasto(model, j.usageMetadata);
      try { const out = extraerJSON(txt); if (!largo) anotarLatencia(model, Date.now() - t0); return out; }
      catch { throw { msg: `${corto}: respuesta no válida` }; }
    }
    const err = await r.json().catch(() => ({})), msg = err?.error?.message || '';
    if (r.status === 400 || r.status === 403) {
      if (/api key|API_KEY/i.test(msg) || r.status === 403 && /key|permission/i.test(msg)) throw { fatal: new Error('Clave de Gemini no válida (Ajustes)') };
      if (v + 1 < vars.length) return pedir(model, v + 1);           // algún ajuste no admitido → petición más sencilla
      throw { msg: `${corto}: 400` };
    }
    if (r.status === 404) { cfg.gModels = []; saveCfg(); throw { msg: `${corto}: retirado` }; }
    if (r.status === 429) { reposar(model, reposoPor429(err)); throw { msg: `${corto}: cupo agotado` }; }
    if (r.status === 503 || r.status === 500) { reposar(model, Date.now() + 60000); throw { msg: `${corto}: saturado` }; }
    throw { msg: `${corto}: ${r.status}` };
  };

  return new Promise((resolve, reject) => {
    let i = 0, vivos = 0, hecho = false, cobertura = 0;
    const terminar = (ok, valor) => {
      if (hecho) return; hecho = true; clearTimeout(cobertura);
      ctls.forEach(c => c.abort());                                   // cancela el que siga en marcha
      saveCfg();
      ok ? resolve(valor) : reject(valor);
    };
    senal?.addEventListener('abort', () => terminar(false, errCancelado()), { once: true });
    const lanzar = () => {
      if (hecho) return;
      if (i >= modelos.length) {
        if (!vivos) {
          const soloCupo = fallos.length && fallos.every(f => /cupo/.test(f));
          const libre = Math.min(...todos.map(m => cfg.gCool?.[m] || Infinity));
          const cuando = isFinite(libre) ? ` (vuelve hacia las ${new Date(libre).toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })})` : '';
          terminar(false, new Error(soloCupo ? `Has agotado el cupo gratuito de Gemini por ahora${cuando}`
            : `Gemini no responde ahora (${fallos.join(' · ') || 'sin respuesta'})`));
        }
        return;
      }
      const model = modelos[i++]; vivos++;
      onIntento?.(i, modelos.length);
      clearTimeout(cobertura);
      cobertura = setTimeout(() => { if (vivos < 2) lanzar(); }, COBERTURA);
      pedir(model).then(out => {
        if (cfg.gCool?.[model]) delete cfg.gCool[model];
        terminar(true, out);
      }, e => {
        vivos--;
        if (e?.fatal) return terminar(false, e.fatal);
        if (e?.msg) fallos.push(e.msg);
        lanzar();                                                     // falla → siguiente al momento
      });
    };
    lanzar();
  });
}
// Ajustes › Probar Gemini: una petición mínima y directa a cada modelo (sin reintentos ni reposos) para ver el motivo real.
// Muestra el tiempo si responde; si no, qué límite de Google ha saltado (por minuto / por día / límite 0 = sin cupo gratuito).
function motivoGoogle(status, err) {
  const msg = err?.error?.message || '', det = err?.error?.details || [];
  if (status === 429) {
    const v = det.flatMap(x => x.violations || []), q = v.map(x => x.quotaId || '').join(' ') + ' ' + msg;
    const limite0 = /limit:\s*0\b/.test(msg);
    const espera = parseFloat((det.find(x => x.retryDelay)?.retryDelay || '').replace('s', ''));
    if (limite0) return 'sin cupo gratuito para este modelo (límite 0)';
    if (/PerDay/i.test(q)) return 'cupo diario agotado (se reinicia ~09:00)';
    if (/PerMinute/i.test(q)) return `límite por minuto${espera ? ` · libre en ${Math.ceil(espera)} s` : ''}`;
    return `cupo agotado${espera ? ` · libre en ${Math.ceil(espera)} s` : ''}`;
  }
  if (status === 400 || status === 403) return /api key/i.test(msg) ? 'clave no válida' : `rechazado: ${msg.slice(0, 80)}`;
  if (status === 404) return 'modelo retirado';
  if (status === 503 || status === 500) return 'saturado ahora mismo';
  return `error ${status}: ${msg.slice(0, 60)}`;
}
async function probarGemini(salida, senal) {
  cfg.gModels = []; saveCfg();                                   // lista fresca de modelos de la clave
  const modelos = await modelosGemini();
  salida.innerHTML = modelos.map(m => `<div class="gp-fila" data-gm="${esc(m)}"><span>${esc(m.replace('models/', ''))}</span><b><i class="spinner"></i></b></div>`).join('')
    + '<p class="muted gp-nota" id="gp-nota"></p>';
  let limite0 = 0, diario = 0, bien = 0;
  for (const m of modelos) {
    if (senal?.aborted) { $$('.spinner', salida).forEach(x => x.replaceWith('—')); throw errCancelado(); }
    const celda = $(`[data-gm="${CSS.escape(m)}"] b`, salida), t0 = Date.now(), ctl = new AbortController();
    const reloj = setTimeout(() => ctl.abort(), 20000), alto = () => ctl.abort();
    senal?.addEventListener('abort', alto, { once: true });
    try {
      const r = await fetch(`${GEMINI}/${m}:generateContent?key=${encodeURIComponent(cfg.gemini)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ contents: [{ parts: [{ text: 'Di solo: ok' }] }], generationConfig: { maxOutputTokens: 20 } }),
      });
      if (r.ok) {
        const ms = Date.now() - t0; anotarLatencia(m, ms);
        anotarGasto(m, (await r.json().catch(() => ({}))).usageMetadata);
        if (cfg.gCool?.[m]) delete cfg.gCool[m];
        celda.textContent = `${(ms / 1000).toFixed(1)} s`; celda.className = 'ok'; bien++;
      } else {
        const err = await r.json().catch(() => ({})), motivo = motivoGoogle(r.status, err);
        if (r.status === 429) reposar(m, /límite 0/.test(motivo) ? Date.now() + 7 * 864e5 : reposoPor429(err));
        limite0 += /límite 0/.test(motivo); diario += /diario/.test(motivo);
        celda.textContent = motivo; celda.className = 'ko';
      }
    } catch (e) { celda.textContent = senal?.aborted ? 'cancelado' : e.name === 'AbortError' ? 'sin respuesta en 20 s' : 'sin conexión'; celda.className = 'ko'; }
    finally { clearTimeout(reloj); }
  }
  saveCfg();
  $('#gp-nota').textContent = bien ? `${bien} ${bien === 1 ? 'modelo disponible' : 'modelos disponibles'}: la app empezará por el más rápido.`
    : limite0 === modelos.length ? 'Tu clave no tiene cupo gratuito en ningún modelo. Crea una clave nueva en aistudio.google.com/apikey (proyecto nuevo) o activa la facturación en ese proyecto.'
    : diario ? 'Cupo diario agotado: vuelve a funcionar al reiniciarse (hacia las 09:00). Si se te queda corto, activar la facturación en AI Studio lo elimina (céntimos al mes).'
    : 'Ningún modelo responde ahora mismo; prueba de nuevo en unos minutos.';
}
// foto (opcional): una foto pendiente de otro momento conserva su fecha y hora.
function añadirResultado(out, foto) {
  const cuando = foto ? { fecha: foto.fecha, hora: foto.hora } : {};
  for (const it of out.items) {
    const g = num(it.cantidad_g);
    plato.push({ ...(desdeBase(it.alimento, g) || {
      alimento: limpio(it.alimento), cantidad_g: Math.round(g), kcal: Math.round(num(it.kcal)), prot_g: r1(num(it.prot_g)),
      hc_g: r1(num(it.hc_g)), grasa_g: r1(num(it.grasa_g)), fuente: 'estimado',
    }), ...cuando });
  }
  valPend = valoracionDe(out) || valPend;
}
// src: un File recién hecho o una foto pendiente { id, dataUrl, fecha, hora, comida, nota }.
async function analizarFoto(src) {
  let foto = src;
  if (src instanceof Blob) {
    let dataUrl;
    try { dataUrl = await fotoBase64(src); } catch { toast('No puedo leer esta imagen; prueba con otra'); return; }
    const { fecha, hora } = ahora();
    foto = { id: Date.now(), dataUrl, fecha, hora, comida: comidaSel, nota: limpio(notaFoto) };
    await guardarFoto(foto);   // a salvo hasta que el análisis termine bien
  }
  comidaSel = foto.comida || comidaSel;
  $('#sheet-title').textContent = 'Analizando…';
  $('#sheet-body').innerHTML = `<div class="scan"><img src="${foto.dataUrl}" alt=""><i class="scan-line"></i></div>
    ${foto.nota ? `<p class="center foto-nota">“${esc(foto.nota)}”</p>` : ''}
    <p class="muted center" id="an-estado">Detectando alimentos y raciones…</p>`;
  const ca = cargaApex('lupa', 'Analizando', { foto: foto.dataUrl, cancelar: true, sub: 'Detectando alimentos y raciones…' });
  try {
    const out = await preguntarGemini('', foto.dataUrl, (n, t) => {
      if (n > 1 && $('#an-estado')) $('#an-estado').textContent = `Tarda más de lo normal · probando también otro modelo (${n}/${t})…`;
      if (n > 1) ca.sub(`Tarda un poco más · otro modelo (${n}/${t})…`);
    }, foto.fecha, foto.nota, ca.senal);
    ca.escribir();
    añadirResultado(out, foto);
    await borrarFoto(foto.id);
    await ca.fin(true);
    notaFoto = '';
    pintarPendientes();
    vistaInicio();
    toast(`${out.plato || 'Plato'} · ${out.items.length} alimentos`);
  } catch (e) {
    ca.fin(false, 'NO HA PODIDO SER');
    pintarPendientes();
    $('#sheet-title').textContent = e.cancelado ? 'Análisis cancelado' : 'No se pudo analizar';
    $('#sheet-body').innerHTML = `<div class="scan"><img src="${foto.dataUrl}" alt=""></div>
      <p class="aviso">${ICO.aviso}<span>${esc(e.message)}</span></p>
      <p class="muted center" style="margin-top:10px">La foto queda guardada en Nutrición › Fotos sin analizar: podrás reintentarlo sin repetirla.</p>
      <input id="an-nota" class="foto-ctx" maxlength="160" value="${esc(foto.nota || '')}" autocomplete="off" placeholder="Contexto opcional para el análisis">
      <div class="stack" style="margin-top:12px">
        <button class="btn primary" id="an-retry">Reintentar ahora</button>
        <button class="btn ghost" id="an-luego">Reintentar más tarde</button>
        <button class="btn ghost" id="an-texto">Describirlo con texto</button>
      </div>`;
    const notaNueva = async () => {
      const n = limpio($('#an-nota').value);
      if (n !== (foto.nota || '')) { foto.nota = n; await guardarFoto(foto); }
    };
    $('#an-retry').addEventListener('click', async () => { await notaNueva(); analizarFoto(foto); });
    $('#an-nota').addEventListener('change', notaNueva);
    $('#an-luego').addEventListener('click', () => { cerrarSheet(); render(); });
    $('#an-texto').addEventListener('click', vistaTexto);
  }
}
function vistaTexto() {
  $('#sheet-title').textContent = 'Describir';
  $('#sheet-body').innerHTML = `${volver()}${cabeceraComida()}
    <div class="stack"><textarea id="t-desc" rows="3" placeholder="p. ej. plato de lentejas con chorizo y un trozo de pan"></textarea>
    <button class="btn primary" id="t-go">Analizar</button></div>${platoHTML()}`;
  bindVolver(); bindCabecera(vistaTexto); bindPlato(vistaTexto);
  $('#t-go').addEventListener('click', async () => {
    const t = $('#t-desc').value.trim(); if (!t) return;
    $('#t-go').disabled = true; $('#t-go').textContent = 'Analizando…';
    const ca = cargaApex('lupa', 'Analizando', { datos: t, cancelar: true, sub: 'Calculando raciones y calorías…' });
    try { const out = await preguntarGemini(t, null, null, undefined, '', ca.senal); ca.escribir(); añadirResultado(out); await ca.fin(true); vistaInicio(); toast(`${out.items.length} alimentos añadidos`); }
    catch (e) { ca.fin(false); toast(e.message); $('#t-go').disabled = false; $('#t-go').textContent = 'Analizar'; }
  });
}

// ---------- Código de barras (Open Food Facts) ----------
function pararCamara() { stream?.getTracks().forEach(t => t.stop()); stream = null; }
async function vistaBarras() {
  $('#sheet-title').textContent = 'Código de barras';
  $('#sheet-body').innerHTML = `${volver()}
    <div class="scan cam"><video id="cam" playsinline muted></video><i class="scan-line"></i></div>
    <div class="row2"><input id="bc-in" inputmode="numeric" placeholder="o escribe el código"><button class="btn primary" id="bc-go">Buscar</button></div>
    <div id="bc-res"></div>`;
  bindVolver();
  $('#bc-go').addEventListener('click', () => buscarCodigo($('#bc-in').value.trim()));
  if (!('BarcodeDetector' in window)) { $('#cam').parentElement.hidden = true; return; }
  try {
    const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#cam'); v.srcObject = stream; await v.play();
    const loop = async () => {
      if (!stream) return;
      const codes = await det.detect(v).catch(() => []);
      if (codes.length) { navigator.vibrate?.(60); pararCamara(); buscarCodigo(codes[0].rawValue); return; }
      setTimeout(loop, 250);
    };
    loop();
  } catch { $('#cam').parentElement.hidden = true; toast('Sin acceso a la cámara: escribe el código'); }
}
async function buscarCodigo(code) {
  if (!/^\d{6,14}$/.test(code)) return toast('Código no válido');
  $('#bc-res').innerHTML = '<p class="muted center">Buscando…</p>';
  let j;
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_es,brands,nutriments,serving_quantity`);
    j = await r.json();
  } catch { $('#bc-res').innerHTML = '<p class="muted center">Sin conexión con Open Food Facts.</p>'; return; }
  if (j.status !== 1) { $('#bc-res').innerHTML = '<p class="muted center">Producto no encontrado. Prueba con foto o descríbelo.</p>'; return; }
  const p = j.product, nu = p.nutriments || {};
  pickerAlimento({
    alimento: limpio([p.product_name_es || p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' ')).slice(0, 60) || `producto ${code}`,
    kcal_100g: num(nu['energy-kcal_100g']), prot_100g: num(nu.proteins_100g), hc_100g: num(nu.carbohydrates_100g), grasa_100g: num(nu.fat_100g),
    racion_g: num(p.serving_quantity) || 100, codigo: code,
  }, '#bc-res', true);
}

// ---------- Base propia ----------
function vistaBase() {
  const base = csv('alimentos').rows, usos = {};
  csv('comidas').rows.slice(-200).forEach(r => (usos[r.alimento] = (usos[r.alimento] || 0) + 1));
  $('#sheet-title').textContent = 'Mi base';
  $('#sheet-body').innerHTML = `${volver()}<input id="f-q" placeholder="Buscar…" autocomplete="off"><div id="f-pick"></div><div class="results" id="f-res"></div>`;
  bindVolver();
  const pintar = () => {
    const q = norm($('#f-q').value);
    const lista = base.filter(a => !q || norm(a.alimento).includes(q) || norm(a.alias).includes(q))
      .sort((a, b) => (usos[b.alimento] || 0) - (usos[a.alimento] || 0)).slice(0, 10);
    $('#f-res').innerHTML = lista.map(a => `<button class="result" data-i="${base.indexOf(a)}"><span>${esc(a.alimento)}</span><span class="muted">${esc(a.kcal_100g)} kcal/100 g</span></button>`).join('');
    $$('#f-res [data-i]').forEach(b => b.addEventListener('click', () => pickerAlimento(base[+b.dataset.i], '#f-pick', false)));
  };
  $('#f-q').addEventListener('input', pintar); pintar();
}
function pickerAlimento(a, dest, ofrecerGuardar) {
  const rg = num(a.racion_g) || 100;
  $(dest).innerHTML = `<div class="picked"><b>${esc(a.alimento)}</b><span class="muted">${fmt(num(a.kcal_100g))} kcal · P${r1(num(a.prot_100g))} · HC${r1(num(a.hc_100g))} · G${r1(num(a.grasa_100g))} por 100 g</span>
    <div class="chips">${[0.5, 1, 2].map(m => `<button class="chip" data-m="${m}">${m === 0.5 ? '½' : m} ración</button>`).join('')}<button class="chip" data-g="100">100 g</button></div>
    <div class="row2"><input id="p-g" type="number" inputmode="decimal" value="${rg}"><button class="btn primary" id="p-add">Añadir</button></div>
    ${ofrecerGuardar ? '<label class="check"><input type="checkbox" id="p-save-base" checked> Guardar en mi base</label>' : ''}</div>`;
  $$('[data-m]', $(dest)).forEach(b => b.addEventListener('click', () => ($('#p-g').value = r1(rg * +b.dataset.m))));
  $$('[data-g]', $(dest)).forEach(b => b.addEventListener('click', () => ($('#p-g').value = b.dataset.g)));
  $('#p-add').addEventListener('click', async () => {
    const g = num($('#p-g').value); if (!g) return;
    const k = g / 100;
    plato.push({ alimento: a.alimento, cantidad_g: Math.round(g), kcal: Math.round(num(a.kcal_100g) * k), prot_g: r1(num(a.prot_100g) * k),
      hc_g: r1(num(a.hc_100g) * k), grasa_g: r1(num(a.grasa_100g) * k), fuente: ofrecerGuardar ? 'estimado' : 'base' });
    if (ofrecerGuardar && $('#p-save-base')?.checked && !csv('alimentos').rows.some(x => norm(x.alimento) === norm(a.alimento))) {
      const { header } = csv('alimentos');
      appendLines('alimentos', [toLine(header, { alimento: a.alimento, alias: a.codigo, kcal_100g: a.kcal_100g, prot_100g: a.prot_100g,
        hc_100g: a.hc_100g, grasa_100g: a.grasa_100g, racion_desc: '1 ración', racion_g: rg })], `alimento ${a.alimento}`)
        .then(() => { plato.at(-1).fuente = 'base'; }).catch(() => {});
    }
    toast(`${a.alimento} añadido`); vistaInicio();
  });
}

// ---------- Peso y cierre ----------
function vistaPeso() {
  $('#sheet-title').textContent = 'Peso';
  $('#sheet-body').innerHTML = `${volver()}<div class="stack"><div class="big-input"><input id="p-kg" type="number" inputmode="decimal" step="0.1" placeholder="82.6"><span>kg</span></div>
    <button class="btn primary" id="p-save">Guardar peso</button></div>`;
  bindVolver();
  $('#p-save').addEventListener('click', async () => {
    const kg = num($('#p-kg').value); if (!kg) return;
    const { fecha } = ahora();
    try { await upsert('peso', fecha, `${fecha},${r1(kg)}`, `peso ${kg}`); cerrarSheet(); toast('Peso guardado ✓'); render(); }
    catch (e) { toast(e.message); }
  });
}
// fechaPasada: cerrar un día anterior (desde el historial). alGuardar: qué refrescar después.
function vistaCierre(fechaPasada, alGuardar) {
  const fecha = fechaPasada || ahora().fecha, act = csv('actividad').rows.find(r => r.fecha === fecha);
  const n0 = nutriDia(fecha);
  $('#sheet-title').textContent = fechaPasada ? `Cerrar el ${DIAS[dow(fecha)]} ${diaMes(fecha)}` : 'Cerrar el día';
  $('#sheet-body').innerHTML = `${fechaPasada ? '' : volver()}<div class="stack">
    ${fechaPasada ? `<p class="muted">Ese día comiste <b>${fmt(n0.t.kcal)} kcal</b>. Mete los datos del reloj de ese día (Mi Fitness → historial).</p>` : ''}
    <div class="row2"><div class="big-input"><input id="c-pasos" type="number" inputmode="numeric" value="${esc(act?.pasos || '')}" placeholder="14000"><span>pasos</span></div>
    <div class="big-input"><input id="c-kcal" type="number" inputmode="numeric" value="${esc(act?.kcal_activas || '')}" placeholder="700"><span>kcal activas</span></div></div>
    <button class="btn primary" id="c-ok">Cerrar el día</button></div>`;
  if (!fechaPasada) bindVolver();
  $('#c-ok').addEventListener('click', async () => {
    const pasos = Math.round(num($('#c-pasos').value)), kcal = Math.round(num($('#c-kcal').value));
    if (!kcal) return toast('Indica las kcal activas');
    try {
      await upsert('actividad', fecha, `${fecha},${pasos},${kcal}`, `cierre ${fecha}`);
      cerrarSheet(); render();
      alGuardar?.();
      if (fechaPasada && !celebrados.has(refNutri(fecha))) celebrarNutri(fecha);
      const n = nutriDia(fecha), bal = Math.round(n.t.kcal - n.gasto);
      toast(`Día cerrado · ${bal < 0 ? 'déficit' : 'superávit'} ${fmt(Math.abs(bal))} kcal`);
    } catch (e) { toast(e.message); }
  });
}

// Día pasado sin datos: total consumido, gastado y pasos → balance del día, que entra en la semana y el mes.
// Lo consumido se guarda como una sola fila de comidas ("total del día") y lo gastado como kcal activas (total − TMB).
function vistaDiaManual(fecha, alGuardar) {
  const { tmb } = nutriDia(fecha);
  let soloActivas = false;
  $('#sheet-title').textContent = `Completar el ${DIAS[dow(fecha)]} ${diaMes(fecha)}`;
  $('#sheet-body').innerHTML = `<div class="stack">
    <p class="muted">No hay nada registrado ese día. Con estos tres datos calculo el balance y lo sumo a la semana.</p>
    <label class="dm-lbl">Consumidas<div class="big-input"><input id="dm-in" type="number" inputmode="numeric" placeholder="2200"><span>kcal</span></div></label>
    <label class="dm-lbl">Gastadas<div class="big-input"><input id="dm-out" type="number" inputmode="numeric" placeholder="2700"><span>kcal</span></div></label>
    <div class="chips"><button class="chip on" data-dm="0">Gasto total del día</button><button class="chip" data-dm="1">Solo activas (reloj)</button></div>
    <label class="dm-lbl">Pasos<div class="big-input"><input id="dm-pasos" type="number" inputmode="numeric" placeholder="12000"><span>pasos</span></div></label>
    <p class="dm-res" id="dm-res"></p>
    <button class="btn primary" id="dm-ok">Cerrar el día</button></div>`;
  const leer = () => {
    const kcal = Math.round(num($('#dm-in').value)), x = Math.round(num($('#dm-out').value));
    return { kcal, x, gasto: soloActivas ? tmb + x : x, pasos: Math.max(0, Math.round(num($('#dm-pasos').value))) };
  };
  const falla = d => (!(d.kcal > 0) ? 'Indica las kcal consumidas' : !(d.x > 0) ? 'Indica las kcal gastadas'
    : d.gasto < tmb ? `Indica un gasto de al menos ${fmt(tmb)} kcal (tu metabolismo) o marca «Solo activas»` : '');
  const pinta = () => {
    const d = leer(), bal = d.kcal - d.gasto;
    $('#dm-ok').disabled = false;
    $('#dm-res').className = `dm-res ${falla(d) ? '' : bal < 0 ? 'def' : 'sup'}`;
    $('#dm-res').innerHTML = !(d.kcal && d.x) ? '' : falla(d) ? esc(falla(d))
      : `<b>${bal < 0 ? 'Déficit' : 'Superávit'} ${kcalTxt(bal)} kcal</b> · ${fmt(d.kcal)} consumidas − ${fmt(d.gasto)} gastadas${soloActivas ? ` (${fmt(tmb)} + ${fmt(d.x)})` : ''}`;
  };
  ['#dm-in', '#dm-out'].forEach(s => $(s).addEventListener('input', pinta));
  $$('[data-dm]').forEach(b => b.addEventListener('click', () => {
    soloActivas = b.dataset.dm === '1';
    $$('[data-dm]').forEach(x => x.classList.toggle('on', x === b));
    $('#dm-out').placeholder = soloActivas ? '800' : '2700';
    pinta();
  }));
  $('#dm-ok').addEventListener('click', async () => {
    const d = leer(), mal = falla(d), b = $('#dm-ok');
    if (mal) return toast(mal);
    b.disabled = true; b.innerHTML = '<i class="spinner"></i> Guardando…';
    try {
      const { header } = csv('comidas'), linea = toLine(header, { fecha, hora: '', comida: 'total', alimento: 'total del día', kcal: d.kcal, fuente: 'manual' });
      // Si se repite tras un fallo a medias, sustituye el total anterior en vez de duplicarlo.
      await modify('comidas', t => t.split('\n').filter(l => !l.startsWith(`${fecha},,total,`)).join('\n').replace(/\n*$/, '\n') + linea + '\n', `total del día ${fecha}`);
      await upsert('actividad', fecha, `${fecha},${d.pasos},${d.gasto - tmb}`, `cierre ${fecha}`);
      cerrarSheet(); render(); alGuardar?.();
      if (!celebrados.has(refNutri(fecha))) celebrarNutri(fecha);
      const bal = d.kcal - d.gasto;
      toast(`Día cerrado · ${bal < 0 ? 'déficit' : 'superávit'} ${fmt(Math.abs(bal))} kcal`);
    } catch (e) { toast(e.message); b.disabled = false; b.textContent = 'Cerrar el día'; }
  });
}

// ---------- Entreno ----------
function formEntreno() {
  const { fecha } = ahora();
  const plan = planRows().find(p => p.fecha === fecha);
  $('#seg-body').innerHTML = `<div class="stack">
    <p class="photo-title">Captura del reloj o de Strava · se rellena sola</p>
    <div class="photo-pick">
      <label class="tile hero-tile run-tile" for="e-cam"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><path d="M3.5 8.5h3.2l1.8-2.5h7l1.8 2.5h3.2v10.5h-17z"/><circle cx="12" cy="13.5" r="3.6"/></svg></span><b>Hacer foto</b>
        <input type="file" id="e-cam" accept="image/*" capture="environment" hidden></label>
      <label class="tile hero-tile alt run-alt" for="e-gal"><span class="tile-ico"><svg viewBox="0 0 24 24" class="ti-svg"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 15.5l-5-5-9.5 9"/></svg></span><b>Galería</b>
        <input type="file" id="e-gal" accept="image/*" hidden></label>
    </div>
    <p class="muted center" id="e-estado"></p>
    ${plan ? `<p class="muted">Plan de hoy: <b>${esc(plan.sesion)}</b> · ${esc(plan.detalle)}</p>` : ''}
    <div class="row2"><label>Tipo<select id="e-tipo">${['rodaje', 'series', 'tempo', 'tirada', 'fartlek', 'cuestas', 'competicion'].map(t => `<option ${plan && norm(plan.sesion).includes(t) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Fecha<input id="e-f" type="date" value="${fecha}"></label></div>
    <div class="row2"><label>Distancia (km)<input id="e-km" type="number" inputmode="decimal" step="0.01"></label>
    <label>Tiempo (min:seg)<input id="e-t" placeholder="52:30" inputmode="numeric"></label></div>
    <div class="row2"><label>FC media<input id="e-fc" type="number" inputmode="numeric"></label>
    <label>Esfuerzo (RPE 1–10)<input id="e-rpe" type="number" inputmode="numeric" min="1" max="10"></label></div>
    <label>Sensaciones / rodillas<input id="e-notas" placeholder="p. ej. rodillas bien, piernas frescas"></label>
    <button class="btn primary" id="e-save">Guardar entreno</button>
    <p class="muted">Si la sesión ya llegó de Strava, se completa con tu RPE y notas en vez de duplicarla.</p>
  </div>`;
  let recup = null;   // tiempo de recuperación leído de la captura de Mi Fitness
  const leerCaptura = async file => {
    $('#e-estado').textContent = 'Leyendo la captura…';
    const ca = cargaAnalisis('Leyendo', ['Buscando distancia y tiempo…', 'Buscando pulsaciones…', 'Últimos datos…']);
    try {
      const x = await geminiJSON(`Extrae los datos de esta captura de una app o reloj de running (Mi Fitness, Strava, Xiaomi…).
Responde SOLO JSON: {"fecha":"AAAA-MM-DD o null","tipo":"rodaje|series|tempo|tirada|fartlek|cuestas|competicion","distancia_km":0,"duracion_min":0,"fc_media":null,"fc_max":null,"cadencia":null,"desnivel_m":null,"recuperacion_h":null,"hora_fin":null,"extra":"parciales u otros datos útiles, breve"}
duracion_min en minutos decimales (tiempo en movimiento si aparece). recuperacion_h = "Tiempo de recuperación" en horas (Mi Fitness lo destaca al acabar). hora_fin = hora de fin de la sesión "HH:MM" si aparece (o la de inicio + duración). Usa null si un dato no aparece.`, await fotoBase64(file));
      recup = num(x.recuperacion_h) > 0 ? { h: num(x.recuperacion_h), fin: x.hora_fin || '' } : null;
      if (x.fecha && /^\d{4}-\d{2}-\d{2}$/.test(x.fecha)) $('#e-f').value = x.fecha;
      if (x.tipo) $('#e-tipo').value = x.tipo;
      if (x.distancia_km) $('#e-km').value = r1(num(x.distancia_km) * 100) / 100;
      if (x.duracion_min) { const m = num(x.duracion_min); $('#e-t').value = `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}`; }
      if (x.fc_media) $('#e-fc').value = Math.round(num(x.fc_media));
      const extra = [x.fc_max && `FC máx ${x.fc_max}`, x.cadencia && `cadencia ${x.cadencia}`, x.desnivel_m && `D+${x.desnivel_m}`, x.extra].filter(Boolean).map(limpio).join('; ');
      if (extra) $('#e-notas').value = extra;
      $('#e-estado').textContent = `✓ Datos leídos${recup ? ` · recuperación ${recup.h} h` : ''}. Añade tu RPE y sensaciones y guarda.`;
    } catch (err) { ca.fin(false); $('#e-estado').textContent = err.message; }
  };
  ['#e-cam', '#e-gal'].forEach(s => $(s).addEventListener('change', ev => ev.target.files[0] && leerCaptura(ev.target.files[0])));

  $('#e-save').addEventListener('click', async () => {
    const f = $('#e-f').value, km = num($('#e-km').value), rpe = Math.round(num($('#e-rpe').value));
    const [mm, ss] = $('#e-t').value.split(':'), min = r1(num(mm) + num(ss) / 60);
    const notas = limpio($('#e-notas').value);
    const { header, rows } = csv('entrenos');
    const strava = rows.find(r => r.fecha === f && r.fuente === 'strava' && (!km || Math.abs(num(r.distancia_km) - km) <= 0.15 * km));
    if (!strava && (!km || !min)) return toast('Indica distancia y tiempo');
    const cg = cargaApex('calienta', 'Guardando', { sub: 'Tu sesión de running' });
    try {
      if (strava) {
        const nuevo = { ...strava, tipo: $('#e-tipo').value, rpe: rpe || strava.rpe, notas: [strava.notas, notas].filter(Boolean).join('; ') };
        nuevo.carga = nuevo.rpe ? Math.round(num(nuevo.rpe) * num(nuevo.duracion_min)) : '';
        await modify('entrenos', t => t.split('\n').map(l => (l === strava._raw ? toLine(header, nuevo) : l)).join('\n'), `completa entreno ${f}`);
      } else {
        const s = Math.round((min / km) * 60);
        const fila = { fecha: f, tipo: $('#e-tipo').value, distancia_km: km, duracion_min: min, ritmo_min_km: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
          desnivel_m: '', fc_media: $('#e-fc').value, rpe: rpe || '', carga: rpe ? Math.round(rpe * min) : '', notas, fuente: 'manual', strava_id: '' };
        await appendLines('entrenos', [toLine(header, fila)], `entreno ${f} ${km} km`);
      }
      if (recup) await guardarRecuperacion(f, recup.h, 'mi fitness', recup.fin).catch(() => {});
      await cg.fin(true);
      // Análisis del entrenador sobre la sesión guardada
      const guardada = csv('entrenos').rows.filter(r => r.fecha === f).at(-1);
      if (guardada && cfg.gemini) {
        $('#e-save').disabled = true; $('#e-save').textContent = 'Analizando el entreno…';
        // Primero la celebración; al pulsar «Continuar» se abre el análisis.
        const ca = cargaAnalisis();
        try { await analizarSesion(guardada, ca); await ca.fin(true, 'Analizado'); runTab = 'resumen'; marcarCelebrado(refRun(guardada)); cerrarSheet(); render(); celebrarRun(guardada, () => inmersion(guardada)); return; }
        catch (err) { ca.fin(false); toast(err.message); }
      }
      cerrarSheet(); toast('Entreno guardado ✓'); render();
    } catch (e) { cg.fin(false); toast(e.message); }
  });
}

const haceCuanto = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
// Vibración breve (Android): sensación de app nativa. iOS la ignora.
const vibrar = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };

// ---------- Varias actividades el mismo día ----------
// Si un día tiene 2 o más actividades (da igual distancia o ritmo), encuesta con TODAS: selección múltiple.
// Las marcadas se unifican en un solo entrenamiento (medias y parciales) y es el que se analiza; las desmarcadas se descartan.
let revisando = false;
const aplazados = new Set();   // «Más tarde»: no se vuelve a preguntar por ese día hasta reabrir la app

// Revisa los últimos 7 días. Devuelve true si ha abierto la encuesta.
function revisarMultiples(hoy) {
  if (revisando) return true;
  const rows = csv('entrenos').rows;
  const fechas = [...new Set(rows.filter(r => r.fecha >= addDays(hoy, -7) && r.fecha <= hoy).map(r => r.fecha))].sort();
  for (const f of fechas) {
    const dia = rows.filter(r => r.fecha === f);
    if (dia.length > 1 && !aplazados.has(f)) { encuestaDia(f, dia); return true; }
  }
  return false;
}

function encuestaDia(f, dia) {
  revisando = true;
  const sel = new Set(dia.map((_, i) => i));
  const op = (e, i) => `<button class="enc-op on" data-i="${i}">
      <i class="enc-check">${ICO.ok}</i>
      <span class="enc-fuente">${e.fuente === 'strava' ? 'Strava' : 'Mi Fitness · manual'}</span>
      <b>${esc(e.distancia_km)}<small> km</small></b>
      <span class="enc-datos">${esc(e.duracion_min)}' · ${esc(e.ritmo_min_km)}/km${e.fc_media ? ` · ${esc(e.fc_media)} ppm` : ''}</span>
      ${e.notas ? `<small class="enc-nota">${esc(e.notas)}</small>` : ''}</button>`;
  const v = document.createElement('div');
  v.className = 'enc';
  v.innerHTML = `<div class="enc-card">
      <span class="enc-tag">${DIAS_LARGOS[dow(f)]} ${diaMes(f)} · ${dia.length} actividades</span>
      <h3>¿Cuáles cuentan como tu entrenamiento?</h3>
      <p>Marca las que forman tu sesión: se unen en un solo entrenamiento y se analiza ese. Las que desmarques se descartan.</p>
      <div class="enc-ops ${dia.length > 2 ? 'muchas' : ''}">${dia.map(op).join('')}</div>
      <div class="enc-resumen" id="enc-res"></div>
      <button class="enc-ok" id="enc-ok">Unificar y analizar</button>
      <button class="enc-no" id="enc-luego">Más tarde</button>
    </div>`;
  document.body.appendChild(v);
  requestAnimationFrame(() => v.classList.add('on'));
  navigator.vibrate?.(30);
  const resumen = () => {
    const elegidas = dia.filter((_, i) => sel.has(i));
    const km = elegidas.reduce((s, r) => s + num(r.distancia_km), 0), min = elegidas.reduce((s, r) => s + num(r.duracion_min), 0);
    const seg = km ? (min / km) * 60 : 0;
    $('#enc-res', v).textContent = elegidas.length ? `${elegidas.length} de ${dia.length} · ${kmTxt(km)} km en ${String(r1(min)).replace('.', ',')}' · ${segTxt(seg)}/km` : 'Marca al menos una';
    $('#enc-ok', v).disabled = !elegidas.length;
    $('#enc-ok', v).textContent = elegidas.length > 1 ? `Unificar ${elegidas.length} y analizar` : 'Quedarme con esta';
  };
  resumen();
  $$('[data-i]', v).forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.i;
    sel.has(i) ? sel.delete(i) : sel.add(i);
    b.classList.toggle('on', sel.has(i));
    navigator.vibrate?.(10);
    resumen();
  }));
  const cerrar = () => { v.classList.remove('on'); setTimeout(() => { v.remove(); revisando = false; render(); }, 300); };
  $('#enc-luego', v).addEventListener('click', () => { aplazados.add(f); cerrar(); });
  $('#enc-ok', v).addEventListener('click', async () => {
    $('#enc-ok', v).disabled = true; $('#enc-ok', v).innerHTML = '<i class="spinner"></i> Guardando…';
    try {
      for (const [i, e] of dia.entries()) if (!sel.has(i)) await descartarActividad(e, true);
      if (sel.size > 1) { v.remove(); await unificarDia(f); return; }   // unificarDia libera «revisando» y repinta
      toast(sel.size === dia.length ? 'Actividad guardada ✓' : `${dia.length - sel.size} descartada${dia.length - sel.size > 1 ? 's' : ''} ✓`);
    } catch (err) { toast(err.message); }
    cerrar();
  });
}

// sinNotas: id de la parte que se va a descartar (tus notas pasan a otra).
async function separarSesion(e, sinNotas) {
  const reg = new Map(csv('stravaReg').rows.map(r => [r.strava_id, r]));
  const ids = (e.strava_id || '').split('+').filter(Boolean);
  const { header } = csv('entrenos');
  const conNotas = Math.max(0, ids.findIndex(id => id !== sinNotas));
  const propias = (e.notas || '').split(/\s+·\s+/).filter(x => x && !NOTA_AUTO.test(x));
  const partes = ids.map((id, k) => {
    const r = reg.get(id);
    if (!r) return null;
    return { fecha: e.fecha, tipo: e.tipo, distancia_km: r.distancia_km, duracion_min: r.duracion_min, ritmo_min_km: r.ritmo_min_km,
      desnivel_m: r.desnivel_m, fc_media: r.fc_media, rpe: e.rpe, carga: num(e.rpe) ? Math.round(num(e.rpe) * num(r.duracion_min)) : '',
      notas: limpio([r.nombre, ...(k === conNotas ? propias.filter(x => x !== r.nombre) : [])].filter(Boolean).join(' · ')), fuente: 'strava', strava_id: id };
  });
  if (!partes.length || partes.some(p => !p)) throw new Error('No encuentro las actividades originales en el registro de Strava');
  await modify('entrenos', t => t.split('\n').filter(l => l !== e._raw).join('\n').replace(/\n*$/, '\n') + partes.map(p => toLine(header, p)).join('\n') + '\n',
    `separa ${e.fecha} para revisar sus actividades`);
  await borrarAnalisis(e);
  aplazados.delete(e.fecha);
}

// Quita la actividad repetida y la marca como descartada en el registro de Strava (así la sincronización no la vuelve a traer).
async function descartarActividad(e, silencioso) {
  await modify('entrenos', t => t.split('\n').filter(l => l !== e._raw).join('\n'), `descarta actividad repetida ${e.fecha} ${e.distancia_km} km`);
  const ids = new Set((e.strava_id || '').split('+').filter(Boolean));
  if (ids.size) await modify('stravaReg', t => t.split('\n').map(l => (ids.has(l.split(',')[7]) ? l.replace(/,[^,]*$/, ',descartada (no cuenta)') : l)).join('\n'),
    `strava: ${[...ids].join('+')} descartada`).catch(() => {});
  if (!silencioso) toast('Actividad descartada ✓');
}

// Aviso con confirmación (misma ventana que las encuestas). Resuelve true/false.
function avisar({ tag, titulo, texto, ok }) {
  return new Promise(res => {
    const v = document.createElement('div');
    v.className = 'enc';
    v.innerHTML = `<div class="enc-card" role="alertdialog" aria-label="${esc(titulo)}"><span class="enc-tag">${esc(tag)}</span><h3>${esc(titulo)}</h3><p>${esc(texto)}</p>
      <button class="enc-ok" data-r="1">${esc(ok)}</button><button class="enc-no" data-r="">Cancelar</button></div>`;
    document.body.appendChild(v);
    requestAnimationFrame(() => v.classList.add('on'));
    v.addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b && e.target !== v) return;
      v.classList.remove('on'); setTimeout(() => v.remove(), 300); res(!!b?.dataset.r);
    });
  });
}
// Strava › «importada»: descarta una carrera (no vuelve a importarse), rehace la sesión del día si estaba unida a otras
// y vuelve a analizar la situación (km, carga y plan) sin ella.
async function descartarDeStrava(x) {
  if (revisando) return;
  revisando = true;                                  // sin encuestas ni celebraciones por medio
  let ca;
  try {
    const { fecha: hoy } = ahora(), deX = r => (r.strava_id || '').split('+').includes(x.strava_id);
    const e = csv('entrenos').rows.find(deX), ids = e ? e.strava_id.split('+') : [];
    const soloMarca = !e || e.fuente !== 'strava';   // los datos son de Mi Fitness o a mano: la sesión se queda
    const si = await avisar({ tag: `${DIAS_LARGOS[dow(x.fecha)]} ${diaMes(x.fecha)} · ${kmTxt(x.distancia_km)} km`, titulo: '¿Descartar esta actividad?', ok: 'Descartar y reanalizar',
      texto: soloMarca ? `«${x.nombre}» dejará de contar como importada. Tu entreno de ese día usa datos de Mi Fitness o puestos a mano y se mantiene.`
        : `«${x.nombre}» dejará de contar en tus km y tu carga${ids.length > 1 ? ' y se quitará de la sesión de ese día' : ''}. Después reanalizo tu situación.` });
    if (!si) return;
    toast('Descartando…');
    // Primero se marca: aunque algo falle después, la sincronización no la vuelve a traer.
    await modify('stravaReg', t => t.split('\n').map(l => (l.split(',')[7] === x.strava_id ? l.replace(/,[^,]*$/, ',descartada (no cuenta)') : l)).join('\n'), `strava: ${x.strava_id} descartada`);
    if (soloMarca) { toast('Actividad descartada ✓'); return; }
    if (ids.length > 1) await separarSesion(e, x.strava_id); else await borrarAnalisis(e);
    await modify('entrenos', t => { const r = parseCsv(t).rows.find(y => y.strava_id === x.strava_id); return r ? t.split('\n').filter(l => l !== r._raw).join('\n') : t; }, `descarta ${x.fecha} ${x.distancia_km} km`);
    const quedan = csv('entrenos').rows.filter(r => r.fecha === x.fecha);
    if (ids.length > 2) await unificarDia(x.fecha);
    revisando = true;                                // unificarDia lo libera
    if (!quedan.length && csv('recuperacion').rows.some(r => r.fecha === x.fecha)) await modify('recuperacion', t => t.split('\n').filter(l => !l.startsWith(x.fecha + ',')).join('\n'), `recuperación ${x.fecha}: actividad descartada`);
    // La revisión de esa semana, si aún no la habías resuelto, se vuelve a calcular.
    const sem = refSemana(lunes(x.fecha)), aSem = analisisDe(sem);
    if (aSem && !/ajuste aplicado|plan original mantenido/.test(aSem)) await borrarAnalisis(sem);
    toast('Actividad descartada ✓');
    // El análisis mira las últimas 5 semanas: se rehace el de la última sesión.
    const ult = csv('entrenos').rows.filter(r => r.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1);
    if (!cfg.gemini || !ult || x.fecha < addDays(hoy, -35) || csv('entrenos').rows.filter(r => r.fecha === ult.fecha).length > 1) return;
    const ref = refDe(ult);
    if (enCurso.has(ref)) return;
    enCurso.add(ref); fallidos.delete(ref); ca = cargaAnalisis();
    try { await borrarAnalisis(ult); await analizarSesion(ult, ca); await ca.fin(true, 'Analizado'); ca = null; inmersion(ult); }
    catch (err) { fallidos.set(ref, err.message); throw err; }
    finally { enCurso.delete(ref); }
  } catch (err) { ca?.fin(false); toast(err.message); }
  finally { revisando = false; render(); }
}

const NOTA_AUTO = /^Parciales|^Series: \d|^\d[\d.]*\s*km\s/;   // notas que genera la app (no las del usuario)
const PRIO_TIPO = ['competicion', 'series', 'tempo', 'fartlek', 'cuestas', 'tirada', 'rodaje'];
async function unificarDia(f) {
  revisando = true;
  let resumen = null;
  try {
    await modify('entrenos', t => {
      const { header, rows } = parseCsv(t);
      const dia = rows.filter(r => r.fecha === f);
      if (dia.length < 2) return t;                       // otro dispositivo ya lo unificó
      const suma = (rs, k) => rs.reduce((acc, r) => acc + num(r[k]), 0);
      const km = Math.round(suma(dia, 'distancia_km') * 100) / 100, min = r1(suma(dia, 'duracion_min'));
      const ponderada = k => { const rs = dia.filter(r => num(r[k])), m = suma(rs, 'duracion_min'); return m ? Math.round(rs.reduce((acc, r) => acc + num(r[k]) * num(r.duracion_min), 0) / m) : ''; };
      const fc = ponderada('fc_media'), rpe = ponderada('rpe'), seg = Math.round((min / km) * 60);
      const parciales = dia.map(r => `${r1(num(r.distancia_km))} km ${r1(num(r.duracion_min))}' a ${r.ritmo_min_km}`).join(' · ');
      const otras = [...new Set(dia.flatMap(r => (r.notas || '').split(/\s+·\s+/)).filter(n => n && !NOTA_AUTO.test(n)))];
      const fila = {
        fecha: f, tipo: PRIO_TIPO.find(p => dia.some(r => norm(r.tipo) === p)) || dia[0].tipo,
        distancia_km: km, duracion_min: min, ritmo_min_km: segTxt(seg),
        desnivel_m: suma(dia, 'desnivel_m') || '', fc_media: fc, rpe, carga: rpe ? Math.round(rpe * min) : '',
        notas: limpio([`Parciales: ${parciales}`, ...otras].join(' · ')),
        fuente: dia.every(r => r.fuente === 'strava') ? 'strava' : 'manual',
        strava_id: dia.map(r => r.strava_id).filter(Boolean).join('+'),
      };
      resumen = { n: dia.length, km, min };
      const fuera = new Set(dia.map(r => r._raw));
      return t.split('\n').filter(l => !fuera.has(l)).join('\n').replace(/\n*$/, '\n') + toLine(header, fila) + '\n';
    }, `unifica ${f}: varias actividades en un entrenamiento`);
    if (resumen) toast(`${resumen.n} actividades unificadas · ${String(resumen.km).replace('.', ',')} km en ${String(resumen.min).replace('.', ',')}'`);
  } catch (e) { toast(e.message); }
  revisando = false;
  render();
}

// ---------- Celebración de logros (animación de fondo tipo videojuego + tarjeta que se monta y se desliza a su sitio) ----------
// Cada logro se celebra una sola vez por dispositivo (lista en localStorage). Versión 2: se reinician para volver a verlas.
const celebrados = (() => {
  try {
    if (localStorage.getItem('celebradosV') !== '3') { localStorage.setItem('celebradosV', '3'); localStorage.removeItem('celebrados'); }
    return new Set(JSON.parse(localStorage.getItem('celebrados') || '[]'));
  } catch { return new Set(); }
})();
function marcarCelebrado(ref) {
  celebrados.add(ref);
  try { localStorage.setItem('celebrados', JSON.stringify([...celebrados].slice(-80))); } catch { /* sin almacenamiento */ }
}
let celebrando = false;
const refNutri = f => 'n:' + f, refRun = e => 'r:' + refDe(e), refFz = s => `f:${s.fecha}|${s.rutina}`;

// Tras pintar, celebra el logro de hoy pendiente. Una carrera nueva (p. ej. recién llegada de Strava) lleva a Running.
function celebrarPendientes(hoy) {
  const ocupado = celebrando || revisando || analizandoFz || syncEnCurso || $('#splash') || !$('#inmersion').hidden || !$('#sheet').hidden || ($('#hist') && !$('#hist').hidden);
  if (ocupado) return;
  if (revisarMultiples(hoy)) return;   // primero, días con varias actividades (repetidas → encuesta; distintas → se unifican)
  if (revisarClasificar()) return;     // después, actividades de Strava sin identificar (fútbol, gimnasio…)
  if (seccion === 'nutri' && nutriDia(hoy).gasto != null && !celebrados.has(refNutri(hoy))) return celebrarNutri(hoy);
  const e = csv('entrenos').rows.filter(x => x.fecha >= addDays(hoy, -1) && x.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1);
  if (e && !celebrados.has(refRun(e))) {
    if (seccion !== 'run') { runTab = 'resumen'; irA('run', 'left'); return; }   // el render de Running vuelve a llamar aquí
    if (runTab !== 'resumen') { irRunTab('resumen'); return; }
    // Recién sincronizada desde la app: tras la animación completa, se abre ya analizada.
    return celebrarRun(e, abrirTrasCelebrar === refRun(e) ? () => { abrirTrasCelebrar = null; mostrarAnalizada(e); } : undefined);
  }
  if (seccion === 'fuerza') { const s = fzRows().filter(x => x.fecha === hoy && !pendienteFz(x)).at(-1); if (s && !celebrados.has(refFz(s))) return celebrarFuerza(s); }
}

const grito = t => `<div class="vic-centro"><b class="vic-grito">${t}</b></div>`;
const VIC_FLECHA = '<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg>';
const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const piezas = filas => filas.filter(Boolean).map(([k, v], i) => `<div class="vic-st vic-pieza" style="--i:${i + 3}"><span>${k}</span><b>${v}</b></div>`).join('');

// Fases: fondo (≈1,8 s) → la tarjeta se monta en el centro (≈1 s) → se desliza hasta su sitio en la app (0,55 s).
// Tocar la pantalla en cualquier momento salta directamente al deslizamiento.
function victoria({ clase, escena, tarjeta, destino, duracion = 1800, alFin }) {
  celebrando = true;
  const v = document.createElement('div');
  v.className = 'vic ' + clase;
  v.innerHTML = `<div class="vic-escena">${escena}</div><div class="vic-card" hidden>${tarjeta}</div>`;
  document.body.appendChild(v);
  const card = $('.vic-card', v);
  navigator.vibrate?.([40, 60, 40, 60, 160]);
  requestAnimationFrame(() => v.classList.add('on'));
  let fase = 'fondo', t1, t2;
  const mostrarTarjeta = rapido => {
    if (fase !== 'fondo') return;
    fase = 'tarjeta'; clearTimeout(t1);
    v.classList.add('fin'); if (rapido) v.classList.add('ya');
    card.hidden = false;
    $$('[data-contar]', v).forEach(el => (rapido ? (el.textContent = (el.dataset.pre || '') + (+el.dataset.dec ? (+el.dataset.contar).toFixed(+el.dataset.dec).replace('.', ',') : fmt(+el.dataset.contar)))
      : contar(el, +el.dataset.contar, el.dataset.pre || '', +(el.dataset.dec || 0))));
  };
  const aterrizar = () => {
    if (fase === 'aterriza') return;
    mostrarTarjeta(true);
    fase = 'aterriza'; clearTimeout(t2);
    const objetivo = typeof destino === 'function' ? destino() : destino && document.querySelector(destino);
    v.classList.add('aterriza');
    if (objetivo?.getBoundingClientRect) {
      objetivo.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      const t = objetivo.getBoundingClientRect(), c = card.getBoundingClientRect();
      const dx = t.left + t.width / 2 - (c.left + c.width / 2), dy = t.top + t.height / 2 - (c.top + c.height / 2);
      card.style.transform = `translate(${dx}px, ${dy}px) scale(${t.width / c.width}, ${t.height / c.height})`;
      objetivo.classList.add('aterrizado'); setTimeout(() => objetivo.classList.remove('aterrizado'), 1200);
    } else card.style.transform = 'scale(.6)';
    setTimeout(() => { v.remove(); celebrando = false; alFin?.(); setTimeout(() => celebrarPendientes(ahora().fecha), 300); }, 600);
  };
  v.addEventListener('pointerdown', aterrizar);
  const r = reducido();
  t1 = setTimeout(() => mostrarTarjeta(false), r ? 200 : duracion);
  t2 = setTimeout(aterrizar, (r ? 200 : duracion) + 1900);
}

// Nutrición: déficit → flechas que caen (bordes verdes); superávit → flechas que suben (bordes rojos).
function celebrarNutri(f, alFin) {
  marcarCelebrado(refNutri(f));
  const n = nutriDia(f), bal = Math.round(n.t.kcal - n.gasto), def = bal < 0, dir = def ? 'baja' : 'sube';
  const flechas = Array.from({ length: 22 }, (_, i) => `<i class="vic-fl ${dir}" style="--x:${(i * 37) % 96}%;--d:${(i * 0.07).toFixed(2)}s;--s:${(0.5 + (i % 5) * 0.22).toFixed(2)}">${VIC_FLECHA}</i>`).join('');
  victoria({
    clase: def ? 'vic-def' : 'vic-sup', alFin, escena: flechas + grito(def ? 'DÉFICIT' : 'SUPERÁVIT'),
    destino: () => (f === ahora().fecha ? $('#bal-flip') || $('.balance') : document.querySelector(`.hb-dia[data-f="${f}"]`)),
    tarjeta: `<span class="vic-tag vic-pieza" style="--i:0">${f === ahora().fecha ? 'Día cerrado' : `${DIAS[dow(f)]} ${diaMes(f)} cerrado`}</span>
      <b class="vic-big vic-pieza" style="--i:1"><span data-contar="${Math.abs(bal)}" data-pre="${def ? '−' : '+'}">0</span><small>kcal</small></b>
      <span class="vic-sub vic-pieza" style="--i:2">${def ? `≈ ${(Math.abs(bal) / 7700).toFixed(2).replace('.', ',')} kg de grasa` : 'Mañana compensa con un día más ligero'}</span>
      <div class="vic-stats">${piezas([['Ingesta', `${fmt(n.t.kcal)} kcal`], ['Gasto', `${fmt(n.gasto)} kcal`], n.act?.pasos && ['Pasos', fmt(num(n.act.pasos))], n.t.P > 0 && ['Proteína', `${Math.round(n.t.P)} g`]])}</div>`,
  });
}

// Running: series → velocidad máxima; Zona 2 → latido lento; rodaje/tirada → velocidad moderada.
function celebrarRun(e, alFin) {
  marcarCelebrado(refRun(e));
  const t = tipoSesion(`${e.tipo} ${e.notas}`);
  const modo = t === 'series' || t === 'carrera' ? 'rapido' : t === 'z2' ? 'z2' : 'medio';
  const rayas = n => Array.from({ length: n }, (_, i) => `<i class="vic-raya" style="--y:${(i * 53) % 100}%;--w:${30 + (i * 17) % 40}%;--d:${((i * 0.13) % 0.9).toFixed(2)}s"></i>`).join('');
  const ecg = Array.from({ length: 4 }, (_, i) => `<svg class="vic-ecg" style="--y:${14 + i * 23}%;--d:${(i * 0.35).toFixed(2)}s" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 20h120l10-14 12 28 10-22 8 8h70l10-14 12 28 10-22 8 8h120"/></svg>`).join('');
  victoria({
    clase: `vic-run vic-${modo}`, alFin, duracion: modo === 'z2' ? 2200 : 1800, destino: '#logro',
    escena: (modo === 'z2' ? `<i class="vic-pulso"></i>${ecg}` : rayas(modo === 'rapido' ? 28 : 14)) + grito(modo === 'z2' ? 'ZONA 2' : modo === 'rapido' ? '¡A TOPE!' : '¡SESIÓN HECHA!'),
    tarjeta: `<span class="vic-tag vic-pieza" style="--i:0">Logro del día · ${esc(e.tipo)}</span>
      ${(() => { const rs = resumenSeries(e); return rs
        ? `<b class="vic-big vic-pieza" style="--i:1">${rs.ritmo}<small>/km de serie</small></b>
           <span class="vic-sub vic-pieza" style="--i:2">${rs.n} series${rs.descanso ? ` · descanso ~${rs.descanso}` : ''}</span>
           <div class="vic-stats">${piezas([['Total', `${kmTxt(e.distancia_km)} km`], ['Ritmo medio', `${esc(e.ritmo_min_km)}/km`], e.fc_media && ['FC media', `${esc(e.fc_media)} ppm`], e.rpe && ['Esfuerzo', `RPE ${esc(e.rpe)}`]])}</div>`
        : `<b class="vic-big vic-pieza" style="--i:1"><span data-contar="${num(e.distancia_km)}" data-dec="2">0</span><small>km</small></b>
           <span class="vic-sub vic-pieza" style="--i:2">${DIAS_LARGOS[dow(e.fecha)]} ${diaMes(e.fecha)}</span>
           <div class="vic-stats">${piezas([['Tiempo', `${esc(e.duracion_min)}'`], ['Ritmo', `${esc(e.ritmo_min_km)}/km`], e.fc_media && ['FC media', `${esc(e.fc_media)} ppm`], e.rpe && ['Esfuerzo', `RPE ${esc(e.rpe)}`]])}</div>`; })()}`,
  });
}

// Fuerza: barras con discos a lo ancho de la pantalla que suben y bajan como un levantamiento.
function celebrarFuerza(s, alFin) {
  marcarCelebrado(refFz(s));
  const barras = Array.from({ length: 5 }, (_, i) => `<svg class="vic-barra" style="--y:${10 + i * 19}%;--d:${(i * 0.12).toFixed(2)}s" viewBox="0 0 400 40" preserveAspectRatio="none">
    <rect x="0" y="18" width="400" height="4" rx="2" class="eje"/><rect x="18" y="4" width="16" height="32" rx="3"/><rect x="38" y="9" width="10" height="22" rx="3"/>
    <rect x="366" y="4" width="16" height="32" rx="3"/><rect x="352" y="9" width="10" height="22" rx="3"/></svg>`).join('');
  victoria({
    clase: 'vic-fz', alFin, duracion: 2000, escena: barras + grito('¡FUERZA!'), destino: '.fz-logro',
    tarjeta: `<span class="vic-tag vic-pieza" style="--i:0">${{ prevista: 'Fuerza completada', cumple: 'Fuerza cambiada · cumple', parcial: 'Actividad registrada', extra: 'Actividad extra' }[valorarFz(s).estado]}</span>
      <b class="vic-big vic-pieza cap" style="--i:1;font-size:34px">${esc(s.rutina)}</b>
      <span class="vic-sub vic-pieza" style="--i:2">${DIAS_LARGOS[dow(s.fecha)]} ${diaMes(s.fecha)}</span>
      <div class="vic-stats">${piezas([['Duración', `${esc(s.duracion_min)} min`], s.rpe && ['Esfuerzo', `RPE ${esc(s.rpe)}`], s.carga && ['Carga', esc(s.carga)], s.notas && ['Notas', esc(s.notas)]])}</div>`,
  });
}

// ---------- navegación ----------
function irA(sec, dir) {
  if (sec !== seccion && !navPop) vibrar(8);
  seccion = sec;
  document.body.dataset.sec = sec;
  ['nutri', 'run', 'fuerza', 'ajustes'].forEach(s => ($(`#v-${s}`).hidden = s !== sec));
  if (dir) { const v = $(`#v-${sec}`); v.classList.remove('slide-left', 'slide-right'); void v.offsetWidth; v.classList.add('slide-' + dir); }
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === sec));
  moverIndicador(ORDEN.includes(sec) ? ORDEN.indexOf(sec) : null);
  navPush();
  const nombre = { nutri: 'Nutrición', run: 'Running', fuerza: 'Fuerza', ajustes: 'Ajustes' }[sec];
  $('#titulo').innerHTML = `<span class="sec-txt">${nombre}</span>`;   // mismo estilo que la palabra APEX
  $('#titulo').setAttribute('aria-label', nombre);
  $('#titulo').classList.remove('pop'); void $('#titulo').offsetWidth; $('#titulo').classList.add('pop');
  document.querySelector('meta[name=theme-color]').content = (matchMedia('(prefers-color-scheme: dark)').matches ? '#000000' : getComputedStyle(document.body).getPropertyValue('--acc').trim() || '#ff6a00');
  window.scrollTo(0, 0);
  if (sec === 'ajustes' || Object.keys(D).length) render();
  else if (cfg.token) $(`#v-${sec}`).innerHTML = esqueleto();
  else $(`#v-${sec}`).innerHTML = `<div class="empty card">Aún no hay datos en este dispositivo.<br><br>
    <button class="btn primary" onclick="irA('ajustes')">Conectar en Ajustes</button>
    <p class="muted" style="margin-top:10px">En iPad/iPhone, pega las claves dentro de la app instalada: no comparte memoria con Safari.</p></div>`;
}

let toastT;
function toast(msg) {
  const t = $('#toast');
  const tipo = /✓|guardad|actualizad|conectado|borrado|cerrado/i.test(msg) ? 'ok'
    : /error|no válid|no encuentro|falló|límite|saturado|sin conexión|conflicto|indica|pon al menos/i.test(msg) ? 'err' : 'info';
  t.className = 'toast ' + tipo;
  if (tipo === 'ok') vibrar(18); else if (tipo === 'err') vibrar([12, 60, 12]);
  t.innerHTML = `${{ ok: ICO.ok, err: ICO.aviso, info: ICO.medio }[tipo]}<span>${esc(String(msg).replace(/\s*✓$/, ''))}</span>`;
  t.hidden = false; t.classList.remove('sale'); void t.offsetWidth; t.classList.add('entra');
  clearTimeout(toastT); toastT = setTimeout(() => { t.classList.add('sale'); setTimeout(() => (t.hidden = true), 250); }, 3600);
}
const esqueleto = () => `<div class="sk sk-hero"></div><div class="sk sk-card"></div><div class="sk sk-card"></div><div class="sk sk-card corta"></div>`;

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });

$$('.tabs button').forEach(b => b.addEventListener('click', () => irA(b.dataset.tab)));
document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) irA(g.dataset.goto); });
$('#fab').addEventListener('click', () => abrirSheet());
$('#sheet-close').addEventListener('click', cerrarSheet);
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') cerrarSheet(); });
$('#btn-sync').addEventListener('click', cargar);
$('#btn-ajustes').addEventListener('click', () => irA(seccion === 'ajustes' ? 'nutri' : 'ajustes'));
// Al volver a la app solo se recarga si los datos tienen más de 2 minutos (el botón ⟳ siempre fuerza la recarga).
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && cfg.token && $('#sheet').hidden && Date.now() - ultimaCarga > 120000) cargar();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

gestos();
irA(location.hash === '#run' ? 'run' : 'nutri');
// Pantalla de carga: dura lo que tardan los datos (mínimo 1,1 s para que se lea APEX; máximo 4 s).
// Al estar listos, la rueda se completa de golpe y la pantalla se desvanece.
const splashMin = new Promise(r => setTimeout(r, 1100));
const cargaInicial = cargar();
const splashMax = new Promise(r => setTimeout(r, 4000));
Promise.race([Promise.all([splashMin, cargaInicial.catch(() => {})]), splashMax]).then(async () => {
  const s = $('#splash'); if (!s) return;
  const arco = $('.sp-arc');
  if (arco) {   // se congela donde va y se completa desde ahí
    arco.style.strokeDashoffset = getComputedStyle(arco).strokeDashoffset;
    arco.style.animation = 'spGlow 1.2s ease-in-out infinite alternate';
    void arco.getBoundingClientRect();
    arco.style.transition = 'stroke-dashoffset .3s ease-out'; arco.style.strokeDashoffset = '0';
    await dormir(320);
  }
  s.classList.add('fuera');
  setTimeout(() => { s.remove(); celebrarPendientes(ahora().fecha); }, 500);
  estadoRed();
  // Reanima la rueda/contadores ahora que la pantalla es visible.
  if (seccion === 'nutri' || seccion === 'run') render();
  if (location.hash === '#comida' && cfg.token) abrirSheet();
});

// Comprobación de datos nuevos cada minuto con la app abierta (p. ej. una carrera recién sincronizada desde Strava).
// Con las descargas condicionales, si nada cambió GitHub responde «sin cambios» y no se repinta nada.
setInterval(() => {
  if (!document.hidden && cfg.token && $('#sheet').hidden && $('#inmersion').hidden && !celebrando && !($('#hist') && !$('#hist').hidden)) cargar(true);
}, 60000);
