// Pure date + statistics helpers. Used by both the main process and the renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Stats = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const pad = (n) => String(n).padStart(2, '0');
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  const startOfWeek = (d) => addDays(d, -((d.getDay() + 6) % 7)); // Monday
  const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const diffDays = (a, b) =>
    Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);

  const isDone = (store, key, id) => (store.logs[key] || []).includes(id);
  const targetOf = (h) => (h.goalType === 'daily' ? 1 : Math.max(1, h.target || 1));

  function countIn(store, id, start, end) {
    let c = 0;
    for (let d = start; d <= end; d = addDays(d, 1)) if (isDone(store, dateKey(d), id)) c++;
    return c;
  }

  // Progress of every habit between start and end (inclusive), never counting the future.
  function rangeProgress(store, start, end, today) {
    const perHabit = store.habits.map((h) => {
      const s = new Date(Math.max(start, parseKey(h.createdAt)));
      const e = new Date(Math.min(end, today));
      if (s > e) return { habit: h, done: 0, expected: 0, count: 0, pct: null };
      const days = diffDays(s, e) + 1;
      const count = countIn(store, h.id, s, e);
      let expected;
      if (h.goalType === 'weekly') expected = Math.max(1, Math.ceil((targetOf(h) * days) / 7));
      else if (h.goalType === 'monthly') expected = Math.max(1, Math.ceil((targetOf(h) * days) / 30));
      else expected = days;
      const done = Math.min(count, expected);
      return { habit: h, done, expected, count, pct: done / expected };
    });
    const done = perHabit.reduce((a, p) => a + p.done, 0);
    const expected = perHabit.reduce((a, p) => a + p.expected, 0);
    const checkins = perHabit.reduce((a, p) => a + p.count, 0);
    return { perHabit, done, expected, checkins, pct: expected ? done / expected : null };
  }

  // One day's completion: daily habits are always expected; other goal types count only when checked.
  function dayScore(store, key) {
    let total = 0, done = 0;
    for (const h of store.habits) {
      if (h.createdAt > key) continue;
      const checked = isDone(store, key, h.id);
      if (h.goalType === 'daily' || checked) total++;
      if (checked) done++;
    }
    return { key, done, total, pct: total ? done / total : null };
  }

  function streaks(store, habit, today) {
    const target = targetOf(habit);
    const created = parseKey(habit.createdAt);
    const met = [];
    if (habit.goalType === 'weekly') {
      for (let ws = startOfWeek(created); ws <= today; ws = addDays(ws, 7)) met.push(countIn(store, habit.id, ws, addDays(ws, 6)) >= target);
    } else if (habit.goalType === 'monthly') {
      for (let ms = startOfMonth(created); ms <= today; ms = new Date(ms.getFullYear(), ms.getMonth() + 1, 1))
        met.push(countIn(store, habit.id, ms, endOfMonth(ms)) >= target);
    } else {
      for (let d = created; d <= today; d = addDays(d, 1)) met.push(isDone(store, dateKey(d), habit.id));
    }
    if (!met.length) return { current: 0, best: 0 };
    // The period in progress should not break a streak just because it is not finished yet.
    const closed = met[met.length - 1] ? met : met.slice(0, -1);
    let best = 0, run = 0;
    for (const m of closed) { run = m ? run + 1 : 0; best = Math.max(best, run); }
    return { current: run, best };
  }

  function periodInfo(store, habit, key) {
    if (habit.goalType === 'daily') return null;
    const d = parseKey(key);
    if (habit.goalType === 'weekly') {
      const s = startOfWeek(d);
      return { count: countIn(store, habit.id, s, addDays(s, 6)), target: targetOf(habit), label: 'this week' };
    }
    return { count: countIn(store, habit.id, startOfMonth(d), endOfMonth(d)), target: targetOf(habit), label: 'this month' };
  }

  const level = (pct) => (pct == null || pct <= 0 ? 0 : pct < 0.34 ? 1 : pct < 0.67 ? 2 : pct < 1 ? 3 : 4);

  function periodRange(period, offset, today) {
    if (period === 'week') {
      const s = addDays(startOfWeek(today), offset * 7);
      return { start: s, end: addDays(s, 6) };
    }
    if (period === 'month') {
      const s = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      return { start: s, end: endOfMonth(s) };
    }
    const y = today.getFullYear() + offset;
    return { start: new Date(y, 0, 1), end: new Date(y, 11, 31) };
  }

  // Bars for the dashboard chart: days for week/month, months for year.
  function seriesFor(store, period, range, today) {
    const out = [];
    if (period === 'year') {
      for (let m = 0; m < 12; m++) {
        const s = new Date(range.start.getFullYear(), m, 1);
        out.push({ label: s.toLocaleString('en', { month: 'short' }).slice(0, 1), full: s.toLocaleString('en', { month: 'long' }), pct: rangeProgress(store, s, endOfMonth(s), today).pct, future: s > today });
      }
    } else {
      for (let d = range.start; d <= range.end; d = addDays(d, 1)) {
        out.push({ label: period === 'week' ? d.toLocaleString('en', { weekday: 'short' }).slice(0, 1) : String(d.getDate()), full: dateKey(d), pct: d > today ? null : dayScore(store, dateKey(d)).pct, future: d > today });
      }
    }
    return out;
  }

  // Mood (1 to 5) summaries from journal entries: average, spread, weekdays, feelings, and which goals go with better days.
  function moodInsights(store, start, end, today) {
    const journal = store.journal || {};
    const last = new Date(Math.min(end, today));
    const entries = [];
    for (let d = start; d <= last; d = addDays(d, 1)) {
      const key = dateKey(d), j = journal[key];
      if (j && j.mood) entries.push({ key, date: d, mood: j.mood, tags: j.tags || [] });
    }
    const n = entries.length;
    const avg = n ? entries.reduce((a, e) => a + e.mood, 0) / n : null;
    const dist = [0, 0, 0, 0, 0];
    entries.forEach((e) => { dist[e.mood - 1]++; });
    const wd = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }));
    entries.forEach((e) => { const i = (e.date.getDay() + 6) % 7; wd[i].sum += e.mood; wd[i].n++; });
    const byWeekday = wd.map((w) => ({ n: w.n, avg: w.n ? w.sum / w.n : null }));
    const tagMap = {};
    entries.forEach((e) => e.tags.forEach((t) => { tagMap[t] = (tagMap[t] || 0) + 1; }));
    const tags = Object.keys(tagMap).map((tag) => ({ tag, count: tagMap[tag] })).sort((a, b) => b.count - a.count);
    const habitEffect = [];
    store.habits.forEach((h) => {
      let ws = 0, wn = 0, os = 0, on = 0;
      entries.forEach((e) => {
        if (e.key < h.createdAt) return;
        if (isDone(store, e.key, h.id)) { ws += e.mood; wn++; } else { os += e.mood; on++; }
      });
      if (wn >= 3 && on >= 3) habitEffect.push({ habit: h, withAvg: ws / wn, withoutAvg: os / on, withN: wn, withoutN: on, diff: ws / wn - os / on });
    });
    habitEffect.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    return { entries, n, avg, dist, byWeekday, tags, habitEffect };
  }

  return { dateKey, parseKey, addDays, startOfWeek, startOfMonth, endOfMonth, diffDays, isDone, countIn, rangeProgress, dayScore, streaks, periodInfo, level, periodRange, seriesFor, moodInsights };
});
