const assert = require('assert');
const S = require('../src/stats');
const Report = require('../src/report');

const d = (k) => S.parseKey(k);
const today = d('2026-11-09');

const store = {
  habits: [
    { id: 'a', name: 'Read', emoji: '📚', category: 'Learning', goalType: 'daily', target: 1, createdAt: '2026-11-01', notes: 'Finish the novel', targetDate: '2026-12-31', color: '#f59e0b' },
    { id: 'b', name: 'Guitar', emoji: '🎸', category: 'Creative', goalType: 'weekly', target: 3, createdAt: '2026-11-01', notes: '', targetDate: '', color: '#ec4899' },
  ],
  logs: {
    '2026-11-01': ['a'], '2026-11-02': ['a', 'b'], '2026-11-03': ['a'], '2026-11-04': ['a', 'b'], '2026-11-05': ['b'], '2026-11-06': ['a'], '2026-11-07': ['a'],
  },
  journal: {
    '2026-11-01': { mood: 4, tags: ['calm'], text: 'Good start.\nSecond line.' },
    '2026-11-02': { mood: 5, tags: ['happy', 'motivated'], text: '' },
    '2026-11-03': { mood: 3, tags: [], text: '=HYPERLINK("http://x")' },
    '2026-11-04': { mood: 5, tags: ['calm'], text: '' },
    '2026-11-05': { mood: 2, tags: ['tired'], text: 'Skipped reading | felt flat' },
    '2026-11-06': { mood: 4, tags: [], text: '' },
  },
  checkNotes: { '2026-11-02': { b: 'Learned a new chord' } },
  settings: {},
};

// Mood insights: Read checked on 6 of the 6 logged mood days except Nov 5.
const ins = S.moodInsights(store, d('2026-11-01'), d('2026-11-30'), today);
assert.strictEqual(ins.n, 6);
assert.ok(Math.abs(ins.avg - 23 / 6) < 1e-9);
assert.deepStrictEqual(ins.dist, [0, 1, 1, 2, 2]);
const read = ins.habitEffect.find((e) => e.habit.id === 'a');
assert.strictEqual(read, undefined, 'needs 3+ days on both sides, Read was missed on only 1 day');
assert.strictEqual(ins.tags[0].tag, 'calm');
assert.strictEqual(S.moodInsights(store, d('2026-12-01'), d('2026-12-31'), today).n, 0);

// Markdown, month.
const md = Report.build(store, 'month', 0, today, 'md');
assert.strictEqual(md.filename, 'habitbar-report-2026-11.md');
assert.ok(md.content.includes('# HabitBar report: November 2026'));
assert.ok(md.content.includes('Average mood: 3.8 / 5 across 6 days'));
assert.ok(md.content.includes('Finish the novel'));
assert.ok(md.content.includes('2026-12-31 (52 days left)'));
assert.ok(md.content.includes('Learned a new chord'));
assert.ok(md.content.includes('Skipped reading \\| felt flat') === false, 'journal text is not table-escaped');
assert.ok(md.content.includes('### 2026-11-02 (Mon)'));
assert.ok(!md.content.includes('### 2026-11-10'), 'future days excluded');
assert.ok(!md.content.includes('Monthly breakdown'));

// Markdown, year has a monthly table.
const yr = Report.build(store, 'year', 0, today, 'md');
assert.strictEqual(yr.filename, 'habitbar-report-2026.md');
assert.ok(yr.content.includes('## Monthly breakdown'));
assert.ok(yr.content.includes('| November |'));
assert.ok(!yr.content.includes('| December |'), 'future months excluded');

// Previous month with no data still builds.
const prev = Report.build(store, 'month', -1, today, 'md');
assert.ok(prev.content.includes('No activity recorded in this period.'));

// CSV: header, one row per day up to today, formula guard, quoting.
const csv = Report.build(store, 'month', 0, today, 'csv');
assert.strictEqual(csv.filename, 'habitbar-2026-11.csv');
const lines = csv.content.trim().split('\n');
assert.ok(lines[0].startsWith('date,weekday,mood,'));
assert.ok(csv.content.includes("'=HYPERLINK"), 'formula-looking text is neutralised');
assert.ok(csv.content.includes('"Good start.\nSecond line."'));
assert.strictEqual(csv.content.split('\n2026-11-09,').length, 2, 'today is included');
assert.ok(!csv.content.includes('2026-11-10,'));

console.log('All report tests passed');
