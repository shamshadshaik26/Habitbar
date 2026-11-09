// Builds the exportable month/year report (Markdown for AI analysis, or CSV for spreadsheets).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stats'));
  else root.Report = factory(root.Stats);
})(typeof self !== 'undefined' ? self : this, function (S) {
  const MOOD_LABEL = { 1: 'Rough', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' };
  const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const pad = (n) => String(n).padStart(2, '0');
  const pct = (p) => (p == null ? 'n/a' : Math.round(p * 100) + '%');
  const num = (x) => (x == null ? 'n/a' : (Math.round(x * 10) / 10).toFixed(1));
  const cell = (s) => String(s == null ? '' : s).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
  const quote = (t) => String(t).split(/\r?\n/).map((l) => '  > ' + l).join('\n');
  const goalLabel = (h) => (h.goalType === 'daily' ? 'every day' : `${h.target}x per ${h.goalType === 'weekly' ? 'week' : 'month'}`);

  function rangeLabel(period, r) {
    return period === 'month' ? r.start.toLocaleDateString('en', { month: 'long', year: 'numeric' }) : String(r.start.getFullYear());
  }

  function dueText(h, today) {
    if (!h.targetDate) return '';
    const n = S.diffDays(today, S.parseKey(h.targetDate));
    return `${h.targetDate} (${n > 0 ? n + ' days left' : n === 0 ? 'due today' : 'overdue by ' + -n + ' days'})`;
  }

  // One record per day from the start of the period up to today.
  function dayRows(store, r, today) {
    const rows = [];
    const last = new Date(Math.min(r.end, today));
    for (let d = r.start; d <= last; d = S.addDays(d, 1)) {
      const key = S.dateKey(d), j = (store.journal || {})[key] || {};
      const done = store.habits.filter((h) => S.isDone(store, key, h.id));
      const missed = store.habits.filter((h) => h.goalType === 'daily' && h.createdAt <= key && !S.isDone(store, key, h.id));
      const cn = (store.checkNotes || {})[key] || {};
      const notes = store.habits.filter((h) => cn[h.id]).map((h) => ({ habit: h, text: cn[h.id] }));
      rows.push({ key, wd: WD[(d.getDay() + 6) % 7], mood: j.mood || 0, tags: j.tags || [], text: j.text || '', done, missed, notes });
    }
    return rows;
  }

  function buildMarkdown(store, period, offset, today) {
    const r = S.periodRange(period, offset, today);
    const label = rangeLabel(period, r);
    const prog = S.rangeProgress(store, r.start, r.end, today);
    const ins = S.moodInsights(store, r.start, r.end, today);
    const rows = dayRows(store, r, today);
    const endShown = S.dateKey(new Date(Math.min(r.end, today)));
    const L = [];
    L.push(`# HabitBar report: ${label}`, '');
    L.push(`Period covered: ${S.dateKey(r.start)} to ${endShown}. Generated on ${S.dateKey(today)}. Days after today are not included.`, '');
    L.push('> About this file: it is an export from the HabitBar habit tracker, meant to be read by the owner or shared with an AI assistant for reflection. Mood is rated 1 (Rough) to 5 (Great). Goals are daily, weekly or monthly targets. It contains private journal text.', '');

    L.push('## Summary', '');
    L.push(`- Overall completion: ${pct(prog.pct)} (${prog.done} of ${prog.expected} expected check-ins)`);
    L.push(`- Total check-ins: ${prog.checkins}`);
    const withEntry = rows.filter((x) => x.mood || x.text.trim()).length;
    L.push(`- Days with a mood or journal entry: ${withEntry} of ${rows.length}`);
    L.push(`- Average mood: ${ins.avg == null ? 'n/a (no mood logged)' : num(ins.avg) + ' / 5 across ' + ins.n + ' days'}`, '');

    L.push('## Goals', '');
    if (!store.habits.length) L.push('No goals yet.', '');
    else {
      L.push('| Goal | Category | Target | Check-ins | Completion | Current streak | Best streak | Target date |');
      L.push('|---|---|---|---|---|---|---|---|');
      prog.perHabit.forEach((p) => {
        const h = p.habit, st = S.streaks(store, h, today);
        L.push(`| ${cell(h.emoji + ' ' + h.name)} | ${cell(h.category)} | ${goalLabel(h)} | ${p.count || 0} | ${pct(p.pct)} | ${st.current} | ${st.best} | ${cell(dueText(h, today)) || '-'} |`);
      });
      L.push('', 'Streaks are as of the generation date. Weekly and monthly goals count streaks in weeks or months.', '');
      const withNotes = store.habits.filter((h) => (h.notes || '').trim());
      if (withNotes.length) {
        L.push('### Notes on goals', '');
        withNotes.forEach((h) => { L.push(`- **${h.name}**:`); L.push(quote(h.notes)); });
        L.push('');
      }
    }

    L.push('## Mood', '');
    if (!ins.n) L.push('No mood was logged in this period.', '');
    else {
      L.push('| Mood | Days |', '|---|---|');
      ins.dist.forEach((c, i) => L.push(`| ${i + 1} ${MOOD_LABEL[i + 1]} | ${c} |`));
      L.push('');
      const wdRows = ins.byWeekday.map((w, i) => (w.n ? `${WD[i]} ${num(w.avg)} (${w.n})` : null)).filter(Boolean);
      if (wdRows.length) L.push(`Average mood by weekday (days logged): ${wdRows.join(', ')}`, '');
      if (ins.tags.length) L.push(`Feelings tagged most often: ${ins.tags.slice(0, 8).map((t) => `${t.tag} (${t.count})`).join(', ')}`, '');
      if (ins.habitEffect.length) {
        L.push('Mood on days a goal was checked versus not (needs 3 or more days each way; this shows association, not cause):', '');
        ins.habitEffect.forEach((e) => L.push(`- ${e.habit.name}: ${num(e.withAvg)} when checked (${e.withN} days), ${num(e.withoutAvg)} when not (${e.withoutN} days)`));
        L.push('');
      }
    }

    if (period === 'year') {
      L.push('## Monthly breakdown', '', '| Month | Completion | Check-ins | Days with mood | Average mood |', '|---|---|---|---|---|');
      for (let m = 0; m < 12; m++) {
        const s = new Date(r.start.getFullYear(), m, 1);
        if (s > today) break;
        const e = S.endOfMonth(s), p = S.rangeProgress(store, s, e, today), mi = S.moodInsights(store, s, e, today);
        L.push(`| ${s.toLocaleString('en', { month: 'long' })} | ${pct(p.pct)} | ${p.checkins} | ${mi.n} | ${num(mi.avg)} |`);
      }
      L.push('');
    }

    L.push('## Daily log', '');
    const active = rows.filter((x) => x.done.length || x.mood || x.text.trim() || x.notes.length);
    if (!active.length) L.push('No activity recorded in this period.', '');
    active.forEach((x) => {
      L.push(`### ${x.key} (${x.wd})`);
      if (x.mood) L.push(`- Mood: ${x.mood}/5 (${MOOD_LABEL[x.mood]})${x.tags.length ? '. Feelings: ' + x.tags.join(', ') : ''}`);
      else if (x.tags.length) L.push(`- Feelings: ${x.tags.join(', ')}`);
      L.push(`- Completed: ${x.done.length ? x.done.map((h) => h.name).join('; ') : 'nothing'}`);
      if (x.missed.length) L.push(`- Daily goals not done: ${x.missed.map((h) => h.name).join('; ')}`);
      x.notes.forEach((n) => { L.push(`- Note on ${n.habit.name}:`); L.push(quote(n.text)); });
      if (x.text.trim()) { L.push('- Journal:'); L.push(quote(x.text.trim())); }
      L.push('');
    });
    return { filename: `habitbar-report-${period === 'month' ? r.start.getFullYear() + '-' + pad(r.start.getMonth() + 1) : r.start.getFullYear()}.md`, content: L.join('\n'), label };
  }

  // Guards against spreadsheet formula injection as well as quoting.
  const csvCell = (v) => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  function buildCsv(store, period, offset, today) {
    const r = S.periodRange(period, offset, today);
    const rows = dayRows(store, r, today);
    const head = ['date', 'weekday', 'mood', 'mood_label', 'feelings', 'goals_completed', 'goals_completed_count']
      .concat(store.habits.map((h) => h.name + ' (1=done)'), ['journal', 'checkin_notes']);
    const out = [head.map(csvCell).join(',')];
    rows.forEach((x) => {
      const doneIds = new Set(x.done.map((h) => h.id));
      const line = [x.key, x.wd, x.mood || '', x.mood ? MOOD_LABEL[x.mood] : '', x.tags.join('; '), x.done.map((h) => h.name).join('; '), x.done.length]
        .concat(store.habits.map((h) => (h.createdAt > x.key && !doneIds.has(h.id) ? '' : doneIds.has(h.id) ? 1 : 0)),
          [x.text, x.notes.map((n) => n.habit.name + ': ' + n.text).join(' | ')]);
      out.push(line.map(csvCell).join(','));
    });
    return { filename: `habitbar-${period === 'month' ? r.start.getFullYear() + '-' + pad(r.start.getMonth() + 1) : r.start.getFullYear()}.csv`, content: out.join('\n') + '\n', label: rangeLabel(period, r) };
  }

  function build(store, period, offset, today, format) {
    return format === 'csv' ? buildCsv(store, period, offset, today) : buildMarkdown(store, period, offset, today);
  }

  return { build, buildMarkdown, buildCsv };
});
