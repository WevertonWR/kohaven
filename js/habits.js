/* ============================================
   KORHAVEN — Habits Module
   ============================================ */

const Habits = {
  _view: 'tracker', // tracker, heatmap

  render() {
    const habits = Store.habits.getAll();
    const today = Utils.today();

    // Month dates
    const monthDates = [];
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    for (let i = 1; i <= daysInMonth; i++) {
      const monthStr = String(currentMonth + 1).padStart(2, '0');
      const dayStr = String(i).padStart(2, '0');
      monthDates.push(`${currentYear}-${monthStr}-${dayStr}`);
    }

    const currentDayOfWeek = new Date().getDay();
    
    const todayHabits = habits.filter(h => {
      if (h.frequency === 'specific' && Array.isArray(h.specificDays)) {
        return h.specificDays.includes(currentDayOfWeek);
      }
      return true;
    });

    const todayChecked = todayHabits.filter(h => h.checks && h.checks[today]).length;
    const todayRate = todayHabits.length > 0 ? Math.round((todayChecked / todayHabits.length) * 100) : 0;

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Hábitos</h1>
            <p class="page-subtitle">Construa consistência um dia de cada vez</p>
          </div>
          <div class="page-header-right">
            <div class="tabs">
              <div class="tab-item ${this._view === 'tracker' ? 'active' : ''}" onclick="Habits.setView('tracker')">Tracker</div>
              <div class="tab-item ${this._view === 'heatmap' ? 'active' : ''}" onclick="Habits.setView('heatmap')">Gráfico</div>
            </div>
            <button class="btn btn-primary" onclick="Habits.openModal()">
              ${Utils.icon('plus')} Novo Hábito
            </button>
          </div>
        </div>

        <!-- Unified Telemetry Strip + Weekly Evolution Chart -->
        <div class="kh-telemetry-bar stagger" style="margin-bottom: var(--space-5);">
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Hoje</span>${Utils.icon('habits')}</div>
            <div class="kh-telemetry-val" style="color: ${todayRate >= 80 ? 'var(--success)' : 'var(--text-primary)'};">${todayRate}%</div>
            <div class="kh-telemetry-sub">${todayChecked} de ${todayHabits.length} concluídos</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Ativos</span>${Utils.icon('flame')}</div>
            <div class="kh-telemetry-val">${habits.length}</div>
            <div class="kh-telemetry-sub">Hábitos monitorados</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Melhor Streak</span>${Utils.icon('zap')}</div>
            <div class="kh-telemetry-val" style="color: #fbbf24;">${this._getBestStreak(habits)} dias</div>
            <div class="kh-telemetry-sub">Sequência máxima</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Mês</span>${Utils.icon('barChart')}</div>
            <div class="kh-telemetry-val" style="color: var(--accent-hover);">${this._getWeeklyRate(habits, monthDates)}%</div>
            <div class="kh-telemetry-sub">Taxa mensal</div>
          </div>
        </div>

        ${(() => {
          if (habits.length === 0) return '';
          const calcDayPct = (daysAgo) => {
            const d = new Date();
            d.setDate(d.getDate() - daysAgo);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const dayName = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getDay()];
            const activeOnDay = habits.filter(h => Store.habits._isHabitActiveOnDate ? Store.habits._isHabitActiveOnDate(h, iso) : true);
            const doneOnDay = activeOnDay.filter(h => h.checks && h.checks[iso]).length;
            const pct = activeOnDay.length > 0 ? Math.round((doneOnDay / activeOnDay.length) * 100) : 0;
            return { dayName, pct, doneOnDay, total: activeOnDay.length, isToday: daysAgo === 0 };
          };
          const last7 = Array.from({ length: 7 }, (_, i) => calcDayPct(6 - i));
          const prev7 = Array.from({ length: 7 }, (_, i) => calcDayPct(13 - i));
          const avgNow = Math.round(last7.reduce((s, d) => s + d.pct, 0) / 7);
          const avgPrev = Math.round(prev7.reduce((s, d) => s + d.pct, 0) / 7);
          const diff = avgNow - avgPrev;
          const diffLabel = diff > 0 ? `+${diff}% vs semana passada` : diff < 0 ? `${diff}% vs semana passada` : 'Ritmo estável vs semana passada';
          const diffColor = diff > 0 ? '#34d399' : diff < 0 ? '#fca5a5' : '#cbd5e1';

          const sessions = Store.timer ? Store.timer.getSessions() : [];
          const habitTimes = habits.map(h => {
            const hLow = String(h.name || '').toLowerCase();
            const ms = sessions
              .filter(s => (s.habitId && s.habitId === h.id) || (s.category && s.category.toLowerCase() === hLow) || (s.name && s.name.toLowerCase().includes(hLow)))
              .reduce((sum, s) => sum + (s.duration || 0), 0);
            return { name: h.name, ms };
          }).filter(x => x.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 3);

          return `
            <div class="kh-hero-panel" style="padding: var(--space-4) var(--space-5); margin-bottom: var(--space-6);">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted);">Evolução vs Seu Eu do Passado</span>
                <span style="font-size: 0.74rem; color: ${diffColor}; font-weight: 700; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08);">${diffLabel}</span>
              </div>
              <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; align-items: end; height: 84px;">
                ${last7.map(d => `
                  <div style="display: flex; flex-direction: column; align-items: center; gap: 5px; height: 100%; justify-content: flex-end;">
                    <span style="font-size: 0.65rem; color: ${d.isToday ? '#e9d5ff' : 'var(--text-muted)'}; font-variant-numeric: tabular-nums;">${d.pct}%</span>
                    <div style="width: 100%; max-width: 26px; height: 48px; background: rgba(255,255,255,0.05); border-radius: 7px; overflow: hidden; display: flex; align-items: flex-end; border: 1px solid ${d.isToday ? 'rgba(168,85,247,0.45)' : 'rgba(255,255,255,0.05)'};">
                      <div style="width: 100%; height: ${Math.max(6, d.pct)}%; background: ${d.pct >= 80 ? 'linear-gradient(180deg, #34d399, #059669)' : 'linear-gradient(180deg, #a855f7, #6d28d9)'}; border-radius: 5px; transition: height 0.4s ease;"></div>
                    </div>
                    <span style="font-size: 0.68rem; font-weight: ${d.isToday ? '700' : '500'}; color: ${d.isToday ? '#ffffff' : 'var(--text-muted)'};">${d.dayName}</span>
                  </div>
                `).join('')}
              </div>
              ${habitTimes.length > 0 ? `
                <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.06); display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
                  <span style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">Tempo dedicado:</span>
                  ${habitTimes.map(ht => `<span class="kh-chip" style="padding: 3px 9px; font-size: 0.7rem;">${ht.name}: <strong>${Utils.formatHours(ht.ms)}</strong></span>`).join('')}
                </div>
              ` : ''}
            </div>
          `;
        })()}

        ${this._view === 'tracker' ? this._renderTracker(habits, monthDates) : this._renderHeatmap(habits)}
      </div>

      <!-- Modal -->
      <div class="modal-overlay" id="habit-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6z"/></svg>
              </span>
              <h3 class="modal-title" id="habit-modal-title">Novo Hábito</h3>
            </div>
            <button class="modal-close" onclick="Habits.closeModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="habit-edit-id" value="">
            <input type="hidden" id="habit-category" value="saúde">
            <input type="hidden" id="habit-type" value="do">
            <input type="hidden" id="habit-frequency" value="daily">

            <div class="form-group">
              <label class="form-label">Nome do Hábito</label>
              <input type="text" class="form-input" id="habit-name" placeholder="Ex: Treinar jiu-jítsu, Ler 15 min...">
            </div>

            <div class="form-group">
              <label class="form-label">Categoria</label>
              <div class="kh-chip-row" id="habit-category-chips">
                ${[
                  { id: 'saúde', label: 'Saúde' },
                  { id: 'higiene', label: 'Higiene' },
                  { id: 'produtividade', label: 'Produtividade' },
                  { id: 'mente', label: 'Mente' },
                  { id: 'finanças', label: 'Finanças' },
                  { id: 'outro', label: 'Outro' }
                ].map((c, i) => `
                  <button type="button" class="kh-chip habit-cat-chip ${i === 0 ? 'active' : ''}" data-val="${c.id}" onclick="Habits.selectOption('habit-category', '${c.id}', '${c.label}')">${c.label}</button>
                `).join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Modo do Hábito</label>
              <div class="kh-choice-grid" id="habit-type-cards">
                <button type="button" class="kh-choice-card habit-type-card active" data-val="do" onclick="Habits.selectOption('habit-type', 'do', 'Fazer')">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                  <span>Fazer</span>
                </button>
                <button type="button" class="kh-choice-card habit-type-card" data-val="dont" onclick="Habits.selectOption('habit-type', 'dont', 'Evitar')">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                  <span>Evitar</span>
                </button>
                <button type="button" class="kh-choice-card habit-type-card" data-val="time" onclick="Habits.selectOption('habit-type', 'time', 'Por Tempo')">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                  <span>Por Tempo</span>
                </button>
              </div>
            </div>

            <!-- New field for duration -->
            <div class="form-group" id="habit-duration-group" style="display: none;">
              <label class="form-label">Meta de Tempo Diário (Minutos)</label>
              <input type="number" class="form-input" id="habit-duration-target" placeholder="Ex: 30" min="1">
              <div class="form-hint">O hábito será concluído automaticamente quando o cronômetro atingir essa meta.</div>
            </div>

            <div class="form-group">
              <label class="form-label">Frequência</label>
              <div class="kh-chip-row" id="habit-freq-chips">
                ${[
                  { id: 'daily', label: 'Diário' },
                  { id: 'specific', label: 'Dias Específicos' },
                  { id: 'weekly', label: 'Semanal' },
                  { id: 'monthly', label: 'Mensal' }
                ].map((f, i) => `
                  <button type="button" class="kh-chip habit-freq-chip ${i === 0 ? 'active' : ''}" data-val="${f.id}" onclick="Habits.selectOption('habit-frequency', '${f.id}', '${f.label}')">${f.label}</button>
                `).join('')}
              </div>
            </div>
            
            <div class="form-group" id="habit-specific-days" style="display: none; margin-top: var(--space-3);">
              <label class="form-label">Selecione os dias</label>
              <div style="display: flex; gap: var(--space-2); flex-wrap: wrap;">
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="0" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Dom</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="1" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Seg</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="2" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Ter</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="3" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Qua</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="4" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Qui</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="5" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Sex</label>
                <label class="tag" style="cursor:pointer;"><input type="checkbox" value="6" class="day-cb" style="display:none;" onchange="Habits.toggleDay(this)"> Sáb</label>
              </div>
            </div>

            <!-- Notification Reminder Section -->
            <div class="form-group" style="margin-top: var(--space-4); border-top: 1px solid var(--border); padding-top: var(--space-4);">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-2);">
                <label class="form-label" style="margin-bottom: 0; display: flex; align-items: center; gap: var(--space-2); cursor: pointer;" onclick="document.getElementById('habit-notify-toggle').click()">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                    <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                  </svg>
                  Lembrete / Notificação no Celular
                </label>
                <label class="haven-switch" title="Ativar lembretes no celular">
                  <input type="checkbox" id="habit-notify-toggle" onchange="Habits.toggleNotifyFields(this.checked)">
                  <span class="haven-switch-slider"></span>
                </label>
              </div>
              <div class="form-hint">Receba um alerta na barra de notificações nos horários e dias que você definir.</div>

              <div id="habit-notify-fields" style="display: none; margin-top: var(--space-3); background: rgba(255,255,255,0.03); padding: var(--space-3); border-radius: var(--radius-md); border: 1px solid var(--border);">
                <div class="form-group" style="margin-bottom: var(--space-3);">
                  <label class="form-label">Horário do Lembrete</label>
                  <input type="time" class="form-input" id="habit-notify-time" value="08:00">
                </div>
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">Quais dias alertar? <span style="font-weight: 400; color: var(--text-muted); font-size: 0.72rem;">(com ✓ = ativo)</span></label>
                  <div style="display: flex; gap: var(--space-2); flex-wrap: wrap;">
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="0" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Dom</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="1" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Seg</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="2" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Ter</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="3" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Qua</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="4" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Qui</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="5" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Sex</label>
                    <label class="tag notify-day-pill" style="cursor:pointer;"><input type="checkbox" value="6" class="notify-day-cb" style="display:none;" onchange="Habits.toggleNotifyDay(this)"> Sáb</label>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Habits.closeModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Habits.saveFromModal()">Salvar</button>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {
    if (this._view === 'heatmap') {
      this._initChart();
    }
  },

  _initChart() {
    const canvas = document.getElementById('habitsChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    const habits = Store.habits.getAll();
    const labels = [];
    const data = [];
    
    const today = new Date();
    const days = 14;
    
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;
        
        labels.push(`${dd}/${mm}`);
        
        let checked = 0;
        habits.forEach(h => {
            if (h.checks && h.checks[dateStr]) checked++;
        });
        
        data.push(checked);
    }
    
    const gradient = ctx.createLinearGradient(0, 0, 0, 300);
    gradient.addColorStop(0, 'rgba(147, 51, 234, 0.5)');
    gradient.addColorStop(1, 'rgba(147, 51, 234, 0.0)');
    
    if (window.habitsChartInstance) {
        window.habitsChartInstance.destroy();
    }
    
    window.habitsChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Hábitos Concluídos',
                data: data,
                borderColor: '#a855f7',
                backgroundColor: 'rgba(168, 85, 247, 0.1)',
                borderWidth: 2,
                tension: 0.4,
                fill: true,
                pointRadius: 4,
                pointBackgroundColor: '#4c1d95',
                pointBorderColor: '#a855f7',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        stepSize: 1,
                        color: 'rgba(255,255,255,0.9)',
                        font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }
                    },
                    grid: {
                        color: 'rgba(255,255,255,0.4)',
                        drawBorder: false
                    },
                    border: { display: false }
                },
                x: {
                    ticks: {
                        color: 'rgba(255,255,255,0.9)',
                        font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }
                    },
                    grid: {
                        display: false
                    },
                    border: { display: false }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(21, 24, 32, 0.9)',
                    titleFont: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 13 },
                    bodyFont: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 13 },
                    padding: 10,
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderWidth: 1,
                    displayColors: false,
                    callbacks: {
                        label: function(context) {
                            return context.parsed.y + ' hábitos';
                        }
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index',
            },
        }
    });
  },

  _renderTracker(habits) {
    if (habits.length === 0) {
      return `
        <div class="card">
          <div class="empty-state">
            <img src="assets/check_icon.jpg" class="empty-state-img" alt="Check">
            <h3 class="empty-state-title">Nenhum hábito cadastrado</h3>
            <p class="empty-state-text">Crie seus primeiros hábitos para começar a rastrear sua consistência diária.</p>
            <button class="btn btn-primary" onclick="Habits.openModal()">
              ${Utils.icon('plus')} Criar Hábito
            </button>
          </div>
        </div>
      `;
    }

    const todayStr = Utils.today();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0-6

    const monthName = now.toLocaleString('pt-BR', { month: 'long' });
    const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);
    const catIcons = { 
      saúde: Utils.icons.heart, 
      higiene: Utils.icons.shield, 
      produtividade: Utils.icons.zap, 
      mente: Utils.icons.evolution, 
      finanças: Utils.icons.finances, 
      relacionamentos: Utils.icons.heart, 
      outro: Utils.icons.habits 
    };

    return `
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: var(--space-6);">
        ${habits.map(h => {
          const streak = Store.habits.getStreak(h.id);
          const cat = h.category || 'outro';
          
          let cells = '';
          ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].forEach(day => {
             cells += `<div style="text-align:center; font-size:10px; font-weight:var(--fw-bold); color:var(--text-muted); margin-bottom:8px; text-transform:uppercase;">${day}</div>`;
          });
          
          for (let i = 0; i < firstDayOfWeek; i++) {
             cells += `<div></div>`;
          }
          
          for (let i = 1; i <= daysInMonth; i++) {
             const monthStr = String(currentMonth + 1).padStart(2, '0');
             const dayStr = String(i).padStart(2, '0');
             const dateKey = `${currentYear}-${monthStr}-${dayStr}`;
             const isToday = dateKey === todayStr;
             const checked = h.checks && h.checks[dateKey];
             
             let isScheduled = true;
             const dateObj = new Date(dateKey + 'T12:00:00');
             const dayOfWeek = dateObj.getDay();
             if (h.frequency === 'specific' && Array.isArray(h.specificDays)) {
                isScheduled = h.specificDays.includes(dayOfWeek);
             }

             if (!isScheduled) {
                cells += `<div style="width:32px; height:32px; border-radius:6px; margin:auto; display:flex; align-items:center; justify-content:center; font-size:12px; color:rgba(255,255,255,0.4); cursor:not-allowed;" title="Não programado">${i}</div>`;
             } else {
                let bg = checked ? '#a855f7' : 'rgba(233,213,255,0.02)';
                let border = checked ? 'none' : '1px solid rgba(233,213,255,0.05)';
                let color = checked ? '#4c1d95' : 'var(--text-secondary)';
                let shadow = checked ? '0 0 12px rgba(168, 85, 247, 0.4)' : 'none';
                let hoverStyle = checked ? '' : 'onmouseover="this.style.background=\'rgba(233,213,255,0.1)\'" onmouseout="this.style.background=\'rgba(233,213,255,0.02)\'"';

                if (isToday && !checked) {
                   border = '1px solid #a855f7';
                   color = '#a855f7';
                }
                
                cells += `
                  <div onclick="Habits.toggleCheck('${h.id}', '${dateKey}')" 
                       ${hoverStyle}
                       style="width:32px; height:32px; border-radius:6px; margin:auto; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:var(--fw-semibold); background:${bg}; border:${border}; color:${color}; box-shadow:${shadow}; cursor:pointer; transition:all 0.2s;">
                     ${i}
                  </div>`;
             }
          }

          return `
            <div class="card card-degrade-escuro" style="display:flex; flex-direction:column;">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:var(--space-4);">
                <div style="min-width:0; flex:1;">
                  <h3 style="font-size:var(--font-lg); color:var(--text-primary); font-weight:var(--fw-bold); margin-bottom:6px; display:flex; align-items:flex-start; gap:8px; line-height:1.25;">
                    <span style="width: 20px; height: 20px; display: inline-flex; flex-shrink: 0; margin-top: 2px; color: var(--accent);">${catIcons[cat] || Utils.icons.habits}</span>
                    <span style="word-break: break-word;">${h.name}</span>
                  </h3>
                  <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 4px;">
                    <div style="display: flex; align-items: center; gap: 4px;">
                      <span style="width: 14px; height: 14px; display: inline-flex; color: var(--accent);">${Utils.icons.flame}</span>
                      <span style="font-size:var(--font-xs); color:var(--accent); text-transform:uppercase; font-weight:var(--fw-semibold);">Streak: ${streak} dias</span>
                    </div>
                    ${h.reminder && h.reminder.enabled ? `
                      <span style="display:inline-flex; align-items:center; gap:4px; font-size:11px; background:var(--accent-soft); color:var(--accent); padding:2px 8px; border-radius:12px; border:1px solid var(--accent); font-weight:600;" title="Lembrete ativo às ${h.reminder.time}">
                        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                        ${h.reminder.time}
                      </span>
                    ` : ''}
                  </div>
                </div>
                <div style="display: flex; gap: 4px;">
                  <button class="btn btn-icon btn-ghost sm" onclick="Habits.openModal('${h.id}')" data-tooltip="Editar Hábito">
                    ${Utils.icons.edit}
                  </button>
                  <button class="btn btn-icon btn-ghost sm" onclick="Habits.confirmDelete('${h.id}')" data-tooltip="Excluir Hábito">
                    ${Utils.icons.trash}
                  </button>
                </div>
              </div>
              
              <div style="text-align:center; font-size:var(--font-sm); font-weight:var(--fw-medium); color:var(--text-secondary); margin-bottom:var(--space-4); letter-spacing: 1px;">
                ${capitalizedMonth} ${currentYear}
              </div>
              
              <div style="display:grid; grid-template-columns:repeat(7, 1fr); gap:8px; flex:1; align-items:start;">
                ${cells}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  _renderHeatmap(habits) {
    if (habits.length === 0) {
      return `<div class="card"><div class="empty-state"><img src="assets/chart_icon.jpg" class="empty-state-img" alt="Chart"><h3 class="empty-state-title">Nenhum dado para exibir</h3></div></div>`;
    }

    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Gráfico de Consistência (Últimos 14 dias)</h3>
        </div>
        <div style="height: 300px; padding-top: var(--space-4); position: relative;">
          <canvas id="habitsChart"></canvas>
        </div>
      </div>
    `;
  },

  setView(view) {
    this._view = view;
    App.renderCurrentPage();
  },

  toggleCheck(habitId, date) {
    Store.habits.toggleCheck(habitId, date);
    if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') {
      PWA.syncRemindersToWorker().catch(() => {});
    }
    App.renderCurrentPage();
  },

  _getCurrentTimeStr() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  },

  openModal(editId = null) {
    // Remove duplicatas antigas e garante que o modal fique direto no document.body (evita bug de fixed dentro de animate-fadeIn no iOS)
    const allModals = document.querySelectorAll('#habit-modal');
    let modal = allModals[allModals.length - 1];
    allModals.forEach((m) => { if (m !== modal) m.remove(); });
    if (modal && modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
    
    const catDisplay = { 'saúde': 'Saúde', 'higiene': 'Higiene', 'produtividade': 'Produtividade', 'mente': 'Mente', 'finanças': 'Finanças', 'relacionamentos': 'Relacionamentos', 'outro': 'Outro' };
    const typeDisplay = { 'do': '✅ Fazer (marcar = sucesso)', 'dont': '🚫 Não fazer (não marcar = sucesso)', 'time': '⏳ Por tempo (medido no cronômetro)' };
    const freqDisplay = { 'daily': '📅 Diário (Todos os dias)', 'specific': '🎯 Dias Específicos', 'weekly': '🗓️ Semanal (1x por semana)', 'monthly': '🌙 Mensal (1x por mês)' };

    if (editId) {
      const h = Store.habits.getAll().find(h => h.id === editId);
      if (!h) return;
      document.getElementById('habit-modal-title').textContent = 'Editar Hábito';
      document.getElementById('habit-edit-id').value = h.id;
      document.getElementById('habit-name').value = h.name;
      
      const cat = h.category || 'saúde';
      this.selectOption('habit-category', cat, catDisplay[cat] || cat);

      const type = h.type || 'do';
      this.selectOption('habit-type', type, typeDisplay[type] || type);

      document.getElementById('habit-duration-target').value = h.durationTarget || '';

      const freq = h.frequency || 'daily';
      this.selectOption('habit-frequency', freq, freqDisplay[freq] || freq);
      
      if (freq === 'specific' && h.specificDays) {
        document.querySelectorAll('.day-cb').forEach(cb => {
          cb.checked = h.specificDays.includes(parseInt(cb.value));
          cb.parentElement.classList.toggle('tag-accent', cb.checked);
        });
      }

      // Populate reminder options
      const reminder = h.reminder || {};
      const notifyToggle = document.getElementById('habit-notify-toggle');
      const notifyTime = document.getElementById('habit-notify-time');
      if (notifyToggle) {
        notifyToggle.checked = !!reminder.enabled;
        this.toggleNotifyFields(notifyToggle.checked);
      }
      if (notifyTime) {
        notifyTime.value = reminder.time || this._getCurrentTimeStr();
      }
      const reminderDays = Array.isArray(reminder.days) ? reminder.days : [0, 1, 2, 3, 4, 5, 6];
      document.querySelectorAll('.notify-day-cb').forEach(cb => {
        cb.checked = reminderDays.includes(parseInt(cb.value));
        cb.parentElement.classList.toggle('is-selected', cb.checked);
        cb.parentElement.classList.toggle('tag-accent', cb.checked);
      });
    } else {
      document.getElementById('habit-modal-title').textContent = 'Novo Hábito';
      document.getElementById('habit-edit-id').value = '';
      document.getElementById('habit-name').value = '';
      this.selectOption('habit-category', 'saúde', catDisplay['saúde']);
      this.selectOption('habit-type', 'do', typeDisplay['do']);
      document.getElementById('habit-duration-target').value = '';
      this.selectOption('habit-frequency', 'daily', freqDisplay['daily']);
      document.querySelectorAll('.day-cb').forEach(cb => {
        cb.checked = false;
        cb.parentElement.classList.remove('tag-accent');
      });

      // Reset reminder options
      const notifyToggle = document.getElementById('habit-notify-toggle');
      if (notifyToggle) {
        notifyToggle.checked = false;
        this.toggleNotifyFields(false);
      }
      const notifyTime = document.getElementById('habit-notify-time');
      if (notifyTime) notifyTime.value = this._getCurrentTimeStr();
      document.querySelectorAll('.notify-day-cb').forEach(cb => {
        cb.checked = true;
        cb.parentElement.classList.add('is-selected', 'tag-accent');
      });
    }
    this.toggleFrequencyOptions();
    this.toggleTypeOptions();
    modal.classList.add('active');
  },

  toggleDropdown(id) {
    // Close other open dropdowns first
    ['habit-category', 'habit-type', 'habit-frequency'].forEach(otherId => {
      if (otherId !== id) {
        const w = document.getElementById(`${otherId}-wrapper`);
        if (w) w.classList.remove('open');
      }
    });
    const wrapper = document.getElementById(`${id}-wrapper`);
    if (wrapper) wrapper.classList.toggle('open');
  },

  selectOption(id, value, displayText) {
    const inp = document.getElementById(id);
    if (inp) inp.value = value;
    const disp = document.getElementById(`${id}-display`);
    if (disp && displayText) disp.textContent = displayText;
    const wrapper = document.getElementById(`${id}-wrapper`);
    if (wrapper) wrapper.classList.remove('open');

    if (id === 'habit-category') {
      document.querySelectorAll('.habit-cat-chip').forEach(el => el.classList.toggle('active', el.dataset.val === value));
    }
    if (id === 'habit-type') {
      document.querySelectorAll('.habit-type-card').forEach(el => el.classList.toggle('active', el.dataset.val === value));
      this.toggleTypeOptions();
    }
    if (id === 'habit-frequency') {
      document.querySelectorAll('.habit-freq-chip').forEach(el => el.classList.toggle('active', el.dataset.val === value));
      this.toggleFrequencyOptions();
    }
  },

  toggleTypeOptions() {
    const type = document.getElementById('habit-type').value;
    const durationGroup = document.getElementById('habit-duration-group');
    if (durationGroup) durationGroup.style.display = (type === 'time') ? 'block' : 'none';
  },

  closeModal() {
    document.getElementById('habit-modal').classList.remove('active');
  },

  toggleFrequencyOptions() {
    const freq = document.getElementById('habit-frequency').value;
    document.getElementById('habit-specific-days').style.display = (freq === 'specific') ? 'block' : 'none';
  },

  toggleDay(cb) {
    cb.parentElement.classList.toggle('tag-accent', cb.checked);
  },

  toggleNotifyFields(checked) {
    const fields = document.getElementById('habit-notify-fields');
    if (fields) fields.style.display = checked ? 'block' : 'none';
  },

  toggleNotifyDay(cb) {
    cb.parentElement.classList.toggle('is-selected', cb.checked);
    cb.parentElement.classList.toggle('tag-accent', cb.checked);
  },

  saveFromModal() {
    const name = document.getElementById('habit-name').value.trim();
    if (!name) { Utils.toast('Digite o nome do hábito', 'warning'); return; }

    const editId = document.getElementById('habit-edit-id').value;
    const frequency = document.getElementById('habit-frequency').value;
    const specificDays = [];
    if (frequency === 'specific') {
      document.querySelectorAll('.day-cb:checked').forEach(cb => specificDays.push(parseInt(cb.value)));
      if (specificDays.length === 0) {
        Utils.toast('Selecione pelo menos um dia', 'warning');
        return;
      }
    }

    const type = document.getElementById('habit-type').value;

    const data = {
      name,
      category: document.getElementById('habit-category').value,
      type: type,
      frequency,
      specificDays
    };

    if (type === 'time') {
       const dt = parseInt(document.getElementById('habit-duration-target').value);
       if (isNaN(dt) || dt <= 0) {
           Utils.toast('Insira uma meta de tempo válida (minutos)', 'warning');
           return;
       }
       data.durationTarget = dt;
    }

    if (editId) {
      data.id = editId;
      const existing = Store.habits.getAll().find(h => h.id === editId);
      if (existing) data.checks = existing.checks;
    }

    // Save reminder config
    const notifyToggle = document.getElementById('habit-notify-toggle');
    if (notifyToggle && notifyToggle.checked) {
      const notifyTime = document.getElementById('habit-notify-time').value || '08:00';
      const notifyDays = [];
      document.querySelectorAll('.notify-day-cb:checked').forEach(cb => notifyDays.push(parseInt(cb.value)));
      data.reminder = {
        enabled: true,
        time: notifyTime,
        days: notifyDays.length > 0 ? notifyDays : [0, 1, 2, 3, 4, 5, 6]
      };
      if (window.PWA && 'Notification' in window && Notification.permission !== 'granted') {
        PWA.requestAndTestNotification().then(() => {
          if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        });
      }
    } else {
      data.reminder = { enabled: false };
    }

    const savedHabit = Store.habits.save(data);
    if (window.PWA && typeof PWA.checkReminders === 'function') PWA.checkReminders();
    if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker(null, true).catch(() => {});

    // Gera variações contextuais com IA em segundo plano (se configurada) e re-sincroniza
    if (savedHabit && savedHabit.reminder && savedHabit.reminder.enabled && typeof HavenAI !== 'undefined' && HavenAI.isReady()) {
      HavenAI.generateReminderVariants(savedHabit.name, 'habit').then((variants) => {
        if (!variants || !variants.length) return;
        const latest = Store.habits.getAll().find(h => h.id === savedHabit.id);
        if (!latest || !latest.reminder || !latest.reminder.enabled) return;
        latest.reminder.customVariants = variants;
        Store.habits.save(latest);
        if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') {
          PWA.syncRemindersToWorker(null, false).catch(() => {});
        }
      }).catch(() => {});
    }
    this.closeModal();
    Utils.toast(editId ? 'Hábito atualizado!' : 'Hábito criado! ✅', 'success');
    App.renderCurrentPage();
  },

  confirmDelete(id) {
    Utils.confirm('Excluir este hábito e todo o histórico?', () => {
      Store.habits.delete(id);
      if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker(null, true).catch(() => {});
      Utils.toast('Hábito removido', 'danger');
      App.renderCurrentPage();
    });
  },

  _getBestStreak(habits) {
    if (habits.length === 0) return 0;
    return Math.max(0, ...habits.map(h => Store.habits.getStreak(h.id)));
  },

  _getWeeklyRate(habits, weekDates) {
    if (habits.length === 0) return 0;
    let total = 0;
    let checked = 0;
    habits.forEach(h => {
      weekDates.forEach(d => {
        total++;
        if (h.checks && h.checks[d]) checked++;
      });
    });
    return total > 0 ? Math.round((checked / total) * 100) : 0;
  }
};
