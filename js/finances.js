/* ============================================
   KORHAVEN — Finances Module
   ============================================ */

const Finances = {
  _view: 'overview', // overview, transactions, debts, savings
  _activeCardIdx: 0,

  _datePickerHtml(id, isoVal = '') {
    const val = isoVal || Utils.today();
    const disp = val ? Utils.formatDate(val) : Utils.formatDate(Utils.today());
    return `
      <div class="korhaven-picker-trigger" onclick="Picker.openDate('${id}')">
        <div class="trigger-icon">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        </div>
        <span class="trigger-value" id="${id}-display">${disp}</span>
        <input type="hidden" id="${id}" value="${val}">
      </div>
    `;
  },

  _setDateField(id, isoVal) {
    const val = isoVal || Utils.today();
    if (typeof Picker !== 'undefined' && typeof Picker.setTrigger === 'function') {
      Picker.setTrigger(id, val, 'date');
    } else {
      const inp = document.getElementById(id);
      if (inp) inp.value = val;
      const disp = document.getElementById(`${id}-display`);
      if (disp) disp.textContent = Utils.formatDate(val);
    }
  },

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
              <div class="tab-item ${this._view === 'investments' ? 'active' : ''}" onclick="Finances.setView('investments')">Investimentos</div>
            </div>
            <button class="btn btn-primary" onclick="${this._view === 'loans' ? 'Finances.openLoanModal()' : this._view === 'investments' ? 'Finances.openInvestModal()' : 'Finances.openTxModal()'}">
              ${Utils.icon('plus')} ${this._view === 'loans' ? 'Novo Empréstimo' : this._view === 'investments' ? 'Novo Investimento' : 'Nova Transação'}
            </button>
          </div>
        </div>

        <!-- Asymmetric Executive Financial Hero: Faturamento, Custo, Lucro & ROI -->
        ${(this._view === 'overview' || this._view === 'transactions') ? (() => {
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
        })() : ''}

        ${this._view === 'overview' ? this._renderOverview(transactions, monthTx, income, expenses, savingGoals) : ''}
        ${this._view === 'transactions' ? this._renderTransactions(transactions, categories) : ''}
        ${this._view === 'loans' ? this._renderLoans(Store.finances.getLoans()) : ''}
        ${this._view === 'investments' ? this._renderInvestments() : ''}
      </div>

      <!-- Image Viewer -->
      <div class="modal-overlay" id="fin-image-viewer" onclick="if(event.target===this)this.classList.remove('active')">
        <div class="modal" style="max-width: 520px;">
          <div class="modal-header">
            <h3 class="modal-title" id="fin-image-viewer-title">Comprovante</h3>
            <button class="modal-close" onclick="document.getElementById('fin-image-viewer').classList.remove('active')">${Utils.icons.x}</button>
          </div>
          <div class="modal-body" style="display:flex;justify-content:center;">
            <img id="fin-image-viewer-img" src="" alt="Imagem" style="max-width:100%;max-height:70dvh;border-radius:12px;object-fit:contain;">
          </div>
        </div>
      </div>

      <!-- Investment Modal -->
      <div class="modal-overlay" id="invest-modal">
        <div class="modal" style="max-width: 560px;">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge" style="background: radial-gradient(circle at 50% 72%, rgba(52, 211, 153, 0.4), rgba(14, 22, 20, 0.96) 76%); color:#a7f3d0;">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
              </span>
              <h3 class="modal-title" id="invest-modal-title">Novo Investimento</h3>
            </div>
            <button class="modal-close" onclick="Finances.closeInvestModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="inv-edit-id" value="">
            <input type="hidden" id="inv-type" value="cdb">
            <div class="form-group">
              <label class="form-label">Tipo de Investimento</label>
              <div class="kh-inv-type-grid">
                ${this._investTypes().map((t, i) => `
                  <button type="button" class="kh-inv-type ${i === 0 ? 'active' : ''}" data-val="${t.id}" style="--inv-c:${t.color};" onclick="Finances.setInvestType('${t.id}')">
                    <span class="kh-inv-type-dot"></span>${t.label}
                  </button>
                `).join('')}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Nome do Investimento</label>
              <input type="text" class="form-input" id="inv-name" placeholder="Ex: CDB 110% CDI, Reserva de emergência...">
            </div>
            <div class="kh-inv-amount">
              <div>
                <span class="kh-inv-amount-label">Vou investir agora</span>
                <div class="kh-inv-amount-row"><span>R$</span><input type="number" id="inv-amount" placeholder="0,00" step="0.01" min="0" oninput="Finances.updateInvestPreview()"></div>
              </div>
              <div>
                <span class="kh-inv-amount-label">Quero chegar em</span>
                <div class="kh-inv-amount-row"><span>R$</span><input type="number" id="inv-target" placeholder="10.000" step="0.01" min="0" oninput="Finances.updateInvestPreview()"></div>
              </div>
            </div>
            <div class="form-row" style="margin-top: 12px;">
              <div class="form-group">
                <label class="form-label">Rendimento (% ao ano)</label>
                <input type="number" class="form-input" id="inv-rate" placeholder="12" step="0.1" min="0" oninput="Finances.updateInvestPreview()">
                <div class="kh-chip-row" style="margin-top:6px;">
                  ${[6.2, 10.5, 12, 13.5].map(r => `<button type="button" class="kh-chip" style="padding:3px 9px;font-size:0.7rem;" onclick="document.getElementById('inv-rate').value='${r}';Finances.updateInvestPreview()">${String(r).replace('.', ',')}%</button>`).join('')}
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Aporte mensal planejado</label>
                <input type="number" class="form-input" id="inv-monthly" placeholder="0,00" step="0.01" min="0" oninput="Finances.updateInvestPreview()">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Onde está investido</label>
                <input type="text" class="form-input" id="inv-institution" list="inv-institution-list" placeholder="Nubank, Inter, XP...">
                <datalist id="inv-institution-list">
                  ${Store.finances.getAccounts().map(a => `<option value="${a.name}">`).join('')}
                </datalist>
              </div>
              <div class="form-group">
                <label class="form-label">Data do aporte</label>
                ${this._datePickerHtml('inv-date', Utils.today())}
              </div>
            </div>
            <div class="kh-inv-projection" id="inv-projection">
              <div><span>Em 12 meses</span><strong id="inv-proj-total">R$ 0,00</strong></div>
              <div><span>Lucro estimado</span><strong id="inv-proj-profit" style="color:#34d399;">+R$ 0,00</strong></div>
              <div><span>Juros / mês</span><strong id="inv-proj-month">R$ 0,00</strong></div>
              <div><span>Meta atingida em</span><strong id="inv-proj-eta">—</strong></div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Finances.closeInvestModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveInvestment()">Salvar Investimento</button>
          </div>
        </div>
      </div>

      <!-- Investment Movement Modal -->
      <div class="modal-overlay" id="invest-move-modal">
        <div class="modal" style="max-width: 420px;">
          <div class="modal-header">
            <h3 class="modal-title" id="inv-move-title">Novo Aporte</h3>
            <button class="modal-close" onclick="document.getElementById('invest-move-modal').classList.remove('active')">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="inv-move-id" value="">
            <input type="hidden" id="inv-move-type" value="aporte">
            <div class="kh-seg-switch" style="margin-bottom: 12px;">
              <button type="button" class="kh-seg-btn active-income" id="inv-move-btn-aporte" onclick="Finances.setMoveType('aporte')">Aporte</button>
              <button type="button" class="kh-seg-btn" id="inv-move-btn-saque" onclick="Finances.setMoveType('saque')">Saque</button>
            </div>
            <div class="kh-amount-box" style="margin-bottom: 12px;">
              <span style="font-size: 1.05rem; font-weight: 700; color: #c084fc;">R$</span>
              <input type="number" class="form-input" id="inv-move-amount" placeholder="0,00" step="0.01" min="0">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Data</label>
              ${this._datePickerHtml('inv-move-date', Utils.today())}
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="document.getElementById('invest-move-modal').classList.remove('active')">Cancelar</button>
            <button class="btn btn-primary" onclick="Finances.saveMovement()">Confirmar</button>
          </div>
        </div>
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
            <div id="acc-preview" style="margin-bottom: 14px; display:flex; justify-content:center;"></div>
            <div class="form-group">
              <label class="form-label">Escolha seu banco</label>
              <div class="kh-chip-row">
                ${['Nubank', 'C6 Bank', 'Inter', 'XP', 'Mercado Pago', 'Itaú', 'Bradesco', 'Banco do Brasil', 'Santander', 'Caixa', 'PicPay', 'PagBank'].map(b => `
                  <button type="button" class="kh-chip" style="padding:4px 10px;font-size:0.72rem;" onclick="document.getElementById('acc-name').value='${b}';Finances.previewAccount()">
                    <span class="kh-dot" style="background:${this._bankBrand(b).dot};"></span>${b}
                  </button>
                `).join('')}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Banco / Nome do Cartão</label>
              <input type="text" class="form-input" id="acc-name" placeholder="Ex: Nubank, Inter, Itaú, Cartão PJ..." oninput="Finances.previewAccount()">
            </div>
            <div class="form-group">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                <label class="form-label" style="margin-bottom:0;">Nome do Titular no Cartão</label>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.74rem;color:var(--text-secondary);cursor:pointer;">
                  <input type="checkbox" id="acc-show-holder" checked onchange="Finances.previewAccount()" style="accent-color:var(--accent);width:15px;height:15px;">
                  Exibir no cartão
                </label>
              </div>
              <input type="text" class="form-input" id="acc-holder" placeholder="Ex: Weverton Ricardo" oninput="Finances.previewAccount()">
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Tipo</label>
                <select class="form-input" id="acc-type" onchange="Finances.previewAccount()">
                  <option value="conta">Conta Bancária</option>
                  <option value="cartao">Cartão / Limite</option>
                  <option value="carteira">Dinheiro / Reserva</option>
                </select>
              </div>
              <div class="form-group">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
                  <label class="form-label" style="margin:0;">Saldo Disponível (R$)</label>
                  <button type="button" id="acc-sync-bal-btn" class="kh-tx-add-card-link" style="display:none;" onclick="Finances.syncAccountBalanceInModal()">Sincronizar transações</button>
                </div>
                <input type="number" class="form-input" id="acc-balance" placeholder="0.00" step="0.01" oninput="Finances.previewAccount()">
              </div>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Cor do Card (usada se o banco não for reconhecido)</label>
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

      <!-- Borrower History Modal -->
      <div class="modal-overlay" id="borrower-history-modal" onclick="if(event.target===this)Finances.closeBorrowerHistory()">
        <div class="modal" style="max-width: 600px;" id="borrower-history-body"></div>
      </div>

      <!-- Loan Modal -->
      <div class="modal-overlay" id="loan-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              </span>
              <h3 class="modal-title" id="loan-modal-title">Novo Empréstimo</h3>
            </div>
            <button class="modal-close" onclick="Finances.closeLoanModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="loan-edit-id" value="">
            <input type="hidden" id="loan-borrower-id" value="">
            <input type="hidden" id="loan-photo" value="">
            <input type="hidden" id="loan-receipt" value="">
            <div id="loan-saved-borrowers-wrap" style="margin-bottom:12px;"></div>
            <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;">
              <label class="kh-loan-avatar-pick" title="Foto de quem pegou">
                <img id="loan-photo-preview" src="" alt="" style="display:none;">
                <span id="loan-photo-ph">${Utils.icons.plus}<small>Foto</small></span>
                <input type="file" accept="image/*" style="display:none;" onchange="Finances.pickLoanImage(this, 'photo')">
              </label>
              <div style="flex:1;display:grid;gap:8px;">
                <input type="text" class="form-input" id="loan-borrower" placeholder="Quem pegou emprestado?">
                <input type="tel" class="form-input" id="loan-phone" placeholder="Telefone / contato (opcional)">
              </div>
            </div>
            <div class="kh-amount-box" style="flex-direction:column;gap:8px;margin-bottom:12px;">
              <span style="font-size:0.72rem;color:var(--text-muted);font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Valor emprestado</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span style="font-size: 1.05rem; font-weight: 700; color: #c084fc;">R$</span>
                <input type="number" class="form-input" id="loan-principal" placeholder="0,00" step="0.01" min="0" oninput="Finances.updateLoanPreview()">
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Juros (%)</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <input type="number" class="form-input" id="loan-rate" placeholder="20" step="0.5" min="0" value="20" oninput="Finances.updateLoanPreview()" style="max-width:96px;">
                <div class="kh-chip-row">
                  ${[10, 15, 20, 30, 50].map(r => `<button type="button" class="kh-chip" style="padding:4px 10px;" onclick="document.getElementById('loan-rate').value=${r};Finances.updateLoanPreview()">${r}%</button>`).join('')}
                </div>
              </div>
            </div>
            <div class="kh-inv-projection" style="margin-bottom:12px;">
              <div><span>Total a receber</span><strong id="loan-preview-total">R$ 0,00</strong></div>
              <div><span>Lucro (juros)</span><strong id="loan-preview-profit" style="color:#34d399;">+R$ 0,00</strong></div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Data que pegou</label>
                ${this._datePickerHtml('loan-date', Utils.today())}
              </div>
              <div class="form-group">
                <label class="form-label">Vai pagar em</label>
                ${this._datePickerHtml('loan-due', Utils.today())}
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Comprovante (Pix / transferência)</label>
              <label class="kh-receipt-pick">
                <img id="loan-receipt-preview" src="" alt="" style="display:none;">
                <span id="loan-receipt-ph">${Utils.icons.plus} Anexar imagem do comprovante</span>
                <input type="file" accept="image/*" style="display:none;" onchange="Finances.pickLoanImage(this, 'receipt')">
              </label>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Observações</label>
              <textarea class="form-input" id="loan-notes" rows="2" placeholder="Combinados, forma de pagamento, parcelas..."></textarea>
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
            <input type="hidden" id="tx-account-id" value="">
            <input type="hidden" id="tx-receipt-data" value="">
            <input type="file" id="tx-receipt-file" accept="image/*" style="display:none;" onchange="Finances.handleReceiptUpload(this)">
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
            <!-- Scanner Inteligente de Comprovante com IA -->
            <div class="form-group">
              <div class="kh-receipt-scanner" id="tx-receipt-scanner" onclick="document.getElementById('tx-receipt-file')?.click()">
                <div class="kh-rs-preview" id="tx-rs-preview">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/><path d="M8 8h8"/><path d="M8 16h5"/></svg>
                </div>
                <div class="kh-rs-info">
                  <div class="kh-rs-title" id="tx-rs-title">Ler Comprovante com IA</div>
                  <div class="kh-rs-sub" id="tx-rs-sub">Print do PIX, cartão ou foto da notinha — preenche tudo</div>
                </div>
                <div class="kh-rs-actions" onclick="event.stopPropagation()">
                  <button type="button" class="kh-rs-btn" id="tx-rs-btn" onclick="document.getElementById('tx-receipt-file')?.click()">Enviar Foto</button>
                  <button type="button" class="kh-rs-clear" id="tx-rs-clear" style="display:none;" onclick="Finances.clearReceipt()" title="Remover comprovante">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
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
            <div class="form-group">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <label class="form-label" style="margin:0;">Conta / Cartão</label>
                <button type="button" class="kh-tx-add-card-link" onclick="Finances.closeTxModal(); Finances.openAccountModal();">+ Novo cartão</button>
              </div>
              <div class="kh-mini-card-rail" id="tx-account-picker">
                ${this._renderTxAccountPicker()}
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" id="tx-name-label">Descrição (o que comprou)</label>
                <input type="text" class="form-input" id="tx-name" placeholder="Almoço, Compras, Uber...">
              </div>
              <div class="form-group">
                <label class="form-label" id="tx-store-label">Loja / Estabelecimento</label>
                <input type="text" class="form-input" id="tx-store" placeholder="Ex: Assaí, iFood, Posto Shell...">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Data</label>
                ${this._datePickerHtml('tx-date', Utils.today())}
              </div>
              <div class="form-group">
                <label class="form-label">Horário</label>
                <input type="time" class="form-input" id="tx-time" value="">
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
      this._renderBalanceGrowthChart();
      this._renderExpenseChart();
      this._renderCashFlowChart();
    } else if (this._view === 'transactions') {
      this._renderTxChart();
    } else if (this._view === 'loans') {
      this._renderLoansChart();
    } else if (this._view === 'investments') {
      this._renderInvestCharts();
    }
  },

  _computeBalanceSeries(allTx) {
    const accounts = Store.finances.getAccounts() || [];
    const accountsTotal = accounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: Utils.months[d.getMonth()].slice(0, 3).toUpperCase()
      });
    }
    const netByMonth = months.map(m => {
      const inc = allTx.filter(t => t.type === 'income' && t.date && t.date.startsWith(m.key)).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const exp = allTx.filter(t => t.type === 'expense' && t.date && t.date.startsWith(m.key)).reduce((s, t) => s + (Number(t.amount) || 0), 0);
      return inc - exp;
    });
    let running = 0;
    const cumulative = netByMonth.map(v => {
      running += v;
      return running;
    });
    const currentTotal = accountsTotal > 0 ? accountsTotal : cumulative[cumulative.length - 1];
    const offset = accountsTotal > 0 ? (accountsTotal - cumulative[cumulative.length - 1]) : 0;
    const series = cumulative.map(v => Math.round((v + offset) * 100) / 100);
    const prev = series.length >= 2 ? series[series.length - 2] : 0;
    const diff = currentTotal - prev;
    const pct = Math.abs(prev) > 0.01 ? (diff / Math.abs(prev)) * 100 : (diff > 0 ? 100 : 0);
    return { months, series, currentTotal, diff, pct };
  },

  _renderOverview(allTx, monthTx, income, expenses, savingGoals) {
    const bal = this._computeBalanceSeries(allTx);
    const recentTx = [...allTx].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);
    const accounts = Store.finances.getAccounts() || [];
    const totalAcc = accounts.reduce((s, a) => s + (a.balance || 0), 0);

    // Cashflow 6-month totals for header pills
    const cfMonths = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      cfMonths.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const cfInc6m = allTx.filter(t => t.type === 'income' && cfMonths.some(m => (t.date || '').startsWith(m))).reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const cfExp6m = allTx.filter(t => t.type === 'expense' && cfMonths.some(m => (t.date || '').startsWith(m))).reduce((s, t) => s + (Number(t.amount) || 0), 0);

    // Expense breakdown: current month, or fallback to 6 months if current month has 0
    const curMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const hasCurExp = allTx.some(t => t.type === 'expense' && (t.date || '').startsWith(curMonthKey));
    const hasAnyExp = allTx.some(t => t.type === 'expense');

    return `
      <!-- 1º BLOCO: Contas & Cartões (Apple Wallet Deck) + Saldo Total com Crescimento -->
      <div class="kh-fintech-top-grid" style="margin-bottom: var(--space-6);">
        <!-- Bank Accounts & Cards Wallet Deck -->
        <div class="card card-degrade-escuro kh-wallet-panel">
          <div class="card-header">
            <div>
              <h3 class="card-title">Contas & Cartões</h3>
              <p style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">
                Total disponível: <strong style="color: #34d399;">${Utils.formatCurrency(totalAcc)}</strong>
              </p>
            </div>
            <button class="btn btn-sm btn-primary" onclick="Finances.openAccountModal()">
              ${Utils.icon('plus')} Adicionar
            </button>
          </div>
          ${accounts.length === 0 ? `
            <div class="kh-empty-box">
              <div class="kh-squircle violet">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
              </div>
              <div style="font-weight: 600; color: var(--text-primary); font-size: 0.92rem;">Nenhuma conta ou cartão cadastrado</div>
              <div style="font-size: 0.8rem; color: var(--text-muted); max-width: 280px;">Adicione seus bancos e cartões para ver o saldo disponível de cada um em um só lugar.</div>
              <button class="btn btn-sm btn-primary" onclick="Finances.openAccountModal()">+ Cadastrar Conta / Cartão</button>
            </div>
          ` : this._renderWalletDeck(accounts)}
        </div>

        <!-- Balance Growth Card (Hushline Style) -->
        <div class="kh-balance-growth-card">
          <div class="kh-bgc-head">
            <div>
              <div class="kh-bgc-eyebrow">SALDO TOTAL</div>
              <div class="kh-bgc-value">${Utils.formatCurrency(bal.currentTotal)}</div>
              <div class="kh-bgc-delta ${bal.diff >= 0 ? 'pos' : 'neg'}">
                <span>${bal.diff >= 0 ? '+' : ''}${Utils.formatCurrency(bal.diff)}</span>
                <span class="kh-bgc-pct">(${bal.pct >= 0 ? '+' : ''}${bal.pct.toFixed(1)}%)</span>
              </div>
            </div>
            <span class="kh-bgc-pill">6 meses</span>
          </div>
          <div class="kh-bgc-chart-wrap">
            <canvas id="finance-balance-growth-chart"></canvas>
          </div>
        </div>
      </div>

      <!-- 2º BLOCO: Transações Recentes (com Logos) + Investimentos -->
      <div class="grid-2-1" style="margin-bottom: var(--space-6);">
        <div class="card card-degrade-escuro" style="display:flex;flex-direction:column;">
          <div class="card-header">
            <div>
              <h3 class="card-title">Transações Recentes</h3>
              <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Assinaturas e movimentações</p>
            </div>
            <span class="section-action" onclick="Finances.setView('transactions')">Ver tudo →</span>
          </div>
          <div class="kh-recent-tx-list">
            ${recentTx.length > 0 ? recentTx.map(t => this._renderTxItem(t, false)).join('') : `
              <div class="kh-empty-box" style="padding:24px 12px;">
                <div style="font-weight:600;color:var(--text-primary);font-size:0.9rem;">Sem transações ainda</div>
                <div style="font-size:0.78rem;color:var(--text-muted);">Registre receitas ou assinaturas (Spotify, Netflix, iFood...) para vê-las com logo aqui.</div>
                <button class="btn btn-sm btn-primary" onclick="Finances.openTxModal()">+ Nova Transação</button>
              </div>
            `}
          </div>
        </div>

        <!-- Investments Snapshot -->
        <div class="card card-degrade-azul">
          <div class="card-header">
            <h3 class="card-title">Investimentos</h3>
            <span class="section-action" onclick="Finances.setView('investments')">Ver tudo →</span>
          </div>
          ${(() => {
            const s = this._investSummary();
            if (s.list.length === 0) {
              return `
                <div class="kh-empty-box">
                  <div class="kh-squircle emerald">${Utils.icons.trendUp}</div>
                  <div style="font-weight: 600; color: var(--text-primary); font-size: 0.92rem;">Nenhum investimento</div>
                  <div style="font-size: 0.8rem; color: var(--text-muted); max-width: 260px;">Registre CDB, caixinhas, fundos e acompanhe quanto está rendendo.</div>
                  <button class="btn btn-sm btn-primary" style="margin-top: 4px;" onclick="Finances.setView('investments'); setTimeout(() => Finances.openInvestModal(), 60)">+ Novo investimento</button>
                </div>
              `;
            }
            return `
              <div style="display:grid;gap:10px;">
                <div style="font-size:1.5rem;font-weight:800;color:#fff;font-variant-numeric:tabular-nums;">${Utils.formatCurrency(s.current)}</div>
                <div style="font-size:0.8rem;color:${s.yieldPct >= 0 ? '#34d399' : '#fca5a5'};font-weight:700;">${s.yieldPct >= 0 ? '+' : ''}${s.yieldPct.toFixed(2).replace('.', ',')}% · ${Utils.formatCurrency(s.profit)} de rendimento</div>
                ${s.list.slice(0, 3).map(i => `
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.82rem;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);">
                    <span style="display:flex;align-items:center;gap:8px;color:#e2e8f0;font-weight:600;"><span class="kh-dot" style="background:${this._investType(i.type).color};"></span>${i.name}</span>
                    <span style="color:#fff;font-weight:700;font-variant-numeric:tabular-nums;">${Utils.formatCurrency(i._current)}</span>
                  </div>
                `).join('')}
              </div>
            `;
          })()}
        </div>
      </div>

      <!-- 3º BLOCO: Fluxo de Caixa & Despesas por Categoria Redesenhados (Img 2) -->
      <div class="grid-2">
        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Fluxo de Caixa</h3>
              <p class="kh-chart-sub">Entradas vs saídas nos últimos 6 meses</p>
            </div>
            <div class="kh-chart-pills">
              <span class="kh-cf-pill in"><i></i>${Utils.formatCurrency(cfInc6m)}</span>
              <span class="kh-cf-pill out"><i></i>${Utils.formatCurrency(cfExp6m)}</span>
            </div>
          </div>
          <div class="chart-container" style="height:230px;">
            <canvas id="finance-cashflow-chart"></canvas>
          </div>
        </div>

        <div class="kh-chart-card">
          <div class="kh-chart-card-head">
            <div>
              <h3 class="card-title">Despesas por Categoria</h3>
              <p class="kh-chart-sub">${hasCurExp ? 'Distribuição do mês atual' : (hasAnyExp ? 'Acumulado dos últimos 6 meses' : 'Acompanhe onde você mais gasta')}</p>
            </div>
            ${!hasCurExp && hasAnyExp ? `<span class="kh-bgc-pill">6 meses</span>` : ''}
          </div>
          ${hasAnyExp ? `
            <div class="chart-container" style="height:230px;">
              <canvas id="finance-expense-chart"></canvas>
            </div>
          ` : `
            <div class="kh-empty-box" style="padding:34px 16px;">
              <div class="kh-squircle violet">${Utils.icons.finances}</div>
              <div style="font-weight:600;color:#fff;font-size:0.9rem;">Nenhuma despesa registrada</div>
              <div style="font-size:0.78rem;color:var(--text-muted);max-width:260px;">Assim que você lançar gastos, o gráfico divide tudo por categoria.</div>
              <button class="btn btn-sm btn-primary" onclick="Finances.openTxModal()">+ Registrar Despesa</button>
            </div>
          `}
        </div>
      </div>
    `;
  },

  _txAccountFilter: '__all__',

  setTxAccountFilter(accId) {
    this._txAccountFilter = accId || '__all__';
    App.renderCurrentPage();
  },

  _renderTxAccountPicker(selectedId = '') {
    const accounts = Store.finances.getAccounts ? Store.finances.getAccounts() : [];
    const typeMap = { conta: 'Conta', credito: 'Crédito', investimento: 'Invest.' };
    const noneActive = !selectedId;
    const cardsHtml = accounts.map(acc => {
      const active = selectedId === acc.id;
      const color = acc.color || '#8b5cf6';
      const bal = parseFloat(acc.balance) || 0;
      const tLabel = typeMap[acc.type] || 'Conta';
      return `
        <button type="button" class="kh-mini-card-pick ${active ? 'active' : ''}" data-acc-id="${acc.id}" style="--card-c:${color};" onclick="Finances.setTxAccount('${acc.id}')">
          <div class="kh-mcp-top">
            <span class="kh-mcp-chip" aria-hidden="true"></span>
            <span class="kh-mcp-type">${tLabel}</span>
            <span class="kh-mcp-check" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            </span>
          </div>
          <div class="kh-mcp-name">${acc.name}</div>
          <div class="kh-mcp-bal">${Utils.formatCurrency(bal)}</div>
        </button>
      `;
    }).join('');

    return `
      ${cardsHtml}
      <button type="button" class="kh-mini-card-pick is-cash ${noneActive ? 'active' : ''}" data-acc-id="" style="--card-c:#64748b;" onclick="Finances.setTxAccount('')">
        <div class="kh-mcp-top">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.8;"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/></svg>
          <span class="kh-mcp-type">Livre</span>
          <span class="kh-mcp-check" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </span>
        </div>
        <div class="kh-mcp-name">Dinheiro / Geral</div>
        <div class="kh-mcp-bal">Sem vínculo</div>
      </button>
    `;
  },

  setTxAccount(accId) {
    const inp = document.getElementById('tx-account-id');
    if (inp) inp.value = accId || '';
    document.querySelectorAll('#tx-account-picker .kh-mini-card-pick').forEach(el => {
      el.classList.toggle('active', (el.dataset.accId || '') === (accId || ''));
    });
  },

  _renderTransactions(transactions, categories) {
    const accounts = Store.finances.getAccounts ? Store.finances.getAccounts() : [];
    const selAcc = this._txAccountFilter || '__all__';
    const filtered = selAcc === '__all__'
      ? transactions
      : (selAcc === '__none__'
        ? transactions.filter(t => !t.accountId)
        : transactions.filter(t => t.accountId === selAcc));
    const sorted = [...filtered].sort((a, b) => b.date.localeCompare(a.date));

    const accIn = filtered.filter(t => t.type === 'income').reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);
    const accOut = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);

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
        <div class="card-header" style="flex-wrap:wrap;gap:10px;">
          <div>
            <h3 class="card-title">Histórico Completo</h3>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">
              Entradas: <strong style="color:#34d399;">+${Utils.formatCurrency(accIn)}</strong> · Saídas: <strong style="color:#fb7185;">−${Utils.formatCurrency(accOut)}</strong>
            </div>
          </div>
          <span class="badge badge-accent">${sorted.length} lançamentos</span>
        </div>
        ${accounts.length > 0 ? `
          <div class="kh-tx-acc-filters">
            <button type="button" class="kh-tx-acc-filter-btn ${selAcc === '__all__' ? 'active' : ''}" onclick="Finances.setTxAccountFilter('__all__')">Todas (${transactions.length})</button>
            ${accounts.map(a => {
              const cnt = transactions.filter(t => t.accountId === a.id).length;
              return `
                <button type="button" class="kh-tx-acc-filter-btn ${selAcc === a.id ? 'active' : ''}" style="--acc-c:${a.color || '#8b5cf6'};" onclick="Finances.setTxAccountFilter('${a.id}')">
                  <span class="kh-tx-acc-dot" style="background:${a.color || '#8b5cf6'};"></span>
                  <span>${a.name} (${cnt})</span>
                </button>
              `;
            }).join('')}
            <button type="button" class="kh-tx-acc-filter-btn ${selAcc === '__none__' ? 'active' : ''}" onclick="Finances.setTxAccountFilter('__none__')">Dinheiro / Sem cartão</button>
          </div>
        ` : ''}
        <div class="transaction-list">
          ${sorted.length > 0 ? sorted.map(t => this._renderTxItem(t, true)).join('') :
            '<div class="empty-state"><h3 class="empty-state-title">Nenhuma transação nesta conta</h3></div>'}
        </div>
      </div>
    `;
  },

  _normBorrowerKey(name) {
    return String(name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  },

  _groupLoansByBorrower(loans) {
    const savedBorrowers = (Store.finances.getBorrowers ? Store.finances.getBorrowers() : []);
    const byKey = new Map();
    const today = Utils.today();

    // Seed with saved borrowers so even profile photo/phone are kept consistent
    savedBorrowers.forEach(b => {
      const key = this._normBorrowerKey(b.name);
      if (!key) return;
      byKey.set(key, {
        key,
        borrowerId: b.id,
        name: b.name,
        phone: b.phone || '',
        photo: b.photo || '',
        loans: [],
        openCount: 0,
        paidCount: 0,
        overdueCount: 0,
        totalPrincipal: 0,
        openPrincipal: 0,
        totalReturn: 0,
        openReturn: 0,
        totalProfit: 0,
        nextDueDate: ''
      });
    });

    loans.forEach(l => {
      const rawName = String(l.borrower || 'Sem nome').trim();
      const key = this._normBorrowerKey(rawName) || 'sem-nome';
      let g = byKey.get(key);
      if (!g) {
        g = {
          key,
          borrowerId: l.borrowerId || '',
          name: rawName,
          phone: l.phone || '',
          photo: l.photo || '',
          loans: [],
          openCount: 0,
          paidCount: 0,
          overdueCount: 0,
          totalPrincipal: 0,
          openPrincipal: 0,
          totalReturn: 0,
          openReturn: 0,
          totalProfit: 0,
          nextDueDate: ''
        };
        byKey.set(key, g);
      }
      // Prefer richer data (photo / phone / nicer capitalization)
      if (!g.photo && l.photo) g.photo = l.photo;
      if (!g.phone && l.phone) g.phone = l.phone;
      g.loans.push(l);
      const p = Number(l.principal) || 0;
      const r = Number(l.totalReturn) || 0;
      const pr = Number(l.profit) || 0;
      g.totalPrincipal += p;
      g.totalReturn += r;
      g.totalProfit += pr;
      if (l.paid) {
        g.paidCount += 1;
      } else {
        g.openCount += 1;
        g.openPrincipal += p;
        g.openReturn += r;
        if (l.dueDate && l.dueDate < today) g.overdueCount += 1;
        if (l.dueDate && (!g.nextDueDate || l.dueDate < g.nextDueDate)) g.nextDueDate = l.dueDate;
      }
    });

    // Only keep people who actually have loans, sorted by open/overdue first then openReturn desc
    return Array.from(byKey.values())
      .filter(g => g.loans.length > 0)
      .sort((a, b) => {
        if ((a.openCount > 0) !== (b.openCount > 0)) return a.openCount > 0 ? -1 : 1;
        if ((a.overdueCount > 0) !== (b.overdueCount > 0)) return a.overdueCount > 0 ? -1 : 1;
        return b.openReturn - a.openReturn;
      });
  },

  _renderLoans(loans) {
    const openLoans = loans.filter(l => !l.paid);
    const paidLoans = loans.filter(l => l.paid);
    const totalPrincipalOpen = openLoans.reduce((s, l) => s + (l.principal || 0), 0);
    const totalRevenueAll = loans.reduce((s, l) => s + (l.totalReturn || 0), 0);
    const totalProfitOpen = openLoans.reduce((s, l) => s + (l.profit || 0), 0);
    const totalProfitPaid = paidLoans.reduce((s, l) => s + (l.profit || 0), 0);
    const groups = this._groupLoansByBorrower(loans);

    return `
      <div class="kh-telemetry-bar stagger">
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Emprestado</span>${Utils.icon('finances')}</div>
          <div class="kh-telemetry-val">${Utils.formatCurrency(totalPrincipalOpen)}</div>
          <div class="kh-telemetry-sub">${openLoans.length} em aberto · ${groups.length} pessoa(s)</div>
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
            <h3 class="card-title">Total por Pessoa</h3>
            <p style="font-size: 0.76rem; color: var(--text-muted); margin-top: 2px;">Soma consolidada de emprestado, faturamento e lucro de cada cliente</p>
          </div>
          <button class="btn btn-sm btn-primary" onclick="Finances.openLoanModal()">${Utils.icon('plus')} Novo</button>
        </div>
        ${groups.length > 0 ? `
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

      <div class="card" style="margin-top: var(--space-5);">
        <div class="card-header">
          <div>
            <h3 class="card-title">Clientes & Devedores</h3>
            <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Toque em uma pessoa para abrir todo o histórico de empréstimos</p>
          </div>
        </div>
        ${groups.length === 0 ? `<p style="font-size:0.84rem;color:var(--text-muted);padding:8px 0;">A lista agrupada por pessoa aparece aqui assim que você registrar o primeiro empréstimo.</p>` : `
          <div class="kh-borrower-grid">
            ${groups.map(g => {
              const initials = String(g.name || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
              const status = g.openCount === 0
                ? { t: 'Tudo quitado', c: '#34d399', bg: 'rgba(52,211,153,0.14)' }
                : g.overdueCount > 0
                  ? { t: `${g.overdueCount} atrasado(s)`, c: '#f87171', bg: 'rgba(248,113,113,0.14)' }
                  : { t: `${g.openCount} em aberto`, c: '#fbbf24', bg: 'rgba(251,191,36,0.14)' };
              const safeKey = encodeURIComponent(g.key);
              return `
                <div class="kh-borrower-card" onclick="Finances.openBorrowerHistory('${safeKey}')">
                  <div class="kh-borrower-top">
                    <div class="kh-loan-avatar">
                      ${g.photo ? `<img src="${g.photo}" alt="" loading="lazy" decoding="async">` : initials}
                    </div>
                    <div style="flex:1;min-width:0;">
                      <div class="kh-borrower-name">${g.name}</div>
                      <div class="kh-borrower-sub">
                        ${g.loans.length} registro(s)${g.nextDueDate ? ` · Próx. ${Utils.formatDate(g.nextDueDate)}` : ''}
                      </div>
                    </div>
                    <span class="kh-borrower-status" style="background:${status.bg};color:${status.c};">${status.t}</span>
                  </div>
                  <div class="kh-borrower-metrics">
                    <div>
                      <span>Emprestado</span>
                      <strong>${Utils.formatCurrency(g.totalPrincipal)}</strong>
                    </div>
                    <div>
                      <span>A receber</span>
                      <strong style="color:#e9d5ff;">${Utils.formatCurrency(g.openReturn)}</strong>
                    </div>
                    <div>
                      <span>Lucro total</span>
                      <strong style="color:#34d399;">+${Utils.formatCurrency(g.totalProfit)}</strong>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  },

  openBorrowerHistory(encodedKey) {
    const key = decodeURIComponent(encodedKey || '');
    const loans = Store.finances.getLoans();
    const groups = this._groupLoansByBorrower(loans);
    const g = groups.find(x => x.key === key);
    if (!g) return;
    this._activeBorrowerKey = key;

    const modal = document.getElementById('borrower-history-modal');
    const body = document.getElementById('borrower-history-body');
    if (!modal || !body) return;

    const initials = String(g.name || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
    const sorted = [...g.loans].sort((a, b) => (a.paid === b.paid ? (b.borrowedDate || '').localeCompare(a.borrowedDate || '') : a.paid ? 1 : -1));
    const safeKey = encodeURIComponent(g.key);

    body.innerHTML = `
      <div class="modal-header">
        <div class="kh-loan-head" style="gap:10px;min-width:0;">
          <div class="kh-loan-avatar" style="width:40px;height:40px;">
            ${g.photo ? `<img src="${g.photo}" alt="" decoding="async">` : initials}
          </div>
          <div style="min-width:0;">
            <h3 class="modal-title" style="font-size:1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${g.name}</h3>
            <div style="font-size:0.74rem;color:var(--text-muted);">${g.phone || `${g.loans.length} empréstimo(s) no histórico`}</div>
          </div>
        </div>
        <button class="modal-close" onclick="Finances.closeBorrowerHistory()">${Utils.icons.x}</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;">
        <div class="kh-borrower-metrics" style="background:rgba(168,85,247,0.08);border:1px solid rgba(168,85,247,0.22);border-radius:14px;padding:12px;">
          <div>
            <span>Total Emprestado</span>
            <strong>${Utils.formatCurrency(g.totalPrincipal)}</strong>
          </div>
          <div>
            <span>Em Aberto</span>
            <strong style="color:#e9d5ff;">${Utils.formatCurrency(g.openReturn)}</strong>
          </div>
          <div>
            <span>Lucro Total</span>
            <strong style="color:#34d399;">+${Utils.formatCurrency(g.totalProfit)}</strong>
          </div>
        </div>

        <div class="kh-loan-list">
          ${sorted.map(l => {
            const overdue = !l.paid && l.dueDate && l.dueDate < Utils.today();
            const status = l.paid ? { t: 'Pago', c: '#34d399', bg: 'rgba(52,211,153,0.14)' } : overdue ? { t: 'Atrasado', c: '#f87171', bg: 'rgba(248,113,113,0.14)' } : { t: 'Em aberto', c: '#fbbf24', bg: 'rgba(251,191,36,0.14)' };
            return `
              <div class="kh-loan-row" style="border-color:${status.c}33;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <strong style="font-size:0.95rem;color:#fff;">${Utils.formatCurrency(l.principal)} <span style="font-size:0.78rem;color:#fbbf24;font-weight:700;">(+${l.rate || 0}%)</span></strong>
                  <span style="font-size:0.7rem;font-weight:700;padding:3px 9px;border-radius:999px;background:${status.bg};color:${status.c};">${status.t}</span>
                </div>
                <div class="kh-loan-grid">
                  <div><span>Data</span><strong>${l.borrowedDate ? Utils.formatDate(l.borrowedDate) : '—'}</strong></div>
                  <div><span>Paga em</span><strong style="color:${overdue ? '#f87171' : '#fff'};">${l.dueDate ? Utils.formatDate(l.dueDate) : '—'}</strong></div>
                  <div><span>Lucro</span><strong style="color:#34d399;">+${Utils.formatCurrency(l.profit)}</strong></div>
                  <div><span>Total</span><strong style="color:#e9d5ff;">${Utils.formatCurrency(l.totalReturn)}</strong></div>
                </div>
                ${l.notes ? `<div style="font-size:0.78rem;color:var(--text-secondary);line-height:1.45;">${l.notes}</div>` : ''}
                <div class="kh-loan-foot">
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    ${l.receipt ? `<button class="kh-chip" style="padding:4px 10px;" onclick="Finances.viewLoanImage('${l.id}','receipt')">Comprovante</button>` : ''}
                    <button class="btn btn-sm ${l.paid ? 'btn-secondary' : 'btn-primary'}" onclick="Finances.toggleLoanPaid('${l.id}', '${safeKey}')">${l.paid ? 'Reabrir' : 'Recebi'}</button>
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button class="btn btn-icon btn-ghost sm" onclick="Finances.closeBorrowerHistory(); Finances.openLoanModal('${l.id}')" title="Editar">${Utils.icons.edit}</button>
                    <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteLoan('${l.id}', '${safeKey}')" title="Excluir">${Utils.icons.trash}</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" onclick="Finances.closeBorrowerHistory()">Fechar</button>
        <button class="btn btn-primary" onclick="Finances.closeBorrowerHistory(); Finances.openLoanModal(null, '${safeKey}')">${Utils.icon('plus')} Novo para ${g.name.split(' ')[0]}</button>
      </div>
    `;
    modal.classList.add('active');
  },

  closeBorrowerHistory() {
    const modal = document.getElementById('borrower-history-modal');
    if (modal) modal.classList.remove('active');
    this._activeBorrowerKey = null;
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

  _txCategoryIcon(cat) {
    const P = (d, c) => ({ d, c });
    const map = {
      'Moradia': P('<path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-6h6v6"/>', '#a78bfa'),
      'Alimentação': P('<path d="M4 3v8a3 3 0 0 0 6 0V3"/><path d="M7 3v18"/><path d="M17 3c-2 2-2 6 0 8v10"/>', '#fb923c'),
      'Transporte': P('<path d="M5 17h14l-1.5-6.5A2 2 0 0 0 15.6 9H8.4a2 2 0 0 0-1.9 1.5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/>', '#38bdf8'),
      'Saúde': P('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>', '#f472b6'),
      'Educação': P('<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>', '#60a5fa'),
      'Lazer': P('<rect x="2" y="6" width="20" height="12" rx="3"/><path d="M6 12h4M8 10v4"/><circle cx="16" cy="11" r="1"/><circle cx="18" cy="13" r="1"/>', '#c084fc'),
      'Assinaturas': P('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>', '#f87171'),
      'Roupas': P('<path d="M16 3 12 5 8 3 3 6l2 5 3-1v11h8V10l3 1 2-5z"/>', '#facc15'),
      'Fatura': P('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>', '#f87171'),
      'Investimentos': P('<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>', '#34d399'),
      'Salário': P('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', '#34d399'),
      'Freelance': P('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>', '#2dd4bf')
    };
    return map[cat] || P('<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2 2"/>', '#94a3b8');
  },

  _txBrandLogo(name) {
    const n = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const M = (bg, fg, svg) => ({ bg, fg, svg });
    if (/spotify/.test(n)) return M('#1DB954', '#000', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6.5 9.5c3.5-1 7.5-.7 11 .8"/><path d="M7.5 13c2.8-.8 6-.5 8.8.7"/><path d="M8.5 16.5c2.2-.5 4.7-.3 6.8.6"/></svg>');
    if (/netflix/.test(n)) return M('#E50914', '#fff', '<span style="font-weight:900;font-size:1.05rem;font-family:Inter,sans-serif;">N</span>');
    if (/amazon|prime/.test(n)) return M('#232F3E', '#FF9900', '<span style="font-weight:900;font-size:0.95rem;font-family:Inter,sans-serif;">a</span>');
    if (/youtube/.test(n)) return M('#FF0000', '#fff', '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="9.5,7.5 16.5,12 9.5,16.5"/></svg>');
    if (/apple|icloud/.test(n)) return M('#1f2937', '#f8fafc', '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M16.5 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.7-1.3-.1-2.5.8-3.2.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.8-3.5 2.1-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.5-.1 0-2.5-1-2.5-3.4z"/></svg>');
    if (/disney/.test(n)) return M('#113CCF', '#fff', '<span style="font-weight:900;font-size:0.86rem;">D+</span>');
    if (/hbo|max\b/.test(n)) return M('#5822B4', '#fff', '<span style="font-weight:900;font-size:0.72rem;letter-spacing:-0.02em;">MAX</span>');
    if (/uber/.test(n)) return M('#09090b', '#fff', '<span style="font-weight:800;font-size:0.7rem;">Uber</span>');
    if (/ifood/.test(n)) return M('#EA1D2C', '#fff', '<span style="font-weight:900;font-size:0.76rem;">iF</span>');
    if (/tiktok/.test(n)) return M('#0f0f12', '#25F4EE', '<span style="font-weight:900;font-size:0.86rem;">TT</span>');
    if (/chatgpt|openai/.test(n)) return M('#10A37F', '#fff', '<span style="font-weight:900;font-size:0.74rem;">AI</span>');
    if (/mercado/.test(n)) return M('#FFE600', '#1e2458', '<span style="font-weight:900;font-size:0.78rem;">ML</span>');
    if (/nubank/.test(n)) return M('#820AD1', '#fff', '<span style="font-weight:900;font-size:0.88rem;">nu</span>');
    if (/starbucks/.test(n)) return M('#00704A', '#fff', '<span style="font-weight:900;font-size:0.86rem;">SB</span>');
    if (/google|drive|one/.test(n)) return M('#1a73e8', '#fff', '<span style="font-weight:900;font-size:0.95rem;">G</span>');
    return null;
  },

  _renderTxItem(t, showDelete = false) {
    const ic = this._txCategoryIcon(t.category);
    const txLabel = t.name || t.description || 'Sem descrição';
    const storeName = String(t.store || '').trim();
    const txTime = String(t.time || '').trim();
    const brand = this._txBrandLogo(storeName || txLabel);
    const isIn = t.type === 'income';
    const accColor = t.accountColor || '#8b5cf6';
    const accBadge = t.accountName
      ? `<span class="kh-tx-acc-pill" style="--acc-c:${accColor};"><span class="kh-tx-acc-dot" style="background:${accColor};"></span>${t.accountName}</span>`
      : '';
    const storeBadge = storeName
      ? `<span class="kh-tx-store-pill">${storeName}</span>`
      : '';
    const receiptBtn = t.receipt
      ? `<button type="button" class="kh-tx-receipt-btn" onclick="Finances.openReceiptModal('${t.id}')" title="Ver comprovante">
           <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>
         </button>`
      : '';
    return `
      <div class="kh-tx-row">
        ${brand ? `
          <div class="kh-tx-icon kh-tx-brand" style="background:${brand.bg};color:${brand.fg};border-color:rgba(255,255,255,0.14);">
            ${brand.svg}
          </div>
        ` : `
          <div class="kh-tx-icon ${isIn ? 'income' : 'expense'}" style="--tx-c:${ic.c};">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ic.d}</svg>
          </div>
        `}
        <div class="kh-tx-info">
          <div class="kh-tx-name">${txLabel} ${storeBadge}</div>
          <div class="kh-tx-meta">
            <span class="kh-tx-cat" style="color:${ic.c};">${t.category || 'Outros'}</span>
            <span>· ${Utils.formatDate(t.date)}${txTime ? ` às ${txTime}` : ''}</span>
            ${accBadge}
          </div>
        </div>
        <div class="kh-tx-amount ${isIn ? 'income' : 'expense'}">
          ${isIn ? '+' : '−'}${Utils.formatCurrency(t.amount)}
        </div>
        ${receiptBtn}
        ${showDelete ? `
          <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteTx('${t.id}')" style="opacity:0.7;" title="Excluir">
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
    const nameLbl = document.getElementById('tx-name-label');
    const nameInp = document.getElementById('tx-name');
    const storeLbl = document.getElementById('tx-store-label');
    const storeInp = document.getElementById('tx-store');
    if (val === 'income') {
      if (nameLbl) nameLbl.textContent = 'Descrição (motivo da receita)';
      if (nameInp) nameInp.placeholder = 'PIX recebido, Salário, Freelance...';
      if (storeLbl) storeLbl.textContent = 'Quem enviou o PIX / Origem';
      if (storeInp) storeInp.placeholder = 'Nome de quem mandou o PIX, Empresa...';
    } else {
      if (nameLbl) nameLbl.textContent = 'Descrição (o que comprou)';
      if (nameInp) nameInp.placeholder = 'Almoço, Compras, Uber...';
      if (storeLbl) storeLbl.textContent = 'Loja / Estabelecimento';
      if (storeInp) storeInp.placeholder = 'Ex: Assaí, iFood, Posto Shell...';
    }
  },

  _nowHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },

  clearReceipt() {
    const dataInp = document.getElementById('tx-receipt-data');
    if (dataInp) dataInp.value = '';
    const fileInp = document.getElementById('tx-receipt-file');
    if (fileInp) fileInp.value = '';
    const box = document.getElementById('tx-receipt-scanner');
    if (box) box.classList.remove('is-scanning', 'is-done');
    const prev = document.getElementById('tx-rs-preview');
    if (prev) prev.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/><path d="M8 8h8"/><path d="M8 16h5"/></svg>`;
    const title = document.getElementById('tx-rs-title');
    if (title) title.textContent = 'Ler Comprovante com IA';
    const sub = document.getElementById('tx-rs-sub');
    if (sub) sub.textContent = 'Print do PIX, cartão ou foto da notinha — preenche tudo';
    const btn = document.getElementById('tx-rs-btn');
    if (btn) btn.textContent = 'Enviar Foto';
    const clr = document.getElementById('tx-rs-clear');
    if (clr) clr.style.display = 'none';
  },

  _resizeImageToDataUrl(file, maxW = 1024, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida'));
        img.onload = () => {
          const scale = Math.min(1, maxW / Math.max(img.width, img.height, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  },

  async _callVisionForReceipt(visionDataUrl) {
    const cfg = (typeof Store !== 'undefined' && Store.haven && Store.haven.getAIConfig)
      ? Store.haven.getAIConfig()
      : {};
    const keys = cfg.apiKeys || {};
    const groqKey = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();
    const geminiKey = String(keys.gemini || (cfg.provider === 'gemini' ? cfg.apiKey : '') || '').trim();
    const orKey = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim();

    const categories = Store.finances.getCategories ? Store.finances.getCategories() : ['Alimentação', 'Transporte', 'Moradia', 'Saúde', 'Lazer', 'Assinaturas', 'Roupas', 'Outros'];
    const accounts = Store.finances.getAccounts ? Store.finances.getAccounts().map(a => a.name) : [];
    const ownerName = (Store.settings && Store.settings.get && Store.settings.get().userName) ? String(Store.settings.get().userName).trim() : '';
    const prompt = `Analise este comprovante de compra, nota fiscal ou print de PIX/cartão brasileiro.
DONO DESTA CONTA (o usuário): "${ownerName || 'Usuário'}".

REGRAS OBRIGATÓRIAS PARA DEFINIR SE É RECEITA ("income") OU DESPESA ("expense"):
1. Se o comprovante mostrar "Transferência recebida", "Pix recebido", "Você recebeu", "Depósito recebido", "Crédito em conta", OU se o DESTINO/RECEBEDOR/FAVORECIDO for "${ownerName || 'o usuário'}" -> "tipo" DEVE ser "income" (Receita).
2. Se o comprovante mostrar "Transferência enviada", "Pix enviado", "Pagamento realizado", "Compra aprovada", nota fiscal de loja, OU se a ORIGEM/PAGADOR for "${ownerName || 'o usuário'}" -> "tipo" DEVE ser "expense" (Despesa).
3. Campo "loja":
   - Se for "income" (PIX recebido / entrada): coloque o NOME DE QUEM ENVIOU/PAGOU O PIX (Origem/Pagador). NUNCA coloque "${ownerName || 'o dono da conta'}".
   - Se for "expense" (compra / PIX enviado): coloque o nome da loja, estabelecimento ou quem recebeu o PIX (Destino/Favorecido).

Retorne APENAS um JSON válido (sem markdown, sem crases) com estes campos:
{
  "tipo": "expense" ou "income",
  "valor": numero decimal (ex: 350.00),
  "pagador": "nome completo de quem pagou/enviou (se visível no PIX, senão vazio)",
  "recebedor": "nome completo de quem recebeu ou da loja (se visível, senão vazio)",
  "loja": "se income: quem enviou o PIX; se expense: loja/estabelecimento/recebedor",
  "descricao": "resumo curto (ex: PIX recebido, Compras mercado, Combustível, Almoço)",
  "data": "YYYY-MM-DD (se visível, senão string vazia)",
  "hora": "HH:MM (se visível, senão string vazia)",
  "categoria": "escolha a mais próxima desta lista: ${categories.join(', ')}",
  "banco": "nome do banco/cartão do usuário visível no comprovante (ex: Nubank, Inter, C6, XP, Mercado Pago, Itaú, Bradesco, Santander, Caixa). Contas do usuário: ${accounts.join(', ') || 'nenhuma'}"
}`;

    const parseJson = (raw) => {
      try {
        const cleaned = String(raw || '')
          .replace(/<think>[\s\S]*?<\/think>/gi, '')
          .replace(/```json|```/gi, '')
          .trim();
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (!match) return null;
        return JSON.parse(match[0]);
      } catch (e) {
        return null;
      }
    };

    const hasAnyKey = groqKey.length > 10 || geminiKey.length > 10 || orKey.length > 10;
    if (!hasAnyKey) {
      throw new Error('Nenhuma chave de IA salva neste dispositivo. Abra Haven → Configurar IA e salve Groq, Gemini ou OpenRouter.');
    }

    const errors = [];

    // 1) Groq Vision (tenta Scout, Maverick e descobre modelos vision ativos caso algum mude)
    if (groqKey.length > 10) {
      let groqModels = [
        'meta-llama/llama-4-scout-17b-16e-instruct',
        'meta-llama/llama-4-maverick-17b-128e-instruct'
      ];
      let groqLastErr = '';
      for (let i = 0; i < groqModels.length; i++) {
        const m = groqModels[i];
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
            body: JSON.stringify({
              model: m,
              temperature: 0.1,
              max_tokens: 800,
              messages: [{
                role: 'user',
                content: [
                  { type: 'text', text: prompt },
                  { type: 'image_url', image_url: { url: visionDataUrl } }
                ]
              }]
            })
          });
          if (res.ok) {
            const data = await res.json();
            const parsed = parseJson(data?.choices?.[0]?.message?.content);
            if (parsed) return { parsed, provider: 'Groq Vision' };
            groqLastErr = 'JSON inválido';
          } else {
            const eb = await res.json().catch(() => ({}));
            groqLastErr = `HTTP ${res.status}${eb?.error?.message ? ' ' + eb.error.message.slice(0, 60) : ''}`;
            // Se ambos derem 404, tenta descobrir dinamicamente um modelo vision ativo na conta Groq
            if (res.status === 404 && i === groqModels.length - 1 && groqModels.length === 2) {
              try {
                const mRes = await fetch('https://api.groq.com/openai/v1/models', {
                  headers: { 'Authorization': `Bearer ${groqKey}` }
                });
                if (mRes.ok) {
                  const mData = await mRes.json();
                  const found = (mData.data || [])
                    .map(x => x.id)
                    .filter(id => /vision|llama-4/i.test(id) && !groqModels.includes(id));
                  if (found.length) groqModels.push(...found.slice(0, 2));
                }
              } catch (e2) {}
            }
          }
        } catch (e) {
          groqLastErr = e?.message || 'rede';
        }
      }
      if (groqLastErr) errors.push(`Groq (${groqLastErr})`);
    }

    // 2) Gemini Vision (2.5-flash com folga de tokens para thinking + fallback 2.0-flash)
    if (geminiKey.length > 10) {
      const b64 = visionDataUrl.split(',')[1] || '';
      const geminiModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
      let gemLastErr = '';
      for (const gm of geminiModels) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${gm}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: 'image/jpeg', data: b64 } }
                ]
              }],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 1500,
                responseMimeType: 'application/json'
              }
            })
          });
          if (res.ok) {
            const data = await res.json();
            const parts = data?.candidates?.[0]?.content?.parts || [];
            const txt = parts.map(p => p.text || '').join('\n');
            const parsed = parseJson(txt);
            if (parsed) return { parsed, provider: 'Gemini Vision' };
            gemLastErr = 'JSON inválido';
          } else {
            gemLastErr = `HTTP ${res.status}`;
          }
        } catch (e) {
          gemLastErr = e?.message || 'rede';
        }
      }
      if (gemLastErr) errors.push(`Gemini (${gemLastErr})`);
    }

    // 3) OpenRouter Vision (modelos Vision gratuitos 100% ATIVOS verificados ao vivo na API)
    if (orKey.length > 10) {
      const orModels = [
        'google/gemma-4-31b-it:free',
        'meta/muse-ember-1.1:free',
        'google/gemma-4-26b-a4b-it:free',
        'nvidia/nemotron-3.5-super-vl:free',
        'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
      ];
      let orLastErr = '';
      for (const om of orModels) {
        try {
          const payload = {
            model: om,
            temperature: 0.1,
            max_tokens: 1600,
            messages: [{
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: visionDataUrl } }
              ]
            }]
          };
          if (/muse|reasoning/i.test(om)) {
            payload.reasoning = { effort: 'low' };
          }
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${orKey}`,
              'HTTP-Referer': location.origin || 'https://korhaven.app',
              'X-Title': 'Korhaven Dashboard'
            },
            body: JSON.stringify(payload)
          });
          if (res.ok) {
            const data = await res.json();
            const parsed = parseJson(data?.choices?.[0]?.message?.content);
            if (parsed) return { parsed, provider: /muse/i.test(om) ? 'Meta Muse Vision' : 'OpenRouter Vision' };
            orLastErr = 'JSON inválido';
          } else {
            orLastErr = `HTTP ${res.status}`;
          }
        } catch (e) {
          orLastErr = e?.message || 'rede';
        }
      }
      if (orLastErr) errors.push(`OpenRouter (${orLastErr})`);
    }

    console.warn('[ReceiptVision] Falhas:', errors);
    const detail = errors.length ? ` [${errors.join(' · ')}]` : '';
    throw new Error(`IA Vision não conseguiu ler agora${detail}. Comprovante anexado para preenchimento manual.`);
  },

  async handleReceiptUpload(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;

    const box = document.getElementById('tx-receipt-scanner');
    const prev = document.getElementById('tx-rs-preview');
    const title = document.getElementById('tx-rs-title');
    const sub = document.getElementById('tx-rs-sub');
    const btn = document.getElementById('tx-rs-btn');
    const clr = document.getElementById('tx-rs-clear');

    try {
      const [visionUrl, thumbUrl] = await Promise.all([
        this._resizeImageToDataUrl(file, 1024, 0.84),
        this._resizeImageToDataUrl(file, 540, 0.72)
      ]);
      const dataInp = document.getElementById('tx-receipt-data');
      if (dataInp) dataInp.value = thumbUrl;

      if (prev) prev.innerHTML = `<img src="${thumbUrl}" alt="Comprovante"><span class="kh-scan-beam"></span>`;
      if (box) { box.classList.remove('is-done'); box.classList.add('is-scanning'); }
      if (title) title.textContent = 'Analisando comprovante...';
      if (sub) sub.textContent = 'Extraindo valor, loja, data, horário e cartão';
      if (btn) btn.textContent = 'Lendo...';
      if (clr) clr.style.display = 'inline-flex';

      const { parsed, provider } = await this._callVisionForReceipt(visionUrl);

      // Dupla verificação determinística de Receita vs Despesa usando o nome do dono da conta
      const ownerName = (Store.settings && Store.settings.get && Store.settings.get().userName) ? String(Store.settings.get().userName).trim() : '';
      const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const ownerTokens = normName(ownerName).split(/\s+/).filter(w => w.length >= 3);
      const matchesOwner = (txt) => {
        if (!ownerTokens.length || !txt) return false;
        const n = normName(txt);
        return ownerTokens.some(tok => n.includes(tok));
      };

      let detectedType = (parsed.tipo === 'income' || parsed.tipo === 'expense') ? parsed.tipo : '';
      const pagador = String(parsed.pagador || '').trim();
      const recebedor = String(parsed.recebedor || '').trim();
      const descNorm = normName(parsed.descricao || '');

      if (/(pix recebido|transferencia recebida|voce recebeu|deposito recebido)/.test(descNorm)) {
        detectedType = 'income';
      } else if (/(pix enviado|transferencia enviada|pagamento realizado|compra aprovada)/.test(descNorm)) {
        detectedType = 'expense';
      } else if (matchesOwner(recebedor) && !matchesOwner(pagador)) {
        detectedType = 'income';
      } else if (matchesOwner(pagador) && !matchesOwner(recebedor)) {
        detectedType = 'expense';
      }

      if (detectedType === 'income' || detectedType === 'expense') {
        this.setTxType(detectedType);
      }

      // Garante que em Receita o campo "Quem enviou o PIX / Origem" receba o nome do PAGADOR (nunca o nome do próprio usuário)
      let storeOrSender = String(parsed.loja || '').trim();
      if (detectedType === 'income') {
        if (pagador && !matchesOwner(pagador)) storeOrSender = pagador;
        else if (matchesOwner(storeOrSender) && pagador) storeOrSender = pagador;
      } else if (detectedType === 'expense') {
        if ((!storeOrSender || matchesOwner(storeOrSender)) && recebedor && !matchesOwner(recebedor)) {
          storeOrSender = recebedor;
        }
      }

      const rawVal = typeof parsed.valor === 'number'
        ? parsed.valor
        : parseFloat(String(parsed.valor || '').replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(?:[,.]|$))/g, '').replace(',', '.'));
      if (Number.isFinite(rawVal) && rawVal > 0) {
        const amtEl = document.getElementById('tx-amount');
        if (amtEl) amtEl.value = rawVal.toFixed(2);
      }
      if (parsed.descricao) {
        const nameEl = document.getElementById('tx-name');
        if (nameEl) nameEl.value = String(parsed.descricao).trim();
      }
      if (storeOrSender) {
        const storeEl = document.getElementById('tx-store');
        if (storeEl) storeEl.value = storeOrSender;
      }
      if (parsed.data && /^\d{4}-\d{2}-\d{2}$/.test(parsed.data)) {
        this._setDateField('tx-date', parsed.data);
      }
      if (parsed.hora && /^\d{1,2}:\d{2}/.test(String(parsed.hora))) {
        const timeEl = document.getElementById('tx-time');
        const [hh, mm] = String(parsed.hora).split(':');
        if (timeEl) timeEl.value = `${String(hh).padStart(2, '0')}:${String(mm).slice(0, 2)}`;
      }
      if (parsed.categoria) {
        const cats = Store.finances.getCategories ? Store.finances.getCategories() : [];
        const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const hit = cats.find(c => norm(c) === norm(parsed.categoria) || norm(c).includes(norm(parsed.categoria)));
        if (hit) this.setTxCategory(hit);
      }
      if (parsed.banco && Store.finances.findAccountByQuery) {
        const acc = Store.finances.findAccountByQuery(parsed.banco);
        if (acc) this.setTxAccount(acc.id);
      }

      if (box) { box.classList.remove('is-scanning'); box.classList.add('is-done'); }
      if (title) title.textContent = `Lido via ${provider}`;
      if (sub) sub.textContent = [parsed.loja, parsed.data ? Utils.formatDate(parsed.data) : '', parsed.hora || ''].filter(Boolean).join(' · ') || 'Campos preenchidos automaticamente — confira e salve';
      if (btn) btn.textContent = 'Trocar';
      Utils.toast('Comprovante interpretado pela IA!', 'success');
    } catch (err) {
      if (box) box.classList.remove('is-scanning');
      if (title) title.textContent = 'Comprovante anexado';
      if (sub) sub.textContent = err?.message || 'Preencha os campos manualmente e salve';
      if (btn) btn.textContent = 'Trocar';
      Utils.toast(err?.message || 'Não foi possível ler automaticamente — comprovante salvo.', 'warning');
    }
  },

  openReceiptModal(txId) {
    const existing = document.getElementById('kh-receipt-lightbox');
    if (existing) existing.remove();
    const tx = Store.finances.getTransactions().find(t => t.id === txId);
    if (!tx || !tx.receipt) return;
    const isIn = tx.type === 'income';
    const modal = document.createElement('div');
    modal.id = 'kh-receipt-lightbox';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '1200';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width:460px;">
        <div class="modal-header kh-studio-header">
          <div>
            <div class="kh-medals-kicker">COMPROVANTE ANEXADO</div>
            <h3 class="modal-title">${tx.name || tx.description || 'Transação'}</h3>
          </div>
          <button class="modal-close" onclick="document.getElementById('kh-receipt-lightbox')?.remove()">${Utils.icons.x}</button>
        </div>
        <div class="modal-body kh-studio-body" style="gap:12px;">
          <div class="kh-receipt-full-wrap">
            <img src="${tx.receipt}" alt="Comprovante de compra" class="kh-receipt-full-img">
          </div>
          <div class="kh-receipt-meta-grid">
            <div><span>Valor</span><strong style="color:${isIn ? '#34d399' : '#fb7185'};">${isIn ? '+' : '−'}${Utils.formatCurrency(tx.amount)}</strong></div>
            <div><span>Data & Hora</span><strong>${Utils.formatDate(tx.date)}${tx.time ? ` · ${tx.time}` : ''}</strong></div>
            <div><span>Loja</span><strong>${tx.store || 'Não informada'}</strong></div>
            <div><span>Conta / Cartão</span><strong>${tx.accountName || 'Dinheiro / Geral'}</strong></div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);
  },

  openTxModal(preselectAccountId = '') {
    this._setDateField('tx-date', Utils.today());
    const timeEl = document.getElementById('tx-time');
    if (timeEl) timeEl.value = this._nowHHMM();
    this.clearReceipt();
    const accounts = Store.finances.getAccounts ? Store.finances.getAccounts() : [];
    const defaultId = preselectAccountId || (accounts.length > 0 ? accounts[0].id : '');
    const picker = document.getElementById('tx-account-picker');
    if (picker) picker.innerHTML = this._renderTxAccountPicker(defaultId);
    const accInp = document.getElementById('tx-account-id');
    if (accInp) accInp.value = defaultId;
    const amtEl = document.getElementById('tx-amount');
    if (amtEl) amtEl.value = '';
    const nameEl = document.getElementById('tx-name');
    if (nameEl) nameEl.value = '';
    const storeEl = document.getElementById('tx-store');
    if (storeEl) storeEl.value = '';
    document.getElementById('tx-modal').classList.add('active');
  },

  closeTxModal() {
    document.getElementById('tx-modal').classList.remove('active');
  },

  saveTx() {
    const name = document.getElementById('tx-name').value.trim();
    const store = (document.getElementById('tx-store')?.value || '').trim();
    const amount = parseFloat(document.getElementById('tx-amount').value);
    if ((!name && !store) || !amount) { Utils.toast('Informe o valor e a descrição ou loja', 'warning'); return; }

    const accountId = document.getElementById('tx-account-id')?.value || '';
    const time = (document.getElementById('tx-time')?.value || '').trim();
    const receipt = (document.getElementById('tx-receipt-data')?.value || '').trim();
    const saved = Store.finances.saveTransaction({
      name: name || store,
      store,
      time,
      receipt,
      amount,
      type: document.getElementById('tx-type').value,
      date: document.getElementById('tx-date').value,
      category: document.getElementById('tx-category').value,
      accountId
    });

    this.closeTxModal();
    Utils.toast(saved.accountName ? `Transação salva em ${saved.accountName}!` : 'Transação registrada!', 'success');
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
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let expList = transactions.filter(t => t.type === 'expense' && t.date && t.date.startsWith(currentMonth));
    if (expList.length === 0) {
      expList = transactions.filter(t => t.type === 'expense');
    }
    if (expList.length === 0) return;

    const categoryTotals = {};
    expList.forEach(t => {
      categoryTotals[t.category || 'Outros'] = (categoryTotals[t.category || 'Outros'] || 0) + (Number(t.amount) || 0);
    });

    const sortedGroups = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => ({ category, amount }));

    const palette = ['#a855f7', '#38bdf8', '#f43f5e', '#f59e0b', '#10b981', '#ec4899', '#6366f1', '#14b8a6'];

    if (window._finExpenseChart) window._finExpenseChart.destroy();
    const totalExpenses = expList.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const centerTextPlugin = {
      id: 'centerText',
      beforeDraw(chart) {
        const ctx = chart.ctx;
        const meta = chart.getDatasetMeta(0);
        if (!meta.data || !meta.data.length) return;
        const cx = meta.data[0].x;
        const cy = meta.data[0].y;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = "800 15px Inter, system-ui, sans-serif";
        ctx.fillStyle = '#ffffff';
        ctx.fillText(Utils.formatCurrency(totalExpenses), cx, cy - 7);
        ctx.font = "600 10px Inter, system-ui, sans-serif";
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('TOTAL GASTO', cx, cy + 12);
        ctx.restore();
      }
    };

    window._finExpenseChart = new Chart(canvas, {
      plugins: [centerTextPlugin],
      type: 'doughnut',
      data: {
        labels: sortedGroups.map(g => g.category),
        datasets: [{
          data: sortedGroups.map(g => g.amount),
          backgroundColor: sortedGroups.map((_, i) => palette[i % palette.length]),
          borderWidth: 2,
          borderColor: '#10101c',
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 240 },
        cutout: '74%',
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#cbd5e1', font: { family: 'Inter, system-ui, sans-serif', size: 11, weight: '600' }, padding: 12, usePointStyle: true, pointStyle: 'circle' }
          },
          tooltip: {
            backgroundColor: 'rgba(13, 14, 26, 0.96)',
            titleColor: '#f8fafc',
            bodyColor: '#cbd5e1',
            borderColor: 'rgba(255,255,255,0.12)',
            borderWidth: 1,
            cornerRadius: 10,
            padding: 12,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => {
                const pct = totalExpenses > 0 ? Math.round((ctx.parsed / totalExpenses) * 100) : 0;
                return ` ${ctx.label}: ${Utils.formatCurrency(ctx.parsed)} (${pct}%)`;
              }
            }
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
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const incomeData = months.map(m => transactions.filter(t => t.type === 'income' && t.date && t.date.startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0));
    const expenseData = months.map(m => transactions.filter(t => t.type === 'expense' && t.date && t.date.startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0));
    const labels = months.map(m => Utils.months[parseInt(m.split('-')[1], 10) - 1].slice(0, 3));

    const ctx = canvas.getContext('2d');
    const incomeGrad = ctx.createLinearGradient(0, 0, 0, 230);
    incomeGrad.addColorStop(0, 'rgba(16, 185, 129, 0.95)');
    incomeGrad.addColorStop(1, 'rgba(16, 185, 129, 0.25)');

    const expenseGrad = ctx.createLinearGradient(0, 0, 0, 230);
    expenseGrad.addColorStop(0, 'rgba(244, 63, 94, 0.92)');
    expenseGrad.addColorStop(1, 'rgba(244, 63, 94, 0.22)');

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
            hoverBackgroundColor: '#34d399',
            borderWidth: 0,
            borderRadius: { topLeft: 7, topRight: 7, bottomLeft: 2, bottomRight: 2 },
            borderSkipped: false,
            barPercentage: 0.72,
            categoryPercentage: 0.64
          },
          {
            label: 'Despesas',
            data: expenseData,
            backgroundColor: expenseGrad,
            hoverBackgroundColor: '#fb7185',
            borderWidth: 0,
            borderRadius: { topLeft: 7, topRight: 7, bottomLeft: 2, bottomRight: 2 },
            borderSkipped: false,
            barPercentage: 0.72,
            categoryPercentage: 0.64
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 240 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(13, 14, 26, 0.96)',
            titleColor: '#f8fafc',
            bodyColor: '#cbd5e1',
            borderColor: 'rgba(255,255,255,0.12)',
            borderWidth: 1,
            cornerRadius: 10,
            padding: 12,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${Utils.formatCurrency(ctx.parsed.y)}`,
              footer: (items) => {
                const inc = items.find(i => i.datasetIndex === 0)?.parsed.y || 0;
                const exp = items.find(i => i.datasetIndex === 1)?.parsed.y || 0;
                const net = inc - exp;
                return `Saldo: ${net >= 0 ? '+' : ''}${Utils.formatCurrency(net)}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#94a3b8', font: { family: 'Inter, system-ui, sans-serif', size: 11, weight: '600' } }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255, 255, 255, 0.04)', drawBorder: false },
            ticks: { color: '#64748b', font: { family: 'Inter, system-ui, sans-serif', size: 10 }, callback: v => v >= 1000 ? `R$${(v / 1000).toFixed(1).replace('.0', '')}k` : `R$${v}`, padding: 8 },
            border: { display: false }
          }
        }
      }
    });
  },

  openAccountModal(editId = null) {
    const acc = editId ? Store.finances.getAccounts().find(a => a.id === editId) : null;
    const defaultHolder = (Store.settings && Store.settings.get().userName) || '';
    document.getElementById('account-modal-title').textContent = acc ? 'Editar Conta / Cartão' : 'Nova Conta / Cartão';
    document.getElementById('acc-edit-id').value = acc ? acc.id : '';
    document.getElementById('acc-name').value = acc ? acc.name : '';
    document.getElementById('acc-holder').value = acc ? (acc.holderName || defaultHolder) : defaultHolder;
    const shEl = document.getElementById('acc-show-holder');
    if (shEl) shEl.checked = acc ? (acc.showHolder !== false) : true;
    const syncBtn = document.getElementById('acc-sync-bal-btn');
    if (syncBtn) syncBtn.style.display = acc ? 'inline-block' : 'none';
    document.getElementById('acc-type').value = acc ? (acc.type || 'conta') : 'conta';
    document.getElementById('acc-balance').value = acc ? (acc.balance || 0) : '';
    this.setAccountColor(acc ? (acc.color || '#8b5cf6') : '#8b5cf6');
    this.previewAccount();
    document.getElementById('account-modal').classList.add('active');
  },

  _bankBrand(name) {
    const n = String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const B = (key, label, bg, fg, dot, chipTone, network, logo) => ({ key, label, bg, fg, dot, chipTone, network, logo });
    if (/nubank|\bnu\b|roxinho/.test(n)) return B(
      'nubank', 'Nubank',
      'radial-gradient(circle at 82% 14%, rgba(196,115,255,0.44) 0%, transparent 52%), linear-gradient(135deg, #820AD1 0%, #6E07B8 52%, #470378 100%)',
      '#ffffff', '#820AD1', 'silver', 'mastercard',
      `<svg viewBox="0 0 56 30" height="25" fill="none" aria-label="Nubank"><path d="M5.5 25V12.5C5.5 7.5 9.2 4.5 14 4.5C18.8 4.5 22.5 7.5 22.5 12.5V25M32.5 5V17.5C32.5 22.5 36.2 25.5 41 25.5C45.8 25.5 49.5 22.5 49.5 17.5V5" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    );
    if (/\bc6\b|c6 ?bank/.test(n)) return B(
      'c6', 'C6 Bank',
      'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.12) 0%, transparent 48%), linear-gradient(140deg, #27272a 0%, #111113 55%, #050506 100%)',
      '#f4f4f5', '#27272a', 'silver', 'mastercard',
      `<span style="font-family:Inter,system-ui,sans-serif;font-weight:800;font-size:1.25rem;letter-spacing:-0.04em;">C6</span><span style="font-size:0.58rem;letter-spacing:0.24em;margin-left:5px;opacity:0.7;font-weight:600;">BANK</span>`
    );
    if (/inter/.test(n)) return B(
      'inter', 'Inter',
      'radial-gradient(circle at 82% 18%, rgba(255,200,120,0.34) 0%, transparent 48%), linear-gradient(135deg, #FF7A00 0%, #F26400 58%, #C94900 100%)',
      '#ffffff', '#FF7A00', 'silver', 'mastercard',
      `<span style="font-family:Inter,system-ui,sans-serif;font-weight:800;font-size:1.35rem;letter-spacing:-0.05em;">inter</span>`
    );
    if (/\bxp\b|xp invest/.test(n)) return B(
      'xp', 'XP',
      'radial-gradient(circle at 80% 20%, rgba(255,212,0,0.16) 0%, transparent 48%), linear-gradient(145deg, #1b1b1e 0%, #0d0d0f 60%, #050506 100%)',
      '#ffffff', '#FFD400', 'gold', 'visa',
      `<span style="display:inline-flex;align-items:center;gap:6px;"><span style="display:inline-block;width:4px;height:18px;border-radius:2px;background:#FFD400;"></span><span style="font-weight:900;font-size:1.35rem;letter-spacing:-0.04em;color:#fff;">XP</span></span>`
    );
    if (/mercado ?livre/.test(n)) return B(
      'ml', 'Mercado Livre',
      'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.45) 0%, transparent 48%), linear-gradient(135deg, #FFE600 0%, #F5D000 60%, #E0B800 100%)',
      '#1e2458', '#FFE600', 'gold', 'visa',
      `<span style="font-weight:800;font-size:0.95rem;letter-spacing:-0.02em;color:#1e2458;">mercado livre</span>`
    );
    if (/mercado ?pago|\bmp\b/.test(n)) return B(
      'mp', 'Mercado Pago',
      'radial-gradient(circle at 85% 15%, rgba(125,211,252,0.35) 0%, transparent 50%), linear-gradient(135deg, #00AEEF 0%, #008ED6 55%, #0066B2 100%)',
      '#ffffff', '#009EE3', 'silver', 'visa',
      `<span style="font-weight:800;font-size:0.96rem;letter-spacing:-0.02em;">mercado pago</span>`
    );
    if (/itau/.test(n)) return B(
      'itau', 'Itaú',
      'radial-gradient(circle at 85% 15%, rgba(255,190,80,0.32) 0%, transparent 50%), linear-gradient(135deg, #FF7300 0%, #EC7000 58%, #C45200 100%)',
      '#ffffff', '#EC7000', 'gold', 'mastercard',
      `<span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:7px;background:#003399;color:#FFD400;font-weight:900;font-size:0.75rem;letter-spacing:-0.03em;">itaú</span>`
    );
    if (/bradesco/.test(n)) return B(
      'bradesco', 'Bradesco',
      'radial-gradient(circle at 85% 15%, rgba(255,120,145,0.32) 0%, transparent 50%), linear-gradient(135deg, #CC092F 0%, #A90626 58%, #73041A 100%)',
      '#ffffff', '#CC092F', 'gold', 'visa',
      `<span style="font-weight:800;font-size:1.05rem;letter-spacing:-0.02em;">bradesco</span>`
    );
    if (/banco do brasil|\bbb\b/.test(n)) return B(
      'bb', 'Banco do Brasil',
      'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.4) 0%, transparent 48%), linear-gradient(135deg, #FCFC30 0%, #F4D014 60%, #D9B100 100%)',
      '#1e2b7a', '#FCFC30', 'gold', 'visa',
      `<span style="font-weight:900;font-size:1.2rem;letter-spacing:-0.03em;color:#1e2b7a;">BB</span>`
    );
    if (/santander/.test(n)) return B(
      'santander', 'Santander',
      'radial-gradient(circle at 85% 15%, rgba(255,130,130,0.3) 0%, transparent 50%), linear-gradient(135deg, #EC0000 0%, #C20000 58%, #8A0000 100%)',
      '#ffffff', '#EC0000', 'silver', 'mastercard',
      `<span style="font-weight:800;font-size:1.05rem;letter-spacing:-0.02em;">Santander</span>`
    );
    if (/caixa/.test(n)) return B(
      'caixa', 'Caixa',
      'radial-gradient(circle at 85% 15%, rgba(96,165,250,0.35) 0%, transparent 50%), linear-gradient(135deg, #005CA9 0%, #004582 58%, #002D57 100%)',
      '#ffffff', '#005CA9', 'gold', 'visa',
      `<span style="display:inline-flex;align-items:center;gap:6px;font-weight:900;font-size:1.05rem;">CAIXA<span style="display:inline-block;width:9px;height:9px;background:#F39200;transform:rotate(45deg);border-radius:1px;"></span></span>`
    );
    if (/picpay/.test(n)) return B(
      'picpay', 'PicPay',
      'radial-gradient(circle at 85% 15%, rgba(134,239,172,0.32) 0%, transparent 50%), linear-gradient(135deg, #21C25E 0%, #11A84F 58%, #0B7A39 100%)',
      '#ffffff', '#21C25E', 'silver', 'mastercard',
      `<span style="font-weight:800;font-size:1.08rem;letter-spacing:-0.03em;">PicPay</span>`
    );
    if (/pagbank|pagseguro/.test(n)) return B(
      'pagbank', 'PagBank',
      'radial-gradient(circle at 85% 15%, rgba(255,255,255,0.28) 0%, transparent 50%), linear-gradient(135deg, #1BB99A 0%, #0F967B 58%, #096B57 100%)',
      '#ffffff', '#1BB99A', 'silver', 'visa',
      `<span style="font-weight:800;font-size:1.05rem;letter-spacing:-0.02em;">PagBank</span>`
    );
    if (/neon/.test(n)) return B(
      'neon', 'Neon',
      'radial-gradient(circle at 85% 15%, rgba(186,230,253,0.4) 0%, transparent 50%), linear-gradient(135deg, #00C6FF 0%, #0082F3 58%, #0052B4 100%)',
      '#ffffff', '#00C6FF', 'silver', 'visa',
      `<span style="font-weight:800;font-size:1.2rem;letter-spacing:-0.03em;">neon</span>`
    );
    if (/next/.test(n)) return B(
      'next', 'Next',
      'radial-gradient(circle at 85% 15%, rgba(0,255,95,0.22) 0%, transparent 50%), linear-gradient(145deg, #151716 0%, #090b0a 60%, #000000 100%)',
      '#00FF5F', '#00FF5F', 'silver', 'visa',
      `<span style="font-weight:900;font-size:1.18rem;letter-spacing:-0.03em;color:#00FF5F;">next</span>`
    );
    return null;
  },

  _renderWalletDeck(accounts) {
    if (!accounts || accounts.length === 0) return '';
    if (this._activeCardIdx >= accounts.length) this._activeCardIdx = 0;
    const total = accounts.length;
    const activeIdx = this._activeCardIdx;

    // Order: back cards first (top peek visible), active card last (front)
    const backIndices = [];
    for (let i = 0; i < total; i++) {
      if (i !== activeIdx) backIndices.push(i);
    }
    const ordered = [...backIndices, activeIdx];
    const peekStep = 44;
    const deckHeight = 224 + backIndices.length * peekStep;

    return `
      <div class="kh-wallet-deck-wrap">
        <div class="kh-wallet-deck" id="kh-wallet-deck" style="height:${deckHeight}px;">
          ${ordered.map((origIdx, stackPos) => {
            const a = accounts[origIdx];
            const isFront = origIdx === activeIdx;
            const depthFromFront = (ordered.length - 1) - stackPos;
            const yOffset = stackPos * peekStep;
            const scale = isFront ? 1 : Math.max(0.9, 1 - depthFromFront * 0.035);
            const zIndex = stackPos + 1;
            return `
              <div class="kh-wallet-slot ${isFront ? 'is-front' : 'is-back'}"
                   data-idx="${origIdx}"
                   style="transform: translate3d(0, ${yOffset}px, 0) scale(${scale}); z-index:${zIndex};"
                   onclick="${isFront ? '' : `Finances.selectBankCard(${origIdx})`}">
                ${this._renderBankCard(a, false)}
              </div>
            `;
          }).join('')}
        </div>
        ${total > 1 ? `
          <div class="kh-wallet-dots">
            ${accounts.map((a, idx) => {
              const b = this._bankBrand(a.name);
              const dotColor = b ? b.dot : (a.color || '#a855f7');
              return `
                <button type="button" class="kh-wallet-pill ${idx === activeIdx ? 'active' : ''}" onclick="Finances.selectBankCard(${idx})">
                  <span class="kh-dot" style="background:${dotColor};"></span>
                  <span>${b ? b.label : a.name}</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;
  },

  selectBankCard(idx) {
    const accounts = Store.finances.getAccounts() || [];
    if (idx < 0 || idx >= accounts.length || idx === this._activeCardIdx) return;
    this._activeCardIdx = idx;
    const deck = document.getElementById('kh-wallet-deck');
    if (!deck) { App.renderCurrentPage(); return; }

    const total = accounts.length;
    const backIndices = [];
    for (let i = 0; i < total; i++) {
      if (i !== idx) backIndices.push(i);
    }
    const ordered = [...backIndices, idx];
    const peekStep = 44;

    ordered.forEach((origIdx, stackPos) => {
      const slot = deck.querySelector(`.kh-wallet-slot[data-idx="${origIdx}"]`);
      if (!slot) return;
      const isFront = origIdx === idx;
      const depthFromFront = (ordered.length - 1) - stackPos;
      const yOffset = stackPos * peekStep;
      const scale = isFront ? 1 : Math.max(0.9, 1 - depthFromFront * 0.035);
      slot.classList.toggle('is-front', isFront);
      slot.classList.toggle('is-back', !isFront);
      slot.style.zIndex = String(stackPos + 1);
      slot.style.transform = `translate3d(0, ${yOffset}px, 0) scale(${scale})`;
      slot.onclick = isFront ? null : () => Finances.selectBankCard(origIdx);
    });

    document.querySelectorAll('.kh-wallet-pill').forEach((btn, i) => {
      btn.classList.toggle('active', i === idx);
    });
  },

  _renderBankCard(a, preview = false) {
    const brand = this._bankBrand(a.name);
    const color = a.color || '#8b5cf6';
    const bg = brand ? brand.bg : `radial-gradient(circle at 85% 15%, rgba(255,255,255,0.18) 0%, transparent 50%), linear-gradient(135deg, ${color} 0%, ${color}bb 52%, #110d1c 100%)`;
    const fg = brand ? brand.fg : '#ffffff';
    const typeLabel = a.type === 'cartao' ? 'Crédito' : a.type === 'carteira' ? 'Reserva' : 'Conta';
    const logo = brand ? brand.logo : `<span style="font-weight:800;font-size:1.05rem;letter-spacing:-0.02em;">${a.name || 'Seu banco'}</span>`;
    const isSilver = brand ? brand.chipTone === 'silver' : true;
    const chipFill = isSilver ? 'url(#chip-silver)' : 'url(#chip-gold)';
    const chipStroke = isSilver ? 'rgba(90,95,110,0.65)' : 'rgba(146,104,20,0.7)';
    const net = brand ? brand.network : 'mastercard';
    const networkMark = net === 'visa'
      ? `<span class="kh-bank-visa">VISA</span>`
      : `<span class="kh-bank-mc" aria-hidden="true"><i></i><i></i></span>`;

    return `
      <div class="kh-bank-card" style="background:${bg};color:${fg};">
        <div class="kh-bank-card-shine"></div>
        <div class="kh-bank-card-top">
          <div class="kh-bank-logo">${logo}</div>
          ${preview ? `<span class="kh-bank-type-pill">${typeLabel}</span>` : `
            <div class="kh-bank-actions">
              <button type="button" class="kh-bank-btn" onclick="Finances.syncAccountBalance('${a.id}')" title="Sincronizar saldo com transações"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg></button>
              <button type="button" class="kh-bank-btn" onclick="Finances.openAccountModal('${a.id}')" title="Editar">${Utils.icons.edit}</button>
              <button type="button" class="kh-bank-btn" onclick="Finances.deleteAccount('${a.id}')" title="Excluir">${Utils.icons.trash}</button>
            </div>
          `}
        </div>

        <div class="kh-bank-mid">
          <svg class="kh-bank-emv" viewBox="0 0 42 32" width="40" height="30" aria-hidden="true">
            <defs>
              <linearGradient id="chip-silver" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#f1f5f9"/>
                <stop offset="50%" stop-color="#cbd5e1"/>
                <stop offset="100%" stop-color="#94a3b8"/>
              </linearGradient>
              <linearGradient id="chip-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#fef08a"/>
                <stop offset="50%" stop-color="#e5b84c"/>
                <stop offset="100%" stop-color="#b8841e"/>
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="40" height="30" rx="5.5" fill="${chipFill}" stroke="${chipStroke}" stroke-width="1"/>
            <path d="M1 11h13M1 21h13M28 11h13M28 21h13M14 1v30M28 1v30" stroke="${chipStroke}" stroke-width="1" fill="none"/>
            <rect x="14" y="11" width="14" height="10" rx="2" fill="none" stroke="${chipStroke}" stroke-width="1"/>
          </svg>
          <svg class="kh-bank-nfc" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M8.5 15.5a4.5 4.5 0 0 0 0-7"/>
            <path d="M12 18a8 8 0 0 0 0-12"/>
            <path d="M15.5 20.5a11.5 11.5 0 0 0 0-17"/>
          </svg>
        </div>

        <div class="kh-bank-card-bottom">
          <div class="kh-bank-bal-wrap">
            <div class="kh-bank-label">${typeLabel === 'Crédito' ? 'Limite disponível' : 'Saldo disponível'}</div>
            <div class="kh-bank-balance">${Utils.formatCurrency(a.balance || 0)}</div>
            ${(() => {
              const fallbackUser = (typeof Store !== 'undefined' && Store.settings && Store.settings.get) ? String(Store.settings.get().userName || '').trim() : '';
              const holderDisplay = (a.holderName && String(a.holderName).trim()) ? String(a.holderName).trim() : fallbackUser;
              return (a.showHolder !== false && holderDisplay) ? `<div class="kh-bank-holder">${holderDisplay}</div>` : '';
            })()}
          </div>
          <div class="kh-bank-brand-foot">
            ${networkMark}
          </div>
        </div>
      </div>
    `;
  },

  previewAccount() {
    const box = document.getElementById('acc-preview');
    if (!box) return;
    box.innerHTML = this._renderBankCard({
      name: document.getElementById('acc-name')?.value || '',
      holderName: (document.getElementById('acc-holder')?.value || '').trim(),
      showHolder: document.getElementById('acc-show-holder')?.checked !== false,
      type: document.getElementById('acc-type')?.value || 'conta',
      balance: parseFloat(document.getElementById('acc-balance')?.value) || 0,
      color: document.getElementById('acc-color')?.value || '#8b5cf6'
    }, true);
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
    this.previewAccount();
  },

  saveAccount() {
    const id = document.getElementById('acc-edit-id').value;
    const name = (document.getElementById('acc-name').value || '').trim();
    const holderName = (document.getElementById('acc-holder')?.value || '').trim();
    const showHolder = document.getElementById('acc-show-holder')?.checked !== false;
    const type = document.getElementById('acc-type').value || 'conta';
    const balance = parseFloat(document.getElementById('acc-balance').value) || 0;
    const color = document.getElementById('acc-color').value || '#8b5cf6';
    if (!name) { Utils.toast('Informe o nome do banco ou cartão.', 'warning'); return; }
    Store.finances.saveAccount({ id: id || undefined, name, holderName, showHolder, type, balance, color });
    this.closeAccountModal();
    Utils.toast('Conta salva!', 'success');
    App.renderCurrentPage();
  },

  syncAccountBalance(id) {
    if (!id || !Store.finances.recalculateAccountBalance) return;
    const newBal = Store.finances.recalculateAccountBalance(id);
    if (newBal !== null) {
      Utils.toast(`Saldo sincronizado: ${Utils.formatCurrency(newBal)}`, 'success');
      App.renderCurrentPage();
    }
  },

  syncAccountBalanceInModal() {
    const id = document.getElementById('acc-edit-id')?.value;
    if (!id || !Store.finances.recalculateAccountBalance) return;
    const newBal = Store.finances.recalculateAccountBalance(id);
    if (newBal !== null) {
      const el = document.getElementById('acc-balance');
      if (el) el.value = newBal.toFixed(2);
      this.previewAccount();
      Utils.toast(`Saldo recalculado pelas transações: ${Utils.formatCurrency(newBal)}`, 'success');
    }
  },

  deleteAccount(id) {
    Utils.confirm('Remover esta conta/cartão?', () => {
      Store.finances.deleteAccount(id);
      App.renderCurrentPage();
    });
  },

  _compressImage(file, maxW, cb) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/jpeg', 0.75));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  _setLoanImage(kind, src) {
    const inp = document.getElementById(kind === 'photo' ? 'loan-photo' : 'loan-receipt');
    const prev = document.getElementById(kind === 'photo' ? 'loan-photo-preview' : 'loan-receipt-preview');
    const ph = document.getElementById(kind === 'photo' ? 'loan-photo-ph' : 'loan-receipt-ph');
    if (inp) inp.value = src || '';
    if (prev) { prev.src = src || ''; prev.style.display = src ? 'block' : 'none'; }
    if (ph) ph.style.display = src ? 'none' : '';
  },

  pickLoanImage(input, kind) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    this._compressImage(file, kind === 'photo' ? 160 : 800, (data) => this._setLoanImage(kind, data));
  },

  _getAllKnownBorrowers() {
    const saved = (Store.finances.getBorrowers ? Store.finances.getBorrowers() : []);
    const loans = Store.finances.getLoans() || [];
    const map = new Map();
    saved.forEach(b => {
      const k = this._normBorrowerKey(b.name);
      if (k) map.set(k, { id: b.id, key: k, name: b.name, phone: b.phone || '', photo: b.photo || '' });
    });
    loans.forEach(l => {
      const k = this._normBorrowerKey(l.borrower);
      if (!k) return;
      if (!map.has(k)) {
        map.set(k, { id: l.borrowerId || '', key: k, name: String(l.borrower || '').trim(), phone: l.phone || '', photo: l.photo || '' });
      } else {
        const cur = map.get(k);
        if (!cur.photo && l.photo) cur.photo = l.photo;
        if (!cur.phone && l.phone) cur.phone = l.phone;
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  },

  _renderSavedBorrowersBar(activeKey = '') {
    const wrap = document.getElementById('loan-saved-borrowers-wrap');
    if (!wrap) return;
    const people = this._getAllKnownBorrowers();
    if (people.length === 0) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `
      <div style="font-size:0.7rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;font-weight:700;margin-bottom:6px;">Selecionar cliente salvo</div>
      <div class="kh-borrower-picker">
        ${people.map(p => {
          const ini = p.name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
          const sk = encodeURIComponent(p.key);
          return `
            <button type="button" class="kh-borrower-chip ${p.key === activeKey ? 'active' : ''}" onclick="Finances.selectSavedBorrower('${sk}')">
              <span class="kh-bc-av">${p.photo ? `<img src="${p.photo}" alt="" decoding="async">` : ini}</span>
              <span>${p.name}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  },

  selectSavedBorrower(encodedKey) {
    const key = decodeURIComponent(encodedKey || '');
    const p = this._getAllKnownBorrowers().find(x => x.key === key);
    if (!p) return;
    const idEl = document.getElementById('loan-borrower-id');
    if (idEl) idEl.value = p.id || '';
    document.getElementById('loan-borrower').value = p.name;
    document.getElementById('loan-phone').value = p.phone || '';
    this._setLoanImage('photo', p.photo || '');
    this._renderSavedBorrowersBar(key);
  },

  viewLoanImage(id, kind) {
    const l = Store.finances.getLoans().find(x => x.id === id);
    const src = l ? (kind === 'photo' ? l.photo : l.receipt) : '';
    if (!src) return;
    document.getElementById('fin-image-viewer-title').textContent = kind === 'photo' ? l.borrower : `Comprovante — ${l.borrower}`;
    document.getElementById('fin-image-viewer-img').src = src;
    document.getElementById('fin-image-viewer').classList.add('active');
  },

  openLoanModal(editId = null, prefillBorrowerKey = null) {
    const l = editId ? Store.finances.getLoans().find(x => x.id === editId) : null;
    const preKey = prefillBorrowerKey ? decodeURIComponent(prefillBorrowerKey) : '';
    const pre = (!l && preKey) ? this._getAllKnownBorrowers().find(x => x.key === preKey) : null;

    document.getElementById('loan-modal-title').textContent = l ? 'Editar Empréstimo' : 'Novo Empréstimo';
    document.getElementById('loan-edit-id').value = l ? l.id : '';
    const bidEl = document.getElementById('loan-borrower-id');
    if (bidEl) bidEl.value = l ? (l.borrowerId || '') : (pre ? (pre.id || '') : '');
    document.getElementById('loan-borrower').value = l ? l.borrower : (pre ? pre.name : '');
    document.getElementById('loan-phone').value = l ? (l.phone || '') : (pre ? (pre.phone || '') : '');
    document.getElementById('loan-principal').value = l ? l.principal : '';
    document.getElementById('loan-rate').value = l ? (l.rate || 0) : '20';
    this._setDateField('loan-date', l ? (l.borrowedDate || Utils.today()) : Utils.today());
    this._setDateField('loan-due', l ? (l.dueDate || Utils.today()) : Utils.today());
    document.getElementById('loan-notes').value = l ? (l.notes || '') : '';
    this._setLoanImage('photo', l ? (l.photo || '') : (pre ? (pre.photo || '') : ''));
    this._setLoanImage('receipt', l ? (l.receipt || '') : '');
    this._renderSavedBorrowersBar(l ? this._normBorrowerKey(l.borrower) : (pre ? pre.key : ''));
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
    const phone = (document.getElementById('loan-phone')?.value || '').trim();
    const photo = document.getElementById('loan-photo')?.value || '';
    const principal = parseFloat(document.getElementById('loan-principal')?.value);
    const rate = parseFloat(document.getElementById('loan-rate')?.value) || 0;
    const dueDate = document.getElementById('loan-due')?.value || Utils.today();
    if (!borrower || isNaN(principal) || principal <= 0) {
      Utils.toast('Informe o nome e o valor emprestado.', 'warning');
      return;
    }
    // Persistir cliente no banco de dados para seleção automática futura
    let savedPerson = null;
    if (Store.finances.saveBorrower) {
      savedPerson = Store.finances.saveBorrower({
        id: document.getElementById('loan-borrower-id')?.value || undefined,
        name: borrower,
        phone,
        photo
      });
    }
    const profit = principal * (rate / 100);
    const editId = document.getElementById('loan-edit-id')?.value || '';
    const existing = editId ? Store.finances.getLoans().find(x => x.id === editId) : null;
    Store.finances.saveLoan({
      id: editId || undefined,
      borrowerId: savedPerson ? savedPerson.id : (document.getElementById('loan-borrower-id')?.value || ''),
      borrower: savedPerson ? savedPerson.name : borrower,
      phone: savedPerson ? savedPerson.phone : phone,
      principal,
      rate,
      profit,
      totalReturn: principal + profit,
      borrowedDate: document.getElementById('loan-date')?.value || Utils.today(),
      dueDate,
      notes: (document.getElementById('loan-notes')?.value || '').trim(),
      photo: savedPerson ? savedPerson.photo : photo,
      receipt: document.getElementById('loan-receipt')?.value || '',
      paid: existing ? !!existing.paid : false
    });
    this.closeLoanModal();
    Utils.toast(editId ? 'Empréstimo atualizado!' : 'Empréstimo registrado!', 'success');
    App.renderCurrentPage();
  },

  // ============ INVESTIMENTOS ============
  _investTypes() {
    return [
      { id: 'cdb', label: 'CDB', color: '#a855f7' },
      { id: 'caixinha', label: 'Caixinha', color: '#34d399' },
      { id: 'tesouro', label: 'Tesouro', color: '#38bdf8' },
      { id: 'fundos', label: 'Fundos', color: '#fbbf24' },
      { id: 'poupanca', label: 'Poupança', color: '#94a3b8' },
      { id: 'lci', label: 'LCI/LCA', color: '#2dd4bf' },
      { id: 'acoes', label: 'Ações/FII', color: '#f472b6' },
      { id: 'cripto', label: 'Cripto', color: '#fb923c' }
    ];
  },

  _investType(id) {
    return this._investTypes().find(t => t.id === id) || { id, label: id || 'Outro', color: '#94a3b8' };
  },

  _monthsBetween(fromIso, to = new Date()) {
    if (!fromIso) return 0;
    const d = new Date(fromIso + 'T12:00:00');
    return Math.max(0, (to - d) / (30.44 * 86400000));
  },

  _investValue(inv) {
    const mRate = Math.pow(1 + (Number(inv.rate) || 0) / 100, 1 / 12) - 1;
    let value = 0, net = 0, deposited = 0, withdrawn = 0;
    (inv.movements || []).forEach(m => {
      const f = Math.pow(1 + mRate, this._monthsBetween(m.date));
      if (m.type === 'saque') { value -= m.amount * f; net -= m.amount; withdrawn += m.amount; }
      else { value += m.amount * f; net += m.amount; deposited += m.amount; }
    });
    value = Math.max(0, value);
    return { value, net, deposited, withdrawn, profit: value - net, mRate };
  },

  _investSummary() {
    const list = (Store.finances.getInvestments ? Store.finances.getInvestments() : []).map(i => {
      const v = this._investValue(i);
      return { ...i, _current: v.value, _net: v.net, _profit: v.profit, _dep: v.deposited, _wd: v.withdrawn, _mRate: v.mRate };
    });
    const current = list.reduce((s, i) => s + i._current, 0);
    const net = list.reduce((s, i) => s + i._net, 0);
    const profit = current - net;
    const withdrawn = list.reduce((s, i) => s + i._wd, 0);
    const monthlyYield = list.reduce((s, i) => s + i._current * i._mRate, 0);
    return { list, current, net, profit, withdrawn, monthlyYield, yieldPct: net > 0 ? (profit / net) * 100 : 0 };
  },

  _renderInvestments() {
    const s = this._investSummary();
    return `
      <div class="kh-telemetry-bar stagger">
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Patrimônio</span>${Utils.icon('finances')}</div>
          <div class="kh-telemetry-val">${Utils.formatCurrency(s.current)}</div>
          <div class="kh-telemetry-sub">${s.list.length} investimento(s)</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Rendimento</span>${Utils.icon('trendUp')}</div>
          <div class="kh-telemetry-val" style="color:${s.profit >= 0 ? '#34d399' : '#f87171'};">${s.yieldPct >= 0 ? '+' : ''}${s.yieldPct.toFixed(2).replace('.', ',')}%</div>
          <div class="kh-telemetry-sub">${Utils.formatCurrency(s.profit)} de lucro</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Juros / mês</span>${Utils.icon('zap')}</div>
          <div class="kh-telemetry-val" style="color:#fbbf24;">${Utils.formatCurrency(s.monthlyYield)}</div>
          <div class="kh-telemetry-sub">Estimativa atual</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Sacado</span>${Utils.icon('trendDown')}</div>
          <div class="kh-telemetry-val" style="color:#f87171;">${Utils.formatCurrency(s.withdrawn)}</div>
          <div class="kh-telemetry-sub">Total resgatado</div>
        </div>
      </div>

      ${s.list.length === 0 ? `
        <div class="kh-hero-panel">
          <div class="kh-empty-box">
            <div class="kh-squircle emerald">${Utils.icons.trendUp}</div>
            <div style="font-weight:700;color:#fff;">Comece sua carteira de investimentos</div>
            <div style="font-size:0.82rem;color:var(--text-muted);max-width:320px;">Registre CDB, caixinhas, Tesouro, fundos ou poupança. O Korhaven calcula o rendimento e o Haven passa a conhecer seus investimentos.</div>
            <button class="btn btn-sm btn-primary" onclick="Finances.openInvestModal()">+ Novo Investimento</button>
          </div>
        </div>
      ` : `
        <div class="kh-finance-hero">
          <div class="kh-hero-panel">
            <div class="card-header" style="padding:0 0 12px 0;border-bottom:1px solid rgba(255,255,255,0.06);margin-bottom:12px;">
              <div>
                <h3 class="card-title">Aportes vs Saques</h3>
                <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">Quanto você investiu e resgatou por mês</p>
              </div>
            </div>
            <div style="height:200px;"><canvas id="invest-flow-chart"></canvas></div>
          </div>
          <div class="kh-hero-panel">
            <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:10px;">Distribuição da Carteira</div>
            <div style="height:190px;"><canvas id="invest-alloc-chart"></canvas></div>
          </div>
        </div>

        <div class="kh-invest-grid">
          ${s.list.map(i => {
            const t = this._investType(i.type);
            const pct = i.target > 0 ? Math.min(100, Math.round((i._current / i.target) * 100)) : 0;
            const yPct = i._net > 0 ? (i._profit / i._net) * 100 : 0;
            return `
              <div class="kh-invest-card" style="--inv-c:${t.color};">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <span class="kh-invest-tag">${t.label}</span>
                    <div style="font-weight:700;color:#fff;font-size:0.98rem;margin-top:6px;">${i.name}</div>
                    <div style="font-size:0.74rem;color:var(--text-muted);">${i.institution || 'Instituição não informada'} · ${String(i.rate || 0).replace('.', ',')}% a.a.</div>
                  </div>
                  <div style="display:flex;gap:2px;">
                    <button class="btn btn-icon btn-ghost sm" onclick="Finances.openInvestModal('${i.id}')" title="Editar">${Utils.icons.edit}</button>
                    <button class="btn btn-icon btn-ghost sm" onclick="Finances.deleteInvestment('${i.id}')" title="Excluir">${Utils.icons.trash}</button>
                  </div>
                </div>
                <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-top:10px;">
                  <div style="font-size:1.4rem;font-weight:800;color:#fff;font-variant-numeric:tabular-nums;">${Utils.formatCurrency(i._current)}</div>
                  <div style="font-size:0.78rem;font-weight:700;color:${yPct >= 0 ? '#34d399' : '#f87171'};">${yPct >= 0 ? '+' : ''}${yPct.toFixed(2).replace('.', ',')}%</div>
                </div>
                ${i.target > 0 ? `
                  <div style="margin-top:8px;">
                    <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);margin-bottom:4px;"><span>Meta ${Utils.formatCurrency(i.target)}</span><span>${pct}%</span></div>
                    <div class="progress-bar" style="height:6px;"><div class="progress-bar-fill" style="width:${pct}%;background:${t.color};"></div></div>
                  </div>
                ` : ''}
                <div class="kh-loan-grid" style="margin-top:10px;">
                  <div><span>Investido</span><strong>${Utils.formatCurrency(i._dep)}</strong></div>
                  <div><span>Sacado</span><strong style="color:#f87171;">${Utils.formatCurrency(i._wd)}</strong></div>
                  <div><span>Lucro</span><strong style="color:#34d399;">${Utils.formatCurrency(i._profit)}</strong></div>
                  <div><span>Aporte/mês</span><strong>${Utils.formatCurrency(i.monthly || 0)}</strong></div>
                </div>
                <div style="display:flex;gap:8px;margin-top:12px;">
                  <button class="btn btn-sm btn-primary" style="flex:1;" onclick="Finances.openMovement('${i.id}','aporte')">+ Aporte</button>
                  <button class="btn btn-sm btn-secondary" style="flex:1;" onclick="Finances.openMovement('${i.id}','saque')">Saque</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  },

  setInvestType(id) {
    const inp = document.getElementById('inv-type');
    if (inp) inp.value = id;
    document.querySelectorAll('.kh-inv-type').forEach(el => el.classList.toggle('active', el.dataset.val === id));
    const rateEl = document.getElementById('inv-rate');
    const defaults = { cdb: 12, caixinha: 11.5, tesouro: 11, fundos: 10, poupanca: 6.2, lci: 10.5, acoes: 12, cripto: 15 };
    if (rateEl && !rateEl.value) rateEl.value = defaults[id] || '';
    this.updateInvestPreview();
  },

  openInvestModal(editId = null) {
    const i = editId ? Store.finances.getInvestments().find(x => x.id === editId) : null;
    document.getElementById('invest-modal-title').textContent = i ? 'Editar Investimento' : 'Novo Investimento';
    document.getElementById('inv-edit-id').value = i ? i.id : '';
    document.getElementById('inv-name').value = i ? i.name : '';
    document.getElementById('inv-amount').value = i ? '' : '';
    document.getElementById('inv-amount').placeholder = i ? 'Use + Aporte no card' : '0,00';
    document.getElementById('inv-amount').disabled = !!i;
    document.getElementById('inv-target').value = i ? (i.target || '') : '';
    document.getElementById('inv-rate').value = i ? (i.rate || '') : '';
    document.getElementById('inv-monthly').value = i ? (i.monthly || '') : '';
    document.getElementById('inv-institution').value = i ? (i.institution || '') : '';
    this._setDateField('inv-date', i ? (i.startDate || Utils.today()) : Utils.today());
    this.setInvestType(i ? (i.type || 'cdb') : 'cdb');
    this.updateInvestPreview();
    document.getElementById('invest-modal').classList.add('active');
  },

  closeInvestModal() {
    document.getElementById('invest-modal').classList.remove('active');
  },

  updateInvestPreview() {
    const editId = document.getElementById('inv-edit-id')?.value;
    const existing = editId ? Store.finances.getInvestments().find(x => x.id === editId) : null;
    const base = existing ? this._investValue(existing).value : (parseFloat(document.getElementById('inv-amount')?.value) || 0);
    const rate = parseFloat(document.getElementById('inv-rate')?.value) || 0;
    const monthly = parseFloat(document.getElementById('inv-monthly')?.value) || 0;
    const target = parseFloat(document.getElementById('inv-target')?.value) || 0;
    const mRate = Math.pow(1 + rate / 100, 1 / 12) - 1;
    let v = base, invested = base;
    for (let m = 0; m < 12; m++) { v = v * (1 + mRate) + monthly; invested += monthly; }
    let eta = '—';
    if (target > 0) {
      let x = base, months = 0;
      while (x < target && months < 600 && (monthly > 0 || mRate > 0) && x + monthly > 0) { x = x * (1 + mRate) + monthly; months++; }
      if (x >= target) eta = months <= 0 ? 'Já atingida' : months < 12 ? `${months} meses` : `${(months / 12).toFixed(1).replace('.', ',')} anos`;
    }
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set('inv-proj-total', Utils.formatCurrency(v));
    set('inv-proj-profit', '+' + Utils.formatCurrency(v - invested));
    set('inv-proj-month', Utils.formatCurrency(base * mRate));
    set('inv-proj-eta', eta);
  },

  saveInvestment() {
    const editId = document.getElementById('inv-edit-id').value;
    const name = (document.getElementById('inv-name').value || '').trim();
    const amount = parseFloat(document.getElementById('inv-amount').value) || 0;
    if (!name) { Utils.toast('Dê um nome ao investimento.', 'warning'); return; }
    if (!editId && amount <= 0) { Utils.toast('Informe quanto vai investir.', 'warning'); return; }
    const date = document.getElementById('inv-date').value || Utils.today();
    const existing = editId ? Store.finances.getInvestments().find(x => x.id === editId) : null;
    Store.finances.saveInvestment({
      id: editId || undefined,
      name,
      type: document.getElementById('inv-type').value || 'cdb',
      institution: (document.getElementById('inv-institution').value || '').trim(),
      rate: parseFloat(document.getElementById('inv-rate').value) || 0,
      target: parseFloat(document.getElementById('inv-target').value) || 0,
      monthly: parseFloat(document.getElementById('inv-monthly').value) || 0,
      startDate: existing ? existing.startDate : date,
      movements: existing ? existing.movements : [{ type: 'aporte', amount, date }]
    });
    this.closeInvestModal();
    Utils.toast(editId ? 'Investimento atualizado!' : 'Investimento registrado!', 'success');
    App.renderCurrentPage();
  },

  deleteInvestment(id) {
    Utils.confirm('Excluir este investimento e seu histórico?', () => {
      Store.finances.deleteInvestment(id);
      App.renderCurrentPage();
    });
  },

  setMoveType(type) {
    document.getElementById('inv-move-type').value = type;
    document.getElementById('inv-move-title').textContent = type === 'saque' ? 'Registrar Saque' : 'Novo Aporte';
    document.getElementById('inv-move-btn-aporte').className = `kh-seg-btn ${type === 'aporte' ? 'active-income' : ''}`;
    document.getElementById('inv-move-btn-saque').className = `kh-seg-btn ${type === 'saque' ? 'active-expense' : ''}`;
  },

  openMovement(id, type) {
    document.getElementById('inv-move-id').value = id;
    document.getElementById('inv-move-amount').value = '';
    this._setDateField('inv-move-date', Utils.today());
    this.setMoveType(type);
    document.getElementById('invest-move-modal').classList.add('active');
  },

  saveMovement() {
    const id = document.getElementById('inv-move-id').value;
    const amount = parseFloat(document.getElementById('inv-move-amount').value) || 0;
    if (amount <= 0) { Utils.toast('Informe o valor.', 'warning'); return; }
    const inv = Store.finances.getInvestments().find(x => x.id === id);
    if (!inv) return;
    const movements = [...(inv.movements || []), { type: document.getElementById('inv-move-type').value, amount, date: document.getElementById('inv-move-date').value || Utils.today() }];
    Store.finances.saveInvestment({ id, movements });
    document.getElementById('invest-move-modal').classList.remove('active');
    Utils.toast('Movimentação registrada!', 'success');
    App.renderCurrentPage();
  },

  _renderInvestCharts() {
    const s = this._investSummary();
    if (s.list.length === 0) return;
    const flow = document.getElementById('invest-flow-chart');
    if (flow) {
      const months = [];
      const now = new Date();
      for (let k = 5; k >= 0; k--) {
        const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
        months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
      const all = s.list.flatMap(i => i.movements || []);
      const dep = months.map(m => all.filter(x => x.type !== 'saque' && (x.date || '').startsWith(m)).reduce((a, x) => a + x.amount, 0));
      const wd = months.map(m => all.filter(x => x.type === 'saque' && (x.date || '').startsWith(m)).reduce((a, x) => a + x.amount, 0));
      if (window._invFlowChart) window._invFlowChart.destroy();
      window._invFlowChart = new Chart(flow, {
        type: 'bar',
        data: {
          labels: months.map(m => Utils.months[parseInt(m.split('-')[1], 10) - 1]),
          datasets: [
            { label: 'Aportes', data: dep, backgroundColor: '#34d399', borderRadius: 6 },
            { label: 'Saques', data: wd, backgroundColor: '#f87171', borderRadius: 6 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#e2e8f0', usePointStyle: true } } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', callback: v => 'R$' + v } }
          }
        }
      });
    }
    const alloc = document.getElementById('invest-alloc-chart');
    if (alloc) {
      const byType = {};
      s.list.forEach(i => { byType[i.type] = (byType[i.type] || 0) + i._current; });
      const keys = Object.keys(byType);
      if (window._invAllocChart) window._invAllocChart.destroy();
      window._invAllocChart = new Chart(alloc, {
        type: 'doughnut',
        data: {
          labels: keys.map(k => this._investType(k).label),
          datasets: [{ data: keys.map(k => Math.round(byType[k] * 100) / 100), backgroundColor: keys.map(k => this._investType(k).color), borderWidth: 0 }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '66%',
          plugins: { legend: { position: 'right', labels: { color: '#cbd5e1', usePointStyle: true, font: { size: 11 } } } }
        }
      });
    }
  },

  toggleLoanPaid(id, reopenBorrowerKey = null) {
    const loan = Store.finances.getLoans().find(l => l.id === id);
    if (!loan) return;
    Store.finances.saveLoan({ id: loan.id, paid: !loan.paid });
    App.renderCurrentPage();
    if (reopenBorrowerKey) setTimeout(() => this.openBorrowerHistory(reopenBorrowerKey), 20);
  },

  deleteLoan(id, reopenBorrowerKey = null) {
    Utils.confirm('Remover este empréstimo?', () => {
      Store.finances.deleteLoan(id);
      App.renderCurrentPage();
      if (reopenBorrowerKey) setTimeout(() => this.openBorrowerHistory(reopenBorrowerKey), 20);
    });
  },

  _renderBalanceGrowthChart() {
    const canvas = document.getElementById('finance-balance-growth-chart');
    if (!canvas) return;
    const allTx = Store.finances.getTransactions();
    const bal = this._computeBalanceSeries(allTx);
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 160);
    grad.addColorStop(0, 'rgba(168, 85, 247, 0.34)');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0.0)');

    if (window._finBalGrowthChart) window._finBalGrowthChart.destroy();
    window._finBalGrowthChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: bal.months.map(m => m.label),
        datasets: [{
          label: 'Saldo',
          data: bal.series,
          borderColor: '#e9d5ff',
          backgroundColor: grad,
          fill: true,
          tension: 0.42,
          borderWidth: 2.5,
          pointRadius: bal.series.map((_, idx) => idx === bal.series.length - 1 ? 5 : 2),
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#a855f7',
          pointBorderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 240 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(15, 16, 32, 0.96)',
            borderColor: 'rgba(168,85,247,0.35)',
            borderWidth: 1,
            padding: 10,
            callbacks: { label: c => Utils.formatCurrency(c.parsed.y) }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8', font: { size: 10, weight: '600' } } },
          y: { display: false }
        }
      }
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
          { label: 'Despesas', data: expenseData, borderColor: '#f87171', backgroundColor: 'rgba(248, 113, 113, 0.14)', fill: true, tension: 0.35, borderWidth: 2.5, pointRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 240 },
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
    const groups = this._groupLoansByBorrower(Store.finances.getLoans()).slice(0, 8);
    if (groups.length === 0) return;

    if (window._finLoansChart) window._finLoansChart.destroy();
    window._finLoansChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: groups.map(g => g.name.split(' ').slice(0, 2).join(' ')),
        datasets: [
          { label: 'Emprestado', data: groups.map(g => Math.round(g.totalPrincipal * 100) / 100), backgroundColor: 'rgba(148, 163, 184, 0.45)', borderRadius: 6 },
          { label: 'Faturamento', data: groups.map(g => Math.round(g.totalReturn * 100) / 100), backgroundColor: '#a855f7', borderRadius: 6 },
          { label: 'Lucro', data: groups.map(g => Math.round(g.totalProfit * 100) / 100), backgroundColor: '#34d399', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        animation: { duration: 220 },
        plugins: { legend: { labels: { color: '#e2e8f0', usePointStyle: true } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
          y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', callback: v => 'R$' + v } }
        }
      }
    });
  }
};
