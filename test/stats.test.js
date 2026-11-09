const assert = require('assert');
const S = require('../src/stats');

const d = (k) => S.parseKey(k);
const mk = (habits, logs) => ({ habits, logs, notes: {} });
const daily = (id, createdAt) => ({ id, goalType: 'daily', target: 1, createdAt });
const weekly = (id, target, createdAt) => ({ id, goalType: 'weekly', target, createdAt });

// Monday 2026-11-09 is "today"; week is Mon 9 .. Sun 15.
const today = d('2026-11-09');
assert.strictEqual(S.dateKey(S.startOfWeek(d('2026-11-15'))), '2026-11-09');
assert.strictEqual(S.dateKey(S.startOfWeek(d('2026-11-09'))), '2026-11-09');

// Daily habit: 7-day range, 5 of 7 days done.
let store = mk([daily('a', '2026-11-02')], {
  '2026-11-02': ['a'], '2026-11-03': ['a'], '2026-11-04': ['a'], '2026-11-05': ['a'], '2026-11-06': ['a'],
});
let p = S.rangeProgress(store, d('2026-11-02'), d('2026-11-08'), today);
assert.strictEqual(p.done, 5);
assert.strictEqual(p.expected, 7);
assert.ok(Math.abs(p.pct - 5 / 7) < 1e-9);

// Future days are never expected.
p = S.rangeProgress(store, d('2026-11-09'), d('2026-11-15'), today);
assert.strictEqual(p.expected, 1);

// Habit created later only counts from its start date.
store = mk([daily('b', '2026-11-05')], { '2026-11-05': ['b'] });
p = S.rangeProgress(store, d('2026-11-02'), d('2026-11-08'), today);
assert.strictEqual(p.expected, 4);
assert.strictEqual(p.done, 1);

// Weekly goal of 3 over a full week, done 2 -> 2/3; done 5 is capped at 3/3.
store = mk([weekly('w', 3, '2026-11-02')], { '2026-11-02': ['w'], '2026-11-04': ['w'] });
p = S.rangeProgress(store, d('2026-11-02'), d('2026-11-08'), today);
assert.strictEqual(p.expected, 3);
assert.strictEqual(p.done, 2);
store.logs['2026-11-05'] = ['w']; store.logs['2026-11-06'] = ['w']; store.logs['2026-11-07'] = ['w'];
p = S.rangeProgress(store, d('2026-11-02'), d('2026-11-08'), today);
assert.strictEqual(p.done, 3);

// Streaks: done Nov 5,6,7,8 (4 days) and today not done yet -> current 4 (today is still open).
store = mk([daily('s', '2026-11-01')], { '2026-11-05': ['s'], '2026-11-06': ['s'], '2026-11-07': ['s'], '2026-11-08': ['s'], '2026-11-01': ['s'], '2026-11-02': ['s'] });
let st = S.streaks(store, store.habits[0], today);
assert.deepStrictEqual(st, { current: 4, best: 4 });
// Checking today extends it.
store.logs['2026-11-09'] = ['s'];
st = S.streaks(store, store.habits[0], today);
assert.strictEqual(st.current, 5);
// A missed day yesterday breaks it (today not done).
delete store.logs['2026-11-08']; delete store.logs['2026-11-09'];
st = S.streaks(store, store.habits[0], today);
assert.strictEqual(st.current, 0);
assert.strictEqual(st.best, 3);

// Weekly streak: met target in previous two weeks, current week still open.
store = mk([weekly('k', 2, '2026-10-19')], {
  '2026-10-19': ['k'], '2026-10-21': ['k'], // week of Oct 19
  '2026-10-26': ['k'], '2026-10-28': ['k'], // week of Oct 26
  '2026-11-02': ['k'], // week of Nov 2: only 1 -> broken
});
st = S.streaks(store, store.habits[0], today);
assert.deepStrictEqual(st, { current: 0, best: 2 });

// Day score: daily habits are expected, optional goals only count when checked.
store = mk([daily('x', '2026-11-01'), weekly('y', 3, '2026-11-01')], { '2026-11-03': ['x'] });
assert.deepStrictEqual(S.dayScore(store, '2026-11-03'), { key: '2026-11-03', done: 1, total: 1, pct: 1 });
assert.strictEqual(S.dayScore(store, '2026-11-04').pct, 0);
assert.strictEqual(S.dayScore(mk([], {}), '2026-11-04').pct, null);

// Levels and ranges.
assert.deepStrictEqual([null, 0, 0.2, 0.5, 0.9, 1].map(S.level), [0, 0, 1, 2, 3, 4]);
let r = S.periodRange('week', 0, today);
assert.strictEqual(S.dateKey(r.start), '2026-11-09');
assert.strictEqual(S.dateKey(r.end), '2026-11-15');
r = S.periodRange('month', -1, today);
assert.strictEqual(S.dateKey(r.start), '2026-10-01');
assert.strictEqual(S.dateKey(r.end), '2026-10-31');
r = S.periodRange('year', 0, today);
assert.strictEqual(S.dateKey(r.end), '2026-12-31');
assert.strictEqual(S.seriesFor(mk([], {}), 'year', r, today).length, 12);
assert.strictEqual(S.seriesFor(mk([], {}), 'week', S.periodRange('week', 0, today), today).length, 7);

console.log('All stats tests passed');
