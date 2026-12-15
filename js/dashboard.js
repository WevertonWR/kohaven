/* ============================================
   KORHAVEN — Executive Command Center Dashboard
   Visão consolidada de todos os módulos reais
   ============================================ */

const Dashboard = {
  render() {
    if (Store.goals && typeof Store.goals.evaluateSmartMilestones === 'function') {
      Store.goals.evaluateSmartMilestones();
    }

    const greeting = Utils.getGreeting();
    const now = new Date();
    const dateStr = Utils.formatDate(now.toISOString(), 'weekday');
    const today = Utils.today();
    const currentDayOfWeek = now.getDay();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    // 1. Finanças (Contas, Transações, Saldo, Investimentos, Empréstimos)
    const allTx = Store.finances ? Store.finances.getTransactions() : [];
    const accounts = (Store.finances && Store.finances.getAccounts) ? Store.finances.getAccounts() : [];
    const monthTx = allTx.filter(t => t.date && t.date.startsWith(currentMonth));
    const monthIncome = monthTx.filter(t => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const monthExpense = monthTx.filter(t => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);

    const bal = (typeof Finances !== 'undefined' && typeof Finances._computeBalanceSeries === 'function')
      ? Finances._computeBalanceSeries(allTx)
      : { currentTotal: accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0), diff: 0, pct: 0, months: [], series: [] };

    const invSum = (typeof Finances !== 'undefined' && typeof Finances._investSummary === 'function')
      ? Finances._investSummary()
      : { current: 0, yieldPct: 0, profit: 0, list: [] };

    const loans = (Store.finances && Store.finances.getLoans) ? Store.finances.getLoans() : [];
    const loanGroups = (typeof Finances !== 'undefined' && typeof Finances._groupLoansByBorrower === 'function')
      ? Finances._groupLoansByBorrower(loans)
      : [];
    const openLoans = loans.filter(l => !l.paid);
    const loanOpenPrincipal = openLoans.reduce((s, l) => s + (Number(l.principal) || 0), 0);
    const loanOpenReturn = openLoans.reduce((s, l) => s + (Number(l.totalReturn) || 0), 0);
    const loanOpenProfit = openLoans.reduce((s, l) => s + (Number(l.profit) || 0), 0);

    // 2. Evolução (Índice Real dos 5 Pilares)
    const pillars = (typeof Evolution !== 'undefined' && typeof Evolution._computeLifePillars === 'function')
      ? Evolution._computeLifePillars(Store.journal ? Store.journal.getAll() : [])
      : [];
    const activePillars = pillars.filter(p => p.hasData);
    const overallScore = activePillars.length > 0
      ? Math.round(activePillars.reduce((s, p) => s + p.val, 0) / activePillars.length)
      : 0;
    const strongestPillar = pillars.length ? [...pillars].sort((a, b) => b.val - a.val)[0] : null;

    // 3. Hábitos de Hoje
    const allHabits = Store.habits ? Store.habits.getAll() : [];
    const todayHabits = allHabits.filter(h => {
      if (h.frequency === 'specific' && Array.isArray(h.specificDays)) {
        return h.specificDays.includes(currentDayOfWeek);
      }
      return true;
    }).sort((a, b) => {
      const ta = (a.reminder && a.reminder.enabled && a.reminder.time) ? a.reminder.time : '99:99';
      const tb = (b.reminder && b.reminder.enabled && b.reminder.time) ? b.reminder.time : '99:99';
      return ta.localeCompare(tb);
    });
    const todayChecked = todayHabits.filter(h => h.checks && h.checks[today]).length;
    const habitRate = todayHabits.length > 0 ? Math.round((todayChecked / todayHabits.length) * 100) : 0;

    // 4. Metas & Conquistas
    const goals = Store.goals ? Store.goals.getAll() : [];
    const activeGoals = goals.filter(g => (g.progress || 0) < 100);
    const achievements = Store.achievements ? Store.achievements.getAll() : [];

    // 5. Foco / Timer
    const timerStats = Store.timer ? Store.timer.getStats() : { today: 0, week: 0 };

    // 6. Anotações (Caderno)
    const allNotes = Store.notes ? Store.notes.getAll().filter(n => !n.expired && n.category !== 'Expiradas') : [];
    const noteCounts = {
      mensal: allNotes.filter(n => n.type === 'fixa').length,
      diaria: allNotes.filter(n => n.type === 'diaria').length,
      livre: allNotes.filter(n => !n.type || n.type === 'prolongada').length
    };
    const recentNotes = [...allNotes].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 3);

    // 7. Biblioteca de Livros & Mídia
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const readingBooks = books.filter(b => b.status === 'reading');
    const featuredBooks = (readingBooks.length > 0 ? readingBooks : books).slice(0, 3);
    const mediaList = Store.media ? Store.media.getAll() : [];

    // 8. Treino & Corrida (Academia + Strava)
    const wkSessions = Store.workouts ? Store.workouts.getSessions() : [];
    const wkRuns = Store.runs ? Store.runs.getAll() : [];
    const wkTotalKm = wkRuns.reduce((s, r) => s + (Number(r.distanceKm) || 0), 0);
    const wkLastRun = wkRuns.length ? [...wkRuns].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] : null;
    const wkLastGym = wkSessions.length ? wkSessions[wkSessions.length - 1] : null;

    // 8. Transações Recentes
    const recentTx = [...allTx].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 4);

    return `
      <div class="kh-cmd animate-fadeIn">
        <!-- Executive Header + Quick Actions -->
        <header class="kh-cmd-header">
          <div>
            <div class="kh-cmd-date-pill">
              <span class="kh-cmd-live-dot"></span>
              <span>${dateStr}</span>
            </div>
            <h1 class="kh-cmd-title">${greeting}</h1>
            <p class="kh-cmd-sub">Central de comando — tudo que importa no seu dia em uma tela</p>
          </div>
          <div class="kh-cmd-actions">
            <button type="button" class="kh-cmd-btn primary" onclick="App.navigate('finances'); setTimeout(() => Finances.openTxModal(), 80)">
              ${Utils.icon('plus')} Transação
            </button>
            <button type="button" class="kh-cmd-btn" onclick="App.navigate('finances'); setTimeout(() => { Finances.setView('loans'); setTimeout(() => Finances.openLoanModal(), 80); }, 60)">
              ${Utils.icon('plus')} Empréstimo
            </button>
            <button type="button" class="kh-cmd-btn" onclick="App.navigate('habits')">
              ${Utils.icon('habits')} Hábitos
            </button>
            <button type="button" class="kh-cmd-btn accent" onclick="App.navigate('haven')">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
              Haven
            </button>
          </div>
        </header>

        <!-- BENTO ROW 1: Patrimônio/Saldo (5) + Cartões Apple Wallet (4) + Índice Real Radar (3) -->
        <section class="kh-bento-row-1">
          <!-- A: Patrimônio & Saldo em Tempo Real -->
          <div class="kh-bento-card kh-bento-wealth">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">SALDO TOTAL DISPONÍVEL</div>
                <div class="kh-bento-big">${Utils.formatCurrency(bal.currentTotal)}</div>
                <div class="kh-bgc-delta ${bal.diff >= 0 ? 'pos' : 'neg'}">
                  <span>${bal.diff >= 0 ? '+' : ''}${Utils.formatCurrency(bal.diff)}</span>
                  <span class="kh-bgc-pct">(${bal.pct >= 0 ? '+' : ''}${bal.pct.toFixed(1)}% · 6m)</span>
                </div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('finances')">Finanças →</button>
            </div>

            <div class="kh-bento-spark-wrap">
              <canvas id="dash-balance-spark"></canvas>
            </div>

            <div class="kh-wealth-strip">
              <button type="button" class="kh-ws-cell" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('investments'), 60)">
                <span>Investimentos</span>
                <strong>${Utils.formatCurrency(invSum.current)}</strong>
                <small style="color:${invSum.profit >= 0 ? '#34d399' : '#f87171'};">${invSum.yieldPct >= 0 ? '+' : ''}${invSum.yieldPct.toFixed(1)}% rend.</small>
              </button>
              <button type="button" class="kh-ws-cell" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('loans'), 60)">
                <span>A Receber</span>
                <strong style="color:#d8b4fe;">${Utils.formatCurrency(loanOpenReturn)}</strong>
                <small style="color:#fbbf24;">+${Utils.formatCurrency(loanOpenProfit)} juros</small>
              </button>
              <button type="button" class="kh-ws-cell" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('transactions'), 60)">
                <span>Mês Atual</span>
                <strong style="color:${monthIncome - monthExpense >= 0 ? '#34d399' : '#f87171'};">${Utils.formatCurrency(monthIncome - monthExpense)}</strong>
                <small>Entr. ${Utils.formatCurrency(monthIncome)}</small>
              </button>
            </div>
          </div>

          <!-- B: Carteira de Cartões (Apple Wallet Deck) -->
          <div class="kh-bento-card kh-bento-wallet">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">CONTAS & CARTÕES</div>
                <div class="kh-bento-title">${accounts.length > 0 ? `${accounts.length} ativo(s)` : 'Sua Carteira'}</div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('finances'); setTimeout(() => Finances.openAccountModal(), 80)">+ Cartão</button>
            </div>
            ${accounts.length > 0 && typeof Finances !== 'undefined' && typeof Finances._renderWalletDeck === 'function'
              ? Finances._renderWalletDeck(accounts)
              : `
                <div class="kh-cmd-empty">
                  <div class="kh-squircle violet"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg></div>
                  <p>Adicione seus cartões e bancos para acompanhar aqui.</p>
                  <button type="button" class="btn btn-sm btn-primary" onclick="App.navigate('finances'); setTimeout(() => Finances.openAccountModal(), 80)">+ Adicionar Cartão</button>
                </div>
              `}
          </div>

          <!-- C: Índice Real do Korhaven (Radar) -->
          <div class="kh-bento-card kh-bento-radar">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">ÍNDICE KORHAVEN</div>
                <div style="display:flex;align-items:baseline;gap:8px;">
                  <span class="kh-bento-score">${overallScore}<small>/100</small></span>
                  ${strongestPillar && strongestPillar.hasData ? `<span class="kh-bgc-pill">${strongestPillar.label}</span>` : ''}
                </div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('evolution')">Evolução →</button>
            </div>
            <div class="kh-bento-radar-wrap">
              <canvas id="dashboard-radar-chart"></canvas>
            </div>
            <div class="kh-cmd-divider" style="margin-top:10px;">
              <span>Treino (${wkSessions.length}) · Corrida (${wkTotalKm.toFixed(1)} km)</span>
              <button type="button" class="kh-bento-link" onclick="App.navigate('workouts')">Treino →</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
              <div class="kh-cmd-book-row ${wkLastGym ? 'st-done' : 'st-unread'}" onclick="App.navigate('workouts')">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastGym ? wkLastGym.name : 'Academia livre'}</span>
              </div>
              <div class="kh-cmd-book-row ${wkLastRun ? 'st-reading' : 'st-unread'}" onclick="App.navigate('workouts'); setTimeout(() => Workouts.setSubTab('run'), 60)">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastRun ? `${Number(wkLastRun.distanceKm).toFixed(1)} km` : 'Strava / Corrida'}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- BENTO ROW 2: Hábitos de Hoje (4) + Empréstimos por Cliente (4) + Metas & Conquistas (4) -->
        <section class="kh-bento-row-2">
          <!-- D: Hábitos & Evolução (Img 1 — sem checkbox simples, foco em dias executados) -->
          <div class="kh-bento-card">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">EVOLUÇÃO DIÁRIA</div>
                <div class="kh-bento-title">Hábitos <span class="kh-bento-accent">${habitRate}%</span></div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('habits')">${todayChecked}/${todayHabits.length} →</button>
            </div>
            <div class="kh-cmd-list">
              ${todayHabits.length > 0 ? todayHabits.slice(0, 5).map(h => {
                const done = !!(h.checks && h.checks[today]);
                const streak = Store.habits.getStreak ? Store.habits.getStreak(h.id) : 0;
                const totalDone = Object.values(h.checks || {}).filter(Boolean).length;
                const remTime = (h.reminder && h.reminder.enabled && h.reminder.time) ? h.reminder.time : '';
                const last7Dots = Array.from({ length: 7 }, (_, i) => {
                  const d = new Date();
                  d.setDate(d.getDate() - (6 - i));
                  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  return !!(h.checks && h.checks[iso]);
                });
                return `
                  <div class="kh-cmd-hab-evo ${done ? 'is-done' : ''}" onclick="App.navigate('habits')">
                    <div class="kh-che-top">
                      <div class="kh-che-info">
                        <strong>${h.name}</strong>
                        <span>${remTime ? `${remTime} · ` : ''}${totalDone} dia${totalDone !== 1 ? 's' : ''} executado${totalDone !== 1 ? 's' : ''}</span>
                      </div>
                      <span class="kh-che-days">
                        <strong>${streak}</strong>
                        <small>dias</small>
                      </span>
                    </div>
                    <div class="kh-che-foot">
                      <div class="kh-che-dots" aria-label="Últimos 7 dias">
                        ${last7Dots.map(ok => `<i class="${ok ? 'on' : ''}"></i>`).join('')}
                      </div>
                      <span class="kh-che-status ${done ? 'done' : 'pending'}">${done ? 'Concluído' : 'Pendente'}</span>
                    </div>
                  </div>
                `;
              }).join('') : `
                <div class="kh-cmd-empty compact">
                  <p>Nenhum hábito para hoje.</p>
                  <button type="button" class="btn btn-sm btn-primary" onclick="App.navigate('habits')">+ Criar Hábito</button>
                </div>
              `}
            </div>
          </div>

          <!-- E: Empréstimos Ativos (Agrupados por Pessoa) -->
          <div class="kh-bento-card">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">EMPRÉSTIMOS</div>
                <div class="kh-bento-title">${Utils.formatCurrency(loanOpenPrincipal)} <small style="color:#94a3b8;font-size:0.74rem;font-weight:600;">na rua</small></div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('loans'), 60)">Ver tudo →</button>
            </div>
            <div class="kh-cmd-list">
              ${loanGroups.length > 0 ? loanGroups.slice(0, 4).map(g => {
                const ini = String(g.name || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
                const isOverdue = g.overdueCount > 0;
                const isAllPaid = g.openCount === 0;
                const sk = encodeURIComponent(g.key);
                return `
                  <button type="button" class="kh-cmd-borrower" onclick="App.navigate('finances'); setTimeout(() => { Finances.setView('loans'); setTimeout(() => Finances.openBorrowerHistory('${sk}'), 90); }, 60)">
                    <span class="kh-loan-avatar" style="width:36px;height:36px;font-size:0.78rem;">
                      ${g.photo ? `<img src="${g.photo}" alt="" loading="lazy" decoding="async">` : ini}
                    </span>
                    <span class="kh-cmd-b-info">
                      <strong>${g.name}</strong>
                      <small>${g.openCount > 0 ? `${g.openCount} em aberto` : 'Tudo quitado'}${g.nextDueDate ? ` · ${Utils.formatDate(g.nextDueDate)}` : ''}</small>
                    </span>
                    <span class="kh-cmd-b-val ${isAllPaid ? 'paid' : isOverdue ? 'overdue' : ''}">
                      ${isAllPaid ? 'Pago' : Utils.formatCurrency(g.openReturn)}
                    </span>
                  </button>
                `;
              }).join('') : `
                <div class="kh-cmd-empty compact">
                  <p>Nenhum empréstimo ativo no momento.</p>
                  <button type="button" class="btn btn-sm btn-secondary" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('loans'), 60)">Abrir Empréstimos</button>
                </div>
              `}
            </div>
          </div>

          <!-- F: Metas & Conquistas -->
          <div class="kh-bento-card">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">PROPÓSITO</div>
                <div class="kh-bento-title">Metas & Conquistas</div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('goals')">Metas →</button>
            </div>
            <div class="kh-cmd-list">
              ${activeGoals.slice(0, 2).map(g => `
                <div class="kh-cmd-goal" onclick="App.navigate('goals')">
                  ${g.image ? `<img class="kh-cmd-goal-thumb" src="${g.image}" alt="" loading="lazy" decoding="async">` : `
                    <span class="kh-cmd-goal-ico">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
                    </span>
                  `}
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
                      <strong style="color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${g.title || g.name}</strong>
                      <span style="color:#c084fc;font-weight:700;">${g.progress || 0}%</span>
                    </div>
                    <div class="progress-bar" style="height:5px;">
                      <div class="progress-bar-fill" style="width:${g.progress || 0}%;"></div>
                    </div>
                  </div>
                </div>
              `).join('')}

              ${achievements.length > 0 ? `
                <div class="kh-cmd-divider">
                  <span>Conquistas Ativas (${achievements.length})</span>
                  <button type="button" class="kh-bento-link" onclick="App.navigate('achievements')">Ver →</button>
                </div>
                <div class="kh-cmd-ach-row">
                  ${achievements.slice(0, 3).map(a => {
                    const days = Utils.daysBetween(a.startDate);
                    const dur = Utils.formatDaysDuration(days);
                    return `
                      <div class="kh-cmd-ach-pill" onclick="App.navigate('achievements')">
                        <span class="kh-ach-svg">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
                        </span>
                        <div>
                          <strong>${a.name}</strong>
                          <small>${dur.value} ${dur.unit}</small>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : (activeGoals.length === 0 ? `
                <div class="kh-cmd-empty compact">
                  <p>Defina sua primeira meta ou conquista.</p>
                  <button type="button" class="btn btn-sm btn-primary" onclick="App.navigate('goals')">+ Criar Meta</button>
                </div>
              ` : '')}
            </div>
            <div class="kh-cmd-divider" style="margin-top:10px;">
              <span>Treino (${wkSessions.length}) · Corrida (${wkTotalKm.toFixed(1)} km)</span>
              <button type="button" class="kh-bento-link" onclick="App.navigate('workouts')">Treino →</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
              <div class="kh-cmd-book-row ${wkLastGym ? 'st-done' : 'st-unread'}" onclick="App.navigate('workouts')">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastGym ? wkLastGym.name : 'Academia livre'}</span>
              </div>
              <div class="kh-cmd-book-row ${wkLastRun ? 'st-reading' : 'st-unread'}" onclick="App.navigate('workouts'); setTimeout(() => Workouts.setSubTab('run'), 60)">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastRun ? `${Number(wkLastRun.distanceKm).toFixed(1)} km` : 'Strava / Corrida'}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- BENTO ROW 3: Ritmo Semanal (5) + Transações Recentes (4) + Caderno & Biblioteca (3) -->
        <section class="kh-bento-row-3">
          <!-- G: Ritmo da Semana + Heatmap 28 Dias (Novo conceito visual — Img 3) -->
          ${(() => {
            const sessions = Store.timer ? Store.timer.getSessions() : [];
            const dayInfo = (daysAgo) => {
              const d = new Date();
              d.setDate(d.getDate() - daysAgo);
              const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              const label = Utils.weekDays[d.getDay()];
              const done = allHabits.filter(h => h.checks && h.checks[iso]).length;
              const pct = allHabits.length > 0 ? Math.round((done / allHabits.length) * 100) : 0;
              const focusMin = Math.round(sessions.filter(s => (s.date || s.createdAt || '').slice(0, 10) === iso).reduce((sum, s) => sum + (s.duration || 0), 0) / 60000);
              return { iso, label, pct, focusMin, isToday: daysAgo === 0 };
            };
            const week7 = Array.from({ length: 7 }, (_, i) => dayInfo(6 - i));
            const heat28 = Array.from({ length: 28 }, (_, i) => dayInfo(27 - i));
            const weekAvg = Math.round(week7.reduce((s, x) => s + x.pct, 0) / 7);
            return `
              <div class="kh-bento-card">
                <div class="kh-bento-head">
                  <div>
                    <div class="kh-bento-eyebrow">RITMO & CONSTÂNCIA</div>
                    <div class="kh-bento-title">Semana <span class="kh-bento-accent">${weekAvg}%</span> <small style="color:#38bdf8;font-size:0.74rem;font-weight:700;margin-left:4px;">${Utils.formatHours(timerStats.week)} foco</small></div>
                  </div>
                  <button type="button" class="kh-bento-link" onclick="App.navigate('timer')">Timer →</button>
                </div>
                <div class="kh-rhythm-bars">
                  ${week7.map(d => `
                    <div class="kh-rb-col ${d.isToday ? 'today' : ''}">
                      <span class="kh-rb-pct">${d.pct}%</span>
                      <div class="kh-rb-track">
                        <div class="kh-rb-fill ${d.pct >= 80 ? 'high' : d.pct > 0 ? 'mid' : ''}" style="height:${Math.max(8, d.pct)}%;"></div>
                      </div>
                      <span class="kh-rb-day">${d.label}</span>
                      <span class="kh-rb-min">${d.focusMin > 0 ? `${d.focusMin}m` : '·'}</span>
                    </div>
                  `).join('')}
                </div>
                <div class="kh-heatmap-strip">
                  <div class="kh-hm-head">
                    <span>Últimos 28 dias</span>
                    <div class="kh-hm-legend">
                      <i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i>
                    </div>
                  </div>
                  <div class="kh-hm-grid">
                    ${heat28.map(d => {
                      const lv = d.pct >= 80 ? 'lv3' : d.pct >= 45 ? 'lv2' : d.pct > 0 ? 'lv1' : 'lv0';
                      return `<span class="kh-hm-cell ${lv} ${d.isToday ? 'today' : ''}" title="${Utils.formatDate(d.iso)}: ${d.pct}% hábitos${d.focusMin ? ` · ${d.focusMin}m foco` : ''}"></span>`;
                    }).join('')}
                  </div>
                </div>
              </div>
            `;
          })()}

          <!-- H: Transações Recentes com Logos -->
          <div class="kh-bento-card">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">MOVIMENTAÇÕES</div>
                <div class="kh-bento-title">Últimas Transações</div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('finances'); setTimeout(() => Finances.setView('transactions'), 60)">Ver tudo →</button>
            </div>
            <div class="kh-recent-tx-list">
              ${recentTx.length > 0 && typeof Finances !== 'undefined' && typeof Finances._renderTxItem === 'function'
                ? recentTx.map(t => Finances._renderTxItem(t, false)).join('')
                : `<div class="kh-cmd-empty compact"><p>Sem transações registradas.</p></div>`}
            </div>
          </div>

          <!-- I: Caderno & Biblioteca -->
          <div class="kh-bento-card">
            <div class="kh-bento-head">
              <div>
                <div class="kh-bento-eyebrow">CONHECIMENTO</div>
                <div class="kh-bento-title">Caderno & Livros</div>
              </div>
              <button type="button" class="kh-bento-link" onclick="App.navigate('notes')">Caderno →</button>
            </div>

            <div class="kh-cmd-note-counts">
              <button type="button" onclick="App.navigate('notes')"><strong>${noteCounts.mensal}</strong><span>Mensal</span></button>
              <button type="button" onclick="App.navigate('notes')"><strong>${noteCounts.diaria}</strong><span>Diária</span></button>
              <button type="button" onclick="App.navigate('notes')"><strong>${noteCounts.livre}</strong><span>Notas</span></button>
            </div>

            ${recentNotes.length > 0 ? `
              <div class="kh-cmd-mini-notes">
                ${recentNotes.slice(0, 2).map(n => `
                  <div class="kh-cmd-note-row" onclick="App.navigate('notes')">
                    <span class="kh-nb-type ${n.type === 'fixa' ? 'mensal' : n.type === 'diaria' ? 'diaria' : 'livre'}">${n.type === 'fixa' ? 'Mensal' : n.type === 'diaria' ? 'Diária' : 'Nota'}</span>
                    <span class="kh-cmd-note-title">${n.title}</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="kh-cmd-divider" style="margin-top:10px;">
              <span>Biblioteca (${books.length}) · Mídias (${mediaList.length})</span>
              <button type="button" class="kh-bento-link" onclick="App.navigate('evolution'); setTimeout(() => Evolution.setView('books'), 60)">Livros →</button>
            </div>

            ${featuredBooks.length > 0 ? `
              <div class="kh-cmd-books">
                ${featuredBooks.slice(0, 2).map(b => {
                  const st = b.status === 'done' ? 'st-done' : (b.status === 'reading' ? 'st-reading' : 'st-unread');
                  return `
                    <div class="kh-cmd-book-row ${st}" onclick="App.navigate('evolution'); setTimeout(() => Evolution.setView('books'), 60)">
                      <span class="kh-st-dot"></span>
                      <span class="kh-cmd-book-t">${b.title}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `<p style="font-size:0.78rem;color:var(--text-muted);margin-top:6px;">Nenhum livro cadastrado ainda.</p>`}
            <div class="kh-cmd-divider" style="margin-top:10px;">
              <span>Treino (${wkSessions.length}) · Corrida (${wkTotalKm.toFixed(1)} km)</span>
              <button type="button" class="kh-bento-link" onclick="App.navigate('workouts')">Treino →</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;">
              <div class="kh-cmd-book-row ${wkLastGym ? 'st-done' : 'st-unread'}" onclick="App.navigate('workouts')">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastGym ? wkLastGym.name : 'Academia livre'}</span>
              </div>
              <div class="kh-cmd-book-row ${wkLastRun ? 'st-reading' : 'st-unread'}" onclick="App.navigate('workouts'); setTimeout(() => Workouts.setSubTab('run'), 60)">
                <span class="kh-st-dot"></span>
                <span class="kh-cmd-book-t">${wkLastRun ? `${Number(wkLastRun.distanceKm).toFixed(1)} km` : 'Strava / Corrida'}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  },

  afterRender() {
    this._renderBalanceSpark();
    this._renderRadarChart();
  },

  toggleHabit(habitId) {
    Store.habits.toggleCheck(habitId, Utils.today());
    App.renderCurrentPage();
  },

  _renderBalanceSpark() {
    const canvas = document.getElementById('dash-balance-spark');
    if (!canvas || typeof Finances === 'undefined' || typeof Finances._computeBalanceSeries !== 'function') return;
    const allTx = Store.finances ? Store.finances.getTransactions() : [];
    const bal = Finances._computeBalanceSeries(allTx);
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 110);
    grad.addColorStop(0, 'rgba(168, 85, 247, 0.34)');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0.0)');

    if (window._dashBalSpark) window._dashBalSpark.destroy();
    window._dashBalSpark = new Chart(canvas, {
      type: 'line',
      data: {
        labels: bal.months.map(m => m.label),
        datasets: [{
          data: bal.series,
          borderColor: '#e9d5ff',
          backgroundColor: grad,
          fill: true,
          tension: 0.42,
          borderWidth: 2.4,
          pointRadius: bal.series.map((_, i) => i === bal.series.length - 1 ? 4.5 : 0),
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#a855f7',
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
            borderColor: 'rgba(168,85,247,0.35)',
            borderWidth: 1,
            padding: 8,
            callbacks: { label: c => Utils.formatCurrency(c.parsed.y) }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 10, weight: '600' } } },
          y: { display: false }
        }
      }
    });
  },

  _renderRadarChart() {
    const canvas = document.getElementById('dashboard-radar-chart');
    if (!canvas || typeof Evolution === 'undefined' || typeof Evolution._computeLifePillars !== 'function') return;
    const entries = Store.journal ? Store.journal.getAll() : [];
    const pillars = Evolution._computeLifePillars(entries);
    if (window._dashRadarChart) window._dashRadarChart.destroy();
    window._dashRadarChart = new Chart(canvas, {
      type: 'radar',
      data: {
        labels: pillars.map(p => p.label),
        datasets: [{
          label: 'Dados Reais',
          data: pillars.map(p => p.val),
          backgroundColor: 'rgba(168, 85, 247, 0.24)',
          borderColor: '#a855f7',
          borderWidth: 2,
          pointBackgroundColor: pillars.map(p => p.color),
          pointRadius: 3.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 220 },
        plugins: { legend: { display: false } },
        scales: {
          r: {
            min: 0,
            max: 100,
            ticks: { display: false, stepSize: 25 },
            grid: { color: 'rgba(255,255,255,0.08)' },
            angleLines: { color: 'rgba(255,255,255,0.08)' },
            pointLabels: { color: '#cbd5e1', font: { size: 10, weight: '600' } }
          }
        }
      }
    });
  },

  _renderFocusHabitsChart() {
    const canvas = document.getElementById('dash-focus-habits-chart');
    if (!canvas) return;
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({ iso, label: Utils.weekDays[d.getDay()] });
    }
    const habits = Store.habits ? Store.habits.getAll() : [];
    const sessions = Store.timer ? Store.timer.getSessions() : [];

    const habitPct = days.map(d => {
      if (!habits.length) return 0;
      const done = habits.filter(h => h.checks && h.checks[d.iso]).length;
      return Math.round((done / habits.length) * 100);
    });
    const focusMin = days.map(d => {
      const ms = sessions
        .filter(s => (s.date || s.createdAt || '').slice(0, 10) === d.iso)
        .reduce((sum, s) => sum + (s.duration || 0), 0);
      return Math.round(ms / 60000);
    });
    const maxMin = Math.max(60, ...focusMin);

    if (window._dashChart) window._dashChart.destroy();
    window._dashChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: days.map(d => d.label),
        datasets: [
          {
            type: 'line',
            label: 'Hábitos (%)',
            data: habitPct,
            borderColor: '#a855f7',
            backgroundColor: 'rgba(168, 85, 247, 0.14)',
            fill: true,
            tension: 0.38,
            borderWidth: 2.4,
            pointRadius: 3,
            yAxisID: 'y'
          },
          {
            type: 'bar',
            label: 'Foco (min)',
            data: focusMin,
            backgroundColor: 'rgba(56, 189, 248, 0.52)',
            borderRadius: 6,
            barPercentage: 0.55,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 220 },
        plugins: {
          legend: { labels: { color: '#cbd5e1', usePointStyle: true, font: { size: 11 } } },
          tooltip: {
            backgroundColor: 'rgba(13, 14, 26, 0.96)',
            borderColor: 'rgba(255,255,255,0.12)',
            borderWidth: 1,
            padding: 10
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 11, weight: '600' } } },
          y: { min: 0, max: 100, position: 'left', ticks: { color: '#c4b5fd', stepSize: 25, callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y1: { min: 0, suggestedMax: maxMin, position: 'right', ticks: { color: '#7dd3fc', callback: v => v + 'm' }, grid: { display: false } }
        }
      }
    });
  }
};
