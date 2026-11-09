const S = window.Stats;
const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444', '#8b5cf6', '#84cc16'];
const CATEGORIES = ['Health', 'Fitness', 'Learning', 'Creative', 'Mindfulness', 'Social', 'Other'];
const STARTERS = [
  ['📚', 'Read', 'Learning', '#f59e0b'], ['🏋️', 'Workout', 'Fitness', '#ef4444'], ['🧘', 'Meditate', 'Mindfulness', '#8b5cf6'],
  ['🎸', 'Practice guitar', 'Creative', '#ec4899'], ['✍️', 'Journal', 'Mindfulness', '#06b6d4'], ['🚶', 'Walk 30 min', 'Health', '#10b981'],
  ['💻', 'Code', 'Learning', '#6366f1'], ['🎨', 'Draw', 'Creative', '#ec4899'],
];
const MOODS = [[1, '😞', 'Rough'], [2, '😕', 'Low'], [3, '😐', 'Okay'], [4, '🙂', 'Good'], [5, '😄', 'Great']];
const MOOD_COLOR = { 1: '#ef4444', 2: '#f59e0b', 3: '#94a3b8', 4: '#22c55e', 5: '#10b981' };
const FEELINGS = ['calm', 'happy', 'grateful', 'motivated', 'focused', 'tired', 'stressed', 'anxious', 'sad', 'angry', 'lonely', 'bored'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

let data = { habits: [], logs: {}, journal: {}, checkNotes: {}, settings: {} };
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const state = { tab: 'today', viewKey: S.dateKey(today()), period: 'week', offset: 0, calMode: 'month', calOffset: 0, jOffset: 0 };
let exp = { period: 'month', offset: 0, format: 'md' };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const pctText = (p) => (p == null ? '–' : Math.round(p * 100) + '%');
const fmtLong = (d) => d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
const fmtShort = (d) => d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
const moodEmoji = (v) => (MOODS.find((m) => m[0] === v) || [0, '', ''])[1];
const moodName = (v) => (MOODS.find((m) => m[0] === v) || [0, '', ''])[2];

function dueInfo(h) {
  if (!h.targetDate) return null;
  const n = S.diffDays(today(), S.parseKey(h.targetDate));
  const date = fmtShort(S.parseKey(h.targetDate));
  return { n, date, short: n > 0 ? `🎯 ${n}d left` : n === 0 ? '🎯 due today' : `🎯 overdue ${-n}d`, long: n > 0 ? `${date} · ${n} day${n === 1 ? '' : 's'} left` : n === 0 ? `${date} · due today` : `${date} · overdue by ${-n} day${n === -1 ? '' : 's'}` };
}

// ---------- shared pieces ----------
function ring(pct, size = 96, stroke = 10, color = 'var(--accent)') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, pct || 0));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--panel2)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c * v} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-text" style="font-size:${size * 0.22}px">${pctText(pct)}</text></svg>`;
}

function barChart(series) {
  const W = 368, H = 130, top = 8, bottom = 18, n = series.length, gap = n > 14 ? 2 : 6;
  const bw = (W - gap * (n - 1)) / n, ch = H - top - bottom;
  const showEvery = n > 14 ? 5 : 1;
  let out = `<svg width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Completion chart">`;
  out += `<line x1="0" x2="${W}" y1="${top}" y2="${top}" stroke="var(--line)"/><line x1="0" x2="${W}" y1="${top + ch / 2}" y2="${top + ch / 2}" stroke="var(--line)" stroke-dasharray="3 4"/>`;
  series.forEach((s, i) => {
    const x = i * (bw + gap), v = s.pct == null ? 0 : s.pct, h = Math.max(v > 0 ? 3 : 0, v * ch);
    out += `<rect x="${x}" y="${top}" width="${bw}" height="${ch}" rx="${Math.min(4, bw / 2)}" fill="var(--panel2)" opacity="${s.future ? 0.4 : 0.7}"/>`;
    if (h > 0) out += `<rect x="${x}" y="${top + ch - h}" width="${bw}" height="${h}" rx="${Math.min(4, bw / 2)}" fill="var(--accent)"><title>${esc(s.full)}: ${pctText(s.pct)}</title></rect>`;
    if (i % showEvery === 0) out += `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(s.label)}</text>`;
  });
  return out + '</svg>';
}

function moodChart(series) {
  const W = 368, H = 130, top = 8, bottom = 18, n = series.length, gap = n > 14 ? 2 : 6;
  const bw = (W - gap * (n - 1)) / n, ch = H - top - bottom;
  let out = `<svg width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mood chart">`;
  [1, 3, 5].forEach((v) => { const y = top + ch - (v / 5) * ch; out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 4"/>`; });
  series.forEach((s, i) => {
    const x = i * (bw + gap), h = s.mood ? (s.mood / 5) * ch : 0;
    out += `<rect x="${x}" y="${top}" width="${bw}" height="${ch}" rx="${Math.min(4, bw / 2)}" fill="var(--panel2)" opacity="${s.future ? 0.35 : 0.6}"/>`;
    if (h > 0) out += `<rect x="${x}" y="${top + ch - h}" width="${bw}" height="${h}" rx="${Math.min(4, bw / 2)}" fill="${MOOD_COLOR[s.mood]}"><title>${esc(s.full)}: ${moodEmoji(s.mood)} ${moodName(s.mood)}</title></rect>`;
    if (i % (n > 14 ? 5 : 1) === 0) out += `<text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(s.label)}</text>`;
  });
  return out + '</svg>';
}

function yearHeatmap(year) {
  const jan1 = new Date(year, 0, 1), start = S.startOfWeek(jan1), cell = 10, gap = 2, step = cell + gap;
  const weeks = Math.ceil((S.diffDays(start, new Date(year, 11, 31)) + 1) / 7);
  const t = today();
  let cells = '', months = '';
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = S.addDays(start, w * 7 + d);
      if (day.getFullYear() !== year) continue;
      const key = S.dateKey(day), sc = day > t ? { pct: null } : S.dayScore(data, key);
      cells += `<rect x="${w * step}" y="${16 + d * step}" width="${cell}" height="${cell}" rx="2" fill="var(--heat${S.level(sc.pct)})"><title>${key}: ${pctText(sc.pct)}</title></rect>`;
      if (day.getDate() === 1) months += `<text x="${w * step}" y="9" font-size="9" fill="var(--muted)">${day.toLocaleString('en', { month: 'short' })}</text>`;
    }
  }
  const W = weeks * step;
  return `<div style="overflow-x:auto"><svg width="${W}" height="${16 + 7 * step}" viewBox="0 0 ${W} ${16 + 7 * step}">${months}${cells}</svg></div>`;
}

const legend = () => `<div class="legend">Less ${[0, 1, 2, 3, 4].map((l) => `<i style="background:var(--heat${l})"></i>`).join('')} More</div>`;
const moodLegend = () => `<div class="legend">${MOODS.map((m) => `<i style="background:${MOOD_COLOR[m[0]]}"></i>${m[2]}`).join(' ')}</div>`;
const monthLabel = (d) => d.toLocaleDateString('en', { month: 'long', year: 'numeric' });

// ---------- views ----------
function header() {
  const t = state.tab;
  const titles = { today: 'Today', stats: 'Dashboard', calendar: 'Calendar', journal: 'Journal', goals: 'Goals' };
  const { habits } = data, key = S.dateKey(today());
  const done = habits.filter((h) => S.isDone(data, key, h.id)).length;
  const sub = t === 'today' ? fmtLong(S.parseKey(state.viewKey)) : habits.length ? `${done} of ${habits.length} done today` : 'Build your routine';
  $('header').innerHTML = `<div><h1>${titles[t]}</h1><div class="sub">${esc(sub)}</div></div>
    <div><button class="icon-btn" data-action="settings" title="Settings" aria-label="Settings">⚙︎</button></div>`;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
}

function emptyState() {
  return `<div class="empty-state"><div class="big">🌱</div><h2>Start your first goal</h2>
    <p class="muted" style="margin-bottom:14px">Pick a hobby to track, or create your own.</p></div>
    <div class="chips" style="justify-content:center;margin-bottom:14px">${STARTERS.map((s, i) => `<button class="chip" data-action="starter" data-i="${i}">${s[0]} ${s[1]}</button>`).join('')}</div>
    <button class="btn block" data-action="new-habit">+ Create custom goal</button>`;
}

function journalCard(key) {
  const j = data.journal[key] || {}, mood = j.mood || 0, tags = j.tags || [];
  return `<div class="h2" style="margin-top:14px">How are you feeling?</div>
    <div class="card">
      <div class="moods">${MOODS.map(([v, e, l]) => `<button class="mood ${mood === v ? 'sel' : ''}" data-action="mood" data-v="${v}" aria-pressed="${mood === v}" title="${l}"><span>${e}</span><small>${l}</small></button>`).join('')}</div>
      <div class="chips tags">${FEELINGS.map((f) => `<button class="chip ${tags.includes(f) ? 'on' : ''}" data-action="tag" data-t="${f}" aria-pressed="${tags.includes(f)}">${f}</button>`).join('')}</div>
      <textarea class="note" id="note" placeholder="Journal: what happened, and how did it feel? (saved automatically)">${esc(j.text || '')}</textarea>
    </div>`;
}

function todayView() {
  const key = state.viewKey, isToday = key === S.dateKey(today());
  const nav = `<div class="nav-row"><button data-action="day-prev" aria-label="Previous day">‹</button>
      <span class="label">${isToday ? 'Today' : esc(fmtShort(S.parseKey(key)))}</span>
      <button data-action="day-next" aria-label="Next day" ${isToday ? 'disabled' : ''}>›</button></div>`;
  if (!data.habits.length) return nav + emptyState() + journalCard(key);
  const doneCount = data.habits.filter((h) => S.isDone(data, key, h.id)).length;
  const pct = doneCount / data.habits.length;
  const cn = data.checkNotes[key] || {};
  const rows = data.habits.map((h) => {
    const done = S.isDone(data, key, h.id), pi = S.periodInfo(data, h, key), st = S.streaks(data, h, today()), due = dueInfo(h);
    const meta = [pi ? `${pi.count}/${pi.target} ${pi.label}` : h.category, due ? due.short : ''].filter(Boolean).join(' · ');
    const note = cn[h.id];
    return `<div class="habit ${done ? 'done' : ''}" role="button" tabindex="0" data-action="toggle" data-id="${h.id}" aria-pressed="${done}">
      <span class="emoji" style="background:${h.color}22">${esc(h.emoji)}</span>
      <span class="meta"><div class="name">${esc(h.name)}</div><div class="small muted">${esc(meta)}</div>${note ? `<div class="note-line">✎ ${esc(trunc(note, 60))}</div>` : ''}</span>
      ${st.current ? `<span class="streak">🔥 ${st.current}</span>` : ''}
      <button class="note-btn ${note ? 'has' : ''}" data-action="check-note" data-id="${h.id}" title="Note for this check-in" aria-label="Note for ${esc(h.name)}">✎</button>
      <span class="check" style="${done ? `background:${h.color}` : ''}">${done ? '✓' : ''}</span></div>`;
  }).join('');
  return `${nav}
    <div class="card ring-wrap">${ring(pct, 84, 9)}<div><b style="font-size:15px">${doneCount} of ${data.habits.length} done</b>
      <div class="muted small">${pct === 1 ? 'Perfect day! 🎉' : doneCount ? 'Keep going, you are on a roll.' : 'Tap a habit to check it off.'}</div></div></div>
    ${rows}${journalCard(key)}`;
}

function statsView() {
  if (!data.habits.length) return emptyState();
  const t = today(), { period, offset } = state;
  const range = S.periodRange(period, offset, t);
  const prog = S.rangeProgress(data, range.start, range.end, t);
  const series = S.seriesFor(data, period, range, t);
  const label = period === 'week' ? `${fmtShort(range.start)} – ${fmtShort(range.end)}` : period === 'month' ? monthLabel(range.start) : String(range.start.getFullYear());
  const scored = series.filter((s) => s.pct != null);
  const best = scored.length ? scored.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const perfect = scored.filter((s) => s.pct >= 1).length;
  const bestStreak = Math.max(0, ...data.habits.map((h) => S.streaks(data, h, t).best));
  const rows = prog.perHabit.filter((p) => p.expected > 0).sort((a, b) => b.pct - a.pct).map((p) => `
    <div class="prow"><div class="top"><span>${esc(p.habit.emoji)} ${esc(p.habit.name)}</span><b>${pctText(p.pct)}</b></div>
    <div class="bar"><i style="width:${p.pct * 100}%;background:${p.habit.color}"></i></div></div>`).join('');
  return `<div class="seg">${['week', 'month', 'year'].map((p) => `<button data-action="period" data-p="${p}" class="${p === period ? 'active' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
    <div class="nav-row"><button data-action="off-prev" aria-label="Previous">‹</button><span class="label">${esc(label)}</span><button data-action="off-next" aria-label="Next" ${offset >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="card ring-wrap">${ring(prog.pct, 96, 11)}<div class="stat-grid">
      <div class="stat"><b>${prog.checkins}</b><span class="muted small">check-ins</span></div>
      <div class="stat"><b>${perfect}</b><span class="muted small">perfect ${period === 'year' ? 'months' : 'days'}</span></div>
      <div class="stat"><b>🔥 ${bestStreak}</b><span class="muted small">best streak</span></div>
      <div class="stat"><b>${best ? pctText(best.pct) : '–'}</b><span class="muted small">top ${period === 'year' ? 'month' : 'day'}</span></div></div></div>
    <div class="h2">Completion</div><div class="card">${barChart(series)}</div>
    <div class="h2">By goal</div><div class="card">${rows || '<span class="muted">No data in this period yet.</span>'}</div>`;
}

function calendarView() {
  const t = today(), { calMode, calOffset } = state;
  const seg = `<div class="seg">${[['month', 'Month'], ['mood', 'Mood'], ['year', 'Year']].map(([m, l]) => `<button data-action="calmode" data-m="${m}" class="${calMode === m ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  if (calMode === 'year') {
    const y = t.getFullYear() + calOffset;
    return `${seg}<div class="nav-row"><button data-action="cal-prev" aria-label="Previous">‹</button><span class="label">${y}</span><button data-action="cal-next" aria-label="Next" ${calOffset >= 0 ? 'disabled' : ''}>›</button></div>
      <div class="card">${yearHeatmap(y)}${legend()}</div>`;
  }
  const first = new Date(t.getFullYear(), t.getMonth() + calOffset, 1), last = S.endOfMonth(first);
  const lead = (first.getDay() + 6) % 7, tk = S.dateKey(t), moodMode = calMode === 'mood';
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<div class="dow">${d}</div>`).join('') + '<div class="day empty"></div>'.repeat(lead);
  for (let d = first; d <= last; d = S.addDays(d, 1)) {
    const key = S.dateKey(d), future = d > t;
    const common = `${key === tk ? 'today' : ''} ${future ? 'future' : ''}`;
    const attrs = future ? 'disabled' : `data-action="goto-day" data-key="${key}"`;
    if (moodMode) {
      const m = (data.journal[key] || {}).mood || 0;
      cells += `<button class="day ${common}" ${attrs} style="${m ? `background:${MOOD_COLOR[m]};color:#fff` : ''}" title="${m ? moodName(m) : 'No mood logged'}">${d.getDate()}</button>`;
    } else {
      const sc = future ? { pct: null } : S.dayScore(data, key);
      cells += `<button class="day l${S.level(sc.pct)} ${common}" ${attrs} title="${pctText(sc.pct)}">${d.getDate()}</button>`;
    }
  }
  const nav = `<div class="nav-row"><button data-action="cal-prev" aria-label="Previous">‹</button><span class="label">${monthLabel(first)}</span><button data-action="cal-next" aria-label="Next" ${calOffset >= 0 ? 'disabled' : ''}>›</button></div>`;
  if (moodMode) {
    const mi = S.moodInsights(data, first, last, t);
    return `${seg}${nav}<div class="card"><div class="cal">${cells}</div>${moodLegend()}</div>
      <div class="card row between"><span class="muted">Average mood</span><b>${mi.avg == null ? '–' : mi.avg.toFixed(1) + ' / 5'}</b></div>`;
  }
  const mp = S.rangeProgress(data, first, last, t);
  return `${seg}${nav}<div class="card"><div class="cal">${cells}</div>${legend()}</div>
    <div class="card row between"><span class="muted">Month completion</span><b>${pctText(mp.pct)}</b></div>
    <p class="muted small" style="text-align:center">Tap a day to view or edit its check-ins.</p>`;
}

function journalView() {
  const t = today(), first = new Date(t.getFullYear(), t.getMonth() + state.jOffset, 1), last = S.endOfMonth(first);
  const ins = S.moodInsights(data, first, last, t);
  const wide = S.moodInsights(data, S.addDays(t, -89), t, t); // longer window so patterns show early in a month
  const series = [];
  for (let d = first; d <= last; d = S.addDays(d, 1)) {
    const key = S.dateKey(d);
    series.push({ label: String(d.getDate()), full: key, mood: (data.journal[key] || {}).mood || 0, future: d > t });
  }
  const keys = Object.keys(data.journal).filter((k) => k >= S.dateKey(first) && k <= S.dateKey(last) && (data.journal[k].mood || (data.journal[k].text || '').trim() || (data.journal[k].tags || []).length)).sort().reverse();
  const entries = keys.map((k) => {
    const j = data.journal[k];
    return `<button class="entry" data-action="goto-day" data-key="${k}"><div class="top"><span>${esc(fmtLong(S.parseKey(k)))}</span><span>${j.mood ? moodEmoji(j.mood) + ' ' + moodName(j.mood) : ''}</span></div>
      ${(j.tags || []).length ? `<div class="small muted" style="margin-bottom:2px">${j.tags.map(esc).join(' · ')}</div>` : ''}
      ${(j.text || '').trim() ? `<div class="txt">${esc(j.text)}</div>` : ''}</button>`;
  }).join('');
  const effects = wide.habitEffect.slice(0, 3).map((e) => `<div class="insight"><div>${esc(e.habit.emoji)} <b>${esc(e.habit.name)}</b></div>
    <div class="small muted">Mood ${e.withAvg.toFixed(1)} on days checked (${e.withN}) vs ${e.withoutAvg.toFixed(1)} when not (${e.withoutN})</div></div>`).join('');
  const wdBest = wide.byWeekday.map((w, i) => ({ ...w, i })).filter((w) => w.n >= 2).sort((a, b) => b.avg - a.avg)[0];
  return `<div class="nav-row"><button data-action="j-prev" aria-label="Previous month">‹</button><span class="label">${monthLabel(first)}</span><button data-action="j-next" aria-label="Next month" ${state.jOffset >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="card"><div class="stat-grid" style="grid-template-columns:repeat(3,1fr)">
      <div class="stat"><b>${ins.avg == null ? '–' : ins.avg.toFixed(1)}</b><span class="muted small">avg mood</span></div>
      <div class="stat"><b>${ins.n}</b><span class="muted small">days logged</span></div>
      <div class="stat"><b>${ins.tags[0] ? esc(ins.tags[0].tag) : '–'}</b><span class="muted small">top feeling</span></div></div></div>
    <div class="h2">Mood by day</div><div class="card">${moodChart(series)}${moodLegend()}</div>
    <div class="h2">What goes with better days <span style="text-transform:none;letter-spacing:0;font-weight:500">(last 90 days)</span></div>
    <div class="card">${effects || '<span class="muted">Log your mood on a few more days to see how your goals line up with it.</span>'}
      ${wdBest ? `<div class="small muted" style="margin-top:8px">Best weekday so far: ${WEEKDAYS[wdBest.i]} (${wdBest.avg.toFixed(1)})</div>` : ''}</div>
    <button class="btn block" data-action="export-open" style="margin-bottom:12px">Export month or year for AI analysis</button>
    <div class="h2">Entries</div>${entries || '<div class="card muted">No entries this month. Write one from the Today tab.</div>'}`;
}

function goalsView() {
  const t = today();
  const rows = data.habits.map((h) => {
    const st = S.streaks(data, h, t), due = dueInfo(h);
    const goal = h.goalType === 'daily' ? 'Every day' : `${h.target}× per ${h.goalType === 'weekly' ? 'week' : 'month'}`;
    return `<button class="habit" data-action="edit-habit" data-id="${h.id}">
      <span class="emoji" style="background:${h.color}22">${esc(h.emoji)}</span>
      <span class="meta"><div class="name">${esc(h.name)}</div><div class="small muted">${esc(goal)} · ${esc(h.category)}</div>
        ${due ? `<div class="small muted">🎯 ${esc(due.long)}</div>` : ''}${(h.notes || '').trim() ? `<div class="note-line">${esc(trunc(h.notes.trim(), 70))}</div>` : ''}</span>
      <span class="streak">🔥 ${st.current} · best ${st.best}</span></button>`;
  }).join('');
  return `${rows}${data.habits.length ? '' : emptyState()}<button class="btn block" style="margin-top:6px" data-action="new-habit">+ New goal</button>`;
}

function render() {
  header();
  const v = { today: todayView, stats: statsView, calendar: calendarView, journal: journalView, goals: goalsView }[state.tab];
  const scroll = $('view').scrollTop;
  $('view').innerHTML = v();
  $('view').scrollTop = scroll;
}

// ---------- modals ----------
function openModal(html) { $('modal').innerHTML = `<div class="sheet">${html}</div>`; $('modal').classList.remove('hidden'); }
function closeModal() { $('modal').classList.add('hidden'); $('modal').innerHTML = ''; }
function toast(msg) { const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; document.body.appendChild(el); setTimeout(() => el.remove(), 2200); }

let draft = null;
function habitForm() {
  const h = draft;
  openModal(`<h3>${h.id ? 'Edit goal' : 'New goal'}</h3>
    <div class="field"><label for="f-name">Name</label><input type="text" id="f-name" maxlength="60" value="${esc(h.name)}" placeholder="e.g. Practice guitar"></div>
    <div class="field"><label for="f-emoji">Emoji</label><input type="text" id="f-emoji" maxlength="4" value="${esc(h.emoji)}"></div>
    <div class="field"><label>Color</label><div class="swatches">${COLORS.map((c) => `<button class="swatch ${c === h.color ? 'sel' : ''}" data-action="pick-color" data-c="${c}" aria-label="Color ${c}" style="background:${c}"></button>`).join('')}</div></div>
    <div class="field"><label for="f-cat">Category</label><select id="f-cat">${CATEGORIES.map((c) => `<option ${c === h.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div class="field"><label for="f-type">Goal</label><select id="f-type"><option value="daily" ${h.goalType === 'daily' ? 'selected' : ''}>Every day</option><option value="weekly" ${h.goalType === 'weekly' ? 'selected' : ''}>Times per week</option><option value="monthly" ${h.goalType === 'monthly' ? 'selected' : ''}>Times per month</option></select></div>
    <div class="field" id="f-target-wrap" style="${h.goalType === 'daily' ? 'display:none' : ''}"><label for="f-target">Target</label><input type="number" id="f-target" min="1" max="31" value="${h.target}"></div>
    <div class="field"><label for="f-due">Target date (optional)</label><input type="date" id="f-due" value="${esc(h.targetDate || '')}"></div>
    <div class="field"><label for="f-notes">Notes</label><textarea id="f-notes" class="note" style="height:76px" placeholder="Why this goal matters, plans, resources…">${esc(h.notes || '')}</textarea></div>
    <div class="row" style="margin-top:16px"><button class="btn ghost" style="flex:1" data-action="close">Cancel</button><button class="btn" style="flex:1" data-action="save-habit">Save</button></div>
    ${h.id ? '<button class="btn danger block" style="margin-top:8px" data-action="delete-habit">Delete goal and its history</button>' : ''}`);
  $('f-type').addEventListener('change', (e) => { $('f-target-wrap').style.display = e.target.value === 'daily' ? 'none' : ''; });
}

function readDraft() {
  draft.name = $('f-name').value; draft.emoji = $('f-emoji').value || '⭐'; draft.category = $('f-cat').value;
  draft.goalType = $('f-type').value; draft.target = parseInt($('f-target').value, 10) || 1;
  draft.targetDate = $('f-due').value || ''; draft.notes = $('f-notes').value;
}

let noteCtx = null;
function checkNoteForm(id) {
  const h = data.habits.find((x) => x.id === id);
  if (!h) return;
  noteCtx = { key: state.viewKey, id };
  const existing = (data.checkNotes[state.viewKey] || {})[id] || '';
  openModal(`<h3>${esc(h.emoji)} ${esc(h.name)}</h3>
    <div class="muted small" style="margin-bottom:10px">${esc(fmtLong(S.parseKey(state.viewKey)))}</div>
    ${(h.notes || '').trim() ? `<div class="small muted" style="margin-bottom:10px">Goal notes: ${esc(trunc(h.notes.trim(), 160))}</div>` : ''}
    <div class="field"><label for="cn-text">Note for this check-in</label><textarea id="cn-text" class="note" style="height:110px" placeholder="What did you do? How did it go?">${esc(existing)}</textarea></div>
    <div class="row" style="margin-top:12px"><button class="btn ghost" style="flex:1" data-action="close">Cancel</button><button class="btn" style="flex:1" data-action="save-check-note">Save</button></div>`);
  $('cn-text').focus();
}

function settingsForm() {
  const s = data.settings;
  openModal(`<h3>Settings</h3>
    <div class="toggle-row"><span>Daily reminder</span><button class="switch ${s.reminderEnabled ? 'on' : ''}" data-action="set-reminder" role="switch" aria-checked="${!!s.reminderEnabled}" aria-label="Daily reminder"></button></div>
    <div class="toggle-row"><label for="s-time">Reminder time</label><input type="time" id="s-time" value="${esc(s.reminderTime || '20:00')}" style="background:var(--panel);border:0;border-radius:8px;padding:6px 8px"></div>
    <div class="toggle-row"><span>Launch at login</span><button class="switch ${s.launchAtLogin ? 'on' : ''}" data-action="set-login" role="switch" aria-checked="${!!s.launchAtLogin}" aria-label="Launch at login"></button></div>
    <button class="btn block" style="margin-top:16px" data-action="export-open">Export report (month or year)</button>
    <div class="row" style="margin-top:8px"><button class="btn ghost" style="flex:1" data-action="export">Full backup</button><button class="btn ghost" style="flex:1" data-action="import">Restore backup</button></div>
    <div class="row" style="margin-top:8px"><button class="btn ghost" style="flex:1" data-action="close">Done</button><button class="btn danger" style="flex:1" data-action="quit">Quit HabitBar</button></div>`);
  $('s-time').addEventListener('change', (e) => window.api.setSettings({ reminderTime: e.target.value || '20:00' }));
}

function exportLabel() {
  const r = S.periodRange(exp.period, exp.offset, today());
  return exp.period === 'month' ? monthLabel(r.start) : String(r.start.getFullYear());
}
function exportForm() {
  openModal(`<h3>Export report</h3>
    <div class="seg"><button data-action="exp-period" data-p="month" class="${exp.period === 'month' ? 'active' : ''}">Month</button><button data-action="exp-period" data-p="year" class="${exp.period === 'year' ? 'active' : ''}">Year</button></div>
    <div class="nav-row"><button data-action="exp-prev" aria-label="Earlier">‹</button><span class="label">${esc(exportLabel())}</span><button data-action="exp-next" aria-label="Later" ${exp.offset >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="field"><label for="exp-format">Format</label><select id="exp-format"><option value="md" ${exp.format === 'md' ? 'selected' : ''}>AI-ready report (Markdown)</option><option value="csv" ${exp.format === 'csv' ? 'selected' : ''}>Spreadsheet (CSV)</option></select></div>
    <p class="muted small" style="margin-bottom:12px">Includes goals, check-ins, streaks, mood, feelings, goal notes and your journal for this ${exp.period}. To analyze it, attach the file in a Claude chat and ask: “What patterns do you see between my habits and my mood?”</p>
    <div class="row"><button class="btn ghost" style="flex:1" data-action="close">Cancel</button><button class="btn" style="flex:1" data-action="exp-save">Save file</button></div>
    ${exp.format === 'md' ? '<button class="btn ghost block" style="margin-top:8px" data-action="exp-copy">Copy report text instead</button>' : ''}
    <p class="small muted" style="margin-top:12px">This file contains your private journal. Only share it with services you trust.</p>`);
}

// ---------- events ----------
function journalPayload(over) {
  const key = state.viewKey, cur = data.journal[key] || {}, ta = $('note');
  return { key, mood: over.mood !== undefined ? over.mood : cur.mood || 0, tags: over.tags || cur.tags || [], text: ta ? ta.value : cur.text || '' };
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const set = (patch) => { Object.assign(state, patch); render(); };
  switch (a) {
    case 'tab': set({ tab: el.dataset.tab }); break;
    case 'toggle': await window.api.toggle(state.viewKey, el.dataset.id); break;
    case 'day-prev': set({ viewKey: S.dateKey(S.addDays(S.parseKey(state.viewKey), -1)) }); break;
    case 'day-next': set({ viewKey: S.dateKey(S.addDays(S.parseKey(state.viewKey), 1)) }); break;
    case 'goto-day': set({ tab: 'today', viewKey: el.dataset.key }); break;
    case 'period': set({ period: el.dataset.p, offset: 0 }); break;
    case 'off-prev': set({ offset: state.offset - 1 }); break;
    case 'off-next': set({ offset: Math.min(0, state.offset + 1) }); break;
    case 'calmode': set({ calMode: el.dataset.m, calOffset: 0 }); break;
    case 'cal-prev': set({ calOffset: state.calOffset - 1 }); break;
    case 'cal-next': set({ calOffset: Math.min(0, state.calOffset + 1) }); break;
    case 'j-prev': set({ jOffset: state.jOffset - 1 }); break;
    case 'j-next': set({ jOffset: Math.min(0, state.jOffset + 1) }); break;
    case 'mood': { const v = +el.dataset.v, cur = (data.journal[state.viewKey] || {}).mood || 0; await window.api.setJournal(journalPayload({ mood: cur === v ? 0 : v })); break; }
    case 'tag': {
      const tags = ((data.journal[state.viewKey] || {}).tags || []).slice(), t = el.dataset.t, i = tags.indexOf(t);
      if (i >= 0) tags.splice(i, 1); else tags.push(t);
      await window.api.setJournal(journalPayload({ tags }));
      break;
    }
    case 'check-note': checkNoteForm(el.dataset.id); break;
    case 'save-check-note': await window.api.setCheckNote(noteCtx.key, noteCtx.id, $('cn-text').value); closeModal(); break;
    case 'starter': { const s = STARTERS[+el.dataset.i]; await window.api.saveHabit({ emoji: s[0], name: s[1], category: s[2], color: s[3], goalType: 'daily', target: 1 }); break; }
    case 'new-habit': draft = { name: '', emoji: '⭐', color: COLORS[0], category: 'Other', goalType: 'daily', target: 3, targetDate: '', notes: '' }; habitForm(); break;
    case 'edit-habit': draft = { ...data.habits.find((h) => h.id === el.dataset.id) }; habitForm(); break;
    case 'pick-color': readDraft(); draft.color = el.dataset.c; habitForm(); break;
    case 'save-habit': readDraft(); if (!draft.name.trim()) { toast('Give your goal a name'); break; } await window.api.saveHabit(draft); closeModal(); break;
    case 'delete-habit': if (confirm(`Delete "${draft.name}" and all its history?`)) { await window.api.deleteHabit(draft.id); closeModal(); } break;
    case 'close': closeModal(); break;
    case 'settings': settingsForm(); break;
    case 'set-reminder': await window.api.setSettings({ reminderEnabled: !data.settings.reminderEnabled }); settingsForm(); break;
    case 'set-login': await window.api.setSettings({ launchAtLogin: !data.settings.launchAtLogin }); settingsForm(); break;
    case 'export-open': exportForm(); break;
    case 'exp-period': exp.period = el.dataset.p; exp.offset = 0; exportForm(); break;
    case 'exp-prev': exp.offset -= 1; exportForm(); break;
    case 'exp-next': exp.offset = Math.min(0, exp.offset + 1); exportForm(); break;
    case 'exp-save': { const r = await window.api.exportReport({ ...exp }); if (r.ok) { toast('Report saved'); closeModal(); } break; }
    case 'exp-copy': { const r = await window.api.copyReport({ ...exp }); toast(r.ok ? 'Report copied. Paste it into a chat.' : 'Could not copy'); break; }
    case 'export': { const r = await window.api.exportData(); if (r.ok) toast('Backup saved'); break; }
    case 'import': { const r = await window.api.importData(); toast(r.ok ? 'Backup restored' : r.error || 'Import cancelled'); if (r.ok) closeModal(); break; }
    case 'quit': window.api.quit(); break;
  }
});

let noteTimer;
document.addEventListener('input', (e) => {
  if (e.target.id !== 'note') return;
  clearTimeout(noteTimer);
  const payload = journalPayload({});
  noteTimer = setTimeout(() => window.api.setJournal(payload), 500);
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'exp-format') { exp.format = e.target.value; exportForm(); }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[role="button"][data-action]')) { e.preventDefault(); e.target.click(); }
});

function applyData(s) {
  data = s;
  const rolled = S.dateKey(today());
  if (state.viewKey > rolled) state.viewKey = rolled;
  // Don't re-render under the user's cursor while they type a journal entry.
  const typing = document.activeElement && document.activeElement.id === 'note';
  if (!typing) render();
}

window.api.onChange((s) => { if (state.tab !== 'today') state.viewKey = S.dateKey(today()); applyData(s); });
window.api.get().then(applyData);
