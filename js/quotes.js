/* ============================================
   KORHAVEN — Quotes / Mural de Frases
   ============================================ */

const Quotes = {
  _filter: 'all', // all, favorites

  render() {
    const allQuotes = Store.quotes.getAll();
    const filtered = this._filter === 'favorites'
      ? allQuotes.filter(q => q.favorite)
      : allQuotes;

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Mural de Frases</h1>
            <p class="page-subtitle">Inspiração para alimentar sua jornada</p>
          </div>
          <div class="page-header-right">
            <div class="tabs">
              <div class="tab-item ${this._filter === 'all' ? 'active' : ''}" onclick="Quotes.setFilter('all')">Todas</div>
              <div class="tab-item ${this._filter === 'favorites' ? 'active' : ''}" onclick="Quotes.setFilter('favorites')" style="display:inline-flex;align-items:center;gap:5px;">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                Favoritas
              </div>
            </div>
            <button class="btn btn-primary" onclick="Quotes.openModal()">
              ${Utils.icon('plus')} Nova Frase
            </button>
          </div>
        </div>

        ${filtered.length > 0 ? (() => {
          const spotlight = filtered.find(q => q.favorite) || filtered[0];
          return `
            <div class="kh-quote-spotlight">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px;">
                <span style="font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #d8b4fe; display: inline-flex; align-items: center; gap: 6px;">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8L12 14.6l-5 3.6 1.9-5.8L4 8.8h6.1z"/></svg>
                  Frase em Destaque
                </span>
                <span style="font-size: 0.75rem; color: var(--text-muted);">${filtered.length} frase(s) no mural</span>
              </div>
              <p style="font-size: clamp(1.1rem, 2vw, 1.45rem); font-weight: 600; line-height: 1.5; color: #ffffff; margin: 0;">“${spotlight.text}”</p>
              ${spotlight.author ? `<p style="margin-top: 10px; font-size: 0.85rem; color: var(--text-secondary);">— ${spotlight.author}</p>` : ''}
            </div>
            <div class="quotes-grid stagger">
              ${filtered.map(q => `
                <div class="quote-card">
                  <p class="quote-card-text">${q.text}</p>
                  ${q.author ? `<p class="quote-card-author">— ${q.author}</p>` : ''}
                  <div class="quote-card-footer">
                    <div class="quote-card-tags">
                      ${(q.tags || []).map(t => `<span class="tag tag-accent">${t}</span>`).join('')}
                    </div>
                    <div class="quote-card-actions">
                      <span class="quote-fav ${q.favorite ? 'active' : ''}" onclick="Quotes.toggleFav('${q.id}')">
                        ${q.favorite ? Utils.icons.starFilled : Utils.icons.star}
                      </span>
                      <button class="btn btn-icon btn-ghost sm" onclick="Quotes.openModal('${q.id}')">
                        ${Utils.icons.edit}
                      </button>
                      <button class="btn btn-icon btn-ghost sm" onclick="Quotes.confirmDelete('${q.id}')">
                        ${Utils.icons.trash}
                      </button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
        })() : `
          <div class="card">
            <div class="empty-state">
              <img src="assets/quotes_icon.jpg" class="empty-state-img" alt="Quotes">
              <h3 class="empty-state-title">${this._filter === 'favorites' ? 'Nenhuma frase favorita' : 'Seu mural está vazio'}</h3>
              <p class="empty-state-text">Adicione citações e frases que inspiram você. Uma delas aparecerá diariamente na sua Dashboard.</p>
              <button class="btn btn-primary" onclick="Quotes.openModal()">
                ${Utils.icon('plus')} Adicionar Frase
              </button>
            </div>
          </div>
        `}
      </div>

      <!-- Modal -->
      <div class="modal-overlay" id="quote-modal">
        <div class="modal">
          <div class="modal-header">
            <div class="kh-modal-title-wrap">
              <span class="kh-modal-icon-badge">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></svg>
              </span>
              <h3 class="modal-title" id="quote-modal-title">Nova Frase</h3>
            </div>
            <button class="modal-close" onclick="Quotes.closeModal()">${Utils.icons.x}</button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="quote-edit-id" value="">
            <div class="form-group">
              <label class="form-label">Frase / Citação</label>
              <textarea class="form-input" id="quote-text" rows="3" placeholder="Escreva uma frase que te move..." style="font-style: italic; line-height: 1.5;"></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Autor (opcional)</label>
              <input type="text" class="form-input" id="quote-author" placeholder="Quem disse isso?">
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">Tags (toque ou digite)</label>
              <div class="kh-chip-row" style="margin-bottom: 8px;">
                ${['Foco', 'Disciplina', 'Mentalidade', 'Treino', 'Sucesso'].map(t => `
                  <button type="button" class="kh-chip" onclick="Quotes.toggleQuickTag('${t}')">+ ${t}</button>
                `).join('')}
              </div>
              <input type="text" class="form-input" id="quote-tags" placeholder="motivação, foco, vida">
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" onclick="Quotes.closeModal()">Cancelar</button>
            <button class="btn btn-primary" onclick="Quotes.saveFromModal()">Salvar</button>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {},

  toggleQuickTag(tag) {
    const inp = document.getElementById('quote-tags');
    if (!inp) return;
    const parts = inp.value.split(',').map(s => s.trim()).filter(Boolean);
    const idx = parts.findIndex(p => p.toLowerCase() === tag.toLowerCase());
    if (idx >= 0) parts.splice(idx, 1);
    else parts.push(tag);
    inp.value = parts.join(', ');
  },

  setFilter(filter) {
    this._filter = filter;
    App.renderCurrentPage();
  },

  openModal(editId = null) {
    const modal = document.getElementById('quote-modal');
    if (editId) {
      const q = Store.quotes.getAll().find(q => q.id === editId);
      if (!q) return;
      document.getElementById('quote-modal-title').textContent = 'Editar Frase';
      document.getElementById('quote-edit-id').value = q.id;
      document.getElementById('quote-text').value = q.text;
      document.getElementById('quote-author').value = q.author || '';
      document.getElementById('quote-tags').value = (q.tags || []).join(', ');
    } else {
      document.getElementById('quote-modal-title').textContent = 'Nova Frase';
      document.getElementById('quote-edit-id').value = '';
      document.getElementById('quote-text').value = '';
      document.getElementById('quote-author').value = '';
      document.getElementById('quote-tags').value = '';
    }
    modal.classList.add('active');
  },

  closeModal() {
    document.getElementById('quote-modal').classList.remove('active');
  },

  saveFromModal() {
    const text = document.getElementById('quote-text').value.trim();
    if (!text) { Utils.toast('Digite a frase', 'warning'); return; }

    const editId = document.getElementById('quote-edit-id').value;
    const tagsStr = document.getElementById('quote-tags').value.trim();

    const data = {
      text,
      author: document.getElementById('quote-author').value.trim(),
      tags: tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(Boolean) : [],
      favorite: false
    };

    if (editId) {
      data.id = editId;
      const existing = Store.quotes.getAll().find(q => q.id === editId);
      if (existing) data.favorite = existing.favorite;
    }

    Store.quotes.save(data);
    this.closeModal();
    Utils.toast(editId ? 'Frase atualizada!' : 'Frase adicionada! ✨', 'success');
    App.renderCurrentPage();
  },

  toggleFav(id) {
    Store.quotes.toggleFavorite(id);
    App.renderCurrentPage();
  },

  confirmDelete(id) {
    Utils.confirm('Excluir esta frase?', () => {
      Store.quotes.delete(id);
      Utils.toast('Frase removida', 'danger');
      App.renderCurrentPage();
    });
  }
};
