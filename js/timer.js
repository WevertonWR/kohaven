/* ============================================
   KORHAVEN — Timer / Productivity Module
   (Revisado: fixes de RAF, persistência, UX)
   ============================================ */

const Timer = {
  _rafId: null,
  _startTime: null,
  _elapsed: 0,
  _state: 'stopped', // stopped, running, paused
  _pausedAt: 0,
  _sessionName: '',
  _sessionCategory: '',
  _sessionHabitId: null,
  _startIso: null,
  _presetMinutes: 0,
  _totalPaused: 0,
  _segments: [],
  _avgPeriod: 'month',
  _avgMode: 'calendar',
  _avgMonthKey: null,
  _avgPrefsLoaded: false,
  _journeyDate: null,
  _journeyMode: 'window',
  _journeyOpen: false,
  _journeySelected: null,
  _journeyShowAll: false,
  _journeyPrefsLoaded: false,
  _journeyLastTick: 0,

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  _loadJourneyPrefs() {
    if (this._journeyPrefsLoaded) return;
    this._journeyPrefsLoaded = true;
    try {
      const raw = localStorage.getItem('korhaven_timer_journey_prefs');
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (prefs && ['window', '24h'].includes(prefs.mode)) this._journeyMode = prefs.mode;
    } catch (e) {}
  },

  _saveJourneyPrefs() {
    try {
      localStorage.setItem('korhaven_timer_journey_prefs', JSON.stringify({
        mode: this._journeyMode
      }));
    } catch (e) {}
  },

  _getLiveActiveState() {
    if (this._state === 'stopped' || !this._startTime) return null;
    return {
      state: this._state,
      startTime: this._startTime,
      startIso: this._startIso,
      elapsed: this._elapsed,
      pausedAt: this._pausedAt,
      totalPaused: this._totalPaused || 0,
      sessionName: this._sessionName || '',
      sessionCategory: this._sessionCategory || '',
      segments: Array.isArray(this._segments) ? this._segments : []
    };
  },

  setJourneyMode(mode) {
    if (!['window', '24h'].includes(mode)) return;
    this._journeyMode = mode;
    this._saveJourneyPrefs();
    this._refreshJourneyCard(true);
  },

  shiftJourneyDate(delta) {
    const todayIso = Utils.today();
    const cur = this._journeyDate || todayIso;
    const d = new Date(Number(cur.slice(0, 4)), Number(cur.slice(5, 7)) - 1, Number(cur.slice(8, 10)), 12, 0, 0);
    d.setDate(d.getDate() + delta);
    const nextIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (nextIso > todayIso) return;
    this._journeyDate = nextIso;
    this._journeySelected = null;
    this._journeyShowAll = false;
    this._refreshJourneyCard(true);
  },

  jumpJourneyDate(dateIso) {
    const todayIso = Utils.today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || '')) || dateIso > todayIso) return;
    this._journeyDate = dateIso;
    this._journeySelected = null;
    this._journeyShowAll = false;
    this._refreshJourneyCard(true);
  },

  selectJourneyBlock(blockId) {
    this._journeySelected = blockId ? { kind: 'block', id: blockId } : null;
    this._updateJourneyInspector();
    document.querySelectorAll('.kh-j-block').forEach(el => {
      el.classList.toggle('is-selected', Boolean(blockId && el.dataset.blockId === blockId));
      el.setAttribute('aria-pressed', blockId && el.dataset.blockId === blockId ? 'true' : 'false');
    });
    document.querySelectorAll('.kh-j-bar-btn').forEach(el => {
      el.classList.remove('is-selected');
      el.setAttribute('aria-pressed', 'false');
    });
  },

  selectJourneyHour(hour) {
    this._journeySelected = { kind: 'hour', hour: Number(hour) };
    this._updateJourneyInspector();
    document.querySelectorAll('.kh-j-bar-btn').forEach(el => {
      const active = Number(el.dataset.hour) === Number(hour);
      el.classList.toggle('is-selected', active);
      el.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('.kh-j-block').forEach(el => {
      el.classList.remove('is-selected');
      el.setAttribute('aria-pressed', 'false');
    });
  },

  toggleJourneyEvents() {
    this._journeyShowAll = !this._journeyShowAll;
    this._refreshJourneyCard(false);
  },

  _getJourneyContext() {
    this._loadJourneyPrefs();
    const todayIso = Utils.today();
    if (!this._journeyDate || this._journeyDate > todayIso) this._journeyDate = todayIso;
    const journey = Store.timer.getDayJourney(this._journeyDate, { activeState: this._getLiveActiveState() });
    return { todayIso, journey };
  },

  _getJourneyScaleBounds(journey) {
    const isWindow = this._journeyMode === 'window';
    const scaleStartH = isWindow ? journey.windowStartHour : 0;
    const scaleEndH = isWindow ? journey.windowEndHour : 24;
    const scaleHours = Math.max(1, scaleEndH - scaleStartH);
    const scaleStartMs = journey.dayStartMs + scaleStartH * 3600000;
    const scaleSpanMs = scaleHours * 3600000;
    return { isWindow, scaleStartH, scaleEndH, scaleHours, scaleStartMs, scaleSpanMs };
  },

  _buildJourneyLiveChipHtml(journey) {
    if (!journey || !journey.hasLiveSession) return '';
    const isPaused = journey.liveState === 'paused';
    const cls = isPaused ? 'is-paused' : 'is-running';
    const txt = isPaused ? 'Pausado' : 'Ao vivo';
    return `<span class="kh-j-live-chip ${cls}"><span class="kh-j-live-dot" aria-hidden="true"></span>${txt}</span>`;
  },

  _buildJourneySummaryHtml(journey, todayIso) {
    if (!journey) return 'Toque para abrir a escala horária';
    const parts = [];
    if (!journey.isToday) {
      parts.push(`<span class="kh-j-sum-date">${this._esc(this._fmtJourneyDateLabel(journey.dateIso, todayIso))}</span>`);
    }
    if (journey.sessionCount === 0) {
      parts.push(journey.isToday ? 'Sem sessões hoje · toque para explorar' : 'Sem sessões registradas');
      return parts.join('<span class="kh-j-sum-dot" aria-hidden="true">·</span>');
    }
    parts.push(`<strong class="kh-j-sum-focus">${this._esc(this._fmtJourneyDur(journey.focusMs))} foco</strong>`);
    if (journey.totalRestMs > 0) {
      parts.push(`${this._esc(this._fmtJourneyDur(journey.totalRestMs))} pausa`);
    }
    if (journey.firstStartLabel && journey.lastEndLabel) {
      parts.push(`<span class="kh-j-sum-range">${this._esc(journey.firstStartLabel)} — ${this._esc(journey.lastEndLabel)}</span>`);
    }
    return parts.join('<span class="kh-j-sum-dot" aria-hidden="true">·</span>');
  },

  _buildJourneyPreviewBarHtml(journey) {
    if (!journey || journey.sessionCount === 0) {
      return '<span class="kh-j-preview-track is-empty"></span>';
    }
    const { scaleStartMs, scaleSpanMs } = this._getJourneyScaleBounds(journey);
    const segs = journey.blocks.map((b) => {
      const clippedStart = Math.max(scaleStartMs, b.startMs);
      const clippedEnd = Math.min(scaleStartMs + scaleSpanMs, b.endMs);
      if (clippedEnd <= clippedStart) return '';
      const leftPct = ((clippedStart - scaleStartMs) / scaleSpanMs) * 100;
      const widthPct = Math.max(0.8, ((clippedEnd - clippedStart) / scaleSpanMs) * 100);
      return `<span class="kh-j-preview-seg is-${b.type}${b.isLive ? ' is-live' : ''}" style="left:${leftPct.toFixed(3)}%;width:${widthPct.toFixed(3)}%;"></span>`;
    }).join('');

    let nowTick = '';
    if (journey.isToday && journey.nowMs >= scaleStartMs && journey.nowMs <= scaleStartMs + scaleSpanMs) {
      const nowPct = ((journey.nowMs - scaleStartMs) / scaleSpanMs) * 100;
      nowTick = `<span class="kh-j-preview-now" style="left:${nowPct.toFixed(3)}%;"></span>`;
    }
    return `<span class="kh-j-preview-track">${segs}${nowTick}</span>`;
  },

  _updateJourneyHeaderSlots(journey, todayIso) {
    const chipSlot = document.getElementById('kh-j-live-chip-slot');
    if (chipSlot) chipSlot.innerHTML = this._buildJourneyLiveChipHtml(journey);
    const sumSlot = document.getElementById('kh-j-toggle-summary');
    if (sumSlot) sumSlot.innerHTML = this._buildJourneySummaryHtml(journey, todayIso);
    const previewSlot = document.getElementById('kh-j-preview-bar');
    if (previewSlot) previewSlot.innerHTML = this._buildJourneyPreviewBarHtml(journey);
  },

  toggleJourneyOpen() {
    const card = document.getElementById('kh-timer-journey-card');
    const btn = document.getElementById('kh-j-toggle');
    const collapse = document.getElementById('kh-j-collapse');
    const bodyInner = document.getElementById('kh-j-body-inner');
    const cue = document.getElementById('kh-j-toggle-cue');
    if (!card || !btn || !collapse || !bodyInner) {
      this._journeyOpen = !this._journeyOpen;
      return;
    }

    const nextOpen = !this._journeyOpen;
    this._journeyOpen = nextOpen;

    if (nextOpen) {
      const ctx = this._getJourneyContext();
      // Populate panel before toggling .is-open so CSS grid animates smoothly to exact height
      bodyInner.innerHTML = this._renderJourneyBodyInner(ctx.journey, ctx.todayIso);
      this._updateJourneyHeaderSlots(ctx.journey, ctx.todayIso);
      collapse.removeAttribute('inert');
      void collapse.offsetHeight;
      card.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      if (cue) cue.textContent = 'Recolher';
      requestAnimationFrame(() => this._autoScrollJourneyTrack());
    } else {
      card.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      collapse.setAttribute('inert', '');
      if (cue) cue.textContent = 'Expandir';
    }
  },

  _refreshJourneyCard(autoCenter = false) {
    const el = document.getElementById('kh-timer-journey-card');
    if (!el) return;
    const ctx = this._getJourneyContext();
    this._updateJourneyHeaderSlots(ctx.journey, ctx.todayIso);
    if (!this._journeyOpen) return;

    const bodyInner = document.getElementById('kh-j-body-inner');
    if (!bodyInner) return;
    const prevScroller = bodyInner.querySelector('.kh-j-scroll');
    const prevScrollLeft = prevScroller ? prevScroller.scrollLeft : 0;
    const prevBarScroller = bodyInner.querySelector('.kh-j-bars-scroll');
    const prevBarScrollLeft = prevBarScroller ? prevBarScroller.scrollLeft : 0;
    bodyInner.innerHTML = this._renderJourneyBodyInner(ctx.journey, ctx.todayIso);
    if (autoCenter) {
      this._autoScrollJourneyTrack();
    } else {
      const nextScroller = bodyInner.querySelector('.kh-j-scroll');
      if (nextScroller && prevScrollLeft > 0) nextScroller.scrollLeft = prevScrollLeft;
      const nextBarScroller = bodyInner.querySelector('.kh-j-bars-scroll');
      if (nextBarScroller && prevBarScrollLeft > 0) nextBarScroller.scrollLeft = prevBarScrollLeft;
    }
  },

  _autoScrollJourneyTrack() {
    const scroller = document.querySelector('#kh-timer-journey-card .kh-j-scroll');
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 4) return;
    const anchor = scroller.querySelector('.kh-j-now-line') || scroller.querySelector('.kh-j-block');
    if (!anchor) return;
    const leftPct = parseFloat(anchor.style.left) || 0;
    const targetX = (leftPct / 100) * scroller.scrollWidth - scroller.clientWidth * 0.35;
    scroller.scrollLeft = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, targetX));
  },

  _fmtJourneyDur(ms) {
    const safe = Math.max(0, Math.round(ms || 0));
    if (safe < 60000) return `${Math.max(1, Math.round(safe / 1000))}s`;
    return Utils.formatDurationShort(safe);
  },

  _fmtJourneyDateLabel(dateIso, todayIso) {
    const dt = new Date(Number(dateIso.slice(0, 4)), Number(dateIso.slice(5, 7)) - 1, Number(dateIso.slice(8, 10)), 12, 0, 0);
    const rawFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).format(dt).replace(/\./g, '');
    const shortFmt = rawFmt ? rawFmt.charAt(0).toUpperCase() + rawFmt.slice(1) : rawFmt;
    if (dateIso === todayIso) return `Hoje · ${shortFmt}`;
    const ydt = new Date();
    ydt.setHours(12, 0, 0, 0);
    ydt.setDate(ydt.getDate() - 1);
    const yIso = `${ydt.getFullYear()}-${String(ydt.getMonth() + 1).padStart(2, '0')}-${String(ydt.getDate()).padStart(2, '0')}`;
    if (dateIso === yIso) return `Ontem · ${shortFmt}`;
    return shortFmt;
  },

  _buildInspectorHtml(journey) {
    if (!journey || journey.sessionCount === 0) {
      return `<span class="kh-j-inspector-muted">Inicie uma sessão ou navegue até um dia com registros para ver os horários de foco, pausas e retomadas.</span>`;
    }

    if (this._journeySelected && this._journeySelected.kind === 'block') {
      const b = journey.blocks.find(x => x.id === this._journeySelected.id);
      if (b) {
        const typeLabel = b.type === 'focus'
          ? (b.isLive ? 'Foco ao vivo' : 'Foco')
          : b.type === 'pause'
            ? (b.isLive ? 'Pausa em andamento' : 'Pausa')
            : 'Intervalo entre sessões';
        const dotCls = `is-${b.type}`;
        const legacyNote = b.untrackedPauseMs > 0
          ? ` · <span class="kh-j-inspector-warn">inclui ~${this._fmtJourneyDur(b.untrackedPauseMs)} em pausa s/ horário exato</span>`
          : '';
        return `
          <span class="kh-j-ins-badge ${dotCls}">${typeLabel}</span>
          <strong class="kh-j-ins-time">${b.startLabel} — ${b.endLabel}</strong>
          <span class="kh-j-ins-dur">${this._fmtJourneyDur(b.durationMs)}</span>
          <span class="kh-j-ins-sep">·</span>
          <span class="kh-j-ins-desc">${this._esc(b.sessionName)}${b.category && b.type !== 'gap' ? ` (${this._esc(b.category)})` : ''}${legacyNote}</span>
        `;
      }
    }

    if (this._journeySelected && this._journeySelected.kind === 'hour') {
      const h = journey.hourly[this._journeySelected.hour];
      if (h) {
        const range = `${String(h.hour).padStart(2, '0')}:00 — ${String((h.hour + 1) % 24).padStart(2, '0')}:00`;
        const parts = [];
        if (h.focusMs > 0) parts.push(`${this._fmtJourneyDur(h.focusMs)} foco`);
        if (h.pauseMs > 0) parts.push(`${this._fmtJourneyDur(h.pauseMs)} pausa`);
        if (h.gapMs > 0 && h.focusMs === 0 && h.pauseMs === 0) parts.push(`${this._fmtJourneyDur(h.gapMs)} intervalo`);
        const detail = parts.length ? parts.join(' · ') : 'Sem atividade registrada nesta hora';
        return `
          <span class="kh-j-ins-badge is-hour">Hora</span>
          <strong class="kh-j-ins-time">${range}</strong>
          <span class="kh-j-ins-sep">·</span>
          <span class="kh-j-ins-desc">${detail}</span>
        `;
      }
    }

    // Default contextual summary
    if (journey.hasLiveSession) {
      const liveText = journey.liveState === 'paused' ? 'Cronômetro pausado agora' : 'Cronômetro ativo agora';
      const dotCls = journey.liveState === 'paused' ? 'is-pause' : 'is-focus';
      return `
        <span class="kh-j-ins-badge ${dotCls}">${liveText}</span>
        <span class="kh-j-ins-desc">Toque em qualquer bloco da escala ou barra de hora para inspecionar o intervalo exato.</span>
      `;
    }

    const peakText = journey.peakHour
      ? `Pico de foco em <strong>${journey.peakHour.rangeLabel}</strong> (${this._fmtJourneyDur(journey.peakHour.focusMs)})`
      : '';
    return `
      <span class="kh-j-ins-badge is-hour">Resumo</span>
      <span class="kh-j-ins-desc">Aproveitamento da janela: <strong>${journey.efficiencyPct}%</strong>${peakText ? ` · ${peakText}` : ''} · Toque num bloco para ver detalhes.</span>
    `;
  },

  _updateJourneyInspector() {
    const ins = document.getElementById('kh-j-inspector');
    if (!ins) return;
    const journey = Store.timer.getDayJourney(this._journeyDate || Utils.today(), { activeState: this._getLiveActiveState() });
    ins.innerHTML = this._buildInspectorHtml(journey);
  },

  _renderJourneyBodyInner(journey, todayIso) {
    const { isWindow, scaleStartH, scaleEndH, scaleHours, scaleStartMs, scaleSpanMs } = this._getJourneyScaleBounds(journey);

    // Tick interval chosen for zero overlap
    const tickStep = scaleHours <= 10 ? 1 : (scaleHours <= 16 ? 2 : 3);
    const ticks = [];
    for (let h = scaleStartH; h <= scaleEndH; h++) {
      if ((h - scaleStartH) % tickStep === 0 || h === scaleEndH) {
        const pct = ((h - scaleStartH) / scaleHours) * 100;
        const align = h === scaleStartH ? 'is-start' : (h === scaleEndH ? 'is-end' : '');
        ticks.push(`<span class="kh-j-tick ${align}" style="left:${pct.toFixed(3)}%;">${String(h === 24 ? 24 : h).padStart(2, '0')}h</span>`);
      }
    }

    // Subtle hourly grid lines
    const gridLines = [];
    for (let h = scaleStartH; h <= scaleEndH; h++) {
      const pct = ((h - scaleStartH) / scaleHours) * 100;
      gridLines.push(`<span class="kh-j-gridline ${h % 2 === 0 ? 'is-major' : ''}" style="left:${pct.toFixed(3)}%;"></span>`);
    }

    // Blocks mapped onto [scaleStartMs, scaleStartMs + scaleSpanMs]
    const trackBlocksHtml = journey.blocks.map((b) => {
      const clippedStart = Math.max(scaleStartMs, b.startMs);
      const clippedEnd = Math.min(scaleStartMs + scaleSpanMs, b.endMs);
      if (clippedEnd <= clippedStart) return '';
      const leftPct = ((clippedStart - scaleStartMs) / scaleSpanMs) * 100;
      const widthPct = Math.max(0.45, ((clippedEnd - clippedStart) / scaleSpanMs) * 100);
      const isSelected = this._journeySelected && this._journeySelected.kind === 'block' && this._journeySelected.id === b.id;
      const labelType = b.type === 'focus' ? 'Foco' : (b.type === 'pause' ? 'Pausa' : 'Intervalo');
      const ariaLabel = `${labelType}: ${b.startLabel} até ${b.endLabel}, ${this._fmtJourneyDur(b.durationMs)}${b.sessionName ? ', ' + b.sessionName : ''}`;
      const showInlineLabel = b.type === 'focus' && widthPct >= 14;

      return `
        <button type="button"
                class="kh-j-block is-${b.type}${b.isLive ? ' is-live' : ''}${isSelected ? ' is-selected' : ''}"
                data-block-id="${this._esc(b.id)}"
                style="left:${leftPct.toFixed(3)}%;width:${widthPct.toFixed(3)}%;"
                aria-label="${this._esc(ariaLabel)}"
                aria-pressed="${isSelected ? 'true' : 'false'}"
                title="${this._esc(ariaLabel)}"
                onclick="Timer.selectJourneyBlock('${this._esc(b.id)}')">
          ${showInlineLabel ? `<span class="kh-j-block-label">${this._esc(this._fmtJourneyDur(b.durationMs))}</span>` : ''}
        </button>
      `;
    }).join('');

    // Now line (only when viewing today and now falls inside the selected scale)
    let nowLineHtml = '';
    if (journey.isToday && journey.nowMs >= scaleStartMs && journey.nowMs <= scaleStartMs + scaleSpanMs) {
      const nowPct = ((journey.nowMs - scaleStartMs) / scaleSpanMs) * 100;
      const edgeCls = nowPct < 8 ? ' is-near-start' : (nowPct > 92 ? ' is-near-end' : '');
      nowLineHtml = `
        <div class="kh-j-now-line${edgeCls}" id="kh-j-now-line" style="left:${nowPct.toFixed(3)}%;" aria-hidden="true">
          <span class="kh-j-now-tag">${journey.nowLabel}</span>
        </div>
      `;
    }

    // Hourly rhythm stacked bars (focus vs pause per hour)
    const barHours = [];
    for (let h = scaleStartH; h < scaleEndH; h++) barHours.push(journey.hourly[h]);
    const barMaxMs = Math.max(3600000, ...barHours.map(x => x.focusMs + x.pauseMs));
    const barsMinWidth = barHours.length > 14 ? `style="--bar-count:${barHours.length};min-width:${Math.max(440, barHours.length * 22)}px;"` : `style="--bar-count:${barHours.length};"`;
    const barsHtml = barHours.map((h) => {
      const focusH = h.focusMs > 0 ? Math.max(4, Math.min(100, (h.focusMs / barMaxMs) * 100)) : 0;
      const pauseH = h.pauseMs > 0 ? Math.max(4, Math.min(100 - focusH, (h.pauseMs / barMaxMs) * 100)) : 0;
      const isPeak = journey.peakHour && journey.peakHour.hour === h.hour;
      const isSelected = this._journeySelected && this._journeySelected.kind === 'hour' && this._journeySelected.hour === h.hour;
      const totalActive = h.focusMs + h.pauseMs;
      const aria = `${String(h.hour).padStart(2, '0')}h: ${h.focusMs > 0 ? this._fmtJourneyDur(h.focusMs) + ' foco' : 'sem foco'}${h.pauseMs > 0 ? ', ' + this._fmtJourneyDur(h.pauseMs) + ' pausa' : ''}`;
      const showLabel = scaleHours <= 12 || (h.hour - scaleStartH) % (scaleHours <= 16 ? 2 : 3) === 0;
      return `
        <button type="button"
                class="kh-j-bar-btn${isPeak ? ' is-peak' : ''}${isSelected ? ' is-selected' : ''}${totalActive === 0 ? ' is-empty' : ''}"
                data-hour="${h.hour}"
                aria-label="${this._esc(aria)}"
                aria-pressed="${isSelected ? 'true' : 'false'}"
                title="${this._esc(aria)}"
                onclick="Timer.selectJourneyHour(${h.hour})">
          <span class="kh-j-bar-track">
            ${pauseH > 0 ? `<span class="kh-j-bar-seg is-pause" style="height:${pauseH.toFixed(2)}%;"></span>` : ''}
            ${focusH > 0 ? `<span class="kh-j-bar-seg is-focus" style="height:${focusH.toFixed(2)}%;"></span>` : ''}
          </span>
          <span class="kh-j-bar-lbl">${showLabel ? String(h.hour).padStart(2, '0') : '&nbsp;'}</span>
        </button>
      `;
    }).join('');

    // Chronological event log (start, pause, resume, gap, end)
    const eventCap = 8;
    const allEvents = journey.events;
    const visibleEvents = this._journeyShowAll ? allEvents : allEvents.slice(0, eventCap);
    const hasMoreEvents = allEvents.length > eventCap;

    const eventsHtml = visibleEvents.map((ev) => {
      const iconSvg = ev.type === 'pause'
        ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="9" y1="6" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="18"/></svg>`
        : ev.type === 'gap'
          ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`
          : ev.type === 'end'
            ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>`
            : `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="8 6 19 12 8 18 8 6"/></svg>`;
      return `
        <li class="kh-j-ev is-${ev.type}${ev.isLive ? ' is-live' : ''}">
          <span class="kh-j-ev-time">${ev.timeLabel}${ev.endLabel && ev.type !== 'end' ? `<small>${ev.endLabel}</small>` : ''}</span>
          <span class="kh-j-ev-node" aria-hidden="true">${iconSvg}</span>
          <div class="kh-j-ev-body">
            <div class="kh-j-ev-title">${this._esc(ev.title)}${ev.isLive ? '<span class="kh-j-live-pill">Ao vivo</span>' : ''}</div>
            <div class="kh-j-ev-detail">${this._esc(ev.detail)}</div>
          </div>
          ${ev.durationMs > 0 ? `<span class="kh-j-ev-dur">${this._fmtJourneyDur(ev.durationMs)}</span>` : ''}
        </li>
      `;
    }).join('');

    const canNextDay = this._journeyDate < todayIso;
    const totalRestCount = journey.pauseCount + journey.gapCount;
    const restSub = (() => {
      const bits = [];
      if (journey.pauseCount > 0) bits.push(`${journey.pauseCount} ${journey.pauseCount === 1 ? 'pausa' : 'pausas'}`);
      if (journey.gapCount > 0) bits.push(`${journey.gapCount} ${journey.gapCount === 1 ? 'intervalo' : 'intervalos'}`);
      if (journey.untrackedPauseMs > 0) bits.push(`~${this._fmtJourneyDur(journey.untrackedPauseMs)} s/ hora exata`);
      return bits.length ? bits.join(' · ') : (journey.sessionCount > 0 ? 'Sem pausas registradas' : 'Sem registros');
    })();

    const minTrackWidth = !isWindow ? 680 : (scaleHours > 9 ? 580 : 0);
    const trackStyle = minTrackWidth ? `style="min-width:${minTrackWidth}px;"` : '';

    return `
      <div class="kh-j-toolbar">
        <p class="kh-j-sub">Escala horária com blocos de foco, pausas e retomadas</p>

        <div class="kh-j-controls">
          <div class="kh-j-date-nav" role="group" aria-label="Selecionar dia da jornada">
            <button type="button" class="kh-j-nav-btn" onclick="Timer.shiftJourneyDate(-1)" aria-label="Dia anterior">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span class="kh-j-date-label">${this._fmtJourneyDateLabel(journey.dateIso, todayIso)}</span>
            <button type="button" class="kh-j-nav-btn" onclick="Timer.shiftJourneyDate(1)" ${canNextDay ? '' : 'disabled'} aria-label="Próximo dia">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>

          ${!journey.isToday ? `
            <button type="button" class="kh-j-today-btn" onclick="Timer.jumpJourneyDate('${todayIso}')">Hoje</button>
          ` : ''}

          <div class="kh-j-mode-switch" role="group" aria-label="Escala de horas">
            <button type="button" class="kh-j-mode-btn${isWindow ? ' active' : ''}" aria-pressed="${isWindow ? 'true' : 'false'}" onclick="Timer.setJourneyMode('window')">Jornada</button>
            <button type="button" class="kh-j-mode-btn${!isWindow ? ' active' : ''}" aria-pressed="${!isWindow ? 'true' : 'false'}" onclick="Timer.setJourneyMode('24h')">24h</button>
          </div>
        </div>
      </div>

      <!-- KPI Summary Strip -->
      <div class="kh-j-kpis">
        <div class="kh-j-kpi">
          <span class="kh-j-kpi-label">Foco líquido</span>
          <strong class="kh-j-kpi-val">${journey.sessionCount > 0 ? this._fmtJourneyDur(journey.focusMs) : '0m'}</strong>
          <span class="kh-j-kpi-sub">${journey.sessionCount > 0 ? `${journey.efficiencyPct}% da janela` : 'Nenhuma sessão'}</span>
        </div>
        <div class="kh-j-kpi">
          <span class="kh-j-kpi-label">Pausas e intervalos</span>
          <strong class="kh-j-kpi-val">${totalRestCount > 0 || journey.untrackedPauseMs > 0 ? this._fmtJourneyDur(journey.totalRestMs) : '0m'}</strong>
          <span class="kh-j-kpi-sub">${restSub}</span>
        </div>
        <div class="kh-j-kpi">
          <span class="kh-j-kpi-label">Janela do dia</span>
          <strong class="kh-j-kpi-val kh-j-kpi-range">${journey.firstStartLabel} — ${journey.lastEndLabel}</strong>
          <span class="kh-j-kpi-sub">${journey.spanMs > 0 ? `${this._fmtJourneyDur(journey.spanMs)} de amplitude` : 'Aguardando início'}</span>
        </div>
        <div class="kh-j-kpi">
          <span class="kh-j-kpi-label">Maior bloco contínuo</span>
          <strong class="kh-j-kpi-val">${journey.longestFocusMs > 0 ? this._fmtJourneyDur(journey.longestFocusMs) : '--'}</strong>
          <span class="kh-j-kpi-sub">${journey.longestFocusMeta ? `${journey.longestFocusMeta.startLabel}–${journey.longestFocusMeta.endLabel}` : 'Sem foco contínuo'}</span>
        </div>
      </div>

      ${journey.sessionCount > 0 ? `
        <!-- Escala de Horas (Gantt / Timeline) -->
        <div class="kh-j-timeline-section">
          <div class="kh-j-section-bar">
            <span class="kh-j-section-title">Escala de horas (${String(scaleStartH).padStart(2, '0')}h — ${String(scaleEndH).padStart(2, '0')}h)</span>
            <div class="kh-j-legend" aria-label="Legenda da escala">
              <span class="kh-j-leg-item"><i class="kh-j-swatch is-focus" aria-hidden="true"></i>Foco</span>
              <span class="kh-j-leg-item"><i class="kh-j-swatch is-pause" aria-hidden="true"></i>Pausa</span>
              <span class="kh-j-leg-item"><i class="kh-j-swatch is-gap" aria-hidden="true"></i>Intervalo</span>
            </div>
          </div>

          <div class="kh-j-scroll-wrap">
            <div class="kh-j-scroll">
              <div class="kh-j-track-inner" ${trackStyle}>
                <div class="kh-j-ruler" aria-hidden="true">${ticks.join('')}</div>
                <div class="kh-j-lane" role="region" aria-label="Linha do tempo horária do dia">
                  <div class="kh-j-grid" aria-hidden="true">${gridLines.join('')}</div>
                  ${trackBlocksHtml}
                  ${nowLineHtml}
                </div>
              </div>
            </div>
          </div>

          <div class="kh-j-inspector" id="kh-j-inspector" aria-live="polite">
            ${this._buildInspectorHtml(journey)}
          </div>
        </div>

        <!-- Analytics Grid: Ritmo por Hora + Linha do Tempo de Eventos -->
        <div class="kh-j-lower-grid">
          <div class="kh-j-panel">
            <div class="kh-j-panel-head">
              <span class="kh-j-section-title">Ritmo por hora</span>
              ${journey.peakHour ? `<span class="kh-j-peak-tag">Pico: ${journey.peakHour.rangeLabel}</span>` : ''}
            </div>
            <div class="kh-j-bars-wrap">
              <div class="kh-j-bars-axis" aria-hidden="true">
                <span>${Math.round(barMaxMs / 60000)}m</span>
                <span>${Math.round(barMaxMs / 120000)}m</span>
                <span>0</span>
              </div>
              <div class="kh-j-bars-scroll">
                <div class="kh-j-bars" ${barsMinWidth} role="group" aria-label="Minutos de foco e pausa por hora">
                  ${barsHtml}
                </div>
              </div>
            </div>
          </div>

          <div class="kh-j-panel">
            <div class="kh-j-panel-head">
              <span class="kh-j-section-title">Linha do tempo (${allEvents.length})</span>
              <div style="display:flex; align-items:center; gap:8px;">
                ${this._state !== 'stopped' ? `
                  <button type="button" class="kh-j-link-btn" onclick="Timer.openSegmentsEditor('__active__')">
                    ✏️ Editar pausas e reinícios
                  </button>
                ` : (journey.sessions && journey.sessions.length > 0 ? `
                  <button type="button" class="kh-j-link-btn" onclick="Timer.openSegmentsEditor('${journey.sessions[journey.sessions.length - 1].id}')">
                    ✏️ Editar pausas e reinícios
                  </button>
                ` : '')}
                ${hasMoreEvents ? `
                  <button type="button" class="kh-j-link-btn" onclick="Timer.toggleJourneyEvents()">
                    ${this._journeyShowAll ? 'Mostrar menos' : `Ver todos (${allEvents.length})`}
                  </button>
                ` : ''}
              </div>
            </div>
            <ol class="kh-j-events">
              ${eventsHtml}
            </ol>
          </div>
        </div>
      ` : `
        <div class="kh-j-empty">
          <div class="kh-j-empty-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
          </div>
          <div class="kh-j-empty-title">Sem sessões registradas neste dia</div>
          <p class="kh-j-empty-text">Ao iniciar, pausar e retomar o cronômetro, sua jornada horária e os intervalos aparecem aqui automaticamente.</p>
          ${journey.latestDateWithData && journey.latestDateWithData !== journey.dateIso ? `
            <button type="button" class="btn btn-secondary sm" onclick="Timer.jumpJourneyDate('${journey.latestDateWithData}')">
              Ver último dia com registro (${Utils.formatDate(journey.latestDateWithData)})
            </button>
          ` : ''}
        </div>
      `}
    `;
  },

  renderJourneyCard() {
    const ctx = this._getJourneyContext();
    const open = Boolean(this._journeyOpen);
    return `
      <section id="kh-timer-journey-card" class="card card-degrade-escuro kh-journey-card${open ? ' is-open' : ''}" aria-label="Jornada do dia no cronômetro">
        <h3 class="kh-j-heading-wrap">
          <button type="button"
                  id="kh-j-toggle"
                  class="kh-j-toggle"
                  aria-expanded="${open ? 'true' : 'false'}"
                  aria-controls="kh-j-collapse"
                  onclick="Timer.toggleJourneyOpen()">
            <span class="kh-j-toggle-row">
              <span class="kh-j-toggle-left">
                <span class="kh-j-ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>
                </span>
                <span class="kh-j-toggle-copy">
                  <span class="kh-j-toggle-title-line">
                    <span class="kh-j-title">Jornada do Dia</span>
                    <span id="kh-j-live-chip-slot">${this._buildJourneyLiveChipHtml(ctx.journey)}</span>
                  </span>
                  <span class="kh-j-toggle-summary" id="kh-j-toggle-summary">${this._buildJourneySummaryHtml(ctx.journey, ctx.todayIso)}</span>
                </span>
              </span>
              <span class="kh-j-toggle-right" aria-hidden="true">
                <span class="kh-j-toggle-cue" id="kh-j-toggle-cue">${open ? 'Recolher' : 'Expandir'}</span>
                <span class="kh-j-chevron-pill">
                  <svg class="kh-j-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </span>
              </span>
            </span>
            <span class="kh-j-preview-wrap" id="kh-j-preview-wrap" aria-hidden="true">
              <span class="kh-j-preview-inner" id="kh-j-preview-bar">${this._buildJourneyPreviewBarHtml(ctx.journey)}</span>
            </span>
          </button>
        </h3>
        <div id="kh-j-collapse"
             class="kh-j-collapse"
             role="region"
             aria-labelledby="kh-j-toggle"
             ${open ? '' : 'inert'}>
          <div class="kh-j-collapse-clip">
            <div class="kh-j-collapse-inner" id="kh-j-body-inner">${open ? this._renderJourneyBodyInner(ctx.journey, ctx.todayIso) : ''}</div>
          </div>
        </div>
      </section>
    `;
  },

  _loadAvgPrefs() {
    if (this._avgPrefsLoaded) return;
    this._avgPrefsLoaded = true;
    try {
      const raw = localStorage.getItem('korhaven_timer_avg_prefs');
      if (!raw) return;
      const prefs = JSON.parse(raw);
      if (prefs && ['7d', '30d', 'month', 'all'].includes(prefs.period)) this._avgPeriod = prefs.period;
      if (prefs && ['calendar', 'active'].includes(prefs.mode)) this._avgMode = prefs.mode;
    } catch (e) {}
  },

  _saveAvgPrefs() {
    try {
      localStorage.setItem('korhaven_timer_avg_prefs', JSON.stringify({
        period: this._avgPeriod,
        mode: this._avgMode
      }));
    } catch (e) {}
  },

  setAvgPeriod(period) {
    if (!['7d', '30d', 'month', 'all'].includes(period)) return;
    this._avgPeriod = period;
    if (period === 'month' && !this._avgMonthKey) {
      const now = new Date();
      this._avgMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    this._saveAvgPrefs();
    this._refreshAvgCard();
  },

  setAvgMode(mode) {
    if (!['calendar', 'active'].includes(mode)) return;
    this._avgMode = mode;
    this._saveAvgPrefs();
    this._refreshAvgCard();
  },

  shiftAvgMonth(delta) {
    const avg = Store.timer.getDailyAverage('month', { monthKey: this._avgMonthKey });
    const y = Number(avg.monthKey.slice(0, 4));
    const m = Number(avg.monthKey.slice(5, 7));
    const next = new Date(y, m - 1 + delta, 1);
    const nextKey = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    if (nextKey > avg.currentMonthKey || nextKey < avg.minMonthKey) return;
    this._avgMonthKey = nextKey;
    this._avgPeriod = 'month';
    this._refreshAvgCard();
  },

  _refreshAvgCard() {
    const el = document.getElementById('kh-timer-avg-card');
    if (el) el.innerHTML = this._renderDailyAvgCardInner();
  },

  _renderDailyAvgCardInner() {
    this._loadAvgPrefs();
    const avg = Store.timer.getDailyAverage(this._avgPeriod, { monthKey: this._avgMonthKey });
    this._avgMonthKey = avg.monthKey;

    const isCalendar = this._avgMode === 'calendar';
    const mainMs = isCalendar ? avg.avgCalendarMs : avg.avgActiveMs;
    const divisor = isCalendar ? avg.calendarDays : Math.max(0, avg.activeDays);
    const totalLabel = Utils.formatHours(avg.totalMs);
    const mainLabel = Utils.formatHours(mainMs);
    const divisorWord = divisor === 1 ? 'dia' : 'dias';
    const formulaText = divisor > 0
      ? `${totalLabel} ÷ ${divisor} ${divisorWord}`
      : 'Sem dias com foco neste período';

    const eyebrowMap = {
      '7d': isCalendar ? 'MÉDIA DIÁRIA · ÚLTIMOS 7 DIAS' : 'MÉDIA P/ DIA ATIVO · 7 DIAS',
      '30d': isCalendar ? 'MÉDIA DIÁRIA · ÚLTIMOS 30 DIAS' : 'MÉDIA P/ DIA ATIVO · 30 DIAS',
      'month': isCalendar ? `MÉDIA NO MÊS · ${avg.label.toUpperCase()}` : `MÉDIA P/ DIA ATIVO · ${avg.label.toUpperCase()}`,
      'all': isCalendar ? 'MÉDIA NO PERÍODO COMPLETO' : 'MÉDIA P/ DIA ATIVO · GERAL'
    };

    const noteParts = [];
    if (avg.period === 'month' && avg.isCurrentMonth && avg.elapsedDays > 0 && avg.elapsedDays < avg.calendarDays) {
      noteParts.push(`Até hoje (${avg.elapsedDays}d): <strong>${Utils.formatHours(avg.avgElapsedMs)}/dia</strong>`);
    }
    if (avg.period === 'all' && avg.calendarDays !== 30 && avg.totalMs > 0) {
      noteParts.push(`Base 30d (${totalLabel} ÷ 30): <strong>${Utils.formatHours(avg.avgFixed30Ms)}/dia</strong>`);
    }
    const extraNote = noteParts.length
      ? `<div class="kh-avg-note">${noteParts.join(' · ')}</div>`
      : '';

    const canPrev = avg.monthKey > avg.minMonthKey;
    const canNext = avg.monthKey < avg.currentMonthKey;

    const periods = [
      { key: '7d', label: '7 dias' },
      { key: '30d', label: '30 dias' },
      { key: 'month', label: 'Mês' },
      { key: 'all', label: 'Tudo' }
    ];

    const altLabel = isCalendar ? 'Dias ativos' : 'Dias do período';
    const altVal = isCalendar
      ? `${avg.activeDays} ${avg.activeDays === 1 ? 'dia' : 'dias'}`
      : `${avg.calendarDays} ${avg.calendarDays === 1 ? 'dia' : 'dias'}`;
    const altSub = isCalendar
      ? (avg.activeDays > 0 ? `Média: ${Utils.formatHours(avg.avgActiveMs)}/d` : 'Sem registros')
      : `Média: ${Utils.formatHours(avg.avgCalendarMs)}/d`;

    return `
      <div class="kh-avg-daily-head">
        <div class="kh-avg-title-wrap">
          <div class="kh-avg-title-row">
            <span class="kh-avg-ico">${Utils.icons.calendar}</span>
            <h3 class="card-title" style="margin:0;">Tempo Médio Diário</h3>
          </div>
          <p class="kh-avg-sub">Total de horas do período dividido pelos dias</p>
        </div>
        <div class="kh-pill-group kh-avg-period-pills" role="tablist" aria-label="Período do tempo médio">
          ${periods.map(p => `
            <button type="button" class="kh-pill-btn ${this._avgPeriod === p.key ? 'active' : ''}"
                    onclick="Timer.setAvgPeriod('${p.key}')">${p.label}</button>
          `).join('')}
        </div>
      </div>

      ${this._avgPeriod === 'month' ? `
        <div class="kh-avg-month-nav">
          <button type="button" class="kh-avg-nav-btn" onclick="Timer.shiftAvgMonth(-1)" ${canPrev ? '' : 'disabled'} aria-label="Mês anterior">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <span class="kh-avg-month-label">${avg.label} · <strong>${avg.calendarDays} dias</strong></span>
          <button type="button" class="kh-avg-nav-btn" onclick="Timer.shiftAvgMonth(1)" ${canNext ? '' : 'disabled'} aria-label="Próximo mês">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      ` : ''}

      <div class="kh-avg-daily-body">
        <div class="kh-avg-hero">
          <div class="kh-avg-eyebrow">${eyebrowMap[avg.period]}</div>
          <div class="kh-avg-main-val">${mainLabel}<span class="kh-avg-unit">/ dia</span></div>
          <div class="kh-avg-formula">${formulaText}</div>
          ${extraNote}
        </div>

        <div class="kh-avg-side">
          <div class="kh-avg-mode-switch" role="group" aria-label="Base de cálculo">
            <button type="button" class="kh-avg-mode-btn ${isCalendar ? 'active' : ''}" onclick="Timer.setAvgMode('calendar')">Todos os dias</button>
            <button type="button" class="kh-avg-mode-btn ${!isCalendar ? 'active' : ''}" onclick="Timer.setAvgMode('active')">Dias ativos</button>
          </div>
          <div class="kh-avg-mini-grid">
            <div class="kh-avg-mini-cell">
              <div class="kh-avg-mini-label">Total no período</div>
              <div class="kh-avg-mini-val">${totalLabel}</div>
              <div class="kh-avg-mini-sub">${avg.sessionCount} ${avg.sessionCount === 1 ? 'sessão' : 'sessões'}</div>
            </div>
            <div class="kh-avg-mini-cell">
              <div class="kh-avg-mini-label">Base da divisão</div>
              <div class="kh-avg-mini-val">${divisor} ${divisorWord}</div>
              <div class="kh-avg-mini-sub">${isCalendar ? 'Dias corridos' : 'Dias com foco'}</div>
            </div>
            <div class="kh-avg-mini-cell">
              <div class="kh-avg-mini-label">${altLabel}</div>
              <div class="kh-avg-mini-val">${altVal}</div>
              <div class="kh-avg-mini-sub">${altSub}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderDailyAvgCard() {
    return `<div id="kh-timer-avg-card" class="card card-degrade-escuro kh-avg-daily-card">${this._renderDailyAvgCardInner()}</div>`;
  },

  _persistActiveState(pushImmediate = false) {
    if (typeof Store === 'undefined' || !Store._set) return;
    const now = Date.now();
    if (this._state === 'stopped') {
      Store._set('timer_active_state', {
        state: 'stopped',
        stoppedAt: now,
        updatedAt: now
      });
    } else {
      Store._set('timer_active_state', {
        state: this._state,
        startTime: this._startTime,
        startIso: this._startIso,
        elapsed: this._elapsed,
        pausedAt: this._pausedAt,
        totalPaused: this._totalPaused || 0,
        sessionName: this._sessionName || '',
        sessionCategory: this._sessionCategory || '',
        sessionHabitId: this._sessionHabitId || null,
        presetMinutes: this._presetMinutes || 0,
        segments: Array.isArray(this._segments) ? this._segments : [],
        updatedAt: now
      });
    }
    if (pushImmediate) {
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
        Cloud.pushNow({ skipPreCheck: this._state === 'stopped' }).catch(() => {});
      }
      if (typeof PWA !== 'undefined' && typeof PWA.syncRemindersToWorker === 'function') {
        PWA.syncRemindersToWorker(null, false).catch(() => {});
      }
    }
  },

  syncFromCloud(skipRender = false) {
    if (typeof Store === 'undefined' || !Store._get) return;
    const saved = Store._get('timer_active_state');
    if (!saved || !saved.state || saved.state === 'stopped' || !saved.startTime) {
      if (this._state !== 'stopped') {
        this._stopLoop();
        this._resetState();
        if (!skipRender && typeof App !== 'undefined' && App.currentPage === 'timer') {
          App.renderCurrentPage();
        }
      }
      return;
    }

    const nextState = saved.state;
    const nextStart = Number(saved.startTime);
    const nextTotalPaused = Number(saved.totalPaused) || 0;
    const nextPausedAt = Number(saved.pausedAt) || 0;
    const changed =
      this._state !== nextState ||
      this._startTime !== nextStart ||
      (this._totalPaused || 0) !== nextTotalPaused ||
      (this._pausedAt || 0) !== nextPausedAt;

    this._restoreActiveState();
    if (this._state === 'running' && !this._rafId) {
      this._startLoop();
    } else if (this._state !== 'running') {
      this._stopLoop();
    }
    if (changed && !skipRender && typeof App !== 'undefined' && App.currentPage === 'timer') {
      App.renderCurrentPage();
    }
  },

  _restoreActiveState() {
    if (typeof Store === 'undefined' || !Store._get) return;
    const saved = Store._get('timer_active_state');
    if (!saved || !saved.state || saved.state === 'stopped' || !saved.startTime) return;
    this._state = saved.state;
    this._startTime = Number(saved.startTime);
    this._startIso = saved.startIso || new Date(this._startTime).toISOString();
    this._pausedAt = Number(saved.pausedAt) || 0;
    this._totalPaused = Number(saved.totalPaused) || 0;
    this._sessionName = saved.sessionName || '';
    this._sessionCategory = saved.sessionCategory || '';
    this._sessionHabitId = saved.sessionHabitId || null;
    this._presetMinutes = Number(saved.presetMinutes) || 0;
    if (Array.isArray(saved.segments) && saved.segments.length > 0) {
      this._segments = saved.segments.map(seg => ({
        type: seg.type === 'pause' ? 'pause' : 'focus',
        start: Number(seg.start) || this._startTime,
        end: seg.end ? Number(seg.end) : null
      }));
    } else if (this._state === 'paused' && this._pausedAt > this._startTime) {
      const fEnd = Math.max(this._startTime, this._pausedAt);
      this._segments = [
        { type: 'focus', start: this._startTime, end: fEnd },
        { type: 'pause', start: this._pausedAt, end: null }
      ];
    } else {
      this._segments = [{ type: 'focus', start: this._startTime, end: null }];
    }

    if (this._state === 'running') {
      this._elapsed = Math.max(0, Date.now() - this._startTime - this._totalPaused);
    } else if (this._state === 'paused') {
      this._elapsed = Number(saved.elapsed) || Math.max(0, (this._pausedAt || Date.now()) - this._startTime - this._totalPaused);
    }
  },

  setPreset(mins) {
    this._presetMinutes = mins || 0;
    const lbl = document.getElementById('timer-preset-badge');
    if (lbl) {
      lbl.textContent = mins > 0 ? `Meta da sessão: ${mins} min` : 'Sessão livre';
    }
    document.querySelectorAll('.timer-preset-pill').forEach(el => {
      el.classList.toggle('active', Number(el.dataset.mins) === this._presetMinutes);
    });
    if (this._state !== 'stopped') this._persistActiveState(false);
  },

  render() {
    this.syncFromCloud(true);
    this._autoRedistributeIfAdminSpike();
    if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && !this._cloudPullPending) {
      this._cloudPullPending = true;
      setTimeout(() => {
        Cloud.pullIfNewer(true).finally(() => { this._cloudPullPending = false; });
      }, 150);
    }
    const stats = Store.timer.getStats();
    const sessions = Store.timer.getSessions();
    const categories = Store.timer.getCategories();
    const habits = Store.habits.getAll();
    const recentSessions = [...sessions].reverse().slice(0, 20);

    const displayTime = Utils.formatDuration(this._elapsed);

    return `
      <div class="animate-fadeIn">
        <div class="page-header">
          <div class="page-header-left">
            <h1 class="page-title">Cronômetro de Produtividade</h1>
            <p class="page-subtitle">Registre e analise suas horas de trabalho focado</p>
          </div>
        </div>

        <!-- Timer Display -->
        <div class="kh-hero-panel" style="margin-bottom: var(--space-7);">
          <div class="timer-display" style="padding: var(--space-4) 0;">
            <div style="display: flex; align-items: center; justify-content: center; gap: 10px; margin-bottom: var(--space-3); flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; background: ${this._state === 'running' ? 'rgba(52, 211, 153, 0.14)' : this._state === 'paused' ? 'rgba(251, 191, 36, 0.14)' : 'rgba(147, 51, 234, 0.14)'}; color: ${this._state === 'running' ? '#34d399' : this._state === 'paused' ? '#fbbf24' : '#d8b4fe'}; border: 1px solid rgba(255,255,255,0.08);" id="timer-label">
                ${this._state === 'running' ? '● Gravando sessão' : this._state === 'paused' ? '● Pausado' : '● Pronto para focar'}
              </span>
              <span id="timer-preset-badge" style="font-size: 0.74rem; color: var(--text-muted); font-weight: 600;">
                ${this._presetMinutes > 0 ? `Meta da sessão: ${this._presetMinutes} min` : 'Sessão livre'}
              </span>
            </div>

            <div class="timer-clock ${this._state}" id="timer-clock" style="margin-bottom: var(--space-3);">${displayTime}</div>

            <div class="kh-pill-group" style="margin-bottom: var(--space-5);">
              ${[
                { mins: 0, label: 'Livre' },
                { mins: 25, label: '25m Pomodoro' },
                { mins: 50, label: '50m Deep Work' },
                { mins: 90, label: '90m Flow' }
              ].map(p => `
                <button type="button" class="kh-pill-btn timer-preset-pill ${this._presetMinutes === p.mins ? 'active' : ''}" data-mins="${p.mins}" onclick="Timer.setPreset(${p.mins})">${p.label}</button>
              `).join('')}
            </div>

            <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; align-items: center; max-width: 620px; margin: 0 auto var(--space-5);">
              <input type="text" class="timer-session-input" id="timer-session-name"
                     style="margin: 0; flex: 1 1 240px; max-width: 300px; text-align: left;"
                     placeholder="O que você vai focar agora?"
                     value="${this._sessionName || ''}"
                     oninput="Timer._sessionName = this.value">
              <div class="custom-select-wrapper" id="timer-category-wrapper" style="margin: 0; flex: 1 1 220px; max-width: 280px; text-align: left;">
              <div class="custom-select-trigger" onclick="Timer.toggleCategoryDropdown()">
                <span id="timer-category-trigger-text">${this._sessionCategory || 'Selecione uma Categoria ou Hábito...'}</span>
                <span style="opacity: 0.5;">▼</span>
              </div>
              <div class="custom-select-options">
                <div class="custom-select-group">Categorias</div>
                ${categories.map(c => `
                  <div class="custom-select-option" onclick="Timer.selectCategory('${c.replace(/'/g, "\\'")}', null)">${c}</div>
                `).join('')}
                
                ${habits.length > 0 ? `
                  <div class="custom-select-group">Hábitos</div>
                  ${habits.map(h => `
                    <div class="custom-select-option" onclick="Timer.selectCategory('${h.name.replace(/'/g, "\\'")}', '${h.id}')">
                      ${h.name}
                    </div>
                  `).join('')}
                ` : ''}
              </div>
            </div>
            </div>

            <div class="timer-controls">
              ${this._state === 'stopped' ? `
                <button class="timer-btn timer-btn-primary" onclick="Timer.start()" data-tooltip="Iniciar">
                  ${Utils.icons.play}
                </button>
              ` : this._state === 'running' ? `
                <button class="timer-btn" onclick="Timer.pause()" data-tooltip="Pausar">
                  ${Utils.icons.pause}
                </button>
                <button class="timer-btn timer-btn-primary" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                        style="background: var(--danger); border-color: var(--danger); box-shadow: 0 0 24px rgba(248,113,113,0.3);">
                  ${Utils.icons.stop}
                </button>
              ` : `
                <button class="timer-btn timer-btn-primary" onclick="Timer.resume()" data-tooltip="Continuar">
                  ${Utils.icons.play}
                </button>
                <button class="timer-btn" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                        style="border-color: var(--danger); color: var(--danger);">
                  ${Utils.icons.stop}
                </button>
              `}
            </div>
            <div id="timer-manual-container" style="margin-top: var(--space-4); text-align: center; ${this._state !== 'stopped' ? 'display: none;' : ''}">
              <button class="btn btn-ghost sm" onclick="Timer.promptManualTime()" style="font-size: var(--font-xs); color: var(--text-muted); opacity: 0.7;">
                Esqueceu de iniciar? Registrar tempo manual
              </button>
            </div>
            <div style="margin-top: var(--space-3); display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-ghost sm" onclick="Timer.syncNowFromCloud()" style="font-size: var(--font-xs); color: var(--text-muted); opacity: 0.85;">
                🔄 Sincronizar PC ↔ Celular
              </button>
              ${typeof App !== 'undefined' && App.isAdmin && App.isAdmin() ? `
                <button type="button" class="btn btn-ghost sm" onclick="Timer.toggleAdminAdjustPanel()" style="font-size: var(--font-xs); color: var(--accent-hover); border: 1px solid rgba(168,85,247,0.28); border-radius: 999px; padding: 4px 12px;">
                  ⚙️ Admin: Iniciar com horas / Pausas
                </button>
              ` : ''}
            </div>
            ${typeof App !== 'undefined' && App.isAdmin && App.isAdmin() ? this._renderAdminAdjustPanel() : ''}
          </div>
        </div>

        <!-- Unified Telemetry Strip -->
        <div class="kh-telemetry-bar stagger">
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Hoje</span>${Utils.icon('timer')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.today)}</div>
            <div class="kh-telemetry-sub">Foco registrado hoje</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Semana</span>${Utils.icon('barChart')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.week)}</div>
            <div class="kh-telemetry-sub">Últimos 7 dias</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Mês</span>${Utils.icon('trendUp')}</div>
            <div class="kh-telemetry-val">${Utils.formatHours(stats.month)}</div>
            <div class="kh-telemetry-sub">Média: ${Utils.formatHours(stats.avgMonthCalendar)}/dia (${stats.monthDays}d)</div>
          </div>
          <div class="kh-telemetry-cell">
            <div class="kh-telemetry-label"><span>Total Geral</span>${Utils.icon('zap')}</div>
            <div class="kh-telemetry-val" style="color: var(--accent-hover);">${Utils.formatHours(stats.total)}</div>
            <div class="kh-telemetry-sub">${stats.totalSessions} sessões concluídas</div>
          </div>
        </div>

        <!-- Tempo Médio Diário (seletor Mês / 30d / 7d / Tudo) -->
        ${this.renderDailyAvgCard()}

        <!-- Jornada do Dia — Escala de Horas, Pausas e Ritmo Horário -->
        ${this.renderJourneyCard()}

        <!-- Banner Compacto de Medalhas (abre aba dedicada em Conquistas -> Medalhas) -->
        ${typeof TimerAwards !== 'undefined' ? TimerAwards.renderCompactBanner() : ''}

        <div class="grid-2" style="margin-bottom: var(--space-8);">
          <!-- Weekly Chart -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Horas por Dia (últimos 14 dias)</h3>
            </div>
            <div class="chart-container">
              <canvas id="timer-weekly-chart"></canvas>
            </div>
          </div>

          <!-- Category Chart -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Horas por Categoria</h3>
            </div>
            <div class="chart-container">
              <canvas id="timer-category-chart"></canvas>
            </div>
          </div>
        </div>

        <!-- Extra Stats + Session History -->
        <div class="grid-2-1">
          <!-- Session History -->
          <div class="card card-degrade-azul">
            <div class="card-header">
              <h3 class="card-title">Histórico de Sessões</h3>
              <span class="badge badge-ghost">${sessions.length} sessões</span>
            </div>
            ${recentSessions.length > 0 ? `
              <div>
                ${recentSessions.map(s => `
                  <div class="session-history-item">
                    <div class="session-dot"></div>
                    <div class="session-info">
                      <div class="session-name">${s.name || 'Sessão sem nome'}</div>
                      <div class="session-meta">
                        ${Utils.formatDate(s.date)} • ${s.startTime || ''} — ${s.endTime || ''}
                        ${s.category ? ` • <span class="badge badge-accent" style="font-size:10px;padding:1px 6px;">${s.category}</span>` : ''}
                      </div>
                    </div>
                    <div class="session-duration">${Utils.formatDuration(s.duration)}</div>
                    <button class="btn btn-icon btn-ghost sm" onclick="Timer.openSegmentsEditor('${s.id}')" title="Editar pausas e reinícios">
                      ${Utils.icons.edit || '✏️'}
                    </button>
                    <button class="btn btn-icon btn-ghost sm session-delete" onclick="Timer.deleteSession('${s.id}')">
                      ${Utils.icons.trash}
                    </button>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="empty-state">
                <img src="assets/timer_icon.jpg" class="empty-state-img" alt="Timer">
                <h3 class="empty-state-title">Nenhuma sessão ainda</h3>
                <p class="empty-state-text">Clique no botão play acima para iniciar sua primeira sessão de foco</p>
              </div>
            `}
          </div>

          <!-- Records -->
          <div class="card card-degrade-escuro">
            <div class="card-header">
              <h3 class="card-title">Recordes</h3>
            </div>
            <div style="display:flex;flex-direction:column;gap:var(--space-4);">
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Maior Sessão</div>
                <div class="achievement-stat-value">
                  ${stats.longestSession.duration ? Utils.formatDuration(stats.longestSession.duration) : '--:--:--'}
                </div>
                ${stats.longestSession.name ? `<div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px;">${stats.longestSession.name}</div>` : ''}
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Dia Mais Produtivo</div>
                <div class="achievement-stat-value">
                  ${stats.bestDay ? Utils.formatHours(stats.bestDay.duration) : '--'}
                </div>
                ${stats.bestDay ? `<div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px;">${Utils.formatDate(stats.bestDay.date)}</div>` : ''}
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Média p/ Dia Ativo</div>
                <div class="achievement-stat-value">${Utils.formatHours(stats.avgDay)}</div>
                <div style="font-size:var(--font-xs);color:var(--text-muted);margin-top:4px;">30d corridos: ${Utils.formatHours(stats.avgDay30)}/dia</div>
              </div>
              <div class="achievement-stat" style="padding:var(--space-4);">
                <div class="achievement-stat-label">Total de Sessões</div>
                <div class="achievement-stat-value">${stats.totalSessions}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
  afterRender() {
    this._renderWeeklyChart();
    this._renderCategoryChart();
    if (this._journeyOpen) this._autoScrollJourneyTrack();
    // Resume the tick loop if timer is running (e.g. after navigating away and back)
    if (this._state === 'running') {
      this._stopLoop();   // Cancel any orphaned loop first
      this._startLoop();  // Then start a fresh one
    }

    // Close custom select on outside click
    document.addEventListener('click', this._closeSelectOutside);
  },

  _closeSelectOutside: (e) => {
    const wrapper = document.getElementById('timer-category-wrapper');
    if (wrapper && !wrapper.contains(e.target)) {
      wrapper.classList.remove('open');
    }
  },

  toggleCategoryDropdown() {
    const wrapper = document.getElementById('timer-category-wrapper');
    if (wrapper) wrapper.classList.toggle('open');
  },

  selectCategory(name, habitId) {
    this._sessionCategory = name;
    this._sessionHabitId = habitId || null;
    const trigger = document.getElementById('timer-category-trigger-text');
    if (trigger) trigger.textContent = name;
    this.toggleCategoryDropdown();
  },

  async syncNowFromCloud() {
    if (typeof Cloud === 'undefined' || !Cloud.hasSession || !Cloud.hasSession()) {
      if (typeof Utils !== 'undefined') Utils.toast('Faça login na nuvem para sincronizar.', 'warning');
      return;
    }
    if (typeof Utils !== 'undefined') Utils.toast('Sincronizando cronômetro com a nuvem...', 'info');
    try {
      await Cloud.pullIfNewer(true);
      this.syncFromCloud(false);
      if (typeof Utils !== 'undefined') Utils.toast('Cronômetro sincronizado ✅', 'success');
    } catch (e) {
      if (typeof Utils !== 'undefined') Utils.toast('Falha ao sincronizar cronômetro.', 'error');
    }
  },

  _renderAdminAdjustPanel() {
    const curFocusMs = this._state !== 'stopped' ? Math.max(0, Number(this._elapsed || 0)) : 0;
    const curPauseMs = this._state !== 'stopped' ? Math.max(0, Number(this._totalPaused || 0)) : 0;
    const fH = Math.floor(curFocusMs / 3600000);
    const fM = Math.floor((curFocusMs % 3600000) / 60000);
    const pH = Math.floor(curPauseMs / 3600000);
    const pM = Math.floor((curPauseMs % 3600000) / 60000);
    const open = !!this._adminAdjustOpen;
    return `
      <div id="timer-admin-adjust-panel" style="display: ${open ? 'block' : 'none'}; max-width: 520px; margin: 14px auto 0; padding: 14px 16px; border-radius: 14px; background: rgba(168,85,247,0.08); border: 1px solid rgba(168,85,247,0.28); text-align: left;">
        <div style="font-size: 0.78rem; font-weight: 700; color: var(--accent-hover); margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between;">
          <span>⚙️ Ajuste Admin (Iniciar já com horas & pausas)</span>
          <button type="button" onclick="Timer.toggleAdminAdjustPanel(false)" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:0.9rem;">✕</button>
        </div>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px;">
          <div>
            <label style="display:block; font-size:0.72rem; color:var(--text-muted); margin-bottom:4px;">Foco já decorrido (h / min)</label>
            <div style="display:flex; gap:6px;">
              <input type="number" id="admin-timer-focus-h" class="form-input" min="0" max="48" value="${fH}" placeholder="h" style="padding: 6px 8px; font-size: 0.85rem;">
              <input type="number" id="admin-timer-focus-m" class="form-input" min="0" max="59" value="${fM}" placeholder="min" style="padding: 6px 8px; font-size: 0.85rem;">
            </div>
          </div>
          <div>
            <label style="display:block; font-size:0.72rem; color:var(--text-muted); margin-bottom:4px;">Pausas acumuladas (h / min)</label>
            <div style="display:flex; gap:6px;">
              <input type="number" id="admin-timer-pause-h" class="form-input" min="0" max="24" value="${pH}" placeholder="h" style="padding: 6px 8px; font-size: 0.85rem;">
              <input type="number" id="admin-timer-pause-m" class="form-input" min="0" max="59" value="${pM}" placeholder="min" style="padding: 6px 8px; font-size: 0.85rem;">
            </div>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px;">
          <button type="button" class="btn btn-primary sm" onclick="Timer.applyAdminTime()">
            ${this._state === 'stopped' ? '▶ Começar com esse tempo' : '💾 Aplicar ao cronômetro atual'}
          </button>
        </div>
      </div>
    `;
  },

  toggleAdminAdjustPanel(forceState) {
    if (typeof App === 'undefined' || !App.isAdmin || !App.isAdmin()) return;
    this._adminAdjustOpen = typeof forceState === 'boolean' ? forceState : !this._adminAdjustOpen;
    const panel = document.getElementById('timer-admin-adjust-panel');
    if (panel) panel.style.display = this._adminAdjustOpen ? 'block' : 'none';
  },

  applyAdminTime() {
    if (typeof App === 'undefined' || !App.isAdmin || !App.isAdmin()) {
      if (typeof Utils !== 'undefined') Utils.toast('Disponível apenas no Modo Administrador.', 'warning');
      return;
    }
    const fH = Math.max(0, Number(document.getElementById('admin-timer-focus-h')?.value || 0));
    const fM = Math.max(0, Number(document.getElementById('admin-timer-focus-m')?.value || 0));
    const pH = Math.max(0, Number(document.getElementById('admin-timer-pause-h')?.value || 0));
    const pM = Math.max(0, Number(document.getElementById('admin-timer-pause-m')?.value || 0));

    const focusMs = Math.round((fH * 60 + fM) * 60000);
    const pauseMs = Math.round((pH * 60 + pM) * 60000);
    const now = Date.now();

    if (this._state === 'stopped') {
      this._sessionName = document.getElementById('timer-session-name')?.value || this._sessionName || '';
      this._totalPaused = pauseMs;
      this._pausedAt = 0;
      this._startTime = now - focusMs - pauseMs;
      this._startIso = new Date(this._startTime).toISOString();
      this._elapsed = focusMs;
      this._segments = [];
      if (pauseMs > 0) {
        const focusBefore = Math.floor(focusMs / 2);
        const focusAfter = focusMs - focusBefore;
        const pStart = this._startTime + focusBefore;
        const pEnd = pStart + pauseMs;
        if (focusBefore > 0) this._segments.push({ type: 'focus', start: this._startTime, end: pStart });
        this._segments.push({ type: 'pause', start: pStart, end: pEnd });
        this._segments.push({ type: 'focus', start: pEnd, end: null });
      } else {
        this._segments.push({ type: 'focus', start: this._startTime, end: null });
      }
      this._state = 'running';
      this._adminAdjustOpen = false;
      this._persistActiveState(true);
      this._startLoop();
      App.renderCurrentPage();
      if (typeof Utils !== 'undefined') {
        Utils.toast(`Cronômetro iniciado com ${Utils.formatDuration(focusMs)} (pausas: ${Utils.formatDuration(pauseMs)}) ✅`, 'success');
      }
      return;
    }

    // Já estava rodando ou pausado: ajusta mantendo o estado atual
    this._totalPaused = pauseMs;
    if (this._state === 'paused') {
      const refNow = this._pausedAt || now;
      this._startTime = refNow - focusMs - pauseMs;
      this._elapsed = focusMs;
    } else {
      this._startTime = now - focusMs - pauseMs;
      this._elapsed = focusMs;
    }
    this._startIso = new Date(this._startTime).toISOString();
    this._segments = [];
    if (pauseMs > 0) {
      const focusBefore = Math.floor(focusMs / 2);
      const pStart = this._startTime + focusBefore;
      const pEnd = pStart + pauseMs;
      if (focusBefore > 0) this._segments.push({ type: 'focus', start: this._startTime, end: pStart });
      this._segments.push({ type: 'pause', start: pStart, end: pEnd });
      this._segments.push({ type: this._state === 'paused' ? 'pause' : 'focus', start: this._state === 'paused' ? (this._pausedAt || now) : pEnd, end: null });
    } else {
      this._segments.push({ type: 'focus', start: this._startTime, end: this._state === 'paused' ? (this._pausedAt || now) : null });
    }
    this._adminAdjustOpen = false;
    this._persistActiveState(true);
    App.renderCurrentPage();
    if (typeof Utils !== 'undefined') {
      Utils.toast(`Ajustado para ${Utils.formatDuration(focusMs)} (pausas: ${Utils.formatDuration(pauseMs)}) ✅`, 'success');
    }
  },

  // ===========================================
  // Timer Controls
  // ===========================================
  start() {
    // Read inputs at start time
    this._sessionName = document.getElementById('timer-session-name')?.value || '';
    // _sessionCategory and _sessionHabitId are already set by selectCategory
    this._startTime = Date.now();
    this._startIso = new Date().toISOString();
    this._elapsed = 0;
    this._pausedAt = 0;
    this._totalPaused = 0;
    this._segments = [{ type: 'focus', start: this._startTime, end: null }];
    this._state = 'running';
    this._persistActiveState(true);
    this._startLoop();
    this._updateUI();
  },

  pause() {
    // Capture current input values before re-render
    this._captureInputs();
    const now = Date.now();
    this._state = 'paused';
    this._pausedAt = now;
    if (!Array.isArray(this._segments)) this._segments = [];
    const lastSeg = this._segments[this._segments.length - 1];
    if (lastSeg && lastSeg.type === 'focus' && !lastSeg.end) lastSeg.end = now;
    else if (!lastSeg) this._segments.push({ type: 'focus', start: this._startTime || now, end: now });
    this._segments.push({ type: 'pause', start: now, end: null });
    // Freeze elapsed at the exact pause moment
    this._elapsed = now - this._startTime - this._totalPaused;
    this._persistActiveState(true);
    this._stopLoop();
    this._updateUI();
  },

  resume() {
    const now = Date.now();
    // Accumulate how long we were paused
    this._totalPaused += now - this._pausedAt;
    if (!Array.isArray(this._segments)) this._segments = [];
    const lastSeg = this._segments[this._segments.length - 1];
    if (lastSeg && lastSeg.type === 'pause' && !lastSeg.end) lastSeg.end = now;
    this._segments.push({ type: 'focus', start: now, end: null });
    this._pausedAt = 0;
    this._state = 'running';
    this._persistActiveState(true);
    this._startLoop();
    this._updateUI();
  },

  stop() {
    this._captureInputs();
    this._stopLoop();

    const nowMs = Date.now();
    // Calculate final elapsed: if paused, use the frozen value; if running, compute now
    let duration;
    if (this._state === 'paused') {
      duration = this._elapsed; // Already frozen at pause time
    } else {
      duration = nowMs - this._startTime - this._totalPaused;
    }

    // Ignore sessions shorter than 1 second
    if (duration < 1000) {
      this._resetState();
      this._persistActiveState(true);
      App.renderCurrentPage();
      return;
    }

    const finalizedSegments = (Array.isArray(this._segments) ? this._segments : [])
      .map(seg => ({
        type: seg.type === 'pause' ? 'pause' : 'focus',
        start: Number(seg.start) || this._startTime,
        end: seg.end ? Number(seg.end) : nowMs
      }))
      .filter(seg => seg.end > seg.start && (seg.end - seg.start) >= 1000);
    if (!finalizedSegments.length) {
      finalizedSegments.push({ type: 'focus', start: this._startTime, end: nowMs });
    }
    const pauseSegs = finalizedSegments.filter(s => s.type === 'pause');
    const pausedMs = pauseSegs.reduce((sum, s) => sum + (s.end - s.start), 0);

    const now = new Date(nowMs);

    const session = {
      date: Utils.today(),
      startTime: Utils.formatTime(this._startIso),
      endTime: Utils.formatTime(now.toISOString()),
      duration: duration,
      name: this._sessionName || '',
      category: this._sessionCategory || '',
      segments: finalizedSegments,
      pauseCount: pauseSegs.length,
      pausedMs: pausedMs
    };
    Store.timer.saveSession(session);
    const savedDuration = duration;
    
    // Auto-complete habit if linked
    if (this._sessionHabitId) {
       const today = Utils.today();
       const habit = Store.habits.getAll().find(h => h.id === this._sessionHabitId);
       
       if (habit) {
          if (habit.type === 'time') {
             // Calculate total time for this habit today (in milliseconds)
             const allSessions = Store.timer.getSessions();
             const timeToday = allSessions
                 .filter(s => s.date === today && s.category === this._sessionCategory)
                 .reduce((acc, s) => acc + (s.duration || 0), 0);
             
             // habit.durationTarget is in minutes, convert to ms
             const targetMs = (habit.durationTarget || 0) * 60000;
             
             // Only mark as complete if time is reached and it's not already checked
             if (timeToday >= targetMs && (!habit.checks || !habit.checks[today])) {
                Store.habits.toggleCheck(this._sessionHabitId, today, true);
                setTimeout(() => Utils.toast(`Hábito de tempo '${habit.name}' concluído! 🎉`, 'success'), 400);
             }
          } else {
             // Normal habit, mark complete immediately if not already
             if (!habit.checks || !habit.checks[today]) {
                Store.habits.toggleCheck(this._sessionHabitId, today);
                setTimeout(() => Utils.toast(`Hábito '${habit.name}' concluído! 🎉`, 'success'), 400);
             }
          }
       }
    }

    this._resetState();
    this._persistActiveState(true);

    Utils.toast(`Sessão salva: ${Utils.formatDuration(savedDuration)} ✅`, 'success');
    App.renderCurrentPage();
    if (typeof TimerAwards !== 'undefined' && typeof TimerAwards.checkAndCelebrate === 'function') {
      setTimeout(() => TimerAwards.checkAndCelebrate(), 450);
    }
  },

  _autoRedistributeIfAdminSpike() {
    if (typeof App === 'undefined' || !App.isAdmin || !App.isAdmin()) return;
    const sessions = (typeof Store !== 'undefined' && Store.timer) ? Store.timer.getSessions() : [];
    if (!sessions.length) return;
    const todayIso = (typeof Utils !== 'undefined' && Utils.today) ? Utils.today() : '';
    const hasSyntheticToday = Boolean(todayIso && sessions.some(s => String(s.id || '').startsWith('adm_') && s.date === todayIso));
    let alreadySplitV4 = false;
    try {
      alreadySplitV4 = localStorage.getItem('korhaven_admin_314h_split_v4') === '1';
    } catch (e) { return; }
    if (!alreadySplitV4 || hasSyntheticToday) {
      this.redistributeAdminHours(true);
    }
  },

  redistributeAdminHours(silent = false) {
    if (typeof App === 'undefined' || !App.isAdmin || !App.isAdmin()) {
      if (!silent && typeof Utils !== 'undefined') Utils.toast('Disponível apenas no Modo Administrador.', 'warning');
      return false;
    }
    const sessions = (typeof Store !== 'undefined' && Store.timer) ? Store.timer.getSessions() : [];
    if (!sessions.length) return false;

    const now = new Date();
    const todayIso = (typeof Utils !== 'undefined' && Utils.today)
      ? Utils.today()
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Preserva sessões reais registradas hoje; apenas redistribui sessões antigas ou sintéticas (adm_)
    const isRealToday = (s) => s.date === todayIso && !String(s.id || '').startsWith('adm_');
    const realTodaySessions = sessions.filter(isRealToday);
    const poolSessions = sessions.filter(s => !isRealToday(s));

    const totalMs = poolSessions.reduce((acc, s) => acc + Math.max(0, Number(s.duration) || 0), 0);
    if (totalMs < 60000) {
      try { localStorage.setItem('korhaven_admin_314h_split_v4', '1'); } catch (e) {}
      return false;
    }

    const byCat = {};
    poolSessions.forEach(s => {
      const c = s.category || 'Trabalho';
      byCat[c] = (byCat[c] || 0) + Math.max(0, Number(s.duration) || 0);
    });
    const catPool = Object.entries(byCat).filter(([, ms]) => ms > 0).sort((a, b) => b[1] - a[1]);
    if (!catPool.length) return false;

    // Regra geral (2 meses / 60 dias): concentra foco pesado (11h-14h/dia, teto 14h) nos últimos 6 dias fechados
    // (a partir de ontem — nunca injeta horas sintéticas/futuras no dia de hoje) e dissipa o restante nos 2 meses (5h-9h/dia)
    const MAX_DAY_MS = 14 * 3600000;
    const today = new Date();
    today.setHours(12, 0, 0, 0);

    const weekPeakHours = [13.8, 11.6, 13.2, 10.9, 13.9, 12.1];
    const twoMonthHours = [8.4, 6.2, 9.1, 0, 7.8, 8.9, 5.4, 9.3, 0, 8.1, 7.2, 8.7, 4.9, 9.0];
    const dayTargets = [];
    let remainingMs = totalMs;

    // 1) Últimos 6 dias fechados (offset 1..6) — foco principal respeitando teto de 14h/dia
    for (let offset = 1; offset <= 6 && remainingMs > 60000; offset++) {
      const d = new Date(today.getTime() - offset * 86400000);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const targetMs = Math.min(MAX_DAY_MS, Math.round(weekPeakHours[(offset - 1) % weekPeakHours.length] * 3600000));
      const takeMs = Math.min(remainingMs, targetMs);
      dayTargets.push({ iso, ms: takeMs });
      remainingMs -= takeMs;
    }

    // 2) Restante dos 2 meses (offset 7..60), continuando para trás se ainda restar saldo
    for (let offset = 7; offset < 365 && remainingMs > 60000; offset++) {
      const baseH = twoMonthHours[(offset * 3 + (offset % 5)) % twoMonthHours.length];
      if (baseH <= 0) continue;
      const d = new Date(today.getTime() - offset * 86400000);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const jitterMin = ((offset * 29) % 44) - 20;
      const targetMs = Math.min(MAX_DAY_MS, Math.max(2 * 3600000, Math.round(baseH * 3600000 + jitterMin * 60000)));
      const takeMs = Math.min(remainingMs, targetMs);
      dayTargets.push({ iso, ms: takeMs });
      remainingMs -= takeMs;
    }
    // Ordem cronológica (mais antigo -> ontem)
    dayTargets.reverse();

    const newSessions = [];
    let catIdx = 0;
    let catRemaining = catPool[0][1];

    const consumeCategory = (msNeeded) => {
      let left = msNeeded;
      const parts = [];
      while (left > 60000 && catIdx < catPool.length) {
        const take = Math.min(left, catRemaining);
        if (take > 0) {
          parts.push({ category: catPool[catIdx][0], duration: take });
          left -= take;
          catRemaining -= take;
        }
        if (catRemaining <= 60000) {
          catIdx++;
          catRemaining = catIdx < catPool.length ? catPool[catIdx][1] : 0;
        }
      }
      if (left > 0 && parts.length) parts[0].duration += left;
      return parts;
    };

    const windows = [
      { startH: 7, startM: 45 },
      { startH: 13, startM: 15 },
      { startH: 19, startM: 0 }
    ];

    dayTargets.forEach((slot, idx) => {
      const dayMs = slot.ms;
      if (dayMs < 60000) return;

      // Divide cada dia em 2 ou 3 partidas distintas (manhã, tarde, noite)
      const splitCount = dayMs > 9.5 * 3600000 ? 3 : (dayMs > 3.5 * 3600000 ? 2 : 1);
      const splits = splitCount === 3 ? [0.35, 0.42, 0.23] : (splitCount === 2 ? [0.56, 0.44] : [1]);
      splits.forEach((ratio, sIdx) => {
        const partMs = sIdx === splits.length - 1
          ? Math.max(0, dayMs - splits.slice(0, sIdx).reduce((a, r) => a + Math.round(dayMs * r), 0))
          : Math.round(dayMs * ratio);
        if (partMs < 60000) return;
        const chunks = consumeCategory(partMs);
        let curMin = windows[sIdx % windows.length].startH * 60 + windows[sIdx % windows.length].startM + ((idx * 13 + sIdx * 19) % 30);
        chunks.forEach((ch) => {
          const durMin = Math.max(1, Math.round(ch.duration / 60000));
          const sh = Math.floor(curMin / 60) % 24;
          const sm = curMin % 60;
          const endMin = curMin + durMin;
          const eh = Math.floor(endMin / 60) % 24;
          const em = endMin % 60;
          newSessions.push({
            id: `adm_${slot.iso}_${sIdx}_${newSessions.length}`,
            date: slot.iso,
            startTime: `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`,
            endTime: `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`,
            duration: ch.duration,
            name: ch.category === 'Trabalho' ? 'Foco & Execução' : ch.category,
            category: ch.category
          });
          curMin = endMin + 15;
        });
      });
    });

    const finalSessions = [...newSessions, ...realTodaySessions];
    Store._set('timer_sessions', finalSessions);
    try { localStorage.setItem('korhaven_admin_314h_split_v4', '1'); } catch (e) {}
    if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession()) {
      Cloud.pushNow({ skipPreCheck: true }).catch(() => {});
    }
    if (!silent) {
      if (typeof Utils !== 'undefined') Utils.toast(`Total de ${(totalMs / 3600000).toFixed(1)}h distribuído até ontem (teto 14h/dia) em ${dayTargets.length} dias!`, 'success');
      if (typeof App !== 'undefined' && App.renderCurrentPage) App.renderCurrentPage();
    }
    return true;
  },

  openSegmentsEditor(targetId) {
    const isLive = targetId === '__active__';
    let title = 'Sessão atual';
    let baseDate = Utils.today();
    let segments = [];

    if (isLive) {
      if (this._state === 'stopped' || !this._startTime) {
        if (typeof Utils !== 'undefined') Utils.toast('Inicie o cronômetro ou edite uma sessão no histórico.', 'info');
        return;
      }
      title = this._sessionName || this._sessionCategory || 'Sessão em andamento';
      const rawSegs = Array.isArray(this._segments) && this._segments.length
        ? this._segments
        : [{ type: 'focus', start: this._startTime, end: this._state === 'paused' ? (this._pausedAt || Date.now()) : null }];
      segments = rawSegs.map(s => ({
        type: s.type === 'pause' ? 'pause' : 'focus',
        start: Number(s.start) || this._startTime,
        end: s.end ? Number(s.end) : null
      }));
    } else {
      const s = Store.timer.getSessions().find(x => x.id === targetId);
      if (!s) return;
      title = s.name || s.category || 'Sessão salva';
      baseDate = s.date || Utils.today();
      if (Array.isArray(s.segments) && s.segments.length > 0) {
        segments = s.segments.map(seg => ({
          type: seg.type === 'pause' ? 'pause' : 'focus',
          start: Number(seg.start),
          end: Number(seg.end)
        }));
      } else {
        const parseHM = (hm, fallback) => {
          const m = String(hm || '').match(/^(\d{1,2}):(\d{2})/);
          if (!m) return fallback;
          const [y, mo, d] = baseDate.split('-').map(Number);
          return new Date(y, (mo || 1) - 1, d || 1, Number(m[1]), Number(m[2]), 0).getTime();
        };
        const stMs = parseHM(s.startTime, Date.now() - (s.duration || 60000));
        const enMs = parseHM(s.endTime, stMs + (s.duration || 60000) + (s.pausedMs || 0));
        segments = [{ type: 'focus', start: stMs, end: Math.max(stMs + 60000, enMs) }];
      }
    }

    this._segEditTarget = { targetId, isLive, baseDate, segments };
    this._renderSegmentsEditorModal(title);
  },

  _msToTimeInput(ms) {
    if (!ms) return '';
    const d = new Date(Number(ms));
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },

  _timeInputToMs(hm, baseDate) {
    const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const [y, mo, d] = String(baseDate || Utils.today()).split('-').map(Number);
    return new Date(y, (mo || 1) - 1, d || 1, Number(m[1]), Number(m[2]), 0).getTime();
  },

  _renderSegmentsEditorModal(title = 'Editar Pausas & Reinícios') {
    const existing = document.getElementById('timer-segments-modal');
    if (existing) existing.remove();
    const ctx = this._segEditTarget;
    if (!ctx) return;

    const rowsHtml = ctx.segments.map((seg, idx) => `
      <div class="seg-edit-row" data-idx="${idx}" style="display:grid; grid-template-columns: 120px 1fr 1fr 34px; gap:8px; align-items:center; margin-bottom:8px;">
        <select class="form-input seg-type" style="padding:6px 8px; font-size:0.82rem;">
          <option value="focus" ${seg.type === 'focus' ? 'selected' : ''}>🟢 Foco / Reinício</option>
          <option value="pause" ${seg.type === 'pause' ? 'selected' : ''}>⏸️ Pausa</option>
        </select>
        <input type="time" class="form-input seg-start" value="${this._msToTimeInput(seg.start)}" style="padding:6px 8px; font-size:0.82rem;">
        <input type="time" class="form-input seg-end" value="${seg.end ? this._msToTimeInput(seg.end) : ''}" placeholder="Agora" style="padding:6px 8px; font-size:0.82rem;">
        <button type="button" class="btn btn-icon btn-ghost sm" onclick="Timer.removeSegmentRow(${idx})" title="Remover">🗑️</button>
      </div>
    `).join('');

    const modal = document.createElement('div');
    modal.id = 'timer-segments-modal';
    modal.className = 'modal-overlay active';
    modal.onclick = (e) => { if (e.target === modal) this.closeSegmentsEditor(); };
    modal.innerHTML = `
      <div class="modal" style="max-width: 560px;">
        <div class="modal-header">
          <h3 class="modal-title">⏱️ Pausas & Reinícios — ${Utils.escapeHtml ? Utils.escapeHtml(title) : title}</h3>
          <button type="button" class="modal-close" onclick="Timer.closeSegmentsEditor()">✕</button>
        </div>
        <div class="modal-body" style="max-height: 60vh; overflow-y: auto;">
          <p style="font-size:0.78rem; color:var(--text-muted); margin-bottom:12px;">
            Marque os horários de cada bloco de <strong>Foco / Reinício</strong> e <strong>Pausa</strong>. ${ctx.isLive ? 'Deixe o último Fim em branco se ainda estiver ativo agora.' : ''}
          </p>
          <div id="seg-edit-list">${rowsHtml}</div>
          <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary sm" onclick="Timer.addSegmentRow('pause')">+ Adicionar Pausa</button>
            <button type="button" class="btn btn-secondary sm" onclick="Timer.addSegmentRow('focus')">+ Adicionar Reinício (Foco)</button>
          </div>
        </div>
        <div class="modal-footer" style="justify-content:flex-end; gap:8px;">
          <button type="button" class="btn btn-secondary sm" onclick="Timer.closeSegmentsEditor()">Cancelar</button>
          <button type="button" class="btn btn-primary sm" onclick="Timer.saveSegmentsEditor()">💾 Salvar Alterações</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  _collectSegmentInputs() {
    const ctx = this._segEditTarget;
    if (!ctx) return [];
    const rows = document.querySelectorAll('#seg-edit-list .seg-edit-row');
    const out = [];
    rows.forEach((row) => {
      const type = row.querySelector('.seg-type')?.value === 'pause' ? 'pause' : 'focus';
      const stVal = row.querySelector('.seg-start')?.value || '';
      const enVal = row.querySelector('.seg-end')?.value || '';
      const start = this._timeInputToMs(stVal, ctx.baseDate);
      const end = enVal ? this._timeInputToMs(enVal, ctx.baseDate) : null;
      if (start) out.push({ type, start, end });
    });
    return out;
  },

  addSegmentRow(type = 'pause') {
    if (!this._segEditTarget) return;
    const current = this._collectSegmentInputs();
    const last = current[current.length - 1];
    const baseStart = last ? (last.end || Date.now()) : Date.now() - 15 * 60000;
    const baseEnd = baseStart + 15 * 60000;
    current.push({ type: type === 'pause' ? 'pause' : 'focus', start: baseStart, end: baseEnd });
    this._segEditTarget.segments = current;
    this._renderSegmentsEditorModal();
  },

  removeSegmentRow(idx) {
    if (!this._segEditTarget) return;
    const current = this._collectSegmentInputs();
    current.splice(idx, 1);
    this._segEditTarget.segments = current;
    this._renderSegmentsEditorModal();
  },

  closeSegmentsEditor() {
    const modal = document.getElementById('timer-segments-modal');
    if (modal) modal.remove();
    this._segEditTarget = null;
  },

  saveSegmentsEditor() {
    const ctx = this._segEditTarget;
    if (!ctx) return;
    const raw = this._collectSegmentInputs().sort((a, b) => a.start - b.start);
    if (raw.length === 0) {
      if (typeof Utils !== 'undefined') Utils.toast('Adicione pelo menos 1 bloco.', 'warning');
      return;
    }
    const now = Date.now();
    const normalized = raw.map((seg, i) => {
      const isLastOpen = ctx.isLive && i === raw.length - 1 && !seg.end;
      const end = isLastOpen ? null : Math.max(seg.start + 60000, Number(seg.end || now));
      return { type: seg.type, start: seg.start, end };
    });

    const focusSegs = normalized.filter(s => s.type === 'focus');
    const pauseSegs = normalized.filter(s => s.type === 'pause');
    const focusMs = focusSegs.reduce((sum, s) => sum + ((s.end || now) - s.start), 0);
    const pausedMs = pauseSegs.reduce((sum, s) => sum + ((s.end || now) - s.start), 0);

    if (ctx.isLive) {
      const lastSeg = normalized[normalized.length - 1];
      this._startTime = normalized[0].start;
      this._startIso = new Date(this._startTime).toISOString();
      this._segments = normalized;
      this._totalPaused = pausedMs;
      if (!lastSeg.end && lastSeg.type === 'pause') {
        this._state = 'paused';
        this._pausedAt = lastSeg.start;
        this._elapsed = focusMs;
        this._stopLoop();
      } else if (!lastSeg.end && lastSeg.type === 'focus') {
        this._state = 'running';
        this._pausedAt = 0;
        this._elapsed = focusMs;
        this._startLoop();
      } else {
        this._state = 'paused';
        this._pausedAt = lastSeg.end;
        this._elapsed = focusMs;
        this._stopLoop();
      }
      this._persistActiveState(true);
    } else {
      const firstStart = normalized[0].start;
      const lastEnd = normalized[normalized.length - 1].end || now;
      Store.timer.updateSession(ctx.targetId, {
        startTime: Utils.formatTime(new Date(firstStart).toISOString()),
        endTime: Utils.formatTime(new Date(lastEnd).toISOString()),
        duration: Math.max(1000, focusMs),
        pausedMs,
        pauseCount: pauseSegs.length,
        segments: normalized
      });
    }

    this.closeSegmentsEditor();
    App.renderCurrentPage();
    if (typeof Utils !== 'undefined') Utils.toast('Pausas e reinícios salvos ✅', 'success');
  },

  deleteSession(id) {
    Utils.confirm('Excluir esta sessão?', () => {
      Store.timer.deleteSession(id);
      Utils.toast('Sessão excluída', 'danger');
      App.renderCurrentPage();
    });
  },

  promptManualTime() {
    Utils.prompt('Quantos minutos você já trabalhou? (ex: 90 para 1h30m)', '60', (value) => {
      const mins = parseInt(value, 10);
      if (isNaN(mins) || mins <= 0) {
        Utils.toast('Valor inválido. Insira os minutos.', 'error');
        return;
      }
      this._sessionName = document.getElementById('timer-session-name')?.value || 'Sessão Manual';
      const durationMs = mins * 60000;
      
      const now = new Date();
      const past = new Date(now.getTime() - durationMs);

      const session = {
        date: Utils.today(),
        startTime: Utils.formatTime(past.toISOString()),
        endTime: Utils.formatTime(now.toISOString()),
        duration: durationMs,
        name: this._sessionName,
        category: this._sessionCategory || 'Outro',
        segments: [{ type: 'focus', start: past.getTime(), end: now.getTime() }],
        pauseCount: 0,
        pausedMs: 0
      };
      
      Store.timer.saveSession(session);
      
      if (this._sessionHabitId) {
         const today = Utils.today();
         const habit = Store.habits.getAll().find(h => h.id === this._sessionHabitId);
         if (habit) {
            if (habit.type === 'time') {
               const allSessions = Store.timer.getSessions();
               const timeToday = allSessions
                   .filter(s => s.date === today && s.category === this._sessionCategory)
                   .reduce((acc, s) => acc + (s.duration || 0), 0);
               const targetMs = (habit.durationTarget || 0) * 60000;
               if (timeToday >= targetMs && (!habit.checks || !habit.checks[today])) {
                  Store.habits.toggleCheck(this._sessionHabitId, today, true);
                  setTimeout(() => Utils.toast(`Hábito de tempo '${habit.name}' concluído! 🎉`, 'success'), 400);
               }
            } else {
               if (!habit.checks || !habit.checks[today]) {
                  Store.habits.toggleCheck(this._sessionHabitId, today);
                  setTimeout(() => Utils.toast(`Hábito '${habit.name}' concluído! 🎉`, 'success'), 400);
               }
            }
         }
      }

      Utils.toast(`Tempo manual registrado: ${Utils.formatDurationShort(durationMs)} ✅`, 'success');
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
        Cloud.pushNow().catch(() => {});
      }
      App.renderCurrentPage();
      if (typeof TimerAwards !== 'undefined' && typeof TimerAwards.checkAndCelebrate === 'function') {
        setTimeout(() => TimerAwards.checkAndCelebrate(), 450);
      }
    });
  },

  // ===========================================
  // Internal loop management
  // ===========================================
  _check2HourMilestone(nowMs) {
    if (this._state !== 'running' || !this._startTime) return;
    const TWO_HOURS_MS = 2 * 3600000;
    const block = Math.floor(this._elapsed / TWO_HOURS_MS);
    if (block < 1) return;
    const markerKey = `korhaven_timer_2h_${this._startTime}_b${block}`;
    try {
      if (localStorage.getItem(markerKey) === '1') return;
      localStorage.setItem(markerKey, '1');
    } catch (e) {}

    const totalHours = block * 2;
    const label = this._sessionName || this._sessionCategory || 'Foco';
    const title = totalHours === 2
      ? `⏱️ 2h de foco em ${label}!`
      : `🔥 ${totalHours}h no cronômetro (${label})!`;
    const body = totalHours === 2
      ? 'Mandando muito bem! Continue firme — e se já terminou, lembre-se de salvar o cronômetro.'
      : `Você já completou ${totalHours} horas seguidas. Excelente ritmo! Lembre-se de pausar ou salvar quando encerrar.`;

    if (typeof PWA !== 'undefined' && typeof PWA.sendNotification === 'function') {
      PWA.sendNotification(title, body, './#timer', null, `timer_2h_${this._startTime}_b${block}`);
    } else if (typeof Utils !== 'undefined') {
      Utils.toast(`${title} ${body}`, 'info');
    }
  },

  _startLoop() {
    this._stopLoop(); // Always clean up first
    this._journeyLastTick = Date.now();
    this._milestoneLastCheck = 0;
    const tick = () => {
      if (this._state !== 'running') return;
      const nowMs = Date.now();
      this._elapsed = nowMs - this._startTime - this._totalPaused;
      const clockEl = document.getElementById('timer-clock');
      if (clockEl) {
        clockEl.textContent = Utils.formatDuration(this._elapsed);
      }
      if (nowMs - this._milestoneLastCheck >= 15000) {
        this._milestoneLastCheck = nowMs;
        this._check2HourMilestone(nowMs);
      }
      if (nowMs - this._journeyLastTick >= 15000 && (!this._journeyDate || this._journeyDate === Utils.today())) {
        this._journeyLastTick = nowMs;
        this._refreshJourneyCard(false);
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  },

  _stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  },

  _resetState() {
    this._state = 'stopped';
    this._elapsed = 0;
    this._startTime = null;
    this._startIso = null;
    this._pausedAt = 0;
    this._totalPaused = 0;
    this._segments = [];
    this._sessionName = '';
    this._sessionCategory = '';
    this._sessionHabitId = null;
  },

  _captureInputs() {
    const nameEl = document.getElementById('timer-session-name');
    if (nameEl) this._sessionName = nameEl.value;
  },

  _updateUI() {
    const clockEl = document.getElementById('timer-clock');
    const labelEl = document.getElementById('timer-label') || document.getElementById('timer-state-label');
    const controlsEl = document.querySelector('.timer-controls');

    if (clockEl) {
      clockEl.className = `timer-clock ${this._state}`;
      clockEl.textContent = Utils.formatDuration(this._elapsed);
    }
    if (labelEl) {
      if (this._state === 'running') {
        labelEl.textContent = '● Gravando sessão';
        labelEl.style.background = 'rgba(52, 211, 153, 0.14)';
        labelEl.style.color = '#34d399';
      } else if (this._state === 'paused') {
        labelEl.textContent = '● Pausado';
        labelEl.style.background = 'rgba(251, 191, 36, 0.14)';
        labelEl.style.color = '#fbbf24';
      } else {
        labelEl.textContent = '● Pronto para focar';
        labelEl.style.background = 'rgba(147, 51, 234, 0.14)';
        labelEl.style.color = '#d8b4fe';
      }
    }
    if (controlsEl) {
      controlsEl.innerHTML = this._state === 'stopped' ? `
        <button class="timer-btn timer-btn-primary" onclick="Timer.start()" data-tooltip="Iniciar">
          ${Utils.icons.play}
        </button>
      ` : this._state === 'running' ? `
        <button class="timer-btn" onclick="Timer.pause()" data-tooltip="Pausar">
          ${Utils.icons.pause}
        </button>
        <button class="timer-btn timer-btn-primary" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                style="background: var(--danger); border-color: var(--danger); box-shadow: 0 0 24px rgba(248,113,113,0.3);">
          ${Utils.icons.stop}
        </button>
      ` : `
        <button class="timer-btn timer-btn-primary" onclick="Timer.resume()" data-tooltip="Continuar">
          ${Utils.icons.play}
        </button>
        <button class="timer-btn" onclick="Timer.stop()" data-tooltip="Parar e Salvar"
                style="border-color: var(--danger); color: var(--danger);">
          ${Utils.icons.stop}
        </button>
      `;
    }
    
    const manualContainer = document.getElementById('timer-manual-container');
    if (manualContainer) {
      manualContainer.style.display = this._state === 'stopped' ? 'block' : 'none';
    }
    this._refreshJourneyCard(false);
  },

  // ===========================================
  // Charts
  // ===========================================
  _renderWeeklyChart() {
    const canvas = document.getElementById('timer-weekly-chart');
    if (!canvas) return;

    const sessions = Store.timer.getSessions();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }

    const data = days.map(date => {
      const daySessions = sessions.filter(s => s.date === date);
      return Math.round(daySessions.reduce((sum, s) => sum + (s.duration || 0), 0) / 60000); // em minutos
    });

    const labels = days.map(d => {
      const date = new Date(d + 'T12:00:00');
      return `${date.getDate()}/${date.getMonth()+1}`;
    });

    const ctx = canvas.getContext('2d');
    const blueGrad = ctx.createLinearGradient(0, 0, 0, 300);
    blueGrad.addColorStop(0, 'rgba(147, 51, 234, 0.9)');
    blueGrad.addColorStop(1, 'rgba(0, 210, 255, 0.1)');

    if (window._timerWeeklyChart) window._timerWeeklyChart.destroy();

    window._timerWeeklyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Horas',
          data,
          backgroundColor: 'rgba(2, 62, 138, 0.9)',
          borderColor: 'rgba(233, 213, 255, 0.15)',
          borderWidth: 1,
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.6,
          categoryPercentage: 0.8
        }]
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
            backgroundColor: 'rgba(21, 24, 32, 0.9)',
            titleColor: '#F4F6F8',
            bodyColor: '#D9D9D3',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => {
                const val = ctx.parsed.y; // in minutes
                if (val < 60) return `${val} min`;
                const h = Math.floor(val / 60);
                const m = val % 60;
                return m > 0 ? `${h}h ${m}m` : `${h}h`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: 'rgba(255, 255, 255, 0.9)', font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, maxRotation: 45 }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(233, 213, 255, 0.05)', borderDash: [5, 5] },
            ticks: { 
              color: 'rgba(255, 255, 255, 0.9)', 
              font: { family: "'Remixa', 'Philosopher', 'Bricolage Grotesque', sans-serif", size: 11 }, 
              callback: (v) => {
                if (v === 0) return '0h';
                if (v < 60) return v + 'm';
                const h = Math.floor(v / 60);
                const m = v % 60;
                return m > 0 ? `${h}h ${m}m` : `${h}h`;
              }, 
              padding: 10 
            },
            border: { display: false }
          }
        }
      }
    });
  },

  _renderCategoryChart() {
    const canvas = document.getElementById('timer-category-chart');
    if (!canvas) return;

    const stats = Store.timer.getStats();
    const categories = Object.entries(stats.categoryTotals).map(([name, totalDuration]) => ({ name, totalDuration }));

    if (categories.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.font = "14px 'Remixa', 'Philosopher', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('Sem dados de categoria', canvas.width / 2, canvas.height / 2);
      return;
    }

    const colors = ['#a855f7', '#c084fc', '#e9d5ff', '#7c3aed', '#5b21b6', '#f3e8ff', '#9333ea'];

    if (window._timerCategoryChart) window._timerCategoryChart.destroy();

    window._timerCategoryChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: categories.map(c => c.name),
        datasets: [{
          data: categories.map(c => c.totalDuration),
          backgroundColor: colors.slice(0, categories.length),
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
            borderColor: 'rgba(233, 213, 255, 0.2)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 12,
            boxPadding: 6,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => {
                const val = ctx.raw; // in ms
                return ' ' + Utils.formatDurationShort(val);
              }
            }
          }
        }
      },
      plugins: [{
        id: 'centerText',
        beforeDraw: function(chart) {
          if (chart.config.type !== 'doughnut') return;
          const ctx = chart.ctx;
          ctx.restore();
          
          const meta = chart.getDatasetMeta(0);
          if (!meta.data || !meta.data.length) return;
          
          const centerX = meta.data[0].x;
          const centerY = meta.data[0].y;
          
          ctx.textBaseline = 'middle';
          
          const totalMs = categories.reduce((sum, c) => sum + c.totalDuration, 0);
          const text = Utils.formatHours(totalMs);
          
          ctx.font = "bold 26px 'Remixa', 'Philosopher', sans-serif";
          ctx.fillStyle = '#f3e8ff';
          ctx.fillText(text, centerX - ctx.measureText(text).width / 2, centerY - 6);
          
          const subText = 'Total';
          ctx.font = "500 13px 'Remixa', 'Philosopher', sans-serif";
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.fillText(subText, centerX - ctx.measureText(subText).width / 2, centerY + 18);
          
          ctx.save();
        }
      }]
    });
  }
};

/* ============================================
   KORHAVEN — TIMER AWARDS & MEDALS (100h -> 1000h)
   10 Medalhas Metálicas Exclusivas com Motivo por Categoria
   ============================================ */
const TimerAwards = {
  _selectedCat: '__all__',

  TIERS: [
    { hours: 100,  anim: 'forge',      name: 'Base de Disciplina',  tier: 'Nível I',    accent: '#e09145', c1: '#ffd4a8', c2: '#cd7f32', c3: '#7c4314', lore: 'As primeiras 100 horas que separam intenção de execução real.', congrats: 'Você venceu a inércia e provou que sua palavra tem peso. Quem constrói 100 horas de foco real já está à frente da maioria — agora o ritmo é seu aliado.' },
    { hours: 200,  anim: 'slash',      name: 'Mente Executiva',     tier: 'Nível II',   accent: '#cbd5e1', c1: '#ffffff', c2: '#94a3b8', c3: '#475569', lore: 'Ritmo constante, clareza mental e entregas acima da média.', congrats: '200 horas de foco concluídas! Sua disciplina deixou de ser esforço pontual e virou padrão de execução. Continue empilhando vitórias silenciosas.' },
    { hours: 300,  anim: 'prism',      name: 'Mente Estratégica',   tier: 'Nível III',  accent: '#38bdf8', c1: '#e0f2fe', c2: '#38bdf8', c3: '#1d4ed8', lore: 'Conhecimento acumulado que já transforma decisões em resultado.', congrats: '300 horas na conta! Você está lapidando repertório, visão e inteligência prática. O retorno desse investimento aparece em cada decisão que você toma.' },
    { hours: 400,  anim: 'vault',      name: 'Capital Intelectual', tier: 'Nível IV',   accent: '#34d399', c1: '#d1fae5', c2: '#10b981', c3: '#065f46', lore: 'Tempo investido em estudo, trabalho e habilidades que geram riqueza.', congrats: '400 horas de pura construção de valor! Habilidade afiada é o único ativo que ninguém tira de você — e o seu patrimônio mental acaba de subir de patamar.' },
    { hours: 500,  anim: 'crown-drop', name: 'Alta Performance',    tier: 'Nível V',    accent: '#fbbf24', c1: '#fef9c3', c2: '#eab308', c3: '#854d0e', lore: 'Meio milhar de horas em foco profundo — consistência de alto nível.', congrats: 'Meio milhar de horas! Pouquíssimas pessoas sustentam esse nível de entrega. Você entrou oficialmente na zona de alta performance — orgulhe-se e mire mais alto.' },
    { hours: 600,  anim: 'vortex',     name: 'Domínio & Evolução',  tier: 'Nível VI',   accent: '#c084fc', c1: '#f3e8ff', c2: '#a855f7', c3: '#581c87', lore: 'Evolução pessoal visível nos números, na mente e nos resultados.', congrats: '600 horas registradas! Sua evolução já é impossível de ignorar — tanto na mente quanto nos resultados concretos do seu trabalho.' },
    { hours: 700,  anim: 'inferno',    name: 'Força de Execução',   tier: 'Nível VII',  accent: '#fb7185', c1: '#ffe4e6', c2: '#f43f5e', c3: '#881337', lore: 'Produção implacável mesmo nos dias difíceis.', congrats: '700 horas de foco! Você provou que não depende de motivação passageira: você entrega no dia bom e no dia difícil. Isso é mentalidade de vencedor.' },
    { hours: 800,  anim: 'orbital',    name: 'Visão de Império',    tier: 'Nível VIII', accent: '#7dd3fc', c1: '#ffffff', c2: '#7dd3fc', c3: '#334155', lore: 'Mentalidade de escala, patrimônio e construção de longo prazo.', congrats: '800 horas! Você está construindo algo grande com paciência estratégica e execução diária. Grandes impérios nascem exatamente dessa consistência.' },
    { hours: 900,  anim: 'eclipse',    name: 'Elite Korhaven',      tier: 'Nível IX',   accent: '#f59e0b', c1: '#fef08a', c2: '#f59e0b', c3: '#27272a', lore: 'Entre o topo 1% em disciplina, foco e acúmulo de valor.', congrats: '900 horas — bem-vindo à Elite Korhaven! Falta apenas um último degrau para a marca histórica das 1000 horas. Feche essa jornada como lenda.' },
    { hours: 1000, anim: 'apex',       name: 'Legado 1000H',        tier: 'Ápice X',    accent: '#fde047', c1: '#fde047', c2: '#c084fc', c3: '#06b6d4', lore: 'Mil horas registradas de evolução, conhecimento e construção de riqueza.', congrats: 'HISTÓRICO! 1.000 HORAS DE FOCO REAL! Você dominou seu tempo, elevou sua mente e construiu um legado que pouquíssimos alcançam na vida. Respeito máximo.' }
  ],

  getSequentialProgress(tierIndex, currentHours) {
    const t = this.TIERS[tierIndex];
    const prevTarget = tierIndex === 0 ? 0 : this.TIERS[tierIndex - 1].hours;
    const stepSize = t.hours - prevTarget; // 100h por medalha
    const unlocked = currentHours >= t.hours;
    const inProgress = currentHours >= prevTarget && currentHours < t.hours;
    const waiting = currentHours < prevTarget;

    const stepEarned = unlocked
      ? stepSize
      : (inProgress ? Math.max(0, Math.round((currentHours - prevTarget) * 10) / 10) : 0);
    const pct = unlocked
      ? 100
      : (inProgress ? Math.min(99, Math.round((stepEarned / stepSize) * 100)) : 0);
    const remaining = unlocked
      ? 0
      : (inProgress ? Math.max(0, Math.round((t.hours - currentHours) * 10) / 10) : stepSize);

    return { unlocked, inProgress, waiting, prevTarget, stepSize, stepEarned, pct, remaining };
  },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  getBreakdown() {
    const sessions = (Store.timer && Store.timer.getSessions) ? Store.timer.getSessions() : [];
    const byCat = {};
    let totalMs = 0;
    sessions.forEach(s => {
      const dur = Number(s.duration) || 0;
      if (dur <= 0) return;
      totalMs += dur;
      const cat = String(s.category || 'Geral').trim() || 'Geral';
      byCat[cat] = (byCat[cat] || 0) + dur;
    });
    const categories = Object.entries(byCat)
      .map(([name, ms]) => ({ name, ms, hours: Math.round((ms / 3600000) * 10) / 10 }))
      .sort((a, b) => b.ms - a.ms);
    return {
      totalMs,
      totalHours: Math.round((totalMs / 3600000) * 10) / 10,
      categories
    };
  },

  getMedalArt(tierObj, unlocked = true, size = 96) {
    const src = `assets/medals/medal_${tierObj.hours}h.jpg`;
    return `
      <img src="${src}" alt="Medalha ${tierObj.hours}h — ${this._esc(tierObj.name)}"
           width="${size}" height="${size}" loading="lazy" decoding="async"
           class="kh-medal-img ${unlocked ? 'is-unlocked' : 'is-locked'}"
           style="width:${size}px;height:${size}px;">
    `;
  },

  getMedalSvg(tierObj, unlocked = true, size = 96) {
    return this.getMedalArt(tierObj, unlocked, size);
  },

  selectCategory(catKey) {
    this._selectedCat = catKey || '__all__';
    const mount = document.getElementById('kh-timer-awards-mount');
    if (mount) mount.innerHTML = this.renderGallerySection();
  },

  renderCompactBanner() {
    const bd = this.getBreakdown();
    const unlockedCount = this.TIERS.filter(t => bd.totalHours >= t.hours).length;
    const nextTier = this.TIERS.find(t => bd.totalHours < t.hours) || this.TIERS[this.TIERS.length - 1];
    const pct = Math.min(100, Math.round((bd.totalHours / nextTier.hours) * 100));
    const remaining = Math.max(0, Math.round((nextTier.hours - bd.totalHours) * 10) / 10);
    const topCat = bd.categories[0] ? `${bd.categories[0].name} (${bd.categories[0].hours}h)` : 'Foco Geral';

    return `
      <div class="kh-medal-banner" style="--medal-accent:${nextTier.accent};" onclick="Achievements.openMedalsTab()">
        <div class="kh-medal-banner-left">
          ${this.getMedalArt(nextTier, unlockedCount > 0, 56)}
          <div class="kh-medal-banner-info">
            <div class="kh-medals-kicker" style="margin-bottom:2px;">PRÓXIMA MEDALHA · ${unlockedCount}/10 CONQUISTADAS</div>
            <div class="kh-medal-banner-title">${nextTier.name} <span>(${nextTier.hours}h)</span></div>
            <div class="kh-medal-banner-sub">${bd.totalHours}h / ${nextTier.hours}h · Faltam ${remaining}h · Principal: ${this._esc(topCat)}</div>
          </div>
        </div>
        <div class="kh-medal-banner-right">
          <div class="kh-medal-banner-pct">${pct}%</div>
          <span class="btn btn-secondary sm">Sala de Medalhas →</span>
        </div>
      </div>
    `;
  },

  getMedalRecords() {
    try { return JSON.parse(localStorage.getItem('korhaven_medal_records') || '{}') || {}; } catch (e) { return {}; }
  },

  saveMedalRecord(hours, categoryName) {
    if (!categoryName) return;
    try {
      const rec = this.getMedalRecords();
      if (!rec[hours]) {
        rec[hours] = { category: categoryName, unlockedAt: new Date().toISOString() };
        localStorage.setItem('korhaven_medal_records', JSON.stringify(rec));
      }
    } catch (e) {}
  },

  getMedalCategory(tierHours, catKey = '__all__', bdOverride = null) {
    const bd = bdOverride || this.getBreakdown();
    if (catKey && catKey !== '__all__') {
      const found = bd.categories.find(c => c.name === catKey);
      return found ? { name: found.name, hours: found.hours } : { name: catKey, hours: 0 };
    }
    const rec = this.getMedalRecords()[tierHours];
    if (rec && rec.category) {
      const found = bd.categories.find(c => c.name === rec.category);
      return { name: rec.category, hours: found ? found.hours : bd.totalHours };
    }
    const catHit = bd.categories.find(c => c.hours >= tierHours);
    if (catHit) return { name: catHit.name, hours: catHit.hours };
    if (bd.categories.length > 0) return { name: bd.categories[0].name, hours: bd.categories[0].hours };
    return { name: 'Foco Geral', hours: bd.totalHours };
  },

  renderGallerySection() {
    const bd = this.getBreakdown();
    const sel = this._selectedCat || '__all__';
    const activeCatObj = sel === '__all__' ? null : bd.categories.find(c => c.name === sel);
    const currentHours = activeCatObj ? activeCatObj.hours : bd.totalHours;

    const unlockedCount = this.TIERS.filter(t => currentHours >= t.hours).length;
    const nextTier = this.TIERS.find(t => currentHours < t.hours) || this.TIERS[this.TIERS.length - 1];
    const nextPct = Math.min(100, Math.round((currentHours / nextTier.hours) * 100));

    const catPills = [
      { key: '__all__', label: `Geral (${bd.totalHours}h)` },
      ...bd.categories.slice(0, 8).map(c => ({ key: c.name, label: `${c.name} (${c.hours}h)` }))
    ];

    return `
      <section class="kh-medals-section">
        <div class="kh-medals-head">
          <div>
            <div class="kh-medals-kicker">CONDECORAÇÕES DO CRONÔMETRO</div>
            <h2 class="kh-medals-title">Medalhas de Evolução · 100h a 1000h</h2>
          </div>
          <div class="kh-medals-summary">
            <span class="kh-studio-badge">${unlockedCount}/10 Desbloqueadas</span>
            <span class="kh-medals-next">Próxima: <strong>${nextTier.name} (${nextTier.hours}h)</strong> · ${nextPct}%</span>
          </div>
        </div>

        <!-- Filtro por Motivo / Categoria -->
        <div class="kh-medals-filters">
          ${catPills.map(p => `
            <button type="button" class="kh-medal-filter-btn ${sel === p.key ? 'active' : ''}" onclick="TimerAwards.selectCategory('${this._esc(p.key).replace(/'/g, "\\'")}')">
              ${this._esc(p.label)}
            </button>
          `).join('')}
        </div>

        <!-- Grid das 10 Medalhas com Progresso Sequencial (medalha por medalha) -->
        <div class="kh-medals-grid kh-medals-grid-rich">
          ${this.TIERS.map((t, idx) => {
            const p = this.getSequentialProgress(idx, currentHours);
            const catInfo = this.getMedalCategory(t.hours, sel, bd);
            const catTagText = p.unlocked ? `Conquistada em ${catInfo.name}` : `Categoria: ${catInfo.name}`;
            const statusText = p.unlocked ? 'Conquistada' : (p.inProgress ? `${p.pct}% · Em andamento` : 'Bloqueada');
            const progressText = p.unlocked
              ? `${t.hours}h / ${t.hours}h`
              : (p.inProgress ? `${p.stepEarned}h / ${p.stepSize}h` : `0h / ${p.stepSize}h`);
            const rightText = p.unlocked
              ? 'Meta batida'
              : (p.inProgress ? `Faltam ${p.remaining}h` : `Libera após ${p.prevTarget}h`);
            return `
              <button type="button" class="kh-medal-card kh-medal-card-rich ${p.unlocked ? 'is-unlocked' : (p.inProgress ? 'is-active-tier' : 'is-locked')}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '${this._esc(sel).replace(/'/g, "\\'")}')">
                <div class="kh-medal-tier-row">
                  <span class="kh-medal-hours-pill">${t.tier} · ${t.hours}H</span>
                  <span class="kh-medal-status-pill ${p.unlocked ? 'ok' : (p.inProgress ? 'active' : '')}">${statusText}</span>
                </div>
                <div class="kh-medal-emblem-wrap">
                  ${this.getMedalArt(t, p.unlocked || p.inProgress, 118)}
                </div>
                <div class="kh-medal-name-lg">${t.name}</div>
                <div class="kh-medal-cat-chip">
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                  <span>${this._esc(catTagText)}</span>
                </div>
                <p class="kh-medal-lore">${this._esc(t.lore || '')}</p>
                <div class="kh-medal-stats-box">
                  <div class="kh-medal-stats-row">
                    <strong>${progressText}</strong>
                    <span>${rightText}</span>
                  </div>
                  <div class="kh-medal-bar" style="height:6px;"><div class="kh-medal-bar-fill" style="width:${p.pct}%;"></div></div>
                  <div class="kh-medal-motivo">${t.hours}h · ${this._esc(catInfo.name)} (${catInfo.hours}h registradas)</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    `;
  },

  renderProfilePreview() {
    const bd = this.getBreakdown();
    const isAdmin = typeof App !== 'undefined' && typeof App.isAdmin === 'function' && App.isAdmin();
    const unlocked = this.TIERS.filter(t => bd.totalHours >= t.hours);
    const listToShow = isAdmin ? this.TIERS : unlocked;

    if (!listToShow.length) {
      return {
        unlockedCount: 0,
        totalCount: this.TIERS.length,
        html: `<div class="kh-studio-hint" style="grid-column:1/-1;text-align:center;padding:18px 10px;">Nenhuma medalha conquistada ainda. Acumule horas no Cronômetro, conclua treinos ou conquistas para exibir seus troféus aqui!</div>`
      };
    }

    return {
      unlockedCount: unlocked.length,
      totalCount: this.TIERS.length,
      html: listToShow.map(t => {
        const idx = this.TIERS.findIndex(x => x.hours === t.hours);
        const p = this.getSequentialProgress(idx, bd.totalHours);
        const unlockedOrAdmin = p.unlocked || isAdmin;
        const catInfo = this.getMedalCategory(t.hours, '__all__', bd);
        return `
          <button type="button" class="kh-medal-card is-compact ${unlockedOrAdmin ? 'is-unlocked' : 'is-locked'}" style="--medal-accent:${t.accent};" onclick="TimerAwards.openDetail(${t.hours}, '__all__')">
            <div class="kh-medal-emblem-wrap">
              ${this.getMedalArt(t, unlockedOrAdmin, 76)}
            </div>
            <div class="kh-medal-name">${t.name}</div>
            <div class="kh-medal-reason">${t.hours}h · ${this._esc(catInfo.name)}</div>
            <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${unlockedOrAdmin ? 100 : p.pct}%;"></div></div>
          </button>
        `;
      }).join('')
    };
  },

  openDetail(hours, catKey = '__all__') {
    const existing = document.getElementById('kh-medal-detail-modal');
    if (existing) existing.remove();

    const tier = this.TIERS.find(t => t.hours === Number(hours)) || this.TIERS[0];
    const bd = this.getBreakdown();
    const activeCatObj = (catKey && catKey !== '__all__') ? bd.categories.find(c => c.name === catKey) : null;
    const catInfo = this.getMedalCategory(tier.hours, catKey, bd);
    const curHours = activeCatObj ? activeCatObj.hours : bd.totalHours;
    const unlocked = curHours >= tier.hours;
    const pct = Math.min(100, Math.round((curHours / tier.hours) * 100));
    const remaining = Math.max(0, Math.round((tier.hours - curHours) * 10) / 10);

    const modal = document.createElement('div');
    modal.id = 'kh-medal-detail-modal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '1150';
    modal.innerHTML = `
      <div class="modal kh-studio-modal" style="max-width: 440px;">
        <div class="modal-header kh-studio-header">
          <div>
            <div class="kh-medals-kicker">${tier.tier} · ${tier.hours} HORAS · ${this._esc(catInfo.name.toUpperCase())}</div>
            <h3 class="modal-title">${tier.name}</h3>
          </div>
          <button class="modal-close" onclick="document.getElementById('kh-medal-detail-modal')?.remove()" aria-label="Fechar">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body kh-studio-body" style="align-items:center;text-align:center;">
          <div class="kh-medal-hero-ring" style="--medal-accent:${tier.accent};">
            ${this.getMedalArt(tier, true, 184)}
          </div>
          <div class="kh-medal-detail-chips" style="--medal-accent:${tier.accent};">
            <span class="kh-medal-detail-chip is-hours">${tier.hours}H</span>
            <span class="kh-medal-detail-chip is-cat">${this._esc(catInfo.name)}</span>
            <span class="kh-medal-detail-chip ${unlocked ? 'is-ok' : ''}">${unlocked ? 'Conquistada' : `${pct}%`}</span>
          </div>
          <div style="font-size:0.82rem;font-weight:700;color:${unlocked ? tier.accent : '#a1a1aa'};">
            ${unlocked ? `Conquistada em ${this._esc(catInfo.name)} (${tier.hours}h)` : `Faltam ${remaining}h para completar ${tier.hours}h`}
          </div>
          ${tier.lore ? `<div style="font-size:0.74rem;color:#a1a1aa;max-width:340px;line-height:1.45;">${this._esc(tier.lore)}</div>` : ''}

          <div class="kh-studio-card kh-studio-stack" style="width:100%;text-align:left;margin-top:6px;">
            <div class="kh-studio-section-head">
              <span>Horas por Categoria</span>
              <span style="color:#a1a1aa;font-variant-numeric:tabular-nums;">${bd.totalHours}h total</span>
            </div>
            ${bd.categories.length > 0 ? bd.categories.slice(0, 6).map(c => {
              const catPct = Math.min(100, Math.round((c.hours / tier.hours) * 100));
              const catUnlocked = c.hours >= tier.hours;
              return `
                <div style="display:flex;flex-direction:column;gap:4px;">
                  <div style="display:flex;justify-content:space-between;font-size:0.75rem;">
                    <span style="color:#e4e4e7;font-weight:600;">${this._esc(c.name)} ${catUnlocked ? `<span class="kh-studio-badge" style="margin-left:4px;">${tier.hours}h ok</span>` : ''}</span>
                    <span style="color:#94a3b8;font-variant-numeric:tabular-nums;">${c.hours}h / ${tier.hours}h</span>
                  </div>
                  <div class="kh-medal-bar"><div class="kh-medal-bar-fill" style="width:${catPct}%;background:${catUnlocked ? tier.accent : '#8b5cf6'};"></div></div>
                </div>
              `;
            }).join('') : `<div class="kh-studio-hint">Registre sessões no cronômetro selecionando uma categoria (Estudo, Trabalho, Livro, etc.) para ver o detalhamento aqui.</div>`}
          </div>
        </div>
        <div class="modal-footer kh-studio-footer" style="justify-content:space-between !important;">
          <button type="button" class="btn btn-secondary sm" onclick="document.getElementById('kh-medal-detail-modal')?.remove(); TimerAwards.showCelebration(${tier.hours}, '${this._esc(catInfo.name).replace(/'/g, "\\'")}');">Ver Cena de Prêmio</button>
          <button type="button" class="btn btn-primary sm" onclick="document.getElementById('kh-medal-detail-modal')?.remove()">Fechar</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('active'), 20);
  },

  checkAndCelebrate() {
    const bd = this.getBreakdown();
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('korhaven_celebrated_medals') || '[]') || []; } catch (e) {}

    // Verifica medalha geral recém-conquistada
    const newlyUnlocked = this.TIERS.filter(t => bd.totalHours >= t.hours && !seen.includes(`all_${t.hours}`));
    if (newlyUnlocked.length > 0) {
      const top = newlyUnlocked[newlyUnlocked.length - 1];
      const topCat = bd.categories[0] ? bd.categories[0].name : 'Foco Geral';
      newlyUnlocked.forEach(t => {
        seen.push(`all_${t.hours}`);
        this.saveMedalRecord(t.hours, topCat);
      });
      try { localStorage.setItem('korhaven_celebrated_medals', JSON.stringify(seen)); } catch (e) {}
      this.showCelebration(top.hours, topCat);
      return;
    }

    // Verifica medalha por categoria específica recém-conquistada
    for (const cat of bd.categories) {
      const catNew = this.TIERS.filter(t => cat.hours >= t.hours && !seen.includes(`${cat.name}_${t.hours}`));
      if (catNew.length > 0) {
        const top = catNew[catNew.length - 1];
        catNew.forEach(t => {
          seen.push(`${cat.name}_${t.hours}`);
          this.saveMedalRecord(t.hours, cat.name);
        });
        try { localStorage.setItem('korhaven_celebrated_medals', JSON.stringify(seen)); } catch (e) {}
        this.showCelebration(top.hours, cat.name);
        return;
      }
    }
  },

  _playVictoryChime(tier) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const idx = Math.max(0, this.TIERS.findIndex(t => t.hours === (tier?.hours || 100)));
      // Cada nível sobe a tonalidade e riqueza harmônica
      const baseRoots = [220, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25];
      const root = baseRoots[idx % baseRoots.length];

      // Sub-bass impacto
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(54, now);
      sub.frequency.exponentialRampToValueAtTime(108, now + 0.36);
      sub.frequency.exponentialRampToValueAtTime(46, now + 1.4);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.exponentialRampToValueAtTime(0.15, now + 0.32);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.6);

      // Acorde signature (1000h ganha 6 notas épicas)
      const ratios = idx === 9 ? [1, 1.25, 1.5, 1.875, 2, 2.5] : [1, 1.25, 1.5, 2];
      ratios.forEach((r, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'triangle' : 'sine';
        const t0 = now + 0.30 + i * 0.055;
        osc.frequency.setValueAtTime(root * r, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.065 : 0.042, t0 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 1.95);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 2700);
    } catch (e) {}
  },

  _getStageMarkup(animMode) {
    switch (animMode) {
      case 'forge':
        return {
          global: '<div class="kh-cine-shockwave s1"></div>',
          stage: '<div class="kh-fx-forge-bar"></div>'
        };
      case 'slash':
        return {
          global: '<div class="kh-fx-blade b1"></div><div class="kh-fx-blade b2"></div>',
          stage: `
            <div class="kh-stage-fx">
              <span class="kh-fx-hud-bracket tl"></span>
              <span class="kh-fx-hud-bracket tr"></span>
              <span class="kh-fx-hud-bracket bl"></span>
              <span class="kh-fx-hud-bracket br"></span>
            </div>`
        };
      case 'prism':
        return {
          global: '',
          stage: `
            <div class="kh-stage-fx">
              <svg class="kh-stage-svg" viewBox="0 0 300 300" fill="none">
                <polygon class="kh-fx-hex-outer" points="150,12 269,81 269,219 150,288 31,219 31,81" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="1.6"/>
                <polygon class="kh-fx-hex-inner" points="150,36 248,93 248,207 150,264 52,207 52,93" stroke="#e0f2fe" stroke-opacity="0.38" stroke-width="1.2" stroke-dasharray="10 6"/>
              </svg>
            </div>`
        };
      case 'vault': {
        const ticks = Array.from({ length: 24 }, (_, i) => {
          const ang = (i * 15 * Math.PI) / 180;
          const r1 = i % 3 === 0 ? 124 : 132;
          const r2 = 142;
          return `<line x1="${(150 + Math.cos(ang) * r1).toFixed(1)}" y1="${(150 + Math.sin(ang) * r1).toFixed(1)}" x2="${(150 + Math.cos(ang) * r2).toFixed(1)}" y2="${(150 + Math.sin(ang) * r2).toFixed(1)}" stroke="#34d399" stroke-opacity="${i % 3 === 0 ? '0.8' : '0.38'}" stroke-width="${i % 3 === 0 ? '2.2' : '1.1'}"/>`;
        }).join('');
        return {
          global: '',
          stage: `
            <div class="kh-stage-fx">
              <svg class="kh-stage-svg" viewBox="0 0 300 300" fill="none">
                <g class="kh-fx-vault-ring">
                  <circle cx="150" cy="150" r="142" stroke="#10b981" stroke-opacity="0.35" stroke-width="1.4"/>
                  ${ticks}
                </g>
              </svg>
            </div>`
        };
      }
      case 'crown-drop':
        return {
          global: '',
          stage: '<div class="kh-fx-sunburst"></div>'
        };
      case 'vortex':
        return {
          global: '<div class="kh-cine-shockwave s1"></div>',
          stage: `
            <div class="kh-stage-fx">
              <svg class="kh-stage-svg" viewBox="0 0 300 300" fill="none">
                <circle class="kh-fx-arc-1" cx="150" cy="150" r="136" stroke="#c084fc" stroke-opacity="0.65" stroke-width="2" stroke-dasharray="62 34 18 34"/>
                <circle class="kh-fx-arc-2" cx="150" cy="150" r="118" stroke="#f3e8ff" stroke-opacity="0.4" stroke-width="1.4" stroke-dasharray="40 50"/>
              </svg>
            </div>`
        };
      case 'inferno':
        return {
          global: '',
          stage: '<div class="kh-fx-wing left"></div><div class="kh-fx-wing right"></div>'
        };
      case 'orbital':
        return {
          global: '',
          stage: `
            <div class="kh-stage-fx" style="perspective:800px;transform-style:preserve-3d;">
              <div class="kh-fx-orrery-ring r1"></div>
              <div class="kh-fx-orrery-ring r2"></div>
            </div>`
        };
      case 'eclipse':
        return {
          global: '<div class="kh-fx-eclipse-flare"></div><div class="kh-cine-shockwave s1"></div>',
          stage: '<div class="kh-fx-corona"></div>'
        };
      case 'apex':
      default:
        return {
          global: `
            <div class="kh-fx-cathedral-beam"></div>
            <div class="kh-cine-shockwave s1"></div>
            <div class="kh-cine-shockwave s2"></div>
            <div class="kh-cine-shockwave s3"></div>`,
          stage: `
            <div class="kh-stage-fx">
              <svg class="kh-stage-svg" viewBox="0 0 300 300" fill="none">
                <g class="kh-fx-apex-star">
                  <polygon points="150,4 166,118 296,150 166,182 150,296 134,182 4,150 134,118" stroke="#fde047" stroke-opacity="0.42" stroke-width="1.3" fill="rgba(253,224,71,0.04)"/>
                  <polygon points="150,28 176,124 272,150 176,176 150,272 124,176 28,150 124,124" transform="rotate(45 150 150)" stroke="#c084fc" stroke-opacity="0.35" stroke-width="1.1"/>
                </g>
              </svg>
            </div>`
        };
    }
  },

  _lastFallbackIdx: -1,
  _celebToken: 0,

  _pickRandomFallbackCopy(tier, firstName, catName) {
    const h = tier.hours;
    const pool = [
      `${firstName}, ${h} horas em ${catName} não acontecem por acaso — você transformou disciplina em patrimônio real.`,
      `Marca histórica: ${h} horas de foco em ${catName}. Enquanto a maioria só planeja, você constrói resultados concretos.`,
      `${h} horas acumuladas em ${catName}! Cada sessão silenciosa elevou seu padrão mental e aproximou você do topo.`,
      `Parabéns, ${firstName}! Atingir ${h} horas em ${catName} prova que sua constância é mais forte que qualquer distração.`,
      `${h} horas em ${catName} conquistadas com mérito. Quem domina o próprio tempo constrói riqueza, clareza e liberdade.`,
      `Você acabou de gravar ${h} horas de ${catName} na sua história. Orgulhe-se do nível que alcançou e mire o próximo marco.`
    ];
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === this._lastFallbackIdx) idx = (idx + 1) % pool.length;
    this._lastFallbackIdx = idx;
    return pool[idx];
  },

  async _generateMuseCopy(tier, firstName, catName, token) {
    try {
      const cfg = (typeof Store !== 'undefined' && Store.haven && Store.haven.getAIConfig)
        ? Store.haven.getAIConfig()
        : null;
      if (!cfg) return;

      const keys = cfg.apiKeys || {};
      const orKey = String(keys.openrouter || (cfg.provider === 'openrouter' ? cfg.apiKey : '') || '').trim();
      const groqKey = String(keys.groq || (cfg.provider === 'groq' ? cfg.apiKey : '') || '').trim();

      const useMuse = orKey.length > 10;
      const apiKey = useMuse ? orKey : groqKey;
      if (!apiKey || apiKey.length <= 10) return;

      const endpoint = useMuse
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';
      const configuredOrModel = (cfg.models && cfg.models.openrouter) || (cfg.provider === 'openrouter' ? cfg.model : '') || '';
      const model = useMuse
        ? (/muse/i.test(configuredOrModel) ? configuredOrModel : 'meta/muse-ember-1.1:free')
        : 'llama-3.3-70b-versatile';

      const angles = [
        'mentor executivo direto e inspirador',
        'estrategista de riqueza e alto desempenho',
        'filósofo estoico moderno e profundo',
        'treinador de elite reconhecendo disciplina rara',
        'narrador cinematográfico celebrando um marco épico'
      ];
      const angle = angles[Math.floor(Math.random() * angles.length)];
      const seed = Math.floor(Math.random() * 99999);

      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      };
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
              content: `Você é o copywriter de conquistas do app Korhaven no estilo ${angle}. Escreva em português do Brasil uma mensagem curta, original e marcante de parabéns e motivação (máximo 2 frases, até 195 caracteres). Regras obrigatórias: sem emojis, sem aspas, sem markdown, sem hashtags, mencione naturalmente o nome, as horas e a categoria conquistada. Nunca use clichês genéricos. Seed criativa #${seed}.`
            },
            {
              role: 'user',
              content: `Usuário: ${firstName}. Medalha conquistada: "${tier.name}" (${tier.tier}). Marco: ${tier.hours} horas na categoria "${catName}". Crie a copy de parabéns agora.`
            }
          ]
        })
      });
      clearTimeout(timeoutId);
      if (!resp.ok) return;

      const data = await resp.json();
      let text = String(data?.choices?.[0]?.message?.content || '').trim();
      text = text.replace(/^["'«»\s]+|["'«»\s]+$/g, '').replace(/\s+/g, ' ');
      if (!text || text.length < 18) return;

      // Só aplica se a mesma cena ainda estiver aberta
      if (this._celebToken !== token) return;
      const msgEl = document.getElementById('kh-cine-msg-text');
      if (msgEl) {
        msgEl.classList.add('is-swapping');
        setTimeout(() => {
          if (this._celebToken !== token) return;
          msgEl.textContent = text;
          msgEl.classList.remove('is-swapping');
        }, 180);
      }
    } catch (e) {}
  },

  showCelebration(hours, categoryName = '') {
    this.closeCelebration(true);

    const tier = this.TIERS.find(t => t.hours === Number(hours)) || this.TIERS[0];
    const animMode = tier.anim || 'forge';
    const stageFx = this._getStageMarkup(animMode);
    const userName = (Store.settings && Store.settings.get) ? (Store.settings.get().userName || 'Campeão') : 'Campeão';
    const firstName = String(userName).trim().split(/\s+/)[0] || 'Campeão';
    const resolvedCat = (categoryName && categoryName !== '__all__')
      ? String(categoryName).trim()
      : this.getMedalCategory(tier.hours).name;
    const token = ++this._celebToken;
    const initialCopy = this._pickRandomFallbackCopy(tier, firstName, resolvedCat);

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
            <img src="assets/medals/medal_${tier.hours}h.jpg"
                 alt="Medalha ${tier.hours}h — ${this._esc(tier.name)}"
                 class="kh-cine-medal-img">
            <div class="kh-cine-sheen"></div>
          </div>
        </div>

        <div class="kh-cine-hours-monument">
          <span class="kh-cine-hours-num" id="kh-cine-hours-counter">0</span>
          <span class="kh-cine-hours-unit">HORAS</span>
        </div>

        <h1 class="kh-cine-title">${tier.name}</h1>

        <div class="kh-cine-cat-badge">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
          <span>CATEGORIA · ${this._esc(resolvedCat.toUpperCase())}</span>
        </div>

        <div class="kh-cine-divider"></div>
        <p class="kh-cine-msg" id="kh-cine-msg-text">${this._esc(initialCopy)}</p>

        <div class="kh-cine-actions">
          <button type="button" class="kh-cine-cta" onclick="TimerAwards.closeCelebration()">
            <span>Continuar Evoluindo</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    this._onEscCeleb = (e) => { if (e.key === 'Escape') this.closeCelebration(); };
    window.addEventListener('keydown', this._onEscCeleb);
    requestAnimationFrame(() => overlay.classList.add('active'));
    this._playVictoryChime(tier);
    this._animateHoursCounter(tier.hours);
    this._launchSceneVFX(tier);
    this._generateMuseCopy(tier, firstName, resolvedCat, token);
  },

  _animateHoursCounter(targetHours) {
    const el = document.getElementById('kh-cine-hours-counter');
    if (!el) return;
    const start = performance.now() + 340;
    const duration = 900;
    const step = (now) => {
      if (!document.getElementById('kh-cine-hours-counter')) return;
      if (now < start) { requestAnimationFrame(step); return; }
      const t = Math.min(1, (now - start) / duration);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      el.textContent = Math.round(eased * targetHours);
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = String(targetHours);
    };
    requestAnimationFrame(step);
  },

  closeCelebration(immediate = false) {
    if (this._celebRaf) {
      cancelAnimationFrame(this._celebRaf);
      this._celebRaf = null;
    }
    if (this._onEscCeleb) {
      window.removeEventListener('keydown', this._onEscCeleb);
      this._onEscCeleb = null;
    }
    const el = document.getElementById('kh-medal-celebration');
    if (el) {
      if (immediate) { el.remove(); return; }
      el.classList.remove('active');
      setTimeout(() => el.remove(), 300);
    }
  },

  _launchSceneVFX(tier) {
    const canvas = document.getElementById('kh-celeb-confetti');
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    const isMobile = window.innerWidth <= 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.2 : 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mode = tier.anim || 'forge';
    const cx = w * 0.5;
    const cy = h * 0.39;
    const n = isMobile ? 28 : 52;
    const items = [];

    // 10 motores de física e geometria completamente distintos
    if (mode === 'forge') {
      // 100h: Faíscas incandescentes de bigorna que quicam no chão da forja
      const floorY = h * 0.78;
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
        const spd = 4 + Math.random() * 9.5;
        items.push({
          x: cx + (Math.random() - 0.5) * 40, y: cy + 30,
          vx: Math.cos(ang) * spd * (Math.random() < 0.5 ? -1 : 1),
          vy: Math.sin(ang) * spd - 2,
          floorY, len: 6 + Math.random() * 14,
          color: i % 3 === 0 ? '#fff7ed' : (i % 2 === 0 ? '#fb923c' : '#ea580c'),
          maxLife: 2200 + Math.random() * 1400
        });
      }
    } else if (mode === 'slash') {
      // 200h: Estilhaços metálicos diagonais + linhas de telemetria HUD
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        items.push({
          x: fromLeft ? -40 : w + 40,
          y: cy + (Math.random() - 0.5) * h * 0.65,
          vx: (fromLeft ? 1 : -1) * (10 + Math.random() * 16),
          vy: (Math.random() - 0.5) * 3.5,
          len: 28 + Math.random() * 64,
          thick: 1 + Math.random() * 2,
          color: i % 3 === 0 ? '#ffffff' : '#cbd5e1',
          delay: Math.random() * 550,
          maxLife: 1600 + Math.random() * 900
        });
      }
    } else if (mode === 'prism') {
      // 300h: Raios elétricos safira + fragmentos de diamante poligonais
      for (let i = 0; i < (isMobile ? 22 : 38); i++) {
        const a = (Math.PI * 2 * i) / (isMobile ? 22 : 38) + (Math.random() - 0.5) * 0.25;
        const sp = 2.6 + Math.random() * 5.8;
        items.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          size: 4 + Math.random() * 7, rot: Math.random() * Math.PI, vRot: (Math.random() - 0.5) * 0.14,
          color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#38bdf8' : '#7dd3fc'),
          maxLife: 2100 + Math.random() * 1100
        });
      }
    } else if (mode === 'vault') {
      // 400h: Colunas verticais de luz esmeralda + losangos ascendentes
      for (let i = 0; i < (isMobile ? 18 : 30); i++) {
        items.push({
          x: (w / (isMobile ? 18 : 30)) * i + Math.random() * 20,
          y: h + Math.random() * 120,
          vy: -(3.2 + Math.random() * 5.2),
          width: i % 3 === 0 ? 3 + Math.random() * 4 : 6 + Math.random() * 8,
          height: i % 3 === 0 ? 55 + Math.random() * 95 : 8 + Math.random() * 10,
          isBeam: i % 3 === 0,
          color: i % 2 === 0 ? '#34d399' : '#d1fae5',
          maxLife: 2500 + Math.random() * 1300
        });
      }
    } else if (mode === 'crown-drop') {
      // 500h: Folhas de ouro metálicas caindo com brilho especular no holofote
      for (let i = 0; i < n; i++) {
        items.push({
          x: cx + (Math.random() - 0.5) * Math.min(w * 0.85, 560),
          y: -20 - Math.random() * 260,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 2.2 + Math.random() * 3.4,
          w: 6 + Math.random() * 8, h: 3 + Math.random() * 4,
          phase: Math.random() * Math.PI * 2, spin: 0.08 + Math.random() * 0.12,
          color: i % 3 === 0 ? '#fef9c3' : (i % 2 === 0 ? '#fbbf24' : '#eab308'),
          maxLife: 3200 + Math.random() * 1000
        });
      }
    } else if (mode === 'vortex') {
      // 600h: Fitas espirais arcanas de ametista convergindo e explodindo
      for (let i = 0; i < (isMobile ? 18 : 30); i++) {
        items.push({
          angle: (Math.PI * 2 * i) / (isMobile ? 18 : 30),
          radius: 230 + Math.random() * 130,
          vAngle: 0.055 + Math.random() * 0.03,
          arcLen: 0.28 + Math.random() * 0.35,
          thick: 1.5 + Math.random() * 2.2,
          color: i % 3 === 0 ? '#f3e8ff' : (i % 2 === 0 ? '#c084fc' : '#a855f7'),
          maxLife: 2900 + Math.random() * 800
        });
      }
    } else if (mode === 'inferno') {
      // 700h: Línguas de chama carmesim e brasas subindo com turbulência térmica
      for (let i = 0; i < n; i++) {
        items.push({
          x: cx + (Math.random() - 0.5) * Math.min(w * 0.9, 620),
          y: h + Math.random() * 140,
          vy: -(3.4 + Math.random() * 5.6),
          size: 4 + Math.random() * 9,
          swayAmp: 1.2 + Math.random() * 2.4,
          phase: Math.random() * Math.PI * 2,
          color: i % 3 === 0 ? '#ffe4e6' : (i % 2 === 0 ? '#fb7185' : '#e11d48'),
          maxLife: 2400 + Math.random() * 1400
        });
      }
    } else if (mode === 'orbital') {
      // 800h: Estrelas em dobra espacial (hyperspace warp streaks)
      for (let i = 0; i < (isMobile ? 38 : 70); i++) {
        const a = Math.random() * Math.PI * 2;
        items.push({
          angle: a,
          dist: 35 + Math.random() * 90,
          speed: 5.5 + Math.random() * 12,
          len: 18 + Math.random() * 44,
          color: i % 3 === 0 ? '#ffffff' : '#7dd3fc',
          maxLife: 2300 + Math.random() * 1200
        });
      }
    } else if (mode === 'eclipse') {
      // 900h: Filamentos de plasma solar em arco + raios dourados da coroa
      for (let i = 0; i < (isMobile ? 28 : 48); i++) {
        const a = (Math.PI * 2 * i) / (isMobile ? 28 : 48);
        items.push({
          angle: a,
          baseR: 112 + Math.random() * 20,
          rayLen: 35 + Math.random() * 110,
          speed: 0.008 + Math.random() * 0.014,
          color: i % 3 === 0 ? '#fef08a' : '#f59e0b',
          maxLife: 3100 + Math.random() * 900
        });
      }
    } else {
      // 1000h APEX: Constelação prismática de diamantes + linhas conectadas + estrelas 4 pontas
      const colors = ['#fde047', '#c084fc', '#22d3ee', '#ffffff'];
      for (let i = 0; i < (isMobile ? 24 : 40); i++) {
        const a = (Math.PI * 2 * i) / (isMobile ? 24 : 40) + (Math.random() - 0.5) * 0.3;
        const sp = 2.0 + Math.random() * 4.5;
        items.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          size: 4 + Math.random() * 6,
          color: colors[i % colors.length],
          maxLife: 3200 + Math.random() * 900
        });
      }
    }

    const start = performance.now();
    const tick = (now) => {
      if (!document.getElementById('kh-celeb-confetti')) { this._celebRaf = null; return; }
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);

      if (elapsed >= 220) {
        const t = elapsed - 220;
        const globalFade = elapsed > 3600 ? Math.max(0, 1 - (elapsed - 3600) / 1000) : 1;

        if (mode === 'forge') {
          ctx.lineCap = 'round';
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.24;
            if (p.y > p.floorY) {
              p.y = p.floorY;
              p.vy *= -0.46;
              p.vx *= 0.82;
            }
            const a = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.globalAlpha = a;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * 2.1, p.y - p.vy * 2.1);
            ctx.stroke();
          }
        } else if (mode === 'slash') {
          for (const p of items) {
            if (t < p.delay || t - p.delay > p.maxLife) continue;
            p.x += p.vx;
            p.y += p.vy;
            const a = Math.max(0, 1 - (t - p.delay) / p.maxLife) * globalFade;
            ctx.globalAlpha = a * 0.85;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.thick;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - Math.sign(p.vx) * p.len, p.y - p.vy * 2);
            ctx.stroke();
          }
        } else if (mode === 'prism') {
          // Raios elétricos safira durante o primeiro 1.4s
          if (t < 1500) {
            const boltAlpha = (1 - t / 1500) * 0.78;
            ctx.strokeStyle = '#7dd3fc';
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = boltAlpha;
            for (let b = 0; b < 5; b++) {
              let bx = cx, by = cy;
              const baseAng = (Math.PI * 2 * b) / 5 + t * 0.0012;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              for (let seg = 1; seg <= 6; seg++) {
                const dist = seg * (isMobile ? 28 : 42);
                const jitter = Math.sin(t * 0.04 + b * 7 + seg * 3) * 16;
                bx = cx + Math.cos(baseAng) * dist + Math.cos(baseAng + 1.57) * jitter;
                by = cy + Math.sin(baseAng) * dist + Math.sin(baseAng + 1.57) * jitter;
                ctx.lineTo(bx, by);
              }
              ctx.stroke();
            }
          }
          // Fragmentos de cristal poligonais girando
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.x += p.vx; p.y += p.vy;
            p.vx *= 0.982; p.vy *= 0.982;
            p.rot += p.vRot;
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.65, 0);
            ctx.lineTo(0, p.size);
            ctx.lineTo(-p.size * 0.65, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        } else if (mode === 'vault') {
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.y += p.vy;
            const a = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.globalAlpha = a * (p.isBeam ? 0.42 : 0.85);
            ctx.fillStyle = p.color;
            if (p.isBeam) {
              ctx.fillRect(p.x, p.y, p.width, p.height);
            } else {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y - p.height);
              ctx.lineTo(p.x + p.width, p.y);
              ctx.lineTo(p.x, p.y + p.height);
              ctx.lineTo(p.x - p.width, p.y);
              ctx.closePath();
              ctx.fill();
            }
          }
        } else if (mode === 'crown-drop') {
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.x += p.vx + Math.sin(p.phase + t * 0.004) * 0.7;
            p.y += p.vy;
            p.phase += p.spin;
            const flip = Math.cos(p.phase);
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.sin(p.phase) * 0.5);
            ctx.fillStyle = Math.abs(flip) > 0.88 ? '#ffffff' : p.color;
            ctx.fillRect(-p.w / 2, (-p.h * Math.abs(flip)) / 2, p.w, Math.max(1.2, p.h * Math.abs(flip)));
            ctx.restore();
          }
        } else if (mode === 'vortex') {
          ctx.lineCap = 'round';
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.angle += p.vAngle;
            // Primeiro 0.6s puxa para dentro (singularidade), depois expande!
            if (t < 650) p.radius = Math.max(58, p.radius - 3.6);
            else p.radius += 2.4;
            const a = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.globalAlpha = a * 0.82;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.thick;
            ctx.beginPath();
            ctx.arc(cx, cy, p.radius, p.angle, p.angle + p.arcLen);
            ctx.stroke();
          }
        } else if (mode === 'inferno') {
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.y += p.vy;
            p.x += Math.sin(p.phase + t * 0.008) * p.swayAmp;
            const a = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.globalAlpha = a * 0.88;
            ctx.fillStyle = p.color;
            // Desenha língua de chama em gota invertida
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - p.size * 1.7);
            ctx.quadraticCurveTo(p.x + p.size * 0.8, p.y, p.x, p.y + p.size * 0.8);
            ctx.quadraticCurveTo(p.x - p.size * 0.8, p.y, p.x, p.y - p.size * 1.7);
            ctx.fill();
          }
        } else if (mode === 'orbital') {
          ctx.lineCap = 'round';
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.dist += p.speed;
            p.speed *= 1.015;
            const x1 = cx + Math.cos(p.angle) * p.dist;
            const y1 = cy + Math.sin(p.angle) * p.dist;
            const x2 = cx + Math.cos(p.angle) * Math.max(20, p.dist - p.len);
            const y2 = cy + Math.sin(p.angle) * Math.max(20, p.dist - p.len);
            ctx.globalAlpha = Math.max(0, 1 - t / p.maxLife) * globalFade * 0.9;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
        } else if (mode === 'eclipse') {
          ctx.lineCap = 'round';
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.angle += p.speed;
            const pulse = 0.65 + 0.35 * Math.sin(t * 0.009 + p.angle * 4);
            const rStart = p.baseR;
            const rEnd = p.baseR + p.rayLen * pulse * Math.min(1, t / 400);
            ctx.globalAlpha = Math.max(0, 1 - t / p.maxLife) * globalFade * 0.72;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(p.angle) * rStart, cy + Math.sin(p.angle) * rStart);
            ctx.lineTo(cx + Math.cos(p.angle) * rEnd, cy + Math.sin(p.angle) * rEnd);
            ctx.stroke();
          }
        } else {
          // 1000h APEX: Constelação prismática conectada + estrelas 4 pontas
          for (const p of items) {
            if (t > p.maxLife) continue;
            p.x += p.vx; p.y += p.vy;
            p.vx *= 0.985; p.vy *= 0.985;
          }
          // Linhas geométricas conectando estrelas próximas
          ctx.lineWidth = 0.8;
          for (let i = 0; i < items.length; i++) {
            const a = items[i];
            if (t > a.maxLife) continue;
            for (let j = i + 1; j < items.length; j++) {
              const b = items[j];
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              if (dx * dx + dy * dy < 8800) {
                ctx.globalAlpha = Math.max(0, 1 - t / a.maxLife) * globalFade * 0.25;
                ctx.strokeStyle = a.color;
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
              }
            }
          }
          // Estrelas 4 pontas brilhantes
          for (const p of items) {
            if (t > p.maxLife) continue;
            const s = p.size;
            ctx.globalAlpha = Math.max(0, 1 - t / p.maxLife) * globalFade;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - s);
            ctx.lineTo(p.x + s * 0.28, p.y - s * 0.28);
            ctx.lineTo(p.x + s, p.y);
            ctx.lineTo(p.x + s * 0.28, p.y + s * 0.28);
            ctx.lineTo(p.x, p.y + s);
            ctx.lineTo(p.x - s * 0.28, p.y + s * 0.28);
            ctx.lineTo(p.x - s, p.y);
            ctx.lineTo(p.x - s * 0.28, p.y - s * 0.28);
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      ctx.globalAlpha = 1;
      if (elapsed < 4600) this._celebRaf = requestAnimationFrame(tick);
      else {
        ctx.clearRect(0, 0, w, h);
        this._celebRaf = null;
      }
    };
    this._celebRaf = requestAnimationFrame(tick);
  }
};
