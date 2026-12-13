/* ============================================
   KORHAVEN — Finances Module
   ============================================ */

const Finances = {
  _view: 'overview', // overview, transactions, debts, savings

  render() {
    const transactions = Store.finances.getTransactions();
    const categories = Store.finances.getCategories();
    const savingGoals = Store.finances.getSavingGoals();
    const debts = Store.finances.getDebts();

    // Calculate totals for current month
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const monthTx = transactions.filter(t => t.date && t.date.startsWith(currentMonth));

    const income = monthTx.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
    const expenses = monthTx.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
    const balance = income - expenses;
    const totalDebt = debts.reduce((s, d) => s + (d.remaining || d.total || 0), 0);

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Finanças</h1>
            <p class="page-subtitle">Controle total do seu dinheiro</p>
          </div>
          <div class="page-header-right">
            <div class="tabs">
              <div class="tab-item ${this._view === 'overview' ? 'active' : ''}" onclick="Finances.setView('overview')">Visão Geral</div>
              <div class="tab-item ${this._view === 'transactions' ? 'active' : ''}" onclick="Finances.setView('transactions')">Transações</div>
              <div class="tab-item ${this._view === 'loans' ? 'active' : ''}" onclick="Finances.setView('loans')">Empréstimos</div>
              <div class="tab-item ${this._view === 'savings' ? 'active' : ''}" onclick="Finances.setView('savings')">Metas</div>
            </div>
            <button class="btn btn-primary" onclick="${this._view === 'loans' ? 'Finances.openLoanModal()' : 'Finances.openTxModal()'}">
              ${Utils.icon('plus')} ${this._view === 'loans' ? 'Novo Empréstimo' : 'Nova Transação'}
            </button>
          </div>
        </div>

        <!-- Asymmetric Executive Financial Hero: Faturamento, Custo, Lucro & ROI -->
        ${(() => {
          const spendRatio = income > 0 ? Math.min(100, Math.round((expenses / income) * 100)) : (expenses > 0 ? 100 : 0);
          const roi = expenses > 0 ? Math.round((balance / expenses) * 100) : (income > 0 ? 100 : 0);
          return `
            <div class="kh-finance-hero stagger">
              <div class="kh-hero-panel" style="display: flex; flex-direction: column; justify-content: space-between; gap: var(--space-4);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
                  <div>
                    <div style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); font-weight: 700; margin-bottom: 6px;">Lucro Líquido do Mês</div>
                    <div style="font-size: clamp(1.9rem, 3vw, 2.5rem); font-weight: 800; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; color: ${balance >= 0 ? 'var(--text-primary)' : 'var(--danger)'};">
                      ${Utils.formatCurrency(balance)}
                    </div>
                  </div>
                  <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                    <span style="padding: 4px 10px; border-radius: 999px; font-size: 0.74rem; font-weight: 700; background: ${roi >= 0 ? 'rgba(52, 211, 153, 0.14)' : 'rgba(248, 113, 113, 0.14)'}; color: ${roi >= 0 ? 'var(--success)' : 'var(--danger)'}; border: 1px solid rgba(255,255,255,0.06);">
                      ROI ${roi >= 0 ? '+' : ''}${roi}%
                    </span>
                    <span style="font-size: 0.7rem; color: var(--text-muted);">Retorno sobre custo</span>
                  </div>
                </div>
                <div>
                  <div style="display: flex; justify-content: space-between; font-size: 0.76rem; color: var(--text-secondary); margin-bottom: 6px;">
                    <span>Custo sobre Faturamento</span>
                    <strong style="color: var(--text-primary); font-variant-numeric: tabular-nums;">${spendRatio}%</strong>
                  </div>
                  <div class="progress-bar" style="height: 8px; background: rgba(255,255,255,0.07);">
                    <div class="progress-bar-fill" style="width: ${spendRatio}%; background: ${spendRatio > 85 ? 'var(--danger)' : 'linear-gradient(90deg, var(--accent), #a855f7)'};"></div>
                  </div>
                </div>
              </div>

              <div class="kh-finance-mini-grid">
                <div class="stat-card card-degrade-azul" style="padding: var(--space-4) var(--space-5);">
                  <div class="stat-card-info">
                    <div class="stat-card-label">Faturamento (mês)</div>
                    <div class="stat-card-value" style="color:var(--success); font-size: 1.35rem;">${Utils.formatCurrency(income)}</div>
                  </div>
                  <div class="kh-squircle emerald">${Utils.icons.trendUp}</div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3);">
                  <div class="stat-card card-degrade-azul" style="padding: var(--space-4);">
                    <div class="stat-card-info">
                      <div class="stat-card-label">Custo / Despesas</div>
                      <div class="stat-card-value" style="color:var(--danger); font-size: 1.2rem;">${Utils.formatCurrency(expenses)}</div>
                    </div>
                  </div>
                  <div class="stat-card card-degrade-azul" style="padding: var(--space-4);">
                    <div class="stat-card-info">
                      <div class="stat-card-label">Dívidas</div>
                      <div class="stat-card-value" style="font-size: 1.2rem;">${Utils.formatCurrency(totalDebt)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `;
        })()}

        ${this._view === 'overview' ? this._renderOverview(transactions, monthTx, income, expenses, savingGoals) : ''}
        ${this._view === 'transactions' ? this._renderTransactions(transactions, categories) : ''}
        ${this._view === 'loans' ? this._renderLoans(Store.finances.getLoans()) : ''}
        ${this._view === 'savings' ? this._renderSavings(savingGoals) : ''}
      </div>

      <!-- Bank Accounts Modal -->
      <div class="modal-overlay" id="account-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
              </span>
              <h3 class="modal-title" id="account-modal-title">Nova Conta / Cartão</h3>
            </div>
            <button class="modal-close" onclick="Finances.closeAccountModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="acc-edit-id" value="">
            <div class="form-group">
              <label class="form-label">Banco / Nome do Cartão</label>
              <input type="text" class="form-input" id="acc-name" placeholder="Ex: Nubank, Inter, Itaú, Cartão PJ...">
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Tipo</label>
                <select class="form-input" id="acc-type">
                  <option value="conta">Conta Bancária</option>
                  <option value="cartao">Cartão / Limite</option>
                  <option value="carteira">Dinheiro / Reserva</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Saldo Disponível (R$)</label>
                <input type="number" class="form-input" id="acc-balance" placeholder="0.00" step="0.01">
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Cor do Card</label>
              <div class="kh-chip-row" id="acc-color-chips">
                ${[
                  { id: '#8b5cf6', label: 'Roxo' },
                  { id: '#f97316', label: 'Laranja' },
                  { id: '#3b82f6', label: 'Azul' },
                  { id: '#10b981', label: 'Verde' },
                  { id: '#ec4899', label: 'Rosa' }
                ].map((c, i) => `
                  <button type="button" class="kh-chip acc-color-chip ${i === 0 ? 'active' : ''}" data-val="${c.id}" onclick="Finances.setAccountColor('${c.id}')">
                    <span class="kh-dot" style="background:${c.id};"></span>${c.label}
                  </button>
                `).join('')}
              </div>
              <input type="hidden" id="acc-color" value="#8b5cf6">
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Finances.closeAccountModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveAccount()">Salvar Conta</button>
          </div>
        </div>
      </div>

      <!-- Loan Modal -->
      <div class="modal-overlay" id="loan-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              </span>
              <h3 class="modal-title">Novo Empréstimo</h3>
            </div>
            <button class="modal-close" onclick="Finances.closeLoanModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Quem pegou emprestado?</label>
              <input type="text" class="form-input" id="loan-borrower" placeholder="Nome da pessoa ou cliente...">
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Valor Emprestado (R$)</label>
                <input type="number" class="form-input" id="loan-principal" placeholder="0.00" step="0.01" min="0" oninput="Finances.updateLoanPreview()">
              </div>
              <div class="form-group">
                <label class="form-label">Juros (%)</label>
                <input type="number" class="form-input" id="loan-rate" placeholder="20" step="0.5" min="0" value="20" oninput="Finances.updateLoanPreview()">
              </div>
            </div>
            <div class="kh-hero-panel" style="padding: 12px 14px; margin-bottom: var(--space-4);">
              <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 4px;">
                <span>Faturamento (a receber):</span>
                <strong id="loan-preview-total" style="color: #ffffff;">R$ 0,00</strong>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--text-secondary);">
                <span>Lucro líquido (juros):</span>
                <strong id="loan-preview-profit" style="color: #34d399;">+R$ 0,00</strong>
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Data de Vencimento</label>
              <input type="date" class="form-input" id="loan-due" value="${Utils.today()}">
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Finances.closeLoanModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveLoan()">Salvar Empréstimo</button>
          </div>
        </div>
      </div>

      <!-- Transaction Modal -->
      <div class="modal-overlay" id="tx-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
              </span>
              <h3 class="modal-title">Nova Transação</h3>
            </div>
            <button class="modal-close" onclick="Finances.closeTxModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="tx-type" value="expense">
            <input type="hidden" id="tx-category" value="${categories[0] || 'Moradia'}">
            <div class="form-group">
              <div class="kh-seg-switch">
                <button type="button" class="kh-seg-btn active-expense" id="tx-btn-expense" onclick="Finances.setTxType('expense')" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>
                  Despesa
                </button>
                <button type="button" class="kh-seg-btn" id="tx-btn-income" onclick="Finances.setTxType('income')" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>
                  Receita
                </button>
              </div>
            </div>
            <div class="form-group">
              <div class="kh-amount-box" style="flex-direction: column; gap: 10px;">
                <div style="display: flex; align-items: center; justify-content: center; gap: 6px;">
                  <span style="font-size: 1.05rem; font-weight: 700; color: #c084fc;">R$</span>
                  <input type="number" class="form-input" id="tx-amount" placeholder="0,00" step="0.01" min="0">
                </div>
                <div class="kh-chip-row" style="justify-content: center;">
                  ${[20, 50, 100, 200].map(v => `
                    <button type="button" class="kh-chip" onclick="Finances.addQuickAmount(${v})">+R$ ${v}</button>
                  `).join('')}
                </div>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Descrição</label>
                <input type="text" class="form-input" id="tx-name" placeholder="Almoço, Salário...">
              </div>
              <div class="form-group">
                <label class="form-label">Data</label>
                <input type="date" class="form-input" id="tx-date" value="${Utils.today()}">
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Categoria</label>
              <div class="kh-chip-row" id="tx-category-chips">
                ${categories.map((c, idx) => `
                  <button type="button" class="kh-chip tx-cat-chip ${idx === 0 ? 'active' : ''}" data-val="${c}" onclick="Finances.setTxCategory('${c.replace(/'/g, "\\'")}')">${c}</button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Finances.closeTxModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveTx()">Salvar</button>
          </div>
        </div>
      </div>

      <!-- Saving Goal Modal -->
      <div class="modal-overlay" id="saving-modal">
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">Meta de Poupança</h3>
            <button class="modal-close" onclick="Finances.closeSavingModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Nome da Meta</label>
              <input type="text" class="form-input" id="saving-name" placeholder="Ex: Reserva de emergência, Viagem...">
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Valor Alvo (R$)</label>
                <input type="number" class="form-input" id="saving-target" placeholder="0.00" step="0.01" min="0">
              </div>
              <div class="form-group">
                <label class="form-label">Valor Atual (R$)</label>
                <input type="number" class="form-input" id="saving-current" placeholder="0.00" step="0.01" min="0">
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Finances.closeSavingModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveSaving()">Salvar</button>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {
    if (this._view === 'overview') {
      this._renderExpenseChart();
      this._renderCashFlowChart();
    } else if (this._view === 'transactions') {
      this._renderTxChart();
    } else if (this._view === 'loans') {
      this._renderLoansChart();
    }
  },

  _renderOverview(allTx, monthTx, income, expenses, savingGoals) {
    // Category breakdown for this month
    const expenseTx = monthTx.filter(t => t.type === 'expense');
    const categoryTotals = {};
    expenseTx.forEach(t => {
      categoryTotals[t.category || 'Outros'] = (categoryTotals[t.category || 'Outros'] || 0) + t.amount;
    });

    return `
      <div class="grid-2" style="margin-bottom: var(--space-8);">
        <!-- Cash Flow Chart -->
        <div class="card card-degrade-escuro">
          <div class="card-header">
            <h3 class="card-title">Fluxo de Caixa</h3>
          </div>
          <div class="chart-container">
            <canvas id="finance-cashflow-chart"></canvas>
          </div>
        </div>
        <!-- Expense Breakdown -->
        <div class="card card-degrade-escuro">
          <div class="card-header">
            <h3 class="card-title">Despesas por Categoria</h3>
          </div>
          <div class="chart-container">
            <canvas id="finance-expense-chart"></canvas>
          </div>
        </div>
      </div>

      <!-- Contas Bancárias / Cartões + Metas de Poupança -->
      <div class="grid-2-1">
        <!-- Bank Accounts & Cards -->
        <div class="card card-degrade-escuro">
          <div class="card-header">
            <div>
              <h3 class="card-title">Contas & Cartões</h3>
              <p style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">
                Total disponível: <strong style="color: #34d399;">${Utils.formatCurrency((Store.finances.getAccounts() || []).reduce((s, a) => s + (a.balance || 0), 0))}</strong>
              </p>
            </div>
            <button class="btn btn-sm btn-primary" onclick="Finances.openAccountModal()">
              ${Utils.icon('plus')} Adicionar
            </button>
          </div>
          ${(() => {
            const accounts = Store.finances.getAccounts();
            if (accounts.length === 0) {
              return `
                <div class="kh-empty-box">
                  <div class="kh-squircle violet">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
                  </div>
                  <div style="font-weight: 600; color: var(--text-primary); font-size: 0.92rem;">Nenhuma conta ou cartão cadastrado</div>
                  <div style="font-size: 0.8rem; color: var(--text-muted); max-width: 280px;">Adicione seus bancos e cartões para ver o saldo disponível de cada um em um só lugar.</div>
                  <button class="btn btn-sm btn-primary" onclick="Finances.openAccountModal()">+ Cadastrar Conta / Cartão</button>
                </div>
              `;
            }
            return `
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; margin-top: 8px;">
                ${accounts.map(a => `
                  <div style="position: relative; padding: 14px; border-radius: 14px; background: radial-gradient(circle at 90% 10%, ${a.color || '#8b5cf6'}28, rgba(14,12,24,0.96) 65%); border: 1px solid ${a.color || '#8b5cf6'}44; display: flex; flex-direction: column; gap: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #cbd5e1;">${a.type === 'cartao' ? 'Cartão' : a.type === 'carteira' ? 'Reserva' : 'Conta'}</span>
                      <div style="display: flex; gap: 4px;">
                        <button class="btn btn-icon btn-ghost sm" onclick="Finances.openAccountModal('${a.id}')" title="Editar">${Utils.icons.edit}</button>
                        <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteAccount('${a.id}')" title="Excluir">${Utils.icons.trash}</button>
                      </div>
                    </div>
                    <div style="font-weight: 700; font-size: 0.96rem; color: #ffffff;">${a.name}</div>
                    <div style="font-size: 1.25rem; font-weight: 800; color: ${(a.balance || 0) >= 0 ? '#34d399' : '#fca5a5'}; font-variant-numeric: tabular-nums;">
                      ${Utils.formatCurrency(a.balance || 0)}
                    </div>
                  </div>
                `).join('')}
              </div>
            `;
          })()}
        </div>

        <!-- Saving Goals -->
        <div class="card card-degrade-azul">
          <div class="card-header">
            <h3 class="card-title">Metas de Poupança</h3>
            <button class="btn btn-sm btn-secondary" onclick="Finances.openSavingModal()">
              ${Utils.icon('plus')} Nova
            </button>
          </div>
          ${savingGoals.length > 0 ? savingGoals.map(g => {
            const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
            return `
              <div style="margin-bottom: var(--space-4);">
                <div class="progress-info">
                  <span class="progress-label">${g.name}</span>
                  <span class="progress-value">${pct}%</span>
                </div>
                <div class="progress-bar">
                  <div class="progress-bar-fill" style="width: ${pct}%"></div>
                </div>
                <div style="display:flex;justify-content:space-between;margin-top:4px;">
                  <span style="font-size:var(--font-xs);color:var(--text-muted);">${Utils.formatCurrency(g.current)}</span>
                  <span style="font-size:var(--font-xs);color:var(--text-muted);">${Utils.formatCurrency(g.target)}</span>
                </div>
              </div>
            `;
          }).join('') : `
            <div class="kh-empty-box">
              <div class="kh-squircle emerald">${Utils.icons.finances}</div>
              <div style="font-weight: 600; color: var(--text-primary); font-size: 0.92rem;">Nenhuma meta de poupança</div>
              <div style="font-size: 0.8rem; color: var(--text-muted); max-width: 260px;">Defina um objetivo financeiro para acompanhar seu progresso mensal.</div>
              <button class="btn btn-sm btn-primary" style="margin-top: 4px;" onclick="Finances.openSavingModal()">+ Criar primeira meta</button>
            </div>
          `}
        </div>
      </div>
    `;
  },

  _renderTransactions(transactions, categories) {
    const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
    return `
      <div class="kh-hero-panel" style="margin-bottom: var(--space-6);">
        <div class="card-header" style="padding: 0 0 var(--space-4) 0; border-bottom: 1px solid rgba(255,255,255,0.06); margin-bottom: var(--space-4);">
          <div>
            <h3 class="card-title">Evolução de Receitas e Despesas</h3>
            <p style="font-size: 0.76rem; color: var(--text-muted); margin-top: 2px;">Comparativo mensal dos últimos 6 meses</p>
          </div>
          <span class="badge badge-accent">${transactions.length} registros</span>
        </div>
        <div class="chart-container" style="height: 220px;">
          <canvas id="finance-tx-chart"></canvas>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Histórico Completo</h3>
        </div>
        <div class="transaction-list">
          ${sorted.length > 0 ? sorted.map(t => this._renderTxItem(t, true)).join('') :
            '<div class="empty-state"><h3 class="empty-state-title">Nenhuma transação</h3></div>'}
        </div>
      </div>
    `;
  },

  _renderLoans(loans) {
    const openLoans = loans.filter(l => !l.paid);
    const paidLoans = loans.filter(l => l.paid);
    const totalPrincipalOpen = openLoans.reduce((s, l) => s + (l.principal || 0), 0);
    const totalRevenueAll = loans.reduce((s, l) => s + (l.totalReturn || 0), 0);
    const totalProfitOpen = openLoans.reduce((s, l) => s + (l.profit || 0), 0);
    const totalProfitPaid = paidLoans.reduce((s, l) => s + (l.profit || 0), 0);

    return `
      <div class="kh-telemetry-bar stagger">
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Emprestado</span>${Utils.icon('finances')}</div>
          <div class="kh-telemetry-val">${Utils.formatCurrency(totalPrincipalOpen)}</div>
          <div class="kh-telemetry-sub">${openLoans.length} em aberto</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Faturamento</span>${Utils.icon('trendUp')}</div>
          <div class="kh-telemetry-val" style="color: var(--accent-hover);">${Utils.formatCurrency(totalRevenueAll)}</div>
          <div class="kh-telemetry-sub">Total bruto gerado</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Lucro Previsto</span>${Utils.icon('zap')}</div>
          <div class="kh-telemetry-val" style="color: #fbbf24;">${Utils.formatCurrency(totalProfitOpen)}</div>
          <div class="kh-telemetry-sub">Juros a receber</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Lucro Realizado</span>${Utils.icon('check')}</div>
          <div class="kh-telemetry-val" style="color: var(--success);">${Utils.formatCurrency(totalProfitPaid)}</div>
          <div class="kh-telemetry-sub">${paidLoans.length} quitado(s)</div>
        </div>
      </div>

      <div class="kh-hero-panel" style="margin-bottom: var(--space-6);">
        <div class="card-header" style="padding: 0 0 var(--space-4) 0; border-bottom: 1px solid rgba(255,255,255,0.06); margin-bottom: var(--space-4);">
          <div>
            <h3 class="card-title">Faturamento e Lucro dos Empréstimos</h3>
            <p style="font-size: 0.76rem; color: var(--text-muted); margin-top: 2px;">Capital emprestado vs retorno total vs lucro líquido</p>
          </div>
          <button class="btn btn-sm btn-primary" onclick="Finances.openLoanModal()">${Utils.icon('plus')} Novo</button>
        </div>
        ${loans.length > 0 ? `
          <div class="chart-container" style="height: 220px;">
            <canvas id="finance-loans-chart"></canvas>
          </div>
        ` : `
          <div class="kh-empty-box">
            <div class="kh-squircle amber">${Utils.icons.finances}</div>
            <div style="font-weight: 600; color: var(--text-primary);">Nenhum empréstimo registrado</div>
            <div style="font-size: 0.8rem; color: var(--text-muted); max-width: 280px;">Registre quem pegou emprestado e os juros para acompanhar faturamento e lucro.</div>
            <button class="btn btn-sm btn-primary" onclick="Finances.openLoanModal()">+ Registrar Empréstimo</button>
          </div>
        `}
      </div>

      ${loans.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Carteira de Empréstimos</h3>
          </div>
          <div style="display: grid; gap: 10px;">
            ${[...loans].reverse().map(l => `
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid ${l.paid ? 'rgba(52,211,153,0.28)' : 'rgba(255,255,255,0.07)'}; flex-wrap: wrap;">
                <div>
                  <div style="font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 8px;">
                    <span>${l.borrower}</span>
                    <span style="font-size: 0.7rem; padding: 2px 8px; border-radius: 999px; background: ${l.paid ? 'rgba(52,211,153,0.15)' : 'rgba(251,191,36,0.14)'}; color: ${l.paid ? '#34d399' : '#fbbf24'};">${l.paid ? 'Pago' : `${l.rate || 0}% juros`}</span>
                  </div>
                  <div style="font-size: 0.76rem; color: var(--text-muted); margin-top: 3px;">
                    Emprestado: ${Utils.formatCurrency(l.principal)} · Receber: <strong style="color:#e9d5ff;">${Utils.formatCurrency(l.totalReturn)}</strong> · Venc.: ${Utils.formatDate(l.dueDate)}
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="font-weight: 700; color: #34d399; font-size: 0.9rem;">+${Utils.formatCurrency(l.profit)}</span>
                  <button class="btn btn-sm ${l.paid ? 'btn-secondary' : 'btn-primary'}" onclick="Finances.toggleLoanPaid('${l.id}')">${l.paid ? 'Reabrir' : 'Marcar Pago'}</button>
                  <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteLoan('${l.id}')">${Utils.icons.trash}</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;
  },

  _renderSavings(goals) {
    return `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Metas de Poupança</h3>
          <button class="btn btn-sm btn-primary" onclick="Finances.openSavingModal()">
            ${Utils.icon('plus')} Nova Meta
          </button>
        </div>
        ${goals.length > 0 ? `
          <div class="grid-2" style="margin-top:var(--space-4);">
            ${goals.map(g => {
              const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
              return `
                <div class="card card-sm" style="background:var(--bg-primary);">
                  <h4 style="font-size:var(--font-md);font-weight:var(--fw-semibold);margin-bottom:var(--space-3);">${g.name}</h4>
                  <div class="progress-info">
                    <span class="progress-label">${Utils.formatCurrency(g.current)} / ${Utils.formatCurrency(g.target)}</span>
                    <span class="progress-value">${pct}%</span>
                  </div>
                  <div class="progress-bar lg">
                    <div class="progress-bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div style="margin-top:var(--space-3);display:flex;gap:var(--space-2);">
                    <button class="btn btn-sm btn-secondary" onclick="Finances.deleteSaving('${g.id}')">Excluir</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="empty-state">
            <img src="assets/target_icon.jpg" class="empty-state-img" alt="Target">
            <h3 class="empty-state-title">Nenhuma meta de poupança</h3>
            <p class="empty-state-text">Defina metas como reserva de emergência, viagem, ou investimentos.</p>
          </div>
        `}
      </div>
    `;
  },

  _renderTxItem(t, showDelete = false) {
    const catEmojis = { 'Moradia':'🏠', 'Alimentação':'🍔', 'Transporte':'🚗', 'Saúde':'💊', 'Educação':'📚', 'Lazer':'🎮', 'Assinaturas':'📺', 'Roupas':'👕', 'Fatura':'💳', 'Investimentos':'📈', 'Salário':'💼', 'Freelance':'💻', 'Outros':'📌' };
    return `
      <div class="transaction-item">
        <div class="transaction-icon">${catEmojis[t.category] || '📌'}</div>
        <div class="transaction-info">
          <div class="transaction-name">${t.name || 'Sem descrição'}</div>
          <div class="transaction-date">${Utils.formatDate(t.date)} • ${t.category || 'Outros'}</div>
        </div>
        <div class="transaction-amount ${t.type}">
          ${t.type === 'income' ? '+' : '-'}${Utils.formatCurrency(t.amount)}
        </div>
        ${showDelete ? `
          <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteTx('${t.id}')" style="opacity:0.5;">
            ${Utils.icons.trash}
          </button>
        ` : ''}
      </div>
    `;
  },

  setView(view) {
    this._view = view;
    App.renderCurrentPage();
  },

  addQuickAmount(delta) {
    const inp = document.getElementById('tx-amount');
    if (!inp) return;
    const cur = parseFloat(inp.value) || 0;
    inp.value = (cur + delta).toFixed(2);
  },

  setTxCategory(cat) {
    const inp = document.getElementById('tx-category');
    if (inp) inp.value = cat;
    document.querySelectorAll('.tx-cat-chip').forEach(el => {
      el.classList.toggle('active', el.dataset.val === cat);
    });
  },

  setTxType(type) {
    const val = type === 'income' ? 'income' : 'expense';
    const inp = document.getElementById('tx-type');
    if (inp) inp.value = val;
    const expBtn = document.getElementById('tx-btn-expense');
    const incBtn = document.getElementById('tx-btn-income');
    if (expBtn) expBtn.className = `kh-seg-btn ${val === 'expense' ? 'active-expense' : ''}`;
    if (incBtn) incBtn.className = `kh-seg-btn ${val === 'income' ? 'active-income' : ''}`;
  },

  openTxModal() {
    document.getElementById('tx-modal').classList.add('active');
  },

  closeTxModal() {
    document.getElementById('tx-modal').classList.remove('active');
  },

  saveTx() {
    const name = document.getElementById('tx-name').value.trim();
    const amount = parseFloat(document.getElementById('tx-amount').value);
    if (!name || !amount) { Utils.toast('Preencha todos os campos', 'warning'); return; }

    Store.finances.saveTransaction({
      name,
      amount,
      type: document.getElementById('tx-type').value,
      date: document.getElementById('tx-date').value,
      category: document.getElementById('tx-category').value
    });

    this.closeTxModal();
    Utils.toast('Transação registrada! 💸', 'success');
    App.renderCurrentPage();
  },

  deleteTx(id) {
    Utils.confirm('Excluir esta transação?', () => {
      Store.finances.deleteTransaction(id);
      Utils.toast('Transação removida', 'danger');
      App.renderCurrentPage();
    });
  },

  openSavingModal() {
    document.getElementById('saving-modal').classList.add('active');
  },

  closeSavingModal() {
    document.getElementById('saving-modal').classList.remove('active');
  },

  saveSaving() {
    const name = document.getElementById('saving-name').value.trim();
    const target = parseFloat(document.getElementById('saving-target').value);
    if (!name || !target) { Utils.toast('Preencha os campos', 'warning'); return; }

    Store.finances.saveSavingGoal({
      name,
      target,
      current: parseFloat(document.getElementById('saving-current').value) || 0
    });

    this.closeSavingModal();
    Utils.toast('Meta de poupança criada! 🎯', 'success');
    App.renderCurrentPage();
  },

  deleteSaving(id) {
    Utils.confirm('Excluir esta meta?', () => {
      const goals = Store.finances.getSavingGoals().filter(g => g.id !== id);
      localStorage.setItem('korhaven_saving_goals', JSON.stringify(goals));
      Utils.toast('Meta removida', 'danger');
      App.renderCurrentPage();
    });
  },

  _renderExpenseChart() {
    const canvas = document.getElementById('finance-expense-chart');
    if (!canvas) return;

    const transactions = Store.finances.getTransactions();
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    const monthExpenses = transactions.filter(t => t.type === 'expense' && t.date && t.date.startsWith(currentMonth));

    const categoryTotals = {};
    monthExpenses.forEach(t => {
      categoryTotals[t.category || 'Outros'] = (categoryTotals[t.category || 'Outros'] || 0) + t.amount;
    });

    const entries = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
    const sortedGroups = entries.map(([category, amount]) => ({ category, amount }));

    if (entries.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = "14px 'Remixa', 'Philosopher', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados suficientes', canvas.width / 2, canvas.height / 2);
      return;
    }

    const ctx = canvas.getContext('2d');
    const blueGrad = ctx.createLinearGradient(0, 0, 0, 300);
    blueGrad.addColorStop(0, '#7c3aed');
    blueGrad.addColorStop(1, '#a855f7');

    const colors = [blueGrad, '#a855f7', '#c084fc', '#e9d5ff', '#7c3aed', '#5b21b6', '#f3e8ff', '#9333ea', '#4c1d95', '#6d28d9'];

    if (window._finExpenseChart) window._finExpenseChart.destroy();
    
    const totalExpenses = monthExpenses.reduce((sum, t) => sum + t.amount, 0);

    const centerTextPlugin = {
      id: 'centerText',
      beforeDraw: function(chart) {
        const ctx = chart.ctx;
        ctx.restore();
        
        const meta = chart.getDatasetMeta(0);
        if (!meta.data || !meta.data.length) return;
        
        const centerX = meta.data[0].x;
        const centerY = meta.data[0].y;
        
        ctx.textBaseline = 'middle';
        
        const text = Utils.formatCurrency(totalExpenses);
        ctx.font = "bold 16px 'Remixa', 'Philosopher', sans-serif";
        ctx.fillStyle = '#f3e8ff';
        ctx.fillText(text, centerX - ctx.measureText(text).width / 2, centerY - 6);
        
        const subText = 'Total';
        ctx.font = "11px 'Remixa', 'Philosopher', sans-serif";
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillText(subText, centerX - ctx.measureText(subText).width / 2, centerY + 12);
        
        ctx.save();
      }
    };

    window._finExpenseChart = new Chart(canvas, {
      plugins: [centerTextPlugin],
      type: 'doughnut',
      data: {
        labels: sortedGroups.map(g => g.category),
        datasets: [{
          data: sortedGroups.map(g => g.amount),
          backgroundColor: colors.slice(0, sortedGroups.length),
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
            borderColor: 'rgba(255,255,255,0.1)', 
            borderWidth: 1, 
            cornerRadius: 8, 
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: { label: (ctx) => `${ctx.label}: ${Utils.formatCurrency(ctx.parsed)}` }
          }
        }
      }
    });
  },

  _renderCashFlowChart() {
    const canvas = document.getElementById('finance-cashflow-chart');
    if (!canvas) return;

    const transactions = Store.finances.getTransactions();
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
    }

    const incomeData = months.map(m => transactions.filter(t => t.type === 'income' && t.date && t.date.startsWith(m)).reduce((s, t) => s + t.amount, 0));
    const expenseData = months.map(m => transactions.filter(t => t.type === 'expense' && t.date && t.date.startsWith(m)).reduce((s, t) => s + t.amount, 0));
    const labels = months.map(m => Utils.months[parseInt(m.split('-')[1]) - 1]);

    const ctx = canvas.getContext('2d');
    
    // Create rich gradients
    const incomeGrad = ctx.createLinearGradient(0, 0, 0, 300);
    incomeGrad.addColorStop(0, '#a855f7');
    incomeGrad.addColorStop(1, 'rgba(124, 58, 237, 0.2)');

    const expenseGrad = ctx.createLinearGradient(0, 0, 0, 300);
    expenseGrad.addColorStop(0, '#7c3aed');
    expenseGrad.addColorStop(1, 'rgba(124, 58, 237, 0.2)');

    if (window._finCashFlowChart) window._finCashFlowChart.destroy();
    window._finCashFlowChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Receitas',
            data: incomeData,
            backgroundColor: incomeGrad,
            hoverBackgroundColor: '#7c3aed',
            borderColor: '#e9d5ff',
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false,
            barPercentage: 0.6,
            categoryPercentage: 0.8
          },
          {
            label: 'Despesas',
            data: expenseData,
            backgroundColor: expenseGrad,
            hoverBackgroundColor: '#5b21b6',
            borderColor: '#f3e8ff',
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false,
            barPercentage: 0.6,
            categoryPercentage: 0.8
          }
        ]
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
            backgroundColor: 'rgba(3, 4, 94, 0.95)',
            titleColor: '#f3e8ff', 
            bodyColor: '#e9d5ff',
            borderColor: 'rgba(255,255,255,0.1)', 
            borderWidth: 1, 
            cornerRadius: 8, 
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${Utils.formatCurrency(ctx.parsed.y)}` }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: 'rgba(255, 255, 255, 0.9)', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif" } } 
          },
          y: {
            beginAtZero: true,
            grid: {
              color: 'rgba(233, 213, 255, 0.05)',
              drawBorder: false
            },
            ticks: { color: 'rgba(255, 255, 255, 0.9)', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif" }, callback: v => 'R$' + v, padding: 10 },
            border: { display: false }
          }
        }
      }
    });
  },

  openAccountModal(editId = null) {
    const acc = editId ? Store.finances.getAccounts().find(a => a.id === editId) : null;
    document.getElementById('account-modal-title').textContent = acc ? 'Editar Conta / Cartão' : 'Nova Conta / Cartão';
    document.getElementById('acc-edit-id').value = acc ? acc.id : '';
    document.getElementById('acc-name').value = acc ? acc.name : '';
    document.getElementById('acc-type').value = acc ? (acc.type || 'conta') : 'conta';
    document.getElementById('acc-balance').value = acc ? (acc.balance || 0) : '';
    this.setAccountColor(acc ? (acc.color || '#8b5cf6') : '#8b5cf6');
    document.getElementById('account-modal').classList.add('active');
  },

  closeAccountModal() {
    document.getElementById('account-modal').classList.remove('active');
  },

  setAccountColor(color) {
    const inp = document.getElementById('acc-color');
    if (inp) inp.value = color;
    document.querySelectorAll('.acc-color-chip').forEach(el => {
      el.classList.toggle('active', el.dataset.val === color);
    });
  },

  saveAccount() {
    const id = document.getElementById('acc-edit-id').value;
    const name = (document.getElementById('acc-name').value || '').trim();
    const type = document.getElementById('acc-type').value || 'conta';
    const balance = parseFloat(document.getElementById('acc-balance').value) || 0;
    const color = document.getElementById('acc-color').value || '#8b5cf6';
    if (!name) { Utils.toast('Informe o nome do banco ou cartão.', 'warning'); return; }
    Store.finances.saveAccount({ id: id || undefined, name, type, balance, color });
    this.closeAccountModal();
    Utils.toast('Conta salva!', 'success');
    App.renderCurrentPage();
  },

  deleteAccount(id) {
    Utils.confirm('Remover esta conta/cartão?', () => {
      Store.finances.deleteAccount(id);
      App.renderCurrentPage();
    });
  },

  openLoanModal() {
    document.getElementById('loan-borrower').value = '';
    document.getElementById('loan-principal').value = '';
    document.getElementById('loan-rate').value = '20';
    document.getElementById('loan-due').value = Utils.today();
    this.updateLoanPreview();
    document.getElementById('loan-modal').classList.add('active');
  },

  closeLoanModal() {
    document.getElementById('loan-modal').classList.remove('active');
  },

  updateLoanPreview() {
    const principal = parseFloat(document.getElementById('loan-principal')?.value) || 0;
    const rate = parseFloat(document.getElementById('loan-rate')?.value) || 0;
    const profit = principal * (rate / 100);
    const total = principal + profit;
    const totEl = document.getElementById('loan-preview-total');
    const profEl = document.getElementById('loan-preview-profit');
    if (totEl) totEl.textContent = Utils.formatCurrency(total);
    if (profEl) profEl.textContent = '+' + Utils.formatCurrency(profit);
  },

  saveLoan() {
    const borrower = (document.getElementById('loan-borrower')?.value || '').trim();
    const principal = parseFloat(document.getElementById('loan-principal')?.value);
    const rate = parseFloat(document.getElementById('loan-rate')?.value) || 0;
    const dueDate = document.getElementById('loan-due')?.value || Utils.today();
    if (!borrower || isNaN(principal) || principal <= 0) {
      Utils.toast('Informe o nome e o valor emprestado.', 'warning');
      return;
    }
    const profit = principal * (rate / 100);
    Store.finances.saveLoan({
      borrower,
      principal,
      rate,
      profit,
      totalReturn: principal + profit,
      dueDate,
      paid: false
    });
    this.closeLoanModal();
    Utils.toast('Empréstimo registrado!', 'success');
    App.renderCurrentPage();
  },

  toggleLoanPaid(id) {
    const loan = Store.finances.getLoans().find(l => l.id === id);
    if (!loan) return;
    Store.finances.saveLoan({ id: loan.id, paid: !loan.paid });
    App.renderCurrentPage();
  },

  deleteLoan(id) {
    Utils.confirm('Remover este empréstimo?', () => {
      Store.finances.deleteLoan(id);
      App.renderCurrentPage();
    });
  },

  _renderTxChart() {
    const canvas = document.getElementById('finance-tx-chart');
    if (!canvas) return;
    const transactions = Store.finances.getTransactions();
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const incomeData = months.map(m => transactions.filter(t => t.type === 'income' && t.date && t.date.startsWith(m)).reduce((s, t) => s + t.amount, 0));
    const expenseData = months.map(m => transactions.filter(t => t.type === 'expense' && t.date && t.date.startsWith(m)).reduce((s, t) => s + t.amount, 0));
    const labels = months.map(m => Utils.months[parseInt(m.split('-')[1], 10) - 1]);

    if (window._finTxChart) window._finTxChart.destroy();
    window._finTxChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Receitas', data: incomeData, borderColor: '#34d399', backgroundColor: 'rgba(52, 211, 153, 0.14)', fill: true, tension: 0.35, borderWidth: 2.5, pointRadius: 4 },
          { label: 'Despesas', data: expenseData, borderColor: '#a855f7', backgroundColor: 'rgba(168, 85, 247, 0.14)', fill: true, tension: 0.35, borderWidth: 2.5, pointRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#e2e8f0', usePointStyle: true } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
          y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', callback: v => 'R$' + v } }
        }
      }
    });
  },

  _renderLoansChart() {
    const canvas = document.getElementById('finance-loans-chart');
    if (!canvas) return;
    const loans = Store.finances.getLoans().slice(-6);
    if (loans.length === 0) return;

    if (window._finLoansChart) window._finLoansChart.destroy();
    window._finLoansChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: loans.map(l => l.borrower),
        datasets: [
          { label: 'Emprestado', data: loans.map(l => l.principal || 0), backgroundColor: 'rgba(148, 163, 184, 0.45)', borderRadius: 6 },
          { label: 'Faturamento', data: loans.map(l => l.totalReturn || 0), backgroundColor: '#a855f7', borderRadius: 6 },
          { label: 'Lucro', data: loans.map(l => l.profit || 0), backgroundColor: '#34d399', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#e2e8f0', usePointStyle: true } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
          y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', callback: v => 'R$' + v } }
        }
      }
    });
  }
};
