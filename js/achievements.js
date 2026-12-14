/* ============================================
   KORHAVEN — Achievements Module
   (Revisado: progress bar, notas com data, auto-recorde)
   ============================================ */

const Achievements = {
  _activeTab: 'conquistas', // 'conquistas' | 'medals'

  setTab(tab) {
    this._activeTab = tab === 'medals' ? 'medals' : 'conquistas';
    if (typeof App !== 'undefined') App.renderCurrentPage();
  },

  openMedalsTab() {
    this._activeTab = 'medals';
    if (typeof App !== 'undefined') {
      if (App.currentPage === 'achievements') {
        App.renderCurrentPage();
      } else {
        App.navigate('achievements');
      }
    }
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

    const medalsUnlocked = (typeof TimerAwards !== 'undefined')
      ? TimerAwards.TIERS.filter(t => TimerAwards.getBreakdown().totalHours >= t.hours).length
      : 0;

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">${isMedals ? 'Sala de Medalhas' : 'Painel de Conquistas'}</h1>
            <p class="page-subtitle">${isMedals ? 'Condecorações de 100h a 1000h por categoria e evolução no Cronômetro' : 'Acompanhe seus marcos, streaks e evolução contínua'}</p>
          </div>
          <div class="page-header-right" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="kh-seg-wrap" style="grid-template-columns:repeat(2, auto);padding:3px;min-width:220px;">
              <button type="button" class="kh-seg-btn ${!isMedals ? 'active' : ''}" style="padding:7px 14px;" onclick="Achievements.setTab('conquistas')">Conquistas</button>
              <button type="button" class="kh-seg-btn ${isMedals ? 'active' : ''}" style="padding:7px 14px;" onclick="Achievements.setTab('medals')">Medalhas (${medalsUnlocked}/10)</button>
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
          <div id="kh-timer-awards-mount">${typeof TimerAwards !== 'undefined' ? TimerAwards.renderGallerySection() : ''}</div>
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
