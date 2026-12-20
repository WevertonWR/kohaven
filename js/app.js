/* ============================================
   KORHAVEN — App Router & Initialization
   ============================================ */

const App = {
  currentPage: 'dashboard',

  routes: {
    dashboard:    { module: 'Dashboard',    icon: 'home',      label: 'Dashboard' },
    achievements: { module: 'Achievements', icon: 'trophy',    label: 'Conquistas' },
    timer:        { module: 'Timer',        icon: 'timer',     label: 'Cronômetro' },
    habits:       { module: 'Habits',       icon: 'habits',    label: 'Hábitos' },
    workouts:     { module: 'Workouts',     icon: 'dumbbell',  label: 'Treino' },
    finances:     { module: 'Finances',     icon: 'finances',  label: 'Finanças' },
    goals:        { module: 'Goals',        icon: 'goals',     label: 'Metas' },
    evolution:    { module: 'Evolution',    icon: 'evolution',  label: 'Evolução' },
    quotes:       { module: 'Quotes',       icon: 'quote',     label: 'Frases' },
    media:        { module: 'Media',        icon: 'video',     label: 'Mídias' },
    notes:        { module: 'Notes',        icon: 'book',      label: 'Anotações' },
    haven:        { module: 'Haven',        icon: 'haven',     label: 'Haven AI' },
  },

  init() {
    // Theme setup
    const savedTheme = localStorage.getItem('korhaven_theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    if (localStorage.getItem('korhaven_sidebar_collapsed') === '1') {
      document.body.classList.add('sidebar-collapsed');
    }
    
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('korhaven_theme', newTheme);
        // Dispatch event for charts if they need to re-render
        window.dispatchEvent(new Event('themechange'));
      });
    }

    // Render sidebar & mobile categories
    this.renderSidebar();
    this.renderMobileMenu();
    
    // Load User Profile
    this.updateProfileUI();

    // Mount Global Floating Haven Dock (available across all screens)
    if (typeof Haven !== 'undefined' && typeof Haven.mountGlobalDock === 'function') {
      Haven.mountGlobalDock();
    }

    // Route based on hash
    const hash = window.location.hash.replace('#', '') || 'dashboard';
    this.navigate(hash, false);

    // Listen for hash changes
    window.addEventListener('hashchange', () => {
      const page = window.location.hash.replace('#', '') || 'dashboard';
      this.navigate(page, false);
    });

    // Keyboard shortcut: Escape to close modals and mobile menu
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
        this.closeMobileMenu();
      }
    });

    // Start splash particles
    this._initSplashParticles();

    // Start background particles
    this._initBgParticles();

    // Hide splash screen quickly so mobile boot feels instant
    const hasSavedSession = (typeof Cloud !== 'undefined' && Cloud.hasSession());
    const splashDelay = hasSavedSession ? 450 : 900;
    setTimeout(() => {
      const splash = document.getElementById('splash-screen');
      if (splash) {
        splash.classList.add('hidden');
        setTimeout(() => {
          if (this.stopSplashParticles) this.stopSplashParticles();
          splash.remove();
          this.initAuth();
        }, 320); // Remove from DOM after transition
      }
    }, splashDelay);
  },

  _initSplashParticles() {
    // No mobile, pular partículas no splash para boot instantâneo e zero aquecimento
    if (window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
      const c = document.getElementById('splash-particles');
      if (c) c.style.display = 'none';
      return;
    }
    const canvas = document.getElementById('splash-particles');
    const wrapper = document.getElementById('splash-wrapper');
    if (!canvas || !wrapper) return;

    const ctx = canvas.getContext('2d');
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;
    
    let particles = [];
    const numParticles = window.innerWidth <= 768 ? 45 : 100;

    // Use Korhaven accent colors: blue, purple, light blue, white
    const colors = [
      'rgba(147, 51, 234, 0.7)',  // accent (blue)
      'rgba(0, 210, 255, 0.6)',   // cyan
      'rgba(167, 139, 250, 0.6)', // purple
      'rgba(255, 255, 255, 0.3)'  // subtle white
    ];

    for (let i = 0; i < numParticles; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 1.5,
        vy: (Math.random() - 0.5) * 1.5,
        radius: Math.random() * 2 + 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        angle: Math.random() * Math.PI * 2,
        angularVelocity: (Math.random() - 0.5) * 0.05
      });
    }

    let animationId;

    const animate = () => {
      ctx.clearRect(0, 0, width, height);

      // Get current wrapper bounding box to create a reaction (force field)
      const rect = wrapper.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      // The radius grows dynamically if the text expands!
      const repelRadius = Math.max(rect.width, rect.height) / 2 + 60;

      particles.forEach(p => {
        // Move
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.angularVelocity;

        // Wrap around screen
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        // React to wrapper (repel away from center)
        const dx = p.x - centerX;
        const dy = p.y - centerY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < repelRadius && dist > 0) {
          const force = (repelRadius - dist) / repelRadius;
          // Apply a gentle outward push
          p.x += (dx / dist) * force * 4;
          p.y += (dy / dist) * force * 4;
        }

        // Draw (as glowing points of light)
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.fill();
        ctx.shadowBlur = 0; // reset for next draw
      });

      animationId = requestAnimationFrame(animate);
    };

    animate();

    this.stopSplashParticles = () => cancelAnimationFrame(animationId);

    window.addEventListener('resize', () => {
      if(canvas) {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
      }
    });
  },

  _initBgParticles() {
    const canvas = document.getElementById('bg-particles');
    if (!canvas) return;

    // Mobile GPU Shield: desativa canvas de partículas 60fps em celulares (causa #1 de aquecimento no iPhone)
    const isMobileOrReduced = window.innerWidth <= 900
      || (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    if (isMobileOrReduced) {
      canvas.style.display = 'none';
      return;
    }

    const ctx = canvas.getContext('2d', { alpha: true });
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;

    const particles = [];
    const numParticles = 28;
    for (let i = 0; i < numParticles; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        radius: Math.random() * 2.2 + 1,
        color: 'rgba(147, 51, 234, 0.32)'
      });
    }

    let lastTs = 0;
    const animate = (ts) => {
      if (!document.hidden && ts - lastTs >= 33) { // cap ~30fps no desktop, pausa em background
        lastTs = ts;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = 'rgba(147, 51, 234, 0.34)';
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
      }, 180);
    }, { passive: true });
  },

  renderSidebar() {
    const sidebarNav = document.getElementById('sidebar-nav');
    if (!sidebarNav) return;

    const mainRoutes = ['dashboard', 'achievements', 'timer', 'habits', 'workouts'];
    const moduleRoutes = ['finances', 'goals', 'evolution', 'media', 'quotes', 'notes', 'haven'];

    sidebarNav.innerHTML = `
      ${mainRoutes.map(key => {
        const route = this.routes[key];
        return `
          <div class="sidebar-nav-item ${this.currentPage === key ? 'active' : ''}"
               onclick="App.navigate('${key}')" id="nav-${key}">
            ${Utils.icons[route.icon]}
            <span>${route.label}</span>
          </div>
        `;
      }).join('')}
      ${moduleRoutes.map(key => {
        const route = this.routes[key];
        return `
          <div class="sidebar-nav-item ${this.currentPage === key ? 'active' : ''}"
               onclick="App.navigate('${key}')" id="nav-${key}">
            ${Utils.icons[route.icon]}
            <span>${route.label}</span>
          </div>
        `;
      }).join('')}
    `;
  },

  renderMobileMenu() {
    const container = document.getElementById('mobile-categories-list');
    if (!container) return;

    const allKeys = ['dashboard', 'achievements', 'timer', 'habits', 'workouts', 'finances', 'goals', 'evolution', 'media', 'quotes', 'notes', 'haven'];

    container.innerHTML = allKeys.map(key => {
      const route = this.routes[key];
      if (!route) return '';
      const isActive = this.currentPage === key;
      const subtitle = this.getCategorySubtitle(key);
      return `
        <button class="mobile-cat-card ${isActive ? 'active' : ''}" 
                onclick="App.navigateFromMobile('${key}')" 
                data-key="${key}" 
                data-label="${route.label.toLowerCase()} ${subtitle.toLowerCase()}">
          <div class="mobile-cat-icon">
            ${Utils.icons[route.icon] || ''}
          </div>
          <div class="mobile-cat-info">
            <span class="mobile-cat-title">${route.label}</span>
            <span class="mobile-cat-sub">${subtitle}</span>
          </div>
          ${isActive 
            ? '<span class="mobile-cat-active-pill">Ativo</span>' 
            : '<svg class="mobile-cat-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>'}
        </button>
      `;
    }).join('');
  },

  getCategorySubtitle(key) {
    const subtitles = {
      dashboard: 'Visão Geral & Métricas',
      achievements: 'Conquistas & Níveis',
      timer: 'Pomodoro & Foco',
      habits: 'Hábitos & Rotina',
      workouts: 'Academia, Corrida & Strava',
      finances: 'Controle Financeiro',
      goals: 'Metas & Objetivos',
      evolution: 'Gráficos & Progresso',
      quotes: 'Frases Inspiradoras',
      media: 'Livros, Filmes & Cursos',
      notes: 'Bloco de Notas & Ideias',
      haven: 'Assistente Inteligente'
    };
    return subtitles[key] || 'Módulo Korhaven';
  },

  navigateFromMobile(page) {
    this.navigate(page);
    this.closeMobileMenu();
  },

  filterMobileCategories(query) {
    const q = (query || '').toLowerCase().trim();
    const cards = document.querySelectorAll('.mobile-cat-card');
    cards.forEach(card => {
      const label = card.getAttribute('data-label') || '';
      if (!q || label.includes(q)) {
        card.style.display = 'flex';
      } else {
        card.style.display = 'none';
      }
    });
  },

  toggleMobileMenu() {
    const drawer = document.getElementById('mobile-drawer');
    const overlay = document.getElementById('mobile-drawer-overlay');
    const btn = document.getElementById('mobile-menu-btn');
    if (!drawer || !overlay) return;

    const isOpen = drawer.classList.contains('open');
    if (isOpen) {
      this.closeMobileMenu();
    } else {
      this.renderMobileMenu();
      this.updateProfileUI();
      drawer.classList.add('open');
      overlay.classList.add('open');
      if (btn) btn.classList.add('open');
      document.body.classList.add('mobile-drawer-open');

      const search = document.getElementById('mobile-sidebar-search');
      if (search) search.value = '';
    }
  },

  closeMobileMenu() {
    const drawer = document.getElementById('mobile-drawer');
    const overlay = document.getElementById('mobile-drawer-overlay');
    const btn = document.getElementById('mobile-menu-btn');
    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
    if (btn) btn.classList.remove('open');
    document.body.classList.remove('mobile-drawer-open');
  },

  navigate(page, updateHash = true) {
    let cleanPage = page;
    let queryParams = {};

    if (typeof page === 'string' && page.includes('?')) {
      const parts = page.split('?');
      cleanPage = parts[0];
      try {
        const sp = new URLSearchParams(parts[1]);
        for (const [k, v] of sp.entries()) {
          queryParams[k] = v;
        }
      } catch (e) {}
    }

    if (!this.routes[cleanPage]) cleanPage = 'dashboard';
    this.currentPage = cleanPage;

    if (updateHash) {
      window.location.hash = page;
    }

    // Update active state in desktop
    document.querySelectorAll('.sidebar-nav-item').forEach(item => {
      item.classList.remove('active');
    });
    const activeItem = document.getElementById(`nav-${cleanPage}`);
    if (activeItem) activeItem.classList.add('active');

    // Update active state in mobile menu
    this.renderMobileMenu();

    // Close mobile menu if open
    this.closeMobileMenu();

    // Render page
    this.renderCurrentPage();

    if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && ['dashboard', 'finances', 'habits', 'workouts', 'achievements', 'goals'].includes(cleanPage)) {
      Cloud.pullIfNewer().catch(() => {});
    }

    // If queryParams has noteId and we are on notes, open fichario
    if (cleanPage === 'notes' && queryParams.noteId) {
      setTimeout(() => {
        if (typeof Notes !== 'undefined' && Notes.openFichario) {
          Notes.openFichario(queryParams.noteId);
        }
      }, 180);
    }

    // Scroll to top on page switch (instant on mobile for snappy feel)
    if (typeof Haven !== 'undefined' && typeof Haven.syncGlobalDock === 'function') {
      Haven.syncGlobalDock(cleanPage);
    }
    if (window.innerWidth <= 900) {
      window.scrollTo(0, 0);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  _cleanupActiveResources() {
    // Libera instâncias Chart.js órfãs da memória GPU/RAM ao trocar ou re-renderizar página
    if (typeof Chart !== 'undefined' && Chart.instances) {
      try {
        Object.values(Chart.instances).forEach(ch => {
          if (ch && typeof ch.destroy === 'function') ch.destroy();
        });
      } catch (e) {}
    }
    // Pausa qualquer vídeo em reprodução antes de substituir o DOM
    document.querySelectorAll('#main-content video').forEach(v => {
      try { v.pause(); } catch (e) {}
    });
  },

  renderCurrentPage() {
    const contentEl = document.getElementById('main-content');
    if (!contentEl) return;

    this._cleanupActiveResources();

    const route = this.routes[this.currentPage];
    if (!route) return;

    let module = null;
    switch (route.module) {
      case 'Dashboard': module = typeof Dashboard !== 'undefined' ? Dashboard : null; break;
      case 'Achievements': module = typeof Achievements !== 'undefined' ? Achievements : null; break;
      case 'Timer': module = typeof Timer !== 'undefined' ? Timer : null; break;
      case 'Habits': module = typeof Habits !== 'undefined' ? Habits : null; break;
      case 'Workouts': module = typeof Workouts !== 'undefined' ? Workouts : null; break;
      case 'Finances': module = typeof Finances !== 'undefined' ? Finances : null; break;
      case 'Goals': module = typeof Goals !== 'undefined' ? Goals : null; break;
      case 'Evolution': module = typeof Evolution !== 'undefined' ? Evolution : null; break;
      case 'Quotes': module = typeof Quotes !== 'undefined' ? Quotes : null; break;
      case 'Media': module = typeof Media !== 'undefined' ? Media : null; break;
      case 'Notes': module = typeof Notes !== 'undefined' ? Notes : null; break;
      case 'Haven': module = typeof Haven !== 'undefined' ? Haven : null; break;
    }

    if (!module) {
      contentEl.innerHTML = `
        <div class="empty-state" style="margin-top:var(--space-16);">
          <img src="assets/construction_icon.jpg" class="empty-state-img" alt="Construction">
          <h3 class="empty-state-title">Módulo em desenvolvimento</h3>
          <p class="empty-state-text">Esta seção estará disponível em breve.</p>
        </div>
      `;
      return;
    }

    contentEl.innerHTML = `<div class="main-content-inner">${module.render()}</div>`;
    this._portalPageModals(contentEl);

    // Call afterRender for chart initialization etc.
    if (module.afterRender) {
      requestAnimationFrame(() => module.afterRender());
    }

    // Update sidebar
    this.renderSidebar();
  },

  _portalPageModals(contentEl) {
    document.querySelectorAll('body > .modal-overlay[data-page-portal="1"]').forEach(el => el.remove());
    if (!contentEl) return;
    contentEl.querySelectorAll('.modal-overlay').forEach(overlay => {
      if (overlay.id) {
        document.querySelectorAll(`body > #${CSS.escape(overlay.id)}`).forEach(dup => dup.remove());
      }
      overlay.setAttribute('data-page-portal', '1');
      document.body.appendChild(overlay);
    });
  },

  // ============================================
  // AUTHENTICATION
  // ============================================
  async initAuth() {
    const authScreen = document.getElementById('auth-screen');
    const subtitle = document.getElementById('auth-subtitle');
    
    if (!authScreen) return;

    if (typeof Cloud !== 'undefined' && typeof Cloud.handleOAuthCallback === 'function') {
      const oauth = await Cloud.handleOAuthCallback();
      if (oauth.handled) {
        if (oauth.ok) {
          if (oauth.isRecovery) {
            authScreen.classList.remove('hidden');
            this.showResetPasswordForm();
            return;
          }
          this.updateProfileUI();
          this.renderCurrentPage();
          this.unlockApp();
          return;
        }
        Utils.toast(oauth.error || 'Erro no login com Google.', 'error');
      }
    }
    
    authScreen.classList.remove('hidden');
    
    if (typeof Cloud !== 'undefined' && Cloud.hasSession()) {
      // Usuário já autenticado na nuvem: mostra entrada rápida 1-toque
      this.showQuickLoginForm();
    } else if (Store.auth.isSetup()) {
      // Conta local existente: mostra login/cadastro na nuvem para proteger e sincronizar
      this.showFullLoginForm();
      if (subtitle) subtitle.textContent = 'Entre ou crie sua conta na nuvem para sincronizar';
      const backBtn = document.getElementById('auth-back-to-quick');
      if (backBtn) backBtn.style.display = 'none';
      const savedEmail = Store._get('auth_email');
      const loginEmailEl = document.getElementById('auth-login-email');
      if (loginEmailEl && savedEmail) loginEmailEl.value = savedEmail;
    } else {
      this.showRegisterForm();
    }
  },

  handleGoogleLogin() {
    if (typeof Cloud === 'undefined' || typeof Cloud.signInWithGoogle !== 'function') {
      Utils.toast('Conexão com a nuvem indisponível.', 'error');
      return;
    }
    Cloud.signInWithGoogle();
  },

  _hideAllAuthForms() {
    ['auth-login-form', 'auth-register-form', 'auth-quick-login', 'auth-forgot-form', 'auth-reset-form'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  },

  showRegisterForm() {
    this._hideAllAuthForms();
    const registerForm = document.getElementById('auth-register-form');
    const subtitle = document.getElementById('auth-subtitle');
    if (registerForm) registerForm.style.display = 'block';
    if (subtitle) subtitle.textContent = 'Crie sua conta segura na nuvem';
  },

  showQuickLoginForm() {
    this._hideAllAuthForms();
    const quickLogin = document.getElementById('auth-quick-login');
    const subtitle = document.getElementById('auth-subtitle');
    const settings = Store.settings.get();
    const name = settings.userName || 'Usuário';
    const avatar = settings.avatarImage;

    if (quickLogin) quickLogin.style.display = 'block';

    const nameEl = document.getElementById('auth-quick-name');
    const btnLabel = document.getElementById('auth-quick-btn-label');
    const initialEl = document.getElementById('auth-quick-initial');
    const avatarEl = document.getElementById('auth-quick-avatar');

    if (nameEl) nameEl.textContent = name;
    if (btnLabel) btnLabel.textContent = `Entrar como ${name}`;
    if (initialEl) initialEl.textContent = name.charAt(0).toUpperCase();

    if (avatarEl) {
      if (avatar) {
        avatarEl.src = avatar;
        avatarEl.style.display = 'block';
        if (initialEl) initialEl.style.display = 'none';
      } else {
        avatarEl.style.display = 'none';
        if (initialEl) initialEl.style.display = 'block';
      }
    }

    if (subtitle) subtitle.textContent = `Que bom ter você de volta!`;
  },

  showFullLoginForm() {
    this._hideAllAuthForms();
    const loginForm = document.getElementById('auth-login-form');
    const backBtn = document.getElementById('auth-back-to-quick');
    const subtitle = document.getElementById('auth-subtitle');

    if (loginForm) loginForm.style.display = 'block';
    if (backBtn) backBtn.style.display = (typeof Cloud !== 'undefined' && Cloud.hasSession()) ? 'flex' : 'none';
    if (subtitle) subtitle.textContent = 'Acesse com seu email e senha';
  },

  showForgotPasswordForm() {
    this._hideAllAuthForms();
    const forgotForm = document.getElementById('auth-forgot-form');
    const forgotEmail = document.getElementById('auth-forgot-email');
    const loginEmail = document.getElementById('auth-login-email');
    const subtitle = document.getElementById('auth-subtitle');
    if (forgotForm) forgotForm.style.display = 'block';
    if (forgotEmail && !forgotEmail.value && loginEmail && loginEmail.value) {
      forgotEmail.value = loginEmail.value.trim();
    }
    if (subtitle) subtitle.textContent = 'Recupere o acesso à sua conta';
  },

  showResetPasswordForm() {
    this._hideAllAuthForms();
    const resetForm = document.getElementById('auth-reset-form');
    const subtitle = document.getElementById('auth-subtitle');
    if (resetForm) resetForm.style.display = 'block';
    if (subtitle) subtitle.textContent = 'Defina sua nova senha';
  },

  async handleForgotPassword() {
    const emailInput = document.getElementById('auth-forgot-email')?.value.trim();
    const btn = document.getElementById('auth-forgot-submit');
    if (!emailInput) {
      Utils.toast('Digite o email da sua conta', 'error');
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
    const res = await Cloud.requestPasswordReset(emailInput);
    if (btn) { btn.disabled = false; btn.textContent = 'Enviar link de recuperação'; }

    if (res.ok) {
      Utils.toast('Link enviado! Confira seu email (inclusive o spam).', 'success');
      this.showFullLoginForm();
    } else {
      Utils.toast(res.error || 'Não foi possível enviar o link.', 'error');
    }
  },

  async handleResetPassword() {
    const pass = document.getElementById('auth-reset-pass')?.value.trim() || '';
    const confirm = document.getElementById('auth-reset-pass-confirm')?.value.trim() || '';
    const btn = document.getElementById('auth-reset-submit');
    if (pass.length < 6) {
      Utils.toast('A senha precisa ter pelo menos 6 caracteres.', 'warning');
      return;
    }
    if (pass !== confirm) {
      Utils.toast('As senhas não coincidem.', 'error');
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }
    const res = await Cloud.updatePassword(pass);
    if (btn) { btn.disabled = false; btn.textContent = 'Salvar nova senha e entrar'; }

    if (res.ok) {
      Utils.toast('Senha atualizada com sucesso!', 'success');
      this.updateProfileUI();
      this.renderCurrentPage();
      this.unlockApp();
    } else {
      Utils.toast(res.error || 'Erro ao atualizar senha.', 'error');
    }
  },

  async handleQuickLogin() {
    this.unlockApp();
    if (typeof Cloud !== 'undefined' && Cloud.hasSession()) {
      const updated = await Cloud.pullAndApply();
      if (updated) {
        this.updateProfileUI();
        this.renderCurrentPage();
      }
    }
  },
  
  async handleRegister() {
    const nameInput = document.getElementById('auth-reg-name').value.trim();
    const emailInput = document.getElementById('auth-reg-email').value.trim();
    const passInput = document.getElementById('auth-reg-pass').value.trim();
    const btn = document.getElementById('auth-reg-submit');
    
    if (!nameInput || !emailInput || !passInput) {
      Utils.toast('Preencha todos os campos', 'error');
      return;
    }
    if (passInput.length < 6) {
      Utils.toast('A senha precisa ter pelo menos 6 caracteres.', 'warning');
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Criando conta...'; }
    const res = await Cloud.signUp(nameInput, emailInput, passInput);
    if (btn) { btn.disabled = false; btn.textContent = 'Criar Conta e Entrar'; }

    if (!res.ok) {
      Utils.toast(res.error || 'Erro ao criar conta.', 'error');
      return;
    }
    if (res.needsConfirmation) {
      Utils.toast(res.message, 'info');
      this.showFullLoginForm();
      const loginEmailEl = document.getElementById('auth-login-email');
      if (loginEmailEl) loginEmailEl.value = emailInput;
      return;
    }

    this.updateProfileUI();
    this.renderCurrentPage();
    this.unlockApp();
  },
  
  async handleLogin() {
    const emailInput = document.getElementById('auth-login-email').value.trim();
    const passInput = document.getElementById('auth-login-pass').value.trim();
    const btn = document.getElementById('auth-login-submit');
    
    if (!emailInput || !passInput) {
      Utils.toast('Digite seu email e senha', 'error');
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Entrando...'; }
    const res = await Cloud.signIn(emailInput, passInput);
    if (btn) { btn.disabled = false; btn.textContent = 'Entrar'; }

    if (res.ok) {
      this.updateProfileUI();
      this.renderCurrentPage();
      this.unlockApp();
    } else {
      Utils.toast(res.error || 'Email ou senha incorretos', 'error');
      document.getElementById('auth-login-pass').value = '';
    }
  },

  async handleLogout() {
    Utils.confirm('Deseja sair da sua conta neste aparelho? Seus dados já ficam salvos na nuvem.', async () => {
      await Cloud.signOut();
      location.reload();
    });
  },
  
  unlockApp() {
    const authScreen = document.getElementById('auth-screen');
    if (authScreen) {
      authScreen.style.opacity = '0';
      authScreen.style.visibility = 'hidden';
      setTimeout(() => authScreen.remove(), 600);
    }
    Utils.toast(`Bem-vindo, ${Store.settings.get().userName}!`, 'success');
  },

  // ============================================
  // PROFILE & SETTINGS
  // ============================================
  updateProfileUI() {
    const settings = Store.settings.get();
    const name = settings.userName || 'Usuário';
    const avatar = settings.avatarImage;
    
    // Update Sidebar
    const sbName = document.getElementById('sidebar-user-name');
    const sbInitial = document.getElementById('sidebar-avatar-initial');
    const sbImg = document.getElementById('sidebar-avatar-img');
    
    if (sbName) sbName.textContent = name;
    if (sbInitial && sbImg) {
      if (avatar) {
        sbImg.src = avatar;
        sbImg.style.display = 'block';
        sbInitial.style.display = 'none';
      } else {
        sbImg.style.display = 'none';
        sbInitial.style.display = 'block';
        sbInitial.textContent = name.charAt(0).toUpperCase();
      }
    }

    // Update Mobile Drawer Profile
    const mbName = document.getElementById('mobile-user-name');
    const mbInitial = document.getElementById('mobile-avatar-initial');
    const mbImg = document.getElementById('mobile-avatar-img');
    if (mbName) mbName.textContent = name;
    if (mbInitial && mbImg) {
      if (avatar) {
        mbImg.src = avatar;
        mbImg.style.display = 'block';
        mbInitial.style.display = 'none';
      } else {
        mbImg.style.display = 'none';
        mbInitial.style.display = 'block';
        mbInitial.textContent = name.charAt(0).toUpperCase();
      }
    }

    // Update Modal
    const modalInitial = document.getElementById('profile-modal-initial');
    const modalImg = document.getElementById('profile-modal-img');
    const btnRemove = document.getElementById('profile-avatar-remove');
    
    if (modalInitial && modalImg) {
      if (avatar) {
        modalImg.src = avatar;
        modalImg.style.display = 'block';
        modalInitial.style.display = 'none';
        if (btnRemove) btnRemove.style.display = 'inline-block';
      } else {
        modalImg.style.display = 'none';
        modalInitial.style.display = 'block';
        modalInitial.textContent = name.charAt(0).toUpperCase();
        if (btnRemove) btnRemove.style.display = 'none';
      }
    }
  },

  handleAvatarUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // Check if it's an image
    if (!file.type.startsWith('image/')) {
      Utils.toast('Por favor, selecione uma imagem válida.', 'error');
      return;
    }
    
    // Check size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      Utils.toast('A imagem deve ter no máximo 2MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Image = e.target.result;
      Store.settings.save({ avatarImage: base64Image });
      this.updateProfileUI();
      Utils.toast('Foto de perfil atualizada!', 'success');
    };
    reader.readAsDataURL(file);
    event.target.value = ''; // reset input
  },

  removeAvatar() {
    Store.settings.save({ avatarImage: null });
    this.updateProfileUI();
    Utils.toast('Foto de perfil removida.', 'success');
  },

  openProfile() {
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    const userName = Store.settings.get().userName || 'Usuário';
    const userEmail = Store._get('auth_email') || '';
    document.getElementById('profile-name-input').value = userName;
    
    const emailInput = document.getElementById('profile-email-input');
    if (emailInput) emailInput.value = userEmail;
    const passInput = document.getElementById('profile-pass-input');
    if (passInput) passInput.value = '';
    
    this.updateProfileUI();
    this._renderProfileShowcase(userName, userEmail);
    this.switchProfileTab('overview');
    if (typeof PWA !== 'undefined' && typeof PWA.updateNotificationUI === 'function') {
      PWA.updateNotificationUI();
    }
    modal.classList.add('active');
  },

  switchProfileTab(tabName) {
    const modal = document.getElementById('profile-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-prof-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-prof-tab') === tabName);
    });
    modal.querySelectorAll('.kh-prof-pane').forEach(pane => {
      pane.classList.toggle('active', pane.id === `kh-prof-pane-${tabName}`);
    });
  },

  _renderProfileShowcase(userName, userEmail) {
    const habits = (Store.habits && Store.habits.getAll) ? Store.habits.getAll() : [];
    const sessions = (Store.timer && Store.timer.getSessions) ? Store.timer.getSessions() : [];
    const goals = (Store.goals && Store.goals.getAll) ? Store.goals.getAll() : [];
    const achievements = (Store.achievements && Store.achievements.getAll) ? Store.achievements.getAll() : [];

    let totalCheckins = 0;
    let bestStreak = 0;
    habits.forEach(h => {
      const checks = h.checks ? Object.values(h.checks).filter(Boolean).length : 0;
      totalCheckins += checks;
      const st = Store.habits.getStreak ? Store.habits.getStreak(h.id) : 0;
      if (st > bestStreak) bestStreak = st;
    });

    const totalFocusMs = sessions.reduce((acc, s) => acc + (Number(s.duration) || 0), 0);
    const totalFocusHours = Math.round((totalFocusMs / 3600000) * 10) / 10;
    const completedGoals = goals.filter(g => g.completed || Number(g.progress) >= 100).length;
    const totalMilestones = completedGoals + achievements.length;

    // XP Real baseado em progresso no Korhaven
    const xp = (totalCheckins * 20) + Math.round(totalFocusHours * 35) + (totalMilestones * 80) + (bestStreak * 15);
    const level = Math.max(1, Math.floor(xp / 250) + 1);
    const xpInLevel = xp % 250;
    const xpPct = Math.min(100, Math.round((xpInLevel / 250) * 100));
    const ranks = ['Iniciante', 'Constante', 'Disciplinado', 'Estrategista', 'Mestre', 'Lendário'];
    const rankLabel = ranks[Math.min(ranks.length - 1, Math.floor((level - 1) / 2))];

    const nameEl = document.getElementById('kh-prof-display-name');
    const subEl = document.getElementById('kh-prof-display-sub');
    const lvlEl = document.getElementById('kh-prof-lvl-pill');
    const rankEl = document.getElementById('kh-prof-rank-label');
    const xpEl = document.getElementById('kh-prof-xp-label');
    const fillEl = document.getElementById('kh-prof-xp-fill');

    if (nameEl) nameEl.textContent = userName || 'Usuário';
    const isAdmin = this.isAdmin();
    if (subEl) subEl.textContent = `${userEmail ? `${userEmail} · ` : ''}${isAdmin ? 'Administrador (Dono)' : rankLabel}`;
    this._updateAdminUI();
    if (lvlEl) lvlEl.textContent = `LVL ${level}`;
    if (rankEl) rankEl.textContent = `Patente: ${rankLabel}`;
    if (xpEl) xpEl.textContent = `${xpInLevel} / 250 XP`;
    if (fillEl) fillEl.style.width = `${xpPct}%`;

    const kpiEl = document.getElementById('kh-prof-kpi-grid');
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="kh-prof-kpi">
          <span class="kh-prof-kpi-label">Melhor Streak</span>
          <strong class="kh-prof-kpi-val" style="color:#fbbf24;">${bestStreak}d</strong>
        </div>
        <div class="kh-prof-kpi">
          <span class="kh-prof-kpi-label">Hábitos Feitos</span>
          <strong class="kh-prof-kpi-val" style="color:#4ade80;">${totalCheckins}</strong>
        </div>
        <div class="kh-prof-kpi">
          <span class="kh-prof-kpi-label">Horas de Foco</span>
          <strong class="kh-prof-kpi-val" style="color:#60a5fa;">${totalFocusHours}h</strong>
        </div>
        <div class="kh-prof-kpi">
          <span class="kh-prof-kpi-label">Conquistas</span>
          <strong class="kh-prof-kpi-val" style="color:#c084fc;">${totalMilestones}</strong>
        </div>
      `;
    }

    const awards = [
      {
        id: 'first_step', title: 'Primeiro Passo', tier: 'Bronze', color: '#f59e0b',
        cur: totalCheckins, target: 1, desc: 'Concluir o 1º hábito',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
      },
      {
        id: 'streak_7', title: 'Chama Acesa', tier: 'Prata', color: '#38bdf8',
        cur: bestStreak, target: 7, desc: '7 dias seguidos em um hábito',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`
      },
      {
        id: 'focus_10h', title: 'Foco de Aço', tier: 'Ouro', color: '#fbbf24',
        cur: totalFocusHours, target: 10, desc: 'Acumular 10h no cronômetro',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
      },
      {
        id: 'habits_30', title: 'Mente Blindada', tier: 'Platina', color: '#a855f7',
        cur: totalCheckins, target: 30, desc: '30 check-ins de hábitos',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`
      },
      {
        id: 'goals_3', title: 'Arquiteto', tier: 'Diamante', color: '#22d3ee',
        cur: totalMilestones, target: 3, desc: '3 metas ou conquistas',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
      },
      {
        id: 'legend', title: 'Lenda Korhaven', tier: 'Lendário', color: '#f43f5e',
        cur: bestStreak, target: 30, desc: '30 dias seguidos de streak',
        svg: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`
      }
    ];

    const countEl = document.getElementById('kh-prof-awards-count');
    const gridEl = document.getElementById('kh-prof-awards-grid');
    if (typeof TimerAwards !== 'undefined' && gridEl) {
      const preview = TimerAwards.renderProfilePreview();
      if (countEl) countEl.textContent = isAdmin ? `Admin (${preview.totalCount}/${preview.totalCount})` : `${preview.unlockedCount} conquistada(s)`;
      gridEl.innerHTML = preview.html;
    } else if (gridEl) {
      const unlockedAwards = isAdmin ? awards : awards.filter(a => a.cur >= a.target);
      if (countEl) countEl.textContent = `${unlockedAwards.length} conquistada(s)`;
      gridEl.innerHTML = unlockedAwards.length ? unlockedAwards.map(a => {
        const unlocked = isAdmin || a.cur >= a.target;
        const pct = unlocked ? 100 : Math.min(100, Math.round((a.cur / a.target) * 100));
        return `
          <div class="kh-award-card ${unlocked ? 'is-unlocked' : 'is-locked'}" style="--award-accent:${a.color};" onclick="Utils.toast('${a.title} (${a.tier}): ${a.cur}/${a.target} — ${a.desc}', 'success')">
            <div class="kh-award-ico">${a.svg}</div>
            <div class="kh-award-title">${a.title}</div>
            <div class="kh-award-tier">${a.tier}</div>
            <div class="kh-award-bar"><div class="kh-award-bar-fill" style="width:${pct}%;"></div></div>
          </div>
        `;
      }).join('') : `<div class="kh-studio-hint" style="grid-column:1/-1;text-align:center;padding:18px 10px;">Nenhuma medalha conquistada ainda.</div>`;
    }
  },

  toggleSidebar() {
    const collapsed = document.body.classList.toggle('sidebar-collapsed');
    try { localStorage.setItem('korhaven_sidebar_collapsed', collapsed ? '1' : '0'); } catch (e) {}
  },

  isAdmin() {
    const s = Store.settings.get() || {};
    return s.isAdmin === true;
  },

  _updateAdminUI() {
    const isAdmin = this.isAdmin();
    const badge = document.getElementById('kh-admin-badge');
    const btn = document.getElementById('kh-admin-toggle-btn');
    const tools = document.getElementById('kh-admin-tools');
    const emailEl = document.getElementById('kh-admin-email');
    const email = Store._get('auth_email') || (typeof Cloud !== 'undefined' ? Cloud.getSession?.()?.user?.email : '') || 'Conta local';
    if (emailEl) emailEl.textContent = email;
    if (badge) {
      badge.textContent = isAdmin ? 'ADMIN ATIVO' : 'Padrão';
      badge.style.background = isAdmin ? 'rgba(16, 185, 129, 0.18)' : '';
      badge.style.color = isAdmin ? '#34d399' : '';
      badge.style.borderColor = isAdmin ? 'rgba(16, 185, 129, 0.4)' : '';
    }
    if (btn) btn.textContent = isAdmin ? 'Desativar Modo Administrador' : 'Ativar Modo Administrador (Dono)';
    if (tools) tools.style.display = isAdmin ? 'flex' : 'none';
  },

  toggleAdminMode() {
    const next = !this.isAdmin();
    const email = Store._get('auth_email') || (typeof Cloud !== 'undefined' ? Cloud.getSession?.()?.user?.email : '') || '';
    Store.settings.save({ isAdmin: next, ...(next && email ? { adminEmail: email } : {}) });
    if (typeof Cloud !== 'undefined' && Cloud.hasSession()) Cloud.pushNow().catch(() => {});
    this.updateProfileUI();
    Utils.toast(next ? 'Modo Administrador ativado! Todas as medalhas e funções liberadas.' : 'Modo Administrador desativado.', next ? 'success' : 'info');
  },

  closeProfile() {
    const modal = document.getElementById('profile-modal');
    if (modal) modal.classList.remove('active');
  },

  async saveProfile() {
    const name = document.getElementById('profile-name-input').value.trim() || 'Usuário';
    Store.settings.save({ userName: name });
    
    const emailInput = document.getElementById('profile-email-input');
    const newEmail = emailInput ? emailInput.value.trim() : '';
    if (newEmail) {
      Store._set('auth_email', newEmail);
    }
    
    const passInput = document.getElementById('profile-pass-input');
    const newPass = passInput ? passInput.value.trim() : '';
    if (newPass) {
      if (newPass.length < 6) {
        Utils.toast('A nova senha deve ter pelo menos 6 caracteres.', 'warning');
        return;
      }
      if (typeof Cloud !== 'undefined' && Cloud.hasSession()) {
        const res = await Cloud.updateUser({ password: newPass });
        if (!res.ok) {
          Utils.toast(res.error || 'Erro ao atualizar senha na nuvem.', 'error');
          return;
        }
      }
    }

    if (typeof Cloud !== 'undefined' && Cloud.hasSession()) {
      Cloud.pushNow().catch(() => {});
    }

    this.updateProfileUI();
    this.closeProfile();
    Utils.toast('Perfil salvo com sucesso!', 'success');
  },

  exportData() {
    const data = Store.exportAll();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `korhaven_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    Utils.toast('Backup exportado com sucesso!', 'success');
  },

  importData(event) {
    let file;
    // If event is provided (from input onchange), use it. Otherwise, create input dynamically.
    if (event && event.target && event.target.files) {
      file = event.target.files[0];
      this._handleFileUpload(file, event.target);
    } else {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = (e) => {
        this._handleFileUpload(e.target.files[0], null);
      };
      input.click();
    }
  },

  _handleFileUpload(file, inputElement) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        Utils.confirm('Isso substituirá todos os dados atuais. Deseja continuar?', () => {
          Store.importAll(data);
          if (window.PWA && typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => {});
          Utils.toast('Dados importados com sucesso! 🎉', 'success');
          setTimeout(() => window.location.reload(), 1500);
        });
      } catch (err) {
        Utils.toast('Erro ao importar: arquivo inválido', 'danger');
      }
      if (inputElement) inputElement.value = ''; // Reset input
    };
    reader.readAsText(file);
  },

  wipeData() {
    Utils.confirm(
      'Tem certeza de que deseja apagar TODOS os seus dados? Esta ação não pode ser desfeita.',
      () => {
        localStorage.clear();
        Utils.toast('Todos os dados foram apagados.', 'success');
        setTimeout(() => window.location.reload(), 1000);
      }
    );
  }
};

// ---- Initialize ----
document.addEventListener('DOMContentLoaded', () => App.init());
