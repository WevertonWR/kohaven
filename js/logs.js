/* ============================================
   KORHAVEN — Banco de Logs do Sistema (App, Usuário & Servidor)
   ============================================ */

const KorhavenLogs = {
  STORAGE_KEY: 'korhaven_system_logs',
  MAX_ENTRIES: 300,

  init() {
    if (this._initialized) return;
    this._initialized = true;

    window.addEventListener('error', (e) => {
      this.error('system', e.message || 'Erro JS não tratado', {
        file: e.filename,
        line: e.lineno,
        col: e.colno
      });
    });

    window.addEventListener('unhandledrejection', (e) => {
      const reason = e.reason;
      this.error('system', (reason && reason.message) ? reason.message : String(reason || 'Promise rejeitada'));
    });

    // Captura automática de console.error e console.warn do app inteiro
    if (!console._khHooked) {
      console._khHooked = true;
      const origErr = console.error.bind(console);
      const origWarn = console.warn.bind(console);
      console.error = (...args) => {
        origErr(...args);
        if (!this._inConsoleHook) {
          this._inConsoleHook = true;
          try {
            this.error('system', args.map(a => (a && a.message) ? a.message : (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ').slice(0, 260));
          } catch (e) {}
          this._inConsoleHook = false;
        }
      };
      console.warn = (...args) => {
        origWarn(...args);
        if (!this._inConsoleHook) {
          this._inConsoleHook = true;
          try {
            const msg = args.map(a => (a && a.message) ? a.message : (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ').slice(0, 260);
            const cat = /haven|wakeword|voice|tts|whisper|ia/i.test(msg) ? 'ai' : (/push|worker|sync/i.test(msg) ? 'push' : 'system');
            this.warn(cat, msg);
          } catch (e) {}
          this._inConsoleHook = false;
        }
      };
    }

    this.info('system', 'Korhaven iniciado', {
      ua: navigator.userAgent.slice(0, 80),
      online: navigator.onLine
    });
  },

  _read() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  _write(list) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list.slice(-this.MAX_ENTRIES)));
    } catch (e) {}
  },

  log(category, level, message, detail = null) {
    const list = this._read();
    list.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts: new Date().toISOString(),
      category: category || 'system',
      level: level || 'info',
      message: String(message || ''),
      detail: detail || null
    });
    this._write(list);
  },

  info(category, message, detail = null) { this.log(category, 'info', message, detail); },
  success(category, message, detail = null) { this.log(category, 'success', message, detail); },
  warn(category, message, detail = null) { this.log(category, 'warn', message, detail); },
  error(category, message, detail = null) { this.log(category, 'error', message, detail); },

  getAll(category = 'all') {
    const all = this._read().slice().reverse();
    if (category === 'all') return all;
    if (category === 'errors') return all.filter(l => l.level === 'error' || l.level === 'warn');
    return all.filter(l => l.category === category);
  },

  clear() {
    localStorage.removeItem(this.STORAGE_KEY);
    this.info('system', 'Logs locais limpos pelo usuário');
  },

  copyLogs() {
    const entries = this.getAll(this._activeFilter || 'all').slice(0, 80);
    const text = entries.map(l => `[${this._fmtTime(l.ts)}] [${l.level.toUpperCase()}] [${l.category}] ${l.message}${l.detail ? ' | ' + JSON.stringify(l.detail) : ''}`).join('\n');
    if (!text) {
      if (typeof Utils !== 'undefined') Utils.toast('Nenhum log para copiar.', 'warning');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        if (typeof Utils !== 'undefined') Utils.toast('Logs copiados! Cole aqui no chat.', 'success');
      }).catch(() => {});
    }
  },

  exportLogs() {
    const data = {
      exportedAt: new Date().toISOString(),
      appLogs: this._read()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `korhaven_logs_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (typeof Utils !== 'undefined') Utils.toast('Logs exportados!', 'success');
  },

  _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  },

  _fmtTime(iso) {
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    } catch (e) {
      return iso || '';
    }
  },

  openModal(initialTab = 'app') {
    const existing = document.getElementById('korhaven-logs-modal');
    if (existing) existing.remove();

    this._activeTab = initialTab;
    this._activeFilter = 'all';

    const modal = document.createElement('div');
    modal.id = 'korhaven-logs-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal" style="max-width: 640px;">
        <div class="modal-header">
          <h3 class="modal-title" style="display: flex; align-items: center; gap: 8px;">
            <span>📋</span> Banco de Logs do Sistema
          </h3>
          <button class="modal-close" onclick="KorhavenLogs.closeModal()">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="modal-body">
          <div style="display: flex; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
            <button type="button" class="btn btn-primary sm" id="logs-tab-app" onclick="KorhavenLogs.switchTab('app')">📱 App & Usuário</button>
            <button type="button" class="btn btn-secondary sm" id="logs-tab-server" onclick="KorhavenLogs.switchTab('server')">☁️ Servidor (Worker)</button>
          </div>

          <div id="logs-filter-bar" style="display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px;">
            <button type="button" class="tag tag-accent" style="cursor:pointer;" onclick="KorhavenLogs.setFilter('all', this)">Todos</button>
            <button type="button" class="tag" style="cursor:pointer;" onclick="KorhavenLogs.setFilter('push', this)">🔔 Push</button>
            <button type="button" class="tag" style="cursor:pointer;" onclick="KorhavenLogs.setFilter('ai', this)">✨ IA & Voz</button>
            <button type="button" class="tag" style="cursor:pointer;" onclick="KorhavenLogs.setFilter('user', this)">👤 Usuário</button>
            <button type="button" class="tag" style="cursor:pointer;" onclick="KorhavenLogs.setFilter('errors', this)">⚠️ Erros</button>
          </div>

          <div id="korhaven-logs-list" style="max-height: 50vh; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 4px;"></div>
        </div>

        <div class="modal-footer" style="justify-content: space-between; flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; gap: 6px;">
            <button type="button" class="btn btn-secondary sm" onclick="KorhavenLogs.refresh()">🔄 Atualizar</button>
            <button type="button" class="btn btn-secondary sm" onclick="KorhavenLogs.copyLogs()">📋 Copiar</button>
            <button type="button" class="btn btn-secondary sm" onclick="KorhavenLogs.exportLogs()">📥 Baixar</button>
          </div>
          <div style="display: flex; gap: 6px;">
            <button type="button" class="btn btn-secondary sm" onclick="KorhavenLogs.clear(); KorhavenLogs.refresh();">🗑️ Limpar</button>
            <button type="button" class="btn btn-primary sm" onclick="KorhavenLogs.closeModal()">Fechar</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 30);
    this.switchTab(initialTab);
  },

  closeModal() {
    const modal = document.getElementById('korhaven-logs-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },

  switchTab(tab) {
    this._activeTab = tab;
    const appBtn = document.getElementById('logs-tab-app');
    const srvBtn = document.getElementById('logs-tab-server');
    const filterBar = document.getElementById('logs-filter-bar');
    if (appBtn) appBtn.className = `btn sm ${tab === 'app' ? 'btn-primary' : 'btn-secondary'}`;
    if (srvBtn) srvBtn.className = `btn sm ${tab === 'server' ? 'btn-primary' : 'btn-secondary'}`;
    if (filterBar) filterBar.style.display = tab === 'app' ? 'flex' : 'none';
    this.refresh();
  },

  setFilter(cat, btn) {
    this._activeFilter = cat;
    const bar = document.getElementById('logs-filter-bar');
    if (bar) {
      bar.querySelectorAll('button').forEach(b => b.classList.remove('tag-accent'));
      if (btn) btn.classList.add('tag-accent');
    }
    this.refresh();
  },

  refresh() {
    if (this._activeTab === 'server') {
      this._renderServerLogs();
    } else {
      this._renderAppLogs();
    }
  },

  _renderLogRows(items) {
    if (!items || items.length === 0) {
      return `<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 0.85rem;">Nenhum log registrado ainda.</div>`;
    }
    const colors = { error: '#f87171', warn: '#fbbf24', success: '#34d399', info: '#93c5fd' };
    return items.map(item => {
      const c = colors[item.level] || '#93c5fd';
      const detailStr = item.detail ? (typeof item.detail === 'string' ? item.detail : JSON.stringify(item.detail)) : '';
      return `
        <div style="padding: 8px 10px; border-radius: 10px; background: var(--bg-surface-alt); border: 1px solid var(--border); font-size: 0.78rem;">
          <div style="display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px;">
            <span style="font-weight: 700; color: ${c}; text-transform: uppercase;">[${this._esc(item.category)}] ${this._esc(item.level)}</span>
            <span style="color: var(--text-muted); font-size: 0.72rem;">${this._esc(this._fmtTime(item.ts))}</span>
          </div>
          <div style="color: var(--text-primary); word-break: break-word;">${this._esc(item.message)}</div>
          ${detailStr ? `<div style="margin-top: 4px; color: var(--text-muted); font-family: monospace; font-size: 0.7rem; word-break: break-all;">${this._esc(detailStr)}</div>` : ''}
        </div>
      `;
    }).join('');
  },

  _renderAppLogs() {
    const box = document.getElementById('korhaven-logs-list');
    if (!box) return;
    box.innerHTML = this._renderLogRows(this.getAll(this._activeFilter));
  },

  async _renderServerLogs() {
    const box = document.getElementById('korhaven-logs-list');
    if (!box) return;
    const cfg = (typeof PWA !== 'undefined' && PWA.getPushConfig) ? PWA.getPushConfig() : { workerUrl: '' };
    const baseUrl = (cfg.workerUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
      box.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 0.85rem;">Configure a URL do Cloudflare Worker em ⚡ Push em 2º Plano para ver os logs do servidor.</div>`;
      return;
    }
    box.innerHTML = `<div style="padding: 16px; text-align: center; color: var(--text-muted); font-size: 0.82rem;">Carregando logs do servidor...</div>`;
    try {
      const headers = (typeof Cloud !== 'undefined' && Cloud.authHeaders) ? await Cloud.authHeaders() : {};
      const res = await fetch(`${baseUrl}/logs`, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const logs = Array.isArray(data.logs) ? data.logs.slice().reverse() : [];
      box.innerHTML = this._renderLogRows(logs);
    } catch (err) {
      box.innerHTML = `<div style="padding: 16px; color: #f87171; font-size: 0.82rem;">Erro ao buscar logs do servidor: ${this._esc(err.message)}</div>`;
    }
  }
};

KorhavenLogs.init();
