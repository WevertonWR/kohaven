/* ============================================
   KORHAVEN — Achievements Module
   (Revisado: progress bar, notas com data, auto-recorde)
   ============================================ */

const Achievements = {
  _activeTab: 'conquistas', // 'conquistas' | 'medals'
  _medalsSubTab: 'conquistas', // 'conquistas' | 'timer'

  setTab(tab) {
    this._activeTab = tab === 'medals' ? 'medals' : 'conquistas';
    if (typeof App !== 'undefined') App.renderCurrentPage();
  },

  setMedalsSubTab(sub) {
    this._medalsSubTab = sub === 'timer' ? 'timer' : 'conquistas';
    if (typeof App !== 'undefined') App.renderCurrentPage();
  },

  openMedalsTab(sub = 'timer') {
    this._activeTab = 'medals';
    this._medalsSubTab = sub === 'conquistas' ? 'conquistas' : 'timer';
    if (typeof App !== 'undefined') {
      if (App.currentPage === 'achievements') {
        App.renderCurrentPage();
      } else {
        App.navigate('achievements');
      }
    }
  },

  openAchievementMedals(achievementId) {
    this._activeTab = 'medals';
    this._medalsSubTab = 'conquistas';
    if (typeof AchievementAwards !== 'undefined') {
      AchievementAwards._selectedAchId = achievementId || '__all__';
    }
    if (typeof App !== 'undefined') App.renderCurrentPage();
  },

  render() {
    const achievements = Store.achievements.getAll();
    const isMedals = this._activeTab === 'medals';

    // Auto-update records on render (check if current streak > saved record)
    achievements.forEach(a => {
      const days = Utils.daysBetween(a.startDate);
      if (days > (a.record || 0)) {
        a.record = days;
        Store.achievements.save(a);
      }
    });

    const timerMedalsUnlocked = (typeof TimerAwards !== 'undefined')
      ? TimerAwards.TIERS.filter(t => TimerAwards.getBreakdown().totalHours >= t.hours).length
      : 0;
    const achMedalsUnlocked = (typeof AchievementAwards !== 'undefined')
      ? AchievementAwards.getTotalUnlockedCount(achievements)
      : 0;
    const totalMedalsUnlocked = timerMedalsUnlocked + achMedalsUnlocked;

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">${isMedals ? 'Sala de Medalhas' : 'Painel de Conquistas'}</h1>
            <p class="page-subtitle">${isMedals ? 'Condecorações exclusivas das suas Conquistas e do Cronômetro' : 'Acompanhe seus marcos, streaks e evolução contínua'}</p>
          </div>
          <div class="page-header-right" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="kh-seg-wrap" style="grid-template-columns:repeat(2, auto);padding:3px;min-width:230px;">
              <button type="button" class="kh-seg-btn ${!isMedals ? 'active' : ''}" style="padding:7px 14px;" onclick="Achievements.setTab('conquistas')">Conquistas</button>
              <button type="button" class="kh-seg-btn ${isMedals ? 'active' : ''}" style="padding:7px 14px;" onclick="Achievements.setTab('medals')">Medalhas (${totalMedalsUnlocked}/20)</button>
            </div>
            ${!isMedals ? `
              <button class="btn btn-primary" onclick="Achievements.openModal()">
                ${Utils.icon('plus')} Nova Conquista
              </button>
            ` : `
              <button class="btn btn-secondary" onclick="App.navigate('timer')">
                ${Utils.icon('timer')} Ir pro Cronômetro
              </button>
            `}
          </div>
        </div>

        ${isMedals ? `
          <div class="kh-medals-source-tabs">
            <button type="button" class="kh-medals-source-btn ${this._medalsSubTab === 'conquistas' ? 'active' : ''}" onclick="Achievements.setMedalsSubTab('conquistas')">
              <span>Medalhas de Conquistas</span>
              <span class="kh-studio-badge">${achMedalsUnlocked}/10</span>
            </button>
            <button type="button" class="kh-medals-source-btn ${this._medalsSubTab === 'timer' ? 'active' : ''}" onclick="Achievements.setMedalsSubTab('timer')">
              <span>Medalhas do Cronômetro</span>
              <span class="kh-studio-badge">${timerMedalsUnlocked}/10</span>
            </button>
          </div>
          ${this._medalsSubTab === 'conquistas'
            ? `<div id="kh-ach-awards-mount">${typeof AchievementAwards !== 'undefined' ? AchievementAwards.renderGallerySection() : ''}</div>`
            : `<div id="kh-timer-awards-mount">${typeof TimerAwards !== 'undefined' ? TimerAwards.renderGallerySection() : ''}</div>`
          }
        ` : `

        <!-- Telemetry Summary -->
        <div class="kh-telemetry-bar stagger" style="margin-bottom: var(--space-5);">
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Conquistas</span>${Utils.icon('trophy')}</div>
            <div class="kh-telemetry-val">${achievements.length}</div>
            <div class="kh-telemetry-sub">Jornadas ativas</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Maior Streak</span>${Utils.icon('flame')}</div>
            <div class="kh-telemetry-val" style="color:#34d399;">${this._getLongestStreakDays(achievements)} <span style="font-size:0.85rem;color:var(--text-muted);">dias</span></div>
            <div class="kh-telemetry-sub">Sequência atual máxima</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Marcos</span>${Utils.icon('zap')}</div>
            <div class="kh-telemetry-val" style="color:#fbbf24;">${this._getTotalMilestones(achievements)}</div>
            <div class="kh-telemetry-sub">Conquistados no total</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Economia Total</span>${Utils.icon('trendUp')}</div>
            <div class="kh-telemetry-val" style="color:#34d399;">${Utils.formatCurrency(this._getTotalSavings(achievements))}</div>
            <div class="kh-telemetry-sub">Dinheiro preservado</div>
          </div>
        </div>

        ${achievements.length > 0 ? `
          <!-- Analytics Row -->
          <div class="grid-2" style="margin-bottom: var(--space-6);">
            <div class="kh-chart-card">
              <div class="kh-chart-card-head">
                <div>
                  <h3 class="card-title">Streak Atual vs Recorde</h3>
                  <p class="kh-chart-sub">Evolução em dias de cada conquista</p>
                </div>
              </div>
              <div style="height: 200px;">
                <canvas id="achievements-streak-chart"></canvas>
              </div>
            </div>

            <div class="kh-chart-card">
              <div class="kh-chart-card-head">
                <div>
                  <h3 class="card-title">Progresso & Economia</h3>
                  <p class="kh-chart-sub">Avanço até o próximo marco e valor economizado</p>
                </div>
              </div>
              <div class="kh-ach-summary-list">
                ${achievements.map(a => {
                  const days = Utils.daysBetween(a.startDate);
                  const savings = (a.dailyCost || 0) * days;
                  const milestones = Utils.getMilestones();
                  const nextM = milestones.find(m => days < m.days);
                  const prevM = [...milestones].reverse().find(m => days >= m.days);
                  const prevD = prevM ? prevM.days : 0;
                  const pct = nextM ? Math.min(100, Math.round(((days - prevD) / (nextM.days - prevD)) * 100)) : 100;
                  return `
                    <div class="kh-ach-sum-row" onclick="Achievements.openDetailModal('${a.id}')">
                      <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:0.82rem;margin-bottom:4px;">
                        <strong style="color:#fff;">${a.name}</strong>
                        <span style="color:#34d399;font-weight:700;font-variant-numeric:tabular-nums;">${savings > 0 ? Utils.formatCurrency(savings) : `${pct}%`}</span>
                      </div>
                      <div class="progress-bar" style="height:6px;margin-bottom:4px;">
                        <div class="progress-bar-fill" style="width:${pct}%;background:linear-gradient(90deg,#a855f7,#34d399);"></div>
                      </div>
                      <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:#94a3b8;">
                        <span>${days} dias limpos</span>
                        <span>${nextM ? `Faltam ${nextM.days - days}d para ${nextM.label}` : 'Todos os marcos concluídos'}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <!-- Compact Achievement Cards Grid -->
          <div class="kh-ach-grid stagger">
            ${achievements.map(a => this._renderCard(a)).join('')}
          </div>
        ` : `
          <div class="card">
            <div class="empty-state">
              <div class="kh-squircle violet" style="width:52px;height:52px;margin:0 auto 14px;">${Utils.icon('trophy')}</div>
              <h3 class="empty-state-title">Comece sua jornada de conquistas</h3>
              <p class="empty-state-text">
                Registre hábitos que está deixando, como parar de fumar ou beber.
                Acompanhe dias, marcos e a economia gerada.
              </p>
              <button class="btn btn-primary" onclick="Achievements.openModal()">
                ${Utils.icon('plus')} Criar Primeira Conquista
              </button>
            </div>
          </div>
        `}
        `}
      </div>

      <!-- Achievement Detail Modal -->
      <div class="modal-overlay" id="achievement-detail-modal" onclick="if(event.target===this)Achievements.closeDetailModal()">
        <div class="modal" style="max-width:600px;" id="achievement-detail-body"></div>
      </div>

      <!-- Create/Edit Modal -->
      <div class="modal-overlay" id="achievement-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
              </span>
              <h3 class="modal-title" id="achievement-modal-title">Nova Conquista</h3>
            </div>
            <button class="modal-close" onclick="Achievements.closeModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="achievement-edit-id" value="">
            <div class="form-group">
              <label class="form-label">Ícone (deslize para ver mais)</label>
              <div class="kh-emoji-strip" id="achievement-emoji-grid">
                ${Utils.achievementEmojis.map((e, i) => `
                  <button type="button" class="mood-btn ${i === 0 ? 'selected' : ''}" data-emoji="${e}" onclick="Achievements.selectEmoji(this)">${Utils.getSvgForEmoji(e)}</button>
                `).join('')}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Nome da Conquista</label>
              <input type="text" class="form-input" id="achievement-name" placeholder="Ex: Sem fumar, Sem beber, Sem açúcar...">
            </div>
            <div class="form-group">
              <label class="form-label">Por que começou? (Motivação)</label>
              <textarea class="form-input" id="achievement-reason" placeholder="Escreva seu motivo para manter essa conquista..."></textarea>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Data de Início</label>
                <input type="date" class="form-input" id="achievement-start" value="${Utils.today()}">
              </div>
              <div class="form-group">
                <label class="form-label">Gasto anterior (R$)</label>
                <div style="display: flex; gap: var(--space-2);">
                  <input type="number" class="form-input" id="achievement-cost" placeholder="0.00" step="0.01" min="0" style="flex:2;">
                  <select class="form-input" id="achievement-cost-frequency" style="flex:1;">
                    <option value="daily">/ Dia</option>
                    <option value="weekly">/ Semana</option>
                    <option value="monthly">/ Mês</option>
                  </select>
                </div>
                <span class="form-hint">Quanto gastava com isso?</span>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Gatilhos e estratégias (fixo)</label>
              <textarea class="form-input" id="achievement-triggers" placeholder="O que te leva a recair? Como lidar? Esse campo fica sempre visível no card."></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Achievements.closeModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Achievements.saveFromModal()">Salvar Conquista</button>
          </div>
        </div>
      </div>

      <!-- Notes Modal (per achievement) -->
      <div class="modal-overlay" id="achievement-notes-modal">
        <div class="modal" style="max-width:560px;">
          <div class="modal-header">
            <h3 class="modal-title" id="notes-modal-title">Anotações</h3>
            <button class="modal-close" onclick="Achievements.closeNotesModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="notes-achievement-id" value="">
            <!-- Add new note -->
            <div class="form-group">
              <label class="form-label">Nova anotação (gatilhos, reflexões, como lidou...)</label>
              <textarea class="form-input" id="note-text" rows="3" placeholder="Escreva aqui..."></textarea>
            </div>
            <button class="btn btn-primary btn-sm" onclick="Achievements.addNote()" style="margin-bottom:var(--space-5);">
              ${Utils.icon('plus')} Adicionar Nota
            </button>
            <!-- Notes list -->
            <div id="notes-list-container">
              <!-- Rendered dynamically -->
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Achievements.closeNotesModal()">Fechar</button>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {
    this._renderStreakChart();
    if (typeof AchievementAwards !== 'undefined') {
      setTimeout(() => AchievementAwards.checkAndCelebrate(), 400);
    }
  },

  _renderStreakChart() {
    const canvas = document.getElementById('achievements-streak-chart');
    if (!canvas) return;
    const list = Store.achievements.getAll();
    if (list.length === 0) return;

    const labels = list.map(a => a.name.length > 18 ? a.name.slice(0, 18) + '…' : a.name);
    const current = list.map(a => Utils.daysBetween(a.startDate));
    const records = list.map(a => Math.max(a.record || 0, Utils.daysBetween(a.startDate)));

    if (window._achStreakChart) window._achStreakChart.destroy();
    window._achStreakChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Atual (dias)', data: current, backgroundColor: '#a855f7', borderRadius: 6, barPercentage: 0.7 },
          { label: 'Recorde (dias)', data: records, backgroundColor: 'rgba(52, 211, 153, 0.45)', borderRadius: 6, barPercentage: 0.7 }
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
          x: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#94a3b8', callback: v => v + 'd' } },
          y: { grid: { display: false }, ticks: { color: '#f8fafc', font: { weight: '600', size: 11 } } }
        }
      }
    });
  },

  // ===========================================
  // Render compact modern achievement card
  // ===========================================
  _renderCard(a) {
    const days = Utils.daysBetween(a.startDate);
    const dur = Utils.formatDaysDuration(days);
    const milestones = Utils.getMilestones();
    const savings = (a.dailyCost || 0) * days;
    const record = Math.max(a.record || 0, days);

    const nextMilestone = milestones.find(m => days < m.days);
    const prevMilestone = [...milestones].reverse().find(m => days >= m.days);
    const prevDays = prevMilestone ? prevMilestone.days : 0;
    const nextDays = nextMilestone ? nextMilestone.days : (prevMilestone ? prevMilestone.days : 1);
    const progressToNext = nextMilestone
      ? Math.min(100, Math.round(((days - prevDays) / (nextDays - prevDays)) * 100))
      : 100;
    const achievedCount = milestones.filter(m => days >= m.days).length;

    return `
      <article class="kh-ach-card" onclick="Achievements.openDetailModal('${a.id}')">
        <div class="kh-ach-top">
          <div class="kh-ach-ico">${Utils.getSvgForEmoji(a.icon || '🏆')}</div>
          <div style="flex:1;min-width:0;">
            <h3 class="kh-ach-name">${a.name}</h3>
            ${a.reason ? `<p class="kh-ach-reason">${a.reason}</p>` : ''}
          </div>
          <div class="kh-ach-counter">
            <strong>${dur.value}</strong>
            <span>${dur.unit}</span>
          </div>
        </div>

        <div class="kh-ach-prog">
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;margin-bottom:5px;">
            <span style="color:#94a3b8;">${nextMilestone ? `Próximo: <strong style="color:#e2e8f0;">${nextMilestone.label}</strong>` : 'Todos os marcos atingidos'}</span>
            <strong style="color:#c084fc;font-variant-numeric:tabular-nums;">${progressToNext}%</strong>
          </div>
          <div class="progress-bar" style="height:6px;">
            <div class="progress-bar-fill" style="width:${progressToNext}%;background:linear-gradient(90deg,#a855f7,#34d399);"></div>
          </div>
          ${nextMilestone ? `<div style="font-size:0.7rem;color:#64748b;margin-top:4px;">Faltam ${nextMilestone.days - days} dia(s) · ${days} dias totais</div>` : ''}
        </div>

        <div class="kh-ach-meta">
          <span>Recorde <strong>${record}d</strong></span>
          <span>Marcos <strong>${achievedCount}/${milestones.length}</strong></span>
          ${savings > 0 ? `<span style="color:#34d399;"><strong>${Utils.formatCurrency(savings)}</strong></span>` : `<span>Recaídas <strong>${a.relapses || 0}</strong></span>`}
        </div>

        <div class="kh-ach-foot" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-secondary sm" style="font-size:0.74rem;padding:4px 10px;" onclick="Achievements.openDetailModal('${a.id}')">Ver detalhes</button>
          <button type="button" class="btn btn-secondary sm" style="font-size:0.74rem;padding:4px 10px;" onclick="Achievements.openAchievementMedals('${a.id}')">Medalhas (${achievedCount}/10)</button>
          <div style="display:flex;gap:4px;margin-left:auto;">
            <button type="button" class="btn btn-icon btn-ghost sm" onclick="Achievements.openNotesModal('${a.id}')" title="Notas">${Utils.icons.edit}</button>
            <button type="button" class="btn btn-icon btn-ghost sm" onclick="Achievements.openModal('${a.id}')" title="Editar">${Utils.icons.settings}</button>
            <button type="button" class="btn btn-icon btn-ghost sm" onclick="Achievements.confirmReset('${a.id}')" title="Reiniciar">${Utils.icons.refresh}</button>
            <button type="button" class="btn btn-icon btn-ghost sm" onclick="Achievements.confirmDelete('${a.id}')" title="Excluir">${Utils.icons.trash}</button>
          </div>
        </div>
      </article>
    `;
  },

  openDetailModal(id) {
    const a = Store.achievements.get(id);
    if (!a) return;
    const modal = document.getElementById('achievement-detail-modal');
    const body = document.getElementById('achievement-detail-body');
    if (!modal || !body) return;

    const days = Utils.daysBetween(a.startDate);
    const dur = Utils.formatDaysDuration(days);
    const milestones = Utils.getMilestones();
    const nextMilestone = milestones.find(m => days < m.days);
    const savings = (a.dailyCost || 0) * days;
    const record = Math.max(a.record || 0, days);
    const notes = a.notes || [];

    body.innerHTML = `
      <div class="modal-header">
        <div class="kh-modal-title-wrap">
          <span class="kh-modal-icon-badge">${Utils.getSvgForEmoji(a.icon || '🏆')}</span>
          <h3 class="modal-title">${a.name}</h3>
        </div>
        <button class="modal-close" onclick="Achievements.closeDetailModal()">${Utils.icons.x}</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:16px;">
        ${a.reason ? `<p style="font-size:0.86rem;color:#cbd5e1;font-style:italic;">"${a.reason}"</p>` : ''}
        <div class="kh-borrower-metrics" style="background:rgba(168,85,247,0.08);border:1px solid rgba(168,85,247,0.22);border-radius:14px;padding:12px;">
          <div><span>Tempo Limpo</span><strong>${dur.value} ${dur.unit} (${days}d)</strong></div>
          <div><span>Recorde</span><strong style="color:#34d399;">${record} dias</strong></div>
          <div><span>${savings > 0 ? 'Economia' : 'Recaídas'}</span><strong style="color:${savings > 0 ? '#34d399' : '#fbbf24'};">${savings > 0 ? Utils.formatCurrency(savings) : (a.relapses || 0)}</strong></div>
        </div>

        <div>
          <div class="kh-bento-eyebrow" style="margin-bottom:8px;">MARCOS DA JORNADA</div>
          <div class="achievement-milestones">
            ${milestones.map(m => {
              const achieved = days >= m.days;
              const isNext = nextMilestone && m.days === nextMilestone.days;
              return `<span class="milestone ${achieved ? 'achieved' : ''} ${isNext ? 'next' : ''}">${achieved ? '✓ ' : ''}${m.label}</span>`;
            }).join('')}
          </div>
        </div>

        ${a.triggers ? `
          <div class="achievement-triggers">
            <div class="achievement-triggers-title">Gatilhos & Estratégias</div>
            <div class="achievement-triggers-text">${a.triggers}</div>
          </div>
        ` : ''}

        ${notes.length > 0 ? `
          <div>
            <div class="kh-bento-eyebrow" style="margin-bottom:8px;">ANOTAÇÕES (${notes.length})</div>
            <div style="display:flex;flex-direction:column;gap:8px;max-height:160px;overflow-y:auto;">
              ${notes.slice(-4).reverse().map(n => `
                <div style="padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);">
                  <div style="font-size:0.7rem;color:#94a3b8;">${Utils.formatDate(n.date, 'full')}</div>
                  <div style="font-size:0.82rem;color:#e2e8f0;margin-top:2px;">${n.text}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="Achievements.closeDetailModal(); Achievements.openNotesModal('${a.id}')">Notas</button>
        <button class="btn btn-secondary" onclick="Achievements.closeDetailModal(); Achievements.openModal('${a.id}')">Editar</button>
        <button class="btn btn-primary" onclick="Achievements.closeDetailModal()">Fechar</button>
      </div>
    `;
    modal.classList.add('active');
  },

  closeDetailModal() {
    const modal = document.getElementById('achievement-detail-modal');
    if (modal) modal.classList.remove('active');
  },

  // ===========================================
  // Modal Operations
  // ===========================================
  openModal(editId = null) {
    const modal = document.getElementById('achievement-modal');
    const titleEl = document.getElementById('achievement-modal-title');

    if (editId) {
      const a = Store.achievements.get(editId);
      if (!a) return;
      titleEl.textContent = 'Editar Conquista';
      document.getElementById('achievement-edit-id').value = a.id;
      document.getElementById('achievement-name').value = a.name;
      document.getElementById('achievement-reason').value = a.reason;
      document.getElementById('achievement-start').value = a.startDate ? a.startDate.split('T')[0] : '';
      document.getElementById('achievement-cost').value = a.costValue !== undefined ? a.costValue : (a.dailyCost || '');
      document.getElementById('achievement-cost-frequency').value = a.costFrequency || 'daily';
      document.getElementById('achievement-triggers').value = a.triggers || '';
      document.querySelectorAll('#achievement-emoji-grid .mood-btn').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.emoji === a.icon);
      });
    } else {
      titleEl.textContent = 'Nova Conquista';
      document.getElementById('achievement-edit-id').value = '';
      document.getElementById('achievement-name').value = '';
      document.getElementById('achievement-reason').value = '';
      document.getElementById('achievement-start').value = Utils.today();
      document.getElementById('achievement-cost').value = '';
      document.getElementById('achievement-triggers').value = '';
      document.querySelectorAll('#achievement-emoji-grid .mood-btn').forEach((btn, i) => {
        btn.classList.toggle('selected', i === 0);
      });
    }

    modal.classList.add('active');
  },

  closeModal() {
    document.getElementById('achievement-modal').classList.remove('active');
  },

  selectEmoji(btn) {
    document.querySelectorAll('#achievement-emoji-grid .mood-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
  },

  saveFromModal() {
    const name = document.getElementById('achievement-name').value.trim();
    if (!name) {
      Utils.toast('Digite o nome da conquista', 'warning');
      return;
    }

    const editId = document.getElementById('achievement-edit-id').value;
    const selectedEmoji = document.querySelector('#achievement-emoji-grid .mood-btn.selected');

    const costValue = parseFloat(document.getElementById('achievement-cost').value) || 0;
    const costFrequency = document.getElementById('achievement-cost-frequency').value;
    let dailyCost = costValue;
    if (costFrequency === 'weekly') dailyCost = costValue / 7;
    if (costFrequency === 'monthly') dailyCost = costValue / 30;

    const data = {
      name,
      icon: selectedEmoji ? selectedEmoji.dataset.emoji : '🏆',
      reason: document.getElementById('achievement-reason').value.trim(),
      startDate: document.getElementById('achievement-start').value || Utils.today(),
      costValue,
      costFrequency,
      dailyCost,
      triggers: document.getElementById('achievement-triggers').value.trim()
    };

    if (editId) {
      data.id = editId;
      const existing = Store.achievements.get(editId);
      if (existing) {
        data.timeline = existing.timeline;
        data.relapses = existing.relapses;
        data.record = existing.record;
        data.notes = existing.notes; // Preserve notes
      }
    } else {
      data.timeline = [{ type: 'start', date: new Date().toISOString(), note: 'Início da jornada' }];
      data.relapses = 0;
      data.record = 0;
      data.notes = [];
    }

    Store.achievements.save(data);
    this.closeModal();
    Utils.toast(editId ? 'Conquista atualizada!' : 'Conquista criada! 🎉', 'success');
    App.renderCurrentPage();
  },

  // ===========================================
  // Notes Modal (per achievement)
  // ===========================================
  openNotesModal(achievementId) {
    const modal = document.getElementById('achievement-notes-modal');
    const a = Store.achievements.get(achievementId);
    if (!a) return;

    document.getElementById('notes-achievement-id').value = achievementId;
    document.getElementById('notes-modal-title').textContent = `Notas — ${a.name}`;
    document.getElementById('note-text').value = '';

    this._renderNotesList(a);
    modal.classList.add('active');
  },

  closeNotesModal() {
    document.getElementById('achievement-notes-modal').classList.remove('active');
    // Refresh the main page to show updated notes previews
    App.renderCurrentPage();
  },

  _renderNotesList(a) {
    const container = document.getElementById('notes-list-container');
    const notes = a.notes || [];

    if (notes.length === 0) {
      container.innerHTML = `
        <div style="text-align:center;padding:var(--space-6);color:var(--text-muted);">
          <div style="font-size:24px;margin-bottom:var(--space-2);">📝</div>
          <p style="font-size:var(--font-sm);">Nenhuma nota ainda. Registre gatilhos, reflexões ou vitórias.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = [...notes].reverse().map(n => `
      <div style="padding:var(--space-3) 0;border-bottom:1px solid var(--border-subtle);display:flex;align-items:flex-start;gap:var(--space-3);">
        <div style="flex:1;">
          <div style="font-size:var(--font-xs);color:var(--text-muted);">${Utils.formatDate(n.date, 'full')}</div>
          <div style="font-size:var(--font-sm);color:var(--text-secondary);margin-top:4px;line-height:var(--lh-relaxed);">${n.text}</div>
        </div>
        <button class="btn btn-icon btn-ghost sm" onclick="Achievements.deleteNote('${a.id}', '${n.id}')" style="flex-shrink:0;opacity:0.5;">
          ${Utils.icons.trash}
        </button>
      </div>
    `).join('');
  },

  addNote() {
    const achievementId = document.getElementById('notes-achievement-id').value;
    const text = document.getElementById('note-text').value.trim();
    if (!text) {
      Utils.toast('Escreva algo na nota', 'warning');
      return;
    }

    const a = Store.achievements.get(achievementId);
    if (!a) return;

    if (!a.notes) a.notes = [];
    a.notes.push({
      id: Store._generateId(),
      date: new Date().toISOString(),
      text: text
    });

    Store.achievements.save(a);
    document.getElementById('note-text').value = '';
    this._renderNotesList(a);
    Utils.toast('Nota adicionada 📝', 'success');
  },

  deleteNote(achievementId, noteId) {
    const a = Store.achievements.get(achievementId);
    if (!a || !a.notes) return;

    a.notes = a.notes.filter(n => n.id !== noteId);
    Store.achievements.save(a);
    this._renderNotesList(a);
  },

  // ===========================================
  // Reset & Delete
  // ===========================================
  confirmReset(id) {
    const a = Store.achievements.get(id);
    if (!a) return;
    Utils.confirm(`Deseja reiniciar o contador de "${a.name}"?\n\nIsso registrará uma recaída no histórico e o contador voltará a zero.\nSem julgamento — o importante é recomeçar. 💪`, () => {
      // Update record if current streak is the best ever
      const currentDays = Utils.daysBetween(a.startDate);
      if (currentDays > (a.record || 0)) {
        a.record = currentDays;
      }
      // Add relapse to timeline
      if (!a.timeline) a.timeline = [];
      a.timeline.push({
        type: 'relapse',
        date: new Date().toISOString(),
        note: `Streak anterior: ${currentDays} dias`,
        previousStart: a.startDate
      });
      // Reset counter
      a.startDate = new Date().toISOString();
      if (!a.relapses) a.relapses = 0;
      a.relapses++;
      // Add restart entry
      a.timeline.push({
        type: 'restart',
        date: new Date().toISOString(),
        note: 'Recomeço'
      });

      Store.achievements.save(a);
      Utils.toast('Contador reiniciado. Bora de novo! 💪', 'info');
      App.renderCurrentPage();
    });
  },

  confirmDelete(id) {
    Utils.confirm('Tem certeza que deseja excluir esta conquista? Essa ação não pode ser desfeita.', () => {
      Store.achievements.delete(id);
      Utils.toast('Conquista removida', 'danger');
      App.renderCurrentPage();
    });
  },

  // ===========================================
  // Helpers
  // ===========================================
  _getLongestStreakDays(achievements) {
    if (achievements.length === 0) return 0;
    return Math.max(...achievements.map(a => {
      const current = Utils.daysBetween(a.startDate);
      return Math.max(current, a.record || 0);
    }));
  },

  _getTotalMilestones(achievements) {
    const milestones = Utils.getMilestones();
    let total = 0;
    achievements.forEach(a => {
      const days = Utils.daysBetween(a.startDate);
      total += milestones.filter(m => days >= m.days).length;
    });
    return total;
  },

  _getTotalSavings(achievements) {
    return achievements.reduce((sum, a) => {
      const days = Utils.daysBetween(a.startDate);
      return sum + (a.dailyCost || 0) * days;
    }, 0);
  }
};

/* ============================================
   KORHAVEN — ACHIEVEMENT AWARDS & MEDALS (1d -> 2 anos)
   10 Medalhas Exclusivas por Tempo de Conquista Ativa
   + Cenas Cinematográficas + Copy Aleatória via Meta Muse
   ============================================ */
const AchievementAwards = {
  _selectedAchId: '__all__',
  _lastFallbackIdx: -1,
  _celebToken: 0,

  TIERS: [
    { days: 180,  short: '180 DIAS',  unit: 'DIAS', num: 180,  anim: 'forge',      name: 'Base de Domínio',      tier: 'Nível I',    img: 'assets/medals/ach_1d.jpg',      hasRibbon: false, accent: '#e09145', c1: '#ffd4a8', c2: '#cd7f32', lore: '180 dias limpo: meio ano provando que sua disciplina é real.' },
    { days: 360,  short: '1 ANO',     unit: 'DIAS', num: 360,  anim: 'slash',      name: 'Soberania de 1 Ano',   tier: 'Nível II',   img: 'assets/medals/ach_3d.jpg',      hasRibbon: false, accent: '#cbd5e1', c1: '#ffffff', c2: '#94a3b8', lore: '360 dias vencendo todas as estações sem ceder um milímetro.' },
    { days: 540,  short: '540 DIAS',  unit: 'DIAS', num: 540,  anim: 'prism',      name: 'Mente Blindada',       tier: 'Nível III',  img: 'assets/medals/ach_7d.jpg',      hasRibbon: false, accent: '#38bdf8', c1: '#e0f2fe', c2: '#38bdf8', lore: 'Um ano e meio de clareza mental e controle absoluto.' },
    { days: 720,  short: '2 ANOS',    unit: 'DIAS', num: 720,  anim: 'vault',      name: 'Força de Caráter',     tier: 'Nível IV',   img: 'assets/medals/ach_14d.jpg',     hasRibbon: false, accent: '#34d399', c1: '#d1fae5', c2: '#10b981', lore: '720 dias de constância — o antigo padrão já não existe em você.' },
    { days: 900,  short: '900 DIAS',  unit: 'DIAS', num: 900,  anim: 'crown-drop', name: 'Alta Disciplina',      tier: 'Nível V',    img: 'assets/medals/medal_500h.jpg',  hasRibbon: false, accent: '#fbbf24', c1: '#fef9c3', c2: '#eab308', lore: 'Dois anos e meio sustentando postura de alto nível todos os dias.' },
    { days: 1080, short: '3 ANOS',    unit: 'DIAS', num: 1080, anim: 'vortex',     name: 'Domínio Absoluto',     tier: 'Nível VI',   img: 'assets/medals/medal_600h.jpg',  hasRibbon: false, accent: '#c084fc', c1: '#f3e8ff', c2: '#a855f7', lore: 'Três anos completos de evolução mental, física e financeira.' },
    { days: 1260, short: '1260 DIAS', unit: 'DIAS', num: 1260, anim: 'inferno',    name: 'Vontade Inquebrável',  tier: 'Nível VII',  img: 'assets/medals/medal_700h.jpg',  hasRibbon: false, accent: '#fb7185', c1: '#ffe4e6', c2: '#f43f5e', lore: 'Três anos e meio de firmeza inabalável nos dias bons e difíceis.' },
    { days: 1440, short: '4 ANOS',    unit: 'DIAS', num: 1440, anim: 'orbital',    name: 'Visão Soberana',       tier: 'Nível VIII', img: 'assets/medals/medal_800h.jpg',  hasRibbon: false, accent: '#7dd3fc', c1: '#ffffff', c2: '#7dd3fc', lore: 'Quatro anos de soberania total sobre seus impulsos e escolhas.' },
    { days: 1620, short: '1620 DIAS', unit: 'DIAS', num: 1620, anim: 'eclipse',    name: 'Elite do Autocontrole',tier: 'Nível IX',   img: 'assets/medals/medal_900h.jpg',  hasRibbon: false, accent: '#f59e0b', c1: '#fef08a', c2: '#f59e0b', lore: 'Quatro anos e meio no topo 1% de domínio próprio e caráter.' },
    { days: 1800, short: '5 ANOS',    unit: 'DIAS', num: 1800, anim: 'apex',       name: 'Legado 5 Anos',        tier: 'Ápice X',    img: 'assets/medals/medal_1000h.jpg', hasRibbon: false, accent: '#fde047', c1: '#fde047', c2: '#c084fc', lore: '1.800 dias — 5 anos de liberdade definitiva. Respeito eterno.' }
  ],

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  getAchievementsWithDays(listOverride = null) {
    const list = listOverride || ((typeof Store !== 'undefined' && Store.achievements) ? Store.achievements.getAll() : []);
    return list.map(a => {
      const days = Utils.daysBetween(a.startDate);
      const record = Math.max(a.record || 0, days);
      const savings = (a.dailyCost || 0) * days;
      return { ...a, days, record, savings };
    }).sort((a, b) => b.days - a.days);
  },

  getTotalUnlockedCount(listOverride = null) {
    const items = this.getAchievementsWithDays(listOverride);
    const maxDays = items.length > 0 ? Math.max(...items.map(i => i.days)) : 0;
    return this.TIERS.filter(t => maxDays >= t.days).length;
  },

  getSequentialProgress(tierIndex, currentDays) {
    const t = this.TIERS[tierIndex];
    const prevTarget = tierIndex === 0 ? 0 : this.TIERS[tierIndex - 1].days;
    const stepSize = Math.max(1, t.days - prevTarget);
    const unlocked = currentDays >= t.days;
    const inProgress = currentDays >= prevTarget && currentDays < t.days;
    const waiting = currentDays < prevTarget;

    const stepEarned = unlocked ? stepSize : (inProgress ? Math.max(0, currentDays - prevTarget) : 0);
    const pct = unlocked ? 100 : (inProgress ? Math.min(99, Math.round((stepEarned / stepSize) * 100)) : 0);
    const remaining = unlocked ? 0 : (inProgress ? Math.max(0, t.days - currentDays) : stepSize);

    return { unlocked, inProgress, waiting, prevTarget, stepSize, stepEarned, pct, remaining };
  },

  getMedalArt(tierObj, unlocked = true, size = 118) {
    const ribbonHtml = !tierObj.hasRibbon
      ? `<span class="kh-ach-medal-ribbon" style="--medal-accent:${tierObj.accent};--medal-c1:${tierObj.c1};">${tierObj.short}</span>`
      : '';
    return `
      <div class="kh-ach-medal-wrap" style="width:${size}px;height:${size}px;">
        <img src="${tierObj.img}" alt="Medalha ${tierObj.short} — ${this._esc(tierObj.name)}"
             width="${size}" height="${size}" loading="lazy" decoding="async"
             class="kh-medal-img ${unlocked ? 'is-unlocked' : 'is-locked'}"
             style="width:${size}px;height:${size}px;">
        ${ribbonHtml}
      </div>
    `;
  },

  selectAchievement(achId) {
    this._selectedAchId = achId || '__all__';
    const mount = document.getElementById('kh-ach-awards-mount');
    if (mount) mount.innerHTML = this.renderGallerySection();
  },

  _resolveOwnerForTier(tierDays, items, selectedAch) {
    if (selectedAch) return selectedAch;
    const earners = items.filter(a => a.days >= tierDays);
    if (earners.length > 0) return earners[0];
    return items[0] || null;
  },

  renderGallerySection() {
    const items = this.getAchievementsWithDays();
    const sel = this._selectedAchId || '__all__';
    const activeAch = sel === '__all__' ? null : items.find(a => a.id === sel) || null;
    const currentDays = activeAch ? activeAch.days : (items[0] ? items[0].days : 0);

    const unlockedCount = this.TIERS.filter(t => currentDays >= t.days).length;
    const nextTier = this.TIERS.find(t => currentDays < t.days) || this.TIERS[this.TIERS.length - 1];
    const nextPct = Math.min(100, Math.round((currentDays / nextTier.days) * 100));

    const filterPills = [
      { key: '__all__', label: `Todas (Melhor: ${items[0] ? items[0].days : 0}d)` },
      ...items.map(a => ({ key: a.id, label: `${a.name} (${a.days}d)` }))
    ];

    return `
      <section class="kh-medals-section">
        <div class="kh-medals-head">
          <div>
            <div class="kh-medals-kicker">CONDECORAÇÕES DE CONQUISTAS</div>
            <h2 class="kh-medals-title">Medalhas de Domínio · 180 Dias a 5 Anos</h2>
          </div>
          <div class="kh-medals-summary">
            <span class="kh-studio-badge">${unlockedCount}/10 Desbloqueadas</span>
            <span class="kh-medals-next">Próxima: <strong>${nextTier.name} (${nextTier.short})</strong> · ${nextPct}%</span>
          </div>
        </div>

        <div class="kh-medals-filters">
          ${filterPills.map(p => `
            <button type="button" class="kh-medal-filter-btn ${sel === p.key ? 'active' : ''}" onclick="AchievementAwards.selectAchievement('${this._esc(p.key).replace(/'/g, "\\'")}')">
              ${this._esc(p.label)}
            </button>
          `).join('')}
        </div>

        <div class="kh-medals-grid kh-medals-grid-rich">
          ${this.TIERS.map((t, idx) => {
            const p = this.getSequentialProgress(idx, currentDays);
            const owner = this._resolveOwnerForTier(t.days, items, activeAch);
            const earners = items.filter(a => a.days >= t.days);
            const achName = owner ? owner.name : 'Sem conquistas';
            const tagText = p.unlocked
              ? (earners.length > 1 && !activeAch ? `Conquistada em ${achName} +${earners.length - 1}` : `Conquistada em ${achName}`)
              : `Conquista: ${achName}`;
            const statusText = p.unlocked ? 'Conquistada' : (p.inProgress ? `${p.pct}% · Em andamento` : 'Bloqueada');
            const progressText = p.unlocked
              ? `${t.days}d / ${t.days}d`
              : (p.inProgress ? `${currentDays}d / ${t.days}d` : `0d / ${t.days}d`);
            const rightText = p.unlocked
              ? 'Meta batida'
              : (p.inProgress ? `Faltam ${p.remaining}d` : `Libera após ${p.prevTarget}d`);
            const motivoFoot = owner
              ? `${t.short} · ${owner.name} (${owner.days} dias ativos)`
              : `Crie uma conquista para desbloquear`;

            return `
              <button type="button" class="kh-medal-card kh-medal-card-rich ${p.unlocked ? 'is-unlocked' : (p.inProgress ? 'is-active-tier' : 'is-locked')}" style="--medal-accent:${t.accent};" onclick="AchievementAwards.openDetail(${t.days}, '${this._esc(sel).replace(/'/g, "\\'")}')">
                <div class="kh-medal-tier-row">
                  <span class="kh-medal-hours-pill">${t.tier} · ${t.short}</span>
                  <span class="kh-medal-status-pill ${p.unlocked ? 'ok' : (p.inProgress ? 'active' : '')}">${statusText}</span>
                </div>
                <div class="kh-medal-emblem-wrap">
                  ${this.getMedalArt(t, p.unlocked || p.inProgress, 118)}
                </div>
                <div class="kh-medal-name-lg">${t.name}</div>
                <div class="kh-medal-cat-chip">
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  <span>${this._esc(tagText)}</span>
                </div>
                <p class="kh-medal-lore">${this._esc(t.lore)}</p>
                <div class="kh-medal-stats-box">
                  <div class="kh-medal-stats-row">
                    <strong>${progressText}</strong>
                    <span>${rightText}</span>
                  </div>
                  <div class="kh-medal-bar" style="height:6px;"><div class="kh-medal-bar-fill" style="width:${p.pct}%;"></div></div>
                  <div class="kh-medal-motivo">${this._esc(motivoFoot)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  },

  openDetail(daysTarget, achId = '__all__') {
    const existing = document.getElementById('kh-ach-medal-detail-modal');
    if (existing) existing.remove();

    const tier = this.TIERS.find(t => t.days === Number(daysTarget)) || this.TIERS[0];
    const items = this.getAchievementsWithDays();
    const activeAch = (achId && achId !== '__all__') ? items.find(a => a.id === achId) : null;
    const owner = this._resolveOwnerForTier(tier.days, items, activeAch);
    const curDays = owner ? owner.days : 0;
    const unlocked = curDays >= tier.days;
    const pct = Math.min(100, Math.round((curDays / tier.days) * 100));
    const remaining = Math.max(0, tier.days - curDays);
    const achLabel = owner ? owner.name : 'Sua Conquista';

    const modal = document.createElement('div');
    modal.id = 'kh-ach-medal-detail-modal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '1150';
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width: 450px;">
        <div class="modal-header kh-studio-header">
          <div>
            <div class="kh-medals-kicker">${tier.tier} · ${tier.short} · ${this._esc(achLabel.toUpperCase())}</div>
            <h3 class="modal-title">${tier.name}</h3>
          </div>
          <button class="modal-close" onclick="document.getElementById('kh-ach-medal-detail-modal')?.remove()" aria-label="Fechar">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body kh-studio-body" style="align-items:center;text-align:center;">
          <div class="kh-medal-hero-ring" style="--medal-accent:${tier.accent};">
            ${this.getMedalArt(tier, true, 184)}
          </div>
          <div class="kh-medal-detail-chips" style="--medal-accent:${tier.accent};">
            <span class="kh-medal-detail-chip is-hours">${tier.short}</span>
            <span class="kh-medal-detail-chip is-cat">${this._esc(achLabel)}</span>
            <span class="kh-medal-detail-chip ${unlocked ? 'is-ok' : ''}">${unlocked ? 'Conquistada' : `${pct}%`}</span>
          </div>
          <div style="font-size:0.82rem;font-weight:700;color:${unlocked ? tier.accent : '#a1a1aa'};">
            ${unlocked ? `Conquistada em ${this._esc(achLabel)} (${curDays} dias ativos)` : `Faltam ${remaining} dia(s) para ${tier.short}`}
          </div>
          <div style="font-size:0.74rem;color:#a1a1aa;max-width:340px;line-height:1.45;">${this._esc(tier.lore)}</div>

          <div class="kh-studio-card kh-studio-stack" style="width:100%;text-align:left;margin-top:6px;">
            <div class="kh-studio-section-head">
              <span>Progresso por Conquista</span>
              <span style="color:#a1a1aa;">Meta: ${tier.days}d</span>
            </div>
            ${items.length > 0 ? items.map(a => {
              const aPct = Math.min(100, Math.round((a.days / tier.days) * 100));
              const aOk = a.days >= tier.days;
              return `
                <div style="display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;font-size:0.75rem;">
                    <span style="color:#e4e4e7;font-weight:600;">${this._esc(a.name)} ${aOk ? `<span class="kh-studio-badge" style="margin-left:4px;">${tier.short} ok</span>` : ''}</span>
                    <span style="color:#94a3b8;font-variant-numeric:tabular-nums;">${a.days}d / ${tier.days}d</span>
                  </div>
                  <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${aPct}%;background:${aOk ? tier.accent : '#8b5cf6'};"></div></div>
                </div>
              `;
            }).join('') : `<div class="kh-studio-hint">Crie uma conquista (0 Álcool, Parar de Fumar, Sem Luxúria, etc.) para acompanhar suas medalhas aqui.</div>`}
          </div>
        </div>
        <div class="modal-footer kh-studio-footer" style="justify-content:space-between !important;">
          <button type="button" class="btn btn-secondary sm" onclick="document.getElementById('kh-ach-medal-detail-modal')?.remove(); AchievementAwards.showCelebration(${tier.days}, '${this._esc(achLabel).replace(/'/g, "\\'")}');">Ver Cena de Prêmio</button>
          <button type="button" class="btn btn-primary sm" onclick="document.getElementById('kh-ach-medal-detail-modal')?.remove()">Fechar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);
  },

  checkAndCelebrate() {
    const items = this.getAchievementsWithDays();
    if (!items.length) return;
    const key = 'korhaven_celebrated_ach_medals';
    const raw = localStorage.getItem(key);

    // Na primeira execução, registra marcos antigos silenciosamente para não dar spam
    if (!raw) {
      const seed = [];
      items.forEach(a => {
        this.TIERS.filter(t => a.days >= t.days).forEach(t => seed.push(`${a.id}_${t.days}`));
      });
      try { localStorage.setItem(key, JSON.stringify(seed)); } catch (e) {}
      return;
    }

    let seen = [];
    try { seen = JSON.parse(raw) || []; } catch (e) {}

    for (const a of items) {
      const newly = this.TIERS.filter(t => a.days >= t.days && !seen.includes(`${a.id}_${t.days}`));
      if (newly.length > 0) {
        const top = newly[newly.length - 1];
        newly.forEach(t => seen.push(`${a.id}_${t.days}`));
        try { localStorage.setItem(key, JSON.stringify(seen)); } catch (e) {}
        this.showCelebration(top.days, a.name);
        return;
      }
    }
  },

  _pickRandomFallbackCopy(tier, firstName, achName) {
    const pool = [
      `${firstName}, ${tier.short.toLowerCase()} firme em "${achName}"! Você está provando todos os dias quem realmente manda na sua vida.`,
      `Vitória silenciosa de alto nível: ${tier.days} dias superando "${achName}". Seu caráter e sua mente ficaram mais fortes.`,
      `Parabéns, ${firstName}! Completar ${tier.short.toLowerCase()} em "${achName}" mostra autocontrole raro — siga blindado.`,
      `${tier.days} dias de domínio próprio em "${achName}". Cada dia vencido constrói a versão mais livre e poderosa de você.`,
      `Você manteve sua palavra por ${tier.short.toLowerCase()} em "${achName}". Poucos sustentam essa postura — respeito máximo.`
    ];
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this._lastFallbackIdx) idx = (idx + 1) % pool.length;
    this._lastFallbackIdx = idx;
    return pool[idx];
  },

  async _generateMuseCopy(tier, firstName, achName, token) {
    try {
      const cfg = (typeof Store !== 'undefined' && Store.haven && Store.haven.getAIConfig)
        ? Store.haven.getAIConfig()
        : null;
      const tagElInit = document.getElementById('kh-cine-copy-tag');
      if (!cfg) { if (tagElInit) tagElInit.style.display = 'none'; return; }

      const keys = cfg.apiKeys || {};
      const orKey = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim();
      const groqKey = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
      const useMuse = orKey.length > 10;
      const apiKey = useMuse ? orKey : groqKey;
      if (!apiKey || apiKey.length <= 10) {
        if (tagElInit) tagElInit.style.display = 'none';
        return;
      }

      const endpoint = useMuse
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';
      const configuredOrModel = (cfg.models && cfg.models.openrouter) || (cfg.provider === 'openrouter' ? cfg.model : '') || '';
      const model = useMuse
        ? (/muse/i.test(configuredOrModel) ? configuredOrModel : 'meta/muse-ember-1.1:free')
        : 'llama-3.3-70b-versatile';

      const angles = [
        'mentor estoico de autocontrole e caráter',
        'treinador de alta performance celebrando força mental',
        'estrategista de liberdade pessoal e disciplina',
        'narrador épico reconhecendo uma vitória de guerra interior'
      ];
      const angle = angles[Math.floor(Math.random() * angles.length)];
      const seed = Math.floor(Math.random() * 99999);

      const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };
      if (useMuse) {
        headers['HTTP-Referer'] = (typeof location !== 'undefined' && location.origin && location.origin !== 'null') ? location.origin : 'https://korhaven.app';
        headers['X-Title'] = 'Korhaven Dashboard';
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.95,
          max_tokens: 110,
          messages: [
            {
              role: 'system',
              content: `Você é o copywriter de conquistas do app Korhaven no estilo ${angle}. Escreva em português do Brasil uma mensagem curta, original e marcante de parabéns e motivação (máximo 2 frases, até 195 caracteres). Regras obrigatórias: sem emojis, sem aspas, sem markdown, mencione naturalmente o nome, o tempo de conquista (${tier.short} / ${tier.days} dias) e a conquista ("${achName}"). Nunca seja genérico. Seed #${seed}.`
            },
            {
              role: 'user',
              content: `Usuário: ${firstName}. Medalha: "${tier.name}" (${tier.tier}). Tempo ativo: ${tier.short} (${tier.days} dias) na conquista "${achName}". Crie a copy de parabéns agora.`
            }
          ]
        })
      });
      clearTimeout(timeoutId);
      if (!resp.ok) {
        const tagElErr = document.getElementById('kh-cine-copy-tag');
        if (tagElErr && this._celebToken === token) tagElErr.style.display = 'none';
        return;
      }

      const data = await resp.json();
      let text = String(data?.choices?.[0]?.message?.content || '').trim();
      text = text.replace(/^["'«»\s]+|["'«»\s]+$/g, '').replace(/\s+/g, ' ');
      if (!text || text.length < 18 || this._celebToken !== token) return;

      const msgEl = document.getElementById('kh-cine-msg-text');
      const tagEl = document.getElementById('kh-cine-copy-tag');
      if (msgEl) {
        msgEl.classList.add('is-swapping');
        setTimeout(() => {
          if (this._celebToken !== token) return;
          msgEl.textContent = text;
          msgEl.classList.remove('is-swapping');
          if (tagEl) {
            tagEl.textContent = useMuse ? 'Copy exclusiva · Meta Muse' : 'Copy exclusiva · Haven IA';
            tagEl.classList.add('is-ready');
          }
        }, 180);
      }
    } catch (e) {
      const tagElErr = document.getElementById('kh-cine-copy-tag');
      if (tagElErr && this._celebToken === token) tagElErr.style.display = 'none';
    }
  },

  showCelebration(daysTarget, achievementName = '') {
    if (typeof TimerAwards !== 'undefined' && TimerAwards.closeCelebration) {
      TimerAwards.closeCelebration(true);
    }
    const tier = this.TIERS.find(t => t.days === Number(daysTarget)) || this.TIERS[0];
    const animMode = tier.anim || 'forge';
    const stageFx = (typeof TimerAwards !== 'undefined' && TimerAwards._getStageMarkup)
      ? TimerAwards._getStageMarkup(animMode)
      : { global: '', stage: '' };
    const userName = (Store.settings && Store.settings.get) ? (Store.settings.get().userName || 'Campeão') : 'Campeão';
    const firstName = String(userName).trim().split(/\s+/)[0] || 'Campeão';
    const resolvedAch = String(achievementName || '').trim() || (this.getAchievementsWithDays()[0]?.name || 'Conquista Pessoal');
    const token = ++this._celebToken;
    const initialCopy = this._pickRandomFallbackCopy(tier, firstName, resolvedAch);
    const ribbonOverlay = !tier.hasRibbon
      ? `<span class="kh-ach-medal-ribbon is-cine" style="--medal-accent:${tier.accent};--medal-c1:${tier.c1};">${tier.short}</span>`
      : '';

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
      <div class="kh-cine-backdrop"></div>
      ${stageFx.global}

      <div class="kh-cine-content">
        <div class="kh-cine-congrats-hero">PARABÉNS, ${this._esc(firstName.toUpperCase())}!</div>
        <div class="kh-cine-kicker">CONQUISTA DESBLOQUEADA · ${tier.tier.toUpperCase()}</div>

        <div class="kh-cine-emblem-stage">
          <div class="kh-cine-aura"></div>
          ${stageFx.stage}
          <div class="kh-cine-medal-3d">
            <img src="${tier.img}"
                 alt="Medalha ${tier.short} — ${this._esc(tier.name)}"
                 class="kh-cine-medal-img">
            ${ribbonOverlay}
            <div class="kh-cine-sheen"></div>
          </div>
        </div>

        <div class="kh-cine-hours-monument">
          <span class="kh-cine-hours-num" id="kh-cine-hours-counter">0</span>
          <span class="kh-cine-hours-unit">${tier.unit}</span>
        </div>

        <h1 class="kh-cine-title">${tier.name}</h1>

        <div class="kh-cine-cat-badge">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span>CONQUISTA · ${this._esc(resolvedAch.toUpperCase())}</span>
        </div>

        <div class="kh-cine-divider"></div>
        <p class="kh-cine-msg" id="kh-cine-msg-text">${this._esc(initialCopy)}</p>
        <div class="kh-cine-copy-tag" id="kh-cine-copy-tag">Meta Muse criando sua mensagem...</div>

        <div class="kh-cine-actions">
          <button type="button" class="kh-cine-cta" onclick="TimerAwards.closeCelebration()">
            <span>Continuar Evoluindo</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    if (typeof TimerAwards !== 'undefined') {
      TimerAwards._onEscCeleb = (e) => { if (e.key === 'Escape') TimerAwards.closeCelebration(); };
      window.addEventListener('keydown', TimerAwards._onEscCeleb);
      requestAnimationFrame(() => overlay.classList.add('active'));
      TimerAwards._playVictoryChime({ hours: (this.TIERS.indexOf(tier) + 1) * 100 });
      TimerAwards._animateHoursCounter(tier.num);
      TimerAwards._launchSceneVFX(tier);
    } else {
      requestAnimationFrame(() => overlay.classList.add('active'));
    }
    this._generateMuseCopy(tier, firstName, resolvedAch, token);
  }
};
