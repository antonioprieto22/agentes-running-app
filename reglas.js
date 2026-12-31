// APEX · reglas compartidas por la app (navegador) y los scripts (Node: sync de Strava y test).
//  1) Actividades sustitutas: si cambias la fuerza del plan por otra actividad (fútbol, pádel…), qué ganas, qué pierdes
//     y si el día cuenta como cumplido.
//  2) Ajuste por carga externa: deporte no planificado de alto impacto → reajuste preventivo de la semana.
// Sin dependencias. Queda disponible en globalThis.APEXReglas (window.APEXReglas en la app).
(function (g) {
  'use strict';
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  const num = x => { const n = parseFloat(String(x ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const addDays = (f, n) => { const d = new Date(f.slice(0, 10) + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const lunes = f => addDays(f, -((new Date(f.slice(0, 10) + 'T00:00:00Z').getUTCDay() + 6) % 7));
  // Fechas-hora locales "AAAA-MM-DDTHH:MM" tratadas como relojes sin zona (todo en hora de Madrid).
  const ts = s => Date.parse(s.slice(0, 16) + ':00Z');
  const deTs = t => new Date(t).toISOString().slice(0, 16);
  const coma = x => String(x).replace('.', ',');

  // ======================= 1) ACTIVIDADES =======================
  // grupos: qué trabaja · impacto: en rodillas · fuerza: entrenamiento con carga · min: duración típica (rutinas de casa).
  // Las rutinas van primero: si el texto es una rutina, no se confunde con un deporte.
  const ACTIVIDADES = [
    { id: 'core', nombre: 'core', re: /\bcore\b|abdominal|plancha/, grupos: ['core'], impacto: 'nulo', fuerza: true, min: 14 },
    { id: 'superior', nombre: 'superior', re: /superior|brazos|pecho|espalda/, grupos: ['superior'], impacto: 'nulo', fuerza: true, min: 25 },
    { id: 'fullbody', nombre: 'full body', re: /full ?body|cuerpo completo/, grupos: ['superior', 'piernas', 'gluteo', 'rodillas'], impacto: 'medio', fuerza: true, min: 30 },
    { id: 'comodin', nombre: 'comodín híbrido', re: /comodin|hibrido/, grupos: ['superior', 'piernas', 'cardio'], impacto: 'medio', fuerza: true, min: 20 },
    { id: 'piernas', nombre: 'piernas', re: /pierna|sentadilla|gluteo/, grupos: ['piernas', 'gluteo', 'rodillas'], impacto: 'medio', fuerza: true, min: 25 },
    { id: 'movilidad', nombre: 'movilidad', re: /movilidad|estiramiento|stretch/, grupos: ['movilidad'], impacto: 'nulo', min: 15 },
    { id: 'futbol', nombre: 'fútbol', re: /futbol|football|soccer|futsal|\bfut\b|pachanga/, tipos: ['Soccer'], grupos: ['cardio', 'agilidad', 'piernas'], impacto: 'alto' },
    { id: 'raqueta', nombre: 'pádel/tenis', re: /padel|tenis|tennis|squash|badminton|pickleball|frontenis/, tipos: ['Tennis', 'Padel', 'Squash', 'Badminton', 'Pickleball', 'Racquetball', 'TableTennis'], grupos: ['cardio', 'agilidad', 'piernas'], impacto: 'alto' },
    { id: 'pista', nombre: 'baloncesto/vóley', re: /basket|baloncesto|voley|volei|balonmano/, tipos: ['Basketball', 'Volleyball'], grupos: ['cardio', 'agilidad', 'piernas'], impacto: 'alto' },
    { id: 'hiit', nombre: 'HIIT/crossfit', re: /crossfit|hiit|funcional|tabata|circuito/, tipos: ['Crossfit', 'HighIntensityIntervalTraining'], grupos: ['superior', 'piernas', 'core', 'cardio'], impacto: 'alto', fuerza: true },
    { id: 'gimnasio', nombre: 'gimnasio', re: /gimnasio|\bgym\b|pesas|fuerza|weight/, tipos: ['WeightTraining'], grupos: ['superior', 'piernas', 'core'], impacto: 'medio', fuerza: true, min: 45 },
    { id: 'bici', nombre: 'bici', re: /bici|ciclismo|spinning|\bride\b|mtb/, tipos: ['Ride', 'MountainBikeRide', 'GravelRide', 'EBikeRide', 'VirtualRide'], grupos: ['cardio', 'piernas'], impacto: 'bajo' },
    { id: 'natacion', nombre: 'natación', re: /natacion|nadar|piscina|swim/, tipos: ['Swim'], grupos: ['cardio', 'superior', 'core'], impacto: 'bajo' },
    { id: 'remo', nombre: 'remo/kayak', re: /\bremo\b|rowing|kayak|piragua|paddle/, tipos: ['Rowing', 'VirtualRow', 'Kayaking', 'Canoeing', 'StandUpPaddling'], grupos: ['cardio', 'superior', 'core'], impacto: 'bajo' },
    { id: 'escalada', nombre: 'escalada', re: /escalada|climb|rocodromo|boulder/, tipos: ['RockClimbing'], grupos: ['superior', 'core'], impacto: 'bajo', fuerza: true },
    { id: 'yoga', nombre: 'yoga/pilates', re: /yoga|pilates/, tipos: ['Yoga', 'Pilates'], grupos: ['core', 'movilidad'], impacto: 'nulo' },
    { id: 'combate', nombre: 'deporte de combate', re: /boxeo|kick|muay|judo|karate|taekwondo|artes marciales|mma/, grupos: ['cardio', 'superior', 'core', 'agilidad'], impacto: 'medio' },
    { id: 'eliptica', nombre: 'elíptica', re: /eliptica|elliptical|stair/, tipos: ['Elliptical', 'StairStepper'], grupos: ['cardio', 'piernas'], impacto: 'bajo' },
    { id: 'baile', nombre: 'baile', re: /baile|zumba|dance/, tipos: ['Dance'], grupos: ['cardio', 'agilidad'], impacto: 'medio' },
  ];
  const OTRA = { id: 'otra', nombre: 'otra actividad', grupos: ['cardio'], impacto: 'medio' };

  // Actividad a partir del texto (rutina, nombre en Strava) y, si no se reconoce, del tipo de Strava.
  function actividadDe(texto, sportType) {
    const n = norm(texto);
    let a = ACTIVIDADES.find(x => x.re.test(n)) || ACTIVIDADES.find(x => (x.tipos || []).includes(sportType)) || OTRA;
    // "superior + glúteo" también trabaja glúteo.
    if (a.id === 'superior' && /gluteo/.test(n)) a = { ...a, grupos: ['superior', 'gluteo'] };
    return a;
  }
  // Las rutinas de casa (lo que el plan llama "fuerza …").
  const esRutina = texto => ['core', 'superior', 'fullbody', 'comodin', 'piernas', 'movilidad'].includes(actividadDe(texto).id);

  // Fuerza grabada con el reloj: decide qué rutina del plan es. planificada = hay fuerza en el plan ese mismo día.
  // Devuelve null si la actividad no es fuerza; si lo es, { rutina, sustituye } (sustituye = otro día de fuerza al que cubre).
  function fuerzaDeStrava({ nombre, tipo, fecha, plan, ocupadas = [] }) {
    const act = actividadDe(nombre, tipo), deHoy = plan.find(p => p.fecha === fecha && esFuerzaPlan(p));
    const concreta = esRutina(nombre) && act.id !== 'movilidad';           // el nombre ya dice la rutina ("Core")
    if (!concreta && act.id !== 'gimnasio' && !(act.id === 'hiit' && deHoy)) return null;
    const p = deHoy || fuerzaASustituir(plan, fecha, ocupadas);
    return { rutina: concreta || !p ? act.nombre : rutinaDePlan(p), sustituye: p && !deHoy ? p.fecha : '' };
  }

  const GRUPO = {
    superior: 'tren superior (empuje y tirón)', core: 'core', gluteo: 'glúteo', piernas: 'fuerza de piernas',
    rodillas: 'excéntricos e isométricos para las rodillas', cardio: 'volumen aeróbico',
    agilidad: 'sprints, cambios de ritmo y agilidad', movilidad: 'movilidad',
  };
  const esFuerzaPlan = p => p && /fuerza/.test(norm(p.sesion));
  const esCalidad = p => p && /series|tirada|tempo|competicion|cuestas|fartlek/.test(norm(p.sesion));
  const rutinaDePlan = p => p.sesion.replace(/^(descanso \+ )?fuerza\s*/i, '').replace(/\(.*\)/, '').trim() || 'fuerza';

  // Valora una sesión de fuerza/sesiones.csv frente a lo que tocaba ese día.
  //   fila: { rutina, duracion_min, rpe, carga } · planHoy / planManana: filas del plan { fecha, sesion, detalle } · molestias: texto del perfil
  // Devuelve { estado: prevista|cumple|parcial|extra, actividad, prevista, gana[], pierde[], ojo[], carga, cargaPrevista }
  function valorarSesion({ fila, planHoy, planManana, molestias = '' }) {
    const act = actividadDe(fila.rutina);
    const min = num(fila.duracion_min), rpe = num(fila.rpe) || 5;   // sin RPE: esfuerzo moderado
    const carga = num(fila.carga) || Math.round(min * rpe);
    const ojo = [];
    if (act.impacto === 'alto' && /rodilla/.test(norm(molestias))) ojo.push('impacto y giros en las rodillas con la molestia actual: calienta bien y para si duele');
    if (esCalidad(planManana) && (act.impacto === 'alto' || act.grupos.includes('piernas'))) ojo.push(`mañana toca ${planManana.sesion}: llegarás con las piernas cargadas`);

    if (!esFuerzaPlan(planHoy)) {
      return { estado: 'extra', actividad: act.nombre, prevista: null, gana: act.grupos.map(k => GRUPO[k]), pierde: [], ojo, carga, cargaPrevista: 0 };
    }
    const prev = actividadDe(rutinaDePlan(planHoy));
    const cargaPrevista = (prev.min || 25) * 5;   // la rutina prevista a esfuerzo moderado (RPE 5)
    if (prev.id === act.id) return { estado: 'prevista', actividad: act.nombre, prevista: rutinaDePlan(planHoy), gana: [], pierde: [], ojo: [], carga, cargaPrevista };

    const pierde = prev.grupos.filter(k => !act.grupos.includes(k)).map(k => GRUPO[k]);
    if (prev.fuerza && !act.fuerza) pierde.push('estímulo de fuerza con carga (clave para conservar músculo en déficit)');
    const gana = act.grupos.filter(k => !prev.grupos.includes(k)).map(k => GRUPO[k]);
    if (carga >= cargaPrevista * 2) ojo.push('más del doble de la carga prevista: suma a la carga combinada de la semana');
    // Cumple si llega a la carga de la sesión prevista con un mínimo de 15 min y esfuerzo real (no un paseo).
    const cumple = carga >= cargaPrevista && min >= 15 && rpe >= 3;
    return { estado: cumple ? 'cumple' : 'parcial', actividad: act.nombre, prevista: rutinaDePlan(planHoy), gana, pierde, ojo, carga, cargaPrevista };
  }

  // RPE estimado por la FC media cuando Strava no trae el esfuerzo percibido (FC máx. teórica = 220 − edad).
  function rpePorFc(fcMedia, edad) {
    if (!fcMedia) return 0;
    const p = fcMedia / (220 - (num(edad) || 30));
    return p < 0.6 ? 3 : p < 0.7 ? 4 : p < 0.77 ? 5 : p < 0.83 ? 6 : p < 0.88 ? 7 : p < 0.93 ? 8 : 9;
  }

  // ======================= 2) CARGA EXTERNA =======================
  // Valores por defecto; los reales están en running/carga-externa.json (se mezclan encima).
  const CONFIG = {
    ventana_horas: 48,
    tipos_excluidos: ['Run', 'TrailRun', 'VirtualRun', 'Walk', 'Hike'],
    tipos_carrera: ['Run', 'TrailRun', 'VirtualRun'],
    esfuerzo_relativo_actividad: 50, esfuerzo_relativo_dia: 80,
    duracion_con_fc_media_min: 45, fc_media_lpm: 150,
    duracion_con_fc_max_min: 30, fc_max_lpm: 170,
    ratio_muy_alta: 2.5, dias_busqueda_tirada: 7,
    horas_sin_running: 24, horas_fuerza_sin_piernas: 48,
    test_carga: { completa_hasta: 2, reducir_hasta: 4, reduccion: 0.25 },
    z2_por_defecto: '40:00 · alerta FC 148–150',
  };
  const conConfig = c => ({ ...CONFIG, ...(c || {}), test_carga: { ...CONFIG.test_carga, ...(c?.test_carga || {}) } });
  // Nombre visible del nivel: "muy alta" se muestra como exceso de carga.
  const nombreNivel = n => n === 'muy alta' ? 'Exceso de carga' : 'Carga alta';
  const TEST = 'test de carga antes de salir';
  const MARCA = 'ajuste carga externa';

  // actividades: [{ id, inicio:'AAAA-MM-DDTHH:MM', tipo (sport_type), nombre, min, km, fc_media, fc_max, re (relative effort) }]
  // ahora: 'AAAA-MM-DDTHH:MM'. Devuelve null si no hay carga externa de alto impacto.
  function detectarCargaExterna({ actividades, ahora, config }) {
    const c = conConfig(config);
    const desde = ts(ahora) - c.ventana_horas * 3600e3;
    const externas = actividades.filter(a => !c.tipos_excluidos.includes(a.tipo) && ts(a.inicio) >= desde && ts(a.inicio) <= ts(ahora) && num(a.min) <= 300);
    const reDia = {};
    for (const a of externas) reDia[a.inicio.slice(0, 10)] = (reDia[a.inicio.slice(0, 10)] || 0) + num(a.re);
    const detectadas = [];
    for (const a of externas) {
      const motivos = [];
      if (num(a.re) >= c.esfuerzo_relativo_actividad) motivos.push(`esfuerzo relativo ${a.re} ≥ ${c.esfuerzo_relativo_actividad}`);
      if (reDia[a.inicio.slice(0, 10)] >= c.esfuerzo_relativo_dia) motivos.push(`esfuerzo del día ${reDia[a.inicio.slice(0, 10)]} ≥ ${c.esfuerzo_relativo_dia}`);
      if (num(a.min) >= c.duracion_con_fc_media_min && num(a.fc_media) >= c.fc_media_lpm) motivos.push(`${Math.round(a.min)}' con FC media ${a.fc_media} ≥ ${c.fc_media_lpm}`);
      if (num(a.fc_max) >= c.fc_max_lpm && num(a.min) >= c.duracion_con_fc_max_min) motivos.push(`FC máx. ${a.fc_max} ≥ ${c.fc_max_lpm} en ${Math.round(a.min)}'`);
      if (motivos.length) detectadas.push({ ...a, motivos });
    }
    if (!detectadas.length) return null;
    detectadas.sort((a, b) => a.inicio.localeCompare(b.inicio));

    // Ratio: esfuerzo relativo externo ÷ el de la última tirada larga (la carrera más larga de los días previos).
    const primera = ts(detectadas[0].inicio);
    const tirada = actividades
      .filter(a => c.tipos_carrera.includes(a.tipo) && ts(a.inicio) < primera && ts(a.inicio) >= primera - c.dias_busqueda_tirada * 864e5)
      .sort((a, b) => num(b.km) - num(a.km))[0] || null;
    const reTotal = detectadas.reduce((s, a) => s + num(a.re), 0);
    const ratio = tirada && num(tirada.re) > 0 && reTotal > 0 ? Math.round(reTotal / num(tirada.re) * 100) / 100 : null;
    const fin = Math.max(...detectadas.map(a => ts(a.inicio) + num(a.min) * 60e3));
    return {
      clave: detectadas.map(a => a.id).join('+'),
      actividades: detectadas, re_total: reTotal,
      tirada: tirada && { fecha: tirada.inicio.slice(0, 10), km: tirada.km, re: tirada.re },
      ratio, nivel: ratio != null && ratio >= c.ratio_muy_alta ? 'muy alta' : 'alta',
      fin: deTs(fin),
    };
  }

  // Quita las piernas de una sesión de fuerza (deja tronco y tren superior; puentes de glúteo solo suaves).
  function sinPiernas(detalle) {
    const partes = detalle.split(/\s+·\s+/).filter(p => !/ajuste carga externa/i.test(p));
    const quedan = partes
      .filter(p => !/sentadilla|zancada|peso muerto|isometric|sumo|step|salto|skipping|thruster/i.test(norm(p)))
      .map(p => /puente de gluteo/i.test(norm(p)) ? p.replace(/con peso/i, 'suave sin peso') : p);
    return [...quedan, 'sin piernas'].join(' · ');
  }
  const esRun = p => !/^(descanso|fuerza)/.test(norm(p.sesion));
  const esRodaje = p => /rodaje|z2/.test(norm(p.sesion));
  const esSeries = p => /series|interval|fartlek/.test(norm(p.sesion));
  const esTirada = p => /tirada/.test(norm(p.sesion));

  // Reglas sobre el plan. plan: [{ fecha, dia, sesion, detalle }] · hechos: fechas con la sesión ya hecha (no se tocan).
  // Devuelve [{ fecha, dia, regla, antes:{sesion,detalle}, despues:{sesion,detalle} }]. El volumen perdido no se recoloca.
  function ajustarPlan({ plan, deteccion, hechos = [], config }) {
    const c = conConfig(config);
    const fin = deteccion.fin, dFin = fin.slice(0, 10);
    const lim24 = deTs(ts(fin) + c.horas_sin_running * 3600e3).slice(0, 10);
    const lim48 = deTs(ts(fin) + c.horas_fuerza_sin_piernas * 3600e3).slice(0, 10);
    const hecho = new Set(hechos);
    const libre = p => !hecho.has(p.fecha) && !new RegExp(MARCA, 'i').test(p.detalle);
    const cambios = [];
    const cambiar = (p, regla, sesion, detalle) => cambios.push({ fecha: p.fecha, dia: p.dia, regla, antes: { sesion: p.sesion, detalle: p.detalle }, despues: { sesion, detalle } });

    // 1) Running en las 24 h siguientes → descanso (o caminar + movilidad).
    const cancelados = plan.filter(p => esRun(p) && p.fecha >= dFin && p.fecha <= lim24 && libre(p));
    for (const p of cancelados) cambiar(p, 'running en 24 h → descanso', 'descanso', `o 20–30 min caminando + 10 min de movilidad · ${MARCA} (era ${p.sesion})`);
    // 2) Fuerza en las 48 h siguientes (desde el día siguiente: la del mismo día ya la sustituyó la actividad) → sin piernas.
    for (const p of plan.filter(p => /fuerza/.test(norm(p.sesion)) && p.fecha > dFin && p.fecha <= lim48 && libre(p))) {
      cambiar(p, 'fuerza en 48 h → sin piernas', p.sesion.replace(/\s*\(sin piernas\)/, '') + ' (sin piernas)', `${sinPiernas(p.detalle)} · ${MARCA}`);
    }
    // 3) y 4) Semana del ajuste: series → el rodaje Z2 cancelado; tirada → condicionada al test de carga.
    const lun = lunes(cancelados[0]?.fecha || addDays(dFin, 1)), dom = addDays(lun, 6);
    const z2 = cancelados.find(esRodaje) || plan.find(p => esRodaje(p) && p.fecha >= lun && p.fecha <= dom);
    const z2det = z2 ? z2.detalle.split(/\s+·\s+/).filter(x => !/ajuste carga externa/i.test(x)).join(' · ') : c.z2_por_defecto;
    for (const p of plan.filter(p => p.fecha > dFin && p.fecha >= lun && p.fecha <= dom && libre(p))) {
      if (cambios.some(x => x.fecha === p.fecha)) continue;
      if (esSeries(p)) cambiar(p, 'series → rodaje Z2', z2 ? z2.sesion.replace(/\s*✔/, '') : 'rodaje Z2', `${z2det} · ${MARCA} (era ${p.sesion}: ${p.detalle.split(/\s+\+\s+/)[1] || p.detalle})`);
      else if (esTirada(p)) cambiar(p, 'tirada → condicionada al test de carga', p.sesion, `${p.detalle} · ${TEST} · ${MARCA}`);
    }
    return cambios.sort((a, b) => a.fecha.localeCompare(b.fecha));
  }

  // Reescribe en el texto de plan.md solo las filas cambiadas.
  function aplicarCambios(texto, cambios) {
    return texto.split('\n').map(l => {
      const k = cambios.find(x => l.startsWith(`| ${x.fecha} |`));
      return k ? `| ${k.fecha} | ${k.dia} | ${k.despues.sesion} | ${k.despues.detalle} |` : l;
    }).join('\n');
  }

  // Test de carga antes de la tirada: tres preguntas 0–10 (piernas cargadas, bajar escalones, sentadilla a una pierna).
  // Manda la peor nota → qué hacer con la tirada.
  function testCarga(nota, km, config) {
    const t = conConfig(config).test_carga;
    if (nota <= t.completa_hasta) return { accion: 'completa', km, texto: `distancia completa: ${coma(km)} km` };
    if (nota <= t.reducir_hasta) { const k = Math.round(km * (1 - t.reduccion) * 10) / 10; return { accion: 'reducir', km: k, texto: `reducir un ${Math.round(t.reduccion * 100)} %: ${coma(k)} km` }; }
    return { accion: 'no correr', km: 0, texto: 'no correr hoy · si hay dolor que no se va, consulta a un profesional' };
  }

  // Detalle de una sesión para mostrar: sin las marcas internas del ajuste ni cómo era antes.
  const limpiarDetalle = d => String(d || '').split(/\s+·\s+/).filter(p => !/ajuste carga externa/i.test(p)).join(' · ');

  // Detalle sin abreviaturas ni jerga: «1.5 km descal.» → «1,5 km enfriamiento», «rec. 2 min» → «descanso 2 min», «Z2» → «Zona 2».
  const miles = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
  const textoClaro = d => String(d || '')
    .replace(/(^|[^\p{L}])(?:descal|enfr)(?![\p{L}])\.?/giu, '$1enfriamiento').replace(/(^|[^\p{L}])(?:cal|calent)(?![\p{L}])\.?/giu, '$1calentamiento')
    .replace(/(^|[^\p{L}])(?:recuperaci[oó]n|recup\.?|rec\.?):?\s+(?=\d)/giu, '$1descanso ')
    .replace(/\bZ([1-5])(?:\s*[–-]\s*Z?([1-5]))?\b/g, (_, a, b) => `Zona ${a}${b ? '–' + b : ''}`).replace(/\baprox\./gi, 'aprox')
    .replace(/(\d)\s*-\s*(?=\d)/g, '$1–').replace(/(\d)[.,]0(?=\s*km\b)/g, '$1').replace(/(\d)\.(\d{1,2})(?=\s*km\b)/g, '$1,$2')
    .replace(/\b(\d{1,3})\.?(\d{3})\s*m\b/g, (_, a, b) => `${a}.${b} m`)
    .replace(/(descanso )(\d{1,2}):(\d{2})(?!\d|–)/gi, (_, t, m, s) => `${t}${+m} min${+s ? ` ${+s} s` : ''}`);
  // Separa por « + » y « · » sin romper los paréntesis.
  function trozosDetalle(d) {
    const out = []; let n = 0, ini = 0;
    for (let i = 0; i < d.length; i++) {
      if (d[i] === '(') n++; else if (d[i] === ')') n = Math.max(0, n - 1);
      else if (!n && (d[i] === '+' || d[i] === '·') && d[i - 1] === ' ' && d[i + 1] === ' ') { out.push(d.slice(ini, i)); ini = i + 1; }
    }
    return [...out, d.slice(ini)].map(x => x.trim()).filter(Boolean);
  }
  // Una sesión del plan en bloques fáciles de leer: { bloques: [{ tipo, nombre, dato, nota }], notas: [] }.
  // «dato» es siempre la cifra que manda (distancia, series, ritmo o límite de pulso); lo que no tiene cifra va a notas.
  const FC_RE = /\bfc\b|\bppm\b|\bpulso|pulsaciones/i;
  const RITMO_RE = /(\d{1,2}:\d{2}(?:–\d{1,2}:\d{2})?)\s*(?:min)?\s*\/\s*km/i;
  const frase = s => {
    const t = s.replace(/\(\s*\)/g, ' ').replace(/\s*\(([^()]*)\)?/g, ' · $1').replace(/\)/g, ' ').replace(/\ba ritmo (?=zona)/gi, 'en ')
      .replace(/\s{2,}/g, ' ').replace(/(?:\s+(?:a|en|de|a ritmo|ritmo))+(?=\s*(?:·|$))/gi, '').replace(/^(?:de|a|en(?! zona))\s+/i, '').replace(/(?:\s*·)+\s*/g, ' · ').replace(/^[\s·:,-]+|[\s·:,-]+$/g, '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  function bloqueFC(p) {
    const nums = [...p.matchAll(/\b(\d{3})(?:–(\d{3}))?\b/g)];
    if (!nums.length) return null;
    const dato = m => m[2] ? `${m[1]}–${m[2]} ppm` : `≤ ${m[1]} ppm`;
    const extra = nums[1] ? `Nunca por encima de ${nums[1][2] || nums[1][1]} ppm` : nums[0][2] ? `Si pasas de ${nums[0][2]}, afloja` : 'Si lo superas, baja el ritmo';
    return { tipo: 'fc', nombre: 'Límite de pulso', dato: dato(nums[0]), nota: extra };
  }
  const minTxt = t => { const [m, s] = t.split(':'); return +s ? t + ' min' : `${+m} min`; };
  function bloqueRun(p) {
    const n = norm(p), fuera = p.replace(/\([^)]*\)?/g, x => ' '.repeat(x.length));   // la cifra que manda no está entre paréntesis
    const quita = m => p.slice(0, m.index) + ' ' + p.slice(m.index + m[0].length);
    const se = fuera.match(/(\d+)\s*[x×]\s*(\d[\d.,]*(?::\d{2})?)\s*(km|min|m|s)?(?![\p{L}\d])/iu) || fuera.match(/(\d+)\s+progresivos\s+de\s+(\d+)\s*(m|s)/i);
    if (se) {
      let resto = quita(se);
      const prog = /progresiv/.test(n), ri = resto.match(RITMO_RE) || resto.match(/\ba\s+(?:ritmo\s+)?(\d{1,2}:\d{2}(?:–\d{1,2}:\d{2})?)/i);
      if (ri) resto = resto.slice(0, ri.index) + ' ' + resto.slice(ri.index + ri[0].length);
      const u = se[3] ? ' ' + se[3].toLowerCase() : '';
      return { tipo: 'serie', nombre: prog ? 'Progresivos' : 'Series', dato: `${se[1]} × ${/^\d{4,}$/.test(se[2]) ? miles(se[2]) : se[2]}${u}`,
        nota: [ri && `A ${ri[1]} min/km`, frase(resto)].filter(Boolean).join(' · ') };
    }
    const ri = p.match(RITMO_RE), sin = ri ? p.slice(0, ri.index) + ' ' + p.slice(ri.index + ri[0].length) : p;
    const fuera2 = sin.replace(/\([^)]*\)?/g, x => ' '.repeat(x.length));
    const c = fuera2.match(/(?<![:\d–])(\d+(?:,\d+)?)\s*km(?![\p{L}\d])/iu) || fuera2.match(/(?<![\d:~–])(\d{1,3}:\d{2})(?![\d:–])/) || fuera2.match(/(?<!\d)(\d+(?:–\d+)?)\s*min\b/i);
    const obj = n.match(/^objetivo\D*(~?\d[\d:]*)/);
    if (obj) return { tipo: 'obj', nombre: 'Objetivo', dato: obj[1], nota: '' };
    if (!c) return ri ? { tipo: 'ritmo', nombre: 'Ritmo', dato: ri[1] + ' /km', nota: frase(sin.replace(/\britmo\b/i, '').replace(/\baprox\b/i, 'aproximado')) } : null;
    const dato = /km/i.test(c[0]) ? c[1] + ' km' : /:/.test(c[1]) ? minTxt(c[1]) : c[1] + ' min';
    const resto = sin.slice(0, c.index) + ' ' + sin.slice(c.index + c[0].length);
    if (/calentamiento/.test(n)) return { tipo: 'cal', nombre: 'Calentamiento', dato, ritmo: ri?.[1], nota: frase(resto.replace(/calentamiento/i, ' ')) };
    if (/enfriamiento/.test(n)) return { tipo: 'enf', nombre: 'Enfriamiento', dato, ritmo: ri?.[1], nota: frase(resto.replace(/enfriamiento/i, ' ')) };
    if (/\btotal(es)?\b/.test(n)) return { tipo: 'total', nombre: 'Distancia total', dato, ritmo: ri?.[1], nota: frase(resto.replace(/\btotal(es)?\b/i, ' ')) };
    const fin = /\bfinal(es)?\b/.test(n);
    return { tipo: 'carrera', nombre: fin ? 'Tramo final' : 'Carrera', dato, ritmo: ri?.[1], nota: frase(fin ? resto.replace(/\bfinal(es)?\b/i, ' ') : resto) };
  }
  function bloqueFuerza(p, tiempo) {
    const n = norm(p), fin = /^(finisher|final)\b/.test(n), tipo = fin ? 'fin' : 'ejer', limpio = p.replace(/^(finisher|final)\b:?\s*/i, '');
    const ro = p.match(/(\d+)\s*rondas?(?:\s*[x×]\s*(\d+\s*s))?/i);
    if (ro) return { tipo: 'ronda', nombre: ro[2] ? 'Circuito' : 'Rondas', dato: ro[2] ? `${ro[1]} × ${ro[2]}` : ro[1], nota: frase(p.replace(ro[0], '')) };
    const m = limpio.match(/(\d+)\s*[x×]\s*(\d+(?:–\d+)?)\s*(s|min|m)?(?![\p{L}\d])\s*(\/\s*pierna|\/\s*lado|\(total\))?/iu);
    if (m) return { tipo, nombre: frase(limpio.replace(m[0], ' ')), dato: `${m[1]} × ${m[2]}${m[3] ? ' ' + m[3] : ''}`,
      nota: [fin && 'Para terminar', m[4] && (/total/.test(m[4]) ? 'En total' : 'Por ' + m[4].replace(/[/\s]/g, ''))].filter(Boolean).join(' · ') };
    const s = /parada/.test(n) ? null : limpio.match(/(\d+)\s*(s|min)\b/i);
    if (s) return { tipo, nombre: frase(limpio.replace(s[0], ' ')), dato: `${s[1]} ${s[2]}`, nota: fin ? 'Para terminar' : '' };
    if (/^(sin|enfasis|carga|solo|evitar|ojo|con|descarga|trabajo|descanso|test|objetivo)\b/.test(n)) return null;
    return { tipo, nombre: frase(limpio), dato: tiempo || '', nota: fin ? 'Para terminar' : '' };
  }
  function bloquesSesion(x) {
    const fuerza = /fuerza/.test(norm(x.sesion)), notas = [], bloques = [];
    let d = textoClaro(limpiarDetalle(x.detalle)).replace(/\bpor bloques:\s*/i, '').replace(/(km totales):\s*/i, '$1 · ');
    const fcs = [];
    if (!fuerza) d = d.replace(/\(([^()]*)\)/g, (t, dentro) => (FC_RE.test(dentro) && /\d{3}/.test(dentro) && !/\d\s*km/i.test(dentro) && (fcs.push(dentro), true)) ? '' : t);
    const partes = trozosDetalle(d), tiempo = fuerza && (d.match(/rondas?\s*[x×]\s*(\d+\s*s)\b/i) || [])[1];
    for (const p of partes) {
      if (!fuerza && FC_RE.test(p) && !/\d\s*km|\d\s*[x×]\s*\d/i.test(p.replace(/\([^)]*\)?/g, ''))) {
        const b = bloqueFC(p + ' ' + fcs.splice(0).join(' '));
        if (b) { bloques.push(b); const extra = p.match(/\(([^)]*)\)/); if (extra) notas.push(frase(extra[1])); continue; }
      }
      const b = /^test de/i.test(p) ? null : fuerza ? bloqueFuerza(p, tiempo) : bloqueRun(p);
      if (b) bloques.push(b); else notas.push(frase(p));
    }
    for (const f of fcs) if (!bloques.some(b => b.tipo === 'fc')) { const b = bloqueFC(f); if (b) bloques.push(b); }
    // Una sola carrera continua: el ritmo merece su propia fila. Si hay varios tramos, cada uno lleva el suyo en la nota.
    const tramos = bloques.filter(b => ['carrera', 'serie', 'total'].includes(b.tipo) && b.tipo !== 'total');
    for (const b of [...bloques]) {
      if (!b.ritmo) continue;
      if (['carrera', 'total'].includes(b.tipo) && tramos.length <= 1 && !bloques.some(k => k.tipo === 'ritmo' || k.tipo === 'cal'))
        bloques.splice(bloques.indexOf(b) + 1, 0, { tipo: 'ritmo', nombre: 'Ritmo', dato: b.ritmo + ' /km', nota: '' });
      else b.nota = [`A ${b.ritmo} min/km`, b.nota].filter(Boolean).join(' · ');
      delete b.ritmo;
    }
    const tot = bloques.find(b => b.tipo === 'total');
    if (tot && !tramos.length) tot.nombre = 'Distancia';
    // El límite de pulso siempre cierra la lista: es lo que se programa en el reloj.
    const fc = bloques.filter(b => b.tipo === 'fc').slice(0, 1);
    return { bloques: [...bloques.filter(b => b.tipo !== 'fc'), ...fc], notas: notas.filter(Boolean) };
  }

  // Otra actividad clasificada como deporte: sustituye a la fuerza de ese día, si no la del anterior y si no la del siguiente.
  // ocupadas: fechas cuya fuerza ya está hecha o sustituida. Devuelve la fila del plan o null (= actividad extra).
  function fuerzaASustituir(plan, fecha, ocupadas = []) {
    for (const f of [fecha, addDays(fecha, -1), addDays(fecha, 1)]) {
      const p = plan.find(x => x.fecha === f && /fuerza/.test(norm(x.sesion)));
      if (p && !ocupadas.includes(f)) return p;
    }
    return null;
  }

  // Otra actividad clasificada como running: busca en la semana la sesión de ese tipo sin hacer (la más cercana)
  // y la mueve a la fecha real (adelantada o pospuesta). Devuelve los cambios de filas del plan.
  function moverRunning(plan, fecha, tipo, hechos = []) {
    const RE = { tirada: /tirada/, series: /series|interval|fartlek|tempo|cuestas/, rodaje: /rodaje|z2/ }[tipo] || /rodaje|z2/;
    const lun = lunes(fecha), dom = addDays(lun, 6), hoyP = plan.find(x => x.fecha === fecha);
    if (hoyP && RE.test(norm(hoyP.sesion))) return [];   // ya tocaba ese día: nada que mover
    const dist = f => Math.abs(ts(f + 'T00:00') - ts(fecha + 'T00:00'));
    const orig = plan.filter(x => x.fecha >= lun && x.fecha <= dom && x.fecha !== fecha && !hechos.includes(x.fecha) && RE.test(norm(x.sesion)))
      .sort((a, b) => dist(a.fecha) - dist(b.fecha))[0];
    if (!orig) return [];
    const cuando = orig.fecha > fecha ? 'adelantada' : 'pospuesta';
    const DL = { lun: 'lunes', mar: 'martes', 'mié': 'miércoles', jue: 'jueves', vie: 'viernes', 'sáb': 'sábado', dom: 'domingo' };
    const cambios = [{ fecha: orig.fecha, dia: orig.dia, sesion: 'descanso', detalle: `${orig.sesion} ${cuando} al ${DL[hoyP?.dia] || fecha}` }];
    // Si ese día no había nada, la sesión ocupa su sitio; si había fuerza, se deja (se puede hacer igual).
    if (!hoyP || /^descanso/.test(norm(hoyP.sesion))) {
      const d = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][new Date(fecha + 'T00:00:00Z').getUTCDay()];
      cambios.push({ fecha, dia: d, sesion: `${orig.sesion.replace(/\s*✔/, '')} ✔`, detalle: `${orig.detalle} · ${cuando} del ${DL[orig.dia] || orig.fecha}`, nueva: !hoyP });
    }
    return cambios;
  }
  // Aplica cambios de filas sueltas { fecha, dia, sesion, detalle, nueva } al texto de plan.md (las nuevas se insertan en orden).
  function cambiarFilas(texto, filas) {
    let ls = texto.split('\n');
    for (const k of filas) {
      const linea = `| ${k.fecha} | ${k.dia} | ${k.sesion} | ${k.detalle} |`;
      const i = ls.findIndex(l => l.startsWith(`| ${k.fecha} |`));
      if (i >= 0) { ls[i] = linea; continue; }
      const sig = ls.findIndex(l => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l) && l.slice(2, 12) > k.fecha);
      const ult = ls.map(l => /^\|\s*\d{4}-\d{2}-\d{2}/.test(l)).lastIndexOf(true);
      ls.splice(sig >= 0 ? sig : ult + 1, 0, linea);
    }
    return ls.join('\n');
  }

  // Una línea por día cambiado, en lenguaje claro.
  function resumenCambio(k) {
    const corto = d => d.split(/\s+·\s+/)[0].split(/\s+\+\s+/).slice(0, 2).join(' + ');
    if (/descanso/.test(k.regla)) return `descanso o 20–30' caminando + 10' de movilidad (era ${k.antes.sesion} ${corto(k.antes.detalle)})`;
    if (/sin piernas/.test(k.regla)) return `${k.antes.sesion} sin piernas (puentes de glúteo suaves)`;
    if (/series/.test(k.regla)) return `${corto(k.despues.detalle)} en Z2 en lugar de ${k.antes.sesion} (${(k.antes.detalle.split(/\s+\+\s+/)[1] || '').split(' a ')[0]})`;
    if (/tirada/.test(k.regla)) return `${corto(k.antes.detalle)} condicionada al test de carga`;
    return k.despues.sesion;
  }

  // Mensaje corto para el usuario.
  function mensajeAjuste(aj) {
    const DL = { lun: 'Lunes', mar: 'Martes', 'mié': 'Miércoles', jue: 'Jueves', vie: 'Viernes', 'sáb': 'Sábado', dom: 'Domingo' };
    const acts = aj.actividades.map(a => `${a.nombre || a.tipo} ${a.inicio.slice(8, 10)}/${a.inicio.slice(5, 7)} ${a.inicio.slice(11)} · ${Math.round(a.min)}' · FC ${a.fc_media || '?'}/${a.fc_max || '?'} · esfuerzo ${a.re ?? '?'}`);
    return [
      `⚠ ${nombreNivel(aj.nivel)} por actividad externa`,
      ...acts.map(x => '- ' + x),
      aj.ratio != null ? `Ratio: ${aj.re_total} / ${aj.tirada.re} (tirada del ${aj.tirada.fecha.slice(8)}/${aj.tirada.fecha.slice(5, 7)}) ≈ ${coma(aj.ratio.toFixed(1))}` : 'Ratio: n/d (sin esfuerzo relativo de la tirada)',
      aj.estado === 'propuesto' ? 'Propuesta (pendiente de tu confirmación en la app):' : 'Semana reajustada:',
      ...aj.cambios.map(k => `- ${DL[k.dia] || k.dia} ${k.fecha.slice(8)}/${k.fecha.slice(5, 7)}: ${resumenCambio(k)}`),
      'Antes de la tirada: test de carga (0–10: piernas cargadas · bajar escalones · sentadilla a una pierna; manda el peor) → 0–2 completa · 3–4 −25 % · ≥5 no correr.',
      'El volumen perdido no se recupera.',
      ...(aj.estado === 'propuesto' ? ['¿Te parece bien este ajuste o prefieres mantener el plan original / modificar algún día?'] : []),
    ].join('\n');
  }

  // ---------- Revisión semanal (al cerrar la semana o al completar sus 3 entrenos de running) ----------
  // Km previstos de una fila del plan: "10 km", series "5×400 m" + minutos sueltos, o minutos a ~7:18/km.
  function kmPlan(x) {
    // Sin lo que había antes de un ajuste: «(era series: 2×2000 m …)» no cuenta.
    const d = norm(`${x.sesion} ${x.detalle}`).replace(/\(era [^)]*\)/g, '');
    const n = t => +t.replace(',', '.'), tot = d.match(/(\d+(?:[.,]\d+)?)\s*km\s+totales/);
    if (tot) return n(tot[1]);
    let reps = 0;
    for (const m of d.matchAll(/(\d+)\s*[x×]\s*(\d+(?:\.\d{3})?)\s*m\b/g)) reps += (+m[1] * +m[2].replace('.', '')) / 1000;
    const kms = [...d.matchAll(/(\d+(?:[.,]\d+)?)\s*km/g)].map(m => n(m[1]));
    // «2 km cal. + 3×1.000 m + 1.5 km descal.»: se suma todo, no solo el calentamiento.
    if (kms.length && reps && /\d\s*km\s+(?:de\s+)?(?:cal|descal|enfr)/.test(d)) return Math.round((reps + kms.reduce((a, b) => a + b, 0)) * 10) / 10;
    if (kms.length) return kms[0];
    const mins = [...d.matchAll(/(\d+):00/g)].map(m => +m[1]);
    if (reps) return Math.round((reps + mins.reduce((a, b) => a + b, 0) / 7) * 10) / 10;
    return mins.length ? Math.round(mins[0] / 7.3 * 10) / 10 : 0;
  }
  const esRunPlan = x => !/^(descanso|fuerza)/.test(norm(x.sesion));
  // Motivos en las NOTAS: externos (no es fatiga) frente a señales de sobrecarga.
  const NOTA_EXTERNA = /tiempo|agenda|trabajo|prisa|lluvia|llov|clima|calor|frio|viento|viaje|horario|almuerzo|reunion|familia|niños|ninos/;
  const NOTA_MALA = /dolor|molest|fatiga|cansad|sobrecarg|pinchazo|lesion|agotad|tirantez|pulso alto|pulsaciones altas/;
  const NOTA_BUENA = /perfect|bien|buen|genial|fresc|comod|suelt/;

  // Lo previsto frente a lo hecho en la semana que empieza en «lunes» y el caso de la regla de reprogramación:
  //   A = molestias o fatiga en las notas → descarga o ajuste conservador.
  //   B = volumen muy por debajo (<70 %) sin señales de sobrecarga (motivo externo o sin motivo) → NO descargar: reactivar.
  //   normal = semana cumplida.
  function balanceSemana({ plan, entrenos, lunes }) {
    const dom = addDays(lunes, 6);
    const prev = plan.filter(x => x.fecha >= lunes && x.fecha <= dom && esRunPlan(x));
    const hechos = entrenos.filter(e => e.fecha >= lunes && e.fecha <= dom);
    const kmPrev = Math.round(prev.reduce((s, x) => s + kmPlan(x), 0) * 10) / 10;
    const kmHecho = Math.round(hechos.reduce((s, e) => s + (+e.distancia_km || 0), 0) * 10) / 10;
    const notas = hechos.map(e => `${e.fecha}: ${e.notas || ''}`).filter(n => n.length > 12);
    const txt = norm(hechos.map(e => e.notas).join(' · '));
    const mala = NOTA_MALA.test(txt), externa = NOTA_EXTERNA.test(txt), buena = NOTA_BUENA.test(txt);
    const cumplimiento = kmPrev ? kmHecho / kmPrev : 1;
    const caso = mala ? 'A' : cumplimiento < 0.7 ? 'B' : 'normal';
    const motivo = caso === 'A' ? 'las notas hablan de molestias o fatiga'
      : caso === 'B' ? (externa ? `volumen perdido por un motivo externo${buena ? ' con buenas sensaciones' : ''}: no es fatiga` : 'semana con muy poco volumen y sin señales de sobrecarga')
      : 'semana cumplida';
    return { lunes, domingo: dom, kmPrev, kmHecho, sesPrev: prev.length, sesHechas: hechos.length, cumplimiento, caso, motivo, externa, buena, mala, notas };
  }
  // ¿Toca la revisión de la semana «lunes»? Al registrar su 3.er entreno o cuando la semana ya terminó.
  const revisionToca = ({ entrenos, lunes, hoy }) =>
    hoy > addDays(lunes, 6) || entrenos.filter(e => e.fecha >= lunes && e.fecha <= addDays(lunes, 6)).length >= 3;


  // ---------- Tarjeta principal: la última actividad hecha manda en pantalla hasta 12 h antes de la siguiente ----------
  // siguientes = fechas del plan de ese tipo (running o fuerza); hora = hora habitual de entreno; ahora = "AAAA-MM-DD HH:MM".
  function logroVigente({ fecha, siguientes, hora = '12:00', ahora }) {
    const sig = siguientes.filter(f => f > fecha).sort()[0];
    return !sig || ts(ahora.replace(' ', 'T')) < ts(`${sig}T${hora}`) - 12 * 36e5;
  }

  // ---------- Cierre del bloque mensual: encuesta → plan del mes siguiente ----------
  const mesMas = (m, n) => { const d = new Date(m + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const finMes = m => addDays(mesMas(m, 1) + '-01', -1);
  const dowDe = f => new Date(f + 'T00:00:00Z').getUTCDay();
  const DIA3 = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const esCompeticion = x => /competici/.test(norm(x.sesion));
  // ¿Hay un mes terminado sin cerrar? Termina con su última sesión de running prevista (o al acabar el mes) y se puede cerrar
  // hasta el día 15 del siguiente. Devuelve { mes, sig, desde, hasta } o null.
  function mesPorCerrar({ plan, entrenos, hoy, objetivo, cerrados = [] }) {
    const actual = hoy.slice(0, 7), hechoHoy = entrenos.some(e => e.fecha === hoy);
    for (const mes of [actual, mesMas(actual, -1)]) {
      if (cerrados.includes(mes)) return null;
      const delMes = entrenos.filter(e => e.fecha.startsWith(mes));
      if (delMes.length < 3) continue;
      if (mes === actual) {
        const ult = plan.filter(x => x.fecha.startsWith(mes) && esRunPlan(x)).map(x => x.fecha).sort().at(-1);
        if (!ult || addDays(hoy, 7) <= finMes(mes) || !(ult < hoy || (ult === hoy && hechoHoy))) continue;
      } else if (+hoy.slice(8) > 15) continue;
      const sig = mesMas(mes, 1), libre = hechoHoy ? addDays(hoy, 1) : hoy;
      const desde = libre > sig + '-01' ? libre : sig + '-01';
      const hasta = objetivo && objetivo >= desde && objetivo < finMes(sig) ? objetivo : finMes(sig);
      return objetivo && desde > objetivo ? null : { mes, sig, desde, hasta };
    }
    return null;
  }
  // Tope de km por semana del mes nuevo según las respuestas. Parte de la mejor de las 4 últimas semanas completas.
  // resp = { carga: ganas|justa|cansado|limite, molestia: no|leve|limita }. La semana de carrera no cuenta los km de la carrera.
  function semanasMes({ entrenos, desde, hasta, resp, carreras = [] }) {
    const kmDeSemana = l => entrenos.filter(e => e.fecha >= l && e.fecha <= addDays(l, 6)).reduce((s, e) => s + num(e.distancia_km), 0);
    const l0 = lunes(desde), r = x => Math.round(x * 10) / 10;
    let nivel = Math.max(10, ...[1, 2, 3, 4].map(k => kmDeSemana(addDays(l0, -7 * k))));
    const sube = resp.molestia === 'limita' ? 1 : Math.min({ ganas: 1.1, justa: 1.07, cansado: 1.05, limite: 1 }[resp.carga] ?? 1.05, resp.molestia === 'leve' ? 1.05 : 2);
    const inicio = Math.min({ cansado: 0.8, limite: 0.7 }[resp.carga] ?? 1, { leve: 0.9, limita: 0.6 }[resp.molestia] ?? 1);
    const out = [];
    let seguidas = 0;
    for (let l = l0, i = 0; l <= hasta; l = addDays(l, 7), i++) {
      const dom = addDays(l, 6), carrera = carreras.find(f => f >= l && f <= dom), tras = carreras.some(f => f >= addDays(l, -7) && f < l);
      let tope, tipo;
      if (carrera) { tope = nivel * 0.6; tipo = 'carrera'; seguidas = 0; }
      else if (tras) { tope = nivel * 0.75; tipo = 'recuperación'; seguidas = 0; }
      else if (i === 0 && inicio < 1) { tope = nivel * inicio; tipo = 'descarga'; }
      else if (seguidas === 3) { tope = nivel * 0.75; tipo = 'descarga'; seguidas = 0; }
      else { nivel *= sube; tope = nivel; tipo = 'carga'; seguidas++; }
      const hechos = r(kmDeSemana(l));
      out.push({ lunes: l, domingo: dom, tipo, tope: r(tope), hechos, quedan: r(Math.max(tope - hechos, tope * 0.5)), carrera });
    }
    return out;
  }
  const CALIDAD_MES = /series|interval|umbral|tempo|fartlek|cuestas|calidad|progresiv|ritmo objetivo|\d\s*[x×]\s*\d/;
  // Errores de un plan generado (lista vacía = válido): fechas, días de running, km totales y tope de cada semana.
  function erroresMes(filas, { desde, hasta, semanas, resp }) {
    const e = [];
    if (!filas.length) return ['no hay sesiones'];
    if (new Set(filas.map(x => x.fecha)).size !== filas.length) e.push('hay fechas repetidas');
    for (const x of filas) {
      if (x.fecha < desde || x.fecha > hasta) e.push(`${x.fecha} está fuera de ${desde}–${hasta}`);
      else if (![0, 2, 4].includes(dowDe(x.fecha))) e.push(`${x.fecha} no es martes, jueves ni domingo`);
      if (esRunPlan(x) && !/^\d+([.,]\d+)? km totales/.test(x.detalle)) e.push(`${x.fecha}: el detalle debe empezar por "X.X km totales"`);
      if (resp.molestia === 'limita' && esRunPlan(x) && CALIDAD_MES.test(norm(`${x.sesion} ${x.detalle}`))) e.push(`${x.fecha}: sin calidad mientras haya molestia que limita`);
    }
    for (const s of semanas) {
      const km = Math.round(filas.filter(x => esRunPlan(x) && x.fecha >= s.lunes && x.fecha <= s.domingo).reduce((a, x) => a + kmPlan(x), 0) * 10) / 10;
      if (km > s.quedan * 1.05) e.push(`semana del ${s.lunes}: ${km} km y el máximo es ${s.quedan}`);
      // Semana entera de carga sin apenas sesiones = respuesta incompleta.
      if (s.lunes >= desde && s.domingo <= hasta && !s.carrera && filas.filter(x => esRunPlan(x) && x.fecha >= s.lunes && x.fecha <= s.domingo).length < (resp.molestia === 'limita' ? 1 : 2)) e.push(`semana del ${s.lunes}: faltan sesiones`);
    }
    return e;
  }
  // Ejercicios de una rutina de rutinas.md en el formato de «detalle» del plan.
  function detalleRutina(txt, nombre) {
    const sec = (txt || '').split(/^## /m).find(s => norm(s.split('\n')[0]) === norm(nombre));
    return (sec || '').split('\n').filter(l => /^- /.test(l) && !/^- D[ií]as:/.test(l))
      .map(l => l.slice(2).replace(/^Formato: (\d+ rondas × \d+ s).*/, '$1').replace(/^Final para rodillas: /, '').replace(/^Finisher: /, 'Finisher ').replace(/,/g, '').trim()).join(' · ');
  }
  // Fuerza de los L, X y V que aún no la tengan en el plan (lo ya planificado se respeta).
  function fuerzaMes({ plan, desde, hasta, semanas, rutinas, resp, carreras = [] }) {
    const ocupado = new Set(plan.filter(x => /fuerza/.test(norm(x.sesion)) || esCompeticion(x)).map(x => x.fecha)), out = [];
    const ultima = re => (norm(plan.filter(x => x.fecha < desde || ocupado.has(x.fecha)).map(x => x.sesion).filter(s => re.test(norm(s))).at(-1)).match(/\b([ab])\b/) || [])[1];
    const sig = { core: ultima(/core [ab]\b/) === 'a' ? 'B' : 'A', full: ultima(/full body [ab]\b/) === 'a' ? 'B' : 'A' };
    const alterna = k => { const v = sig[k]; sig[k] = v === 'A' ? 'B' : 'A'; return v; };
    for (let f = desde; f <= hasta; f = addDays(f, 1)) {
      const d = dowDe(f);
      if (![1, 3, 5].includes(d) || ocupado.has(f)) continue;
      const s = semanas.find(x => f >= x.lunes && f <= x.domingo) || {}, fila = (sesion, detalle) => out.push({ fecha: f, dia: DIA3[d], sesion, detalle });
      if (carreras.includes(addDays(f, 1)) || carreras.includes(addDays(f, 2))) { fila('descanso', 'víspera de carrera'); continue; }
      if (carreras.includes(addDays(f, -1))) { fila('descanso', 'recuperación tras la carrera · 10 min de movilidad'); continue; }
      const rut = d === 1 || (d === 3 && s.carrera) ? `core ${alterna('core')}` : d === 3 || resp.molestia === 'limita' ? 'superior + glúteo' : `full body ${alterna('full')}`;
      const det = detalleRutina(rutinas, rut);
      const baja = s.tipo && s.tipo !== 'carga';
      fila(`fuerza ${rut}`, !baja ? det : /^\d+ rondas/.test(det) ? `descarga · ${det.replace(/^\d+ rondas/, '1 ronda')}` : `descarga: 1 serie menos por ejercicio · ${det}`);
    }
    return out;
  }
  // Implanta el mes en plan.md: sustituye el running del rango, respeta competiciones y la fuerza ya planificada, y actualiza la cabecera.
  function implantarMes(texto, { desde, hasta, filas, motivo, fase, hoy }) {
    const RE = /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|/, ls = texto.split('\n'), mapa = new Map();
    for (const l of ls) {
      const m = l.match(RE); if (!m) continue;
      const sesion = l.split('|')[3] || '', enRango = m[1] >= desde && m[1] <= hasta;
      if (!enRango || /competici|^fuerza/.test(norm(sesion))) mapa.set(m[1], l);
    }
    const fija = f => /competici/.test(norm((mapa.get(f) || '').split('|')[3]));
    for (const x of filas) if (!fija(x.fecha)) mapa.set(x.fecha, `| ${x.fecha} | ${x.dia} | ${x.sesion} | ${x.detalle} |`);
    const resto = ls.filter(l => !RE.test(l) && !/^Último ajuste/.test(l)).map(l => (/^Fase actual:/.test(l) && fase ? `Fase actual: ${fase}` : l));
    let i = resto.findIndex(l => /^\|\s*-{3}/.test(l));
    if (i < 0) { resto.push('', '| fecha | día | sesión | detalle |', '|---|---|---|---|'); i = resto.length - 1; }
    resto.splice(i + 1, 0, ...[...mapa.keys()].sort().map(k => mapa.get(k)));
    resto.splice(resto.findIndex(l => l.startsWith('# ')) + 1, 0, `Último ajuste (${hoy}): ${motivo}`);
    return resto.join('\n');
  }

  g.APEXReglas = {
    kmPlan, balanceSemana, revisionToca,
    logroVigente, mesPorCerrar, semanasMes, erroresMes, fuerzaMes, implantarMes, mesMas,
    norm, actividadDe, esRutina, rutinaDePlan, valorarSesion, rpePorFc, GRUPO,
    CONFIG, conConfig, MARCA, TEST, nombreNivel, detectarCargaExterna, ajustarPlan, aplicarCambios, sinPiernas, testCarga, mensajeAjuste, resumenCambio,
    limpiarDetalle, textoClaro, bloquesSesion, fuerzaASustituir, fuerzaDeStrava, moverRunning, cambiarFilas,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
