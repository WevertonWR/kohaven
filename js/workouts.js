/* ============================================
   KORHAVEN — Treino (Academia + Corrida & Strava)
   Fichas A/B/C, Modo Treino Ativo, PRs, Strava OAuth2 & Medalhas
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
        Utils.toast('Strava conectado! Sincronizando corridas...', 'success');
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
        Store.runs.save({
          stravaId: String(act.id),
          name: act.name || 'Corrida Strava',
          date,
          time,
          distanceKm: distKm,
          durationSec: parseInt(act.moving_time || act.elapsed_time, 10) || 0,
          elevationM: Math.round(Number(act.total_elevation_gain) || 0),
          avgHr: act.average_heartrate ? Math.round(act.average_heartrate) : 0,
          calories: act.calories ? Math.round(act.calories) : 0,
          type: act.sport_type || act.type || 'Run',
          source: 'strava'
        });
        imported++;
      });
      this.saveConfig({ lastSyncAt: new Date().toISOString() });
      if (!opts.silent) {
        Utils.toast(`${imported} corrida(s) sincronizada(s) do Strava!`, 'success');
      }
      if (typeof WorkoutAwards !== 'undefined') {
        WorkoutAwards.checkAndCelebrate('run');
      }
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

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  _fmtPace(secPerKm) {
    if (!secPerKm || !Number.isFinite(secPerKm)) return '—';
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
      ? `${h}h ${String(m).padStart(2, '0')}m`
      : `${m}:${String(r).padStart(2, '0')}`;
  },

  setSubTab(tab) {
    this.currentSubTab = tab;
    App.renderCurrentPage();
  },

  render() {
    const isGym = this.currentSubTab === 'gym';
    const isRun = this.currentSubTab === 'run';
    const isMedals = this.currentSubTab === 'medals';

    return `
      <div class="page-header kh-medals-page-header" style="margin-bottom: var(--space-5);">
        <div>
          <h1 class="page-title">Treino & Performance</h1>
          <p class="page-subtitle">Fichas de academia, evolução de carga e corridas integradas ao Strava</p>
        </div>
        <div class="kh-medals-header-actions">
          <div class="kh-sub-tabs">
            <button type="button" class="kh-sub-tab ${isGym ? 'active' : ''}" onclick="Workouts.setSubTab('gym')">Academia</button>
            <button type="button" class="kh-sub-tab ${isRun ? 'active' : ''}" onclick="Workouts.setSubTab('run')">Corrida & Strava</button>
            <button type="button" class="kh-sub-tab ${isMedals ? 'active' : ''}" onclick="Workouts.setSubTab('medals')">Medalhas (12)</button>
          </div>
          ${isGym ? `<button class="btn btn-primary" onclick="Workouts.openPlanModal()">+ Nova Ficha</button>` : ''}
          ${isRun ? `<button class="btn btn-primary" onclick="Workouts.openRunModal()">+ Registrar Corrida</button>` : ''}
        </div>
      </div>

      ${isGym ? this._renderGym() : (isRun ? this._renderRun() : this._renderMedals())}
    `;
  },

  afterRender() {
    if (this.currentSubTab === 'gym') {
      this._initPrChart();
      if (this._activeSession) this._startElapsedTick();
    } else if (this.currentSubTab === 'run') {
      this._initRunChart();
    }
  },

  // ============================================
  // 1) ACADEMIA
  // ============================================
  _renderGym() {
    if (this._activeSession) return this._renderActiveSession();

    const plans = Store.workouts.getPlans();
    const sessions = Store.workouts.getSessions();
    const prs = Store.workouts.getPRs();
    const prList = Object.values(prs).sort((a, b) => b.weight - a.weight);
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthCount = sessions.filter(s => String(s.date || '').startsWith(monthPrefix)).length;
    const totalVolumeKg = sessions.reduce((sum, s) => sum + (Number(s.volume) || 0), 0);

    if (!this._selectedPrExercise && prList.length > 0) {
      this._selectedPrExercise = prList[0].name;
    }

    return `
      <div class="kh-telemetry-bar" style="margin-bottom: var(--space-5);">
        <div class="kh-tele-item"><span>Treinos no Mês</span><strong>${monthCount}</strong><small>Sessões registradas</small></div>
        <div class="kh-tele-item"><span>Total de Treinos</span><strong style="color:#a855f7;">${sessions.length}</strong><small>Histórico completo</small></div>
        <div class="kh-tele-item"><span>Volume Levantado</span><strong style="color:#34d399;">${(totalVolumeKg / 1000).toFixed(1)} t</strong><small>${totalVolumeKg.toLocaleString('pt-BR')} kg totais</small></div>
        <div class="kh-tele-item"><span>Recordes (PRs)</span><strong style="color:#fbbf24;">${prList.length}</strong><small>Exercícios rastreados</small></div>
      </div>

      <div class="grid-2-1" style="margin-bottom: var(--space-6);">
        <!-- Fichas de Treino -->
        <div class="card card-degrade-escuro">
          <div class="card-header">
            <div>
              <h3 class="card-title">Suas Fichas de Treino</h3>
              <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Inicie uma ficha para marcar séries, carga e descanso</p>
            </div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="Workouts.startFreeWorkout()">Treino Livre</button>
          </div>
          ${plans.length > 0 ? `
            <div class="kh-wk-plans-grid">
              ${plans.map(p => `
                <div class="kh-wk-plan-card">
                  <div class="kh-wk-plan-top">
                    <div>
                      <div class="kh-wk-plan-badge">${this._esc(p.split || 'FICHA')}</div>
                      <h4 class="kh-wk-plan-name">${this._esc(p.name)}</h4>
                    </div>
                    <div class="kh-bank-actions">
                      <button type="button" class="kh-bank-btn" onclick="Workouts.openPlanModal('${p.id}')" title="Editar">${Utils.icons.edit}</button>
                      <button type="button" class="kh-bank-btn" onclick="Workouts.deletePlan('${p.id}')" title="Excluir">${Utils.icons.trash}</button>
                    </div>
                  </div>
                  <div class="kh-wk-ex-preview">
                    ${(p.exercises || []).slice(0, 4).map(ex => `
                      <div class="kh-wk-ex-mini">
                        <span>${this._esc(ex.name)}</span>
                        <strong>${ex.sets}×${this._esc(ex.reps)} ${ex.weight > 0 ? `· ${ex.weight}kg` : ''}</strong>
                      </div>
                    `).join('')}
                    ${(p.exercises || []).length > 4 ? `<div class="kh-wk-more">+${p.exercises.length - 4} exercício(s)</div>` : ''}
                  </div>
                  <button type="button" class="btn btn-primary" style="width:100%;justify-content:center;margin-top:auto;" onclick="Workouts.startPlan('${p.id}')">
                    Iniciar Treino
                  </button>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="kh-empty-box" style="padding:28px 16px;">
              <div class="kh-squircle violet">${Utils.icons.dumbbell}</div>
              <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">Nenhuma ficha criada ainda</div>
              <div style="font-size:0.8rem;color:var(--text-muted);max-width:340px;">Monte sua divisão (Treino A/B/C) ou comece com o modelo padrão de hipertrofia para editar como quiser.</div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
                <button type="button" class="btn btn-primary btn-sm" onclick="Workouts.openPlanModal()">+ Criar Minha Ficha</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="Workouts.seedStarterPlans()">Carregar Modelo A/B/C</button>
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
            <div class="kh-empty-box" style="padding:24px 12px;">
              <p style="font-size:0.8rem;color:var(--text-muted);">Conclua seu primeiro treino com carga para registrar recordes automaticamente.</p>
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
              <p class="kh-chart-sub">${this._selectedPrExercise ? `Progressão em ${this._esc(this._selectedPrExercise)}` : 'Selecione um exercício com PR'}</p>
            </div>
          </div>
          <div class="chart-container" style="height:220px;">
            <canvas id="wk-pr-chart"></canvas>
          </div>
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
            `).join('') : `<div class="kh-empty-box" style="padding:20px;"><p style="font-size:0.82rem;color:var(--text-muted);">Nenhum treino concluído ainda.</p></div>`}
          </div>
        </div>
      </div>
    `;
  },

  _renderActiveSession() {
    const s = this._activeSession;
    const elapsedSec = Math.floor((Date.now() - s.startedAt) / 1000);
    const doneSets = s.exercises.reduce((acc, ex) => acc + ex.sets.filter(st => st.done).length, 0);
    const totalSets = s.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

    return `
      <div class="card card-degrade-escuro kh-wk-active-shell">
        <div class="kh-wk-active-bar">
          <div>
            <div class="kh-medals-kicker">TREINO EM ANDAMENTO</div>
            <h2 class="card-title" style="font-size:1.2rem;">${this._esc(s.name)}</h2>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">
              Tempo: <strong id="wk-elapsed-clock" style="color:#fff;">${this._fmtDuration(elapsedSec)}</strong> · ${doneSets}/${totalSets} séries concluídas
            </div>
          </div>
          <div class="kh-wk-rest-controls">
            <span style="font-size:0.72rem;color:var(--text-muted);">Descanso:</span>
            <span id="wk-rest-badge" class="kh-wk-rest-badge">${this._restRemaining > 0 ? `${this._restRemaining}s` : 'Pronto'}</span>
            <button type="button" class="kh-chip" onclick="Workouts.startRestTimer(60)">60s</button>
            <button type="button" class="kh-chip" onclick="Workouts.startRestTimer(90)">90s</button>
            <button type="button" class="kh-chip" onclick="Workouts.startRestTimer(120)">2m</button>
          </div>
        </div>

        <div class="kh-wk-active-list">
          ${s.exercises.map((ex, exIdx) => `
            <div class="kh-wk-active-ex">
              <div class="kh-wk-active-ex-head">
                <input type="text" class="form-input kh-wk-ex-title-inp" value="${this._esc(ex.name)}" placeholder="Nome do exercício" onchange="Workouts.updateActiveExName(${exIdx}, this.value)">
                <button type="button" class="btn btn-sm btn-secondary" onclick="Workouts.addActiveSet(${exIdx})">+ Série</button>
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
          `).join('')}
        </div>

        <div class="kh-wk-active-footer">
          <button type="button" class="btn btn-secondary" onclick="Workouts.addActiveExercise()">+ Exercício</button>
          <div style="display:flex;gap:10px;margin-left:auto;">
            <button type="button" class="btn btn-secondary" onclick="Workouts.cancelActiveSession()">Cancelar</button>
            <button type="button" class="btn btn-primary" onclick="Workouts.finishActiveSession()">Finalizar & Salvar Treino</button>
          </div>
        </div>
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
    this._restRemaining = seconds;
    const upd = () => {
      const b = document.getElementById('wk-rest-badge');
      if (b) b.textContent = this._restRemaining > 0 ? `${this._restRemaining}s` : 'Pronto!';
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

  updateActiveExName(exIdx, val) {
    if (this._activeSession?.exercises[exIdx]) this._activeSession.exercises[exIdx].name = val;
  },
  updateActiveSet(exIdx, stIdx, field, val) {
    const st = this._activeSession?.exercises[exIdx]?.sets[stIdx];
    if (st) st[field] = field === 'weight' ? (parseFloat(val) || 0) : (parseInt(val, 10) || 0);
  },
  toggleActiveSet(exIdx, stIdx) {
    const st = this._activeSession?.exercises[exIdx]?.sets[stIdx];
    if (!st) return;
    st.done = !st.done;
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
        name: 'Peito, Ombro & Tríceps',
        exercises: [
          { name: 'Supino Reto', sets: 4, reps: '8-10', weight: 20 },
          { name: 'Supino Inclinado Halter', sets: 3, reps: '10-12', weight: 16 },
          { name: 'Desenvolvimento Halter', sets: 3, reps: '10', weight: 14 },
          { name: 'Elevação Lateral', sets: 4, reps: '12-15', weight: 8 },
          { name: 'Tríceps Corda', sets: 3, reps: '12', weight: 25 }
        ]
      },
      {
        split: 'TREINO B',
        name: 'Costas & Bíceps',
        exercises: [
          { name: 'Puxada Frente', sets: 4, reps: '10', weight: 45 },
          { name: 'Remada Curvada', sets: 4, reps: '8-10', weight: 30 },
          { name: 'Remada Baixa', sets: 3, reps: '12', weight: 40 },
          { name: 'Rosca Direta', sets: 3, reps: '10-12', weight: 12 }
        ]
      },
      {
        split: 'TREINO C',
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
    Utils.toast('Fichas A/B/C criadas! Edite como quiser.', 'success');
    App.renderCurrentPage();
  },

  openPlanModal(editId = null) {
    document.getElementById('wk-plan-modal')?.remove();
    const plan = editId ? Store.workouts.getPlans().find(p => p.id === editId) : null;
    const exList = (plan && plan.exercises && plan.exercises.length)
      ? plan.exercises
      : [{ name: '', sets: 3, reps: '10', weight: 0 }];

    const modal = document.createElement('div');
    modal.id = 'wk-plan-modal';
    modal.className = 'modal-overlay active';
    modal.innerHTML = `
      <div class="modal" style="max-width:520px;">
        <div class="modal-header">
          <h3 class="modal-title">${plan ? 'Editar Ficha' : 'Nova Ficha de Treino'}</h3>
          <button class="modal-close" onclick="document.getElementById('wk-plan-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body" style="max-height:72vh;overflow-y:auto;">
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
          <div class="form-group" style="margin-bottom:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <label class="form-label" style="margin:0;">Exercícios</label>
              <button type="button" class="kh-tx-add-card-link" onclick="Workouts.appendPlanExRow()">+ Adicionar exercício</button>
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
        <input type="number" class="form-input wkp-ex-sets" placeholder="Séries" min="1" value="${ex.sets || 3}" title="Séries">
        <input type="text" class="form-input wkp-ex-reps" placeholder="Reps" value="${this._esc(ex.reps || '10')}" title="Repetições">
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
    const exercises = [];
    document.querySelectorAll('#wkp-ex-rows .kh-wkp-ex-row').forEach(row => {
      const exName = (row.querySelector('.wkp-ex-name')?.value || '').trim();
      if (!exName) return;
      exercises.push({
        name: exName,
        sets: parseInt(row.querySelector('.wkp-ex-sets')?.value, 10) || 3,
        reps: (row.querySelector('.wkp-ex-reps')?.value || '10').trim(),
        weight: parseFloat(row.querySelector('.wkp-ex-weight')?.value) || 0
      });
    });
    if (exercises.length === 0) { Utils.toast('Adicione ao menos 1 exercício.', 'warning'); return; }
    Store.workouts.savePlan({ id: id || undefined, split, name, exercises });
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
  // 2) CORRIDA & STRAVA
  // ============================================
  _renderRun() {
    const runs = [...Store.runs.getAll()].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const totalKm = runs.reduce((s, r) => s + (Number(r.distanceKm) || 0), 0);
    const totalSec = runs.reduce((s, r) => s + (Number(r.durationSec) || 0), 0);
    const avgPace = totalKm > 0 ? totalSec / totalKm : 0;
    const longest = runs.reduce((m, r) => Math.max(m, Number(r.distanceKm) || 0), 0);
    const connected = StravaBridge.isConnected();
    const sCfg = StravaBridge.getConfig();
    const sTok = StravaBridge.getTokenData();
    const athleteName = sTok?.athlete ? `${sTok.athlete.firstname || ''} ${sTok.athlete.lastname || ''}`.trim() : '';

    return `
      <div class="kh-telemetry-bar" style="margin-bottom: var(--space-5);">
        <div class="kh-tele-item"><span>Distância Total</span><strong style="color:#fc5200;">${totalKm.toFixed(1)} km</strong><small>${runs.length} corridas</small></div>
        <div class="kh-tele-item"><span>Pace Médio</span><strong>${this._fmtPace(avgPace)}</strong><small>Ritmo geral</small></div>
        <div class="kh-tele-item"><span>Maior Corrida</span><strong style="color:#34d399;">${longest.toFixed(2)} km</strong><small>Recorde de distância</small></div>
        <div class="kh-tele-item"><span>Tempo em Pista</span><strong style="color:#38bdf8;">${this._fmtDuration(totalSec)}</strong><small>Acumulado</small></div>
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
                  : 'Conecte sua conta Strava para puxar suas corridas, pace e batimentos automaticamente'}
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
          <div class="chart-container" style="height:220px;">
            <canvas id="wk-run-chart"></canvas>
          </div>
        </div>

        <div class="card card-degrade-escuro">
          <div class="card-header">
            <h3 class="card-title">Corridas Registradas</h3>
          </div>
          <div class="kh-recent-tx-list">
            ${runs.length > 0 ? runs.slice(0, 10).map(r => `
              <div class="kh-tx-row">
                <div class="kh-tx-icon ${r.source === 'strava' ? 'kh-run-strava-ic' : 'income'}" style="--tx-c:#fc5200;">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="4" r="2"/><path d="M15.5 7.5 12 10l-3-1-2 3 3 2 2-1.5 2 3.5-3 4h2.5l3-4.5 2-4.5 2.5 1.5"/></svg>
                </div>
                <div class="kh-tx-info">
                  <div class="kh-tx-name">
                    ${this._esc(r.name || 'Corrida')}
                    <span class="kh-tx-store-pill" style="${r.source === 'strava' ? 'color:#fdba74;border-color:rgba(252,82,0,0.4);background:rgba(252,82,0,0.12);' : ''}">${r.source === 'strava' ? 'Strava' : 'Manual'}</span>
                  </div>
                  <div class="kh-tx-meta">
                    <span>${Utils.formatDate(r.date)}</span>
                    <span>· ${this._fmtDuration(r.durationSec)}</span>
                    <span>· Pace ${this._fmtPace(r.paceSecPerKm)}</span>
                    ${r.avgHr ? `<span>· ${r.avgHr} bpm</span>` : ''}
                  </div>
                </div>
                <div class="kh-tx-amount income" style="color:#fb923c;">${Number(r.distanceKm).toFixed(2)} km</div>
                <button type="button" class="kh-bank-btn" onclick="Workouts.deleteRun('${r.id}')" title="Excluir">${Utils.icons.trash}</button>
              </div>
            `).join('') : `
              <div class="kh-empty-box" style="padding:24px 12px;">
                <p style="font-size:0.82rem;color:var(--text-muted);">Nenhuma corrida ainda. Conecte o Strava ou registre sua primeira corrida manualmente.</p>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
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
      <div class="modal" style="max-width:440px;">
        <div class="modal-header">
          <h3 class="modal-title">Registrar Corrida</h3>
          <button class="modal-close" onclick="document.getElementById('wk-run-modal')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">Nome / Percurso</label>
            <input type="text" id="run-name" class="form-input" placeholder="Ex: Corrida matinal no parque">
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

  saveRunFromModal() {
    const name = (document.getElementById('run-name')?.value || 'Corrida').trim();
    const distanceKm = parseFloat(document.getElementById('run-dist')?.value) || 0;
    const mins = parseFloat(document.getElementById('run-min')?.value) || 0;
    const date = document.getElementById('run-date')?.value || Utils.today();
    const elevationM = parseInt(document.getElementById('run-elev')?.value, 10) || 0;
    if (distanceKm <= 0 || mins <= 0) {
      Utils.toast('Informe distância e duração válidas.', 'warning');
      return;
    }
    Store.runs.save({
      name,
      distanceKm,
      durationSec: Math.round(mins * 60),
      date,
      elevationM,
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
      ${renderSection('Medalhas de Corrida (50 km → 2.500 km)', 'Soma automática de corridas manuais e importadas do Strava', WorkoutAwards.RUN_TIERS, totalKm, 'run')}
      ${renderSection('Medalhas de Academia (10 → 500 treinos)', 'Sessões de treino concluídas no Korhaven', WorkoutAwards.GYM_TIERS, totalGym, 'gym')}
    `;
  }
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => StravaBridge.handleCallbackIfPresent());
  } else {
    StravaBridge.handleCallbackIfPresent();
  }
}
