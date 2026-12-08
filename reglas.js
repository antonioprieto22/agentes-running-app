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
    const km = d.match(/(\d+(?:[.,]\d+)?)\s*km/);
    if (km) return +km[1].replace(',', '.');
    let reps = 0;
    for (const m of d.matchAll(/(\d+)\s*[x×]\s*(\d+)\s*m\b/g)) reps += (+m[1] * +m[2]) / 1000;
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

  g.APEXReglas = {
    kmPlan, balanceSemana, revisionToca,
    norm, actividadDe, esRutina, valorarSesion, rpePorFc, GRUPO,
    CONFIG, conConfig, MARCA, TEST, nombreNivel, detectarCargaExterna, ajustarPlan, aplicarCambios, sinPiernas, testCarga, mensajeAjuste, resumenCambio,
    limpiarDetalle, fuerzaASustituir, moverRunning, cambiarFilas,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
