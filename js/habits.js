/* ============================================
   KORHAVEN — Habits Module
   ============================================ */

const Habits = {
  _view: 'tracker', // tracker, heatmap
  _calYear: null,
  _calMonth: null,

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

      <!-- Habit Detail Modal (Calendário + Evolução Diária) -->
      <div class="modal-overlay" id="habit-detail-modal" onclick="if(event.target===this)Habits.closeDetailModal()">
        <div class="modal" style="max-width:580px;" id="habit-detail-body"></div>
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
    } else {
      this._renderOverviewCharts();
    }
  },

  _renderOverviewCharts() {
    const habits = Store.habits.getAll();
    if (habits.length === 0) return;

    // 1. Evolução da Constância (Últimos 14 dias)
    const evoCanvas = document.getElementById('habits-evo-14d-chart');
    if (evoCanvas) {
      const days = [];
      for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const active = habits.filter(h => Store.habits._isHabitActiveOnDate ? Store.habits._isHabitActiveOnDate(h, iso) : true);
        const done = active.filter(h => h.checks && h.checks[iso]).length;
        const pct = active.length > 0 ? Math.round((done / active.length) * 100) : 0;
        days.push({ label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, pct });
      }
      const ctx = evoCanvas.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 0, 210);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.34)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

      if (window._habitsEvo14Chart) window._habitsEvo14Chart.destroy();
      window._habitsEvo14Chart = new Chart(evoCanvas, {
        type: 'line',
        data: {
          labels: days.map(d => d.label),
          datasets: [{
            label: 'Conclusão (%)',
            data: days.map(d => d.pct),
            borderColor: '#34d399',
            backgroundColor: grad,
            fill: true,
            tension: 0.38,
            borderWidth: 2.5,
            pointRadius: 3,
            pointBackgroundColor: '#ffffff',
            pointBorderColor: '#10b981',
            pointBorderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          animation: { duration: 220 },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(13, 14, 26, 0.96)',
              borderColor: 'rgba(52,211,153,0.35)',
              borderWidth: 1,
              padding: 10,
              callbacks: { label: c => ` ${c.parsed.y}% concluído` }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10 }, maxTicksLimit: 7 } },
            y: { min: 0, max: 100, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#64748b', stepSize: 25, callback: v => v + '%' } }
          }
        }
      });
    }

    // 2. Comparativo de Streak & Total Executado por Hábito
    const rankCanvas = document.getElementById('habits-streak-rank-chart');
    if (rankCanvas) {
      const items = habits.map(h => ({
        name: h.name.length > 20 ? h.name.slice(0, 20) + '…' : h.name,
        streak: Store.habits.getStreak(h.id) || 0,
        total: Object.values(h.checks || {}).filter(Boolean).length
      })).sort((a, b) => b.streak - a.streak);

      if (window._habitsRankChart) window._habitsRankChart.destroy();
      window._habitsRankChart = new Chart(rankCanvas, {
        type: 'bar',
        data: {
          labels: items.map(x => x.name),
          datasets: [
            { label: 'Streak (dias)', data: items.map(x => x.streak), backgroundColor: '#f59e0b', borderRadius: 6, barPercentage: 0.7 },
            { label: 'Total feito (dias)', data: items.map(x => x.total), backgroundColor: 'rgba(168, 85, 247, 0.58)', borderRadius: 6, barPercentage: 0.7 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          animation: { duration: 220 },
          plugins: {
            legend: { labels: { color: '#cbd5e1', usePointStyle: true, font: { size: 11 } } },
            tooltip: { backgroundColor: 'rgba(13,14,26,0.96)', borderColor: 'rgba(255,255,255,0.12)', borderWidth: 1, padding: 10 }
          },
          scales: {
            x: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8', stepSize: 1, callback: v => v + 'd' } },
            y: { grid: { display: false }, ticks: { color: '#f8fafc', font: { size: 11, weight: '600' } } }
          }
        }
      });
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

  _iconCatalog: {
    run: { c: '#38bdf8', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="15" cy="4.5" r="2"/><path d="M9.5 19.5 11.5 14l-2.5-2 2.5-3.5 3 2.5h3"/><path d="M6.5 14.5 9 13"/><path d="M14.5 15.5 17 20"/></svg>' },
    tooth: { c: '#67e8f9', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4.5C5 4.5 3.8 6.4 4 9c.3 3.4 1.5 6.8 2.6 10.5.3 1 1.6 1.1 2 .1l1.6-4.2c.5-1.2 2.1-1.2 2.6 0l1.6 4.2c.4 1 1.7.9 2-.1 1.1-3.7 2.3-7.1 2.6-10.5.2-2.6-1-4.5-3-4.5-1.5 0-2.6.8-4 .8s-2.5-.8-4-.8Z"/><path d="M18.5 3v2M17.5 4h2"/></svg>' },
    dumbbell: { c: '#fb923c', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>' },
    water: { c: '#38bdf8', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7 6.3 10.2a7 7 0 1 0 11.4 0L12 2.7Z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/></svg>' },
    book: { c: '#a855f7', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5a2 2 0 0 1 2-2h5a4 4 0 0 1 3 1.4A4 4 0 0 1 15 3h5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-5a3 3 0 0 0-3 2 3 3 0 0 0-3-2H4a2 2 0 0 1-2-2V5Z"/><path d="M12 4.4V20"/></svg>' },
    sleep: { c: '#818cf8', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11Z"/></svg>' },
    meditate: { c: '#c084fc', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 13.8 8.2 19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/></svg>' },
    pill: { c: '#34d399', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>' },
    food: { c: '#10b981', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3c-2.2 2-2.2 6 0 8v10"/></svg>' },
    sparkle: { c: '#67e8f9', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>' },
    finance: { c: '#34d399', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>' },
    focus: { c: '#fbbf24', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>' },
    music: { c: '#ec4899', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' },
    write: { c: '#a78bfa', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' },
    heart: { c: '#f472b6', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.6 8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>' }
  },

  _inferIconKey(name, category) {
    const t = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/dente|escov|fio dental|bucal|enxaguan/.test(t)) return 'tooth';
    if (/corrid|correr|caminh|cardio|trote|esteira|bike|pedalar|natac/.test(t)) return 'run';
    if (/trein|academ|muscul|jiu|boxe|luta|flexao|barra|crossfit|abdom|agach|along/.test(t)) return 'dumbbell';
    if (/agua|hidrat|beber|litro/.test(t)) return 'water';
    if (/ler|leitur|livro|estud|curso|ingles|idiom|program|codig|aula/.test(t)) return 'book';
    if (/sono|dormir|acordar|cama|descans|madrug/.test(t)) return 'sleep';
    if (/medit|orac|rezar|bibli|respir|mindful|gratid/.test(t)) return 'meditate';
    if (/suplement|creatin|whey|vitamin|remed|capsul|medic/.test(t)) return 'pill';
    if (/dieta|comer|aliment|salada|protein|cafe|almoc|jantar|fruta|jejum/.test(t)) return 'food';
    if (/banho|skincare|pele|rosto|barba|protetor|cabelo|unha/.test(t)) return 'sparkle';
    if (/financ|invest|dinheir|gasto|econom|poup|orcament|conta/.test(t)) return 'finance';
    if (/trabalh|foco|projet|taref|negoc|vend|client|deep work/.test(t)) return 'focus';
    if (/music|viola|guitarr|piano|podcast|cantar/.test(t)) return 'music';
    if (/escrev|diari|planej|anot|meta|revis/.test(t)) return 'write';
    const catMap = { saúde: 'heart', higiene: 'sparkle', produtividade: 'focus', mente: 'book', finanças: 'finance' };
    return catMap[category] || 'focus';
  },

  _getSmartIcon(h) {
    const key = (h.smartIcon && this._iconCatalog[h.smartIcon]) ? h.smartIcon : this._inferIconKey(h.name, h.category);
    return this._iconCatalog[key] || this._iconCatalog.focus;
  },

  _cleanHabitName(name) {
    return String(name || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '')
      .replace(/\s+/g, ' ')
      .trim() || String(name || '');
  },

  async _classifyIconWithHaven(habitId, habitName, category) {
    try {
      if (typeof HavenAI === 'undefined' || !HavenAI.isReady || !HavenAI.isReady()) return;
      const validKeys = Object.keys(this._iconCatalog);
      const prompt = `Classifique o hábito "${habitName}" (categoria: ${category || 'geral'}) escolhendo EXATAMENTE UMA palavra desta lista: ${validKeys.join(', ')}. Responda APENAS com a palavra escolhida, sem explicação.`;
      const reply = await HavenAI.ask(prompt, { skipMemory: true, maxTokens: 12 });
      const chosen = String(reply || '').toLowerCase().trim().replace(/[^a-z]/g, '');
      if (validKeys.includes(chosen)) {
        const list = Store.habits.getAll();
        const found = list.find(x => x.id === habitId);
        if (found && found.smartIcon !== chosen) {
          Store.habits.save({ ...found, smartIcon: chosen });
          if (typeof App !== 'undefined' && App._currentPage === 'habits') App.renderCurrentPage();
        }
      }
    } catch (e) {}
  },

  _renderTracker(habits) {
    if (habits.length === 0) {
      return `
        <div class="card">
          <div class="empty-state">
            <div class="kh-squircle violet" style="width:52px;height:52px;margin:0 auto 14px;">${Utils.icons.habits}</div>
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
    const catIcons = {
      saúde: Utils.icons.heart,
      higiene: Utils.icons.shield,
      produtividade: Utils.icons.zap,
      mente: Utils.icons.evolution,
      finanças: Utils.icons.finances,
      relacionamentos: Utils.icons.heart,
      outro: Utils.icons.habits
    };
    const catLabels = {
      saúde: 'Saúde',
      higiene: 'Higiene',
      produtividade: 'Produtividade',
      mente: 'Mente',
      finanças: 'Finanças',
      relacionamentos: 'Relacionamentos',
      outro: 'Geral'
    };

    const sorted = [...habits].sort((a, b) => {
      const da = !!(a.checks && a.checks[todayStr]);
      const db = !!(b.checks && b.checks[todayStr]);
      if (da !== db) return da ? 1 : -1; // Pendentes primeiro
      const ta = (a.reminder && a.reminder.enabled && a.reminder.time) ? a.reminder.time : '99:99';
      const tb = (b.reminder && b.reminder.enabled && b.reminder.time) ? b.reminder.time : '99:99';
      return ta.localeCompare(tb);
    });

    return `
      <div class="kh-habit-grid stagger">
        ${sorted.map(h => {
          const streak = Store.habits.getStreak(h.id) || 0;
          const doneToday = !!(h.checks && h.checks[todayStr]);
          const cat = h.category || 'outro';
          const remTime = (h.reminder && h.reminder.enabled && h.reminder.time) ? h.reminder.time : '';
          const last7 = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return { ok: !!(h.checks && h.checks[iso]), day: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'][d.getDay()] };
          });
          const rate7 = Math.round((last7.filter(x => x.ok).length / 7) * 100);

          const totalDone = Object.values(h.checks || {}).filter(Boolean).length;
          const smartIc = this._getSmartIcon(h);
          const cleanName = this._cleanHabitName(h.name);

          return `
            <article class="kh-habit-card ${doneToday ? 'is-done' : 'is-pending'}" onclick="Habits.openDetailModal('${h.id}')">
              <div class="kh-hc-top">
                <span class="kh-hc-ico" style="color:${smartIc.c};background:${smartIc.c}1c;border-color:${smartIc.c}44;">${smartIc.svg}</span>
                <div style="flex:1;min-width:0;">
                  <h3 class="kh-hc-name">${cleanName}</h3>
                  <div class="kh-hc-tags">
                    <span class="kh-hc-cat">${catLabels[cat] || cat}</span>
                    ${remTime ? `<span class="kh-hc-time">${remTime}</span>` : ''}
                    ${h.code ? `<span class="kh-hc-time" style="font-family:'Orbitron',monospace;letter-spacing:0.06em;opacity:0.8;" title="Código único do hábito">${h.code}</span>` : ''}
                  </div>
                </div>
                <span class="kh-hc-status ${doneToday ? 'done' : 'pending'}">
                  ${doneToday ? 'Concluído' : 'Pendente'}
                </span>
              </div>

              <!-- Streak em Destaque (Marco Principal) -->
              <div class="kh-hc-streak-hero ${streak > 0 ? 'hot' : ''}">
                <span class="kh-hc-flame">${Utils.icons.flame}</span>
                <div class="kh-hc-streak-num">
                  <strong>${streak}</strong>
                  <span>${streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
                </div>
                <div class="kh-hc-total-pill">
                  <strong>${totalDone}</strong>
                  <small>total</small>
                </div>
              </div>

              <div class="kh-hc-week">
                <div class="kh-hc-dots">
                  ${last7.map(d => `<span class="kh-hc-dot ${d.ok ? 'on' : ''}"><i></i><small>${d.day}</small></span>`).join('')}
                </div>
                <span class="kh-hc-rate">${rate7}% · 7d</span>
              </div>

              <div class="kh-hc-foot" onclick="event.stopPropagation()">
                ${doneToday ? `
                  <button type="button" class="kh-hc-undo-btn" onclick="Habits.toggleCheck('${h.id}', '${todayStr}')">
                    ${Utils.icons.check} Feito hoje · Desfazer
                  </button>
                ` : `
                  <button type="button" class="kh-hc-done-btn" onclick="Habits.toggleCheck('${h.id}', '${todayStr}')">
                    ${Utils.icons.check} Marcar como concluído
                  </button>
                `}
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn btn-icon btn-ghost sm" onclick="Habits.openModal('${h.id}')" title="Editar">${Utils.icons.edit}</button>
                  <button type="button" class="btn btn-icon btn-ghost sm" onclick="Habits.confirmDelete('${h.id}')" title="Excluir">${Utils.icons.trash}</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>

      <!-- Gráficos de Evolução dos Hábitos -->
      <div class="grid-2" style="margin-top: var(--space-6);">
        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Evolução da Constância (14 dias)</h3>
              <p class="kh-chart-sub">Percentual diário de hábitos concluídos</p>
            </div>
          </div>
          <div style="height:210px;">
            <canvas id="habits-evo-14d-chart"></canvas>
          </div>
        </div>

        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Streak & Execuções por Hábito</h3>
              <p class="kh-chart-sub">Comparativo de sequência atual vs total realizado</p>
            </div>
          </div>
          <div style="height:210px;">
            <canvas id="habits-streak-rank-chart"></canvas>
          </div>
        </div>
      </div>
    `;
  },

  changeDetailMonth(delta) {
    if (!this._activeDetailId) return;
    const now = new Date();
    let y = this._calYear !== null ? this._calYear : now.getFullYear();
    let m = this._calMonth !== null ? this._calMonth : now.getMonth();
    if (delta === 0) {
      y = now.getFullYear();
      m = now.getMonth();
    } else {
      m += delta;
      if (m < 0) { m = 11; y -= 1; }
      if (m > 11) { m = 0; y += 1; }
    }
    this._calYear = y;
    this._calMonth = m;
    this.openDetailModal(this._activeDetailId, true);
  },

  openDetailModal(habitId, keepMonth = false) {
    const h = Store.habits.getAll().find(x => x.id === habitId);
    if (!h) return;
    this._activeDetailId = habitId;

    const modal = document.getElementById('habit-detail-modal');
    const body = document.getElementById('habit-detail-body');
    if (!modal || !body) return;

    const todayStr = Utils.today();
    const now = new Date();
    if (!keepMonth || this._calYear === null || this._calMonth === null) {
      this._calYear = now.getFullYear();
      this._calMonth = now.getMonth();
    }
    const currentYear = this._calYear;
    const currentMonth = this._calMonth;
    const isCurrentMonth = currentYear === now.getFullYear() && currentMonth === now.getMonth();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
    const monthName = new Date(currentYear, currentMonth, 1).toLocaleString('pt-BR', { month: 'long' });
    const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

    const streak = Store.habits.getStreak(h.id) || 0;
    const totalDone = Object.values(h.checks || {}).filter(Boolean).length;
    const doneToday = !!(h.checks && h.checks[todayStr]);
    const remTime = (h.reminder && h.reminder.enabled && h.reminder.time) ? h.reminder.time : '';

    // 30-day consistency
    let done30 = 0;
    const last14 = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const ok = !!(h.checks && h.checks[iso]);
      if (ok) done30++;
      if (i < 14) last14.push({ iso, ok, day: d.getDate() });
    }
    const rate30 = Math.round((done30 / 30) * 100);

    let cells = '';
    ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].forEach(day => {
      cells += `<div class="kh-cal-dow">${day}</div>`;
    });
    for (let i = 0; i < firstDayOfWeek; i++) cells += `<div></div>`;
    for (let i = 1; i <= daysInMonth; i++) {
      const monthStr = String(currentMonth + 1).padStart(2, '0');
      const dayStr = String(i).padStart(2, '0');
      const dateKey = `${currentYear}-${monthStr}-${dayStr}`;
      const isToday = dateKey === todayStr;
      const checked = !!(h.checks && h.checks[dateKey]);
      const dow = new Date(dateKey + 'T12:00:00').getDay();
      const isScheduled = !(h.frequency === 'specific' && Array.isArray(h.specificDays) && !h.specificDays.includes(dow));
      if (!isScheduled) {
        cells += `<div class="kh-cal-day off">${i}</div>`;
      } else {
        cells += `<button type="button" class="kh-cal-day ${checked ? 'done' : ''} ${isToday ? 'today' : ''}" onclick="Habits.toggleCheck('${h.id}', '${dateKey}', true)">${i}</button>`;
      }
    }

    body.innerHTML = `
      <div class="modal-header">
        <div class="kh-modal-title-wrap">
          <span class="kh-hc-status ${doneToday ? 'done' : 'pending'}">${doneToday ? 'Concluído' : 'Pendente'}</span>
          <h3 class="modal-title" style="font-size:1.05rem;">${this._cleanHabitName(h.name)}</h3>
        </div>
        <button class="modal-close" onclick="Habits.closeDetailModal()">${Utils.icons.x}</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:16px;">
        <div class="kh-borrower-metrics" style="background:rgba(168,85,247,0.08);border:1px solid rgba(168,85,247,0.22);border-radius:14px;padding:12px;">
          <div><span>Streak Atual</span><strong style="color:#fbbf24;">${streak} dias</strong></div>
          <div><span>Constância 30d</span><strong style="color:#34d399;">${rate30}%</strong></div>
          <div><span>Total Feito</span><strong style="color:#e9d5ff;">${totalDone} dias</strong></div>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="kh-bento-eyebrow" style="margin:0;">EVOLUÇÃO DIÁRIA (14 DIAS)</span>
            ${remTime ? `<span class="kh-hc-time">Horário: ${remTime}</span>` : ''}
          </div>
          <div class="kh-hd-14">
            ${last14.map(d => `
              <div class="kh-hd-bar ${d.ok ? 'on' : ''}" title="${Utils.formatDate(d.iso)}: ${d.ok ? 'Concluído' : 'Não feito'}">
                <i></i>
                <small>${d.day}</small>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="kh-cal-box">
          <div class="kh-cal-nav">
            <button type="button" class="kh-cal-nav-btn" onclick="Habits.changeDetailMonth(-1)" title="Mês anterior">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-size:0.9rem;color:#fff;letter-spacing:0.03em;">${capitalizedMonth} ${currentYear}</strong>
              ${!isCurrentMonth ? `<button type="button" class="kh-cal-today-btn" onclick="Habits.changeDetailMonth(0)">Hoje</button>` : ''}
            </div>
            <button type="button" class="kh-cal-nav-btn" onclick="Habits.changeDetailMonth(1)" title="Próximo mês">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
          <div class="kh-cal-grid">${cells}</div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="Habits.closeDetailModal(); Habits.openModal('${h.id}')">Editar</button>
        ${doneToday
          ? `<button class="btn btn-secondary" onclick="Habits.toggleCheck('${h.id}', '${todayStr}', true)">Desmarcar Hoje</button>`
          : `<button class="kh-hc-done-btn" style="padding:9px 16px;" onclick="Habits.toggleCheck('${h.id}', '${todayStr}', true)">${Utils.icons.check} Concluir Hoje</button>`}
      </div>
    `;
    modal.classList.add('active');
  },

  closeDetailModal() {
    const modal = document.getElementById('habit-detail-modal');
    if (modal) modal.classList.remove('active');
    this._activeDetailId = null;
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

  toggleCheck(habitId, date, keepDetailOpen = false) {
    Store.habits.toggleCheck(habitId, date);
    App.renderCurrentPage();
    if (keepDetailOpen) {
      setTimeout(() => this.openDetailModal(habitId, true), 20);
    }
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
      if (typeof PWA !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted') {
        PWA.requestAndTestNotification().then(() => {
          if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        });
      }
    } else {
      data.reminder = { enabled: false };
    }

    data.smartIcon = this._inferIconKey(data.name, data.category);
    const savedHabit = Store.habits.save(data);
    if (savedHabit && savedHabit.id) {
      this._classifyIconWithHaven(savedHabit.id, savedHabit.name, savedHabit.category);
    }
    if (typeof PWA !== 'undefined' && typeof PWA.checkReminders === 'function') PWA.checkReminders();
    if (typeof PWA !== 'undefined' && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker(null, true).catch(() => {});

    // Gera variações contextuais com IA respeitando o horário/período do dia e re-sincroniza
    if (savedHabit && savedHabit.reminder && savedHabit.reminder.enabled && typeof HavenAI !== 'undefined' && HavenAI.isReady()) {
      HavenAI.generateReminderVariants(savedHabit.name, 'habit', savedHabit.reminder.time || '').then((variants) => {
        if (!variants || !variants.length) return;
        const latest = Store.habits.getAll().find(h => h.id === savedHabit.id);
        if (!latest || !latest.reminder || !latest.reminder.enabled) return;
        latest.reminder.customVariants = variants;
        Store.habits.save(latest);
        if (typeof PWA !== 'undefined' && typeof PWA.syncRemindersToWorker === 'function') {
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
      if (typeof PWA !== 'undefined' && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker(null, true).catch(() => {});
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
