/* ============================================
   KORHAVEN — Data Store (localStorage)
   Structured for future database migration
   ============================================ */

const Store = {
  _memCache: new Map(),

  // ---- Core Helpers (com cache em RAM para eliminar JSON.parse repetitivo no mobile) ----
  _get(key) {
    if (this._memCache.has(key)) {
      return this._memCache.get(key);
    }
    try {
      const data = localStorage.getItem(`korhaven_${key}`);
      const parsed = data ? JSON.parse(data) : null;
      this._memCache.set(key, parsed);
      return parsed;
    } catch (e) {
      console.error(`Store._get error for ${key}:`, e);
      return null;
    }
  },

  _set(key, value) {
    try {
      if (typeof Cloud !== 'undefined' && !Cloud._isApplyingCloud && Array.isArray(value) && Cloud.MERGEABLE_ARRAY_KEYS && Cloud.MERGEABLE_ARRAY_KEYS.includes(key)) {
        const prev = this._memCache.has(key) ? this._memCache.get(key) : (() => {
          try { const r = localStorage.getItem(`korhaven_${key}`); return r ? JSON.parse(r) : null; } catch (e) { return null; }
        })();
        if (Array.isArray(prev) && prev.length > 0) {
          const nextIds = new Set(value.map(x => (x && typeof x === 'object' && x.id) ? String(x.id) : null).filter(Boolean));
          prev.forEach(oldItem => {
            if (oldItem && typeof oldItem === 'object' && oldItem.id && !nextIds.has(String(oldItem.id))) {
              Cloud.recordDeletion(key, String(oldItem.id));
            }
          });
        }
      }
      this._memCache.set(key, value);
      localStorage.setItem(`korhaven_${key}`, JSON.stringify(value));
      if (typeof Cloud !== 'undefined' && Cloud.hasSession() && !Cloud._isApplyingCloud && Cloud.isSyncedKey(key)) {
        Cloud.scheduleSync(key);
      }
    } catch (e) {
      console.error(`Store._set error for ${key}:`, e);
    }
  },

  _invalidateCache(key = null) {
    if (key) this._memCache.delete(key);
    else this._memCache.clear();
  },

  _generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
  },

  // ============================================
  // AUTHENTICATION
  // ============================================
  auth: {
    isSetup() {
      // Remove legacy base64 password if present on device
      try { localStorage.removeItem('korhaven_auth_pass'); } catch (e) {}
      return !!Store._get('auth_email');
    },

    setCredentials(email) {
      if (email) Store._set('auth_email', email);
      try { localStorage.removeItem('korhaven_auth_pass'); } catch (e) {}
    },

    verifyCredentials() {
      // Auth is verified server-side by Supabase Auth (bcrypt + JWT)
      return false;
    }
  },

  // ============================================
  // ACHIEVEMENTS
  // ============================================
  achievements: {
    getAll() {
      return Store._get('achievements') || [];
    },

    get(id) {
      return this.getAll().find(a => a.id === id);
    },

    save(achievement) {
      const all = this.getAll();
      if (achievement.id) {
        const idx = all.findIndex(a => a.id === achievement.id);
        if (idx !== -1) {
          all[idx] = { ...all[idx], ...achievement, updatedAt: new Date().toISOString() };
        }
      } else {
        achievement.id = Store._generateId();
        achievement.createdAt = new Date().toISOString();
        achievement.updatedAt = new Date().toISOString();
        all.push(achievement);
      }
      Store._set('achievements', all);
      return achievement;
    },

    delete(id) {
      const all = this.getAll().filter(a => a.id !== id);
      Store._set('achievements', all);
    },

    addTimeline(achievementId, entry) {
      const achievement = this.get(achievementId);
      if (!achievement) return;
      if (!achievement.timeline) achievement.timeline = [];
      entry.id = Store._generateId();
      entry.date = new Date().toISOString();
      achievement.timeline.push(entry);
      this.save(achievement);
    },

    resetCounter(id) {
      const achievement = this.get(id);
      if (!achievement) return;
      // Record relapse in timeline
      this.addTimeline(id, {
        type: 'relapse',
        previousStart: achievement.startDate,
        note: ''
      });
      // Also add restart entry
      achievement.startDate = new Date().toISOString();
      if (!achievement.relapses) achievement.relapses = 0;
      achievement.relapses++;
      this.save(achievement);
    }
  },

  // ============================================
  // TIMER / PRODUCTIVITY
  // ============================================
  timer: {
    getSessions() {
      return Store._get('timer_sessions') || [];
    },

    saveSession(session) {
      const sessions = this.getSessions();
      session.id = Store._generateId();
      session.createdAt = new Date().toISOString();
      sessions.push(session);
      Store._set('timer_sessions', sessions);
      return session;
    },

    deleteSession(id) {
      const sessions = this.getSessions().filter(s => s.id !== id);
      Store._set('timer_sessions', sessions);
    },

    updateSession(id, patch) {
      const sessions = this.getSessions();
      const idx = sessions.findIndex(s => s.id === id);
      if (idx === -1) return null;
      sessions[idx] = { ...sessions[idx], ...patch, updatedAt: new Date().toISOString() };
      Store._set('timer_sessions', sessions);
      return sessions[idx];
    },

    getCategories() {
      return Store._get('timer_categories') || [
        'Trabalho', 'Estudo', 'Projeto', 'Freelance', 'Leitura', 'Exercício', 'Outro'
      ];
    },

    saveCategories(categories) {
      Store._set('timer_categories', categories);
    },

    getDailyAverage(period = 'month', options = {}) {
      const sessions = this.getSessions();
      const now = new Date();
      const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const parseLocal = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), 12, 0, 0);
      const todayStr = (typeof Utils !== 'undefined' && Utils.today) ? Utils.today() : toIso(now);
      const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const monthNames = (typeof Utils !== 'undefined' && Array.isArray(Utils.monthsFull))
        ? Utils.monthsFull
        : ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

      const validSessions = sessions
        .map(s => ({ ...s, _iso: String(s && s.date || '').slice(0, 10), _dur: Math.max(0, Number(s && s.duration) || 0) }))
        .filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s._iso));

      const sortedDates = validSessions.map(s => s._iso).sort();
      const minDate = sortedDates[0] || todayStr;
      const maxDateInData = sortedDates[sortedDates.length - 1] || todayStr;
      const minMonthKey = minDate.slice(0, 7);

      let resolvedPeriod = period;
      if (!['7d', '30d', 'month', 'all'].includes(resolvedPeriod)) resolvedPeriod = 'month';

      let startStr = todayStr;
      let endStr = todayStr;
      let calendarDays = 30;
      let elapsedDays = 30;
      let label = 'Últimos 30 dias';
      let monthKey = currentMonthKey;
      let isCurrentMonth = false;

      if (resolvedPeriod === '7d') {
        startStr = toIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
        endStr = todayStr;
        calendarDays = 7;
        elapsedDays = 7;
        label = 'Últimos 7 dias';
      } else if (resolvedPeriod === '30d') {
        startStr = toIso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29));
        endStr = todayStr;
        calendarDays = 30;
        elapsedDays = 30;
        label = 'Últimos 30 dias';
      } else if (resolvedPeriod === 'month') {
        const reqKey = String(options && options.monthKey || '');
        monthKey = /^\d{4}-(0[1-9]|1[0-2])$/.test(reqKey) ? reqKey : currentMonthKey;
        const year = Number(monthKey.slice(0, 4));
        const month = Number(monthKey.slice(5, 7));
        const daysInMonth = new Date(year, month, 0).getDate();
        startStr = `${monthKey}-01`;
        endStr = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
        isCurrentMonth = (monthKey === currentMonthKey);
        const isFutureMonth = monthKey > currentMonthKey;
        calendarDays = daysInMonth;
        elapsedDays = isCurrentMonth ? now.getDate() : (isFutureMonth ? 0 : daysInMonth);
        label = `${monthNames[month - 1]} ${year}`;
      } else {
        startStr = minDate;
        endStr = maxDateInData > todayStr ? maxDateInData : todayStr;
        calendarDays = validSessions.length > 0
          ? Math.max(1, Math.round((parseLocal(endStr) - parseLocal(startStr)) / 86400000) + 1)
          : 1;
        elapsedDays = calendarDays;
        label = 'Todo o período';
      }

      const filtered = resolvedPeriod === 'all'
        ? validSessions
        : validSessions.filter(s => s._iso >= startStr && s._iso <= endStr);

      let totalMs = 0;
      const dayTotals = {};
      filtered.forEach(s => {
        totalMs += s._dur;
        if (s._dur > 0) {
          dayTotals[s._iso] = (dayTotals[s._iso] || 0) + s._dur;
        }
      });

      const activeDays = Object.keys(dayTotals).length;
      const bestEntry = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0] || null;

      return {
        period: resolvedPeriod,
        monthKey,
        currentMonthKey,
        minMonthKey,
        isCurrentMonth,
        label,
        startStr,
        endStr,
        totalMs,
        sessionCount: filtered.length,
        calendarDays,
        elapsedDays,
        activeDays,
        avgCalendarMs: totalMs / Math.max(1, calendarDays),
        avgElapsedMs: elapsedDays > 0 ? totalMs / elapsedDays : 0,
        avgActiveMs: activeDays > 0 ? totalMs / activeDays : 0,
        avgFixed30Ms: totalMs / 30,
        bestDay: bestEntry ? { date: bestEntry[0], duration: bestEntry[1] } : null
      };
    },

    getStats() {
      const sessions = this.getSessions();
      const now = new Date();
      const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const today = Utils.today();
      const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      const weekStartStr = toIso(sevenDaysAgo);
      const monthStartStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

      const todaySessions = sessions.filter(s => s.date === today);
      const weekSessions = sessions.filter(s => s.date >= weekStartStr && s.date <= today);
      const monthSessions = sessions.filter(s => s.date >= monthStartStr && s.date <= today);

      const totalMs = (arr) => arr.reduce((sum, s) => sum + (s.duration || 0), 0);

      // Best day
      const dayTotals = {};
      sessions.forEach(s => {
        dayTotals[s.date] = (dayTotals[s.date] || 0) + (s.duration || 0);
      });
      const bestDay = Object.entries(dayTotals).sort((a, b) => b[1] - a[1])[0];

      // Longest session
      const longestSession = sessions.reduce((max, s) => (s.duration || 0) > (max.duration || 0) ? s : max, { duration: 0 });

      // Category totals
      const categoryTotals = {};
      sessions.forEach(s => {
        const cat = s.category || 'Outro';
        categoryTotals[cat] = (categoryTotals[cat] || 0) + (s.duration || 0);
      });

      const avg30 = this.getDailyAverage('30d');
      const avgMonth = this.getDailyAverage('month');
      const activeDays = Object.keys(dayTotals).length;

      return {
        today: totalMs(todaySessions),
        week: totalMs(weekSessions),
        month: totalMs(monthSessions),
        total: totalMs(sessions),
        totalSessions: sessions.length,
        bestDay: bestDay ? { date: bestDay[0], duration: bestDay[1] } : null,
        longestSession,
        categoryTotals,
        activeDays,
        monthDays: avgMonth.calendarDays,
        avgDay: sessions.length > 0 ? totalMs(sessions) / Math.max(activeDays, 1) : 0,
        avgDay30: avg30.avgCalendarMs,
        avgMonthCalendar: avgMonth.avgCalendarMs,
        avgMonthElapsed: avgMonth.avgElapsedMs
      };
    },

    getDayJourney(dateIso, options = {}) {
      const nowMs = Number(options.nowMs) || Date.now();
      const now = new Date(nowMs);
      const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const todayIso = (typeof Utils !== 'undefined' && Utils.today) ? Utils.today() : toIso(now);
      const targetIso = /^\d{4}-\d{2}-\d{2}$/.test(String(dateIso || '')) ? String(dateIso) : todayIso;

      const y = Number(targetIso.slice(0, 4));
      const m = Number(targetIso.slice(5, 7));
      const d = Number(targetIso.slice(8, 10));
      const dayStartMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
      const dayEndMs = new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();
      const isToday = targetIso === todayIso;

      const fmtClock = (ms, withSec = false) => {
        const dt = new Date(ms);
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        if (!withSec) return `${hh}:${mm}`;
        return `${hh}:${mm}:${String(dt.getSeconds()).padStart(2, '0')}`;
      };

      const parseClockOnDate = (iso, clockStr) => {
        if (!clockStr || typeof clockStr !== 'string') return null;
        const match = clockStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        if (!match) return null;
        const sy = Number(iso.slice(0, 4));
        const sm = Number(iso.slice(5, 7));
        const sd = Number(iso.slice(8, 10));
        const hh = Number(match[1]);
        const mm = Number(match[2]);
        const ss = Number(match[3] || 0);
        if (hh > 23 || mm > 59 || ss > 59) return null;
        return new Date(sy, sm - 1, sd, hh, mm, ss, 0).getTime();
      };

      const sessions = this.getSessions();
      const sessionRecords = [];

      // Collect completed sessions that could touch targetIso (prev day overnight, target day, next day unlikely)
      const prevDateIso = toIso(new Date(y, m - 1, d - 1, 12, 0, 0));
      sessions.forEach((s) => {
        if (!s) return;
        const sDate = String(s.date || '').slice(0, 10);
        const sDuration = Math.max(0, Number(s.duration) || 0);
        const sName = String(s.name || '').trim() || 'Sessão sem nome';
        const sCategory = String(s.category || '').trim() || 'Geral';

        // 1) Rich exact segments (v7.64+)
        if (Array.isArray(s.segments) && s.segments.length > 0) {
          const validSegs = s.segments
            .filter(seg => seg && (seg.type === 'focus' || seg.type === 'pause') && Number(seg.start) > 0 && Number(seg.end) > Number(seg.start))
            .map(seg => ({ type: seg.type, start: Number(seg.start), end: Number(seg.end) }))
            .sort((a, b) => a.start - b.start);
          const clipped = validSegs
            .map(seg => ({
              type: seg.type,
              start: Math.max(dayStartMs, seg.start),
              end: Math.min(dayEndMs, seg.end)
            }))
            .filter(seg => seg.end > seg.start);
          if (clipped.length > 0) {
            sessionRecords.push({
              id: s.id || '',
              name: sName,
              category: sCategory,
              isLive: false,
              liveState: null,
              hasExactSegments: true,
              untrackedPauseMs: 0,
              startMs: clipped[0].start,
              endMs: clipped[clipped.length - 1].end,
              segments: clipped
            });
          }
          return;
        }

        // 2) Legacy sessions (startTime / endTime / duration)
        if (sDate !== targetIso && sDate !== prevDateIso) return;
        let startMs = parseClockOnDate(sDate, s.startTime);
        let endMs = parseClockOnDate(sDate, s.endTime);

        if (startMs !== null && endMs !== null) {
          if (endMs <= startMs) {
            // Overnight wrap if plausible, else anchor by duration
            if (sDuration > 0 && sDuration <= 18 * 3600000 && (endMs + 86400000 - startMs) <= 24 * 3600000) {
              endMs += 86400000;
            } else {
              endMs = startMs + Math.max(60000, sDuration);
            }
          }
        } else if (sDate === targetIso && s.createdAt && sDuration > 0) {
          const createdMs = new Date(s.createdAt).getTime();
          if (Number.isFinite(createdMs)) {
            endMs = createdMs;
            startMs = endMs - sDuration;
          }
        }

        if (startMs === null || endMs === null || endMs <= startMs) return;
        const cStart = Math.max(dayStartMs, startMs);
        const cEnd = Math.min(dayEndMs, endMs);
        if (cEnd <= cStart) return;

        const spanMs = endMs - startMs;
        const untrackedPauseMs = (sDate === targetIso && sDuration > 0 && spanMs - sDuration > 60000)
          ? (spanMs - sDuration)
          : 0;

        sessionRecords.push({
          id: s.id || '',
          name: sName,
          category: sCategory,
          isLive: false,
          liveState: null,
          hasExactSegments: false,
          untrackedPauseMs,
          startMs: cStart,
          endMs: cEnd,
          recordedFocusMs: sDate === targetIso && sDuration > 0 ? Math.min(cEnd - cStart, sDuration) : (cEnd - cStart),
          segments: [{ type: 'focus', start: cStart, end: cEnd, untrackedPauseMs }]
        });
      });

      // 3) Include active live session (running or paused)
      const activeRaw = options.activeState || Store._get('timer_active_state');
      if (activeRaw && (activeRaw.state === 'running' || activeRaw.state === 'paused') && Number(activeRaw.startTime) > 0) {
        const aStart = Number(activeRaw.startTime);
        const aName = String(activeRaw.sessionName || '').trim() || 'Sessão em andamento';
        const aCat = String(activeRaw.sessionCategory || '').trim() || 'Geral';
        let rawSegs = [];

        if (Array.isArray(activeRaw.segments) && activeRaw.segments.length > 0) {
          rawSegs = activeRaw.segments
            .filter(seg => seg && (seg.type === 'focus' || seg.type === 'pause') && Number(seg.start) > 0)
            .map(seg => ({
              type: seg.type,
              start: Number(seg.start),
              end: seg.end ? Number(seg.end) : nowMs
            }))
            .filter(seg => seg.end > seg.start);
        } else {
          // Synthesize fallback for an active session started before v7.64
          const aElapsed = Math.max(0, Number(activeRaw.elapsed) || 0);
          const aPausedAt = Number(activeRaw.pausedAt) || 0;
          const aTotalPaused = Math.max(0, Number(activeRaw.totalPaused) || 0);
          if (activeRaw.state === 'paused' && aPausedAt > aStart) {
            const focusEnd = Math.min(aPausedAt, aStart + aElapsed + aTotalPaused);
            rawSegs.push({ type: 'focus', start: aStart, end: Math.max(aStart + 1000, focusEnd) });
            if (nowMs > aPausedAt) rawSegs.push({ type: 'pause', start: aPausedAt, end: nowMs });
          } else {
            rawSegs.push({ type: 'focus', start: aStart, end: Math.max(aStart + 1000, nowMs) });
          }
        }

        const clippedLive = rawSegs
          .map(seg => ({
            type: seg.type,
            start: Math.max(dayStartMs, seg.start),
            end: Math.min(dayEndMs, seg.end)
          }))
          .filter(seg => seg.end > seg.start)
          .sort((a, b) => a.start - b.start);

        if (clippedLive.length > 0) {
          sessionRecords.push({
            id: '__live__',
            name: aName,
            category: aCat,
            isLive: true,
            liveState: activeRaw.state,
            hasExactSegments: Array.isArray(activeRaw.segments) && activeRaw.segments.length > 0,
            untrackedPauseMs: 0,
            startMs: clippedLive[0].start,
            endMs: clippedLive[clippedLive.length - 1].end,
            segments: clippedLive
          });
        }
      }

      // Sort chronologically
      sessionRecords.sort((a, b) => a.startMs - b.startMs);

      const blocks = [];
      const events = [];
      const hourly = Array.from({ length: 24 }, (_, hour) => ({
        hour,
        label: `${String(hour).padStart(2, '0')}h`,
        focusMs: 0,
        pauseMs: 0,
        gapMs: 0
      }));

      let focusMs = 0;
      let pauseMs = 0;
      let untrackedPauseMs = 0;
      let gapMs = 0;
      let pauseCount = 0;
      let gapCount = 0;
      let longestFocusMs = 0;
      let longestFocusMeta = null;
      let prevSessionEnd = null;
      let prevSessionName = '';

      const addToHourly = (type, segStart, segEnd) => {
        for (let h = 0; h < 24; h++) {
          const hs = dayStartMs + h * 3600000;
          const he = hs + 3600000;
          const os = Math.max(segStart, hs);
          const oe = Math.min(segEnd, he);
          if (oe > os) {
            if (type === 'focus') hourly[h].focusMs += (oe - os);
            else if (type === 'pause') hourly[h].pauseMs += (oe - os);
            else if (type === 'gap') hourly[h].gapMs += (oe - os);
          }
        }
      };

      sessionRecords.forEach((rec, sIdx) => {
        // Detect inter-session interval (Intervalo)
        if (prevSessionEnd !== null && rec.startMs - prevSessionEnd >= 60000) {
          const gDur = rec.startMs - prevSessionEnd;
          gapMs += gDur;
          gapCount++;
          const gapBlock = {
            id: `gap_${sIdx}`,
            type: 'gap',
            startMs: prevSessionEnd,
            endMs: rec.startMs,
            durationMs: gDur,
            startLabel: fmtClock(prevSessionEnd),
            endLabel: fmtClock(rec.startMs),
            sessionName: `Entre "${prevSessionName}" e "${rec.name}"`,
            category: 'Intervalo',
            isLive: false,
            untrackedPauseMs: 0
          };
          blocks.push(gapBlock);
          addToHourly('gap', prevSessionEnd, rec.startMs);
          events.push({
            id: `ev_gap_${sIdx}`,
            type: 'gap',
            timeMs: prevSessionEnd,
            endMs: rec.startMs,
            timeLabel: fmtClock(prevSessionEnd),
            endLabel: fmtClock(rec.startMs),
            durationMs: gDur,
            title: 'Intervalo entre sessões',
            detail: `Retomou às ${fmtClock(rec.startMs)} · ${rec.name}`,
            category: rec.category,
            isLive: false
          });
        }

        let sawPauseInSession = false;
        rec.segments.forEach((seg, segIdx) => {
          const dur = seg.end - seg.start;
          if (dur < 1000) return;

          if (seg.type === 'focus') {
            const effectiveFocus = (!rec.hasExactSegments && rec.untrackedPauseMs > 0 && rec.recordedFocusMs)
              ? rec.recordedFocusMs
              : dur;
            focusMs += effectiveFocus;
            if (effectiveFocus > longestFocusMs) {
              longestFocusMs = effectiveFocus;
              longestFocusMeta = {
                sessionName: rec.name,
                category: rec.category,
                startLabel: fmtClock(seg.start),
                endLabel: fmtClock(seg.end)
              };
            }
            if (!rec.hasExactSegments && rec.untrackedPauseMs > 0) {
              untrackedPauseMs += rec.untrackedPauseMs;
            }
            const focusScale = (dur > 0 && effectiveFocus !== dur) ? (effectiveFocus / dur) : 1;
            for (let h = 0; h < 24; h++) {
              const hs = dayStartMs + h * 3600000;
              const he = hs + 3600000;
              const os = Math.max(seg.start, hs);
              const oe = Math.min(seg.end, he);
              if (oe > os) hourly[h].focusMs += (oe - os) * focusScale;
            }
            const isOpenLive = rec.isLive && rec.liveState === 'running' && segIdx === rec.segments.length - 1;
            blocks.push({
              id: `f_${sIdx}_${segIdx}`,
              type: 'focus',
              startMs: seg.start,
              endMs: seg.end,
              durationMs: effectiveFocus,
              spanMs: dur,
              startLabel: fmtClock(seg.start),
              endLabel: isOpenLive ? 'Agora' : fmtClock(seg.end),
              sessionName: rec.name,
              category: rec.category,
              isLive: isOpenLive,
              untrackedPauseMs: seg.untrackedPauseMs || 0
            });
            events.push({
              id: `ev_f_${sIdx}_${segIdx}`,
              type: sawPauseInSession ? 'resume' : 'start',
              timeMs: seg.start,
              endMs: seg.end,
              timeLabel: fmtClock(seg.start),
              endLabel: isOpenLive ? 'Agora' : fmtClock(seg.end),
              durationMs: effectiveFocus,
              title: sawPauseInSession ? 'Retomada do foco' : (sIdx === 0 && segIdx === 0 ? 'Início da jornada' : 'Início de sessão'),
              detail: rec.untrackedPauseMs > 0
                ? `${rec.name} (contém ~${Math.round(rec.untrackedPauseMs / 60000)}m em pausa s/ horário exato)`
                : rec.name,
              category: rec.category,
              isLive: isOpenLive
            });
          } else {
            sawPauseInSession = true;
            pauseMs += dur;
            pauseCount++;
            addToHourly('pause', seg.start, seg.end);
            const isOpenPause = rec.isLive && rec.liveState === 'paused' && segIdx === rec.segments.length - 1;
            blocks.push({
              id: `p_${sIdx}_${segIdx}`,
              type: 'pause',
              startMs: seg.start,
              endMs: seg.end,
              durationMs: dur,
              startLabel: fmtClock(seg.start),
              endLabel: isOpenPause ? 'Agora' : fmtClock(seg.end),
              sessionName: rec.name,
              category: rec.category,
              isLive: isOpenPause,
              untrackedPauseMs: 0
            });
            events.push({
              id: `ev_p_${sIdx}_${segIdx}`,
              type: 'pause',
              timeMs: seg.start,
              endMs: seg.end,
              timeLabel: fmtClock(seg.start, dur < 60000),
              endLabel: isOpenPause ? 'Agora' : fmtClock(seg.end, dur < 60000),
              durationMs: dur,
              title: isOpenPause ? 'Pausado agora' : 'Pausa na sessão',
              detail: rec.name,
              category: rec.category,
              isLive: isOpenPause
            });
          }
        });

        // Session stop event (when not live)
        if (!rec.isLive) {
          events.push({
            id: `ev_end_${sIdx}`,
            type: 'end',
            timeMs: rec.endMs,
            endMs: rec.endMs,
            timeLabel: fmtClock(rec.endMs),
            endLabel: '',
            durationMs: 0,
            title: 'Sessão encerrada',
            detail: rec.name,
            category: rec.category,
            isLive: false
          });
        }

        if (prevSessionEnd === null || rec.endMs > prevSessionEnd) {
          prevSessionEnd = rec.endMs;
          prevSessionName = rec.name;
        }
      });

      const firstStartMs = sessionRecords.length ? sessionRecords[0].startMs : null;
      const lastEndMs = sessionRecords.length ? Math.max(...sessionRecords.map(r => r.endMs)) : null;
      const spanMs = (firstStartMs !== null && lastEndMs !== null && lastEndMs > firstStartMs)
        ? (lastEndMs - firstStartMs)
        : 0;
      const totalRestMs = pauseMs + untrackedPauseMs + gapMs;
      const efficiencyPct = spanMs > 0 ? Math.min(100, Math.round((focusMs / spanMs) * 100)) : 0;

      let peakHour = null;
      hourly.forEach((h) => {
        if (h.focusMs > 0 && (!peakHour || h.focusMs > peakHour.focusMs)) {
          peakHour = { hour: h.hour, label: h.label, rangeLabel: `${String(h.hour).padStart(2, '0')}:00–${String((h.hour + 1) % 24).padStart(2, '0')}:00`, focusMs: h.focusMs };
        }
      });

      // Compute available dates that have sessions (for quick jump)
      const availableDates = [...new Set(sessions.map(s => String(s && s.date || '').slice(0, 10)).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort();
      const latestDateWithData = availableDates.length ? availableDates[availableDates.length - 1] : null;
      const earliestDate = availableDates.length ? availableDates[0] : todayIso;

      // Auto-window bounds for "Jornada" view (rounded to whole hours)
      let windowStartHour = 8;
      let windowEndHour = 18;
      if (firstStartMs !== null && lastEndMs !== null) {
        const fsH = new Date(firstStartMs).getHours();
        const leDate = new Date(lastEndMs);
        const leH = leDate.getHours() + (leDate.getMinutes() > 0 || leDate.getSeconds() > 0 ? 1 : 0);
        windowStartHour = Math.max(0, fsH - 1);
        windowEndHour = Math.min(24, Math.max(windowStartHour + 6, leH + 1));
        if (isToday) {
          const curH = now.getHours() + 1;
          windowEndHour = Math.min(24, Math.max(windowEndHour, curH));
        }
        if (windowEndHour - windowStartHour < 6) {
          windowStartHour = Math.max(0, windowEndHour - 6);
        }
      }

      const nowFraction = isToday ? Math.min(1, Math.max(0, (nowMs - dayStartMs) / 86400000)) : null;

      return {
        dateIso: targetIso,
        todayIso,
        isToday,
        dayStartMs,
        dayEndMs,
        nowMs,
        nowFraction,
        nowLabel: fmtClock(nowMs),
        hasLiveSession: sessionRecords.some(r => r.isLive),
        liveState: (sessionRecords.find(r => r.isLive) || {}).liveState || null,
        sessionCount: sessionRecords.length,
        focusMs,
        pauseMs,
        untrackedPauseMs,
        gapMs,
        totalRestMs,
        pauseCount,
        gapCount,
        firstStartMs,
        lastEndMs,
        firstStartLabel: firstStartMs !== null ? fmtClock(firstStartMs) : '--:--',
        lastEndLabel: lastEndMs !== null ? (sessionRecords.some(r => r.isLive) ? 'Agora' : fmtClock(lastEndMs)) : '--:--',
        spanMs,
        efficiencyPct,
        longestFocusMs,
        longestFocusMeta,
        peakHour,
        windowStartHour,
        windowEndHour,
        latestDateWithData,
        earliestDate,
        blocks,
        events,
        hourly
      };
    }
  },

  // ============================================
  // QUOTES
  // ============================================
  quotes: {
    getAll() {
      return Store._get('quotes') || [];
    },

    save(quote) {
      const all = this.getAll();
      if (quote.id) {
        const idx = all.findIndex(q => q.id === quote.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...quote };
      } else {
        quote.id = Store._generateId();
        quote.createdAt = new Date().toISOString();
        all.push(quote);
      }
      Store._set('quotes', all);
      return quote;
    },

    delete(id) {
      Store._set('quotes', this.getAll().filter(q => q.id !== id));
    },

    toggleFavorite(id) {
      const quote = this.getAll().find(q => q.id === id);
      if (quote) {
        quote.favorite = !quote.favorite;
        this.save(quote);
      }
      return quote;
    },

    getQuoteOfDay() {
      // Kept for legacy compatibility if needed elsewhere
      return this.getRandomQuote();
    },

    getRandomQuote() {
      const all = this.getAll();
      if (all.length === 0) return null;
      const idx = Math.floor(Math.random() * all.length);
      return all[idx];
    },

    getPinned() {
      return Store._get('pinned_quote') || null;
    },

    setPinned(id) {
      Store._set('pinned_quote', id);
    }
  },

  // ============================================
  // HABITS
  // ============================================
  habits: {
    generateCode(existingList = []) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const used = new Set((existingList || []).map(h => h && h.code).filter(Boolean));
      for (let attempt = 0; attempt < 40; attempt++) {
        let suffix = '';
        for (let i = 0; i < 4; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
        const code = `H-${suffix}`;
        if (!used.has(code)) return code;
      }
      return `H-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    },

    getAll() {
      const list = Store._get('habits') || [];
      let migrated = false;
      for (let i = 0; i < list.length; i++) {
        if (list[i] && !list[i].code) {
          list[i].code = this.generateCode(list);
          migrated = true;
        }
      }
      if (migrated) {
        try { localStorage.setItem(Store._key('habits'), JSON.stringify(list)); } catch (e) {}
      }
      return list;
    },

    save(habit) {
      const all = this.getAll();
      if (habit.id) {
        const idx = all.findIndex(h => h.id === habit.id);
        if (idx !== -1) {
          const preservedCode = all[idx].code || habit.code || this.generateCode(all);
          all[idx] = { ...all[idx], ...habit, code: preservedCode };
        }
      } else {
        habit.id = Store._generateId();
        habit.code = habit.code || this.generateCode(all);
        habit.createdAt = new Date().toISOString();
        habit.checks = {};
        all.push(habit);
      }
      Store._set('habits', all);
      if (typeof PWA !== 'undefined') {
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => {});
      }
      return habit;
    },

    delete(id) {
      const target = this.getAll().find(h => h.id === id);
      Store._set('habits', this.getAll().filter(h => h.id !== id));
      if (typeof PWA !== 'undefined') {
        if (target && typeof PWA.dismissHabitNotifications === 'function') PWA.dismissHabitNotifications(target);
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => {});
      }
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession()) {
        Cloud.pushNow({ skipPreCheck: false }).catch(() => {});
      }
    },

    toggleCheck(habitId, date, skipSession = false) {
      const all = this.getAll();
      const habit = all.find(h => h.id === habitId);
      if (!habit) return;
      if (!habit.checks) habit.checks = {};
      if (!habit.code) habit.code = this.generateCode(all);
      
      const isChecking = !habit.checks[date];
      if (!habit.checkTimes) habit.checkTimes = {};
      if (!habit.unchecks) habit.unchecks = {};
      const nowMs = Date.now();
      
      if (isChecking) {
        if (habit.type === 'time' && habit.durationTarget && !skipSession) {
          const session = Store.timer.saveSession({
            date: date,
            startTime: 'Automático',
            endTime: 'Automático',
            duration: habit.durationTarget * 60000,
            name: habit.name,
            category: habit.category || 'Outro'
          });
          habit.checks[date] = session.id;
        } else {
          habit.checks[date] = true;
        }
        habit.checkTimes[date] = nowMs;
        delete habit.unchecks[date];
      } else {
        if (habit.type === 'time' && typeof habit.checks[date] === 'string' && !skipSession) {
          Store.timer.deleteSession(habit.checks[date]);
        }
        delete habit.checks[date];
        delete habit.checkTimes[date];
        habit.unchecks[date] = nowMs;
      }
      
      Store._set('habits', all);
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession()) {
        Cloud.pushNow({ keepalive: true }).catch(() => {});
      }
      if (typeof PWA !== 'undefined') {
        if (isChecking && typeof PWA.dismissHabitNotifications === 'function') {
          PWA.dismissHabitNotifications(habit);
        }
        if (typeof PWA.checkReminders === 'function') PWA.checkReminders();
        if (typeof PWA.syncRemindersToWorker === 'function') PWA.syncRemindersToWorker().catch(() => {});
      }
      return habit;
    },

    getStreak(habitId) {
      const habit = this.getAll().find(h => h.id === habitId);
      if (!habit || !habit.checks) return 0;
      
      if (habit.frequency === 'weekly' || habit.frequency === 'monthly') {
        // For weekly/monthly, display total completions as streak for simplicity
        return Object.keys(habit.checks).filter(k => habit.checks[k]).length;
      }

      let streak = 0;
      const d = new Date();
      
      for(let i = 0; i < 365; i++) { // Check up to a year back
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const key = `${year}-${month}-${day}`;
        const dayOfWeek = d.getDay();
        
        let isScheduled = true;
        if (habit.frequency === 'specific' && Array.isArray(habit.specificDays)) {
          isScheduled = habit.specificDays.includes(dayOfWeek);
        }
        
        if (isScheduled) {
          if (habit.checks[key]) {
            streak++;
          } else {
            // Allow 0 for today, break if missed past days
            if (i > 0 || (i === 0 && !habit.checks[key] && d.getHours() > 23)) {
               break;
            }
          }
        }
        d.setDate(d.getDate() - 1);
      }
      
      return streak;
    }
  },

  // ============================================
  // FINANCES
  // ============================================
  finances: {
    getTransactions() {
      return Store._get('transactions') || [];
    },

    findAccountByQuery(queryText) {
      const accounts = this.getAccounts();
      if (!accounts.length || !queryText) return null;
      const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const q = norm(queryText);
      if (!q) return null;

      // 1) Match exato ou substring pelo nome da conta cadastrada
      for (const acc of accounts) {
        const an = norm(acc.name);
        if (an && (q === an || q.includes(an) || an.includes(q))) return acc;
      }

      // 2) Match por apelidos comuns de bancos brasileiros
      const aliases = [
        ['nubank', ['nu', 'nubank', 'roxinho', 'nuconta']],
        ['inter', ['inter', 'banco inter', 'laranjinha']],
        ['c6', ['c6', 'c6 bank', 'c6bank']],
        ['xp', ['xp', 'xp investimentos']],
        ['mercado', ['mercado pago', 'mercado livre', 'mercadopago', 'mercadolivre', 'meli', 'mp']],
        ['itau', ['itau', 'itaú']],
        ['bradesco', ['bradesco']],
        ['santander', ['santander']],
        ['bb', ['banco do brasil', 'bb']],
        ['caixa', ['caixa', 'caixa economica']],
        ['picpay', ['picpay']],
        ['btg', ['btg', 'btg pactual']],
        ['neon', ['neon']],
        ['sicredi', ['sicredi']],
        ['sicoob', ['sicoob']],
        ['wise', ['wise']],
        ['nomad', ['nomad']]
      ];
      for (const [key, terms] of aliases) {
        const qHit = terms.some(t => new RegExp(`\\b${t}\\b`, 'i').test(q));
        if (!qHit) continue;
        const acc = accounts.find(a => {
          const an = norm(a.name);
          return an.includes(key) || terms.some(t => an.includes(t));
        });
        if (acc) return acc;
      }
      return null;
    },

    recalculateAccountBalance(accountId) {
      if (!accountId) return null;
      const all = this.getAccounts();
      const idx = all.findIndex(a => a.id === accountId);
      if (idx === -1) return null;
      const acc = all[idx];
      const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      const accNorm = norm(acc.name);
      const txs = this.getTransactions();
      const linked = txs.filter(t => t.accountId === acc.id || (!t.accountId && t.accountName && norm(t.accountName) === accNorm));
      const sum = linked.reduce((s, t) => s + (t.type === 'income' ? Number(t.amount || 0) : -Number(t.amount || 0)), 0);
      all[idx].balance = Math.round(sum * 100) / 100;
      Store._set('bank_accounts', all);
      return all[idx].balance;
    },

    _applyAccountBalanceDelta(accountId, delta) {
      if (!accountId || !Number.isFinite(delta) || delta === 0) return null;
      const accounts = this.getAccounts();
      const idx = accounts.findIndex(a => a.id === accountId);
      if (idx === -1) return null;
      const cur = parseFloat(accounts[idx].balance) || 0;
      accounts[idx] = { ...accounts[idx], balance: Math.round((cur + delta) * 100) / 100 };
      Store._set('bank_accounts', accounts);
      return accounts[idx];
    },

    saveTransaction(tx) {
      const all = this.getTransactions();
      const cleanName = String(tx.name || tx.description || '').trim();
      tx.name = cleanName;
      tx.description = cleanName;
      tx.amount = Math.abs(parseFloat(tx.amount) || 0);
      tx.type = tx.type === 'income' ? 'income' : 'expense';

      // Resolve conta/cartão automaticamente se vier accountId ou accountName
      let linkedAcc = null;
      if (tx.accountId) {
        linkedAcc = this.getAccounts().find(a => a.id === tx.accountId) || null;
      } else if (tx.accountName) {
        linkedAcc = this.findAccountByQuery(tx.accountName);
      }
      if (linkedAcc) {
        tx.accountId = linkedAcc.id;
        tx.accountName = linkedAcc.name;
        tx.accountColor = linkedAcc.color || '#8b5cf6';
        tx.accountType = linkedAcc.type || 'conta';
      } else {
        tx.accountId = '';
        tx.accountName = tx.accountName || '';
        tx.accountColor = '';
      }

      if (tx.id) {
        const idx = all.findIndex(t => t.id === tx.id);
        if (idx !== -1) {
          const old = all[idx];
          if (old.accountId) {
            const oldDelta = old.type === 'income' ? -(parseFloat(old.amount) || 0) : (parseFloat(old.amount) || 0);
            this._applyAccountBalanceDelta(old.accountId, oldDelta);
          }
          all[idx] = { ...old, ...tx };
        }
      } else {
        tx.id = Store._generateId();
        tx.createdAt = new Date().toISOString();
        all.push(tx);
      }

      if (tx.accountId && tx.amount > 0) {
        const newDelta = tx.type === 'income' ? tx.amount : -tx.amount;
        this._applyAccountBalanceDelta(tx.accountId, newDelta);
      }

      Store._set('transactions', all);
      return tx;
    },

    deleteTransaction(id) {
      const all = this.getTransactions();
      const target = all.find(t => t.id === id);
      if (target && target.accountId && target.amount > 0) {
        const revertDelta = target.type === 'income' ? -(parseFloat(target.amount) || 0) : (parseFloat(target.amount) || 0);
        this._applyAccountBalanceDelta(target.accountId, revertDelta);
      }
      Store._set('transactions', all.filter(t => t.id !== id));
    },

    getLoans() {
      return Store._get('loans') || [];
    },

    saveLoan(loan) {
      const all = this.getLoans();
      if (loan.id) {
        const idx = all.findIndex(l => l.id === loan.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...loan };
      } else {
        loan.id = Store._generateId();
        loan.createdAt = new Date().toISOString();
        all.push(loan);
      }
      Store._set('loans', all);
      return loan;
    },

    deleteLoan(id) {
      Store._set('loans', this.getLoans().filter(l => l.id !== id));
    },

    _normBorrowerKey(name) {
      return String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    },

    getBorrowers() {
      return Store._get('loan_borrowers') || [];
    },

    saveBorrower(person) {
      const name = String(person && person.name || '').trim();
      if (!name) return null;
      const key = this._normBorrowerKey(name);
      const all = this.getBorrowers();
      let idx = person.id ? all.findIndex(b => b.id === person.id) : -1;
      if (idx === -1) idx = all.findIndex(b => this._normBorrowerKey(b.name) === key);
      if (idx !== -1) {
        all[idx] = {
          ...all[idx],
          name,
          key,
          phone: person.phone !== undefined && person.phone !== '' ? person.phone : (all[idx].phone || ''),
          photo: person.photo !== undefined && person.photo !== '' ? person.photo : (all[idx].photo || ''),
          updatedAt: new Date().toISOString()
        };
        Store._set('loan_borrowers', all);
        return all[idx];
      }
      const created = {
        id: Store._generateId(),
        name,
        key,
        phone: person.phone || '',
        photo: person.photo || '',
        createdAt: new Date().toISOString()
      };
      all.push(created);
      Store._set('loan_borrowers', all);
      return created;
    },

    deleteBorrower(id) {
      Store._set('loan_borrowers', this.getBorrowers().filter(b => b.id !== id));
    },

    getAccounts() {
      return Store._get('bank_accounts') || [];
    },

    saveAccount(acc) {
      const all = this.getAccounts();
      if (acc.id) {
        const idx = all.findIndex(a => a.id === acc.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...acc };
      } else {
        acc.id = Store._generateId();
        acc.createdAt = new Date().toISOString();
        all.push(acc);
      }
      Store._set('bank_accounts', all);
      return acc;
    },

    deleteAccount(id) {
      Store._set('bank_accounts', this.getAccounts().filter(a => a.id !== id));
    },

    getInvestments() {
      return Store._get('investments') || [];
    },

    saveInvestment(inv) {
      const all = this.getInvestments();
      if (inv.id) {
        const idx = all.findIndex(i => i.id === inv.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...inv };
      } else {
        inv.id = Store._generateId();
        inv.createdAt = new Date().toISOString();
        all.push(inv);
      }
      Store._set('investments', all);
      return inv;
    },

    deleteInvestment(id) {
      Store._set('investments', this.getInvestments().filter(i => i.id !== id));
    },

    getSavingGoals() {
      return Store._get('saving_goals') || [];
    },

    saveSavingGoal(goal) {
      const all = this.getSavingGoals();
      if (goal.id) {
        const idx = all.findIndex(g => g.id === goal.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...goal };
      } else {
        goal.id = Store._generateId();
        all.push(goal);
      }
      Store._set('saving_goals', all);
      return goal;
    },

    getDebts() {
      return Store._get('debts') || [];
    },

    saveDebt(debt) {
      const all = this.getDebts();
      if (debt.id) {
        const idx = all.findIndex(d => d.id === debt.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...debt };
      } else {
        debt.id = Store._generateId();
        all.push(debt);
      }
      Store._set('debts', all);
      return debt;
    },

    getCategories() {
      return Store._get('finance_categories') || [
        'Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação',
        'Lazer', 'Assinaturas', 'Roupas', 'Fatura', 'Investimentos', 'Salário', 'Freelance', 'Outros'
      ];
    }
  },

  // ============================================
  // GOALS
  // ============================================
  goals: {
    getAll() {
      return Store._get('goals') || [];
    },

    save(goal) {
      const all = this.getAll();
      if (goal.id) {
        const idx = all.findIndex(g => g.id === goal.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...goal };
      } else {
        goal.id = Store._generateId();
        goal.createdAt = new Date().toISOString();
        goal.milestones = goal.milestones || [];
        all.push(goal);
      }
      Store._set('goals', all);
      return goal;
    },

    delete(id) {
      Store._set('goals', this.getAll().filter(g => g.id !== id));
    },

    adjustProgress(goalId, delta) {
      const all = this.getAll();
      const goal = all.find(g => g.id === goalId);
      if (!goal) return null;
      const target = Math.max(1, parseFloat(goal.targetValue) || 1);
      const current = Math.max(0, (parseFloat(goal.currentValue) || 0) + delta);
      goal.currentValue = current;
      goal.progress = Math.min(100, Math.round((current / target) * 100));
      Store._set('goals', all);
      return goal;
    },

    toggleMilestone(goalId, milestoneIdx) {
      const all = this.getAll();
      const goal = all.find(g => g.id === goalId);
      if (goal && goal.milestones[milestoneIdx] !== undefined) {
        goal.milestones[milestoneIdx].done = !goal.milestones[milestoneIdx].done;
        // Recalculate progress
        const done = goal.milestones.filter(m => m.done).length;
        goal.progress = Math.round((done / goal.milestones.length) * 100);
        Store._set('goals', all);
      }
      return goal;
    },

    evaluateSmartMilestones() {
      const all = this.getAll();
      let changed = false;
      
      const txs = Store.finances ? Store.finances.getTransactions() : [];
      const monthly = {};
      
      txs.forEach(t => {
        if (!t.date) return;
        const month = t.date.substring(0, 7); // YYYY-MM
        if (!monthly[month]) monthly[month] = { income: 0, expense: 0 };
        if (t.type === 'income') monthly[month].income += (t.amount || 0);
        if (t.type === 'expense') monthly[month].expense += (t.amount || 0);
      });
      
      // Sort months descending (newest first)
      const sortedMonths = Object.keys(monthly).sort().reverse();
      
      all.forEach(goal => {
        if (!goal.milestones || goal.milestones.length === 0) return;
        let goalChanged = false;
        
        goal.milestones.forEach(m => {
          if (m.type !== 'smart' || m.done) return;
          
          if (m.metric === 'finance_profit' || m.metric === 'finance_income') {
            const target = m.target || 0;
            const streakTarget = m.streak || 1;
            
            let maxStreak = 0;
            let currentStreak = 0;
            
            // Check consecutive months
            for (let i = 0; i < sortedMonths.length; i++) {
              const val = m.metric === 'finance_profit' 
                ? (monthly[sortedMonths[i]].income - monthly[sortedMonths[i]].expense)
                : monthly[sortedMonths[i]].income;
                
              if (val >= target) {
                currentStreak++;
                if (currentStreak > maxStreak) maxStreak = currentStreak;
              } else {
                currentStreak = 0;
              }
            }
            
            if (maxStreak >= streakTarget) {
              m.done = true;
              goalChanged = true;
              changed = true;
            }
          }
        });
        
        if (goalChanged) {
          const doneCount = goal.milestones.filter(m => m.done).length;
          goal.progress = Math.round((doneCount / goal.milestones.length) * 100);
        }
      });
      
      if (changed) {
        Store._set('goals', all);
      }
    }
  },

  // ============================================
  // JOURNAL / EVOLUTION
  // ============================================
  journal: {
    getAll() {
      return Store._get('journal') || [];
    },

    save(entry) {
      const all = this.getAll();
      if (entry.id) {
        const idx = all.findIndex(e => e.id === entry.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...entry };
      } else {
        entry.id = Store._generateId();
        entry.createdAt = new Date().toISOString();
        all.push(entry);
      }
      Store._set('journal', all);
      return entry;
    },

    delete(id) {
      Store._set('journal', this.getAll().filter(e => e.id !== id));
    },

    getMoodHistory() {
      return this.getAll()
        .filter(e => e.mood)
        .map(e => ({ date: e.date || e.createdAt.split('T')[0], mood: e.mood, energy: e.energy, stress: e.stress }))
        .sort((a, b) => a.date.localeCompare(b.date));
    }
  },

  // ============================================
  // MEDIA (Watchlist/Library)
  // ============================================
  media: {
    getCategories() {
      return Store._get('media_categories') || [
        { id: 'to_watch', label: 'Para Assistir / Ler' },
        { id: 'watching', label: 'Em Progresso' },
        { id: 'finished', label: 'Concluídos' },
        { id: 'library', label: 'Biblioteca' }
      ];
    },

    saveCategories(categories) {
      Store._set('media_categories', categories);
    },

    getAll() {
      return Store._get('media') || [];
    },

    save(item) {
      const all = this.getAll();
      if (item.id) {
        const idx = all.findIndex(m => m.id === item.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...item };
      } else {
        item.id = Store._generateId();
        item.createdAt = new Date().toISOString();
        if (!item.status) item.status = 'to_watch'; // to_watch, watching, finished
        all.push(item);
      }
      Store._set('media', all);
      return item;
    },

    delete(id) {
      Store._set('media', this.getAll().filter(m => m.id !== id));
    },

    toggleStatus(id, newStatus) {
      const item = this.getAll().find(m => m.id === id);
      if (item) {
        item.status = newStatus;
        this.save(item);
      }
      return item;
    }
  },

  // ============================================
  // NOTES (Anotações)
  // ============================================
  notes: {
    getAll() {
      return Store._get('notes') || [];
    },

    get(id) {
      return this.getAll().find(n => n.id === id);
    },

    checkExpirations() {
      const all = this.getAll();
      let changed = false;
      const now = new Date();

      all.forEach(n => {
        // Daily notes with deadline that hasn't expired yet
        if (n.type === 'diaria' && !n.expired && n.deadlineDate) {
          const timePart = n.deadlineTime || '23:59';
          const deadlineObj = new Date(`${n.deadlineDate}T${timePart}:00`);
          if (!isNaN(deadlineObj.getTime()) && now > deadlineObj) {
            n.expired = true;
            n.expiredAt = now.toISOString();
            if (n.category && n.category !== 'Expiradas') {
              n.previousCategory = n.category;
            }
            n.category = 'Expiradas';
            changed = true;
          }
        }
      });

      if (changed) {
        Store._set('notes', all);
      }
      return changed;
    },

    save(note) {
      const all = this.getAll();
      if (note.id) {
        const idx = all.findIndex(n => n.id === note.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...note, updatedAt: new Date().toISOString() };
      } else {
        note.id = Store._generateId();
        note.createdAt = new Date().toISOString();
        note.updatedAt = note.createdAt;
        all.push(note);
      }
      Store._set('notes', all);
      return note;
    },

    delete(id) {
      Store._set('notes', this.getAll().filter(n => n.id !== id));
    },

    reactivate(id, newDeadlineDate, newDeadlineTime) {
      const all = this.getAll();
      const n = all.find(item => item.id === id);
      if (!n) return null;
      n.expired = false;
      if (newDeadlineDate) n.deadlineDate = newDeadlineDate;
      if (newDeadlineTime) n.deadlineTime = newDeadlineTime;
      n.category = n.previousCategory || 'Geral';
      n.updatedAt = new Date().toISOString();
      Store._set('notes', all);
      return n;
    },
    
    getCategories() {
      return Store._get('notes_categories') || ['Ofertas FB Ads', 'Geral', 'Ideias', 'Referências'];
    },
    
    saveCategories(categories) {
      Store._set('notes_categories', categories);
    }
  },

  // ============================================
  // HAVEN (Assistente Inteligente)
  // ============================================
  haven: {
    getMemories() {
      return Store._get('haven_memories') || [];
    },

    addMemory(memory) {
      const all = this.getMemories();
      memory.id = Store._generateId();
      memory.createdAt = new Date().toISOString();
      all.push(memory);
      Store._set('haven_memories', all);
      return memory;
    },

    deleteMemory(id) {
      const all = this.getMemories().filter(m => m.id !== id);
      Store._set('haven_memories', all);
    },

    clearMemories() {
      Store._set('haven_memories', []);
    },

    searchMemories(query) {
      const q = query.toLowerCase();
      return this.getMemories().filter(m => 
        (m.content && m.content.toLowerCase().includes(q)) ||
        (m.category && m.category.toLowerCase().includes(q))
      );
    },

    _deriveChatTitle(messages) {
      const firstUser = (messages || []).find(m => m.role === 'user' && m.content);
      if (!firstUser) return 'Nova conversa';
      const clean = String(firstUser.content).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (!clean) return 'Nova conversa';
      return clean.length > 42 ? clean.slice(0, 42).trim() + '…' : clean;
    },

    getChats() {
      let chats = Store._get('haven_chats');
      if (!Array.isArray(chats)) {
        const legacy = Store._get('haven_chat') || [];
        const now = new Date().toISOString();
        const id = 'chat_' + Store._generateId();
        chats = legacy.length > 0 ? [{
          id,
          title: this._deriveChatTitle(legacy),
          createdAt: legacy[0]?.timestamp || now,
          updatedAt: legacy[legacy.length - 1]?.timestamp || now,
          messages: legacy.slice(-100)
        }] : [{
          id,
          title: 'Nova conversa',
          createdAt: now,
          updatedAt: now,
          messages: []
        }];
        Store._set('haven_chats', chats);
        Store._set('haven_active_chat_id', id);
      }
      return [...chats].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    },

    getActiveChatId() {
      const chats = this.getChats();
      let activeId = Store._get('haven_active_chat_id');
      if (!activeId || !chats.some(c => c.id === activeId)) {
        activeId = chats[0]?.id || null;
        if (activeId) Store._set('haven_active_chat_id', activeId);
      }
      return activeId;
    },

    getActiveChat() {
      const chats = this.getChats();
      const id = this.getActiveChatId();
      return chats.find(c => c.id === id) || chats[0];
    },

    createNewChat(title = 'Nova conversa') {
      const chats = this.getChats();
      const now = new Date().toISOString();
      const chat = {
        id: 'chat_' + Store._generateId(),
        title,
        createdAt: now,
        updatedAt: now,
        messages: []
      };
      chats.unshift(chat);
      Store._set('haven_chats', chats.slice(0, 50));
      Store._set('haven_active_chat_id', chat.id);
      Store._set('haven_chat', []);
      return chat;
    },

    switchChat(chatId) {
      const chats = this.getChats();
      const target = chats.find(c => c.id === chatId);
      if (!target) return null;
      Store._set('haven_active_chat_id', target.id);
      Store._set('haven_chat', target.messages || []);
      return target;
    },

    deleteChat(chatId) {
      let chats = this.getChats().filter(c => c.id !== chatId);
      if (chats.length === 0) {
        return this.createNewChat();
      }
      Store._set('haven_chats', chats);
      if (Store._get('haven_active_chat_id') === chatId) {
        Store._set('haven_active_chat_id', chats[0].id);
        Store._set('haven_chat', chats[0].messages || []);
      }
      return chats[0];
    },

    getAllChatMessages() {
      const chats = this.getChats();
      const all = [];
      for (const c of chats) {
        for (const m of (c.messages || [])) {
          all.push({ ...m, chatId: c.id, chatTitle: c.title });
        }
      }
      return all;
    },

    getChatHistory() {
      const active = this.getActiveChat();
      return (active && Array.isArray(active.messages)) ? active.messages : (Store._get('haven_chat') || []);
    },

    saveChatHistory(history) {
      const trimmed = (history || []).slice(-100);
      const chats = this.getChats();
      const activeId = this.getActiveChatId();
      const idx = chats.findIndex(c => c.id === activeId);
      const now = new Date().toISOString();
      if (idx !== -1) {
        const cur = chats[idx];
        const nextTitle = (!cur.title || cur.title === 'Nova conversa')
          ? this._deriveChatTitle(trimmed)
          : cur.title;
        chats[idx] = { ...cur, title: nextTitle, updatedAt: now, messages: trimmed };
      } else {
        chats.unshift({
          id: activeId || ('chat_' + Store._generateId()),
          title: this._deriveChatTitle(trimmed),
          createdAt: now,
          updatedAt: now,
          messages: trimmed
        });
      }
      Store._set('haven_chats', chats.slice(0, 50));
      Store._set('haven_chat', trimmed);
    },

    clearChatHistory() {
      this.saveChatHistory([]);
    },

    getBrainDB() {
      return Store._get('haven_brain_db') || { updatedAt: null, totalItems: 0, categories: {} };
    },

    syncBrainDB(snapshot) {
      const data = {
        updatedAt: new Date().toISOString(),
        ...snapshot
      };
      Store._set('haven_brain_db', data);
      return data;
    },

    getDefaultPermissions() {
      return {
        finances_write: 'auto',
        finances_manage: 'confirm',
        sentinel_min_amount: 500,
        cofrinho_dividas: 'auto',
        habits: 'auto',
        goals_achievements: 'auto',
        notes_journal: 'auto',
        timer: 'auto',
        media_quotes: 'auto',
        navigation: 'auto',
        memories: 'auto',
        web_search: 'auto'
      };
    },

    getPermissions() {
      const defaults = this.getDefaultPermissions();
      const saved = Store._get('haven_permissions') || {};
      return { ...defaults, ...saved };
    },

    savePermissions(perms) {
      const merged = { ...this.getPermissions(), ...(perms || {}) };
      Store._set('haven_permissions', merged);
      return merged;
    },

    // ---- Configuração da IA (a chave NUNCA vai para o backup) ----
    getAIConfig() {
      const saved = Store._get('haven_ai_config') || {};
      const legacyKey = String(saved.apiKey || '').trim();
      let provider = saved.provider;
      if (!provider) {
        if (legacyKey.startsWith('AIza')) provider = 'gemini';
        else if (legacyKey.startsWith('sk-or-')) provider = 'openrouter';
        else provider = 'groq';
      }
      const apiKeys = {
        groq: '',
        openrouter: '',
        gemini: '',
        ...(saved.apiKeys || {})
      };
      if (legacyKey && !apiKeys[provider]) {
        apiKeys[provider] = legacyKey;
      }
      const activeKey = String(apiKeys[provider] || legacyKey || '').trim();
      return {
        provider,
        apiKey: activeKey,
        apiKeys,
        tavilyKey: '',
        model: '',
        enabled: activeKey.length > 10 && saved.enabled !== false,
        dailyLimit: 50,
        ...saved,
        provider,
        apiKeys,
        apiKey: activeKey,
        enabled: saved.enabled !== undefined ? !!saved.enabled : (activeKey.length > 10)
      };
    },

    saveAIConfig(cfg) {
      const prev = this.getAIConfig();
      const nextProvider = cfg.provider || prev.provider;
      const nextKeys = { ...(prev.apiKeys || {}), ...(cfg.apiKeys || {}) };
      if (typeof cfg.apiKey === 'string') {
        nextKeys[nextProvider] = cfg.apiKey.trim();
      }
      const nextModelsByProvider = { ...(prev.modelsByProvider || {}), ...(cfg.modelsByProvider || {}) };
      if (cfg.model && typeof cfg.model === 'string') {
        nextModelsByProvider[nextProvider] = cfg.model;
      }
      const activeKey = String(nextKeys[nextProvider] || '').trim();
      Store._set('haven_ai_config', {
        ...prev,
        ...cfg,
        provider: nextProvider,
        apiKeys: nextKeys,
        modelsByProvider: nextModelsByProvider,
        apiKey: activeKey
      });
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
        Cloud.pushNow().catch(() => {});
      }
    },

    getAIUsage() {
      const today = Utils.today();
      const u = Store._get('haven_ai_usage');
      return (u && u.date === today) ? u : { date: today, count: 0 };
    },

    incrementAIUsage() {
      const u = this.getAIUsage();
      u.count++;
      Store._set('haven_ai_usage', u);
      return u.count;
    },

    getVoiceConfig() {
      return {
        provider: 'auto',
        geminiVoice: 'Charon',
        geminiVoiceKey: '',
        openaiVoiceKey: '',
        openaiVoice: 'ash',
        elevenLabsKey: '',
        elevenLabsVoiceId: 'pNInz6obpgDQGcFmaJgB',
        elevenLabsVoices: [],
        voiceName: '',
        rate: 1.0,
        pitch: 1.0,
        autoSpeak: true,
        ...(Store._get('haven_voice_config') || {})
      };
    },

    saveVoiceConfig(cfg) {
      Store._set('haven_voice_config', { ...this.getVoiceConfig(), ...cfg });
      if (typeof Cloud !== 'undefined' && Cloud.hasSession && Cloud.hasSession() && typeof Cloud.pushNow === 'function') {
        Cloud.pushNow().catch(() => {});
      }
    }
  },

  // ============================================
  // SETTINGS
  // ============================================
  // ============================================
  // TREINO (Academia + Corrida/Strava)
  // ============================================
  workouts: {
    getProfile() {
      return Store._get('workout_profile') || {
        heightCm: '',
        weightKg: '',
        goal: 'Ganhar Massa (Hipertrofia)',
        focusMuscle: 'Corpo Todo',
        caloriesTarget: '',
        testosterone: '',
        daysPerWeek: 4,
        notes: '',
        bodyAnalysis: ''
      };
    },

    saveProfile(profile) {
      const next = { ...this.getProfile(), ...profile, updatedAt: new Date().toISOString() };
      Store._set('workout_profile', next);
      return next;
    },

    getCoachChat() {
      return Store._get('workout_coach_chat') || [];
    },

    saveCoachChat(messages) {
      Store._set('workout_coach_chat', (messages || []).slice(-30));
    },

    getCoachBlueprint() {
      return Store._get('workout_coach_blueprint') || { generated: null, diet: null };
    },

    saveCoachBlueprint(patch) {
      const cur = this.getCoachBlueprint();
      const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      Store._set('workout_coach_blueprint', next);
      return next;
    },

    getCoachMemory() {
      return Store._get('workout_coach_memory') || [];
    },

    addCoachMemory(fact) {
      const txt = String(fact || '').trim();
      if (!txt) return;
      const list = this.getCoachMemory();
      if (!list.some(m => m.text.toLowerCase() === txt.toLowerCase())) {
        list.push({ id: Store._generateId(), text: txt, date: new Date().toISOString() });
        Store._set('workout_coach_memory', list.slice(-25));
      }
    },

    getPlans() {
      return Store._get('workout_plans') || [];
    },

    savePlan(plan) {
      const all = this.getPlans();
      plan.exercises = (plan.exercises || []).map(ex => ({
        id: ex.id || Store._generateId(),
        name: String(ex.name || '').trim(),
        sets: Math.max(1, parseInt(ex.sets, 10) || 3),
        reps: String(ex.reps || '10').trim(),
        restSec: Math.max(15, parseInt(ex.restSec, 10) || 60),
        weight: parseFloat(ex.weight) || 0,
        tip: String(ex.tip || '').trim()
      })).filter(ex => ex.name);
      if (plan.id) {
        const idx = all.findIndex(p => p.id === plan.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...plan, updatedAt: new Date().toISOString() };
      } else {
        plan.id = Store._generateId();
        plan.createdAt = new Date().toISOString();
        all.push(plan);
      }
      Store._set('workout_plans', all);
      return plan;
    },

    deletePlan(id) {
      Store._set('workout_plans', this.getPlans().filter(p => p.id !== id));
    },

    getSessions() {
      return Store._get('workout_sessions') || [];
    },

    saveSession(session) {
      const all = this.getSessions();
      const exercises = (session.exercises || []).map(ex => ({
        name: String(ex.name || '').trim(),
        sets: (ex.sets || []).map(s => ({
          reps: parseInt(s.reps, 10) || 0,
          weight: parseFloat(s.weight) || 0,
          done: s.done !== false
        }))
      })).filter(ex => ex.name);
      const volume = exercises.reduce((sum, ex) => sum + ex.sets.filter(s => s.done).reduce((s2, st) => s2 + st.reps * st.weight, 0), 0);
      const doc = {
        ...session,
        exercises,
        volume: Math.round(volume),
        durationMin: Math.max(0, parseInt(session.durationMin, 10) || 0)
      };
      if (doc.id) {
        const idx = all.findIndex(s => s.id === doc.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...doc };
      } else {
        doc.id = Store._generateId();
        doc.createdAt = new Date().toISOString();
        all.push(doc);
      }
      Store._set('workout_sessions', all);
      // Atualiza a carga de referência da ficha com a última carga usada
      if (doc.planId) {
        const plans = this.getPlans();
        const p = plans.find(x => x.id === doc.planId);
        if (p) {
          exercises.forEach(ex => {
            const ref = p.exercises.find(e => e.name.toLowerCase() === ex.name.toLowerCase());
            const top = ex.sets.filter(s => s.done).reduce((m, s) => Math.max(m, s.weight), 0);
            if (ref && top > 0) ref.weight = top;
          });
          Store._set('workout_plans', plans);
        }
      }
      return doc;
    },

    deleteSession(id) {
      Store._set('workout_sessions', this.getSessions().filter(s => s.id !== id));
    },

    // Recordes pessoais por exercício (maior carga com pelo menos 1 repetição)
    getPRs() {
      const prs = {};
      this.getSessions().forEach(s => {
        (s.exercises || []).forEach(ex => {
          const key = ex.name.trim().toLowerCase();
          (ex.sets || []).filter(st => st.done !== false && st.reps > 0).forEach(st => {
            if (!prs[key] || st.weight > prs[key].weight) {
              prs[key] = { name: ex.name, weight: st.weight, reps: st.reps, date: s.date };
            }
          });
        });
      });
      return prs;
    },

    getExerciseHistory(name) {
      const key = String(name || '').trim().toLowerCase();
      return this.getSessions()
        .filter(s => (s.exercises || []).some(ex => ex.name.trim().toLowerCase() === key))
        .map(s => {
          const ex = s.exercises.find(e => e.name.trim().toLowerCase() === key);
          const top = (ex.sets || []).filter(st => st.done !== false).reduce((m, st) => Math.max(m, st.weight), 0);
          return { date: s.date, weight: top };
        })
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    }
  },

  runs: {
    getAll() {
      return Store._get('runs') || [];
    },

    save(run) {
      const all = this.getAll();
      const distanceKm = Math.max(0, parseFloat(run.distanceKm) || 0);
      const durationSec = Math.max(0, parseInt(run.durationSec, 10) || 0);
      const avgSpeedKmh = (distanceKm > 0 && durationSec > 0)
        ? Math.round((distanceKm / (durationSec / 3600)) * 10) / 10
        : (parseFloat(run.avgSpeedKmh) || 0);
      const doc = {
        ...run,
        distanceKm: Math.round(distanceKm * 100) / 100,
        durationSec,
        paceSecPerKm: distanceKm > 0 ? Math.round(durationSec / distanceKm) : 0,
        avgSpeedKmh,
        locationName: String(run.locationName || '').trim(),
        routeCoords: Array.isArray(run.routeCoords) ? run.routeCoords : [],
        type: run.type || 'Run',
        source: run.source || 'manual'
      };
      if (doc.stravaId) {
        const dupIdx = all.findIndex(r => r.stravaId && String(r.stravaId) === String(doc.stravaId));
        if (dupIdx !== -1) {
          all[dupIdx] = { ...all[dupIdx], ...doc, id: all[dupIdx].id };
          Store._set('runs', all);
          return all[dupIdx];
        }
      }
      if (doc.id) {
        const idx = all.findIndex(r => r.id === doc.id);
        if (idx !== -1) all[idx] = { ...all[idx], ...doc };
      } else {
        doc.id = Store._generateId();
        doc.createdAt = new Date().toISOString();
        all.push(doc);
      }
      Store._set('runs', all);
      return doc;
    },

    delete(id) {
      Store._set('runs', this.getAll().filter(r => r.id !== id));
    }
  },

  // ============================================
  // SETTINGS
  // ============================================
  settings: {
    get() {
      return Store._get('settings') || {
        userName: 'Usuário',
        theme: 'dark',
        language: 'pt-BR',
        currency: 'BRL',
        currencySymbol: 'R$'
      };
    },

    save(settings) {
      Store._set('settings', { ...this.get(), ...settings });
    }
  },

  // ============================================
  // BACKUP / EXPORT
  // ============================================
  exportAll() {
    const keys = [
      'auth_email', 'auth_pass', 'achievements', 'timer_sessions', 'timer_categories',
      'quotes', 'pinned_quote', 'habits', 'transactions',
      'saving_goals', 'debts', 'finance_categories', 'goals',
      'journal', 'settings', 'media', 'notes', 'notes_categories',
      'haven_memories', 'haven_chat', 'haven_voice_config'
    ];
    const data = {};
    keys.forEach(key => {
      const val = Store._get(key);
      if (val !== null) {
        if (key === 'haven_voice_config' && typeof val === 'object') {
          const { openaiVoiceKey, azureKey, elevenLabsKey, geminiVoiceKey, ...safeVoice } = val;
          data[key] = safeVoice;
        } else {
          data[key] = val;
        }
      }
    });
    data._exportDate = new Date().toISOString();
    data._version = '1.0.0';
    return data;
  },

  importAll(data) {
    if (!data || typeof data !== 'object') return false;
    Object.keys(data).forEach(key => {
      if (key.startsWith('_')) return;
      Store._set(key, data[key]);
    });
    return true;
  },

  exportCloudSafe() {
    const keys = typeof Cloud !== 'undefined' ? Cloud.SYNC_KEYS : [];
    const data = {};
    keys.forEach(key => {
      const val = Store._get(key);
      if (val !== null) {
        data[key] = val;
      }
    });
    return data;
  },

  clearCloudData() {
    this._invalidateCache();
    const keys = typeof Cloud !== 'undefined' ? Cloud.SYNC_KEYS : [];
    keys.forEach(key => {
      try { localStorage.removeItem(`korhaven_${key}`); } catch (e) {}
    });
  },

  downloadBackup() {
    const data = this.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `korhaven_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
};
