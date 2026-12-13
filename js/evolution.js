/* ============================================
   KORHAVEN — Evolution / Personal Growth Module
   ============================================ */

const Evolution = {
  _view: 'overview', // overview, journal, books, mood
  _bookFilter: 'all', // all, unread, reading, done
  _bookTempCover: '',
  _bookModalStatus: 'unread',
  _activeBookId: null,

  render() {
    const entries = Store.journal.getAll();
    const sorted = [...entries].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Evolução Pessoal</h1>
            <p class="page-subtitle">Reflexões, aprendizados e crescimento contínuo</p>
          </div>
          <div class="page-header-right">
            <div class="tabs">
              <div class="tab-item ${this._view === 'overview' ? 'active' : ''}" onclick="Evolution.setView('overview')">Evolução</div>
              <div class="tab-item ${this._view === 'journal' ? 'active' : ''}" onclick="Evolution.setView('journal')">Diário</div>
              <div class="tab-item ${this._view === 'mood' ? 'active' : ''}" onclick="Evolution.setView('mood')">Humor</div>
              <div class="tab-item ${this._view === 'books' ? 'active' : ''}" onclick="Evolution.setView('books')">Livros</div>
            </div>
            ${(this._view === 'journal' || this._view === 'overview') ? `
              <button class="btn btn-primary" onclick="Evolution.openModal()">
                ${Utils.icon('plus')} Nova Entrada
              </button>
            ` : ''}
          </div>
        </div>

        ${this._view === 'overview' ? this._renderLifeBalanceOverview(entries) : ''}
        ${this._view === 'journal' ? this._renderJournal(sorted) : ''}
        ${this._view === 'mood' ? this._renderMoodTracker(entries) : ''}
        ${this._view === 'books' ? this._renderBooks() : ''}
      </div>
      <!-- Journal Modal -->
      <div class="modal-overlay" id="journal-modal">
        <div class="modal" style="max-width:640px;">
          <div class="modal-header">
            <h3 class="modal-title">Nova Entrada no Diário</h3>
            <button class="modal-close" onclick="Evolution.closeModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Data</label>
              <input type="date" class="form-input" id="journal-date" value="${Utils.today()}">
            </div>
            <div class="form-group">
              <label class="form-label">Como você está se sentindo?</label>
              <div class="mood-tracker" id="journal-mood">
                ${['😢', '😟', '😐', '🙂', '😊'].map((emoji, i) => `
                  <button class="mood-btn" data-mood="${i + 1}" onclick="Evolution.selectMood(this)">${emoji}</button>
                `).join('')}
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" style="display: flex; justify-content: space-between; align-items: center;">
                  <span>Energia</span>
                  <span id="journal-energy-val" style="color: var(--accent-hover); font-weight: 700;">3/5</span>
                </label>
                <input type="range" id="journal-energy" min="1" max="5" value="3" oninput="document.getElementById('journal-energy-val').textContent=this.value+'/5'">
              </div>
              <div class="form-group">
                <label class="form-label" style="display: flex; justify-content: space-between; align-items: center;">
                  <span>Estresse</span>
                  <span id="journal-stress-val" style="color: var(--accent-hover); font-weight: 700;">3/5</span>
                </label>
                <input type="range" id="journal-stress" min="1" max="5" value="3" oninput="document.getElementById('journal-stress-val').textContent=this.value+'/5'">
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Gratidão</label>
              <textarea class="form-input" id="journal-gratitude" rows="2" placeholder="Pelo que você é grato hoje?"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Reflexões & Aprendizados</label>
              <textarea class="form-input" id="journal-text" rows="4" placeholder="Escreva livremente..."></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Evolution.closeModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Evolution.saveJournal()">Salvar</button>
          </div>
        </div>
      </div>

      <!-- Book Modal -->
      <div class="modal-overlay" id="book-modal">
        <div class="modal" style="max-width: 540px;">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              </span>
              <h3 class="modal-title">Adicionar Livro</h3>
            </div>
            <button class="modal-close" onclick="Evolution.closeBookModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <div class="kh-book-modal-top">
              <div class="kh-book-cover-pick" id="book-cover-preview" onclick="document.getElementById('book-cover-file').click()" title="Escolher capa do livro">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                <span>Capa do livro</span>
              </div>
              <input type="file" id="book-cover-file" accept="image/*" style="display:none;" onchange="Evolution.handleBookCoverFile(event)">
              <div style="flex:1;display:flex;flex-direction:column;gap:10px;min-width:0;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Título do Livro *</label>
                  <input type="text" class="form-input" id="book-title" placeholder="Ex: Hábitos Atômicos">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label">Autor</label>
                  <input type="text" class="form-input" id="book-author" placeholder="Ex: James Clear">
                </div>
              </div>
            </div>

            <div class="form-group" style="margin-top:12px;">
              <label class="form-label">Link da Capa (opcional)</label>
              <input type="url" class="form-input" id="book-cover-url" placeholder="https://... (ou clique na capa acima para enviar foto)" oninput="Evolution.handleBookCoverUrl(this.value)">
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Total de Páginas</label>
                <input type="number" class="form-input" id="book-total-pages" placeholder="Ex: 320" min="1">
              </div>
              <div class="form-group">
                <label class="form-label">Link WeLib / Leitura (opcional)</label>
                <input type="url" class="form-input" id="book-welib-url" placeholder="https://welib.org/...">
              </div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Estado do Livro</label>
              <input type="hidden" id="book-status" value="unread">
              <div class="kh-book-status-picker">
                <button type="button" class="kh-book-status-opt st-unread active" data-st="unread" onclick="Evolution.setBookModalStatus('unread')">
                  <span class="kh-st-dot"></span>
                  <span>Não lido</span>
                </button>
                <button type="button" class="kh-book-status-opt st-reading" data-st="reading" onclick="Evolution.setBookModalStatus('reading')">
                  <span class="kh-st-dot"></span>
                  <span>Lendo</span>
                </button>
                <button type="button" class="kh-book-status-opt st-done" data-st="done" onclick="Evolution.setBookModalStatus('done')">
                  <span class="kh-st-dot"></span>
                  <span>Concluído</span>
                </button>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Evolution.closeBookModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Evolution.saveBook()">Salvar Livro</button>
          </div>
        </div>
      </div>

      <!-- Book Detail Modal -->
      <div class="modal-overlay" id="book-detail-modal">
        <div class="modal" style="max-width: 640px;" id="book-details-pane"></div>
      </div>

      <!-- Reading Session Modal -->
      <div class="modal-overlay" id="reading-session-modal">
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">Registrar Leitura</h3>
            <button class="modal-close" onclick="Evolution.closeReadingSessionModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="reading-session-book-id">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Data</label>
                <input type="date" class="form-input" id="reading-session-date" value="${Utils.today()}">
              </div>
              <div class="form-group">
                <label class="form-label">Páginas Lidas Hoje *</label>
                <input type="number" class="form-input" id="reading-session-pages" placeholder="Ex: 15" min="1">
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Anotações / Reflexões</label>
              <textarea class="form-input" id="reading-session-notes" rows="4" placeholder="O que você aprendeu com a leitura de hoje?"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Evolution.closeReadingSessionModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Evolution.saveReadingSession()">Salvar Sessão</button>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {
    this._renderWellnessCharts();
    if (this._view === 'mood') {
      this._renderMoodChart();
    }
  },

  _renderJournal(entries) {
    if (entries.length === 0) {
      return `
        <div class="card">
          <div class="empty-state">
            <img src="assets/journal_icon.jpg" class="empty-state-img" alt="Journal">
            <h3 class="empty-state-title">Seu diário está vazio</h3>
            <p class="empty-state-text">Comece a registrar reflexões, gratidão e aprendizados diários.</p>
            <button class="btn btn-primary" onclick="Evolution.openModal()">
              ${Utils.icon('plus')} Primeira Entrada
            </button>
          </div>
        </div>
      `;
    }

    const moods = ['', '😢', '😟', '😐', '🙂', '😊'];

    return `
      <div class="stagger">
        ${entries.map(e => `
          <div class="journal-entry card-degrade-escuro">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div class="journal-entry-date" style="display:flex;align-items:center;gap:6px;">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--accent)" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                ${Utils.formatDate(e.date || e.createdAt, 'long')}
              </div>
              <button class="btn btn-icon btn-ghost sm" onclick="Evolution.deleteEntry('${e.id}')">
                ${Utils.icons.trash}
              </button>
            </div>
            ${e.gratitude ? `
              <div class="card-degrade-azul" style="margin-bottom:var(--space-3);padding:var(--space-3);border-radius:var(--radius-md);">
                <span style="font-size:var(--font-xs);color:#ffffff;font-weight:var(--fw-semibold);text-transform:uppercase;letter-spacing:var(--ls-wider);">Gratidão</span>
                <p style="font-size:var(--font-sm);color:var(--text-secondary);margin-top:4px;">${e.gratitude}</p>
              </div>
            ` : ''}
            <div class="journal-entry-text">${e.text || ''}</div>
            ${e.energy || e.stress ? `
              <div style="display:flex;gap:var(--space-4);margin-top:var(--space-3);">
                ${e.energy ? `<span class="badge badge-ghost">⚡ Energia: ${e.energy}/5</span>` : ''}
                ${e.stress ? `<span class="badge badge-ghost">😤 Estresse: ${e.stress}/5</span>` : ''}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `;
  },

  _renderMoodTracker(entries) {
    return `
      <div class="card card-degrade-azul" style="margin-bottom:var(--space-8);">
        <div class="card-header">
          <h3 class="card-title">Humor ao Longo do Tempo</h3>
        </div>
        <div class="chart-container lg">
          <canvas id="mood-chart"></canvas>
        </div>
      </div>
    `;
  },

  _bookStatusMeta(status) {
    if (status === 'done') return { key: 'done', label: 'Concluído', cls: 'st-done', color: '#10b981' };
    if (status === 'reading') return { key: 'reading', label: 'Lendo', cls: 'st-reading', color: '#a855f7' };
    return { key: 'unread', label: 'Não lido', cls: 'st-unread', color: '#f59e0b' };
  },

  _welibSearchUrl(book) {
    if (book && book.welibUrl && book.welibUrl.trim()) return book.welibUrl.trim();
    const q = encodeURIComponent(((book && book.title) || '') + (book && book.author ? ' ' + book.author : ''));
    return q ? `https://welib.org/search?q=${q}` : 'https://welib.org';
  },

  setBookFilter(filter) {
    this._bookFilter = filter;
    App.renderCurrentPage();
  },

  _renderBooks() {
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const norm = (b) => b.status === 'done' ? 'done' : (b.status === 'reading' ? 'reading' : 'unread');
    const counts = {
      all: books.length,
      unread: books.filter(b => norm(b) === 'unread').length,
      reading: books.filter(b => norm(b) === 'reading').length,
      done: books.filter(b => norm(b) === 'done').length
    };
    const filtered = this._bookFilter === 'all' ? books : books.filter(b => norm(b) === this._bookFilter);

    return `
      <div class="kh-library-wrap animate-fadeIn">
        <div class="kh-library-header">
          <div class="kh-library-filters">
            <button type="button" class="kh-lib-pill ${this._bookFilter === 'all' ? 'active' : ''}" onclick="Evolution.setBookFilter('all')">
              Todos <span class="kh-lib-cnt">${counts.all}</span>
            </button>
            <button type="button" class="kh-lib-pill st-unread ${this._bookFilter === 'unread' ? 'active' : ''}" onclick="Evolution.setBookFilter('unread')">
              <span class="kh-st-dot"></span> Não lido <span class="kh-lib-cnt">${counts.unread}</span>
            </button>
            <button type="button" class="kh-lib-pill st-reading ${this._bookFilter === 'reading' ? 'active' : ''}" onclick="Evolution.setBookFilter('reading')">
              <span class="kh-st-dot"></span> Lendo <span class="kh-lib-cnt">${counts.reading}</span>
            </button>
            <button type="button" class="kh-lib-pill st-done ${this._bookFilter === 'done' ? 'active' : ''}" onclick="Evolution.setBookFilter('done')">
              <span class="kh-st-dot"></span> Concluído <span class="kh-lib-cnt">${counts.done}</span>
            </button>
          </div>
          <div class="kh-library-actions">
            <a href="https://welib.org" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm kh-welib-btn" title="Abrir biblioteca online WeLib">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              WeLib
            </a>
            <button class="btn btn-primary btn-sm" onclick="Evolution.openBookModal()">
              ${Utils.icon('plus')} Novo Livro
            </button>
          </div>
        </div>

        ${filtered.length > 0 ? `
          <div class="kh-book-grid stagger">
            ${filtered.map(b => {
              const st = this._bookStatusMeta(norm(b));
              const totalRead = (b.sessions || []).reduce((s, x) => s + (x.pages || 0), 0) + (b.pagesRead || 0);
              const pct = b.totalPages ? Math.min(100, Math.round((totalRead / b.totalPages) * 100)) : (st.key === 'done' ? 100 : (st.key === 'reading' ? 25 : 0));
              const welibHref = this._welibSearchUrl(b);
              return `
                <article class="kh-book-card ${st.cls}" onclick="Evolution.viewBook('${b.id}')">
                  <div class="kh-book-cover">
                    ${b.cover ? `<img src="${b.cover}" alt="${b.title}" loading="lazy">` : `
                      <div class="kh-book-cover-fallback">
                        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                        <span>${(b.title || 'Livro').slice(0, 32)}</span>
                      </div>
                    `}
                    <span class="kh-book-badge ${st.cls}">
                      <span class="kh-st-dot"></span> ${st.label}
                    </span>
                  </div>
                  <div class="kh-book-body">
                    <div class="kh-book-title">${b.title}</div>
                    <div class="kh-book-author">${b.author || 'Autor não informado'}</div>
                    <div class="kh-book-prog">
                      <div class="progress-bar" style="height:5px;">
                        <div class="progress-bar-fill" style="width:${pct}%;background:${st.color};"></div>
                      </div>
                      <span>${b.totalPages ? `${totalRead}/${b.totalPages} pág` : `${pct}%`}</span>
                    </div>
                    <div class="kh-book-foot" onclick="event.stopPropagation()">
                      <a href="${welibHref}" target="_blank" rel="noopener noreferrer" class="kh-book-welib-link" title="Ler ou buscar no WeLib">
                        WeLib ↗
                      </a>
                      <div style="display:flex;gap:4px;">
                        <button type="button" class="btn btn-icon btn-ghost sm" onclick="Evolution.openBookModal('${b.id}')" title="Editar">${Utils.icons.edit}</button>
                        <button type="button" class="btn btn-icon btn-ghost sm" onclick="Evolution.deleteBook('${b.id}')" title="Excluir">${Utils.icons.trash}</button>
                      </div>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="kh-hero-panel" style="padding: 40px 20px; text-align: center;">
            <div class="kh-squircle violet" style="width:52px;height:52px;margin:0 auto 14px;">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            </div>
            <h3 style="font-size:1.05rem;font-weight:700;color:#fff;margin-bottom:6px;">
              ${this._bookFilter === 'all' ? 'Sua biblioteca está vazia' : 'Nenhum livro nesta categoria'}
            </h3>
            <p style="font-size:0.84rem;color:var(--text-muted);max-width:380px;margin:0 auto 18px;">
              Cadastre seus livros com capa, acompanhe o progresso entre Não lido, Lendo e Concluído, e acesse rápido pelo WeLib.
            </p>
            <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="Evolution.openBookModal()">${Utils.icon('plus')} Adicionar Livro</button>
              <a href="https://welib.org" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">Explorar WeLib ↗</a>
            </div>
          </div>
        `}
      </div>
    `;
  },

  closeBookDetail() {
    const modal = document.getElementById('book-detail-modal');
    if (modal) modal.classList.remove('active');
    this._activeBookId = null;
  },

  viewBook(id) {
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (!book) return;
    if (!book.sessions) book.sessions = [];
    this._activeBookId = id;

    const normStatus = book.status === 'done' ? 'done' : (book.status === 'reading' ? 'reading' : 'unread');
    const st = this._bookStatusMeta(normStatus);
    const totalPagesRead = book.sessions.reduce((sum, s) => sum + (s.pages || 0), 0) + (book.pagesRead || 0);
    const pct = book.totalPages ? Math.min(100, Math.round((totalPagesRead / book.totalPages) * 100)) : (normStatus === 'done' ? 100 : (normStatus === 'reading' ? 25 : 0));
    const welibHref = this._welibSearchUrl(book);

    const pane = document.getElementById('book-details-pane');
    const modal = document.getElementById('book-detail-modal');
    if (!pane || !modal) return;

    pane.innerHTML = `
      <div class="modal-header">
        <div class="kh-modal-title-wrap">
          <span class="kh-book-badge ${st.cls}" style="position:static;"><span class="kh-st-dot"></span> ${st.label}</span>
          <h3 class="modal-title" style="font-size:1rem;">${book.title}</h3>
        </div>
        <button class="modal-close" onclick="Evolution.closeBookDetail()">${Utils.icons.x}</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:18px;">
        <div class="kh-book-detail-hero">
          <div class="kh-book-detail-cover">
            ${book.cover ? `<img src="${book.cover}" alt="${book.title}">` : `
              <div class="kh-book-cover-fallback">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              </div>
            `}
          </div>
          <div style="flex:1;min-width:0;">
            <h2 style="font-size:1.25rem;font-weight:800;color:#fff;line-height:1.25;">${book.title}</h2>
            <p style="font-size:0.86rem;color:var(--accent-hover);margin-top:4px;">${book.author || 'Autor não informado'}</p>
            <div style="margin-top:12px;">
              <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;">
                <span>Progresso</span>
                <strong style="color:#fff;">${book.totalPages ? `${totalPagesRead} / ${book.totalPages} páginas (${pct}%)` : `${pct}%`}</strong>
              </div>
              <div class="progress-bar" style="height:7px;">
                <div class="progress-bar-fill" style="width:${pct}%;background:${st.color};"></div>
              </div>
            </div>
            <div class="kh-book-status-picker" style="margin-top:14px;">
              <button type="button" class="kh-book-status-opt st-unread ${normStatus === 'unread' ? 'active' : ''}" onclick="Evolution.setBookStatus('${book.id}','unread')"><span class="kh-st-dot"></span><span>Não lido</span></button>
              <button type="button" class="kh-book-status-opt st-reading ${normStatus === 'reading' ? 'active' : ''}" onclick="Evolution.setBookStatus('${book.id}','reading')"><span class="kh-st-dot"></span><span>Lendo</span></button>
              <button type="button" class="kh-book-status-opt st-done ${normStatus === 'done' ? 'active' : ''}" onclick="Evolution.setBookStatus('${book.id}','done')"><span class="kh-st-dot"></span><span>Concluído</span></button>
            </div>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
              <a href="${welibHref}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Ler / Buscar no WeLib ↗</a>
              <button type="button" class="btn btn-primary btn-sm" onclick="Evolution.openReadingSessionModal('${book.id}')">+ Registrar Leitura</button>
            </div>
          </div>
        </div>

        <div>
          <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;margin-bottom:10px;">Diário de Leitura</div>
          <div style="display:flex;flex-direction:column;gap:10px;max-height:240px;overflow-y:auto;">
            ${book.sessions.length > 0 ? [...book.sessions].reverse().map(s => `
              <div style="background:rgba(255,255,255,0.03);border:1px solid var(--border);padding:12px;border-radius:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <span style="font-size:0.8rem;color:var(--accent-hover);font-weight:600;">${Utils.formatDate(s.date)}</span>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span class="badge badge-ghost">${s.pages} páginas</span>
                    <button class="btn btn-icon btn-ghost sm" style="color:var(--danger);" onclick="Evolution.deleteReadingSession('${book.id}', '${s.id}')" title="Excluir">${Utils.icons.trash}</button>
                  </div>
                </div>
                ${s.notes ? `<p style="color:var(--text-secondary);font-size:0.86rem;line-height:1.5;white-space:pre-wrap;">${s.notes}</p>` : '<p style="color:var(--text-dim);font-size:0.8rem;font-style:italic;">Sem anotações.</p>'}
              </div>
            `).join('') : `<p style="font-size:0.84rem;color:var(--text-muted);">Nenhuma sessão registrada ainda. Clique em "+ Registrar Leitura".</p>`}
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" style="color:var(--danger);margin-right:auto;" onclick="Evolution.closeBookDetail(); Evolution.deleteBook('${book.id}')">Excluir</button>
        <button class="btn btn-secondary" onclick="Evolution.closeBookDetail(); Evolution.openBookModal('${book.id}')">Editar Livro</button>
        <button class="btn btn-primary" onclick="Evolution.closeBookDetail()">Fechar</button>
      </div>
    `;
    modal.classList.add('active');
  },

  setBookStatus(id, status) {
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (!book) return;
    book.status = status;
    if (status === 'done' && book.totalPages) book.pagesRead = book.totalPages;
    localStorage.setItem('korhaven_books', JSON.stringify(books));
    Utils.toast('Estado do livro atualizado', 'success');
    App.renderCurrentPage();
    setTimeout(() => this.viewBook(id), 20);
  },

  setBookModalStatus(status) {
    this._bookModalStatus = status;
    const inp = document.getElementById('book-status');
    if (inp) inp.value = status;
    document.querySelectorAll('#book-modal .kh-book-status-opt').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.st === status);
    });
  },

  _renderBookCoverPreview(src) {
    const box = document.getElementById('book-cover-preview');
    if (!box) return;
    if (src) {
      box.innerHTML = `<img src="${src}" alt="Capa">`;
      box.classList.add('has-img');
    } else {
      box.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg><span>Capa do livro</span>`;
      box.classList.remove('has-img');
    }
  },

  handleBookCoverFile(ev) {
    const file = ev.target && ev.target.files && ev.target.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 480, maxH = 720;
        let w = img.width, h = img.height;
        if (w > maxW || h > maxH) {
          const r = Math.min(maxW / w, maxH / h);
          w = Math.round(w * r);
          h = Math.round(h * r);
        }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        this._bookTempCover = c.toDataURL('image/jpeg', 0.82);
        this._renderBookCoverPreview(this._bookTempCover);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  handleBookCoverUrl(url) {
    const clean = (url || '').trim();
    this._bookTempCover = clean;
    this._renderBookCoverPreview(clean);
  },

  setView(view) {
    this._view = view;
    App.renderCurrentPage();
  },

  openModal() {
    document.getElementById('journal-modal').classList.add('active');
  },

  closeModal() {
    document.getElementById('journal-modal').classList.remove('active');
  },

  selectMood(btn) {
    document.querySelectorAll('#journal-mood .mood-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
  },

  saveJournal() {
    const text = document.getElementById('journal-text').value.trim();
    const gratitude = document.getElementById('journal-gratitude').value.trim();
    if (!text && !gratitude) { Utils.toast('Escreva algo no diário', 'warning'); return; }

    const selectedMood = document.querySelector('#journal-mood .mood-btn.selected');

    Store.journal.save({
      date: document.getElementById('journal-date').value,
      text,
      gratitude,
      mood: selectedMood ? parseInt(selectedMood.dataset.mood) : null,
      energy: parseInt(document.getElementById('journal-energy').value),
      stress: parseInt(document.getElementById('journal-stress').value)
    });

    this.closeModal();
    Utils.toast('Entrada salva! 📖', 'success');
    App.renderCurrentPage();
  },

  deleteEntry(id) {
    Utils.confirm('Excluir esta entrada?', () => {
      Store.journal.delete(id);
      Utils.toast('Entrada removida', 'danger');
      App.renderCurrentPage();
    });
  },

  _editingBookId: null,

  addBook() {
    this.openBookModal();
  },

  openBookModal(id = null) {
    this._editingBookId = id;
    this._bookTempCover = '';
    if (id) {
      const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
      const book = books.find(b => b.id === id);
      if (book) {
        document.getElementById('book-title').value = book.title;
        document.getElementById('book-author').value = book.author || '';
        document.getElementById('book-total-pages').value = book.totalPages || '';
        document.getElementById('book-welib-url').value = book.welibUrl || '';
        this._bookTempCover = book.cover || '';
        document.getElementById('book-cover-url').value = (book.cover && !book.cover.startsWith('data:')) ? book.cover : '';
        this._renderBookCoverPreview(this._bookTempCover);
        this.setBookModalStatus(book.status === 'done' ? 'done' : (book.status === 'reading' ? 'reading' : 'unread'));
        document.querySelector('#book-modal .modal-title').textContent = 'Editar Livro';
      }
    } else {
      document.getElementById('book-title').value = '';
      document.getElementById('book-author').value = '';
      document.getElementById('book-total-pages').value = '';
      document.getElementById('book-welib-url').value = '';
      document.getElementById('book-cover-url').value = '';
      this._renderBookCoverPreview('');
      this.setBookModalStatus('unread');
      document.querySelector('#book-modal .modal-title').textContent = 'Adicionar Livro';
    }
    document.getElementById('book-modal').classList.add('active');
  },

  closeBookModal() {
    document.getElementById('book-modal').classList.remove('active');
    this._editingBookId = null;
  },

  saveBook() {
    try {
      const titleEl = document.getElementById('book-title');
      if (!titleEl) { Utils.toast('Erro: campo de título não encontrado', 'danger'); return; }

      const title = titleEl.value.trim();
      if (!title) { Utils.toast('Preencha o título do livro', 'warning'); return; }

      const author = document.getElementById('book-author').value.trim();
      const status = document.getElementById('book-status').value || 'unread';
      const totalPages = parseInt(document.getElementById('book-total-pages').value) || null;
      const welibUrl = (document.getElementById('book-welib-url')?.value || '').trim();
      const cover = this._bookTempCover || (document.getElementById('book-cover-url')?.value || '').trim();

      let books = [];
      try {
        books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
      } catch (e) {
        books = [];
      }

      const editId = Evolution._editingBookId;
      if (editId) {
        const book = books.find(b => b.id === editId);
        if (book) {
          book.title = title;
          book.author = author;
          book.status = status;
          book.totalPages = totalPages;
          book.cover = cover;
          book.welibUrl = welibUrl;
        }
        Utils.toast('Livro atualizado', 'success');
      } else {
        books.push({
          id: Date.now().toString(36) + Math.random().toString(36).substring(2),
          title,
          author,
          status,
          totalPages,
          cover,
          welibUrl,
          sessions: [],
          pagesRead: 0,
          createdAt: new Date().toISOString()
        });
        Utils.toast('Livro adicionado à biblioteca', 'success');
      }

      localStorage.setItem('korhaven_books', JSON.stringify(books));

      Evolution.closeBookModal();
      App.renderCurrentPage();
      if (editId) {
        setTimeout(() => Evolution.viewBook(editId), 20);
      }
    } catch (err) {
      console.error(err);
      Utils.toast('Erro ao salvar: ' + err.message, 'danger');
    }
  },

  openReadingSessionModal(bookId) {
    document.getElementById('reading-session-book-id').value = bookId;
    document.getElementById('reading-session-date').value = Utils.today();
    document.getElementById('reading-session-pages').value = '';
    document.getElementById('reading-session-notes').value = '';
    document.getElementById('reading-session-modal').classList.add('active');
  },

  closeReadingSessionModal() {
    document.getElementById('reading-session-modal').classList.remove('active');
  },

  saveReadingSession() {
    const bookId = document.getElementById('reading-session-book-id').value;
    const date = document.getElementById('reading-session-date').value;
    const pages = parseInt(document.getElementById('reading-session-pages').value);
    const notes = document.getElementById('reading-session-notes').value.trim();

    if (isNaN(pages) || pages <= 0) {
      Utils.toast('Informe a quantidade de páginas lidas hoje.', 'warning');
      return;
    }

    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === bookId);

    if (book) {
      if (!book.sessions) book.sessions = [];
      book.sessions.push({
        id: Date.now().toString(36),
        date,
        pages,
        notes
      });

      // Auto complete if total pages exceeded
      const totalPagesRead = book.sessions.reduce((sum, s) => sum + (s.pages || 0), 0) + (book.pagesRead || 0);
      if (book.totalPages && totalPagesRead >= book.totalPages) {
        book.status = 'done';
        Utils.toast('Parabéns! Você concluiu este livro! 🎉', 'success');
      } else {
        Utils.toast('Sessão de leitura registrada! 📖', 'success');
      }

      localStorage.setItem('korhaven_books', JSON.stringify(books));
    }

    this.closeReadingSessionModal();
    App.renderCurrentPage();
    setTimeout(() => this.viewBook(bookId), 0);
  },

  deleteReadingSession(bookId, sessionId) {
    Utils.confirm('Excluir este registro de leitura?', () => {
      const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
      const book = books.find(b => b.id === bookId);
      if (book && book.sessions) {
        book.sessions = book.sessions.filter(s => s.id !== sessionId);
        localStorage.setItem('korhaven_books', JSON.stringify(books));
        Utils.toast('Registro excluído', 'danger');
        App.renderCurrentPage();
        setTimeout(() => this.viewBook(bookId), 0);
      }
    });
  },

  deleteBook(id) {
    Utils.confirm('Excluir este livro?', () => {
      const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]').filter(b => b.id !== id);
      localStorage.setItem('korhaven_books', JSON.stringify(books));
      Utils.toast('Livro removido', 'danger');
      App.renderCurrentPage();
    });
  },

  updateBookProgress(id) {
    const input = document.getElementById(`book-progress-input-${id}`);
    if (!input) return;
    const pages = parseInt(input.value) || 0;
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (book) {
      book.pagesRead = Math.min(pages, book.totalPages || pages);
      if (book.pagesRead === book.totalPages && book.totalPages > 0) {
        book.status = 'done';
      }
      localStorage.setItem('korhaven_books', JSON.stringify(books));
      Utils.toast('Progresso atualizado!', 'success');
      App.renderCurrentPage();
      setTimeout(() => this.viewBook(id), 0);
    }
  },

  saveBookNotes(id) {
    const textarea = document.getElementById(`book-notes-input-${id}`);
    if (!textarea) return;
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (book) {
      book.notes = textarea.value;
      localStorage.setItem('korhaven_books', JSON.stringify(books));
      Utils.toast('Anotações salvas!', 'success');
    }
  },

  markBookDone(id) {
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (book) {
      book.status = 'done';
      if (book.totalPages) book.pagesRead = book.totalPages;
      localStorage.setItem('korhaven_books', JSON.stringify(books));
      Utils.toast('Livro concluído! 🎉', 'success');
      App.renderCurrentPage();
      setTimeout(() => this.viewBook(id), 0);
    }
  },

  markBookReading(id) {
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const book = books.find(b => b.id === id);
    if (book) {
      book.status = 'reading';
      localStorage.setItem('korhaven_books', JSON.stringify(books));
      Utils.toast('Status atualizado!', 'info');
      App.renderCurrentPage();
      setTimeout(() => this.viewBook(id), 0);
    }
  },

  _renderMoodChart() {
    const canvas = document.getElementById('mood-chart');
    if (!canvas) return;

    const moodData = Store.journal.getMoodHistory().slice(-30);

    if (moodData.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = "14px 'Remixa', 'Philosopher', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados de humor. Registre entradas no diário!', canvas.width / 2, canvas.height / 2);
      return;
    }

    if (window._moodChart) window._moodChart.destroy();
    window._moodChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: moodData.map(m => Utils.formatDate(m.date)),
        datasets: [
          {
            label: 'Humor',
            data: moodData.map(m => Number(m.mood) || 3),
            borderColor: '#00B4D8',
            backgroundColor: (context) => {
              const ctx = context.chart.ctx;
              const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height || 300);
              gradient.addColorStop(0, 'rgba(0, 180, 216, 0.4)');
              gradient.addColorStop(1, 'rgba(0, 180, 216, 0.0)');
              return gradient;
            },
            borderWidth: 3,
            tension: 0.4,
            fill: true,
            spanGaps: true,
            order: 3,
            pointRadius: 6,
            pointBackgroundColor: '#03045E',
            pointBorderColor: '#00B4D8',
            pointBorderWidth: 3,
            pointHoverRadius: 8
          },
          {
            label: 'Energia',
            data: moodData.map(m => Number(m.energy) || 3),
            borderColor: '#48CAE4',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.4,
            spanGaps: true,
            borderDash: [5, 5],
            order: 1,
            pointRadius: 6,
            pointBackgroundColor: '#03045E',
            pointBorderColor: '#48CAE4',
            pointBorderWidth: 3,
            pointHoverRadius: 8
          },
          {
            label: 'Estresse',
            data: moodData.map(m => Number(m.stress) || 3),
            borderColor: '#90E0EF',
            backgroundColor: 'transparent',
            borderWidth: 3,
            tension: 0.4,
            spanGaps: true,
            order: 2,
            pointRadius: 5,
            pointBackgroundColor: '#03045E',
            pointBorderColor: '#90E0EF',
            pointBorderWidth: 2,
            pointHoverRadius: 7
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
          legend: {
            display: true,
            position: 'top',
            labels: { color: '#90E0EF', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 12 }, usePointStyle: true, padding: 20 }
          },
          tooltip: {
            backgroundColor: 'rgba(3, 4, 94, 0.95)',
            titleColor: '#CAF0F8',
            bodyColor: '#90E0EF',
            borderColor: 'rgba(144, 224, 239, 0.2)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}/5`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: 'rgba(255, 255, 255, 0.9)', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, maxRotation: 45 }
          },
          y: {
            min: 0, max: 5,
            grid: { color: 'rgba(144, 224, 239, 0.05)', borderDash: [5, 5] },
            ticks: {
              color: 'rgba(255, 255, 255, 0.9)',
              font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 },
              stepSize: 1,
              padding: 10
            },
            border: { display: false }
          }
        }
      }
    });
  },

  _getLast7DaysKeys() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      days.push({ iso, label: label.charAt(0).toUpperCase() + label.slice(1) });
    }
    return days;
  },

  _computeLifePillars(entries = []) {
    const habits = Store.habits ? Store.habits.getAll() : [];
    const sessions = Store.timer ? Store.timer.getSessions() : [];
    const goals = Store.goals ? Store.goals.getAll() : [];
    const txs = Store.finances ? Store.finances.getTransactions() : [];
    const investments = (Store.finances && Store.finances.getInvestments) ? Store.finances.getInvestments() : [];
    const loans = (Store.finances && Store.finances.getLoans) ? Store.finances.getLoans() : [];
    const notes = Store.notes ? Store.notes.getAll().filter(n => !n.expired) : [];
    const media = Store.media ? Store.media.getAll() : [];
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const today = Utils.today();
    const last7 = this._getLast7DaysKeys();

    // 1. Consistência (100% real: hábitos nos últimos 7 dias + streak real)
    let habit7dRate = 0;
    let doneTodayCount = 0;
    let bestStreak = 0;
    if (habits.length > 0) {
      doneTodayCount = habits.filter(h => h.checks && h.checks[today]).length;
      const totalChecks7d = last7.reduce((sum, d) => sum + habits.filter(h => h.checks && h.checks[d.iso]).length, 0);
      habit7dRate = Math.round((totalChecks7d / (habits.length * 7)) * 100);
      const streaks = habits.map(h => Store.habits.getStreak(h.id) || 0);
      bestStreak = streaks.length ? Math.max(...streaks) : 0;
    }
    const consistencia = habits.length > 0 ? Math.min(100, Math.round(habit7dRate * 0.8 + Math.min(20, bestStreak * 2))) : 0;

    // 2. Foco & Mental (100% real: sessões de foco 7d + páginas lidas)
    const focusMs7d = sessions
      .filter(s => {
        const dStr = (s.date || s.createdAt || '').slice(0, 10);
        return last7.some(d => d.iso === dStr);
      })
      .reduce((sum, s) => sum + (s.duration || 0), 0);
    const focusHours7d = focusMs7d / 3600000;
    const pagesRead = books.reduce((sum, b) => sum + ((b.sessions || []).reduce((s, x) => s + (x.pages || 0), 0) + (b.pagesRead || 0)), 0);
    const booksDone = books.filter(b => b.status === 'done').length;
    const mental = (focusHours7d > 0 || pagesRead > 0 || booksDone > 0)
      ? Math.min(100, Math.round(Math.min(70, focusHours7d * 10) + Math.min(30, (pagesRead / 10) + booksDone * 10)))
      : 0;

    // 3. Financeiro (100% real: transações, investimentos e empréstimos)
    const inc = txs.filter(t => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const exp = txs.filter(t => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const totalInvested = investments.reduce((s, inv) => s + (Number(inv.current) || 0), 0);
    const hasFinance = txs.length > 0 || investments.length > 0 || loans.length > 0;
    let financeiro = 0;
    if (hasFinance) {
      const marginScore = inc > 0 ? Math.max(0, Math.min(60, Math.round(((inc - exp) / inc) * 60))) : (exp > 0 ? 15 : 0);
      const investScore = totalInvested > 0 ? Math.min(40, 20 + Math.round(Math.log10(totalInvested + 1) * 5)) : 0;
      financeiro = Math.min(100, Math.max(10, marginScore + investScore));
    }

    // 4. Propósito & Metas (100% real: progresso real das metas cadastradas)
    const avgGoalProgress = goals.length > 0
      ? Math.round(goals.reduce((s, g) => s + (Number(g.progress) || 0), 0) / goals.length)
      : 0;
    const proposito = goals.length > 0 ? Math.min(100, avgGoalProgress) : 0;

    // 5. Conhecimento (100% real: livros, anotações, mídias e diário)
    const knowledgeItems = books.length + notes.length + media.length + entries.length;
    const conhecimento = knowledgeItems > 0 ? Math.min(100, Math.round(Math.min(100, knowledgeItems * 8))) : 0;

    return [
      {
        key: 'habits',
        label: 'Consistência',
        val: consistencia,
        hasData: habits.length > 0,
        color: '#a855f7',
        page: 'habits',
        evidence: habits.length > 0 ? `${doneTodayCount}/${habits.length} hoje · ${habit7dRate}% em 7d · ${bestStreak}d streak` : 'Sem hábitos cadastrados',
        tip: 'Mantenha seus hábitos diários e proteja seu streak'
      },
      {
        key: 'mental',
        label: 'Foco & Mental',
        val: mental,
        hasData: focusHours7d > 0 || pagesRead > 0 || books.length > 0,
        color: '#38bdf8',
        page: 'timer',
        evidence: (focusHours7d > 0 || pagesRead > 0) ? `${focusHours7d.toFixed(1)}h foco (7d) · ${pagesRead} págs lidas` : 'Sem sessões de foco ou leitura',
        tip: 'Registre blocos no Timer de Foco ou páginas lidas'
      },
      {
        key: 'finance',
        label: 'Financeiro',
        val: financeiro,
        hasData: hasFinance,
        color: '#10b981',
        page: 'finances',
        evidence: hasFinance ? `Saldo ${Utils.formatCurrency(inc - exp)} · ${Utils.formatCurrency(totalInvested)} investidos` : 'Sem registros financeiros',
        tip: 'Registre receitas, controle despesas e aporte em investimentos'
      },
      {
        key: 'goals',
        label: 'Propósito & Metas',
        val: proposito,
        hasData: goals.length > 0,
        color: '#f59e0b',
        page: 'goals',
        evidence: goals.length > 0 ? `${goals.length} meta(s) · progresso médio ${avgGoalProgress}%` : 'Sem metas cadastradas',
        tip: 'Defina metas claras e atualize os marcos concluídos'
      },
      {
        key: 'knowledge',
        label: 'Conhecimento',
        val: conhecimento,
        hasData: knowledgeItems > 0,
        color: '#ec4899',
        page: 'notes',
        evidence: knowledgeItems > 0 ? `${books.length} livros · ${notes.length} notas · ${media.length} mídias · ${entries.length} diário` : 'Sem registros de conhecimento',
        tip: 'Alimente sua biblioteca, anotações e diário'
      }
    ];
  },

  _renderLifeBalanceOverview(entries) {
    const pillars = this._computeLifePillars(entries);
    const activePillars = pillars.filter(p => p.hasData);
    const overall = activePillars.length > 0
      ? Math.round(activePillars.reduce((s, p) => s + p.val, 0) / activePillars.length)
      : 0;
    const strongest = [...pillars].sort((a, b) => b.val - a.val)[0];
    const weakest = [...pillars].sort((a, b) => a.val - b.val)[0];

    const sessions = Store.timer ? Store.timer.getSessions() : [];
    const last7 = this._getLast7DaysKeys();
    const focusMs7d = sessions
      .filter(s => last7.some(d => d.iso === (s.date || s.createdAt || '').slice(0, 10)))
      .reduce((sum, s) => sum + (s.duration || 0), 0);
    const habits = Store.habits ? Store.habits.getAll() : [];
    const today = Utils.today();
    const doneToday = habits.filter(h => h.checks && h.checks[today]).length;
    const habitRate = habits.length ? Math.round((doneToday / habits.length) * 100) : 0;
    const books = JSON.parse(localStorage.getItem('korhaven_books') || '[]');
    const pagesRead = books.reduce((s, b) => s + ((b.sessions || []).reduce((a, x) => a + (x.pages || 0), 0) + (b.pagesRead || 0)), 0);
    const investments = (Store.finances && Store.finances.getInvestments) ? Store.finances.getInvestments() : [];
    const totalInvested = investments.reduce((s, i) => s + (Number(i.current) || 0), 0);

    return `
      <div class="kh-telemetry-bar stagger" style="margin-bottom: var(--space-5);">
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Foco 7d</span>${Utils.icon('timer')}</div>
          <div class="kh-telemetry-val">${Utils.formatHours(focusMs7d)}</div>
          <div class="kh-telemetry-sub">Sessões reais no Timer</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Hábitos Hoje</span>${Utils.icon('habits')}</div>
          <div class="kh-telemetry-val" style="color: ${habitRate >= 75 ? 'var(--success)' : 'var(--text-primary)'};">${habitRate}%</div>
          <div class="kh-telemetry-sub">${doneToday} de ${habits.length} concluídos</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Biblioteca</span>${Utils.icon('evolution')}</div>
          <div class="kh-telemetry-val">${pagesRead} <span style="font-size:0.8rem;color:var(--text-muted);">pág</span></div>
          <div class="kh-telemetry-sub">${books.length} livro(s) no acervo</div>
        </div>
        <div class="kh-telemetry-cell">
          <div class="kh-telemetry-label"><span>Patrimônio</span>${Utils.icon('finances')}</div>
          <div class="kh-telemetry-val" style="font-size:1.15rem;color:#34d399;">${Utils.formatCurrency(totalInvested)}</div>
          <div class="kh-telemetry-sub">${investments.length} investimento(s)</div>
        </div>
      </div>

      <div class="kh-finance-hero" style="margin-bottom: var(--space-6);">
        <div class="kh-hero-panel" style="padding: var(--space-5);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 8px; flex-wrap: wrap;">
            <div>
              <div style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); font-weight: 700;">Índice Real do Korhaven</div>
              <div style="font-size: 1.9rem; font-weight: 800; color: #ffffff; font-variant-numeric: tabular-nums;">${overall}<span style="font-size: 0.9rem; color: #c084fc;">/100</span></div>
            </div>
            <span class="kh-chip active">${strongest.hasData ? `${strongest.label} em destaque` : 'Comece a registrar'}</span>
          </div>
          <div style="height: 220px;">
            <canvas id="evolution-radar-chart"></canvas>
          </div>
        </div>

        <div class="kh-hero-panel" style="padding: var(--space-5); display: flex; flex-direction: column; justify-content: space-between; gap: 14px;">
          <div>
            <div style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); font-weight: 700; margin-bottom: 12px;">Provas Reais por Pilar</div>
            <div style="display: grid; gap: 12px;">
              ${pillars.map(p => `
                <div class="kh-evo-pillar-row" onclick="App.navigate('${p.page}')" style="cursor:pointer;" title="Abrir ${p.label}">
                  <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 0.8rem; margin-bottom: 4px;">
                    <span style="color: #fff; font-weight: 600;">${p.label}</span>
                    <span style="color: ${p.color}; font-weight: 700; font-variant-numeric: tabular-nums;">${p.hasData ? `${p.val}%` : 'Sem dados'}</span>
                  </div>
                  <div class="progress-bar" style="height: 6px; margin-bottom: 4px;">
                    <div class="progress-bar-fill" style="width: ${p.val}%; background: ${p.color};"></div>
                  </div>
                  <div style="font-size: 0.72rem; color: var(--text-muted);">${p.evidence}</div>
                </div>
              `).join('')}
            </div>
          </div>
          <div style="padding: 10px 12px; border-radius: 10px; background: rgba(147,51,234,0.1); border: 1px solid rgba(168,85,247,0.22); font-size: 0.76rem; color: #e2e8f0;">
            Próximo foco: <strong>${weakest.label} (${weakest.val}%)</strong> — ${weakest.tip}.
          </div>
        </div>
      </div>

      <div class="kh-finance-hero">
        <div class="kh-hero-panel" style="padding: var(--space-5);">
          <div class="card-header" style="padding: 0 0 12px 0; border-bottom: 1px solid rgba(255,255,255,0.06); margin-bottom: 14px;">
            <div>
              <h3 class="card-title">Consistência vs Foco (7 dias)</h3>
              <p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">% de hábitos concluídos e minutos de foco reais por dia</p>
            </div>
          </div>
          <div style="height: 210px;">
            <canvas id="evolution-weekly-proof-chart"></canvas>
          </div>
        </div>

        <div class="kh-hero-panel" style="padding: var(--space-5);">
          <div class="card-header" style="padding: 0 0 12px 0; border-bottom: 1px solid rgba(255,255,255,0.06); margin-bottom: 14px;">
            <div>
              <h3 class="card-title">Comparativo dos Módulos</h3>
              <p style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">Pontuação calculada exclusivamente com dados salvos no app</p>
            </div>
          </div>
          <div style="height: 210px;">
            <canvas id="evolution-pillars-bar-chart"></canvas>
          </div>
        </div>
      </div>
    `;
  },

  _renderWellnessCharts() {
    const canvas = document.getElementById('evolution-radar-chart');
    if (!canvas) return;
    const entries = Store.journal.getAll();
    const pillars = this._computeLifePillars(entries);
    if (window._evoRadarChart) window._evoRadarChart.destroy();
    window._evoRadarChart = new Chart(canvas, {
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
          pointRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          r: {
            min: 0,
            max: 100,
            ticks: { display: false, stepSize: 25 },
            grid: { color: 'rgba(255,255,255,0.08)' },
            angleLines: { color: 'rgba(255,255,255,0.08)' },
            pointLabels: { color: '#cbd5e1', font: { size: 11, weight: '600' } }
          }
        }
      }
    });

    // Gráfico 1: Consistência (% hábitos) vs Minutos de Foco reais nos últimos 7 dias
    const wCanvas = document.getElementById('evolution-weekly-proof-chart');
    if (wCanvas) {
      const last7 = this._getLast7DaysKeys();
      const habits = Store.habits ? Store.habits.getAll() : [];
      const sessions = Store.timer ? Store.timer.getSessions() : [];
      const habitPctSeries = last7.map(d => {
        if (!habits.length) return 0;
        const done = habits.filter(h => h.checks && h.checks[d.iso]).length;
        return Math.round((done / habits.length) * 100);
      });
      const focusMinSeries = last7.map(d => {
        const ms = sessions
          .filter(s => (s.date || s.createdAt || '').slice(0, 10) === d.iso)
          .reduce((sum, s) => sum + (s.duration || 0), 0);
        return Math.round(ms / 60000);
      });

      if (window._evoWeeklyChart) window._evoWeeklyChart.destroy();
      window._evoWeeklyChart = new Chart(wCanvas, {
        type: 'bar',
        data: {
          labels: last7.map(d => d.label),
          datasets: [
            {
              type: 'line',
              label: 'Hábitos (%)',
              data: habitPctSeries,
              borderColor: '#a855f7',
              backgroundColor: 'rgba(168, 85, 247, 0.14)',
              fill: true,
              tension: 0.35,
              borderWidth: 2.5,
              yAxisID: 'y'
            },
            {
              type: 'bar',
              label: 'Foco (min)',
              data: focusMinSeries,
              backgroundColor: 'rgba(56, 189, 248, 0.55)',
              borderColor: '#38bdf8',
              borderWidth: 1,
              borderRadius: 6,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#e2e8f0', usePointStyle: true } } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
            y: { min: 0, max: 100, position: 'left', ticks: { color: '#c4b5fd', callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y1: { min: 0, position: 'right', ticks: { color: '#7dd3fc', callback: v => v + 'm' }, grid: { display: false } }
          }
        }
      });
    }

    // Gráfico 2: Comparativo horizontal dos 5 pilares reais
    const bCanvas = document.getElementById('evolution-pillars-bar-chart');
    if (bCanvas) {
      if (window._evoPillarsBarChart) window._evoPillarsBarChart.destroy();
      window._evoPillarsBarChart = new Chart(bCanvas, {
        type: 'bar',
        data: {
          labels: pillars.map(p => p.label),
          datasets: [{
            label: 'Pontuação (%)',
            data: pillars.map(p => p.val),
            backgroundColor: pillars.map(p => p.color + 'bb'),
            borderColor: pillars.map(p => p.color),
            borderWidth: 1.5,
            borderRadius: 8
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { min: 0, max: 100, ticks: { color: '#94a3b8', callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { grid: { display: false }, ticks: { color: '#e2e8f0', font: { weight: '600' } } }
          }
        }
      });
    }
  }
};
