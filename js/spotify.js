/* ============================================
   KORHAVEN — Spotify Integration (OAuth 2.0 PKCE)
   Controle por voz via Haven + Fallback direto
   ============================================ */

const SpotifyBridge = {
  CFG_KEY: 'korhaven_spotify_cfg',
  TOKEN_KEY: 'korhaven_spotify_token',
  VERIFIER_KEY: 'korhaven_spotify_pkce_verifier',
  STATE_KEY: 'korhaven_spotify_pkce_state',
  SCOPES: [
    'user-read-playback-state',
    'user-modify-playback-state',
    'user-read-currently-playing',
    'playlist-read-private',
    'playlist-read-collaborative'
  ].join(' '),

  getRedirectUri() {
    return window.location.origin + window.location.pathname;
  },

  getConfig() {
    try {
      if (typeof Store !== 'undefined' && Store._get) {
        return Store._get('spotify_cfg') || {};
      }
      return JSON.parse(localStorage.getItem(this.CFG_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  },

  saveConfig(cfg) {
    const cur = this.getConfig();
    const next = { ...cur, ...cfg };
    if (typeof Store !== 'undefined' && Store._set) {
      Store._set('spotify_cfg', next);
    } else {
      localStorage.setItem(this.CFG_KEY, JSON.stringify(next));
    }
  },

  getTokenData() {
    try {
      if (typeof Store !== 'undefined' && Store._get) {
        return Store._get('spotify_token');
      }
      return JSON.parse(localStorage.getItem(this.TOKEN_KEY) || 'null');
    } catch (e) {
      return null;
    }
  },

  saveTokenData(data) {
    if (!data) {
      if (typeof Store !== 'undefined' && Store._set) Store._set('spotify_token', null);
      localStorage.removeItem(this.TOKEN_KEY);
      return;
    }
    const expiresIn = Number(data.expires_in) || 3600;
    const prev = this.getTokenData() || {};
    const normalized = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || prev.refresh_token || '',
      expires_at: Date.now() + (expiresIn - 60) * 1000
    };
    if (typeof Store !== 'undefined' && Store._set) {
      Store._set('spotify_token', normalized);
    } else {
      localStorage.setItem(this.TOKEN_KEY, JSON.stringify(normalized));
    }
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
    if (typeof Utils !== 'undefined') Utils.toast('Spotify desconectado', 'info');
    if (typeof App !== 'undefined' && App.currentPage === 'haven') App.renderCurrentPage();
  },

  // ---- PKCE Helpers ----
  _randomString(len = 64) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, x => chars[x % chars.length]).join('');
  },

  async _pkceChallenge(verifier) {
    const data = new TextEncoder().encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    let bin = '';
    bytes.forEach(b => bin += String.fromCharCode(b));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  async startAuth(clientIdInput = null) {
    const clientId = String(clientIdInput || this.getConfig().clientId || '').trim();
    if (!clientId || clientId.length < 20) {
      if (typeof Utils !== 'undefined') Utils.toast('Cole o Client ID do Spotify Developer primeiro.', 'warning');
      return;
    }
    this.saveConfig({ clientId });

    const verifier = this._randomString(64);
    const challenge = await this._pkceChallenge(verifier);
    const state = 'kh_sp_' + this._randomString(16);
    localStorage.setItem(this.VERIFIER_KEY, verifier);
    localStorage.setItem(this.STATE_KEY, state);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: this.SCOPES,
      redirect_uri: this.getRedirectUri(),
      state,
      code_challenge_method: 'S256',
      code_challenge: challenge
    });
    window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  },

  async handleCallbackIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const savedState = localStorage.getItem(this.STATE_KEY);
    if (!code || !state || !savedState || state !== savedState) return false;

    const verifier = localStorage.getItem(this.VERIFIER_KEY);
    const clientId = (this.getConfig().clientId || '').trim();
    localStorage.removeItem(this.STATE_KEY);
    localStorage.removeItem(this.VERIFIER_KEY);

    // Limpa query string da URL imediatamente
    try {
      const cleanUrl = window.location.origin + window.location.pathname + (window.location.hash || '#haven');
      window.history.replaceState({}, document.title, cleanUrl);
    } catch (e) {}

    if (!verifier || !clientId) return false;

    try {
      const resp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          grant_type: 'authorization_code',
          code,
          redirect_uri: this.getRedirectUri(),
          code_verifier: verifier
        })
      });
      const json = await resp.json();
      if (resp.ok && json.access_token) {
        this.saveTokenData(json);
        setTimeout(() => {
          if (typeof Utils !== 'undefined') Utils.toast('Spotify conectado ao Haven!', 'success');
          if (typeof App !== 'undefined' && App.currentPage === 'haven') App.renderCurrentPage();
        }, 400);
        return true;
      }
      if (typeof Utils !== 'undefined') Utils.toast('Erro ao conectar Spotify: ' + (json.error_description || json.error || 'tente novamente'), 'danger');
    } catch (e) {
      console.warn('[SpotifyBridge] callback error:', e);
    }
    return false;
  },

  async _getValidToken() {
    const t = this.getTokenData();
    if (!t) return null;
    if (t.access_token && Date.now() < (t.expires_at || 0)) {
      return t.access_token;
    }
    const clientId = (this.getConfig().clientId || '').trim();
    if (!t.refresh_token || !clientId) return null;
    try {
      const resp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          grant_type: 'refresh_token',
          refresh_token: t.refresh_token
        })
      });
      const json = await resp.json();
      if (resp.ok && json.access_token) {
        this.saveTokenData(json);
        return json.access_token;
      }
    } catch (e) {}
    return null;
  },

  async _api(path, options = {}) {
    const token = await this._getValidToken();
    if (!token) return { ok: false, status: 401, error: 'NOT_CONNECTED' };
    try {
      const resp = await fetch(`https://api.spotify.com/v1${path}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(options.headers || {})
        }
      });
      if (resp.status === 204) return { ok: true, status: 204, data: null };
      const data = await resp.json().catch(() => null);
      return { ok: resp.ok, status: resp.status, data, error: data?.error?.message || '' };
    } catch (e) {
      return { ok: false, status: 0, error: e.message };
    }
  },

  // ---- Abrir o app do Spotify diretamente (sem buscar música) ----
  openApp() {
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const webUrl = 'https://open.spotify.com';
    const appUrl = 'spotify:';
    let win = null;
    if (!isMobile) {
      try { win = window.open(webUrl, '_blank', 'noopener,noreferrer'); } catch (e) {}
    }
    return {
      ok: true,
      mode: 'open_app',
      blocked: isMobile || !win,
      url: isMobile ? appUrl : webUrl,
      webUrl,
      title: 'Spotify',
      message: isMobile
        ? 'No iPhone a Apple exige 1 toque para abrir outro app — toque no botão verde abaixo para abrir o Spotify direto.'
        : 'Abri o Spotify.'
    };
  },

  // ---- Fallback direto (funciona sem OAuth e quando Spotify está fechado no aparelho) ----
  openDirect(query) {
    const q = String(query || '').trim();
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const webUrl = q
      ? `https://open.spotify.com/search/${encodeURIComponent(q)}`
      : 'https://open.spotify.com';
    const appUrl = q
      ? `spotify:search:${encodeURIComponent(q)}`
      : 'spotify:';
    const url = isMobile ? appUrl : webUrl;
    let win = null;
    try {
      win = window.open(webUrl, '_blank', 'noopener,noreferrer');
    } catch (e) {}
    const blocked = !win;
    return {
      ok: true,
      mode: 'direct',
      blocked,
      url,
      webUrl,
      message: blocked
        ? (q ? `Spotify ainda não conectado no Haven — toque no botão verde abaixo para abrir "${q}" no app do Spotify.` : 'Toque no botão verde abaixo para abrir o Spotify.')
        : (q ? `Abri "${q}" no Spotify.` : 'Abri o Spotify.')
    };
  },

  // ---- Ações de Controle (OAuth + Fallback inteligente) ----
  async playQuery(query, preferPlaylist = false) {
    const q = String(query || '').trim();
    if (!q) return this.resume();

    if (!this.isConnected()) {
      return this.openDirect(q);
    }

    // 1. Se pedir playlist, tenta achar nas playlists pessoais do usuário primeiro
    if (preferPlaylist) {
      const pls = await this._api('/me/playlists?limit=30');
      if (pls.ok && pls.data && Array.isArray(pls.data.items)) {
        const normQ = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const match = pls.data.items.find(p =>
          String(p.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normQ)
        );
        if (match) {
          const playRes = await this._api('/me/player/play', {
            method: 'PUT',
            body: JSON.stringify({ context_uri: match.uri })
          });
          if (playRes.ok) {
            return { ok: true, mode: 'api', message: `Tocando sua playlist "${match.name}" no Spotify.` };
          }
          const extUrl = match.external_urls?.spotify || `https://open.spotify.com/playlist/${match.id}`;
          window.open(extUrl, '_blank', 'noopener,noreferrer');
          return { ok: true, mode: 'fallback', url: extUrl, message: `Abri sua playlist "${match.name}" no Spotify.` };
        }
      }
    }

    // 2. Busca faixa ou playlist na API
    const type = preferPlaylist ? 'playlist,track' : 'track,playlist';
    const search = await this._api(`/search?q=${encodeURIComponent(q)}&type=${type}&limit=3&market=BR`);
    if (!search.ok || !search.data) {
      return this.openDirect(q);
    }

    const track = search.data.tracks?.items?.[0];
    const playlist = search.data.playlists?.items?.[0];
    const chosen = (preferPlaylist && playlist) ? { kind: 'playlist', item: playlist }
      : (track ? { kind: 'track', item: track } : (playlist ? { kind: 'playlist', item: playlist } : null));

    if (!chosen) return this.openDirect(q);

    const body = chosen.kind === 'track'
      ? { uris: [chosen.item.uri] }
      : { context_uri: chosen.item.uri };

    const title = chosen.kind === 'track'
      ? `${chosen.item.name} — ${chosen.item.artists?.[0]?.name || ''}`.trim()
      : chosen.item.name;
    const webUrl = chosen.item.external_urls?.spotify || `https://open.spotify.com/search/${encodeURIComponent(q)}`;
    const appUrl = chosen.item.uri || webUrl;
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');

    // Busca dispositivos disponíveis para escolher o aparelho certo (celular no mobile, PC no desktop)
    const devRes = await this._api('/me/player/devices');
    const availableDevices = (devRes.ok && devRes.data && Array.isArray(devRes.data.devices))
      ? devRes.data.devices.filter(d => d && d.id && !d.is_restricted)
      : [];
    const mobileDev = availableDevices.find(d => /smartphone|iphone|android|mobile/i.test(String(d.type || d.name || '')));
    const activeDev = availableDevices.find(d => d.is_active);

    // No celular: só dá play silencioso pela API se o próprio celular estiver ativo no Spotify Connect.
    // Se só o PC/Web Player estiver aberto, avisa e dá o botão nativo spotify:track:... para abrir no celular!
    if (isMobile && !mobileDev) {
      const otherNames = availableDevices.map(d => d.name).join(', ');
      const msg = otherNames
        ? `Encontrei ${title}! Mas o Spotify do seu celular está fechado (só aparece ativo: ${otherNames}). Toque no botão verde abaixo para abrir direto no app do Spotify no celular.`
        : `Encontrei ${title}! Como o Spotify está fechado no celular, toque no botão verde abaixo para abrir direto na música.`;
      return { ok: true, mode: 'fallback', blocked: true, url: appUrl, webUrl, title, message: msg };
    }

    const targetDev = isMobile ? mobileDev : (activeDev || availableDevices[0]);
    let playRes;
    if (targetDev && targetDev.id) {
      if (!targetDev.is_active) {
        await this._api('/me/player', {
          method: 'PUT',
          body: JSON.stringify({ device_ids: [targetDev.id], play: false })
        }).catch(() => {});
      }
      playRes = await this._api(`/me/player/play?device_id=${encodeURIComponent(targetDev.id)}`, {
        method: 'PUT',
        body: JSON.stringify(body)
      });
    } else {
      playRes = await this._api('/me/player/play', {
        method: 'PUT',
        body: JSON.stringify(body)
      });
    }

    if (playRes.ok) {
      const devLabel = targetDev && targetDev.name ? ` (${targetDev.name})` : '';
      return {
        ok: true,
        mode: 'api',
        title,
        deviceName: targetDev?.name || '',
        url: isMobile ? appUrl : webUrl,
        webUrl,
        message: `Tocando ${title} no Spotify${devLabel}.`
      };
    }

    // Erro de permissão ou aparelho inativo → botão clicável com deep link nativo direto na música
    let win = null;
    if (!isMobile) {
      try { win = window.open(webUrl, '_blank', 'noopener,noreferrer'); } catch (e) {}
    }
    const reason = playRes.status === 404
      ? `Encontrei ${title}, mas o Spotify não detectou nenhum aparelho ativo agora. Toque no botão verde abaixo para abrir direto na música.`
      : (playRes.status === 401
        ? `Sua sessão do Spotify expirou — reconecte em Menu → Spotify. Enquanto isso, toque abaixo para abrir ${title}.`
        : `Encontrei ${title} (Spotify respondeu erro ${playRes.status}${playRes.error ? ': ' + playRes.error : ''}). Toque no botão verde abaixo para abrir.`);
    return { ok: true, mode: 'fallback', blocked: isMobile || !win, url: isMobile ? appUrl : webUrl, webUrl, title, message: reason };
  },

  async pause() {
    if (!this.isConnected()) return { ok: false, message: 'Conecte o Spotify no menu do Haven para pausar por voz.' };
    const r = await this._api('/me/player/pause', { method: 'PUT' });
    return r.ok
      ? { ok: true, message: 'Música pausada no Spotify.' }
      : { ok: false, message: 'Não achei nenhum aparelho tocando Spotify agora.' };
  },

  async resume() {
    if (!this.isConnected()) return this.openDirect('');
    const r = await this._api('/me/player/play', { method: 'PUT' });
    return r.ok
      ? { ok: true, message: 'Retomei a música no Spotify.' }
      : this.openDirect('');
  },

  async next() {
    if (!this.isConnected()) return { ok: false, message: 'Conecte o Spotify no menu do Haven para pular faixas.' };
    const r = await this._api('/me/player/next', { method: 'POST' });
    return r.ok
      ? { ok: true, message: 'Pulei para a próxima música.' }
      : { ok: false, message: 'Não consegui pular — confira se o Spotify está tocando no aparelho.' };
  },

  async previous() {
    if (!this.isConnected()) return { ok: false, message: 'Conecte o Spotify no menu do Haven para voltar faixas.' };
    const r = await this._api('/me/player/previous', { method: 'POST' });
    return r.ok
      ? { ok: true, message: 'Voltei para a música anterior.' }
      : { ok: false, message: 'Não consegui voltar — confira se o Spotify está tocando.' };
  },

  async getNowPlaying() {
    if (!this.isConnected()) return null;
    const r = await this._api('/me/player/currently-playing');
    if (!r.ok || !r.data || !r.data.item) return null;
    const item = r.data.item;
    return {
      name: item.name,
      artist: (item.artists || []).map(a => a.name).join(', '),
      cover: item.album?.images?.[1]?.url || item.album?.images?.[0]?.url || '',
      isPlaying: !!r.data.is_playing,
      url: item.external_urls?.spotify || 'https://open.spotify.com'
    };
  },

  // ---- Modal de Configuração & Mini-Player Spotify ----
  async openModal() {
    const existing = document.getElementById('kh-spotify-modal');
    if (existing) existing.remove();

    const cfg = this.getConfig();
    const connected = this.isConnected();
    const redirectUri = this.getRedirectUri();

    const modal = document.createElement('div');
    modal.id = 'kh-spotify-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal" style="max-width: 500px;">
        <div class="modal-header">
          <div class="kh-modal-title-wrap">
            <span class="kh-modal-icon-badge" style="background:rgba(29,185,84,0.18);color:#1DB954;border-color:rgba(29,185,84,0.4);">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6.5 9.5c3.5-1 7.5-.7 11 .8"/><path d="M7.5 13c2.8-.8 6-.5 8.8.7"/><path d="M8.5 16.5c2.2-.5 4.7-.3 6.8.6"/></svg>
            </span>
            <h3 class="modal-title">Spotify + Haven</h3>
          </div>
          <button class="modal-close" onclick="SpotifyBridge.closeModal()">${Utils.icons.x}</button>
        </div>

        <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;">
          <div style="padding:12px 14px;border-radius:14px;background:${connected ? 'rgba(29,185,84,0.12)' : 'rgba(255,255,255,0.03)'};border:1px solid ${connected ? 'rgba(29,185,84,0.35)' : 'rgba(255,255,255,0.09)'};">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <strong style="color:#fff;font-size:0.9rem;">${connected ? 'Spotify Conectado (Controle Total)' : 'Modo Rápido Ativo'}</strong>
              <span style="font-size:0.7rem;font-weight:800;padding:3px 9px;border-radius:999px;background:${connected ? 'rgba(29,185,84,0.22)' : 'rgba(168,85,247,0.2)'};color:${connected ? '#4ade80' : '#d8b4fe'};">${connected ? 'OAuth Ativo' : 'Sem Login'}</span>
            </div>
            <p style="font-size:0.76rem;color:#94a3b8;margin-top:6px;line-height:1.45;">
              ${connected
                ? 'Peça ao Haven para tocar qualquer música, playlist, pausar ou pular faixa direto no seu aparelho.'
                : 'Mesmo sem conectar, o Haven já abre qualquer música no app do Spotify. Para controlar Play/Pause/Pular por voz (Premium), conecte abaixo.'}
            </p>
          </div>

          <div id="kh-sp-now-playing"></div>

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" style="display:flex;justify-content:space-between;align-items:center;">
              <span>Spotify Client ID (OAuth PKCE)</span>
              <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer" style="font-size:0.74rem;color:#4ade80;font-weight:700;">Abrir Spotify Developer ↗</a>
            </label>
            <input type="text" class="form-input" id="kh-sp-client-id" value="${(cfg.clientId || '').replace(/"/g, '&quot;')}" placeholder="Cole o Client ID do seu app Spotify..." autocomplete="off">
          </div>

          <div style="padding:10px 12px;border-radius:12px;background:rgba(0,0,0,0.26);border:1px solid rgba(255,255,255,0.07);font-size:0.74rem;color:#cbd5e1;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <span style="color:#94a3b8;font-weight:700;text-transform:uppercase;font-size:0.66rem;">Redirect URI (cole no painel Spotify)</span>
              <button type="button" class="kh-bento-link" style="color:#4ade80;padding:2px 6px;" onclick="navigator.clipboard.writeText('${redirectUri}');Utils.toast('Redirect URI copiada!','success')">Copiar</button>
            </div>
            <code style="word-break:break-all;color:#e2e8f0;font-size:0.72rem;">${redirectUri}</code>
          </div>
        </div>

        <div class="modal-footer" style="justify-content:space-between;">
          ${connected
            ? `<button type="button" class="btn btn-ghost" style="color:#f87171;" onclick="SpotifyBridge.disconnect();SpotifyBridge.closeModal();">Desconectar</button>`
            : `<span></span>`}
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" onclick="SpotifyBridge.closeModal()">Fechar</button>
            <button type="button" class="btn btn-primary" style="background:#1DB954;border-color:#1DB954;color:#031a0b;font-weight:800;" onclick="SpotifyBridge.startAuth(document.getElementById('kh-sp-client-id').value)">
              ${connected ? 'Reconectar Spotify' : 'Conectar Spotify'}
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);

    if (connected) {
      this._refreshNowPlayingUI();
    }
  },

  async _refreshNowPlayingUI() {
    const box = document.getElementById('kh-sp-now-playing');
    if (!box) return;
    const [np, devRes] = await Promise.all([
      this.getNowPlaying(),
      this._api('/me/player/devices')
    ]);
    const devices = (devRes.ok && devRes.data && Array.isArray(devRes.data.devices)) ? devRes.data.devices : [];
    const devLine = devices.length > 0
      ? `<div style="font-size:0.72rem;color:#4ade80;margin-top:6px;">Aparelhos ativos: ${devices.map(d => `${d.name}${d.is_active ? ' (ativo)' : ''}`).join(', ')}</div>`
      : `<div style="font-size:0.72rem;color:#fbbf24;margin-top:6px;">Nenhum aparelho ativo detectado — abra o app do Spotify uma vez para o Haven conseguir dar play automático.</div>`;

    if (!np) {
      box.innerHTML = `<div style="font-size:0.76rem;color:#94a3b8;text-align:center;padding:8px;border-radius:12px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);">Nenhuma música tocando agora.${devLine}</div>`;
      return;
    }
    box.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);">
        ${np.cover ? `<img src="${np.cover}" alt="" style="width:48px;height:48px;border-radius:10px;object-fit:cover;flex-shrink:0;">` : ''}
        <div style="flex:1;min-width:0;">
          <div style="font-size:0.86rem;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${np.name}</div>
          <div style="font-size:0.74rem;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${np.artist}</div>
        </div>
        <div style="display:flex;gap:4px;">
          <button type="button" class="btn btn-icon btn-secondary sm" onclick="SpotifyBridge.previous().then(() => setTimeout(() => SpotifyBridge._refreshNowPlayingUI(), 450))" title="Anterior">⏮</button>
          <button type="button" class="btn btn-icon btn-primary sm" style="background:#1DB954;color:#031a0b;" onclick="(SpotifyBridge.${np.isPlaying ? 'pause' : 'resume'})().then(() => setTimeout(() => SpotifyBridge._refreshNowPlayingUI(), 450))" title="${np.isPlaying ? 'Pausar' : 'Tocar'}">${np.isPlaying ? '⏸' : '▶'}</button>
          <button type="button" class="btn btn-icon btn-secondary sm" onclick="SpotifyBridge.next().then(() => setTimeout(() => SpotifyBridge._refreshNowPlayingUI(), 450))" title="Próxima">⏭</button>
        </div>
      </div>
      ${devLine}
    `;
  },

  closeModal() {
    const m = document.getElementById('kh-spotify-modal');
    if (m) m.remove();
  }
};

// Processa retorno OAuth automaticamente (mesmo se DOMContentLoaded já tiver disparado)
if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => SpotifyBridge.handleCallbackIfPresent());
  } else {
    SpotifyBridge.handleCallbackIfPresent();
  }
}
