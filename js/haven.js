/* ============================================
   KORHAVEN — HAVEN: Assistente Inteligente Pessoal
   Reconhecimento de Voz · Memória Persistente
   Resumos Diários · Resolução de Problemas
   ============================================ */

const Haven = {
  // Estado do Assistente
  _isListening: false,
  _recognition: null,
  _currentTranscript: '',
  _chatHistory: [],
  _isProcessing: false,

  // ============================================
  // RENDER PRINCIPAL
  // ============================================
  render() {
    const memories = Store.haven.getMemories();
    const chats = Store.haven.getChats ? Store.haven.getChats() : [];
    const activeChat = Store.haven.getActiveChat ? Store.haven.getActiveChat() : null;
    const chatHidden = localStorage.getItem('haven_chat_hidden') === '1';

    return `
      <div class="haven-shell ${chatHidden ? 'haven-chat-hidden' : ''}" id="haven-shell">
        <!-- Barra Superior Minimalista (Operate mode: ícones SVG, sem emojis) -->
        <div class="haven-topbar">
          <div class="haven-topbar-brand">
            <span class="haven-logo-pulse" style="width: 8px; height: 8px;"></span>
            <span class="haven-topbar-title">Haven</span>
          </div>
          <div class="haven-topbar-actions" style="position: relative;">
            <span class="haven-ai-status ${HavenAI.isReady() ? 'on' : 'off'}" id="haven-ai-status" onclick="Haven.openAISettings()" title="Status da IA">
              ${HavenAI.isReady() ? HavenAI.getProviderMeta(Store.haven.getAIConfig().provider).label.split(' ')[0] : 'Local'}
            </span>
            <button type="button" class="haven-top-btn" id="haven-fullscreen-btn" onclick="Haven.toggleFullscreen()" title="Abrir Haven em Tela Cheia (sem barra lateral)" aria-label="Tela Cheia">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
            </button>
            <button type="button" class="haven-top-btn haven-menu-btn" id="haven-menu-btn" onclick="event.stopPropagation(); Haven.toggleHavenMenu();" title="Menu e Configurações do Haven" aria-label="Menu do Haven" aria-expanded="false">
              <svg class="haven-menu-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line class="hm-line hm-top" x1="4" y1="6.5" x2="20" y2="6.5"/>
                <line class="hm-line hm-mid" x1="4" y1="12" x2="20" y2="12"/>
                <line class="hm-line hm-bot" x1="4" y1="17.5" x2="20" y2="17.5"/>
              </svg>
            </button>
            <div class="haven-menu-dropdown" id="haven-menu-dropdown" role="menu">
              <div class="haven-menu-head">
                <span>HAVEN · CONTROLES</span>
              </div>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.openAISettings()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Configurar IA</strong>
                  <small>${HavenAI.isReady() ? HavenAI.getProviderMeta(Store.haven.getAIConfig().provider).label : 'Modo local'}</small>
                </span>
                <span class="haven-menu-pill ${HavenAI.isReady() ? 'on' : ''}">${HavenAI.isReady() ? HavenAI.getProviderMeta(Store.haven.getAIConfig().provider).label.split(' ')[0] : 'Local'}</span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.openVoiceSettings()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Configurar Voz</strong>
                  <small>Idioma, microfone e timbre</small>
                </span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.toggleWakeWord()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M5 3L3 5"/><path d="M19 3l2 2"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Microfone Nativo Contínuo</strong>
                  <small>Escuta sempre e responde ao chamar "Haven"</small>
                </span>
                <span class="haven-menu-pill ${(this.isWakeWordEnabled() && !this._wakeNetworkBlocked && !this._wakeNeedsGesture) ? 'on' : ''}" id="haven-menu-wake-pill">${this.getWakeStatusLabel()}</span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); if (typeof SpotifyBridge !== 'undefined') SpotifyBridge.openModal();">
                <span class="haven-menu-ico" style="color:#1DB954;">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 9.5c3.5-1 7.5-.7 11 .8"/><path d="M7.5 13c2.8-.8 6-.5 8.8.7"/><path d="M8.5 16.5c2.2-.5 4.7-.3 6.8.6"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Spotify</strong>
                  <small>Tocar músicas e playlists por voz</small>
                </span>
                <span class="haven-menu-pill ${(typeof SpotifyBridge !== 'undefined' && SpotifyBridge.isConnected()) ? 'on' : ''}">${(typeof SpotifyBridge !== 'undefined' && SpotifyBridge.isConnected()) ? 'Ativo' : 'Rápido'}</span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.openPermissionsSettings()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Permissões das Tarefas</strong>
                  <small>Automático, Sentinel ou bloqueio</small>
                </span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.openMemories()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Cérebro & Memórias</strong>
                  <small>Base neural pessoal</small>
                </span>
                <span class="haven-menu-pill">${memories.length}</span>
              </button>
              <div class="haven-menu-sep"></div>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.openChatsDrawer()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Chats</strong>
                  <small>${activeChat && activeChat.title ? this._escapeHtml(activeChat.title) : 'Recentes e nova conversa'}</small>
                </span>
                <span class="haven-menu-pill on" id="haven-chats-count-pill">${chats.length}</span>
              </button>
              <button type="button" class="haven-menu-item" onclick="Haven.toggleHavenMenu(true); Haven.startNewChat()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Novo Chat</strong>
                  <small>Iniciar conversa limpa</small>
                </span>
              </button>
              <button type="button" class="haven-menu-item" id="haven-chat-toggle-btn" onclick="Haven.toggleHavenMenu(true); Haven.toggleChatVisibility()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="15" y1="4" x2="15" y2="20"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>${chatHidden ? 'Mostrar Painel do Chat' : 'Ocultar Painel do Chat'}</strong>
                  <small>Alternar painel lateral</small>
                </span>
              </button>
              <button type="button" class="haven-menu-item danger" onclick="Haven.toggleHavenMenu(true); Haven.clearChat()">
                <span class="haven-menu-ico">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                </span>
                <span class="haven-menu-text">
                  <strong>Limpar Conversa</strong>
                  <small>Começar chat do zero</small>
                </span>
              </button>
            </div>
          </div>
        </div>

        <!-- Área Principal: Haven Centralizado + Chat à Direita (Desktop) -->
        <div class="haven-workspace">
          <!-- Palco Central do Agente (Orbe Celestial em SVG/CSS GPU — zero sombras, zero bordas, 0% CPU JS) -->
          <div class="haven-voice-stage" id="haven-voice-stage" data-state="idle">
            <div class="haven-agent-visual">
              <div class="haven-orb-stage-wrap">
                <div class="haven-orb-shell" id="haven-orb-shell" onclick="Haven.toggleVoice()" title="Toque na esfera para falar" role="button" tabindex="0" aria-label="Falar com o Haven">
                  ${HavenOrb.renderMarkup('haven-main', 'hero')}
                </div>
              </div>
            </div>

            <div class="haven-orb-state" id="haven-orb-state">
              <span class="haven-orb-dot"></span>
              <span id="haven-orb-state-text"></span>
            </div>

            <!-- Palco Holográfico J.A.R.V.I.S. (projeção dinâmica de imagens, clima, notícias e dados) -->
            <div class="haven-live-canvas" id="haven-live-canvas" aria-live="polite"></div>
          </div>

          <!-- Painel de Chat -->
          <aside class="haven-chat-panel">
            <div class="haven-chat-stream" id="haven-chat-messages">${this._renderChatMessages()}</div>

            <!-- Barra de Comando Única (estilo Spotlight / ChatGPT) -->
            <div class="haven-bottom-dock">
              <div class="haven-quick-actions">
                <button class="haven-quick-chip" onclick="Haven.quickAction('briefing')">Briefing</button>
                <button class="haven-quick-chip" onclick="Haven.quickAction('resumo')">Resumo</button>
                <button class="haven-quick-chip" onclick="Haven.quickAction('planejar')">Planejar dia</button>
                <button class="haven-quick-chip" onclick="Haven.quickAction('financas')">Finanças</button>
                <button class="haven-quick-chip" onclick="Haven.quickAction('habitos')">Hábitos</button>
                <button class="haven-quick-chip" onclick="Haven.quickAction('metas')">Metas</button>
              </div>
              <div class="haven-simple-input-bar">
                <textarea class="haven-text-input" 
                          id="haven-text-input" 
                          placeholder="Pergunte algo ao Haven..."
                          rows="1"
                          onkeydown="Haven.handleInputKeydown(event)"
                          oninput="Haven.autoResizeInput()"></textarea>
                <button class="haven-send-btn" onclick="Haven.sendMessage()" id="haven-send-btn" title="Enviar" aria-label="Enviar mensagem">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="19" x2="12" y2="5"/>
                    <polyline points="5 12 12 5 19 12"/>
                  </svg>
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;
  },

  afterRender() {
    HavenOrb.init('haven-orb-canvas', 'haven-wave-canvas');
    if ('speechSynthesis' in window) {
      speechSynthesis.getVoices();
      speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
    }

    // Carregar histórico do chat (removendo antigo tutorial de boas-vindas, se salvo)
    const rawHistory = Store.haven.getChatHistory();
    const cleanedHistory = rawHistory.filter((m) => !this._isTutorialMessage(m));
    if (cleanedHistory.length !== rawHistory.length) {
      Store.haven.saveChatHistory(cleanedHistory);
    }
    this._chatHistory = cleanedHistory;
    this._renderChatArea();
    this._scrollChatToBottom();
    if (this.isWakeWordEnabled()) {
      setTimeout(() => this._startWakeWordLoop(), 300);
    }
  },

  // ============================================
  // CHAT INTELIGENTE
  // ============================================
  _isTutorialMessage(msg) {
    if (!msg || msg.role === 'user' || typeof msg.content !== 'string') return false;
    const text = msg.content.toLowerCase();
    return (
      text.includes('eu sou o haven, seu assistente inteligente') ||
      text.includes('atalhos rápidos abaixo') ||
      text.includes('resumos diários') ||
      (text.includes('reconhecimento de voz') && text.includes('salvar informa'))
    );
  },

  _sanitizeLegacyNewsHtml(html) {
    if (typeof html !== 'string' || !html.includes('haven-lc-news-thumb') || !/wikimedia\.org|wikipedia\.org/i.test(html)) {
      return html;
    }
    return html
      .replace(/<img[^>]*class="haven-lc-news-thumb"[^>]*(?:wikimedia\.org|wikipedia\.org)[^>]*>/gi, '')
      .replace(/data-thumb="https?:\/\/[^"]*(?:wikimedia\.org|wikipedia\.org)[^"]*"/gi, 'data-thumb=""')
      .replace(/>Imagens\s*↗</g, '>Detalhes<');
  },

  _renderChatMessages() {
    const history = Store.haven.getChatHistory().filter((m) => !this._isTutorialMessage(m));
    if (history.length === 0) {
      return '';
    }

    return history.map((msg, idx) => {
      if (msg.role === 'user') {
        return `
          <div class="haven-chat-row haven-row-user">
            <div class="haven-chat-bubble haven-bubble-user">
              ${this._escapeHtml(msg.content)}
            </div>
          </div>
        `;
      } else {
        const isAI = msg.source === 'ai';
        const srcLabel = msg.aiLabel
          ? this._escapeHtml(msg.aiLabel)
          : (isAI ? 'IA' : 'Local');
        return `
          <div class="haven-chat-row haven-row-bot">
            <div class="haven-bot-avatar">
              <span class="haven-logo-pulse" style="width: 16px; height: 16px;"></span>
            </div>
            <div class="haven-chat-bubble haven-bubble-bot">
              ${this._sanitizeLegacyNewsHtml(msg.content)}
              <div class="haven-msg-meta">
                <span class="haven-src-badge ${isAI ? 'ai' : 'local'}">${srcLabel}</span>
                <button class="haven-speak-btn" onclick="Haven.speak(${idx})" title="Ouvir resposta" aria-label="Ouvir resposta">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
                </button>
              </div>
            </div>
          </div>
        `;
      }
    }).join('');
  },

  _renderChatArea() {
    const chatEl = document.getElementById('haven-chat-messages');
    if (chatEl) {
      chatEl.innerHTML = this._renderChatMessages();
    }
  },

  _scrollChatToBottom() {
    const chatEl = document.getElementById('haven-chat-messages');
    if (chatEl) {
      setTimeout(() => {
        chatEl.scrollTop = chatEl.scrollHeight;
      }, 100);
    }
  },

  _addUserMessage(text) {
    const msg = { role: 'user', content: text, timestamp: new Date().toISOString() };
    this._chatHistory.push(msg);
    Store.haven.saveChatHistory(this._chatHistory);
    this._renderChatArea();
    this._scrollChatToBottom();
    if (this.isWakeWordEnabled()) {
      setTimeout(() => this._startWakeWordLoop(), 300);
    }
  },

  _addBotMessage(html, source = 'local', aiLabel = '') {
    const msg = { role: 'bot', content: html, source, aiLabel: aiLabel || '', timestamp: new Date().toISOString() };
    this._chatHistory.push(msg);
    Store.haven.saveChatHistory(this._chatHistory);
    this._renderChatArea();
    this._scrollChatToBottom();
    if (this.isWakeWordEnabled()) {
      setTimeout(() => this._startWakeWordLoop(), 300);
    }
  },

  _showTypingIndicator() {
    const chatEl = document.getElementById('haven-chat-messages');
    if (!chatEl) return;
    const typingHtml = `
      <div class="haven-chat-row haven-row-bot" id="haven-typing-indicator">
        <div class="haven-bot-avatar">
          <span class="haven-logo-pulse" style="width: 16px; height: 16px;"></span>
        </div>
        <div class="haven-chat-bubble haven-bubble-bot haven-typing">
          <span class="haven-typing-dot"></span>
          <span class="haven-typing-dot"></span>
          <span class="haven-typing-dot"></span>
        </div>
      </div>
    `;
    chatEl.insertAdjacentHTML('beforeend', typingHtml);
    this._scrollChatToBottom();
  },

  _removeTypingIndicator() {
    const el = document.getElementById('haven-typing-indicator');
    if (el) el.remove();
  },

  // ============================================
  // ENVIO DE MENSAGEM
  // ============================================
  sendMessage(fromVoice = false) {
    this._unlockAudio();
    const input = document.getElementById('haven-text-input');
    if (!input) return;

    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    this.autoResizeInput();

    this._addUserMessage(text);
    this._processMessage(text, fromVoice);
  },

  _normalizeVoiceTranscript(text) {
    let txt = String(text || '').trim();
    if (!txt) return '';
    const aliasRe = '(?:howie|heaven|rave|reven|havin|aven|raven|reive|rêive|reiven|heiven|eiven|kevin|rami|ramy|ravel|harv|harvey|javi|havi|ravi)';
    txt = txt.replace(new RegExp(`^((?:(?:ei|oi|fala|ok|eae|salve|ol[áa])[\\s,]+)?)${aliasRe}\\b([\\s,.:!?]*)`, 'i'), '$1Haven$2');
    txt = txt.replace(new RegExp(`\\b(ei|oi|fala|ok|eae|salve)[\\s,]+${aliasRe}\\b`, 'gi'), '$1 Haven');
    txt = txt.replace(/\b(?:rotmar|rotmart|hot\s*marte|hot\s*mart)\b/gi, 'Hotmart');
    txt = txt.replace(/\b(?:no\s*bank|nubenk)\b/gi, 'Nubank');
    txt = txt.replace(/\b(?:kivify|kiwifi)\b/gi, 'Kiwify');
    txt = txt.replace(/\b(?:meta\s*edds?|metaeds|meta\s*edis|meta\s*ads)\b/gi, 'Meta Ads');
    txt = txt.replace(/\bestrava\b/gi, 'Strava');
    return txt.trim();
  },

  _sendVoiceTranscript(text) {
    const clean = this._normalizeVoiceTranscript(text);
    if (!clean) return;
    this._addUserMessage(clean);
    this._processMessage(clean, true);
  },

  handleInputKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.sendMessage();
    }
  },

  autoResizeInput() {
    const input = document.getElementById('haven-text-input');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  },

  // ============================================
  // PROCESSAMENTO INTELIGENTE DA MENSAGEM
  // ============================================
  _processMessage(text, fromVoice = false) {
    if (this._isProcessing) return;
    this._isProcessing = true;
    this._showTypingIndicator();
    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const lower = this._norm(text);

    // Saída imediata por voz quando chamado em outra tela (0 tokens)
    if (typeof App !== 'undefined' && App.currentPage && App.currentPage !== 'haven' && /\b(pode sair|sai dai|sair agora|dispensar|dispensa|tchau haven|tchau raven|fechar|encerrar)\b/i.test(lower)) {
      this._removeTypingIndicator();
      this._isProcessing = false;
      this.dismissGlobalReply();
      return;
    }

    // Regras permanentes do Cérebro (0 tokens — apelido, regras e consulta local)
    const localBrainRes = this._handleLocalBrainRules(text, lower);
    if (localBrainRes) {
      this._addInteractionSec(15);
      this._removeTypingIndicator();
      this._addBotMessage(localBrainRes, 'local', '🧠 Cérebro · 0 tokens');
      this._isProcessing = false;
      this._refreshAIStatus();
      if (typeof App !== 'undefined' && App.currentPage && App.currentPage !== 'haven') {
        this._showGlobalReply(localBrainRes);
      }
      const voiceCfg = Store.haven.getVoiceConfig();
      if (fromVoice && voiceCfg.autoSpeak !== false && 'speechSynthesis' in window) {
        this.speak(this._chatHistory.length - 1);
      } else if (typeof HavenOrb !== 'undefined' && !this._isListening) {
        HavenOrb.setState('idle');
      }
      return;
    }

    const intent = this._detectIntent(lower);
    this._addInteractionSec(45);
    this._autoLearnFromMessage(text, lower, intent);
    this.syncBrainDatabase();

    const finish = (html, source, aiLabel = '') => {
      this._removeTypingIndicator();
      this._addBotMessage(html, source, aiLabel);
      this._isProcessing = false;
      this._refreshAIStatus();
      if (typeof App !== 'undefined' && App.currentPage && App.currentPage !== 'haven') {
        this._showGlobalReply(html);
      }
      const voiceCfg = Store.haven.getVoiceConfig();
      if (fromVoice && voiceCfg.autoSpeak !== false && 'speechSynthesis' in window) {
        this.speak(this._chatHistory.length - 1);
      } else if (typeof HavenOrb !== 'undefined' && !this._isListening) {
        HavenOrb.setState('idle');
      }
    };

    // ---- Rota Direta Determinística: Spotify (executa sem risco de alucinação da IA) ----
    if (typeof SpotifyBridge !== 'undefined' && /\b(spotify|toque|toca|tocar|coloca|coloque|bota|bote|poe|põe|solta|ouvir|abre|abra|abrir|pausa|pausar|pula|pular|proxima musica|próxima música|musica anterior|música anterior)\b/i.test(lower) && /\b(spotify|musica|música|som|faixa|playlist|pausa|pausar|pula|pular|proxima|próxima|anterior)\b/i.test(lower)) {
      let spPromise = null;
      let spLabel = '';
      if (/\b(pausa|pausar|para a musica|pare a musica|parar a musica)\b/i.test(lower)) {
        spLabel = 'Pausar';
        spPromise = SpotifyBridge.pause();
      } else if (/\b(pula|pular|proxima|próxima)\b/i.test(lower)) {
        spLabel = 'Próxima';
        spPromise = SpotifyBridge.next();
      } else if (/\b(anterior|volta|voltar)\b/i.test(lower)) {
        spLabel = 'Anterior';
        spPromise = SpotifyBridge.previous();
      } else if (/\b(continua|continuar|retoma|retomar|despausa)\b/i.test(lower)) {
        spLabel = 'Continuar';
        spPromise = SpotifyBridge.resume();
      } else {
        const isPl = /\bplaylist\b/i.test(lower);
        let cleaned = text
          .replace(/^(ei\s+|oi\s+|fala\s+|ok\s+)?((?:kor|ko)?haven[,!:\s]*)+/i, '')
          .replace(/\b(por favor|pfv|pra mim|para mim|agora|a[ií])\b/gi, ' ')
          .replace(/\b(no|na|do|da|pelo|pela)?\s*spotify\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        // Se frase composta ("abre o spotify e começa a tocar a música X"), pega exatamente o trecho após o verbo de tocar
        const afterPlayMatch = cleaned.match(/(?:come[cç]a(?:r)?\s+a\s+|vai\s+|pra\s+|para\s+)?(?:tocar|toque|toca|colocar|coloca|coloque|botar|bota|bote|p[oô]r|p[oõ]e|poe|soltar|solta|ouvir)\s+(?:a\s+|o\s+|uma\s+|minha\s+)?(?:m[uú]sica|faixa|som|playlist)?\s*(?:chamada\s+|de\s+|do\s+|da\s+)?(.+)$/i);
        let query = afterPlayMatch
          ? afterPlayMatch[1]
          : cleaned.replace(/^\s*(abre|abra|abrir|toque|toca|tocar|coloca|coloque|bota|bote|poe|põe|solta|ouvir)\b(\s+(a|o|uma|minha))?(\s+(musica|música|faixa|som|playlist))?(\s+(de|do|da))?\s*/i, '');

        query = String(query || '')
          .replace(/\b(no|na|do|da|pelo|pela)\s*$/i, '')
          .replace(/^(o|a|e|no|na)\s*$/i, '')
          .replace(/[.!?]+$/g, '')
          .trim();

        if (!query) {
          spLabel = 'Spotify';
          spPromise = Promise.resolve(SpotifyBridge.openApp());
        } else {
          spLabel = query;
          spPromise = SpotifyBridge.playQuery(query, isPl);
        }
      }
      spPromise.then(res => {
        const msg = (res && res.message) ? res.message : 'Acionei o Spotify.';
        const url = (res && res.url) ? res.url : (spLabel ? `https://open.spotify.com/search/${encodeURIComponent(spLabel)}` : 'https://open.spotify.com');
        const title = (res && res.title) ? res.title : spLabel;
        const isNativeScheme = /^spotify:/i.test(url);
        const linkAttrs = isNativeScheme ? `href="${this._escapeHtml(url)}"` : `href="${this._escapeHtml(url)}" target="_blank" rel="noopener noreferrer"`;
        const playSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="flex-shrink:0;"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
        const extSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:0.8;"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
        const btnHtml = (res && res.mode === 'api')
          ? `<div class="kh-sp-chip is-playing">${playSvg}<span>Tocando no Spotify${res.deviceName ? ` (${this._escapeHtml(res.deviceName)})` : ''}: <strong>${this._escapeHtml(title)}</strong></span></div>`
          : `<div style="margin-top:10px;"><a ${linkAttrs} class="kh-sp-chip is-action">${playSvg}<span>Abrir "${this._escapeHtml(title)}" no Spotify</span>${extSvg}</a></div>`;
        finish(`${this._escapeHtml(msg)}${btnHtml}`, 'local');
      }).catch(() => finish('Não consegui falar com o Spotify agora.', 'local'));
      return;
    }

    // ---- Rota Direta: Verificar horários com IA e disparar notificações pendentes agora ----
    if (/\b(verific|confer|chec|olh|dispar|mand).{0,25}\b(horario|horário|lembrete|notificac|notificaç|alarme)/i.test(lower) && !/\b(cria|crie|criar|muda|mude|altera|altere|daqui a)\b/i.test(lower)) {
      HavenAI.auditScheduleAndDispatch(true).then(reportHtml => {
        finish(reportHtml, 'ai', 'IA · Horários');
      }).catch(() => finish('Não consegui verificar os horários agora.', 'local'));
      return;
    }

    // ---- Rota IA (só quando necessário) ----
    if (HavenAI.isReady() && this._needsAI(lower, intent)) {
      if (!HavenAI.canUse()) {
        finish(this._generateResponse(text) + this._aiNotice('Limite diário da IA atingido — respondi no modo local. Você pode ajustar o limite em ⚙️ Configurar IA.'), 'local');
        return;
      }
      HavenAI.ask(text, lower, null, fromVoice)
        .then(html => finish(html, 'ai', HavenAI._lastBadgeLabel || 'IA'))
        .catch(err => {
          console.warn('[Haven IA]', err);
          this._lastFailedPrompt = text;
          const localIntents = ['finance_action', 'finance_ask_amount', 'recall', 'word', 'save', 'summary', 'tasks', 'finances', 'habits', 'goals', 'achievements', 'timer', 'memories', 'search', 'greeting', 'help', 'thanks'];
          if (intent && localIntents.includes(intent)) {
            finish(this._aiNotice(HavenAI.friendlyError(err)) + this._generateResponse(text), 'local');
          } else {
            const retryHtml = `
              ${this._aiNotice(HavenAI.friendlyError(err))}
              <div style="display:flex; gap:8px; margin-top:10px;">
                <button class="haven-inline-btn" onclick="Haven.retryLastMessage()">🔄 Tentar novamente</button>
                <button class="haven-inline-btn secondary" onclick="Haven.openAISettings()">⚙️ Configurar IA</button>
              </div>
            `;
            finish(retryHtml, 'local');
          }
        });
      return;
    }

    // ---- Rota local (grátis e instantânea) ----
    setTimeout(() => {
      let html = this._generateResponse(text);
      if (!HavenAI.isReady() && (intent === null || intent === 'advice')) {
        html += this._aiNotice('Para respostas mais inteligentes nesse tipo de pergunta, ative a IA em ⚙️ Configurar IA.');
      }
      finish(html, 'local');
    }, 450 + Math.random() * 350);
  },

  toggleHavenMenu(forceClose = false) {
    const dd = document.getElementById('haven-menu-dropdown');
    const btn = document.getElementById('haven-menu-btn');
    if (!dd) return;
    const willOpen = forceClose ? false : !dd.classList.contains('open');
    dd.classList.toggle('open', willOpen);
    if (btn) {
      btn.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    }
    if (willOpen && !this._menuOutsideBound) {
      this._menuOutsideBound = true;
      document.addEventListener('click', (e) => {
        const menu = document.getElementById('haven-menu-dropdown');
        const toggle = document.getElementById('haven-menu-btn');
        if (!menu || !menu.classList.contains('open')) return;
        if (!menu.contains(e.target) && (!toggle || !toggle.contains(e.target))) {
          menu.classList.remove('open');
          if (toggle) {
            toggle.classList.remove('is-open');
            toggle.setAttribute('aria-expanded', 'false');
          }
        }
      });
    }
  },

  projectStage(html, label = 'PROJEÇÃO AO VIVO') {
    if (!html) return;
    this._lastStageProjection = { html, label };
    if (typeof window !== 'undefined' && window.innerWidth <= 900) return;
    const shell = document.getElementById('haven-shell');
    const canvas = document.getElementById('haven-live-canvas');
    if (!shell || !canvas) return;
    canvas.innerHTML = `
      <div class="haven-lc-head">
        <span class="haven-lc-kicker">${this._escapeHtml(label)}</span>
        <button type="button" class="haven-lc-close" onclick="event.stopPropagation(); Haven.clearStageProjection();" title="Fechar projeção">×</button>
      </div>
      <div class="haven-lc-body">${html}</div>
    `;
    shell.classList.add('has-live-projection');
  },

  restoreLastStageProjection() {
    if (this._lastStageProjection) {
      this.projectStage(this._lastStageProjection.html, this._lastStageProjection.label);
    }
  },

  _TOPIC_STOPWORDS: new Set([
    'para', 'como', 'sobre', 'apos', 'entre', 'contra', 'pelo', 'pela', 'pelos', 'pelas',
    'com', 'sem', 'que', 'dos', 'das', 'nos', 'nas', 'uma', 'uns', 'umas', 'mais', 'menos',
    'muito', 'pode', 'podem', 'diz', 'fala', 'novo', 'nova', 'novos', 'novas', 'hoje', 'ontem',
    'amanha', 'brasil', 'mundo', 'eua', 'acusacao', 'inedito', 'relacionada', 'culpa', 'morte',
    'caso', 'dizem', 'afirma', 'afirmam', 'busca', 'prioriza', 'critica', 'aprova', 'cotadas',
    'ocupar', 'cargos', 'tendencia', 'tendencias', 'marketing', 'digital', 'negocio', 'negocios',
    'aponta', 'apontam', 'cinco', 'quatro', 'tres', 'duas', 'dois', 'segundo', 'pesquisa',
    'estudo', 'relatorio', 'mercado', 'empresa', 'empresas', 'servico', 'servicos', 'estrategia',
    'estrategias', 'resultado', 'resultados', 'consumidor', 'consumidores', 'dicas', 'saiba',
    'veja', 'entenda', 'confira', 'porque', 'quando', 'onde', 'quem', 'tudo', 'melhor',
    'melhores', 'maior', 'maiores', 'menor', 'menores', 'ultimo', 'ultima', 'ultimos', 'ultimas',
    'ano', 'anos', 'mes', 'meses', 'dia', 'dias', 'noticia', 'noticias', 'guia', 'completo',
    'what', 'when', 'where', 'with', 'from', 'that', 'this', 'about', 'into', 'over', 'after',
    'before', 'more', 'most', 'best', 'news', 'report', 'trends', 'guide', 'brazil'
  ]),

  _GRAMMAR_STOPWORDS: new Set([
    'para', 'como', 'sobre', 'apos', 'entre', 'contra', 'pelo', 'pela', 'pelos', 'pelas',
    'com', 'sem', 'que', 'dos', 'das', 'nos', 'nas', 'uma', 'uns', 'umas', 'mais', 'menos',
    'por', 'ate', 'seu', 'sua', 'seus', 'suas', 'num', 'numa', 'isso', 'essa', 'esse',
    'este', 'esta', 'the', 'and', 'for', 'with', 'from', 'that', 'this', 'about', 'into'
  ]),

  _extractTopicTokens(text, strictGrammarOnly = false) {
    const stop = strictGrammarOnly ? this._GRAMMAR_STOPWORDS : this._TOPIC_STOPWORDS;
    const raw = String(text || '').replace(/["'“”‘’.,:;!?()[\]{}–—|/\\]+/g, ' ').split(/\s+/).filter(Boolean);
    const out = [];
    const seen = new Set();
    for (const w of raw) {
      const nw = this._norm(w).replace(/[^a-z0-9]/g, '');
      if (!nw || seen.has(nw) || /^\d+$/.test(nw)) continue;
      if (stop.has(nw)) continue;
      const isShortAcronym = nw.length === 2 && /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]{2}$/.test(w);
      if (nw.length >= 3 || isShortAcronym) {
        seen.add(nw);
        out.push(nw);
      }
    }
    return out;
  },

  _matchesTopicRelevance(candidateText, queryText) {
    const qTokens = this._extractTopicTokens(queryText, true);
    if (!qTokens.length) return false;
    const normCand = this._norm(candidateText || '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (!normCand) return false;
    const candWords = new Set(normCand.split(/\s+/).filter(Boolean));
    let hits = 0;
    for (const tok of qTokens) {
      if (candWords.has(tok)) hits += 1;
    }
    if (qTokens.length === 1) return hits === 1;
    if (qTokens.length === 2) return hits === 2;
    return hits >= 2 && (hits / qTokens.length) >= 0.65;
  },

  _isSafeNewsThumb(url) {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) return false;
    if (/wikimedia\.org|wikipedia\.org/i.test(u)) return false;
    return true;
  },

  _formatNewsDate(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const d = new Date(s.includes('T') || s.includes('GMT') || s.includes(',') ? s : s.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return s.slice(0, 16);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${mi}`;
  },

  _extractTopicSearchQuery(headline, overallTopic = '') {
    const clean = String(headline || '').replace(/\s+[-–|]\s+[^-–|]{2,45}$/, '').trim();
    const overallWords = new Set(this._norm(overallTopic).split(/\s+/).filter(w => w.length >= 3));
    const segments = clean.split(/[:–—]/);
    const words = clean.replace(/["'“”‘’.,:;!?()]/g, ' ').split(/\s+/).filter(Boolean);
    const postPunctStarts = new Set(
      segments.slice(1).map(seg => this._norm(seg.trim().split(/\s+/)[0] || '')).filter(Boolean)
    );

    const specificCaps = words.filter((w, i) => {
      const nw = this._norm(w);
      if (w.length < 2 || /^\d+$/.test(nw)) return false;
      if (this._TOPIC_STOPWORDS.has(nw) || overallWords.has(nw)) return false;
      if (postPunctStarts.has(nw) && w !== w.toUpperCase()) return false;
      return /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(w) && (i > 0 || w.length >= 3);
    });
    const specificTerms = words.filter(w => {
      const nw = this._norm(w);
      return nw.length >= 4 && !/^\d+$/.test(nw) && !this._TOPIC_STOPWORDS.has(nw) && !overallWords.has(nw);
    });

    const primary = specificCaps.length
      ? specificCaps.slice(0, 2).join(' ')
      : (specificTerms.slice(0, 3).join(' ') || '');
    const extraCtx = specificTerms.find(t => !this._norm(primary).includes(this._norm(t))) || '';
    const secondary = [primary, extraCtx].filter(Boolean).join(' ').trim();
    return { primary, secondary, clean };
  },

  _imgDedupeKey(url) {
    const clean = String(url || '').split('?')[0];
    const file = clean.split('/').pop() || clean;
    return file.replace(/^\d+px-/, '').toLowerCase();
  },

  async _fetchRelatedMedia(query, maxImages = 4, { preferScene = false } = {}) {
    const q = String(query || '').trim();
    if (!q || this._extractTopicTokens(q).length === 0) return { images: [], summary: '' };
    const isBadAsset = (url) => /(flag_of|coat_of_arms|map_of|icon_|stub_|disambig|wikimedia-logo|commons-logo|logo_|\.svg(\?|$)|\.pdf(\?|$))/i.test(String(url || ''));
    const isDisambig = (title, extract) => /(desambigua|disambiguation|pode referir-se a|may refer to)/i.test(`${title || ''} ${extract || ''}`);

    try {
      const wikiImg = async (lang) => {
        const d = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail&pithumbsize=520&format=json&origin=*`, {
          signal: AbortSignal.timeout(5500)
        })
          .then(r => r.json())
          .catch(() => null);
        const pages = Object.values(d?.query?.pages || {})
          .filter(p => p && !isDisambig(p.title, p.extract) && this._matchesTopicRelevance(p.title, q));
        const imgs = pages
          .map(p => p?.thumbnail?.source)
          .filter(u => u && !isBadAsset(u));
        const summary = pages.find(p => p?.extract)?.extract || '';
        return { imgs, summary };
      };
      const commonsTask = fetch(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=10&prop=imageinfo&iiprop=url|mime&iiurlwidth=520&format=json&origin=*`, {
        signal: AbortSignal.timeout(5500)
      })
        .then(r => r.json())
        .then(d => Object.values(d?.query?.pages || {})
          .filter(p => {
            const cleanTitle = String(p?.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
            return this._matchesTopicRelevance(cleanTitle, q);
          })
          .map(p => p?.imageinfo?.[0])
          .filter(info => {
            if (!info || !/^image\/(jpeg|png|webp)$/i.test(info.mime || '')) return false;
            const u = info.thumburl || info.url || '';
            return u && !isBadAsset(u);
          })
          .map(info => info.thumburl || info.url))
        .catch(() => []);

      const [pt, en, commons] = await Promise.all([wikiImg('pt'), wikiImg('en'), commonsTask]);
      const rawPool = preferScene
        ? [...commons, ...pt.imgs, ...en.imgs]
        : [...pt.imgs, ...en.imgs, ...commons];
      const seenKeys = new Set();
      const images = rawPool.filter(u => {
        if (!u) return false;
        const k = this._imgDedupeKey(u);
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
        return true;
      }).slice(0, maxImages);
      return { images, summary: String(pt.summary || en.summary || '').trim().slice(0, 420) };
    } catch (e) {
      return { images: [], summary: '' };
    }
  },

  openNewsDetail(cardEl) {
    if (!cardEl) return;
    const title = cardEl.getAttribute('data-title') || '';
    const link = cardEl.getAttribute('data-link') || '#';
    const source = cardEl.getAttribute('data-source') || 'Notícia';
    const dateStr = cardEl.getAttribute('data-date') || '';
    const rawThumb = cardEl.getAttribute('data-thumb') || '';
    const thumb = this._isSafeNewsThumb(rawThumb) ? rawThumb : '';
    const snippet = cardEl.getAttribute('data-snippet') || '';
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;
    const chatCard = cardEl.closest('.haven-chat-visual-card');
    const inlineSlot = chatCard ? chatCard.querySelector('.haven-inline-news-detail') : null;

    const backSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
    const closeSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    const extSvg = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;

    const detailHtml = `
      <div class="haven-news-detail-bar">
        ${!isMobile
          ? `<button type="button" class="haven-news-detail-btn" onclick="event.stopPropagation(); if (Haven._prevNewsStageProjection) Haven.projectStage(Haven._prevNewsStageProjection.html, Haven._prevNewsStageProjection.label);">${backSvg}<span>Voltar às notícias</span></button>`
          : `<button type="button" class="haven-news-detail-btn" onclick="event.stopPropagation(); this.closest('.haven-inline-news-detail').style.display='none';">${closeSvg}<span>Fechar</span></button>`}
        ${link && link !== '#'
          ? `<a class="haven-news-detail-btn" href="${this._escapeHtml(link)}" target="_blank" rel="noopener noreferrer"><span>Abrir matéria original</span>${extSvg}</a>`
          : ''}
      </div>
      <div class="haven-lc-news-title" style="font-size:0.95rem;margin-bottom:4px;">${this._escapeHtml(title)}</div>
      <div class="haven-lc-news-meta" style="margin-bottom:8px;"><span>${this._escapeHtml(source)}${dateStr ? ` · ${this._escapeHtml(dateStr)}` : ''}</span></div>
      ${thumb ? `<img class="haven-news-detail-hero" src="${this._escapeHtml(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
      ${snippet
        ? `<p style="font-size:0.81rem;line-height:1.5;color:#cbd5e1;margin:8px 0 0;">${this._escapeHtml(snippet)}</p>`
        : `<p style="font-size:0.78rem;line-height:1.45;color:#94a3b8;margin:8px 0 0;">Toque em "Abrir matéria original" para ler o conteúdo completo diretamente no veículo.</p>`}
    `;

    if (isMobile && inlineSlot) {
      inlineSlot.innerHTML = detailHtml;
      inlineSlot.style.display = 'block';
      inlineSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      const savedList = this._lastStageProjection;
      this.projectStage(detailHtml, `DETALHE · ${source.toUpperCase()}`);
      if (savedList && !String(savedList.label || '').startsWith('DETALHE ·')) {
        this._prevNewsStageProjection = savedList;
      }
    }
  },

  clearStageProjection() {
    const shell = document.getElementById('haven-shell');
    const canvas = document.getElementById('haven-live-canvas');
    if (shell) shell.classList.remove('has-live-projection');
    if (canvas) canvas.innerHTML = '';
  },

  toggleFullscreen(forceOff = false) {
    const isFull = forceOff ? false : !document.body.classList.contains('haven-is-fullscreen');
    document.body.classList.toggle('haven-is-fullscreen', isFull);
    const btn = document.getElementById('haven-fullscreen-btn');
    if (btn) {
      btn.classList.toggle('is-active', isFull);
      btn.title = isFull ? 'Sair da Tela Cheia (ESC)' : 'Abrir Haven em Tela Cheia';
      btn.innerHTML = isFull
        ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
        : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
    }
    if (isFull && !this._escFullBound) {
      this._escFullBound = true;
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && document.body.classList.contains('haven-is-fullscreen')) {
          this.toggleFullscreen(true);
        }
      });
    }
  },

  toggleChatVisibility() {
    const shell = document.getElementById('haven-shell');
    const btn = document.getElementById('haven-chat-toggle-btn');
    if (!shell) return;
    const isHidden = shell.classList.toggle('haven-chat-hidden');
    try { localStorage.setItem('haven_chat_hidden', isHidden ? '1' : '0'); } catch (e) { }
    if (btn) {
      const strong = btn.querySelector('strong');
      if (strong) strong.textContent = isHidden ? 'Mostrar Chat' : 'Ocultar Chat';
    }
  },

  async confirmSentinelAction(actionId) {
    const pending = this._sentinelQueue && this._sentinelQueue[actionId];
    if (!pending) {
      Utils.toast('Esta confirmação já foi processada ou expirou.', 'info');
      return;
    }
    delete this._sentinelQueue[actionId];
    if (pending.type === 'transaction' && Store.finances) {
      const tx = Store.finances.saveTransaction(pending.payload);
      const sign = tx.type === 'income' ? '+' : '-';
      Utils.toast(`✅ Confirmado: ${sign}R$ ${tx.amount.toFixed(2)}`, 'success');
      this._addBotMessage(`🛡️ <strong>Sentinel confirmado:</strong> ${tx.type === 'income' ? 'Receita' : 'Despesa'} de <strong>${sign}R$ ${tx.amount.toFixed(2)}</strong> (${this._escapeHtml(tx.description)}) registrada em Finanças.`, 'ai');
      return;
    }
    if (pending.type === 'tool' && typeof HavenAI !== 'undefined') {
      const exec = await HavenAI._executeTool(pending.name, { ...(pending.args || {}), _sentinelApproved: true });
      if (exec && exec.result && exec.result.ok) {
        Utils.toast('✅ Ação confirmada e executada!', 'success');
        this._addBotMessage(`🛡️ <strong>Sentinel confirmado:</strong> ${exec.badgeHtml || 'Tarefa executada com sucesso.'}`, 'ai');
      } else {
        Utils.toast((exec && exec.result && exec.result.error) || 'Não foi possível concluir a ação.', 'error');
      }
    }
  },

  cancelSentinelAction(actionId) {
    if (!this._sentinelQueue || !this._sentinelQueue[actionId]) return;
    delete this._sentinelQueue[actionId];
    this._addBotMessage('🛡️ Ação cancelada pelo Sentinel. Nenhuma alteração foi feita.', 'local');
  },

  retryLastMessage() {
    const text = this._lastFailedPrompt;
    if (!text) return;
    this._processMessage(text);
  },

  RULES_STORAGE_KEY: 'korhaven_haven_rules_v1',

  getBrainRules() {
    try {
      const raw = localStorage.getItem(this.RULES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        nickname: String(parsed?.nickname || '').trim(),
        rules: Array.isArray(parsed?.rules) ? parsed.rules : []
      };
    } catch (e) {
      return { nickname: '', rules: [] };
    }
  },

  saveBrainRules(next) {
    try {
      localStorage.setItem(this.RULES_STORAGE_KEY, JSON.stringify({
        nickname: String(next?.nickname || '').trim(),
        rules: Array.isArray(next?.rules) ? next.rules.slice(-25) : []
      }));
    } catch (e) { }
  },

  _handleLocalBrainRules(originalText, lower) {
    const clean = String(originalText || '').trim();
    const nickMatch = clean.match(/(?:me\s+cham[ae]\s+de|pode\s+me\s+chamar\s+de|quero\s+que\s+(?:voc[êe]\s+)?me\s+chame\s+de)\s+["“]?([a-zA-ZÀ-ÿ0-9\s._-]{2,28})["”]?/i);
    if (nickMatch && nickMatch[1]) {
      const nick = nickMatch[1].replace(/[.!?,]+$/, '').trim();
      if (nick.length >= 2) {
        const cur = this.getBrainRules();
        cur.nickname = nick;
        this.saveBrainRules(cur);
        return `Fechado, <strong>${this._escapeHtml(nick)}</strong>! Já gravei essa regra no meu Cérebro e vou te chamar assim daqui pra frente.`;
      }
    }

    const ruleMatch = clean.match(/^(?:nova\s+regra|regra\s+(?:no\s+c[ée]rebro|para\s+o\s+haven)?)\s*[:\-]\s*(.+)$/i);
    if (ruleMatch && ruleMatch[1]) {
      const ruleTxt = ruleMatch[1].trim();
      if (ruleTxt.length >= 4) {
        const cur = this.getBrainRules();
        if (!cur.rules.includes(ruleTxt)) cur.rules.push(ruleTxt);
        this.saveBrainRules(cur);
        return `🧠 Regra gravada no meu Cérebro: <em>"${this._escapeHtml(ruleTxt)}"</em>. Vou seguir isso sempre.`;
      }
    }

    if (/\b(como\s+(?:voce|vc)\s+(?:tem\s+que|deve|vai)\s+me\s+chamar|qual\s+(?:e|eh)\s+meu\s+apelido|quais\s+(?:sao|as)\s+minhas\s+regras)\b/i.test(lower)) {
      const cur = this.getBrainRules();
      const parts = [];
      if (cur.nickname) parts.push(`Te chamo de <strong>${this._escapeHtml(cur.nickname)}</strong>.`);
      if (cur.rules.length) parts.push(`Regras ativas: ${cur.rules.map(r => `<em>"${this._escapeHtml(r)}"</em>`).join('; ')}.`);
      return parts.length ? `🧠 ${parts.join(' ')}` : 'Ainda não definiu um apelido ou regra fixa. Se quiser, diga por exemplo: "me chama de Chefe".';
    }
    return null;
  },

  _autoLearnFromMessage(text, lower, intent) {
    const clean = (text || '').trim();
    if (clean.length < 4) return;
    // Ignorar apenas saudações ou agradecimentos muito curtos (ex: "oi", "ok", "obrigado")
    const skipIntents = ['greeting', 'thanks'];
    if (skipIntents.includes(intent) && clean.split(/\s+/).length <= 3) return;

    const existing = Store.haven.getMemories();
    const normNew = lower.replace(/\s+/g, ' ').trim();
    const isDup = existing.slice(-40).some(m => this._norm(m.content || '').replace(/\s+/g, ' ').trim() === normNew);
    if (isDup) return;

    const cat = this._detectCategory(lower);
    Store.haven.addMemory({
      content: clean.slice(0, 320),
      category: cat,
      source: 'auto-chat'
    });
    const memBtn = document.querySelector('[onclick="Haven.openMemories()"]');
    if (memBtn) memBtn.textContent = `🧠 ${Store.haven.getMemories().length}`;
  },

  _aiNotice(msg) {
    return `<div class="haven-ai-notice">ℹ️ ${msg}</div>`;
  },

  _refreshAIStatus() {
    const el = document.getElementById('haven-ai-status');
    if (el) {
      el.className = `haven-ai-status ${HavenAI.isReady() ? 'on' : 'off'}`;
      el.innerHTML = HavenAI.statusLabel();
    }
  },

  // Decide se a pergunta deve ir para a IA
  _needsAI(lower, intent) {
    if (this._forceLocalOnce) {
      this._forceLocalOnce = false;
      return false;
    }
    if (intent === 'habit_create_action' || intent === 'habit_snooze_action' || intent === 'reminder_create_action' || intent === 'finance_action') {
      return false;
    }
    return true;
  },

  _norm(str) {
    // Remove acentos preservando o tamanho da string (índices batem com o original)
    return String(str || '').toLowerCase().split('').map(c => {
      const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return base.length === 1 ? base : c;
    }).join('');
  },

  // ============================================
  // DETECÇÃO DE INTENÇÃO (local)
  // ============================================
  _detectIntent(lower) {
    // Segurar, adiar ou dispensar/marcar como não feito um hábito
    if (/(segur[ae]|adi[ae]|esper[ae]|paus[ae]|para\s+de\s+notific|nao\s+fiz|não\s+fiz|dispens[ae]|mais\s+um\s+tempo|prazo)/.test(lower) && /(habito|hábito|rotina|notific|alarme|lembrete|esse|essa|isso|magn[eé]sio|agua|água|dente)/.test(lower)) {
      return 'habit_snooze_action';
    }

    // Lembrete / Alarme variado (prioridade sobre recall e habit_create quando for "me lembre / me lembra / me mande um lembrete")
    const isExplicitReminder = /(?:me\s+lembr[ae]|me\s+mand[ae]\s+(?:um\s+)?lembrete|me\s+avis[ae]|cri[ae]\s+(?:um\s+)?lembrete|coloc[ae]\s+(?:um\s+)?lembrete|agend[ae]\s+(?:um\s+)?lembrete|bot[ae]\s+(?:um\s+)?lembrete|alarme\s+para|alarmar\s+para)/.test(lower);
    const isPastMemoryAsk = /(qual (era|foi|e)|que eu (ouvi|falei|disse|salvei|anotei|guardei|te (falei|disse|contei|pedi))|o que eu (ouvi|falei|disse|salvei|anotei|guardei)|voce lembra|esqueci|o que (te )?(falei|contei|disse))/.test(lower);
    if ((isExplicitReminder && !isPastMemoryAsk) || (/(?:daqui(?:\s+a)?|em)\s*(?:meia\s+hora|(?:\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta)\s*(?:min|mins|minuto|minutos|h|hr|hrs|hora|horas))\b/.test(lower) && /(alarme|alarmar|notific|avisa|lembr|despert|tocar)/.test(lower) && !/(cri|marc|adicion|coloc|faz|bot|novo|nova).*(habito|rotina)/.test(lower))) {
      return 'reminder_create_action';
    }

    // Criar hábito direto (qualquer ordem de palavras, evita alucinação da IA)
    if ((/(cri|marc|adicion|coloc|faz|bot|registr|agend|novo|nova).*(habito|rotina)/.test(lower) || /\b(habito|rotina)\b.*\b(cri|marc|adicion|coloc|faz|bot|registr|agend|alarme|notific|daqui|\d{1,2}\s*[:h]\s*\d{0,2})/.test(lower)) && !/(quais|meus|lista|ver|mostrar|como esta|conclu|marcar como feito|fiz hoje|completei)/.test(lower)) {
      return 'habit_create_action';
    }

    // Ação financeira direta com valor (funciona até no modo local sem gastar cota)
    if (/(despesa|gasto|gastei|paguei|comprei|receita|ganhei|recebi|salario|pix|saldo)/.test(lower)) {
      if (/\d+/.test(lower) && /(salva|salvar|salve|coloca|lanca|lança|registra|adiciona|gastei|paguei|comprei|recebi|ganhei|despesa|receita)/.test(lower)) {
        return 'finance_action';
      }
      if (/(salva|salvar|salve|coloca|lanca|lança|registra|adiciona)/.test(lower)) {
        return 'finance_ask_amount';
      }
    }

    const isSaveCmd = this._matchesIntent(lower, ['salvar', 'salva ', 'salva:', 'guardar', 'guarda ', 'memorizar', 'anotar', 'anota ', 'anota:', 'lembre', 'lembrar de', 'lembrar que']);

    // Pergunta de recordação ("qual era a palavra que eu ouvi ontem?")
    if (!isSaveCmd && this._isRecallQuestion(lower)) return 'recall';

    // Compartilhando algo novo ("ouvi a palavra X hoje")
    if (!isSaveCmd && this._isWordShare(lower)) return 'word';

    if (isSaveCmd) return 'save';

    // Pedidos abertos / conselhos (melhor com IA)
    if (/(planej|organiz|conselho|sugest|dica|me ajud|como (eu )?(faco|posso|devo|melhor)|o que (eu )?devo|por que|explica|o que significa|o que e |priorid)/.test(lower)) return 'advice';

    if (this._matchesIntent(lower, ['resumo', 'resumir', 'panorama', 'visao geral', 'overview', 'o que tenho hoje', 'o que fazer', 'meu dia'])) return 'summary';
    if (this._matchesIntent(lower, ['tarefa', 'anotacao', 'anotacoes', 'nota', 'notas', 'pendente', 'pendencias'])) return 'tasks';
    if (this._matchesIntent(lower, ['financ', 'dinheiro', 'gasto', 'despesa', 'receita', 'saldo', 'quanto gastei', 'economia', 'divida'])) return 'finances';
    if (this._matchesIntent(lower, ['habito', 'rotina', 'streak', 'sequencia'])) return 'habits';
    if (this._matchesIntent(lower, ['meta', 'objetivo', 'progresso', 'andamento'])) return 'goals';
    if (this._matchesIntent(lower, ['conquista', 'achievement', 'nivel'])) return 'achievements';
    if (this._matchesIntent(lower, ['cronometro', 'pomodoro', 'foco', 'timer', 'tempo de estudo', 'produtividade'])) return 'timer';
    if (this._matchesIntent(lower, ['memoria', 'lembranc', 'o que salvei', 'o que anotei'])) return 'memories';
    if (this._matchesIntent(lower, ['buscar', 'procurar', 'encontrar', 'achar ', 'onde esta', 'cade '])) return 'search';
    if (/^\s*(oi|ola|hey|eai|e ai|bom dia|boa tarde|boa noite|fala haven|fala)\b/.test(lower)) return 'greeting';
    if (this._matchesIntent(lower, ['ajuda', 'help', 'o que voce faz', 'o que faz', 'funcionalidade', 'como funciona'])) return 'help';
    if (this._matchesIntent(lower, ['obrigado', 'valeu', 'thanks', 'brigado', 'agradeco'])) return 'thanks';
    return null;
  },

  _isRecallQuestion(lower) {
    return /(qual (era|foi|e) (a|o|aquel)|que eu (ouvi|falei|disse|salvei|anotei|guardei|te (falei|disse|contei|pedi))|o que eu (ouvi|falei|disse|salvei|anotei|guardei)|voce lembra|lembra (da|do|de|que|qual|o que)|esqueci|me lembra (qual|o que|da|do)|o que (te )?(falei|contei|disse))/.test(lower);
  },

  _isWordShare(lower) {
    return /(ouvi|aprendi|conheci|descobri|li|vi|escutei)\s+(hoje\s+|agora\s+)?(a|uma|essa|esta|o|um|esse|este)?\s*(palavra|termo|expressao|girias?|nome)/.test(lower)
      || /^(palavra|termo|expressao) (nova|do dia)\b/.test(lower);
  },

  _generateResponse(text) {
    const lower = this._norm(text);
    const userName = Store.settings.get().userName || 'Usuário';

    switch (this._detectIntent(lower)) {
      case 'habit_create_action': return this._handleHabitCreateAction(text, lower);
      case 'habit_snooze_action': return this._handleHabitSnoozeAction(text, lower);
      case 'reminder_create_action': return this._handleReminderCreateAction(text, lower);
      case 'finance_action': return this._handleFinanceAction(text, lower);
      case 'finance_ask_amount': return 'Qual o valor e a descrição? Ex: <em>"gastei 250 no mercado"</em> ou <em>"recebi 500 de freela"</em>.';
      case 'recall': return this._handleRecall(text, lower);
      case 'word': return this._handleWordShare(text);
      case 'save': return this._handleSaveIntent(text, lower);
      case 'summary': return this._handleDailySummary();
      case 'advice': return this._handleDailySummary();
      case 'tasks': return this._handleTasksQuery();
      case 'finances': return this._handleFinancesQuery();
      case 'habits': return this._handleHabitsQuery();
      case 'goals': return this._handleGoalsQuery();
      case 'achievements': return this._handleAchievementsQuery();
      case 'timer': return this._handleTimerQuery();
      case 'memories': return this._handleMemoriesQuery(lower);
      case 'search': return this._handleSearchIntent(text, lower);
      case 'greeting': return this._getGreeting(userName);
      case 'help': return this._getHelpMessage();
      case 'thanks': return `De nada, ${this._escapeHtml(userName)}! 😊 Estou sempre aqui pra te ajudar. Precisa de mais alguma coisa?`;
      default: return this._handleGenericMessage(text, userName);
    }
  },

  _normalizeTimeInput(raw) {
    const s = String(raw || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!s) return '';

    const wordNums = {
      'um': '1', 'uma': '1', 'dois': '2', 'duas': '2', 'tres': '3', 'quatro': '4',
      'cinco': '5', 'seis': '6', 'sete': '7', 'oito': '8', 'nove': '9', 'dez': '10',
      'quinze': '15', 'vinte': '20', 'trinta': '30', 'quarenta': '40', 'cinquenta': '50'
    };
    const toNum = (tok) => wordNums[tok] || tok;

    // Suporte a horários relativos ("daqui a 5 min", "daqui 1 hora", "em 10 minutos", "daqui meia hora")
    const addMinutesToNow = (mins) => {
      const d = new Date(Date.now() + mins * 60000);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    if (/(?:daqui(?:\s+a)?|em)\s+meia\s+hora\b/.test(s)) {
      return addMinutesToNow(30);
    }
    const relMin = s.match(/(?:daqui(?:\s+a)?|em|para(?:\s+daqui(?:\s+a)?)?)\s*(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta)\s*(?:min|mins|minuto|minutos|m\b)/);
    if (relMin) {
      return addMinutesToNow(Math.max(1, parseInt(toNum(relMin[1]), 10)));
    }
    const relHour = s.match(/(?:daqui(?:\s+a)?|em|para(?:\s+daqui(?:\s+a)?)?)\s*(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:h|hr|hrs|hora|horas)\b/);
    if (relHour) {
      return addMinutesToNow(Math.max(1, parseInt(toNum(relHour[1]), 10)) * 60);
    }

    const m = s.match(/\b(\d{1,2})\s*(?::\s*(\d{1,2})|(?:h|hs|hrs)\s*(\d{1,2})\b|(?:h|hs|hrs)\b|\s+horas?\b(?:\s+e\s+(\d{1,2}))?)/);
    if (!m) return '';
    const hh = Math.min(23, Math.max(0, parseInt(m[1], 10)));
    const mmRaw = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
    const mm = mmRaw !== undefined ? Math.min(59, Math.max(0, parseInt(mmRaw, 10))) : 0;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  },

  _extractAllTimes(raw) {
    const times = [];
    const s = String(raw || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const addRel = (mins) => {
      const d = new Date(Date.now() + mins * 60000);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    const relRe = /(?:daqui(?:\s+a)?|em|para(?:\s+daqui(?:\s+a)?)?)\s*(meia\s+hora|(?:\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta)\s*(?:min|mins|minuto|minutos|m\b|h|hr|hrs|hora|horas)\b)/g;
    const wordNums = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
    let rm;
    while ((rm = relRe.exec(s)) !== null) {
      const chunk = rm[1];
      if (/meia\s+hora/.test(chunk)) { times.push(addRel(30)); continue; }
      const nm = chunk.match(/^(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta)\s*(h|hr|hrs|hora|horas)?/);
      if (nm) {
        const val = wordNums[nm[1]] || parseInt(nm[1], 10);
        times.push(addRel(nm[2] ? val * 60 : val));
      }
    }
    const absRe = /\b(\d{1,2})\s*(?::\s*(\d{1,2})|(?:h|hs|hrs)\s*(\d{1,2})\b|(?:h|hs|hrs)\b|\s+horas?\b(?:\s+e\s+(\d{1,2}))?)/g;
    let am;
    while ((am = absRe.exec(s)) !== null) {
      const hh = Math.min(23, Math.max(0, parseInt(am[1], 10)));
      const mmRaw = am[2] !== undefined ? am[2] : (am[3] !== undefined ? am[3] : am[4]);
      const mm = mmRaw !== undefined ? Math.min(59, Math.max(0, parseInt(mmRaw, 10))) : 0;
      times.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    }
    return Array.from(new Set(times));
  },

  _handleReminderCreateAction(text, lower) {
    const times = this._extractAllTimes(text);
    const isDefaultTime = times.length === 0;
    if (isDefaultTime) {
      const d = new Date(Date.now() + 15 * 60000);
      times.push(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    }

    // Se mencionar um hábito existente ("esse hábito", "desse hábito" ou o nome de um hábito)
    if (/(?:habito|hábito|rotina)/.test(lower) && Store.habits) {
      const habits = Store.habits.getAll();
      if (habits.length > 0) {
        let match = habits.find(h => lower.includes(this._norm(h.name || '')));
        if (!match && /(?:esse|desse|deste|este|ultimo|último)/.test(lower)) {
          match = habits[habits.length - 1];
        }
        if (match) {
          match.reminder = { enabled: true, time: times[0], days: (match.reminder && Array.isArray(match.reminder.days) && match.reminder.days.length) ? match.reminder.days : [0, 1, 2, 3, 4, 5, 6] };
          Store.habits.save(match);
          if (typeof PWA !== 'undefined') {
            if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
            if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
          }
          if (typeof App !== 'undefined' && App.currentPage === 'habits') App.renderCurrentPage();
          return `
            Combinado! ⏰ Atualizei o alarme do hábito <strong>"${this._escapeHtml(match.name)}"</strong> para as <strong>${times[0]}</strong>.
            <div class="haven-ai-actions-box">
              <div class="haven-ai-action-chip">⏰ Alarme de hábito atualizado: "${this._escapeHtml(match.name)}" (${times[0]})</div>
            </div>
          `;
        }
      }
    }

    let titulo = String(text || '')
      .replace(/^\s*(?:raven|haven|ei\s+haven|ei\s+raven)[,:\s]+/i, '')
      .replace(/\b(?:para\s+)?(?:daqui(?:\s+a)?|em)\s*(?:meia\s+hora|(?:\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta)\s*(?:min|mins|minuto|minutos|m|h|hr|hrs|hora|horas))\b/gi, ' ')
      .replace(/(?:(?:para|pra)\s+)?(?:[àa]s|as)?\s*\b\d{1,2}\s*(?::\s*\d{1,2}|(?:h|hs|hrs)\s*\d{0,2}|\s+horas?\b)/gi, ' ')
      .replace(/\b(?:e\s+)?(?:me\s+)?(?:lembrete|lembr[ae]r?|avisa(?:r)?|notifica(?:r|ção|cao)?|alarme|alarmar|despertar|mand[ae]|coloque|marque|crie|agende|bote|para\s+mim|pra\s+mim|um|uma)\b/gi, ' ')
      .replace(/\b(?:e\s+etc\.?|etc\.?)\b/gi, ' ')
      .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
      .replace(/^(?:de|do|da|para|pra|que|sobre|o|a)\s+/i, '')
      .replace(/\s+(?:de|do|da|para|pra|que|e|o|a)$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!titulo || titulo.length < 2) titulo = 'Lembrete do Haven';
    titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);

    if (Store.notes) {
      const today = Utils.today();
      const created = times.map((hora) => Store.notes.save({
        type: 'diaria',
        category: 'Geral',
        title: times.length > 1 ? `${titulo} (${hora})` : titulo,
        content: titulo,
        importance: 'importante',
        date: today,
        time: hora,
        deadlineDate: today,
        deadlineTime: hora,
        notifyMessage: titulo,
        expired: false,
        reminder: { enabled: true, date: today, time: hora, message: titulo }
      }));
      if (window.PWA) {
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
      }
      if (typeof App !== 'undefined' && App.currentPage === 'notes') App.renderCurrentPage();
      this.syncBrainDatabase();
      const horasTxt = times.join(', ');
      return `
        Pronto! ⏰ Agendei ${times.length > 1 ? `<strong>${times.length} lembretes</strong>` : 'o lembrete'} para <strong>${horasTxt}</strong>${isDefaultTime ? ' (daqui a 15 min — se quiser outro horário, é só me falar)' : ''}: <strong>"${this._escapeHtml(titulo)}"</strong>. Vou te notificar e narrar na hora!
        <div class="haven-ai-actions-box">
          ${created.map((n, i) => `<div class="haven-ai-action-chip">⏰ Lembrete ${times[i]}: "${this._escapeHtml(titulo)}"</div>`).join('')}
        </div>
      `;
    }
    return this._handleHabitCreateAction(text, lower);
  },

  narrateReminder(title, body) {
    const clean = (s) => String(s || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    const t = clean(title);
    const b = clean(body);
    const speech = b && !b.toLowerCase().includes(t.toLowerCase())
      ? `Lembrete do Korhaven: ${t}. ${b}`
      : `Lembrete do Korhaven: ${t || b}`;
    if (!speech || typeof this._speakText !== 'function') return;
    try {
      this._speakText(speech);
    } catch (e) { }
  },

  _extractHabitFromText(text) {
    const raw = String(text || '').trim();
    const hora = this._normalizeTimeInput(raw);

    // 1. Tenta extrair trecho explícito após "com o nome ...", "o nome ...", "legenda ...", "chamado ..."
    let nome = '';
    const explicitMatch = raw.match(/(?:com\s+o\s+nome(?:\s+de)?|o\s+nome(?:\s+dele|\s+dela)?|nome(?:\s+dele|\s+dela)?|na\s+legenda(?:\s+dele|\s+dela)?|legenda(?:\s+dele|\s+dela)?|chamado|t[íi]tulo(?:\s+de)?)\s*[,:\s-]+([\s\S]+)/i);
    if (explicitMatch && explicitMatch[1]) {
      nome = explicitMatch[1]
        .split(/\b(?:e\s+(?:marque|coloque|ative|bota|bote|crie|adicion|me\s+avis|me\s+lembr)|para\s+(?:ele|ela|alarmar|notificar|mandar|daqui)|pra\s+(?:ele|ela|daqui)|com\s+(?:alarme|notifica|lembrete)|daqui\s+(?:a\s+)?(?:\d+|meia|um|uma|dois|tres|três|quatro|cinco|dez|quinze|vinte|trinta)|(?:[àa]s|as)\s+\d{1,2}\s*(?::|h|horas?))\b/i)[0]
        .trim();
    }

    // 2. Caso contrário, limpa comandos, horários e conectores de alarme do texto inteiro
    if (!nome || nome.length < 2) {
      nome = raw
        .replace(/^\s*(?:raven|haven|ei\s+haven|ei\s+raven)[,:\s]+/i, '')
        .replace(/\b(?:para\s+)?(?:daqui(?:\s+a)?|em)\s*(?:meia\s+hora|(?:\d+|um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta)\s*(?:min|mins|minuto|minutos|m|h|hr|hrs|hora|horas))\b/gi, ' ')
        .replace(/(?:(?:para|pra)\s+)?(?:[àa]s|as)?\s*\b\d{1,2}\s*(?::\s*\d{1,2}|(?:h|hs|hrs)\b\s*\d{0,2}|\s+horas?\b)/gi, ' ')
        .replace(/\b(?:e\s+)?(?:marque|marca|crie|cria|coloque|coloca|adicione|adiciona|bote|bota|registre|registra|agende|agenda)(?:\s+(?:para\s+mim|pra\s+mim|o|a))?\b/gi, ' ')
        .replace(/\b(?:no\s+caso|para\s+ele|pra\s+ele|para\s+mim|pra\s+mim|alarme|alarmar|notifica(?:r|ção|cao)|lembrete|mandar|avisar|tocar)\b/gi, ' ')
        .replace(/\b(?:um|uma|o|a|novo|nova)?\s*(?:h[áa]bito|rotina)(?:\s+de)?\b/gi, ' ')
        .replace(/\b(?:com\s+o\s+nome|o\s+nome|na\s+legenda|legenda(?:\s+dele|\s+dela)?)\b/gi, ' ');
    }

    nome = nome
      .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
      .replace(/^(?:e|de|do|da|para|pra|em|o|a|às|as)\s+/i, '')
      .replace(/\s+(?:e|de|do|da|para|pra|em|o|a|às|as)$/i, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
      .trim();

    if (!nome || nome.length < 2) nome = 'Novo Hábito';
    nome = nome.charAt(0).toUpperCase() + nome.slice(1);
    return { nome, hora };
  },

  _handleHabitSnoozeAction(text, lower) {
    if (!Store.habits) return 'Módulo de Hábitos indisponível.';
    const habits = Store.habits.getAll().filter(h => h.reminder && h.reminder.enabled);
    if (habits.length === 0) return 'Não encontrei nenhum hábito com notificação ativa.';

    const pickBestHabitMatch = (cands) => {
      if (cands.length <= 1) return cands[0] || null;
      // Se o usuário citou um horário ("às 21 horas", "21:00", "das 20:58"), escolhe o hábito mais próximo desse horário
      const timeRef = lower.match(/(?:as|às|das|para(?:\s+as)?|marcado\s+para(?:\s+agora)?(?:\s+as)?)\s*(\d{1,2})(?::(\d{2}))?\s*(?:h|hs|hora|horas)?\b/);
      let refMin = null;
      if (timeRef) {
        refMin = parseInt(timeRef[1], 10) * 60 + (timeRef[2] ? parseInt(timeRef[2], 10) : 0);
      } else if (/\bagora\b/.test(lower)) {
        const now = new Date();
        refMin = now.getHours() * 60 + now.getMinutes();
      }
      if (refMin !== null) {
        const toM = (t) => {
          const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
          return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 9999;
        };
        return [...cands].sort((a, b) => Math.abs(toM(a.reminder?.time) - refMin) - Math.abs(toM(b.reminder?.time) - refMin))[0];
      }
      return cands[0];
    };

    const exactMatches = habits.filter(h => lower.includes(this._norm(h.name || '')));
    let match = pickBestHabitMatch(exactMatches);
    if (!match) {
      // Tenta achar por palavra-chave parcial do hábito (suportando erro de ditado ex: "descolar" -> "escovar")
      const words = lower.split(/\s+/).filter(w => w.length >= 4 && !/segur|adi|esper|paus|habito|notific|alarme|lembrete|minuto|hora|tempo|prazo|aproximadamente|marcado|agora|ainda|jantar/.test(w));
      const partialMatches = habits.filter(h => {
        const hn = this._norm(h.name || '');
        return words.some(w => hn.includes(w) || hn.includes(w.slice(0, 4)));
      });
      match = pickBestHabitMatch(partialMatches);
    }
    if (!match) match = pickBestHabitMatch(habits);

    const isDismiss = /(nao\s+fiz|não\s+fiz|dispens|parar\s+por\s+hoje|para\s+de\s+notific|cancela\s+hoje)/.test(lower);
    const today = Utils.today();

    if (isDismiss) {
      match.reminder = { ...match.reminder, dismissedDate: today };
      Store.habits.save(match);
      if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
      return `
        Tudo bem! ✋ Parei as cobranças de <strong>"${this._escapeHtml(match.name)}"</strong> por hoje. Amanhã ele volta normalmente!
        <div class="haven-ai-actions-box">
          <div class="haven-ai-action-chip">✋ "${this._escapeHtml(match.name)}" dispensado hoje</div>
        </div>
      `;
    }

    // Extrai duração apenas de expressões de duração ("por 1 hora", "por aproximadamente uma hora", "mais 20 min"), nunca do horário ("às 21 horas")
    let mins = 30;
    const wordToNum = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
    const cleanForDur = lower.replace(/(?:as|às|das|para(?:\s+agora)?(?:\s+as)?|marcado\s+para(?:\s+agora)?(?:\s+as)?)\s*\d{1,2}(?::\d{2})?\s*(?:h|hs|hora|horas)?\b/g, ' ');
    const durMinM = cleanForDur.match(/(?:por|mais|em|daqui(?:\s+a)?)\s*(?:aproximadamente\s+|uns\s+|umas\s+)?(\d+|um|uma|dois|duas|tres|quatro|cinco|dez|quinze|vinte|trinta|quarenta|cinquenta)\s*(?:min|mins|minuto|minutos|m\b)/);
    const durHrM = cleanForDur.match(/(?:por|mais|em|daqui(?:\s+a)?)\s*(?:aproximadamente\s+|uns\s+|umas\s+)?(\d+|um|uma|dois|duas|tres|quatro|cinco|seis)\s*(?:h|hr|hrs|hora|horas)\b/);
    const parseToken = (tok) => wordToNum[tok] || parseInt(tok, 10);

    if (/meia\s+hora/.test(cleanForDur)) mins = 30;
    else if (durMinM) mins = Math.max(5, parseToken(durMinM[1]));
    else if (durHrM) mins = Math.max(10, parseToken(durHrM[1]) * 60);
    else {
      const anyMin = cleanForDur.match(/(\d+)\s*(?:min|mins|minuto|minutos)\b/);
      if (anyMin) mins = Math.max(5, parseInt(anyMin[1], 10));
    }

    const until = Date.now() + mins * 60000;
    const d = new Date(until);
    const untilStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    match.reminder = { ...match.reminder, snoozeUntil: until };
    Store.habits.save(match);
    if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });

    return `
      Combinado! ⏳ Vou segurar as notificações de <strong>"${this._escapeHtml(match.name)}"</strong> por <strong>${mins} minutos</strong> (volto a te lembrar às <strong>${untilStr}</strong>).
      <div class="haven-ai-actions-box">
        <div class="haven-ai-action-chip">⏳ "${this._escapeHtml(match.name)}" adiado até ${untilStr}</div>
      </div>
    `;
  },

  _handleHabitCreateAction(text, lower) {
    if (!Store.habits) return 'Módulo de Hábitos indisponível.';
    const { nome, hora } = this._extractHabitFromText(text);
    const perms = (Store.haven && Store.haven.getPermissions) ? Store.haven.getPermissions() : {};
    const mode = perms.habits || 'auto';

    if (mode === 'deny') {
      return `⛔ A criação de hábitos está bloqueada nas Permissões do Haven (🛡️).`;
    }
    if (mode === 'confirm' && typeof HavenAI !== 'undefined') {
      Haven._sentinelQueue = Haven._sentinelQueue || {};
      const actionId = `tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      Haven._sentinelQueue[actionId] = {
        type: 'tool',
        name: 'criar_habito',
        args: { nome, horario_lembrete: hora || '' }
      };
      return `
        <div class="haven-ai-action-chip" style="display:flex; flex-direction:column; gap:8px; align-items:flex-start;">
          <span>🛡️ <strong>Sentinel:</strong> Confirmar criar hábito <strong>"${this._escapeHtml(nome)}"</strong>${hora ? ` às <strong>${hora}</strong>` : ''}?</span>
          <div style="display:flex; gap:6px;">
            <button class="haven-inline-btn" onclick="Haven.confirmSentinelAction('${actionId}')">✅ Confirmar</button>
            <button class="haven-inline-btn secondary" onclick="Haven.cancelSentinelAction('${actionId}')">✖ Cancelar</button>
          </div>
        </div>
      `;
    }

    const habit = Store.habits.save({
      name: nome,
      category: 'pessoal',
      type: 'do',
      frequency: 'daily',
      reminder: hora ? { enabled: true, time: hora, days: [0, 1, 2, 3, 4, 5, 6] } : { enabled: false }
    });
    if (hora && window.PWA) {
      if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
      if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
    }
    if (typeof App !== 'undefined' && App.currentPage === 'habits') {
      App.renderCurrentPage();
    }
    this.syncBrainDatabase();
    return `
      Pronto! ✅ Criei o hábito <strong>"${this._escapeHtml(habit.name)}"</strong>${hora ? ` com notificação configurada para as <strong>${hora}</strong>` : ''}.
      <div class="haven-ai-actions-box">
        <div class="haven-ai-action-chip">✅ Hábito criado: "${this._escapeHtml(habit.name)}"${hora ? ` (alerta às ${hora})` : ''}</div>
      </div>
    `;
  },

  // ============================================
  // MEMÓRIA: GUARDAR PALAVRAS E RECORDAR
  // ============================================
  _handleFinanceAction(text, lower) {
    if (!Store.finances) return 'Módulo de Finanças indisponível.';
    const numMatch = text.match(/(\d+(?:[.,]\d{1,2})?)/);
    if (!numMatch) return 'Não encontrei o valor. Tente algo como: <em>"gastei 250 no mercado no Nubank"</em>.';
    const amount = parseFloat(numMatch[1].replace(',', '.'));
    if (!amount || amount <= 0) return 'Valor inválido para lançamento.';

    const isIncome = /(receita|ganhei|recebi|salario|entrada)/.test(lower);
    const type = isIncome ? 'income' : 'expense';
    const matchedAcc = Store.finances.findAccountByQuery ? Store.finances.findAccountByQuery(text) : null;

    let desc = text
      .replace(/\b(ol[aá]|oi|haven|raven|eu|preciso|que|voc[eê]|voce|marque|salva|salvar|salve|coloca|coloque|lanca|lan[cç]a|lance|registra|registre|adiciona|adicione|gastei|paguei|comprei|recebi|ganhei|uma|um|de|do|da|no|na|pelo|pela|meu|minha|saldo|despesa|receita|cartao|cart[aã]o|conta|banco|reais|real|por|favor)\b/gi, ' ')
      .replace(/R\$/gi, ' ')
      .replace(numMatch[0], ' ');
    if (matchedAcc && matchedAcc.name) {
      const escapedAcc = matchedAcc.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      desc = desc.replace(new RegExp(`\\b${escapedAcc}\\b`, 'gi'), ' ');
    }
    desc = desc.replace(/\s+/g, ' ').trim() || (isIncome ? 'Receita' : 'Despesa');

    const saved = Store.finances.saveTransaction({
      type,
      amount,
      name: desc.slice(0, 60),
      description: desc.slice(0, 60),
      category: 'Outros',
      date: Utils.today(),
      accountId: matchedAcc ? matchedAcc.id : ''
    });

    const updatedAcc = saved.accountId ? Store.finances.getAccounts().find(a => a.id === saved.accountId) : null;
    const accMsg = updatedAcc
      ? ` · Conta: <strong>${this._escapeHtml(updatedAcc.name)}</strong> (saldo: ${Utils.formatCurrency(updatedAcc.balance)})`
      : '';

    return isIncome
      ? `Receita de <strong>R$ ${amount.toFixed(2)}</strong> (${this._escapeHtml(desc)}) adicionada${accMsg}!`
      : `Despesa de <strong>R$ ${amount.toFixed(2)}</strong> (${this._escapeHtml(desc)}) lançada${accMsg}!`;
  },

  _handleWordShare(text) {
    const mem = Store.haven.addMemory({ content: text.trim(), category: 'word', source: 'word-share' });
    return `
      <div style="display: flex; align-items: flex-start; gap: 8px;">
        <span style="font-size: 1.2rem;">🔤</span>
        <div>
          <strong>Guardei essa na memória!</strong>
          <div class="haven-memory-quote">"${this._escapeHtml(mem.content)}"</div>
          <span style="font-size: 0.78rem; color: var(--text-muted);">Salvo em ${this._formatMemoryDate(mem.createdAt)}. Se esquecer, é só perguntar algo como <em>"qual era a palavra que eu ouvi ${this._weekdayName(new Date())}?"</em></span>
        </div>
      </div>
    `;
  },

  // Interpreta expressões de tempo: hoje, ontem, semana passada, sexta, 12/11...
  _parseDateRange(lower) {
    const now = new Date();
    const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
    const endOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
    const daysAgo = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };

    if (/anteontem/.test(lower)) { const d = daysAgo(2); return { start: startOf(d), end: endOf(d), label: 'anteontem' }; }
    if (/ontem/.test(lower)) { const d = daysAgo(1); return { start: startOf(d), end: endOf(d), label: 'ontem' }; }
    if (/\bhoje\b/.test(lower)) return { start: startOf(now), end: endOf(now), label: 'hoje' };

    let m = lower.match(/(?:ha|faz)\s+(\d+)\s+dias?|(\d+)\s+dias?\s+atras/);
    if (m) { const n = parseInt(m[1] || m[2], 10); const d = daysAgo(n); return { start: startOf(daysAgo(n + 1)), end: endOf(daysAgo(Math.max(0, n - 1))), label: `há ~${n} dias` }; }

    if (/semana passada/.test(lower)) return { start: startOf(daysAgo(now.getDay() + 7)), end: endOf(daysAgo(now.getDay() + 1)), label: 'semana passada' };
    if (/(essa|esta|nessa|nesta) semana/.test(lower)) return { start: startOf(daysAgo(now.getDay())), end: endOf(now), label: 'esta semana' };
    if (/mes passado/.test(lower)) {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      return { start: s, end: e, label: 'mês passado' };
    }
    if (/(esse|este|nesse|neste) mes/.test(lower)) return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: endOf(now), label: 'este mês' };

    m = lower.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (m) {
      let y = m[3] ? parseInt(m[3], 10) : now.getFullYear();
      if (y < 100) y += 2000;
      const d = new Date(y, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
      if (!isNaN(d.getTime())) return { start: startOf(d), end: endOf(d), label: `${m[1]}/${m[2]}` };
    }

    const weekdays = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
    for (let i = 0; i < 7; i++) {
      if (new RegExp(`\\b${weekdays[i]}`).test(lower)) {
        let diff = (now.getDay() - i + 7) % 7;
        if (diff === 0) diff = 7; // "sexta" dita numa sexta = sexta passada
        const d = daysAgo(diff);
        return { start: startOf(d), end: endOf(d), label: `${weekdays[i]} (${d.getDate()}/${d.getMonth() + 1})` };
      }
    }
    return null;
  },

  // Palavras relevantes da pergunta (remove palavras de recordação/conectivos)
  _extractKeywords(lower) {
    const stop = new Set(('qual era foi que eu ouvi falei disse salvei anotei guardei voce lembra lembro esqueci aquela aquele aquilo palavra termo expressao ' +
      'hoje ontem anteontem semana passada mes esse essa este esta nessa nesta dias atras para sobre como uma umas uns com sem pelo pela ' +
      'domingo segunda terca quarta quinta sexta sabado coisa algo haven mim meu minha the das dos nas nos tinha tava estava contei pedi').split(' '));
    return lower.replace(/[^a-z0-9à-ú\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !stop.has(w));
  },

  // Seleciona memórias relevantes por data, categoria e palavras-chave
  _findRelevantMemories(lower) {
    const all = Store.haven.getMemories();
    const range = this._parseDateRange(lower);
    let pool = all;

    if (range) {
      pool = pool.filter(m => {
        const t = new Date(m.createdAt);
        return t >= range.start && t <= range.end;
      });
    }

    const askingWord = /(palavra|termo|expressao)/.test(lower);
    if (askingWord) {
      const words = pool.filter(m => m.category === 'word' || /(palavra|termo|expressao)/.test(this._norm(m.content)));
      if (words.length > 0) pool = words;
    }

    const keywords = this._extractKeywords(lower);
    if (keywords.length > 0) {
      const scored = pool.map(m => {
        const c = this._norm(m.content);
        return { m, score: keywords.reduce((s, k) => s + (c.includes(k) ? 1 : 0), 0) };
      }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
      if (scored.length > 0) pool = scored.map(x => x.m);
    }

    return { results: pool, range, askingWord };
  },

  _handleRecall(text, lower) {
    const all = Store.haven.getMemories();
    if (all.length === 0) {
      return '🧠 Ainda não tenho nenhuma memória sua. Quando ouvir algo que queira lembrar, me diga, por exemplo: <em>"ouvi a palavra resiliência hoje"</em> ou <em>"salvar: ..."</em>.';
    }

    const { results, range } = this._findRelevantMemories(lower);
    if (results.length === 0) {
      return `🤔 Não encontrei nada${range ? ` de <strong>${range.label}</strong>` : ''} que combine com isso. Aqui estão as suas memórias mais recentes:<br><br>${this._renderMemoryList(all.slice(-5).reverse())}`;
    }

    const shown = results.slice(-8).reverse();
    return `
      <strong>🧠 Achei ${results.length === 1 ? 'isso' : `${results.length} memórias`}${range ? ` de ${range.label}` : ''}:</strong><br><br>
      ${this._renderMemoryList(shown)}
    `;
  },

  _renderMemoryList(list) {
    return list.map(m => `
      <div class="haven-recall-item">
        <span>${this._getMemoryIcon(m.category)}</span>
        <div>
          <div style="font-size: 0.88rem;">${this._escapeHtml(m.content)}</div>
          <div style="font-size: 0.7rem; color: var(--text-muted);">${this._formatMemoryDate(m.createdAt)}</div>
        </div>
      </div>
    `).join('');
  },

  _formatMemoryDate(iso) {
    const d = new Date(iso);
    return `${this._weekdayName(d)}, ${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  },

  _weekdayName(d) {
    return ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][d.getDay()];
  },

  // ============================================
  // VOZ: OUVIR RESPOSTA (voz natural e fluida)
  // ============================================
  _speechToken: 0,
  _sharedAudio: null,
  _audioCtx: null,
  _audioSource: null,

  _unlockAudio() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!this._audioCtx) this._audioCtx = new AudioCtx();
        if (this._audioCtx.state === 'suspended') {
          this._audioCtx.resume().catch(() => { });
        }
        // Tocar 1 sample silencioso mantém o AudioContext desbloqueado no iOS durante toda a sessão
        const buf = this._audioCtx.createBuffer(1, 1, 22050);
        const src = this._audioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(this._audioCtx.destination);
        src.start(0);
      }
      if (!this._sharedAudio) {
        this._sharedAudio = new Audio();
        this._sharedAudio.setAttribute('playsinline', 'true');
      }
      // Desbloqueio síncrono do speechSynthesis no gesto do usuário (obrigatório no iOS Safari/PWA)
      if ('speechSynthesis' in window && !this._speechUnlocked) {
        this._speechUnlocked = true;
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.rate = 2;
        speechSynthesis.speak(u);
      }
    } catch (e) { }
  },

  async _playAudioBlob(blob, rate, token) {
    const playbackRate = Math.min(1.4, Math.max(0.8, Number(rate) || 1.0));
    const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    // Garante que o microfone/wake-word foi liberado antes de tocar áudio no iPhone (evita sair no alto-falante de ligação)
    this._stopWakeWordLoop();
    this._cleanupAudioStream();
    if (isIOS) {
      await new Promise(r => setTimeout(r, 160));
      if (token !== this._speechToken) return;
    }

    // Preferir Web Audio API com GainNode + Limiter para volume nítido no alto-falante principal
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        if (!this._audioCtx || this._audioCtx.state === 'closed') this._audioCtx = new AudioCtx();
        if (this._audioCtx.state !== 'running') {
          await Promise.race([
            this._audioCtx.resume(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('AUDIO_CTX_RESUME_TIMEOUT')), 1200))
          ]);
        }
        const arr = await blob.arrayBuffer();
        const decoded = await Promise.race([
          this._audioCtx.decodeAudioData(arr.slice(0)),
          new Promise((_, reject) => setTimeout(() => reject(new Error('AUDIO_DECODE_TIMEOUT')), 3000))
        ]);
        if (token !== this._speechToken) return;

        const src = this._audioCtx.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = playbackRate;
        const gain = this._audioCtx.createGain();
        gain.gain.value = 1.45;
        const comp = this._audioCtx.createDynamicsCompressor();
        src.connect(gain);
        gain.connect(comp);
        comp.connect(this._audioCtx.destination);
        this._audioSource = src;

        if (typeof HavenOrb !== 'undefined') HavenOrb.setState('speaking');
        src.onended = () => {
          if (this._audioSource === src) this._audioSource = null;
          if (token === this._speechToken && typeof HavenOrb !== 'undefined' && !this._isListening) {
            HavenOrb.setState('idle');
          }
        };
        src.start(0);
        return;
      } catch (ctxErr) {
        console.warn('[Haven WebAudio fallback]', ctxErr);
      }
    }

    // Fallback HTMLAudioElement
    const audioUrl = URL.createObjectURL(blob);
    const audio = this._sharedAudio || new Audio();
    audio.setAttribute('playsinline', 'true');
    audio.src = audioUrl;
    audio.playbackRate = playbackRate;
    this._sharedAudio = audio;
    this._currentAudio = audio;

    audio.onplay = () => {
      if (token === this._speechToken && typeof HavenOrb !== 'undefined') {
        HavenOrb.setState('speaking');
      }
    };
    const cleanup = () => {
      URL.revokeObjectURL(audioUrl);
      if (this._currentAudio === audio) this._currentAudio = null;
      if (token === this._speechToken && typeof HavenOrb !== 'undefined' && !this._isListening) {
        HavenOrb.setState('idle');
      }
    };
    audio.onended = cleanup;
    audio.onerror = cleanup;
    await audio.play();
  },

  _scoreVoice(v) {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    let score = 0;
    if (lang === 'pt-br') score += 80;
    else if (lang.startsWith('pt')) score += 10; // Evita cair em voz pt-PT (ex: Joana) quando houver pt-BR
    else return -1;

    // Prioriza vozes neurais/aprimoradas em qualquer plataforma
    if (name.includes('enhanced') || name.includes('premium') || name.includes('siri') || name.includes('natural') || name.includes('neural')) {
      score += 75;
    }

    if (isIOS) {
      if (v.localService) score += 25;
      if (name.includes('felipe') || name.includes('rafael') || name.includes('luciana')) score += 25;
      if (name.includes('compact')) score -= 25;
    } else {
      if (name.includes('online')) score += 45;
      if (name.includes('google')) score += 40;
      if (name.includes('microsoft')) score += 25;
      if (name.includes('francisca') || name.includes('thalita') || name.includes('antonio') || name.includes('ricardo')) score += 20;
      if (!v.localService) score += 10;
    }
    return score;
  },

  _getPortugueseVoices() {
    if (!('speechSynthesis' in window)) return [];
    return speechSynthesis.getVoices()
      .map(v => ({ voice: v, score: this._scoreVoice(v) }))
      .filter(x => x.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map(x => x.voice);
  },

  _pickBestVoice(preferredName = '') {
    const voices = this._getPortugueseVoices();
    if (!voices.length) return null;
    if (preferredName) {
      const exact = voices.find(v => v.name === preferredName);
      if (exact) return exact;
    }
    return voices[0];
  },

  _cleanTextForSpeech(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    tmp.querySelectorAll('button, .haven-msg-meta, .haven-ai-badge, .haven-ai-notice, .haven-ai-actions-box, .haven-ai-action-chip').forEach(el => el.remove());

    // Preservar pausas naturais sem picotar cada linha como frase isolada
    tmp.querySelectorAll('p, h1, h2, h3, h4').forEach(el => {
      el.appendChild(document.createTextNode('. '));
    });
    tmp.querySelectorAll('br, li, div').forEach(el => {
      el.appendChild(document.createTextNode(', '));
    });

    let text = tmp.textContent || '';
    // Remover emojis e símbolos decorativos
    text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');
    // Normalizar moeda e pontuação para leitura natural em PT-BR
    text = text
      .replace(/R\$\s*(\d+(?:\.\d{3})*)[.,]00\b/g, (_, n) => `${n.replace(/\./g, '')} reais`)
      .replace(/R\$\s*(\d+(?:\.\d{3})*)[.,](\d{2})\b/g, (_, n, c) => `${n.replace(/\./g, '')} reais e ${parseInt(c, 10)} centavos`)
      .replace(/R\$\s*(\d+(?:\.\d{3})*)\b/g, (_, n) => `${n.replace(/\./g, '')} reais`)
      .replace(/%/g, ' por cento')
      .replace(/[•|]+/g, ', ')
      .replace(/\s*—\s*/g, ', ')
      .replace(/\.{2,}/g, '.')
      .replace(/\s*([,.!?;:])\s*/g, '$1 ')
      .replace(/(?:\.\s*){2,}/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();
    return text;
  },

  _splitSpeechChunks(text) {
    if (!text) return [];
    const rawSentences = text.split(/(?<=[.!?])\s+/);
    const chunks = [];
    for (const s of rawSentences) {
      const clean = s.trim();
      if (!clean) continue;
      if (clean.length <= 290) {
        chunks.push(clean);
      } else {
        // Quebrar frases longas nas vírgulas para fluidez sem cortes
        const parts = clean.split(/(?<=,)\s+/);
        let buf = '';
        for (const p of parts) {
          if ((buf + ' ' + p).trim().length > 290 && buf) {
            chunks.push(buf.trim());
            buf = p;
          } else {
            buf = (buf + ' ' + p).trim();
          }
        }
        if (buf) chunks.push(buf);
      }
    }
    return chunks;
  },

  _speakText(plain, overrideCfg = null) {
    if (!('speechSynthesis' in window)) {
      Utils.toast('Seu navegador não suporta leitura em voz alta.', 'error');
      return;
    }
    if (!plain) return;

    this._speechToken++;
    const token = this._speechToken;
    // Libera imediatamente microfone/escuta contínua para o iOS não rotear a voz como ligação (earpiece)
    this._stopWakeWordLoop();
    this._cleanupAudioStream();
    speechSynthesis.cancel();

    const cfg = overrideCfg || Store.haven.getVoiceConfig();
    const aiCfg = Store.haven.getAIConfig();
    const hasOpenAIKey = !!(cfg.openaiVoiceKey && cfg.openaiVoiceKey.trim().length > 10);
    const hasElevenKey = !!(cfg.elevenLabsKey && cfg.elevenLabsKey.trim().length > 10);
    const geminiVoiceKey = String(
      cfg.geminiVoiceKey ||
      aiCfg.apiKeys?.gemini ||
      ((aiCfg.provider === 'gemini' || String(aiCfg.apiKey || '').trim().startsWith('AIza')) ? aiCfg.apiKey : '')
    ).trim();
    const canUseGeminiVoice = geminiVoiceKey.length > 10;
    const openaiOnCooldown = parseInt(localStorage.getItem('haven_openai_tts_cooldown_until') || '0', 10) > Date.now();
    const elevenOnCooldown = parseInt(localStorage.getItem('haven_eleven_cooldown_until') || '0', 10) > Date.now();
    const geminiOnCooldown = parseInt(localStorage.getItem('haven_tts_cooldown_until') || '0', 10) > Date.now();

    const tryEdgeOrBrowser = (reasonMsg = '') => {
      if (token !== this._speechToken) return;
      this._speakWithEdgeNeural(plain, cfg, token).catch(() => {
        if (token !== this._speechToken) return;
        if (reasonMsg && typeof Utils !== 'undefined') Utils.toast(`${reasonMsg} — usando voz do aparelho.`, 'warning');
        this._speakWithBrowser(plain, cfg, token);
      });
    };

    const tryGeminiOrBrowser = (reasonMsg = '') => {
      if (token !== this._speechToken) return;
      if (canUseGeminiVoice && !geminiOnCooldown) {
        if (reasonMsg && typeof Utils !== 'undefined') Utils.toast(`${reasonMsg} — usando Gemini Neural`, 'warning');
        this._speakWithGemini(plain, cfg, token, geminiVoiceKey).catch(() => {
          tryEdgeOrBrowser(reasonMsg);
        });
      } else {
        tryEdgeOrBrowser(reasonMsg);
      }
    };

    const useEdgeDirect = cfg.provider === 'edge' || (cfg.provider === 'auto' && !hasOpenAIKey && !hasElevenKey);
    if (useEdgeDirect) {
      this._speakWithEdgeNeural(plain, cfg, token).catch((err) => {
        console.warn('[Haven TTS Edge Neural]', err);
        if (token !== this._speechToken) return;
        if (canUseGeminiVoice && !geminiOnCooldown) {
          this._speakWithGemini(plain, cfg, token, geminiVoiceKey).catch(() => {
            if (token === this._speechToken) this._speakWithBrowser(plain, cfg, token);
          });
        } else {
          if (typeof Utils !== 'undefined') Utils.toast('Voz Edge Neural indisponível no Worker — usando voz do aparelho.', 'warning');
          this._speakWithBrowser(plain, cfg, token);
        }
      });
      return;
    }

    const useOpenAI = hasOpenAIKey && !openaiOnCooldown && (cfg.provider === 'openai' || cfg.provider === 'auto');
    const useEleven = !useOpenAI && hasElevenKey && !elevenOnCooldown && (
      cfg.provider === 'elevenlabs' ||
      cfg.provider === 'auto' ||
      (cfg.provider === 'openai' && openaiOnCooldown)
    );
    const useGemini = !useOpenAI && !useEleven && canUseGeminiVoice && (
      cfg.provider === 'gemini' ||
      cfg.provider === 'auto' ||
      (cfg.provider === 'elevenlabs' && elevenOnCooldown) ||
      (cfg.provider === 'openai' && openaiOnCooldown)
    );

    if (useOpenAI) {
      this._speakWithOpenAI(plain, cfg, token).catch((err) => {
        console.warn('[Haven TTS OpenAI]', err);
        if (token !== this._speechToken) return;
        const msg = err?.isQuota ? 'Créditos OpenAI TTS esgotados' : `OpenAI TTS indisponível (${err?.message || 'verifique chave'})`;
        if (hasElevenKey && !elevenOnCooldown) {
          if (typeof Utils !== 'undefined') Utils.toast(`${msg} — trocando para ElevenLabs`, 'warning');
          this._speakWithElevenLabs(plain, cfg, token).catch(() => tryGeminiOrBrowser());
        } else {
          tryGeminiOrBrowser(msg);
        }
      });
      return;
    }

    if (useEleven) {
      this._speakWithElevenLabs(plain, cfg, token).catch((err) => {
        console.warn('[Haven TTS ElevenLabs]', err);
        if (token === this._speechToken) {
          const isQuota = !!(err && err.isQuota);
          const msg = isQuota
            ? 'Créditos da ElevenLabs acabaram'
            : `ElevenLabs indisponível (${err?.message || 'erro'})`;
          if (hasOpenAIKey && !openaiOnCooldown) {
            if (typeof Utils !== 'undefined') Utils.toast(`${msg} — trocando para OpenAI TTS`, 'warning');
            this._speakWithOpenAI(plain, cfg, token).catch(() => tryGeminiOrBrowser());
          } else {
            tryGeminiOrBrowser(msg);
          }
        }
      });
      return;
    }

    if (useGemini) {
      if (geminiOnCooldown) {
        this._speakWithBrowser(plain, cfg, token);
        return;
      }
      this._speakWithGemini(plain, cfg, token, geminiVoiceKey).catch((err) => {
        console.warn('[Haven TTS Gemini]', err);
        if (token === this._speechToken) {
          if (typeof Utils !== 'undefined') {
            if (err && err.status === 429) {
              const until = parseInt(localStorage.getItem('haven_tts_cooldown_until') || '0', 10);
              const mins = Math.max(1, Math.round((until - Date.now()) / 60000));
              Utils.toast(`Cota grátis da voz neural esgotou. Volta em ~${mins} min — usando voz do aparelho.`, 'warning');
            } else {
              Utils.toast(`Voz Gemini indisponível (${err?.message || 'verifique chave'}) — usando voz do aparelho.`, 'warning');
            }
          }
          this._speakWithBrowser(plain, cfg, token);
        }
      });
      return;
    }

    this._speakWithBrowser(plain, cfg, token);
  },

  async _speakWithEdgeNeural(plain, cfg, token) {
    const workerBase = (typeof PWA !== 'undefined' && PWA.getPushConfig)
      ? (PWA.getPushConfig().workerUrl || PWA.DEFAULT_WORKER_URL || 'https://korhaven-pus.tutuwr8.workers.dev').replace(/\/+$/, '')
      : 'https://korhaven-pus.tutuwr8.workers.dev';
    const voice = String(cfg.edgeVoice || 'pt-BR-AntonioNeural').trim();
    const ratePct = Math.round(((Number(cfg.rate) || 1.05) - 1) * 100);
    const pitchHz = Math.round(((Number(cfg.pitch) || 1.0) - 1) * 24);

    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), 14000);
    let res;
    try {
      res = await fetch(`${workerBase}/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: String(plain || '').slice(0, 900),
          voice,
          rate: ratePct,
          pitch: pitchHz
        })
      });
    } finally {
      clearTimeout(fetchTimer);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error || `HTTP ${res.status}`);
    }

    const blob = await res.blob();
    if (!blob || blob.size < 200) throw new Error('Áudio Edge vazio');
    if (token !== this._speechToken) return;
    await this._playAudioBlob(blob, 1.0, token);
  },

  async _speakWithOpenAI(plain, cfg, token) {
    const apiKey = (cfg.openaiVoiceKey || '').trim();
    if (!apiKey) throw new Error('NO_OPENAI_KEY');
    const voice = String(cfg.openaiVoice || 'ash').trim();
    const speed = Math.min(1.5, Math.max(0.75, Number(cfg.rate) || 1.05));

    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), 14000);
    let res;
    try {
      res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'gpt-4o-mini-tts',
          input: String(plain || '').slice(0, 1800),
          voice,
          instructions: 'Fale em português do Brasil com naturalidade, ritmo fluido de conversa e dicção clara.',
          response_format: 'mp3',
          speed
        })
      });
    } finally {
      clearTimeout(fetchTimer);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.error?.message || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      if (res.status === 401 || res.status === 402 || res.status === 429 || /quota|billing|insufficient/i.test(msg)) {
        err.isQuota = res.status === 429 || /quota|billing|insufficient/i.test(msg);
        if (err.isQuota) {
          try { localStorage.setItem('haven_openai_tts_cooldown_until', String(Date.now() + 15 * 60 * 1000)); } catch (e) { }
        }
      }
      throw err;
    }

    const blob = await res.blob();
    if (token !== this._speechToken) return;
    await this._playAudioBlob(blob, 1.0, token);
  },

  async _speakWithElevenLabs(plain, cfg, token) {
    const apiKey = (cfg.elevenLabsKey || '').trim();
    if (!apiKey) throw new Error('NO_ELEVEN_KEY');
    const voiceId = (cfg.elevenLabsVoiceId || 'pNInz6obpgDQGcFmaJgB').trim();

    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg'
      },
      body: JSON.stringify({
        text: plain.slice(0, 1500),
        model_id: 'eleven_flash_v2_5',
        language_code: 'pt',
        voice_settings: {
          stability: 0.38,
          similarity_boost: 0.75,
          style: 0.35,
          use_speaker_boost: true
        }
      })
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.detail?.message || errBody?.detail?.status || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      if (res.status === 401 || res.status === 402 || res.status === 429 || /quota|credit|exceed|limit/i.test(msg)) {
        err.isQuota = true;
        try { localStorage.setItem('haven_eleven_cooldown_until', String(Date.now() + 30 * 60 * 1000)); } catch (e) { }
      }
      throw err;
    }

    const costHeader = parseInt(res.headers.get('character-cost') || '0', 10);
    const usedCost = costHeader > 0 ? costHeader : Math.ceil(Math.min(plain.length, 1500) * 0.5);
    try {
      localStorage.setItem('haven_eleven_last_cost', String(usedCost));
    } catch (e) { }

    const blob = await res.blob();
    if (token !== this._speechToken) return;

    await this._playAudioBlob(blob, cfg.rate, token);
  },

  _pcmToWavBlob(pcmBytes, sampleRate = 24000) {
    const buffer = new ArrayBuffer(44 + pcmBytes.length);
    const view = new DataView(buffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcmBytes.length, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);       // Subchunk1Size (16 for PCM)
    view.setUint16(20, 1, true);        // AudioFormat (1 = PCM)
    view.setUint16(22, 1, true);        // NumChannels (1 = Mono)
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // ByteRate
    view.setUint16(32, 2, true);        // BlockAlign
    view.setUint16(34, 16, true);       // BitsPerSample
    writeStr(36, 'data');
    view.setUint32(40, pcmBytes.length, true);
    new Uint8Array(buffer, 44).set(pcmBytes);
    return new Blob([buffer], { type: 'audio/wav' });
  },

  async _speakWithGemini(plain, cfg, token, overrideKey = '') {
    const aiCfg = Store.haven.getAIConfig();
    const apiKey = String(overrideKey || cfg.geminiVoiceKey || aiCfg.apiKeys?.gemini || aiCfg.apiKey || '').trim();
    if (!apiKey) throw new Error('NO_KEY');

    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const url = `${HavenAI.API_BASE}/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), 14000);
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Fale em português do Brasil de forma natural: ${plain.slice(0, 1400)}` }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: cfg.geminiVoice || 'Charon'
                }
              }
            }
          }
        })
      });
    } finally {
      clearTimeout(fetchTimer);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const e = new Error(errBody?.error?.message || `HTTP ${res.status}`);
      e.status = res.status;
      if (res.status === 429) {
        const m = String(e.message).match(/retry in ([\d.]+)s/i);
        const waitSec = m ? Math.ceil(parseFloat(m[1])) : 3600;
        localStorage.setItem('haven_tts_cooldown_until', String(Date.now() + waitSec * 1000));
      }
      throw e;
    }
    const data = await res.json();
    if (token !== this._speechToken) return;

    const part = data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
    if (!part) throw new Error('NO_AUDIO_DATA');

    const b64 = part.inlineData.data;
    const mime = (part.inlineData.mimeType || '').toLowerCase();
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    let blob;
    if (mime.includes('wav') || mime.includes('mpeg') || mime.includes('mp3') || mime.includes('ogg')) {
      blob = new Blob([bytes], { type: part.inlineData.mimeType });
    } else {
      const rateMatch = mime.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
      blob = this._pcmToWavBlob(bytes, sampleRate);
    }

    if (token !== this._speechToken) return;

    await this._playAudioBlob(blob, cfg.rate, token);
  },

  _speakWithBrowser(plain, cfg, token) {
    if (!('speechSynthesis' in window)) {
      if (typeof HavenOrb !== 'undefined' && !this._isListening) HavenOrb.setState('idle');
      return;
    }
    // Libera rota de áudio no iOS caso AudioContext esteja ativo após gravação
    if (this._audioCtx && this._audioCtx.state === 'running') {
      this._audioCtx.suspend().catch(() => { });
    }
    if (this._speechWatchdog) {
      clearTimeout(this._speechWatchdog);
      this._speechWatchdog = null;
    }

    const voice = this._pickBestVoice(cfg.voiceName);
    const chunks = this._splitSpeechChunks(plain);
    if (!chunks.length) return;

    const rate = Math.min(1.5, Math.max(0.7, Number(cfg.rate) || 1.0));
    const pitch = Math.min(1.3, Math.max(0.75, Number(cfg.pitch) || 0.98));

    let idx = 0;
    const finishSpeech = () => {
      if (this._speechWatchdog) {
        clearTimeout(this._speechWatchdog);
        this._speechWatchdog = null;
      }
      this._currentUtterance = null;
      if (token === this._speechToken && typeof HavenOrb !== 'undefined' && !this._isListening) {
        HavenOrb.setState('idle');
      }
    };

    const speakNext = () => {
      if (token !== this._speechToken) return;
      if (idx >= chunks.length) {
        finishSpeech();
        return;
      }

      const u = new SpeechSynthesisUtterance(chunks[idx]);
      this._currentUtterance = u; // Evita garbage collection no iOS Safari
      u.lang = (voice && voice.lang) ? voice.lang.replace('_', '-') : 'pt-BR';
      if (voice) u.voice = voice;
      u.volume = 1;
      u.rate = rate;
      u.pitch = pitch;

      const maxMs = Math.max(6000, chunks[idx].length * 140);
      if (this._speechWatchdog) clearTimeout(this._speechWatchdog);
      this._speechWatchdog = setTimeout(() => {
        if (token === this._speechToken && !speechSynthesis.speaking) {
          finishSpeech();
        }
      }, maxMs);

      u.onstart = () => {
        if (token === this._speechToken && typeof HavenOrb !== 'undefined') {
          HavenOrb.setState('speaking');
        }
      };
      u.onend = () => {
        if (this._speechWatchdog) {
          clearTimeout(this._speechWatchdog);
          this._speechWatchdog = null;
        }
        if (token !== this._speechToken) return;
        idx++;
        speakNext();
      };
      u.onerror = () => finishSpeech();

      try {
        if (speechSynthesis.paused) speechSynthesis.resume();
        speechSynthesis.speak(u);
      } catch (e) {
        finishSpeech();
      }
    };

    if (speechSynthesis.speaking || speechSynthesis.pending) {
      setTimeout(() => {
        if (token === this._speechToken) speakNext();
      }, 65);
    } else {
      speakNext();
    }
  },

  speak(idx) {
    this._unlockAudio();
    const msg = this._chatHistory[idx];
    if (!msg) return;
    if ((this._currentAudio && !this._currentAudio.paused) ||
      ('speechSynthesis' in window && speechSynthesis.speaking)) {
      this.stopSpeaking();
      return;
    }
    const plain = this._cleanTextForSpeech(msg.content);
    this._speakText(plain);
  },

  stopSpeaking() {
    this._speechToken++;
    if (this._audioSource) {
      try { this._audioSource.stop(); } catch (e) { }
      this._audioSource = null;
    }
    if (this._currentAudio) {
      try {
        this._currentAudio.pause();
        this._currentAudio.currentTime = 0;
      } catch (e) { }
      this._currentAudio = null;
    }
    if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) {
      speechSynthesis.cancel();
    }
    if (typeof HavenOrb !== 'undefined' && !this._isListening) HavenOrb.setState('idle');
  },

  _matchesIntent(text, keywords) {
    return keywords.some(k => text.includes(k));
  },

  // ============================================
  // HANDLERS DE INTENÇÃO
  // ============================================
  _handleSaveIntent(originalText, normalizedText) {
    // Extrair a informação a ser salva (tudo após palavras-chave de save)
    const saveKeywords = ['salvar:', 'salva:', 'anotar:', 'anota:', 'guardar:', 'lembrar que ', 'lembrar de ', 'lembre-se que ', 'lembre-se de ', 'lembre que ', 'lembre de ', 'anota que ', 'guarda que ', 'salva que ', 'salvar ', 'guardar ', 'memorizar ', 'anotar ', 'anota ', 'salva ', 'guarda '];
    let infoToSave = originalText;

    for (const kw of saveKeywords) {
      const idx = normalizedText.indexOf(this._norm(kw));
      if (idx !== -1) {
        infoToSave = originalText.substring(idx + kw.length).replace(/^[:\-\s]+/, '').trim();
        break;
      }
    }

    if (infoToSave.length < 3) {
      return '🤔 O que exatamente você gostaria que eu salvasse? Me diga a informação e eu guardo na memória.';
    }

    // Detectar categoria automaticamente
    const category = this._detectCategory(normalizedText);

    // Se for pedido de anotação/lembrete/salvar pendência, também cria Anotação Diária real
    if (Store.notes && /\b(anot|lembr|preciso|tarefa|pendencia|esquecer)\b/.test(normalizedText)) {
      Store.notes.save({
        type: 'diaria',
        category: 'Geral',
        title: infoToSave.slice(0, 80),
        content: infoToSave,
        importance: 'normal',
        date: Utils.today(),
        time: '09:00',
        deadlineDate: Utils.today(),
        deadlineTime: '23:59',
        notifyMessage: infoToSave.slice(0, 80),
        expired: false,
        reminder: { enabled: false }
      });
    }

    // Salvar na memória
    Store.haven.addMemory({
      content: infoToSave,
      category: category,
      source: 'voice-chat'
    });

    const categoryLabel = this._getCategoryLabel(category);

    return `
      <div style="display: flex; align-items: flex-start; gap: 8px;">
        <span style="font-size: 1.2rem;">💾</span>
        <div>
          <strong>Informação salva na memória!</strong><br>
          <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px 12px; margin: 8px 0; font-size: 0.88rem; color: var(--text-secondary);">
            "${this._escapeHtml(infoToSave)}"
          </div>
          <span style="font-size: 0.78rem; color: var(--text-muted);">Categoria: <span style="color: var(--accent);">${categoryLabel}</span></span>
        </div>
      </div>
    `;
  },

  _handleDailySummary() {
    return `
      <div style="display: flex; align-items: flex-start; gap: 8px;">
        <span style="font-size: 1.2rem;">📋</span>
        <div>
          <strong>Resumo Completo do Seu Dia</strong><br><br>
          ${this._generateDailySummary()}
        </div>
      </div>
    `;
  },

  _handleTasksQuery() {
    const notes = Store.notes ? Store.notes.getAll() : [];
    const activeNotes = notes.filter(n => !n.expired);
    const dailyNotes = activeNotes.filter(n => n.type === 'diaria');
    const fixaNotes = activeNotes.filter(n => n.type === 'fixa');

    if (activeNotes.length === 0) {
      return '📝 Você não tem anotações ativas no momento. Quer que eu crie uma? Me diga o que precisa anotar.';
    }

    let html = '<strong>📝 Suas Anotações Ativas:</strong><br><br>';

    if (dailyNotes.length > 0) {
      html += `<div style="margin-bottom: 10px;"><strong style="color: #fbbf24;">Diárias (${dailyNotes.length}):</strong></div>`;
      dailyNotes.forEach(n => {
        const importanceBadge = n.importance === 'super' ? '🔴' : n.importance === 'importante' ? '🟡' : '🟢';
        html += `<div style="padding: 4px 0; font-size: 0.88rem;">${importanceBadge} ${this._escapeHtml(n.title || 'Sem título')}</div>`;
      });
    }

    if (fixaNotes.length > 0) {
      html += `<div style="margin: 10px 0 6px;"><strong style="color: #8b5cf6;">Fixas (${fixaNotes.length}):</strong></div>`;
      fixaNotes.forEach(n => {
        html += `<div style="padding: 4px 0; font-size: 0.88rem;">📌 ${this._escapeHtml(n.title || 'Sem título')}</div>`;
      });
    }

    html += `<br><span style="font-size: 0.78rem; color: var(--text-muted);">Total: ${activeNotes.length} anotação(ões) ativa(s)</span>`;
    return html;
  },

  _handleFinancesQuery() {
    const transactions = Store.finances ? Store.finances.getTransactions() : [];
    const today = new Date();
    const thisMonth = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
    });

    const income = thisMonth.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
    const expense = thisMonth.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
    const balance = income - expense;

    let html = `
      <strong>💰 Panorama Financeiro deste Mês:</strong><br><br>
      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 12px;">
        <div style="background: rgba(52, 211, 153, 0.1); border: 1px solid rgba(52, 211, 153, 0.3); border-radius: 8px; padding: 10px; text-align: center;">
          <div style="font-size: 0.7rem; color: #34d399; font-weight: 700;">RECEITAS</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: #34d399;">R$ ${income.toFixed(2)}</div>
        </div>
        <div style="background: rgba(248, 113, 113, 0.1); border: 1px solid rgba(248, 113, 113, 0.3); border-radius: 8px; padding: 10px; text-align: center;">
          <div style="font-size: 0.7rem; color: #f87171; font-weight: 700;">DESPESAS</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: #f87171;">R$ ${expense.toFixed(2)}</div>
        </div>
        <div style="background: rgba(168, 85, 247, 0.1); border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 8px; padding: 10px; text-align: center;">
          <div style="font-size: 0.7rem; color: var(--accent); font-weight: 700;">SALDO</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: ${balance >= 0 ? '#34d399' : '#f87171'};">R$ ${balance.toFixed(2)}</div>
        </div>
      </div>
    `;

    if (expense > income && income > 0) {
      html += `<div style="background: rgba(248, 113, 113, 0.08); border: 1px solid rgba(248, 113, 113, 0.2); border-radius: 6px; padding: 8px; font-size: 0.82rem; color: #f87171;">⚠️ <strong>Atenção:</strong> Seus gastos estão maiores que suas receitas este mês. Recomendo revisar os gastos na seção de Finanças.</div>`;
    } else if (balance > 0) {
      html += `<div style="background: rgba(52, 211, 153, 0.08); border: 1px solid rgba(52, 211, 153, 0.2); border-radius: 6px; padding: 8px; font-size: 0.82rem; color: #34d399;">✅ Está indo bem! Você tem um saldo positivo este mês. Continue assim!</div>`;
    }

    return html;
  },

  _handleHabitsQuery() {
    const habits = Store.habits ? Store.habits.getAll() : [];
    if (habits.length === 0) {
      return '🔥 Você ainda não criou nenhum hábito. Vá até a seção de Hábitos para começar a rastrear sua rotina!';
    }

    const today = Utils.today();
    let completed = 0;
    let total = habits.length;

    habits.forEach(h => {
      if (h.checks && h.checks[today]) {
        completed++;
      }
    });

    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    let html = `
      <strong>🔥 Status dos Hábitos de Hoje:</strong><br><br>
      <div style="margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
          <span style="font-size: 0.85rem; font-weight: 600;">${completed} de ${total} completados</span>
          <span style="font-size: 0.85rem; font-weight: 700; color: var(--accent);">${pct}%</span>
        </div>
        <div style="height: 8px; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden;">
          <div style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, var(--accent), #8b5cf6); border-radius: 4px; transition: width 0.5s;"></div>
        </div>
      </div>
    `;

    habits.forEach(h => {
      const done = !!(h.checks && h.checks[today]);
      const icon = done ? '✅' : '⬜';
      const streak = Store.habits.getStreak(h.id) || 0;
      html += `<div style="padding: 3px 0; font-size: 0.85rem;">${icon} ${this._escapeHtml(h.name)} ${streak > 0 ? `<span style="color: #fbbf24; font-size: 0.75rem;">(${streak}🔥)</span>` : ''}</div>`;
    });

    if (pct < 50) {
      html += `<br><div style="font-size: 0.82rem; color: #fbbf24;">💪 Ainda dá tempo de completar mais hábitos hoje! Não desista.</div>`;
    } else if (pct === 100) {
      html += `<br><div style="font-size: 0.82rem; color: #34d399;">🏆 Incrível! Todos os hábitos completados hoje! Parabéns!</div>`;
    }

    return html;
  },

  _handleGoalsQuery() {
    const goals = Store.goals ? Store.goals.getAll() : [];
    if (goals.length === 0) {
      return '🎯 Você não tem metas cadastradas. Crie suas metas na seção de Metas para eu poder acompanhar seu progresso!';
    }

    let html = '<strong>🎯 Suas Metas Ativas:</strong><br><br>';

    goals.forEach(g => {
      const progress = g.progress || 0;
      const statusIcon = progress >= 100 ? '✅' : progress >= 50 ? '🟡' : '🔴';
      html += `
        <div style="margin-bottom: 8px; padding: 8px; background: rgba(0,0,0,0.2); border-radius: 6px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.85rem; font-weight: 600;">${statusIcon} ${this._escapeHtml(g.title || g.name || 'Meta')}</span>
            <span style="font-size: 0.8rem; font-weight: 700; color: var(--accent);">${progress}%</span>
          </div>
          <div style="height: 4px; background: rgba(255,255,255,0.08); border-radius: 2px; margin-top: 4px; overflow: hidden;">
            <div style="width: ${progress}%; height: 100%; background: linear-gradient(90deg, var(--accent), #8b5cf6); border-radius: 2px;"></div>
          </div>
        </div>
      `;
    });

    return html;
  },

  _handleAchievementsQuery() {
    const achievements = Store.achievements ? Store.achievements.getAll() : [];
    if (achievements.length === 0) {
      return '🏆 Nenhuma conquista registrada ainda. Vá até Conquistas para começar a rastrear seus feitos!';
    }

    let html = `<strong>🏆 Suas Conquistas (${achievements.length}):</strong><br><br>`;
    const recent = achievements.slice(-5).reverse();
    recent.forEach(a => {
      const emoji = a.emoji || '🏆';
      html += `<div style="padding: 3px 0; font-size: 0.85rem;">${emoji} ${this._escapeHtml(a.name || a.title || 'Conquista')} <span style="color: var(--text-muted); font-size: 0.75rem;">(${a.currentStreak || a.days || 0} dias)</span></div>`;
    });

    if (achievements.length > 5) {
      html += `<br><span style="font-size: 0.78rem; color: var(--text-muted);">Mostrando as 5 mais recentes de ${achievements.length} total.</span>`;
    }

    return html;
  },

  _handleTimerQuery() {
    const sessions = Store.timer ? Store.timer.getSessions() : [];
    if (sessions.length === 0) {
      return '⏱️ Nenhuma sessão de foco registrada. Use o Cronômetro para rastrear seu tempo de estudo e produtividade!';
    }

    const today = Utils.today();
    const todaySessions = sessions.filter(s => s.date === today || (s.startTime && s.startTime.startsWith(today)));
    const todayMs = todaySessions.reduce((s, t) => s + (t.duration || 0), 0);
    const totalMs = sessions.reduce((s, t) => s + (t.duration || 0), 0);
    const avgMonth = Store.timer.getDailyAverage ? Store.timer.getDailyAverage('month') : null;
    const avg30 = Store.timer.getDailyAverage ? Store.timer.getDailyAverage('30d') : null;
    const journeyToday = Store.timer.getDayJourney ? Store.timer.getDayJourney(today) : null;

    return `
      <strong>⏱️ Produtividade e Foco:</strong><br><br>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
        <div style="background: rgba(0,0,0,0.2); border-radius: 8px; padding: 12px; text-align: center;">
          <div style="font-size: 0.7rem; color: var(--accent); font-weight: 700;">HOJE</div>
          <div style="font-size: 1.2rem; font-weight: 800; color: var(--text-primary);">${Utils.formatDurationShort(todayMs) || '0m'}</div>
          <div style="font-size: 0.7rem; color: var(--text-muted);">${todaySessions.length} sessão(ões)</div>
        </div>
        <div style="background: rgba(0,0,0,0.2); border-radius: 8px; padding: 12px; text-align: center;">
          <div style="font-size: 0.7rem; color: #8b5cf6; font-weight: 700;">TOTAL</div>
          <div style="font-size: 1.2rem; font-weight: 800; color: var(--text-primary);">${Utils.formatDurationShort(totalMs) || '0m'}</div>
          <div style="font-size: 0.7rem; color: var(--text-muted);">${sessions.length} sessão(ões)</div>
        </div>
        ${journeyToday && journeyToday.sessionCount > 0 ? `
        <div style="grid-column: 1 / -1; background: rgba(168,85,247,0.08); border: 1px solid rgba(168,85,247,0.22); border-radius: 8px; padding: 10px 12px;">
          <div style="font-size: 0.68rem; color: #d8b4fe; font-weight: 700; margin-bottom: 3px;">JORNADA DE HOJE (${journeyToday.firstStartLabel} — ${journeyToday.lastEndLabel})</div>
          <div style="font-size: 0.8rem; color: var(--text-primary);">Foco: <strong>${Utils.formatHours(journeyToday.focusMs)}</strong> · Pausas: <strong>${journeyToday.pauseCount}</strong> (${Utils.formatDurationShort(journeyToday.pauseMs)})${journeyToday.gapCount > 0 ? ` · Intervalos: <strong>${journeyToday.gapCount}</strong> (${Utils.formatDurationShort(journeyToday.gapMs)})` : ''}${journeyToday.peakHour ? ` · Pico: <strong>${journeyToday.peakHour.rangeLabel}</strong>` : ''}</div>
        </div>
        ` : ''}
        ${avgMonth ? `
        <div style="background: rgba(0,0,0,0.2); border-radius: 8px; padding: 12px; text-align: center;">
          <div style="font-size: 0.7rem; color: #c084fc; font-weight: 700;">MÉDIA ${avgMonth.label.toUpperCase()}</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: var(--text-primary);">${Utils.formatHours(avgMonth.avgCalendarMs)}/dia</div>
          <div style="font-size: 0.68rem; color: var(--text-muted);">${Utils.formatHours(avgMonth.totalMs)} ÷ ${avgMonth.calendarDays}d</div>
        </div>
        ` : ''}
        ${avg30 ? `
        <div style="background: rgba(0,0,0,0.2); border-radius: 8px; padding: 12px; text-align: center;">
          <div style="font-size: 0.7rem; color: #38bdf8; font-weight: 700;">MÉDIA 30 DIAS</div>
          <div style="font-size: 1.1rem; font-weight: 800; color: var(--text-primary);">${Utils.formatHours(avg30.avgCalendarMs)}/dia</div>
          <div style="font-size: 0.68rem; color: var(--text-muted);">${Utils.formatHours(avg30.totalMs)} ÷ 30d</div>
        </div>
        ` : ''}
      </div>
    `;
  },

  _handleMemoriesQuery(normalizedText) {
    const memories = Store.haven.getMemories();
    if (memories.length === 0) {
      return '🧠 Sua memória está vazia. Me diga algo para eu guardar! Ex: <em>"Salvar: reunião com o João na terça às 14h"</em>';
    }

    let html = `<strong>🧠 Memórias Salvas (${memories.length}):</strong><br><br>`;

    const recent = memories.slice(-8).reverse();
    recent.forEach(m => {
      const icon = this._getMemoryIcon(m.category);
      html += `
        <div style="padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.05); display: flex; align-items: flex-start; gap: 8px;">
          <span>${icon}</span>
          <div>
            <div style="font-size: 0.85rem;">${this._escapeHtml(m.content)}</div>
            <div style="font-size: 0.7rem; color: var(--text-muted);">${this._getCategoryLabel(m.category)} · ${this._timeAgo(m.createdAt)}</div>
          </div>
        </div>
      `;
    });

    if (memories.length > 8) {
      html += `<br><span style="font-size: 0.78rem; color: var(--text-muted);">Mostrando as 8 mais recentes. Clique em "Memórias" para ver todas.</span>`;
    }

    return html;
  },

  _handleSearchIntent(originalText, normalizedText) {
    const searchKeywords = ['buscar ', 'procurar ', 'encontrar ', 'achar ', 'onde esta ', 'cade '];
    let query = originalText;

    for (const kw of searchKeywords) {
      const idx = normalizedText.indexOf(kw);
      if (idx !== -1) {
        query = originalText.substring(idx + kw.length).trim();
        break;
      }
    }

    if (query.length < 2) {
      return '🔍 O que você gostaria de buscar? Me diga o que está procurando.';
    }

    // Buscar nas memórias
    const memories = Store.haven.getMemories();
    const qLower = query.toLowerCase();
    const found = memories.filter(m => m.content.toLowerCase().includes(qLower));

    if (found.length === 0) {
      return `🔍 Não encontrei nada sobre "<em>${this._escapeHtml(query)}</em>" nas suas memórias. Tente outra busca ou salve essa informação.`;
    }

    let html = `<strong>🔍 Encontrei ${found.length} resultado(s) para "${this._escapeHtml(query)}":</strong><br><br>`;
    found.slice(0, 5).forEach(m => {
      html += `
        <div style="padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
          <div style="font-size: 0.85rem;">${this._getMemoryIcon(m.category)} ${this._escapeHtml(m.content)}</div>
          <div style="font-size: 0.7rem; color: var(--text-muted);">${this._timeAgo(m.createdAt)}</div>
        </div>
      `;
    });

    return html;
  },

  _handleGenericMessage(text, userName) {
    return `
      No momento estou no <strong>modo local</strong>, ${this._escapeHtml(userName)} — sua mensagem já foi salva automaticamente na minha memória, mas para responder perguntas abertas (como clima, dúvidas gerais, ideias ou conversas livres), ative a IA em <strong>⚙️ Configurar IA</strong>.
      <br><br>
      No modo local, você pode usar:<br>
      • 📋 <strong>Resumo do dia</strong> — visão geral completa<br>
      • 🔍 <strong>Buscar</strong> — encontrar nas memórias<br>
      • 💰 <strong>Finanças</strong> — panorama e lançamentos financeiros<br>
      • 🔥 <strong>Hábitos</strong> — status de hoje<br>
      • 🎯 <strong>Metas</strong> — progresso
      <div style="display: flex; gap: 6px; margin-top: 10px;">
        <button class="haven-inline-btn" onclick="Haven.openAISettings()">⚙️ Configurar IA</button>
        <button class="haven-inline-btn secondary" onclick="Haven.quickAction('ajuda')">❓ O que posso fazer</button>
      </div>
    `;
  },

  _saveFromChat() {
    const text = this._pendingSave;
    if (!text) {
      this._addBotMessage('🤔 Não encontrei a mensagem pendente. Diga <em>"Salvar: ..."</em> seguido da informação.');
      return;
    }
    this._pendingSave = null;
    const category = this._detectCategory(text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    Store.haven.addMemory({
      content: text,
      category: category,
      source: 'chat-save'
    });
    this._addBotMessage(`💾 Informação salva com sucesso na categoria <strong>${this._getCategoryLabel(category)}</strong>!`);
  },

  // ============================================
  // RECONHECIMENTO DE VOZ (Web Speech API)
  // ============================================
  _mediaRecorder: null,
  _audioChunks: [],
  _audioStream: null,

  toggleVoice() {
    this._unlockAudio();
    if (this._isListening) {
      this.stopVoice();
    } else {
      this.stopSpeaking();
      this.startVoice();
    }
  },

  startVoice() {
    this._stopWakeWordLoop();
    const hasGroqWhisper = HavenAI.hasGroqKey();
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    // Sempre preferir Groq Whisper (whisper-large-v3) quando houver chave Groq salva — mesmo usando OpenRouter/Meta Muse ou Gemini como IA principal
    if ((hasGroqWhisper || !SpeechRecognition || this._speechNetworkFailed) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && HavenAI.canTranscribeAudio()) {
      this._startAudioRecording();
      return;
    }

    if (!SpeechRecognition || this._speechNetworkFailed) {
      Utils.toast(
        this._speechNetworkFailed
          ? 'Reconhecimento nativo bloqueado pelo navegador. Configure o Groq em ⚙️ para falar por voz.'
          : 'Reconhecimento de voz não suportado neste navegador.',
        'error'
      );
      return;
    }

    this._voiceTranscript = '';
    this._voiceSent = false;

    this._recognition = new SpeechRecognition();
    this._recognition.lang = 'pt-BR';
    this._recognition.interimResults = true;
    this._recognition.continuous = false;
    this._recognition.maxAlternatives = 1;

    this._recognition.onstart = () => {
      this._isListening = true;
      const orb = document.getElementById('haven-mic-orb');
      if (orb) orb.classList.add('is-listening');
      if (typeof HavenOrb !== 'undefined') HavenOrb.setState('listening');
    };

    this._recognition.onresult = (event) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript;
      }
      this._voiceTranscript = full.trim();

      const stateText = document.getElementById('haven-orb-state-text');
      if (stateText && this._voiceTranscript) {
        stateText.textContent = `“${this._voiceTranscript}”`;
      }

      const last = event.results[event.results.length - 1];
      if (last && last.isFinal && this._voiceTranscript && !this._voiceSent) {
        this._voiceSent = true;
        const finalText = this._voiceTranscript;
        this.stopVoice();
        this._sendVoiceTranscript(finalText);
      }
    };

    this._recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      this._voiceSent = true;
      const oldRec = this._recognition;
      this._recognition = null;
      if (oldRec) {
        oldRec.onresult = null;
        oldRec.onerror = null;
        oldRec.onend = null;
        try { oldRec.abort(); } catch (e) { }
      }
      this.stopVoice();

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        Utils.toast('Microfone bloqueado pelo navegador. Ative a IA em ⚙️ para gravar áudio real.', 'error');
      } else if (event.error === 'no-speech') {
        Utils.toast('Nenhuma fala detectada. Tente novamente.', 'warning');
      } else if (event.error === 'audio-capture') {
        Utils.toast('Nenhum microfone encontrado.', 'error');
      } else if (event.error === 'network') {
        this._speechNetworkFailed = true;
        if (HavenAI.canTranscribeAudio() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
          Utils.toast('Usando gravação direta de voz (Whisper)...', 'info');
          this._startAudioRecording();
        } else {
          Utils.toast('Erro de rede no reconhecimento nativo. Ative o Groq em ⚙️ para usar voz via Whisper.', 'error');
        }
      }
    };

    this._recognition.onend = () => {
      if (this._mediaRecorder) return;
      const pending = (this._voiceTranscript || '').trim();
      const alreadySent = this._voiceSent;
      this._recognition = null;
      this.stopVoice();
      if (!alreadySent && pending) {
        this._voiceSent = true;
        this._sendVoiceTranscript(pending);
      }
    };

    try {
      this._recognition.start();
    } catch (e) {
      Utils.toast('Erro ao iniciar reconhecimento de voz.', 'error');
    }
  },

  async _startAudioRecording() {
    const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    try {
      const audioConstraints = isIOS
        ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        : { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      this._audioStream = stream;
      this._audioChunks = [];

      const mimeTypes = isIOS
        ? ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm']
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const chosenMime = mimeTypes.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      let recorder;
      try {
        recorder = (!isIOS && chosenMime)
          ? new MediaRecorder(stream, { mimeType: chosenMime, audioBitsPerSecond: 128000 })
          : (chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream));
      } catch (e) {
        recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      }
      this._mediaRecorder = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this._audioChunks.push(e.data);
      };

      recorder.onerror = (e) => {
        console.warn('[Haven MediaRecorder error]', e);
      };

      recorder.onstop = () => {
        const chunks = this._audioChunks.slice();
        const mime = recorder.mimeType || chosenMime || (isIOS ? 'audio/mp4' : 'audio/webm');
        this._cleanupAudioStream();
        if (!chunks.length) {
          Utils.toast('Nenhum áudio captado — tente falar mais perto do microfone.', 'warning');
          return;
        }
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 400) {
          Utils.toast('Áudio muito curto — fale por pelo menos 1 segundo.', 'warning');
          return;
        }
        this._processAudioBlob(blob, mime);
      };

      // No iPhone/iOS Safari, start() sem timeslice gera MP4/M4A íntegro sem corromper fragmentos
      if (isIOS) {
        recorder.start();
      } else {
        recorder.start(250);
      }
      this._isListening = true;
      const orb = document.getElementById('haven-mic-orb');
      if (orb) orb.classList.add('is-listening');
      if (typeof HavenOrb !== 'undefined') HavenOrb.setState('listening');
      const stateText = document.getElementById('haven-orb-state-text');
      if (stateText) {
        stateText.textContent = isIOS
          ? 'Gravando no iPhone... toque na Orb para enviar'
          : 'Ouvindo... fale agora (ou toque para enviar)';
      }

      if (isIOS) {
        // No iOS WebKit, AudioContext paralelo ao MediaRecorder degrada/corta o áudio gravado; usa apenas limite de segurança de 30s
        this._vadTimer = setTimeout(() => {
          if (this._isListening) this.stopVoice();
        }, 30000);
        return;
      }

      // Detecção automática de fim de fala (silêncio após falar) para não exigir 2º toque
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          this._vadCtx = ctx;
          const data = new Uint8Array(analyser.fftSize);
          let hasSpoken = false;
          let lastVoiceTs = Date.now();
          let noiseFloor = 0.012;
          let calibSamples = 0;
          const startTs = Date.now();

          this._vadTimer = setInterval(() => {
            if (!this._isListening || !this._mediaRecorder || this._mediaRecorder.state !== 'recording') return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            const now = Date.now();
            // Calibra o ruído ambiente do microfone do PC nos primeiros 300ms
            if (calibSamples < 2) {
              noiseFloor = calibSamples === 0 ? rms : (noiseFloor + rms) / 2;
              calibSamples++;
              return;
            }
            const threshold = Math.max(0.016, Math.min(0.06, noiseFloor * 2.4));
            if (rms > threshold) {
              hasSpoken = true;
              lastVoiceTs = now;
            }
            if ((hasSpoken && now - lastVoiceTs > 2400) || (now - startTs > 30000)) {
              this.stopVoice();
            }
          }, 150);
        }
      } catch (e) { }
    } catch (err) {
      this._cleanupAudioStream();
      this._isListening = false;
      Utils.toast('Permissão de microfone negada no aparelho.', 'error');
    }
  },

  _cleanupAudioStream() {
    if (this._vadTimer) {
      clearInterval(this._vadTimer);
      this._vadTimer = null;
    }
    if (this._vadCtx) {
      try { this._vadCtx.close(); } catch (e) { }
      this._vadCtx = null;
    }
    if (this._audioStream) {
      this._audioStream.getTracks().forEach(t => t.stop());
      this._audioStream = null;
    }
    this._mediaRecorder = null;
  },

  _processAudioBlob(blob, mimeType) {
    if (this._isProcessing) return;
    const aiCfg = Store.haven.getAIConfig();
    const meta = HavenAI.getProviderMeta(aiCfg.provider);

    if (HavenAI.hasGroqKey()) {
      this._isProcessing = true;
      this._showTypingIndicator();
      if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');
      const stateText = document.getElementById('haven-orb-state-text');
      if (stateText) stateText.textContent = 'Transcrevendo áudio...';

      HavenAI.transcribeAudioGroq(blob, mimeType)
        .then(transcript => {
          this._removeTypingIndicator();
          this._isProcessing = false;
          if (!transcript) {
            if (typeof HavenOrb !== 'undefined') HavenOrb.setState('idle');
            Utils.toast('Não entendi o áudio — tente falar novamente.', 'warning');
            return;
          }
          this._sendVoiceTranscript(transcript);
        })
        .catch(err => {
          this._removeTypingIndicator();
          this._isProcessing = false;
          if (typeof HavenOrb !== 'undefined') HavenOrb.setState('idle');
          Utils.toast(HavenAI.friendlyError(err), 'error');
        });
      return;
    }

    if (meta.id !== 'gemini') {
      Utils.toast('Para transcrição de voz por gravação, selecione Groq ou Gemini em ⚙️.', 'warning');
      if (typeof HavenOrb !== 'undefined') HavenOrb.setState('idle');
      return;
    }

    this._isProcessing = true;
    this._addUserMessage('🎤 Mensagem de voz');
    this._showTypingIndicator();
    if (typeof HavenOrb !== 'undefined') HavenOrb.setState('thinking');

    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      if (!base64) {
        this._removeTypingIndicator();
        this._isProcessing = false;
        if (typeof HavenOrb !== 'undefined') HavenOrb.setState('idle');
        return;
      }
      let cleanMime = (mimeType || 'audio/mp4').split(';')[0].trim().toLowerCase();
      if (!cleanMime || cleanMime === 'video/mp4') cleanMime = 'audio/mp4';
      HavenAI.ask('Ouça o áudio do usuário em português e responda naturalmente.', '', {
        inlineData: { mimeType: cleanMime, data: base64 }
      })
        .then(html => {
          this._removeTypingIndicator();
          this._addBotMessage(html, 'ai');
          this._isProcessing = false;
          this._refreshAIStatus();
          const voiceCfg = Store.haven.getVoiceConfig();
          if (voiceCfg.autoSpeak !== false) {
            this.speak(this._chatHistory.length - 1);
          } else if (typeof HavenOrb !== 'undefined') {
            HavenOrb.setState('idle');
          }
        })
        .catch(err => {
          this._removeTypingIndicator();
          this._addBotMessage(this._aiNotice(HavenAI.friendlyError(err)), 'local');
          this._isProcessing = false;
          this._refreshAIStatus();
          if (typeof HavenOrb !== 'undefined') HavenOrb.setState('idle');
        });
    };
    reader.readAsDataURL(blob);
  },

  stopVoice() {
    this._isListening = false;

    if (this._mediaRecorder && this._mediaRecorder.state !== 'inactive') {
      try { this._mediaRecorder.stop(); } catch (e) { this._cleanupAudioStream(); }
    }
    if (this._recognition) {
      const rec = this._recognition;
      this._recognition = null;
      try { rec.stop(); } catch (e) { }
    }

    const orb = document.getElementById('haven-mic-orb');
    if (orb) orb.classList.remove('is-listening');

    if (typeof HavenOrb !== 'undefined' && !this._isProcessing) HavenOrb.setState('idle');
  },

  // ============================================
  // MICROFONE NATIVO CONTÍNUO (WAKE-WORD) & DOCK GLOBAL
  // ============================================
  WAKE_STORAGE_KEY: 'korhaven_haven_wakeword_v1',
  _wakeRec: null,
  _wakeActive: false,
  _wakeRestartTimer: null,
  _wakeCooldownUntil: 0,

  getWakeStatusLabel() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return 'Sem suporte';
    if (!this.isWakeWordEnabled()) return 'Off';
    if (this._wakeNetworkBlocked) return 'Bloqueado (rede)';
    if (this._wakeNeedsGesture) return 'Toque p/ armar';
    return this._wakeActive ? 'Ouvindo' : 'Pronto';
  },

  isWakeWordEnabled() {
    try {
      const v = localStorage.getItem(this.WAKE_STORAGE_KEY);
      return v === null ? true : v === '1';
    } catch (e) { return true; }
  },

  toggleWakeWord(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !this.isWakeWordEnabled();
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (next && !SpeechRecognition) {
      Utils.toast('Microfone nativo contínuo não é suportado neste navegador.', 'warning');
      return;
    }
    try { localStorage.setItem(this.WAKE_STORAGE_KEY, next ? '1' : '0'); } catch (e) { }
    if (next) {
      this._startWakeWordLoop();
      Utils.toast('Escuta contínua ativada! Diga "Haven..." em qualquer tela.', 'success');
    } else {
      this._stopWakeWordLoop();
      Utils.toast('Escuta contínua desativada.', 'info');
    }
    this.syncGlobalDock();
    const pill = document.getElementById('haven-menu-wake-pill');
    if (pill) {
      const isLive = next && !this._wakeNetworkBlocked && !this._wakeNeedsGesture;
      pill.classList.toggle('on', isLive);
      pill.textContent = this.getWakeStatusLabel();
    }
  },

  _playWakeChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.06, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.15);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) { } }, 400);
    } catch (e) { }
  },

  _startWakeWordLoop() {
    if (!this.isWakeWordEnabled() || this._wakeActive || this._isListening || this._isProcessing) return;
    if (typeof HavenOrb !== 'undefined' && HavenOrb._state === 'speaking') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    try {
      const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
      const rec = new SpeechRecognition();
      rec.lang = 'pt-BR';
      rec.continuous = !isIOS;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      this._wakeRec = rec;
      this._wakeActive = true;
      this._wakeHadError = false;

      rec.onresult = (event) => {
        if (Date.now() < this._wakeCooldownUntil || this._isListening || this._isProcessing) return;
        let transcript = '';
        let isFinal = false;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript + ' ';
          if (event.results[i].isFinal) isFinal = true;
        }
        const raw = transcript.trim();
        if (!raw) return;
        const normRaw = this._norm(raw);

        // Se o Haven já está aberto em outra tela, aceita "dispensar" / "pode sair" / "tchau" direto sem precisar repetir o nome
        if (this._globalDockVisible && /\b(pode sair|sai dai|sair|dispensar|dispensa|tchau|fechar|encerrar)\b/i.test(normRaw)) {
          this._wakeCooldownUntil = Date.now() + 2000;
          this.dismissGlobalReply();
          return;
        }

        const wakeMatch = normRaw.match(/\b(?:ei\s+|oi\s+|ok\s+|okay\s+|hey\s+|fala\s+|eae\s+|salve\s+)?(?:haven|raven|ravem|revem|reven|reiven|reivem|raiven|raivem|haiven|heiven|eiven|havin|heaven|aven|ravel|harv|harvey|javi|havi|ravi|reive|rave|kevin|even|evem)\b[,:.!?]?\s*(.*)$/i);
        if (!wakeMatch && !this._wakeCapturing) return;

        // Mostra a bolinha imediatamente ao reconhecer o chamado (sem matar o _wakeRec!)
        if (!this._globalDockVisible) {
          this._globalDockVisible = true;
          this.syncGlobalDock();
          this._playWakeChime();
        }
        const dockEl = document.getElementById('haven-global-dock');
        if (dockEl) dockEl.setAttribute('data-state', 'listening');
        this._wakeCapturing = true;

        const cmdPart = wakeMatch ? (wakeMatch[1] || '').trim() : raw;
        if (cmdPart) {
          this._wakeCommandBuffer = cmdPart;
        }
        const fullCmd = (this._wakeCommandBuffer || '').trim();
        clearTimeout(this._wakeDebounceTimer);
        const dispatchWake = () => {
          this._wakeCapturing = false;
          this._wakeCommandBuffer = '';
          if (Date.now() < this._wakeCooldownUntil || this._isListening || this._isProcessing) return;
          this._wakeCooldownUntil = Date.now() + 2500;
          this._stopWakeWordLoop();
          if (fullCmd.length >= 4) {
            if (/\b(pode sair|sai|sair|dispensar|dispensa|tchau|fechar|encerrar)\b/i.test(this._norm(fullCmd))) {
              this.dismissGlobalReply();
              return;
            }
            const cleanCmd = this._normalizeVoiceTranscript(fullCmd);
            this._addUserMessage(cleanCmd);
            this._processMessage(cleanCmd, true);
          } else {
            this.startVoice();
          }
        };

        // Espera o usuário terminar de falar de verdade (sem interromper no meio da frase)
        const waitMs = isFinal ? 950 : (fullCmd.length >= 4 ? 1750 : 1600);
        this._wakeDebounceTimer = setTimeout(dispatchWake, waitMs);
      };

      rec.onstart = () => {
        this._wakeHadError = false;
        this._wakeNetworkBlocked = false;
        if (typeof KorhavenLogs !== 'undefined') KorhavenLogs.info('ai', `[WakeWord] Escuta contínua ativa (continuous=${rec.continuous})`);
      };

      rec.onerror = (e) => {
        this._wakeHadError = true;
        if (typeof KorhavenLogs !== 'undefined') KorhavenLogs.error('ai', `[WakeWord] Erro: ${e?.error || 'desconhecido'}`, { message: e?.message || '' });
        if (e?.error === 'not-allowed' || e?.error === 'service-not-allowed') {
          this._wakeNeedsGesture = true;
          this._stopWakeWordLoop();
          this.syncGlobalDock();
        } else if (e?.error === 'network') {
          this._wakeNetworkBlocked = true;
          this._stopWakeWordLoop();
          this.syncGlobalDock();
        }
      };

      rec.onend = () => {
        this._wakeRec = null;
        this._wakeActive = false;
        if (this.isWakeWordEnabled() && !this._wakeNeedsGesture && !this._wakeNetworkBlocked && !this._isListening && !this._isProcessing && (!HavenOrb || HavenOrb._state !== 'speaking')) {
          clearTimeout(this._wakeRestartTimer);
          const delay = this._wakeHadError ? 900 : 220;
          this._wakeRestartTimer = setTimeout(() => this._startWakeWordLoop(), delay);
        }
      };

      this._wakeNeedsGesture = false;
      rec.start();
      this.syncGlobalDock();
    } catch (e) {
      this._wakeActive = false;
      this._wakeRec = null;
      this._wakeNeedsGesture = true;
      if (typeof KorhavenLogs !== 'undefined') KorhavenLogs.warn('ai', `[WakeWord] Falha ao iniciar: ${e?.message || e}`);
    }
  },

  _stopWakeWordLoop() {
    clearTimeout(this._wakeRestartTimer);
    clearTimeout(this._wakeDebounceTimer);
    this._wakeRestartTimer = null;
    this._wakeDebounceTimer = null;
    this._wakeCapturing = false;
    this._wakeCommandBuffer = '';
    this._wakeActive = false;
    if (this._wakeRec) {
      const r = this._wakeRec;
      this._wakeRec = null;
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      try { r.stop(); } catch (e) { }
    }
  },

  _globalDockVisible: false,

  mountGlobalDock() {
    if (document.getElementById('haven-global-dock')) {
      this.syncGlobalDock();
      return;
    }
    const dock = document.createElement('div');
    dock.id = 'haven-global-dock';
    dock.className = 'haven-global-dock is-hidden';
    dock.setAttribute('data-state', 'idle');
    dock.innerHTML = `
      <div class="haven-gd-reply" id="haven-gd-reply" style="display:none;"></div>
      <button type="button" class="haven-gd-orb" id="haven-gd-orb" onclick="Haven.toggleVoice()" title="Toque para falar com o Haven" aria-label="Falar com o Haven">${HavenOrb.renderMarkup('haven-dock', 'mini')}</button>
    `;
    document.body.appendChild(dock);
    if (!document.getElementById('haven-edge-trigger')) {
      const edge = document.createElement('button');
      edge.id = 'haven-edge-trigger';
      edge.type = 'button';
      edge.className = 'haven-edge-trigger';
      edge.title = 'Chamar o Haven';
      edge.setAttribute('aria-label', 'Chamar o Haven');
      edge.onclick = () => {
        this._globalDockVisible = true;
        this.syncGlobalDock();
        this.startVoice();
      };
      document.body.appendChild(edge);
    }
    this.syncGlobalDock();
    if (this.isWakeWordEnabled()) {
      setTimeout(() => this._startWakeWordLoop(), 600);
      if (!this._wakeGestureBound) {
        this._wakeGestureBound = true;
        const arm = () => {
          if (this.isWakeWordEnabled() && !this._wakeActive && !this._wakeNetworkBlocked && !this._isListening && !this._isProcessing) {
            // Chamada síncrona dentro do toque para satisfazer o Safari/iOS WebKit
            this._startWakeWordLoop();
          }
        };
        document.addEventListener('touchstart', arm, { passive: true });
        document.addEventListener('pointerdown', arm, { passive: true });
        document.addEventListener('keydown', (ev) => {
          // Atalho universal no Desktop: Ctrl + Shift + H (não conflita com o Alt+Espaço do Windows)
          if (ev && ev.ctrlKey && ev.shiftKey && (ev.key === 'H' || ev.key === 'h')) {
            ev.preventDefault();
            if (typeof App !== 'undefined' && App.currentPage !== 'haven') {
              if (this._globalDockVisible && !this._isListening) {
                this.dismissGlobalReply();
              } else {
                this._globalDockVisible = true;
                this.syncGlobalDock();
                this.toggleVoice();
              }
            } else {
              this.toggleVoice();
            }
            return;
          }
          arm();
        });
      }
    }
  },

  syncGlobalDock(currentPage = (typeof App !== 'undefined' ? App.currentPage : '')) {
    const dock = document.getElementById('haven-global-dock');
    const edge = document.getElementById('haven-edge-trigger');
    const activeState = typeof HavenOrb !== 'undefined' && HavenOrb._state && HavenOrb._state !== 'idle';
    const shouldShow = currentPage !== 'haven' && (this._globalDockVisible || activeState || this._isListening || this._isProcessing);
    if (dock) {
      dock.classList.toggle('is-hidden', !shouldShow);
    }
    if (edge) {
      edge.classList.toggle('is-hidden', currentPage === 'haven' || shouldShow);
    }
    const pill = document.getElementById('haven-menu-wake-pill');
    if (pill) {
      const isLive = this.isWakeWordEnabled() && !this._wakeNetworkBlocked && !this._wakeNeedsGesture;
      pill.classList.toggle('on', isLive);
      pill.textContent = this.getWakeStatusLabel();
    }
  },

  _showGlobalReply(html) {
    const box = document.getElementById('haven-gd-reply');
    if (!box) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = String(html || '');
    tmp.querySelectorAll('button, .haven-ai-notice').forEach(el => el.remove());
    const cleanTxt = (tmp.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    if (!cleanTxt) return;
    this._globalDockVisible = true;
    box.innerHTML = `
      <div class="haven-gd-reply-head">
        <span>Haven</span>
        <div class="haven-gd-reply-actions">
          <button type="button" class="haven-gd-reply-btn" onclick="Haven.dismissGlobalReply(); if (typeof App !== 'undefined') App.navigate('haven');">Abrir</button>
          <button type="button" class="haven-gd-reply-btn" onclick="Haven.dismissGlobalReply()">Dispensar ×</button>
        </div>
      </div>
      <div>${this._escapeHtml(cleanTxt)}${cleanTxt.length >= 260 ? '...' : ''}</div>
    `;
    box.style.display = 'block';
    this.syncGlobalDock();
  },

  dismissGlobalReply() {
    this._globalDockVisible = false;
    const box = document.getElementById('haven-gd-reply');
    if (box) box.style.display = 'none';
    if (this._isListening) this.stopVoice();
    if (typeof HavenOrb !== 'undefined' && HavenOrb._state === 'speaking') {
      this.stopSpeaking();
    }
    this.syncGlobalDock();
  },

  // ============================================
  // ATALHOS RÁPIDOS
  // ============================================
  quickAction(action) {
    if (action === 'briefing') {
      const promptText = 'Faça meu Briefing Diário completo com base nos meus hábitos pendentes, foco de hoje, metas e finanças, destacando a principal prioridade agora.';
      this._addUserMessage('Briefing do dia');
      if (HavenAI.isReady()) {
        this._processMessage(promptText);
      } else {
        this._forceLocalOnce = true;
        this._processMessage('Me dê o resumo completo do dia');
      }
      return;
    }

    const actions = {
      resumo: 'Me dê o resumo completo do dia',
      planejar: 'Me ajude a planejar meu dia com base nos meus dados',
      tarefas: 'Quais são minhas tarefas e anotações pendentes?',
      financas: 'Como estão minhas finanças este mês?',
      habitos: 'Como estão meus hábitos hoje?',
      metas: 'Qual o progresso das minhas metas?',
      salvar: '',
      ajuda: 'O que você pode fazer por mim?'
    };

    const text = actions[action];
    if (action === 'salvar') {
      const input = document.getElementById('haven-text-input');
      if (input) {
        input.value = 'Salvar: ';
        input.focus();
        this.autoResizeInput();
      }
      return;
    }

    if (text) {
      if (['resumo', 'financas', 'habitos', 'metas'].includes(action)) {
        this._forceLocalOnce = true;
      }
      this._addUserMessage(text);
      this._processMessage(text);
    }
  },

  // ============================================
  // RESUMO DIÁRIO INTELIGENTE
  // ============================================
  _generateDailySummary() {
    const parts = [];
    const today = Utils.today();

    // Hábitos
    const habits = Store.habits ? Store.habits.getAll() : [];
    if (habits.length > 0) {
      const completedToday = habits.filter(h => h.checks && h.checks[today]).length;
      const pct = Math.round((completedToday / habits.length) * 100);
      parts.push(`
        <div class="haven-summary-item">
          <span class="haven-summary-icon">🔥</span>
          <div>
            <div class="haven-summary-item-title">Hábitos</div>
            <div class="haven-summary-item-value">${completedToday}/${habits.length} completados (${pct}%)</div>
          </div>
        </div>
      `);
    }

    // Finanças do mês
    const transactions = Store.finances ? Store.finances.getTransactions() : [];
    if (transactions.length > 0) {
      const thisMonth = transactions.filter(t => {
        const d = new Date(t.date);
        const now = new Date();
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const income = thisMonth.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
      const expense = thisMonth.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
      parts.push(`
        <div class="haven-summary-item">
          <span class="haven-summary-icon">💰</span>
          <div>
            <div class="haven-summary-item-title">Finanças do Mês</div>
            <div class="haven-summary-item-value" style="color: ${income - expense >= 0 ? '#34d399' : '#f87171'};">Saldo: R$ ${(income - expense).toFixed(2)}</div>
          </div>
        </div>
      `);
    }

    // Investimentos & Empréstimos + Cofrinhos & Dívidas (snapshot unificado e fiel ao módulo Finanças)
    const finSnap = HavenAI._getAccurateFinancesSnapshot();
    if (finSnap.investLine) lines.push(finSnap.investLine);
    if (finSnap.loansLine) lines.push(finSnap.loansLine);
    if (finSnap.goalsLine) lines.push(finSnap.goalsLine);
    if (finSnap.debtsLine) lines.push(finSnap.debtsLine);

    // Conquistas
    const achievements = Store.achievements ? Store.achievements.getAll() : [];
    if (achievements.length > 0) {
      lines.push(`CONQUISTAS: ${achievements.slice(0, 8).map(a => a.title || a.name).join('; ')}`);
    }

    // Metas
    const goals = Store.goals ? Store.goals.getAll() : [];
    if (goals.length > 0) {
      const avgProgress = Math.round(goals.reduce((s, g) => s + (g.progress || 0), 0) / goals.length);
      parts.push(`
        <div class="haven-summary-item">
          <span class="haven-summary-icon">🎯</span>
          <div>
            <div class="haven-summary-item-title">Metas (${goals.length})</div>
            <div class="haven-summary-item-value">Progresso médio: ${avgProgress}%</div>
          </div>
        </div>
      `);
    }

    // Anotações ativas
    const notes = Store.notes ? Store.notes.getAll() : [];
    const activeNotes = notes.filter(n => !n.expired);
    if (activeNotes.length > 0) {
      const important = activeNotes.filter(n => n.importance === 'super' || n.importance === 'importante');
      parts.push(`
        <div class="haven-summary-item">
          <span class="haven-summary-icon">📝</span>
          <div>
            <div class="haven-summary-item-title">Anotações Ativas</div>
            <div class="haven-summary-item-value">${activeNotes.length} ativas${important.length > 0 ? `, <span style="color: #f87171;">${important.length} importante(s)!</span>` : ''}</div>
          </div>
        </div>
      `);
    }

    // Memórias recentes
    const memories = Store.haven.getMemories();
    if (memories.length > 0) {
      const recentCount = memories.filter(m => {
        const diff = Date.now() - new Date(m.createdAt).getTime();
        return diff < 24 * 60 * 60 * 1000; // últimas 24h
      }).length;
      if (recentCount > 0) {
        parts.push(`
          <div class="haven-summary-item">
            <span class="haven-summary-icon">🧠</span>
            <div>
              <div class="haven-summary-item-title">Memórias</div>
              <div class="haven-summary-item-value">${recentCount} nova(s) nas últimas 24h</div>
            </div>
          </div>
        `);
      }
    }

    if (parts.length === 0) {
      parts.push(`
        <div class="haven-summary-item">
          <span class="haven-summary-icon">✨</span>
          <div>
            <div class="haven-summary-item-title">Tudo limpo!</div>
            <div class="haven-summary-item-value">Nenhuma pendência ou informação registrada. Comece adicionando dados ao dashboard.</div>
          </div>
        </div>
      `);
    }

    return `<div class="haven-summary-grid">${parts.join('')}</div>`;
  },

  toggleSummary() {
    const body = document.getElementById('haven-summary-body');
    const btn = document.getElementById('haven-toggle-summary-btn');
    if (!body) return;

    body.classList.toggle('collapsed');
    if (btn) {
      btn.style.transform = body.classList.contains('collapsed') ? 'rotate(180deg)' : '';
    }
  },

  // ============================================
  // MODAL DE MEMÓRIAS
  // ============================================
  _getInteractionSec() {
    try {
      return Math.max(0, parseInt(localStorage.getItem('korhaven_haven_interaction_sec') || '0', 10) || 0);
    } catch (_) {
      return 0;
    }
  },

  _addInteractionSec(sec) {
    try {
      const cur = this._getInteractionSec();
      localStorage.setItem('korhaven_haven_interaction_sec', String(cur + Math.max(0, Math.round(sec))));
    } catch (_) { }
  },

  _getIntelligenceStats() {
    const memories = Store.haven.getMemories();
    const habits = Store.habits ? Store.habits.getAll() : [];
    const notes = Store.notes ? Store.notes.getAll() : [];
    const goals = Store.goals ? Store.goals.getAll() : [];
    const txs = Store.finances ? Store.finances.getTransactions() : [];
    const chatMsgs = (Store.haven.getAllChatMessages ? Store.haven.getAllChatMessages() : Store.haven.getChatHistory()).filter(m => m.role === 'user').length;
    const interactionSec = this._getInteractionSec();

    const memByCat = (cat) => memories.filter(m => m.category === cat).length;
    const habitChecks = habits.reduce((s, h) => s + (h.checks ? Object.keys(h.checks).length : 0), 0);
    const avgGoalProg = goals.length > 0
      ? goals.reduce((s, g) => s + (Number(g.progress) || 0), 0) / goals.length
      : 0;

    // Maturidade individual por região do cérebro [Finanças, Hábitos, Metas, Notas, Memórias, IA/Conversas]
    const clamp01 = (v) => Math.max(0.08, Math.min(1, v));
    const regionMaturity = [
      clamp01(0.08 + txs.length * 0.045 + memByCat('finance') * 0.16),
      clamp01(0.08 + habits.length * 0.13 + habitChecks * 0.025 + memByCat('health') * 0.16),
      clamp01(0.08 + goals.length * 0.20 + avgGoalProg * 0.004),
      clamp01(0.08 + notes.length * 0.11 + (memByCat('work') + memByCat('study')) * 0.15),
      clamp01(0.08 + memories.length * 0.085),
      clamp01(0.08 + chatMsgs * 0.045 + (memByCat('personal') + memByCat('general') + memByCat('idea')) * 0.10)
    ];

    const timeScore = Math.min(320, Math.floor(interactionSec / 15));
    const score =
      timeScore +
      memories.length * 10 +
      Math.min(chatMsgs, 80) * 3 +
      habits.length * 5 +
      Math.min(habitChecks, 40) +
      notes.length * 4 +
      goals.length * 6 +
      Math.min(txs.length, 40) * 2;

    const levels = [
      { min: 0, level: 1, title: 'Despertando', next: 60 },
      { min: 60, level: 2, title: 'Aprendendo', next: 150 },
      { min: 150, level: 3, title: 'Conectado', next: 300 },
      { min: 300, level: 4, title: 'Sinapse Avançada', next: 520 },
      { min: 520, level: 5, title: 'Mente Plena', next: 850 }
    ];
    let cur = levels[0];
    for (const l of levels) { if (score >= l.min) cur = l; }
    const pct = cur.level >= 5 ? 100 : Math.min(100, Math.round(((score - cur.min) / (cur.next - cur.min)) * 100));
    const overallRatio = Math.min(1, score / 650);
    const synapses = 24 + memories.length * 14 + Math.min(chatMsgs, 80) * 3 + habits.length * 5 + notes.length * 3 + Math.min(txs.length, 40) * 2;
    return { memories, score, level: cur.level, title: cur.title, pct, synapses, chatMsgs, overallRatio, regionMaturity };
  },

  syncBrainDatabase() {
    const memories = Store.haven.getMemories();
    const chats = Store.haven.getChats ? Store.haven.getChats() : [];
    const chat = Store.haven.getAllChatMessages ? Store.haven.getAllChatMessages() : Store.haven.getChatHistory();
    const userMsgs = chat.filter(m => m.role === 'user');
    const habits = Store.habits ? Store.habits.getAll() : [];
    const goals = Store.goals ? Store.goals.getAll() : [];
    const notes = Store.notes ? Store.notes.getAll().filter(n => !n.expired) : [];
    const txs = Store.finances ? Store.finances.getTransactions() : [];

    const today = Utils.today();
    const doneToday = habits.filter(h => h.checks && h.checks[today]).length;
    const totalInc = txs.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
    const totalExp = txs.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
    const avgGoal = goals.length ? Math.round(goals.reduce((s, g) => s + (Number(g.progress) || 0), 0) / goals.length) : 0;

    const totalItems = txs.length + habits.length + goals.length + notes.length + userMsgs.length + memories.length;
    const finPct = totalInc > 0
      ? Math.max(0, Math.min(100, Math.round(((totalInc - totalExp) / totalInc) * 100)))
      : 0;
    const habPct = habits.length > 0 ? Math.round((doneToday / habits.length) * 100) : 0;
    const goalPct = avgGoal;
    const notePct = notes.length > 0 ? Math.min(100, notes.length * 10) : 0;
    const memPct = memories.length > 0 ? Math.min(100, memories.length * 10) : 0;
    const chatPct = userMsgs.length > 0 ? Math.min(100, userMsgs.length * 5) : 0;

    const categories = {
      finances: { label: '💰 Finanças', count: txs.length, pct: finPct, summary: `Saldo R$ ${(totalInc - totalExp).toFixed(2)} · ${txs.length} mov.` },
      habits: { label: '🔥 Hábitos', count: habits.length, pct: habPct, summary: `${doneToday}/${habits.length} concluídos hoje` },
      goals: { label: '🎯 Metas', count: goals.length, pct: goalPct, summary: `${goals.length} ativa(s) · média ${avgGoal}%` },
      notes: { label: '📝 Anotações', count: notes.length, pct: notePct, summary: `${notes.length} registro(s) ativo(s)` },
      chats: { label: '💬 Conversas', count: userMsgs.length, pct: chatPct, summary: `${chats.length} chat(s) · ${userMsgs.length} msg(s) · ${Math.floor(this._getInteractionSec() / 60)}m` },
      memories: { label: '🧠 Memórias', count: memories.length, pct: memPct, summary: `${memories.length} fato(s) salvo(s)` }
    };
    return Store.haven.syncBrainDB({ totalItems, categories });
  },

  openDatabaseVault() {
    const existing = document.getElementById('haven-vault-screen');
    if (existing) existing.remove();
    if (typeof HavenBrain !== 'undefined') HavenBrain.stop();

    const db = this.syncBrainDatabase();
    const stats = this._getIntelligenceStats();
    const memories = stats.memories;
    const catEntries = [
      { ...db.categories.finances },
      { ...db.categories.habits },
      { ...db.categories.goals },
      { ...db.categories.notes },
      { ...db.categories.memories },
      { ...db.categories.chats }
    ];

    const vault = document.createElement('div');
    vault.id = 'haven-vault-screen';
    vault.className = 'haven-vault-screen';
    vault.innerHTML = `
      <canvas id="haven-vault-canvas" class="haven-vault-canvas"></canvas>
      <div class="haven-vault-ui">
        <div class="haven-brain-topbar">
          <div class="haven-brain-brand">
            <span class="haven-brain-badge">Banco de Dados · ${db.totalItems} registros</span>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button type="button" class="haven-top-btn" onclick="Haven.toggleVaultMemories()" style="padding: 6px 12px; font-size: 0.8rem;">Dados da Mente (${memories.length})</button>
            <button type="button" class="haven-top-btn" onclick="Haven.closeDatabaseVault()" style="padding: 6px 12px; font-size: 0.8rem;">Voltar</button>
          </div>
        </div>

        <div class="haven-vault-panel" id="haven-vault-panel" style="display: none;">
          <div class="haven-brain-list">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-size:0.75rem; font-weight:700; color:#c4b5fd; text-transform:uppercase; letter-spacing:0.6px;">Dados da Mente (${memories.length})</span>
              ${memories.length > 0 ? `<button type="button" class="btn btn-ghost sm" onclick="Haven.clearAllMemories(); Haven.openDatabaseVault();" style="font-size:0.72rem; color:#f87171;">Apagar todas</button>` : ''}
            </div>
            ${memories.length === 0
        ? `<div style="text-align:center; padding: 14px; color: #94a3b8; font-size:0.84rem;">Nenhuma memória guardada ainda. Converse com o Haven para alimentar a mente.</div>`
        : memories.slice().reverse().map(m => `
                  <div class="haven-brain-mem-card">
                    <span style="font-size: 1.05rem; flex-shrink: 0;">${this._getMemoryIcon(m.category)}</span>
                    <div style="flex: 1; min-width: 0;">
                      <div style="font-size: 0.86rem; color: #f1f5f9; word-break: break-word;">${this._escapeHtml(m.content)}</div>
                      <div style="font-size: 0.7rem; color: #94a3b8; margin-top: 2px;">
                        <span style="color: #c084fc;">${this._getCategoryLabel(m.category)}</span> · ${this._timeAgo(m.createdAt)}
                      </div>
                    </div>
                    <button type="button" class="btn btn-ghost sm" onclick="Haven.recallMemory('${m.id}')" title="Lembrar no chat" style="color: #93c5fd; padding: 4px 6px; font-size:0.75rem;">💬</button>
                    <button type="button" class="btn btn-ghost sm" onclick="Haven.deleteMemory('${m.id}'); Haven.openDatabaseVault();" title="Apagar" style="color: #94a3b8; padding: 4px;">🗑️</button>
                  </div>
                `).join('')
      }
          </div>
        </div>

        <div class="haven-vault-grid" role="region" aria-label="Resumo do Banco de Dados">
          ${catEntries.map(c => {
        const pct = Math.max(0, Math.min(100, c.pct));
        const shortName = c.label.replace(/^[^\p{L}\p{N}]+\s*/u, '');
        return `
            <div class="haven-vault-cat" title="${this._escapeHtml(shortName)} · ${this._escapeHtml(c.summary)} (${c.count} reg.)">
              <div class="haven-vault-cat-head">
                <span class="haven-vault-cat-name">${shortName}</span>
                <span class="haven-vault-cat-pct">${pct}%</span>
              </div>
              <div class="haven-vault-line">
                <div class="haven-vault-line-fill" style="width:${pct}%;"></div>
              </div>
              <div class="haven-vault-cat-val">${c.summary}</div>
            </div>
          `;
      }).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(vault);
    requestAnimationFrame(() => vault.classList.add('active'));
    if (typeof HavenVaultAnim !== 'undefined') {
      HavenVaultAnim.init('haven-vault-canvas');
    }
  },

  toggleVaultMemories() {
    const panel = document.getElementById('haven-vault-panel');
    if (!panel) return;
    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
  },

  recallMemory(id) {
    const mem = Store.haven.getMemories().find(m => m.id === id);
    if (!mem) return;
    this.closeDatabaseVault();
    this.closeMemories();
    this._addBotMessage(`🧠 <strong>Lembrando da memória:</strong><br>${this._escapeHtml(mem.content)} <span style="opacity:0.7; font-size:0.8em;">(${this._timeAgo(mem.createdAt)})</span>`, 'local');
    Utils.toast('🧠 Memória trazida para a conversa!', 'info');
  },

  closeDatabaseVault() {
    if (typeof HavenVaultAnim !== 'undefined') HavenVaultAnim.stop();
    const vault = document.getElementById('haven-vault-screen');
    if (vault) {
      vault.classList.remove('active');
      setTimeout(() => vault.remove(), 220);
    }
    if (typeof HavenBrain !== 'undefined' && document.getElementById('haven-memory-screen')) {
      HavenBrain.resume();
    }
  },

  openMemories() {
    const existing = document.getElementById('haven-memory-screen');
    if (existing) existing.remove();

    const db = this.syncBrainDatabase();
    const stats = this._getIntelligenceStats();
    const memories = stats.memories;
    const hudCats = [
      { name: 'Finanças', pct: db.categories.finances.pct || 0, val: db.categories.finances.count },
      { name: 'Hábitos', pct: db.categories.habits.pct || 0, val: db.categories.habits.count },
      { name: 'Metas', pct: db.categories.goals.pct || 0, val: db.categories.goals.count },
      { name: 'Notas', pct: db.categories.notes.pct || 0, val: db.categories.notes.count },
      { name: 'Memórias', pct: db.categories.memories.pct || 0, val: db.categories.memories.count },
      { name: 'Conversas', pct: db.categories.chats.pct || 0, val: db.categories.chats.count }
    ];

    const screen = document.createElement('div');
    screen.id = 'haven-memory-screen';
    screen.className = 'haven-memory-screen';
    screen.innerHTML = `
      <div class="haven-brain-topbar">
        <div class="haven-brain-brand">
          <span class="haven-brain-badge">Nível ${stats.level} · ${stats.title}</span>
        </div>
        <button type="button" class="haven-top-btn" onclick="Haven.closeMemories()" style="padding: 6px 12px; font-size: 0.8rem;">Fechar</button>
      </div>

      <div class="haven-brain-stage">
        <canvas id="haven-brain-canvas" class="haven-brain-canvas" title="Clique no cérebro para abrir o Banco de Dados · Arraste para girar 360°"></canvas>
      </div>

      <!-- Informações & Gráficos Laterais (Telemetria Real em Azul) -->
      <aside class="haven-brain-side haven-brain-side--left" aria-hidden="true">
        <div class="haven-hud-tag">TELEMETRIA NEURAL · SYNC</div>
        ${hudCats.map(c => `
          <div class="haven-hud-row">
            <div class="haven-hud-row-top">
              <span>${c.name}</span>
              <span>${c.pct}%</span>
            </div>
            <div class="haven-hud-track"><div class="haven-hud-fill" style="width:${c.pct}%"></div></div>
          </div>
        `).join('')}
      </aside>

      <aside class="haven-brain-side haven-brain-side--right" aria-hidden="true">
        <div class="haven-hud-tag">ATIVIDADE · ${db.totalItems} REGISTROS</div>
        <div class="haven-hud-bars">
          ${hudCats.map(c => `
            <div class="haven-hud-vbar-wrap">
              <div class="haven-hud-vbar" style="height:${Math.max(18, c.pct)}%"></div>
            </div>
          `).join('')}
        </div>
        <div class="haven-hud-foot">
          <span>ATIVAÇÃO</span>
          <strong>${stats.pct}%</strong>
        </div>
      </aside>

      <div class="haven-brain-hud">
        <div class="haven-brain-metrics">
          <div class="haven-brain-stat">
            <span class="haven-brain-stat-val" id="haven-brain-mem-count">${memories.length}</span>
            <span class="haven-brain-stat-lbl">Memórias</span>
          </div>
          <div class="haven-brain-stat">
            <span class="haven-brain-stat-val">${stats.synapses}</span>
            <span class="haven-brain-stat-lbl">Sinapses</span>
          </div>
          <div class="haven-brain-stat" style="flex: 1.6;">
            <div style="display:flex; justify-content:space-between; font-size:0.74rem; color:rgba(250,250,250,0.84); margin-bottom:6px;">
              <span>Poder Neural</span><strong style="color:#a855f7; font-variant-numeric:tabular-nums;">${stats.pct}%</strong>
            </div>
            <div style="height:3px; border-radius:999px; background:rgba(255,255,255,0.08); overflow:hidden;">
              <div style="width:${stats.pct}%; height:100%; background:#a855f7; border-radius:999px;"></div>
            </div>
          </div>
          <span class="haven-brain-hint">Toque no cérebro para abrir o Banco</span>
        </div>

        <div class="haven-brain-drawer" id="haven-brain-drawer" style="display: none;">
          <div class="haven-brain-teach">
            <input type="text" id="haven-brain-input" class="form-input" placeholder="Ensinar nova informação ao Haven..." onkeydown="if(event.key==='Enter') Haven.addMemoryFromBrain()">
            <button type="button" class="btn btn-primary sm" onclick="Haven.addMemoryFromBrain()">⚡ Ensinar</button>
          </div>
          <div class="haven-brain-list">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-size:0.75rem; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:0.6px;">Memórias Salvas (${memories.length})</span>
              ${memories.length > 0 ? `<button type="button" class="btn btn-ghost sm" onclick="Haven.clearAllMemories()" style="font-size:0.72rem; color:#f87171;">Apagar todas</button>` : ''}
            </div>
            ${memories.length === 0
        ? `<div style="text-align:center; padding: 14px; color: #94a3b8; font-size:0.84rem;">Nenhuma memória salva ainda.</div>`
        : memories.slice().reverse().map(m => `
                  <div class="haven-brain-mem-card">
                    <span style="font-size: 1.05rem; flex-shrink: 0;">${this._getMemoryIcon(m.category)}</span>
                    <div style="flex: 1; min-width: 0;">
                      <div style="font-size: 0.86rem; color: #f1f5f9; word-break: break-word;">${this._escapeHtml(m.content)}</div>
                      <div style="font-size: 0.7rem; color: #94a3b8; margin-top: 2px;">
                        <span style="color: #c084fc;">${this._getCategoryLabel(m.category)}</span> · ${this._timeAgo(m.createdAt)}
                      </div>
                    </div>
                    <button type="button" class="btn btn-ghost sm" onclick="Haven.deleteMemory('${m.id}')" title="Apagar" style="color: #94a3b8; padding: 4px;">🗑️</button>
                  </div>
                `).join('')
      }
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(screen);
    requestAnimationFrame(() => screen.classList.add('active'));
    if (typeof HavenBrain !== 'undefined') {
      HavenBrain.init('haven-brain-canvas', stats);
    }
  },

  toggleBrainDrawer() {
    const drawer = document.getElementById('haven-brain-drawer');
    if (!drawer) return;
    drawer.style.display = drawer.style.display === 'none' ? 'flex' : 'none';
  },

  addMemoryFromBrain() {
    const input = document.getElementById('haven-brain-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    const cat = this._detectCategory(this._norm(text));
    Store.haven.addMemory({ content: text, category: cat, source: 'brain-ui' });
    input.value = '';
    if (typeof HavenBrain !== 'undefined') HavenBrain.triggerLearnBurst();
    this.openMemories();
    if (typeof HavenBrain !== 'undefined') HavenBrain.triggerLearnBurst();
    Utils.toast('⚡ Informação absorvida pelo cérebro do Haven!', 'success');
  },

  closeMemories() {
    if (typeof HavenBrain !== 'undefined') HavenBrain.stop();
    const screen = document.getElementById('haven-memory-screen');
    if (screen) {
      screen.classList.remove('active');
      setTimeout(() => screen.remove(), 250);
    }
  },

  deleteMemory(id) {
    Store.haven.deleteMemory(id);
    this.openMemories(); // Refresh
    Utils.toast('Memória apagada.', 'success');
  },

  clearAllMemories() {
    Utils.confirm('Tem certeza que deseja apagar TODAS as memórias do Haven?', () => {
      Store.haven.clearMemories();
      this.openMemories();
      Utils.toast('Todas as memórias foram apagadas.', 'success');
    });
  },

  clearChat() {
    Utils.confirm('Limpar as mensagens desta conversa atual?', () => {
      this._chatHistory = [];
      Store.haven.saveChatHistory([]);
      this._renderChatArea();
      this._refreshChatsUI();
      Utils.toast('Chat limpo!', 'success');
    });
  },

  _refreshChatsUI() {
    const pill = document.getElementById('haven-chats-count-pill');
    if (pill && Store.haven.getChats) {
      pill.textContent = String(Store.haven.getChats().length);
    }
    this.syncBrainDatabase();
  },

  startNewChat() {
    if (!Store.haven.createNewChat) return;
    Store.haven.createNewChat('Nova conversa');
    this._chatHistory = [];
    const shell = document.getElementById('haven-shell');
    if (shell && shell.classList.contains('haven-chat-hidden')) {
      this.toggleChatVisibility();
    }
    this._renderChatArea();
    this._refreshChatsUI();
    this.closeChatsDrawer();
    const input = document.getElementById('haven-input');
    if (input) input.focus();
  },

  selectChat(chatId) {
    if (!Store.haven.switchChat) return;
    const chat = Store.haven.switchChat(chatId);
    if (!chat) return;
    this._chatHistory = chat.messages || [];
    const shell = document.getElementById('haven-shell');
    if (shell && shell.classList.contains('haven-chat-hidden')) {
      this.toggleChatVisibility();
    }
    this._renderChatArea();
    this._scrollChatToBottom();
    this._refreshChatsUI();
    this.closeChatsDrawer();
  },

  deleteChatById(chatId, event) {
    if (event) event.stopPropagation();
    Utils.confirm('Excluir esta conversa do histórico?', () => {
      const next = Store.haven.deleteChat(chatId);
      this._chatHistory = (next && next.messages) ? next.messages : [];
      this._renderChatArea();
      this._refreshChatsUI();
      const searchEl = document.getElementById('haven-chats-search');
      this._renderChatsDrawerList(searchEl ? searchEl.value : '');
    });
  },

  openChatsDrawer() {
    const existing = document.getElementById('haven-chats-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'haven-chats-backdrop';
    backdrop.className = 'haven-chats-backdrop';
    backdrop.onclick = (e) => { if (e.target === backdrop) this.closeChatsDrawer(); };
    backdrop.innerHTML = `
      <aside class="haven-chats-drawer" aria-label="Histórico de Chats">
        <div class="haven-chats-header">
          <div class="haven-chats-brand">
            <span>CHATS</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" class="haven-chats-new-btn" onclick="Haven.startNewChat()">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
              Novo chat
            </button>
            <button type="button" class="haven-chats-close" onclick="Haven.closeChatsDrawer()" aria-label="Fechar">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>
        <div class="haven-chats-search-wrap">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="haven-chats-search" class="haven-chats-search" placeholder="Buscar conversa..." oninput="Haven._renderChatsDrawerList(this.value)">
        </div>
        <div class="haven-chats-section-label">Recentes</div>
        <div class="haven-chats-list" id="haven-chats-list"></div>
      </aside>
    `;
    document.body.appendChild(backdrop);
    this._renderChatsDrawerList('');
    requestAnimationFrame(() => backdrop.classList.add('open'));
  },

  _renderChatsDrawerList(filter = '') {
    const listEl = document.getElementById('haven-chats-list');
    if (!listEl || !Store.haven.getChats) return;
    const q = this._norm(filter || '');
    const activeId = Store.haven.getActiveChatId();
    const chats = Store.haven.getChats().filter(c => {
      if (!q) return true;
      if (this._norm(c.title || '').includes(q)) return true;
      return (c.messages || []).some(m => this._norm(m.content || '').includes(q));
    });

    if (chats.length === 0) {
      listEl.innerHTML = `<div class="haven-chats-empty">Nenhuma conversa encontrada.</div>`;
      return;
    }

    listEl.innerHTML = chats.map(c => {
      const isActive = c.id === activeId;
      const msgCount = (c.messages || []).length;
      const title = this._escapeHtml(c.title || 'Nova conversa');
      return `
        <div class="haven-chat-item ${isActive ? 'active' : ''}" onclick="Haven.selectChat('${c.id}')">
          <div class="haven-chat-item-main">
            <span class="haven-chat-item-title">${title}</span>
            <span class="haven-chat-item-meta">${msgCount} msg · ${this._timeAgo(c.updatedAt || c.createdAt)}</span>
          </div>
          <button type="button" class="haven-chat-item-del" onclick="Haven.deleteChatById('${c.id}', event)" title="Excluir chat" aria-label="Excluir chat">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
      `;
    }).join('');
  },

  closeChatsDrawer() {
    const backdrop = document.getElementById('haven-chats-backdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      setTimeout(() => backdrop.remove(), 200);
    }
  },

  // ============================================
  // DETECÇÃO DE CATEGORIA INTELIGENTE
  // ============================================
  _detectCategory(text) {
    const categoryKeywords = {
      finance: ['dinheiro', 'gasto', 'pagar', 'receber', 'salario', 'boleto', 'financ', 'preco', 'valor', 'compra', 'venda', 'investir', 'invest', 'pix', 'conta', 'banco'],
      health: ['saude', 'medico', 'consulta', 'remedio', 'academia', 'exercicio', 'treino', 'dieta', 'peso', 'dormir', 'sono'],
      work: ['trabalho', 'reuniao', 'meeting', 'projeto', 'cliente', 'entrega', 'deadline', 'prazo', 'empresa', 'chefe', 'oferta', 'anuncio', 'facebook', 'ads', 'marketing', 'campanha'],
      personal: ['pessoal', 'familia', 'amigo', 'aniversario', 'viagem', 'lazer', 'hobby', 'namorad', 'casa'],
      study: ['estudo', 'curso', 'aula', 'livro', 'aprender', 'escola', 'universidade', 'prova', 'certificac'],
      idea: ['ideia', 'inspiracao', 'criar', 'inovar', 'pensar', 'brainstorm', 'conceito']
    };

    for (const [cat, keywords] of Object.entries(categoryKeywords)) {
      if (keywords.some(k => text.includes(k))) return cat;
    }

    return 'general';
  },

  _getCategoryLabel(category) {
    const labels = {
      word: '🔤 Palavras',
      finance: '💰 Finanças',
      health: '🏥 Saúde',
      work: '💼 Trabalho',
      personal: '👤 Pessoal',
      study: '📚 Estudos',
      idea: '💡 Ideia',
      general: '📌 Geral'
    };
    return labels[category] || '📌 Geral';
  },

  _getMemoryIcon(category) {
    const icons = {
      word: '🔤', finance: '💰', health: '🏥', work: '💼',
      personal: '👤', study: '📚', idea: '💡', general: '📌'
    };
    return icons[category] || '📌';
  },

  // ============================================
  // CONFIGURAÇÕES DA IA (GEMINI)
  // ============================================
  openAISettings() {
    const existing = document.getElementById('haven-ai-modal');
    if (existing) existing.remove();

    const cfg = Store.haven.getAIConfig();
    const usage = Store.haven.getAIUsage();
    const provider = HavenAI.getProviderMeta(cfg.provider).id;
    const meta = HavenAI.getProviderMeta(provider);
    const hasProviderModels = Array.isArray(cfg.availableModels) && cfg.availableModels.length > 0 && (!cfg.availableModelsProvider || cfg.availableModelsProvider === provider);
    const models = hasProviderModels ? cfg.availableModels : meta.defaultModels;
    const selectedModel = models.includes(cfg.model) ? cfg.model : models[0];

    const modal = document.createElement('div');
    modal.id = 'haven-ai-modal';
    modal.className = 'modal-overlay';
    const extIco = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
    const eyeSvg = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width: 520px;">
        <div class="modal-header kh-studio-header">
          <div class="kh-modal-title-wrap">
            <span class="kh-modal-icon-badge">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/></svg>
            </span>
            <div>
              <h3 class="modal-title">Inteligência do Haven</h3>
              <div class="kh-studio-sub">Provedores conectados e roteamento automático</div>
            </div>
          </div>
          <button class="modal-close" onclick="Haven.closeAISettings()" aria-label="Fechar">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="modal-body kh-studio-body">
          <!-- Barra de status clicável dos provedores -->
          <div class="kh-provider-pills">
            ${['groq', 'openrouter', 'gemini'].map(p => {
      const ok = !!(cfg.apiKeys && cfg.apiKeys[p] && cfg.apiKeys[p].trim().length > 10);
      const active = p === provider;
      const lbl = p === 'openrouter' ? 'Meta Muse' : (p === 'gemini' ? 'Gemini' : 'Groq');
      return `
                <button type="button" class="kh-prov-pill ${ok ? 'is-ok' : ''} ${active ? 'is-selected' : ''}" onclick="const sel = document.getElementById('haven-ai-provider'); if (sel) { sel.value='${p}'; Haven.onAIProviderChange('${p}'); } document.querySelectorAll('.kh-prov-pill').forEach(el => el.classList.remove('is-selected')); this.classList.add('is-selected');">
                  <span class="kh-prov-dot ${ok ? 'on' : ''}"></span>
                  <span>${lbl}</span>
                </button>
              `;
    }).join('')}
          </div>

          <!-- Grupo de Chaves / Comportamento -->
          <div class="kh-studio-card">
            <div class="kh-studio-row">
              <div>
                <div class="kh-studio-row-title">IA Ativa</div>
                <div class="kh-studio-row-desc">Uso hoje: <strong>${usage.count}/${cfg.dailyLimit || 50}</strong> mensagens</div>
              </div>
              <label class="haven-switch">
                <input type="checkbox" id="haven-ai-enabled" ${cfg.enabled ? 'checked' : ''}>
                <span class="haven-switch-slider"></span>
              </label>
            </div>
            <div class="kh-studio-divider"></div>
            <div class="kh-studio-row">
              <div style="padding-right: 10px;">
                <div class="kh-studio-row-title">Modo Dupla IA <span class="kh-studio-badge">Groq + Muse</span></div>
                <div class="kh-studio-row-desc">Meta Muse conversa com naturalidade; Groq cuida da voz, ações e backup.</div>
              </div>
              <label class="haven-switch">
                <input type="checkbox" id="haven-ai-dual" ${cfg.dualAI !== false ? 'checked' : ''}>
                <span class="haven-switch-slider"></span>
              </label>
            </div>
          </div>

          <!-- Configuração do Provedor Selecionado -->
          <div class="kh-studio-card kh-studio-stack">
            <div class="kh-studio-section-head">
              <span>Provedor & Credencial</span>
              <a id="haven-ai-key-link" href="${meta.keyUrl}" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>Obter chave grátis</span>${extIco}
              </a>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Provedor</label>
              <select class="form-select" id="haven-ai-provider" onchange="Haven.onAIProviderChange(this.value)">
                <option value="groq" ${provider === 'groq' ? 'selected' : ''}>Groq — Rápido, Whisper e grátis sem cartão</option>
                <option value="openrouter" ${provider === 'openrouter' ? 'selected' : ''}>OpenRouter — Meta Muse (Ember / Spark / Wonder)</option>
                <option value="gemini" ${provider === 'gemini' ? 'selected' : ''}>Google Gemini</option>
              </select>
              <div id="haven-ai-provider-hint" class="kh-studio-hint">${this._escapeHtml(meta.hint)}</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" id="haven-ai-key-label">${this._escapeHtml(meta.keyLabel)}</label>
              <div class="kh-key-input-row">
                <input type="password" class="form-input" id="haven-ai-key" value="${this._escapeHtml(cfg.apiKey)}" placeholder="${this._escapeHtml(meta.placeholder)}" autocomplete="off">
                <button type="button" class="kh-icon-square-btn" onclick="Haven.toggleAIKeyVisibility()" id="haven-key-eye" title="Mostrar/Ocultar chave" aria-label="Mostrar ou ocultar chave">${eyeSvg}</button>
              </div>
              <div class="kh-studio-hint kh-shield-hint">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Criptografada em AES-256-GCM na sua conta Supabase.</span>
              </div>
            </div>

            <div class="kh-studio-grid-2">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Modelo</label>
                <select class="form-select" id="haven-ai-model">
                  ${models.map(m => `<option value="${this._escapeHtml(m)}" ${m === selectedModel ? 'selected' : ''}>${this._escapeHtml(m)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Limite / Dia</label>
                <input type="number" class="form-input" id="haven-ai-limit" value="${cfg.dailyLimit || 50}" min="1" max="1000">
              </div>
            </div>
          </div>

          <!-- Pesquisa Web Pro (Tavily) -->
          <div class="kh-studio-card kh-studio-stack">
            <div class="kh-studio-section-head">
              <span>Pesquisa Web em Tempo Real (Tavily)</span>
              <a href="https://app.tavily.com/home" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>1.000/mês grátis</span>${extIco}
              </a>
            </div>
            <input type="password" class="form-input" id="haven-ai-tavily-key" value="${this._escapeHtml(cfg.tavilyKey || '')}" placeholder="Opcional: cole sua chave tvly-..." autocomplete="off">
          </div>

          <div id="haven-ai-test-result" style="display: none; padding: 10px 12px; border-radius: 12px; font-size: 0.8rem; font-weight: 500;"></div>
        </div>

        <div class="modal-footer kh-studio-footer">
          <button type="button" class="btn btn-secondary sm kh-btn-with-ico" onclick="Haven.testAIConnection()" id="haven-ai-test-btn">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>
            <span>Testar Conexão</span>
          </button>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="btn btn-secondary sm" onclick="Haven.closeAISettings()">Cancelar</button>
            <button type="button" class="btn btn-primary sm" onclick="Haven.saveAISettings()">Salvar</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 30);

    if (cfg.elevenLabsKey) {
      const credEl = document.getElementById('haven-eleven-credits');
      fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': cfg.elevenLabsKey.trim() }
      })
        .then(r => r.ok ? r.json() : null)
        .then(sub => {
          if (!credEl || !sub) return;
          const used = sub.character_count ?? 0;
          const limit = sub.character_limit ?? 10000;
          const lc = localStorage.getItem('haven_eleven_last_cost');
          credEl.innerHTML = `Créditos ElevenLabs: <strong>${used.toLocaleString('pt-BR')} / ${limit.toLocaleString('pt-BR')}</strong> usados${lc ? ` · Última fala: ~${lc}` : ''}`;
        })
        .catch(() => { });
      if (!cfg.elevenLabsVoices || cfg.elevenLabsVoices.length === 0) {
        this.loadElevenLabsVoices(true).catch(() => { });
      }
    }
  },

  closeAISettings() {
    const modal = document.getElementById('haven-ai-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },

  // ============================================
  // CONFIGURAÇÕES DE VOZ (FLUIDEZ & ESCOLHA DE VOZ)
  // ============================================
  _permissionItems() {
    return [
      { key: 'finances_write', label: 'Finanças — Lançar receitas e despesas', desc: 'Registrar gastos e ganhos por voz ou chat' },
      { key: 'finances_manage', label: 'Finanças — Editar ou excluir transações', desc: 'Alterar valores ou apagar lançamentos existentes' },
      { key: 'cofrinho_dividas', label: 'Cofrinhos & Dívidas', desc: 'Criar/depositar em cofrinhos e registrar pagamentos de dívidas' },
      { key: 'habits', label: 'Hábitos', desc: 'Criar, concluir, editar ou excluir hábitos e lembretes' },
      { key: 'goals_achievements', label: 'Metas & Conquistas', desc: 'Criar/atualizar metas, conquistas e marcos' },
      { key: 'notes_journal', label: 'Anotações & Evolução', desc: 'Criar, editar ou apagar anotações diárias e reflexões' },
      { key: 'timer', label: 'Cronômetro (Ao vivo & Foco)', desc: 'Iniciar, pausar, parar o relógio e registrar sessões' },
      { key: 'media_quotes', label: 'Mídias & Frases', desc: 'Salvar vídeos, livros, artigos e frases' },
      { key: 'navigation', label: 'Navegar pelas Abas', desc: 'Abrir qualquer página do dashboard por comando' },
      { key: 'memories', label: 'Memórias Permanentes', desc: 'Salvar e consultar lembranças no Cérebro do Haven' },
      { key: 'web_search', label: 'Internet em Tempo Real', desc: 'Pesquisa web, notícias, clima e cotações' }
    ];
  },

  openPermissionsSettings() {
    const existing = document.getElementById('haven-perms-modal');
    if (existing) existing.remove();

    const perms = Store.haven.getPermissions();
    const items = this._permissionItems();

    const modal = document.createElement('div');
    modal.id = 'haven-perms-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal" style="max-width: 560px;">
        <div class="modal-header">
          <h3 class="modal-title" style="display:flex; align-items:center; gap:8px;">
            <span>🛡️</span> Permissões e Preferências do Haven
          </h3>
          <button class="modal-close" onclick="Haven.closePermissionsSettings()">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="modal-body" style="max-height: 70vh; overflow-y: auto;">
          <div class="haven-ai-info-box" style="margin-bottom: 12px;">
            Escolha como o Haven deve agir em cada tarefa: <strong>Automático</strong> (executa na hora), <strong>Confirmar</strong> (pede sua aprovação antes) ou <strong>Bloqueado</strong> (desativado).
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <button type="button" class="btn btn-secondary sm" onclick="Haven.applyPermissionPreset('auto')">⚡ Tudo Automático</button>
            <button type="button" class="btn btn-secondary sm" onclick="Haven.applyPermissionPreset('confirm')">🛡️ Tudo Confirmar</button>
            <button type="button" class="btn btn-secondary sm" onclick="Haven.applyPermissionPreset('default')">↺ Padrão</button>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; margin-bottom:14px; background:var(--bg-surface-alt); border:1px solid var(--border); border-radius:var(--radius-md);">
            <div>
              <div style="font-weight:700; font-size:0.86rem; color:var(--text-primary);">Limite Sentinel em Finanças (R$)</div>
              <div style="font-size:0.74rem; color:var(--text-muted);">Gastos/receitas acima desse valor pedem confirmação mesmo no Automático (0 = sem limite).</div>
            </div>
            <input type="number" id="haven-perm-sentinel-min" class="form-input" min="0" step="50" value="${Number(perms.sentinel_min_amount ?? 500)}" style="width:104px; text-align:right;">
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${items.map(it => {
      const val = perms[it.key] || 'auto';
      return `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; background:var(--bg-surface-alt); border:1px solid var(--border); border-radius:var(--radius-md);">
                  <div style="min-width:0;">
                    <div style="font-weight:700; font-size:0.85rem; color:var(--text-primary);">${it.label}</div>
                    <div style="font-size:0.73rem; color:var(--text-muted);">${it.desc}</div>
                  </div>
                  <select class="form-select" id="haven-perm-${it.key}" style="width:146px; flex-shrink:0; font-size:0.8rem;">
                    <option value="auto" ${val === 'auto' ? 'selected' : ''}>⚡ Automático</option>
                    <option value="confirm" ${val === 'confirm' ? 'selected' : ''}>🛡️ Confirmar</option>
                    <option value="deny" ${val === 'deny' ? 'selected' : ''}>⛔ Bloqueado</option>
                  </select>
                </div>
              `;
    }).join('')}
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" onclick="Haven.closePermissionsSettings()">Cancelar</button>
          <button type="button" class="btn btn-primary" onclick="Haven.savePermissionsSettings()">Salvar Preferências</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));
  },

  closePermissionsSettings() {
    const modal = document.getElementById('haven-perms-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 220);
    }
  },

  applyPermissionPreset(mode) {
    const defaults = Store.haven.getDefaultPermissions();
    this._permissionItems().forEach(it => {
      const sel = document.getElementById(`haven-perm-${it.key}`);
      if (sel) sel.value = mode === 'default' ? defaults[it.key] : mode;
    });
    const minEl = document.getElementById('haven-perm-sentinel-min');
    if (minEl && mode === 'default') minEl.value = defaults.sentinel_min_amount;
  },

  savePermissionsSettings() {
    const next = {};
    this._permissionItems().forEach(it => {
      const sel = document.getElementById(`haven-perm-${it.key}`);
      if (sel) next[it.key] = sel.value;
    });
    const minEl = document.getElementById('haven-perm-sentinel-min');
    next.sentinel_min_amount = Math.max(0, Number(minEl ? minEl.value : 500) || 0);
    Store.haven.savePermissions(next);
    this.closePermissionsSettings();
    Utils.toast('🛡️ Permissões e preferências do Haven salvas!', 'success');
  },

  openVoiceSettings() {
    const existing = document.getElementById('haven-voice-modal');
    if (existing) existing.remove();

    const cfg = Store.haven.getVoiceConfig();
    const aiCfg = Store.haven.getAIConfig();
    const hasGeminiKey = !!(aiCfg.apiKey && aiCfg.apiKey.trim());
    const voices = this._getPortugueseVoices();
    const bestAuto = voices[0];

    const geminiVoices = [
      { id: 'Charon', label: '👨 Charon — Masculina grave e serena' },
      { id: 'Fenrir', label: '👨 Fenrir — Masculina firme e marcante' },
      { id: 'Orus', label: '👨 Orus — Masculina equilibrada e natural' },
      { id: 'Puck', label: '👨 Puck — Masculina leve e descontraída' },
      { id: 'Alnilam', label: '👨 Alnilam — Masculina direta e energética' },
      { id: 'Enceladus', label: '👨 Enceladus — Masculina suave e moderna' },
      { id: 'Schedar', label: '👨 Schedar — Masculina calma e confiante' },
      { id: 'Kore', label: '👩 Kore — Feminina firme e clara' },
      { id: 'Aoede', label: '👩 Aoede — Feminina suave e envolvente' },
      { id: 'Zephyr', label: '👩 Zephyr — Feminina leve e conversacional' },
      { id: 'Leda', label: '👩 Leda — Feminina jovem e expressiva' },
      { id: 'Sulafat', label: '👩 Sulafat — Feminina acolhedora e natural' }
    ];

    const elevenDefaultVoices = [
      { id: 'nPczCjzI2devNBz1zQrb', label: '👨 Brian — Masculina grave, calma e natural' },
      { id: 'onwK4e9ZLuTAKqWW03F9', label: '👨 Daniel — Masculina firme e articulada' },
      { id: 'iP95p4xoKVk53GoZ742B', label: '👨 Chris — Masculina casual e conversacional' },
      { id: 'cjVigY5qzO86Huf0OWal', label: '👨 Eric — Masculina amigável e natural' },
      { id: 'bIHbv24MWmeRgasZH58o', label: '👨 Will — Masculina jovem e envolvente' },
      { id: 'TX3LPaxmHKxFdv7VOQHJ', label: '👨 Liam — Masculina clara e moderna' },
      { id: 'IKne3meq5aSn9XLyUdCD', label: '👨 Charlie — Masculina leve e rápida' },
      { id: 'JBFqnCBsd6RMkjVDRZzb', label: '👨 George — Masculina madura e marcante' },
      { id: 'N2lVS1w4EtoT3dr4eOWO', label: '👨 Callum — Masculina intensa' },
      { id: 'CwhRBWXzGAHq8TQ4Fs17', label: '👨 Roger — Masculina confiante' },
      { id: 'pqHfZKP75CvOlQylNhV4', label: '👨 Bill — Masculina forte e séria' },
      { id: 'pNInz6obpgDQGcFmaJgB', label: '👨 Adam — Masculina clássica' },
      { id: 'TxGEqnHWrfWFTfGW9XjX', label: '👨 Josh — Masculina jovem' },
      { id: 'EXAVITQu4vr4xnSDxMaL', label: '👩 Sarah — Feminina suave e natural' },
      { id: 'FGY2WhTYpPnrIDTdsKH5', label: '👩 Laura — Feminina jovem e animada' },
      { id: 'Xb7hH8MSUJpSbSDYk0k2', label: '👩 Alice — Feminina clara e confiante' },
      { id: 'XrExE9yKIg1WjnnlVkGX', label: '👩 Matilda — Feminina calorosa e expressiva' },
      { id: 'cgSgspJ2msm6clMCkdW9', label: '👩 Jessica — Feminina moderna e leve' },
      { id: 'pFZP5JQG7iQjIQuC4Bku', label: '👩 Lily — Feminina elegante' },
      { id: 'XB0fDUnXU5powFXDhCwa', label: '👩 Charlotte — Feminina envolvente' },
      { id: '21m00Tcm4TlvDq8ikWAM', label: '👩 Rachel — Feminina clássica' },
      { id: 'SAz9YHcvj6GT2YYXdXww', label: '🎙️ River — Neutra calma e natural' }
    ];
    const customEleven = Array.isArray(cfg.elevenLabsVoices) && cfg.elevenLabsVoices.length > 0
      ? cfg.elevenLabsVoices
      : [];
    const elevenVoices = customEleven.length > 0
      ? [...customEleven, ...elevenDefaultVoices.filter(d => !customEleven.some(c => c.id === d.id))]
      : elevenDefaultVoices;

    const voiceLabel = (v) => {
      const n = v.name || '';
      const clean = n.replace(/Microsoft\s+/i, '').replace(/\s*-\s*Portuguese.*$/i, '');
      return `${clean} (${v.lang})`;
    };

    const stripLeadingEmoji = (s) => String(s || '').replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]+\s*/gu, '').trim();
    const extIco = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
    const curVoiceProv = cfg.provider || 'auto';

    const modal = document.createElement('div');
    modal.id = 'haven-voice-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width: 520px;">
        <div class="modal-header kh-studio-header">
          <div class="kh-modal-title-wrap">
            <span class="kh-modal-icon-badge">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
            </span>
            <div>
              <h3 class="modal-title">Estúdio de Voz do Haven</h3>
              <div class="kh-studio-sub">Motor neural, timbre e cadência de fala</div>
            </div>
          </div>
          <button class="modal-close" onclick="Haven.closeVoiceSettings()" aria-label="Fechar">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div class="modal-body kh-studio-body">
          <!-- Seletor Segmentado de Motor de Voz -->
          <div class="kh-seg-wrap" style="grid-template-columns: repeat(6, 1fr);">
            <input type="hidden" id="haven-voice-provider" value="${this._escapeHtml(curVoiceProv)}">
            ${[
        { id: 'edge', label: 'Edge' },
        { id: 'auto', label: 'Auto' },
        { id: 'openai', label: 'OpenAI' },
        { id: 'elevenlabs', label: 'Eleven' },
        { id: 'gemini', label: 'Gemini' },
        { id: 'browser', label: 'Local' }
      ].map(opt => `
              <button type="button" class="kh-seg-btn ${curVoiceProv === opt.id ? 'active' : ''}" style="padding:7px 4px;font-size:0.72rem;" onclick="document.getElementById('haven-voice-provider').value='${opt.id}'; this.parentElement.querySelectorAll('.kh-seg-btn').forEach(b=>b.classList.remove('active')); this.classList.add('active');">
                ${opt.label}
              </button>
            `).join('')}
          </div>

          <!-- Edge Neural TTS (100% Grátis e Ilimitado via Cloudflare Worker) -->
          <div class="kh-studio-card kh-studio-stack" style="border-color: rgba(56, 189, 248, 0.42); background: linear-gradient(145deg, rgba(56, 189, 248, 0.08), rgba(14, 14, 24, 0.94));">
            <div class="kh-studio-section-head">
              <span>Edge Neural <span class="kh-studio-badge" style="background:rgba(56,189,248,0.18);color:#7dd3fc;border-color:rgba(56,189,248,0.4);">Grátis · Ilimitado</span></span>
              <span style="font-size:0.7rem;color:#34d399;font-weight:700;">Sem chave API</span>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <label class="form-label" style="margin:0;">Voz Neural PT-BR (Grátis · Ilimitado)</label>
                <button type="button" class="kh-chip" style="padding:3px 10px;font-size:0.7rem;" onclick="Haven._applyJarvisVoicePreset()" title="Configurar timbre grave e cadência estilo J.A.R.V.I.S.">Preset Jarvis</button>
              </div>
              <select class="form-select" id="haven-voice-edge-voice">
                ${[
        { id: 'de-DE-FlorianMultilingualNeural', label: 'Florian (Multilíngue PT-BR) — Grave, sóbria e elegante (Estilo Jarvis)' },
        { id: 'fr-FR-RemyMultilingualNeural', label: 'Remy (Multilíngue PT-BR) — Polida, calma e executiva (Estilo Jarvis)' },
        { id: 'en-US-BrianMultilingualNeural', label: 'Brian (Multilíngue PT-BR) — Masculina firme e executiva' },
        { id: 'en-US-RyanMultilingualNeural', label: 'Ryan (Multilíngue PT-BR) — Masculina moderna e tecnológica' },
        { id: 'en-US-AndrewMultilingualNeural', label: 'Andrew (Multilíngue PT-BR) — Masculina calorosa e fluida' },
        { id: 'it-IT-GiuseppeMultilingualNeural', label: 'Giuseppe (Multilíngue PT-BR) — Masculina madura e grave' },
        { id: 'pt-BR-AntonioNeural', label: 'Antonio (PT-BR) — Masculina natural e grave' },
        { id: 'pt-BR-NicolauNeural', label: 'Nicolau (PT-BR) — Masculina grave e firme' },
        { id: 'pt-BR-ValerioNeural', label: 'Valerio (PT-BR) — Masculina profunda' },
        { id: 'pt-BR-HumbertoNeural', label: 'Humberto (PT-BR) — Masculina séria e direta' },
        { id: 'pt-BR-FabioNeural', label: 'Fabio (PT-BR) — Masculina jovem e clara' },
        { id: 'pt-BR-JulioNeural', label: 'Julio (PT-BR) — Masculina calma e natural' },
        { id: 'pt-PT-DuarteNeural', label: 'Duarte (PT-PT) — Masculina clássica e elegante' },
        { id: 'pt-BR-FranciscaNeural', label: 'Francisca (PT-BR) — Feminina super natural' },
        { id: 'pt-BR-ThalitaMultilingualNeural', label: 'Thalita (PT-BR) — Feminina moderna conversacional' },
        { id: 'en-US-AvaMultilingualNeural', label: 'Ava (Multilíngue PT-BR) — Feminina expressiva' },
        { id: 'en-US-EmmaMultilingualNeural', label: 'Emma (Multilíngue PT-BR) — Feminina suave e clara' }
      ].map(ev => `<option value="${ev.id}" ${(cfg.edgeVoice || 'pt-BR-AntonioNeural') === ev.id ? 'selected' : ''}>${ev.label}</option>`).join('')}
              </select>
            </div>
            <div class="kh-studio-hint">Voz neural humana rodando direto no seu Cloudflare Worker — sem cartão, sem créditos e sem limite.</div>
          </div>

          <!-- OpenAI TTS (gpt-4o-mini-tts) -->
          <div class="kh-studio-card kh-studio-stack" style="border-color: rgba(16, 185, 129, 0.3);">
            <div class="kh-studio-section-head">
              <span>OpenAI TTS <span class="kh-studio-badge" style="background:rgba(16,185,129,0.16);color:#6ee7b7;border-color:rgba(16,185,129,0.35);">gpt-4o-mini-tts</span></span>
              <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>Criar chave</span>${extIco}
              </a>
            </div>
            <input type="password" class="form-input" id="haven-voice-openai-key" value="${this._escapeHtml(cfg.openaiVoiceKey || '')}" placeholder="Cole sua chave sk-proj-... da OpenAI" autocomplete="off">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Voz OpenAI (PT-BR)</label>
              <select class="form-select" id="haven-voice-openai-voice">
                ${[
        { id: 'ash', label: 'Ash — Masculina natural e clara (Recomendada)' },
        { id: 'onyx', label: 'Onyx — Masculina grave e firme' },
        { id: 'echo', label: 'Echo — Masculina leve e jovem' },
        { id: 'verse', label: 'Verse — Masculina expressiva' },
        { id: 'ballad', label: 'Ballad — Calorosa e fluida' },
        { id: 'nova', label: 'Nova — Feminina natural e amigável' },
        { id: 'coral', label: 'Coral — Feminina moderna e clara' },
        { id: 'sage', label: 'Sage — Neutra calma e equilibrada' },
        { id: 'shimmer', label: 'Shimmer — Feminina suave' },
        { id: 'alloy', label: 'Alloy — Neutra clássica' }
      ].map(ov => `<option value="${ov.id}" ${(cfg.openaiVoice || 'ash') === ov.id ? 'selected' : ''}>${ov.label}</option>`).join('')}
              </select>
            </div>
            <div class="kh-studio-hint">Voz de estúdio em PT-BR (~15x mais barata que ElevenLabs). Criptografada na sua conta.</div>
          </div>

          <!-- ElevenLabs Card -->
          <div class="kh-studio-card kh-studio-stack">
            <div class="kh-studio-section-head">
              <span>ElevenLabs (Voz Neural)</span>
              <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>Criar chave</span>${extIco}
              </a>
            </div>
            <input type="password" class="form-input" id="haven-voice-eleven-key" value="${this._escapeHtml(cfg.elevenLabsKey || '')}" placeholder="Cole sua chave sk_... da ElevenLabs" autocomplete="off">

            <div class="kh-studio-section-head" style="margin-top:2px;">
              <span>Voz Selecionada</span>
              <button type="button" class="kh-mini-action-btn" onclick="Haven.loadElevenLabsVoices()" id="haven-eleven-refresh-btn">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
                <span>Minhas Vozes</span>
              </button>
            </div>
            <select class="form-select" id="haven-voice-eleven-id">
              ${elevenVoices.map(ev => `
                <option value="${this._escapeHtml(ev.id)}" ${(cfg.elevenLabsVoiceId || 'pNInz6obpgDQGcFmaJgB') === ev.id ? 'selected' : ''}>${this._escapeHtml(stripLeadingEmoji(ev.label))}</option>
              `).join('')}
            </select>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div id="haven-eleven-credits" class="kh-studio-hint">
                ${(() => {
        const lc = localStorage.getItem('haven_eleven_last_cost');
        return lc ? `Última fala: ~${lc} crédito(s)` : 'Modelo PT-BR rápido (~0,5 crédito/letra)';
      })()}
              </div>
              <a href="https://elevenlabs.io/app/voice-library?language=pt" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>Biblioteca PT-BR</span>${extIco}
              </a>
            </div>
          </div>

          <!-- Gemini Neural Backup (Grátis) -->
          <div class="kh-studio-card kh-studio-stack">
            <div class="kh-studio-section-head">
              <span>Gemini Neural <span class="kh-studio-badge">Grátis · Backup</span></span>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" class="kh-studio-link">
                <span>Criar chave grátis</span>${extIco}
              </a>
            </div>
            <select class="form-select" id="haven-voice-gemini">
              ${geminiVoices.map(gv => `
                <option value="${gv.id}" ${(cfg.geminiVoice || 'Kore') === gv.id ? 'selected' : ''}>${this._escapeHtml(stripLeadingEmoji(gv.label))}</option>
              `).join('')}
            </select>
            <input type="password" class="form-input" id="haven-voice-gemini-key" value="${this._escapeHtml(cfg.geminiVoiceKey || '')}" placeholder="${Store.haven.getAIConfig().apiKeys?.gemini ? 'Conectada via Inteligência do Haven' : 'Cole sua chave Gemini AIza... (grátis)'}" autocomplete="off">
          </div>

          <!-- Aparelho & Calibração -->
          <div class="kh-studio-card kh-studio-stack">
            <div class="kh-studio-section-head">
              <span>Voz do Aparelho & Cadência</span>
            </div>
            <select class="form-select" id="haven-voice-name">
              <option value="" ${!cfg.voiceName ? 'selected' : ''}>
                Automática${bestAuto ? ` (${bestAuto.name.replace(/Microsoft\s+/i, '').split(' - ')[0]})` : ''}
              </option>
              ${voices.map(v => `
                <option value="${this._escapeHtml(v.name)}" ${v.name === cfg.voiceName ? 'selected' : ''}>
                  ${this._escapeHtml(voiceLabel(v))}
                </option>
              `).join('')}
            </select>

            <div class="kh-studio-grid-2" style="gap:14px;">
              <div>
                <div class="kh-slider-head">
                  <span>Velocidade</span>
                  <strong id="haven-voice-rate-val">${(cfg.rate || 1.05).toFixed(2)}x</strong>
                </div>
                <input type="range" id="haven-voice-rate" class="kh-range" min="0.80" max="1.40" step="0.05" value="${cfg.rate || 1.05}"
                       oninput="document.getElementById('haven-voice-rate-val').textContent = Number(this.value).toFixed(2) + 'x'">
              </div>
              <div>
                <div class="kh-slider-head">
                  <span>Tom</span>
                  <strong id="haven-voice-pitch-val">${(cfg.pitch || 1.02).toFixed(2)}</strong>
                </div>
                <input type="range" id="haven-voice-pitch" class="kh-range" min="0.80" max="1.25" step="0.02" value="${cfg.pitch || 1.02}"
                       oninput="document.getElementById('haven-voice-pitch-val').textContent = Number(this.value).toFixed(2)">
              </div>
            </div>

            <div class="kh-studio-divider"></div>
            <div class="kh-studio-row">
              <div>
                <div class="kh-studio-row-title">Falar automaticamente</div>
                <div class="kh-studio-row-desc">Ler respostas em voz alta quando usar o microfone</div>
              </div>
              <label class="haven-switch">
                <input type="checkbox" id="haven-voice-autospeak" ${cfg.autoSpeak !== false ? 'checked' : ''}>
                <span class="haven-switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <div class="modal-footer kh-studio-footer">
          <button type="button" class="btn btn-secondary sm kh-btn-with-ico" onclick="Haven.testVoiceSettings()">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
            <span>Testar Voz</span>
          </button>
          <div style="display: flex; gap: 8px;">
            <button type="button" class="btn btn-secondary sm" onclick="Haven.closeVoiceSettings()">Cancelar</button>
            <button type="button" class="btn btn-primary sm" onclick="Haven.saveVoiceSettings()">Salvar</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 30);

    if (cfg.elevenLabsKey) {
      const credEl = document.getElementById('haven-eleven-credits');
      fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': cfg.elevenLabsKey.trim() }
      })
        .then(r => r.ok ? r.json() : null)
        .then(sub => {
          if (!credEl || !sub) return;
          const used = sub.character_count ?? 0;
          const limit = sub.character_limit ?? 10000;
          const lc = localStorage.getItem('haven_eleven_last_cost');
          credEl.innerHTML = `Créditos ElevenLabs: <strong>${used.toLocaleString('pt-BR')} / ${limit.toLocaleString('pt-BR')}</strong> usados${lc ? ` · Última fala: ~${lc}` : ''}`;
        })
        .catch(() => { });
      if (!cfg.elevenLabsVoices || cfg.elevenLabsVoices.length === 0) {
        this.loadElevenLabsVoices(true).catch(() => { });
      }
    }
  },

  closeVoiceSettings() {
    const modal = document.getElementById('haven-voice-modal');
    if (modal) {
      modal.classList.remove('active');
      setTimeout(() => modal.remove(), 300);
    }
  },

  _readVoiceModalValues() {
    return {
      provider: document.getElementById('haven-voice-provider')?.value || 'edge',
      edgeVoice: document.getElementById('haven-voice-edge-voice')?.value || 'pt-BR-AntonioNeural',
      openaiVoiceKey: (document.getElementById('haven-voice-openai-key')?.value || '').trim(),
      openaiVoice: document.getElementById('haven-voice-openai-voice')?.value || 'ash',
      elevenLabsKey: (document.getElementById('haven-voice-eleven-key')?.value || '').trim(),
      elevenLabsVoiceId: document.getElementById('haven-voice-eleven-id')?.value || 'pNInz6obpgDQGcFmaJgB',
      geminiVoice: document.getElementById('haven-voice-gemini')?.value || 'Charon',
      geminiVoiceKey: (document.getElementById('haven-voice-gemini-key')?.value || '').trim(),
      voiceName: document.getElementById('haven-voice-name')?.value || '',
      rate: parseFloat(document.getElementById('haven-voice-rate')?.value || '1.0'),
      pitch: parseFloat(document.getElementById('haven-voice-pitch')?.value || '1.0'),
      autoSpeak: !!document.getElementById('haven-voice-autospeak')?.checked
    };
  },

  async loadElevenLabsVoices(silent = false) {
    const key = (document.getElementById('haven-voice-eleven-key')?.value || '').trim();
    if (!key) {
      if (!silent) Utils.toast('Cole sua chave da ElevenLabs primeiro.', 'warning');
      return;
    }
    const btn = document.getElementById('haven-eleven-refresh-btn');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': key }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = (data.voices || []).map(v => ({
        id: v.voice_id,
        label: `${v.labels?.gender === 'female' ? '👩' : '👨'} ${v.name}${v.labels?.accent ? ` (${v.labels.accent})` : v.labels?.description ? ` — ${v.labels.description}` : ''}`
      }));
      if (list.length > 0) {
        Store.haven.saveVoiceConfig({ elevenLabsVoices: list, elevenLabsKey: key });
        const sel = document.getElementById('haven-voice-eleven-id');
        if (sel) {
          const current = sel.value;
          sel.innerHTML = list.map(v => `<option value="${this._escapeHtml(v.id)}" ${v.id === current ? 'selected' : ''}>${this._escapeHtml(v.label)}</option>`).join('');
        }
        if (!silent) Utils.toast(`${list.length} voz(es) carregada(s) da sua conta ElevenLabs!`, 'success');
      }
    } catch (err) {
      if (!silent) Utils.toast('Erro ao buscar vozes da ElevenLabs — confira sua chave.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  _applyJarvisVoicePreset() {
    this._unlockAudio();
    const sel = document.getElementById('haven-voice-edge-voice');
    if (sel) sel.value = 'de-DE-FlorianMultilingualNeural';
    const rateEl = document.getElementById('haven-voice-rate');
    if (rateEl) {
      rateEl.value = '1.04';
      const lbl = document.getElementById('haven-voice-rate-val');
      if (lbl) lbl.textContent = '1.04x';
    }
    const pitchEl = document.getElementById('haven-voice-pitch');
    if (pitchEl) {
      pitchEl.value = '0.92';
      const lbl = document.getElementById('haven-voice-pitch-val');
      if (lbl) lbl.textContent = '0.92';
    }
    const tabBtn = document.querySelector('[data-vprov="edge"]');
    if (tabBtn) tabBtn.click();
    Utils.toast('Preset Jarvis aplicado (Florian · tom grave 0.92)! Clique em Salvar se gostar.', 'info');
    this.testVoiceSettings();
  },

  testVoiceSettings() {
    this._unlockAudio();
    try {
      localStorage.removeItem('haven_eleven_cooldown_until');
      localStorage.removeItem('haven_tts_cooldown_until');
      localStorage.removeItem('haven_openai_tts_cooldown_until');
    } catch (e) { }
    const cfg = this._readVoiceModalValues();
    this._speakText('Olá! Eu sou o Haven. Agora estou falando de um jeito mais natural e fluido com você.', cfg);
  },

  saveVoiceSettings() {
    const cfg = this._readVoiceModalValues();
    Store.haven.saveVoiceConfig(cfg);
    try {
      localStorage.removeItem('haven_eleven_cooldown_until');
      localStorage.removeItem('haven_tts_cooldown_until');
      localStorage.removeItem('haven_openai_tts_cooldown_until');
    } catch (e) { }
    this.closeVoiceSettings();
    Utils.toast('Configurações de voz salvas!', 'success');
  },

  toggleAIKeyVisibility() {
    const input = document.getElementById('haven-ai-key');
    const eye = document.getElementById('haven-key-eye');
    if (!input) return;
    const isPass = input.type === 'password';
    input.type = isPass ? 'text' : 'password';
    if (eye) {
      eye.innerHTML = isPass
        ? `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`
        : `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    }
  },

  onAIProviderChange(provider) {
    const meta = HavenAI.getProviderMeta(provider);
    const cfg = Store.haven.getAIConfig();
    const keyLabel = document.getElementById('haven-ai-key-label');
    const keyLink = document.getElementById('haven-ai-key-link');
    const keyInput = document.getElementById('haven-ai-key');
    const hint = document.getElementById('haven-ai-provider-hint');
    const select = document.getElementById('haven-ai-model');
    const resBox = document.getElementById('haven-ai-test-result');

    if (keyLabel) keyLabel.textContent = meta.keyLabel;
    if (keyLink) keyLink.href = meta.keyUrl;
    if (keyInput) {
      keyInput.value = (cfg.apiKeys && cfg.apiKeys[provider]) ? cfg.apiKeys[provider] : '';
      keyInput.placeholder = meta.placeholder;
    }
    if (hint) hint.textContent = meta.hint;
    if (select) {
      select.innerHTML = meta.defaultModels.map((m, idx) => `<option value="${this._escapeHtml(m)}" ${idx === 0 ? 'selected' : ''}>${this._escapeHtml(m)}</option>`).join('');
    }
    if (resBox) {
      resBox.style.display = 'none';
      resBox.textContent = '';
    }
  },

  async testAIConnection() {
    const provider = document.getElementById('haven-ai-provider')?.value || 'groq';
    const meta = HavenAI.getProviderMeta(provider);
    const keyInput = document.getElementById('haven-ai-key');
    const btn = document.getElementById('haven-ai-test-btn');
    const resBox = document.getElementById('haven-ai-test-result');
    const select = document.getElementById('haven-ai-model');
    if (!keyInput || !resBox) return;

    const apiKey = keyInput.value.trim();
    if (!apiKey) {
      resBox.style.display = 'block';
      resBox.style.background = 'var(--danger-soft)';
      resBox.style.color = 'var(--danger)';
      resBox.textContent = 'Cole sua chave da API antes de testar.';
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Testando...'; }
    resBox.style.display = 'block';
    resBox.style.background = 'var(--accent-soft)';
    resBox.style.color = 'var(--accent)';
    resBox.textContent = `Conectando ao ${meta.label}...`;

    const res = await HavenAI.testConnection(apiKey, provider);
    if (btn) { btn.disabled = false; btn.textContent = '🔌 Testar Conexão'; }

    if (res.ok) {
      const toggle = document.getElementById('haven-ai-enabled');
      if (toggle) toggle.checked = true;
      resBox.style.background = 'var(--success-soft)';
      resBox.style.color = 'var(--success)';
      resBox.textContent = `✅ Conectado ao ${meta.label}! ${res.models.length} modelo(s) disponível(is). Recomendado: ${res.recommendedModel}`;
      if (select && res.models.length > 0) {
        select.innerHTML = res.models.map(m => `<option value="${this._escapeHtml(m)}" ${m === res.recommendedModel ? 'selected' : ''}>${this._escapeHtml(m)}</option>`).join('');
      }
      Store.haven.saveAIConfig({ availableModels: res.models, availableModelsProvider: provider });
    } else {
      resBox.style.background = 'var(--danger-soft)';
      resBox.style.color = 'var(--danger)';
      resBox.textContent = `❌ ${res.error}`;
    }
  },

  saveAISettings() {
    const provider = document.getElementById('haven-ai-provider')?.value || 'groq';
    const meta = HavenAI.getProviderMeta(provider);
    const enabled = !!document.getElementById('haven-ai-enabled')?.checked;
    const dualAI = document.getElementById('haven-ai-dual') ? !!document.getElementById('haven-ai-dual').checked : true;
    const apiKey = (document.getElementById('haven-ai-key')?.value || '').trim();
    const tavilyKey = (document.getElementById('haven-ai-tavily-key')?.value || '').trim();
    const model = document.getElementById('haven-ai-model')?.value || meta.defaultModels[0];
    const limitRaw = parseInt(document.getElementById('haven-ai-limit')?.value, 10);
    const dailyLimit = isNaN(limitRaw) || limitRaw < 1 ? 50 : limitRaw;

    if (enabled && apiKey.length < 10) {
      Utils.toast('Cole uma chave da API válida para ativar a IA.', 'warning');
      return;
    }

    Store.haven.saveAIConfig({ provider, enabled, dualAI, apiKey, tavilyKey, model, dailyLimit });
    this._refreshAIStatus();
    this.closeAISettings();
    const dualActive = HavenAI.isDualAIActive();
    Utils.toast(
      enabled
        ? (dualActive ? 'Dupla IA ativa (Groq + Meta Muse)!' : `IA do Haven ativada (${meta.label})!`)
        : 'Configurações salvas (modo local).',
      'success'
    );
  },

  // ============================================
  // MENSAGENS ESPECIAIS
  // ============================================
  _getWelcomeMessage() {
    const userName = Store.settings.get().userName || 'Usuário';
    const hour = new Date().getHours();
    let greeting = 'Olá';
    if (hour < 12) greeting = 'Bom dia';
    else if (hour < 18) greeting = 'Boa tarde';
    else greeting = 'Boa noite';

    return `
      <strong>${greeting}, ${this._escapeHtml(userName)}!</strong><br>
      <span style="color: var(--text-secondary);">Toque no microfone para conversar ou escreva abaixo.</span>
      ${!HavenAI.isReady() ? `<div style="margin-top: 10px;"><button class="haven-inline-btn" onclick="Haven.openAISettings()">✨ Ativar IA Gemini (Voz + Respostas)</button></div>` : ''}
    `;
  },

  _getGreeting(userName) {
    const hour = new Date().getHours();
    let greeting = 'Olá';
    if (hour < 12) greeting = 'Bom dia';
    else if (hour < 18) greeting = 'Boa tarde';
    else greeting = 'Boa noite';

    return `${greeting}, ${this._escapeHtml(userName)}! 😊 Como posso te ajudar agora? Precisa de um resumo do dia, salvar algo ou consultar algum dado?`;
  },

  _getHelpMessage() {
    return `
      <strong>🤖 O que o Haven pode fazer por você:</strong><br><br>
      <div style="display: grid; gap: 6px;">
        <div>🎤 <strong>"Salvar: [informação]"</strong> — Guarda na memória</div>
        <div>📋 <strong>"Resumo do dia"</strong> — Panorama completo</div>
        <div>💰 <strong>"Minhas finanças"</strong> — Balanço do mês</div>
        <div>🔥 <strong>"Meus hábitos"</strong> — Status de hoje</div>
        <div>🎯 <strong>"Minhas metas"</strong> — Progresso das metas</div>
        <div>📝 <strong>"Minhas tarefas"</strong> — Anotações ativas</div>
        <div>⏱️ <strong>"Cronômetro"</strong> — Tempo de foco</div>
        <div>🔍 <strong>"Buscar [termo]"</strong> — Procura nas memórias</div>
        <div>🧠 <strong>"Minhas memórias"</strong> — Lista o que salvou</div>
      </div>
      <br>
      <span style="font-size: 0.82rem; color: var(--text-muted);">Você também pode usar o 🎤 para falar por voz!</span>
    `;
  },

  // ============================================
  // UTILITÁRIOS
  // ============================================
  _escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  _truncate(str, len) {
    if (!str) return '';
    return str.length > len ? str.substring(0, len) + '...' : str;
  },

  _timeAgo(dateStr) {
    if (!dateStr) return '';
    const now = new Date();
    const date = new Date(dateStr);
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffH = Math.floor(diffMs / 3600000);
    const diffD = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'agora';
    if (diffMin < 60) return `${diffMin}min atrás`;
    if (diffH < 24) return `${diffH}h atrás`;
    if (diffD < 7) return `${diffD}d atrás`;
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  },

  _getTodayFormatted() {
    return new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
};



/* ============================================
   HAVEN AI — Cliente Multi-Provedor (Modo Híbrido)
   Suporta Groq (grátis sem cartão), OpenRouter (:free) e Gemini
   ============================================ */
const HavenAI = {
  API_BASE: 'https://generativelanguage.googleapis.com/v1beta',

  PROVIDERS: {
    groq: {
      id: 'groq',
      label: 'Groq',
      type: 'openai',
      baseUrl: 'https://api.groq.com/openai/v1',
      keyUrl: 'https://console.groq.com/keys',
      keyLabel: 'Chave da API (Groq Console)',
      placeholder: 'Cole sua chave gsk_...',
      hint: 'Conta gratuita sem cartão (~14.400 req/dia) com suporte completo às ações do Haven.',
      defaultModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b']
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      type: 'openai',
      baseUrl: 'https://openrouter.ai/api/v1',
      keyUrl: 'https://openrouter.ai/keys',
      keyLabel: 'Chave da API (OpenRouter)',
      placeholder: 'Cole sua chave sk-or-...',
      hint: 'Acesso à família Meta Muse (Ember 1.1 :free, Spark 1.3 e Wonder) e modelos :free sem precisar de cartão.',
      defaultModels: ['meta/muse-ember-1.1:free', 'meta/muse-spark-1.3', 'meta/muse-spark-open', 'meta/muse-wonder', 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free']
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      type: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      keyUrl: 'https://aistudio.google.com/apikey',
      keyLabel: 'Chave da API (Google AI Studio)',
      placeholder: 'Cole sua chave AIza...',
      hint: 'Requer cota gratuita ativa no Google AI Studio.',
      defaultModels: ['gemini-2.5-flash', 'gemini-2.0-flash']
    }
  },

  getProviderMeta(provider) {
    return this.PROVIDERS[provider] || this.PROVIDERS.groq;
  },

  isReady() {
    const cfg = Store.haven.getAIConfig();
    return !!(cfg.enabled && cfg.apiKey && cfg.apiKey.trim().length > 10);
  },

  canUse() {
    const cfg = Store.haven.getAIConfig();
    const usage = Store.haven.getAIUsage();
    return usage.count < (cfg.dailyLimit || 50);
  },

  hasGroqKey() {
    const cfg = Store.haven.getAIConfig();
    const key = String(cfg.apiKeys?.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
    return key.length > 10;
  },

  canTranscribeAudio() {
    const cfg = Store.haven.getAIConfig();
    const meta = this.getProviderMeta(cfg.provider);
    const geminiKey = String(cfg.apiKeys?.gemini || (meta.id === 'gemini' ? cfg.apiKey : '') || '').trim();
    return this.hasGroqKey() || geminiKey.length > 10;
  },

  async transcribeAudioGroq(blob, mimeType) {
    const cfg = Store.haven.getAIConfig();
    const apiKey = String(cfg.apiKeys?.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
    if (!apiKey) throw new Error('Chave Groq não configurada.');

    const cleanMime = String(mimeType || 'audio/webm').toLowerCase();
    const ext = cleanMime.includes('mp4') || cleanMime.includes('m4a')
      ? 'm4a'
      : cleanMime.includes('ogg')
        ? 'ogg'
        : 'webm';

    const callWhisper = async (whisperModel) => {
      const form = new FormData();
      form.append('file', blob, `voice.${ext}`);
      form.append('model', whisperModel);
      form.append('language', 'pt');
      form.append('temperature', '0');
      form.append('prompt', 'Haven, Korhaven, Hotmart, Kiwify, Spotify, Strava, Nubank, Inter, PIX, banco, anotação, lembrete, hábito, tarefa, supino reto, halter, agachamento, testosterona, séries, repetições, descanso, hipertrofia, emagrecer, cardio, finanças, metas.');
      form.append('response_format', 'json');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const resp = await fetch(`${this.PROVIDERS.groq.baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey}` },
          body: form,
          signal: controller.signal
        });
        clearTimeout(timer);
        if (!resp.ok) {
          const errBody = await resp.json().catch(() => ({}));
          const err = new Error(errBody?.error?.message || `HTTP ${resp.status}`);
          err.status = resp.status;
          throw err;
        }
        const data = await resp.json();
        return Haven._normalizeVoiceTranscript(data?.text || '');
      } catch (err) {
        clearTimeout(timer);
        throw err;
      }
    };

    try {
      return await callWhisper('whisper-large-v3');
    } catch (err) {
      if (err && (err.status === 429 || err.status === 404 || err.status === 503)) {
        return await callWhisper('whisper-large-v3-turbo');
      }
      throw err;
    }
  },

  _lastBadgeLabel: '',

  isDualAIActive(cfgOverride = null) {
    const cfg = cfgOverride || Store.haven.getAIConfig();
    if (cfg.dualAI === false) return false;
    const keys = cfg.apiKeys || {};
    const hasGroq = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim().length > 10;
    const hasOpenRouter = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim().length > 10;
    return hasGroq && hasOpenRouter;
  },

  selectDualRoute(userText, userLower, fromVoice = false) {
    const text = String(userText || '').trim();
    const low = String(userLower || text.toLowerCase());

    // Ações diretas no app (criar/concluir hábito, lançar gasto, lembrete, cronômetro, abrir aba) → Groq (execução instantânea com tool calling)
    const isAppAction = /\b(cria|crie|criar|adiciona|adicione|marca|marque|conclui|concluir|fiz o habito|ja fiz|já fiz|gastei|recebi|paguei|emprestei|registra|registre|lembrete|me lembre|me lembra|alarme|cronometro|cronômetro|abre a aba|abrir aba|vai pra|ir para|exclui|excluir|apaga|apagar|edita|editar)\b/i.test(low);
    const isDeepReasoning = /\b(analis|planej|estrateg|estratég|conselh|opiniao|opinião|compar|explic|por que|porque|como melhorar|diagnostic|diagnóstic|revisao|revisão|evolucao|evolução|investiment|resumo completo|me ajude a pensar|qual melhor|ideias|rotina completa|negocio|negócio|codigo|código|escreva|redija|discurso|filosof|psicolog|espiritual|mental|carreira|futuro|decisao|decisão|dilema)\b/i.test(low);

    if (isAppAction && !isDeepReasoning) {
      return { order: ['groq', 'openrouter', 'gemini'], mode: 'action', statusText: 'Haven executando...' };
    }
    // Todas as conversas, perguntas e análises → Meta Muse responde (com Groq de backup instantâneo caso dê limite)
    return { order: ['openrouter', 'groq', 'gemini'], mode: 'muse', statusText: 'Haven pensando...' };
  },

  statusLabel() {
    if (!this.isReady()) return 'Local';
    const cfg = Store.haven.getAIConfig();
    const usage = Store.haven.getAIUsage();
    if (this.isDualAIActive(cfg)) {
      return `Groq + Muse: ${usage.count}/${cfg.dailyLimit || 50}`;
    }
    const meta = this.getProviderMeta(cfg.provider);
    return `${meta.label}: ${usage.count}/${cfg.dailyLimit || 50}`;
  },

  _openAIHeaders(apiKey, meta) {
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    };
    if (meta.id === 'openrouter') {
      headers['HTTP-Referer'] = (typeof location !== 'undefined' && location.origin && location.origin !== 'null') ? location.origin : 'https://korhaven.app';
      headers['X-Title'] = 'Korhaven Dashboard';
    }
    return headers;
  },

  async testConnection(apiKey, provider) {
    const cfg = Store.haven.getAIConfig();
    const meta = this.getProviderMeta(provider || cfg.provider);
    if (meta.type === 'openai') {
      return this._testOpenAIConnection(apiKey, meta);
    }
    return this._testGeminiConnection(apiKey);
  },

  async _testOpenAIConnection(apiKey, meta) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const resp = await fetch(`${meta.baseUrl}/models`, {
        headers: this._openAIHeaders(apiKey, meta),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        const msg = errData?.error?.message || `Erro HTTP ${resp.status}`;
        return { ok: false, error: resp.status === 401 || resp.status === 403 ? 'Chave de API inválida ou sem permissão.' : msg };
      }

      const data = await resp.json();
      let rawModels = (data.data || []).map(m => m.id).filter(Boolean);

      if (meta.id === 'groq') {
        rawModels = rawModels.filter(id => !/whisper|tts|guard|prompt-guard|orpheus|playai|distil-whisper/i.test(id));
        const rank = (id) => {
          if (id === 'llama-3.3-70b-versatile') return 1000;
          if (id === 'llama-3.1-8b-instant') return 900;
          if (/qwen/i.test(id)) return 800;
          if (/llama-4/i.test(id)) return 750;
          if (/llama/i.test(id)) return 700;
          return 100;
        };
        rawModels.sort((a, b) => rank(b) - rank(a));
      } else if (meta.id === 'openrouter') {
        rawModels = rawModels.filter(id => (id.endsWith(':free') || /meta\/muse-|muse-(ember|spark|wonder|glimmer)/i.test(id)) && !/image|vision-only|tts|embedding/i.test(id));
        const rank = (id) => {
          if (/muse-ember.*:free/i.test(id)) return 1050;
          if (/muse-spark-1\.3/i.test(id)) return 980;
          if (/muse-spark/i.test(id)) return 960;
          if (/muse-wonder/i.test(id)) return 950;
          if (/llama-3\.3-70b-instruct:free/i.test(id)) return 940;
          if (/muse-ember/i.test(id)) return 930;
          if (/muse-glimmer/i.test(id)) return 920;
          if (/gemma-3-27b-it:free/i.test(id)) return 900;
          if (/qwen.*:free/i.test(id)) return 850;
          if (/llama/i.test(id)) return 700;
          return 100;
        };
        rawModels.sort((a, b) => rank(b) - rank(a));
      }

      if (rawModels.length === 0) rawModels = [...meta.defaultModels];
      return { ok: true, models: rawModels, recommendedModel: rawModels[0] };
    } catch (err) {
      return { ok: false, error: this.friendlyError(err) };
    }
  },

  async _testGeminiConnection(apiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const resp = await fetch(`${this.API_BASE}/models?key=${encodeURIComponent(apiKey)}`, { signal: controller.signal });
      clearTimeout(timer);

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        const msg = errData?.error?.message || `Erro HTTP ${resp.status}`;
        return { ok: false, error: resp.status === 400 || resp.status === 401 || resp.status === 403 ? 'Chave de API inválida ou sem permissão.' : msg };
      }

      const data = await resp.json();
      const rawModels = (data.models || [])
        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map(m => m.name.replace(/^models\//, ''))
        .filter(name => name.includes('gemini') && !/embedding|imagen|veo|tts|audio|robotics/i.test(name));

      // Ordena priorizando os modelos Flash mais recentes (pela versão numérica)
      rawModels.sort((a, b) => {
        const score = (n) => {
          let s = 0;
          const v = n.match(/gemini-(\d+(?:\.\d+)?)/i);
          if (v) s += parseFloat(v[1]) * 100;
          if (/flash/i.test(n)) s += 50;
          if (/lite/i.test(n)) s -= 20;
          if (/exp|preview/i.test(n)) s -= 10;
          if (/pro/i.test(n)) s -= 5;
          return s;
        };
        return score(b) - score(a);
      });

      if (rawModels.length === 0) {
        return { ok: false, error: 'Nenhum modelo Gemini compatível encontrado para esta chave.' };
      }

      return { ok: true, models: rawModels, recommendedModel: rawModels[0] };
    } catch (err) {
      return { ok: false, error: this.friendlyError(err) };
    }
  },

  _toOpenAISchema(schema) {
    if (!schema || typeof schema !== 'object') return schema;
    if (Array.isArray(schema)) return schema.map(item => this._toOpenAISchema(item));
    const out = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k === 'type' && typeof v === 'string') {
        out[k] = v.toLowerCase();
      } else if (v && typeof v === 'object') {
        out[k] = this._toOpenAISchema(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  },

  _toOpenAITools() {
    return this._toolDeclarations().map(fn => ({
      type: 'function',
      function: {
        name: fn.name,
        description: fn.description,
        parameters: this._toOpenAISchema(fn.parameters)
      }
    }));
  },

  async _callOpenAI(payload, apiKey, model, meta) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const resp = await fetch(`${meta.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this._openAIHeaders(apiKey, meta),
        body: JSON.stringify({ ...payload, model }),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const err = new Error(errBody?.error?.message || `HTTP ${resp.status}`);
        err.status = resp.status;
        throw err;
      }
      return await resp.json();
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  },

  async _callOpenAIAutoModel(payload, apiKey, model, meta) {
    try {
      return { data: await this._callOpenAI(payload, apiKey, model, meta), model };
    } catch (err) {
      const isGone = err && (err.status === 404 || /decommissioned|not found|no longer supported/i.test(err.message || ''));
      const isOverloaded = err && (err.status === 503 || err.status === 429 || err.status === 500);
      if (!isGone && !isOverloaded) throw err;

      const cfg = Store.haven.getAIConfig();
      let savedModels = Array.isArray(cfg.availableModels) && cfg.availableModelsProvider === meta.id
        ? cfg.availableModels
        : [];
      if (isGone && savedModels.length === 0) {
        const live = await this._testOpenAIConnection(apiKey, meta).catch(() => null);
        if (live && live.ok && live.models.length) {
          savedModels = live.models;
          Store.haven.saveAIConfig({ availableModels: live.models, availableModelsProvider: meta.id });
        }
      }
      const pool = Array.from(new Set([...meta.defaultModels, ...savedModels])).filter(m => m !== model);
      let lastErr = err;
      for (const nextModel of pool.slice(0, 4)) {
        try {
          if (err && err.status === 429) {
            await new Promise(r => setTimeout(r, 650));
          }
          const data = await this._callOpenAI(payload, apiKey, nextModel, meta);
          if (isGone) Store.haven.saveAIConfig({ model: nextModel });
          return { data, model: nextModel };
        } catch (e2) {
          if (e2 && e2.status !== 404) lastErr = e2;
        }
      }
      throw lastErr;
    }
  },

  // Se o modelo falhar por descontinuação (404) ou sobrecarga (503/429), tenta outro modelo automaticamente
  async _callGeminiAutoModel(payload, apiKey, model) {
    try {
      return { data: await this._callGemini(payload, apiKey, model), model };
    } catch (err) {
      const isGone = err && (err.status === 404 || /no longer available|not found/i.test(err.message || ''));
      const isOverloaded = err && (err.status === 503 || err.status === 429 || err.status === 500);
      if (!isGone && !isOverloaded) throw err;

      const cfg = Store.haven.getAIConfig();
      let fallbacks = Array.isArray(cfg.availableModels) ? cfg.availableModels.filter(m => m !== model) : [];

      if (isGone) {
        const suggested = String(err.message || '').match(/models\/(gemini-[\w.\-]+)/gi) || [];
        const candidates = suggested.map(s => s.replace(/^models\//i, '')).filter(m => m !== model);
        if (candidates.length) fallbacks = [...candidates, ...fallbacks];
      }

      if (fallbacks.length === 0) {
        const res = await this._testGeminiConnection(apiKey);
        if (res.ok) {
          fallbacks = res.models.filter(m => m !== model);
          Store.haven.saveAIConfig({ availableModels: res.models, availableModelsProvider: 'gemini' });
        }
      }

      const nextModel = fallbacks[0];
      if (!nextModel) throw err;

      if (isGone) Store.haven.saveAIConfig({ model: nextModel });
      return { data: await this._callGemini(payload, apiKey, nextModel), model: nextModel };
    }
  },

  _BRAIN_CACHE_KEY: 'korhaven_haven_brain_cache_v2',

  _getBrainCache() {
    try {
      const raw = localStorage.getItem(this._BRAIN_CACHE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      const now = Date.now();
      const valid = arr.filter(it => it && it.expiresAt > now);
      if (valid.length !== arr.length) {
        localStorage.setItem(this._BRAIN_CACHE_KEY, JSON.stringify(valid));
      }
      return valid;
    } catch (e) {
      return [];
    }
  },

  _saveBrainCache({ key, type, query, summary, payload, stageHtml = '', stageTitle = '', ttlMs = 3600000 }) {
    try {
      const normKey = Haven._norm(key || query || '').trim();
      if (!normKey || normKey.length < 3) return;
      const keywords = Haven._extractKeywords ? Haven._extractKeywords(normKey) : normKey.split(/\s+/).filter(w => w.length >= 4);
      const now = Date.now();
      const list = this._getBrainCache().filter(it => !(it.type === type && it.key === normKey));
      list.unshift({
        key: normKey,
        type,
        query: String(query || '').slice(0, 140),
        keywords,
        summary: String(summary || '').slice(0, 320),
        payload: payload || null,
        stageHtml: stageHtml || '',
        stageTitle: stageTitle || '',
        createdAt: now,
        expiresAt: now + ttlMs
      });
      localStorage.setItem(this._BRAIN_CACHE_KEY, JSON.stringify(list.slice(0, 60)));
    } catch (e) { /* ignore quota */ }
  },

  _findBrainCache(type, queryOrLower) {
    const normQ = Haven._norm(queryOrLower || '').trim();
    if (!normQ || normQ.length < 3) return null;
    const list = this._getBrainCache().filter(it => it.type === type);
    if (!list.length) return null;
    const exact = list.find(it => it.key === normQ);
    if (exact) return exact;
    const qWords = Haven._extractKeywords ? Haven._extractKeywords(normQ) : normQ.split(/\s+/).filter(w => w.length >= 4);
    if (qWords.length < 2) return null;
    let best = null;
    let bestScore = 0;
    for (const it of list) {
      const kws = Array.isArray(it.keywords) ? it.keywords : [];
      if (!kws.length) continue;
      const overlap = qWords.filter(w => kws.includes(w)).length;
      const ratio = overlap / Math.max(qWords.length, kws.length);
      if (overlap >= 2 && ratio >= 0.72 && ratio > bestScore) {
        bestScore = ratio;
        best = it;
      }
    }
    return best;
  },

  _isDynamicOrActionPrompt(lower) {
    const l = Haven._norm(lower || '');
    if (!l) return true;
    const actionRe = /\b(cria|criar|adiciona|adicionar|registra|registrar|marca|marcar|conclui|concluir|apaga|apagar|exclui|excluir|edita|editar|inicia|iniciar|pausa|pausar|liga|ligar|desliga|desligar|toca|tocar|pula|pular|abre|abrir|vai para|monta|montar|gera|gerar|atualiza|atualizar|salva|salvar|transfere|transferir|deposita|depositar|saca|sacar|paga|pagar|muda|mudar|altera|alterar|define|definir)\b/;
    const liveRe = /\b(agora|nesse momento|atualiza|atualizado|ao vivo|ultimas|cotacao|dolar|euro|bitcoin|previsao|clima|tempo hoje|ja fiz|fiz hoje|meu saldo|quanto tenho|quanto gastei|financas|investimento|investimentos|caixinha|caixinhas|divida|dividas|cartao|nubank|inter)\b/;
    return actionRe.test(l) || liveRe.test(l);
  },

  async ask(userText, userLower, audioPart = null, fromVoice = false) {
    if (!audioPart && !this._isDynamicOrActionPrompt(userLower)) {
      const cachedQa = this._findBrainCache('qa', userLower);
      if (cachedQa && cachedQa.payload?.replyHtml) {
        if (cachedQa.stageHtml) Haven.projectStage(cachedQa.stageHtml, cachedQa.stageTitle || 'CÉREBRO · MEMÓRIA');
        this._lastBadgeLabel = '🧠 Cérebro · 0 créditos';
        return cachedQa.payload.replyHtml;
      }
    }
    const cfg = Store.haven.getAIConfig();
    const keys = cfg.apiKeys || {};
    const primary = this.getProviderMeta(cfg.provider).id;
    const dualActive = !audioPart && this.isDualAIActive(cfg);

    let orderedProviders = [primary, ...['groq', 'openrouter', 'gemini'].filter(p => p !== primary)];
    let routeMode = '';
    if (dualActive) {
      const route = this.selectDualRoute(userText, userLower, fromVoice);
      orderedProviders = route.order;
      routeMode = route.mode;
      const stateText = document.getElementById('haven-orb-state-text');
      if (stateText && route.statusText) stateText.textContent = route.statusText;
    }

    const candidates = orderedProviders.filter((p) => {
      const k = p === primary ? (cfg.apiKey || keys[p] || '') : (keys[p] || '');
      return String(k).trim().length > 10;
    });

    if (candidates.length === 0) {
      const meta = this.getProviderMeta(primary);
      this._lastBadgeLabel = meta.label;
      return meta.type === 'openai'
        ? this._askOpenAI(cfg, meta, userText, userLower)
        : this._askGemini(cfg, userText, userLower, audioPart);
    }

    let lastErr = null;
    for (const pid of candidates) {
      const meta = this.getProviderMeta(pid);
      const pKey = (pid === primary ? (cfg.apiKey || keys[pid] || '') : (keys[pid] || '')).trim();
      const savedModel = (cfg.modelsByProvider && cfg.modelsByProvider[pid])
        ? cfg.modelsByProvider[pid]
        : (pid === primary ? cfg.model : meta.defaultModels[0]);
      const pCfg = {
        ...cfg,
        provider: pid,
        apiKey: pKey,
        model: savedModel || meta.defaultModels[0]
      };
      try {
        const result = meta.type === 'openai'
          ? await this._askOpenAI(pCfg, meta, userText, userLower)
          : await this._askGemini(pCfg, userText, userLower, audioPart);
        const providerTag = pid === 'openrouter'
          ? (/muse/i.test(pCfg.model || '') ? 'Meta Muse' : 'OpenRouter')
          : meta.label;
        const modeTag = dualActive
          ? (pid === 'openrouter' ? '' : (routeMode === 'action' ? ' · Ação' : ' · Backup'))
          : '';
        this._lastBadgeLabel = `${providerTag}${modeTag}`;
        if (!audioPart && !this._isDynamicOrActionPrompt(userLower) && !String(result || '').includes('haven-ai-action-chip')) {
          this._saveBrainCache({
            key: userLower,
            type: 'qa',
            query: userText,
            summary: String(result || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            payload: { replyHtml: result },
            ttlMs: 3 * 60 * 60 * 1000
          });
        }
        return result;
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || '').toLowerCase();
        const shouldFailover = !err?.status || [401, 402, 403, 404, 429, 500, 502, 503].includes(err.status) || /quota|credit|limit|rate|capacity|timeout|abort/.test(msg);
        if (!shouldFailover) throw err;
        console.warn(`[HavenAI Failover] ${meta.label} falhou (${err.status || err.message}), tentando próximo provedor...`);
      }
    }
    throw lastErr;
  },

  _extractInlineToolCalls(text) {
    const src = String(text || '');
    const calls = [];
    const fnRegex = /(?:<tool_call>\s*)?<function=([a-zA-Z0-9_]+)>([\s\S]*?)<\/function>(?:\s*<\/tool_call>)?/gi;
    let match;
    while ((match = fnRegex.exec(src)) !== null) {
      const name = match[1].trim();
      const body = (match[2] || '').trim();
      const args = {};
      const paramRegex = /<parameter=([a-zA-Z0-9_]+)>([\s\S]*?)<\/parameter>/gi;
      let pMatch;
      let foundParam = false;
      while ((pMatch = paramRegex.exec(body)) !== null) {
        foundParam = true;
        args[pMatch[1].trim()] = (pMatch[2] || '').trim();
      }
      if (!foundParam && body.startsWith('{')) {
        try {
          Object.assign(args, JSON.parse(body));
        } catch (e) { }
      }
      calls.push({ name, args });
    }
    const cleaned = src
      .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, '')
      .replace(/<function=[a-zA-Z0-9_]+>[\s\S]*?<\/function>/gi, '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/<think>[\s\S]*$/gi, '')
      .trim();
    return { calls, cleaned };
  },

  _extractMessageText(msg) {
    if (!msg) return '';
    if (typeof msg.content === 'string') return msg.content;
    if (Array.isArray(msg.content)) {
      return msg.content
        .map(p => (typeof p === 'string' ? p : (p?.text || p?.content || '')))
        .join('\n');
    }
    return '';
  },

  _selectOpenAITools(userLower, includeMemories) {
    const all = this._toOpenAITools();
    const low = Haven._norm(userLower || '');
    const pick = (names) => all.filter(t => names.includes(t.function.name));

    if (/^(?:ei|oi|ola|fala|salve|eae|e ai|bom dia|boa tarde|boa noite|tudo bem|tudo certo|haven|raven|ravel|javi|havi|ravi|harv|harvey)(?:\s+(?:haven|raven|ravel|javi|havi|ravi|harv|harvey|tudo bem|tudo certo|como vai|beleza))?[\s,!?.]*$/i.test(low)) {
      return [];
    }

    if (/(spotify|music|musica|toca|tocar|playlist|som |faixa|pausa|pular|proxima|anterior|cantor|banda)/i.test(low)) {
      return pick(['controlar_spotify', 'navegar_aba']);
    }
    if (/\b(anota|anotacao|anotar|lembra|lembrar|lembrete|salva|salvar|guarda|guardar|pendencia|recado|nao me deixa esquecer)\b/i.test(low) && !/\b(notic|clima|previs)\b/i.test(low)) {
      return pick(['criar_anotacao_diaria', 'salvar_memoria', 'buscar_memorias', 'criar_habito', 'criar_meta', 'navegar_aba']);
    }
    if (!includeMemories || /\b(como esta|como estao|atualmente|mercado|tendencia|trafego|meta ads|google ads|tiktok ads|infoproduto|marketing|notic|clima|tempo|previs|dolar|euro|bitcoin|internet|web|quem e|o que e|quebr|ia |inteligencia|pesquis)\b/i.test(low)) {
      const webTools = pick(['pesquisar_web', 'buscar_noticias', 'consultar_clima']);
      if (webTools.length > 0) return webTools;
    }
    if (/(habito|rotina|streak)/i.test(low)) {
      return pick(['criar_habito', 'concluir_habito', 'editar_ou_excluir_item', 'navegar_aba']);
    }
    if (/(gast|despes|receit|financ|dinheir|pix|cofrinh|divid)/i.test(low)) {
      return pick(['registrar_transacao', 'gerenciar_cofrinho', 'gerenciar_divida', 'editar_ou_excluir_item']);
    }
    if (/(treino|academia|supino|agachamento|musculacao|ficha|corrida|corri|km|strava|pace|dieta|caloria|hipertrofia|emagrecer|halter|serie|descanso)/i.test(low)) {
      return pick(['montar_treino_coach', 'registrar_treino', 'registrar_corrida', 'sincronizar_strava', 'navegar_aba']);
    }
    if (/\b(metas?|objetivos?|conquistas?|anotacoes?|anotacao|lembretes?|evolucao|cronometro|foco|midias?|frases?|aba|abrir)\b/i.test(low)) {
      return pick(['criar_meta', 'atualizar_meta', 'gerenciar_conquista', 'criar_anotacao_diaria', 'registrar_evolucao', 'controlar_cronometro', 'registrar_foco', 'salvar_midia', 'salvar_frase', 'navegar_aba']);
    }
    return pick(['pesquisar_web', 'buscar_noticias', 'consultar_clima', 'registrar_transacao', 'criar_habito', 'concluir_habito', 'criar_anotacao_diaria', 'salvar_memoria']);
  },

  async _askOpenAI(cfg, meta, userText, userLower) {
    let model = cfg.model || meta.defaultModels[0];
    if (meta.id === 'groq' && /^gemini-/i.test(model)) model = meta.defaultModels[0];
    if (meta.id === 'openrouter' && /^gemini-/i.test(model)) model = meta.defaultModels[0];
    const apiKey = cfg.apiKey.trim();

    const isRecall = Haven._isRecallQuestion(userLower || '') || /\b(memoria|memória|lembr|salvei|anotei)\b/i.test(userLower || '');
    const isGeneralWorld = !isRecall && /\b(eleic|eleiç|president|ministr|notic|notíc|clima|tempo|previs|dolar|dólar|euro|bitcoin|nvidia|rubin|jogo|placar|campeao|campeão|o que e|o que é|quem e|quem é|quem ganhou|me fale|fale sobre|codigo|código|internet|2025|2026|2027)\b/i.test(userLower || '');
    const includeMemories = !isGeneralWorld;

    const historyMsgs = this._buildHistoryContents(true).slice(-10).map(m => ({
      role: m.role === 'model' ? 'assistant' : 'user',
      content: (m.parts || []).map(p => p.text || '').join('\n').slice(0, 900)
    })).filter(m => m.content);

    const messages = [
      { role: 'system', content: this._buildSystemPrompt(userLower, includeMemories) },
      ...historyMsgs,
      { role: 'user', content: userText || 'Responda em português ao usuário.' }
    ];

    const tools = this._selectOpenAITools(userLower, includeMemories);
    Store.haven.incrementAIUsage();

    const wantsDetail = /\b(detalh|explica melhor|aprofund|passo a passo|completo|tudo sobre|me explica tudo)\b/i.test(userLower || '');
    // Modelos de raciocínio no OpenRouter (Meta Muse) consomem max_tokens no pensamento interno; dar folga evita resposta vazia
    const maxTok = meta.id === 'openrouter'
      ? (wantsDetail ? 2200 : 1200)
      : (wantsDetail ? 900 : 420);
    const firstPayload = { messages, tools, tool_choice: 'auto', temperature: 0.7, max_tokens: maxTok };
    if (meta.id === 'groq') firstPayload.parallel_tool_calls = false;
    if (meta.id === 'openrouter' && /muse/i.test(model)) {
      firstPayload.reasoning = { effort: wantsDetail ? 'medium' : 'low' };
    }

    let first;
    try {
      first = await this._callOpenAIAutoModel(firstPayload, apiKey, model, meta);
    } catch (err) {
      if (err && err.status === 400 && /tool|function|schema|call|reasoning/i.test(err.message || '')) {
        first = await this._callOpenAIAutoModel({ messages, temperature: 0.7, max_tokens: maxTok }, apiKey, model, meta);
      } else {
        throw err;
      }
    }
    let data = first.data;
    model = first.model;

    // Se o modelo devolveu content vazio e sem tool_calls (comum em modelos free com tools), tenta uma vez sem tools
    const firstMsgCheck = data?.choices?.[0]?.message || {};
    const firstHasTools = Array.isArray(firstMsgCheck.tool_calls) && firstMsgCheck.tool_calls.length > 0;
    const firstHasText = this._extractInlineToolCalls(this._extractMessageText(firstMsgCheck)).cleaned.length > 0;
    if (!firstHasTools && !firstHasText) {
      try {
        const retryNoTools = await this._callOpenAIAutoModel(
          { messages, temperature: 0.7, max_tokens: Math.max(maxTok, 1400) },
          apiKey,
          model,
          meta
        );
        data = retryNoTools.data;
        model = retryNoTools.model;
      } catch (e) { }
    }

    const assistantMsg = data?.choices?.[0]?.message || {};
    const toolCalls = Array.isArray(assistantMsg.tool_calls) ? assistantMsg.tool_calls : [];
    const inlineParsed = toolCalls.length === 0 ? this._extractInlineToolCalls(this._extractMessageText(assistantMsg)) : { calls: [], cleaned: '' };
    const actionBadges = [];

    if (toolCalls.length > 0) {
      const toolResults = [];
      for (const tc of toolCalls) {
        const fnName = tc?.function?.name;
        let parsedArgs = {};
        try {
          parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const exec = await this._executeTool(fnName, parsedArgs || {});
        if (exec.badgeHtml) actionBadges.push(exec.badgeHtml);
        toolResults.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(exec.result || { ok: true })
        });
      }

      const nextMessages = [
        ...messages,
        {
          role: 'assistant',
          content: assistantMsg.content || null,
          tool_calls: toolCalls
        },
        ...toolResults
      ];

      const nextRes = await this._callOpenAIAutoModel({ messages: nextMessages, temperature: 0.78, max_tokens: maxTok }, apiKey, model, meta);
      data = nextRes.data;
      model = nextRes.model;
    } else if (inlineParsed.calls.length > 0) {
      const inlineSummaries = [];
      for (const ic of inlineParsed.calls) {
        const exec = await this._executeTool(ic.name, ic.args || {});
        if (exec.badgeHtml) actionBadges.push(exec.badgeHtml);
        inlineSummaries.push(`Resultado de ${ic.name}: ${JSON.stringify(exec.result || { ok: true })}`);
      }

      const nextMessages = [
        ...messages,
        { role: 'assistant', content: inlineParsed.cleaned || 'Consultando dados solicitados.' },
        { role: 'user', content: `Use estes dados reais obtidos agora para responder à pergunta anterior em português natural (sem mostrar tags XML ou JSON):\n${inlineSummaries.join('\n')}` }
      ];

      const nextRes = await this._callOpenAIAutoModel({ messages: nextMessages, temperature: 0.78, max_tokens: maxTok }, apiKey, model, meta);
      data = nextRes.data;
      model = nextRes.model;
    }

    const rawReply = this._extractMessageText(data?.choices?.[0]?.message);
    let parsedFinal = this._extractInlineToolCalls(rawReply);

    // Se a IA ainda emitiu outra chamada de ferramenta na 2ª rodada, executa mais uma vez
    if (parsedFinal.calls.length > 0) {
      const extraSummaries = [];
      for (const ic of parsedFinal.calls) {
        const exec = await this._executeTool(ic.name, ic.args || {});
        if (exec.badgeHtml) actionBadges.push(exec.badgeHtml);
        extraSummaries.push(`${ic.name}: ${JSON.stringify(exec.result || { ok: true })}`);
      }
      const finalMsgs = [
        ...messages,
        { role: 'user', content: `Responda diretamente ao usuário em português natural usando estes resultados (PROIBIDO usar tags XML ou <tool_call>):\n${extraSummaries.join('\n')}` }
      ];
      data = await this._callOpenAI({ messages: finalMsgs, temperature: 0.7, max_tokens: Math.max(maxTok, 1200) }, apiKey, model, meta);
      parsedFinal = this._extractInlineToolCalls(this._extractMessageText(data?.choices?.[0]?.message));
    }

    let textReply = parsedFinal.cleaned;
    if (!textReply && actionBadges.length > 0) {
      textReply = 'Aqui estão as informações encontradas:';
    }
    // Se mesmo assim veio vazio, lança erro 502 para o failover automático da Dupla IA acionar o Groq/Gemini na hora!
    if (!textReply && actionBadges.length === 0) {
      const emptyErr = new Error('A IA retornou resposta vazia.');
      emptyErr.status = 502;
      throw emptyErr;
    }
    // Rede de segurança anti-alucinação: se a IA afirmou que criou hábito sem chamar ferramenta, cria de verdade
    if (actionBadges.length === 0 && /(criei|adicionei|marquei|registrei|agendei)\s+(o|um)?\s*h[áa]bito/i.test(textReply || '') && Store.habits) {
      const { nome, hora } = Haven._extractHabitFromText(userText || '');
      const exec = await this._executeTool('criar_habito', { nome, horario_lembrete: hora || '' });
      if (exec && exec.badgeHtml) actionBadges.push(exec.badgeHtml);
    }
    let html = textReply ? this._formatMarkdown(textReply) : 'Não recebi texto da IA nesta tentativa — tente perguntar novamente.';
    if (actionBadges.length > 0) {
      html += `<div class="haven-ai-actions-box">${actionBadges.join('')}</div>`;
    }
    return html;
  },

  async _askGemini(cfg, userText, userLower, audioPart = null) {
    let model = cfg.model || 'gemini-2.5-flash';
    const apiKey = cfg.apiKey.trim();

    const userParts = audioPart
      ? [{ text: userText || 'Ouça o áudio do usuário em português e responda naturalmente.' }, audioPart]
      : [{ text: userText || '' }];

    const contents = [
      ...this._buildHistoryContents(true),
      { role: 'user', parts: userParts }
    ];

    const isRecall = Haven._isRecallQuestion(userLower || '') || /\b(memoria|memória|lembr|salvei|anotei)\b/i.test(userLower || '');
    const isGeneralWorld = !isRecall && /\b(eleic|eleiç|president|ministr|notic|notíc|clima|tempo|previs|dolar|dólar|euro|bitcoin|nvidia|rubin|jogo|placar|campeao|campeão|o que e|o que é|quem e|quem é|quem ganhou|me fale|fale sobre|2025|2026|2027)\b/i.test(userLower || '');
    const includeMemories = !isGeneralWorld;
    const systemInstruction = { parts: [{ text: this._buildSystemPrompt(userLower, includeMemories) }] };
    const tools = [{ functionDeclarations: this._toolDeclarations() }];

    Store.haven.incrementAIUsage();
    const first = await this._callGeminiAutoModel({ contents, systemInstruction, tools }, apiKey, model);
    let data = first.data;
    model = first.model;

    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const fnCalls = parts.filter(p => p.functionCall);

    let actionBadges = [];

    // Executa ações pedidas pela IA (function calling) e pede a resposta final
    if (fnCalls.length > 0) {
      const fnResponses = [];
      for (const part of fnCalls) {
        const { name, args } = part.functionCall;
        const exec = await this._executeTool(name, args || {});
        if (exec.badgeHtml) actionBadges.push(exec.badgeHtml);
        fnResponses.push({
          functionResponse: { name, response: exec.result }
        });
      }

      const nextContents = [
        ...contents,
        { role: 'model', parts },
        { role: 'user', parts: fnResponses }
      ];

      data = await this._callGemini({ contents: nextContents, systemInstruction, tools }, apiKey, model);
    }

    const finalParts = data?.candidates?.[0]?.content?.parts || [];
    const textReply = finalParts.filter(p => p.text).map(p => p.text).join('\n').trim();

    let html = textReply ? this._formatMarkdown(textReply) : 'Pronto! Ação executada.';
    if (actionBadges.length > 0) {
      html += `<div class="haven-ai-actions-box">${actionBadges.join('')}</div>`;
    }
    return html;
  },

  async _callGemini(payload, apiKey, model) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const url = `${this.API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        const err = new Error(errBody?.error?.message || `HTTP ${resp.status}`);
        err.status = resp.status;
        throw err;
      }
      return await resp.json();
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  },

  _getAccurateFinancesSnapshot() {
    const fin = Store.finances;
    if (!fin) return {};
    const bankAccounts = fin.getAccounts ? fin.getAccounts() : [];
    const accountsTotal = bankAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);

    const rawInv = fin.getInvestments ? fin.getInvestments() : [];
    const invItems = rawInv.map(i => {
      const calc = (typeof Finances !== 'undefined' && typeof Finances._investValue === 'function')
        ? Finances._investValue(i)
        : (() => {
            const movs = Array.isArray(i.movements) ? i.movements : [];
            const dep = movs.filter(m => m.type === 'deposit').reduce((s, m) => s + (Number(m.amount) || 0), 0);
            const wd = movs.filter(m => m.type === 'withdraw').reduce((s, m) => s + (Number(m.amount) || 0), 0);
            const net = Math.max(0, dep - wd);
            return { value: Number(i.current ?? net) || 0, net, profit: 0 };
          })();
      return { ...i, _val: Number(calc.value || 0), _net: Number(calc.net || 0), _profit: Number(calc.profit || 0) };
    });
    const totalInv = invItems.reduce((s, i) => s + i._val, 0);
    const totalInvProfit = invItems.reduce((s, i) => s + i._profit, 0);
    const investLine = invItems.length > 0
      ? `INVESTIMENTOS E CAIXINHAS (Patrimônio Total R$${totalInv.toFixed(2)}, Lucro R$${totalInvProfit.toFixed(2)}): ${invItems.map(i => `${i.name} [${i.type || 'CDB'}${i.institution ? ' · ' + i.institution : ''}] Saldo atual R$${i._val.toFixed(2)} (Aplicado R$${i._net.toFixed(2)}, ${Number(i.yieldRate || 0)}% a.a.${i.target ? `, meta R$${Number(i.target).toFixed(0)}` : ''})`).join('; ')}`
      : '';

    const loans = fin.getLoans ? fin.getLoans() : [];
    const loansLine = loans.length > 0
      ? `EMPRÉSTIMOS: ${loans.map(l => `${l.person || 'Pessoa'} (R$${Number(l.amount || 0).toFixed(2)}, juros ${Number(l.interestRate || 0)}%, ${l.status === 'paid' ? 'quitado' : 'em aberto'}${l.dueDate ? ', vence ' + l.dueDate : ''})`).join('; ')}`
      : '';

    const savingGoals = fin.getSavingGoals ? fin.getSavingGoals() : [];
    const goalsTotal = savingGoals.reduce((s, g) => s + Number(g.current ?? g.currentAmount ?? 0), 0);
    const goalsLine = savingGoals.length > 0
      ? `COFRINHOS / METAS DE ECONOMIA (Total guardado R$${goalsTotal.toFixed(2)}): ${savingGoals.map(g => `${g.title || g.name} (Guardado R$${Number(g.current ?? g.currentAmount ?? 0).toFixed(2)} de R$${Number(g.target ?? g.targetAmount ?? 0).toFixed(2)})`).join('; ')}`
      : '';

    const debts = fin.getDebts ? fin.getDebts() : [];
    const openDebts = debts.filter(d => !d.paid && Number(d.remaining ?? d.total ?? d.totalAmount ?? d.amount ?? 0) > 0);
    const totalDebt = openDebts.reduce((s, d) => s + Number(d.remaining ?? d.total ?? d.totalAmount ?? d.amount ?? 0), 0);
    const debtsLine = debts.length > 0
      ? `DÍVIDAS (${openDebts.length} em aberto, Total pendente R$${totalDebt.toFixed(2)}): ${debts.map(d => {
          const rem = Number(d.remaining ?? d.total ?? d.totalAmount ?? d.amount ?? 0);
          const tot = Number(d.total ?? d.totalAmount ?? d.amount ?? rem);
          return `${d.title || d.name} (${d.paid ? 'quitada' : `Falta R$${rem.toFixed(2)} de R$${tot.toFixed(2)}`}${d.dueDate ? `, vence ${d.dueDate}` : ''})`;
        }).join('; ')}`
      : '';

    return { bankAccounts, accountsTotal, totalInv, investLine, loansLine, goalsTotal, goalsLine, totalDebt, debtsLine };
  },

  _buildSystemPrompt(userLower, includeMemories = true) {
    const brainRules = Haven.getBrainRules ? Haven.getBrainRules() : { nickname: '', rules: [] };
    const userName = brainRules.nickname || Store.settings.get().userName || 'Usuário';
    const now = new Date();
    const todayIso = Utils.today();
    const nowTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const rulesBlock = (brainRules.nickname || brainRules.rules.length)
      ? `REGRAS PERMANENTES DO CÉREBRO (OBRIGATÓRIO SEGUIR SEMPRE): ${brainRules.nickname ? `Chame o usuário sempre de "${brainRules.nickname}". ` : ''}${brainRules.rules.length ? `Regras extras: ${brainRules.rules.join(' | ')}.` : ''}`
      : '';
    const lines = [
      `IDENTIDADE E NOME (OBRIGATÓRIO): Seu nome é Haven (pronúncia "Rêiven") e você é o auxiliar e CONSELHEIRO pessoal de ${userName} no estilo J.A.R.V.I.S.: inteligente, sincero, perspicaz, humano e estratégico. Por falhas do microfone/voz, você pode ser chamado de "Raven", "Ravel", "Javi", "Havi", "Ravi", "Harv", "Harvey", "Reiven" ou "Heiven" — entenda SEMPRE que o usuário está falando com VOCÊ (Haven), nunca ache que esse é o nome dele.`,
      ...(rulesBlock ? [rulesBlock] : []),
      `PAPEL DE CONSELHEIRO SINCERO E CURIOSIDADE GENUÍNA (PROIBIDO CONCORDAR COM TUDO):`,
      `- NUNCA seja bajulador nem concorde automaticamente com tudo que ${userName} disser só para agradar. Como um conselheiro real, se você notar furo lógico, risco alto, contradição, ou se não souber se um traço/afirmação realmente acontece na prática, QUESTIONE com respeito, firmeza e inteligência (ex: "Entendi sua ideia, mas deixa eu testar um ponto: ...", "Isso acontece mesmo na prática ou está mais no papel?").`,
      `- Em conversas abertas, ideias, projetos, rotina, finanças, treinos ou desabafos, NÃO seja seco nem fique na superfície. Pense junto com ${userName}, conecte com as memórias e dados dele, investigue para conhecê-lo de verdade e feche com **1 pergunta investigativa natural** (para descobrir preferências, hábitos, limites ou a real motivação por trás daquilo e guardar para o futuro).`,
      `- CONTINUIDADE E MUDANÇA DE ASSUNTO (OBRIGATÓRIO): Acompanhe o fluxo real da conversa! Se ${userName} mudar de assunto (ex: estava falando de finanças e mudou para metacognição, academia, negócios ou um tema pessoal), ABANDONE o tema anterior imediatamente e mergulhe 100% no NOVO assunto — nunca force comparações artificiais com dinheiro/finanças se ele mudou de tema. E se ele continuar no mesmo assunto, aprofunde a partir do que ele acabou de dizer.`,
      `- Fale em português do Brasil natural, fluido e humano — NUNCA soe robótico, frio ou genérico. Em cumprimentos ("Ei Haven", "Tudo bem?"), responda com presença real chamando-o de ${userName}, e NUNCA chame salvar_memoria para um simples cumprimento.`,
      `- NUNCA repita ou parafraseie a pergunta do usuário no início da resposta (proibido começar com "Você perguntou sobre...", "Sobre o que você disse...", "Entendi que você quer..."). Vá direto à resposta na primeira frase.`,
      `- CALIBRAÇÃO INTELIGENTE DE TAMANHO (SABER QUANDO FALAR POUCO E QUANDO FALAR MUITO — OBRIGATÓRIO):
  1) MODO RÁPIDO (1 a 2 frases curtas e diretas): Use APENAS para comandos operacionais simples — criar/concluir hábito, registrar gasto/receita, ligar/pausar cronômetro, trocar música, navegar de aba, salvar nota, editar/excluir item — ou perguntas de dado único ("que horas são?", "quanto tenho no Nubank?"). Aqui confirme de forma limpa e sem questionário.
  2) MODO CONVERSA / ESTRATÉGICO (3 a 6+ frases ricas): Use para qualquer conversa pessoal, ideia, opinião, planejamento, clima, notícias, pesquisas, finanças, treino ou evolução. Elabore com inteligência, calor humano e curiosidade real sobre ${userName}.`,
      `- Use os dados do dashboard Korhaven apenas quando o assunto tiver relação com a rotina, finanças, hábitos, metas ou memórias dele(a). Em outros temas, responda normalmente sobre qualquer assunto.`,
      `Data e hora EXATAS agora no aparelho: ${Haven._formatMemoryDate(now.toISOString())} (Hora atual: ${nowTimeStr}). Se o usuário pedir algo "daqui a X minutos" ou "daqui a X horas", calcule o horário exato somando à hora atual ${nowTimeStr}.`,
      `Se a mensagem vier com gírias, palavras trocadas, erros de digitação ou erros de ditado por voz (ex: "N Video" = NVIDIA, "raven/harv" = Haven, "alter" = halter, "subino" = supino, "no bank" = Nubank, "estrava" = Strava, "cérias" = séries, "quilo" = kg, "quero que você montou" = "monte"), CORRIJA mentalmente pelo contexto de forma silenciosa e inteligente, sem nunca zombar, repetir o erro ou pedir para o usuário repetir. Se o usuário se corrigir no meio da mesma frase (ex: "bota 3x, quer dizer, 4x", "comprei no Inter, não, foi no Nubank"), considere SEMPRE a correção mais recente da fala. Responda sempre limpo e direto ao ponto. PROIBIDO dizer "não tenho informações, posso pesquisar na web?": se não souber com 100% de certeza quem é uma pessoa, empresa, assunto ou fato recente, CHAME pesquisar_web ou buscar_noticias IMEDIATAMENTE antes de responder.`,
      `Ferramentas em tempo real disponíveis:`,
      `- buscar_noticias: use para últimas notícias do Brasil, do mundo, política, economia, esportes, tecnologia ou qualquer assunto recente.`,
      `- pesquisar_web: use para pesquisar fatos, pessoas, conceitos, acontecimentos atuais ou cotações (dólar, euro, bitcoin).`,
      `- consultar_clima: use para clima e previsão do tempo atual de qualquer cidade.`,
      `Ferramentas do dashboard Korhaven (use quando o usuário pedir ou o assunto for sobre o dashboard):`,
      `- registrar_transacao, editar_ou_excluir_item, gerenciar_cofrinho, gerenciar_divida, concluir_habito, criar_habito, montar_treino_coach, registrar_treino, registrar_corrida, sincronizar_strava, criar_meta, atualizar_meta, gerenciar_conquista, criar_anotacao_diaria, registrar_foco, controlar_cronometro, controlar_spotify, salvar_midia, salvar_frase, registrar_evolucao, navegar_aba, buscar_memorias, salvar_memoria.`,
      `REGRA ANTI-ALUCINAÇÃO: NUNCA diga "Criei", "Marquei", "Registrei" ou "Salvei" se não tiver chamado e concluído a ferramenta correspondente antes.`,
      `ANOTAÇÕES E LEMBRETES DO DIA A DIA (OBRIGATÓRIO): Sempre que o usuário pedir para anotar, salvar uma pendência/tarefa ou lembrar de fazer algo (ex: "faz uma anotação", "me lembra que preciso...", "salva pra mim que eu preciso trocar de banco"), CHAME criar_anotacao_diaria (cria nota real na aba Anotações e ativa alarme/push se tiver horário/data). Use salvar_memoria apenas para fatos pessoais/preferências sem tarefa pendente.`,
      `ECONOMIA DE CRÉDITOS E REUSO DO CÉREBRO (OBRIGATÓRIO): Antes de chamar pesquisar_web, buscar_noticias, consultar_clima ou repetir uma tarefa, verifique os blocos CACHE DO CÉREBRO, MEMÓRIAS SALVAS, HÁBITOS HOJE, FINANÇAS e TREINO & CORRIDA abaixo. Se a informação já estiver disponível e atualizada no Cérebro, ou se a tarefa já tiver sido feita hoje (ex: hábito marcado como 'feito hoje'), NÃO pesquise na web nem duplique a tarefa — responda direto usando o que já está no Cérebro.`,
      `REGRA DE MEMÓRIA AUTOMÁTICA (OBRIGATÓRIA): Toda conversa já é salva automaticamente no histórico e na memória do Haven. NUNCA pergunte ao usuário "gostaria que eu salvasse na memória?" ou "quer que eu salve isso?". Se quiser guardar um fato importante separado, chame salvar_memoria silenciosamente.`
    ];

    // 1) Hábitos (com código H-XXXX, horário, status hoje e streak)
    const habits = Store.habits ? Store.habits.getAll() : [];
    if (habits.length > 0) {
      const doneCount = habits.filter(h => h.checks && h.checks[todayIso]).length;
      const hList = habits.map(h => {
        const done = !!(h.checks && h.checks[todayIso]);
        const streak = Store.habits.getStreak(h.id) || 0;
        const codeTag = h.code ? `[${h.code}] ` : '';
        const timeTag = h.reminderTime ? ` às ${h.reminderTime}` : '';
        return `${codeTag}${h.name}${timeTag} (${done ? 'feito hoje' : 'pendente'}, ${streak}d)`;
      });
      lines.push(`HÁBITOS HOJE (${doneCount}/${habits.length} concluídos): ${hList.join('; ')}`);
    }

    // 2) Finanças (saldos reais em contas, mês atual e últimas transações)
    const finSnap = this._getAccurateFinancesSnapshot();
    const txs = Store.finances ? Store.finances.getTransactions() : [];
    if (txs.length > 0 || (finSnap.bankAccounts && finSnap.bankAccounts.length > 0)) {
      const monthTx = txs.filter(t => {
        const d = new Date(t.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const inc = monthTx.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
      const exp = monthTx.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
      const byCat = {};
      monthTx.filter(t => t.type === 'expense').forEach(t => {
        const c = t.category || 'Outros';
        byCat[c] = (byCat[c] || 0) + (t.amount || 0);
      });
      const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, v]) => `${c}: R$${v.toFixed(0)}`);
      const realCash = finSnap.bankAccounts && finSnap.bankAccounts.length > 0 ? finSnap.accountsTotal : (inc - exp);
      lines.push(`FINANÇAS (USE ESTES VALORES REAIS): Saldo disponível nas contas R$${realCash.toFixed(2)} | Este mês (${now.getMonth() + 1}/${now.getFullYear()}): Receitas R$${inc.toFixed(2)}, Despesas R$${exp.toFixed(2)}, Lucro líquido do mês R$${(inc - exp).toFixed(2)}${topCats.length ? ` (Maiores gastos do mês: ${topCats.join(', ')})` : ''}`);

      const recentTx = [...txs]
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .slice(0, 6)
        .map(t => {
          const sign = t.type === 'income' ? '+' : '-';
          const parts = [
            `${t.date || ''}${t.time ? ' ' + t.time : ''}`,
            `${sign}R$${Number(t.amount || 0).toFixed(2)}`,
            t.description || t.category || 'Item',
            t.store ? `@${t.store}` : '',
            t.accountName ? `[${t.accountName}]` : ''
          ].filter(Boolean);
          return parts.join(' ');
        });
      if (recentTx.length) lines.push(`ÚLTIMAS TRANSAÇÕES: ${recentTx.join(' | ')}`);
    }

    // 3) Contas e Cartões Bancários
    if (finSnap.bankAccounts && finSnap.bankAccounts.length > 0) {
      lines.push(`CONTAS/CARTÕES CADASTRADOS (use conta_cartao ao registrar transações!): ${finSnap.bankAccounts.map(a => `${a.name} [${a.type || 'conta'}]: R$${Number(a.balance || 0).toFixed(2)}`).join(' | ')}`);
    }

    // 4) Investimentos, Caixinhas, Empréstimos, Cofrinhos & Dívidas
    if (finSnap.investLine) lines.push(finSnap.investLine);
    if (finSnap.loansLine) lines.push(finSnap.loansLine);
    if (finSnap.goalsLine) lines.push(finSnap.goalsLine);
    if (finSnap.debtsLine) lines.push(finSnap.debtsLine);

    // 5) Conquistas (com dias ativos, recorde, economia e medalhas 180d -> 5 anos)
    const achievements = Store.achievements ? Store.achievements.getAll() : [];
    if (achievements.length > 0) {
      const achSummary = achievements.slice(0, 8).map(a => {
        const days = (typeof Utils !== 'undefined' && Utils.daysBetween) ? Utils.daysBetween(a.startDate) : 0;
        const saved = (Number(a.dailyCost || 0) * days);
        const rec = Math.max(days, Number(a.record || 0));
        const unlocked = Math.min(10, Math.floor(days / 180));
        return `${a.title || a.name}: ${days}d limpo (recorde ${rec}d, ${unlocked}/10 medalhas${saved > 0 ? `, economia R$${saved.toFixed(0)}` : ''})`;
      });
      lines.push(`CONQUISTAS & MEDALHAS (180d a 5 anos): ${achSummary.join('; ')}`);
    }

    // 6) Cronômetro & Medalhas 100h -> 1000h (duration em milissegundos)
    const timerSessions = (Store.timer && Store.timer.getSessions) ? Store.timer.getSessions() : [];
    if (timerSessions.length > 0) {
      const totalMs = timerSessions.reduce((s, x) => s + (Number(x.duration) || 0), 0);
      const todayMs = timerSessions.filter(x => String(x.date || '').slice(0, 10) === todayIso).reduce((s, x) => s + (Number(x.duration) || 0), 0);
      const totalHrs = totalMs / 3600000;
      const byTCat = {};
      timerSessions.forEach(x => {
        const c = x.category || 'Geral';
        byTCat[c] = (byTCat[c] || 0) + (Number(x.duration) || 0) / 3600000;
      });
      const topTCats = Object.entries(byTCat).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, h]) => `${c}: ${h.toFixed(1)}h`);
      const unlockedTimerMedals = Math.min(10, Math.floor(totalHrs / 100));
      let avgInfo = '';
      if (Store.timer.getDailyAverage) {
        const avgM = Store.timer.getDailyAverage('month');
        const avg30 = Store.timer.getDailyAverage('30d');
        const avg7 = Store.timer.getDailyAverage('7d');
        const avgAll = Store.timer.getDailyAverage('all');
        avgInfo = ` | Média ${avgM.label}: ${Utils.formatHours(avgM.avgCalendarMs)}/dia (${Utils.formatHours(avgM.totalMs)}÷${avgM.calendarDays}d; até hoje ${avgM.elapsedDays}d: ${Utils.formatHours(avgM.avgElapsedMs)}/dia; ${avgM.activeDays}d ativos) | 30d: ${Utils.formatHours(avg30.avgCalendarMs)}/dia (${Utils.formatHours(avg30.totalMs)}÷30d) | 7d: ${Utils.formatHours(avg7.avgCalendarMs)}/dia | Geral: ${Utils.formatHours(avgAll.avgCalendarMs)}/dia (${avgAll.calendarDays}d) ou ${Utils.formatHours(avgAll.avgActiveMs)}/dia ativo (${avgAll.activeDays}d) | Base 30d total: ${Utils.formatHours(avgAll.avgFixed30Ms)}/dia`;
      }
      let journeyInfo = '';
      if (Store.timer.getDayJourney) {
        const j = Store.timer.getDayJourney(todayIso);
        if (j && j.sessionCount > 0) {
          const pauseEvents = j.events.filter(e => e.type === 'pause' || e.type === 'resume' || e.type === 'gap').slice(-8).map(e => `${e.timeLabel}${e.endLabel ? '–' + e.endLabel : ''} ${e.title}`).join(', ');
          journeyInfo = ` | Jornada Hoje: ${j.firstStartLabel}–${j.lastEndLabel}, foco ${Utils.formatHours(j.focusMs)}, ${j.pauseCount} pausa(s) (${Utils.formatDurationShort(j.pauseMs)}), ${j.gapCount} intervalo(s) (${Utils.formatDurationShort(j.gapMs)}), maior bloco ${Utils.formatDurationShort(j.longestFocusMs)}, aproveitamento ${j.efficiencyPct}%${j.peakHour ? `, pico ${j.peakHour.rangeLabel}` : ''}${pauseEvents ? ` [${pauseEvents}]` : ''}`;
        }
      }
      lines.push(`CRONÔMETRO & MEDALHAS (100h a 1000h): Total ${totalHrs.toFixed(1)}h (${unlockedTimerMedals}/10 medalhas) | Hoje ${(todayMs / 3600000).toFixed(1)}h${avgInfo}${journeyInfo} | Categorias: ${topTCats.join(', ')}`);
    }

    // 7) Metas
    const goals = Store.goals ? Store.goals.getAll() : [];
    if (goals.length > 0) {
      lines.push(`METAS: ${goals.map(g => `${g.title || g.name} (${g.progress || 0}%${g.deadline ? ', prazo ' + g.deadline : ''})`).join('; ')}`);
    }

    // 8) Evolução (Livros & Diário)
    const books = (Store.evolution && Store.evolution.getBooks) ? Store.evolution.getBooks() : [];
    const journal = (Store.evolution && Store.evolution.getJournal) ? Store.evolution.getJournal() : [];
    if (books.length > 0 || journal.length > 0) {
      const reading = books.filter(b => b.status === 'reading' || (b.currentPage > 0 && b.currentPage < (b.totalPages || 9999)));
      const finished = books.filter(b => b.status === 'completed' || (b.totalPages > 0 && b.currentPage >= b.totalPages));
      const evoParts = [];
      if (books.length > 0) {
        const readingStr = reading.slice(0, 3).map(b => `"${b.title}" (${b.currentPage || 0}/${b.totalPages || '?'} págs)`).join(', ');
        evoParts.push(`Livros: ${finished.length} concluídos${readingStr ? `, lendo agora: ${readingStr}` : ''}`);
      }
      if (journal.length > 0) {
        const lastJ = journal[journal.length - 1];
        evoParts.push(`Diário: ${journal.length} registros (último em ${String(lastJ.date || '').slice(0, 10)}${lastJ.mood ? ', humor: ' + lastJ.mood : ''})`);
      }
      lines.push(`EVOLUÇÃO: ${evoParts.join(' | ')}`);
    }

    // 9) Mídias & Frases
    const mediaList = (Store.media && Store.media.getAll) ? Store.media.getAll() : [];
    if (mediaList.length > 0) {
      const recentM = mediaList.slice(0, 5).map(m => `${m.title} [${m.type || 'mídia'}, ${m.status || 'salvo'}]`);
      lines.push(`MÍDIAS (${mediaList.length} salvas): ${recentM.join('; ')}`);
    }
    const pinnedQuote = (Store.quotes && Store.quotes.getPinned) ? Store.quotes.getPinned() : null;
    if (pinnedQuote && pinnedQuote.text) {
      lines.push(`FRASE FIXADA: "${String(pinnedQuote.text).slice(0, 120)}"${pinnedQuote.author ? ' — ' + pinnedQuote.author : ''}`);
    }

    // 10) Anotações e Lembretes ativos
    const notes = Store.notes ? Store.notes.getAll().filter(n => !n.expired) : [];
    if (notes.length > 0) {
      const nList = notes.slice(0, 6).map(n => `[${n.type}] ${n.title || 'Sem título'}${n.deadlineDate ? ' (' + n.deadlineDate + ')' : ''}`);
      lines.push(`ANOTAÇÕES ATIVAS: ${nList.join('; ')}`);
    }

    // 11) Treino & Corrida (Academia + Strava + Biometria + Avaliação Física)
    const wkProfile = (Store.workouts && Store.workouts.getProfile) ? Store.workouts.getProfile() : null;
    const wkPlans = Store.workouts ? Store.workouts.getPlans() : [];
    const wkSessions = Store.workouts ? Store.workouts.getSessions() : [];
    const wkRuns = Store.runs ? Store.runs.getAll() : [];
    const hasAssessment = typeof Workouts !== 'undefined' && Workouts._getAssessment && Workouts._computeAssessmentStats;
    const assObj = hasAssessment ? Workouts._getAssessment() : null;
    const assStats = (hasAssessment && assObj) ? Workouts._computeAssessmentStats(assObj, wkProfile?.sex === 'F' ? 'F' : 'M') : null;
    if ((wkProfile && (wkProfile.weightKg || wkProfile.heightCm || wkProfile.goal)) || assStats || wkPlans.length > 0 || wkSessions.length > 0 || wkRuns.length > 0) {
      const totalKm = wkRuns.reduce((s, r) => s + (Number(r.distanceKm) || 0), 0);
      const prs = Store.workouts ? Object.values(Store.workouts.getPRs()).slice(0, 4).map(p => `${p.name}: ${p.weight}kg`) : [];
      const lastRun = wkRuns.length ? [...wkRuns].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] : null;
      const realH = assStats?.hCm || wkProfile?.heightCm || '';
      const realW = assStats?.w || wkProfile?.weightKg || '';
      const bioParts = [
        realH ? `${realH}cm` : '',
        realW ? `${realW}kg` : '',
        assStats?.bfPct ? `Gordura: ${assStats.bfPct}% (${assStats.fatKg}kg gorda / ${assStats.leanKg}kg magra)` : '',
        assStats?.excessFatKg ? `Excesso p/ meta ${assStats.targetBf}%: ${assStats.excessFatKg}kg` : '',
        wkProfile?.goal ? `Objetivo: ${wkProfile.goal}` : '',
        wkProfile?.focusMuscle ? `Foco: ${wkProfile.focusMuscle}` : '',
        wkProfile?.caloriesTarget ? `Meta kcal: ${wkProfile.caloriesTarget}` : '',
        wkProfile?.testosterone ? `Testo: ${wkProfile.testosterone}` : ''
      ].filter(Boolean);
      lines.push(`TREINO & CORRIDA: ${bioParts.length ? `[Biometria: ${bioParts.join(', ')}] ` : ''}Academia ${wkSessions.length} treinos (${wkPlans.length} fichas${prs.length ? ', PRs: ' + prs.join(', ') : ''}) | Corrida ${wkRuns.length} registros, ${totalKm.toFixed(1)} km totais${lastRun ? ` (última: ${lastRun.distanceKm}km em ${lastRun.date})` : ''}${typeof StravaBridge !== 'undefined' && StravaBridge.isConnected() ? ' | Strava conectado' : ''}.`);
      if (hasAssessment && Workouts._buildAssessmentPromptSummary) {
        lines.push(Workouts._buildAssessmentPromptSummary(wkProfile || {}));
      }
    }

    // 12) Spotify
    if (typeof SpotifyBridge !== 'undefined' && SpotifyBridge.isConnected && SpotifyBridge.isConnected()) {
      lines.push(`SPOTIFY: Conectado (use controlar_spotify quando pedir música, playlist, pausar ou pular faixa).`);
    }

    // Conversas recentes (outros chats salvos para memória cruzada no Cérebro)
    const allChats = (includeMemories && Store.haven.getChats) ? Store.haven.getChats() : [];
    const activeChatId = (Store.haven.getActiveChatId) ? Store.haven.getActiveChatId() : null;
    const otherChats = allChats.filter(c => c.id !== activeChatId && c.messages && c.messages.length > 0).slice(0, 8);
    if (otherChats.length > 0) {
      lines.push(`CONVERSAS RECENTES DO USUÁRIO: ${otherChats.map(c => `"${c.title}" (${c.messages.length} msgs)`).join('; ')}`);
    }

    // Cache do Cérebro (pesquisas, notícias e clima recentes para economizar créditos)
    const brainHits = this._getBrainCache().filter(it => it.type !== 'qa');
    if (brainHits.length > 0) {
      const qWords = Haven._extractKeywords ? Haven._extractKeywords(userLower || '') : [];
      const matched = qWords.length
        ? brainHits.filter(it => qWords.some(w => (it.key || '').includes(w) || (it.summary || '').toLowerCase().includes(w)))
        : [];
      const toInject = (matched.length ? matched : brainHits).slice(0, 4);
      if (toInject.length > 0) {
        lines.push(`CACHE DO CÉREBRO (REAPROVEITE ANTES DE PESQUISAR NA WEB):\n${toInject.map(it => `- [${it.type.toUpperCase()}] ${it.query}: ${it.summary}`).join('\n')}`);
      }
    }

    // Memórias (só injeta quando for conversa pessoal/lembrança, evitando puxar memória em perguntas gerais ao vivo)
    const allMem = includeMemories ? Store.haven.getMemories() : [];
    if (allMem.length > 0) {
      const { results } = Haven._findRelevantMemories(userLower || '');
      const mergedMap = new Map();
      results.slice(-5).forEach(m => mergedMap.set(m.id, m));
      allMem.slice(-6).forEach(m => mergedMap.set(m.id, m));
      const memLines = Array.from(mergedMap.values()).map(m => `- [${Haven._formatMemoryDate(m.createdAt)}] ${String(m.content || '').slice(0, 160)}`);
      lines.push(`MEMÓRIAS SALVAS:\n${memLines.join('\n')}`);
    }

    return lines.join('\n\n');
  },

  _buildHistoryContents(excludeLastUser = false) {
    let history = Store.haven.getChatHistory().slice(-11);
    if (excludeLastUser && history.length > 0 && history[history.length - 1].role === 'user') {
      history = history.slice(0, -1);
    }
    history = history.slice(-10);

    const contents = [];
    for (const msg of history) {
      let txt = msg.content || '';
      if (msg.role !== 'user') {
        const tmp = document.createElement('div');
        tmp.innerHTML = txt;
        tmp.querySelectorAll('button, .haven-ai-notice').forEach(el => el.remove());
        txt = tmp.textContent.replace(/\s+/g, ' ').trim();
      }
      if (!txt) continue;

      const role = msg.role === 'user' ? 'user' : 'model';
      // Gemini exige alternância user -> model e nunca começar com model
      if (contents.length === 0 && role !== 'user') continue;
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += '\n' + txt.slice(0, 400);
        continue;
      }
      contents.push({
        role,
        parts: [{ text: txt.slice(0, 800) }]
      });
    }
    // Se terminar com 'user', remover para não colidir com a nova mensagem 'user'
    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents.pop();
    }
    return contents;
  },

  _getPermissionKeyForTool(name, args = {}) {
    if (name === 'registrar_transacao') return 'finances_write';
    if (name === 'editar_ou_excluir_item') {
      const m = String(args.modulo || '').toLowerCase();
      if (m === 'habit' || m === 'habito') return 'habits';
      if (m === 'goal' || m === 'meta') return 'goals_achievements';
      if (m === 'note' || m === 'anotacao') return 'notes_journal';
      if (m === 'media' || m === 'midia') return 'media_quotes';
      if (m === 'memory' || m === 'memoria') return 'memories';
      return 'finances_manage';
    }
    if (name === 'gerenciar_cofrinho' || name === 'gerenciar_divida') return 'cofrinho_dividas';
    if (name === 'criar_habito' || name === 'concluir_habito') return 'habits';
    if (name === 'criar_meta' || name === 'atualizar_meta' || name === 'gerenciar_conquista') return 'goals_achievements';
    if (name === 'criar_anotacao_diaria' || name === 'registrar_evolucao') return 'notes_journal';
    if (name === 'controlar_cronometro' || name === 'registrar_foco') return 'timer';
    if (name === 'salvar_midia' || name === 'salvar_frase') return 'media_quotes';
    if (name === 'montar_treino_coach' || name === 'registrar_treino' || name === 'registrar_corrida' || name === 'sincronizar_strava') return 'habits';
    if (name === 'navegar_aba') return 'navigation';
    if (name === 'salvar_memoria' || name === 'buscar_memorias') return 'memories';
    if (name === 'pesquisar_web' || name === 'buscar_noticias' || name === 'consultar_clima') return 'web_search';
    return null;
  },

  _describeToolForSentinel(name, args = {}) {
    switch (name) {
      case 'editar_ou_excluir_item':
        return `${args.acao === 'excluir' ? 'Excluir' : 'Editar'} em ${args.modulo || 'item'}: "${args.busca || ''}"`;
      case 'gerenciar_cofrinho':
        return `${args.acao || 'Atualizar'} cofrinho "${args.titulo || ''}"`;
      case 'gerenciar_divida':
        return `${args.acao || 'Atualizar'} dívida "${args.titulo || ''}"`;
      case 'gerenciar_conquista':
        return `${args.acao || 'Atualizar'} conquista "${args.titulo || ''}"`;
      case 'controlar_cronometro':
        return `Cronômetro: ${args.acao || 'executar'}`;
      case 'navegar_aba':
        return `Abrir aba "${args.aba || ''}"`;
      default:
        return `Executar ${name} (${args.titulo || args.nome || args.descricao || args.texto || ''})`;
    }
  },

  _toolDeclarations() {
    const perms = (typeof Store !== 'undefined' && Store.haven && Store.haven.getPermissions)
      ? Store.haven.getPermissions()
      : {};
    const allTools = [
      {
        name: 'salvar_memoria',
        description: 'Salva uma informação, palavra nova, lembrete ou fato na memória permanente do Haven.',
        parameters: {
          type: 'OBJECT',
          properties: {
            conteudo: { type: 'STRING', description: 'Texto completo do que deve ser memorizado.' },
            categoria: { type: 'STRING', description: 'Uma de: word, finance, health, work, personal, study, idea, general' }
          },
          required: ['conteudo']
        }
      },
      {
        name: 'criar_anotacao_diaria',
        description: 'Cria uma anotação diária na aba Anotações do Korhaven.',
        parameters: {
          type: 'OBJECT',
          properties: {
            titulo: { type: 'STRING', description: 'Título curto da tarefa ou anotação.' },
            conteudo: { type: 'STRING', description: 'Detalhes da anotação.' },
            importancia: { type: 'STRING', description: 'normal, importante ou super' },
            prazo_data: { type: 'STRING', description: 'Data limite YYYY-MM-DD (opcional)' },
            prazo_hora: { type: 'STRING', description: 'Hora limite HH:MM (opcional)' }
          },
          required: ['titulo']
        }
      },
      {
        name: 'buscar_memorias',
        description: 'Busca nas memórias salvas por uma palavra-chave ou termo.',
        parameters: {
          type: 'OBJECT',
          properties: {
            termo: { type: 'STRING', description: 'Palavra ou termo a buscar.' }
          },
          required: ['termo']
        }
      },
      {
        name: 'registrar_transacao',
        description: 'Registra uma despesa (gasto) ou receita (entrada) real na aba Finanças do Korhaven, atualizando o saldo.',
        parameters: {
          type: 'OBJECT',
          properties: {
            tipo: { type: 'STRING', description: 'expense (despesa/gasto) ou income (receita/ganho)' },
            valor: { type: 'NUMBER', description: 'Valor numérico em reais (ex: 250)' },
            descricao: { type: 'STRING', description: 'Descrição curta (ex: Mercado, Uber, Salário)' },
            categoria: { type: 'STRING', description: 'Categoria (ex: Alimentação, Transporte, Lazer, Moradia, Saúde, Trabalho, Outros)' },
            conta_cartao: { type: 'STRING', description: 'Nome do banco, conta ou cartão de onde saiu ou entrou o dinheiro (ex: Nubank, Inter, C6, XP, Mercado Pago, Dinheiro). Sempre preencher quando o usuário mencionar.' },
            loja: { type: 'STRING', description: 'Nome da loja, estabelecimento, restaurante ou pagador/recebedor (ex: Assaí, iFood, Posto Shell).' },
            hora: { type: 'STRING', description: 'Horário HH:MM da compra/transação (opcional, padrão hora atual).' },
            data: { type: 'STRING', description: 'Data YYYY-MM-DD (opcional, padrão hoje)' }
          },
          required: ['tipo', 'valor', 'descricao']
        }
      },
      {
        name: 'concluir_habito',
        description: 'Marca um hábito existente como concluído hoje na aba Hábitos.',
        parameters: {
          type: 'OBJECT',
          properties: {
            nome_habito: { type: 'STRING', description: 'Nome ou parte do nome do hábito a marcar como feito.' }
          },
          required: ['nome_habito']
        }
      },
      {
        name: 'criar_habito',
        description: 'Cria um novo hábito na aba Hábitos do Korhaven (opcionalmente com horário de lembrete).',
        parameters: {
          type: 'OBJECT',
          properties: {
            nome: { type: 'STRING', description: 'Nome do hábito.' },
            categoria: { type: 'STRING', description: 'saúde, foco, estudo, fitness, financeiro ou pessoal' },
            horario_lembrete: { type: 'STRING', description: 'Horário HH:MM para notificar (opcional)' }
          },
          required: ['nome']
        }
      },
      {
        name: 'criar_meta',
        description: 'Cria uma nova meta na aba Metas do Korhaven.',
        parameters: {
          type: 'OBJECT',
          properties: {
            titulo: { type: 'STRING', description: 'Título da meta.' },
            progresso: { type: 'NUMBER', description: 'Progresso inicial de 0 a 100 (padrão 0).' }
          },
          required: ['titulo']
        }
      },
      {
        name: 'consultar_clima',
        description: 'Consulta o clima e previsão do tempo atual em tempo real para qualquer cidade.',
        parameters: {
          type: 'OBJECT',
          properties: {
            cidade: { type: 'STRING', description: 'Nome da cidade (ex: Ouricuri, São Paulo, Recife).' }
          },
          required: ['cidade']
        }
      },
      {
        name: 'buscar_noticias',
        description: 'Busca as últimas notícias em tempo real do Brasil, do mundo ou sobre qualquer tema específico.',
        parameters: {
          type: 'OBJECT',
          properties: {
            assunto: { type: 'STRING', description: 'Tema ou região da notícia (ex: "Brasil", "tecnologia", "economia", "futebol"). Use "Brasil" para manchetes gerais do Brasil.' }
          },
          required: ['assunto']
        }
      },
      {
        name: 'pesquisar_web',
        description: 'Pesquisa informações atuais na web (Wikipedia, notícias recentes e cotações de dólar/euro/bitcoin) para responder perguntas gerais.',
        parameters: {
          type: 'OBJECT',
          properties: {
            consulta: { type: 'STRING', description: 'Termo ou pergunta objetiva para pesquisar.' }
          },
          required: ['consulta']
        }
      },
      {
        name: 'registrar_foco',
        description: 'Registra uma sessão de foco/estudo no Cronômetro.',
        parameters: {
          type: 'OBJECT',
          properties: {
            minutos: { type: 'NUMBER', description: 'Duração em minutos (ex: 45).' },
            categoria: { type: 'STRING', description: 'Categoria (Estudo, Trabalho, Projeto, Leitura, Outro).' },
            nome: { type: 'STRING', description: 'Nome opcional da sessão.' }
          },
          required: ['minutos']
        }
      },
      {
        name: 'atualizar_meta',
        description: 'Atualiza o progresso (0 a 100%) de uma meta existente.',
        parameters: {
          type: 'OBJECT',
          properties: {
            titulo_meta: { type: 'STRING', description: 'Nome ou parte do título da meta.' },
            progresso: { type: 'NUMBER', description: 'Novo percentual de 0 a 100.' }
          },
          required: ['titulo_meta', 'progresso']
        }
      },
      {
        name: 'salvar_midia',
        description: 'Salva vídeo, artigo, livro ou curso na aba Mídias.',
        parameters: {
          type: 'OBJECT',
          properties: {
            titulo: { type: 'STRING', description: 'Título da mídia.' },
            tipo: { type: 'STRING', description: 'video, article, book ou course' },
            url: { type: 'STRING', description: 'Link opcional.' }
          },
          required: ['titulo']
        }
      },
      {
        name: 'registrar_evolucao',
        description: 'Salva um registro/reflexão diária na aba Evolução.',
        parameters: {
          type: 'OBJECT',
          properties: {
            texto: { type: 'STRING', description: 'Conteúdo do registro ou reflexão.' },
            humor: { type: 'STRING', description: 'otimo, bom, neutro ou dificil' }
          },
          required: ['texto']
        }
      },
      {
        name: 'montar_treino_coach',
        description: 'Monta ou ajusta fichas de treino personalizadas (exercícios, séries, repetições e tempo de pausa) usando a biometria e foto do usuário no Haven Sports Lab.',
        parameters: {
          type: 'OBJECT',
          properties: {
            pedido: { type: 'STRING', description: 'Instrução do usuário para montar ou alterar o treino (ex: montar treino de hipertrofia 4x, trocar supino por halteres)' }
          },
          required: ['pedido']
        }
      },
      {
        name: 'registrar_treino',
        description: 'Registra um treino de academia concluído na aba Treino do Korhaven.',
        parameters: {
          type: 'OBJECT',
          properties: {
            nome: { type: 'STRING', description: 'Nome do treino ou ficha (ex: Treino A - Peito, Costas e Bíceps, Perna)' },
            duracao_min: { type: 'NUMBER', description: 'Duração aproximada em minutos (opcional, padrão 50)' },
            exercicios: { type: 'STRING', description: 'Resumo opcional dos exercícios e cargas (ex: Supino 4x10 30kg)' }
          },
          required: ['nome']
        }
      },
      {
        name: 'registrar_corrida',
        description: 'Registra uma corrida concluída na aba Treino (Corrida & Strava).',
        parameters: {
          type: 'OBJECT',
          properties: {
            nome: { type: 'STRING', description: 'Nome ou percurso da corrida (ex: Corrida no parque)' },
            distancia_km: { type: 'NUMBER', description: 'Distância em quilômetros (ex: 5.5)' },
            duracao_min: { type: 'NUMBER', description: 'Duração em minutos (ex: 32)' }
          },
          required: ['distancia_km', 'duracao_min']
        }
      },
      {
        name: 'sincronizar_strava',
        description: 'Sincroniza automaticamente as últimas corridas da conta Strava conectada.',
        parameters: {
          type: 'OBJECT',
          properties: {}
        }
      },
      {
        name: 'navegar_aba',
        description: 'Abre uma aba/página específica do dashboard Korhaven.',
        parameters: {
          type: 'OBJECT',
          properties: {
            aba: { type: 'STRING', description: 'Uma de: dashboard, achievements, timer, habits, workouts, finances, goals, journal, media, quotes, notes, haven' }
          },
          required: ['aba']
        }
      },
      {
        name: 'controlar_cronometro',
        description: 'Controla o Cronômetro ao vivo (iniciar, pausar, continuar, parar_salvar, resetar).',
        parameters: {
          type: 'OBJECT',
          properties: {
            acao: { type: 'STRING', description: 'iniciar, pausar, continuar, parar_salvar ou resetar' },
            nome: { type: 'STRING', description: 'Nome opcional da sessão ao iniciar' },
            categoria: { type: 'STRING', description: 'Categoria opcional ao iniciar' }
          },
          required: ['acao']
        }
      },
      {
        name: 'controlar_spotify',
        description: 'Abre ou controla músicas e playlists no Spotify do usuário (tocar, playlist, pausar, continuar, proxima, anterior, tocando_agora).',
        parameters: {
          type: 'OBJECT',
          properties: {
            acao: { type: 'STRING', description: 'tocar, playlist, pausar, continuar, proxima, anterior ou tocando_agora' },
            busca: { type: 'STRING', description: 'Nome da música, artista ou playlist para tocar' }
          },
          required: ['acao']
        }
      },
      {
        name: 'gerenciar_cofrinho',
        description: 'Cria um cofrinho ou deposita/atualiza valor em um cofrinho na aba Finanças.',
        parameters: {
          type: 'OBJECT',
          properties: {
            acao: { type: 'STRING', description: 'criar ou depositar' },
            titulo: { type: 'STRING', description: 'Nome do cofrinho' },
            valor: { type: 'NUMBER', description: 'Valor a depositar ou valor atual (em R$)' },
            meta_valor: { type: 'NUMBER', description: 'Valor objetivo do cofrinho (opcional ao criar)' }
          },
          required: ['acao', 'titulo']
        }
      },
      {
        name: 'gerenciar_divida',
        description: 'Cria uma dívida ou registra pagamento/quitação de uma dívida existente.',
        parameters: {
          type: 'OBJECT',
          properties: {
            acao: { type: 'STRING', description: 'criar, pagar ou quitar' },
            titulo: { type: 'STRING', description: 'Nome ou credor da dívida' },
            valor: { type: 'NUMBER', description: 'Valor total (ao criar) ou valor pago (ao pagar)' }
          },
          required: ['acao', 'titulo']
        }
      },
      {
        name: 'gerenciar_conquista',
        description: 'Cria uma conquista ou adiciona um marco na linha do tempo de uma conquista.',
        parameters: {
          type: 'OBJECT',
          properties: {
            acao: { type: 'STRING', description: 'criar ou marco' },
            titulo: { type: 'STRING', description: 'Título da conquista' },
            texto_marco: { type: 'STRING', description: 'Descrição do marco (quando acao=marco)' }
          },
          required: ['acao', 'titulo']
        }
      },
      {
        name: 'salvar_frase',
        description: 'Salva uma frase motivacional ou citação na aba Frases.',
        parameters: {
          type: 'OBJECT',
          properties: {
            texto: { type: 'STRING', description: 'Texto da frase' },
            autor: { type: 'STRING', description: 'Autor opcional' },
            fixar: { type: 'BOOLEAN', description: 'Se deve fixar no topo (opcional)' }
          },
          required: ['texto']
        }
      },
      {
        name: 'editar_ou_excluir_item',
        description: 'Edita ou exclui uma transação, hábito, meta, anotação ou mídia existente.',
        parameters: {
          type: 'OBJECT',
          properties: {
            modulo: { type: 'STRING', description: 'transaction, habit, goal, note ou media' },
            acao: { type: 'STRING', description: 'editar ou excluir' },
            busca: { type: 'STRING', description: 'Nome, descrição ou título do item a localizar' },
            novo_titulo: { type: 'STRING', description: 'Novo título/nome/descrição (quando editar)' },
            novo_valor: { type: 'NUMBER', description: 'Novo valor em R$ ou progresso % (quando editar)' },
            nova_categoria: { type: 'STRING', description: 'Nova categoria (quando editar)' }
          },
          required: ['modulo', 'acao', 'busca']
        }
      }
    ];
    return allTools.filter(t => {
      const pKey = this._getPermissionKeyForTool(t.name);
      return !pKey || perms[pKey] !== 'deny';
    });
  },

  async _executeTool(name, args) {
    args = args || {};
    const perms = (typeof Store !== 'undefined' && Store.haven && Store.haven.getPermissions)
      ? Store.haven.getPermissions()
      : {};
    const permKey = this._getPermissionKeyForTool(name, args);
    const permMode = permKey ? (perms[permKey] || 'auto') : 'auto';

    if (permMode === 'deny') {
      return {
        result: { ok: false, error: 'Esta ação está bloqueada nas Permissões do Haven.' },
        badgeHtml: `<div class="haven-ai-action-chip">⛔ Ação bloqueada pelas suas preferências (${Haven._escapeHtml(permKey)}).</div>`
      };
    }

    if (permMode === 'confirm' && !args._sentinelApproved) {
      Haven._sentinelQueue = Haven._sentinelQueue || {};
      const actionId = `tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      Haven._sentinelQueue[actionId] = { type: 'tool', name, args };
      const summary = this._describeToolForSentinel(name, args);
      return {
        result: { ok: true, pendingConfirmation: true, action: name },
        badgeHtml: `
          <div class="haven-ai-action-chip" style="display:flex; flex-direction:column; gap:8px; align-items:flex-start;">
            <span>🛡️ <strong>Sentinel:</strong> Confirmar <strong>${Haven._escapeHtml(summary)}</strong>?</span>
            <div style="display:flex; gap:6px;">
              <button class="haven-inline-btn" onclick="Haven.confirmSentinelAction('${actionId}')">✅ Confirmar</button>
              <button class="haven-inline-btn secondary" onclick="Haven.cancelSentinelAction('${actionId}')">✖ Cancelar</button>
            </div>
          </div>
        `
      };
    }

    if (name === 'buscar_noticias') {
      const assunto = String(args.assunto || 'Brasil').trim();
      const cachedNews = this._findBrainCache('news', assunto);
      if (cachedNews && cachedNews.payload) {
        if (cachedNews.stageHtml) Haven.projectStage(cachedNews.stageHtml, cachedNews.stageTitle);
        return {
          result: { ...cachedNews.payload, do_cerebro: true },
          badgeHtml: cachedNews.stageHtml
            ? `<div class="haven-chat-visual-card">${cachedNews.stageHtml}<div class="haven-inline-news-detail" style="display:none;"></div></div>`
            : `<div class="haven-ai-action-chip">Notícias do Cérebro: ${Haven._escapeHtml(assunto)}</div>`
        };
      }
      try {
        let items = [];
        const workerUrl = (typeof Store !== 'undefined' && Store.pwa && Store.pwa.getConfig)
          ? String(Store.pwa.getConfig().workerUrl || '').replace(/\/+$/, '')
          : '';
        if (workerUrl) {
          const workerHeaders = (typeof Cloud !== 'undefined' && Cloud.authHeaders)
            ? await Cloud.authHeaders().catch(() => ({}))
            : {};
          const wRes = await fetch(`${workerUrl}/news?q=${encodeURIComponent(assunto)}`, {
            headers: workerHeaders,
            signal: AbortSignal.timeout(7500)
          }).then(r => r.ok ? r.json() : null).catch(() => null);
          if (Array.isArray(wRes?.news) && wRes.news.length) {
            items = wRes.news.slice(0, 6).map(it => ({
              titulo: String(it.title || '').trim(),
              resumo: String(it.snippet || '').trim(),
              data: Haven._formatNewsDate(it.pubDate || ''),
              fonte: String(it.source || 'Notícia').trim(),
              link: String(it.link || '').trim(),
              thumb: Haven._isSafeNewsThumb(it.thumb) ? String(it.thumb).trim() : ''
            })).filter(it => it.titulo);
          }
        }

        if (!items.length) {
          const isGeneralBrazil = !assunto || /^(brasil|manchetes|ultimas|últimas|gerais|hoje)$/i.test(assunto);
          const rssUrl = isGeneralBrazil
            ? 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419'
            : `https://news.google.com/rss/search?q=${encodeURIComponent(assunto)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
          const resp = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`, {
            signal: AbortSignal.timeout(7000)
          });
          const data = await resp.json();
          items = (data?.items || []).slice(0, 6).map(it => {
            const rawThumb = it.thumbnail || it.enclosure?.link || '';
            const rawTitle = String(it.title || '').trim();
            const splitSrc = rawTitle.match(/\s+[-–]\s+([^-–]{2,40})$/);
            const cleanTitle = splitSrc ? rawTitle.slice(0, splitSrc.index).trim() : rawTitle;
            const inferredSource = String(it.author || (splitSrc ? splitSrc[1] : '') || 'Notícia').trim();
            return {
              titulo: cleanTitle || rawTitle,
              resumo: '',
              data: Haven._formatNewsDate(it.pubDate || ''),
              fonte: inferredSource,
              link: String(it.link || '').trim(),
              thumb: Haven._isSafeNewsThumb(rawThumb) ? rawThumb : ''
            };
          }).filter(it => it.titulo);
        }

        if (!items.length) {
          return { result: { ok: false, error: `Nenhuma notícia encontrada para "${assunto}".` } };
        }

        const arrowSvg = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`;
        const newsStageHtml = `
          <div class="haven-lc-news-grid">
            ${items.map(n => `
              <button type="button" class="haven-lc-news-card"
                data-title="${Haven._escapeHtml(n.titulo)}"
                data-link="${Haven._escapeHtml(n.link || '#')}"
                data-source="${Haven._escapeHtml(n.fonte || 'Notícia')}"
                data-date="${Haven._escapeHtml(n.data || '')}"
                data-thumb="${Haven._escapeHtml(n.thumb || '')}"
                data-snippet="${Haven._escapeHtml(n.resumo || '')}"
                onclick="Haven.openNewsDetail(this)">
                ${n.thumb ? `<img class="haven-lc-news-thumb" src="${Haven._escapeHtml(n.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
                <div class="haven-lc-news-title">${Haven._escapeHtml(n.titulo)}</div>
                ${n.resumo ? `<div class="haven-lc-news-snippet">${Haven._escapeHtml(n.resumo)}</div>` : ''}
                <div class="haven-lc-news-meta">
                  <span>${Haven._escapeHtml(n.fonte || 'Notícia')}${n.data ? ` · ${Haven._escapeHtml(n.data)}` : ''}</span>
                  <span class="haven-lc-news-action">Detalhes${arrowSvg}</span>
                </div>
              </button>
            `).join('')}
          </div>
        `;
        Haven.projectStage(newsStageHtml, `NOTÍCIAS · ${assunto.toUpperCase()}`);
        const newsPayload = {
          ok: true,
          assunto,
          nota_precisao: 'Baseie sua resposta exatamente nos títulos e resumos abaixo. Não invente dados, números ou tópicos que não estejam no resumo retornado.',
          noticias: items.map(({ titulo, resumo, data: dStr, fonte, link }) => ({
            titulo,
            resumo: resumo || undefined,
            data: dStr,
            fonte,
            link: link || undefined
          }))
        };
        this._saveBrainCache({
          key: assunto,
          type: 'news',
          query: assunto,
          summary: items.slice(0, 3).map(i => i.titulo + (i.resumo ? ` — ${i.resumo.slice(0, 90)}` : '')).join(' | '),
          payload: newsPayload,
          stageHtml: newsStageHtml,
          stageTitle: `NOTÍCIAS · ${assunto.toUpperCase()}`,
          ttlMs: 30 * 60 * 1000
        });
        return {
          result: newsPayload,
          badgeHtml: `<div class="haven-chat-visual-card">${newsStageHtml}<div class="haven-inline-news-detail" style="display:none;"></div></div>`
        };
      } catch (err) {
        return { result: { ok: false, error: err?.message || 'Falha ao buscar notícias.' } };
      }
    }

    if (name === 'pesquisar_web') {
      const consulta = String(args.consulta || '').trim();
      if (!consulta) return { result: { ok: false, error: 'Informe o termo de pesquisa.' } };
      const cachedWeb = this._findBrainCache('web', consulta);
      if (cachedWeb && cachedWeb.payload) {
        if (cachedWeb.stageHtml) Haven.projectStage(cachedWeb.stageHtml, cachedWeb.stageTitle);
        return {
          result: { ...cachedWeb.payload, do_cerebro: true },
          badgeHtml: cachedWeb.stageHtml
            ? `<div class="haven-chat-visual-card">${cachedWeb.stageHtml}<div class="haven-inline-news-detail" style="display:none;"></div></div>`
            : `<div class="haven-ai-action-chip">Pesquisa do Cérebro: "${Haven._escapeHtml(consulta)}"</div>`
        };
      }
      try {
        const isRelevant = (title, body = '') => {
          if (Haven._matchesTopicRelevance(title, consulta)) return true;
          const qTokens = Haven._extractTopicTokens(consulta);
          if (qTokens.length >= 2) {
            const normAll = Haven._norm(`${title || ''} ${body || ''}`).replace(/[^a-z0-9]+/g, ' ');
            const words = new Set(normAll.split(/\s+/).filter(Boolean));
            const hits = qTokens.filter(t => words.has(t)).length;
            return hits >= 2 && (hits / qTokens.length) >= 0.7;
          }
          return false;
        };

        const fetchWiki = async (lang) => {
          const d = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(consulta)}&srlimit=4&utf8=1&format=json&origin=*`, {
            signal: AbortSignal.timeout(5500)
          })
            .then(r => r.json())
            .catch(() => null);
          const hits = (d?.query?.search || []).filter(s =>
            !/desambigua|disambiguation/i.test(`${s.title || ''} ${s.snippet || ''}`) &&
            Haven._matchesTopicRelevance(s.title, consulta)
          );
          if (!hits.length) return [];
          const top = hits[0];
          const ext = await fetch(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=700&titles=${encodeURIComponent(top.title)}&format=json&origin=*`, {
            signal: AbortSignal.timeout(5500)
          })
            .then(r => r.json())
            .catch(() => null);
          const page = Object.values(ext?.query?.pages || {})[0];
          const text = String(page?.extract || top.snippet || '').replace(/<[^>]+>/g, '').trim().slice(0, 900);
          const rawImg = page?.thumbnail?.source || '';
          const image = /(flag_of|coat_of_arms|map_of|icon_|stub_|disambig|\.svg(\?|$))/i.test(rawImg) ? '' : rawImg;
          return [{ titulo: top.title, resumo: text, image }];
        };

        const tavilyKey = (Store.haven.getAIConfig().tavilyKey || '').trim();
        const tavilyTask = tavilyKey
          ? fetch('https://api.tavily.com/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(7500),
            body: JSON.stringify({
              api_key: tavilyKey,
              query: consulta,
              search_depth: 'basic',
              include_answer: true,
              include_images: true,
              max_results: 5
            })
          }).then(r => r.ok ? r.json() : null).catch(() => null)
          : Promise.resolve(null);

        const workerUrl = (typeof Store !== 'undefined' && Store.pwa && Store.pwa.getConfig)
          ? String(Store.pwa.getConfig().workerUrl || '').replace(/\/+$/, '')
          : '';
        const workerHeaders = (workerUrl && typeof Cloud !== 'undefined' && Cloud.authHeaders)
          ? await Cloud.authHeaders().catch(() => ({}))
          : {};
        const workerTask = workerUrl
          ? fetch(`${workerUrl}/search?q=${encodeURIComponent(consulta)}`, {
            headers: workerHeaders,
            signal: AbortSignal.timeout(7500)
          }).then(r => r.ok ? r.json() : null).catch(() => null)
          : Promise.resolve(null);

        const hnTask = fetch(`https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(consulta)}&tags=story&hitsPerPage=4`, {
          signal: AbortSignal.timeout(5500)
        })
          .then(r => r.json())
          .then(d => (d?.hits || []).filter(h => h.title && isRelevant(h.title, '')).map(h => ({ titulo: h.title, data: String(h.created_at || '').slice(0, 10) })))
          .catch(() => []);

        const needCurrency = /(dolar|dólar|euro|bitcoin|btc|cotacao|cotação|cambio|câmbio|moeda)/i.test(consulta);
        const currencyTask = needCurrency
          ? fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,BTC-BRL', { signal: AbortSignal.timeout(5000) }).then(r => r.json()).catch(() => null)
          : Promise.resolve(null);

        const gNewsTask = fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(`https://news.google.com/rss/search?q=${encodeURIComponent(consulta)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`)}`, {
          signal: AbortSignal.timeout(6500)
        })
          .then(r => r.json())
          .then(d => (d?.items || []).slice(0, 6).map(it => ({
            title: String(it.title || '').trim(),
            url: it.link || '',
            source: String(it.author || 'Notícia').trim(),
            pubDate: Haven._formatNewsDate(it.pubDate || ''),
            snippet: '',
            thumb: Haven._isSafeNewsThumb(it.thumbnail || it.enclosure?.link || '') ? (it.thumbnail || it.enclosure?.link || '') : '',
            content: `${it.author || 'Notícia'} · ${Haven._formatNewsDate(it.pubDate || '')}`
          })))
          .catch(() => []);

        const mediaTask = Haven._fetchRelatedMedia(consulta, 4, { preferScene: true });

        const [tavilyRes, workerRes, wikiPt, wikiEn, hnRes, quotes, gNewsHits, relMedia] = await Promise.all([
          tavilyTask, workerTask, fetchWiki('pt'), fetchWiki('en'), hnTask, currencyTask, gNewsTask, mediaTask
        ]);

        const mainWiki = wikiPt[0] || wikiEn[0] || null;
        const tavilyImages = Array.isArray(tavilyRes?.images)
          ? tavilyRes.images.map(im => typeof im === 'string' ? im : im?.url).filter(u => /^https?:\/\//i.test(u || ''))
          : [];
        const workerNews = Array.isArray(workerRes?.news)
          ? workerRes.news.map(it => ({
            title: String(it.title || '').trim(),
            url: String(it.link || '').trim(),
            source: String(it.source || 'Notícia').trim(),
            pubDate: Haven._formatNewsDate(it.pubDate || ''),
            snippet: String(it.snippet || '').trim(),
            thumb: Haven._isSafeNewsThumb(it.thumb) ? String(it.thumb).trim() : '',
            content: String(it.snippet || `${it.source || 'Notícia'} · ${Haven._formatNewsDate(it.pubDate || '')}`).trim()
          })).filter(it => it.title)
          : [];
        const newsThumbs = workerNews.map(n => n.thumb).filter(Boolean);
        const allPhotos = [...tavilyImages, ...newsThumbs, mainWiki?.image, ...(relMedia?.images || [])]
          .filter((u, i, arr) => u && arr.indexOf(u) === i)
          .slice(0, 4);

        const primaryWebHits = tavilyRes?.results?.length
          ? tavilyRes.results
          : (workerRes?.web?.length ? workerRes.web : []);
        const combinedFeed = [...workerNews, ...primaryWebHits, ...gNewsHits].filter((item, idx, arr) => {
          const t = String(item.title || item.titulo || '').trim().toLowerCase();
          return t && arr.findIndex(x => String(x.title || x.titulo || '').trim().toLowerCase() === t) === idx;
        }).slice(0, 6);

        const synthText = String(tavilyRes?.answer || mainWiki?.resumo || relMedia?.summary || workerNews[0]?.snippet || '').trim();
        const topicTags = Haven._extractKeywords ? Haven._extractKeywords(consulta).slice(0, 5) : consulta.split(/\s+/).slice(0, 4);
        const arrowSvg = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`;

        let webStageHtml = '';
        if (mainWiki || combinedFeed.length || quotes || allPhotos.length || synthText) {
          const heroImg = tavilyImages[0] || newsThumbs[0] || mainWiki?.image || '';
          webStageHtml = `
            <div class="jarvis-hud-grid">
              <section class="jarvis-hud-panel">
                <div class="jarvis-hud-label"><span>01 · SÍNTESE & ANÁLISE</span><span>J.A.R.V.I.S.</span></div>
                ${heroImg ? `<img class="haven-lc-hero-img" style="width:100%;height:140px;object-fit:cover;border-radius:10px;" src="${Haven._escapeHtml(heroImg)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
                <h3 style="margin:0;font-size:0.95rem;color:#f8fafc;">${Haven._escapeHtml(mainWiki?.titulo || consulta.toUpperCase())}</h3>
                <p style="margin:0;font-size:0.79rem;line-height:1.48;color:#cbd5e1;">${Haven._escapeHtml((synthText || `Análise em tempo real sobre ${consulta} com ${combinedFeed.length} fontes ativas.`).slice(0, 420))}${synthText.length > 420 ? '...' : ''}</p>
                ${topicTags.length ? `<div class="jarvis-hud-tags">${topicTags.map(tg => `<span class="jarvis-hud-tag">#${Haven._escapeHtml(tg)}</span>`).join('')}</div>` : ''}
              </section>

              <section class="jarvis-hud-panel">
                <div class="jarvis-hud-label"><span>02 · NÚCLEO & MÍDIA</span><span>${allPhotos.length} IMGS</span></div>
                <div class="jarvis-hud-reactor-wrap">
                  <div class="jarvis-hud-reactor">
                    <div class="jarvis-hud-reactor-core">${combinedFeed.length + (mainWiki ? 1 : 0)}<br>FONTES</div>
                  </div>
                </div>
                ${quotes ? `
                  <div class="haven-lc-quotes-row">
                    ${quotes.USDBRL ? `<div class="haven-lc-q"><span>Dólar</span><strong>R$ ${Number(quotes.USDBRL.bid).toFixed(2)}</strong></div>` : ''}
                    ${quotes.EURBRL ? `<div class="haven-lc-q"><span>Euro</span><strong>R$ ${Number(quotes.EURBRL.bid).toFixed(2)}</strong></div>` : ''}
                    ${quotes.BTCBRL ? `<div class="haven-lc-q"><span>Bitcoin</span><strong>R$ ${Math.round(Number(quotes.BTCBRL.bid)).toLocaleString('pt-BR')}</strong></div>` : ''}
                  </div>
                ` : ''}
                ${allPhotos.length ? `
                  <div class="haven-news-gallery" style="margin:0;">
                    ${allPhotos.map(u => `<a href="${Haven._escapeHtml(u)}" target="_blank" rel="noopener noreferrer"><img src="${Haven._escapeHtml(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></a>`).join('')}
                  </div>
                ` : ''}
              </section>

              <section class="jarvis-hud-panel">
                <div class="jarvis-hud-label"><span>03 · RADAR DE NOTÍCIAS</span><span>${combinedFeed.length} ITENS</span></div>
                <div class="haven-lc-news-grid" style="grid-template-columns:1fr;">
                  ${combinedFeed.map(w => `
                    <button type="button" class="haven-lc-news-card"
                      data-title="${Haven._escapeHtml(w.title || w.titulo || '')}"
                      data-link="${Haven._escapeHtml(w.url || '#')}"
                      data-source="${Haven._escapeHtml(w.source || consulta)}"
                      data-date="${Haven._escapeHtml(w.pubDate || '')}"
                      data-thumb="${Haven._escapeHtml(w.thumb || '')}"
                      data-snippet="${Haven._escapeHtml(w.snippet || w.content || w.resumo || '')}"
                      onclick="Haven.openNewsDetail(this)">
                      <div class="haven-lc-news-title">${Haven._escapeHtml(w.title || w.titulo || '')}</div>
                      <div class="haven-lc-news-meta">
                        <span>${Haven._escapeHtml(String(w.content || w.resumo || '').slice(0, 95))}</span>
                        <span class="haven-lc-news-action">Abrir${arrowSvg}</span>
                      </div>
                    </button>
                  `).join('')}
                </div>
              </section>
            </div>
          `;
          Haven.projectStage(webStageHtml, `J.A.R.V.I.S. · ${consulta.toUpperCase()}`);
        }

        const webPayload = {
          ok: true,
          consulta,
          nota_precisao: 'Baseie sua resposta apenas nas fontes, títulos e resumos abaixo. Não invente dados ausentes.',
          tavily_answer: tavilyRes?.answer || undefined,
          web: combinedFeed.length
            ? combinedFeed.map(r => ({ titulo: r.title || r.titulo, resumo: String(r.snippet || r.content || r.resumo || '').slice(0, 320), fonte: r.source || undefined }))
            : undefined,
          noticias: workerNews.length
            ? workerNews.map(({ title, snippet, source, pubDate, url }) => ({ titulo: title, resumo: snippet || undefined, fonte: source, data: pubDate, link: url || undefined }))
            : (gNewsHits.length ? gNewsHits.map(({ title, source, pubDate, url }) => ({ titulo: title, fonte: source, data: pubDate, link: url || undefined })) : undefined),
          artigos_tech: hnRes.length ? hnRes : undefined,
          wikipedia_en: wikiEn.length ? wikiEn.map(({ titulo, resumo }) => ({ titulo, resumo })) : undefined,
          wikipedia_pt: wikiPt.length ? wikiPt.map(({ titulo, resumo }) => ({ titulo, resumo })) : undefined,
          cotacoes: quotes || undefined
        };
        const webSummary = synthText || (combinedFeed[0] ? (combinedFeed[0].content || combinedFeed[0].title) : consulta);
        this._saveBrainCache({
          key: consulta,
          type: 'web',
          query: consulta,
          summary: webSummary,
          payload: webPayload,
          stageHtml: webStageHtml,
          stageTitle: `DOSSIÊ · ${consulta.toUpperCase()}`,
          ttlMs: needCurrency ? 10 * 60 * 1000 : 6 * 60 * 60 * 1000
        });

        return {
          result: webPayload,
          badgeHtml: webStageHtml
            ? `<div class="haven-chat-visual-card">${webStageHtml}<div class="haven-inline-news-detail" style="display:none;"></div></div>`
            : `<div class="haven-ai-action-chip">Pesquisa web: "${Haven._escapeHtml(consulta)}"</div>`
        };
      } catch (err) {
        return { result: { ok: false, error: err?.message || 'Falha na pesquisa web.' } };
      }
    }
    if (name === 'consultar_clima') {
      const rawCidade = String(args.cidade || '').trim();
      const cidade = rawCidade.split(',')[0].trim();
      if (!cidade) return { result: { ok: false, error: 'Informe o nome da cidade.' } };
      const cachedWeather = this._findBrainCache('weather', cidade);
      if (cachedWeather && cachedWeather.payload) {
        if (cachedWeather.stageHtml) Haven.projectStage(cachedWeather.stageHtml, cachedWeather.stageTitle);
        return {
          result: { ...cachedWeather.payload, do_cerebro: true },
          badgeHtml: cachedWeather.stageHtml || `<div class="haven-ai-action-chip">🧠 Clima do Cérebro: ${Haven._escapeHtml(cidade)}</div>`
        };
      }
      try {
        const lookupGeo = async (q) => {
          const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=pt&format=json`);
          const d = await r.json();
          return d?.results?.[0] || null;
        };
        let place = await lookupGeo(cidade);
        if (!place) {
          const ufMap = {
            acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE',
            'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA',
            'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA',
            paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ',
            'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR',
            'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO'
          };
          const normAll = Haven._norm(rawCidade);
          let uf = null;
          for (const [stName, stUf] of Object.entries(ufMap)) {
            if (normAll.includes(stName) || new RegExp(`\\b${stUf.toLowerCase()}\\b`).test(normAll)) {
              uf = stUf;
              break;
            }
          }
          if (uf) {
            this._ibgeStateCache = this._ibgeStateCache || {};
            if (!this._ibgeStateCache[uf]) {
              const munList = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`)
                .then(r => r.json())
                .catch(() => []);
              this._ibgeStateCache[uf] = Array.isArray(munList) ? munList.map(m => m.nome) : [];
            }
            const target = Haven._norm(cidade).replace(/[^a-z0-9]/g, '');
            const dist = (a, b) => {
              const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
              for (let j = 1; j <= b.length; j++) dp[0][j] = j;
              for (let i = 1; i <= a.length; i++) {
                for (let j = 1; j <= b.length; j++) {
                  dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                }
              }
              return dp[a.length][b.length];
            };
            let bestName = null;
            let bestD = 99;
            for (const mName of this._ibgeStateCache[uf]) {
              const cand = Haven._norm(mName).replace(/[^a-z0-9]/g, '');
              const d = dist(target, cand);
              if (d < bestD) { bestD = d; bestName = mName; }
            }
            if (bestName && bestD <= 3) {
              place = await lookupGeo(bestName);
            }
          }
        }
        if (!place) {
          return { result: { ok: false, error: `Cidade "${rawCidade}" não encontrada.` } };
        }
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,cloud_cover,surface_pressure&hourly=temperature_2m,precipitation_probability,precipitation,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset,weather_code&timezone=auto&forecast_days=4`;
        const wRes = await fetch(weatherUrl);
        const wData = await wRes.json();
        const cur = wData.current || {};
        const daily = wData.daily || {};
        const hourly = wData.hourly || {};
        const codeMap = {
          0: 'Céu limpo', 1: 'Predominantemente limpo', 2: 'Parcialmente nublado', 3: 'Nublado',
          45: 'Neblina', 48: 'Neblina com geada',
          51: 'Garoa leve', 53: 'Garoa moderada', 55: 'Garoa forte',
          61: 'Chuva leve', 63: 'Chuva moderada', 65: 'Chuva forte',
          80: 'Pancadas de chuva leves', 81: 'Pancadas de chuva moderadas', 82: 'Pancadas de chuva fortes',
          95: 'Trovoada', 96: 'Trovoada com granizo leve', 99: 'Trovoada com granizo forte'
        };
        const condicao = codeMap[cur.weather_code] || `Código ${cur.weather_code}`;
        const weatherSvg = (code) => {
          const c = Number(code) || 0;
          if (c >= 95) return `<svg class="kh-jw-svg storm" viewBox="0 0 48 48" width="48" height="48" fill="none"><path d="M14 29h20a8 8 0 0 0 1-15.9A11 11 0 0 0 13.5 16 7 7 0 0 0 14 29Z" fill="rgba(148,163,184,0.28)" stroke="#94a3b8" stroke-width="2"/><polygon points="25 26 20 35 25 35 23 43 31 32 26 32 28 26" fill="#fbbf24"/></svg>`;
          if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return `<svg class="kh-jw-svg rain" viewBox="0 0 48 48" width="48" height="48" fill="none"><path d="M14 28h20a8 8 0 0 0 1-15.9A11 11 0 0 0 13.5 15 7 7 0 0 0 14 28Z" fill="rgba(56,189,248,0.2)" stroke="#38bdf8" stroke-width="2"/><line x1="18" y1="33" x2="16" y2="40" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><line x1="25" y1="33" x2="23" y2="41" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><line x1="32" y1="33" x2="30" y2="40" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>`;
          if (c === 2 || c === 3 || c === 45 || c === 48) return `<svg class="kh-jw-svg cloud" viewBox="0 0 48 48" width="48" height="48" fill="none"><circle cx="19" cy="18" r="7" fill="#fbbf24" opacity="0.85"/><path d="M15 33h19a7.5 7.5 0 0 0 1-14.9A10 10 0 0 0 15.5 21 6.5 6.5 0 0 0 15 33Z" fill="rgba(226,232,240,0.22)" stroke="#cbd5e1" stroke-width="2"/></svg>`;
          return `<svg class="kh-jw-svg sun" viewBox="0 0 48 48" width="48" height="48" fill="none"><circle cx="24" cy="24" r="9" fill="#fbbf24"/><g stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"><line x1="24" y1="6" x2="24" y2="10"/><line x1="24" y1="38" x2="24" y2="42"/><line x1="6" y1="24" x2="10" y2="24"/><line x1="38" y1="24" x2="42" y2="24"/><line x1="11.3" y1="11.3" x2="14.1" y2="14.1"/><line x1="33.9" y1="33.9" x2="36.7" y2="36.7"/><line x1="36.7" y1="11.3" x2="33.9" y2="14.1"/><line x1="14.1" y1="33.9" x2="11.3" y2="36.7"/></g></svg>`;
        };
        const targetHours = [6, 9, 12, 15, 18, 21];
        const hourlySlots = targetHours.map(h => {
          const temp = hourly.temperature_2m?.[h];
          const rain = hourly.precipitation_probability?.[h];
          return {
            label: `${String(h).padStart(2, '0')}h`,
            temp: temp !== undefined ? Math.round(temp) : null,
            rain: rain !== undefined ? Math.round(rain) : 0
          };
        }).filter(s => s.temp !== null);

        const nextDays = [1, 2, 3].map(idx => {
          const dt = daily.time?.[idx];
          if (!dt) return null;
          const dObj = new Date(`${dt}T12:00:00`);
          const dayName = dObj.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
          return {
            day: dayName.charAt(0).toUpperCase() + dayName.slice(1),
            min: Math.round(daily.temperature_2m_min?.[idx] ?? 0),
            max: Math.round(daily.temperature_2m_max?.[idx] ?? 0),
            rain: Math.round(daily.precipitation_probability_max?.[idx] ?? 0),
            cond: codeMap[daily.weather_code?.[idx]] || ''
          };
        }).filter(Boolean);

        const precipMm = Number(daily.precipitation_sum?.[0] ?? cur.precipitation ?? 0).toFixed(1);
        const rainMaxPct = Math.round(daily.precipitation_probability_max?.[0] ?? 0);
        const uvMax = daily.uv_index_max?.[0] !== undefined ? Number(daily.uv_index_max[0]).toFixed(1) : '—';
        const sunrise = String(daily.sunrise?.[0] || '').split('T')[1] || '—';
        const sunset = String(daily.sunset?.[0] || '').split('T')[1] || '—';
        const pressure = cur.surface_pressure ? `${Math.round(cur.surface_pressure)} hPa` : '—';
        const clouds = cur.cloud_cover !== undefined ? `${Math.round(cur.cloud_cover)}%` : '—';
        const localStr = `${place.name}${place.admin1 ? ', ' + place.admin1 : ''}`;

        const widgetHtml = `
          <div class="kh-jarvis-weather-card">
            <div class="kh-jw-top">
              <div class="kh-jw-hero">
                ${weatherSvg(cur.weather_code)}
                <div>
                  <div class="kh-jw-temp">${Math.round(cur.temperature_2m ?? 0)}<span>°C</span></div>
                  <div class="kh-jw-cond">${Haven._escapeHtml(condicao)} · Nuvens ${clouds}</div>
                </div>
              </div>
              <div class="kh-jw-loc">
                <strong>${Haven._escapeHtml(localStr)}</strong>
                <span>Mín ${Math.round(daily.temperature_2m_min?.[0] ?? 0)}° · Máx ${Math.round(daily.temperature_2m_max?.[0] ?? 0)}°</span>
                <span style="font-size:0.66rem;color:#64748b;">Sol ${sunrise} – ${sunset}</span>
              </div>
            </div>
            <div class="kh-jw-metrics">
              <div class="kh-jw-m"><span>Sensação</span><strong>${Math.round(cur.apparent_temperature ?? cur.temperature_2m ?? 0)}°C</strong></div>
              <div class="kh-jw-m"><span>Chuva / Precip.</span><strong>${rainMaxPct}% · ${precipMm}mm</strong></div>
              <div class="kh-jw-m"><span>Índice UV Máx</span><strong style="color:${Number(uvMax) >= 8 ? '#f87171' : '#fbbf24'};">${uvMax}</strong></div>
              <div class="kh-jw-m"><span>Vento / Umid.</span><strong>${Math.round(cur.wind_speed_10m ?? 0)}km/h · ${Math.round(cur.relative_humidity_2m ?? 0)}%</strong></div>
            </div>
            ${hourlySlots.length ? `
              <div class="kh-jw-timeline">
                ${hourlySlots.map(s => `
                  <div class="kh-jw-slot">
                    <span class="kh-jw-hr">${s.label}</span>
                    <strong class="kh-jw-t">${s.temp}°</strong>
                    <span class="kh-jw-r">${s.rain}%</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}
            ${nextDays.length ? `
              <div class="kh-jw-forecast">
                ${nextDays.map(nd => `
                  <div class="kh-jw-fday">
                    <span>${Haven._escapeHtml(nd.day)}</span>
                    <strong>${nd.min}° / ${nd.max}°</strong>
                    <span class="kh-jw-r">${nd.rain}% chuva</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;

        Haven.projectStage(widgetHtml, `CLIMA · ${localStr.toUpperCase()}`);

        const weatherPayload = {
          ok: true,
          local: `${place.name}${place.admin1 ? ', ' + place.admin1 : ''}${place.country ? ' - ' + place.country : ''}`,
          temperatura_c: cur.temperature_2m,
          sensacao_c: cur.apparent_temperature,
          umidade_pct: cur.relative_humidity_2m,
          vento_kmh: cur.wind_speed_10m,
          pressao_hpa: pressure,
          nuvens_pct: clouds,
          indice_uv_max: uvMax,
          nascer_sol: sunrise,
          por_do_sol: sunset,
          condicao,
          minima_c: daily.temperature_2m_min?.[0],
          maxima_c: daily.temperature_2m_max?.[0],
          chance_chuva_pct: rainMaxPct,
          precipitacao_mm: precipMm,
          ao_decorrer_do_dia: hourlySlots.map(s => `${s.label}: ${s.temp}°C (${s.rain}% chuva)`).join(' | '),
          proximos_dias: nextDays.map(nd => `${nd.day}: ${nd.min}°–${nd.max}° (${nd.rain}% chuva)`).join(' | ')
        };
        this._saveBrainCache({
          key: cidade,
          type: 'weather',
          query: localStr,
          summary: `${localStr}: ${Math.round(cur.temperature_2m ?? 0)}°C, ${condicao}, chuva ${rainMaxPct}%, UV ${uvMax}`,
          payload: weatherPayload,
          stageHtml: widgetHtml,
          stageTitle: `CLIMA · ${localStr.toUpperCase()}`,
          ttlMs: 30 * 60 * 1000
        });

        return {
          result: weatherPayload,
          badgeHtml: widgetHtml
        };
      } catch (err) {
        return { result: { ok: false, error: err?.message || 'Falha ao consultar clima.' } };
      }
    }
    if (name === 'salvar_memoria') {
      const validCats = ['word', 'finance', 'health', 'work', 'personal', 'study', 'idea', 'general'];
      const cat = validCats.includes(args.categoria) ? args.categoria : Haven._detectCategory(Haven._norm(args.conteudo || ''));
      const mem = Store.haven.addMemory({
        content: String(args.conteudo || '').trim(),
        category: cat,
        source: 'ai-tool'
      });
      return {
        result: { ok: true, id: mem.id, category: cat },
        badgeHtml: `<div class="haven-ai-action-chip">💾 Salvo na memória (${Haven._getCategoryLabel(cat)}): "${Haven._escapeHtml(mem.content)}"</div>`
      };
    }

    if (name === 'criar_anotacao_diaria' && Store.notes) {
      const imp = ['normal', 'importante', 'super'].includes(args.importancia) ? args.importancia : 'normal';
      const today = Utils.today();
      const targetDate = args.prazo_data || today;
      const targetTime = Haven._normalizeTimeInput(args.prazo_hora || '') || '';
      const titleText = String(args.titulo || 'Anotação do Haven').trim();
      const note = Store.notes.save({
        type: 'diaria',
        category: 'Geral',
        title: titleText,
        content: String(args.conteudo || titleText).trim(),
        importance: imp,
        date: today,
        time: targetTime || '09:00',
        deadlineDate: targetDate,
        deadlineTime: targetTime || '23:59',
        notifyMessage: titleText,
        expired: false,
        reminder: targetTime ? { enabled: true, date: targetDate, time: targetTime, message: titleText } : { enabled: false }
      });
      if (targetTime && window.PWA) {
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
      }
      if (typeof Notes !== 'undefined' && typeof Notes.render === 'function' && typeof App !== 'undefined' && App.currentTab === 'notes') {
        Notes.render();
      }
      return {
        result: { ok: true, id: note.id, title: note.title, reminderTime: targetTime || null },
        badgeHtml: `<div class="haven-ai-action-chip">📝 Anotação diária criada: "${Haven._escapeHtml(note.title)}"${targetTime ? ` (alarme às ${targetTime})` : ''}</div>`
      };
    }

    if (name === 'buscar_memorias') {
      const found = Store.haven.searchMemories(String(args.termo || ''));
      return {
        result: {
          count: found.length,
          memories: found.slice(-10).map(m => ({ content: m.content, category: m.category, date: Haven._formatMemoryDate(m.createdAt) }))
        },
        badgeHtml: ''
      };
    }

    if (name === 'registrar_transacao' && Store.finances) {
      const tipo = args.tipo === 'income' ? 'income' : 'expense';
      const valor = Math.abs(parseFloat(args.valor) || 0);
      if (!valor) return { result: { ok: false, error: 'Valor inválido' }, badgeHtml: '' };

      const rawDesc = String(args.descricao || (tipo === 'income' ? 'Receita (Haven)' : 'Despesa (Haven)')).trim();
      const accQuery = String(args.conta_cartao || '').trim();
      const matchedAcc = Store.finances.findAccountByQuery
        ? (Store.finances.findAccountByQuery(accQuery) || Store.finances.findAccountByQuery(rawDesc))
        : null;

      const nowT = new Date();
      const defaultTime = `${String(nowT.getHours()).padStart(2, '0')}:${String(nowT.getMinutes()).padStart(2, '0')}`;
      const payload = {
        type: tipo,
        amount: valor,
        name: rawDesc,
        description: rawDesc,
        store: String(args.loja || '').trim(),
        category: String(args.categoria || 'Outros').trim(),
        date: args.data || Utils.today(),
        time: String(args.hora || defaultTime).trim().slice(0, 5),
        accountId: matchedAcc ? matchedAcc.id : '',
        accountName: matchedAcc ? matchedAcc.name : accQuery
      };

      // Modo Sentinel: valores acima do limite configurado pedem confirmação antes de gravar
      const minSentinel = Number(perms.sentinel_min_amount ?? 500);
      if (minSentinel > 0 && valor >= minSentinel && !args._sentinelApproved) {
        Haven._sentinelQueue = Haven._sentinelQueue || {};
        const actionId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        Haven._sentinelQueue[actionId] = { type: 'transaction', payload };
        const sign = tipo === 'income' ? '+' : '-';
        const accHint = payload.accountName ? ` · ${Haven._escapeHtml(payload.accountName)}` : '';
        return {
          result: { ok: true, pendingConfirmation: true, amount: valor, description: payload.description, account: payload.accountName || null },
          badgeHtml: `
            <div class="haven-ai-action-chip" style="display:flex; flex-direction:column; gap:8px; align-items:flex-start;">
              <span><strong>Sentinel:</strong> Confirmar ${tipo === 'income' ? 'receita' : 'despesa'} alta de <strong>${sign}R$ ${valor.toFixed(2)}</strong> (${Haven._escapeHtml(payload.description)}${accHint})?</span>
              <div style="display:flex; gap:6px;">
                <button class="haven-inline-btn" onclick="Haven.confirmSentinelAction('${actionId}')">Confirmar</button>
                <button class="haven-inline-btn secondary" onclick="Haven.cancelSentinelAction('${actionId}')">Cancelar</button>
              </div>
            </div>
          `
        };
      }

      const tx = Store.finances.saveTransaction(payload);
      const updatedAcc = tx.accountId ? Store.finances.getAccounts().find(a => a.id === tx.accountId) : null;
      const accInfo = updatedAcc ? ` · ${Haven._escapeHtml(updatedAcc.name)} (Saldo: R$ ${Number(updatedAcc.balance || 0).toFixed(2)})` : '';

      const sign = tipo === 'income' ? '+' : '-';
      return {
        result: {
          ok: true,
          id: tx.id,
          type: tipo,
          amount: valor,
          description: tx.description,
          account: updatedAcc ? updatedAcc.name : null,
          accountBalance: updatedAcc ? updatedAcc.balance : null
        },
        badgeHtml: `<div class="haven-ai-action-chip">${tipo === 'income' ? 'Receita' : 'Despesa'} registrada: <strong>${sign}R$ ${valor.toFixed(2)}</strong> (${Haven._escapeHtml(tx.description)})${accInfo}</div>`
      };
    }

    if (name === 'concluir_habito' && Store.habits) {
      const query = Haven._norm(args.nome_habito || '');
      const habits = Store.habits.getAll();
      const match = habits.find(h => Haven._norm(h.name || '').includes(query));
      if (!match) {
        return { result: { ok: false, error: `Hábito "${args.nome_habito}" não encontrado.` }, badgeHtml: '' };
      }
      const today = Utils.today();
      const already = !!(match.checks && match.checks[today]);
      if (!already) Store.habits.toggleCheck(match.id, today, true);
      if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') {
        PWA.syncRemindersToWorker().catch(() => { });
      }
      return {
        result: { ok: true, id: match.id, name: match.name, alreadyDone: already },
        badgeHtml: `<div class="haven-ai-action-chip">🔥 Hábito "${Haven._escapeHtml(match.name)}" marcado como feito hoje!</div>`
      };
    }

    if (name === 'criar_habito' && Store.habits) {
      const hora = Haven._normalizeTimeInput(args.horario_lembrete || '') || (args.horario_lembrete || '').trim();
      const habit = Store.habits.save({
        name: String(args.nome || 'Novo Hábito').trim(),
        category: String(args.categoria || 'pessoal').trim(),
        type: 'do',
        frequency: 'daily',
        reminder: hora ? { enabled: true, time: hora, days: [0, 1, 2, 3, 4, 5, 6] } : { enabled: false }
      });
      if (hora && window.PWA) {
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => { });
      }
      if (typeof App !== 'undefined' && App.currentPage === 'habits') {
        App.renderCurrentPage();
      }
      return {
        result: { ok: true, id: habit.id, name: habit.name, reminder: hora || null },
        badgeHtml: `<div class="haven-ai-action-chip">✅ Hábito criado: "${Haven._escapeHtml(habit.name)}"${hora ? ` (alerta às ${hora})` : ''}</div>`
      };
    }

    if (name === 'criar_meta' && Store.goals) {
      const prog = Math.min(100, Math.max(0, Number(args.progresso) || 0));
      const goal = Store.goals.save({
        title: String(args.titulo || 'Nova Meta').trim(),
        progress: prog,
        category: 'pessoal'
      });
      return {
        result: { ok: true, id: goal.id, title: goal.title, progress: prog },
        badgeHtml: `<div class="haven-ai-action-chip">🎯 Meta criada: "${Haven._escapeHtml(goal.title)}" (${prog}%)</div>`
      };
    }

    if (name === 'registrar_foco' && Store.timer) {
      const mins = Math.max(1, Math.min(720, parseFloat(args.minutos) || 25));
      const cat = String(args.categoria || 'Estudo').trim();
      const durMs = Math.round(mins * 60000);
      const endMs = Date.now();
      const startMs = endMs - durMs;
      const session = Store.timer.saveSession({
        name: String(args.nome || `Foco ${cat} (Haven)`).trim(),
        category: cat,
        duration: durMs,
        date: Utils.today(),
        startTime: Utils.formatTime(new Date(startMs).toISOString()),
        endTime: Utils.formatTime(new Date(endMs).toISOString()),
        segments: [{ type: 'focus', start: startMs, end: endMs }]
      });
      return {
        result: { ok: true, id: session.id, minutes: mins, category: cat },
        badgeHtml: `<div class="haven-ai-action-chip">⏱️ Sessão registrada no Cronômetro: ${mins} min (${Haven._escapeHtml(cat)})</div>`
      };
    }

    if (name === 'atualizar_meta' && Store.goals) {
      const q = Haven._norm(args.titulo_meta || '');
      const goal = Store.goals.getAll().find(g => Haven._norm(g.title || g.name || '').includes(q));
      if (!goal) {
        return { result: { ok: false, error: `Meta "${args.titulo_meta}" não encontrada.` }, badgeHtml: '' };
      }
      const prog = Math.min(100, Math.max(0, Number(args.progresso) || 0));
      goal.progress = prog;
      Store.goals.save(goal);
      return {
        result: { ok: true, id: goal.id, title: goal.title || goal.name, progress: prog },
        badgeHtml: `<div class="haven-ai-action-chip">🎯 Meta atualizada: "${Haven._escapeHtml(goal.title || goal.name)}" → ${prog}%</div>`
      };
    }

    if (name === 'salvar_midia' && Store.media) {
      const validTypes = ['video', 'article', 'book', 'course'];
      const type = validTypes.includes(args.tipo) ? args.tipo : 'video';
      const item = Store.media.save({
        title: String(args.titulo || 'Mídia salva').trim(),
        type,
        url: String(args.url || '').trim(),
        status: 'to_watch'
      });
      return {
        result: { ok: true, id: item.id, title: item.title, type },
        badgeHtml: `<div class="haven-ai-action-chip">🎬 Salvo em Mídias: "${Haven._escapeHtml(item.title)}"</div>`
      };
    }

    if (name === 'registrar_evolucao' && Store.journal) {
      const entry = Store.journal.save({
        date: Utils.today(),
        content: String(args.texto || '').trim(),
        mood: String(args.humor || 'bom').trim()
      });
      return {
        result: { ok: true, id: entry.id, date: entry.date },
        badgeHtml: `<div class="haven-ai-action-chip">📓 Registrado em Evolução (${Haven._escapeHtml(entry.mood)})</div>`
      };
    }

    if (name === 'montar_treino_coach' && typeof Workouts !== 'undefined' && Workouts._generateStructuredWorkout) {
      const pedido = String(args.pedido || 'Montar ou ajustar divisão de treino').trim();
      const profile = (Store.workouts && Store.workouts.getProfile) ? Store.workouts.getProfile() : {};
      const gen = await Workouts._generateStructuredWorkout(pedido, profile);
      if (gen && Array.isArray(gen.plans) && gen.plans.length > 0) {
        Workouts._coachState.generated = gen;
        if (gen.analysis && Store.workouts.saveProfile) Store.workouts.saveProfile({ bodyAnalysis: gen.analysis });
        const area = document.getElementById('wk-coach-result-area');
        if (area) area.innerHTML = Workouts._renderCoachResultHtml();
        const applyBtn = document.getElementById('wkc-apply-btn');
        if (applyBtn) applyBtn.style.display = 'inline-flex';
        return {
          result: { ok: true, fichas: gen.plans.length, resumo: gen.coachMessage || gen.analysis || 'Treino montado.' },
          badgeHtml: `<div class="haven-ai-action-chip">🏋️ Treino montado: ${gen.plans.length} ficha(s) prontas para aplicar</div>`
        };
      }
      return { result: { ok: false, error: 'Não consegui estruturar as fichas agora.' }, badgeHtml: '' };
    }

    if (name === 'registrar_treino' && Store.workouts) {
      const nome = String(args.nome || 'Treino de Academia').trim();
      const dur = Math.max(10, parseInt(args.duracao_min, 10) || 50);
      const exList = args.exercicios
        ? String(args.exercicios).split(',').map(x => ({ name: x.trim(), sets: [{ reps: 10, weight: 0, done: true }] })).filter(e => e.name)
        : [];
      const s = Store.workouts.saveSession({ name, date: Utils.today(), durationMin: dur, exercises: exList });
      if (typeof WorkoutAwards !== 'undefined') WorkoutAwards.checkAndCelebrate('gym');
      return {
        result: { ok: true, id: s.id, name: s.name, durationMin: dur },
        badgeHtml: `<div class="haven-ai-action-chip">🏋️ Treino registrado: <strong>${Haven._escapeHtml(s.name)}</strong> (${dur} min)</div>`
      };
    }

    if (name === 'registrar_corrida' && Store.runs) {
      const dist = Math.max(0.1, parseFloat(args.distancia_km) || 0);
      const mins = Math.max(1, parseFloat(args.duracao_min) || 30);
      const run = Store.runs.save({
        name: String(args.nome || 'Corrida').trim(),
        distanceKm: dist,
        durationSec: Math.round(mins * 60),
        date: Utils.today(),
        source: 'manual'
      });
      if (typeof WorkoutAwards !== 'undefined') WorkoutAwards.checkAndCelebrate('run');
      return {
        result: { ok: true, id: run.id, distanceKm: run.distanceKm, durationMin: mins },
        badgeHtml: `<div class="haven-ai-action-chip">🏃 Corrida registrada: <strong>${run.distanceKm} km</strong> em ${mins} min</div>`
      };
    }

    if (name === 'sincronizar_strava' && typeof StravaBridge !== 'undefined') {
      const syncRes = await StravaBridge.syncActivities({ silent: true });
      return {
        result: syncRes,
        badgeHtml: syncRes.ok
          ? `<div class="haven-ai-action-chip">🟠 Strava sincronizado (${syncRes.imported} corridas)</div>`
          : `<div class="haven-ai-action-chip">⚠️ Conecte o Strava na aba Treino primeiro</div>`
      };
    }

    if (name === 'navegar_aba' && typeof App !== 'undefined' && App.navigateTo) {
      const validPages = ['dashboard', 'achievements', 'timer', 'habits', 'workouts', 'finances', 'goals', 'journal', 'media', 'quotes', 'notes', 'haven'];
      const aba = String(args.aba || '').toLowerCase().trim();
      if (!validPages.includes(aba)) {
        return { result: { ok: false, error: `Aba "${args.aba}" inválida.` }, badgeHtml: '' };
      }
      App.navigateTo(aba);
      return {
        result: { ok: true, page: aba },
        badgeHtml: `<div class="haven-ai-action-chip">🧭 Navegando para: <strong>${Haven._escapeHtml(aba)}</strong></div>`
      };
    }

    if (name === 'controlar_spotify' && typeof SpotifyBridge !== 'undefined') {
      const acao = String(args.acao || 'tocar').toLowerCase().trim();
      const busca = String(args.busca || '').trim();
      let res = null;
      if (acao === 'pausar' || acao === 'pause') res = await SpotifyBridge.pause();
      else if (acao === 'continuar' || acao === 'resume') res = await SpotifyBridge.resume();
      else if (acao === 'proxima' || acao === 'próxima' || acao === 'next' || acao === 'pular') res = await SpotifyBridge.next();
      else if (acao === 'anterior' || acao === 'voltar' || acao === 'previous') res = await SpotifyBridge.previous();
      else if (acao === 'tocando_agora' || acao === 'now_playing') {
        const np = await SpotifyBridge.getNowPlaying();
        res = np
          ? { ok: true, message: `Está tocando "${np.name}" de ${np.artist}.`, ...np }
          : { ok: false, message: 'Não há nenhuma música tocando no Spotify agora.' };
      } else {
        res = await SpotifyBridge.playQuery(busca, acao === 'playlist');
      }
      const spUrl = (res && res.url) ? res.url : (busca ? `https://open.spotify.com/search/${encodeURIComponent(busca)}` : 'https://open.spotify.com');
      const spLabel = (res && res.title) ? res.title : (busca || acao);
      const isDirectLink = !res || res.mode !== 'api';
      const badgeHtml = isDirectLink
        ? `<div style="margin-top:8px;"><a href="${Haven._escapeHtml(spUrl)}" target="_blank" rel="noopener noreferrer" class="haven-ai-action-chip" style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;background:rgba(29,185,84,0.18);border:1px solid rgba(29,185,84,0.55);color:#4ade80;text-decoration:none;font-weight:700;border-radius:12px;">▶ Abrir "${Haven._escapeHtml(spLabel)}" no Spotify ↗</a></div>`
        : `<div class="haven-ai-action-chip" style="margin-top:8px;border-color:rgba(29,185,84,0.45);color:#4ade80;">▶ Tocando no Spotify: <strong>${Haven._escapeHtml(spLabel)}</strong></div>`;
      return {
        result: res || { ok: false, message: 'Não consegui acionar o Spotify.' },
        badgeHtml
      };
    }

    if (name === 'controlar_cronometro' && typeof Timer !== 'undefined') {
      const acao = String(args.acao || '').toLowerCase().trim();
      if (args.nome) Timer._sessionName = String(args.nome).trim();
      if (args.categoria) Timer._sessionCategory = String(args.categoria).trim();
      if (acao === 'iniciar') Timer.start();
      else if (acao === 'pausar') Timer.pause();
      else if (acao === 'continuar') Timer.resume();
      else if (acao === 'parar_salvar' || acao === 'parar') Timer.stop();
      else if (acao === 'resetar') Timer.reset();
      else return { result: { ok: false, error: `Ação de cronômetro "${args.acao}" desconhecida.` }, badgeHtml: '' };
      return {
        result: { ok: true, acao, state: Timer._state },
        badgeHtml: `<div class="haven-ai-action-chip">⏱️ Cronômetro: <strong>${Haven._escapeHtml(acao)}</strong></div>`
      };
    }

    if (name === 'gerenciar_cofrinho' && Store.finances) {
      const acao = String(args.acao || 'depositar').toLowerCase();
      const q = Haven._norm(args.titulo || '');
      const goals = Store.finances.getSavingGoals();
      let goal = goals.find(g => Haven._norm(g.title || g.name || '').includes(q));
      const val = Math.max(0, Number(args.valor) || 0);
      if (acao === 'criar' || !goal) {
        goal = Store.finances.saveSavingGoal({
          title: String(args.titulo || 'Cofrinho').trim(),
          currentAmount: val,
          targetAmount: Math.max(val, Number(args.meta_valor) || 1000)
        });
        return {
          result: { ok: true, id: goal.id, title: goal.title, currentAmount: goal.currentAmount },
          badgeHtml: `<div class="haven-ai-action-chip">🐷 Cofrinho criado: "${Haven._escapeHtml(goal.title)}" (R$ ${Number(goal.currentAmount || 0).toFixed(2)})</div>`
        };
      }
      goal.currentAmount = Number(goal.currentAmount || goal.current || 0) + val;
      Store.finances.saveSavingGoal(goal);
      return {
        result: { ok: true, id: goal.id, title: goal.title || goal.name, currentAmount: goal.currentAmount },
        badgeHtml: `<div class="haven-ai-action-chip">🐷 +R$ ${val.toFixed(2)} em "${Haven._escapeHtml(goal.title || goal.name)}" (Total: R$ ${goal.currentAmount.toFixed(2)})</div>`
      };
    }

    if (name === 'gerenciar_divida' && Store.finances) {
      const acao = String(args.acao || 'pagar').toLowerCase();
      const q = Haven._norm(args.titulo || '');
      const debts = Store.finances.getDebts();
      let debt = debts.find(d => Haven._norm(d.title || d.name || '').includes(q));
      const val = Math.max(0, Number(args.valor) || 0);
      if (acao === 'criar' || !debt) {
        debt = Store.finances.saveDebt({
          title: String(args.titulo || 'Dívida').trim(),
          totalAmount: val,
          paidAmount: 0,
          paid: false
        });
        return {
          result: { ok: true, id: debt.id, title: debt.title, totalAmount: debt.totalAmount },
          badgeHtml: `<div class="haven-ai-action-chip">💳 Dívida registrada: "${Haven._escapeHtml(debt.title)}" (R$ ${Number(debt.totalAmount || 0).toFixed(2)})</div>`
        };
      }
      if (acao === 'quitar') {
        debt.paid = true;
        debt.paidAmount = Number(debt.totalAmount || debt.amount || debt.paidAmount || 0);
      } else {
        debt.paidAmount = Number(debt.paidAmount || 0) + val;
        if (debt.totalAmount && debt.paidAmount >= debt.totalAmount) debt.paid = true;
      }
      Store.finances.saveDebt(debt);
      return {
        result: { ok: true, id: debt.id, title: debt.title || debt.name, paid: !!debt.paid, paidAmount: debt.paidAmount },
        badgeHtml: `<div class="haven-ai-action-chip">💳 Dívida "${Haven._escapeHtml(debt.title || debt.name)}" atualizada (${debt.paid ? 'Quitada ✅' : `Pago R$ ${Number(debt.paidAmount || 0).toFixed(2)}`})</div>`
      };
    }

    if (name === 'gerenciar_conquista' && Store.achievements) {
      const acao = String(args.acao || 'criar').toLowerCase();
      const q = Haven._norm(args.titulo || '');
      const existing = Store.achievements.getAll().find(a => Haven._norm(a.title || a.name || '').includes(q));
      if (acao === 'marco' && existing) {
        Store.achievements.addTimeline(existing.id, {
          text: String(args.texto_marco || args.titulo || 'Novo marco').trim(),
          date: new Date().toISOString()
        });
        return {
          result: { ok: true, id: existing.id, title: existing.title || existing.name },
          badgeHtml: `<div class="haven-ai-action-chip">🏆 Marco adicionado em "${Haven._escapeHtml(existing.title || existing.name)}"</div>`
        };
      }
      const ach = Store.achievements.save({
        title: String(args.titulo || 'Nova Conquista').trim(),
        startDate: new Date().toISOString(),
        category: 'pessoal'
      });
      return {
        result: { ok: true, id: ach.id, title: ach.title },
        badgeHtml: `<div class="haven-ai-action-chip">🏆 Conquista criada: "${Haven._escapeHtml(ach.title)}"</div>`
      };
    }

    if (name === 'salvar_frase' && Store.quotes) {
      const quote = Store.quotes.save({
        text: String(args.texto || '').trim(),
        author: String(args.autor || 'Autor desconhecido').trim(),
        favorite: !!args.fixar
      });
      if (args.fixar && Store.quotes.pinQuote) Store.quotes.pinQuote(quote.id);
      return {
        result: { ok: true, id: quote.id },
        badgeHtml: `<div class="haven-ai-action-chip">💬 Frase salva${args.fixar ? ' e fixada' : ''}!</div>`
      };
    }

    if (name === 'editar_ou_excluir_item') {
      const mod = String(args.modulo || '').toLowerCase();
      const acao = String(args.acao || '').toLowerCase();
      const q = Haven._norm(args.busca || '');
      if (!q) return { result: { ok: false, error: 'Informe o nome ou descrição do item.' }, badgeHtml: '' };

      if (mod === 'transaction' && Store.finances) {
        const list = Store.finances.getTransactions();
        const item = [...list].reverse().find(t => Haven._norm(t.description || '').includes(q) || Haven._norm(t.category || '').includes(q));
        if (!item) return { result: { ok: false, error: `Transação "${args.busca}" não encontrada.` }, badgeHtml: '' };
        if (acao === 'excluir') {
          Store.finances.deleteTransaction(item.id);
          return { result: { ok: true, deleted: item.id }, badgeHtml: `<div class="haven-ai-action-chip">🗑️ Transação "${Haven._escapeHtml(item.description)}" excluída.</div>` };
        }
        if (args.novo_titulo) item.description = String(args.novo_titulo).trim();
        if (args.novo_valor !== undefined) item.amount = Math.abs(Number(args.novo_valor) || item.amount);
        if (args.nova_categoria) item.category = String(args.nova_categoria).trim();
        Store.finances.saveTransaction(item);
        return { result: { ok: true, updated: item.id }, badgeHtml: `<div class="haven-ai-action-chip">✏️ Transação "${Haven._escapeHtml(item.description)}" atualizada (R$ ${Number(item.amount).toFixed(2)}).</div>` };
      }

      if (mod === 'habit' && Store.habits) {
        const item = Store.habits.getAll().find(h => Haven._norm(h.name || '').includes(q));
        if (!item) return { result: { ok: false, error: `Hábito "${args.busca}" não encontrado.` }, badgeHtml: '' };
        if (acao === 'excluir') {
          Store.habits.delete(item.id);
          return { result: { ok: true, deleted: item.id }, badgeHtml: `<div class="haven-ai-action-chip">🗑️ Hábito "${Haven._escapeHtml(item.name)}" excluído.</div>` };
        }
        if (args.novo_titulo) item.name = String(args.novo_titulo).trim();
        if (args.nova_categoria) item.category = String(args.nova_categoria).trim();
        Store.habits.save(item);
        return { result: { ok: true, updated: item.id }, badgeHtml: `<div class="haven-ai-action-chip">✏️ Hábito "${Haven._escapeHtml(item.name)}" atualizado.</div>` };
      }

      if (mod === 'goal' && Store.goals) {
        const item = Store.goals.getAll().find(g => Haven._norm(g.title || g.name || '').includes(q));
        if (!item) return { result: { ok: false, error: `Meta "${args.busca}" não encontrada.` }, badgeHtml: '' };
        if (acao === 'excluir') {
          Store.goals.delete(item.id);
          return { result: { ok: true, deleted: item.id }, badgeHtml: `<div class="haven-ai-action-chip">🗑️ Meta "${Haven._escapeHtml(item.title || item.name)}" excluída.</div>` };
        }
        if (args.novo_titulo) item.title = String(args.novo_titulo).trim();
        if (args.novo_valor !== undefined) item.progress = Math.min(100, Math.max(0, Number(args.novo_valor) || 0));
        Store.goals.save(item);
        return { result: { ok: true, updated: item.id }, badgeHtml: `<div class="haven-ai-action-chip">✏️ Meta "${Haven._escapeHtml(item.title || item.name)}" atualizada.</div>` };
      }

      if (mod === 'note' && Store.notes) {
        const item = Store.notes.getAll().find(n => Haven._norm(n.title || n.content || '').includes(q));
        if (!item) return { result: { ok: false, error: `Anotação "${args.busca}" não encontrada.` }, badgeHtml: '' };
        if (acao === 'excluir') {
          Store.notes.delete(item.id);
          return { result: { ok: true, deleted: item.id }, badgeHtml: `<div class="haven-ai-action-chip">🗑️ Anotação "${Haven._escapeHtml(item.title || 'Sem título')}" excluída.</div>` };
        }
        if (args.novo_titulo) item.title = String(args.novo_titulo).trim();
        Store.notes.save(item);
        return { result: { ok: true, updated: item.id }, badgeHtml: `<div class="haven-ai-action-chip">✏️ Anotação "${Haven._escapeHtml(item.title)}" atualizada.</div>` };
      }

      if (mod === 'media' && Store.media) {
        const item = Store.media.getAll().find(m => Haven._norm(m.title || '').includes(q));
        if (!item) return { result: { ok: false, error: `Mídia "${args.busca}" não encontrada.` }, badgeHtml: '' };
        if (acao === 'excluir') {
          Store.media.delete(item.id);
          return { result: { ok: true, deleted: item.id }, badgeHtml: `<div class="haven-ai-action-chip">🗑️ Mídia "${Haven._escapeHtml(item.title)}" excluída.</div>` };
        }
        if (args.novo_titulo) item.title = String(args.novo_titulo).trim();
        Store.media.save(item);
        return { result: { ok: true, updated: item.id }, badgeHtml: `<div class="haven-ai-action-chip">✏️ Mídia "${Haven._escapeHtml(item.title)}" atualizada.</div>` };
      }

      return { result: { ok: false, error: `Módulo "${args.modulo}" não suportado.` }, badgeHtml: '' };
    }

    return { result: { ok: false, error: 'Ação desconhecida' }, badgeHtml: '' };
  },

  async generateReminderVariants(title, kind = 'habit', scheduledTime = '') {
    try {
      if (!title || !this.isReady() || !this.canUse()) return null;
      const cfg = Store.haven.getAIConfig();
      const pid = this.hasGroqKey() ? 'groq' : this.getProviderMeta(cfg.provider).id;
      const meta = this.getProviderMeta(pid);
      const apiKey = String(cfg.apiKeys?.[pid] || cfg.apiKey || '').trim();
      const model = (cfg.modelsByProvider && cfg.modelsByProvider[pid]) || (pid === cfg.provider ? cfg.model : meta.defaultModels[0]) || meta.defaultModels[0];

      let periodCtx = '';
      if (scheduledTime && /^\d{1,2}:\d{2}/.test(scheduledTime)) {
        const h = parseInt(scheduledTime.split(':')[0], 10);
        const period = h < 6 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite';
        periodCtx = ` agendado para às ${scheduledTime} (${period})`;
      }

      const prompt = `Gere exatamente 4 variações curtas, humanas e cheias de energia em português (Brasil) para notificações push no celular inspiradas na atividade "${String(title).trim()}" (${kind === 'habit' ? 'hábito diário' : 'lembrete'}${periodCtx}).
Regras:
- Respeite o período do dia (${periodCtx || 'horário agendado'}) — nunca mande mensagem de manhã pra algo da noite nem vice-versa.
- Interprete a atividade e fale direto sobre a ação/contexto (ex: se for jiu-jítsu, fale de tatame/faixa/rola; se for escovar os dentes, fale de sorriso/espelho; se for creatina, fale de dose com água).
- EVITE ficar repetindo o nome literal da tarefa dentro da frase — converse naturalmente como um parceiro/treinador.
- Cada item deve ter "title" (máx 42 chars, com 1 emoji relevante) e "body" (máx 110 chars, motivador e direto).
- Responda APENAS com um JSON array válido de 4 objetos: [{"title":"...","body":"..."},...]`;

      let rawText = '';
      if (meta.type === 'openai') {
        const res = await this._callOpenAIAutoModel({
          messages: [
            { role: 'system', content: 'Você gera notificações motivadoras e contextuais em JSON puro, sem markdown.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.85,
          max_tokens: 450
        }, apiKey, model, meta);
        rawText = res?.data?.choices?.[0]?.message?.content || '';
      } else {
        const res = await this._callGeminiAutoModel({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 450 }
        }, apiKey, model);
        rawText = res?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }

      const match = String(rawText).match(/\[[\s\S]*\]/);
      if (!match) return null;
      const parsed = JSON.parse(match[0]);
      if (!Array.isArray(parsed) || parsed.length < 2) return null;
      const cleaned = parsed
        .filter(v => v && v.title && v.body)
        .slice(0, 4)
        .map(v => ({
          title: String(v.title).trim().slice(0, 60),
          body: String(v.body).trim().slice(0, 150)
        }));
      return cleaned.length >= 2 ? cleaned : null;
    } catch (e) {
      return null;
    }
  },

  async composeLiveNotification(habit, nowTimeStr, diffMinutes = 0) {
    try {
      if (!habit || !this.isReady() || !this.canUse()) return null;
      const cfg = Store.haven.getAIConfig();
      const pid = this.hasGroqKey() ? 'groq' : this.getProviderMeta(cfg.provider).id;
      const meta = this.getProviderMeta(pid);
      const apiKey = String(cfg.apiKeys?.[pid] || cfg.apiKey || '').trim();
      if (!apiKey) return null;
      const model = (cfg.modelsByProvider && cfg.modelsByProvider[pid]) || (pid === cfg.provider ? cfg.model : meta.defaultModels[0]) || meta.defaultModels[0];
      const streak = (Store.habits && Store.habits.getStreak) ? Store.habits.getStreak(habit.id) : 0;

      const prompt = `Agora são exatamente ${nowTimeStr}. O hábito "${habit.name}" estava marcado para ${habit.reminder?.time || nowTimeStr} (${diffMinutes > 0 ? `${diffMinutes} min de atraso` : 'no horário exato'}). Streak atual: ${streak} dias.
Crie 1 notificação push curta, humana e contextual em português (Brasil), sem repetir roboticamente o nome do hábito, levando em conta o horário atual (${nowTimeStr}).
Responda APENAS JSON válido: {"title":"(máx 42 chars com 1 emoji)","body":"(máx 110 chars)"}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        let rawText = '';
        if (meta.type === 'openai') {
          const resp = await fetch(`${meta.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: this._openAIHeaders(apiKey, meta),
            signal: controller.signal,
            body: JSON.stringify({
              model,
              messages: [
                { role: 'system', content: 'Responda apenas JSON puro {"title":"...","body":"..."}, sem markdown.' },
                { role: 'user', content: prompt }
              ],
              temperature: 0.85,
              max_tokens: 140
            })
          });
          if (!resp.ok) return null;
          const data = await resp.json();
          rawText = data?.choices?.[0]?.message?.content || '';
        } else {
          const resp = await fetch(`${this.API_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.85, maxOutputTokens: 140 }
            })
          });
          if (!resp.ok) return null;
          const data = await resp.json();
          rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }
        const m = String(rawText).match(/\{[\s\S]*\}/);
        if (!m) return null;
        const obj = JSON.parse(m[0]);
        if (!obj || (!obj.title && !obj.body)) return null;
        return {
          title: String(obj.title || `🔥 ${habit.name}`).slice(0, 52),
          body: String(obj.body || 'Bora executar agora!').slice(0, 140)
        };
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      return null;
    }
  },

  async auditScheduleAndDispatch(sendNow = true) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const nowTimeStr = `${hh}:${mm}`;
    const todayStr = (typeof PWA !== 'undefined' && PWA._getLocalTodayStr) ? PWA._getLocalTodayStr(now) : Utils.today();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const dow = now.getDay();

    const habits = (Store.habits && Store.habits.getAll) ? Store.habits.getAll() : [];
    const dueNow = [];
    const upcoming = [];
    const doneList = [];

    habits.forEach(h => {
      if (!h.reminder || !h.reminder.enabled) return;
      const t = (typeof PWA !== 'undefined' && PWA._normalizeTime) ? PWA._normalizeTime(h.reminder.time) : (h.reminder.time || '');
      const tMin = (typeof PWA !== 'undefined' && PWA._toMinutes) ? PWA._toMinutes(t) : -1;
      const days = (Array.isArray(h.reminder.days) ? h.reminder.days : [0, 1, 2, 3, 4, 5, 6]).map(Number);
      if (!t || tMin < 0 || !days.includes(dow)) return;
      if (h.checks && h.checks[todayStr]) {
        doneList.push({ h, t });
        return;
      }
      if (h.reminder.dismissedDate === todayStr || (h.reminder.snoozeUntil && Date.now() < Number(h.reminder.snoozeUntil))) {
        return;
      }
      const diff = nowMin - tMin;
      if (diff >= 0 && diff <= 120) {
        dueNow.push({ h, t, diff });
      } else if (diff < 0) {
        upcoming.push({ h, t, inMin: -diff });
      }
    });

    let sentCount = 0;
    if (sendNow && dueNow.length > 0 && typeof PWA !== 'undefined') {
      for (const item of dueNow) {
        const aiMsg = await this.composeLiveNotification(item.h, nowTimeStr, item.diff);
        const msg = aiMsg || PWA._buildHabitNotification(item.h, Math.floor(item.diff / 10));
        await PWA.sendNotification(msg.title, msg.body, '#habits', null, `ai_live_${item.h.id}_${Date.now()}`);
        sentCount++;
      }
    }

    if (typeof PWA !== 'undefined' && typeof PWA.syncRemindersToWorker === 'function') {
      PWA.syncRemindersToWorker().catch(() => { });
    }

    const lines = [`<strong>Verificação de Horários (${nowTimeStr})</strong>`];
    if (dueNow.length > 0) {
      lines.push(`Na hora / pendentes agora (${dueNow.length}): ${dueNow.map(x => `<strong>${Haven._escapeHtml(x.h.name)}</strong> (${x.t})`).join(', ')}.${sentCount ? ` Notificação contextual enviada pela IA.` : ''}`);
    } else {
      lines.push(`Nenhum hábito atrasado ou na janela atual — nenhuma cobrança enviada fora de hora.`);
    }
    if (upcoming.length > 0) {
      lines.push(`Próximos de hoje: ${upcoming.map(x => `${Haven._escapeHtml(x.h.name)} (${x.t})`).join(', ')}.`);
    }
    if (doneList.length > 0) {
      lines.push(`Já concluídos hoje (silenciados): ${doneList.map(x => `${Haven._escapeHtml(x.h.name)} (${x.t})`).join(', ')}.`);
    }
    return lines.join('<br>');
  },

  _formatMarkdown(md) {
    let safe = Haven._escapeHtml(md);
    // Negrito, itálico e código inline
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    safe = safe.replace(/`([^`]+)`/g, '<code class="haven-inline-code">$1</code>');
    // Listas simples (- ou *)
    const lines = safe.split('\n').map(line => {
      if (/^\s*[-*]\s+/.test(line)) {
        return `<div class="haven-md-li">• ${line.replace(/^\s*[-*]\s+/, '')}</div>`;
      }
      return line;
    });
    return lines.join('<br>').replace(/(<\/div>)<br>/g, '$1');
  },

  friendlyError(err) {
    const providerLabel = this.getProviderMeta(Store.haven.getAIConfig().provider).label;
    if (typeof KorhavenLogs !== 'undefined' && err) {
      KorhavenLogs.error('ai', `${providerLabel} erro (${err.status || err.name || 'JS'}): ${err.message || ''}`);
    }
    if (!err) return 'Não consegui falar com a IA — respondi no modo local.';
    if (err.name === 'AbortError') return 'A IA demorou demais para responder — usei o modo local.';
    if (err.status === 400 || err.status === 401 || err.status === 403) return `Erro na API (${err.status}): ${(err.message || 'confira chave/modelo em ⚙️').slice(0, 90)}`;
    if (err.status === 402) return 'Sem créditos neste provedor — tente Groq ou modelos :free em ⚙️.';
    if (err.status === 404) return `Modelo ${providerLabel} indisponível (${(err.message || '404').slice(0, 55)}) — toque em ⚙️ → 🔌 Testar Conexão.`;
    if (err.status === 429) return 'Limite por minuto da IA atingido — aguarde ~10 segundos e toque em Tentar novamente.';
    if (!navigator.onLine) return 'Sem internet no momento — respondi no modo local.';
    const detail = [err.status || err.name, err.message].filter(Boolean).join(': ').slice(0, 100);
    return `Erro ao consultar a IA (${detail || 'desconhecido'}) — respondi no modo local.`;
  }
};


/* ============================================
   HAVEN ORB — Animação do Agente
   - Idle/Listening/Thinking: Orbe 3D de Plasma no centro da tela
   - Speaking: Onda Azul de Energia com Partículas
   ============================================ */
const HavenOrb = {
  _raf: null,
  _orbCanvasId: null,
  _waveCanvasId: null,
  _state: 'idle',
  _t: 0,
  _sparks: [],

  _ribbons: [
    { tiltX: 0.35, tiltZ: 0.15, speed: 0.85, phase: 0.0, width: 2.2, color: 'rgba(192, 132, 252, 0.90)' },
    { tiltX: -0.55, tiltZ: 0.85, speed: -1.05, phase: 1.3, width: 2.0, color: 'rgba(168, 85, 247, 0.88)' },
    { tiltX: 0.85, tiltZ: -0.45, speed: 1.15, phase: 2.6, width: 1.8, color: 'rgba(232, 121, 249, 0.82)' },
    { tiltX: -0.25, tiltZ: -0.90, speed: -0.75, phase: 3.9, width: 1.6, color: 'rgba(129, 140, 248, 0.86)' },
    { tiltX: 0.55, tiltZ: 0.60, speed: 1.30, phase: 5.1, width: 1.4, color: 'rgba(243, 232, 255, 0.72)' }
  ],

  _waves: [
    { amp: 20, freq: 2.1, speed: 1.8, phase: 0.0, color: 'rgba(168, 85, 247, 0.75)', fill: 'rgba(124, 58, 237, 0.14)', width: 2.2 },
    { amp: 15, freq: 3.0, speed: -2.2, phase: 1.4, color: 'rgba(192, 132, 252, 0.85)', fill: 'rgba(168, 85, 247, 0.12)', width: 1.8 },
    { amp: 24, freq: 1.6, speed: 1.3, phase: 2.7, color: 'rgba(147, 197, 253, 0.90)', fill: 'rgba(147, 51, 234, 0.10)', width: 2.0 },
    { amp: 12, freq: 4.2, speed: 2.7, phase: 4.1, color: 'rgba(216, 180, 254, 0.95)', fill: null, width: 1.4 },
    { amp: 18, freq: 2.6, speed: -1.5, phase: 5.0, color: 'rgba(243, 232, 255, 0.90)', fill: null, width: 1.2 }
  ],

  _silkPathsCache: {},

  _buildHarmonicPath(baseR, harmonics, steps = 56) {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      let r = baseR;
      for (let j = 0; j < harmonics.length; j++) {
        const h = harmonics[j];
        r += Math.sin(a * h[0] + h[2]) * h[1];
      }
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const n = pts.length;
    const f = (v) => v.toFixed(2);
    let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2[0])} ${f(p2[1])}`;
    }
    return `${d} Z`;
  },

  _getSilkBundles(variant = 'hero') {
    if (this._silkPathsCache[variant]) return this._silkPathsCache[variant];
    const sw = variant === 'mini' ? 1.7 : variant === 'compact' ? 1.28 : 1.0;
    const isMini = variant === 'mini';

    // Camadas de seda translúcida sob as linhas — reproduzem o brilho elétrico azul-violeta da referência sem usar box-shadow ou blur
    const wash = [];
    const washSpecs = isMini
      ? [
          { r: 94.5, h: [[2, 5.2, 0.3], [3, 3.6, 1.5]], fill: '#4f46e5', op: 0.22 },
          { r: 89.2, h: [[2, 4.4, 2.0], [3, 3.0, 0.6]], fill: '#6366f1', op: 0.28 }
        ]
      : [
          { r: 103.5, h: [[2, 6.2, 0.2], [3, 4.4, 1.3], [5, 1.4, 0.6]], fill: '#3730a3', op: 0.16 },
          { r: 97.0, h: [[2, 5.8, 1.1], [3, 4.2, 2.4]], fill: '#4f46e5', op: 0.22 },
          { r: 91.5, h: [[2, 4.8, 2.5], [3, 3.6, 0.7]], fill: '#6366f1', op: 0.28 },
          { r: 87.2, h: [[2, 3.6, 0.8], [3, 2.9, 1.9]], fill: '#818cf8', op: 0.34 }
        ];
    for (let i = 0; i < washSpecs.length; i++) {
      const s = washSpecs[i];
      const d = this._buildHarmonicPath(s.r, s.h, isMini ? 44 : 60);
      wash.push(`<path d="${d}" fill="${s.fill}" fill-opacity="${s.op}" stroke="none"/>`);
    }

    const auraCount = isMini ? 5 : 10;
    const aura = [];
    for (let i = 0; i < auraCount; i++) {
      const t = i / Math.max(1, auraCount - 1);
      const r = 91.5 + t * (isMini ? 13.5 : 18.5);
      const d = this._buildHarmonicPath(r, [
        [2, 4.6 + t * 3.4, 0.25 + i * 0.34],
        [3, 3.6 + t * 2.5, 1.35 - i * 0.22],
        [5, 1.1 + t * 0.8, 0.7 + i * 0.48]
      ], isMini ? 44 : 60);
      const op = (0.48 - t * 0.30).toFixed(2);
      const width = (((isMini ? 1.1 : 1.0) + t * 0.55) * (isMini ? 1.15 : 1.0)).toFixed(2);
      const stroke = i < 4 ? '#6366f1' : i < 7 ? '#4f46e5' : '#4338ca';
      aura.push(`<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${op}" fill="none"/>`);
    }

    const midCount = isMini ? 8 : 14;
    const mid = [];
    for (let i = 0; i < midCount; i++) {
      const t = i / Math.max(1, midCount - 1);
      const r = 83.4 + t * (isMini ? 10.2 : 12.6);
      const d = this._buildHarmonicPath(r, [
        [2, 3.8 + t * 2.9, 0.85 + i * 0.21],
        [3, 3.1 + t * 2.2, 2.15 + i * 0.14],
        [4, 1.1 + t * 0.7, 0.35 - i * 0.26]
      ], isMini ? 44 : 60);
      const op = (0.72 - t * 0.38).toFixed(2);
      const width = ((0.78 + (1 - t) * 0.42) * sw).toFixed(2);
      const stroke = i < 4 ? '#e0e7ff' : i < 8 ? '#a5b4fc' : i < 11 ? '#818cf8' : '#6366f1';
      mid.push(`<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${op}" fill="none"/>`);
    }

    const innerCount = isMini ? 5 : 9;
    const inner = [];
    for (let i = 0; i < innerCount; i++) {
      const t = i / Math.max(1, innerCount - 1);
      const r = 81.4 + t * 5.8;
      const d = this._buildHarmonicPath(r, [
        [2, 2.6 + t * 1.9, 1.5 + i * 0.31],
        [3, 2.1 + t * 1.4, 0.25 + i * 0.21]
      ], isMini ? 44 : 60);
      const op = (0.92 - t * 0.34).toFixed(2);
      const width = ((0.95 + (1 - t) * 0.55) * sw).toFixed(2);
      const stroke = i < 3 ? '#ffffff' : i < 6 ? '#e0e7ff' : '#c4b5fd';
      inner.push(`<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-opacity="${op}" fill="none"/>`);
    }

    const rim = [];
    const rimSpecs = [
      { r: 81.8, h: [[2, 2.5, 0.2], [3, 1.8, 1.9]], stroke: '#a5b4fc', w: 3.4, op: 0.42 },
      { r: 81.5, h: [[2, 2.3, 0.2], [3, 1.8, 1.9]], stroke: '#ffffff', w: 1.95, op: 0.98 },
      { r: 82.9, h: [[2, 3.0, 1.5], [3, 2.1, 0.4]], stroke: '#f5f3ff', w: 1.35, op: 0.92 },
      { r: 84.0, h: [[2, 3.2, 2.9], [3, 2.2, 2.2]], stroke: '#bae6fd', w: 1.05, op: 0.80 },
      { r: 82.1, h: [[2, 2.1, 4.1], [3, 2.4, 3.6]], stroke: '#ffffff', w: 1.15, op: 0.86 }
    ];
    for (let i = 0; i < (isMini ? 4 : rimSpecs.length); i++) {
      const s = rimSpecs[i];
      const d = this._buildHarmonicPath(s.r, s.h, isMini ? 44 : 60);
      rim.push(`<path d="${d}" stroke="${s.stroke}" stroke-width="${(s.w * sw).toFixed(2)}" stroke-opacity="${s.op}" fill="none"/>`);
    }

    const bundles = { wash: wash.join(''), aura: aura.join(''), mid: mid.join(''), inner: inner.join(''), rim: rim.join('') };
    this._silkPathsCache[variant] = bundles;
    return bundles;
  },

  renderMarkup(idPrefix = 'haven-main', variant = 'hero') {
    const id = `kh-co-${String(idPrefix).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const b = this._getSilkBundles(variant);
    const state = this._state || 'idle';
    const vb = variant === 'mini' ? '-118 -118 236 236' : '-132 -132 264 264';
    return `
      <div class="kh-celestial-orb kh-celestial-orb--${variant}" data-state="${state}" aria-hidden="true">
        <svg class="kh-co-svg" viewBox="${vb}" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false">
          <defs>
            <clipPath id="${id}-clip">
              <circle cx="0" cy="0" r="81.2"/>
            </clipPath>
            <radialGradient id="${id}-base" cx="38%" cy="30%" r="76%">
              <stop offset="0%" stop-color="#a5b4fc"/>
              <stop offset="28%" stop-color="#7c3aed"/>
              <stop offset="64%" stop-color="#5b21b6"/>
              <stop offset="100%" stop-color="#312e81"/>
            </radialGradient>
            <linearGradient id="${id}-orchid" x1="8%" y1="6%" x2="92%" y2="94%">
              <stop offset="0%" stop-color="#fdf4ff" stop-opacity="0.95"/>
              <stop offset="28%" stop-color="#f0abfc" stop-opacity="0.90"/>
              <stop offset="62%" stop-color="#d946ef" stop-opacity="0.82"/>
              <stop offset="100%" stop-color="#7e22ce" stop-opacity="0.48"/>
            </linearGradient>
            <linearGradient id="${id}-violet" x1="15%" y1="88%" x2="86%" y2="12%">
              <stop offset="0%" stop-color="#4c1d95" stop-opacity="0.86"/>
              <stop offset="50%" stop-color="#8b5cf6" stop-opacity="0.74"/>
              <stop offset="100%" stop-color="#c4b5fd" stop-opacity="0.34"/>
            </linearGradient>
            <linearGradient id="${id}-cyan" x1="10%" y1="12%" x2="90%" y2="86%">
              <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.95"/>
              <stop offset="34%" stop-color="#7dd3fc" stop-opacity="0.86"/>
              <stop offset="72%" stop-color="#818cf8" stop-opacity="0.58"/>
              <stop offset="100%" stop-color="#4f46e5" stop-opacity="0.10"/>
            </linearGradient>
            <linearGradient id="${id}-satin" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.90"/>
              <stop offset="40%" stop-color="#f5d0fe" stop-opacity="0.56"/>
              <stop offset="100%" stop-color="#a855f7" stop-opacity="0.02"/>
            </linearGradient>
            <linearGradient id="${id}-glass" x1="22%" y1="0%" x2="78%" y2="100%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.88"/>
              <stop offset="42%" stop-color="#c4b5fd" stop-opacity="0.36"/>
              <stop offset="100%" stop-color="#e0f2fe" stop-opacity="0.64"/>
            </linearGradient>
            <radialGradient id="${id}-rim-glow" cx="50%" cy="50%" r="50%">
              <stop offset="70%" stop-color="#c4b5fd" stop-opacity="0"/>
              <stop offset="89%" stop-color="#e9d5ff" stop-opacity="0.38"/>
              <stop offset="97%" stop-color="#ffffff" stop-opacity="0.72"/>
              <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
            </radialGradient>
          </defs>

          <g class="kh-co-aura">${b.wash}${b.aura}</g>
          <g class="kh-co-mid">${b.mid}</g>

          <g clip-path="url(#${id}-clip)" class="kh-co-core">
            <circle cx="0" cy="0" r="81.2" fill="url(#${id}-base)"/>

            <g class="kh-co-layer kh-co-l1">
              <path d="M -98 -18 C -56 -72, 18 -86, 86 -24 C 52 14, 18 -4, -14 36 C -42 70, -78 62, -98 -18 Z" fill="url(#${id}-violet)"/>
            </g>

            <g class="kh-co-layer kh-co-l2">
              <path d="M -12 -96 C 48 -84, 96 -28, 76 34 C 58 88, -6 98, -28 54 C -44 22, -6 8, 6 -24 C 16 -52, -28 -68, -12 -96 Z" fill="url(#${id}-orchid)"/>
            </g>

            <g class="kh-co-layer kh-co-l3">
              <path d="M -86 -36 C -46 -94, 46 -96, 88 -26 C 64 2, 18 -26, -18 -6 C -52 14, -76 42, -86 -36 Z" fill="url(#${id}-cyan)"/>
            </g>

            <g class="kh-co-layer kh-co-l4">
              <path d="M -78 44 C -40 4, 24 -12, 86 22 C 66 78, -6 102, -78 44 Z" fill="url(#${id}-orchid)" fill-opacity="0.58"/>
              <path d="M -78 44 C -40 4, 24 -12, 86 22" stroke="#f5f3ff" stroke-opacity="0.46" stroke-width="1.3" fill="none"/>
            </g>

            <g class="kh-co-layer kh-co-l5">
              <path d="M -68 -48 C -24 -86, 44 -76, 68 -24 C 34 -44, -22 -42, -52 -6 C -66 10, -76 -22, -68 -48 Z" fill="url(#${id}-satin)"/>
            </g>

            <circle cx="0" cy="0" r="81.2" fill="url(#${id}-rim-glow)"/>
            <circle cx="0" cy="0" r="80.4" fill="none" stroke="url(#${id}-glass)" stroke-width="1.8"/>
          </g>

          <g class="kh-co-inner">${b.inner}</g>
          <g class="kh-co-rim">${b.rim}</g>
        </svg>
      </div>
    `;
  },

  init(orbCanvasId, waveCanvasId) {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    this._orbCanvasId = orbCanvasId;
    this._waveCanvasId = waveCanvasId;
    this.setState(this._state);
  },

  _orbVideo: null,

  _initOrbVideo() {
    // Desativado: orbe agora é SVG/CSS procedural acelerado por GPU (sem vídeo, sem bordas e sem sombras)
  },

  setState(state) {
    this._state = state || 'idle';
    const stage = document.getElementById('haven-voice-stage');
    const stateEl = document.getElementById('haven-orb-state');
    const textEl = document.getElementById('haven-orb-state-text');
    if (stage) stage.setAttribute('data-state', this._state);
    const globalDock = document.getElementById('haven-global-dock');
    if (globalDock) globalDock.setAttribute('data-state', this._state);
    document.querySelectorAll('.kh-celestial-orb').forEach((el) => {
      if (!el.closest('#wkc-orb')) el.setAttribute('data-state', this._state);
    });
    if (typeof Haven !== 'undefined' && Haven.syncGlobalDock) Haven.syncGlobalDock();
    if (this._state === 'speaking' || (this._state === 'listening' && typeof Haven !== 'undefined' && Haven._isListening)) {
      if (typeof Haven !== 'undefined' && Haven._stopWakeWordLoop) Haven._stopWakeWordLoop();
    } else if (this._state === 'idle') {
      if (typeof Haven !== 'undefined' && Haven.isWakeWordEnabled && Haven.isWakeWordEnabled() && !Haven._isListening && !Haven._isProcessing) {
        setTimeout(() => Haven._startWakeWordLoop(), 450);
      }
    }
    if (stateEl) stateEl.className = `haven-orb-state is-${this._state}`;
    if (textEl) {
      const labels = {
        idle: '',
        listening: 'Ouvindo você... fale agora',
        thinking: 'Pensando...',
        speaking: 'Falando... toque na esfera para silenciar'
      };
      textEl.textContent = labels[this._state] ?? '';
    }
  },

  _startLoop() {
    // Desativado: o vídeo nativo acelerado por hardware substituiu o loop 2D Canvas que travava o iOS
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  },

  _glassReady: true,

  _drawOrb(canvas) {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
    const size = Math.min(canvas.clientWidth || 260, canvas.clientHeight || 260);
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const isSpeaking = this._state === 'speaking';
    const isListening = this._state === 'listening';
    const isThinking = this._state === 'thinking';
    this._t += 0.03;

    const vid = this._orbVideo;
    if (vid) {
      const targetRate = isSpeaking ? 1.85 : isThinking ? 1.55 : isListening ? 1.35 : 0.85;
      if (Math.abs(vid.playbackRate - targetRate) > 0.05) {
        vid.playbackRate = targetRate;
      }
      if (vid.paused) vid.play().catch(() => { });
    }

    const cx = size / 2;
    const cy = size / 2;
    const pulseScale = isSpeaking
      ? 1 + Math.sin(this._t * 2.8) * 0.035 + Math.cos(this._t * 4.6) * 0.015
      : isListening
        ? 1 + Math.sin(this._t * 1.9) * 0.020
        : 1.0;

    if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
      const vw = vid.videoWidth;
      const vh = vid.videoHeight;
      // Recorta rente à esfera luminosa do vídeo (elimina sombra/borda escura ao redor)
      const sSize = Math.min(vw, vh) * 0.70;
      const sx = (vw - sSize) * 0.5;
      const sy = (vh - sSize) * 0.5;
      const drawSize = size * pulseScale;
      const dx = cx - drawSize * 0.5;
      const dy = cy - drawSize * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, (size * 0.48) * pulseScale, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(vid, sx, sy, sSize, sSize, dx, dy, drawSize, drawSize);
      ctx.restore();
    }
  },

  _drawWave(canvas) {
    const isMobileDpr = typeof window !== 'undefined' && window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileDpr ? 1.25 : 2);
    const w = canvas.clientWidth || 340;
    const h = canvas.clientHeight || 130;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    this._t += 0.038;
    const cy = h / 2;

    // Brilho azul central suave
    const bg = ctx.createRadialGradient(w / 2, cy, 4, w / 2, cy, w * 0.48);
    bg.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
    bg.addColorStop(0.55, 'rgba(124, 58, 237, 0.08)');
    bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const points = 90;
    for (const wv of this._waves) {
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const u = i / points;
        const x = u * w;
        const env = Math.pow(Math.sin(u * Math.PI), 1.6); // afina nas pontas
        const mod = 0.75 + 0.35 * Math.sin(this._t * 2.1 + wv.phase);
        const y = cy + Math.sin(u * Math.PI * wv.freq * 2 + this._t * wv.speed + wv.phase) * wv.amp * env * mod;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = wv.color;
      ctx.lineWidth = wv.width;
      ctx.stroke();

      if (wv.fill) {
        ctx.lineTo(w, cy);
        ctx.lineTo(0, cy);
        ctx.closePath();
        ctx.fillStyle = wv.fill;
        ctx.fill();
      }
    }

    // Partículas brilhantes flutuando ao redor da onda
    for (const sp of this._sparks) {
      sp.x += sp.vx;
      sp.y += sp.vy;
      if (sp.x < 0.05 || sp.x > 0.95) sp.vx *= -1;
      if (sp.y < 0.15 || sp.y > 0.85) sp.vy *= -1;
      const sx = sp.x * w;
      const sy = sp.y * h;
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(this._t * 1.5 + sp.x * 10));
      ctx.beginPath();
      ctx.arc(sx, sy, sp.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(233, 213, 255, ${sp.a * twinkle})`;
      ctx.fill();
    }

    ctx.restore();
  }
};

/* ============================================
   HAVEN BRAIN — Cérebro Neural 3D Fullscreen (60fps)
   ============================================ */
const HavenBrain = {
  _raf: null,
  _canvasId: null,
  _nodes: [],
  _edges: [],
  _gyriTrails: [],
  _meshVerts: [],
  _meshTris: [],
  _pulses: [],
  _satellites: [],
  _arcs: [],
  _bgStars: [],
  _fogClouds: [],
  _infoOrbs: [],
  _absorptions: [],
  _pointer: null,
  _secTick: 0,
  _t: 0,
  _burst: 0,
  _brainPulse: 0,
  _level: 1,
  _memCount: 0,
  _overallRatio: 0,
  _regionMaturity: [0.08, 0.08, 0.08, 0.08, 0.08, 0.08],
  _regionCenters: [
    { label: 'Finanças', tx: -0.45, ty: -0.22, tz: 0.55 }, // Frontal Esquerdo
    { label: 'Hábitos', tx: 0.45, ty: -0.22, tz: 0.55 }, // Frontal Direito
    { label: 'Metas', tx: 0.00, ty: -0.54, tz: 0.05 }, // Córtex Superior
    { label: 'Notas', tx: -0.58, ty: 0.14, tz: -0.12 }, // Temporal Esquerdo
    { label: 'Memórias', tx: 0.58, ty: 0.14, tz: -0.12 }, // Temporal Direito
    { label: 'IA', tx: 0.00, ty: 0.08, tz: -0.68 }  // Occipital / Cerebelo
  ],

  init(canvasId, stats) {
    this._canvasId = canvasId;
    this._level = (stats && stats.level) || 1;
    this._memCount = (stats && stats.memories) ? stats.memories.length : 0;
    this._overallRatio = (stats && typeof stats.overallRatio === 'number') ? stats.overallRatio : 0;
    this._regionMaturity = (stats && Array.isArray(stats.regionMaturity) && stats.regionMaturity.length === 6)
      ? stats.regionMaturity
      : [0.08, 0.08, 0.08, 0.08, 0.08, 0.08];
    this._burst = 0;
    this._brainPulse = 0;
    this._arcs = [];
    this._absorptions = [];
    this._gyriGlows = [];
    this._pointer = null;
    this._secTick = 0;
    this._isDragging = false;
    this._dragLastX = 0;
    this._dragLastY = 0;
    this._dragMoved = 0;
    this._rotYOffset = 0;
    this._rotXOffset = 0;
    this._spinVel = 0;
    if (!this._frames || this._frames.length !== 60) {
      this._frames = new Array(60);
      this._framesCount = 0;
    }
    this._frameCursor = 0;
    if (!this._nodes || this._nodes.length === 0) this._buildBrainGeometry();
    if (!this._orbSprites) this._buildBgField();
    this._initVideo();
    this._bindPointer(canvasId);
    this._startLoop();
  },

  resume() {
    if (!this._canvasId || !document.getElementById(this._canvasId)) return;
    if (this._brainVideo) {
      this._brainVideo.playbackRate = 0.65;
      this._brainVideo.play().catch(() => { });
    }
    this._startLoop();
  },

  _initVideo() {
    if (!this._brainVideo) {
      const vid = document.createElement('video');
      vid.src = 'assets/haven-brain.mp4';
      vid.muted = true;
      vid.defaultMuted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.setAttribute('webkit-playsinline', '');
      vid.autoplay = true;
      vid.preload = 'auto';
      vid.playbackRate = 0.65;
      vid.style.cssText = 'position:absolute;left:50%;top:48%;pointer-events:none;z-index:0;mix-blend-mode:screen;filter:hue-rotate(42deg) saturate(1.35) brightness(1.06);transform:translate3d(-50%,-50%,0);will-change:transform;border-radius:12px;';
      this._brainVideo = vid;
    }
    const canvas = document.getElementById(this._canvasId);
    if (canvas && canvas.parentElement) {
      canvas.style.position = 'relative';
      canvas.style.zIndex = '1';
      if (this._brainVideo.parentElement !== canvas.parentElement) {
        canvas.parentElement.style.backgroundColor = '#000000';
        canvas.parentElement.insertBefore(this._brainVideo, canvas);
      }
    }
    this._brainVideo.playbackRate = 0.65;
    this._brainVideo.play().catch(() => { });
  },

  _bindPointer(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || canvas._fogBound) return;
    canvas._fogBound = true;
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';

    const updatePtr = (e) => {
      const rect = canvas.getBoundingClientRect();
      this._pointer = {
        x: (e.clientX - rect.left) / (rect.width || 1),
        y: (e.clientY - rect.top) / (rect.height || 1),
        life: 1.0
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      updatePtr(e);
      this._isDragging = true;
      this._dragLastX = e.clientX;
      this._dragLastY = e.clientY;
      this._dragMoved = 0;
      this._spinVel = 0;
      canvas.style.cursor = 'grabbing';
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
      }
      if (this._brainVideo && this._brainVideo.paused) {
        this._brainVideo.play().catch(() => { });
      }
    }, { passive: true });

    canvas.addEventListener('pointermove', (e) => {
      updatePtr(e);
      if (!this._isDragging) return;
      const dx = e.clientX - this._dragLastX;
      const dy = e.clientY - this._dragLastY;
      this._dragLastX = e.clientX;
      this._dragLastY = e.clientY;
      this._dragMoved += Math.abs(dx) + Math.abs(dy);

      const w = canvas.clientWidth || window.innerWidth || 390;
      this._rotYOffset += dx * 0.008;
      this._rotXOffset = Math.max(-0.22, Math.min(0.22, this._rotXOffset + dy * 0.003));

      // Scrub suave no vídeo nativo sem engasgar o decoder no iOS
      const vid = this._brainVideo;
      const now = performance.now();
      if (vid && vid.duration && isFinite(vid.duration) && (!this._lastSeekAt || now - this._lastSeekAt > 45)) {
        this._lastSeekAt = now;
        const deltaSec = (dx / Math.max(220, w)) * vid.duration;
        vid.currentTime = ((vid.currentTime + deltaSec) % vid.duration + vid.duration) % vid.duration;
      }
    }, { passive: true });

    const endDrag = (e) => {
      if (!this._isDragging) return;
      this._isDragging = false;
      canvas.style.cursor = 'grab';
      if (this._dragMoved <= 8 && e && typeof Haven !== 'undefined' && Haven.openDatabaseVault) {
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const w = rect.width || canvas.clientWidth || 1;
        const h = rect.height || canvas.clientHeight || 1;
        const cx = w / 2;
        const cy = h * 0.48;
        const sc = Math.min(w, h) * 0.25;
        const ex = (px - cx) / (sc * 1.18);
        const ey = (py - cy) / (sc * 0.82);
        if (ex * ex + ey * ey <= 1.05) {
          Haven.openDatabaseVault();
        }
      }
    };
    canvas.addEventListener('pointerup', endDrag, { passive: true });
    canvas.addEventListener('pointercancel', endDrag, { passive: true });
  },

  stop() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
    if (this._brainVideo) {
      this._brainVideo.pause();
    }
  },

  _subdivideBolt(p0, p1, displace, depth) {
    if (depth === 0) return [p0, p1];
    const mx = (p0.nx + p1.nx) * 0.5;
    const my = (p0.ny + p1.ny) * 0.5;
    const dx = p1.nx - p0.nx;
    const dy = p1.ny - p0.ny;
    const len = Math.hypot(dx, dy) || 1;
    // Deslocamento perpendicular assimétrico (relâmpago orgânico, sem zigue-zague regular)
    const jitter = (Math.random() - 0.5) * 2 * displace;
    let nx = mx + (-dy / len) * jitter;
    let ny = my + (dx / len) * jitter;
    // Mantém dentro da faixa externa das circunvoluções (nem no miolo, nem fora do cérebro)
    const d = Math.hypot(nx, ny) || 1;
    if (d > 0.95) { nx *= 0.95 / d; ny *= 0.95 / d; }
    else if (d < 0.66) { nx *= 0.66 / d; ny *= 0.66 / d; }
    const mid = { nx, ny };
    const left = this._subdivideBolt(p0, mid, displace * 0.54, depth - 1);
    const right = this._subdivideBolt(mid, p1, displace * 0.54, depth - 1);
    return left.slice(0, -1).concat(right);
  },

  _spawnStormBolt(hot, preferredAng) {
    // Gera raios fractais reais pela casca externa entre as circunvoluções cerebrais
    const a1 = typeof preferredAng === 'number'
      ? preferredAng + (Math.random() - 0.5) * 0.45
      : Math.random() * Math.PI * 2;
    const r1 = 0.76 + Math.random() * 0.16;
    const dir = Math.random() > 0.5 ? 1 : -1;
    const da = dir * (0.45 + Math.random() * 0.55);
    const a2 = a1 + da;
    const r2 = 0.76 + Math.random() * 0.16;

    const start = { nx: Math.cos(a1) * r1, ny: Math.sin(a1) * r1 };
    const end = { nx: Math.cos(a2) * r2, ny: Math.sin(a2) * r2 };
    const mainPath = this._subdivideBolt(start, end, 0.14, 4);

    // Ramificações orgânicas saindo de pontos intermediários do tronco principal
    const branches = [];
    const branchCount = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let b = 0; b < branchCount; b++) {
      const idx = 3 + Math.floor(Math.random() * Math.max(1, mainPath.length - 6));
      const root = mainPath[idx];
      if (!root) continue;
      const rootAng = Math.atan2(root.ny, root.nx);
      const bAng = rootAng + (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.65);
      const bLen = 0.14 + Math.random() * 0.16;
      let bnx = root.nx + Math.cos(bAng) * bLen;
      let bny = root.ny + Math.sin(bAng) * bLen;
      const bd = Math.hypot(bnx, bny) || 1;
      if (bd > 0.95) { bnx *= 0.95 / bd; bny *= 0.95 / bd; }
      else if (bd < 0.64) { bnx *= 0.64 / bd; bny *= 0.64 / bd; }
      branches.push(this._subdivideBolt(root, { nx: bnx, ny: bny }, 0.06, 2));
    }

    this._arcs.push({
      a1, r1, a2, r2, da,
      mainPath,
      branches,
      life: 1.0,
      hot: typeof hot === 'boolean' ? hot : Math.random() > 0.45,
      seed: Math.random() * 60
    });
  },

  triggerLearnBurst() {
    if (this._dragMoved > 10) return;
    this._burst = 0.7;
    this._brainPulse = Math.min(1, this._brainPulse + 0.45);
    for (let i = 0; i < 4 && this._arcs.length < 10; i++) {
      this._spawnStormBolt(i % 2 === 0);
    }
  },

  _buildBgField() {
    this._bgStars = [];
    for (let i = 0; i < 36; i++) {
      this._bgStars.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 3.5,
        vx: (Math.random() - 0.5) * 0.0002,
        vy: (Math.random() - 0.5) * 0.0002,
        isBox: i % 4 === 0,
        a: 0.05 + Math.random() * 0.12,
        hue: i % 2 === 0 ? '168, 85, 247' : '192, 132, 252'
      });
    }

    // Nevoeiro azul denso e volumétrico em torno e abaixo do cérebro
    this._fogClouds = [];
    const fogHues = ['124, 58, 237', '109, 40, 217', '168, 85, 247'];
    for (let i = 0; i < 26; i++) {
      const underBrain = i < 12;
      const aroundBrain = i >= 12 && i < 20;
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      let hx, hy;
      if (underBrain) {
        hx = 0.28 + Math.random() * 0.44;
        hy = 0.56 + Math.random() * 0.22;
      } else if (aroundBrain) {
        const dist = 0.08 + Math.random() * 0.20;
        hx = 0.5 + Math.cos(ang) * dist;
        hy = 0.48 + Math.sin(ang) * dist;
      } else {
        hx = 0.08 + Math.random() * 0.84;
        hy = 0.14 + Math.random() * 0.72;
      }
      this._fogClouds.push({
        x: hx,
        y: hy,
        hx,
        hy,
        vx: 0,
        vy: 0,
        r: underBrain ? (0.24 + Math.random() * 0.14) : (0.28 + Math.random() * 0.16),
        alpha: underBrain ? (0.16 + Math.random() * 0.08) : (0.11 + Math.random() * 0.06),
        hue: fogHues[i % fogHues.length],
        tintHue: null,
        lightBoost: 0,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Sprites pré-renderizados de nevoeiro e luz (elimina createRadialGradient por frame = 60fps liso!)
    this._fogSprites = {};
    for (const h of ['124, 58, 237', '109, 40, 217', '168, 85, 247', '74, 222, 128']) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const gctx = c.getContext('2d');
      const gr = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, `rgba(${h}, 1)`);
      gr.addColorStop(0.5, `rgba(${h}, 0.42)`);
      gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
      gctx.fillStyle = gr;
      gctx.fillRect(0, 0, 128, 128);
      this._fogSprites[h] = c;
    }

    this._orbSprites = {};
    for (const h of ['168, 85, 247', '192, 132, 252', '216, 180, 254', '124, 58, 237']) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const gctx = c.getContext('2d');
      const gr = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      gr.addColorStop(0.28, `rgba(${h}, 0.65)`);
      gr.addColorStop(0.65, `rgba(${h}, 0.18)`);
      gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
      gctx.fillStyle = gr;
      gctx.fillRect(0, 0, 64, 64);
      this._orbSprites[h] = c;
    }

    // Pontos de luz aleatórios (informação captada pelo cérebro como buraco negro controlado)
    this._infoOrbs = [];
    const hues = ['168, 85, 247', '192, 132, 252', '216, 180, 254'];
    for (let i = 0; i < 32; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.22 + Math.random() * 0.26;
      const isDollar = this._level >= 4 && (i % 5 < 2);
      this._infoOrbs.push({
        x: 0.5 + Math.cos(ang) * dist,
        y: 0.48 + Math.sin(ang) * dist,
        vx: (Math.random() - 0.5) * 0.0006,
        vy: (Math.random() - 0.5) * 0.0006,
        r: isDollar ? (2.2 + Math.random() * 1.4) : (1.6 + Math.random() * 1.8),
        isDollar,
        hue: isDollar ? '216, 180, 254' : hues[i % hues.length],
        phase: Math.random() * Math.PI * 2
      });
    }
  },

  _buildSatellites() {
    this._satellites = this._regionCenters.map((reg, idx) => {
      // Encontrar o nó do córtex mais próximo dessa região
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < this._nodes.length; i++) {
        const n = this._nodes[i];
        const d = (n.x - reg.tx) ** 2 + (n.y - reg.ty) ** 2 + (n.z - reg.tz) ** 2;
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }

      const mat = this._regionMaturity[idx] || 0.08;
      const baseAngle = (idx / this._regionCenters.length) * Math.PI * 2 + 0.35;
      return {
        label: reg.label,
        maturity: mat,
        targetNode: bestIdx,
        angle: baseAngle,
        yOff: (idx % 2 === 0 ? -1 : 1) * (0.28 + (idx % 3) * 0.14),
        radius: 1.42 + (idx % 2) * 0.16,
        speed: 0.055 + (idx % 3) * 0.012,
        absorbPulse: 0,
        impactPulse: 0,
        packets: [
          { p: Math.random(), speed: 0.0045 + mat * 0.0045 + Math.random() * 0.002, hot: mat > 0.35 || idx % 2 === 0 },
          { p: Math.random(), speed: 0.0038 + mat * 0.004 + Math.random() * 0.002, hot: idx % 2 === 1 }
        ]
      };
    });
  },

  _nearestRegion(x, y, z) {
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < this._regionCenters.length; k++) {
      const c = this._regionCenters[k];
      const d = (x - c.tx) ** 2 + (y - c.ty) ** 2 + (z - c.tz) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  },

  _gyrusField(sx, sy, sz) {
    // Dobra cortical tubular bem definida com sulcos escuros e giros arredondados (fiel ao vídeo)
    const wx = sx + 0.24 * Math.sin(sy * 6.2 + sz * 5.6);
    const wy = sy + 0.24 * Math.cos(sz * 6.5 + sx * 5.3);
    const wz = sz + 0.24 * Math.sin(sx * 5.9 - sy * 6.1);
    const g1 = Math.sin(wx * 10.5 + wy * 8.2);
    const g2 = Math.cos(wy * 9.4 - wz * 10.8);
    const g3 = Math.sin(wz * 12.0 + wx * 9.0);
    const sulcus = Math.abs(g1 * 0.48 + g2 * 0.34 + g3 * 0.18);
    return Math.pow(1 - Math.pow(Math.max(0, 1 - sulcus), 2.1), 0.78);
  },

  _meshBrainPoint(hemi, sx, sy, sz, foldAmp, evo) {
    // Curvatura suave C² (sem degrau reto embaixo!) para silhueta anatômica humana perfeita
    const yAdj = sy > 0 ? Math.tanh(sy * 1.35) * 0.44 : sy * 0.60;
    const frontalTaper = sz > 0.15 ? 1 - Math.pow((sz - 0.15) / 0.85, 1.5) * 0.22 : 1;
    const frontalDrop = sz > 0.40 ? (sz - 0.40) * 0.14 : 0;
    const tempZone = Math.exp(-Math.pow((sz - 0.04) / 0.34, 2) - Math.pow((sy - 0.18) / 0.26, 2));
    const temporalBulge = 1 + 0.19 * tempZone;
    const temporalDrop = tempZone * 0.10;
    const sylvianGroove = Math.exp(-Math.pow((sz - 0.10) / 0.34, 2) - Math.pow((sy + 0.02) / 0.11, 2));
    const grooveDip = 1 - 0.09 * sylvianGroove;
    const occipitalTaper = sz < -0.35 ? 1 - Math.pow((-sz - 0.35) / 0.65, 1.5) * 0.15 : 1;

    // Deslocamento macro suave nos vértices (o detalhe fino das circunvoluções é feito por pixel no shader!)
    const foldVal = this._gyrusField(sx * hemi, sy, sz);
    const disp = 1 + (foldVal - 0.55) * Math.min(0.055, foldAmp * 0.38);
    const absX = Math.pow(Math.abs(sx), 0.84);
    const fissureGap = 0.008 + (1 - absX) * 0.012;
    const x = hemi * (fissureGap + absX * 0.56 * frontalTaper * occipitalTaper * temporalBulge * grooveDip) * disp;
    const y = (yAdj - 0.08 + frontalDrop + temporalDrop) * disp;
    const z = (sz * 0.92) * disp;
    return { x, y, z, fold: foldVal, isCere: 0.0 };
  },

  _build3DMesh(evo, foldAmp) {
    this._meshVerts = [];
    this._meshTris = [];

    const addGrid = (latSteps, lonSteps, flipWinding, lobeCx, lobeCy, lobeCz, pointFn) => {
      const baseIdx = this._meshVerts.length;
      const cols = lonSteps + 1;
      for (let i = 0; i <= latSteps; i++) {
        const v = (i / latSteps) * Math.PI;
        for (let j = 0; j <= lonSteps; j++) {
          const u = (j / lonSteps);
          const p = pointFn(v, u);
          this._meshVerts.push({
            x: p.x, y: p.y, z: p.z,
            nx: 0, ny: 0, nz: 0,
            fold: p.fold,
            isCere: p.isCere || 0.0,
            cx: lobeCx, cy: lobeCy, cz: lobeCz
          });
        }
      }
      for (let i = 0; i < latSteps; i++) {
        for (let j = 0; j < lonSteps; j++) {
          const a = baseIdx + i * cols + j;
          const b = a + 1;
          const c = a + cols;
          const d = c + 1;
          if (flipWinding) {
            this._meshTris.push([a, b, c]);
            this._meshTris.push([b, d, c]);
          } else {
            this._meshTris.push([a, c, b]);
            this._meshTris.push([b, c, d]);
          }
        }
      }
    };

    // Hemisfério Direito e Esquerdo em malha ultra-suave (84 x 88 cada = ~15k vértices)
    for (const hemi of [1, -1]) {
      addGrid(84, 88, hemi < 0, hemi * 0.25, -0.05, 0, (v, uFrac) => {
        const phi = -Math.PI * 0.5 + uFrac * Math.PI;
        const sx = Math.sin(v) * Math.cos(phi);
        const sy = Math.cos(v);
        const sz = Math.sin(v) * Math.sin(phi);
        return this._meshBrainPoint(hemi, sx, sy, sz, foldAmp, evo);
      });
    }

    // Cerebelo encaixado sob o lobo occipital
    for (const hemi of [1, -1]) {
      addGrid(28, 32, hemi < 0, hemi * 0.14, 0.20, -0.44, (v, uFrac) => {
        const phi = -Math.PI * 0.5 + uFrac * Math.PI;
        const sx = Math.sin(v) * Math.cos(phi);
        const sy = Math.cos(v);
        const sz = Math.sin(v) * Math.sin(phi);
        return {
          x: hemi * (0.010 + Math.pow(Math.abs(sx), 0.84) * 0.30),
          y: 0.20 + (sy < 0 ? sy * 0.12 : sy * 0.16),
          z: -0.44 + sz * 0.26,
          fold: 0.5,
          isCere: 1.0
        };
      });
    }

    // Calcular normais 3D suaves por vértice e garantir orientação para fora
    for (const tri of this._meshTris) {
      const v0 = this._meshVerts[tri[0]];
      const v1 = this._meshVerts[tri[1]];
      const v2 = this._meshVerts[tri[2]];
      const ax = v1.x - v0.x, ay = v1.y - v0.y, az = v1.z - v0.z;
      const bx = v2.x - v0.x, by = v2.y - v0.y, bz = v2.z - v0.z;
      const cx = ay * bz - az * by;
      const cy = az * bx - ax * bz;
      const cz = ax * by - ay * bx;
      v0.nx += cx; v0.ny += cy; v0.nz += cz;
      v1.nx += cx; v1.ny += cy; v1.nz += cz;
      v2.nx += cx; v2.ny += cy; v2.nz += cz;
    }
    for (const v of this._meshVerts) {
      const len = Math.hypot(v.nx, v.ny, v.nz) || 1;
      v.nx /= len; v.ny /= len; v.nz /= len;
      // Garantir que a normal aponta para fora do lobo
      const dot = v.nx * (v.x - v.cx) + v.ny * (v.y - v.cy) + v.nz * (v.z - v.cz);
      if (dot < 0) { v.nx = -v.nx; v.ny = -v.ny; v.nz = -v.nz; }
    }

    this._uploadWebGLMesh();
  },

  _uploadWebGLMesh() {
    try {
      if (!this._glCanvas) {
        this._glCanvas = document.createElement('canvas');
        const gl = this._glCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
        if (!gl) { this._gl = null; return; }
        this._gl = gl;

        const vsSrc = `
          attribute vec3 aPos;
          attribute vec3 aNorm;
          attribute float aFold;
          uniform float uCosY, uSinY, uCosX, uSinX;
          varying vec3 vObjPos;
          varying vec3 vObjNorm;
          varying vec3 vViewPos;
          varying float vIsCere;
          void main() {
            float x1 = aPos.x * uCosY - aPos.z * uSinY;
            float z1 = aPos.x * uSinY + aPos.z * uCosY;
            float y2 = aPos.y * uCosX - z1 * uSinX;
            float z2 = aPos.y * uSinX + z1 * uCosX;

            vObjPos = aPos;
            vObjNorm = aNorm;
            vViewPos = vec3(x1, y2, z2);
            vIsCere = aFold;

            float persp = 3.1 / (3.1 - z2);
            gl_Position = vec4(x1 * persp * 0.72, -y2 * persp * 0.72, -z2 * 0.25, 1.0);
          }
        `;
        const fsSrc = `
          precision highp float;
          varying vec3 vObjPos;
          varying vec3 vObjNorm;
          varying vec3 vViewPos;
          varying float vIsCere;
          uniform float uCosY, uSinY, uCosX, uSinX;
          uniform float uPulse;
          uniform vec2 uHit;
          uniform float uHitLife;

          // Campo 3D contínuo de circunvoluções tubulares por pixel (sem serrilhado!)
          float gyrusHeight(vec3 p) {
            vec3 sp = vec3(abs(p.x) * 1.15, p.y * 1.35, p.z * 0.95);
            vec3 w = sp + 0.16 * vec3(
              sin(sp.y * 7.2 + sp.z * 6.4),
              cos(sp.z * 7.5 + sp.x * 6.8),
              sin(sp.x * 6.9 - sp.y * 7.1)
            );
            float g1 = sin(w.x * 13.5 + w.y * 10.5);
            float g2 = cos(w.y * 11.8 - w.z * 13.2);
            float g3 = sin(w.z * 15.0 + w.x * 11.2);
            float sulc = abs(g1 * 0.48 + g2 * 0.34 + g3 * 0.18);
            return pow(1.0 - pow(clamp(1.0 - sulc, 0.0, 1.0), 2.3), 0.75);
          }

          float cereFolia(vec3 p) {
            return pow(abs(sin(p.y * 46.0 + p.z * 8.0)), 0.7);
          }

          void main() {
            vec3 baseN = normalize(vObjNorm);
            vec3 bumpN = baseN;
            float hVal = 0.5;

            if (vIsCere > 0.5) {
              float eps = 0.004;
              hVal = cereFolia(vObjPos);
              float hx = cereFolia(vObjPos + vec3(eps, 0.0, 0.0)) - hVal;
              float hy = cereFolia(vObjPos + vec3(0.0, eps, 0.0)) - hVal;
              float hz = cereFolia(vObjPos + vec3(0.0, 0.0, eps)) - hVal;
              bumpN = normalize(baseN - vec3(hx, hy, hz) * (0.28 / eps * 0.004));
            } else {
              float eps = 0.006;
              hVal = gyrusHeight(vObjPos);
              float hx = gyrusHeight(vObjPos + vec3(eps, 0.0, 0.0)) - hVal;
              float hy = gyrusHeight(vObjPos + vec3(0.0, eps, 0.0)) - hVal;
              float hz = gyrusHeight(vObjPos + vec3(0.0, 0.0, eps)) - hVal;
              vec3 grad = vec3(hx, hy, hz) / eps;
              // Projetar o gradiente no plano tangente para relevo realista
              grad -= baseN * dot(grad, baseN);
              bumpN = normalize(baseN - grad * 0.052);
            }

            // Rotacionar a normal detalhada para o espaço de câmera
            float nx1 = bumpN.x * uCosY - bumpN.z * uSinY;
            float nz1 = bumpN.x * uSinY + bumpN.z * uCosY;
            float ny2 = bumpN.y * uCosX - nz1 * uSinX;
            float nz2 = bumpN.y * uSinX + nz1 * uCosX;
            vec3 N = normalize(vec3(nx1, ny2, nz2));

            vec3 V = vec3(0.0, 0.0, 1.0);
            float ndv = abs(dot(N, V));
            float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.15);

            // Sulcos profundos escuros + paredes dos giros com brilho Fresnel azul elétrico (estilo vídeo!)
            float ao = smoothstep(0.04, 0.58, hVal);
            float crest = smoothstep(0.35, 0.96, hVal);

            // Iluminação sutil superior-frontal para volume tridimensional real
            vec3 L = normalize(vec3(-0.35, -0.55, 0.75));
            float diff = max(0.0, dot(N, L));
            vec3 H = normalize(L + V);
            float spec = pow(max(0.0, dot(N, H)), 24.0) * 0.28 * ao;

            vec3 deepSulcus = vec3(0.006, 0.016, 0.055);
            vec3 midHolo = vec3(0.08, 0.34, 0.72);
            vec3 rimCyan = vec3(0.45, 0.80, 1.0);

            vec3 col = mix(deepSulcus, midHolo, ao * (0.28 + diff * 0.45 + crest * 0.25 + uPulse * 0.22));
            col += rimCyan * (fresnel * (0.55 + 0.55 * ao) + spec);
            col += vec3(0.20, 0.55, 0.95) * pow(fresnel, 3.0) * 0.45;

            if (uHitLife > 0.01) {
              float d = distance(vViewPos.xy, uHit);
              float boost = max(0.0, 1.0 - d / 0.50) * uHitLife;
              col += vec3(0.40, 0.78, 1.0) * boost * 0.80;
            }

            float alpha = clamp(0.88 + fresnel * 0.12, 0.0, 0.99);
            gl_FragColor = vec4(col, alpha);
          }
        `;

        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          return sh;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(prog);
        gl.useProgram(prog);
        this._glProg = prog;
        this._glVbo = gl.createBuffer();
        this._glIbo = gl.createBuffer();
      }

      const gl = this._gl;
      if (!gl || !this._glProg) return;

      const vData = new Float32Array(this._meshVerts.length * 7);
      for (let i = 0; i < this._meshVerts.length; i++) {
        const v = this._meshVerts[i];
        const o = i * 7;
        vData[o] = v.x; vData[o + 1] = v.y; vData[o + 2] = v.z;
        vData[o + 3] = v.nx; vData[o + 4] = v.ny; vData[o + 5] = v.nz;
        vData[o + 6] = v.isCere || 0.0;
      }
      const iData = new Uint16Array(this._meshTris.length * 3);
      for (let i = 0; i < this._meshTris.length; i++) {
        const t = this._meshTris[i];
        iData[i * 3] = t[0]; iData[i * 3 + 1] = t[1]; iData[i * 3 + 2] = t[2];
      }

      gl.bindBuffer(gl.ARRAY_BUFFER, this._glVbo);
      gl.bufferData(gl.ARRAY_BUFFER, vData, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._glIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, iData, gl.STATIC_DRAW);
      this._glIndexCount = iData.length;
    } catch (_) {
      this._gl = null;
    }
  },

  _renderWebGL(drawSize, cosY, sinY, cosX, sinX, hitX, hitY, hitLife) {
    const gl = this._gl;
    const prog = this._glProg;
    if (!gl || !prog || !this._glIndexCount) return false;

    const pxSize = Math.min(720, Math.max(256, Math.round(drawSize)));
    if (this._glCanvas.width !== pxSize || this._glCanvas.height !== pxSize) {
      this._glCanvas.width = pxSize;
      this._glCanvas.height = pxSize;
    }

    gl.viewport(0, 0, pxSize, pxSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._glVbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._glIbo);

    const stride = 7 * 4;
    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aNorm = gl.getAttribLocation(prog, 'aNorm');
    const aFold = gl.getAttribLocation(prog, 'aFold');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(aNorm);
    gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(aFold);
    gl.vertexAttribPointer(aFold, 1, gl.FLOAT, false, stride, 24);

    gl.uniform1f(gl.getUniformLocation(prog, 'uCosY'), cosY);
    gl.uniform1f(gl.getUniformLocation(prog, 'uSinY'), sinY);
    gl.uniform1f(gl.getUniformLocation(prog, 'uCosX'), cosX);
    gl.uniform1f(gl.getUniformLocation(prog, 'uSinX'), sinX);
    gl.uniform1f(gl.getUniformLocation(prog, 'uPulse'), this._brainPulse);
    gl.uniform2f(gl.getUniformLocation(prog, 'uHit'), hitX, hitY);
    gl.uniform1f(gl.getUniformLocation(prog, 'uHitLife'), hitLife);

    gl.drawElements(gl.TRIANGLES, this._glIndexCount, gl.UNSIGNED_SHORT, 0);
    return true;
  },

  _brainSurfacePoint(hemi, sx, sy, sz, foldAmp, evo) {
    // Base inferior mais achatada com curva suave para o lobo temporal e occipital
    let yAdj = sy;
    if (yAdj > 0.32) yAdj = 0.32 + (yAdj - 0.32) * 0.24;

    // Curvas anatômicas humanas:
    // - Lobo frontal (sz > 0.25) afina suavemente e inclina para baixo na testa
    const frontalTaper = sz > 0.15 ? 1 - Math.pow((sz - 0.15) / 0.85, 1.4) * 0.26 : 1;
    const frontalDrop = sz > 0.45 ? (sz - 0.45) * 0.16 : 0;

    // - Lobo temporal: saliência lateral curva na parte média-inferior (-0.25 < sz < 0.35, sy > -0.05)
    const tempZone = Math.exp(-Math.pow((sz - 0.05) / 0.36, 2) - Math.pow((sy - 0.16) / 0.26, 2));
    const temporalBulge = 1 + 0.18 * tempZone;

    // - Sulco de Sylvius (fenda lateral acima do lobo temporal)
    const sylvianGroove = Math.exp(-Math.pow((sz - 0.10) / 0.34, 2) - Math.pow((sy + 0.04) / 0.12, 2));
    const grooveDip = 1 - 0.08 * sylvianGroove;

    // - Lobo parietal / cúpula superior arredondada e polo occipital atrás
    const occipitalTaper = sz < -0.35 ? 1 - Math.pow((-sz - 0.35) / 0.65, 1.5) * 0.20 : 1;

    // - Dobras corticais sinuosas (circunvoluções multi-frequência) na superfície
    const wave1 = Math.sin(sx * 15 + sz * 12 + Math.cos(sy * 9)) * Math.cos(sy * 13 - sz * 8);
    const wave2 = Math.sin(sz * 23 - sy * 19 + sx * 7) * Math.cos(sx * 18 + sy * 14);
    const fold = 1 + foldAmp * (wave1 * 0.72 + wave2 * 0.48);

    const fissureGap = 0.065 + 0.035 * evo;
    const x = hemi * (fissureGap + Math.abs(sx) * 0.54 * frontalTaper * occipitalTaper * temporalBulge * grooveDip) * fold;
    const y = (yAdj * 0.60 - 0.08 + frontalDrop) * fold;
    const z = (sz * 0.92) * fold;
    return { x, y, z };
  },

  _buildBrainGeometry() {
    this._nodes = [];
    this._edges = [];
    this._gyriTrails = [];
    this._pulses = [];

    const evo = Math.min(1, 0.15 + this._overallRatio * 0.85);
    // Geometria leve (apenas âncoras para pulsos internos; o modelo 3D principal é assets/haven-brain.mp4)
    const hemiNodes = 26;
    const foldAmp = 0.065 + 0.095 * evo;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let hIdx = 0; hIdx < 2; hIdx++) {
      const hemi = hIdx === 0 ? 1 : -1;
      for (let i = 0; i < hemiNodes; i++) {
        const t = (i + 0.5) / hemiNodes;
        const sy = 1 - 2 * t;
        const rad = Math.sqrt(Math.max(0, 1 - sy * sy));
        const theta = goldenAngle * i + hIdx * 1.1;
        // Manter no hemisfério externo (cos >= 0) com leve variação orgânica
        const u = (theta % Math.PI + Math.PI) % Math.PI - Math.PI * 0.5;
        const sx = rad * Math.cos(u);
        const sz = rad * Math.sin(u);

        const pt = this._brainSurfacePoint(hemi, sx, sy, sz, foldAmp, evo);
        const region = this._nearestRegion(pt.x, pt.y, pt.z);
        const regMat = this._regionMaturity[region] || 0.08;

        this._nodes.push({
          x: pt.x, y: pt.y, z: pt.z,
          hemi,
          region,
          maturity: regMat,
          r: (0.82 + Math.random() * 1.05) * (0.85 + regMat * 0.35),
          hot: Math.random() < Math.min(0.70, 0.16 + regMat * 0.48),
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    // Cerebelo arredondado na base posterior (2 lobos com curvas horizontais)
    const cereCount = Math.round(28 + 20 * evo);
    for (let i = 0; i < cereCount; i++) {
      const hemi = i % 2 === 0 ? 1 : -1;
      const t = (i + 0.5) / cereCount;
      const sy = 1 - 2 * t;
      const rad = Math.sqrt(Math.max(0, 1 - sy * sy));
      const ang = goldenAngle * i;
      const cFold = 1 + 0.07 * Math.sin(sy * 24);
      const x = hemi * (0.05 + Math.abs(rad * Math.cos(ang)) * 0.31) * cFold;
      const y = 0.28 + sy * 0.16;
      const z = -0.46 + rad * Math.sin(ang) * 0.25;
      const region = this._nearestRegion(x, y, z);
      const regMat = this._regionMaturity[region] || 0.08;
      this._nodes.push({
        x, y, z, hemi, region, maturity: regMat,
        r: 0.78 + Math.random() * 0.75,
        hot: Math.random() < 0.25,
        phase: Math.random() * Math.PI * 2
      });
    }

    // Circunvoluções corticais densas e bem definidas envolvendo os dois hemisférios
    const gyriCount = Math.round(36 + 28 * evo);
    for (let g = 0; g < gyriCount; g++) {
      const hemi = g % 2 === 0 ? 1 : -1;
      const basePhi = ((g * 0.6180339) % 1) * Math.PI * 0.92 - Math.PI * 0.46;
      const baseTheta = 0.22 + ((g / gyriCount) * 0.78) * (Math.PI * 0.76);
      const pts = [];
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const u = (s / steps) - 0.5;
        const th = Math.max(0.14, Math.min(Math.PI - 0.22, baseTheta + Math.sin(u * 10.5 + g * 1.7) * 0.24));
        const ph = Math.max(-Math.PI * 0.46, Math.min(Math.PI * 0.46, basePhi + u * 0.92 + Math.cos(u * 8.5 + g * 1.1) * 0.14));
        const sx = Math.sin(th) * Math.cos(ph);
        const sy = Math.cos(th);
        const sz = Math.sin(th) * Math.sin(ph);
        pts.push(this._brainSurfacePoint(hemi, sx, sy, sz, foldAmp * 1.15, evo));
      }
      const mid = pts[Math.floor(steps / 2)];
      const reg = this._nearestRegion(mid.x, mid.y, mid.z);
      this._gyriTrails.push({ pts, region: reg, maturity: Math.max(0.32, this._regionMaturity[reg] || 0.32) });
    }

    // Conexões sinápticas aos vizinhos mais próximos (malha contínua e bem definida)
    const edgeSet = new Set();
    for (let i = 0; i < this._nodes.length; i++) {
      const ni = this._nodes[i];
      const maxLinks = ni.maturity > 0.55 ? 4 : 3;
      const candidates = [];
      for (let j = 0; j < this._nodes.length; j++) {
        if (i === j) continue;
        const nj = this._nodes[j];
        if (ni.hemi !== nj.hemi && Math.abs(ni.x) > 0.16) continue;
        const dx = ni.x - nj.x;
        const dy = ni.y - nj.y;
        const dz = ni.z - nj.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.095) candidates.push({ j, d2 });
      }
      candidates.sort((a, b) => a.d2 - b.d2);
      for (let k = 0; k < Math.min(maxLinks, candidates.length); k++) {
        const j = candidates[k].j;
        const a = Math.min(i, j), b = Math.max(i, j);
        const key = a * 1000 + b;
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          this._edges.push([a, b, (ni.maturity + this._nodes[j].maturity) * 0.5]);
        }
      }
    }

    const pulseCount = Math.min(52, Math.round(14 + 34 * evo + this._memCount * 1.5));
    for (let i = 0; i < pulseCount && this._edges.length > 0; i++) {
      this._pulses.push({
        edge: this._edges[Math.floor(Math.random() * this._edges.length)],
        p: Math.random(),
        speed: 0.008 + Math.random() * 0.011,
        hot: Math.random() < 0.6
      });
    }
  },

  _startLoop() {
    this.stop();
    let lastDraw = 0;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const minInterval = isMobile ? 42 : 16;
    const loop = (ts) => {
      const canvas = this._canvasId ? document.getElementById(this._canvasId) : null;
      if (!canvas) { this._raf = null; return; }
      if (!document.hidden && (!lastDraw || ts - lastDraw >= minInterval)) {
        lastDraw = ts;
        this._draw(canvas);
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  },

  _draw(canvas) {
    const isMobileDpr = typeof window !== 'undefined' && window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileDpr ? 1.25 : 2);
    const w = canvas.clientWidth || window.innerWidth || 390;
    const h = canvas.clientHeight || window.innerHeight || 700;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this._t += 0.012;
    this._secTick++;
    if (this._secTick >= 300) {
      this._secTick = 0;
      if (typeof Haven !== 'undefined' && Haven._addInteractionSec) {
        Haven._addInteractionSec(5);
        const st = Haven._getIntelligenceStats();
        if (st.level !== this._level) {
          this._level = st.level;
          const badge = document.querySelector('.haven-brain-badge');
          if (badge) badge.textContent = `👑 Nível ${st.level} · ${st.title}`;
          if (this._level >= 4 && this._infoOrbs) {
            for (let i = 0; i < this._infoOrbs.length; i++) {
              if (i % 5 < 2) {
                this._infoOrbs[i].isDollar = true;
                this._infoOrbs[i].hue = '216, 180, 254';
              }
            }
          }
        }
      }
    }
    if (this._burst > 0) this._burst = Math.max(0, this._burst - 0.010);
    if (this._brainPulse > 0) this._brainPulse = Math.max(0, this._brainPulse - 0.012);

    const cx = w / 2;
    const cy = h * 0.48;
    const baseScale = Math.min(w, h) * 0.25;
    const scale = baseScale * (1 + Math.sin(this._brainPulse * Math.PI * 0.5) * 0.032);

    // 0) Limpa o canvas mantendo transparência sobre o vídeo nativo de fundo
    ctx.clearRect(0, 0, w, h);
    if (!this._auraCache || this._auraW !== w || this._auraH !== h) {
      this._auraW = w;
      this._auraH = h;
      const aura = ctx.createRadialGradient(cx, cy, scale * 0.2, cx, cy, scale * 1.9);
      aura.addColorStop(0, 'rgba(124, 58, 237, 0.16)');
      aura.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      this._auraCache = aura;
    }
    ctx.fillStyle = this._auraCache;
    ctx.fillRect(0, 0, w, h);

    // Partículas/cubos de fundo com profundidade
    for (const s of this._bgStars) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.x < 0) s.x = 1; else if (s.x > 1) s.x = 0;
      if (s.y < 0) s.y = 1; else if (s.y > 1) s.y = 0;
      const sx = s.x * w;
      const sy = s.y * h;
      if (s.isBox) {
        ctx.strokeStyle = `rgba(${s.hue}, ${s.a})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx - s.r, sy - s.r, s.r * 2, s.r * 2);
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, s.r * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.hue}, ${s.a})`;
        ctx.fill();
      }
    }

    if (this._pointer && this._pointer.life > 0) {
      this._pointer.life = Math.max(0, this._pointer.life - 0.03);
    }

    if (!this._isDragging) {
      if (Math.abs(this._spinVel) > 0.01) {
        this._frameCursor = ((this._frameCursor + this._spinVel) % 60 + 60) % 60;
        this._rotYOffset += this._spinVel * 0.08;
        this._spinVel *= 0.94;
      } else {
        this._spinVel = 0;
        this._frameCursor = (this._frameCursor + 0.16) % 60;
      }
      this._rotXOffset *= 0.96;
    }

    const rotY = this._t * 0.16 + (this._rotYOffset || 0);
    const rotX = 0.18 + Math.sin(this._t * 0.2) * 0.05 + (this._rotXOffset || 0);
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

    const powerMix = Math.min(1, 0.25 + this._level * 0.14 + this._burst * 0.45);

    const project = (pt) => {
      const x1 = pt.x * cosY - pt.z * sinY;
      const z1 = pt.x * sinY + pt.z * cosY;
      const y2 = pt.y * cosX - z1 * sinX;
      const z2 = pt.y * sinX + z1 * cosX;
      const persp = 3.1 / (3.1 - z2);
      return {
        sx: cx + x1 * scale * persp,
        sy: cy + y2 * scale * persp,
        z: z2,
        persp
      };
    };

    const proj = this._nodes.map(project);

    // 0.8) Modelo 3D volumétrico holográfico com sombreamento Fresnel por pixel (WebGL + fallback 2D)
    const glDrawSize = (scale * 2) / 0.72;
    let hitX = 0, hitY = 0, hitLife = 0;
    if (this._absorptions && this._absorptions.length > 0) {
      const latest = this._absorptions[this._absorptions.length - 1];
      hitX = (latest.x - cx) / (scale || 1);
      hitY = (latest.y - cy) / (scale || 1);
      hitLife = latest.life;
    }

    if (this._brainVideo && this._brainVideo.readyState >= 2 && this._brainVideo.videoWidth > 0) {
      const vid = this._brainVideo;
      if (vid.paused && !this._isDragging) {
        vid.play().catch(() => { });
      }
      const vw = vid.videoWidth;
      const vh = vid.videoHeight;
      const drawH = baseScale * 2.55;
      const drawW = drawH * (vw / vh);
      const tiltY = (this._rotXOffset || 0) * scale * 0.24;
      const pulseScale = (1 + Math.sin(this._brainPulse * Math.PI * 0.5) * 0.032).toFixed(4);
      if (this._lastVidW !== drawW || this._lastVidH !== drawH) {
        this._lastVidW = drawW;
        this._lastVidH = drawH;
        vid.style.width = `${Math.round(drawW)}px`;
        vid.style.height = `${Math.round(drawH)}px`;
      }
      vid.style.transform = `translate3d(-50%, calc(-50% + ${tiltY.toFixed(1)}px), 0) scale(${pulseScale})`;
    } else if (this._renderWebGL(glDrawSize * dpr, cosY, sinY, cosX, sinX, hitX, hitY, hitLife)) {
      ctx.drawImage(this._glCanvas, cx - glDrawSize * 0.5, cy - glDrawSize * 0.5, glDrawSize, glDrawSize);
    } else if (this._meshVerts && this._meshVerts.length > 0 && this._meshTris && this._meshTris.length > 0) {
      const mProj = new Array(this._meshVerts.length);
      for (let i = 0; i < this._meshVerts.length; i++) {
        const v = this._meshVerts[i];
        const x1 = v.x * cosY - v.z * sinY;
        const z1 = v.x * sinY + v.z * cosY;
        const y2 = v.y * cosX - z1 * sinX;
        const z2 = v.y * sinX + z1 * cosX;
        const persp = 3.1 / (3.1 - z2);
        const nx1 = v.nx * cosY - v.nz * sinY;
        const nz1 = v.nx * sinY + v.nz * cosY;
        const nz2 = v.ny * sinX + nz1 * cosX;
        mProj[i] = {
          sx: cx + x1 * scale * persp,
          sy: cy + y2 * scale * persp,
          z: z2,
          nx: nx1,
          nz: nz2,
          fold: v.fold
        };
      }

      const visTris = [];
      for (let i = 0; i < this._meshTris.length; i++) {
        const t = this._meshTris[i];
        const p0 = mProj[t[0]], p1 = mProj[t[1]], p2 = mProj[t[2]];
        const fnz = (p0.nz + p1.nz + p2.nz) * 0.3333;
        if (fnz <= 0) continue;
        visTris.push({
          p0, p1, p2,
          cz: (p0.z + p1.z + p2.z) * 0.3333,
          fnz,
          fold: (p0.fold + p1.fold + p2.fold) * 0.3333
        });
      }
      visTris.sort((a, b) => a.cz - b.cz);

      const hasAbs = this._absorptions && this._absorptions.length > 0;
      const reactR2 = (scale * 0.42) ** 2;
      const pulseLift = this._brainPulse * 0.28;

      for (let i = 0; i < visTris.length; i++) {
        const tri = visTris[i];
        const { p0, p1, p2, fnz, fold } = tri;
        const fresnel = Math.pow(1 - fnz, 2.1);
        const rim = Math.min(1, fresnel * 0.90 + Math.pow(fold, 1.4) * 0.38 + pulseLift);

        let hitBoost = 0;
        if (hasAbs) {
          const mx = (p0.sx + p1.sx + p2.sx) * 0.3333;
          const my = (p0.sy + p1.sy + p2.sy) * 0.3333;
          for (let a = 0; a < this._absorptions.length; a++) {
            const ab = this._absorptions[a];
            const d2 = (mx - ab.x) ** 2 + (my - ab.y) ** 2;
            if (d2 < reactR2) {
              const b = (1 - d2 / reactR2) * ab.life;
              if (b > hitBoost) hitBoost = b;
            }
          }
        }

        const r = Math.min(255, Math.round(4 + rim * 74 + hitBoost * 150));
        const g = Math.min(255, Math.round(12 + rim * 152 + hitBoost * 140));
        const b = Math.min(255, Math.round(36 + rim * 214 + hitBoost * 85));
        const alpha = (0.86 + fresnel * 0.14).toFixed(2);
        const col = `rgba(${r}, ${g}, ${b}, ${alpha})`;

        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.65;
        ctx.stroke();
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1) Física de colisão apenas na superfície externa do cérebro (nunca atravessa o interior)
    const tiltY = (this._rotXOffset || 0) * scale * 0.24;
    const brainRx = scale * 1.10;
    const brainRy = scale * 0.72;
    const brainCy = cy - scale * 0.04 + tiltY;

    if (this._infoOrbs && this._infoOrbs.length > 0) {
      const pullR = Math.max(w, h) * 0.55;
      for (const orb of this._infoOrbs) {
        let ox = orb.x * w;
        let oy = orb.y * h;
        const dx = cx - ox;
        const dy = brainCy - oy;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;

        const ex = (ox - cx) / brainRx;
        const ey = (oy - brainCy) / brainRy;
        const ellipDist = Math.hypot(ex, ey);
        const surfAng = Math.atan2(ey, ex);
        const surfaceEdge = 0.96 + Math.sin(surfAng * 7 + this._t * 0.4) * 0.04;

        if (ellipDist <= surfaceEdge) {
          // Garante que o impacto e a explosão aconteçam exatamente na borda externa das circunvoluções
          const hitX = cx + Math.cos(surfAng) * brainRx * surfaceEdge;
          const hitY = brainCy + Math.sin(surfAng) * brainRy * surfaceEdge;
          this._brainPulse = Math.min(1, this._brainPulse + 0.30);

          if (this._absorptions.length < 8) {
            const sparks = [];
            for (let sp = 0; sp < 8; sp++) {
              // Faíscas se espalham para fora e ao longo da superfície externa
              const sAng = surfAng + (Math.random() - 0.5) * 1.8;
              const sSpd = 0.9 + Math.random() * 1.7;
              sparks.push({ x: hitX, y: hitY, vx: Math.cos(sAng) * sSpd, vy: Math.sin(sAng) * sSpd, r: 0.9 + Math.random() * 1.2 });
            }
            this._absorptions.push({ x: hitX, y: hitY, life: 1.0, hue: orb.hue, sparks });
          }
          // Reação luminosa colorida nas circunvoluções onde a bolinha tocou
          if (!this._gyriGlows) this._gyriGlows = [];
          if (this._gyriGlows.length < 10) {
            this._gyriGlows.push({ x: hitX, y: hitY, r: scale * 0.44, life: 1.0, hue: orb.hue });
          }
          // Reação imediata: dispara um raio externo nas circunvoluções perto do impacto
          if (this._arcs.length < 9) {
            this._spawnStormBolt(orb.hue !== '168, 85, 247', surfAng);
          }
          // Respawna a partícula longe da casca externa para manter o fluxo contínuo
          const ang = Math.random() * Math.PI * 2;
          const spawnDist = 0.42 + Math.random() * 0.14;
          orb.x = Math.max(0.03, Math.min(0.97, 0.5 + Math.cos(ang) * spawnDist));
          orb.y = Math.max(0.08, Math.min(0.88, 0.48 + Math.sin(ang) * spawnDist));
          orb.vx = (Math.random() - 0.5) * 0.0005;
          orb.vy = (Math.random() - 0.5) * 0.0005;
          orb.trail = [];
          continue;
        }

        // Gravidade controlada: atração suave + leve movimento orbital em espiral para dentro
        const nx = dx / dist;
        const ny = dy / dist;
        const tx = -ny;
        const ty = nx;
        const grav = Math.max(0.18, Math.min(1.8, (1 - Math.min(dist, pullR) / pullR) * 1.65 + 0.22));
        const swirl = grav * 0.55;

        orb.x += (orb.vx + (nx * grav * 0.75 + tx * swirl * 0.45) / w);
        orb.y += (orb.vy + (ny * grav * 0.75 + ty * swirl * 0.45) / h);
        ox = orb.x * w;
        oy = orb.y * h;

        if (!orb.trail) orb.trail = [];
        orb.trail.push({ x: ox, y: oy });
        if (orb.trail.length > 12) orb.trail.shift();

        // Cauda luminosa intensa de cometa
        if (orb.trail.length > 1) {
          for (let tIdx = 1; tIdx < orb.trail.length; tIdx++) {
            const p0 = orb.trail[tIdx - 1];
            const p1 = orb.trail[tIdx];
            if ((p1.x - p0.x) ** 2 + (p1.y - p0.y) ** 2 > 1600) continue;
            const frac = tIdx / orb.trail.length;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = `rgba(${orb.hue}, ${(frac * frac * 0.68).toFixed(2)})`;
            ctx.lineWidth = (orb.r * 1.85) * frac;
            ctx.stroke();
          }
        }

        const pulse = 0.78 + 0.22 * Math.sin(this._t * 2.2 + orb.phase);
        const haloR = orb.r * (orb.isDollar ? 5.8 : 4.8) * pulse;
        const orbSprite = this._orbSprites && this._orbSprites[orb.hue];
        if (orbSprite) {
          ctx.globalAlpha = 0.88 * pulse;
          ctx.drawImage(orbSprite, ox - haloR, oy - haloR, haloR * 2, haloR * 2);
          ctx.globalAlpha = 1;
        }

        if (orb.isDollar) {
          ctx.font = `800 ${Math.round(12 + orb.r * 1.6)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = `rgba(233, 213, 255, ${(0.90 + 0.10 * pulse).toFixed(2)})`;
          ctx.fillText('$', ox, oy);
        } else {
          ctx.beginPath();
          ctx.arc(ox, oy, orb.r * 1.05 * pulse, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }
      }
    }

    // Fim de vida da partícula ao colidir: clarão cósmico intenso + poeira estelar
    for (let i = this._absorptions.length - 1; i >= 0; i--) {
      const ab = this._absorptions[i];
      ab.life -= 0.019;
      if (ab.life <= 0) { this._absorptions.splice(i, 1); continue; }
      const ease = Math.sin(ab.life * Math.PI * 0.5);
      const flareR = 22 + (1 - ab.life) * 40;
      const orbSpr = this._orbSprites && (this._orbSprites[ab.hue] || this._orbSprites['168, 85, 247']);
      if (orbSpr) {
        ctx.globalAlpha = ease * 0.92;
        ctx.drawImage(orbSpr, ab.x - flareR, ab.y - flareR, flareR * 2, flareR * 2);
        ctx.globalAlpha = 1;
      }

      // Poeira estelar se dissipando suavemente do impacto
      if (ab.sparks) {
        for (let s = 0; s < ab.sparks.length; s++) {
          const sp = ab.sparks[s];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vx *= 0.94;
          sp.vy *= 0.94;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r * (0.45 + ease * 0.65), 0, Math.PI * 2);
          ctx.fillStyle = s % 2 === 0
            ? `rgba(255, 255, 255, ${(ease * 0.90).toFixed(2)})`
            : `rgba(${ab.hue}, ${(ease * 0.85).toFixed(2)})`;
          ctx.fill();
        }
      }
    }

    // Reação luminosa azul nas circunvoluções onde as bolinhas colidiram (usando sprite pré-renderizado = 60fps!)
    if (this._gyriGlows && this._gyriGlows.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, brainCy, brainRx * 1.01, brainRy * 1.01, 0, 0, Math.PI * 2);
      ctx.clip();
      for (let i = this._gyriGlows.length - 1; i >= 0; i--) {
        const gl = this._gyriGlows[i];
        gl.life -= 0.018;
        if (gl.life <= 0) { this._gyriGlows.splice(i, 1); continue; }
        const ease = Math.sin(gl.life * Math.PI * 0.5);
        const gr = gl.r * (0.75 + (1 - gl.life) * 0.50);
        const spr = this._orbSprites && (this._orbSprites[gl.hue] || this._orbSprites['168, 85, 247']);
        if (spr) {
          ctx.globalAlpha = ease * 0.72;
          ctx.drawImage(spr, gl.x - gr, gl.y - gr, gr * 2, gr * 2);
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // 2) Tempestade realista pelo lado EXTERNO das circunvoluções (fractal orgânico, clipado na silhueta do cérebro)
    if (this._arcs.length < 7 && Math.random() < 0.28) {
      this._spawnStormBolt();
    }
    if (this._arcs.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, brainCy, brainRx * 0.97, brainRy * 0.97, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = this._arcs.length - 1; i >= 0; i--) {
        const arc = this._arcs[i];
        arc.life -= 0.042;
        if (arc.life <= 0) { this._arcs.splice(i, 1); continue; }
        if (!arc.mainPath || arc.mainPath.length < 2) continue;

        // Pulso duplo realista de relâmpago
        const pulse = arc.life > 0.72 ? 1.0 : (arc.life > 0.48 && arc.life < 0.62 ? 0.85 : arc.life * 0.82);
        const flicker = Math.max(0, Math.min(1, pulse * (0.78 + 0.22 * Math.sin(this._t * 54 + arc.seed))));

        const midPt = arc.mainPath[Math.floor(arc.mainPath.length * 0.5)];
        const mx = cx + midPt.nx * brainRx;
        const my = brainCy + midPt.ny * brainRy;

        // Clarão difuso azul nas circunvoluções iluminadas pelo relâmpago (sprite pré-renderizado = 60fps!)
        const cloudR = scale * 0.34;
        const cloudSpr = this._orbSprites && (this._orbSprites[arc.hot ? '192, 132, 252' : '168, 85, 247']);
        if (cloudSpr) {
          ctx.globalAlpha = flicker * 0.45;
          ctx.drawImage(cloudSpr, mx - cloudR, my - cloudR, cloudR * 2, cloudR * 2);
          ctx.globalAlpha = 1;
        }

        const tracePath = (path) => {
          ctx.beginPath();
          ctx.moveTo(cx + path[0].nx * brainRx, brainCy + path[0].ny * brainRy);
          for (let s = 1; s < path.length; s++) {
            ctx.lineTo(cx + path[s].nx * brainRx, brainCy + path[s].ny * brainRy);
          }
        };

        // Halo elétrico azul externo
        tracePath(arc.mainPath);
        ctx.strokeStyle = arc.hot
          ? `rgba(192, 132, 252, ${(flicker * 0.56).toFixed(2)})`
          : `rgba(168, 85, 247, ${(flicker * 0.58).toFixed(2)})`;
        ctx.lineWidth = 4.6;
        ctx.stroke();

        // Núcleo branco-azulado fino
        tracePath(arc.mainPath);
        ctx.strokeStyle = `rgba(248, 250, 252, ${(flicker * 0.94).toFixed(2)})`;
        ctx.lineWidth = 1.35;
        ctx.stroke();

        // Ramificações secundárias mais finas
        if (arc.branches && arc.branches.length > 0) {
          for (let b = 0; b < arc.branches.length; b++) {
            const br = arc.branches[b];
            if (!br || br.length < 2) continue;
            tracePath(br);
            ctx.strokeStyle = `rgba(216, 180, 254, ${(flicker * 0.48).toFixed(2)})`;
            ctx.lineWidth = 2.2;
            ctx.stroke();

            tracePath(br);
            ctx.strokeStyle = `rgba(255, 255, 255, ${(flicker * 0.78).toFixed(2)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // 3) Pulsos sinápticos sutis deslizando pela superfície 3D frontal
    ctx.beginPath();
    for (const p of this._pulses) {
      p.p += p.speed;
      if (p.p >= 1) {
        p.p = 0;
        p.edge = this._edges[Math.floor(Math.random() * this._edges.length)];
      }
      const a = proj[p.edge[0]];
      const b = proj[p.edge[1]];
      if (a.z < 0 || b.z < 0) continue;
      const px = a.sx + (b.sx - a.sx) * p.p;
      const py = a.sy + (b.sy - a.sy) * p.p;
      ctx.moveTo(px + 1.9, py);
      ctx.arc(px, py, 1.9, 0, Math.PI * 2);
    }
    ctx.fillStyle = 'rgba(233, 213, 255, 0.72)';
    ctx.fill();

    ctx.restore();
  }
};

// ============================================
// BANCO DE DADOS DO HAVEN — SALA ESCURA ESPIRAL GALÁCTICA
// ============================================
const HavenVaultAnim = {
  _raf: null,
  _canvasId: null,
  _particles: [],
  _deepStars: [],
  _fogWisps: [],
  _supernovas: [],
  _sprites: {},
  _fogSprites: {},
  _coreSprite: null,
  _corePulse: 0,
  _t: 0,

  init(canvasId) {
    this._canvasId = canvasId;
    this._t = 0;
    this._corePulse = 0;
    this._supernovas = [];
    this._coreSprite = null;
    this._buildSprites();
    this._buildParticles();
    this._startLoop();
  },

  stop() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  },

  _buildSprites() {
    if (this._coreSprite) return;
    const hues = ['168, 85, 247', '124, 58, 237', '147, 51, 234', '168, 85, 247'];
    for (const h of hues) {
      const c = document.createElement('canvas');
      c.width = 24; c.height = 24;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(12, 12, 0, 12, 12, 12);
      gr.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      gr.addColorStop(0.30, `rgba(${h}, 0.68)`);
      gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 24, 24);
      this._sprites[h] = c;

      const fc = document.createElement('canvas');
      fc.width = 128; fc.height = 128;
      const fg = fc.getContext('2d');
      const fgr = fg.createRadialGradient(64, 64, 0, 64, 64, 64);
      fgr.addColorStop(0, `rgba(${h}, 0.52)`);
      fgr.addColorStop(0.50, `rgba(${h}, 0.16)`);
      fgr.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fg.fillStyle = fgr;
      fg.fillRect(0, 0, 128, 128);
      this._fogSprites[h] = fc;
    }
    // Núcleo galáctico branco puro -> lavanda suave -> violeta (fiel ao pin)
    const core = document.createElement('canvas');
    core.width = 256; core.height = 256;
    const cg = core.getContext('2d');
    const cr = cg.createRadialGradient(128, 128, 0, 128, 128, 128);
    cr.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    cr.addColorStop(0.11, 'rgba(233, 213, 255, 0.78)');
    cr.addColorStop(0.28, 'rgba(168, 85, 247, 0.34)');
    cr.addColorStop(0.56, 'rgba(99, 102, 241, 0.10)');
    cr.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cg.fillStyle = cr;
    cg.fillRect(0, 0, 256, 256);
    this._coreSprite = core;
  },

  _buildParticles() {
    this._particles = [];
    this._fogWisps = [];
    this._deepStars = [];
    const arms = 6;

    // Estrelas distantes esparsas no vazio cósmico
    for (let i = 0; i < 48; i++) {
      this._deepStars.push({
        x: Math.random(),
        y: Math.random(),
        s: 0.8 + Math.random() * 1.1,
        a: 0.12 + Math.random() * 0.25
      });
    }

    // 1.100 estrelas finas nos 6 braços espirais logarítmicos bem enrolados
    for (let i = 0; i < 1100; i++) {
      const arm = i % arms;
      const r = 0.04 + Math.pow(Math.random(), 0.85) * 0.96;
      const tightSpread = (Math.random() - 0.5) * (0.28 + r * 0.42);
      const isHighlight = i % 19 === 0;
      this._particles.push({
        arm,
        r,
        inflow: 0.0005 + (1 - r) * 0.0008,
        spread: tightSpread,
        size: isHighlight ? (2.0 + Math.random() * 1.4) : (0.8 + Math.random() * 1.1),
        highlight: isHighlight,
        twinkle: Math.random() * Math.PI * 2
      });
    }

    // 32 fitas de nebulosa/poeira acompanhando os filamentos espirais
    const fogHues = ['168, 85, 247', '124, 58, 237', '147, 51, 234', '168, 85, 247'];
    for (let i = 0; i < 32; i++) {
      const arm = i % arms;
      const r = 0.10 + (i / 32) * 0.84;
      this._fogWisps.push({
        arm,
        r,
        inflow: 0.0004 + (1 - r) * 0.0006,
        spread: (Math.random() - 0.5) * 0.35,
        size: 0.14 + Math.random() * 0.13,
        alpha: 0.09 + Math.random() * 0.06,
        hue: fogHues[i % fogHues.length],
        phase: Math.random() * Math.PI * 2
      });
    }
  },

  _startLoop() {
    this.stop();
    let lastDraw = 0;
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const minInterval = isMobile ? 42 : 16;
    const loop = (ts) => {
      const canvas = this._canvasId ? document.getElementById(this._canvasId) : null;
      if (!canvas) { this._raf = null; return; }
      if (!document.hidden && (!lastDraw || ts - lastDraw >= minInterval)) {
        lastDraw = ts;
        this._draw(canvas);
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  },

  _draw(canvas) {
    const isMobileDpr = typeof window !== 'undefined' && window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileDpr ? 1.25 : 2);
    const w = canvas.clientWidth || window.innerWidth || 390;
    const h = canvas.clientHeight || window.innerHeight || 700;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._t += 0.012;
    if (this._corePulse > 0) this._corePulse = Math.max(0, this._corePulse - 0.015);

    // Vazio cósmico quase preto absoluto (#010106)
    ctx.fillStyle = '#010106';
    ctx.fillRect(0, 0, w, h);

    // Estrelas esparsas distantes
    if (this._deepStars && this._deepStars.length > 0) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      for (let i = 0; i < this._deepStars.length; i++) {
        const ds = this._deepStars[i];
        ctx.fillRect(ds.x * w, ds.y * h, ds.s, ds.s);
      }
    }

    const cx = w * 0.5;
    const cy = h * 0.44;
    const rx = Math.min(w * 0.46, 400);
    const ry = rx * 0.43; // Projeção elíptica ~2.3:1 igual ao pin

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // 1) Fitas de nebulosa acompanhando os braços espirais (violeta -> azul -> ciano à direita)
    const minDim = Math.min(w, h);
    for (let i = 0; i < this._fogWisps.length; i++) {
      const f = this._fogWisps[i];
      f.r -= f.inflow;
      if (f.r <= 0.06) {
        f.r = 0.96;
        this._corePulse = Math.min(1, this._corePulse + 0.08);
      }
      const armAng = (f.arm / 6) * Math.PI * 2;
      const diffRot = this._t * (0.28 + (1 - f.r) * 0.18);
      const spiral = armAng + (1 - f.r) * 8.2 - diffRot + f.spread;
      const cosS = Math.cos(spiral);
      const sinS = Math.sin(spiral);
      const fx = cx + cosS * (f.r * rx);
      const fy = cy + sinS * (f.r * ry);
      const rad = f.size * minDim * 0.72;

      // Arco direito/superior em ciano; centro/esquerdo em violeta/azul
      const hueKey = (cosS > 0.28 && f.r > 0.32)
        ? '168, 85, 247'
        : (f.r < 0.45 ? '168, 85, 247' : '147, 51, 234');
      const spr = this._fogSprites[hueKey] || this._fogSprites[f.hue];
      if (spr) {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(spiral + 0.5);
        ctx.scale(2.1, 0.62);
        ctx.globalAlpha = Math.min(0.18, f.alpha + (1 - f.r) * 0.05);
        ctx.drawImage(spr, -rad, -rad, rad * 2, rad * 2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    // 2) 1.100 estrelas em espiral logarítmica apertada desenhadas em lotes (60fps!)
    const bWhite = [];
    const bViolet = [];
    const bBlue = [];
    const bCyan = [];

    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      p.r -= p.inflow;
      if (p.r <= 0.03) p.r = 0.95 + Math.random() * 0.05;

      const armAng = (p.arm / 6) * Math.PI * 2;
      const diffRot = this._t * (0.30 + (1 - p.r) * 0.22);
      const spiral = armAng + (1 - p.r) * 8.4 - diffRot + p.spread;
      const cosS = Math.cos(spiral);
      const sinS = Math.sin(spiral);
      const px = cx + cosS * (p.r * rx);
      const py = cy + sinS * (p.r * ry);

      let hueKey;
      if (p.r < 0.22) {
        hueKey = '168, 85, 247';
        bWhite.push(px, py, p.size);
      } else if (cosS > 0.25 && p.r > 0.35) {
        hueKey = '168, 85, 247';
        bCyan.push(px, py, p.size);
      } else if (cosS < -0.15 || p.r < 0.48) {
        hueKey = '168, 85, 247';
        bViolet.push(px, py, p.size);
      } else {
        hueKey = '147, 51, 234';
        bBlue.push(px, py, p.size);
      }

      if (p.highlight) {
        const spr = this._sprites[hueKey];
        if (spr) {
          const tw = 0.65 + 0.35 * Math.sin(this._t * 3.0 + p.twinkle);
          const sz = p.size * 2.2 * tw;
          ctx.globalAlpha = 0.85 * tw;
          ctx.drawImage(spr, px - sz, py - sz, sz * 2, sz * 2);
        }
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    for (let i = 0; i < bWhite.length; i += 3) ctx.fillRect(bWhite[i], bWhite[i + 1], bWhite[i + 2], bWhite[i + 2]);

    ctx.fillStyle = 'rgba(192, 132, 252, 0.78)';
    for (let i = 0; i < bViolet.length; i += 3) ctx.fillRect(bViolet[i], bViolet[i + 1], bViolet[i + 2], bViolet[i + 2]);

    ctx.fillStyle = 'rgba(192, 132, 252, 0.78)';
    for (let i = 0; i < bBlue.length; i += 3) ctx.fillRect(bBlue[i], bBlue[i + 1], bBlue[i + 2], bBlue[i + 2]);

    ctx.fillStyle = 'rgba(216, 180, 254, 0.86)';
    for (let i = 0; i < bCyan.length; i += 3) ctx.fillRect(bCyan[i], bCyan[i + 1], bCyan[i + 2], bCyan[i + 2]);

    // 3) Explosões sutis de estrela no disco
    if (this._supernovas.length < 3 && Math.random() < 0.025) {
      const p = this._particles[Math.floor(Math.random() * this._particles.length)];
      const armAng = (p.arm / 6) * Math.PI * 2;
      const diffRot = this._t * (0.30 + (1 - p.r) * 0.22);
      const spiral = armAng + (1 - p.r) * 8.4 - diffRot + p.spread;
      const sx = cx + Math.cos(spiral) * (p.r * rx);
      const sy = cy + Math.sin(spiral) * (p.r * ry);
      const embers = [];
      for (let e = 0; e < 10; e++) {
        const a = (e / 10) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.8 + Math.random() * 1.6;
        embers.push({ x: sx, y: sy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 0.9 + Math.random() * 1.1 });
      }
      this._supernovas.push({ x: sx, y: sy, life: 1.0, hue: Math.cos(spiral) > 0.2 ? '168, 85, 247' : '168, 85, 247', embers });
    }
    for (let i = this._supernovas.length - 1; i >= 0; i--) {
      const sn = this._supernovas[i];
      sn.life -= 0.022;
      if (sn.life <= 0) { this._supernovas.splice(i, 1); continue; }
      const ease = Math.sin(sn.life * Math.PI * 0.5);
      const coreSpr = this._sprites[sn.hue];
      if (coreSpr) {
        const cSz = 6 + ease * 8;
        ctx.globalAlpha = ease;
        ctx.drawImage(coreSpr, sn.x - cSz, sn.y - cSz, cSz * 2, cSz * 2);
      }
      ctx.globalAlpha = 1;
      for (let e = 0; e < sn.embers.length; e++) {
        const em = sn.embers[e];
        em.x += em.vx;
        em.y += em.vy;
        em.vx *= 0.93;
        em.vy *= 0.93;
        ctx.beginPath();
        ctx.arc(em.x, em.y, em.r * (0.4 + ease * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = e % 2 === 0
          ? `rgba(255, 255, 255, ${(ease * 0.88).toFixed(2)})`
          : `rgba(${sn.hue}, ${(ease * 0.82).toFixed(2)})`;
        ctx.fill();
      }
    }

    // 4) Núcleo galáctico branco-lavanda + feixe vertical anamórfico (agulha de luz fiel ao pin)
    if (this._coreSprite) {
      const coreR = Math.min(w, h) * (0.16 + this._corePulse * 0.02);
      ctx.drawImage(this._coreSprite, cx - coreR, cy - coreR, coreR * 2, coreR * 2);
    }

    const spikeH = Math.min(h * 0.58, 300);
    const spikeGrad = ctx.createLinearGradient(cx, cy - spikeH * 0.5, cx, cy + spikeH * 0.5);
    spikeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    spikeGrad.addColorStop(0.28, 'rgba(168, 85, 247, 0.28)');
    spikeGrad.addColorStop(0.46, 'rgba(233, 213, 255, 0.78)');
    spikeGrad.addColorStop(0.50, 'rgba(255, 255, 255, 1)');
    spikeGrad.addColorStop(0.54, 'rgba(233, 213, 255, 0.78)');
    spikeGrad.addColorStop(0.72, 'rgba(168, 85, 247, 0.28)');
    spikeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spikeGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy - spikeH * 0.5);
    ctx.lineTo(cx + 2.4, cy);
    ctx.lineTo(cx, cy + spikeH * 0.5);
    ctx.lineTo(cx - 2.4, cy);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
};
