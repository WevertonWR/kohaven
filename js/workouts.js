/* ============================================
   KORHAVEN — Treino & Performance (v6.98)
   Academia (Dias da Semana + Modelos de Exercícios + Modo Ativo)
   Corrida & Strava (Mapa GPS Integrado + Rastreador ao Vivo + Sync)
   12 Medalhas Exclusivas
   ============================================ */

const StravaBridge = {
  STATE_KEY: 'korhaven_strava_oauth_state',

  getWorkerBaseUrl() {
    if (typeof Store !== 'undefined' && Store.pwa && Store.pwa.getConfig) {
      const u = String(Store.pwa.getConfig().workerUrl || '').trim().replace(/\/+$/, '');
      if (u) return u;
    }
    return 'https://korhaven-pus.tutuwr8.workers.dev';
  },

  getRedirectUri() {
    return window.location.origin + window.location.pathname;
  },

  getConfig() {
    return (typeof Store !== 'undefined' && Store._get) ? (Store._get('strava_cfg') || {}) : {};
  },

  saveConfig(cfg) {
    const next = { ...this.getConfig(), ...cfg };
    if (typeof Store !== 'undefined' && Store._set) Store._set('strava_cfg', next);
  },

  getTokenData() {
    return (typeof Store !== 'undefined' && Store._get) ? Store._get('strava_token') : null;
  },

  saveTokenData(data) {
    if (!data) {
      if (typeof Store !== 'undefined' && Store._set) Store._set('strava_token', null);
      return;
    }
    const prev = this.getTokenData() || {};
    const expiresAtMs = data.expires_at
      ? (Number(data.expires_at) > 1e12 ? Number(data.expires_at) : Number(data.expires_at) * 1000)
      : Date.now() + ((Number(data.expires_in) || 21600) - 120) * 1000;
    const normalized = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || prev.refresh_token || '',
      expires_at: expiresAtMs,
      athlete: data.athlete || prev.athlete || null
    };
    if (typeof Store !== 'undefined' && Store._set) Store._set('strava_token', normalized);
    if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
      Cloud.pushNow().catch(() => {});
    }
  },

  isConnected() {
    const t = this.getTokenData();
    return !!(t && (t.access_token || t.refresh_token));
  },

  disconnect() {
    this.saveTokenData(null);
    Utils.toast('Strava desconectado.', 'info');
    if (typeof App !== 'undefined' && App.currentPage === 'workouts') App.renderCurrentPage();
  },

  decodePolyline(encoded) {
    if (!encoded || typeof encoded !== 'string') return [];
    let index = 0, lat = 0, lng = 0;
    const coords = [];
    while (index < encoded.length) {
      let b, shift = 0, result = 0;
      do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      shift = 0; result = 0;
      do { b = encoded.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      coords.push([lat / 1e5, lng / 1e5]);
    }
    return coords;
  },

  startAuth(clientIdInput = null, clientSecretInput = null) {
    const cfg = this.getConfig();
    const clientId = String(clientIdInput ?? cfg.clientId ?? '').trim();
    const clientSecret = String(clientSecretInput ?? cfg.clientSecret ?? '').trim();
    if (!clientId || !clientSecret) {
      Utils.toast('Preencha o Client ID e o Client Secret do Strava primeiro.', 'warning');
      return;
    }
    this.saveConfig({ clientId, clientSecret });
    const state = 'kh_st_' + Math.random().toString(36).slice(2, 12);
    localStorage.setItem(this.STATE_KEY, state);
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: this.getRedirectUri(),
      approval_prompt: 'auto',
      scope: 'read,activity:read_all',
      state
    });
    window.location.href = `https://www.strava.com/oauth/authorize?${params.toString()}`;
  },

  async handleCallbackIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const savedState = localStorage.getItem(this.STATE_KEY);
    if (!code || !state || !savedState || state !== savedState) return false;

    localStorage.removeItem(this.STATE_KEY);
    try {
      const cleanUrl = window.location.origin + window.location.pathname + '#workouts';
      window.history.replaceState({}, document.title, cleanUrl);
    } catch (e) {}

    const cfg = this.getConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      Utils.toast('Configuração do Strava incompleta neste dispositivo.', 'danger');
      return false;
    }

    try {
      const resp = await fetch(`${this.getWorkerBaseUrl()}/strava/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          code
        })
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.access_token) {
        this.saveTokenData(json);
        Utils.toast('Strava conectado! Sincronizando corridas e rotas...', 'success');
        if (typeof Workouts !== 'undefined') Workouts.currentSubTab = 'run';
        await this.syncActivities({ silent: true });
        if (typeof App !== 'undefined') App.navigate('workouts');
        return true;
      }
      Utils.toast(`Erro ao conectar Strava: ${json.message || json.error || 'verifique Client ID/Secret'}`, 'danger');
    } catch (e) {
      Utils.toast('Falha de rede ao conectar Strava.', 'danger');
    }
    return false;
  },

  async _getValidToken() {
    const t = this.getTokenData();
    if (!t) return null;
    if (t.access_token && Date.now() < (t.expires_at || 0) - 60000) {
      return t.access_token;
    }
    const cfg = this.getConfig();
    if (!t.refresh_token || !cfg.clientId || !cfg.clientSecret) return null;
    try {
      const resp = await fetch(`${this.getWorkerBaseUrl()}/strava/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          refresh_token: t.refresh_token
        })
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.access_token) {
        this.saveTokenData(json);
        return json.access_token;
      }
    } catch (e) {}
    return null;
  },

  async syncActivities(opts = {}) {
    const token = await this._getValidToken();
    if (!token) {
      if (!opts.silent) Utils.toast('Conecte sua conta Strava primeiro.', 'warning');
      return { ok: false, imported: 0 };
    }
    try {
      const resp = await fetch('https://www.strava.com/api/v3/athlete/activities?per_page=60', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const list = await resp.json();
      const runTypes = new Set(['Run', 'TrailRun', 'VirtualRun']);
      let imported = 0;
      (Array.isArray(list) ? list : []).forEach(act => {
        if (!runTypes.has(act.type) && !runTypes.has(act.sport_type)) return;
        const distKm = Math.round(((Number(act.distance) || 0) / 1000) * 100) / 100;
        if (distKm <= 0) return;
        const localIso = String(act.start_date_local || act.start_date || '');
        const date = localIso.slice(0, 10) || Utils.today();
        const time = localIso.length >= 16 ? localIso.slice(11, 16) : '';
        const poly = act.map && act.map.summary_polyline ? this.decodePolyline(act.map.summary_polyline) : [];
        Store.runs.save({
          stravaId: String(act.id),
          name: act.name || 'Corrida Strava',
          locationName: [act.location_city, act.location_state].filter(Boolean).join(', '),
          date,
          time,
          distanceKm: distKm,
          durationSec: parseInt(act.moving_time || act.elapsed_time, 10) || 0,
          elevationM: Math.round(Number(act.total_elevation_gain) || 0),
          avgHr: act.average_heartrate ? Math.round(act.average_heartrate) : 0,
          calories: act.calories ? Math.round(act.calories) : 0,
          routeCoords: poly.length > 1 ? poly : (Array.isArray(act.start_latlng) && act.start_latlng.length === 2 ? [act.start_latlng] : []),
          type: act.sport_type || act.type || 'Run',
          source: 'strava'
        });
        imported++;
      });
      this.saveConfig({ lastSyncAt: new Date().toISOString() });
      if (!opts.silent) {
        Utils.toast(`${imported} corrida(s) sincronizada(s) do Strava!`, 'success');
      }
      if (typeof WorkoutAwards !== 'undefined') WorkoutAwards.checkAndCelebrate('run');
      if (typeof App !== 'undefined' && App.currentPage === 'workouts') App.renderCurrentPage();
      return { ok: true, imported };
    } catch (err) {
      if (!opts.silent) Utils.toast('Erro ao buscar atividades do Strava.', 'danger');
      return { ok: false, imported: 0 };
    }
  }
};

/* ============================================
   MEDALHAS DE TREINO & CORRIDA (12 Condecorações)
   ============================================ */
const WorkoutAwards = {
  RUN_TIERS: [
    { key: 'run_50',   target: 50,   short: '50 KM',    unit: 'KM', name: 'Passo Inicial',    tier: 'Nível I',   accent: '#f97316', c1: '#fed7aa', c2: '#c2410c', c3: '#431407', shape: 'circle',   lore: 'Primeiros 50 km acumulados no asfalto — o fôlego começou a virar arma.' },
    { key: 'run_100',  target: 100,  short: '100 KM',   unit: 'KM', name: 'Fôlego de Aço',    tier: 'Nível II',  accent: '#2dd4bf', c1: '#ccfbf1', c2: '#0f766e', c3: '#134e4a', shape: 'hex',      lore: '100 km vencidos passo a passo, chuva ou sol.' },
    { key: 'run_250',  target: 250,  short: '250 KM',   unit: 'KM', name: 'Ritmo Implacável', tier: 'Nível III', accent: '#38bdf8', c1: '#e0f2fe', c2: '#0369a1', c3: '#0c4a6e', shape: 'shield',   lore: '250 km rodados — sua mente já não negocia com o cansaço.' },
    { key: 'run_500',  target: 500,  short: '500 KM',   unit: 'KM', name: 'Maratonista',      tier: 'Nível IV',  accent: '#34d399', c1: '#d1fae5', c2: '#047857', c3: '#064e3b', shape: 'oval',     lore: 'Meio milhar de quilômetros dominando o próprio pace.' },
    { key: 'run_1000', target: 1000, short: '1.000 KM', unit: 'KM', name: 'Rei do Asfalto',   tier: 'Nível V',   accent: '#fbbf24', c1: '#fef9c3', c2: '#b45309', c3: '#451a03', shape: 'sunburst', lore: '1.000 km nas pernas — resistência de elite absoluta.' },
    { key: 'run_2500', target: 2500, short: '2.500 KM', unit: 'KM', name: 'Lenda da Estrada', tier: 'Ápice VI',  accent: '#fde047', c1: '#ffffff', c2: '#9333ea', c3: '#1e1b4b', shape: 'winged',   lore: '2.500 km percorridos: disciplina gravada no asfalto.' }
  ],

  GYM_TIERS: [
    { key: 'gym_10',   target: 10,   short: '10 TREINOS',  unit: 'TREINOS', name: 'Forja Aberta',      tier: 'Nível I',   accent: '#fb923c', c1: '#ffedd5', c2: '#c2410c', c3: '#431407', shape: 'octagon',  lore: '10 treinos concluídos — a base do ferro foi construída.' },
    { key: 'gym_25',   target: 25,   short: '25 TREINOS',  unit: 'TREINOS', name: 'Fibra & Aço',       tier: 'Nível II',  accent: '#22d3ee', c1: '#cffafe', c2: '#0e7490', c3: '#164e63', shape: 'hex',      lore: '25 sessões de carga progressiva sem pular treino.' },
    { key: 'gym_50',   target: 50,   short: '50 TREINOS',  unit: 'TREINOS', name: 'Corpo Blindado',    tier: 'Nível III', accent: '#a855f7', c1: '#f3e8ff', c2: '#7e22ce', c3: '#3b0764', shape: 'shield',   lore: '50 treinos pesados — constância que transforma o físico.' },
    { key: 'gym_100',  target: 100,  short: '100 TREINOS', unit: 'TREINOS', name: 'Centurião',         tier: 'Nível IV',  accent: '#fb7185', c1: '#ffe4e6', c2: '#be123c', c3: '#4c0519', shape: 'crest',    lore: '100 treinos: mentalidade espartana dentro da academia.' },
    { key: 'gym_250',  target: 250,  short: '250 TREINOS', unit: 'TREINOS', name: 'Titã de Ferro',     tier: 'Nível V',   accent: '#34d399', c1: '#d1fae5', c2: '#047857', c3: '#064e3b', shape: 'sunburst', lore: '250 treinos concluídos — força construída rep por rep.' },
    { key: 'gym_500',  target: 500,  short: '500 TREINOS', unit: 'TREINOS', name: 'Imortal do Olimpo', tier: 'Ápice VI',  accent: '#fde047', c1: '#ffffff', c2: '#b45309', c3: '#18181b', shape: 'winged',   lore: '500 sessões de treino: legado físico de elite.' }
  ],

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  getMedalArt(tier, kind = 'run', locked = false) {
    const uid = `wm_${tier.key}_${Math.random().toString(36).slice(2, 6)}`;
    const opacityAttr = locked ? 'opacity="0.78"' : '';
    const iconPath = kind === 'run'
      ? `<path d="M52 72 L64 46 L74 58 L84 42 L68 72 Z" fill="url(#${uid}_g1)" stroke="#09090f" stroke-width="1.4"/><circle cx="72" cy="36" r="5" fill="#fff" opacity="0.9"/>`
      : `<path d="M44 52 h6 v16 h-6 z M80 52 h6 v16 h-6 z M38 55 h5 v10 h-5 z M87 55 h5 v10 h-5 z M50 58 h30 v4 h-30 z" fill="url(#${uid}_g1)" stroke="#09090f" stroke-width="1.2"/>`;

    let frameSvg = `<circle cx="65" cy="58" r="42" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="3.5"/>`;
    if (tier.shape === 'hex') {
      frameSvg = `<polygon points="65,14 103,36 103,80 65,102 27,80 27,36" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="3.5" stroke-linejoin="round"/>`;
    } else if (tier.shape === 'shield' || tier.shape === 'crest') {
      frameSvg = `<path d="M65 14 L102 26 V60 C102 84 65 104 65 104 C65 104 28 84 28 60 V26 Z" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="3.5" stroke-linejoin="round"/>`;
    } else if (tier.shape === 'octagon') {
      frameSvg = `<polygon points="48,16 82,16 106,40 106,76 82,100 48,100 24,76 24,40" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="3.5" stroke-linejoin="round"/>`;
    } else if (tier.shape === 'winged') {
      frameSvg = `
        <path d="M26 52 C10 42 8 24 18 22 C24 30 34 34 42 40 Z M104 52 C120 42 122 24 112 22 C106 30 96 34 88 40 Z" fill="url(#${uid}_g1)" opacity="0.92"/>
        <circle cx="65" cy="58" r="39" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="4"/>`;
    } else if (tier.shape === 'sunburst') {
      frameSvg = `
        <circle cx="65" cy="58" r="45" fill="none" stroke="${tier.accent}" stroke-width="2.5" stroke-dasharray="5 5" opacity="0.7"/>
        <circle cx="65" cy="58" r="39" fill="url(#${uid}_metal)" stroke="url(#${uid}_g1)" stroke-width="3.8"/>`;
    }

    return `
      <svg viewBox="0 0 130 130" class="kh-workout-medal-svg ${locked ? 'is-locked-soft' : ''}" ${opacityAttr}>
        <defs>
          <radialGradient id="${uid}_glow" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stop-color="${tier.accent}" stop-opacity="0.42"/>
            <stop offset="100%" stop-color="${tier.accent}" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="${uid}_g1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${tier.c1}"/>
            <stop offset="50%" stop-color="${tier.accent}"/>
            <stop offset="100%" stop-color="${tier.c2}"/>
          </linearGradient>
          <linearGradient id="${uid}_metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${tier.c2}"/>
            <stop offset="48%" stop-color="${tier.c3}"/>
            <stop offset="100%" stop-color="#0b0b12"/>
          </linearGradient>
        </defs>
        <circle cx="65" cy="58" r="56" fill="url(#${uid}_glow)"/>
        ${frameSvg}
        <circle cx="65" cy="58" r="28" fill="rgba(8,8,14,0.68)" stroke="${tier.c1}" stroke-opacity="0.45" stroke-width="1.2"/>
        ${iconPath}
        <path d="M28 95 L102 95 L96 113 L65 107 L34 113 Z" fill="url(#${uid}_g1)" stroke="#09090f" stroke-width="1.5"/>
        <text x="65" y="106" text-anchor="middle" fill="#09090f" font-family="Orbitron, sans-serif" font-size="9.5" font-weight="900" letter-spacing="0.6">${this._esc(tier.short)}</text>
      </svg>
    `;
  },

  checkAndCelebrate(kind = 'gym') {
    const seen = (typeof Store !== 'undefined' && Store._get) ? (Store._get('workout_awards_seen') || {}) : {};
    const tiers = kind === 'run' ? this.RUN_TIERS : this.GYM_TIERS;
    const total = kind === 'run'
      ? Store.runs.getAll().reduce((s, r) => s + (Number(r.distanceKm) || 0), 0)
      : Store.workouts.getSessions().length;

    let newlyUnlocked = null;
    tiers.forEach(t => {
      if (total >= t.target && !seen[t.key]) {
        seen[t.key] = new Date().toISOString();
        newlyUnlocked = t;
      }
    });
    if (newlyUnlocked && typeof Store !== 'undefined' && Store._set) {
      Store._set('workout_awards_seen', seen);
      setTimeout(() => this.showCelebration(newlyUnlocked.key, kind), 320);
    }
  },

  showCelebration(key, kind = 'gym') {
    const tiers = kind === 'run' ? this.RUN_TIERS : this.GYM_TIERS;
    const tier = tiers.find(t => t.key === key) || tiers[0];
    if (typeof TimerAwards !== 'undefined' && TimerAwards.closeCelebration) {
      TimerAwards.closeCelebration(true);
    }
    const userName = (Store.settings && Store.settings.get) ? (Store.settings.get().userName || 'Campeão') : 'Campeão';
    const firstName = String(userName).trim().split(/\s+/)[0] || 'Campeão';
    const catLabel = kind === 'run' ? 'CORRIDA & STRAVA' : 'ACADEMIA & FORÇA';

    const overlay = document.createElement('div');
    overlay.id = 'kh-medal-celebration';
    overlay.className = 'kh-cine-overlay kh-conq-cine kh-anim-ach-zenith';
    overlay.style.setProperty('--medal-accent', tier.accent);
    overlay.style.setProperty('--medal-c1', tier.c1);
    overlay.style.setProperty('--medal-c2', tier.c2);
    overlay.innerHTML = `
      <canvas id="kh-celeb-confetti" class="kh-cine-canvas"></canvas>
      <div class="kh-conq-flash"></div>
      <div class="kh-cine-letterbox top"></div>
      <div class="kh-cine-letterbox bottom"></div>
      <div class="kh-cine-backdrop"></div>
      <div class="kh-conq-stage-layout">
        <div class="kh-conq-pedestal-col">
          <div class="kh-cine-emblem-stage kh-conq-emblem-stage">
            <div class="kh-cine-aura"></div>
            <div class="kh-cine-medal-3d is-svg-crest">
              ${this.getMedalArt(tier, kind, false)}
              <div class="kh-cine-sheen"></div>
            </div>
          </div>
          <div class="kh-conq-pedestal-floor" aria-hidden="true"></div>
        </div>
        <div class="kh-conq-editorial-col">
          <div class="kh-conq-eyebrow">${tier.tier.toUpperCase()} · ${catLabel}</div>
          <div class="kh-cine-congrats-hero kh-conq-congrats">PARABÉNS, ${this._esc(firstName.toUpperCase())}!</div>
          <div class="kh-conq-stat-row">
            <div class="kh-cine-hours-monument kh-conq-days-badge">
              <span class="kh-cine-hours-num" id="kh-cine-hours-counter">0</span>
              <span class="kh-cine-hours-unit">${tier.unit}</span>
            </div>
            <div class="kh-cine-cat-badge kh-conq-tag">
              <span>${catLabel}</span>
            </div>
          </div>
          <h1 class="kh-cine-title kh-conq-title">${tier.name}</h1>
          <div class="kh-conq-rule"></div>
          <p class="kh-cine-msg kh-conq-msg" id="kh-cine-msg-text">${this._esc(tier.lore)}</p>
          <div class="kh-cine-actions">
            <button type="button" class="kh-cine-cta" onclick="document.getElementById('kh-medal-celebration')?.remove()">
              <span>Continuar Treinando</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('active'));
    if (typeof TimerAwards !== 'undefined') {
      TimerAwards._playVictoryChime?.({ hours: 300 });
      TimerAwards._animateHoursCounter?.(tier.target);
    }
  }
};

/* ============================================
   MÓDULO PRINCIPAL — WORKOUTS
   ============================================ */
const Workouts = {
  currentSubTab: 'gym', // 'gym' | 'run' | 'medals'
  _activeSession: null,
  _elapsedTimer: null,
  _restTimer: null,
  _restRemaining: 0,
  _selectedPrExercise: '',
  _selectedDay: new Date().getDay(), // 0=Dom..6=Sáb
  _selectedModelGroup: 'Peito',

  // Estado do Rastreador GPS ao Vivo (estilo Strava)
  _liveRun: null, // { startedAt, pausedMs, pausedAt, watchId, timerId, coords: [[lat,lng]], distanceKm, currentSpeedKmh }
  _runMap: null,
  _runLayerGroup: null,
  _focusedRunId: null,

  WEEK_DAYS: [
    { id: 1, short: 'Seg', full: 'Segunda' },
    { id: 2, short: 'Ter', full: 'Terça' },
    { id: 3, short: 'Qua', full: 'Quarta' },
    { id: 4, short: 'Qui', full: 'Quinta' },
    { id: 5, short: 'Sex', full: 'Sexta' },
    { id: 6, short: 'Sáb', full: 'Sábado' },
    { id: 0, short: 'Dom', full: 'Domingo' }
  ],

  EXERCISE_MODELS: {
    'Peito': [
      { name: 'Supino Reto Barra', equip: 'Barra', sets: 4, reps: '8-10', tip: 'Foco em peitoral médio e força base' },
      { name: 'Supino Inclinado Halter', equip: 'Halteres', sets: 4, reps: '10-12', tip: 'Ênfase em peitoral superior' },
      { name: 'Crucifixo Polia / Peck Deck', equip: 'Máquina / Cabo', sets: 3, reps: '12-15', tip: 'Alongamento e pico de contração' },
      { name: 'Flexão de Braço', equip: 'Peso Corporal', sets: 3, reps: '15-20', tip: 'Finalizador metabólico' }
    ],
    'Costas': [
      { name: 'Puxada Frente Aberta', equip: 'Polia', sets: 4, reps: '10-12', tip: 'Largura de dorsal' },
      { name: 'Remada Curvada Barra', equip: 'Barra', sets: 4, reps: '8-10', tip: 'Espessura e lombar forte' },
      { name: 'Remada Baixa Triângulo', equip: 'Polia', sets: 3, reps: '10-12', tip: 'Controle na fase excêntrica' },
      { name: 'Serrote Unilateral', equip: 'Halteres', sets: 3, reps: '10-12', tip: 'Simetria e amplitude máxima' },
      { name: 'Barra Fixa (Pull-up)', equip: 'Peso Corporal', sets: 3, reps: '6-10', tip: 'Força relativa pura' }
    ],
    'Pernas': [
      { name: 'Agachamento Livre', equip: 'Barra', sets: 4, reps: '8-10', tip: 'Rei dos compostos de inferiores' },
      { name: 'Leg Press 45°', equip: 'Máquina', sets: 4, reps: '12', tip: 'Sobrecarga segura para quadríceps' },
      { name: 'Cadeira Extensora', equip: 'Máquina', sets: 3, reps: '12-15', tip: 'Isolamento de quadríceps' },
      { name: 'Mesa Flexora', equip: 'Máquina', sets: 4, reps: '10-12', tip: 'Posterior de coxa' },
      { name: 'Stiff com Barra / Halter', equip: 'Barra / Halteres', sets: 3, reps: '10', tip: 'Posterior e glúteo' },
      { name: 'Panturrilha em Pé', equip: 'Máquina', sets: 4, reps: '15-20', tip: 'Pausa de 1s no alongamento' }
    ],
    'Ombros': [
      { name: 'Desenvolvimento Halteres', equip: 'Halteres', sets: 4, reps: '8-10', tip: 'Deltoide anterior e força' },
      { name: 'Elevação Lateral', equip: 'Halteres', sets: 4, reps: '12-15', tip: 'Largura lateral de ombros' },
      { name: 'Crucifixo Inverso', equip: 'Máquina / Cabo', sets: 3, reps: '12-15', tip: 'Deltoide posterior e postura' }
    ],
    'Bíceps': [
      { name: 'Rosca Direta Barra W', equip: 'Barra W', sets: 3, reps: '10-12', tip: 'Carga e controle sem roubo' },
      { name: 'Rosca Martelo Halteres', equip: 'Halteres', sets: 3, reps: '10-12', tip: 'Braquial e antebraço' },
      { name: 'Rosca Scott', equip: 'Máquina / Banco', sets: 3, reps: '10-12', tip: 'Pico de contração isolado' }
    ],
    'Tríceps': [
      { name: 'Tríceps Corda Polia', equip: 'Polia', sets: 3, reps: '12-15', tip: 'Abrir a corda no final' },
      { name: 'Tríceps Testa Barra W', equip: 'Barra W', sets: 3, reps: '10-12', tip: 'Cabeça longa do tríceps' },
      { name: 'Paralelas / Banco', equip: 'Peso Corporal', sets: 3, reps: '10-12', tip: 'Composto para tríceps' }
    ],
    'Abdômen': [
      { name: 'Abdominal Supra Polia', equip: 'Polia', sets: 4, reps: '15', tip: 'Progressão de carga real' },
      { name: 'Elevação de Pernas', equip: 'Barra / Apoio', sets: 3, reps: '12-15', tip: 'Infra abdominal' },
      { name: 'Prancha Isométrica', equip: 'Peso Corporal', sets: 3, reps: '60s', tip: 'Estabilidade do core' }
    ]
  },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  _fmtPace(secPerKm) {
    if (!secPerKm || !Number.isFinite(secPerKm) || secPerKm <= 0) return '—';
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return `${m}:${String(s).padStart(2, '0')} /km`;
  },

  _fmtDuration(sec) {
    const s = Math.max(0, parseInt(sec, 10) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  },

  _haversineKm(a, b) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b[0] - a[0]);
    const dLon = toRad(b[1] - a[1]);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  },

  setSubTab(tab) {
    this.currentSubTab = tab;
    App.renderCurrentPage();
  },

  render() {
    const isGym = this.currentSubTab === 'gym';
    const isRun = this.currentSubTab === 'run';
    const isAssessment = this.currentSubTab === 'assessment';
    const isCoach = this.currentSubTab === 'coach';
    const isMedals = this.currentSubTab === 'medals';

    return `
      <div class="page-header kh-medals-page-header" style="margin-bottom: var(--space-5);">
        <div>
          <h1 class="page-title">Treino & Performance</h1>
          <p class="page-subtitle">Agenda semanal de academia, avaliação física (Pollock 7 Dobras), personal Haven IA e corrida GPS</p>
        </div>
        <div class="kh-medals-header-actions">
          <div class="kh-seg-wrap" style="grid-template-columns:repeat(5, auto);padding:3px;">
            <button type="button" class="kh-seg-btn ${isGym ? 'active' : ''}" onclick="Workouts.setSubTab('gym')">Academia</button>
            <button type="button" class="kh-seg-btn ${isRun ? 'active' : ''}" onclick="Workouts.setSubTab('run')">Corrida & Strava</button>
            <button type="button" class="kh-seg-btn ${isAssessment ? 'active' : ''}" onclick="Workouts.setSubTab('assessment')">Avaliação</button>
            <button type="button" class="kh-seg-btn ${isCoach ? 'active' : ''}" onclick="Workouts.setSubTab('coach')">Haven Coach IA</button>
            <button type="button" class="kh-seg-btn ${isMedals ? 'active' : ''}" onclick="Workouts.setSubTab('medals')">Medalhas (12)</button>
          </div>
          ${isGym ? `<button type="button" class="btn kh-coach-cta-btn" onclick="Workouts.setSubTab('coach')">${Utils.icon('haven')} Montar com Haven IA</button>` : ''}
          ${isGym ? `<button type="button" class="btn btn-secondary" onclick="Workouts.openExerciseModelsModal()">Modelos</button>` : ''}
          ${isGym ? `<button type="button" class="btn btn-primary" onclick="Workouts.openPlanModal()">+ Nova Ficha</button>` : ''}
          ${isRun ? `<button type="button" class="btn btn-primary" onclick="Workouts.openRunModal()">+ Registrar Corrida</button>` : ''}
          ${isAssessment ? `<button type="button" class="btn btn-secondary" onclick="Workouts.openProgressUpdateModal()">📉 Registrar Evolução</button><button type="button" class="btn btn-primary" onclick="Workouts.openAssessmentModal()">✏️ Editar / Nova Avaliação</button>` : ''}
        </div>
      </div>

      ${isGym ? this._renderGym() : (isRun ? this._renderRun() : (isAssessment ? this._renderAssessment() : (isCoach ? this._renderCoachPage() : this._renderMedals())))}
    `;
  },

  afterRender() {
    if (this.currentSubTab === 'gym') {
      this._initPrChart();
      if (this._activeSession) {
        this._startElapsedTick();
        this._hydrateActiveThumbs();
      }
    } else if (this.currentSubTab === 'run') {
      this._initRunMap();
      this._initRunChart();
    } else if (this.currentSubTab === 'assessment') {
      this._initAssessmentCharts();
    }
  },

  async _hydrateActiveThumbs() {
    const btns = document.querySelectorAll('[data-ex-thumb]');
    if (!btns.length) return;
    const db = await this._loadExerciseDb();
    if (!db.length) return;
    const base = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';
    btns.forEach(btn => {
      const name = btn.getAttribute('data-ex-thumb') || '';
      const ex = this._matchExerciseInDb(db, name);
      if (ex?.images?.[0]) {
        btn.innerHTML = `<img src="${base}${ex.images[0]}" alt="${this._esc(name)}" loading="lazy">`;
      }
    });
  },

  // ============================================
  // 1) ACADEMIA (DIAS + MODELOS + MODO ATIVO)
  // ============================================
  _renderGym() {
    if (this._activeSession) return this._renderActiveSession();

    const plans = Store.workouts.getPlans();
    const sessions = Store.workouts.getSessions();
    const prs = Store.workouts.getPRs();
    const prList = Object.values(prs).sort((a, b) => b.weight - a.weight);
    const now = new Date();
    const todayDow = now.getDay();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthCount = sessions.filter(s => String(s.date || '').startsWith(monthPrefix)).length;
    const totalVolumeKg = sessions.reduce((sum, s) => sum + (Number(s.volume) || 0), 0);

    // Dias treinados na semana atual (Dom..Sáb)
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const trainedDowsThisWeek = new Set();
    let weekSessionsCount = 0;
    sessions.forEach(s => {
      if (!s.date) return;
      const d = new Date(`${s.date}T12:00:00`);
      if (!isNaN(d.getTime()) && d >= startOfWeek) {
        trainedDowsThisWeek.add(d.getDay());
        weekSessionsCount++;
      }
    });

    if (!this._selectedPrExercise && prList.length > 0) {
      this._selectedPrExercise = prList[0].name;
    }

    const plansForDay = (dow) => plans.filter(p => Array.isArray(p.days) && p.days.includes(dow));
    const selectedDayObj = this.WEEK_DAYS.find(d => d.id === this._selectedDay) || this.WEEK_DAYS[0];
    const selectedPlans = plansForDay(this._selectedDay);
    const primaryPlan = selectedPlans[0] || null;
    const estMinutes = (p) => {
      const exs = p?.exercises || [];
      const totalSets = exs.reduce((a, e) => a + (parseInt(e.sets, 10) || 3), 0);
      return Math.max(20, Math.round(totalSets * 2.6));
    };
    const splitAccent = (split = '') => {
      const s = String(split).toUpperCase();
      if (s.includes('A')) return '#06b6d4';
      if (s.includes('B')) return '#a855f7';
      if (s.includes('C')) return '#10b981';
      if (s.includes('D')) return '#f59e0b';
      return '#6366f1';
    };

    return `
      <!-- HERO MISSÃO DO DIA + CONSISTÊNCIA SEMANAL -->
      <div class="kh-wk-hero-grid stagger">
        <div class="kh-wk-mission-card ${primaryPlan ? 'has-plan' : 'is-rest'}">
          <div class="kh-wk-mission-top">
            <span class="kh-wk-day-badge">${selectedDayObj.id === todayDow ? 'HOJE · ' : ''}${selectedDayObj.full.toUpperCase()}</span>
            ${primaryPlan ? `<span class="kh-wk-meta-pill">${(primaryPlan.exercises || []).length} exercícios · ~${estMinutes(primaryPlan)} min</span>` : `<span class="kh-wk-meta-pill">Recuperação Ativa</span>`}
          </div>

          ${primaryPlan ? `
            <div class="kh-wk-mission-body">
              <div class="kh-wk-split-tag" style="--wk-accent:${splitAccent(primaryPlan.split)};">${this._esc(primaryPlan.split || 'TREINO')}</div>
              <h2 class="kh-wk-mission-title">${this._esc(primaryPlan.name)}</h2>
              <div class="kh-wk-mission-chips">
                ${(primaryPlan.exercises || []).slice(0, 5).map(e => `
                  <span class="kh-wk-ex-tag">${this._esc(e.name)} <b>${e.sets}×${this._esc(e.reps)}</b></span>
                `).join('')}
                ${(primaryPlan.exercises || []).length > 5 ? `<span class="kh-wk-ex-tag">+${primaryPlan.exercises.length - 5} mais</span>` : ''}
              </div>
            </div>
            <div class="kh-wk-mission-actions">
              <button type="button" class="btn btn-primary kh-wk-start-hero-btn" onclick="Workouts.startPlan('${primaryPlan.id}')">
                ${Utils.icons.play || Utils.icons.dumbbell} Iniciar ${this._esc(primaryPlan.split || 'Treino')} Agora
              </button>
              <button type="button" class="btn btn-secondary" onclick="Workouts.startFreeWorkout()">Treino Livre</button>
              <button type="button" class="btn btn-secondary" onclick="Workouts.setSubTab('coach')">${Utils.icon('haven')} Ajustar com Haven</button>
            </div>
          ` : `
            <div class="kh-wk-mission-body">
              <h2 class="kh-wk-mission-title">${plans.length ? `Descanso programado em ${selectedDayObj.full}` : 'Monte seu primeiro protocolo de treino'}</h2>
              <p class="kh-wk-mission-desc">${plans.length ? 'Use o dia para recuperar músculos, fazer uma corrida leve ou puxar um treino livre.' : 'Gere sua divisão completa com o Haven Sports Coach por voz ou escolha um modelo A/B/C pronto.'}</p>
            </div>
            <div class="kh-wk-mission-actions">
              ${plans.length ? `
                <button type="button" class="btn btn-primary kh-wk-start-hero-btn" onclick="Workouts.startFreeWorkout()">${Utils.icons.dumbbell} Iniciar Treino Livre</button>
                <button type="button" class="btn btn-secondary" onclick="Workouts.setSubTab('coach')">${Utils.icon('haven')} Pedir Treino ao Haven</button>
              ` : `
                <button type="button" class="btn btn-primary kh-wk-start-hero-btn" onclick="Workouts.setSubTab('coach')">${Utils.icon('haven')} Montar com Haven IA</button>
                <button type="button" class="btn btn-secondary" onclick="Workouts.seedStarterPlans()">Carregar Modelo A/B/C</button>
                <button type="button" class="btn btn-secondary" onclick="Workouts.openPlanModal()">+ Criar Manual</button>
              `}
            </div>
          `}
        </div>

        <!-- PAINEL DE CONSISTÊNCIA & PERFORMANCE -->
        <div class="kh-wk-stats-panel">
          <div class="kh-wk-stats-head">
            <div>
              <h3 class="card-title">Performance & Ritmo</h3>
              <p style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${weekSessionsCount} treino(s) concluído(s) esta semana</p>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="Workouts.openExerciseModelsModal()">Catálogo</button>
          </div>

          <div class="kh-wk-days-strip">
            ${this.WEEK_DAYS.map(d => {
              const isToday = d.id === todayDow;
              const isSel = d.id === this._selectedDay;
              const isDone = trainedDowsThisWeek.has(d.id);
              const dayPlans = plansForDay(d.id);
              return `
                <button type="button" class="kh-wk-day-pill ${isSel ? 'active' : ''} ${isToday ? 'is-today' : ''} ${isDone ? 'is-done' : ''}" onclick="Workouts.selectDay(${d.id})">
                  <span class="kh-wk-day-dot"></span>
                  <span class="kh-wk-day-name">${d.short}</span>
                  <span class="kh-wk-day-tag">${dayPlans.length > 0 ? this._esc(dayPlans[0].split || 'Treino') : 'Off'}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="kh-wk-kpi-trio">
            <div class="kh-wk-kpi-box">
              <span class="kh-wk-kpi-lbl">Neste Mês</span>
              <strong class="kh-wk-kpi-num">${monthCount}</strong>
              <span class="kh-wk-kpi-sub">${sessions.length} no total</span>
            </div>
            <div class="kh-wk-kpi-box">
              <span class="kh-wk-kpi-lbl">Volume</span>
              <strong class="kh-wk-kpi-num" style="color:#34d399;">${(totalVolumeKg / 1000).toFixed(1)}t</strong>
              <span class="kh-wk-kpi-sub">${totalVolumeKg.toLocaleString('pt-BR')} kg</span>
            </div>
            <div class="kh-wk-kpi-box">
              <span class="kh-wk-kpi-lbl">Recordes</span>
              <strong class="kh-wk-kpi-num" style="color:#fbbf24;">${prList.length}</strong>
              <span class="kh-wk-kpi-sub">PRs batidos</span>
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2-1" style="margin-bottom: var(--space-6);">
        <!-- Fichas de Treino -->
        <div class="card card-degrade-escuro">
          <div class="card-header">
            <div>
              <h3 class="card-title">Suas Fichas de Treino</h3>
              <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Divisões ativas com séries, cargas e descanso automático</p>
            </div>
            <button type="button" class="btn btn-sm btn-primary" onclick="Workouts.openPlanModal()">+ Ficha</button>
          </div>
          ${plans.length > 0 ? `
            <div class="kh-wk-plans-grid">
              ${plans.map(p => {
                const dayLabels = (p.days || []).map(id => this.WEEK_DAYS.find(d => d.id === id)?.short).filter(Boolean);
                const accent = splitAccent(p.split);
                const totalSets = (p.exercises || []).reduce((a, e) => a + (parseInt(e.sets, 10) || 3), 0);
                return `
                  <div class="kh-wk-plan-card" style="--wk-accent:${accent};">
                    <div class="kh-wk-plan-top">
                      <div>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                          <span class="kh-wk-plan-badge" style="margin:0;">${this._esc(p.split || 'FICHA')}</span>
                          ${dayLabels.length ? `<span class="kh-wk-days-chip">${dayLabels.join(' · ')}</span>` : ''}
                        </div>
                        <h4 class="kh-wk-plan-name">${this._esc(p.name)}</h4>
                        <div style="font-size:0.72rem;color:#94a3b8;margin-top:2px;">${(p.exercises || []).length} exercícios · ${totalSets} séries · ~${estMinutes(p)} min</div>
                      </div>
                      <div class="kh-bank-actions">
                        <button type="button" class="kh-bank-btn" onclick="Workouts.openPlanModal('${p.id}')" title="Editar">${Utils.icons.edit}</button>
                        <button type="button" class="kh-bank-btn" onclick="Workouts.deletePlan('${p.id}')" title="Excluir">${Utils.icons.trash}</button>
                      </div>
                    </div>
                    <div class="kh-wk-ex-preview">
                      ${(p.exercises || []).slice(0, 4).map(ex => `
                        <button type="button" class="kh-wk-ex-mini kh-wk-ex-mini-btn" onclick="Workouts.openExerciseDemo('${this._esc(ex.name)}')" title="Ver avatar e passo a passo de execução">
                          <span><i class="kh-wk-mini-play">▶</i> ${this._esc(ex.name)}</span>
                          <strong>${ex.sets}×${this._esc(ex.reps)}${ex.restSec ? ` · ${ex.restSec}s` : ''}${ex.weight > 0 ? ` · ${ex.weight}kg` : ''}</strong>
                        </button>
                      `).join('')}
                      ${(p.exercises || []).length > 4 ? `<div class="kh-wk-more">+${p.exercises.length - 4} exercício(s)</div>` : ''}
                    </div>
                    <button type="button" class="btn btn-primary kh-wk-card-go" style="width:100%;justify-content:center;margin-top:auto;" onclick="Workouts.startPlan('${p.id}')">
                      Iniciar Treino
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="kh-empty-box" style="padding:28px 16px;">
              <div class="kh-squircle violet">${Utils.icons.dumbbell}</div>
              <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">Nenhuma ficha criada ainda</div>
              <div style="font-size:0.8rem;color:var(--text-muted);max-width:360px;">Monte sua divisão por dias da semana usando o catálogo de exercícios ou carregue o modelo A/B/C pronto.</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
                <button type="button" class="btn kh-coach-cta-btn btn-sm" onclick="Workouts.setSubTab('coach')">${Utils.icon('haven')} Montar com Haven IA</button>
                <button type="button" class="btn btn-primary btn-sm" onclick="Workouts.openPlanModal()">+ Criar Manual</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="Workouts.seedStarterPlans()">Modelo A/B/C</button>
              </div>
            </div>
          `}
        </div>

        <!-- Recordes Pessoais (PRs) -->
        <div class="card card-degrade-azul">
          <div class="card-header">
            <div>
              <h3 class="card-title">Recordes Pessoais</h3>
              <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Maior carga validada</p>
            </div>
          </div>
          ${prList.length > 0 ? `
            <div class="kh-wk-pr-list">
              ${prList.slice(0, 6).map(pr => `
                <button type="button" class="kh-wk-pr-row ${this._selectedPrExercise === pr.name ? 'active' : ''}" onclick="Workouts.selectPrExercise('${this._esc(pr.name)}')">
                  <div>
                    <div class="kh-wk-pr-name">${this._esc(pr.name)}</div>
                    <div class="kh-wk-pr-meta">${Utils.formatDate(pr.date)} · ${pr.reps} reps</div>
                  </div>
                  <div class="kh-wk-pr-val">${pr.weight} <span>kg</span></div>
                </button>
              `).join('')}
            </div>
          ` : `
            <div class="kh-empty-box" style="padding:28px 14px;">
              <div class="kh-squircle violet">${Utils.icons.trophy}</div>
              <p style="font-size:0.8rem;color:var(--text-muted);">Conclua seu primeiro treino com carga para registrar seus recordes aqui.</p>
            </div>
          `}
        </div>
      </div>

      <!-- Evolução de Carga + Histórico -->
      <div class="grid-2">
        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Evolução de Carga</h3>
              <p class="kh-chart-sub">${this._selectedPrExercise ? `Progressão em ${this._esc(this._selectedPrExercise)}` : 'Selecione um exercício com PR para ver o gráfico'}</p>
            </div>
          </div>
          ${this._selectedPrExercise ? `
            <div class="chart-container" style="height:220px;"><canvas id="wk-pr-chart"></canvas></div>
          ` : `
            <div class="kh-empty-box" style="padding:34px 16px;">
              <p style="font-size:0.82rem;color:var(--text-muted);">Assim que você concluir um treino, o gráfico de progressão de peso aparece aqui.</p>
            </div>
          `}
        </div>

        <div class="card card-degrade-escuro">
          <div class="card-header">
            <h3 class="card-title">Últimos Treinos</h3>
          </div>
          <div class="kh-recent-tx-list">
            ${sessions.length > 0 ? [...sessions].reverse().slice(0, 6).map(s => `
              <div class="kh-tx-row">
                <div class="kh-tx-icon income" style="--tx-c:#a855f7;">${Utils.icons.dumbbell}</div>
                <div class="kh-tx-info">
                  <div class="kh-tx-name">${this._esc(s.name || 'Treino')}</div>
                  <div class="kh-tx-meta">
                    <span>${Utils.formatDate(s.date)}</span>
                    <span>· ${(s.exercises || []).length} exercícios</span>
                    ${s.durationMin ? `<span>· ${s.durationMin} min</span>` : ''}
                  </div>
                </div>
                <div class="kh-tx-amount income" style="color:#c084fc;">${Number(s.volume || 0).toLocaleString('pt-BR')} kg</div>
                <button type="button" class="kh-bank-btn" onclick="Workouts.deleteSession('${s.id}')" title="Excluir">${Utils.icons.trash}</button>
              </div>
            `).join('') : `<div class="kh-empty-box" style="padding:28px 16px;"><p style="font-size:0.82rem;color:var(--text-muted);">Nenhum treino concluído ainda.</p></div>`}
          </div>
        </div>

        ${Array.isArray(prof.assessmentLog) && prof.assessmentLog.length > 0 ? `
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">📉 Histórico de Evolução Corporal</h3>
              <span class="badge badge-ghost">${prof.assessmentLog.length} registro(s)</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${[...prof.assessmentLog].reverse().map(ev => `
                <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); font-size:0.84rem;">
                  <div>
                    <strong>${fmtDate(ev.date)}</strong>
                    ${ev.note ? `<span style="color:var(--text-muted); margin-left:6px;">• ${this._esc(ev.note)}</span>` : ''}
                  </div>
                  <div style="display:flex; gap:12px; flex-wrap:wrap;">
                    <span>Peso: <strong>${Number(ev.weightKg).toFixed(2)} kg</strong></span>
                    <span>Gordura: <strong style="color:var(--accent-hover);">${Number(ev.bfPct).toFixed(2)}%</strong> (${Number(ev.fatKg).toFixed(2)} kg)</span>
                    <span>Magra: <strong>${Number(ev.leanKg).toFixed(2)} kg</strong></span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  selectDay(dow) {
    this._selectedDay = dow;
    App.renderCurrentPage();
  },

  openExerciseModelsModal(targetModal = false) {
    document.getElementById('wk-models-modal')?.remove();
    const groups = Object.keys(this.EXERCISE_MODELS);
    const activeG = groups.includes(this._selectedModelGroup) ? this._selectedModelGroup : groups[0];
    const modal = document.createElement('div');
    modal.id = 'wk-models-modal';
    modal.className = 'modal-overlay active';
    modal.style.zIndex = '1150';
    modal.innerHTML = `
      <div class="modal" style="max-width:560px;">
        <div class="modal-header">
          <div>
            <h3 class="modal-title">Modelos de Exercícios</h3>
            <p style="font-size:0.76rem;color:var(--text-muted);margin:2px 0 0;">Escolha um grupo muscular e adicione à sua ficha com 1 toque</p>
          </div>
          <button class="modal-close" onclick="document.getElementById('wk-models-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body" style="max-height:70vh;overflow-y:auto;">
          <div class="kh-chip-row" style="margin-bottom:14px;">
            ${groups.map(g => `
              <button type="button" class="kh-chip ${g === activeG ? 'active' : ''}" onclick="Workouts._selectedModelGroup='${g}'; Workouts.openExerciseModelsModal(${!!targetModal})">${g}</button>
            `).join('')}
          </div>
          <div class="kh-wk-models-list">
            ${this.EXERCISE_MODELS[activeG].map(ex => `
              <div class="kh-wk-model-row">
                <div>
                  <div style="font-weight:700;color:#fff;font-size:0.88rem;">${this._esc(ex.name)}</div>
                  <div style="font-size:0.73rem;color:#94a3b8;">${this._esc(ex.equip)} · ${ex.sets}×${ex.reps} · ${this._esc(ex.tip)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="Workouts.pickModelExercise('${this._esc(ex.name)}', ${ex.sets}, '${this._esc(ex.reps)}', ${!!targetModal})">+ Usar</button>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  pickModelExercise(name, sets, reps, intoPlanModal = false) {
    if (intoPlanModal && document.getElementById('wkp-ex-rows')) {
      document.getElementById('wkp-ex-rows').insertAdjacentHTML('beforeend', this._planExRowHtml({ name, sets, reps, weight: 0 }));
      Utils.toast(`"${name}" adicionado à ficha!`, 'success');
      return;
    }
    if (this._activeSession) {
      this._activeSession.exercises.push({
        name,
        sets: Array.from({ length: sets }, () => ({ weight: 0, reps: parseInt(reps, 10) || 10, done: false }))
      });
      document.getElementById('wk-models-modal')?.remove();
      App.renderCurrentPage();
      Utils.toast(`"${name}" adicionado ao treino!`, 'success');
      return;
    }
    document.getElementById('wk-models-modal')?.remove();
    this.openPlanModal(null, [{ name, sets, reps, weight: 0 }]);
  },

  _renderActiveSession() {
    const s = this._activeSession;
    const elapsedSec = Math.floor((Date.now() - s.startedAt) / 1000);
    const doneSets = s.exercises.reduce((acc, ex) => acc + ex.sets.filter(st => st.done).length, 0);
    const totalSets = s.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
    const pct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
    const liveVol = s.exercises.reduce((acc, ex) => acc + ex.sets.reduce((a, st) => a + (st.done ? (Number(st.weight) || 0) * (Number(st.reps) || 0) : 0), 0), 0);
    const prs = Store.workouts.getPRs();

    return `
      <div class="card card-degrade-escuro kh-wk-active-shell">
        <div class="kh-wk-hud">
          <div class="kh-wk-hud-main">
            <div>
              <h2 class="kh-wk-hud-title">${this._esc(s.name)}</h2>
              <div class="kh-wk-hud-stats">
                <span>Tempo: <strong id="wk-elapsed-clock">${this._fmtDuration(elapsedSec)}</strong></span>
                <span>·</span>
                <span>Séries: <strong>${doneSets}/${totalSets} (${pct}%)</strong></span>
                <span>·</span>
                <span>Volume: <strong style="color:#34d399;">${liveVol.toLocaleString('pt-BR')} kg</strong></span>
              </div>
            </div>
            <div class="kh-wk-rest-controls">
              <span id="wk-rest-badge" class="kh-wk-rest-badge ${this._restRemaining > 0 ? 'counting' : ''}">${this._restRemaining > 0 ? `Descanso: ${this._restRemaining}s` : 'Pronto'}</span>
              <button type="button" class="kh-chip" onclick="Workouts.startRestTimer(60)">60s</button>
              <button type="button" class="kh-chip" onclick="Workouts.startRestTimer(90)">90s</button>
              <button type="button" class="kh-chip" onclick="Workouts.adjustRestTimer(15)">+15s</button>
              ${this._restRemaining > 0 ? `<button type="button" class="kh-chip" onclick="Workouts.skipRestTimer()">Pular</button>` : ''}
            </div>
          </div>
          <div class="kh-wk-progress-track">
            <div class="kh-wk-progress-fill" style="width:${pct}%;"></div>
          </div>
        </div>

        <div class="kh-wk-active-list">
          ${s.exercises.map((ex, exIdx) => {
            const prVal = prs?.[ex.name]?.weight;
            const exDone = ex.sets.filter(st => st.done).length;
            return `
            <div class="kh-wk-active-ex ${exDone === ex.sets.length && ex.sets.length > 0 ? 'all-done' : ''}">
              <div class="kh-wk-active-ex-head">
                <button type="button" class="kh-wk-ex-avatar-btn" data-ex-thumb="${this._esc(ex.name)}" onclick="Workouts.openExerciseDemo('${this._esc(ex.name)}')" title="Ver avatar e instruções de execução">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="5" r="2.5"/><path d="M7 10.5l5-1.5 5 1.5"/><path d="M12 9v6l-3 5"/><path d="M12 15l3 5"/></svg>
                </button>
                <div style="flex:1;min-width:150px;">
                  <input type="text" class="form-input kh-wk-ex-title-inp" value="${this._esc(ex.name)}" placeholder="Nome do exercício" onchange="Workouts.updateActiveExName(${exIdx}, this.value)">
                  <div style="font-size:0.72rem;color:#94a3b8;margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
                    <span>${exDone}/${ex.sets.length} séries</span>
                    ${prVal ? `<span style="color:#fbbf24;font-weight:700;">PR: ${prVal} kg</span>` : ''}
                    <button type="button" class="kh-wk-demo-btn" onclick="Workouts.openExerciseDemo('${this._esc(ex.name)}')">▶ Como executar</button>
                  </div>
                </div>
                <button type="button" class="btn btn-sm btn-secondary" style="white-space:nowrap;" onclick="Workouts.startRestTimer(${ex.restSec || 60})">Pausa ${ex.restSec || 60}s</button>
                <button type="button" class="btn btn-sm btn-secondary" style="white-space:nowrap;" onclick="Workouts.addActiveSet(${exIdx})">+ Série</button>
              </div>
              <div class="kh-wk-sets-table">
                <div class="kh-wk-sets-head"><span>Série</span><span>Carga (kg)</span><span>Reps</span><span>Feito</span></div>
                ${ex.sets.map((st, stIdx) => `
                  <div class="kh-wk-set-row ${st.done ? 'is-done' : ''}">
                    <span class="kh-wk-set-num">#${stIdx + 1}</span>
                    <input type="number" class="form-input kh-wk-num-inp" step="0.5" min="0" value="${st.weight}" onchange="Workouts.updateActiveSet(${exIdx}, ${stIdx}, 'weight', this.value)">
                    <input type="number" class="form-input kh-wk-num-inp" min="0" value="${st.reps}" onchange="Workouts.updateActiveSet(${exIdx}, ${stIdx}, 'reps', this.value)">
                    <button type="button" class="kh-wk-check-btn ${st.done ? 'active' : ''}" onclick="Workouts.toggleActiveSet(${exIdx}, ${stIdx})">
                      ${Utils.icons.check}
                    </button>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
          }).join('')}
        </div>

        <div class="kh-wk-active-footer">
          <button type="button" class="btn btn-secondary" onclick="Workouts.addActiveExercise()">+ Exercício</button>
          <button type="button" class="btn btn-secondary" onclick="Workouts.openExerciseModelsModal(false)">+ Dos Modelos</button>
          <div style="display:flex;gap:10px;margin-left:auto;">
            <button type="button" class="btn btn-secondary" onclick="Workouts.cancelActiveSession()">Cancelar</button>
            <button type="button" class="btn btn-primary" onclick="Workouts.finishActiveSession()">Finalizar & Salvar Treino</button>
          </div>
        </div>

        ${Array.isArray(prof.assessmentLog) && prof.assessmentLog.length > 0 ? `
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">📉 Histórico de Evolução Corporal</h3>
              <span class="badge badge-ghost">${prof.assessmentLog.length} registro(s)</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${[...prof.assessmentLog].reverse().map(ev => `
                <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); font-size:0.84rem;">
                  <div>
                    <strong>${fmtDate(ev.date)}</strong>
                    ${ev.note ? `<span style="color:var(--text-muted); margin-left:6px;">• ${this._esc(ev.note)}</span>` : ''}
                  </div>
                  <div style="display:flex; gap:12px; flex-wrap:wrap;">
                    <span>Peso: <strong>${Number(ev.weightKg).toFixed(2)} kg</strong></span>
                    <span>Gordura: <strong style="color:var(--accent-hover);">${Number(ev.bfPct).toFixed(2)}%</strong> (${Number(ev.fatKg).toFixed(2)} kg)</span>
                    <span>Magra: <strong>${Number(ev.leanKg).toFixed(2)} kg</strong></span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  startPlan(planId) {
    const p = Store.workouts.getPlans().find(x => x.id === planId);
    if (!p) return;
    this._activeSession = {
      planId: p.id,
      name: p.name,
      startedAt: Date.now(),
      exercises: (p.exercises || []).map(ex => ({
        name: ex.name,
        restSec: parseInt(ex.restSec, 10) || 60,
        sets: Array.from({ length: Math.max(1, ex.sets || 3) }, () => ({
          weight: Number(ex.weight) || 0,
          reps: parseInt(ex.reps, 10) || 10,
          done: false
        }))
      }))
    };
    App.renderCurrentPage();
  },

  startFreeWorkout() {
    this._activeSession = {
      planId: '',
      name: 'Treino Livre',
      startedAt: Date.now(),
      exercises: [
        { name: 'Exercício 1', sets: [{ weight: 0, reps: 10, done: false }, { weight: 0, reps: 10, done: false }, { weight: 0, reps: 10, done: false }] }
      ]
    };
    App.renderCurrentPage();
  },

  _startElapsedTick() {
    clearInterval(this._elapsedTimer);
    this._elapsedTimer = setInterval(() => {
      const el = document.getElementById('wk-elapsed-clock');
      if (!el || !this._activeSession) { clearInterval(this._elapsedTimer); return; }
      el.textContent = this._fmtDuration(Math.floor((Date.now() - this._activeSession.startedAt) / 1000));
    }, 1000);
  },

  startRestTimer(seconds) {
    clearInterval(this._restTimer);
    this._restRemaining = Math.max(0, parseInt(seconds, 10) || 60);
    const upd = () => {
      const b = document.getElementById('wk-rest-badge');
      if (b) {
        b.textContent = this._restRemaining > 0 ? `Descanso: ${this._restRemaining}s` : 'Pronto!';
        b.classList.toggle('counting', this._restRemaining > 0);
      }
    };
    upd();
    this._restTimer = setInterval(() => {
      this._restRemaining = Math.max(0, this._restRemaining - 1);
      upd();
      if (this._restRemaining === 0) {
        clearInterval(this._restTimer);
        try {
          const ac = new (window.AudioContext || window.webkitAudioContext)();
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.frequency.value = 784;
          gain.gain.value = 0.08;
          osc.connect(gain); gain.connect(ac.destination);
          osc.start(); osc.stop(ac.currentTime + 0.18);
        } catch (e) {}
        Utils.toast('Descanso finalizado — bora pra próxima série!', 'info');
      }
    }, 1000);
  },

  adjustRestTimer(deltaSec) {
    if (this._restRemaining <= 0 && deltaSec > 0) {
      this.startRestTimer(deltaSec);
      return;
    }
    this._restRemaining = Math.max(0, this._restRemaining + deltaSec);
    if (this._restRemaining === 0) this.skipRestTimer();
    else {
      const b = document.getElementById('wk-rest-badge');
      if (b) b.textContent = `Descanso: ${this._restRemaining}s`;
    }
  },

  skipRestTimer() {
    clearInterval(this._restTimer);
    this._restRemaining = 0;
    const b = document.getElementById('wk-rest-badge');
    if (b) {
      b.textContent = 'Pronto';
      b.classList.remove('counting');
    }
  },

  updateActiveExName(exIdx, val) {
    if (this._activeSession?.exercises[exIdx]) this._activeSession.exercises[exIdx].name = val;
  },
  updateActiveSet(exIdx, stIdx, field, val) {
    const st = this._activeSession?.exercises[exIdx]?.sets[stIdx];
    if (st) st[field] = field === 'weight' ? (parseFloat(val) || 0) : (parseInt(val, 10) || 0);
  },
  toggleActiveSet(exIdx, stIdx) {
    const ex = this._activeSession?.exercises[exIdx];
    const st = ex?.sets[stIdx];
    if (!st) return;
    st.done = !st.done;
    if (st.done) {
      this.startRestTimer(ex.restSec || 60);
    }
    App.renderCurrentPage();
  },
  addActiveSet(exIdx) {
    const ex = this._activeSession?.exercises[exIdx];
    if (!ex) return;
    const last = ex.sets[ex.sets.length - 1] || { weight: 0, reps: 10 };
    ex.sets.push({ weight: last.weight, reps: last.reps, done: false });
    App.renderCurrentPage();
  },
  addActiveExercise() {
    if (!this._activeSession) return;
    this._activeSession.exercises.push({
      name: `Exercício ${this._activeSession.exercises.length + 1}`,
      sets: [{ weight: 0, reps: 10, done: false }, { weight: 0, reps: 10, done: false }]
    });
    App.renderCurrentPage();
  },
  cancelActiveSession() {
    Utils.confirm('Descartar este treino em andamento?', () => {
      clearInterval(this._elapsedTimer);
      clearInterval(this._restTimer);
      this._activeSession = null;
      this._restRemaining = 0;
      App.renderCurrentPage();
    });
  },
  finishActiveSession() {
    if (!this._activeSession) return;
    const durationMin = Math.max(1, Math.round((Date.now() - this._activeSession.startedAt) / 60000));
    Store.workouts.saveSession({
      planId: this._activeSession.planId,
      name: this._activeSession.name,
      date: Utils.today(),
      durationMin,
      exercises: this._activeSession.exercises
    });
    clearInterval(this._elapsedTimer);
    clearInterval(this._restTimer);
    this._activeSession = null;
    this._restRemaining = 0;
    Utils.toast('Treino salvo! Cargas atualizadas.', 'success');
    WorkoutAwards.checkAndCelebrate('gym');
    App.renderCurrentPage();
  },

  seedStarterPlans() {
    const starters = [
      {
        split: 'TREINO A',
        days: [1, 4],
        name: 'Peito, Ombro & Tríceps',
        exercises: [
          { name: 'Supino Reto Barra', sets: 4, reps: '8-10', weight: 20 },
          { name: 'Supino Inclinado Halter', sets: 3, reps: '10-12', weight: 16 },
          { name: 'Desenvolvimento Halteres', sets: 3, reps: '10', weight: 14 },
          { name: 'Elevação Lateral', sets: 4, reps: '12-15', weight: 8 },
          { name: 'Tríceps Corda Polia', sets: 3, reps: '12', weight: 25 }
        ]
      },
      {
        split: 'TREINO B',
        days: [2, 5],
        name: 'Costas & Bíceps',
        exercises: [
          { name: 'Puxada Frente Aberta', sets: 4, reps: '10', weight: 45 },
          { name: 'Remada Curvada Barra', sets: 4, reps: '8-10', weight: 30 },
          { name: 'Remada Baixa Triângulo', sets: 3, reps: '12', weight: 40 },
          { name: 'Rosca Direta Barra W', sets: 3, reps: '10-12', weight: 12 }
        ]
      },
      {
        split: 'TREINO C',
        days: [3, 6],
        name: 'Pernas & Core',
        exercises: [
          { name: 'Agachamento Livre', sets: 4, reps: '8-10', weight: 40 },
          { name: 'Leg Press 45°', sets: 4, reps: '12', weight: 120 },
          { name: 'Cadeira Extensora', sets: 3, reps: '12-15', weight: 45 },
          { name: 'Mesa Flexora', sets: 3, reps: '12', weight: 35 }
        ]
      }
    ];
    starters.forEach(p => Store.workouts.savePlan(p));
    Utils.toast('Fichas A/B/C criadas com dias da semana!', 'success');
    App.renderCurrentPage();
  },

  openPlanModal(editId = null, prefillExercises = null) {
    document.getElementById('wk-plan-modal')?.remove();
    const plan = editId ? Store.workouts.getPlans().find(p => p.id === editId) : null;
    const selDays = new Set(plan && Array.isArray(plan.days) ? plan.days : [this._selectedDay]);
    const exList = prefillExercises || ((plan && plan.exercises && plan.exercises.length)
      ? plan.exercises
      : [{ name: '', sets: 3, reps: '10', weight: 0 }]);

    const modal = document.createElement('div');
    modal.id = 'wk-plan-modal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
      <div class="modal" style="max-width:540px;">
        <div class="modal-header">
          <h3 class="modal-title">${plan ? 'Editar Ficha' : 'Nova Ficha de Treino'}</h3>
          <button class="modal-close" onclick="document.getElementById('wk-plan-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body" style="max-height:74vh;overflow-y:auto;">
          <input type="hidden" id="wkp-id" value="${plan ? plan.id : ''}">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Divisão</label>
              <input type="text" id="wkp-split" class="form-input" placeholder="Treino A" value="${this._esc(plan ? plan.split : 'TREINO A')}">
            </div>
            <div class="form-group">
              <label class="form-label">Nome da Ficha</label>
              <input type="text" id="wkp-name" class="form-input" placeholder="Ex: Peito & Tríceps" value="${this._esc(plan ? plan.name : '')}">
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Dias da Semana</label>
            <div class="kh-chip-row" id="wkp-days-chips">
              ${this.WEEK_DAYS.map(d => `
                <button type="button" class="kh-chip wkp-day-chip ${selDays.has(d.id) ? 'active' : ''}" data-day="${d.id}" onclick="this.classList.toggle('active')">${d.short}</button>
              `).join('')}
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
              <label class="form-label" style="margin:0;">Exercícios</label>
              <div style="display:flex;gap:12px;">
                <button type="button" class="kh-tx-add-card-link" onclick="Workouts.openExerciseModelsModal(true)">+ Dos Modelos</button>
                <button type="button" class="kh-tx-add-card-link" onclick="Workouts.appendPlanExRow()">+ Em branco</button>
              </div>
            </div>
            <div id="wkp-ex-rows" style="display:flex;flex-direction:column;gap:8px;">
              ${exList.map(ex => this._planExRowHtml(ex)).join('')}
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" onclick="document.getElementById('wk-plan-modal')?.remove()">Cancelar</button>
          <button class="btn btn-primary" onclick="Workouts.savePlanFromModal()">Salvar Ficha</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  _planExRowHtml(ex = {}) {
    return `
      <div class="kh-wkp-ex-row">
        <input type="text" class="form-input wkp-ex-name" placeholder="Exercício" value="${this._esc(ex.name || '')}">
        <input type="number" class="form-input wkp-ex-sets" placeholder="Sér" min="1" value="${ex.sets || 3}" title="Séries">
        <input type="text" class="form-input wkp-ex-reps" placeholder="Reps" value="${this._esc(ex.reps || '10')}" title="Repetições">
        <input type="number" class="form-input wkp-ex-rest" placeholder="Pausa(s)" step="15" min="15" value="${ex.restSec || 60}" title="Tempo de pausa em segundos">
        <input type="number" class="form-input wkp-ex-weight" placeholder="kg" step="0.5" min="0" value="${ex.weight || 0}" title="Carga kg">
        <button type="button" class="kh-bank-btn" onclick="this.parentElement.remove()" title="Remover">${Utils.icons.trash}</button>
      </div>
    `;
  },

  appendPlanExRow() {
    const box = document.getElementById('wkp-ex-rows');
    if (box) box.insertAdjacentHTML('beforeend', this._planExRowHtml());
  },

  savePlanFromModal() {
    const id = document.getElementById('wkp-id')?.value || '';
    const split = (document.getElementById('wkp-split')?.value || 'TREINO').trim();
    const name = (document.getElementById('wkp-name')?.value || '').trim();
    if (!name) { Utils.toast('Informe o nome da ficha.', 'warning'); return; }
    const days = Array.from(document.querySelectorAll('#wkp-days-chips .wkp-day-chip.active')).map(el => parseInt(el.dataset.day, 10));
    const exercises = [];
    document.querySelectorAll('#wkp-ex-rows .kh-wkp-ex-row').forEach(row => {
      const exName = (row.querySelector('.wkp-ex-name')?.value || '').trim();
      if (!exName) return;
      exercises.push({
        name: exName,
        sets: parseInt(row.querySelector('.wkp-ex-sets')?.value, 10) || 3,
        reps: (row.querySelector('.wkp-ex-reps')?.value || '10').trim(),
        restSec: parseInt(row.querySelector('.wkp-ex-rest')?.value, 10) || 60,
        weight: parseFloat(row.querySelector('.wkp-ex-weight')?.value) || 0
      });
    });
    if (exercises.length === 0) { Utils.toast('Adicione ao menos 1 exercício.', 'warning'); return; }
    Store.workouts.savePlan({ id: id || undefined, split, name, days, exercises });
    document.getElementById('wk-plan-modal')?.remove();
    Utils.toast('Ficha salva!', 'success');
    App.renderCurrentPage();
  },

  deletePlan(id) {
    Utils.confirm('Remover esta ficha de treino?', () => {
      Store.workouts.deletePlan(id);
      App.renderCurrentPage();
    });
  },

  deleteSession(id) {
    Utils.confirm('Excluir este registro de treino?', () => {
      Store.workouts.deleteSession(id);
      App.renderCurrentPage();
    });
  },

  selectPrExercise(name) {
    this._selectedPrExercise = name;
    App.renderCurrentPage();
  },

  _initPrChart() {
    const canvas = document.getElementById('wk-pr-chart');
    if (!canvas || typeof Chart === 'undefined' || !this._selectedPrExercise) return;
    const hist = Store.workouts.getExerciseHistory(this._selectedPrExercise);
    if (!hist.length) return;
    new Chart(canvas, {
      type: 'line',
      data: {
        labels: hist.map(h => Utils.formatDate(h.date)),
        datasets: [{
          label: `${this._selectedPrExercise} (kg)`,
          data: hist.map(h => h.weight),
          borderColor: '#a855f7',
          backgroundColor: 'rgba(168,85,247,0.16)',
          fill: true,
          tension: 0.32,
          pointRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#94a3b8', callback: v => `${v}kg` } }
        }
      }
    });
  },

  // ============================================
  // 2) CORRIDA & STRAVA (MAPA GPS INTEGRADO + LIVE TRACKER)
  // ============================================
  _renderRun() {
    const runs = [...Store.runs.getAll()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const totalKm = runs.reduce((s, r) => s + (Number(r.distanceKm) || 0), 0);
    const totalSec = runs.reduce((s, r) => s + (Number(r.durationSec) || 0), 0);
    const avgPace = totalKm > 0 ? totalSec / totalKm : 0;
    const avgSpeed = (totalKm > 0 && totalSec > 0) ? (totalKm / (totalSec / 3600)) : 0;
    const connected = StravaBridge.isConnected();
    const sCfg = StravaBridge.getConfig();
    const sTok = StravaBridge.getTokenData();
    const athleteName = sTok?.athlete ? `${sTok.athlete.firstname || ''} ${sTok.athlete.lastname || ''}`.trim() : '';

    const live = this._liveRun;
    const liveSec = live ? this._getLiveElapsedSec() : 0;
    const liveDist = live ? live.distanceKm : 0;
    const livePace = liveDist > 0.02 ? (liveSec / liveDist) : 0;
    const liveSpeed = live ? live.currentSpeedKmh : 0;

    return `
      <div class="kh-telemetry-bar stagger">
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Distância Total</span>${Utils.icon('trendUp')}</div>
          <div class="kh-telemetry-val" style="color:#fc5200;">${totalKm.toFixed(1)} km</div>
          <div class="kh-telemetry-sub">${runs.length} corridas registradas</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Pace Médio</span>${Utils.icon('timer')}</div>
          <div class="kh-telemetry-val">${this._fmtPace(avgPace)}</div>
          <div class="kh-telemetry-sub">Ritmo por quilômetro</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Velocidade Média</span>${Utils.icon('zap')}</div>
          <div class="kh-telemetry-val" style="color:#34d399;">${avgSpeed.toFixed(1)} km/h</div>
          <div class="kh-telemetry-sub">Desempenho em pista</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Tempo Total</span>${Utils.icon('flame')}</div>
          <div class="kh-telemetry-val" style="color:#38bdf8;">${this._fmtDuration(totalSec)}</div>
          <div class="kh-telemetry-sub">Acumulado em corridas</div>
        </div>
      </div>

      <!-- Mapa GPS Estilo Strava + Rastreador ao Vivo -->
      <div class="card card-degrade-escuro kh-run-map-card" style="margin-bottom: var(--space-5);">
        <div class="kh-run-map-head">
          <div>
            <div class="kh-medals-kicker" style="color:#fb923c;">RASTREADOR GPS & MAPA DE ROTAS</div>
            <h3 class="card-title" style="margin-top:2px;">${live ? (live.pausedAt ? 'Corrida Pausada' : 'Gravando Corrida ao Vivo...') : 'Mapa de Percursos (Korhaven + Strava)'}</h3>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${!live ? `
              <button type="button" class="btn btn-primary btn-sm" style="background:#fc5200;border-color:#fc5200;" onclick="Workouts.startLiveRun()">Iniciar Corrida GPS</button>
            ` : `
              <button type="button" class="btn btn-secondary btn-sm" onclick="Workouts.togglePauseLiveRun()">${live.pausedAt ? 'Retomar' : 'Pausar'}</button>
              <button type="button" class="btn btn-primary btn-sm" style="background:#10b981;border-color:#10b981;" onclick="Workouts.finishLiveRun()">Finalizar Corrida</button>
            `}
          </div>
        </div>

        <div class="kh-run-map-wrap">
          <div id="wk-run-map" class="kh-run-map-canvas"></div>
          <div class="kh-run-hud">
            <div class="kh-run-hud-item"><span>Tempo</span><strong id="wk-live-time">${this._fmtDuration(liveSec)}</strong></div>
            <div class="kh-run-hud-item"><span>Distância</span><strong id="wk-live-dist" style="color:#fb923c;">${liveDist.toFixed(2)} km</strong></div>
            <div class="kh-run-hud-item"><span>Pace</span><strong id="wk-live-pace">${this._fmtPace(livePace)}</strong></div>
            <div class="kh-run-hud-item"><span>Velocidade</span><strong id="wk-live-speed" style="color:#34d399;">${liveSpeed.toFixed(1)} km/h</strong></div>
          </div>
        </div>
      </div>

      <!-- Strava Connect Card -->
      <div class="card kh-strava-card" style="margin-bottom: var(--space-5);">
        <div class="kh-strava-head">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="kh-strava-logo-badge">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/></svg>
            </div>
            <div>
              <h3 class="card-title" style="margin:0;">Integração Strava</h3>
              <p style="font-size:0.76rem;color:var(--text-muted);margin:2px 0 0;">
                ${connected
                  ? `Conectado${athleteName ? ` como ${this._esc(athleteName)}` : ''}${sCfg.lastSyncAt ? ` · Última sync: ${Utils.formatDate(sCfg.lastSyncAt.slice(0, 10))}` : ''}`
                  : 'Conecte sua conta Strava para puxar rotas no mapa, pace, velocidade e batimentos automaticamente'}
              </p>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${connected ? `
              <button type="button" class="btn btn-primary btn-sm" style="background:#fc5200;border-color:#fc5200;" onclick="StravaBridge.syncActivities()">Sincronizar Corridas</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="StravaBridge.disconnect()">Desconectar</button>
            ` : `
              <button type="button" class="btn btn-primary btn-sm" style="background:#fc5200;border-color:#fc5200;" onclick="Workouts.openStravaModal()">Conectar Strava</button>
            `}
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Quilometragem Recente</h3>
              <p class="kh-chart-sub">Últimas corridas registradas (km)</p>
            </div>
          </div>
          ${runs.length > 0 ? `
            <div class="chart-container" style="height:220px;"><canvas id="wk-run-chart"></canvas></div>
          ` : `
            <div class="kh-empty-box" style="padding:34px 16px;">
              <p style="font-size:0.82rem;color:var(--text-muted);">Inicie uma corrida GPS acima, conecte o Strava ou registre manualmente para ver sua evolução.</p>
            </div>
          `}
        </div>

        <div class="card card-degrade-escuro">
          <div class="card-header">
            <h3 class="card-title">Corridas Registradas</h3>
          </div>
          <div class="kh-recent-tx-list">
            ${runs.length > 0 ? runs.slice(0, 10).map(r => `
              <div class="kh-tx-row ${this._focusedRunId === r.id ? 'is-focused' : ''}" style="cursor:pointer;" onclick="Workouts.focusRunOnMap('${r.id}')">
                <div class="kh-tx-icon ${r.source === 'strava' ? 'kh-run-strava-ic' : 'income'}" style="--tx-c:#fc5200;">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="4" r="2"/><path d="M15.5 7.5 12 10l-3-1-2 3 3 2 2-1.5 2 3.5-3 4h2.5l3-4.5 2-4.5 2.5 1.5"/></svg>
                </div>
                <div class="kh-tx-info">
                  <div class="kh-tx-name">
                    ${this._esc(r.name || 'Corrida')}
                    <span class="kh-tx-store-pill" style="${r.source === 'strava' ? 'color:#fdba74;border-color:rgba(252,82,0,0.4);background:rgba(252,82,0,0.12);' : ''}">${r.source === 'strava' ? 'Strava' : (r.source === 'gps' ? 'GPS' : 'Manual')}</span>
                  </div>
                  <div class="kh-tx-meta">
                    <span>${Utils.formatDate(r.date)}</span>
                    <span>· ${this._fmtDuration(r.durationSec)}</span>
                    <span>· ${this._fmtPace(r.paceSecPerKm)}</span>
                    ${r.avgSpeedKmh ? `<span>· ${Number(r.avgSpeedKmh).toFixed(1)} km/h</span>` : ''}
                    ${r.locationName ? `<span>· ${this._esc(r.locationName)}</span>` : ''}
                  </div>
                </div>
                <div class="kh-tx-amount income" style="color:#fb923c;">${Number(r.distanceKm).toFixed(2)} km</div>
                <button type="button" class="kh-bank-btn" onclick="event.stopPropagation(); Workouts.deleteRun('${r.id}')" title="Excluir">${Utils.icons.trash}</button>
              </div>
            `).join('') : `
              <div class="kh-empty-box" style="padding:28px 12px;">
                <p style="font-size:0.82rem;color:var(--text-muted);">Nenhuma corrida ainda. Use o GPS ao vivo, conecte o Strava ou registre manualmente.</p>
              </div>
            `}
          </div>
        </div>

        ${Array.isArray(prof.assessmentLog) && prof.assessmentLog.length > 0 ? `
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">📉 Histórico de Evolução Corporal</h3>
              <span class="badge badge-ghost">${prof.assessmentLog.length} registro(s)</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${[...prof.assessmentLog].reverse().map(ev => `
                <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); font-size:0.84rem;">
                  <div>
                    <strong>${fmtDate(ev.date)}</strong>
                    ${ev.note ? `<span style="color:var(--text-muted); margin-left:6px;">• ${this._esc(ev.note)}</span>` : ''}
                  </div>
                  <div style="display:flex; gap:12px; flex-wrap:wrap;">
                    <span>Peso: <strong>${Number(ev.weightKg).toFixed(2)} kg</strong></span>
                    <span>Gordura: <strong style="color:var(--accent-hover);">${Number(ev.bfPct).toFixed(2)}%</strong> (${Number(ev.fatKg).toFixed(2)} kg)</span>
                    <span>Magra: <strong>${Number(ev.leanKg).toFixed(2)} kg</strong></span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  _getLiveElapsedSec() {
    if (!this._liveRun) return 0;
    const end = this._liveRun.pausedAt || Date.now();
    return Math.max(0, Math.floor((end - this._liveRun.startedAt - this._liveRun.pausedMs) / 1000));
  },

  startLiveRun() {
    if (!navigator.geolocation) {
      Utils.toast('GPS não disponível neste navegador.', 'warning');
      return;
    }
    this._liveRun = {
      startedAt: Date.now(),
      pausedMs: 0,
      pausedAt: null,
      coords: [],
      distanceKm: 0,
      currentSpeedKmh: 0,
      watchId: null,
      timerId: null
    };
    this._liveRun.watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const live = this._liveRun;
        if (!live || live.pausedAt) return;
        const pt = [pos.coords.latitude, pos.coords.longitude];
        if (live.coords.length > 0) {
          const prev = live.coords[live.coords.length - 1];
          const segKm = this._haversineKm(prev, pt);
          if (segKm >= 0.004 && segKm < 0.5) {
            live.distanceKm += segKm;
            live.coords.push(pt);
          }
        } else {
          live.coords.push(pt);
        }
        if (typeof pos.coords.speed === 'number' && pos.coords.speed >= 0) {
          live.currentSpeedKmh = Math.round(pos.coords.speed * 3.6 * 10) / 10;
        } else {
          const sec = this._getLiveElapsedSec();
          live.currentSpeedKmh = sec > 5 ? Math.round((live.distanceKm / (sec / 3600)) * 10) / 10 : 0;
        }
        this._updateLiveRunUI();
      },
      () => Utils.toast('Ative a localização (GPS) para registrar a rota no mapa.', 'warning'),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
    this._liveRun.timerId = setInterval(() => this._updateLiveRunUI(), 1000);
    App.renderCurrentPage();
  },

  _updateLiveRunUI() {
    const live = this._liveRun;
    if (!live) return;
    const sec = this._getLiveElapsedSec();
    const tEl = document.getElementById('wk-live-time');
    const dEl = document.getElementById('wk-live-dist');
    const pEl = document.getElementById('wk-live-pace');
    const sEl = document.getElementById('wk-live-speed');
    if (tEl) tEl.textContent = this._fmtDuration(sec);
    if (dEl) dEl.textContent = `${live.distanceKm.toFixed(2)} km`;
    if (pEl) pEl.textContent = this._fmtPace(live.distanceKm > 0.02 ? (sec / live.distanceKm) : 0);
    if (sEl) sEl.textContent = `${(live.currentSpeedKmh || 0).toFixed(1)} km/h`;
    this._drawRunsOnMap();
  },

  togglePauseLiveRun() {
    const live = this._liveRun;
    if (!live) return;
    if (live.pausedAt) {
      live.pausedMs += (Date.now() - live.pausedAt);
      live.pausedAt = null;
    } else {
      live.pausedAt = Date.now();
    }
    App.renderCurrentPage();
  },

  finishLiveRun() {
    const live = this._liveRun;
    if (!live) return;
    if (live.watchId !== null) navigator.geolocation.clearWatch(live.watchId);
    clearInterval(live.timerId);
    const sec = Math.max(10, this._getLiveElapsedSec());
    const dist = Math.max(0.05, Math.round(live.distanceKm * 100) / 100);
    this._liveRun = null;

    Store.runs.save({
      name: 'Corrida GPS',
      distanceKm: dist,
      durationSec: sec,
      date: Utils.today(),
      routeCoords: live.coords,
      source: 'gps'
    });
    Utils.toast(`Corrida salva: ${dist.toFixed(2)} km em ${this._fmtDuration(sec)}!`, 'success');
    WorkoutAwards.checkAndCelebrate('run');
    App.renderCurrentPage();
  },

  _initRunMap() {
    const el = document.getElementById('wk-run-map');
    if (!el || typeof L === 'undefined') return;
    if (this._runMap) {
      try { this._runMap.remove(); } catch (e) {}
      this._runMap = null;
    }
    const map = L.map(el, { zoomControl: true, attributionControl: false }).setView([-15.793889, -47.882778], 4);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(map);
    this._runMap = map;
    this._runLayerGroup = L.layerGroup().addTo(map);
    this._drawRunsOnMap(true);
    setTimeout(() => map.invalidateSize(), 120);
  },

  _drawRunsOnMap(autoFit = false) {
    if (!this._runMap || !this._runLayerGroup || typeof L === 'undefined') return;
    this._runLayerGroup.clearLayers();
    const bounds = [];

    if (this._liveRun && this._liveRun.coords.length > 0) {
      const coords = this._liveRun.coords;
      L.polyline(coords, { color: '#fc5200', weight: 5, opacity: 0.95 }).addTo(this._runLayerGroup);
      const last = coords[coords.length - 1];
      L.circleMarker(last, { radius: 7, color: '#fff', weight: 2, fillColor: '#fc5200', fillOpacity: 1 }).addTo(this._runLayerGroup);
      this._runMap.setView(last, 16);
      return;
    }

    const runs = Store.runs.getAll();
    const focusRun = this._focusedRunId ? runs.find(r => r.id === this._focusedRunId) : null;
    const listToDraw = focusRun ? [focusRun] : runs.slice(-8);

    listToDraw.forEach(r => {
      if (!Array.isArray(r.routeCoords) || r.routeCoords.length === 0) return;
      if (r.routeCoords.length > 1) {
        L.polyline(r.routeCoords, { color: '#fc5200', weight: 4, opacity: 0.9 }).addTo(this._runLayerGroup);
        r.routeCoords.forEach(pt => bounds.push(pt));
      } else {
        const pt = r.routeCoords[0];
        L.circleMarker(pt, { radius: 7, color: '#fff', weight: 2, fillColor: '#fc5200', fillOpacity: 0.95 })
          .bindPopup(`<strong>${this._esc(r.name)}</strong><br>${r.distanceKm} km`)
          .addTo(this._runLayerGroup);
        bounds.push(pt);
      }
    });

    if (autoFit && bounds.length > 0) {
      this._runMap.fitBounds(bounds, { padding: [26, 26], maxZoom: 15 });
    } else if (autoFit && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (this._runMap) this._runMap.setView([pos.coords.latitude, pos.coords.longitude], 14); },
        () => {}
      );
    }
  },

  focusRunOnMap(runId) {
    this._focusedRunId = (this._focusedRunId === runId) ? null : runId;
    this._drawRunsOnMap(true);
  },

  _initRunChart() {
    const canvas = document.getElementById('wk-run-chart');
    if (!canvas || typeof Chart === 'undefined') return;
    const runs = [...Store.runs.getAll()].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).slice(-12);
    if (!runs.length) return;
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: runs.map(r => Utils.formatDate(r.date)),
        datasets: [{
          label: 'Distância (km)',
          data: runs.map(r => r.distanceKm),
          backgroundColor: 'rgba(252, 82, 0, 0.72)',
          borderColor: '#fc5200',
          borderWidth: 1,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#94a3b8', callback: v => `${v}km` } }
        }
      }
    });
  },

  openStravaModal() {
    document.getElementById('wk-strava-modal')?.remove();
    const cfg = StravaBridge.getConfig();
    const domain = window.location.hostname || 'wevertonwr.github.io';
    const modal = document.createElement('div');
    modal.id = 'wk-strava-modal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
      <div class="modal" style="max-width:460px;">
        <div class="modal-header">
          <h3 class="modal-title">Conectar ao Strava</h3>
          <button class="modal-close" onclick="document.getElementById('wk-strava-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body">
          <div style="font-size:0.78rem;color:var(--text-secondary);line-height:1.5;margin-bottom:14px;padding:10px 12px;border-radius:10px;background:rgba(252,82,0,0.08);border:1px solid rgba(252,82,0,0.28);">
            1. Crie seu app grátis em <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener" style="color:#fdba74;font-weight:700;">strava.com/settings/api</a><br>
            2. Em <strong>Authorization Callback Domain</strong>, coloque exatamente: <code style="color:#fff;">${this._esc(domain)}</code><br>
            3. Cole seu Client ID e Client Secret abaixo e clique em Conectar.
          </div>
          <div class="form-group">
            <label class="form-label">Client ID do Strava</label>
            <input type="text" id="st-client-id" class="form-input" placeholder="Ex: 145920" value="${this._esc(cfg.clientId || '')}">
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Client Secret do Strava</label>
            <input type="password" id="st-client-secret" class="form-input" placeholder="Cole o Client Secret" value="${this._esc(cfg.clientSecret || '')}">
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" onclick="document.getElementById('wk-strava-modal')?.remove()">Cancelar</button>
          <button class="btn btn-primary" style="background:#fc5200;border-color:#fc5200;" onclick="StravaBridge.startAuth(document.getElementById('st-client-id').value, document.getElementById('st-client-secret').value)">Autorizar no Strava</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  openRunModal() {
    document.getElementById('wk-run-modal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'wk-run-modal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
      <div class="modal" style="max-width:460px;">
        <div class="modal-header">
          <h3 class="modal-title">Registrar Corrida</h3>
          <button class="modal-close" onclick="document.getElementById('wk-run-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">Nome / Percurso</label>
            <input type="text" id="run-name" class="form-input" placeholder="Ex: Corrida matinal no parque">
          </div>
          <div class="form-group">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <label class="form-label" style="margin:0;">Local da Corrida</label>
              <button type="button" class="kh-tx-add-card-link" onclick="Workouts.captureRunPin()">Usar GPS atual</button>
            </div>
            <input type="text" id="run-loc" class="form-input" placeholder="Ex: Parque Ibirapuera, Orla...">
            <input type="hidden" id="run-latlng" value="">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Distância (km)</label>
              <input type="number" id="run-dist" class="form-input" step="0.01" min="0.1" placeholder="5.00">
            </div>
            <div class="form-group">
              <label class="form-label">Duração (minutos)</label>
              <input type="number" id="run-min" class="form-input" step="1" min="1" placeholder="30">
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Data</label>
              <input type="date" id="run-date" class="form-input" value="${Utils.today()}">
            </div>
            <div class="form-group">
              <label class="form-label">Elevação (m, opcional)</label>
              <input type="number" id="run-elev" class="form-input" min="0" placeholder="0">
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" onclick="document.getElementById('wk-run-modal')?.remove()">Cancelar</button>
          <button class="btn btn-primary" onclick="Workouts.saveRunFromModal()">Salvar Corrida</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  captureRunPin() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const el = document.getElementById('run-latlng');
        if (el) el.value = JSON.stringify([pos.coords.latitude, pos.coords.longitude]);
        Utils.toast('Localização GPS capturada para o mapa!', 'success');
      },
      () => Utils.toast('Não foi possível obter sua localização.', 'warning')
    );
  },

  saveRunFromModal() {
    const name = (document.getElementById('run-name')?.value || 'Corrida').trim();
    const locationName = (document.getElementById('run-loc')?.value || '').trim();
    const distanceKm = parseFloat(document.getElementById('run-dist')?.value) || 0;
    const mins = parseFloat(document.getElementById('run-min')?.value) || 0;
    const date = document.getElementById('run-date')?.value || Utils.today();
    const elevationM = parseInt(document.getElementById('run-elev')?.value, 10) || 0;
    let routeCoords = [];
    try {
      const rawPin = document.getElementById('run-latlng')?.value;
      if (rawPin) routeCoords = [JSON.parse(rawPin)];
    } catch (e) {}

    if (distanceKm <= 0 || mins <= 0) {
      Utils.toast('Informe distância e duração válidas.', 'warning');
      return;
    }
    Store.runs.save({
      name,
      locationName,
      distanceKm,
      durationSec: Math.round(mins * 60),
      date,
      elevationM,
      routeCoords,
      source: 'manual'
    });
    document.getElementById('wk-run-modal')?.remove();
    Utils.toast('Corrida registrada!', 'success');
    WorkoutAwards.checkAndCelebrate('run');
    App.renderCurrentPage();
  },

  deleteRun(id) {
    Utils.confirm('Remover esta corrida?', () => {
      Store.runs.delete(id);
      App.renderCurrentPage();
    });
  },

  // ============================================
  // 3) MEDALHAS (CORRIDA + ACADEMIA)
  // ============================================
  _renderMedals() {
    const totalKm = Store.runs.getAll().reduce((s, r) => s + (Number(r.distanceKm) || 0), 0);
    const totalGym = Store.workouts.getSessions().length;

    const renderSection = (title, subtitle, tiers, currentVal, kind) => `
      <div class="card card-degrade-escuro" style="margin-bottom: var(--space-5);">
        <div class="card-header">
          <div>
            <h3 class="card-title">${title}</h3>
            <p style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">${subtitle}</p>
          </div>
          <span class="kh-pill-count">${tiers.filter(t => currentVal >= t.target).length}/${tiers.length}</span>
        </div>
        <div class="kh-medals-grid">
          ${tiers.map(t => {
            const unlocked = currentVal >= t.target;
            const pct = Math.min(100, Math.round((currentVal / t.target) * 100));
            return `
              <div class="kh-medal-card ${unlocked ? 'is-unlocked' : 'is-locked'}" style="--medal-accent:${t.accent};" onclick="${unlocked ? `WorkoutAwards.showCelebration('${t.key}', '${kind}')` : ''}">
                <div class="kh-medal-head">
                  <span class="kh-medal-tier">${t.tier} · ${t.short}</span>
                  <span class="kh-medal-state">${unlocked ? 'CONQUISTADA' : `${pct}%`}</span>
                </div>
                <div class="kh-medal-art-wrap" style="width:110px;height:110px;margin:6px auto;">
                  ${WorkoutAwards.getMedalArt(t, kind, !unlocked)}
                </div>
                <div class="kh-medal-name">${t.name}</div>
                <div class="kh-medal-lore">${t.lore}</div>
                <div class="kh-medal-progress-box">
                  <div class="kh-medal-progress-top">
                    <span>${kind === 'run' ? `${currentVal.toFixed(1)} / ${t.target} km` : `${currentVal} / ${t.target} treinos`}</span>
                  </div>
                  <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${pct}%;"></div></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    return `
      ${renderSection('Medalhas de Corrida (50 km → 2.500 km)', 'Soma automática de corridas GPS, manuais e do Strava', WorkoutAwards.RUN_TIERS, totalKm, 'run')}
      ${renderSection('Medalhas de Academia (10 → 500 treinos)', 'Sessões de treino concluídas no Korhaven', WorkoutAwards.GYM_TIERS, totalGym, 'gym')}
    `;
  },

  // ============================================
  // 3B) AVALIAÇÃO FÍSICA (POLLOCK 7 DOBRAS + PERIMETRIA + GRÁFICOS)
  // ============================================
  _getDefaultMfitAssessment() {
    return {
      date: '2026-12-23',
      nextDate: '2027-03-23',
      weightKg: 121.65,
      heightCm: 186,
      age: 19,
      targetBfPct: 14,
      // Perimetria (cm)
      ombros: 132.8,
      torax: 114.4,
      abdomen: 108.7,
      cintura: 106,
      quadril: 120,
      bracoE: 35.2,
      bracoD: 34.5,
      coxaE: 64.2,
      coxaD: 67.5,
      pernaE: 42.4,
      pernaD: 43.7,
      // Antropometria — Pollock 1984 (7 Dobras, mm)
      tricipital: 21,
      subescapular: 26,
      supraIliaca: 31,
      peitoral: 30,
      axilarMedia: 25,
      abdominal: 64,
      coxa: 26
    };
  },

  _getAssessment() {
    const prof = (typeof Store !== 'undefined' && Store.workouts?.getProfile) ? Store.workouts.getProfile() : {};
    if (prof.assessment && typeof prof.assessment === 'object') {
      return { ...this._getDefaultMfitAssessment(), ...prof.assessment };
    }
    return this._getDefaultMfitAssessment();
  },

  _computeAssessmentStats(a, sex = 'M') {
    const w = Number(a.weightKg) || 0;
    const hCm = Number(a.heightCm) || 0;
    const hM = hCm / 100;
    const age = Math.min(90, Math.max(12, Number(a.age) || 19));
    const targetBf = Math.min(45, Math.max(5, Number(a.targetBfPct) || 14));

    const folds = [
      { key: 'abdominal', label: 'Abdominal', val: Number(a.abdominal) || 0 },
      { key: 'supraIliaca', label: 'Supra-Ilíaca', val: Number(a.supraIliaca) || 0 },
      { key: 'peitoral', label: 'Peitoral', val: Number(a.peitoral) || 0 },
      { key: 'subescapular', label: 'Subescapular', val: Number(a.subescapular) || 0 },
      { key: 'coxa', label: 'Coxa', val: Number(a.coxa) || 0 },
      { key: 'axilarMedia', label: 'Axilar Média', val: Number(a.axilarMedia) || 0 },
      { key: 'tricipital', label: 'Tricipital', val: Number(a.tricipital) || 0 }
    ];
    const somaDobras = Math.round(folds.reduce((s, f) => s + f.val, 0) * 10) / 10;

    const perimKeys = ['ombros', 'torax', 'abdomen', 'cintura', 'quadril', 'bracoE', 'bracoD', 'coxaE', 'coxaD', 'pernaE', 'pernaD'];
    const somaPerimetria = Math.round(perimKeys.reduce((s, k) => s + (Number(a[k]) || 0), 0) * 10) / 10;

    // Pollock 1984 (7 Dobras) + Siri
    let density = 1;
    if (somaDobras > 0) {
      density = sex === 'F'
        ? 1.097 - 0.00046971 * somaDobras + 0.00000056 * somaDobras * somaDobras - 0.00012828 * age
        : 1.112 - 0.00043499 * somaDobras + 0.00000055 * somaDobras * somaDobras - 0.00028826 * age;
    }
    const bfPctFromFolds = somaDobras > 0 ? Math.max(3, Math.min(60, Math.round(((495 / density) - 450) * 100) / 100)) : 0;
    const hasManualComp = Number(a.manualFatKg) > 0 && Number(a.manualLeanKg) > 0;
    const fatKg = hasManualComp
      ? Math.round(Number(a.manualFatKg) * 100) / 100
      : (w > 0 && bfPctFromFolds > 0 ? Math.round((w * (bfPctFromFolds / 100)) * 100) / 100 : 0);
    const leanKg = hasManualComp
      ? Math.round(Number(a.manualLeanKg) * 100) / 100
      : (w > 0 && bfPctFromFolds > 0 ? Math.round((w - fatKg) * 100) / 100 : 0);
    const bfPct = hasManualComp && w > 0
      ? Math.max(3, Math.min(60, Math.round(((fatKg / w) * 100) * 100) / 100))
      : bfPctFromFolds;
    const leanPct = bfPct > 0 ? Math.round((100 - bfPct) * 100) / 100 : 0;

    const idealWeightKg = leanKg > 0 ? Math.round((leanKg / (1 - targetBf / 100)) * 100) / 100 : 0;
    const excessFatKg = w > 0 && idealWeightKg > 0 ? Math.max(0, Math.round((w - idealWeightKg) * 100) / 100) : 0;

    const imc = w > 0 && hM > 0 ? Math.round((w / (hM * hM)) * 10) / 10 : 0;
    let imcClass = '—';
    if (imc > 0) {
      if (imc < 18.5) imcClass = 'Abaixo do peso';
      else if (imc < 25) imcClass = 'Peso normal';
      else if (imc < 30) imcClass = 'Sobrepeso';
      else if (imc < 35) imcClass = 'Obesidade I';
      else if (imc < 40) imcClass = 'Obesidade II';
      else imcClass = 'Obesidade III';
    }

    const cintura = Number(a.cintura) || 0;
    const quadril = Number(a.quadril) || 0;
    const rcq = cintura > 0 && quadril > 0 ? Math.round((cintura / quadril) * 100) / 100 : 0;
    let rcqClass = '—';
    if (rcq > 0) {
      if (sex === 'F') rcqClass = rcq < 0.80 ? 'Baixo' : (rcq <= 0.85 ? 'Moderado' : 'Alto');
      else rcqClass = rcq < 0.90 ? 'Baixo' : (rcq <= 0.95 ? 'Moderado' : 'Alto');
    }

    const sortedFolds = [...folds].sort((x, y) => y.val - x.val);
    return {
      w, hCm, age, targetBf,
      somaDobras, somaPerimetria,
      bfPct, leanPct, fatKg, leanKg,
      idealWeightKg, excessFatKg,
      imc, imcClass, rcq, rcqClass,
      folds, sortedFolds
    };
  },

  _buildAssessmentPromptSummary(profile = {}) {
    const a = this._getAssessment();
    const sex = profile.sex === 'F' ? 'F' : 'M';
    const st = this._computeAssessmentStats(a, sex);
    const topFolds = st.sortedFolds.slice(0, 3).map(f => `${f.label}: ${f.val}mm`).join(', ');
    return [
      `AVALIAÇÃO FÍSICA (Pollock 1984 — 7 Dobras, ${a.date || 'atual'}):`,
      `- Peso: ${st.w} kg | Estatura: ${st.hCm} cm | Idade: ${st.age} anos | IMC: ${st.imc} (${st.imcClass}) | RCQ: ${st.rcq} (${st.rcqClass})`,
      `- Composição Corporal: Gordura ${st.bfPct}% (${st.fatKg} kg) | Massa Magra ${st.leanPct}% (${st.leanKg} kg) | Meta % Gordura: ${st.targetBf}% (Peso-alvo: ${st.idealWeightKg} kg | Excesso a perder: ${st.excessFatKg} kg)`,
      `- Maiores focos de gordura (7 dobras = ${st.somaDobras} mm): ${topFolds} (Tricipital ${a.tricipital}mm, Subescapular ${a.subescapular}mm, Supra-Ilíaca ${a.supraIliaca}mm, Peitoral ${a.peitoral}mm, Axilar Média ${a.axilarMedia}mm, Abdominal ${a.abdominal}mm, Coxa ${a.coxa}mm)`,
      `- Perimetria (soma ${st.somaPerimetria} cm): Ombros ${a.ombros}cm, Tórax ${a.torax}cm, Abdômen ${a.abdomen}cm, Cintura ${a.cintura}cm, Quadril ${a.quadril}cm, Braço E/D ${a.bracoE}/${a.bracoD}cm, Coxa E/D ${a.coxaE}/${a.coxaD}cm, Perna E/D ${a.pernaE}/${a.pernaD}cm.`
    ].join('\n');
  },

  _renderAssessment() {
    const prof = (typeof Store !== 'undefined' && Store.workouts?.getProfile) ? Store.workouts.getProfile() : {};
    const a = this._getAssessment();
    const sex = prof.sex === 'F' ? 'F' : 'M';
    const st = this._computeAssessmentStats(a, sex);
    const fmtDate = (iso) => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    };

    return `
      <div class="animate-fadeIn" style="display:flex; flex-direction:column; gap:var(--space-6);">
        <!-- Top KPIs -->
        <div class="kh-telemetry-bar stagger">
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>% de Gordura</span>${Utils.icon('zap')}</div>
            <div class="kh-telemetry-val" style="color: var(--accent-hover);">${st.bfPct.toFixed(2)}%</div>
            <div class="kh-telemetry-sub">Massa Magra: ${st.leanPct.toFixed(2)}%</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Massa Magra vs Gorda</span>${Utils.icon('activity')}</div>
            <div class="kh-telemetry-val">${st.leanKg.toFixed(2)} kg</div>
            <div class="kh-telemetry-sub">Gordura: ${st.fatKg.toFixed(2)} kg (${st.w} kg total)</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Excesso p/ Meta (${st.targetBf}%)</span>${Utils.icon('target')}</div>
            <div class="kh-telemetry-val" style="color: #fbbf24;">-${st.excessFatKg.toFixed(2)} kg</div>
            <div class="kh-telemetry-sub">Peso-alvo: ${st.idealWeightKg.toFixed(2)} kg</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>IMC & RCQ</span>${Utils.icon('barChart')}</div>
            <div class="kh-telemetry-val">${st.imc} <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600;">(${st.imcClass})</span></div>
            <div class="kh-telemetry-sub">RCQ: ${st.rcq} • ${st.rcqClass}</div>
          </div>
        </div>

        <!-- Gráficos estilo MFit (Tema Korhaven) -->
        <div class="grid-3" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--space-5);">
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">% de Gordura</h3>
              <span class="badge badge-accent">Pollock 7 Dobras</span>
            </div>
            <div style="height:220px; position:relative;"><canvas id="wk-ass-bf-chart"></canvas></div>
            <div style="display:flex; justify-content:space-around; margin-top:10px; font-size:0.82rem;">
              <span>🟣 Massa Magra: <strong>${st.leanPct.toFixed(2)}%</strong></span>
              <span>🔵 Gordura: <strong>${st.bfPct.toFixed(2)}%</strong></span>
            </div>
          </div>

          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Massa Magra x Massa Gorda</h3>
              <span class="badge badge-ghost">${st.w} kg</span>
            </div>
            <div style="height:220px; position:relative;"><canvas id="wk-ass-mass-chart"></canvas></div>
            <div style="display:flex; justify-content:space-around; margin-top:10px; font-size:0.82rem;">
              <span>Magra: <strong>${st.leanKg.toFixed(2)} kg</strong></span>
              <span>Gorda: <strong>${st.fatKg.toFixed(2)} kg</strong></span>
            </div>
          </div>

          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Onde focar (7 Dobras)</h3>
              <span class="badge badge-ghost">${st.somaDobras} mm</span>
            </div>
            <div style="height:220px; position:relative;"><canvas id="wk-ass-folds-chart"></canvas></div>
            <div style="margin-top:10px; font-size:0.78rem; color:var(--text-muted);">
              Maior foco atual: <strong style="color:#fbbf24;">${st.sortedFolds[0].label} (${st.sortedFolds[0].val} mm)</strong>
            </div>
          </div>
        </div>

        <!-- Insights + Ação para IA -->
        <div class="card card-degrade-azul" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px;">
          <div>
            <div style="font-size:0.8rem; font-weight:700; color:var(--accent-hover); margin-bottom:4px;">DIAGNÓSTICO CORPORAL & SIMETRIA</div>
            <p style="font-size:0.86rem; color:var(--text-secondary); margin:0;">
              Foco principal de gordura: <strong>${st.sortedFolds[0].label} (${st.sortedFolds[0].val} mm)</strong>, seguido de <strong>${st.sortedFolds[1].label} (${st.sortedFolds[1].val} mm)</strong> e <strong>${st.sortedFolds[2].label} (${st.sortedFolds[2].val} mm)</strong>.
              Simetria bilateral: Braço E ${a.bracoE} vs D ${a.bracoD} cm • Coxa E ${a.coxaE} vs D ${a.coxaD} cm • Perna E ${a.pernaE} vs D ${a.pernaD} cm.
            </p>
          </div>
          <button type="button" class="btn kh-coach-cta-btn" onclick="Workouts.useAssessmentInCoach()">
            ${Utils.icon('haven')} Montar Treino & Dieta c/ essa Avaliação
          </button>
        </div>

        <!-- Tabelas completas (Dados Gerais + Perimetria + Antropometria 7 Dobras) -->
        <div class="grid-2" style="gap: var(--space-5);">
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Perimetria (cm)</h3>
              <span class="badge badge-ghost">Soma: ${st.somaPerimetria} cm</span>
            </div>
            <div style="display:grid; grid-template-columns:1fr auto; gap:8px 16px; font-size:0.86rem;">
              ${[
                ['Ombros', `${a.ombros} cm`],
                ['Tórax', `${a.torax} cm`],
                ['Abdômen', `${a.abdomen} cm`],
                ['Cintura', `${a.cintura} cm`],
                ['Quadril', `${a.quadril} cm`],
                ['Braço Esquerdo / Direito', `${a.bracoE} / ${a.bracoD} cm`],
                ['Coxa Esquerda / Direita', `${a.coxaE} / ${a.coxaD} cm`],
                ['Perna Esquerda / Direita', `${a.pernaE} / ${a.pernaD} cm`]
              ].map(([k, v]) => `
                <div style="color:var(--text-muted); padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">${k}</div>
                <div style="font-weight:700; text-align:right; padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">${v}</div>
              `).join('')}
            </div>
          </div>

          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Antropometria & Resultados</h3>
              <span class="badge badge-ghost">Avaliação: ${fmtDate(a.date)}</span>
            </div>
            <div style="display:grid; grid-template-columns:1fr auto; gap:8px 16px; font-size:0.86rem;">
              ${[
                ['Tricipital', `${a.tricipital} mm`],
                ['Subescapular', `${a.subescapular} mm`],
                ['Supra-Ilíaca', `${a.supraIliaca} mm`],
                ['Peitoral', `${a.peitoral} mm`],
                ['Axilar Média', `${a.axilarMedia} mm`],
                ['Abdominal', `${a.abdominal} mm`],
                ['Coxa', `${a.coxa} mm`],
                ['Soma Antropometria', `${st.somaDobras} mm`],
                ['Estatura / Idade', `${a.heightCm} cm • ${a.age} anos`],
                ['Próxima Avaliação / Meta', `${fmtDate(a.nextDate)} • ${st.targetBf}%`]
              ].map(([k, v]) => `
                <div style="color:var(--text-muted); padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">${k}</div>
                <div style="font-weight:700; text-align:right; padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.06);">${v}</div>
              `).join('')}
            </div>
          </div>
        </div>

        ${Array.isArray(prof.assessmentLog) && prof.assessmentLog.length > 0 ? `
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">📉 Histórico de Evolução Corporal</h3>
              <span class="badge badge-ghost">${prof.assessmentLog.length} registro(s)</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${[...prof.assessmentLog].reverse().map(ev => `
                <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.06); font-size:0.84rem;">
                  <div>
                    <strong>${fmtDate(ev.date)}</strong>
                    ${ev.note ? `<span style="color:var(--text-muted); margin-left:6px;">• ${this._esc(ev.note)}</span>` : ''}
                  </div>
                  <div style="display:flex; gap:12px; flex-wrap:wrap;">
                    <span>Peso: <strong>${Number(ev.weightKg).toFixed(2)} kg</strong></span>
                    <span>Gordura: <strong style="color:var(--accent-hover);">${Number(ev.bfPct).toFixed(2)}%</strong> (${Number(ev.fatKg).toFixed(2)} kg)</span>
                    <span>Magra: <strong>${Number(ev.leanKg).toFixed(2)} kg</strong></span>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  },

  _initAssessmentCharts() {
    if (typeof Chart === 'undefined') return;
    const prof = (typeof Store !== 'undefined' && Store.workouts?.getProfile) ? Store.workouts.getProfile() : {};
    const a = this._getAssessment();
    const st = this._computeAssessmentStats(a, prof.sex === 'F' ? 'F' : 'M');

    const bfCanvas = document.getElementById('wk-ass-bf-chart');
    if (bfCanvas) {
      new Chart(bfCanvas, {
        type: 'doughnut',
        data: {
          labels: ['Massa Magra (%)', 'Gordura (%)'],
          datasets: [{
            data: [st.leanPct, st.bfPct],
            backgroundColor: ['#a855f7', '#38bdf8'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: { legend: { display: false } }
        }
      });
    }

    const massCanvas = document.getElementById('wk-ass-mass-chart');
    if (massCanvas) {
      new Chart(massCanvas, {
        type: 'bar',
        data: {
          labels: ['Massa Magra', 'Massa Gorda'],
          datasets: [{
            data: [st.leanKg, st.fatKg],
            backgroundColor: ['#a855f7', '#38bdf8'],
            borderRadius: 10,
            barThickness: 42
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9ca3af' } },
            x: { grid: { display: false }, ticks: { color: '#e5e7eb' } }
          }
        }
      });
    }

    const foldsCanvas = document.getElementById('wk-ass-folds-chart');
    if (foldsCanvas) {
      new Chart(foldsCanvas, {
        type: 'bar',
        data: {
          labels: st.sortedFolds.map(f => f.label),
          datasets: [{
            data: st.sortedFolds.map(f => f.val),
            backgroundColor: st.sortedFolds.map((f, idx) => idx === 0 ? '#f59e0b' : 'rgba(168, 85, 247, 0.78)'),
            borderRadius: 6
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.06)' }, ticks: { color: '#9ca3af' } },
            y: { grid: { display: false }, ticks: { color: '#e5e7eb', font: { size: 11 } } }
          }
        }
      });
    }
  },

  useAssessmentInCoach() {
    const a = this._getAssessment();
    const prof = Store.workouts.getProfile();
    const st = this._computeAssessmentStats(a, prof.sex === 'F' ? 'F' : 'M');
    Store.workouts.saveProfile({
      weightKg: st.w,
      heightCm: st.hCm,
      age: st.age,
      bodyFatPct: st.bfPct,
      assessment: a
    });
    this.setSubTab('coach');
    Utils.toast('Avaliação física aplicada ao Haven Coach IA ✅', 'success');
  },

  openProgressUpdateModal() {
    const existing = document.getElementById('wk-progress-modal');
    if (existing) existing.remove();
    const prof = Store.workouts.getProfile();
    const a = this._getAssessment();
    const st = this._computeAssessmentStats(a, prof.sex === 'F' ? 'F' : 'M');

    const modal = document.createElement('div');
    modal.id = 'wk-progress-modal';
    modal.className = 'modal-overlay active';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    modal.innerHTML = `
      <div class="modal" style="max-width: 480px;">
        <div class="modal-header">
          <h3 class="modal-title">📉 Registrar Evolução (Peso & Gordura)</h3>
          <button type="button" class="modal-close" onclick="document.getElementById('wk-progress-modal')?.remove()">✕</button>
        </div>
        <div class="modal-body" style="display:flex; flex-direction:column; gap:12px;">
          <p style="font-size:0.8rem; color:var(--text-muted); margin:0;">
            Atual: <strong>${st.w.toFixed(2)} kg</strong> (${st.bfPct.toFixed(2)}% gordura • ${st.fatKg.toFixed(2)} kg gorda • ${st.leanKg.toFixed(2)} kg magra).
          </p>
          <div>
            <label style="display:block;font-size:0.74rem;color:var(--text-muted);margin-bottom:4px;">Quanto perdeu de peso? (kg positivos p/ perda, ex: 2 ou negativo se ganhou)</label>
            <input type="number" id="prog-lost-total" class="form-input" step="0.05" placeholder="Ex: 2" oninput="Workouts._previewProgressModal()">
          </div>
          <div>
            <label style="display:block;font-size:0.74rem;color:var(--text-muted);margin-bottom:4px;">Desses kg perdidos, quanto foi Gordura? (opcional, ex: 1.5)</label>
            <input type="number" id="prog-lost-fat" class="form-input" step="0.05" placeholder="Deixe vazio se foi 100% gordura" oninput="Workouts._previewProgressModal()">
          </div>
          <div>
            <label style="display:block;font-size:0.74rem;color:var(--text-muted);margin-bottom:4px;">Observação (opcional)</label>
            <input type="text" id="prog-note" class="form-input" placeholder="Ex: Pesagem em jejum após 2 semanas">
          </div>
          <div id="prog-preview-box" style="padding:10px 12px; border-radius:10px; background:rgba(168,85,247,0.08); border:1px solid rgba(168,85,247,0.25); font-size:0.82rem; color:var(--text-secondary);">
            Digite quanto perdeu para ver os novos números.
          </div>
        </div>
        <div class="modal-footer" style="justify-content:flex-end; gap:8px;">
          <button type="button" class="btn btn-secondary sm" onclick="document.getElementById('wk-progress-modal')?.remove()">Cancelar</button>
          <button type="button" class="btn btn-primary sm" onclick="Workouts.saveProgressUpdateModal()">💾 Atualizar Avaliação</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  _calcProgressDelta() {
    const prof = Store.workouts.getProfile();
    const a = this._getAssessment();
    const st = this._computeAssessmentStats(a, prof.sex === 'F' ? 'F' : 'M');
    const lostTotal = parseFloat(document.getElementById('prog-lost-total')?.value || 0) || 0;
    const lostFatInput = document.getElementById('prog-lost-fat')?.value;
    const lostFat = (lostFatInput !== '' && lostFatInput !== null && lostFatInput !== undefined)
      ? (parseFloat(lostFatInput) || 0)
      : lostTotal;
    const lostLean = lostTotal - lostFat;
    const newW = Math.max(35, Math.round((st.w - lostTotal) * 100) / 100);
    const newFat = Math.max(2, Math.round((st.fatKg - lostFat) * 100) / 100);
    const newLean = Math.max(20, Math.round((newW - newFat) * 100) / 100);
    const newBf = newW > 0 ? Math.max(3, Math.min(60, Math.round(((newFat / newW) * 100) * 100) / 100)) : st.bfPct;
    return { st, a, lostTotal, lostFat, lostLean, newW, newFat, newLean, newBf };
  },

  _previewProgressModal() {
    const box = document.getElementById('prog-preview-box');
    if (!box) return;
    const d = this._calcProgressDelta();
    box.innerHTML = `
      Novo peso: <strong>${d.newW.toFixed(2)} kg</strong> •
      Novo % Gordura: <strong style="color:var(--accent-hover);">${d.newBf.toFixed(2)}%</strong><br>
      Massa Gorda: <strong>${d.newFat.toFixed(2)} kg</strong> •
      Massa Magra: <strong>${d.newLean.toFixed(2)} kg</strong>
    `;
  },

  saveProgressUpdateModal() {
    const d = this._calcProgressDelta();
    if (!d.lostTotal) {
      Utils.toast('Informe quantos kg perdeu (ou ganhou).', 'warning');
      return;
    }
    const note = String(document.getElementById('prog-note')?.value || '').trim() || `Variação: ${d.lostTotal > 0 ? '-' : '+'}${Math.abs(d.lostTotal).toFixed(2)} kg (${d.lostFat.toFixed(2)} kg gordura)`;
    const prof = Store.workouts.getProfile();
    const log = Array.isArray(prof.assessmentLog) ? [...prof.assessmentLog] : [];
    log.push({
      date: Utils.today(),
      weightKg: d.newW,
      bfPct: d.newBf,
      fatKg: d.newFat,
      leanKg: d.newLean,
      note
    });
    const updatedAssessment = {
      ...d.a,
      date: Utils.today(),
      weightKg: d.newW,
      manualFatKg: d.newFat,
      manualLeanKg: d.newLean
    };
    Store.workouts.saveProfile({
      assessment: updatedAssessment,
      assessmentLog: log,
      weightKg: d.newW,
      heightCm: d.a.heightCm || prof.heightCm,
      age: d.a.age || prof.age,
      bodyFatPct: d.newBf
    });
    document.getElementById('wk-progress-modal')?.remove();
    Utils.toast(`Evolução salva: ${d.newW.toFixed(2)} kg (${d.newBf.toFixed(2)}% gordura) ✅`, 'success');
    App.renderCurrentPage();
  },

  openAssessmentModal() {
    const existing = document.getElementById('wk-assessment-modal');
    if (existing) existing.remove();
    const a = this._getAssessment();
    const field = (id, label, val, step = '0.1', type = 'number') => `
      <div>
        <label style="display:block;font-size:0.72rem;color:var(--text-muted);margin-bottom:3px;">${label}</label>
        <input type="${type}" id="ass-${id}" class="form-input" value="${val ?? ''}" ${type === 'number' ? `step="${step}"` : ''} style="padding:6px 8px;font-size:0.84rem;">
      </div>
    `;

    const modal = document.createElement('div');
    modal.id = 'wk-assessment-modal';
    modal.className = 'modal-overlay active';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    modal.innerHTML = `
      <div class="modal" style="max-width: 680px;">
        <div class="modal-header">
          <h3 class="modal-title">📏 Avaliação Física (Pollock 7 Dobras & Perimetria)</h3>
          <button type="button" class="modal-close" onclick="document.getElementById('wk-assessment-modal')?.remove()">✕</button>
        </div>
        <div class="modal-body" style="max-height:68vh; overflow-y:auto; display:flex; flex-direction:column; gap:16px;">
          <div>
            <div style="font-size:0.78rem;font-weight:700;color:var(--accent-hover);margin-bottom:8px;">DADOS GERAIS</div>
            <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px;">
              ${field('date', 'Data da Avaliação', a.date, '', 'date')}
              ${field('nextDate', 'Próxima Avaliação', a.nextDate, '', 'date')}
              ${field('targetBfPct', '% Gordura Meta', a.targetBfPct, '0.1')}
              ${field('weightKg', 'Peso (kg)', a.weightKg, '0.01')}
              ${field('heightCm', 'Estatura (cm)', a.heightCm, '1')}
              ${field('age', 'Idade', a.age, '1')}
            </div>
          </div>
          <div>
            <div style="font-size:0.78rem;font-weight:700;color:var(--accent-hover);margin-bottom:8px;">PERIMETRIA (cm)</div>
            <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px;">
              ${field('ombros', 'Ombros', a.ombros)}
              ${field('torax', 'Tórax', a.torax)}
              ${field('abdomen', 'Abdômen', a.abdomen)}
              ${field('cintura', 'Cintura', a.cintura)}
              ${field('quadril', 'Quadril', a.quadril)}
              ${field('bracoE', 'Braço Esq.', a.bracoE)}
              ${field('bracoD', 'Braço Dir.', a.bracoD)}
              ${field('coxaE', 'Coxa Esq.', a.coxaE)}
              ${field('coxaD', 'Coxa Dir.', a.coxaD)}
              ${field('pernaE', 'Perna Esq.', a.pernaE)}
              ${field('pernaD', 'Perna Dir.', a.pernaD)}
            </div>
          </div>
          <div>
            <div style="font-size:0.78rem;font-weight:700;color:var(--accent-hover);margin-bottom:8px;">ANTROPOMETRIA — 7 DOBRAS (mm)</div>
            <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px;">
              ${field('tricipital', 'Tricipital', a.tricipital, '1')}
              ${field('subescapular', 'Subescapular', a.subescapular, '1')}
              ${field('supraIliaca', 'Supra-Ilíaca', a.supraIliaca, '1')}
              ${field('peitoral', 'Peitoral', a.peitoral, '1')}
              ${field('axilarMedia', 'Axilar Média', a.axilarMedia, '1')}
              ${field('abdominal', 'Abdominal', a.abdominal, '1')}
              ${field('coxa', 'Coxa', a.coxa, '1')}
            </div>
          </div>
        </div>
        <div class="modal-footer" style="justify-content:flex-end; gap:8px;">
          <button type="button" class="btn btn-secondary sm" onclick="document.getElementById('wk-assessment-modal')?.remove()">Cancelar</button>
          <button type="button" class="btn btn-primary sm" onclick="Workouts.saveAssessmentModal()">💾 Salvar Avaliação</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  saveAssessmentModal() {
    const num = (id) => parseFloat(document.getElementById(`ass-${id}`)?.value || 0) || 0;
    const str = (id) => String(document.getElementById(`ass-${id}`)?.value || '').trim();
    const next = {
      date: str('date') || Utils.today(),
      nextDate: str('nextDate') || '',
      targetBfPct: num('targetBfPct') || 14,
      weightKg: num('weightKg'),
      heightCm: num('heightCm'),
      age: num('age'),
      ombros: num('ombros'),
      torax: num('torax'),
      abdomen: num('abdomen'),
      cintura: num('cintura'),
      quadril: num('quadril'),
      bracoE: num('bracoE'),
      bracoD: num('bracoD'),
      coxaE: num('coxaE'),
      coxaD: num('coxaD'),
      pernaE: num('pernaE'),
      pernaD: num('pernaD'),
      tricipital: num('tricipital'),
      subescapular: num('subescapular'),
      supraIliaca: num('supraIliaca'),
      peitoral: num('peitoral'),
      axilarMedia: num('axilarMedia'),
      abdominal: num('abdominal'),
      coxa: num('coxa'),
      manualFatKg: 0,
      manualLeanKg: 0
    };
    const prof = Store.workouts.getProfile();
    const st = this._computeAssessmentStats(next, prof.sex === 'F' ? 'F' : 'M');
    Store.workouts.saveProfile({
      assessment: next,
      weightKg: st.w || prof.weightKg,
      heightCm: st.hCm || prof.heightCm,
      age: st.age || prof.age,
      bodyFatPct: st.bfPct || prof.bodyFatPct
    });
    document.getElementById('wk-assessment-modal')?.remove();
    Utils.toast(`Avaliação salva: ${st.bfPct.toFixed(2)}% gordura (${st.leanKg.toFixed(1)} kg magra) ✅`, 'success');
    App.renderCurrentPage();
  },

  // ============================================
  // 4) HAVEN COACH IA (FOTO CORPORAL + BIOMETRIA + CONVERSA)
  // ============================================
  _coachState: {
    photoDataUrl: '',
    goal: 'Ganhar Massa (Hipertrofia)',
    focusMuscle: 'Corpo Todo',
    daysPerWeek: 4,
    jjPerWeek: 0,
    run5kPerWeek: 0,
    chat: [],
    _chatLoaded: false,
    generated: null,
    diet: null,
    isLoading: false,
    voiceEnabled: true,
    isRecording: false,
    _mediaRecorder: null,
    _recognition: null
  },

  openHavenCoachModal() {
    this.setSubTab('coach');
  },

  _estimateActivityMet(name = '') {
    const n = String(name || '').toLowerCase();
    const table = [
      [/jiu|bjj|grappling|jud[ôo]|luta livre|wrestling/, 9.5],
      [/muay|boxe|boxing|kickbox|mma|karat|taekwondo/, 9.0],
      [/corrida|correr|running|tiro|sprint/, 9.8],
      [/nata[çc][ãa]o|nadar|swim/, 8.0],
      [/crossfit|funcional|hiit|burpee/, 8.5],
      [/calistenia|street workout|barra/, 6.5],
      [/futebol|futsal|basquete|handebol/, 8.0],
      [/t[êe]nis|beach tennis|padel|squash/, 7.3],
      [/ciclismo|bike|bicicleta|spinning/, 7.5],
      [/remo|erg[ôo]metro/, 7.8],
      [/pular corda|corda/, 10.0],
      [/escalada|boulder/, 7.0],
      [/caminhada|trilha|esteira/, 4.2],
      [/yoga|pilates|alongamento/, 3.0],
      [/muscula[çc][ãa]o|academia|treino/, 5.5]
    ];
    for (const [rx, met] of table) {
      if (rx.test(n)) return met;
    }
    return 6.5;
  },

  _getActivitiesList(profile = {}) {
    if (Array.isArray(profile.activities)) return profile.activities;
    const list = [];
    if (parseInt(profile.jjPerWeek, 10) > 0) {
      list.push({ name: 'Jiu-Jitsu', perWeek: parseInt(profile.jjPerWeek, 10), minutes: 60, met: 9.5 });
    }
    if (parseInt(profile.run5kPerWeek, 10) > 0) {
      list.push({ name: 'Corrida 5 km', perWeek: parseInt(profile.run5kPerWeek, 10), minutes: 35, met: 9.8 });
    }
    return list;
  },

  _computeMetabolicStats(profile = {}) {
    const sex = profile.sex === 'F' ? 'F' : 'M';
    const age = Math.min(90, Math.max(14, parseInt(profile.age, 10) || 28));
    const hCm = parseFloat(profile.heightCm) || 0;
    const wKg = parseFloat(profile.weightKg) || 0;
    const bfPct = parseFloat(profile.bodyFatPct) || 0;
    const hM = hCm / 100;
    const imc = (hM > 0.5 && wKg > 15) ? (wKg / (hM * hM)).toFixed(1) : '—';
    const leanMassKg = (wKg > 15 && bfPct >= 4 && bfPct <= 60) ? +(wKg * (1 - bfPct / 100)).toFixed(1) : 0;

    // Katch-McArdle quando % gordura for informado; Mifflin-St Jeor separado por sexo caso contrário
    let bmr = 0;
    if (leanMassKg > 15) {
      bmr = Math.round(370 + 21.6 * leanMassKg);
    } else if (hM > 0.5 && wKg > 15) {
      bmr = Math.round(10 * wKg + 6.25 * hCm - 5 * age + (sex === 'F' ? -161 : 5));
    }

    const gymDays = parseInt(profile.daysPerWeek, 10) || 4;
    const gymKcal = wKg > 15 ? Math.round((sex === 'F' ? 4.8 : 5.5) * wKg * 1.0) : 400;

    const activities = this._getActivitiesList(profile).map(a => {
      const met = parseFloat(a.met) || this._estimateActivityMet(a.name);
      const mins = parseInt(a.minutes, 10) || 60;
      const perWeek = Math.max(1, parseInt(a.perWeek, 10) || 1);
      const kcalPerSession = wKg > 15 ? Math.round(met * wKg * (mins / 60)) : Math.round(met * 75 * (mins / 60));
      return { ...a, met, minutes: mins, perWeek, kcalPerSession };
    });

    const extrasWeekly = activities.reduce((acc, a) => acc + (a.kcalPerSession * a.perWeek), 0);
    const weeklySportKcal = (gymDays * gymKcal) + extrasWeekly;
    const avgDailySportKcal = Math.round(weeklySportKcal / 7);
    const tdee = bmr > 0 ? Math.round(bmr * 1.25 + avgDailySportKcal) : 0;

    const goalStr = String(profile.goal || '');
    const isCut = /emagrec|defini|perda/i.test(goalStr);
    const isBulk = /massa|hipertrofia|for[çc]a/i.test(goalStr);
    const recommendedDelta = tdee > 0 ? (isCut ? -Math.min(750, Math.round(tdee * 0.2)) : (isBulk ? 300 : -250)) : 0;
    const recommendedTargetKcal = tdee > 0 ? Math.max(sex === 'F' ? 1300 : 1600, tdee + recommendedDelta) : 0;
    const refWeight = leanMassKg > 20 ? leanMassKg * 1.15 : wKg;
    const recommendedProteinG = refWeight > 20 ? Math.round(refWeight * (sex === 'F' ? 1.8 : 2.0)) : 150;

    return { sex, age, bfPct, leanMassKg, imc, bmr, gymKcal, activities, avgDailySportKcal, tdee, gymDays, recommendedDelta, recommendedTargetKcal, recommendedProteinG };
  },

  _renderCoachPage() {
    const prof = Store.workouts.getProfile();
    if (!this._coachState._chatLoaded) {
      const savedChat = Store.workouts.getCoachChat();
      if (Array.isArray(savedChat) && savedChat.length) this._coachState.chat = savedChat;
      const bp = Store.workouts.getCoachBlueprint();
      if (bp?.generated && !this._coachState.generated) this._coachState.generated = bp.generated;
      if (bp?.diet && !this._coachState.diet) this._coachState.diet = bp.diet;
      this._coachState._chatLoaded = true;
    }
    this._coachState.sex = prof.sex === 'F' ? 'F' : 'M';
    this._coachState.goal = prof.goal || this._coachState.goal || 'Ganhar Massa (Hipertrofia)';
    this._coachState.focusMuscle = prof.focusMuscle || this._coachState.focusMuscle || 'Corpo Todo';
    this._coachState.daysPerWeek = parseInt(prof.daysPerWeek, 10) || this._coachState.daysPerWeek || 4;

    const met = this._computeMetabolicStats({
      ...prof,
      sex: this._coachState.sex,
      goal: this._coachState.goal,
      daysPerWeek: this._coachState.daysPerWeek
    });
    const isFem = this._coachState.sex === 'F';

    const goals = [
      { id: 'Ganhar Massa (Hipertrofia)', tag: 'Hipertrofia', c: '#a855f7' },
      { id: 'Emagrecer / Definição', tag: 'Definição', c: '#10b981' },
      { id: 'Foco em Músculo Específico', tag: 'Músculo Alvo', c: '#38bdf8' },
      { id: 'Força & Performance', tag: 'Força Bruta', c: '#f59e0b' },
      { id: 'Recomposição Corporal', tag: 'Recomposição', c: '#f472b6' }
    ];
    const muscles = ['Corpo Todo', 'Peito', 'Costas', 'Pernas', 'Ombros', 'Braços', 'Abdômen'];
    const quickPrompts = [
      'Monta meu treino de hipertrofia + dieta completa',
      'Eu treino boxe 3x e corro 2x — calcula meu gasto e dieta',
      'Faço calistenia, qual a melhor divisão e macros?',
      'Pesquisa na web melhor protocolo de hipertrofia e nutrição'
    ];

    return `
      <div class="kh-lab-shell">
        <!-- COCKPIT SUPERIOR: ESFERA + CONVERSA (ESQ) | DOSSIÊ DO ATLETA + METABOLISMO (DIR) -->
        <div class="kh-lab-cockpit">
          <!-- ESQUERDA: PALCO DO HAVEN COACH -->
          <section class="kh-lab-stage">
            <header class="kh-lab-stage-head">
              <div>
                <h2 class="kh-lab-title">Haven Coach & Nutrição</h2>
                <p class="kh-lab-sub">Treinos, dietas, nutrição e qualquer modalidade esportiva · Pesquisa Web</p>
              </div>
              <div class="kh-lab-head-actions">
                <span class="kh-wk-web-badge">Web</span>
                <button type="button" id="wkc-voice-toggle" class="kh-lab-pill-btn ${this._coachState.voiceEnabled ? 'active' : ''}" onclick="Workouts._toggleCoachVoice()">
                  ${this._coachState.voiceEnabled ? 'Voz ON' : 'Voz OFF'}
                </button>
                <button type="button" class="kh-lab-pill-btn" onclick="Workouts._clearCoachChat()">Limpar</button>
                <button type="button" id="wkc-apply-btn" class="kh-lab-cta-white" style="${this._coachState.generated?.plans?.length ? '' : 'display:none;'}" onclick="Workouts._applyCoachPlan()">Aplicar Treino</button>
              </div>
            </header>

            <div class="kh-lab-orb-arena">
              <div class="haven-orb-shell kh-coach-hero-orb ${this._coachState.isLoading ? 'thinking' : ''} ${this._coachState.isRecording ? 'listening' : ''}" id="wkc-orb" onclick="Workouts._onCoachOrbTap()" title="Toque para falar, parar ou interromper a voz" role="button" tabindex="0">
                ${typeof HavenOrb !== 'undefined' ? HavenOrb.renderMarkup('wkc-orb', 'compact') : ''}
              </div>
              <div class="kh-coach-orb-pill" id="wkc-status-txt">
                ${this._coachState.isRecording ? 'Ouvindo você... toque na esfera para enviar' : (this._coachState.isLoading ? 'Calculando treino, dieta e gasto...' : 'Toque na esfera para falar')}
              </div>
            </div>

            <div class="kh-lab-quick-row">
              ${quickPrompts.map(q => `<button type="button" class="kh-lab-prompt-pill" onclick="document.getElementById('wkc-chat-input').value='${this._esc(q)}'; Workouts._sendCoachChat();">${this._esc(q)}</button>`).join('')}
            </div>

            <div id="wk-coach-result-area" class="kh-lab-chat-box">
              ${this._renderCoachResultHtml()}
            </div>

            <div class="kh-lab-composer">
              <button type="button" id="wkc-mic-btn" class="kh-lab-mic ${this._coachState.isRecording ? 'is-recording' : ''}" onclick="Workouts._onCoachOrbTap()" title="Falar com o Haven">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>
              </button>
              <input type="text" id="wkc-chat-input" class="kh-lab-input" placeholder="Fale qualquer esporte, peça dieta, treino ou pesquisa web..." onkeydown="if(event.key==='Enter'){event.preventDefault();Workouts._sendCoachChat();}">
              <button type="button" class="kh-lab-cta-white" onclick="Workouts._sendCoachChat()">Enviar</button>
            </div>
          </section>

          <!-- DIREITA: DOSSIÊ DO ATLETA & GASTO METABÓLICO -->
          <aside class="kh-lab-dossier">
            <div class="kh-lab-sex-row">
              <span class="kh-lab-lbl" style="margin:0;">Perfil Metabólico</span>
              <div class="kh-seg-wrap" style="grid-template-columns:repeat(2, auto);padding:2px;">
                <button type="button" class="kh-seg-btn ${!isFem ? 'active' : ''}" onclick="Workouts._setCoachSex('M')">Masculino</button>
                <button type="button" class="kh-seg-btn ${isFem ? 'active' : ''}" onclick="Workouts._setCoachSex('F')">Feminino</button>
              </div>
            </div>

            <input type="file" id="wk-coach-photo-inp" accept="image/*" style="display:none;" onchange="Workouts._onCoachPhotoPick(this)">
            <div class="kh-lab-photo-hero" id="wk-coach-photo-box" onclick="document.getElementById('wk-coach-photo-inp')?.click()">
              <div class="kh-coach-scanner-prev" id="wk-coach-photo-prev">
                ${this._coachState.photoDataUrl
                  ? `<img src="${this._coachState.photoDataUrl}" alt="Foto corporal">`
                  : `<div class="kh-coach-scanner-empty">
                      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                      <span>Toque para enviar foto corporal</span>
                      <small>Avaliação de composição e postura por visão IA</small>
                    </div>`}
              </div>
              <div class="kh-lab-photo-metrics">
                <div class="kh-lab-metric-chip"><span>IMC</span><strong id="wkc-imc-val">${met.imc}</strong></div>
                <div class="kh-lab-metric-chip"><span>TMB</span><strong id="wkc-bmr-val">${met.bmr ? `${met.bmr}` : '—'}</strong></div>
                <div class="kh-lab-metric-chip accent"><span>Gasto/dia</span><strong id="wkc-tdee-val">${met.tdee ? `${met.tdee}` : '—'}</strong></div>
              </div>
              ${this._coachState.photoDataUrl ? `<button type="button" class="kh-rs-clear kh-coach-photo-del" onclick="event.stopPropagation(); Workouts._clearCoachPhoto()" title="Remover foto">${Utils.icons.x}</button>` : ''}
            </div>

            <div class="kh-lab-block">
              <div class="kh-lab-lbl">Objetivo Principal</div>
              <div class="kh-lab-goal-pills" id="wk-coach-goal-chips">
                ${goals.map(g => `
                  <button type="button" class="kh-lab-goal-pill ${this._coachState.goal === g.id ? 'active' : ''}" style="--gc:${g.c};" onclick="Workouts._setCoachChip('goal', '${this._esc(g.id)}', this)">${g.tag}</button>
                `).join('')}
              </div>
            </div>

            <div class="kh-lab-block">
              <div class="kh-lab-lbl">Ênfase Muscular</div>
              <div class="kh-lab-goal-pills" id="wk-coach-muscle-chips">
                ${muscles.map(m => `<button type="button" class="kh-lab-goal-pill ${this._coachState.focusMuscle === m ? 'active' : ''}" style="--gc:#38bdf8;" onclick="Workouts._setCoachChip('focusMuscle', '${this._esc(m)}', this)">${this._esc(m)}</button>`).join('')}
              </div>
            </div>

            <div class="kh-lab-bio-row">
              ${(() => {
                const ass = this._getAssessment();
                const assSt = this._computeAssessmentStats(ass, isFem ? 'F' : 'M');
                const effH = (prof.assessment && assSt.hCm) ? assSt.hCm : (prof.heightCm || assSt.hCm || '');
                const effW = (prof.assessment && assSt.w) ? assSt.w : ((!prof.weightKg || Number(prof.weightKg) === 130) ? assSt.w : prof.weightKg);
                const effAge = (prof.assessment && assSt.age) ? assSt.age : (prof.age || assSt.age || '');
                const effBf = (prof.assessment && assSt.bfPct) ? assSt.bfPct : (prof.bodyFatPct || assSt.bfPct || '');
                return `
                  <div class="kh-lab-field">
                    <label>Altura (cm)</label>
                    <input type="number" id="wkc-height" class="kh-lab-num" placeholder="${isFem ? '165' : '186'}" value="${this._esc(effH)}" oninput="Workouts._updateCoachImc()">
                  </div>
                  <div class="kh-lab-field">
                    <label>Peso (kg)</label>
                    <input type="number" id="wkc-weight" class="kh-lab-num" step="0.1" placeholder="${isFem ? '65' : '121.65'}" value="${this._esc(effW)}" oninput="Workouts._updateCoachImc()">
                  </div>
                  <div class="kh-lab-field">
                    <label>Idade</label>
                    <input type="number" id="wkc-age" class="kh-lab-num" placeholder="19" value="${this._esc(effAge)}" oninput="Workouts._updateCoachImc()">
                  </div>
                  <div class="kh-lab-field">
                    <label>% Gordura</label>
                    <input type="number" id="wkc-bf" class="kh-lab-num" step="0.1" placeholder="${isFem ? '24%' : '27.4%'}" value="${this._esc(effBf)}" oninput="Workouts._updateCoachImc()">
                  </div>
                `;
              })()}
            </div>

            <div class="kh-lab-bio-row" style="grid-template-columns: 1fr 1.3fr;">
              <div class="kh-lab-field">
                <label>Meta kcal ${met.recommendedTargetKcal ? `(Sug: ${met.recommendedTargetKcal})` : ''}</label>
                <input type="number" id="wkc-kcal" class="kh-lab-num" placeholder="${met.recommendedTargetKcal || '2200'}" value="${this._esc(prof.caloriesTarget || '')}">
              </div>
              <div class="kh-lab-field">
                <label>${isFem ? 'Ciclo / Saúde Hormonal' : 'Testosterona (opcional)'}</label>
                <input type="text" id="wkc-testo" class="kh-lab-num" placeholder="${isFem ? 'Ex: regular, SOP, anticoncepcional...' : 'Ex: 600 ng/dL'}" value="${this._esc(isFem ? (prof.hormoneNotes || '') : (prof.testosterone || ''))}">
              </div>
            </div>

            <div class="kh-lab-sports-row" style="grid-template-columns: 110px 1fr;">
              <div class="kh-lab-field">
                <label>Academia</label>
                <select id="wkc-days" class="kh-lab-num" onchange="Workouts._updateCoachImc()">
                  ${[2, 3, 4, 5, 6].map(n => `<option value="${n}" ${Number(this._coachState.daysPerWeek) === n ? 'selected' : ''}>${n}x/sem</option>`).join('')}
                </select>
              </div>
              <div class="kh-lab-field">
                <label>Adicionar esporte / atividade física</label>
                <div style="display:flex;gap:6px;">
                  <input type="text" id="wkc-act-name" class="kh-lab-num" placeholder="Ex: Boxe, Calistenia, Corrida..." onkeydown="if(event.key==='Enter'){event.preventDefault();Workouts._addCoachActivityPrompt();}">
                  <button type="button" class="kh-lab-pill-btn active" onclick="Workouts._addCoachActivityPrompt()" style="white-space:nowrap;">+ Add</button>
                </div>
              </div>
            </div>

            <div class="kh-lab-expenditure-strip" id="wkc-expenditure-strip">
              <span>Musculação: <strong id="wkc-gym-kcal">${met.gymKcal}</strong> kcal/sessão</span>
              ${met.activities.map((a, idx) => `
                <span class="kh-lab-act-chip">
                  ${this._esc(a.name)} (${a.perWeek}x · ${a.minutes}m): <strong>${a.kcalPerSession} kcal</strong>
                  <button type="button" onclick="Workouts._removeCoachActivity(${idx})" title="Remover">×</button>
                </span>
              `).join('')}
            </div>

            <div class="kh-lab-field">
              <label>Preferências, alimentos que gosta ou lesões</label>
              <input type="text" id="wkc-notes" class="kh-lab-num" placeholder="Ex: frango, arroz, ovos, joelho sensível..." value="${this._esc(prof.notes || '')}">
            </div>

            <div class="kh-lab-cta-stack">
              <button type="button" id="wkc-generate-btn" class="kh-lab-cta-primary" onclick="Workouts._generateCoachPlan()">
                ${Utils.icon('haven')} Montar Treino Completo
              </button>
              <button type="button" id="wkc-diet-btn" class="kh-lab-cta-emerald" onclick="Workouts._generateCoachDiet()">
                Montar Dieta Completa
              </button>
            </div>
          </aside>
        </div>

        <!-- PROTOCOLO MONTADO (TREINO + DIETA) EM LARGURA TOTAL -->
        <div id="wk-coach-blueprint-wrap">
          ${this._renderCoachBlueprintHtml()}
        </div>
      </div>
    `;
  },

  _clearCoachPhoto() {
    this._coachState.photoDataUrl = '';
    App.renderCurrentPage();
  },

  _addCoachActivityPrompt() {
    const inp = document.getElementById('wkc-act-name');
    const raw = (inp?.value || '').trim();
    if (!raw) return;
    inp.value = '';
    const prof = Store.workouts.getProfile();
    const list = [...this._getActivitiesList(prof)];
    const met = this._estimateActivityMet(raw);
    const existingIdx = list.findIndex(a => a.name.toLowerCase() === raw.toLowerCase());
    if (existingIdx >= 0) {
      list[existingIdx].perWeek = (list[existingIdx].perWeek || 1) + 1;
    } else {
      list.push({ name: raw, perWeek: 2, minutes: 60, met });
    }
    Store.workouts.saveProfile({ activities: list });
    App.renderCurrentPage();
  },

  _removeCoachActivity(idx) {
    const prof = Store.workouts.getProfile();
    const list = [...this._getActivitiesList(prof)];
    list.splice(idx, 1);
    Store.workouts.saveProfile({ activities: list });
    App.renderCurrentPage();
  },

  _setCoachSex(sex) {
    const s = sex === 'F' ? 'F' : 'M';
    this._coachState.sex = s;
    Store.workouts.saveProfile({ sex: s });
    App.renderCurrentPage();
  },

  _updateCoachImc() {
    const prof = Store.workouts.getProfile();
    const met = this._computeMetabolicStats({
      ...prof,
      sex: this._coachState.sex || prof.sex || 'M',
      goal: this._coachState.goal,
      age: document.getElementById('wkc-age')?.value,
      bodyFatPct: document.getElementById('wkc-bf')?.value,
      heightCm: document.getElementById('wkc-height')?.value,
      weightKg: document.getElementById('wkc-weight')?.value,
      daysPerWeek: document.getElementById('wkc-days')?.value
    });
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('wkc-imc-val', met.imc);
    setTxt('wkc-bmr-val', met.bmr ? `${met.bmr}` : '—');
    setTxt('wkc-tdee-val', met.tdee ? `${met.tdee}` : '—');
    setTxt('wkc-gym-kcal', met.gymKcal);
  },

  _setCoachChip(field, val, btn) {
    this._coachState[field] = val;
    if (btn && btn.parentElement) {
      btn.parentElement.querySelectorAll('.kh-chip, .kh-coach-goal-card, .kh-lab-goal-pill').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
    }
  },

  async _onCoachPhotoPick(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    try {
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Falha ao ler foto'));
        reader.onload = (ev) => {
          const img = new Image();
          img.onerror = () => reject(new Error('Imagem inválida'));
          img.onload = () => {
            const scale = Math.min(1, 900 / Math.max(img.width, img.height, 1));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * scale));
            c.height = Math.max(1, Math.round(img.height * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL('image/jpeg', 0.82));
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
      this._coachState.photoDataUrl = url;
      const prev = document.getElementById('wk-coach-photo-prev');
      if (prev) prev.innerHTML = `<img src="${url}" alt="Foto corporal">`;
      Utils.toast('Foto corporal pronta para o Haven analisar!', 'success');
    } catch (e) {
      Utils.toast('Não foi possível carregar essa imagem.', 'warning');
    }
  },

  _fmtRestLabel(sec) {
    const s = parseInt(sec, 10) || 180;
    if (s >= 60 && s % 60 === 0) return `${s / 60} min`;
    if (s > 60) return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`;
    return `${s}s`;
  },

  _renderCoachResultHtml() {
    const st = this._coachState;
    if (st.isLoading) {
      return `
        <div class="kh-coach-loading">
          <div class="kh-squircle violet">${Utils.icons.haven}</div>
          <div style="font-weight:700;color:#fff;font-size:0.95rem;">Haven analisando fisiologia e treino...</div>
          <div style="font-size:0.78rem;color:#94a3b8;">Calculando volume, tensão mecânica e pausas de 3–4 min</div>
        </div>
      `;
    }
    if (st.chat.length > 0) {
      return `
        <div class="kh-coach-chat-log">
          ${st.chat.slice(-10).map(m => `
            <div class="kh-coach-msg ${m.role === 'user' ? 'is-user' : 'is-ai'}">${this._esc(m.text)}</div>
          `).join('')}
        </div>
      `;
    }
    return `
      <div class="kh-coach-placeholder">
        <div class="kh-squircle violet">${Utils.icons.haven}</div>
        <h4 style="margin:6px 0 4px;color:#fff;font-size:1.02rem;">Converse por Voz ou Monte seu Protocolo</h4>
        <p style="font-size:0.8rem;color:#94a3b8;max-width:40ch;margin:0 auto;">Toque na esfera, peça para pesquisar na web ou clique em <strong>Analisar & Montar Treino Completo</strong> ao lado.</p>
      </div>
    `;
  },

  _selectDietDay(idx) {
    this._coachState.selectedDietDay = idx;
    const bp = document.getElementById('wk-coach-blueprint-wrap');
    if (bp) bp.innerHTML = this._renderCoachBlueprintHtml();
  },

  _exDbCache: null,
  _exDemoTimer: null,

  async _loadExerciseDb() {
    if (Array.isArray(this._exDbCache)) return this._exDbCache;
    try {
      const res = await fetch('https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          this._exDbCache = data;
          return data;
        }
      }
    } catch (e) {}
    return [];
  },

  _translateExToEn(name = '') {
    const n = String(name || '').toLowerCase();
    const map = [
      [/supino reto.*barra/, 'barbell bench press'],
      [/supino reto.*halter/, 'dumbbell bench press'],
      [/supino inclinado.*halter/, 'incline dumbbell press'],
      [/supino inclinado.*barra/, 'incline barbell bench press'],
      [/supino m[áa]quina/, 'machine bench press'],
      [/crucifixo/, 'dumbbell flyes'],
      [/desenvolvimento militar|desenvolvimento.*barra/, 'standing military press'],
      [/desenvolvimento.*halter/, 'dumbbell shoulder press'],
      [/eleva[çc][ãa]o lateral/, 'side lateral raise'],
      [/tr[íi]ceps testa/, 'lying triceps press'],
      [/tr[íi]ceps corda|tr[íi]ceps pulley/, 'triceps pushdown'],
      [/tr[íi]ceps franc[êe]s/, 'standing dumbbell triceps extension'],
      [/puxada alta|puxada frente|pulley frente/, 'wide-grip lat pulldown'],
      [/barra fixa/, 'pullups'],
      [/remada curvada/, 'bent over barbell row'],
      [/remada unilateral|serrote/, 'one-arm dumbbell row'],
      [/remada baixa|remada polia/, 'seated cable rows'],
      [/rosca direta/, 'barbell curl'],
      [/rosca martelo/, 'hammer curls'],
      [/rosca concentrada/, 'concentration curls'],
      [/agachamento livre|agachamento.*barra/, 'barbell full squat'],
      [/leg press/, 'leg press'],
      [/stiff|terra romeno/, 'romanian deadlift'],
      [/levantamento terra/, 'barbell deadlift'],
      [/cadeira extensora/, 'leg extensions'],
      [/cadeira flexora|mesa flexora/, 'lying leg curls'],
      [/panturrilha em p[ée]/, 'standing calf raises'],
      [/panturrilha sentado/, 'seated calf raise'],
      [/afundo|b[úu]lgaro/, 'dumbbell lunges'],
      [/prancha/, 'plank'],
      [/abdominal/, 'crunches']
    ];
    for (const [rx, en] of map) {
      if (rx.test(n)) return en;
    }
    return n;
  },

  _matchExerciseInDb(db, exerciseName) {
    if (!Array.isArray(db) || !db.length) return null;
    const enQuery = this._translateExToEn(exerciseName);
    const tokens = enQuery.split(/\s+/).filter(w => w.length > 2);
    let best = db.find(ex => String(ex.name || '').toLowerCase() === enQuery);
    if (!best && tokens.length) {
      let bestScore = 0;
      for (const ex of db) {
        const hay = String(ex.name || '').toLowerCase();
        const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
        if (score > bestScore && Array.isArray(ex.images) && ex.images.length) {
          bestScore = score;
          best = ex;
        }
      }
    }
    return best || null;
  },

  _getExerciseStepsPT(name = '') {
    const n = String(name || '').toLowerCase();
    if (/rosca|b[íi]ceps/.test(n)) {
      return [
        'Fique ereto com o abdômen contraído, pés na largura dos ombros e cotovelos colados ao tronco.',
        'Segure a barra ou halteres com as palmas voltadas para cima (ou neutras no martelo) e os braços estendidos.',
        'Expire e flexione apenas os cotovelos, subindo o peso com controle até a contração máxima do bíceps sem balançar o tronco.',
        'Segure 1 segundo no topo e desça lentamente em 2 a 3 segundos até estender quase por completo.'
      ];
    }
    if (/supino|crucifixo/.test(n)) {
      return [
        'Deite no banco com os pés firmes no chão, escápulas encaixadas para trás e peito aberto.',
        'Segure a carga um pouco além da largura dos ombros, alinhando punhos e cotovelos.',
        'Inspire e desça a carga de forma controlada (2–3s) até próximo ao meio do peito, com cotovelos em ~45°.',
        'Expire empurrando com potência até quase travar os cotovelos, mantendo a tensão no peitoral.'
      ];
    }
    if (/puxada|remada|barra fixa/.test(n)) {
      return [
        'Mantenha a coluna neutra e o peito aberto; inicie o movimento puxando os ombros para baixo e para trás.',
        'Puxe a barra ou halteres trazendo os cotovelos junto ao corpo em direção às costelas/quadril.',
        'Segure 1 segundo na contração máxima espremendo as escápulas sem compensar com a lombar.',
        'Controle o retorno alongando totalmente a dorsal antes da próxima repetição.'
      ];
    }
    if (/agachamento|leg press|stiff|terra|extensora|flexora/.test(n)) {
      return [
        'Posicione os pés firmes na largura dos ombros com joelhos alinhados à ponta dos pés e core travado.',
        'Inspire e controle a fase excêntrica (descida) em 2–3 segundos mantendo a coluna alinhada.',
        'Alcance a máxima amplitude segura sem perder a postura lombar ou tirar os calcanhares do apoio.',
        'Expire empurrando o chão/plataforma com os calcanhares e o meio do pé até retornar ao topo.'
      ];
    }
    if (/desenvolvimento|eleva[çc][ãa]o lateral|ombro/.test(n)) {
      return [
        'Mantenha o tronco estável e o abdômen travado para evitar impulso com a lombar.',
        'Eleve ou empurre os halteres/barra no plano escapular com controle, sem encolher o trapézio.',
        'Pause brevemente no topo da contração sentindo o deltoide trabalhar.',
        'Desça devagar resistindo à gravidade em 2–3 segundos.'
      ];
    }
    if (/tr[íi]ceps/.test(n)) {
      return [
        'Mantenha os cotovelos fixos próximos à cabeça ou ao tronco durante toda a série.',
        'Expire estendendo totalmente os antebraços pela força do tríceps sem abrir os cotovelos.',
        'Segure 1 segundo na extensão máxima e retorne devagar alongando bem o músculo.'
      ];
    }
    return [
      'Ajuste a postura com coluna neutra, abdômen firme e amplitude completa de movimento.',
      'Execute a fase de subida/contração com intenção e controle, expirando no esforço.',
      'Segure 1 segundo no pico da contração muscular sem usar impulso.',
      'Retorne em 2 a 3 segundos controlando a descida para maximizar a hipertrofia.'
    ];
  },

  async openExerciseDemo(exerciseName) {
    clearInterval(this._exDemoTimer);
    document.getElementById('wk-ex-demo-modal')?.remove();
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'wk-ex-demo-modal';
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`como fazer ${exerciseName} execução correta`)}`;
    const stepsPT = this._getExerciseStepsPT(exerciseName);
    modal.innerHTML = `
      <div class="modal-content" style="max-width:560px;width:94vw;max-height:90vh;overflow-y:auto;">
        <div class="modal-header">
          <div>
            <h3 style="margin:0;color:#fff;font-size:1.1rem;font-weight:800;">${this._esc(exerciseName)}</h3>
            <div style="font-size:0.74rem;color:#94a3b8;margin-top:2px;">Avatar demonstrativo & guia passo a passo</div>
          </div>
          <button type="button" class="modal-close" onclick="clearInterval(Workouts._exDemoTimer); document.getElementById('wk-ex-demo-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div id="wk-ex-demo-body" style="padding:12px 0;">
          <div style="color:#94a3b8;font-size:0.85rem;padding:28px 0;text-align:center;">Carregando avatar do exercício...</div>
        </div>
        <div class="kh-wk-demo-steps">
          <div class="kh-wk-demo-steps-title">COMO EXECUTAR PASSO A PASSO</div>
          ${stepsPT.map((s, idx) => `
            <div class="kh-wk-demo-step-row">
              <span class="kh-wk-demo-step-num">${idx + 1}</span>
              <p>${this._esc(s)}</p>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-top:12px;margin-top:12px;border-top:1px solid rgba(255,255,255,0.08);">
          <a href="${ytUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Assistir vídeo no YouTube</a>
          <button type="button" class="btn btn-primary btn-sm" onclick="clearInterval(Workouts._exDemoTimer); document.getElementById('wk-ex-demo-modal')?.remove()">Fechar</button>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        clearInterval(this._exDemoTimer);
        modal.remove();
      }
    });
    document.body.appendChild(modal);

    const db = await this._loadExerciseDb();
    const best = this._matchExerciseInDb(db, exerciseName);
    const body = document.getElementById('wk-ex-demo-body');
    if (!body) return;
    if (best && Array.isArray(best.images) && best.images.length) {
      const base = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';
      const imgs = best.images.map(p => `${base}${p}`);
      let frame = 0;
      body.innerHTML = `
        <div class="kh-wk-demo-stage">
          <img id="wk-demo-img" src="${imgs[0]}" alt="${this._esc(exerciseName)}">
          <span id="wk-demo-phase" class="kh-wk-demo-phase">Fase 1 · Posição Inicial</span>
        </div>
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:10px;">
          ${(best.primaryMuscles || []).map(m => `<span class="kh-wk-plan-badge" style="margin:0;">${this._esc(m)}</span>`).join('')}
          ${best.equipment ? `<span class="kh-wk-days-chip">${this._esc(best.equipment)}</span>` : ''}
          ${best.mechanic ? `<span class="kh-wk-days-chip">${this._esc(best.mechanic)}</span>` : ''}
        </div>
      `;
      if (imgs.length > 1) {
        this._exDemoTimer = setInterval(() => {
          const imgEl = document.getElementById('wk-demo-img');
          const phEl = document.getElementById('wk-demo-phase');
          if (!imgEl) { clearInterval(this._exDemoTimer); return; }
          frame = (frame + 1) % imgs.length;
          imgEl.src = imgs[frame];
          if (phEl) phEl.textContent = frame === 0 ? 'Fase 1 · Posição Inicial' : 'Fase 2 · Contração / Pico';
        }, 900);
      }
    } else {
      body.innerHTML = `
        <div class="kh-wk-demo-stage" style="padding:24px 16px;display:flex;flex-direction:column;align-items:center;gap:10px;">
          <svg class="kh-wk-svg-avatar" viewBox="0 0 120 120" width="110" height="110" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="60" cy="24" r="10"/>
            <path d="M35 48 L60 40 L85 48"/>
            <path class="kh-wk-svg-arm" d="M35 48 L26 70 L38 56"/>
            <path class="kh-wk-svg-arm" d="M85 48 L94 70 L82 56"/>
            <path d="M60 40 L60 76 M60 76 L44 108 M60 76 L76 108"/>
          </svg>
          <span class="kh-wk-demo-phase" style="position:static;">Avatar Guiado · Siga os passos abaixo</span>
        </div>
      `;
    }
  },

  _renderCoachBlueprintHtml() {
    const g = this._coachState.generated;
    const d = this._coachState.diet;
    const hasPlans = !!(g && Array.isArray(g.plans) && g.plans.length);
    const hasDiet = !!(d && ((Array.isArray(d.days) && d.days.length) || (Array.isArray(d.meals) && d.meals.length)));
    if (!hasPlans && !hasDiet) return '';
    const splitAccent = (split = '') => {
      const s = String(split).toUpperCase();
      if (s.includes('A')) return '#06b6d4';
      if (s.includes('B')) return '#a855f7';
      if (s.includes('C')) return '#10b981';
      if (s.includes('D')) return '#f59e0b';
      return '#6366f1';
    };

    const dietDays = Array.isArray(d?.days) && d.days.length ? d.days : null;
    const dayIdx = dietDays ? Math.min(dietDays.length - 1, Math.max(0, parseInt(this._coachState.selectedDietDay, 10) || 0)) : 0;
    const activeDayObj = dietDays ? dietDays[dayIdx] : null;
    const activeMeals = activeDayObj ? (activeDayObj.meals || []) : (d?.meals || []);
    const activeKcal = activeDayObj?.kcal || d?.targetCalories || 2200;
    const activeP = activeDayObj?.proteinG || d?.proteinG || 0;
    const activeC = activeDayObj?.carbsG || d?.carbsG || 0;
    const activeF = activeDayObj?.fatG || d?.fatG || 0;

    return `
      <div class="kh-coach-blueprint-section">
        ${hasPlans ? `
          <div class="kh-coach-blueprint-hero">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="kh-wk-plan-badge" style="margin:0;">PROTOCOLO DE TREINO</span>
                ${g.estimatedKcalPerSession ? `<span class="kh-conq-savings-pill">~${g.estimatedKcalPerSession} kcal / treino</span>` : ''}
              </div>
              <p style="font-size:0.9rem;color:#e2e8f0;line-height:1.55;margin:0;max-width:75ch;">${this._esc(g.analysis || g.coachMessage || '')}</p>
            </div>
            <button type="button" class="kh-lab-cta-white" onclick="Workouts._applyCoachPlan()">Aplicar Treino nas Fichas</button>
          </div>

          <div class="kh-coach-blueprint-grid">
            ${g.plans.map(p => `
              <div class="kh-coach-bp-card" style="--wk-accent:${splitAccent(p.split)};">
                <div class="kh-coach-bp-head">
                  <div>
                    <span class="kh-wk-plan-badge" style="margin:0 0 4px 0;">${this._esc(p.split)}</span>
                    <h4 style="margin:0;color:#fff;font-size:1rem;font-weight:800;">${this._esc(p.name)}</h4>
                  </div>
                  <span class="kh-wk-days-chip">${(p.days || []).map(id => this.WEEK_DAYS.find(d => d.id === id)?.short).filter(Boolean).join(' · ') || 'Flexível'}</span>
                </div>
                <div class="kh-coach-bp-exlist">
                  ${(p.exercises || []).map(ex => `
                    <div class="kh-coach-bp-exrow">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <div class="kh-coach-bp-exname">${this._esc(ex.name)}</div>
                          <button type="button" class="kh-wk-demo-btn" onclick="Workouts.openExerciseDemo('${this._esc(ex.name)}')" title="Ver demonstração do exercício">▶ Ver</button>
                        </div>
                        ${ex.tip ? `<div class="kh-coach-bp-extip">${this._esc(ex.tip)}</div>` : ''}
                      </div>
                      <div class="kh-coach-bp-exmeta">
                        <span class="kh-coach-bp-sets">${ex.sets}×${this._esc(ex.reps)}</span>
                        <span class="kh-coach-bp-rest">${this._fmtRestLabel(ex.restSec)} pausa</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        ${hasDiet ? `
          <div class="kh-coach-blueprint-hero" style="border-color:rgba(16,185,129,0.28);">
            <div style="flex:1;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                <span class="kh-wk-plan-badge" style="margin:0;color:#34d399;background:rgba(16,185,129,0.14);border-color:rgba(16,185,129,0.35);">${dietDays ? `CARDÁPIO SEMANAL (${dietDays.length} DIAS)` : 'PLANO ALIMENTAR PERSONALIZADO'}</span>
                <span class="kh-conq-savings-pill">${activeKcal} kcal / dia</span>
                ${activeP ? `<span class="kh-wk-days-chip">P: ${activeP}g · C: ${activeC}g · G: ${activeF}g</span>` : ''}
              </div>
              <p style="font-size:0.9rem;color:#e2e8f0;line-height:1.55;margin:0;max-width:75ch;">${this._esc(d.strategy || d.coachMessage || '')}</p>
              ${dietDays ? `
                <div class="kh-diet-days-tabs">
                  ${dietDays.map((dayObj, i) => `
                    <button type="button" class="kh-lab-goal-pill ${i === dayIdx ? 'active' : ''}" style="--gc:#10b981;" onclick="Workouts._selectDietDay(${i})">${this._esc(dayObj.day || `Dia ${i + 1}`)}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          </div>

          <div class="kh-coach-blueprint-grid">
            ${activeMeals.map(m => `
              <div class="kh-coach-bp-card" style="--wk-accent:#10b981;">
                <div class="kh-coach-bp-head">
                  <div>
                    <span class="kh-wk-plan-badge" style="margin:0 0 4px 0;">${this._esc(m.time || 'REFEIÇÃO')}</span>
                    <h4 style="margin:0;color:#fff;font-size:1rem;font-weight:800;">${this._esc(m.name)}</h4>
                  </div>
                  ${m.kcal ? `<span class="kh-wk-days-chip">${m.kcal} kcal</span>` : ''}
                </div>
                <div class="kh-coach-bp-exlist">
                  ${(m.foods || []).map(f => `
                    <div class="kh-coach-bp-exrow">
                      <div>
                        <div class="kh-coach-bp-exname">${this._esc(f.item || f.name || '')}</div>
                        ${f.note ? `<div class="kh-coach-bp-extip">${this._esc(f.note)}</div>` : ''}
                      </div>
                      <div class="kh-coach-bp-exmeta">
                        <span class="kh-coach-bp-sets">${this._esc(f.amount || '')}</span>
                      </div>
                    </div>
                  `).join('')}
                  ${m.prep ? `<div class="kh-diet-prep-box"><strong>Preparo / Receita:</strong> ${this._esc(m.prep)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  },

  _readCoachFormIntoProfile() {
    const cur = Store.workouts.getProfile();
    const isFem = (this._coachState.sex || cur.sex) === 'F';
    const hormVal = (document.getElementById('wkc-testo')?.value || '').trim();
    const profile = {
      sex: isFem ? 'F' : 'M',
      age: (document.getElementById('wkc-age')?.value || '').trim(),
      bodyFatPct: (document.getElementById('wkc-bf')?.value || '').trim(),
      heightCm: (document.getElementById('wkc-height')?.value || '').trim(),
      weightKg: (document.getElementById('wkc-weight')?.value || '').trim(),
      caloriesTarget: (document.getElementById('wkc-kcal')?.value || '').trim(),
      ...(isFem ? { hormoneNotes: hormVal } : { testosterone: hormVal }),
      daysPerWeek: parseInt(document.getElementById('wkc-days')?.value, 10) || 4,
      activities: this._getActivitiesList(cur),
      notes: (document.getElementById('wkc-notes')?.value || '').trim(),
      goal: this._coachState.goal,
      focusMuscle: this._coachState.focusMuscle
    };
    Store.workouts.saveProfile(profile);
    return profile;
  },

  async _generateStructuredWorkout(userInstruction, profile) {
    const cfg = (typeof Store !== 'undefined' && Store.haven && Store.haven.getAIConfig) ? Store.haven.getAIConfig() : {};
    const keys = cfg.apiKeys || {};
    const groqKey = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
    const geminiKey = String(keys.gemini || (cfg.provider === 'gemini' ? cfg.apiKey : '') || '').trim();
    const orKey = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim();

    if (groqKey.length <= 10 && geminiKey.length <= 10 && orKey.length <= 10) {
      throw new Error('Configure uma chave de IA (Groq, Gemini ou OpenRouter) na aba Haven IA primeiro.');
    }

    const photo = this._coachState.photoDataUrl;
    const prevPlanJson = this._coachState.generated?.plans ? JSON.stringify(this._coachState.generated.plans) : '';
    const sysPrompt = `Você é o Haven, Personal Trainer & Especialista em Fisiologia do Korhaven.
Dados do usuário:
- Altura: ${profile.heightCm || 'não informado'} cm | Peso: ${profile.weightKg || 'não informado'} kg
- Objetivo: ${profile.goal || 'Hipertrofia'} | Músculo foco: ${profile.focusMuscle || 'Corpo Todo'}
- Meta de calorias/gasto: ${profile.caloriesTarget || 'não informado'} kcal
- Testosterona/Perfil hormonal: ${profile.testosterone || 'não informado'}
- Frequência: ${profile.daysPerWeek || 4}x na semana
- Preferências/observações: ${profile.notes || 'nenhuma'}
${this._buildAssessmentPromptSummary(profile)}
${prevPlanJson ? `\nPlano atual para ajustar: ${prevPlanJson}` : ''}

Regras Científicas de Divisão Anatômica, Hipertrofia & Descanso (OBRIGATÓRIO):
1. DIVISÃO ANATÔMICA COERENTE (PROIBIDO MISTURAR SEM SENTIDO):
   - NUNCA coloque Costas + Tríceps + Bíceps juntos no mesmo treino (exceto se for Full Body 2x ou Upper Body completo).
   - Use divisões clássicas e eficientes conforme a frequência (${profile.daysPerWeek || 4}x):
     * 3x/sem: Push (Peito + Ombro Anterior/Lateral + Tríceps) / Pull (Costas + Posterior de Ombro + Bíceps) / Legs (Quadríceps + Posterior + Glúteo + Panturrilha + Abdômen).
     * 4x/sem: ABCD clássico (A: Peito + Tríceps; B: Costas + Bíceps; C: Pernas Completas + Panturrilha; D: Ombros + Abdômen/Braços) OU Upper/Lower 2x.
     * 5x/sem: ABCDE (A: Peito; B: Costas; C: Pernas; D: Ombros + Trapézio; E: Bíceps + Tríceps + Abdômen) OU PPL + Upper/Lower.
   - Ordem obrigatória em cada ficha: 2 a 3 exercícios COMPOSTOS multiarticulares primeiro, seguidos de 2 a 3 ISOLADORES/acessórios (total de 5 a 6 exercícios por ficha, sem excesso nem repetições inúteis).
2. Se houver foto corporal anexada ou avaliação física, faça uma análise técnica objetiva no campo "analysis".
3. Monte exatamente ${profile.daysPerWeek || 4} fichas de treino distribuídas nos dias da semana (days usa 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sáb, 0=Dom).
4. HIPERTROFIA REAL E TENSÃO MECÂNICA: mesmo em definição/emagrecimento, preserve massa muscular com treino sério de hipertrofia (6-10 ou 8-12 reps próximas da falha, 1-2 RIR). NUNCA transforme musculação em circuito leve de 15+ reps com descanso curto.
5. TEMPO DE DESCANSO REAL (restSec em segundos):
   - Exercícios COMPOSTOS / multiarticulares (Agachamento, Leg Press, Supino, Remada, Puxada, Desenvolvimento, Terra, Stiff, Barra Fixa, Paralelas): OBRIGATÓRIO usar entre 180 e 240 segundos (3 a 4 minutos)!
   - Exercícios ISOLADORES / acessórios (Elevação Lateral, Tríceps, Bíceps, Extensora, Flexora, Panturrilha, Crucifixo): usar entre 120 e 180 segundos (2 a 3 minutos).
   - NUNCA coloque 60s em exercícios de hipertrofia/força.
6. Responda EXCLUSIVAMENTE um JSON válido (sem markdown, sem crases):
{
  "analysis": "análise corporal/biométrica e estratégia de hipertrofia em 2 frases diretas",
  "estimatedKcalPerSession": 420,
  "coachMessage": "resumo curto e natural em português do Brasil (máximo 2 frases)",
  "plans": [
    {
      "split": "TREINO A",
      "name": "Peito, Ombro & Tríceps",
      "days": [1, 4],
      "exercises": [
        { "name": "Supino Reto Barra", "sets": 4, "reps": "6-10", "restSec": 210, "weight": 0, "tip": "Controle 2-3s na excêntrica, 1-2 RIR" }
      ]
    }
  ]
}`;

    const normalizeRestForHypertrophy = (obj) => {
      if (!obj || !Array.isArray(obj.plans) || !obj.plans.length) return null;
      const wantsCircuit = /(circuito|hiit|metab[óo]lico|60s|45s)/i.test(`${userInstruction} ${profile.notes || ''}`);
      if (!wantsCircuit) {
        const compoundRx = /(supino|agachamento|leg press|terra|stiff|remada|puxada|barra fixa|desenvolvimento|hack|afundo|b[úu]lgaro|paralela)/i;
        const cardioRx = /(esteira|caminhada|corrida|bicicleta|bike|el[íi]ptico|cardio|corda)/i;
        obj.plans.forEach(p => {
          (p.exercises || []).forEach(ex => {
            if (cardioRx.test(ex.name || '')) return;
            const cur = parseInt(ex.restSec, 10) || 0;
            if (compoundRx.test(ex.name || '')) {
              if (cur < 180) ex.restSec = 180;
              if (cur > 240) ex.restSec = 240;
            } else {
              if (cur < 120) ex.restSec = 150;
            }
          });
        });
      }
      return obj;
    };

    const parseJsonOnly = (raw) => {
      try {
        const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```json|```/gi, '').trim();
        const m = cleaned.match(/\{[\s\S]*\}/);
        if (!m) return null;
        const obj = JSON.parse(m[0]);
        return normalizeRestForHypertrophy(obj);
      } catch (e) { return null; }
    };

    const userContentOpenAI = photo
      ? [{ type: 'text', text: userInstruction }, { type: 'image_url', image_url: { url: photo } }]
      : userInstruction;

    // Ranking dos melhores modelos disponíveis para montagem de treino
    if (geminiKey.length > 10) {
      for (const gemM of ['gemini-2.5-pro', 'gemini-2.5-flash']) {
        try {
          const parts = [{ text: `${sysPrompt}\n\nPedido: ${userInstruction}` }];
          if (photo) parts.push({ inline_data: { mime_type: 'image/jpeg', data: photo.split(',')[1] || '' } });
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gemM}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.35, maxOutputTokens: 3400, responseMimeType: 'application/json' } })
          });
          if (res.ok) {
            const d = await res.json();
            const txt = (d?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
            const parsed = parseJsonOnly(txt);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }

    if (orKey.length > 10) {
      const cfgModel = cfg?.modelsByProvider?.openrouter;
      const orModels = [...new Set([
        cfgModel,
        'qwen/qwen3-235b-a22b:free',
        'meta/muse-ember-1.1:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemma-4-31b-it:free'
      ].filter(Boolean))];
      for (const om of orModels) {
        try {
          const body = {
            model: om,
            temperature: 0.3,
            max_tokens: 4500,
            messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userContentOpenAI }]
          };
          if (/muse/i.test(om)) body.reasoning = { effort: 'low' };
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}`, 'HTTP-Referer': location.origin || 'https://korhaven.app', 'X-Title': 'Korhaven Dashboard' },
            body: JSON.stringify(body)
          });
          if (res.ok) {
            const d = await res.json();
            const parsed = parseJsonOnly(d?.choices?.[0]?.message?.content);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }

    if (groqKey.length > 10) {
      const gModels = photo
        ? ['meta-llama/llama-4-maverick-17b-128e-instruct', 'meta-llama/llama-4-scout-17b-16e-instruct']
        : ['llama-3.3-70b-versatile'];
      for (const gm of gModels) {
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
            body: JSON.stringify({
              model: gm,
              temperature: 0.3,
              max_tokens: 4096,
              ...(photo ? {} : { response_format: { type: 'json_object' } }),
              messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userContentOpenAI }]
            })
          });
          if (res.ok) {
            const d = await res.json();
            const parsed = parseJsonOnly(d?.choices?.[0]?.message?.content);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }

    throw new Error('Não consegui estruturar as fichas agora. Tente novamente.');
  },

  async _generateStructuredDiet(userInstruction, profile) {
    const cfg = (typeof Store !== 'undefined' && Store.haven && Store.haven.getAIConfig) ? Store.haven.getAIConfig() : {};
    const keys = cfg.apiKeys || {};
    const groqKey = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
    const geminiKey = String(keys.gemini || (cfg.provider === 'gemini' ? cfg.apiKey : '') || '').trim();
    const orKey = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim();
    if (groqKey.length <= 10 && geminiKey.length <= 10 && orKey.length <= 10) {
      throw new Error('Configure uma chave de IA (Groq, Gemini ou OpenRouter) na aba Haven IA primeiro.');
    }

    const met = this._computeMetabolicStats(profile);
    const actsDesc = met.activities.length
      ? met.activities.map(a => `${a.name} ${a.perWeek}x/sem (~${a.kcalPerSession} kcal/sessão)`).join(', ')
      : 'nenhuma atividade extra informada';
    const isFem = met.sex === 'F';
    const instrLower = String(userInstruction || '').toLowerCase();
    const daysMatch = instrLower.match(/\b(3|tr[êe]s|4|quatro|5|cinco|6|seis|7|sete)\s*dias?\b/);
    const wordToNum = { 'três': 3, 'tres': 3, 'quatro': 4, 'cinco': 5, 'seis': 6, 'sete': 7 };
    let multiDaysCount = daysMatch ? (parseInt(daysMatch[1], 10) || wordToNum[daysMatch[1]] || 7) : 0;
    if (!multiDaysCount) {
      // Sempre gera plano semanal regrado (7 dias) por padrão, a menos que o usuário peça explicitamente 1 dia
      multiDaysCount = /\b(1|um)\s*dia\b/i.test(instrLower) ? 0 : 7;
    }
    const wants7Days = multiDaysCount > 0;
    const dayLabels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].slice(0, multiDaysCount || 7);
    const waterLiters = profile.weightKg ? (Math.round((Number(profile.weightKg) * 0.035) * 10) / 10).toFixed(1) : '3.5';
    const sysPrompt = `Você é um NUTRICIONISTA CLÍNICO & ESPORTIVO especialista em composição corporal, déficit calórico seguro e metabolismo ${isFem ? 'FEMININO' : 'MASCULINO'}.
Dados clínicos do paciente:
- Sexo biológico: ${isFem ? 'FEMININO' : 'MASCULINO'} | Idade: ${met.age} anos
- Altura: ${profile.heightCm || 'não informado'} cm | Peso: ${profile.weightKg || 'não informado'} kg | IMC: ${met.imc}
- % Gordura corporal: ${met.bfPct ? `${met.bfPct}% (Massa Magra estimada: ${met.leanMassKg} kg)` : 'não informado'}
- TMB (${met.leanMassKg > 15 ? 'Katch-McArdle' : 'Mifflin-St Jeor'}): ${met.bmr || 'não calculada'} kcal/dia
- Gasto Diário Total (TDEE c/ treinos): ${met.tdee || 'não calculado'} kcal/dia
- Meta calórica calculada/sugerida: ${profile.caloriesTarget || met.recommendedTargetKcal || 2100} kcal/dia (Delta: ${met.recommendedDelta || -500} kcal/dia) | Proteína alvo sugerida: ~${met.recommendedProteinG} g/dia | Água: ${waterLiters} L/dia
- Perfil hormonal: ${isFem ? (profile.hormoneNotes || 'não informado (considerar saúde feminina, ferro, cálcio e sensibilidade energética)') : (profile.testosterone || 'não informado')}
- Esportes semanais: Academia ${met.gymDays}x/sem (~${met.gymKcal} kcal/sessão), Extras: ${actsDesc}
- Objetivo: ${profile.goal || 'Definição / Hipertrofia'} | Preferências/observações: ${profile.notes || 'alimentos acessíveis do dia a dia brasileiro'}
${this._buildAssessmentPromptSummary(profile)}

Regras Nutricionais de DIETA REGRADA (PROIBIDO dar suposições vagas):
1. Calcule o déficit calórico seguro para preservar massa magra (nunca dieta extrema abaixo de ${isFem ? 1300 : 1600} kcal). Inclua a meta de água (${waterLiters} L/dia) no campo "strategy".
2. ${isFem ? 'Para perfil feminino: priorize saciedade, aporte de ferro/cálcio/fibras, proteínas magras e distribuição equilibrada de carboidratos.' : 'Para perfil masculino: priorize proteína alta (~1.8-2.2g/kg de massa magra/peso alvo), gorduras essenciais e carboidratos concentrados ao redor do treino.'}
3. CADA DIA DEVE TER EXATAMENTE 5 A 6 REFEIÇÕES COM HORÁRIO FIXO (ex: 07:30 Café da Manhã, 10:00 Lanche da Manhã, 13:00 Almoço, 16:30 Pré-Treino, 20:00 Jantar/Pós-Treino, 22:00 Ceia), com gramas exatas, opção de substituição no campo "note" (ex: "ou 140g de patinho") e preparo prático no campo "prep".
${wants7Days ? `4. VARIAÇÃO DE ${multiDaysCount} DIAS (${dayLabels.join(', ')}): Gere exatamente ${multiDaysCount} dias variando proteínas (frango, patinho/acém magro, tilápia/peixe, ovos, lombo suíno, whey), carboidratos (arroz, batata, mandioca, macarrão, aveia, tapioca, frutas) e receitas práticas entre os dias. Responda EXCLUSIVAMENTE um JSON válido:
{
  "targetCalories": 2300,
  "proteinG": 200,
  "carbsG": 210,
  "fatG": 70,
  "strategy": "Explicação objetiva do déficit/superávit considerando TMB e treinos em 2 frases",
  "coachMessage": "Resumo curto e motivador em português (máx 2 frases)",
  "days": [
    {
      "day": "Seg",
      "kcal": 2300,
      "proteinG": 200,
      "carbsG": 210,
      "fatG": 70,
      "meals": [
        { "time": "07:30", "name": "Café da Manhã", "kcal": 520, "prep": "Bater os ovos com aveia e banana amassada e dourar na frigideira por 3 min.", "foods": [{ "item": "Ovos inteiros", "amount": "4 unid", "note": "" }, { "item": "Aveia em flocos", "amount": "40g", "note": "" }] }
      ]
    }
  ]
}` : `Responda EXCLUSIVAMENTE um JSON válido:
{
  "targetCalories": 2300,
  "proteinG": 200,
  "carbsG": 210,
  "fatG": 70,
  "strategy": "Explicação objetiva do déficit/superávit considerando TMB e esportes em 2 frases",
  "coachMessage": "Resumo curto e motivador em português (máx 2 frases)",
  "meals": [
    {
      "time": "07:30",
      "name": "Café da Manhã",
      "kcal": 480,
      "prep": "Mexer os ovos em fogo baixo com 1 fio de azeite e servir com o pão na chapa.",
      "foods": [
        { "item": "Ovos inteiros mexidos", "amount": "4 unidades", "note": "Proteína base" },
        { "item": "Pão francês ou integral", "amount": "50g (1 unid.)", "note": "" }
      ]
    }
  ]
}`}`;

    const parseDiet = (raw) => {
      try {
        const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```json|```/gi, '').trim();
        const m = cleaned.match(/\{[\s\S]*\}/);
        if (!m) return null;
        const obj = JSON.parse(m[0]);
        if (obj && Array.isArray(obj.days) && obj.days.length > 0) return obj;
        return (obj && Array.isArray(obj.meals) && obj.meals.length > 0) ? obj : null;
      } catch (e) { return null; }
    };

    const maxTok = wants7Days ? 7800 : 3200;

    // Ranking dos melhores modelos disponíveis para montagem de dieta
    if (geminiKey.length > 10) {
      for (const gemM of ['gemini-2.5-pro', 'gemini-2.5-flash']) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gemM}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: `${sysPrompt}\n\nPedido: ${userInstruction}` }] }], generationConfig: { temperature: 0.35, maxOutputTokens: 8192, responseMimeType: 'application/json' } })
          });
          if (res.ok) {
            const d = await res.json();
            const parsed = parseDiet((d?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n'));
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }
    if (orKey.length > 10) {
      const cfgModel = cfg?.modelsByProvider?.openrouter;
      const orModels = [...new Set([cfgModel, 'qwen/qwen3-235b-a22b:free', 'meta/muse-ember-1.1:free', 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-4-31b-it:free'].filter(Boolean))];
      for (const om of orModels) {
        try {
          const body = { model: om, temperature: 0.35, max_tokens: maxTok, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userInstruction }] };
          if (/muse/i.test(om)) body.reasoning = { effort: 'low' };
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}`, 'HTTP-Referer': location.origin || 'https://korhaven.app', 'X-Title': 'Korhaven Dashboard' },
            body: JSON.stringify(body)
          });
          if (res.ok) {
            const d = await res.json();
            const parsed = parseDiet(d?.choices?.[0]?.message?.content);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }
    if (groqKey.length > 10) {
      for (const gm of ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
            body: JSON.stringify({ model: gm, temperature: 0.3, max_tokens: wants7Days ? 7500 : 3200, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userInstruction }] })
          });
          if (res.ok) {
            const d = await res.json();
            const parsed = parseDiet(d?.choices?.[0]?.message?.content);
            if (parsed) return parsed;
          }
        } catch (e) {}
      }
    }
    throw new Error('Não consegui montar a dieta agora. Tente novamente.');
  },

  async _generateCoachDiet() {
    if (typeof Haven !== 'undefined' && Haven._unlockAudio) Haven._unlockAudio();
    const profile = this._readCoachFormIntoProfile();
    this._coachState.isLoading = true;
    const area = document.getElementById('wk-coach-result-area');
    if (area) area.innerHTML = this._renderCoachResultHtml();
    const stEl = document.getElementById('wkc-status-txt');
    if (stEl) stEl.textContent = 'Calculando calorias, Jiu-Jitsu, corrida e dieta...';
    const orbEl = document.getElementById('wkc-orb');
    if (orbEl) orbEl.classList.add('thinking');

    try {
      const diet = await this._generateStructuredDiet('Monte meu plano alimentar completo diário com alimentos e quantidades exatas para meu objetivo e rotina de treinos.', profile);
      this._coachState.diet = diet;
      Store.workouts.saveCoachBlueprint({ diet });
      const msg = [diet.strategy, diet.coachMessage].filter(Boolean).join(' ').trim();
      if (msg) {
        this._coachState.chat.push({ role: 'ai', text: msg });
        Store.workouts.saveCoachChat(this._coachState.chat);
        this._speakCoach(msg);
      }
      Utils.toast('Dieta personalizada montada pelo Haven!', 'success');
    } catch (err) {
      Utils.toast(err?.message || 'Erro ao montar dieta.', 'warning');
    } finally {
      this._coachState.isLoading = false;
      if (orbEl) orbEl.classList.remove('thinking');
      const areaAfter = document.getElementById('wk-coach-result-area');
      if (areaAfter) areaAfter.innerHTML = this._renderCoachResultHtml();
      const bpAfter = document.getElementById('wk-coach-blueprint-wrap');
      if (bpAfter) bpAfter.innerHTML = this._renderCoachBlueprintHtml();
    }
  },

  async _generateCoachPlan() {
    if (typeof Haven !== 'undefined' && Haven._unlockAudio) Haven._unlockAudio();
    const profile = this._readCoachFormIntoProfile();
    this._coachState.isLoading = true;
    const area = document.getElementById('wk-coach-result-area');
    if (area) area.innerHTML = this._renderCoachResultHtml();
    const stEl = document.getElementById('wkc-status-txt');
    if (stEl) stEl.textContent = 'Analisando seus dados e montando fichas...';
    const orbEl = document.getElementById('wkc-orb');
    if (orbEl) orbEl.classList.add('thinking');
    const photoBox = document.getElementById('wk-coach-photo-box');
    const prev = document.getElementById('wk-coach-photo-prev');
    if (this._coachState.photoDataUrl && photoBox && prev && !prev.querySelector('.kh-scan-beam')) {
      photoBox.classList.add('is-scanning');
      prev.insertAdjacentHTML('beforeend', '<span class="kh-scan-beam"></span>');
    }

    try {
      const res = await this._generateStructuredWorkout('Analise minha foto (se enviada), meus dados biométricos e monte minha divisão completa de treino com séries, repetições e tempo de pausa.', profile);
      this._coachState.generated = res;
      Store.workouts.saveCoachBlueprint({ generated: res });
      if (res.analysis) Store.workouts.saveProfile({ bodyAnalysis: res.analysis });
      const spokenSummary = [res.analysis, res.coachMessage].filter(Boolean).join(' ').trim();
      if (res.coachMessage) {
        this._coachState.chat.push({ role: 'ai', text: res.coachMessage });
        Store.workouts.saveCoachChat(this._coachState.chat);
      }
      if (spokenSummary) this._speakCoach(spokenSummary);
      const applyBtn = document.getElementById('wkc-apply-btn');
      if (applyBtn) applyBtn.style.display = 'inline-flex';
      Utils.toast('Treino personalizado montado pelo Haven!', 'success');
    } catch (err) {
      Utils.toast(err?.message || 'Erro ao montar treino.', 'warning');
    } finally {
      this._coachState.isLoading = false;
      if (orbEl) orbEl.classList.remove('thinking');
      if (photoBox) photoBox.classList.remove('is-scanning');
      document.querySelector('#wk-coach-photo-prev .kh-scan-beam')?.remove();
      const areaAfter = document.getElementById('wk-coach-result-area');
      if (areaAfter) areaAfter.innerHTML = this._renderCoachResultHtml();
      const bpAfter = document.getElementById('wk-coach-blueprint-wrap');
      if (bpAfter) bpAfter.innerHTML = this._renderCoachBlueprintHtml();
    }
  },

  _cleanCoachSpeech(text) {
    return String(text || '')
      .replace(/\b(raven|harv|heaven|havin|rave|reven|rami|ramy)\b/gi, 'Haven')
      .replace(/\b(corhaven|kohaven|cor haven|corral|korral)\b/gi, 'Korhaven')
      .replace(/\b(alter|alteres|altér)\b/gi, 'halter')
      .replace(/\b(subino|supinu)\b/gi, 'supino')
      .replace(/\b(cérias|cerias)\b/gi, 'séries')
      .replace(/\b(agaxamento)\b/gi, 'agachamento')
      .replace(/\b(testo\s*esterona)\b/gi, 'testosterona')
      .replace(/\b(quero que voc[êe]\s+)montou\b/gi, '$1monte')
      .replace(/\b(quero que voc[êe]\s+)fez\b/gi, '$1faça')
      .replace(/\b(quero que voc[êe]\s+)criou\b/gi, '$1crie')
      .replace(/\s+/g, ' ')
      .trim();
  },

  _isCoachSpeaking() {
    if (typeof Haven !== 'undefined') {
      if (Haven._audioSource) return true;
      if (Haven._currentAudio && !Haven._currentAudio.paused) return true;
    }
    if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) return true;
    return false;
  },

  _onCoachOrbTap() {
    if (typeof Haven !== 'undefined' && Haven._unlockAudio) Haven._unlockAudio();
    // 1) Se estiver gravando, para e envia
    if (this._coachState.isRecording) {
      this._stopCoachMic(false);
      return;
    }
    // 2) Se o Haven estiver falando, aperta para ele PARAR de falar na hora!
    if (this._isCoachSpeaking()) {
      if (typeof Haven !== 'undefined' && Haven.stopSpeaking) Haven.stopSpeaking();
      clearInterval(this._coachState._speakPoll);
      const orb = document.getElementById('wkc-orb');
      if (orb) orb.classList.remove('speaking');
      const st = document.getElementById('wkc-status-txt');
      if (st) st.textContent = 'Voz interrompida · Toque na esfera para falar';
      return;
    }
    // 3) Senão, começa a ouvir você!
    this._toggleCoachMic();
  },

  _speakCoach(text) {
    if (!this._coachState.voiceEnabled || !text) return;
    if (typeof Haven !== 'undefined' && typeof Haven._speakText === 'function') {
      Haven._speakText(String(text));
      const orb = document.getElementById('wkc-orb');
      const st = document.getElementById('wkc-status-txt');
      if (orb) orb.classList.add('speaking');
      if (st) st.textContent = 'Falando... toque na esfera para parar';
      clearInterval(this._coachState._speakPoll);
      this._coachState._speakPoll = setInterval(() => {
        if (!this._isCoachSpeaking()) {
          clearInterval(this._coachState._speakPoll);
          const o = document.getElementById('wkc-orb');
          const s = document.getElementById('wkc-status-txt');
          if (o) o.classList.remove('speaking');
          if (s && !this._coachState.isRecording && !this._coachState.isLoading) {
            s.textContent = 'Toque na esfera para falar';
          }
        }
      }, 350);
    }
  },

  _toggleCoachVoice() {
    this._coachState.voiceEnabled = !this._coachState.voiceEnabled;
    const btn = document.getElementById('wkc-voice-toggle');
    if (btn) {
      btn.classList.toggle('active', this._coachState.voiceEnabled);
      btn.textContent = this._coachState.voiceEnabled ? 'Voz: ON' : 'Voz: OFF';
    }
    if (!this._coachState.voiceEnabled && typeof Haven !== 'undefined' && Haven.stopSpeaking) {
      Haven.stopSpeaking();
    }
  },

  _closeHavenCoachModal() {
    this._stopCoachMic(true);
    if (typeof Haven !== 'undefined' && Haven.stopSpeaking) Haven.stopSpeaking();
    document.getElementById('wk-haven-coach-modal')?.remove();
  },

  _setCoachMicUI(recording) {
    this._coachState.isRecording = recording;
    const btn = document.getElementById('wkc-mic-btn');
    if (btn) btn.classList.toggle('is-recording', recording);
    const orb = document.getElementById('wkc-orb');
    if (orb) orb.classList.toggle('listening', recording);
    const st = document.getElementById('wkc-status-txt');
    if (st) st.textContent = recording ? 'Ouvindo você... toque na esfera para parar e enviar' : 'Toque na esfera para falar';
    const inp = document.getElementById('wkc-chat-input');
    if (inp) inp.placeholder = recording ? 'Ouvindo você... toque no microfone para enviar' : 'Fale ou digite aqui (ex: monta meu treino ou troca supino por halter)...';
  },

  async _toggleCoachMic() {
    if (this._coachState.isRecording) {
      this._stopCoachMic(false);
      return;
    }
    if (typeof Haven !== 'undefined' && Haven.stopSpeaking) Haven.stopSpeaking();

    const canWhisper = typeof HavenAI !== 'undefined' && HavenAI.hasGroqKey && HavenAI.hasGroqKey() && navigator.mediaDevices?.getUserMedia && window.MediaRecorder;
    if (canWhisper) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const rec = new MediaRecorder(stream, { mimeType: mime });
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        rec.onstop = async () => {
          stream.getTracks().forEach(t => t.stop());
          this._coachState._mediaRecorder = null;
          this._setCoachMicUI(false);
          if (this._coachState._cancelMic || !chunks.length) return;
          const blob = new Blob(chunks, { type: mime });
          const inp = document.getElementById('wkc-chat-input');
          if (inp) inp.value = 'Transcrevendo áudio...';
          try {
            const rawTxt = await HavenAI.transcribeAudioGroq(blob, mime);
            const cleanTxt = this._cleanCoachSpeech(rawTxt);
            if (inp) inp.value = cleanTxt;
            if (cleanTxt) await this._sendCoachChat();
          } catch (err) {
            if (inp) inp.value = '';
            Utils.toast('Não consegui transcrever o áudio agora.', 'warning');
          }
        };
        this._coachState._cancelMic = false;
        this._coachState._mediaRecorder = rec;
        rec.start();
        this._setCoachMicUI(true);
        return;
      } catch (e) {}
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      Utils.toast('Microfone indisponível. Configure o Groq no Haven para voz.', 'warning');
      return;
    }
    const sr = new SR();
    sr.lang = 'pt-BR';
    sr.interimResults = false;
    sr.onresult = (ev) => {
      const txt = this._cleanCoachSpeech(ev.results?.[0]?.[0]?.transcript || '');
      const inp = document.getElementById('wkc-chat-input');
      if (inp) inp.value = txt;
      if (txt) this._sendCoachChat();
    };
    sr.onend = () => {
      this._coachState._recognition = null;
      this._setCoachMicUI(false);
    };
    this._coachState._recognition = sr;
    this._setCoachMicUI(true);
    sr.start();
  },

  _stopCoachMic(cancel = false) {
    this._coachState._cancelMic = cancel;
    if (this._coachState._mediaRecorder && this._coachState._mediaRecorder.state !== 'inactive') {
      try { this._coachState._mediaRecorder.stop(); } catch (e) {}
    }
    if (this._coachState._recognition) {
      try { this._coachState._recognition.stop(); } catch (e) {}
    }
    this._setCoachMicUI(false);
  },

  _clearCoachChat() {
    if (typeof Haven !== 'undefined' && Haven.stopSpeaking) Haven.stopSpeaking();
    this._coachState.chat = [];
    this._coachState.generated = null;
    this._coachState.diet = null;
    Store.workouts.saveCoachChat([]);
    Store.workouts.saveCoachBlueprint({ generated: null, diet: null });
    const applyBtn = document.getElementById('wkc-apply-btn');
    if (applyBtn) applyBtn.style.display = 'none';
    const area = document.getElementById('wk-coach-result-area');
    if (area) area.innerHTML = this._renderCoachResultHtml();
    const bp = document.getElementById('wk-coach-blueprint-wrap');
    if (bp) bp.innerHTML = '';
    Utils.toast('Conversa limpa. Sua memória esportiva foi preservada.', 'info');
  },

  async _searchSportsWeb(query) {
    const q = String(query || '').trim();
    if (!q) return 'Consulta vazia.';
    const results = [];
    for (const lang of ['pt', 'en']) {
      try {
        const sr = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&utf8=1&format=json&origin=*`);
        if (sr.ok) {
          const d = await sr.json();
          const top = (d?.query?.search || [])[0];
          if (top?.title) {
            const ex = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(top.title)}&format=json&origin=*`);
            if (ex.ok) {
              const ed = await ex.json();
              const page = Object.values(ed?.query?.pages || {})[0];
              if (page?.extract) results.push(`[${lang.toUpperCase()} - ${page.title}]: ${String(page.extract).slice(0, 650)}`);
            }
          }
        }
      } catch (e) {}
      if (results.length >= 2) break;
    }
    return results.length ? results.join('\n\n') : `Nenhum artigo direto encontrado para "${q}". Use consenso científico de fisiologia do exercício.`;
  },

  _autoExtractCoachMemory(txt) {
    const raw = String(txt || '').trim();
    if (!raw || raw.length < 4) return;
    if (/\b(\d{2,3}\s*kg|\d[.,]\d{2}\s*m|jiu[\s-]*jitsu|boxe|muay|calistenia|nata[çc][ãa]o|corrida|corro|futebol|ciclismo|crossfit|les[ãa]o|joelho|ombro|lombar|alergia|intoler[âa]ncia|vegetariano|vegano)\b/i.test(raw)) {
      Store.workouts.addCoachMemory(raw.slice(0, 180));
    }
  },

  async _askCoachBrain(txt, profile) {
    this._autoExtractCoachMemory(txt);
    const historyBefore = this._coachState.chat.slice(0, -1);
    const lastAiMsg = [...historyBefore].reverse().find(m => m.role === 'ai')?.text || '';
    const lastUserMsg = [...historyBefore].reverse().find(m => m.role === 'user')?.text || '';

    // 1) Smart Confirmation Guard: "Pode", "Sim", "Manda", "Beleza" após o Haven oferecer montar treino e/ou dieta
    const aiOfferedPlan = /(mont(ar|o|e)|cri(ar|o|e)|fazer|gerar|estrutur(ar|o|e)|plano|treino|ficha|dieta|card[áa]pio|quer que eu|posso)/i.test(lastAiMsg);
    const userConfirmed = txt.length <= 75 && /\b(pode|pode ser|pode sim|sim|bora|claro|manda|manda ver|faz|faz isso|monte|monta|quero|quero sim|vai|com certeza|pode montar|pode fazer|fechado|isso|ok|beleza|combinado)\b/i.test(txt);

    // 2) Disparo Direto de Pedido Explícito: "monta/monte/montou uma dieta...", "5 dias", "receitas"
    const directWantsDiet = /\b(mont\w*|cri\w*|fa[çz]\w*|fez|ger\w*|pass\w*|varia\w*|receitas?|quero)\b[^.?!]*\b(dieta|card[áa]pio|alimenta\w*|plano alimentar|(?:3|4|5|6|7|tr[êe]s|cinco|sete)\s*dias|receitas?)\b/i.test(txt)
      || /\b(varia[çc][ãa]o|(?:3|4|5|6|7|tr[êe]s|cinco|sete)\s*dias|receitas?)\b[^.?!]*\b(dieta|receita|card[áa]pio|comer|refei[çc])\b/i.test(txt);
    const directWantsWorkout = /\b(mont\w*|cri\w*|fa[çz]\w*|fez|ger\w*|pass\w*)\b[^.?!]*\b(treino|ficha|divis[ãa]o|rotina de treino|protocolo)\b/i.test(txt);

    if ((aiOfferedPlan && userConfirmed) || directWantsDiet || directWantsWorkout) {
      const wantsBoth = (aiOfferedPlan && userConfirmed && /dieta|card[áa]pio/i.test(lastAiMsg) && /treino|ficha/i.test(lastAiMsg))
        || (directWantsDiet && directWantsWorkout);
      const wantsDiet = wantsBoth || directWantsDiet || (aiOfferedPlan && userConfirmed && /dieta|card[áa]pio|alimenta/i.test(`${lastAiMsg} ${lastUserMsg}`) && !/treino|ficha/i.test(lastAiMsg));
      const wantsWorkout = wantsBoth || directWantsWorkout || (aiOfferedPlan && userConfirmed && !wantsDiet);

      const instruction = [lastUserMsg, txt].filter(Boolean).join('. ');
      const msgs = [];
      if (wantsWorkout) {
        const res = await this._generateStructuredWorkout(instruction, profile);
        this._coachState.generated = res;
        Store.workouts.saveCoachBlueprint({ generated: res });
        if (res.analysis) Store.workouts.saveProfile({ bodyAnalysis: res.analysis });
        const applyBtn = document.getElementById('wkc-apply-btn');
        if (applyBtn) applyBtn.style.display = 'inline-flex';
        if (res.analysis) msgs.push(res.analysis);
        if (res.coachMessage) msgs.push(res.coachMessage);
      }
      if (wantsDiet) {
        const diet = await this._generateStructuredDiet(instruction, profile);
        this._coachState.diet = diet;
        Store.workouts.saveCoachBlueprint({ diet });
        if (diet.strategy) msgs.push(diet.strategy);
        if (diet.coachMessage) msgs.push(diet.coachMessage);
      }
      if (msgs.length) return msgs.join(' ').trim();
      return 'Pronto! Montei seu protocolo completo abaixo.';
    }

    const aiCfg = (typeof Store !== 'undefined' && Store.haven?.getAIConfig) ? Store.haven.getAIConfig() : {};
    const groqKey = String(aiCfg?.apiKeys?.groq || (aiCfg?.provider === 'groq' ? aiCfg?.apiKey : '') || '').trim();
    const orKey = String(aiCfg?.apiKeys?.openrouter || (aiCfg?.provider === 'openrouter' ? aiCfg?.apiKey : '') || '').trim();
    const geminiKey = String(aiCfg?.apiKeys?.gemini || (aiCfg?.provider === 'gemini' ? aiCfg?.apiKey : '') || '').trim();
    if (groqKey.length <= 10 && orKey.length <= 10 && geminiKey.length <= 10) {
      throw new Error('Configure uma chave de IA (Groq, OpenRouter ou Gemini) na aba Haven IA primeiro.');
    }

    const memories = Store.workouts.getCoachMemory();
    const plans = Store.workouts.getPlans();
    const sessions = Store.workouts.getSessions().slice(0, 5);
    const prs = Store.workouts.getPRs();
    const prList = Object.values(prs || {}).sort((a, b) => (b.weight || 0) - (a.weight || 0));
    const runs = (typeof Store.runs !== 'undefined' && Store.runs.getAll) ? Store.runs.getAll().slice(0, 5) : [];
    const draftPlans = this._coachState.generated?.plans || [];
    const met = this._computeMetabolicStats(profile);

    const actsSummary = met.activities.length
      ? met.activities.map(a => `${a.name} (${a.perWeek}x/sem, ${a.minutes}min, MET ${a.met} = ~${a.kcalPerSession} kcal/sessão)`).join(' | ')
      : 'nenhuma atividade extra registrada ainda';

    const sysPrompt = `Você é o Haven Sports Coach & Nutricionista Esportivo do Korhaven — uma inteligência artificial completa, livre e especialista em musculação, hipertrofia, dietas, nutrição, suplementação e QUALQUER atividade física ou esporte (Boxe, Jiu-Jitsu, Muay Thai, Calistenia, Corrida, Natação, Ciclismo, CrossFit, Futebol, Beach Tennis, etc.).
BLOQUEIO DE DOMÍNIO ESTRITO:
- Você atua EXCLUSIVAMENTE com treino, musculação, qualquer esporte/atividade física, fisiologia, recuperação, sono esportivo e dieta/nutrição.
- NUNCA fale sobre finanças, dinheiro, saldo bancário, cartões, investimentos, dívidas ou assuntos fora de saúde física/esporte/dieta.

DADOS BIOMÉTRICOS E GASTO CALÓRICO CALCULADO DO ATLETA:
- Sexo biológico: ${met.sex === 'F' ? 'FEMININO (adaptar perguntas e metabolismo feminino; não perguntar sobre testosterona masculina)' : 'MASCULINO'} | Idade: ${met.age} anos
- Altura: ${profile.heightCm || 'não informado'} cm | Peso: ${profile.weightKg || 'não informado'} kg | IMC: ${met.imc}
- % Gordura: ${met.bfPct ? `${met.bfPct}% (Massa Magra: ${met.leanMassKg} kg)` : 'não informado'}
- TMB: ${met.bmr || 'não calculada'} kcal/dia | Gasto Diário Total (TDEE c/ esportes): ${met.tdee || 'não calculado'} kcal/dia
- Déficit/Meta sugerida: ${met.recommendedTargetKcal || '—'} kcal/dia (${met.recommendedDelta} kcal/dia) · Proteína sugerida: ~${met.recommendedProteinG} g/dia
- Perfil hormonal: ${met.sex === 'F' ? (profile.hormoneNotes || 'não informado (ciclo menstrual / saúde hormonal feminina)') : (profile.testosterone || 'não informado')}
- Musculação: ${met.gymDays}x/sem (~${met.gymKcal} kcal/sessão de 60min)
- Outras atividades na rotina: ${actsSummary}
- Objetivo: ${profile.goal || 'não informado'} | Músculo foco: ${profile.focusMuscle || 'Corpo Todo'}
- Meta calórica informada: ${profile.caloriesTarget || 'não informada'} kcal | Testosterona: ${profile.testosterone || 'não informado'}
- Preferências/Observações: ${profile.notes || 'nenhuma'}
- Análise corporal prévia: ${profile.bodyAnalysis || 'nenhuma'}
- Foto corporal anexada: ${this._coachState.photoDataUrl ? 'SIM' : 'NÃO'}
${this._buildAssessmentPromptSummary(profile)}

MEMÓRIA ESPORTIVA DE LONGO PRAZO:
${memories.length ? memories.map(m => `- ${m.text || m.fact || ''}`).filter(Boolean).join('\n') : '- Nenhuma memória salva ainda.'}

TREINOS E HISTÓRICO RECENTE:
- Fichas salvas: ${plans.length ? plans.map(p => `${p.split}: ${p.name} (${(p.exercises || []).length} ex.)`).join(' | ') : 'nenhuma'}
- Rascunho atual do Coach: ${draftPlans.length ? draftPlans.map(p => `${p.split}: ${p.name}`).join(' | ') : 'nenhum'}
- Últimas sessões de academia: ${sessions.length ? sessions.map(s => `${s.date}: ${s.name || 'Treino'} (${s.volume || 0} kg)`).join(' | ') : 'nenhuma'}
- Recordes (PRs): ${prList.length ? prList.slice(0, 6).map(p => `${p.name}: ${p.weight}kg`).join(', ') : 'nenhum'}
- Últimas corridas: ${runs.length ? runs.map(r => `${r.date}: ${Number(r.distanceKm || 0).toFixed(1)}km`).join(' | ') : 'nenhuma'}

REGRAS DE RESPOSTA, COMPREENSÃO E AÇÕES:
1. COMPREENSÃO INTELIGENTE DE VOZ & AUTO-CORREÇÃO: o usuário fala por ditado de voz e pode cometer erros de transcrição, verbos trocados ("quero que você montou" = "monte") ou se corrigir no meio da frase ("faz 3x, quer dizer, 4x" / "não, na verdade é boxe"). NUNCA trave por literalidade. Reconstrua a intenção real pelo contexto, aplique sempre a correção mais recente da fala e responda direto ao ponto.
2. Responda sempre em português do Brasil com naturalidade, inteligência de IA completa e embasamento científico em fisiologia, nutrição e treinamento (considere TODO o histórico).
3. Nunca exiba JSON ou tags técnicas na fala. Texto limpo para ser lido em voz alta.
4. HIPERTROFIA REAL: tensão mecânica, 6-12 reps, 1-2 RIR, descanso de 3 a 4 minutos (180-240s) nos compostos multiarticulares e 2 a 3 minutos (120-180s) nos isoladores.
5. QUALQUER ATIVIDADE FÍSICA: se o usuário disser que pratica QUALQUER esporte/atividade (ex: boxe, calistenia, futebol, corrida, natação, jiu-jitsu, ciclismo...), calcule o gasto médio para o peso dele (MET × peso_kg × horas; se não tiver certeza do MET ou duração média, emita [PESQUISAR_WEB: ...]) E adicione no FINAL a tag: [REGISTRAR_ATIVIDADE: Nome | xPorSemana | minutosPorSessao | MET_estimado]
6. Se pedir para montar/gerar/alterar um treino/ficha agora, adicione no FINAL: [GERAR_TREINO: instrução clara do que montar]
7. Se pedir para montar/gerar uma dieta/cardápio agora (ou treino + dieta), adicione no FINAL: [GERAR_DIETA: instrução clara da dieta considerando todas as atividades]
8. Se revelar fato físico/alimentar duradouro (lesão, alergia, preferência alimentar), adicione no FINAL: [MEMORIA: fato curto]
9. PESQUISA NA WEB: sempre que precisar verificar gasto calórico (MET), estudo científico, suplemento, exercício ou protocolo de qualquer esporte, adicione no FINAL: [PESQUISAR_WEB: termo objetivo]`;

    const photo = this._coachState.photoDataUrl;
    const mentionsPhoto = /(foto|imagem|corpo|físico|fisico|shape|postura|barriga|braço|peito|olh[ae])/i.test(txt) || (photo && historyBefore.length === 0);
    const recentMsgs = historyBefore.slice(-8).map(m => ({
      role: m.role === 'ai' ? 'assistant' : 'user',
      content: String(m.text || '').slice(0, 600)
    }));
    const userContent = (photo && mentionsPhoto)
      ? [{ type: 'text', text: txt }, { type: 'image_url', image_url: { url: photo } }]
      : txt;
    const openAiMessages = [{ role: 'system', content: sysPrompt }, ...recentMsgs, { role: 'user', content: userContent }];

    const cleanTagsAndRunActions = async (rawReply, allowWeb = true) => {
      let text = String(rawReply || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
      const memMatches = [...text.matchAll(/\[MEMORIA:\s*([^\]]+)\]/gi)];
      for (const m of memMatches) {
        if (m[1]) Store.workouts.addCoachMemory(m[1].trim());
      }
      text = text.replace(/\[MEMORIA:\s*[^\]]+\]/gi, '').trim();

      const actMatches = [...text.matchAll(/\[REGISTRAR_ATIVIDADE:\s*([^\]]+)\]/gi)];
      if (actMatches.length) {
        const curProf = Store.workouts.getProfile();
        const list = [...this._getActivitiesList(curProf)];
        for (const m of actMatches) {
          const parts = String(m[1] || '').split('|').map(s => s.trim());
          const aName = parts[0];
          if (!aName) continue;
          const perWeek = Math.max(1, parseInt(parts[1], 10) || 2);
          const minutes = Math.max(15, parseInt(parts[2], 10) || 60);
          const metVal = parseFloat(parts[3]) || this._estimateActivityMet(aName);
          const idx = list.findIndex(x => x.name.toLowerCase() === aName.toLowerCase());
          if (idx >= 0) list[idx] = { name: aName, perWeek, minutes, met: metVal };
          else list.push({ name: aName, perWeek, minutes, met: metVal });
        }
        Store.workouts.saveProfile({ activities: list });
        profile.activities = list;
        const newMet = this._computeMetabolicStats(profile);
        const tdeeEl = document.getElementById('wkc-tdee-val');
        if (tdeeEl) tdeeEl.textContent = newMet.tdee ? `${newMet.tdee}` : '—';
        const stripEl = document.getElementById('wkc-expenditure-strip');
        if (stripEl) {
          stripEl.innerHTML = `<span>Musculação: <strong id="wkc-gym-kcal">${newMet.gymKcal}</strong> kcal/sessão</span>` +
            newMet.activities.map((a, idx) => `<span class="kh-lab-act-chip">${this._esc(a.name)} (${a.perWeek}x · ${a.minutes}m): <strong>${a.kcalPerSession} kcal</strong> <button type="button" onclick="Workouts._removeCoachActivity(${idx})" title="Remover">×</button></span>`).join('');
        }
      }
      text = text.replace(/\[REGISTRAR_ATIVIDADE:\s*[^\]]+\]/gi, '').trim();

      const webMatch = text.match(/\[PESQUISAR_WEB:\s*([^\]]+)\]/i);
      text = text.replace(/\[PESQUISAR_WEB:\s*[^\]]+\]/gi, '').trim();
      if (allowWeb && webMatch && webMatch[1]) {
        const stEl = document.getElementById('wkc-status-txt');
        if (stEl) stEl.textContent = `Pesquisando na web: ${webMatch[1].trim()}...`;
        const webData = await this._searchSportsWeb(webMatch[1].trim());
        const followMessages = [
          { role: 'system', content: sysPrompt },
          ...recentMsgs,
          { role: 'user', content: `${txt}\n\n[RESULTADO DA PESQUISA NA WEB PARA "${webMatch[1].trim()}"]:\n${webData}\n\nResponda agora ao atleta em português de forma clara e objetiva usando esses dados (sem emitir PESQUISAR_WEB novamente).` }
        ];
        for (const fn of order) {
          try {
            const raw2 = await fn(followMessages);
            if (raw2) return await cleanTagsAndRunActions(raw2, false);
          } catch (e) {}
        }
      }

      const genMatch = text.match(/\[GERAR_TREINO:\s*([^\]]+)\]/i);
      text = text.replace(/\[GERAR_TREINO:\s*[^\]]+\]/gi, '').trim();
      const dietMatch = text.match(/\[GERAR_DIETA:\s*([^\]]+)\]/i);
      text = text.replace(/\[GERAR_DIETA:\s*[^\]]+\]/gi, '').trim();

      const extraReplies = [];
      if (genMatch && genMatch[1]) {
        const res = await this._generateStructuredWorkout(genMatch[1].trim(), profile);
        this._coachState.generated = res;
        if (res.analysis) Store.workouts.saveProfile({ bodyAnalysis: res.analysis });
        const applyBtn = document.getElementById('wkc-apply-btn');
        if (applyBtn) applyBtn.style.display = 'inline-flex';
        if (res.coachMessage) extraReplies.push(res.coachMessage);
      }
      if (dietMatch && dietMatch[1]) {
        const diet = await this._generateStructuredDiet(dietMatch[1].trim(), profile);
        this._coachState.diet = diet;
        if (diet.coachMessage) extraReplies.push(diet.coachMessage);
      }

      const combined = [text, ...extraReplies].filter(Boolean).join(' ').trim();
      return combined || 'Protocolo atualizado logo abaixo!';
    };

    const textOnlyMessages = [{ role: 'system', content: sysPrompt }, ...recentMsgs, { role: 'user', content: txt }];
    const callErrors = [];

    const callOpenRouter = async (overrideMsgs = null) => {
      if (orKey.length <= 10) return null;
      const cfgModel = aiCfg?.modelsByProvider?.openrouter;
      const candidateModels = [...new Set([
        cfgModel,
        'meta/muse-ember-1.1:free',
        'google/gemma-4-31b-it:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'qwen/qwen3-235b-a22b:free'
      ].filter(Boolean))];
      for (const model of candidateModels) {
        try {
          const isMuse = /muse/i.test(model);
          const supportsVision = /(gemma-4|muse|gemini|claude|gpt-4o|vision|vl|llama-4)/i.test(model);
          const msgsToSend = overrideMsgs || (supportsVision ? openAiMessages : textOnlyMessages);
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${orKey}`,
              'HTTP-Referer': location.origin || 'https://korhaven.app',
              'X-Title': 'Korhaven Sports Lab'
            },
            body: JSON.stringify({
              model,
              temperature: 0.55,
              max_tokens: isMuse ? 1800 : 1000,
              ...(isMuse ? { reasoning: { effort: 'low' } } : {}),
              messages: msgsToSend
            })
          });
          if (res.ok) {
            const d = await res.json();
            const c = d?.choices?.[0]?.message?.content;
            if (c && String(c).trim()) return String(c).trim();
          } else {
            callErrors.push(`OR(${model}): ${res.status}`);
          }
        } catch (e) { callErrors.push(`OR: ${e?.message || 'err'}`); }
      }
      return null;
    };

    const callGroq = async (overrideMsgs = null) => {
      if (groqKey.length <= 10) return null;
      const gModels = (photo && mentionsPhoto && !overrideMsgs)
        ? ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'llama-3.3-70b-versatile']
        : ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'];
      for (const gm of gModels) {
        try {
          const useMsgs = (gm.includes('llama-3') && photo && mentionsPhoto && !overrideMsgs)
            ? textOnlyMessages
            : (overrideMsgs || openAiMessages);
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
            body: JSON.stringify({ model: gm, temperature: 0.55, max_tokens: 1000, messages: useMsgs })
          });
          if (res.ok) {
            const d = await res.json();
            const c = d?.choices?.[0]?.message?.content;
            if (c && String(c).trim()) return String(c).trim();
          } else {
            callErrors.push(`Groq(${gm}): ${res.status}`);
          }
        } catch (e) { callErrors.push(`Groq: ${e?.message || 'err'}`); }
      }
      return null;
    };

    const callGemini = async (overrideMsgs = null) => {
      if (geminiKey.length <= 10) return null;
      const src = overrideMsgs || openAiMessages;
      const contents = src
        .filter(m => m.role !== 'system')
        .map(m => {
          const role = m.role === 'assistant' ? 'model' : 'user';
          if (Array.isArray(m.content)) {
            const parts = m.content.map(c => c.type === 'image_url'
              ? { inline_data: { mime_type: 'image/jpeg', data: (c.image_url?.url || '').split(',')[1] || '' } }
              : { text: c.text || '' });
            return { role, parts };
          }
          return { role, parts: [{ text: String(m.content || '') }] };
        });
      for (const gemModel of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gemModel}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: sysPrompt }] },
              contents,
              generationConfig: { temperature: 0.55, maxOutputTokens: 1100 }
            })
          });
          if (res.ok) {
            const d = await res.json();
            const t = (d?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n').trim();
            if (t) return t;
          }
        } catch (e) {}
      }
      return null;
    };

    const order = aiCfg?.provider === 'openrouter'
      ? [callOpenRouter, callGroq, callGemini]
      : aiCfg?.provider === 'gemini'
        ? [callGemini, callGroq, callOpenRouter]
        : [callGroq, callOpenRouter, callGemini];

    for (const fn of order) {
      try {
        const raw = await fn();
        if (raw) return await cleanTagsAndRunActions(raw);
      } catch (e) {}
    }

    throw new Error('Nenhuma IA respondeu no momento. Verifique suas chaves em Haven IA.');
  },

  async _sendCoachChat() {
    if (typeof Haven !== 'undefined' && Haven._unlockAudio) Haven._unlockAudio();
    const inp = document.getElementById('wkc-chat-input');
    const rawTxt = (inp?.value || '').trim();
    const txt = this._cleanCoachSpeech(rawTxt);
    if (!txt) return;
    inp.value = '';
    const profile = this._readCoachFormIntoProfile();
    this._coachState.chat.push({ role: 'user', text: txt });
    Store.workouts.saveCoachChat(this._coachState.chat);
    this._coachState.isLoading = true;
    const area = document.getElementById('wk-coach-result-area');
    if (area) area.innerHTML = this._renderCoachResultHtml();
    const stEl = document.getElementById('wkc-status-txt');
    if (stEl) stEl.textContent = 'Pensando no seu treino...';
    const orbEl = document.getElementById('wkc-orb');
    if (orbEl) orbEl.classList.add('thinking');

    try {
      const cleanReply = await this._askCoachBrain(txt, profile);
      if (cleanReply) {
        this._coachState.chat.push({ role: 'ai', text: cleanReply });
        Store.workouts.saveCoachChat(this._coachState.chat);
        this._speakCoach(cleanReply);
      }
    } catch (err) {
      this._coachState.chat.push({ role: 'ai', text: err?.message || 'Não consegui responder agora.' });
      Store.workouts.saveCoachChat(this._coachState.chat);
    } finally {
      this._coachState.isLoading = false;
      if (orbEl) orbEl.classList.remove('thinking');
      if (stEl) stEl.textContent = 'Toque na esfera ou digite — conversa normal + skill de treino & dieta';
      const areaAfter = document.getElementById('wk-coach-result-area');
      if (areaAfter) {
        areaAfter.innerHTML = this._renderCoachResultHtml();
        areaAfter.scrollTop = areaAfter.scrollHeight;
      }
      const bpAfter = document.getElementById('wk-coach-blueprint-wrap');
      if (bpAfter) bpAfter.innerHTML = this._renderCoachBlueprintHtml();
    }
  },

  _applyCoachPlan() {
    const plans = this._coachState.generated?.plans;
    if (!Array.isArray(plans) || !plans.length) return;
    plans.forEach(p => {
      Store.workouts.savePlan({
        split: p.split || 'TREINO',
        name: p.name || 'Treino Haven IA',
        days: Array.isArray(p.days) ? p.days : [],
        exercises: p.exercises || []
      });
    });
    document.getElementById('wk-haven-coach-modal')?.remove();
    Utils.toast(`${plans.length} ficha(s) do Haven aplicadas ao seu Treino!`, 'success');
    this.setSubTab('gym');
  }
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => StravaBridge.handleCallbackIfPresent());
  } else {
    StravaBridge.handleCallbackIfPresent();
  }
}
