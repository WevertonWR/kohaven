/* ============================================
   KORHAVEN — Supabase Auth & Cloud Sync
   Segurança por usuário com Row Level Security (RLS)
   ============================================ */

const Cloud = {
  URL: 'https://jiverhdkghqhasqiwxmu.supabase.co',
  KEY: 'sb_publishable_d1TUTrPL7tZow75uGtRqpA_yernbS71',
  SESSION_KEY: 'korhaven_sb_session',
  UID_KEY: 'korhaven_cloud_uid',

  // Chaves sincronizadas na nuvem (TUDO sobe criptografado com AES-256-GCM antes de sair do aparelho)
  SYNC_KEYS: [
    'achievements', 'timer_sessions', 'timer_categories', 'timer_active_state',
    'quotes', 'pinned_quote', 'habits', 'transactions',
    'loans', 'loan_borrowers', 'bank_accounts', 'investments',
    'saving_goals', 'debts', 'finance_categories', 'goals',
    'journal', 'books', 'settings', 'media', 'media_categories',
    'notes', 'notes_categories', 'haven_memories', 'haven_chat',
    'haven_chats', 'haven_active_chat_id', 'haven_voice_config',
    'haven_ai_config', 'haven_permissions', 'spotify_cfg', 'spotify_token',
    'workout_plans', 'workout_sessions', 'runs', 'strava_cfg', 'strava_token', 'workout_awards_seen',
    'workout_profile', 'workout_coach_chat', 'workout_coach_memory', 'workout_coach_blueprint', 'cloud_tombstones'
  ],

  MERGEABLE_ARRAY_KEYS: [
    'transactions', 'habits', 'goals', 'achievements', 'timer_sessions',
    'loans', 'loan_borrowers', 'bank_accounts', 'investments',
    'saving_goals', 'debts', 'journal', 'books', 'media', 'notes',
    'quotes', 'haven_memories', 'haven_chats',
    'workout_plans', 'workout_sessions', 'runs'
  ],

  DIRTY_AT_KEY: 'korhaven_cloud_dirty_at',
  DIRTY_KEYS_KEY: 'korhaven_cloud_dirty_keys',
  LAST_CLOUD_AT_KEY: 'korhaven_cloud_last_seen_at',

  _syncTimer: null,
  _isApplyingCloud: false,
  _isPushing: false,
  _pendingPushAfter: false,

  _getDirtyKeys() {
    try {
      const raw = localStorage.getItem(this.DIRTY_KEYS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  _getDirtyAt() {
    return Number(localStorage.getItem(this.DIRTY_AT_KEY) || 0);
  },

  _getLastCloudAt() {
    return Number(localStorage.getItem(this.LAST_CLOUD_AT_KEY) || 0);
  },

  _setLastCloudAt(isoOrMs) {
    const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs || '');
    if (Number.isFinite(ms) && ms > 0) {
      try { localStorage.setItem(this.LAST_CLOUD_AT_KEY, String(ms)); } catch (e) {}
    }
  },

  _markDirty(key) {
    try {
      localStorage.setItem(this.DIRTY_AT_KEY, String(Date.now()));
      if (key) {
        const set = new Set(this._getDirtyKeys());
        set.add(key);
        localStorage.setItem(this.DIRTY_KEYS_KEY, JSON.stringify(Array.from(set)));
      }
    } catch (e) {}
  },

  _clearDirty() {
    try {
      localStorage.removeItem(this.DIRTY_AT_KEY);
      localStorage.removeItem(this.DIRTY_KEYS_KEY);
    } catch (e) {}
  },

  getTombstones() {
    if (typeof Store === 'undefined' || !Store._get) return {};
    const raw = Store._get('cloud_tombstones');
    return (raw && typeof raw === 'object') ? raw : {};
  },

  recordDeletion(key, id) {
    if (!key || !id || typeof Store === 'undefined' || !Store._set) return;
    const all = { ...this.getTombstones() };
    const bucket = { ...(all[key] || {}) };
    bucket[String(id)] = Date.now();
    // Mantém apenas últimos 30 dias para não crescer indefinidamente
    const cutoff = Date.now() - 30 * 86400000;
    Object.keys(bucket).forEach(k => { if (bucket[k] < cutoff) delete bucket[k]; });
    all[key] = bucket;
    Store._set('cloud_tombstones', all);
  },

  _mergeArrayById(cloudArr, localArr, keyTombstones = {}, keyName = '') {
    const tombs = keyTombstones || {};
    const keep = (item) => !(item && typeof item === 'object' && item.id && tombs[String(item.id)]);
    const cleanCloud = Array.isArray(cloudArr) ? cloudArr.filter(keep) : [];
    const cleanLocal = Array.isArray(localArr) ? localArr.filter(keep) : [];
    if (!Array.isArray(cloudArr)) return cleanLocal;
    if (!Array.isArray(localArr) || localArr.length === 0) return cleanCloud;
    const byId = new Map();
    cleanCloud.forEach(item => {
      if (item && typeof item === 'object' && item.id) byId.set(String(item.id), item);
    });
    const extras = [];
    cleanLocal.forEach(item => {
      if (item && typeof item === 'object' && item.id) {
        const idKey = String(item.id);
        const cloudItem = byId.get(idKey);
        if (keyName === 'habits' && cloudItem) {
          const mergedChecks = { ...(cloudItem.checks || {}), ...(item.checks || {}) };
          const mergedCheckTimes = { ...(cloudItem.checkTimes || {}), ...(item.checkTimes || {}) };
          const mergedUnchecks = { ...(cloudItem.unchecks || {}), ...(item.unchecks || {}) };
          Object.keys(mergedUnchecks).forEach(d => {
            if (Number(mergedUnchecks[d] || 0) > Number(mergedCheckTimes[d] || 0)) {
              delete mergedChecks[d];
            }
          });
          byId.set(idKey, {
            ...cloudItem,
            ...item,
            checks: mergedChecks,
            checkTimes: mergedCheckTimes,
            unchecks: mergedUnchecks
          });
        } else {
          // Local dirty tem prioridade para o mesmo ID e preserva itens novos ainda não enviados
          byId.set(idKey, item);
        }
      } else {
        extras.push(item);
      }
    });
    return [...Array.from(byId.values()), ...extras];
  },

  isSyncedKey(key) {
    return this.SYNC_KEYS.includes(key);
  },

  getSession() {
    try {
      const raw = localStorage.getItem(this.SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  },

  setSession(session) {
    try {
      if (session) {
        const expiresIn = Number(session.expires_in) || 3600;
        const normalized = {
          ...session,
          expires_at: session.expires_at || Math.floor(Date.now() / 1000) + expiresIn
        };
        localStorage.setItem(this.SESSION_KEY, JSON.stringify(normalized));
        if (normalized.user && normalized.user.id) {
          localStorage.setItem(this.UID_KEY, normalized.user.id);
        }
      } else {
        localStorage.removeItem(this.SESSION_KEY);
      }
    } catch (e) {}
  },

  hasSession() {
    const s = this.getSession();
    return !!(s && s.access_token && s.user && s.user.id);
  },

  _headers(token = null) {
    const h = {
      'apikey': this.KEY,
      'Content-Type': 'application/json'
    };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  },

  _friendlyAuthError(msg) {
    const m = String(msg || '').toLowerCase();
    if (m.includes('invalid login credentials')) return 'Email ou senha incorretos.';
    if (m.includes('user already registered') || m.includes('already been registered')) return 'Este email já possui conta. Faça login.';
    if (m.includes('password should be at least') || m.includes('weak_password') || m.includes('weak password')) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (m.includes('same_password') || m.includes('different from the old password')) return 'A nova senha precisa ser diferente da atual.';
    if (m.includes('email not confirmed')) return 'Confirme seu email antes de entrar (veja sua caixa de entrada ou spam).';
    if (m.includes('invalid email') || m.includes('unable to validate email') || (m.includes('email address') && m.includes('invalid'))) {
      return 'Endereço de email inválido. Confira se digitou corretamente (ex: @gmail.com).';
    }
    if (m.includes('provider is not enabled') || m.includes('unsupported provider')) return 'Login com Google ainda não foi ativado no Supabase.';
    if (m.includes('signup') && m.includes('disabled')) return 'Novos cadastros estão desativados no momento.';
    if (m.includes('rate limit') || m.includes('too many requests')) return 'Muitas tentativas seguidas. Aguarde 1 minuto e tente novamente.';
    if (m.includes('network') || m.includes('failed to fetch')) return 'Sem conexão com a internet.';
    return msg ? `Não foi possível autenticar: ${msg}` : 'Erro ao conectar com o servidor.';
  },

  async ensureValidToken() {
    const s = this.getSession();
    if (!s || !s.access_token) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!s.expires_at || s.expires_at - nowSec > 90) {
      return s.access_token;
    }
    if (!s.refresh_token) return s.access_token;
    try {
      const resp = await fetch(`${this.URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: this._headers(),
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data && data.access_token) {
        this.setSession(data);
        return data.access_token;
      }
    } catch (e) {}
    return s.access_token;
  },

  async signUp(name, email, password) {
    try {
      const resp = await fetch(`${this.URL}/auth/v1/signup`, {
        method: 'POST',
        headers: this._headers(),
        body: JSON.stringify({
          email,
          password,
          data: { name }
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: this._friendlyAuthError(data.msg || data.error_description || data.error) };
      }

      if (!data.access_token) {
        return {
          ok: true,
          needsConfirmation: true,
          message: 'Conta criada! Confirme o link enviado no seu email para entrar.'
        };
      }

      const prevUid = localStorage.getItem(this.UID_KEY);
      const newUid = data.user?.id;
      if (prevUid && newUid && prevUid !== newUid && typeof Store !== 'undefined' && Store.clearCloudData) {
        Store.clearCloudData();
      }

      this.setSession(data);
      if (typeof Store !== 'undefined') {
        Store.settings.save({ userName: name });
        Store._set('auth_email', email);
      }
      await this.pushNow();
      return { ok: true, needsConfirmation: false };
    } catch (err) {
      return { ok: false, error: 'Sem conexão com a internet para criar a conta.' };
    }
  },

  async signIn(email, password) {
    try {
      const resp = await fetch(`${this.URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: this._headers(),
        body: JSON.stringify({ email, password })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: this._friendlyAuthError(data.msg || data.error_description || data.error) };
      }

      const prevUid = localStorage.getItem(this.UID_KEY);
      const newUid = data.user?.id;

      this.setSession(data);

      // Puxar dados da nuvem; se for usuário diferente ou tiver dados na nuvem, isola perfeitamente
      const cloudPayload = await this._fetchCloudPayload(data.access_token, newUid);
      if (cloudPayload && typeof cloudPayload === 'object' && Object.keys(cloudPayload).length > 0) {
        if (typeof Store !== 'undefined' && Store.clearCloudData) {
          Store.clearCloudData();
        }
        this._applyPayload(cloudPayload);
      } else {
        // Primeira vez na nuvem: se era outra conta antes, limpa; senão migra dados locais do dono
        if (prevUid && newUid && prevUid !== newUid && typeof Store !== 'undefined' && Store.clearCloudData) {
          Store.clearCloudData();
        }
        const metaName = data.user?.user_metadata?.name;
        if (metaName && typeof Store !== 'undefined' && !Store._get('settings')?.userName) {
          Store.settings.save({ userName: metaName });
        }
        await this.pushNow();
      }

      if (typeof Store !== 'undefined') {
        Store._set('auth_email', email);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: 'Sem conexão com a internet para entrar.' };
    }
  },

  signInWithGoogle() {
    const redirectTo = window.location.origin + window.location.pathname;
    const authUrl = `${this.URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
    window.location.href = authUrl;
  },

  async handleOAuthCallback() {
    const hash = window.location.hash || '';
    if (!hash.includes('access_token=') && !hash.includes('error_description=')) {
      return { handled: false };
    }
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const errDesc = params.get('error_description');
    if (errDesc) {
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
      return { handled: true, ok: false, error: this._friendlyAuthError(errDesc) };
    }

    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token') || '';
    const expiresIn = parseInt(params.get('expires_in') || '3600', 10);
    const flowType = params.get('type') || '';
    if (!accessToken) return { handled: false };

    try {
      const userResp = await fetch(`${this.URL}/auth/v1/user`, {
        headers: this._headers(accessToken)
      });
      if (!userResp.ok) return { handled: true, ok: false, error: 'Falha ao validar sessão do Google.' };
      const user = await userResp.json();

      const prevUid = localStorage.getItem(this.UID_KEY);
      const newUid = user?.id;
      this.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: expiresIn,
        user
      });

      const cloudPayload = await this._fetchCloudPayload(accessToken, newUid);
      if (cloudPayload && typeof cloudPayload === 'object' && Object.keys(cloudPayload).length > 0) {
        if (typeof Store !== 'undefined' && Store.clearCloudData) Store.clearCloudData();
        this._applyPayload(cloudPayload);
      } else {
        if (prevUid && newUid && prevUid !== newUid && typeof Store !== 'undefined' && Store.clearCloudData) {
          Store.clearCloudData();
        }
        const gName = user?.user_metadata?.full_name || user?.user_metadata?.name || 'Usuário';
        if (typeof Store !== 'undefined') {
          const curSettings = Store.settings.get();
          if (!curSettings.userName || curSettings.userName === 'Usuário') {
            Store.settings.save({ userName: gName });
          }
          if (user?.email) Store._set('auth_email', user.email);
        }
        await this.pushNow();
      }

      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
      return { handled: true, ok: true, isRecovery: flowType === 'recovery' };
    } catch (e) {
      return { handled: true, ok: false, error: 'Erro ao finalizar login com Google.' };
    }
  },

  async requestPasswordReset(email) {
    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const resp = await fetch(`${this.URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: 'POST',
        headers: this._headers(),
        body: JSON.stringify({ email })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: this._friendlyAuthError(data.msg || data.error_description || data.error) };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Sem conexão com a internet.' };
    }
  },

  async updatePassword(newPassword) {
    const token = await this.ensureValidToken();
    if (!token) {
      return { ok: false, error: 'Sessão de recuperação expirada. Solicite um novo link.' };
    }
    try {
      const resp = await fetch(`${this.URL}/auth/v1/user`, {
        method: 'PUT',
        headers: this._headers(token),
        body: JSON.stringify({ password: newPassword })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: this._friendlyAuthError(data.msg || data.error_description || data.error) };
      }
      const session = this.getSession();
      if (session) {
        this.setSession({ ...session, user: data });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Sem conexão com a internet.' };
    }
  },

  async authHeaders(extra = {}) {
    const token = await this.ensureValidToken();
    const h = { ...extra };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  },

  _bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  },

  _b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },

  async _deriveUserKey(userId, saltBytes) {
    const enc = new TextEncoder();
    const material = await crypto.subtle.importKey(
      'raw',
      enc.encode(`korhaven-e2e-v1:${userId}:${this.KEY}`),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  },

  async _encryptPayload(obj, userId) {
    if (!window.crypto || !crypto.subtle || !userId) return obj;
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await this._deriveUserKey(userId, salt);
      const plainBytes = new TextEncoder().encode(JSON.stringify(obj));
      const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
      return {
        __enc: 'aes-gcm-v1',
        v: 1,
        salt: this._bytesToB64(salt),
        iv: this._bytesToB64(iv),
        ct: this._bytesToB64(new Uint8Array(cipherBuf))
      };
    } catch (e) {
      return obj;
    }
  },

  async _decryptPayload(payload, userId) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.__enc !== 'aes-gcm-v1') return payload;
    if (!window.crypto || !crypto.subtle || !userId) return null;
    try {
      const salt = this._b64ToBytes(payload.salt);
      const iv = this._b64ToBytes(payload.iv);
      const ct = this._b64ToBytes(payload.ct);
      const key = await this._deriveUserKey(userId, salt);
      const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
      return JSON.parse(new TextDecoder().decode(plainBuf));
    } catch (e) {
      return null;
    }
  },

  async _fetchCloudRow(token, userId) {
    const resp = await fetch(
      `${this.URL}/rest/v1/korhaven_user_data?user_id=eq.${encodeURIComponent(userId)}&select=payload,updated_at`,
      { headers: this._headers(token) }
    );
    if (!resp.ok) return null;
    const rows = await resp.json().catch(() => []);
    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!row || !row.payload) return null;
    const payload = await this._decryptPayload(row.payload, userId);
    return payload ? { payload, updatedAt: Date.parse(row.updated_at || '') || 0 } : null;
  },

  async _fetchCloudPayload(token, userId) {
    const row = await this._fetchCloudRow(token, userId);
    if (row && row.updatedAt) this._setLastCloudAt(row.updatedAt);
    return row ? row.payload : null;
  },

  async _fetchCloudUpdatedAt(token, userId) {
    try {
      const resp = await fetch(
        `${this.URL}/rest/v1/korhaven_user_data?user_id=eq.${encodeURIComponent(userId)}&select=updated_at`,
        { headers: this._headers(token) }
      );
      if (!resp.ok) return 0;
      const rows = await resp.json().catch(() => []);
      return (Array.isArray(rows) && rows[0] && rows[0].updated_at) ? (Date.parse(rows[0].updated_at) || 0) : 0;
    } catch (e) {
      return 0;
    }
  },

  _applyPayload(payload, opts = {}) {
    if (!payload || typeof payload !== 'object' || typeof Store === 'undefined') return;
    const preserveDirty = opts.preserveDirty !== false;
    const dirtyKeys = preserveDirty ? new Set(this._getDirtyKeys()) : new Set();
    const dirtyAt = preserveDirty ? this._getDirtyAt() : 0;
    const cloudUpdatedAt = Number(opts.cloudUpdatedAt || 0);

    this._isApplyingCloud = true;
    try {
      // 1) Mescla tombstones (exclusões explícitas) entre nuvem e aparelho antes de aplicar listas
      const localTombs = this.getTombstones();
      const cloudTombs = (payload.cloud_tombstones && typeof payload.cloud_tombstones === 'object') ? payload.cloud_tombstones : {};
      const mergedTombs = { ...localTombs };
      Object.keys(cloudTombs).forEach(k => {
        mergedTombs[k] = { ...(mergedTombs[k] || {}), ...(cloudTombs[k] || {}) };
      });
      if (Object.keys(mergedTombs).length > 0) {
        Store._set('cloud_tombstones', mergedTombs);
      }

      Object.keys(payload).forEach(key => {
        if (key === 'cloud_tombstones') return;
        if (this.isSyncedKey(key)) {
          const keyTombs = mergedTombs[key] || {};
          if (key === 'haven_voice_config' && payload[key] && typeof payload[key] === 'object') {
            const localVoice = Store._get('haven_voice_config') || {};
            Store._set(key, {
              ...payload[key],
              openaiVoiceKey: payload[key].openaiVoiceKey || localVoice.openaiVoiceKey || '',
              elevenLabsKey: payload[key].elevenLabsKey || localVoice.elevenLabsKey || '',
              geminiVoiceKey: payload[key].geminiVoiceKey || localVoice.geminiVoiceKey || ''
            });
          } else if (key === 'haven_ai_config' && payload[key] && typeof payload[key] === 'object') {
            const localAI = Store._get('haven_ai_config') || {};
            const mergedKeys = { ...(localAI.apiKeys || {}), ...(payload[key].apiKeys || {}) };
            Object.keys(localAI.apiKeys || {}).forEach(p => {
              if (!mergedKeys[p] && localAI.apiKeys[p]) mergedKeys[p] = localAI.apiKeys[p];
            });
            Store._set(key, {
              ...payload[key],
              apiKeys: mergedKeys,
              apiKey: payload[key].apiKey || localAI.apiKey || mergedKeys[payload[key].provider || localAI.provider || 'groq'] || '',
              tavilyKey: payload[key].tavilyKey || localAI.tavilyKey || ''
            });
          } else if (key === 'spotify_token') {
            const localTok = Store._get('spotify_token');
            if (payload[key] && payload[key].access_token) {
              Store._set(key, payload[key]);
            } else if (localTok && localTok.access_token) {
              Store._set(key, localTok);
            }
          } else if ((key === 'strava_cfg' || key === 'strava_token') && payload[key] && typeof payload[key] === 'object') {
            const localObj = Store._get(key) || {};
            const merged = { ...localObj, ...payload[key] };
            Object.keys(localObj).forEach(k => { if (!merged[k] && localObj[k]) merged[k] = localObj[k]; });
            Store._set(key, merged);
          } else if (key === 'spotify_cfg' && payload[key] && typeof payload[key] === 'object') {
            const localCfg = Store._get('spotify_cfg') || {};
            Store._set(key, {
              ...localCfg,
              ...payload[key],
              clientId: payload[key].clientId || localCfg.clientId || ''
            });
          } else if (key === 'timer_active_state') {
            const localTimer = Store._get('timer_active_state');
            const cloudTimer = payload[key];
            const timerTs = (t) => !t ? 0 : Math.max(
              Number(t.updatedAt || 0),
              Number(t.stoppedAt || 0),
              Number(t.pausedAt || 0),
              Number(t.startTime || 0)
            );
            const localTs = timerTs(localTimer);
            const cloudTs = timerTs(cloudTimer);
            if (localTimer && localTs > cloudTs) {
              // Mantém o estado local mais recente (independente de estar rodando, pausado ou parado)
            } else if (cloudTimer) {
              Store._set(key, cloudTimer);
            }
          } else if (preserveDirty && dirtyKeys.has(key) && this.MERGEABLE_ARRAY_KEYS.includes(key) && Array.isArray(payload[key])) {
            // Mescla sem perda e sem ressuscitar itens excluídos (respeita tombstones!)
            const localArr = Store._get(key);
            Store._set(key, this._mergeArrayById(payload[key], localArr, keyTombs, key));
          } else if (preserveDirty && dirtyKeys.has(key) && dirtyAt > cloudUpdatedAt) {
            // Mantém alteração local mais recente que a nuvem
          } else if (this.MERGEABLE_ARRAY_KEYS.includes(key) && Array.isArray(payload[key])) {
            const filtered = payload[key].filter(item => !(item && typeof item === 'object' && item.id && keyTombs[String(item.id)]));
            Store._set(key, filtered);
          } else {
            Store._set(key, payload[key]);
          }
        }
      });
    } finally {
      this._isApplyingCloud = false;
    }
    if (cloudUpdatedAt > 0) this._setLastCloudAt(cloudUpdatedAt);
    if (typeof Timer !== 'undefined' && typeof Timer.syncFromCloud === 'function') {
      try { Timer.syncFromCloud(); } catch (e) {}
    }
    if (typeof App !== 'undefined' && App.currentPage === 'habits' && typeof App.renderCurrentPage === 'function') {
      try { App.renderCurrentPage(); } catch (e) {}
    }
    if (typeof PWA !== 'undefined') {
      if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
      if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => {});
    }
  },

  async pullIfNewer(force = false) {
    if (!this.hasSession() || this._isPushing || this._isApplyingCloud) return false;
    const now = Date.now();
    if (!force && this._lastCheckAt && (now - this._lastCheckAt) < 8000) return false;
    this._lastCheckAt = now;

    // Se este aparelho tem alterações locais pendentes, envia primeiro (que já faz pré-checagem e merge)
    if (this._getDirtyAt() > 0) {
      await this.pushNow().catch(() => {});
      return false;
    }

    const token = await this.ensureValidToken();
    const s = this.getSession();
    if (!token || !s?.user?.id) return false;

    try {
      const lastSeen = this._getLastCloudAt();
      const remoteUpdatedAt = await this._fetchCloudUpdatedAt(token, s.user.id);
      if (remoteUpdatedAt > 0 && (!lastSeen || remoteUpdatedAt > lastSeen + 1000)) {
        const applied = await this.pullAndApply();
        if (applied && typeof App !== 'undefined') {
          if (typeof App.updateProfileUI === 'function') App.updateProfileUI();
          if (typeof App.renderCurrentPage === 'function') App.renderCurrentPage();
        }
        return applied;
      }
    } catch (e) {}
    return false;
  },

  async pullAndApply() {
    if (!this.hasSession()) return false;
    const token = await this.ensureValidToken();
    const s = this.getSession();
    if (!token || !s?.user?.id) return false;
    try {
      const hadDirty = this._getDirtyAt() > 0 || this._getDirtyKeys().length > 0;
      const row = await this._fetchCloudRow(token, s.user.id);
      if (row && row.payload && Object.keys(row.payload).length > 0) {
        this._applyPayload(row.payload, { preserveDirty: true, cloudUpdatedAt: row.updatedAt });
        // Se havia alterações locais pendentes, envia imediatamente o resultado mesclado pra nuvem
        if (hadDirty) {
          this.pushNow({ skipPreCheck: true }).catch(() => {});
        }
        return true;
      }
    } catch (e) {}
    return false;
  },

  scheduleSync(key = '') {
    if (!this.hasSession() || this._isApplyingCloud) return;
    this._markDirty(key);
    clearTimeout(this._syncTimer);
    // Operações financeiras/críticas sincronizam ainda mais rápido (400ms) para evitar perda em troca de aba/app
    const isCritical = ['transactions', 'bank_accounts', 'loans', 'investments', 'saving_goals', 'debts'].includes(key);
    this._syncTimer = setTimeout(() => {
      this.pushNow().catch(() => {});
    }, isCritical ? 400 : 1000);
  },

  async pushNow(opts = {}) {
    if (!this.hasSession() || typeof Store === 'undefined') return false;
    if (this._isPushing) {
      this._pendingPushAfter = true;
      return false;
    }
    this._isPushing = true;
    try {
      const token = await this.ensureValidToken();
      const s = this.getSession();
      if (!token || !s?.user?.id) return false;

      // Proteção multi-dispositivo: se outro aparelho (ex: iPhone) salvou algo mais recente na nuvem,
      // mescla os dados novos da nuvem ANTES de enviar, evitando que uma aba antiga sobrescreva uma transação recente!
      if (!opts.skipPreCheck) {
        const lastSeen = this._getLastCloudAt();
        const remoteUpdatedAt = await this._fetchCloudUpdatedAt(token, s.user.id);
        if (remoteUpdatedAt > 0 && lastSeen > 0 && remoteUpdatedAt > lastSeen + 1500) {
          const row = await this._fetchCloudRow(token, s.user.id);
          if (row && row.payload && Object.keys(row.payload).length > 0) {
            this._applyPayload(row.payload, { preserveDirty: true, cloudUpdatedAt: row.updatedAt });
          }
        }
      }

      const rawPayload = Store.exportCloudSafe ? Store.exportCloudSafe() : {};
      const payload = await this._encryptPayload(rawPayload, s.user.id);
      // Segurança estrita: nunca enviar payload em texto puro contendo chaves API para o banco
      if (!payload || payload.__enc !== 'aes-gcm-v1') {
        console.warn('[Cloud] Criptografia AES-GCM indisponível; sync abortado para proteger chaves.');
        return false;
      }
      const nowIso = new Date().toISOString();
      const bodyStr = JSON.stringify({
        user_id: s.user.id,
        email: s.user.email || '',
        payload,
        updated_at: nowIso
      });
      // Navegadores (Safari/Chrome) bloqueiam fetch com keepalive:true se o body passar de 64 KB!
      const fetchOpts = {
        method: 'POST',
        headers: {
          ...this._headers(token),
          'Prefer': 'resolution=merge-duplicates,return=minimal'
        },
        body: bodyStr
      };
      if (opts.keepalive && bodyStr.length < 60000) {
        fetchOpts.keepalive = true;
      }
      const resp = await fetch(`${this.URL}/rest/v1/korhaven_user_data`, fetchOpts);
      if (resp.ok) {
        this._clearDirty();
        this._setLastCloudAt(nowIso);
        if (typeof PWA !== 'undefined' && PWA._pendingPushSync && typeof PWA.syncRemindersToWorker === 'function') {
          PWA.syncRemindersToWorker().catch(() => {});
        }
      } else {
        console.warn('[Cloud] pushNow HTTP error:', resp.status);
      }
      return resp.ok;
    } catch (e) {
      console.warn('[Cloud] pushNow error:', e);
      return false;
    } finally {
      this._isPushing = false;
      if (this._pendingPushAfter) {
        this._pendingPushAfter = false;
        setTimeout(() => this.pushNow().catch(() => {}), 150);
      }
    }
  },

  async updateUser(updates) {
    if (!this.hasSession()) return { ok: false };
    const token = await this.ensureValidToken();
    if (!token) return { ok: false, error: 'Sessão expirada. Entre novamente.' };
    try {
      const resp = await fetch(`${this.URL}/auth/v1/user`, {
        method: 'PUT',
        headers: this._headers(token),
        body: JSON.stringify(updates)
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return { ok: false, error: this._friendlyAuthError(data.msg || data.error_description || data.error) };
      }
      return { ok: true, user: data };
    } catch (e) {
      return { ok: false, error: 'Erro ao atualizar conta na nuvem.' };
    }
  },

  async signOut() {
    const s = this.getSession();
    if (s && s.access_token) {
      fetch(`${this.URL}/auth/v1/logout`, {
        method: 'POST',
        headers: this._headers(s.access_token)
      }).catch(() => {});
    }
    this.setSession(null);
    localStorage.removeItem(this.UID_KEY);
    if (typeof Store !== 'undefined' && Store.clearCloudData) {
      Store.clearCloudData();
    }
    localStorage.removeItem('korhaven_auth_email');
    localStorage.removeItem('korhaven_auth_pass');
  }
};

if (typeof document !== 'undefined') {
  const flushPendingSync = (useKeepalive = false) => {
    if (Cloud.hasSession() && (Cloud._syncTimer || Cloud._getDirtyAt() > 0)) {
      clearTimeout(Cloud._syncTimer);
      Cloud._syncTimer = null;
      Cloud.pushNow({ keepalive: useKeepalive }).catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingSync(true);
    else if (Cloud.hasSession()) Cloud.pullIfNewer().catch(() => {});
  });
  window.addEventListener('focus', () => {
    if (Cloud.hasSession()) Cloud.pullIfNewer().catch(() => {});
  });
  window.addEventListener('pagehide', () => flushPendingSync(true));
  setInterval(() => {
    if (!document.hidden && Cloud.hasSession()) {
      Cloud.pullIfNewer().catch(() => {});
    }
  }, 25000);
}
