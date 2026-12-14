/* ============================================
   KORHAVEN — Timer / Productivity Module
   (Revisado: fixes de RAF, persistência, UX)
   ============================================ */

const Timer = {
  _rafId: null,
  _startTime: null,
  _elapsed: 0,
  _state: 'stopped', // stopped, running, paused
  _pausedAt: 0,
  _sessionName: '',
  _sessionCategory: '',
  _sessionHabitId: null,
  _startIso: null,
  _presetMinutes: 0,
  _totalPaused: 0,

  _persistActiveState(pushImmediate = false) {
    if (typeof Store === 'undefined' || !Store._set) return;
    if (this._state === 'stopped') {
      Store._set('timer_active_state', null);
    } else {
      Store._set('timer_active_state', {
        state: this._state,
        startTime: this._startTime,
        startIso: this._startIso,
        elapsed: this._elapsed,
        pausedAt: this._pausedAt,
        totalPaused: this._totalPaused || 0,
        sessionName: this._sessionName || '',
        sessionCategory: this._sessionCategory || '',
        sessionHabitId: this._sessionHabitId || null,
        presetMinutes: this._presetMinutes || 0
      });
    }
    if (pushImmediate && typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
      Cloud.pushNow().catch(() => {});
    }
  },

  _restoreActiveState() {
    if (typeof Store === 'undefined' || !Store._get) return;
    const saved = Store._get('timer_active_state');
    if (!saved || !saved.state || saved.state === 'stopped' || !saved.startTime) return;
    this._state = saved.state;
    this._startTime = Number(saved.startTime);
    this._startIso = saved.startIso || new Date(this._startTime).toISOString();
    this._pausedAt = Number(saved.pausedAt) || 0;
    this._totalPaused = Number(saved.totalPaused) || 0;
    this._sessionName = saved.sessionName || '';
    this._sessionCategory = saved.sessionCategory || '';
    this._sessionHabitId = saved.sessionHabitId || null;
    this._presetMinutes = Number(saved.presetMinutes) || 0;

    if (this._state === 'running') {
      this._elapsed = Math.max(0, Date.now() - this._startTime - this._totalPaused);
    } else if (this._state === 'paused') {
      this._elapsed = Number(saved.elapsed) || Math.max(0, (this._pausedAt || Date.now()) - this._startTime - this._totalPaused);
    }
  },

  setPreset(mins) {
    this._presetMinutes = mins || 0;
    const lbl = document.getElementById('timer-preset-badge');
    if (lbl) {
      lbl.textContent = mins > 0 ? `Meta da sessão: ${mins} min` : 'Sessão livre';
    }
    document.querySelectorAll('.timer-preset-pill').forEach(el => {
      el.classList.toggle('active', Number(el.dataset.mins) === this._presetMinutes);
    });
    if (this._state !== 'stopped') this._persistActiveState(false);
  },

  render() {
    if (this._state === 'stopped') this._restoreActiveState();
    const stats = Store.timer.getStats();
    const sessions = Store.timer.getSessions();
    const categories = Store.timer.getCategories();
    const habits = Store.habits.getAll();
    const recentSessions = [...sessions].reverse().slice(0, 20);

    const displayTime = Utils.formatDuration(this._elapsed);

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Cronômetro de Produtividade</h1>
            <p class="page-subtitle">Registre e analise suas horas de trabalho focado</p>
          </div>
        </div>

        <!-- Timer Display -->
        <div class="kh-hero-panel" style="margin-bottom: var(--space-7);">
          <div class="timer-display" style="padding: var(--space-4) 0;">
            <div style="display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: var(--space-3); flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; background: ${this._state === 'running' ? 'rgba(52, 211, 153, 0.14)' : this._state === 'paused' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(147, 51, 234, 0.14)'}; color: ${this._state === 'running' ? '#34d399' : this._state === 'paused' ? '#fbbf24' : '#d8b4fe'}; border: 1px solid rgba(255,255,255,0.08);" id="timer-label">
                ${this._state === 'running' ? '● Gravando sessão' : this._state === 'paused' ? '● Pausado' : '● Pronto para focar'}
              </span>
              <span id="timer-preset-badge" style="font-size: 0.74rem; color: var(--text-muted); font-weight: 600;">
                ${this._presetMinutes > 0 ? `Meta da sessão: ${this._presetMinutes} min` : 'Sessão livre'}
              </span>
            </div>

            <div class="timer-clock ${this._state}" id="timer-clock" style="margin-bottom: var(--space-3);">${displayTime}</div>

            <div class="kh-pill-group" style="margin-bottom: var(--space-5);">
              ${[
                { mins: 0, label: 'Livre' },
                { mins: 25, label: '25m Pomodoro' },
                { mins: 50, label: '50m Deep Work' },
                { mins: 90, label: '90m Flow' }
              ].map(p => `
                <button type="button" class="kh-pill-btn timer-preset-pill ${this._presetMinutes === p.mins ? 'active' : ''}" data-mins="${p.mins}" onclick="Timer.setPreset(${p.mins})">${p.label}</button>
              `).join('')}
            </div>

            <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; align-items: center; max-width: 620px; margin: 0 auto var(--space-5);">
              <input type="text" class="timer-session-input" id="timer-session-name"
                     style="margin: 0; flex: 1 1 240px; max-width: 300px; text-align: left;"
                     placeholder="O que você vai focar agora?"
                     value="${this._sessionName || ''}"
                     oninput="Timer._sessionName = this.value">
              <div class="custom-select-wrapper" id="timer-category-wrapper" style="margin: 0; flex: 1 1 220px; max-width: 280px; text-align: left;">
              <div class="custom-select-trigger" onclick="Timer.toggleCategoryDropdown()">
                <span id="timer-category-trigger-text">${this._sessionCategory || 'Selecione uma Categoria ou Hábito...'}</span>
                <span style="opacity: 0.5;">▼</span>
              </div>
              <div class="custom-select-options">
                <div class="custom-select-group">Categorias</div>
                ${categories.map(c => `
                  <div class="custom-select-option" onclick="Timer.selectCategory('${c.replace(/'/g, "\\'")}', null)">${c}</div>
                `).join('')}
                
                ${habits.length > 0 ? `
                  <div class="custom-select-group">Hábitos</div>
                  ${habits.map(h => `
                    <div class="custom-select-option" onclick="Timer.selectCategory('${h.name.replace(/'/g, "\\'")}', '${h.id}')">
                      ${h.name}
                    </div>
                  `).join('')}
                ` : ''}
              </div>
            </div>
            </div>

            <div class="timer-controls">
              ${this._state === 'stopped' ? `
                <button class="timer-btn timer-btn-primary" onclick="Timer.start()" data-tooltip="Iniciar">
                  ${Utils.icons.play}
                </button>
              ` : this._state === 'running' ? `
                <button class="timer-btn" onclick="Timer.pause()" data-tooltip="Pausar">
                  ${Utils.icons.pause}
                </button>
                <button class="timer-btn timer-btn-primary" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                        style="background: var(--danger); border-color: var(--danger); box-shadow: 0 0 24px rgba(248,113,113,0.3);">
                  ${Utils.icons.stop}
                </button>
              ` : `
                <button class="timer-btn timer-btn-primary" onclick="Timer.resume()" data-tooltip="Continuar">
                  ${Utils.icons.play}
                </button>
                <button class="timer-btn" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                        style="border-color: var(--danger); color: var(--danger);">
                  ${Utils.icons.stop}
                </button>
              `}
            </div>
            <div id="timer-manual-container" style="margin-top: var(--space-4); text-align: center; ${this._state !== 'stopped' ? 'display: none;' : ''}">
              <button class="btn btn-ghost sm" onclick="Timer.promptManualTime()" style="font-size: var(--font-xs); color: var(--text-muted); opacity: 0.7;">
                Esqueceu de iniciar? Registrar tempo manual
              </button>
            </div>
          </div>
        </div>

        <!-- Unified Telemetry Strip -->
        <div class="kh-telemetry-bar stagger">
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Hoje</span>${Utils.icon('timer')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.today)}</div>
            <div class="kh-telemetry-sub">Foco registrado hoje</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Semana</span>${Utils.icon('barChart')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.week)}</div>
            <div class="kh-telemetry-sub">Últimos 7 dias</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Mês</span>${Utils.icon('trendUp')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.month)}</div>
            <div class="kh-telemetry-sub">Acumulado mensal</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Total Geral</span>${Utils.icon('zap')}</div>
            <div class="kh-telemetry-val" style="color: var(--accent-hover);">${Utils.formatHours(stats.total)}</div>
            <div class="kh-telemetry-sub">${stats.totalSessions} sessões concluídas</div>
          </div>
        </div>

        <!-- Banner Compacto de Medalhas (abre aba dedicada em Conquistas -> Medalhas) -->
        ${typeof TimerAwards !== 'undefined' ? TimerAwards.renderCompactBanner() : ''}

        <div class="grid-2" style="margin-bottom: var(--space-8);">
          <!-- Weekly Chart -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Horas por Dia (últimos 14 dias)</h3>
            </div>
            <div class="chart-container">
              <canvas id="timer-weekly-chart"></canvas>
            </div>
          </div>

          <!-- Category Chart -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Horas por Categoria</h3>
            </div>
            <div class="chart-container">
              <canvas id="timer-category-chart"></canvas>
            </div>
          </div>
        </div>

        <!-- Extra Stats + Session History -->
        <div class="grid-2-1">
          <!-- Session History -->
          <div class="card card-degrade-azul">
            <div class="card-header">
              <h3 class="card-title">Histórico de Sessões</h3>
              <span class="badge badge-ghost">${sessions.length} sessões</span>
            </div>
            ${recentSessions.length > 0 ? `
              <div>
                ${recentSessions.map(s => `
                  <div class="session-history-item">
                    <div class="session-dot"></div>
                    <div class="session-info">
                      <div class="session-name">${s.name || 'Sessão sem nome'}</div>
                      <div class="session-meta">
                        ${Utils.formatDate(s.date)} • ${s.startTime || ''} — ${s.endTime || ''}
                        ${s.category ? ` • <span class="badge badge-accent" style="font-size:10px;padding:1px 6px;">${s.category}</span>` : ''}
                      </div>
                    </div>
                    <div class="session-duration">${Utils.formatDuration(s.duration)}</div>
                    <button class="btn btn-icon btn-ghost sm session-delete" onclick="Timer.deleteSession('${s.id}')">
                      ${Utils.icons.trash}
                    </button>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="empty-state">
                <img src="assets/timer_icon.jpg" class="empty-state-img" alt="Timer">
                <h3 class="empty-state-title">Nenhuma sessão ainda</h3>
                <p class="empty-state-text">Clique no botão play acima para iniciar sua primeira sessão de foco</p>
              </div>
            `}
          </div>

          <!-- Records -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Recordes</h3>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-4);">
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Maior Sessão</div>
                <div class="achievement-stat-value">
                  ${stats.longestSession.duration ? Utils.formatDuration(stats.longestSession.duration) : '--:--:--'}
                </div>
                ${stats.longestSession.name ? `<div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px;">${stats.longestSession.name}</div>` : ''}
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Dia Mais Produtivo</div>
                <div class="achievement-stat-value">
                  ${stats.bestDay ? Utils.formatHours(stats.bestDay.duration) : '--'}
                </div>
                ${stats.bestDay ? `<div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px;">${Utils.formatDate(stats.bestDay.date)}</div>` : ''}
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Média Diária</div>
                <div class="achievement-stat-value">${Utils.formatHours(stats.avgDay)}</div>
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Total de Sessões</div>
                <div class="achievement-stat-value">${stats.totalSessions}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
  afterRender() {
    this._renderWeeklyChart();
    this._renderCategoryChart();
    // Resume the tick loop if timer is running (e.g. after navigating away and back)
    if (this._state === 'running') {
      this._stopLoop();   // Cancel any orphaned loop first
      this._startLoop();  // Then start a fresh one
    }

    // Close custom select on outside click
    document.addEventListener('click', this._closeSelectOutside);
  },

  _closeSelectOutside: (e) => {
    const wrapper = document.getElementById('timer-category-wrapper');
    if (wrapper && !wrapper.contains(e.target)) {
      wrapper.classList.remove('open');
    }
  },

  toggleCategoryDropdown() {
    const wrapper = document.getElementById('timer-category-wrapper');
    if (wrapper) wrapper.classList.toggle('open');
  },

  selectCategory(name, habitId) {
    this._sessionCategory = name;
    this._sessionHabitId = habitId || null;
    const trigger = document.getElementById('timer-category-trigger-text');
    if (trigger) trigger.textContent = name;
    this.toggleCategoryDropdown();
  },

  // ===========================================
  // Timer Controls
  // ===========================================
  start() {
    // Read inputs at start time
    this._sessionName = document.getElementById('timer-session-name')?.value || '';
    // _sessionCategory and _sessionHabitId are already set by selectCategory
    this._startTime = Date.now();
    this._startIso = new Date().toISOString();
    this._elapsed = 0;
    this._pausedAt = 0;
    this._totalPaused = 0;
    this._state = 'running';
    this._persistActiveState(true);
    this._startLoop();
    this._updateUI();
  },

  pause() {
    // Capture current input values before re-render
    this._captureInputs();
    this._state = 'paused';
    this._pausedAt = Date.now();
    // Freeze elapsed at the exact pause moment
    this._elapsed = Date.now() - this._startTime - this._totalPaused;
    this._persistActiveState(true);
    this._stopLoop();
    this._updateUI();
  },

  resume() {
    // Accumulate how long we were paused
    this._totalPaused += Date.now() - this._pausedAt;
    this._pausedAt = 0;
    this._state = 'running';
    this._persistActiveState(true);
    this._startLoop();
    this._updateUI();
  },

  stop() {
    this._captureInputs();
    this._stopLoop();

    // Calculate final elapsed: if paused, use the frozen value; if running, compute now
    let duration;
    if (this._state === 'paused') {
      duration = this._elapsed; // Already frozen at pause time
    } else {
      duration = Date.now() - this._startTime - this._totalPaused;
    }

    // Ignore sessions shorter than 1 second
    if (duration < 1000) {
      this._resetState();
      App.renderCurrentPage();
      return;
    }

    const now = new Date();

    const session = {
      date: Utils.today(),
      startTime: Utils.formatTime(this._startIso),
      endTime: Utils.formatTime(now.toISOString()),
      duration: duration,
      name: this._sessionName || '',
      category: this._sessionCategory || ''
    };
    Store.timer.saveSession(session);
    const savedDuration = duration;
    
    // Auto-complete habit if linked
    if (this._sessionHabitId) {
       const today = Utils.today();
       const habit = Store.habits.getAll().find(h => h.id === this._sessionHabitId);
       
       if (habit) {
          if (habit.type === 'time') {
             // Calculate total time for this habit today (in milliseconds)
             const allSessions = Store.timer.getSessions();
             const timeToday = allSessions
                 .filter(s => s.date === today && s.category === this._sessionCategory)
                 .reduce((acc, s) => acc + (s.duration || 0), 0);
             
             // habit.durationTarget is in minutes, convert to ms
             const targetMs = (habit.durationTarget || 0) * 60000;
             
             // Only mark as complete if time is reached and it's not already checked
             if (timeToday >= targetMs && (!habit.checks || !habit.checks[today])) {
                Store.habits.toggleCheck(this._sessionHabitId, today, true);
                setTimeout(() => Utils.toast(`Hábito de tempo '${habit.name}' concluído! 🎉`, 'success'), 400);
             }
          } else {
             // Normal habit, mark complete immediately if not already
             if (!habit.checks || !habit.checks[today]) {
                Store.habits.toggleCheck(this._sessionHabitId, today);
                setTimeout(() => Utils.toast(`Hábito '${habit.name}' concluído! 🎉`, 'success'), 400);
             }
          }
       }
    }

    this._resetState();
    this._persistActiveState(true);

    Utils.toast(`Sessão salva: ${Utils.formatDuration(savedDuration)} ✅`, 'success');
    App.renderCurrentPage();
    if (typeof TimerAwards !== 'undefined' && typeof TimerAwards.checkAndCelebrate === 'function') {
      setTimeout(() => TimerAwards.checkAndCelebrate(), 450);
    }
  },

  deleteSession(id) {
    Utils.confirm('Excluir esta sessão?', () => {
      Store.timer.deleteSession(id);
      Utils.toast('Sessão excluída', 'danger');
      App.renderCurrentPage();
    });
  },

  promptManualTime() {
    Utils.prompt('Quantos minutos você já trabalhou? (ex: 90 para 1h30m)', '60', (value) => {
      const mins = parseInt(value, 10);
      if (isNaN(mins) || mins <= 0) {
        Utils.toast('Valor inválido. Insira os minutos.', 'error');
        return;
      }
      this._sessionName = document.getElementById('timer-session-name')?.value || 'Sessão Manual';
      const durationMs = mins * 60000;
      
      const now = new Date();
      const past = new Date(now.getTime() - durationMs);

      const session = {
        date: Utils.today(),
        startTime: Utils.formatTime(past.toISOString()),
        endTime: Utils.formatTime(now.toISOString()),
        duration: durationMs,
        name: this._sessionName,
        category: this._sessionCategory || 'Outro'
      };
      
      Store.timer.saveSession(session);
      
      if (this._sessionHabitId) {
         const today = Utils.today();
         const habit = Store.habits.getAll().find(h => h.id === this._sessionHabitId);
         if (habit) {
            if (habit.type === 'time') {
               const allSessions = Store.timer.getSessions();
               const timeToday = allSessions
                   .filter(s => s.date === today && s.category === this._sessionCategory)
                   .reduce((acc, s) => acc + (s.duration || 0), 0);
               const targetMs = (habit.durationTarget || 0) * 60000;
               if (timeToday >= targetMs && (!habit.checks || !habit.checks[today])) {
                  Store.habits.toggleCheck(this._sessionHabitId, today, true);
                  setTimeout(() => Utils.toast(`Hábito de tempo '${habit.name}' concluído! 🎉`, 'success'), 400);
               }
            } else {
               if (!habit.checks || !habit.checks[today]) {
                  Store.habits.toggleCheck(this._sessionHabitId, today);
                  setTimeout(() => Utils.toast(`Hábito '${habit.name}' concluído! 🎉`, 'success'), 400);
               }
            }
         }
      }

      Utils.toast(`Tempo manual registrado: ${Utils.formatDurationShort(durationMs)} ✅`, 'success');
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
        Cloud.pushNow().catch(() => {});
      }
      App.renderCurrentPage();
      if (typeof TimerAwards !== 'undefined' && typeof TimerAwards.checkAndCelebrate === 'function') {
        setTimeout(() => TimerAwards.checkAndCelebrate(), 450);
      }
    });
  },

  // ===========================================
  // Internal loop management
  // ===========================================
  _startLoop() {
    this._stopLoop(); // Always clean up first
    const tick = () => {
      if (this._state !== 'running') return;
      this._elapsed = Date.now() - this._startTime - this._totalPaused;
      const clockEl = document.getElementById('timer-clock');
      if (clockEl) {
        clockEl.textContent = Utils.formatDuration(this._elapsed);
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  },

  _stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  },

  _resetState() {
    this._state = 'stopped';
    this._elapsed = 0;
    this._startTime = null;
    this._startIso = null;
    this._pausedAt = 0;
    this._totalPaused = 0;
    this._sessionName = '';
    this._sessionCategory = '';
    this._sessionHabitId = null;
  },

  _captureInputs() {
    const nameEl = document.getElementById('timer-session-name');
    if (nameEl) this._sessionName = nameEl.value;
  },

  _updateUI() {
    const clockEl = document.getElementById('timer-clock');
    const labelEl = document.getElementById('timer-state-label');
    const controlsEl = document.querySelector('.timer-controls');

    if (clockEl) {
      clockEl.className = `timer-clock ${this._state}`;
      clockEl.textContent = Utils.formatDuration(this._elapsed);
    }
    if (labelEl) {
      labelEl.textContent =
        this._state === 'running' ? '● Gravando sessão' :
        this._state === 'paused'  ? '⏸ Pausado' :
                                    'Pronto para começar';
    }
    if (controlsEl) {
      controlsEl.innerHTML = this._state === 'stopped' ? `
        <button class="timer-btn timer-btn-primary" onclick="Timer.start()" data-tooltip="Iniciar">
          ${Utils.icons.play}
        </button>
      ` : this._state === 'running' ? `
        <button class="timer-btn" onclick="Timer.pause()" data-tooltip="Pausar">
          ${Utils.icons.pause}
        </button>
        <button class="timer-btn timer-btn-primary" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                style="background: var(--danger); border-color: var(--danger); box-shadow: 0 0 24px rgba(248,113,113,0.3);">
          ${Utils.icons.stop}
        </button>
      ` : `
        <button class="timer-btn timer-btn-primary" onclick="Timer.resume()" data-tooltip="Continuar">
          ${Utils.icons.play}
        </button>
        <button class="timer-btn" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                style="border-color: var(--danger); color: var(--danger);">
          ${Utils.icons.stop}
        </button>
      `;
    }
    
    const manualContainer = document.getElementById('timer-manual-container');
    if (manualContainer) {
      manualContainer.style.display = this._state === 'stopped' ? 'block' : 'none';
    }
  },

  // ===========================================
  // Charts
  // ===========================================
  _renderWeeklyChart() {
    const canvas = document.getElementById('timer-weekly-chart');
    if (!canvas) return;

    const sessions = Store.timer.getSessions();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().split('T')[0]);
    }

    const data = days.map(date => {
      const daySessions = sessions.filter(s => s.date === date);
      return Math.round(daySessions.reduce((sum, s) => sum + (s.duration || 0), 0) / 60000); // em minutos
    });

    const labels = days.map(d => {
      const date = new Date(d + 'T12:00:00');
      return `${date.getDate()}/${date.getMonth()+1}`;
    });

    const ctx = canvas.getContext('2d');
    const blueGrad = ctx.createLinearGradient(0, 0, 0, 300);
    blueGrad.addColorStop(0, 'rgba(147, 51, 234, 0.9)');
    blueGrad.addColorStop(1, 'rgba(0, 210, 255, 0.1)');

    if (window._timerWeeklyChart) window._timerWeeklyChart.destroy();

    window._timerWeeklyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Horas',
          data,
          backgroundColor: 'rgba(2, 62, 138, 0.9)',
          borderColor: 'rgba(233, 213, 255, 0.15)',
          borderWidth: 1,
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.6,
          categoryPercentage: 0.8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(21, 24, 32, 0.9)',
            titleColor: '#F4F6F8',
            bodyColor: '#D9D9D3',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => {
                const val = ctx.parsed.y; // in minutes
                if (val < 60) return `${val} min`;
                const h = Math.floor(val / 60);
                const m = val % 60;
                return m > 0 ? `${h}h ${m}m` : `${h}h`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: 'rgba(255, 255, 255, 0.9)', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, maxRotation: 45 }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(233, 213, 255, 0.05)', borderDash: [5, 5] },
            ticks: { 
              color: 'rgba(255, 255, 255, 0.9)', 
              font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, 
              callback: (v) => {
                if (v === 0) return '0h';
                if (v < 60) return v + 'm';
                const h = Math.floor(v / 60);
                const m = v % 60;
                return m > 0 ? `${h}h ${m}m` : `${h}h`;
              }, 
              padding: 10 
            },
            border: { display: false }
          }
        }
      }
    });
  },

  _renderCategoryChart() {
    const canvas = document.getElementById('timer-category-chart');
    if (!canvas) return;

    const stats = Store.timer.getStats();
    const categories = Object.entries(stats.categoryTotals).map(([name, totalDuration]) => ({ name, totalDuration }));

    if (categories.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = "14px 'Remixa', 'Philosopher', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados de categoria', canvas.width / 2, canvas.height / 2);
      return;
    }

    const colors = ['#a855f7', '#c084fc', '#e9d5ff', '#7c3aed', '#5b21b6', '#f3e8ff', '#9333ea'];

    if (window._timerCategoryChart) window._timerCategoryChart.destroy();

    window._timerCategoryChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: categories.map(c => c.name),
        datasets: [{
          data: categories.map(c => c.totalDuration),
          backgroundColor: colors.slice(0, categories.length),
          borderWidth: 2,
          borderColor: '#4c1d95',
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '75%',
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#e9d5ff', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, padding: 12, usePointStyle: true }
          },
          tooltip: {
            backgroundColor: 'rgba(3, 4, 94, 0.95)',
            titleColor: '#f3e8ff', 
            bodyColor: '#e9d5ff',
            borderColor: 'rgba(233, 213, 255, 0.2)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => {
                const val = ctx.raw; // in ms
                return ' ' + Utils.formatDurationShort(val);
              }
            }
          }
        }
      },
      plugins: [{
        id: 'centerText',
        beforeDraw: function(chart) {
          if (chart.config.type !== 'doughnut') return;
          const ctx = chart.ctx;
          ctx.restore();
          
          const meta = chart.getDatasetMeta(0);
          if (!meta.data || !meta.data.length) return;
          
          const centerX = meta.data[0].x;
          const centerY = meta.data[0].y;
          
          ctx.textBaseline = 'middle';
          
          const totalMs = categories.reduce((sum, c) => sum + c.totalDuration, 0);
          const text = Utils.formatHours(totalMs);
          
          ctx.font = "bold 26px 'Remixa', 'Philosopher', sans-serif";
          ctx.fillStyle = '#f3e8ff';
          ctx.fillText(text, centerX - ctx.measureText(text).width / 2, centerY - 6);
          
          const subText = 'Total';
          ctx.font = "500 13px 'Remixa', 'Philosopher', sans-serif";
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.fillText(subText, centerX - ctx.measureText(subText).width / 2, centerY + 18);
          
          ctx.save();
        }
      }]
    });
  }
};

/* ============================================
   KORHAVEN — TIMER AWARDS & MEDALS (100h -> 1000h)
   10 Medalhas Metálicas Exclusivas com Motivo por Categoria
   ============================================ */
const TimerAwards = {
  _selectedCat: '__all__',

  TIERS: [
    { hours: 100,  anim: 'forge',      name: 'Base de Disciplina',  tier: 'Nível I',    accent: '#e09145', c1: '#ffd4a8', c2: '#cd7f32', c3: '#7c4314', lore: 'As primeiras 100 horas que separam intenção de execução real.', congrats: 'Você venceu a inércia e provou que sua palavra tem peso. Quem constrói 100 horas de foco real já está à frente da maioria — agora o ritmo é seu aliado.' },
    { hours: 200,  anim: 'slash',      name: 'Mente Executiva',     tier: 'Nível II',   accent: '#cbd5e1', c1: '#ffffff', c2: '#94a3b8', c3: '#475569', lore: 'Ritmo constante, clareza mental e entregas acima da média.', congrats: '200 horas de foco concluídas! Sua disciplina deixou de ser esforço pontual e virou padrão de execução. Continue empilhando vitórias silenciosas.' },
    { hours: 300,  anim: 'prism',      name: 'Mente Estratégica',   tier: 'Nível III',  accent: '#38bdf8', c1: '#e0f2fe', c2: '#38bdf8', c3: '#1d4ed8', lore: 'Conhecimento acumulado que já transforma decisões em resultado.', congrats: '300 horas na conta! Você está lapidando repertório, visão e inteligência prática. O retorno desse investimento aparece em cada decisão que você toma.' },
    { hours: 400,  anim: 'vault',      name: 'Capital Intelectual', tier: 'Nível IV',   accent: '#34d399', c1: '#d1fae5', c2: '#10b981', c3: '#065f46', lore: 'Tempo investido em estudo, trabalho e habilidades que geram riqueza.', congrats: '400 horas de pura construção de valor! Habilidade afiada é o único ativo que ninguém tira de você — e o seu patrimônio mental acaba de subir de patamar.' },
    { hours: 500,  anim: 'crown-drop', name: 'Alta Performance',    tier: 'Nível V',    accent: '#fbbf24', c1: '#fef9c3', c2: '#eab308', c3: '#854d0e', lore: 'Meio milhar de horas em foco profundo — consistência de alto nível.', congrats: 'Meio milhar de horas! Pouquíssimas pessoas sustentam esse nível de entrega. Você entrou oficialmente na zona de alta performance — orgulhe-se e mire mais alto.' },
    { hours: 600,  anim: 'vortex',     name: 'Domínio & Evolução',  tier: 'Nível VI',   accent: '#c084fc', c1: '#f3e8ff', c2: '#a855f7', c3: '#581c87', lore: 'Evolução pessoal visível nos números, na mente e nos resultados.', congrats: '600 horas registradas! Sua evolução já é impossível de ignorar — tanto na mente quanto nos resultados concretos do seu trabalho.' },
    { hours: 700,  anim: 'inferno',    name: 'Força de Execução',   tier: 'Nível VII',  accent: '#fb7185', c1: '#ffe4e6', c2: '#f43f5e', c3: '#881337', lore: 'Produção implacável mesmo nos dias difíceis.', congrats: '700 horas de foco! Você provou que não depende de motivação passageira: você entrega no dia bom e no dia difícil. Isso é mentalidade de vencedor.' },
    { hours: 800,  anim: 'orbital',    name: 'Visão de Império',    tier: 'Nível VIII', accent: '#7dd3fc', c1: '#ffffff', c2: '#7dd3fc', c3: '#334155', lore: 'Mentalidade de escala, patrimônio e construção de longo prazo.', congrats: '800 horas! Você está construindo algo grande com paciência estratégica e execução diária. Grandes impérios nascem exatamente dessa consistência.' },
    { hours: 900,  anim: 'eclipse',    name: 'Elite Korhaven',      tier: 'Nível IX',   accent: '#f59e0b', c1: '#fef08a', c2: '#f59e0b', c3: '#27272a', lore: 'Entre o topo 1% em disciplina, foco e acúmulo de valor.', congrats: '900 horas — bem-vindo à Elite Korhaven! Falta apenas um último degrau para a marca histórica das 1000 horas. Feche essa jornada como lenda.' },
    { hours: 1000, anim: 'apex',       name: 'Legado 1000H',        tier: 'Ápice X',    accent: '#fde047', c1: '#fde047', c2: '#c084fc', c3: '#06b6d4', lore: 'Mil horas registradas de evolução, conhecimento e construção de riqueza.', congrats: 'HISTÓRICO! 1.000 HORAS DE FOCO REAL! Você dominou seu tempo, elevou sua mente e construiu um legado que pouquíssimos alcançam na vida. Respeito máximo.' }
  ],

  getSequentialProgress(tierIndex, currentHours) {
    const t = this.TIERS[tierIndex];
    const prevTarget = tierIndex === 0 ? 0 : this.TIERS[tierIndex - 1].hours;
    const stepSize = t.hours - prevTarget; // 100h por medalha
    const unlocked = currentHours >= t.hours;
    const inProgress = currentHours >= prevTarget && currentHours < t.hours;
    const waiting = currentHours < prevTarget;

    const stepEarned = unlocked
      ? stepSize
      : (inProgress ? Math.max(0, Math.round((currentHours - prevTarget) * 10) / 10) : 0);
    const pct = unlocked
      ? 100
      : (inProgress ? Math.min(99, Math.round((stepEarned / stepSize) * 100)) : 0);
    const remaining = unlocked
      ? 0
      : (inProgress ? Math.max(0, Math.round((t.hours - currentHours) * 10) / 10) : stepSize);

    return { unlocked, inProgress, waiting, prevTarget, stepSize, stepEarned, pct, remaining };
  },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  getBreakdown() {
    const sessions = (Store.timer && Store.timer.getSessions) ? Store.timer.getSessions() : [];
    const byCat = {};
    let totalMs = 0;
    sessions.forEach(s => {
      const dur = Number(s.duration) || 0;
      if (dur <= 0) return;
      totalMs += dur;
      const cat = String(s.category || 'Geral').trim() || 'Geral';
      byCat[cat] = (byCat[cat] || 0) + dur;
    });
    const categories = Object.entries(byCat)
      .map(([name, ms]) => ({ name, ms, hours: Math.round((ms / 3600000) * 10) / 10 }))
      .sort((a, b) => b.ms - a.ms);
    return {
      totalMs,
      totalHours: Math.round((totalMs / 3600000) * 10) / 10,
      categories
    };
  },

  getMedalArt(tierObj, unlocked = true, size = 96) {
    const src = `assets/medals/medal_${tierObj.hours}h.jpg`;
    return `
      <img src="${src}" alt="Medalha ${tierObj.hours}h — ${this._esc(tierObj.name)}"
           width="${size}" height="${size}" loading="lazy" decoding="async"
           class="kh-medal-img ${unlocked ? 'is-unlocked' : 'is-locked'}"
           style="width:${size}px;height:${size}px;">
    `;
  },

  getMedalSvg(tierObj, unlocked = true, size = 96) {
    return this.getMedalArt(tierObj, unlocked, size);
  },

  selectCategory(catKey) {
    this._selectedCat = catKey || '__all__';
    const mount = document.getElementById('kh-timer-awards-mount');
    if (mount) mount.innerHTML = this.renderGallerySection();
  },

  renderCompactBanner() {
    const bd = this.getBreakdown();
    const unlockedCount = this.TIERS.filter(t => bd.totalHours >= t.hours).length;
    const nextTier = this.TIERS.find(t => bd.totalHours < t.hours) || this.TIERS[this.TIERS.length - 1];
    const pct = Math.min(100, Math.round((bd.totalHours / nextTier.hours) * 100));
    const remaining = Math.max(0, Math.round((nextTier.hours - bd.totalHours) * 10) / 10);
    const topCat = bd.categories[0] ? `${bd.categories[0].name} (${bd.categories[0].hours}h)` : 'Foco Geral';

    return `
      <div class="kh-medal-banner" style="--medal-accent:${nextTier.accent};" onclick="Achievements.openMedalsTab()">
        <div class="kh-medal-banner-left">
          ${this.getMedalArt(nextTier, unlockedCount > 0, 56)}
          <div class="kh-medal-banner-info">
            <div class="kh-medals-kicker" style="margin-bottom:2px;">PRÓXIMA MEDALHA · ${unlockedCount}/10 CONQUISTADAS</div>
            <div class="kh-medal-banner-title">${nextTier.name} <span>(${nextTier.hours}h)</span></div>
            <div class="kh-medal-banner-sub">${bd.totalHours}h / ${nextTier.hours}h · Faltam ${remaining}h · Principal: ${this._esc(topCat)}</div>
          </div>
        </div>
        <div class="kh-medal-banner-right">
          <div class="kh-medal-banner-pct">${pct}%</div>
          <span class="btn btn-secondary sm">Sala de Medalhas →</span>
        </div>
      </div>
    `;
  },

  renderGallerySection() {
    const bd = this.getBreakdown();
    const sel = this._selectedCat || '__all__';
    const activeCatObj = sel === '__all__' ? null : bd.categories.find(c => c.name === sel);
    const currentHours = activeCatObj ? activeCatObj.hours : bd.totalHours;
    const topCat = bd.categories[0] ? `${bd.categories[0].name} (${bd.categories[0].hours}h)` : 'Foco Geral';

    const unlockedCount = this.TIERS.filter(t => currentHours >= t.hours).length;
    const nextTier = this.TIERS.find(t => currentHours < t.hours) || this.TIERS[this.TIERS.length - 1];
    const nextPct = Math.min(100, Math.round((currentHours / nextTier.hours) * 100));

    const catPills = [
      { key: '__all__', label: `Geral (${bd.totalHours}h)` },
      ...bd.categories.slice(0, 8).map(c => ({ key: c.name, label: `${c.name} (${c.hours}h)` }))
    ];

    return `
      <section class="kh-medals-section">
        <div class="kh-medals-head">
          <div>
            <div class="kh-medals-kicker">CONDECORAÇÕES DO CRONÔMETRO</div>
            <h2 class="kh-medals-title">Medalhas de Evolução · 100h a 1000h</h2>
          </div>
          <div class="kh-medals-summary">
            <span class="kh-studio-badge">${unlockedCount}/10 Desbloqueadas</span>
            <span class="kh-medals-next">Próxima: <strong>${nextTier.name} (${nextTier.hours}h)</strong> · ${nextPct}%</span>
          </div>
        </div>

        <!-- Filtro por Motivo / Categoria -->
        <div class="kh-medals-filters">
          ${catPills.map(p => `
            <button type="button" class="kh-medal-filter-btn ${sel === p.key ? 'active' : ''}" onclick="TimerAwards.selectCategory('${this._esc(p.key).replace(/'/g, "\\'")}')">
              ${this._esc(p.label)}
            </button>
          `).join('')}
        </div>

        <!-- Grid das 10 Medalhas com Progresso Sequencial (medalha por medalha) -->
        <div class="kh-medals-grid kh-medals-grid-rich">
          ${this.TIERS.map((t, idx) => {
            const p = this.getSequentialProgress(idx, currentHours);
            const motivoLabel = activeCatObj ? `${t.hours}h em ${activeCatObj.name}` : `Principal: ${topCat}`;
            const statusText = p.unlocked ? 'Conquistada' : (p.inProgress ? `${p.pct}% · Em andamento` : 'Bloqueada');
            const progressText = p.unlocked
              ? `${t.hours}h / ${t.hours}h`
              : (p.inProgress ? `${p.stepEarned}h / ${p.stepSize}h` : `0h / ${p.stepSize}h`);
            const rightText = p.unlocked
              ? 'Meta batida'
              : (p.inProgress ? `Faltam ${p.remaining}h` : `Libera após ${p.prevTarget}h`);
            return `
              <button type="button" class="kh-medal-card kh-medal-card-rich ${p.unlocked ? 'is-unlocked' : (p.inProgress ? 'is-active-tier' : 'is-locked')}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '${this._esc(sel).replace(/'/g, "\\'")}')">
                <div class="kh-medal-tier-row">
                  <span class="kh-medal-hours-pill">${t.tier} · ${t.hours}H</span>
                  <span class="kh-medal-status-pill ${p.unlocked ? 'ok' : (p.inProgress ? 'active' : '')}">${statusText}</span>
                </div>
                <div class="kh-medal-emblem-wrap">
                  ${this.getMedalArt(t, p.unlocked || p.inProgress, 118)}
                </div>
                <div class="kh-medal-name-lg">${t.name}</div>
                <p class="kh-medal-lore">${this._esc(t.lore || '')}</p>
                <div class="kh-medal-stats-box">
                  <div class="kh-medal-stats-row">
                    <strong>${progressText}</strong>
                    <span>${rightText}</span>
                  </div>
                  <div class="kh-medal-bar" style="height:6px;"><div class="kh-medal-bar-fill" style="width:${p.pct}%;"></div></div>
                  <div class="kh-medal-motivo">${this._esc(motivoLabel)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  },

  renderProfilePreview() {
    const bd = this.getBreakdown();
    const unlocked = this.TIERS.filter(t => bd.totalHours >= t.hours);
    const nextTiers = this.TIERS.filter(t => bd.totalHours < t.hours);
    // Mostra até 6 medalhas no perfil: as mais altas já conquistadas + as próximas metas
    const featured = [
      ...unlocked.slice(-3).reverse(),
      ...nextTiers.slice(0, Math.max(3, 6 - unlocked.slice(-3).length))
    ].slice(0, 6);

    const topCat = bd.categories[0] ? bd.categories[0].name : 'Foco';
    return {
      unlockedCount: unlocked.length,
      totalCount: this.TIERS.length,
      html: featured.map(t => {
        const idx = this.TIERS.findIndex(x => x.hours === t.hours);
        const p = this.getSequentialProgress(idx, bd.totalHours);
        return `
          <button type="button" class="kh-medal-card is-compact ${p.unlocked ? 'is-unlocked' : (p.inProgress ? 'is-active-tier' : 'is-locked')}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '__all__')">
            <div class="kh-medal-emblem-wrap">
              ${this.getMedalArt(t, p.unlocked || p.inProgress, 76)}
            </div>
            <div class="kh-medal-name">${t.name}</div>
            <div class="kh-medal-reason">${p.unlocked ? `${t.hours}h · ${this._esc(topCat)}` : (p.inProgress ? `${p.stepEarned}h / ${p.stepSize}h` : `Após ${p.prevTarget}h`)}</div>
            <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${p.pct}%;"></div></div>
          </button>
        `;
      }).join('')
    };
  },

  openDetail(hours, catKey = '__all__') {
    const existing = document.getElementById('kh-medal-detail-modal');
    if (existing) existing.remove();

    const tier = this.TIERS.find(t => t.hours === Number(hours)) || this.TIERS[0];
    const bd = this.getBreakdown();
    const activeCatObj = (catKey && catKey !== '__all__') ? bd.categories.find(c => c.name === catKey) : null;
    const curHours = activeCatObj ? activeCatObj.hours : bd.totalHours;
    const unlocked = curHours >= tier.hours;
    const pct = Math.min(100, Math.round((curHours / tier.hours) * 100));
    const remaining = Math.max(0, Math.round((tier.hours - curHours) * 10) / 10);
    const scopeLabel = activeCatObj ? `Motivo: ${tier.hours}h de ${activeCatObj.name}` : `Acumulado Geral (${tier.hours}h de foco)`;

    const modal = document.createElement('div');
    modal.id = 'kh-medal-detail-modal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '1150';
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width: 440px;">
        <div class="modal-header kh-studio-header">
          <div>
            <div class="kh-medals-kicker">${tier.tier} · ${tier.hours} HORAS</div>
            <h3 class="modal-title">${tier.name}</h3>
          </div>
          <button class="modal-close" onclick="document.getElementById('kh-medal-detail-modal')?.remove()" aria-label="Fechar">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body kh-studio-body" style="align-items:center;text-align:center;">
          <div class="kh-medal-hero-ring" style="--medal-accent:${tier.accent};">
            ${this.getMedalArt(tier, true, 184)}
          </div>
          <div style="font-size:0.84rem;font-weight:700;color:${unlocked ? tier.accent : '#a1a1aa'};">
            ${unlocked ? 'Medalha Desbloqueada' : `Faltam ${remaining}h para desbloquear (${pct}%)`}
          </div>
          <div style="font-size:0.76rem;color:#94a3b8;margin-top:-6px;">${this._esc(scopeLabel)}</div>
          ${tier.lore ? `<div style="font-size:0.74rem;color:#a1a1aa;max-width:340px;line-height:1.4;">${this._esc(tier.lore)}</div>` : ''}

          <div class="kh-studio-card kh-studio-stack" style="width:100%;text-align:left;margin-top:6px;">
            <div class="kh-studio-section-head">
              <span>Origem das Horas (Motivo)</span>
              <span style="color:#a1a1aa;font-variant-numeric:tabular-nums;">${bd.totalHours}h total</span>
            </div>
            ${bd.categories.length > 0 ? bd.categories.slice(0, 6).map(c => {
              const catPct = Math.min(100, Math.round((c.hours / tier.hours) * 100));
              const catUnlocked = c.hours >= tier.hours;
              return `
                <div style="display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;font-size:0.75rem;">
                    <span style="color:#e4e4e7;font-weight:600;">${this._esc(c.name)} ${catUnlocked ? `<span class="kh-studio-badge" style="margin-left:4px;">${tier.hours}h ok</span>` : ''}</span>
                    <span style="color:#94a3b8;font-variant-numeric:tabular-nums;">${c.hours}h / ${tier.hours}h</span>
                  </div>
                  <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${catPct}%;background:${catUnlocked ? tier.accent : '#8b5cf6'};"></div></div>
                </div>
              `;
            }).join('') : `<div class="kh-studio-hint">Registre sessões no cronômetro selecionando uma categoria (Estudo, Trabalho, etc.) para ver o detalhamento aqui.</div>`}
          </div>
        </div>
        <div class="modal-footer kh-studio-footer" style="justify-content:space-between !important;">
          <button type="button" class="btn btn-secondary sm" onclick="document.getElementById('kh-medal-detail-modal')?.remove(); TimerAwards.showCelebration(${tier.hours}, '${this._esc(activeCatObj ? activeCatObj.name : '').replace(/'/g, "\\'")}');">Ver Cena de Prêmio</button>
          <button type="button" class="btn btn-primary sm" onclick="document.getElementById('kh-medal-detail-modal')?.remove()">Fechar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);
  },

  checkAndCelebrate() {
    const bd = this.getBreakdown();
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('korhaven_celebrated_medals') || '[]') || []; } catch (e) {}

    // Verifica medalha geral recém-conquistada
    const newlyUnlocked = this.TIERS.filter(t => bd.totalHours >= t.hours && !seen.includes(`all_${t.hours}`));
    if (newlyUnlocked.length > 0) {
      const top = newlyUnlocked[newlyUnlocked.length - 1];
      newlyUnlocked.forEach(t => seen.push(`all_${t.hours}`));
      try { localStorage.setItem('korhaven_celebrated_medals', JSON.stringify(seen)); } catch (e) {}
      const topCat = bd.categories[0] ? bd.categories[0].name : '';
      this.showCelebration(top.hours, topCat);
      return;
    }

    // Verifica medalha por categoria específica recém-conquistada
    for (const cat of bd.categories) {
      const catNew = this.TIERS.filter(t => cat.hours >= t.hours && !seen.includes(`${cat.name}_${t.hours}`));
      if (catNew.length > 0) {
        const top = catNew[catNew.length - 1];
        catNew.forEach(t => seen.push(`${cat.name}_${t.hours}`));
        try { localStorage.setItem('korhaven_celebrated_medals', JSON.stringify(seen)); } catch (e) {}
        this.showCelebration(top.hours, cat.name);
        return;
      }
    }
  },

  _playVictoryChime(tier) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const idx = Math.max(0, this.TIERS.findIndex(t => t.hours === (tier?.hours || 100)));
      // Cada nível sobe a tonalidade e riqueza harmônica
      const baseRoots = [220, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25];
      const root = baseRoots[idx % baseRoots.length];

      // Sub-bass impacto
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(54, now);
      sub.frequency.exponentialRampToValueAtTime(108, now + 0.36);
      sub.frequency.exponentialRampToValueAtTime(46, now + 1.4);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.exponentialRampToValueAtTime(0.15, now + 0.32);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.6);

      // Acorde signature (1000h ganha 6 notas épicas)
      const ratios = idx === 9 ? [1, 1.25, 1.5, 1.875, 2, 2.5] : [1, 1.25, 1.5, 2];
      ratios.forEach((r, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        const t0 = now + 0.30 + i * 0.055;
        osc.frequency.setValueAtTime(root * r, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.065 : 0.042, t0 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 1.95);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 2700);
    } catch (e) {}
  },

  showCelebration(hours, categoryName = '') {
    const existing = document.getElementById('kh-medal-celebration');
    if (existing) existing.remove();

    const tier = this.TIERS.find(t => t.hours === Number(hours)) || this.TIERS[0];
    const animMode = tier.anim || 'forge';
    const userName = (Store.settings && Store.settings.get) ? (Store.settings.get().userName || 'Campeão') : 'Campeão';
    const firstName = String(userName).trim().split(/\s+/)[0] || 'Campeão';
    const reasonText = categoryName ? `Foco em ${categoryName}` : 'Marco de Evolução no Cronômetro';

    const overlay = document.createElement('div');
    overlay.id = 'kh-medal-celebration';
    overlay.className = `kh-cine-overlay kh-anim-${animMode}`;
    overlay.style.setProperty('--medal-accent', tier.accent);
    overlay.style.setProperty('--medal-c1', tier.c1);
    overlay.style.setProperty('--medal-c2', tier.c2);
    overlay.innerHTML = `
      <canvas id="kh-celeb-confetti" class="kh-cine-canvas"></canvas>
      <div class="kh-cine-letterbox top"></div>
      <div class="kh-cine-letterbox bottom"></div>
      <div class="kh-cine-vignette"></div>

      <!-- Efeitos de assinatura únicos por tier -->
      <div class="kh-cine-flare"></div>
      <div class="kh-cine-slash s-a"></div>
      <div class="kh-cine-slash s-b"></div>
      <div class="kh-cine-shockwave s1"></div>
      <div class="kh-cine-shockwave s2"></div>
      <div class="kh-cine-shockwave s3"></div>

      <div class="kh-cine-content">
        <div class="kh-cine-congrats-hero">PARABÉNS, ${this._esc(firstName.toUpperCase())}!</div>
        <div class="kh-cine-kicker">CONQUISTA DESBLOQUEADA · ${tier.tier.toUpperCase()}</div>

        <div class="kh-cine-emblem-stage">
          <div class="kh-cine-aura"></div>
          <div class="kh-cine-orbit o1"></div>
          <div class="kh-cine-orbit o2"></div>
          <div class="kh-cine-medal-3d">
            <img src="assets/medals/medal_${tier.hours}h.jpg"
                 alt="Medalha ${tier.hours}h — ${this._esc(tier.name)}"
                 class="kh-cine-medal-img">
            <div class="kh-cine-sheen"></div>
          </div>
        </div>

        <!-- Monumento de Horas em Destaque (conta rapidamente de 0 até a marca) -->
        <div class="kh-cine-hours-monument">
          <span class="kh-cine-hours-num" id="kh-cine-hours-counter">0</span>
          <span class="kh-cine-hours-unit">HORAS</span>
        </div>

        <h1 class="kh-cine-title">${tier.name}</h1>
        <div class="kh-cine-reason">${this._esc(reasonText)}</div>
        <div class="kh-cine-divider"></div>
        <p class="kh-cine-msg">${this._esc(tier.congrats || tier.lore)}</p>

        <div class="kh-cine-actions">
          <button type="button" class="kh-cine-cta" onclick="TimerAwards.closeCelebration()">
            <span>Continuar Evoluindo</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    this._onEscCeleb = (e) => { if (e.key === 'Escape') this.closeCelebration(); };
    window.addEventListener('keydown', this._onEscCeleb);
    requestAnimationFrame(() => overlay.classList.add('active'));
    this._playVictoryChime(tier);
    this._animateHoursCounter(tier.hours);
    this._launchConfettiBurst(tier);
  },

  _animateHoursCounter(targetHours) {
    const el = document.getElementById('kh-cine-hours-counter');
    if (!el) return;
    const start = performance.now() + 360;
    const duration = 950;
    const step = (now) => {
      if (!document.getElementById('kh-cine-hours-counter')) return;
      if (now < start) { requestAnimationFrame(step); return; }
      const t = Math.min(1, (now - start) / duration);
      // Ease out expo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      el.textContent = Math.round(eased * targetHours);
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = String(targetHours);
    };
    requestAnimationFrame(step);
  },

  closeCelebration() {
    if (this._onEscCeleb) {
      window.removeEventListener('keydown', this._onEscCeleb);
      this._onEscCeleb = null;
    }
    const el = document.getElementById('kh-medal-celebration');
    if (el) {
      el.classList.remove('active');
      setTimeout(() => el.remove(), 320);
    }
  },

  _launchConfettiBurst(tier) {
    const canvas = document.getElementById('kh-celeb-confetti');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const isMobile = window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.2 : 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mode = tier.anim || 'forge';
    const count = isMobile ? 26 : 46;
    const colors = mode === 'apex'
      ? ['#fde047', '#c084fc', '#22d3ee', '#ffffff']
      : [tier.c1, tier.accent, '#ffffff'];
    const cx = w * 0.5;
    const cy = h * 0.40;
    const parts = [];

    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const sp = 2.2 + Math.random() * 6.2;
      if (mode === 'vault' || mode === 'inferno') {
        // Raios / brasas subindo com força de baixo
        parts.push({
          x: cx + (Math.random() - 0.5) * (isMobile ? 220 : 420),
          y: h * (0.65 + Math.random() * 0.35),
          vx: (Math.random() - 0.5) * 0.9,
          vy: -(3.2 + Math.random() * 4.8),
          r: 1.4 + Math.random() * 2.4,
          color: colors[i % colors.length],
          maxLife: 1900 + Math.random() * 1400
        });
      } else if (mode === 'vortex' || mode === 'orbital') {
        // Partículas em espiral orbital convergindo e expandindo
        parts.push({
          angle: a,
          radius: 18 + Math.random() * 40,
          vRadius: 1.8 + Math.random() * 2.8,
          vAngle: (mode === 'vortex' ? 0.065 : 0.035) * (i % 2 === 0 ? 1 : -1),
          r: 1.3 + Math.random() * 2.2,
          color: colors[i % colors.length],
          maxLife: 2100 + Math.random() * 1100,
          orbital: true
        });
      } else {
        // Explosão radial cinematográfica (forge, slash, prism, crown-drop, eclipse, apex)
        parts.push({
          x: cx, y: cy,
          vx: Math.cos(a) * sp * (mode === 'slash' ? 1.5 : 1),
          vy: Math.sin(a) * sp * (mode === 'slash' ? 0.45 : 1) + (mode === 'forge' ? -1.4 : 0),
          gravity: mode === 'forge' || mode === 'crown-drop' ? 0.11 : 0.01,
          r: 1.3 + Math.random() * 2.5,
          color: colors[i % colors.length],
          maxLife: 1600 + Math.random() * 1300
        });
      }
    }

    const start = performance.now();
    const tick = (now) => {
      if (!document.getElementById('kh-celeb-confetti')) return;
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);

      if (elapsed >= 280) {
        const t = elapsed - 280;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (t > p.maxLife) continue;
          const alpha = Math.max(0, 1 - t / p.maxLife);
          ctx.globalAlpha = alpha * 0.92;
          ctx.fillStyle = p.color;
          if (p.orbital) {
            p.angle += p.vAngle;
            p.radius += p.vRadius;
            p.vRadius *= 0.985;
            const px = cx + Math.cos(p.angle) * p.radius;
            const py = cy + Math.sin(p.angle) * p.radius * 0.72;
            ctx.beginPath();
            ctx.arc(px, py, p.r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += (p.gravity || 0);
            p.vx *= 0.98;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
      // Para automaticamente após 4.2s para 0% de uso de CPU/GPU em repouso
      if (elapsed < 4200) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    requestAnimationFrame(tick);
  }
};
