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

        <!-- Galeria de Medalhas do Cronômetro (100h -> 1000h) -->
        <div id="kh-timer-awards-mount">${typeof TimerAwards !== 'undefined' ? TimerAwards.renderGallerySection() : ''}</div>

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
    { hours: 100,  name: 'Bronze Forjado',    tier: 'Tier I',    accent: '#e09145', c1: '#ffd4a8', c2: '#cd7f32', c3: '#7c4314', shape: 'octagon' },
    { hours: 200,  name: 'Aço Escovado',      tier: 'Tier II',   accent: '#cbd5e1', c1: '#ffffff', c2: '#94a3b8', c3: '#475569', shape: 'shield' },
    { hours: 300,  name: 'Safira Elétrica',   tier: 'Tier III',  accent: '#38bdf8', c1: '#e0f2fe', c2: '#38bdf8', c3: '#1d4ed8', shape: 'hex' },
    { hours: 400,  name: 'Esmeralda Real',    tier: 'Tier IV',   accent: '#34d399', c1: '#d1fae5', c2: '#10b981', c3: '#065f46', shape: 'diamond' },
    { hours: 500,  name: 'Ouro Soberano',     tier: 'Tier V',    accent: '#fbbf24', c1: '#fef9c3', c2: '#eab308', c3: '#854d0e', shape: 'laurel' },
    { hours: 600,  name: 'Ametista Imperial', tier: 'Tier VI',   accent: '#c084fc', c1: '#f3e8ff', c2: '#a855f7', c3: '#581c87', shape: 'crest' },
    { hours: 700,  name: 'Rubi Carmesim',     tier: 'Tier VII',  accent: '#fb7185', c1: '#ffe4e6', c2: '#f43f5e', c3: '#881337', shape: 'winged' },
    { hours: 800,  name: 'Platina Orbital',   tier: 'Tier VIII', accent: '#7dd3fc', c1: '#ffffff', c2: '#7dd3fc', c3: '#334155', shape: 'orbital' },
    { hours: 900,  name: 'Obsidiana Solar',   tier: 'Tier IX',   accent: '#f59e0b', c1: '#fef08a', c2: '#f59e0b', c3: '#27272a', shape: 'star8' },
    { hours: 1000, name: 'Coroa Eterna',      tier: 'Apex X',    accent: '#fde047', c1: '#fde047', c2: '#c084fc', c3: '#06b6d4', shape: 'apex' }
  ],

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

  getMedalSvg(tierObj, unlocked = true, size = 76, uidPrefix = 'm') {
    const gId = `${uidPrefix}_g_${tierObj.hours}`;
    const cId = `${uidPrefix}_c_${tierObj.hours}`;
    // Sempre renderiza o gradiente metálico real para os detalhes ficarem nítidos e atraentes;
    // medalhas conquistadas ganham brilho total + aura luminosa via CSS (.is-unlocked)
    const rim = `url(#${gId})`;
    const strokeHi = tierObj.c1;
    const coreStroke = tierObj.accent;
    const numColor = unlocked ? '#ffffff' : tierObj.c1;

    const shapes = {
      octagon: {
        outer: `<polygon points="32,8 68,8 92,32 92,68 68,92 32,92 8,68 8,32" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<polygon points="35,15 65,15 85,35 85,65 65,85 35,85 15,65 15,35" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.45" stroke-width="1.2"/>`,
        motif: `<circle cx="50" cy="40" r="10" fill="none" stroke="${rim}" stroke-width="2.6"/><polyline points="50,34 50,40 55,43" fill="none" stroke="${rim}" stroke-width="2.4" stroke-linecap="round"/>`
      },
      shield: {
        outer: `<path d="M50 7 L87 20 V50 C87 72 68 86 50 94 C32 86 13 72 13 50 V20 Z" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<path d="M50 14 L80 25 V50 C80 68 64 80 50 86 C36 80 20 68 20 50 V25 Z" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.45" stroke-width="1.2"/>`,
        motif: `<polyline points="35,44 50,31 65,44" fill="none" stroke="${rim}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><polyline points="35,54 50,41 65,54" fill="none" stroke="${rim}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
      },
      hex: {
        outer: `<polygon points="50,6 88,28 88,72 50,94 12,72 12,28" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<polygon points="50,14 81,32 81,68 50,86 19,68 19,32" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.5" stroke-width="1.2"/>`,
        motif: `<polygon points="50,25 63,40 50,55 37,40" fill="none" stroke="${rim}" stroke-width="2.5"/><polygon points="50,32 56,40 50,48 44,40" fill="${rim}"/>`
      },
      diamond: {
        outer: `<polygon points="50,5 94,50 50,95 6,50" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<polygon points="50,14 85,50 50,86 15,50" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.5" stroke-width="1.2"/>`,
        motif: `<path d="M50 24 L54 36 L66 40 L54 44 L50 56 L46 44 L34 40 L46 36 Z" fill="${rim}"/>`
      },
      laurel: {
        outer: `<circle cx="50" cy="50" r="43" fill="${rim}" stroke="${strokeHi}" stroke-width="2"/>`,
        inner: `<circle cx="50" cy="50" r="35" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.55" stroke-width="1.3"/><path d="M23 64 C16 50 19 34 30 25" fill="none" stroke="${rim}" stroke-width="2.4" stroke-linecap="round"/><path d="M77 64 C84 50 81 34 70 25" fill="none" stroke="${rim}" stroke-width="2.4" stroke-linecap="round"/>`,
        motif: `<polygon points="50,24 54.5,35 66,35.5 57,43 60,54 50,47.5 40,54 43,43 34,35.5 45.5,35" fill="${rim}"/>`
      },
      crest: {
        outer: `<path d="M50 5 L86 16 L90 54 L50 95 L10 54 L14 16 Z" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<path d="M50 13 L79 22 L82 52 L50 86 L18 52 L21 22 Z" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.55" stroke-width="1.2"/>`,
        motif: `<polygon points="50,24 64,37 58,53 42,53 36,37" fill="none" stroke="${rim}" stroke-width="2.4"/><line x1="50" y1="24" x2="50" y2="53" stroke="${rim}" stroke-width="1.6"/>`
      },
      winged: {
        outer: `<path d="M10 34 L28 24 L50 8 L72 24 L90 34 L82 64 L50 94 L18 64 Z" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<path d="M18 37 L32 29 L50 16 L68 29 L82 37 L75 61 L50 85 L25 61 Z" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.55" stroke-width="1.2"/>`,
        motif: `<path d="M50 24 C57 33 61 38 61 45 C61 52 56 56 50 56 C44 56 39 52 39 45 C39 40 42 36 45 33 C45 38 48 40 50 38 C52 35 50 29 50 24 Z" fill="${rim}"/>`
      },
      orbital: {
        outer: `<circle cx="50" cy="50" r="42" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<circle cx="50" cy="50" r="34" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.55" stroke-width="1.2"/>`,
        motif: `<ellipse cx="50" cy="40" rx="22" ry="8" transform="rotate(-22 50 40)" fill="none" stroke="${rim}" stroke-width="2.2"/><circle cx="50" cy="40" r="8" fill="${rim}"/>`
      },
      star8: {
        outer: `<polygon points="50,4 61,24 83,17 76,39 96,50 76,61 83,83 61,76 50,96 39,76 17,83 24,61 4,50 24,39 17,17 39,24" fill="${rim}" stroke="${strokeHi}" stroke-width="1.5"/>`,
        inner: `<circle cx="50" cy="50" r="30" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.7" stroke-width="1.6"/>`,
        motif: `<circle cx="50" cy="40" r="9" fill="none" stroke="${rim}" stroke-width="2.6"/><circle cx="50" cy="40" r="3.5" fill="${rim}"/>`
      },
      apex: {
        outer: `<path d="M50 4 L66 16 L90 14 L84 40 L96 58 L74 74 L50 96 L26 74 L4 58 L16 40 L10 14 L34 16 Z" fill="${rim}" stroke="${strokeHi}" stroke-width="1.8"/>`,
        inner: `<polygon points="50,14 78,28 82,56 50,86 18,56 22,28" fill="url(#${cId})" stroke="${coreStroke}" stroke-opacity="0.75" stroke-width="1.5"/>`,
        motif: `<path d="M32 48 L36 31 L45 40 L50 27 L55 40 L64 31 L68 48 Z" fill="${rim}"/><rect x="33" y="50" width="34" height="3.5" rx="1.7" fill="${rim}"/>`
      }
    };

    const s = shapes[tierObj.shape] || shapes.hex;
    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" class="kh-medal-svg ${unlocked ? 'is-unlocked' : 'is-locked'}" aria-hidden="true">
        <defs>
          <linearGradient id="${gId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${tierObj.c1}"/>
            <stop offset="45%" stop-color="${tierObj.c2}"/>
            <stop offset="75%" stop-color="${tierObj.c1}"/>
            <stop offset="100%" stop-color="${tierObj.c3}"/>
          </linearGradient>
          <radialGradient id="${cId}" cx="50%" cy="32%" r="72%">
            <stop offset="0%" stop-color="${unlocked ? '#252636' : '#181922'}"/>
            <stop offset="100%" stop-color="#0b0b11"/>
          </radialGradient>
        </defs>
        ${s.outer}
        ${s.inner}
        ${s.motif}
        <text x="50" y="74" text-anchor="middle" fill="${numColor}" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="800" letter-spacing="0.4">${tierObj.hours}H</text>
      </svg>
    `;
  },

  selectCategory(catKey) {
    this._selectedCat = catKey || '__all__';
    const mount = document.getElementById('kh-timer-awards-mount');
    if (mount) mount.innerHTML = this.renderGallerySection();
  },

  renderGallerySection() {
    const bd = this.getBreakdown();
    const sel = this._selectedCat || '__all__';
    const activeCatObj = sel === '__all__' ? null : bd.categories.find(c => c.name === sel);
    const currentHours = activeCatObj ? activeCatObj.hours : bd.totalHours;
    const reasonPrefix = activeCatObj ? activeCatObj.name : (bd.categories[0] ? bd.categories[0].name : 'Foco Geral');

    const unlockedCount = this.TIERS.filter(t => currentHours >= t.hours).length;
    const nextTier = this.TIERS.find(t => currentHours < t.hours) || this.TIERS[this.TIERS.length - 1];
    const nextPct = Math.min(100, Math.round((currentHours / nextTier.hours) * 100));

    // Conta medalhas conquistadas por cada categoria para mostrar badge no filtro
    const catPills = [
      { key: '__all__', label: `Geral (${bd.totalHours}h)` },
      ...bd.categories.slice(0, 8).map(c => ({ key: c.name, label: `${c.name} (${c.hours}h)` }))
    ];

    return `
      <section class="kh-medals-section">
        <div class="kh-medals-head">
          <div>
            <div class="kh-medals-kicker">CONDECORAÇÕES DO CRONÔMETRO</div>
            <h2 class="kh-medals-title">Galeria de Medalhas · 100h a 1000h</h2>
          </div>
          <div class="kh-medals-summary">
            <span class="kh-studio-badge">${unlockedCount}/10 Desbloqueadas</span>
            <span class="kh-medals-next">Próxima: <strong>${nextTier.hours}h</strong> (${nextPct}%)</span>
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

        <!-- Grid das 10 Medalhas Exclusivas -->
        <div class="kh-medals-grid">
          ${this.TIERS.map(t => {
            const unlocked = currentHours >= t.hours;
            const pct = Math.min(100, Math.round((currentHours / t.hours) * 100));
            const reasonText = activeCatObj
              ? `${t.hours}h de ${activeCatObj.name}`
              : (unlocked ? `Principal: ${reasonPrefix}` : `${currentHours}h / ${t.hours}h`);
            return `
              <button type="button" class="kh-medal-card ${unlocked ? 'is-unlocked' : 'is-locked'}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '${this._esc(sel).replace(/'/g, "\\'")}')">
                <div class="kh-medal-tier-row">
                  <span>${t.tier}</span>
                  <span>${unlocked ? 'Conquistada' : `${pct}%`}</span>
                </div>
                <div class="kh-medal-emblem-wrap">
                  ${this.getMedalSvg(t, unlocked, 76, 'gal')}
                </div>
                <div class="kh-medal-name">${t.name}</div>
                <div class="kh-medal-reason">${this._esc(reasonText)}</div>
                <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${pct}%;"></div></div>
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
        const isUnlocked = bd.totalHours >= t.hours;
        const pct = Math.min(100, Math.round((bd.totalHours / t.hours) * 100));
        return `
          <button type="button" class="kh-medal-card is-compact ${isUnlocked ? 'is-unlocked' : 'is-locked'}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '__all__')">
            <div class="kh-medal-emblem-wrap">
              ${this.getMedalSvg(t, isUnlocked, 58, 'prof')}
            </div>
            <div class="kh-medal-name">${t.name}</div>
            <div class="kh-medal-reason">${isUnlocked ? `${t.hours}h · ${this._esc(topCat)}` : `${bd.totalHours}h / ${t.hours}h`}</div>
            <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${pct}%;"></div></div>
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
            ${this.getMedalSvg(tier, true, 138, 'det')}
          </div>
          <div style="font-size:0.84rem;font-weight:700;color:${unlocked ? tier.accent : '#a1a1aa'};">
            ${unlocked ? 'Medalha Desbloqueada' : `Faltam ${remaining}h para desbloquear (${pct}%)`}
          </div>
          <div style="font-size:0.76rem;color:#94a3b8;margin-top:-6px;">${this._esc(scopeLabel)}</div>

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
        <div class="modal-footer kh-studio-footer" style="justify-content:flex-end !important;">
          <button type="button" class="btn btn-primary sm" onclick="document.getElementById('kh-medal-detail-modal')?.remove()">Fechar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);
  }
};
