/* ============================================
   KORHAVEN — PWA & Notifications Manager
   ============================================ */

const PWA = {
  deferredPrompt: null,
  LAST_SEEN_VERSION_KEY: 'korhaven_last_seen_version',
  _pendingSwWorker: null,

  _wnEscHandler: null,
  _wnLastFocus: null,

  // Mantém apenas a atualização mais recente para não inflar o pacote nem consumir dados com versões antigas.
  // O histórico completo fica registrado fora do app (Obsidian / Git).
  LATEST_RELEASE: {
    version: 'v7.72',
    date: '24 de dez de 2026',
    title: 'Avaliação Física MFit (7 Dobras + Perimetria) no Treino',
    summary: 'Nova aba Avaliação em Treino com Pollock 7 Dobras, Perimetria completa, gráficos de composição corporal e integração automática com o Haven Coach IA para treino e dieta.',
    badge: 'Treino & Biometria',
    stats: [
      { label: 'Pollock', value: '7 Dobras' },
      { label: 'Perimetria', value: '11 medidas' },
      { label: 'Haven IA', value: 'Integrado' }
    ],
    highlights: [
      {
        tag: 'Performance',
        tone: 'emerald',
        ico: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>',
        title: 'Somente a nova atualização no app',
        desc: 'As 28 versões anteriores (v7.30 a v7.65) saíram do pacote principal para não consumir banda, memória nem poluir a rolagem.',
        detail: 'Antes: 28 versões carregadas · Agora: apenas 1'
      },
      {
        tag: 'Visual',
        tone: 'violet',
        ico: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 9h18"/><path d="M9 21V9"/></svg>',
        title: 'Quadro visual focado nos detalhes',
        desc: 'Cabeçalho reorganizado sem título repetido, selo de categoria, métricas reais e cartões individuais com ícones SVG para leitura rápida.',
        detail: 'Tema escuro e claro (contraste AA)'
      },
      {
        tag: 'Correção',
        tone: 'sky',
        ico: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
        title: 'Botões livres de avisos sobrepostos',
        desc: 'O modal agora aparece acima das notificações rápidas, evita o aviso duplicado de nova versão e trava a rolagem do fundo no celular.',
        detail: 'Suporte a Escape, retorno de foco e área segura iOS'
      }
    ]
  },

  getCurrentVersion() {
    const el = document.getElementById('korhaven-version-badge');
    return (el ? el.textContent.trim() : '') || (this.LATEST_RELEASE && this.LATEST_RELEASE.version) || 'v7.66';
  },

  _checkWhatsNewOnBoot() {
    const current = this.getCurrentVersion();
    let lastSeen = '';
    try { lastSeen = localStorage.getItem(this.LAST_SEEN_VERSION_KEY) || ''; } catch (e) { }
    if (current && lastSeen !== current) {
      setTimeout(() => {
        if (this._pendingSwWorker || document.getElementById('korhaven-whatsnew-overlay')) return;
        this.openWhatsNewModal({ autoDetected: true });
      }, 650);
    }
  },

  openWhatsNewModal({ autoDetected = false, hasWaitingUpdate = false } = {}) {
    const prevFocus = document.activeElement;
    this.closeWhatsNewModal(false);
    this._wnLastFocus = prevFocus;

    const current = this.getCurrentVersion();
    const rel = this.LATEST_RELEASE || { version: current, title: 'Atualização do sistema', highlights: [] };
    const esc = (s) => (typeof Utils !== 'undefined' && Utils.escapeHtml)
      ? Utils.escapeHtml(String(s || ''))
      : String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    const sparkleIco = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>';
    const calIco = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
    const closeIco = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    const infoIco = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    const refreshIco = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>';
    const checkIco = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

    const statsHtml = Array.isArray(rel.stats) && rel.stats.length ? `
      <div class="kh-wn-stats" role="list" aria-label="Resumo da atualização">
        ${rel.stats.map(st => `
          <div class="kh-wn-stat" role="listitem">
            <span class="kh-wn-stat-val">${esc(st.value)}</span>
            <span class="kh-wn-stat-lbl">${esc(st.label)}</span>
          </div>
        `).join('')}
      </div>
    ` : '';

    const highlightsHtml = (rel.highlights || []).map(h => {
      const tone = ['emerald', 'violet', 'sky', 'amber'].includes(h.tone) ? h.tone : 'violet';
      return `
        <li class="kh-wn-item is-${tone}">
          <span class="kh-wn-item-ico">${h.ico || ''}</span>
          <div class="kh-wn-item-copy">
            ${h.tag ? `<span class="kh-wn-item-tag">${esc(h.tag)}</span>` : ''}
            <h4 class="kh-wn-item-title">${esc(h.title)}</h4>
            <p class="kh-wn-item-desc">${esc(h.desc)}</p>
            ${h.detail ? `<span class="kh-wn-item-detail">${esc(h.detail)}</span>` : ''}
          </div>
        </li>
      `;
    }).join('');

    const pendingBanner = hasWaitingUpdate ? `
      <div class="kh-wn-pending" role="status">
        ${infoIco}
        <span>Uma versão mais nova já foi baixada. Os detalhes abaixo são da versão atual (<strong>${esc(current)}</strong>) — toque em <strong>Atualizar agora</strong> para carregar a nova versão.</span>
      </div>
    ` : '';

    const kickerLabel = hasWaitingUpdate
      ? 'Nova atualização pronta'
      : (autoDetected ? 'Korhaven atualizado' : 'Versão atual');
    const heroVersion = hasWaitingUpdate ? current : (rel.version || current);

    const overlay = document.createElement('div');
    overlay.id = 'korhaven-whatsnew-overlay';
    overlay.className = 'kh-whatsnew-overlay';
    overlay.onclick = (e) => {
      if (e.target === overlay) this.closeWhatsNewModal(true);
    };

    overlay.innerHTML = `
      <div class="kh-whatsnew-modal" role="dialog" aria-modal="true" aria-labelledby="kh-wn-title" aria-describedby="kh-wn-summary" tabindex="-1">
        <div class="kh-wn-hero">
          <div class="kh-wn-hero-left">
            <div class="kh-wn-orb-mini" aria-hidden="true">
              ${typeof HavenOrb !== 'undefined' ? HavenOrb.renderMarkup('wn-orb', 'mini') : ''}
            </div>
            <div class="kh-wn-hero-meta">
              <div class="kh-wn-kicker">${sparkleIco}<span>${esc(kickerLabel)}</span></div>
              <h2 class="kh-wn-title" id="kh-wn-title">Korhaven ${esc(heroVersion)}</h2>
              <div class="kh-wn-meta-row">
                ${rel.badge ? `<span class="kh-wn-badge">${esc(rel.badge)}</span>` : ''}
                ${rel.date ? `<span class="kh-wn-date">${calIco}<span>${esc(rel.date)}</span></span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" class="kh-wn-close" onclick="PWA.closeWhatsNewModal(true)" aria-label="Fechar novidades" title="Fechar">${closeIco}</button>
        </div>

        <div class="kh-wn-body">
          ${pendingBanner}
          <section class="kh-wn-spotlight" aria-label="Detalhes da versão ${esc(rel.version || current)}">
            <div class="kh-wn-spot-head">
              <h3 class="kh-wn-spot-title">${esc(rel.title)}</h3>
              ${rel.summary ? `<p class="kh-wn-spot-summary" id="kh-wn-summary">${esc(rel.summary)}</p>` : ''}
            </div>
            ${statsHtml}
            <ul class="kh-wn-list">
              ${highlightsHtml}
            </ul>
          </section>
          <p class="kh-wn-archive-note">${infoIco}<span>Apenas a versão atual é carregada — versões antigas ficam fora do app.</span></p>
        </div>

        <div class="kh-wn-foot">
          ${hasWaitingUpdate
            ? `<button type="button" class="kh-wn-btn-secondary" onclick="PWA.closeWhatsNewModal(true)">Depois</button>
               <button type="button" class="kh-wn-btn-primary" onclick="PWA.applyWaitingUpdate()">${refreshIco}<span>Atualizar agora</span></button>`
            : `<button type="button" class="kh-wn-btn-primary" onclick="PWA.closeWhatsNewModal(true)">${checkIco}<span>Entendi, continuar</span></button>`}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.classList.add('kh-wn-open');

    this._wnEscHandler = (e) => {
      if (e.key === 'Escape') this.closeWhatsNewModal(true);
    };
    document.addEventListener('keydown', this._wnEscHandler);

    const dialog = overlay.querySelector('.kh-whatsnew-modal');
    if (dialog) {
      requestAnimationFrame(() => {
        try { dialog.focus({ preventScroll: true }); } catch (e) { }
      });
    }
  },

  closeWhatsNewModal(markSeen = true) {
    const el = document.getElementById('korhaven-whatsnew-overlay');
    if (el) el.remove();
    document.body.classList.remove('kh-wn-open');
    if (this._wnEscHandler) {
      document.removeEventListener('keydown', this._wnEscHandler);
      this._wnEscHandler = null;
    }
    if (markSeen) {
      try { localStorage.setItem(this.LAST_SEEN_VERSION_KEY, this.getCurrentVersion()); } catch (e) { }
    }
    const restore = this._wnLastFocus;
    this._wnLastFocus = null;
    if (restore && document.contains(restore) && typeof restore.focus === 'function') {
      try { restore.focus({ preventScroll: true }); } catch (e) { }
    }
  },

  applyWaitingUpdate() {
    this.closeWhatsNewModal(false);
    if (this._pendingSwWorker) {
      try { this._pendingSwWorker.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { }
    }
    window.location.reload();
  },

  init() {
    // 1. Register Service Worker & detect updates
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./service-worker.js')
          .then((reg) => {
            console.log('[PWA] Service Worker registrado com sucesso:', reg.scope);
            reg.addEventListener('updatefound', () => {
              const nw = reg.installing;
              if (!nw) return;
              nw.addEventListener('statechange', () => {
                if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                  this._pendingSwWorker = nw;
                  this.openWhatsNewModal({ hasWaitingUpdate: true });
                }
              });
            });
          })
          .catch((err) => {
            console.warn('[PWA] Falha ao registrar Service Worker:', err);
          });
      });
    }

    // Mostrar tela de novidades automaticamente ao abrir em uma nova versão
    this._checkWhatsNewOnBoot();
    setTimeout(() => this._ensureAINotificationCopies().catch(() => { }), 2500);

    // 2. Capture install prompt (Chrome / Android / Edge)
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.showInstallUI();
    });

    // 3. Listen for Service Worker Messages (e.g. notification click redirection & Haven voice narration)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && (event.data.type === 'OPEN_FICHARIO' || event.data.noteId || event.data.speakTitle || event.data.speakBody)) {
          const noteId = event.data.noteId;
          if (noteId && typeof App !== 'undefined') {
            App.navigate(`notes?noteId=${encodeURIComponent(noteId)}`);
          }
          if ((event.data.speakTitle || event.data.speakBody) && typeof Haven !== 'undefined' && Haven.narrateReminder) {
            Haven.narrateReminder(event.data.speakTitle || '', event.data.speakBody || '');
          }
        }
      });
    }

    // Se o app foi aberto pelo clique em uma notificação Push com narração pendente
    this._checkPendingNarrationFromUrl();

    window.addEventListener('appinstalled', () => {
      console.log('[PWA] Korhaven foi instalado com sucesso!');
      this.deferredPrompt = null;
      this.hideInstallUI();
      if (typeof Utils !== 'undefined') {
        Utils.toast('Korhaven instalado no seu celular! 🎉', 'success');
      }
    });

    // Check notification status on startup
    this.updateNotificationUI();
  },

  showInstallUI() {
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) {
      installBtn.style.display = 'flex';
    }
  },

  hideInstallUI() {
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) {
      installBtn.style.display = 'none';
    }
  },

  async promptInstall() {
    if (!this.deferredPrompt) {
      if (typeof Utils !== 'undefined') {
        // Fallback for iOS / Safari or if already installed
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        if (isIOS) {
          Utils.alert('Para instalar no iPhone: Toque no botão de Compartilhar (quadrado com seta) do Safari e escolha "Adicionar à Tela de Início" 📲');
        } else {
          Utils.toast('Abra o menu do seu navegador (⋮) e selecione "Instalar Aplicativo" ou "Adicionar à tela inicial".', 'info');
        }
      }
      return;
    }

    this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    console.log(`[PWA] Usuário respondeu ao prompt de instalação: ${outcome}`);
    this.deferredPrompt = null;
    this.hideInstallUI();
  },

  updateNotificationUI() {
    const notifBtn = document.getElementById('pwa-notif-btn');
    const notifStatus = document.getElementById('pwa-notif-status');
    if (!notifBtn || !notifStatus) return;

    if (!('Notification' in window)) {
      notifStatus.textContent = 'Não suportado neste navegador';
      notifBtn.disabled = true;
      return;
    }

    if (Notification.permission === 'granted') {
      notifStatus.textContent = 'Notificações ativas ✅';
      notifStatus.style.color = 'var(--success)';
      notifBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
        </svg>
        Enviar Notificação de Teste
      `;
    } else if (Notification.permission === 'denied') {
      notifStatus.textContent = 'Bloqueado nas configurações do navegador ⚠️';
      notifStatus.style.color = 'var(--danger)';
    } else {
      notifStatus.textContent = 'Não configuradas';
      notifStatus.style.color = 'var(--text-muted)';
    }
  },

  async requestAndTestNotification() {
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      if (typeof Utils !== 'undefined') {
        Utils.toast('Notificações no celular exigem HTTPS (ou localhost). Abra pelo link HTTPS do app.', 'warning');
      }
      return;
    }

    if (!('Notification' in window)) {
      if (typeof Utils !== 'undefined') {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        Utils.toast(
          isIOS
            ? 'No iPhone, instale o app na Tela de Início (Compartilhar → Adicionar à Tela de Início) para ativar notificações.'
            : 'Seu dispositivo ou navegador não suporta notificações.',
          'warning'
        );
      }
      return;
    }

    try {
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
      this.updateNotificationUI();

      if (permission === 'granted') {
        if (typeof Utils !== 'undefined') {
          Utils.toast('Notificações autorizadas com sucesso! 🔔', 'success');
        }
        await this.sendNotification(
          '🎉 Tudo certo por aqui!',
          'Seu celular já está pronto pra receber seus lembretes na hora certa! 🔔'
        );
        this.syncRemindersToWorker(null, false).catch(() => { });
      } else {
        if (typeof Utils !== 'undefined') {
          Utils.toast('Permissão de notificação bloqueada. Libere nas configurações do navegador.', 'warning');
        }
      }
    } catch (err) {
      console.error('[PWA] Erro ao pedir permissão de notificações:', err);
    }
  },

  _checkPendingNarrationFromUrl() {
    try {
      const hash = window.location.hash || '';
      const qIdx = hash.indexOf('?');
      const params = new URLSearchParams(qIdx !== -1 ? hash.slice(qIdx + 1) : window.location.search);
      const speak = params.get('speak');
      if (!speak) return;
      const narrateOnce = () => {
        if (typeof Haven !== 'undefined' && Haven.narrateReminder) {
          Haven.narrateReminder(speak, '');
        }
      };
      setTimeout(narrateOnce, 900);
      document.addEventListener('pointerdown', narrateOnce, { once: true });
    } catch (e) { }
  },

  async sendNotification(title, body, url = './', noteId = null, tag = null) {
    // Sempre mostrar aviso visual dentro do app também
    if (typeof Utils !== 'undefined') {
      Utils.toast(`${title}: ${body || ''}`, 'info');
    }
    if (tag && typeof Haven !== 'undefined' && typeof Haven.narrateReminder === 'function') {
      Haven.narrateReminder(title, body);
    }

    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    // Se o Push em 2º plano (servidor) estiver ativo, ele é o único responsável pelas notificações
    // de hábitos/anotações — o app só mostra o aviso interno, evitando a notificação DUPLICADA.
    try {
      const pcfg = this.getPushConfig ? this.getPushConfig() : {};
      const pushActive = !!(pcfg && pcfg.workerUrl && pcfg.lastSync && (Date.now() - Number(pcfg.lastSync)) < 3 * 86400000);
      if (pushActive && tag && /^(habit_|note_)/.test(String(tag))) return;
    } catch (e) { }

    const options = {
      body: body || 'Lembrete do seu Dashboard Korhaven',
      icon: 'assets/icon-192.png',
      badge: 'assets/icon-192.png',
      vibrate: [200, 100, 200],
      renotify: true,
      tag: tag || `korhaven_${Date.now()}`,
      data: { url: url, noteId: noteId }
    };

    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const readyReg = reg || await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) => setTimeout(() => reject(new Error('SW_TIMEOUT')), 1500))
        ]);
        if (readyReg && typeof readyReg.showNotification === 'function') {
          await readyReg.showNotification(title, options);
          return;
        }
      } catch (e) {
        console.warn('[PWA] Fallback para notificação direta:', e);
      }
    }

    try {
      new Notification(title, options);
    } catch (e) {
      console.warn('[PWA] Erro ao criar notificação:', e);
    }
  },

  // Active Reminder Engine for Habits & Notes
  _triggeredReminders: {},
  _scheduledTimers: [],

  _loadTriggeredReminders() {
    try {
      const raw = localStorage.getItem('korhaven_triggered_reminders');
      const parsed = raw ? JSON.parse(raw) : {};
      const todayStr = this._getLocalTodayStr();
      // Manter apenas chaves do dia atual para não crescer indefinidamente
      const cleaned = {};
      Object.keys(parsed).forEach(k => {
        if (k.includes(`_${todayStr}_`)) cleaned[k] = true;
      });
      this._triggeredReminders = cleaned;
    } catch (e) {
      this._triggeredReminders = {};
    }
  },

  _markTriggered(key) {
    this._triggeredReminders[key] = true;
    try {
      localStorage.setItem('korhaven_triggered_reminders', JSON.stringify(this._triggeredReminders));
    } catch (e) { }
  },

  _getLocalTodayStr(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  _normalizeTime(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return '';
    const m = timeStr.trim().match(/^(\d{1,2}):(\d{1,2})/);
    if (!m) return '';
    return `${m[1].padStart(2, '0')}:${m[2].padStart(2, '0')}`;
  },

  _toMinutes(timeStr) {
    const norm = this._normalizeTime(timeStr);
    if (!norm) return -1;
    const [h, m] = norm.split(':').map(Number);
    return h * 60 + m;
  },

  startReminderEngine() {
    this._loadTriggeredReminders();
    this.checkReminders();
    setInterval(() => {
      if (!document.hidden) this.checkReminders();
    }, 30000);

    // No celular, ao voltar para o app / desbloquear tela, verificar lembretes e gerenciar vídeos
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        document.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (e) { } });
      } else {
        this.checkReminders();
        if (this._pendingPushSync) this.syncRemindersToWorker().catch(() => { });
      }
    });
    window.addEventListener('online', () => {
      if (this._pendingPushSync) this.syncRemindersToWorker().catch(() => { });
    });
    window.addEventListener('focus', () => {
      this.checkReminders();
      if (this._pendingPushSync) this.syncRemindersToWorker().catch(() => { });
    });
    this.syncRemindersToWorker().catch(() => { });
  },

  _clearScheduledTimers() {
    this._scheduledTimers.forEach(id => clearTimeout(id));
    this._scheduledTimers = [];
  },

  _scheduleAtMinute(targetTimeStr) {
    const now = new Date();
    const norm = this._normalizeTime(targetTimeStr);
    if (!norm) return;
    const [th, tm] = norm.split(':').map(Number);
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), th, tm, 0, 400);
    const diff = target.getTime() - now.getTime();
    if (diff > 0 && diff <= 12 * 3600 * 1000) {
      const id = setTimeout(() => this.checkReminders(), diff);
      this._scheduledTimers.push(id);
    }
  },

  _AI_COPY_KEY: 'korhaven_ai_notif_copy_v1',

  _readAINotifCache() {
    try {
      const raw = localStorage.getItem(this._AI_COPY_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  },

  _writeAINotifCache(cache) {
    try { localStorage.setItem(this._AI_COPY_KEY, JSON.stringify(cache || {})); } catch (e) { }
  },

  _getCachedAINotifCopy(kind, id, label) {
    const cache = this._readAINotifCache();
    const key = `${kind}_${id}`;
    const entry = cache[key];
    if (!entry || entry.label !== String(label || '').trim()) return null;
    const todayIso = (typeof Utils !== 'undefined' && Utils.today) ? Utils.today() : new Date().toISOString().slice(0, 10);
    // Renova todos os dias (e a cada 2h se o app for sincronizado novamente) para nunca repetir mensagem
    if (entry.date !== todayIso) return null;
    if (Date.now() - (entry.ts || 0) > 2 * 60 * 60 * 1000) return null;
    return entry;
  },

  async _ensureAINotificationCopies() {
    if (typeof Store === 'undefined' || !Store.haven?.getAIConfig) return;
    const cfg = Store.haven.getAIConfig();
    const keys = cfg?.apiKeys || {};
    const groqKey = String(keys.groq || (cfg?.provider === 'groq' ? cfg?.apiKey : '') || '').trim();
    const orKey = String(keys.openrouter || (cfg?.provider === 'openrouter' ? cfg?.apiKey : '') || '').trim();
    const geminiKey = String(keys.gemini || (cfg?.provider === 'gemini' ? cfg?.apiKey : '') || '').trim();
    if (groqKey.length <= 10 && orKey.length <= 10 && geminiKey.length <= 10) return;

    const habits = (Store.habits?.getAll?.() || []).filter(h => h?.reminder?.enabled && h?.reminder?.time);
    const notes = (Store.notes?.getAll?.() || []).filter(n => n?.reminder?.enabled && n?.reminder?.time);

    const missingHabits = habits.filter(h => !this._getCachedAINotifCopy('habit', h.id, h.name));
    const missingNotes = notes.filter(n => !this._getCachedAINotifCopy('note', n.id, n.title || n.notifyMessage));
    if (!missingHabits.length && !missingNotes.length) return;

    const itemsPrompt = [
      ...missingHabits.slice(0, 8).map(h => ({ key: `habit_${h.id}`, tipo: 'habito', tarefa: String(h.name || ''), horario: h.reminder?.time || '', label: String(h.name || '').trim() })),
      ...missingNotes.slice(0, 8).map(n => ({ key: `note_${n.id}`, tipo: 'lembrete', tarefa: String(n.title || n.notifyMessage || ''), horario: n.reminder?.time || '', label: String(n.title || n.notifyMessage || '').trim() }))
    ];
    if (!itemsPrompt.length) return;

    const sysPrompt = `Você é o Haven, parceiro inteligente do usuário no estilo Jarvis humano e criativo.
Crie mensagens de NOTIFICAÇÃO PUSH para celular que NÃO pareçam robóticas, chatas ou genéricas.
Regras:
- Cada notificação deve combinar diretamente com o tema da tarefa (ex: treino, jiu-jitsu, estudo, água, leitura, financeiro, remédio, trabalho).
- Tom: amigo inteligente, direto, espirituoso e motivador em português do Brasil. NUNCA escreva "Hora do hábito:" nem "Lembrete:" genérico.
- REGRA DE ORIGINALIDADE TOTAL: cada variação precisa ter ângulo, abertura e vocabulário completamente diferentes das outras (proibido repetir fórmulas).
- Para cada item com tipo "habito": gere 4 variações bem distintas em "variants": [{ "title": "máx 36 chars", "body": "máx 105 chars" }].
- Para cada item com tipo "lembrete": gere 2 variações bem distintas em "variants" + "title" e "body" principais.
Responda EXCLUSIVAMENTE um JSON válido:
{
  "items": {
    "CHAVE_DO_ITEM": { "title": "...", "body": "...", "variants": [{ "title": "...", "body": "..." }] }
  }
}`;

    const parseJson = (raw) => {
      try {
        const cleaned = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```json|```/gi, '').trim();
        const m = cleaned.match(/\{[\s\S]*\}/);
        if (!m) return null;
        const obj = JSON.parse(m[0]);
        return (obj && obj.items && typeof obj.items === 'object') ? obj.items : null;
      } catch (e) { return null; }
    };

    const callWithTimeout = async (url, opts) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 14000);
      try { return await fetch(url, { ...opts, signal: ctrl.signal }); }
      finally { clearTimeout(t); }
    };

    const configuredOrModel = String(cfg?.modelsByProvider?.openrouter || (cfg?.provider === 'openrouter' ? cfg?.model : '') || '').trim();
    const orModels = [configuredOrModel, 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-4-31b-it:free'].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

    const requestBatch = async (batch) => {
      const userMsg = JSON.stringify(batch.map(({ key, tipo, tarefa, horario }) => ({ key, tipo, tarefa, horario })));
      let generated = null;
      if (!generated && groqKey.length > 10) {
        for (const gm of ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
          try {
            const r = await callWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
              body: JSON.stringify({ model: gm, temperature: 0.85, max_tokens: 2200, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userMsg }] })
            });
            if (r.ok) {
              const d = await r.json();
              generated = parseJson(d?.choices?.[0]?.message?.content);
              if (generated) break;
            }
          } catch (e) { }
        }
      }
      if (!generated && geminiKey.length > 10) {
        try {
          const r = await callWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: `${sysPrompt}\n\nItens:\n${userMsg}` }] }], generationConfig: { temperature: 0.85, maxOutputTokens: 2200, responseMimeType: 'application/json' } })
          });
          if (r.ok) {
            const d = await r.json();
            generated = parseJson((d?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n'));
          }
        } catch (e) { }
      }
      if (!generated && orKey.length > 10) {
        for (const om of orModels) {
          try {
            const r = await callWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}`, 'HTTP-Referer': location.origin || 'https://korhaven.app', 'X-Title': 'Korhaven Push' },
              body: JSON.stringify({ model: om, temperature: 0.85, max_tokens: 2200, messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userMsg }] })
            });
            if (r.ok) {
              const d = await r.json();
              generated = parseJson(d?.choices?.[0]?.message?.content);
              if (generated) break;
            }
          } catch (e) { }
        }
      }
      return generated;
    };

    const generatedItems = {};
    for (let i = 0; i < itemsPrompt.length; i += 4) {
      const batch = itemsPrompt.slice(i, i + 4);
      const res = await requestBatch(batch);
      if (res) Object.assign(generatedItems, res);
    }

    if (Object.keys(generatedItems).length > 0) {
      const cache = this._readAINotifCache();
      const now = Date.now();
      const todayIso = (typeof Utils !== 'undefined' && Utils.today) ? Utils.today() : new Date().toISOString().slice(0, 10);
      itemsPrompt.forEach(it => {
        const res = generatedItems[it.key];
        if (res && (res.title || (Array.isArray(res.variants) && res.variants.length))) {
          cache[it.key] = { ...res, label: it.label, date: todayIso, ts: now };
        }
      });
      this._writeAINotifCache(cache);
      console.log(`[PWA AI Notif] ${Object.keys(generatedItems).length} notificações criativas geradas por IA.`);
    }
  },

  _buildHabitNotificationVariants(h) {
    const rawName = String(h.name || 'seu hábito').trim();
    if (h.reminder && Array.isArray(h.reminder.customVariants) && h.reminder.customVariants.length >= 2) {
      return h.reminder.customVariants
        .filter(v => v && (v.title || v.body))
        .map(v => ({
          title: String(v.title || `🔥 ${rawName}`).slice(0, 70),
          body: String(v.body || `Bora executar ${rawName} agora!`).slice(0, 160)
        }));
    }
    const aiCached = this._getCachedAINotifCopy('habit', h.id, rawName);
    if (aiCached && Array.isArray(aiCached.variants) && aiCached.variants.length > 0) {
      return aiCached.variants
        .filter(v => v && (v.title || v.body))
        .map(v => ({
          title: String(v.title || rawName).slice(0, 70),
          body: String(v.body || rawName).slice(0, 160)
        }));
    }

    const low = rawName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (/(jiu|bjj|muay|boxe|karate|judo|taekwondo|mma|luta|tatame|kimono|grappling|wrestling)/.test(low)) {
      return [
        { title: `🥋 Hora do tatame!`, body: `Amarra a faixa, bota a armadura e vai amassar no treino. Oss! 🔥` },
        { title: `🥋 Tatame te esperando`, body: `Um rola bem feito hoje vale mais que mil desculpas amanhã 💪` },
        { title: `🔥 Energia máxima pro treino`, body: `Deixa a preguiça no vestiário e vai fazer tua parte no tatame!` },
        { title: `⚡ Já foi treinar?`, body: `Se já saiu do tatame, marca feito no app! Se ainda vai, avisa o Haven 👊` }
      ];
    }
    if (/(trein|academia|muscul|crossfit|funcional|corr|caminh|pedalar|bike|ciclism|natac|nadar|futebol|basquete|volei|esporte|exerc|flexao|abdom|cardio)/.test(low)) {
      return [
        { title: `🏋️ Hora de suar a camisa!`, body: `Corpo em movimento, mente blindada. O mais difícil é começar — vai! 🔥` },
        { title: `💪 Sem desculpa hoje`, body: `Disciplina é treinar mesmo sem vontade. Bora pra cima!` },
        { title: `🔥 Foco no shape e na energia`, body: `30 minutinhos de entrega mudam o resto do teu dia ⚡` },
        { title: `⚡ Já deu o gás hoje?`, body: `Terminou o treino? Marca o check! Precisa de mais tempo? Pede pro Haven 👊` }
      ];
    }
    if (/(agua|beber|hidrat)/.test(low)) {
      return [
        { title: `💧 Pausa de 10s pra água`, body: `Enche o copo agora — teu corpo e foco respondem na hora ⚡` },
        { title: `💧 Hora de hidratar`, body: `Bora matar esse copo d'água agora e seguir firme!` },
        { title: `💧 Combustível pro cérebro`, body: `Mente e corpo rendem muito mais com água em dia 💪` },
        { title: `💧 Já bebeu água?`, body: `Dá aquele gole agora e marca feito no app!` }
      ];
    }
    if (/(dente|escovar|fio dental|banho|skincare|lavar o rosto)/.test(low)) {
      return [
        { title: `🪥 Sorriso em dia!`, body: `Corre lá rapidinho — 2 minutinhos no espelho e você já fica leve ✨` },
        { title: `🪥 Não pula hoje`, body: `Cuidado pessoal em dia limpa a mente. Bora resolver isso agora!` },
        { title: `✨ Pausa rápida de cuidado`, body: `Faz isso rapidinho antes que o cansaço bata!` },
        { title: `⏰ Ainda dá tempo`, body: `Já resolveu? Marca feito no app ou pede pro Haven segurar um pouco!` }
      ];
    }
    if (/(remedio|magnesio|suplement|vitamina|creatina|omega|capsula|comprimido|whey|proteina|tomar)/.test(low)) {
      return [
        { title: `💊 Dose do dia`, body: `Pega um copo d'água e manda pra dentro agora — leva 10 segundos ⚡` },
        { title: `💊 Saúde em primeiro lugar`, body: `Consistência todo dia é o que traz resultado de verdade 💪` },
        { title: `💊 Já tomou hoje?`, body: `Tô te lembrando pra não quebrar tua sequência!` },
        { title: `⏰ Ainda pendente`, body: `Se já tomou, marca feito; se precisar de mais tempo, avisa o Haven!` }
      ];
    }
    if (/(ler|leitura|livro|estud|ingles|idioma|curso|aula|medit|oracao|rezar|biblia|devocional|programar|codigo)/.test(low)) {
      return [
        { title: `📚 Hora de evoluir`, body: `Desliga as distrações por uns minutinhos e mergulha no aprendizado 🧠` },
        { title: `🧠 Mente afiada`, body: `Um bloco focado todo dia constrói resultado gigante no fim do mês 🔥` },
        { title: `✨ Teu momento de foco`, body: `Separa esse tempinho tranquilo agora e garante mais um check!` },
        { title: `⏳ Lembrete ativo`, body: `Se estiver no meio de algo, pede pro Haven segurar alguns minutos!` }
      ];
    }
    if (/(trabalh|reuniao|call|cliente|venda|anuncio|campanha|oferta|criativo|projeto|entreg|email|relatorio|foco|deep work)/.test(low)) {
      return [
        { title: `🚀 Modo execução ativado`, body: `Fecha as abas extras e foca no que traz resultado agora ⚡` },
        { title: `💼 Olho na meta`, body: `Cada bloco bem executado te aproxima de onde você quer chegar 🔥` },
        { title: `🎯 Hora de produzir`, body: `Sem distrações por alguns minutos — bora matar essa entrega!` },
        { title: `⏰ Check de progresso`, body: `Já concluiu? Marca feito no app ou pede mais prazo pro Haven!` }
      ];
    }
    if (/(dormir|sono|deitar|acordar|despertar|alongar|alongamento)/.test(low)) {
      return [
        { title: `🌙 Hora de recarregar`, body: `Cuida da tua energia agora — amanhã teu corpo agradece ✨` },
        { title: `⚡ Energia em dia`, body: `Não empurra com a barriga — fecha teu ciclo de descanso hoje!` },
        { title: `🎯 Rotina no ritmo`, body: `Passando pra te ajudar a manter o compromisso com você mesmo!` },
        { title: `⏰ Ainda pendente`, body: `Já concluiu? Marca no app ou pede pro Haven segurar um pouco!` }
      ];
    }
    if (/(limpar|arrumar|organizar|louca|roupa|mercado|compra|lixo|quarto)/.test(low)) {
      return [
        { title: `🧹 Bora deixar em ordem`, body: `Ambiente organizado, mente tranquila. Resolve rapidinho agora! ⚡` },
        { title: `⚡ 5 minutos de ação`, body: `Tira isso da frente agora pra ficar livre o resto do dia!` },
        { title: `🔥 Sem acumular`, body: `Bora resolver logo e garantir esse check!` },
        { title: `⏰ Tá pendente`, body: `Já resolveu? Marca feito ou pede pro Haven adiar!` }
      ];
    }
    return [
      { title: `🔥 Hora combinada!`, body: `Chegou o momento — levanta e faz acontecer agora ⚡` },
      { title: `⚡ Atitude agora`, body: `Não deixa pra depois — 5 minutinhos de foco já resolvem!` },
      { title: `👊 Mantém a sequência`, body: `Faz tua parte agora e garante mais um dia na conta 🔥` },
      { title: `⏰ Ainda pendente`, body: `Já resolveu? Marca no app ou pede mais prazo pro Haven!` }
    ];
  },

  _formatHabitPushIdentity(h, rawTitle, rawBody) {
    const cleanName = String(h.name || 'Hábito').replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '').trim() || 'Hábito';
    const time = this._normalizeTime(h.reminder && h.reminder.time) || '';
    const code = h.code || String(h.id || '').slice(-4).toUpperCase();
    const prefix = time ? `${time} · ${cleanName}` : cleanName;
    const baseTitle = String(rawTitle || '').trim();
    const title = baseTitle.toLowerCase().includes(cleanName.toLowerCase())
      ? (time && !baseTitle.includes(time) ? `${time} · ${baseTitle}` : baseTitle)
      : `${prefix}`;
    const baseBody = String(rawBody || `Hora de concluir ${cleanName}.`).trim();
    return { title: title.slice(0, 80), body: baseBody.slice(0, 180) };
  },

  async dismissHabitNotifications(habit) {
    if (!habit || !('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || typeof reg.getNotifications !== 'function') return;
      const list = await reg.getNotifications();
      const idStr = String(habit.id || '');
      const codeStr = String(habit.code || '');
      list.forEach(n => {
        const tag = String(n.tag || '');
        const body = String(n.body || '');
        if ((idStr && tag.includes(idStr)) || (codeStr && (tag.includes(codeStr) || body.includes(`[${codeStr}]`)))) {
          try { n.close(); } catch (e) { }
        }
      });
    } catch (e) { }
  },

  _buildHabitNotification(h, slot = 0) {
    const variants = this._buildHabitNotificationVariants(h);
    const daySeed = Math.floor(Date.now() / 86400000);
    const picked = variants[(daySeed + slot) % variants.length];
    return this._formatHabitPushIdentity(h, picked.title, picked.body);
  },

  _buildNoteNotification(n) {
    const rem = n.reminder || {};
    const aiCached = this._getCachedAINotifCopy('note', n.id, n.title || n.notifyMessage);
    if (aiCached) {
      if (Array.isArray(aiCached.variants) && aiCached.variants.length > 0) {
        const pick = aiCached.variants[Math.floor(Math.random() * aiCached.variants.length)];
        if (pick && (pick.title || pick.body)) {
          return {
            title: String(pick.title || n.title || 'Haven').slice(0, 70),
            body: String(pick.body || n.notifyMessage || rem.message || n.title || '').slice(0, 160)
          };
        }
      }
      if (aiCached.title || aiCached.body) {
        return {
          title: String(aiCached.title || n.title || 'Haven').slice(0, 70),
          body: String(aiCached.body || n.notifyMessage || rem.message || n.title || '').slice(0, 160)
        };
      }
    }
    if (n.type === 'diaria') {
      if (n.importance === 'super') {
        return {
          title: `🚨 Prioridade máxima: ${n.title}!`,
          body: n.notifyMessage || rem.message || 'Não deixa passar! Esse item é super importante pra você hoje 🔥'
        };
      }
      if (n.importance === 'importante') {
        return {
          title: `⚠️ Atenção aqui: ${n.title}`,
          body: n.notifyMessage || rem.message || 'Esse item é importante no seu dia — bora resolver agora? 💪'
        };
      }
      return {
        title: `📝 Lembrete do dia: ${n.title}`,
        body: n.notifyMessage || rem.message || 'Passando pra te lembrar com carinho — dá tempo de resolver hoje! ✨'
      };
    }
    if (n.type === 'fixa') {
      return {
        title: `📌 Lembrete fixo: ${n.title}`,
        body: rem.message || 'Você deixou salvo pra não esquecer — dá uma olhadinha lá! 👀'
      };
    }
    return {
      title: `📈 Olha sua anotação: ${n.title}`,
      body: rem.message || 'Hora de conferir o que você programou por aqui! 🚀'
    };
  },

  checkReminders() {
    if (typeof Store === 'undefined') return;

    // Check & move expired daily notes automatically
    if (Store.notes && typeof Store.notes.checkExpirations === 'function') {
      const expiredChanged = Store.notes.checkExpirations();
      if (expiredChanged && typeof App !== 'undefined' && App.currentPage === 'notes') {
        App.renderCurrentPage();
      }
    }

    this._clearScheduledTimers();

    const now = new Date();
    const todayStr = this._getLocalTodayStr(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const dayOfWeek = now.getDay(); // 0-6
    const GRACE_MINUTES = 180; // Recuperar notificações perdidas em até 3h quando o app estava minimizado no celular

    // 1. Check Habits Reminders
    try {
      const habits = Store.habits ? Store.habits.getAll() : [];
      habits.forEach(h => {
        if (!h.reminder || !h.reminder.enabled) return;
        if (h.checks && h.checks[todayStr]) return; // Já concluído hoje
        if (h.reminder.dismissedDate === todayStr) return; // Dispensado/não feito hoje
        if (h.reminder.snoozeUntil && Date.now() < Number(h.reminder.snoozeUntil)) return; // Adiado pelo usuário

        const targetTime = this._normalizeTime(h.reminder.time);
        const targetMinutes = this._toMinutes(targetTime);
        const targetDays = Array.isArray(h.reminder.days) ? h.reminder.days : [0, 1, 2, 3, 4, 5, 6];
        if (!targetTime || targetMinutes < 0 || !targetDays.includes(dayOfWeek)) return;

        const diff = nowMinutes - targetMinutes;
        if (diff >= 0 && diff <= 120) {
          const slot = Math.floor(diff / 10); // Repete a cada 10 minutos (0, 10, 20, 30...)
          const habitKey = h.code || h.id;
          const triggerKey = `habit_${habitKey}_${todayStr}_${targetTime}_s${slot}`;
          if (!this._triggeredReminders[triggerKey]) {
            this._markTriggered(triggerKey);
            const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            const fallbackMsg = this._buildHabitNotification(h, slot);
            if (typeof HavenAI !== 'undefined' && HavenAI.isReady() && typeof HavenAI.composeLiveNotification === 'function') {
              HavenAI.composeLiveNotification(h, nowTimeStr, diff).then((aiMsg) => {
                // Revalida se o usuário já concluiu enquanto a IA respondia
                const latest = Store.habits ? Store.habits.getAll().find(x => x.id === h.id) : null;
                if (!latest || (latest.checks && latest.checks[todayStr])) return;
                const msg = aiMsg ? this._formatHabitPushIdentity(latest, aiMsg.title, aiMsg.body) : fallbackMsg;
                this.sendNotification(msg.title, msg.body, '#habits', null, triggerKey);
              }).catch(() => {
                this.sendNotification(fallbackMsg.title, fallbackMsg.body, '#habits', null, triggerKey);
              });
            } else {
              this.sendNotification(fallbackMsg.title, fallbackMsg.body, '#habits', null, triggerKey);
            }
          }
          // Agenda próxima verificação para o próximo bloco de 10 minutos
          const nextMin = targetMinutes + (slot + 1) * 10;
          if (nextMin < 24 * 60) {
            const nh = String(Math.floor(nextMin / 60)).padStart(2, '0');
            const nm = String(nextMin % 60).padStart(2, '0');
            this._scheduleAtMinute(`${nh}:${nm}`);
          }
        } else if (diff < 0) {
          this._scheduleAtMinute(targetTime);
        }
      });
    } catch (err) {
      console.warn('[PWA] Erro ao verificar lembretes de hábitos:', err);
    }

    // 2. Check Notes Reminders (Fixa, Diária, Prolongada)
    try {
      const notes = Store.notes ? Store.notes.getAll() : [];
      notes.forEach(n => {
        if (n.expired || n.category === 'Expiradas') return;
        const reminder = n.reminder || {};
        if (!reminder.enabled) return;
        const targetDate = reminder.date || n.date || todayStr;
        const targetTime = this._normalizeTime(reminder.time);
        const targetMinutes = this._toMinutes(targetTime);
        if (targetDate !== todayStr || !targetTime || targetMinutes < 0) return;

        const diff = nowMinutes - targetMinutes;
        if (diff >= 0 && diff <= GRACE_MINUTES) {
          const triggerKey = `note_${n.id}_${todayStr}_${targetTime}`;
          if (!this._triggeredReminders[triggerKey]) {
            this._markTriggered(triggerKey);
            const msg = this._buildNoteNotification(n);
            this.sendNotification(
              msg.title,
              msg.body,
              `./#notes?noteId=${encodeURIComponent(n.id)}`,
              n.id,
              triggerKey
            );
          }
        } else if (diff < 0) {
          this._scheduleAtMinute(targetTime);
        }
      });
    } catch (err) {
      console.warn('[PWA] Erro ao verificar lembretes de anotações:', err);
    }
  },

  // ============================================
  // WEB PUSH EM 2º PLANO (CLOUDFLARE WORKER)
  // ============================================
  DEFAULT_WORKER_URL: 'https://korhaven-pus.tutuwr8.workers.dev',

  getPushConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem('korhaven_push_config') || '{}');
      if (!saved.deviceId) {
        saved.deviceId = 'dev_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        localStorage.setItem('korhaven_push_config', JSON.stringify(saved));
      }
      return {
        workerUrl: (saved.workerUrl || '').trim() || this.DEFAULT_WORKER_URL,
        deviceId: saved.deviceId,
        lastSync: saved.lastSync || 0
      };
    } catch (e) {
      return { workerUrl: this.DEFAULT_WORKER_URL, deviceId: 'dev_default', lastSync: 0 };
    }
  },

  savePushConfig(patch) {
    const cur = this.getPushConfig();
    const next = { ...cur, ...patch };
    try {
      localStorage.setItem('korhaven_push_config', JSON.stringify(next));
    } catch (e) { }
    return next;
  },

  _urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  },

  _collectRemindersPayload() {
    const reminders = [];
    if (typeof Store === 'undefined') return reminders;

    const habits = Store.habits ? Store.habits.getAll() : [];
    const now = new Date();
    const todayStr = this._getLocalTodayStr(now);
    const todayDow = now.getDay();
    habits.forEach(h => {
      if (!h.reminder || !h.reminder.enabled) return;
      const time = this._normalizeTime(h.reminder.time);
      if (!time) return;
      const rawVariants = this._buildHabitNotificationVariants(h);
      const variants = rawVariants.map(v => this._formatHabitPushIdentity(h, v.title, v.body));
      const msg = variants[0];
      const cleanName = String(h.name || 'Hábito').replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '').trim() || 'Hábito';
      const isDoneToday = !!(h.checks && h.checks[todayStr]);
      const isDismissedToday = h.reminder.dismissedDate === todayStr;
      const rawDays = (Array.isArray(h.reminder.days) ? h.reminder.days : [0, 1, 2, 3, 4, 5, 6]).map(Number);
      // Dupla trava anti-lembrete repetido: além de doneToday/dismissedToday, remove o dia da semana de hoje
      // da lista `days` quando já concluído/dispensado — garante que NENHUMA versão do Worker dispare hoje,
      // mantendo os demais dias (amanhã em diante) intactos mesmo com o app fechado.
      const effectiveDays = (isDoneToday || isDismissedToday)
        ? rawDays.filter(d => d !== todayDow)
        : rawDays;
      reminders.push({
        kind: 'habit',
        id: h.id,
        code: h.code || '',
        habitName: cleanName,
        title: msg.title,
        body: msg.body,
        variants,
        time,
        days: effectiveDays,
        doneToday: isDoneToday ? todayStr : '',
        dismissedToday: isDismissedToday ? todayStr : '',
        snoozeUntil: h.reminder.snoozeUntil ? Number(h.reminder.snoozeUntil) : 0
      });
    });

    const notes = Store.notes ? Store.notes.getAll() : [];
    notes.forEach(n => {
      if (n.expired || n.category === 'Expiradas') return;
      const rem = n.reminder || {};
      if (!rem.enabled) return;
      const date = rem.date || n.date || todayStr;
      const time = this._normalizeTime(rem.time);
      if (!date || !time) return;

      const msg = this._buildNoteNotification(n);
      reminders.push({
        kind: 'note',
        id: n.id,
        title: msg.title,
        body: msg.body,
        date,
        time
      });
    });

    // Lembrete de cronômetro ativo a cada 2 horas (para incentivar e evitar esquecer ligado)
    try {
      const timerState = Store._get ? Store._get('timer_active_state') : null;
      if (timerState && timerState.state === 'running' && Number(timerState.startTime || 0) > 0) {
        reminders.push({
          kind: 'timer_milestone',
          state: 'running',
          startTime: Number(timerState.startTime),
          totalPaused: Number(timerState.totalPaused || 0),
          sessionName: String(timerState.sessionName || ''),
          category: String(timerState.sessionCategory || '')
        });
      }
    } catch (e) { }

    return reminders;
  },

  async _ensurePushSubscription(reg, baseUrl) {
    if (!reg || !reg.pushManager || !('Notification' in window) || Notification.permission !== 'granted') {
      return null;
    }
    let sub = await reg.pushManager.getSubscription();
    try {
      const keyRes = await fetch(`${baseUrl}/vapid-public-key`);
      if (!keyRes.ok) return sub || null;
      const { publicKey } = await keyRes.json();
      if (!publicKey) return sub || null;
      const expectedKey = this._urlBase64ToUint8Array(publicKey);

      if (sub) {
        const currentRaw = sub.options && sub.options.applicationServerKey
          ? new Uint8Array(sub.options.applicationServerKey)
          : null;
        const sameKey = currentRaw &&
          currentRaw.length === expectedKey.length &&
          currentRaw.every((b, i) => b === expectedKey[i]);
        if (sameKey) return sub;
        // Chave VAPID mudou no servidor: renova a inscrição automaticamente
        await sub.unsubscribe().catch(() => { });
        sub = null;
      }

      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKey
      });
      return sub;
    } catch (e) {
      if (typeof KorhavenLogs !== 'undefined') {
        KorhavenLogs.error('push', `Falha ao criar inscrição Push: ${e.message || e}`);
      }
      return sub || null;
    }
  },

  _syncInFlight: false,
  _syncQueued: false,
  _pendingPushSync: false,
  _syncRetryTimer: null,

  async syncRemindersToWorker(subscriptionOverride = null, showToast = false) {
    if (typeof Cloud === 'undefined' || !Cloud.hasSession()) {
      return { synced: false, reason: 'no_auth_session' };
    }

    // Coalesce chamadas concorrentes (evita corrida entre Store + UI e garante sempre o estado mais recente)
    if (this._syncInFlight && !subscriptionOverride) {
      this._syncQueued = true;
      return { synced: false, reason: 'queued' };
    }

    this._syncInFlight = true;
    this._syncQueued = false;
    clearTimeout(this._syncRetryTimer);

    try {
      const cfg = this.getPushConfig();
      const baseUrl = (cfg.workerUrl || '').trim().replace(/\/+$/, '');
      await this._ensureAINotificationCopies().catch(() => { });
      const reminders = this._collectRemindersPayload();
      const tz = -new Date().getTimezoneOffset();
      const nowIso = new Date().toISOString();

      const token = Cloud.ensureValidToken ? await Cloud.ensureValidToken() : null;
      const session = Cloud.getSession ? Cloud.getSession() : null;
      const userId = session && session.user && session.user.id ? session.user.id : null;
      if (!token || !userId) {
        this._pendingPushSync = true;
        return { synced: false, reason: 'no_valid_token' };
      }

      // Tenta obter inscrição Push deste aparelho (se suportado e permitido)
      let sub = subscriptionOverride || null;
      if (!sub && ('serviceWorker' in navigator) && ('PushManager' in window)) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && reg.pushManager) {
            sub = await this._ensurePushSubscription(reg, baseUrl);
          }
        } catch (e) { }
      }

      let syncedOk = false;

      // 1) Se este aparelho tem inscrição Push, faz UPSERT da própria linha direto no Supabase (RLS)
      if (sub && sub.endpoint) {
        const subJson = sub.toJSON ? sub.toJSON() : sub;
        try {
          const upsertRes = await fetch(`${Cloud.URL}/rest/v1/korhaven_push_devices`, {
            method: 'POST',
            keepalive: true,
            headers: {
              'apikey': Cloud.KEY,
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({
              device_id: cfg.deviceId,
              user_id: userId,
              subscription: subJson,
              timezone_offset: tz,
              reminders,
              updated_at: nowIso
            })
          });
          if (upsertRes.ok) syncedOk = true;
        } catch (e) { }

        // Fallback pelo Worker caso o upsert direto falhe
        if (!syncedOk && baseUrl) {
          const res = await fetch(`${baseUrl}/sync`, {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: JSON.stringify({
              _token: token,
              deviceId: cfg.deviceId,
              subscription: subJson,
              timezoneOffset: tz,
              reminders
            })
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `SYNC_HTTP_${res.status}`);
          }
          syncedOk = true;
        }
      }

      // 2) SEMPRE atualiza reminders em TODOS os aparelhos registrados desta conta no Supabase!
      // Assim, marcar um hábito como concluído no PC, Safari ou outro aparelho cancela imediatamente
      // os lembretes no celular (iPhone/Android) mesmo sem Push ativo no aparelho atual.
      try {
        const patchRes = await fetch(
          `${Cloud.URL}/rest/v1/korhaven_push_devices?user_id=eq.${encodeURIComponent(userId)}`,
          {
            method: 'PATCH',
            keepalive: true,
            headers: {
              'apikey': Cloud.KEY,
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
              'Prefer': 'return=minimal'
            },
            body: JSON.stringify({
              reminders,
              timezone_offset: tz,
              updated_at: nowIso
            })
          }
        );
        if (patchRes.ok) syncedOk = true;
      } catch (e) { }

      if (!syncedOk) {
        this._pendingPushSync = true;
        this._syncRetryTimer = setTimeout(() => {
          this.syncRemindersToWorker().catch(() => { });
        }, 3000);
        return { synced: false, reason: 'network_retry_scheduled' };
      }

      this._pendingPushSync = false;
      this.savePushConfig({ lastSync: Date.now() });
      if (typeof KorhavenLogs !== 'undefined') {
        KorhavenLogs.success('push', `Sync Push OK (${reminders.length} lembretes)`, { deviceId: cfg.deviceId });
      }
      if (showToast && typeof Utils !== 'undefined') {
        Utils.toast(`☁️ Push em 2º plano sincronizado (${reminders.length})`, 'info');
      }
      return { synced: true, count: reminders.length };
    } catch (err) {
      this._pendingPushSync = true;
      this._syncRetryTimer = setTimeout(() => {
        this.syncRemindersToWorker().catch(() => { });
      }, 3000);
      throw err;
    } finally {
      this._syncInFlight = false;
      if (this._syncQueued) {
        this._syncQueued = false;
        setTimeout(() => this.syncRemindersToWorker().catch(() => { }), 120);
      }
    }
  },

  async connectWebPush(workerUrl) {
    const baseUrl = (workerUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) throw new Error('Informe a URL do seu Cloudflare Worker.');
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Este navegador não suporta Web Push em segundo plano.');
    }

    const perm = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
    this.updateNotificationUI();
    if (perm !== 'granted') {
      throw new Error('Permissão de notificação negada.');
    }

    let keyRes;
    try {
      keyRes = await fetch(`${baseUrl}/vapid-public-key`);
    } catch (e) {
      throw new Error(`[1/4 Chave] ${e.message || 'Falha de rede'}`);
    }
    if (!keyRes.ok) throw new Error('Não foi possível obter a chave pública do Worker.');
    const { publicKey } = await keyRes.json();
    if (!publicKey) throw new Error('VAPID_PUBLIC_KEY não configurada no Worker.');

    const reg = (await navigator.serviceWorker.getRegistration()) || await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      try {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this._urlBase64ToUint8Array(publicKey)
        });
      } catch (subErr) {
        const msg = String(subErr && subErr.message || subErr || '');
        if (/push service error/i.test(msg)) {
          throw new Error(
            'O navegador bloqueou o registro de Push (push service error). Verifique: 1) Não estar em Aba Anônima; 2) Se usar Brave, ative "Usar serviços do Google para mensagens push" nas configurações; 3) Desative VPN/AdGuard que bloqueie fcm.googleapis.com e teste no Chrome/Edge normal.'
          );
        }
        throw new Error(`[2/4 Assinatura] ${msg}`);
      }
    }

    this.savePushConfig({ workerUrl: baseUrl });
    let syncInfo;
    try {
      syncInfo = await this.syncRemindersToWorker(sub);
    } catch (e) {
      if (typeof KorhavenLogs !== 'undefined') KorhavenLogs.error('push', `[3/4 Sync] ${e.message}`);
      throw new Error(`[3/4 Sync] ${e.message || 'Falha de rede'}`);
    }

    // Enviar push de teste real e verificar status do serviço FCM/APNs
    let testRes;
    try {
      const token = (typeof Cloud !== 'undefined' && Cloud.ensureValidToken)
        ? await Cloud.ensureValidToken()
        : null;
      testRes = await fetch(`${baseUrl}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          _token: token || undefined,
          subscription: sub.toJSON ? sub.toJSON() : sub
        })
      });
    } catch (e) {
      if (typeof KorhavenLogs !== 'undefined') KorhavenLogs.error('push', `[4/4 Teste] ${e.message}`);
      throw new Error(`[4/4 Teste] ${e.message || 'Falha de rede'}`);
    }
    const testData = await testRes.json().catch(() => ({}));
    if (!testRes.ok || testData.ok === false) {
      throw new Error(`Push rejeitado pelo servidor de destino (HTTP ${testData.status || testRes.status}).`);
    }

    return syncInfo;
  },

  openPushSettings() {
    const existing = document.getElementById('pwa-push-modal');
    if (existing) existing.remove();

    const cfg = this.getPushConfig();
    const modal = document.createElement('div');
    modal.id = 'pwa-push-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal" style="max-width: 500px;">
        <div class="modal-header">
          <h3 class="modal-title" style="display: flex; align-items: center; gap: 8px;">
            <span>⚡</span> Push em 2º Plano (App Fechado)
          </h3>
          <button class="modal-close" onclick="PWA.closePushSettings()">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="modal-body">
          <p style="font-size: 0.86rem; color: var(--text-secondary); margin-bottom: 12px;">
            Ative para receber seus lembretes de hábitos e anotações no celular na hora certa — mesmo com o Korhaven fechado.
          </p>
          <details style="margin-bottom: 10px;">
            <summary style="font-size: 0.76rem; color: var(--text-muted); cursor: pointer; user-select: none;">Configuração avançada do servidor (já preenchida)</summary>
            <div class="form-group" style="margin-top: 8px;">
              <label class="form-label">URL do Cloudflare Worker</label>
              <input type="url" class="form-input" id="pwa-worker-url" value="${cfg.workerUrl || this.DEFAULT_WORKER_URL}" placeholder="${this.DEFAULT_WORKER_URL}">
            </div>
          </details>
          <div id="pwa-push-feedback" style="font-size: 0.8rem; color: var(--text-muted); margin-top: 6px;">
            ${cfg.lastSync ? `Última sincronização: ${new Date(cfg.lastSync).toLocaleTimeString('pt-BR')}` : 'Pronto para ativar com 1 toque.'}
          </div>
        </div>
        <div class="modal-footer" style="justify-content: flex-end; gap: 8px;">
          <button type="button" class="btn btn-secondary sm" onclick="PWA.closePushSettings()">Fechar</button>
          <button type="button" class="btn btn-primary sm" id="pwa-push-connect-btn" onclick="PWA.saveAndConnectPush()">
            🔔 Ativar & Testar Push
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 30);

    if (cfg.workerUrl) {
      const fb = document.getElementById('pwa-push-feedback');
      const base = cfg.workerUrl.trim().replace(/\/+$/, '');
      Promise.resolve((typeof Cloud !== 'undefined' && Cloud.authHeaders) ? Cloud.authHeaders() : {})
        .then(async (statusHeaders) => {
          const [stRes, dbgRes] = await Promise.all([
            fetch(`${base}/status?deviceId=${encodeURIComponent(cfg.deviceId)}`, { headers: statusHeaders }),
            fetch(`${base}/cron-debug`, { headers: statusHeaders }).catch(() => null)
          ]);
          const st = await stRes.json().catch(() => ({}));
          const dbg = dbgRes ? await dbgRes.json().catch(() => null) : null;
          if (!fb || !st.ok) return;
          const cronTxt = st.lastCron?.at ? new Date(st.lastCron.at).toLocaleTimeString('pt-BR') : 'aguardando';
          const rems = st.device?.reminders || [];
          const listTxt = rems.map(r => `${r.time} (${r.kind === 'habit' ? 'Hábito' : r.date})`).join(', ');
          let dbgHtml = '';
          if (dbg) {
            if (!dbg.hasServiceKey) dbgHtml = `<br><span style="color:#f87171;">⚠️ Falta SUPABASE_SERVICE_ROLE_KEY no Worker</span>`;
            else if (dbg.sbStatus !== 200) dbgHtml = `<br><span style="color:#f87171;">⚠️ Cron Supabase HTTP ${dbg.sbStatus}: ${dbg.sbErr || 'erro'}</span>`;
            else dbgHtml = `<br><span style="color:#34d399;">✅ Cron Supabase OK (${dbg.rowCount} dispositivo(s))</span>`;
          }
          fb.innerHTML = `Worker ativo · Último Cron: <strong>${cronTxt}</strong><br>No servidor: <strong>${rems.length}</strong> lembrete(s)${listTxt ? ` — ${listTxt}` : ''}${dbgHtml}`;
        })
        .catch(() => { });
    }
  },

  closePushSettings() {
    const modal = document.getElementById('pwa-push-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },

  async saveAndConnectPush() {
    const urlInput = document.getElementById('pwa-worker-url');
    const fb = document.getElementById('pwa-push-feedback');
    const btn = document.getElementById('pwa-push-connect-btn');
    if (!urlInput) return;

    if (btn) btn.disabled = true;
    if (fb) fb.textContent = 'Conectando ao Worker e registrando Push...';

    try {
      const info = await this.connectWebPush(urlInput.value);
      if (fb) {
        fb.style.color = 'var(--success)';
        fb.textContent = `✅ Conectado! ${info.count || 0} lembrete(s) sincronizado(s).`;
      }
      if (typeof Utils !== 'undefined') {
        Utils.toast('Push em 2º plano conectado com sucesso! 🔔', 'success');
      }
    } catch (err) {
      if (fb) {
        fb.style.color = 'var(--danger)';
        fb.textContent = `❌ ${err.message}`;
      }
      if (typeof Utils !== 'undefined') {
        Utils.toast(err.message, 'error');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }
};

// Expor explicitamente em window.PWA (const de topo não cria propriedade em window!)
window.PWA = PWA;

// Auto-initialize PWA
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    PWA.init();
    PWA.startReminderEngine();
  });
} else {
  PWA.init();
  PWA.startReminderEngine();
}
