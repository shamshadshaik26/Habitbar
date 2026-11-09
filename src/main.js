const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, Notification, screen, dialog, clipboard, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const Stats = require('./stats');
const Report = require('./report');

const DEFAULTS = {
  habits: [], // { id, name, emoji, color, category, goalType, target, createdAt, notes, targetDate }
  logs: {}, // { 'YYYY-MM-DD': [habitId, ...] }
  journal: {}, // { 'YYYY-MM-DD': { mood: 0-5, tags: [], text } }
  checkNotes: {}, // { 'YYYY-MM-DD': { habitId: 'text' } }
  settings: { reminderEnabled: true, reminderTime: '20:00', launchAtLogin: false },
  lastReminder: '',
};

let store;
let tray = null;
let win = null;
let dialogOpen = false; // keeps the popup from hiding while a file dialog is showing

const isMac = process.platform === 'darwin';
const storeFile = () => path.join(app.getPath('userData'), 'habitbar.json');
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Fills in missing fields and upgrades older files (the old "day note" becomes a journal entry).
function normalize(d) {
  const base = JSON.parse(JSON.stringify(DEFAULTS));
  const s = { ...base, ...d, settings: { ...base.settings, ...((d && d.settings) || {}) } };
  s.habits = Array.isArray(s.habits) ? s.habits.map((h) => ({ notes: '', targetDate: '', ...h })) : [];
  s.logs = s.logs && typeof s.logs === 'object' ? s.logs : {};
  s.journal = s.journal && typeof s.journal === 'object' ? s.journal : {};
  s.checkNotes = s.checkNotes && typeof s.checkNotes === 'object' ? s.checkNotes : {};
  if (s.notes && typeof s.notes === 'object') {
    for (const k of Object.keys(s.notes)) if (!s.journal[k]) s.journal[k] = { mood: 0, tags: [], text: String(s.notes[k]) };
  }
  delete s.notes;
  return s;
}

function load() {
  try { return normalize(JSON.parse(fs.readFileSync(storeFile(), 'utf8'))); } catch { return normalize({}); }
}

function save() {
  const tmp = storeFile() + '.tmp';
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, storeFile());
}

const todayDate = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const todayKey = () => Stats.dateKey(todayDate());

function todaySummary() {
  const key = todayKey();
  const total = store.habits.length;
  const done = store.habits.filter((h) => Stats.isDone(store, key, h.id)).length;
  return { done, total };
}

function updateTray() {
  if (!tray) return;
  const { done, total } = todaySummary();
  if (isMac) tray.setTitle(total ? `${done}/${total}` : '');
  tray.setToolTip(total ? `HabitBar: ${done} of ${total} done today` : 'HabitBar');
}

function commit() {
  save();
  updateTray();
  if (win && !win.isDestroyed()) win.webContents.send('store:changed', store);
  return store;
}

function applyLoginItem() {
  try { app.setLoginItemSettings({ openAtLogin: !!store.settings.launchAtLogin }); } catch {}
}

async function withDialog(fn) {
  dialogOpen = true;
  win.setAlwaysOnTop(false);
  try { return await fn(); } finally { win.setAlwaysOnTop(true); dialogOpen = false; win.show(); win.focus(); }
}

function createWindow() {
  win = new BrowserWindow({
    width: 400,
    height: 640,
    show: false,
    frame: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    vibrancy: isMac ? 'popover' : undefined,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.on('blur', () => { if (!dialogOpen && !win.webContents.isDevToolsOpened()) win.hide(); });
}

function positionWindow() {
  const b = tray.getBounds();
  const wb = win.getBounds();
  const display = screen.getDisplayNearestPoint({ x: b.x, y: b.y });
  const wa = display.workArea;
  let x = Math.round(b.x + b.width / 2 - wb.width / 2);
  let y = b.y > wa.y + wa.height / 2 ? Math.round(b.y - wb.height - 6) : Math.round(b.y + b.height + 6);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - wb.width - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - wb.height - 8));
  win.setPosition(x, y, false);
}

function showWindow() {
  positionWindow();
  win.webContents.send('store:changed', store);
  win.show();
  win.focus();
}

function toggleWindow() {
  if (win.isVisible()) win.hide();
  else showWindow();
}

function createTray() {
  const file = isMac ? 'trayTemplate.png' : 'tray.png';
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', file)));
  tray.on('click', toggleWindow);
  tray.on('right-click', () => {
    tray.popUpContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open HabitBar', click: showWindow },
        { type: 'separator' },
        {
          label: 'Launch at login',
          type: 'checkbox',
          checked: !!store.settings.launchAtLogin,
          click: (item) => { store.settings.launchAtLogin = item.checked; applyLoginItem(); commit(); },
        },
        { type: 'separator' },
        { label: 'Quit HabitBar', click: () => app.quit() },
      ])
    );
  });
  updateTray();
}

// Daily reminder: one notification per day if habits are still pending after the chosen time.
function reminderTick() {
  updateTray(); // also refreshes the counter after midnight
  const s = store.settings;
  if (!s.reminderEnabled || !store.habits.length) return;
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const key = todayKey();
  if (hhmm < s.reminderTime || store.lastReminder === key) return;
  const { done, total } = todaySummary();
  store.lastReminder = key;
  save();
  if (done >= total || !Notification.isSupported()) return;
  const n = new Notification({ title: 'HabitBar', body: `${total - done} habit${total - done === 1 ? '' : 's'} left today. You have done ${done} of ${total}.` });
  n.on('click', showWindow);
  n.show();
}

function reportOptions(o) {
  const period = o && o.period === 'year' ? 'year' : 'month';
  const offset = Math.max(-120, Math.min(0, parseInt(o && o.offset, 10) || 0));
  const format = o && o.format === 'csv' ? 'csv' : 'md';
  return { period, offset, format };
}

function registerIpc() {
  ipcMain.handle('store:get', () => store);

  ipcMain.handle('habit:save', (_e, h) => {
    const due = DATE_RE.test(h.targetDate || '') ? h.targetDate : '';
    const clean = {
      id: h.id || `h_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name: String(h.name || '').trim().slice(0, 60) || 'Untitled',
      emoji: String(h.emoji || '⭐').slice(0, 4),
      color: /^#[0-9a-f]{6}$/i.test(h.color) ? h.color : '#6366f1',
      category: String(h.category || 'Other').slice(0, 30),
      goalType: ['daily', 'weekly', 'monthly'].includes(h.goalType) ? h.goalType : 'daily',
      target: Math.max(1, Math.min(31, parseInt(h.target, 10) || 1)),
      notes: String(h.notes || '').slice(0, 2000),
      targetDate: due,
      createdAt: h.createdAt || todayKey(),
    };
    const i = store.habits.findIndex((x) => x.id === clean.id);
    if (i >= 0) store.habits[i] = { ...store.habits[i], ...clean, createdAt: store.habits[i].createdAt };
    else store.habits.push(clean);
    return commit();
  });

  ipcMain.handle('habit:delete', (_e, id) => {
    store.habits = store.habits.filter((h) => h.id !== id);
    for (const k of Object.keys(store.logs)) {
      store.logs[k] = store.logs[k].filter((x) => x !== id);
      if (!store.logs[k].length) delete store.logs[k];
    }
    for (const k of Object.keys(store.checkNotes)) {
      delete store.checkNotes[k][id];
      if (!Object.keys(store.checkNotes[k]).length) delete store.checkNotes[k];
    }
    return commit();
  });

  ipcMain.handle('log:toggle', (_e, { key, id }) => {
    if (!DATE_RE.test(key) || key > todayKey()) return store; // no future check-ins
    const h = store.habits.find((x) => x.id === id);
    if (!h) return store;
    const list = store.logs[key] || [];
    if (list.includes(id)) store.logs[key] = list.filter((x) => x !== id);
    else {
      store.logs[key] = [...list, id];
      if (key < h.createdAt) h.createdAt = key; // back-filling before the goal started
    }
    if (!store.logs[key].length) delete store.logs[key];
    return commit();
  });

  ipcMain.handle('journal:set', (_e, { key, mood, tags, text }) => {
    if (!DATE_RE.test(key) || key > todayKey()) return store;
    const m = Math.max(0, Math.min(5, parseInt(mood, 10) || 0));
    const t = Array.isArray(tags) ? tags.map((x) => String(x).slice(0, 20)).slice(0, 12) : [];
    const body = String(text || '').slice(0, 5000);
    if (!m && !t.length && !body.trim()) delete store.journal[key];
    else store.journal[key] = { mood: m, tags: t, text: body };
    return commit();
  });

  ipcMain.handle('checknote:set', (_e, { key, id, text }) => {
    if (!DATE_RE.test(key) || !store.habits.some((h) => h.id === id)) return store;
    const body = String(text || '').slice(0, 1000);
    const day = store.checkNotes[key] || {};
    if (body.trim()) day[id] = body;
    else delete day[id];
    if (Object.keys(day).length) store.checkNotes[key] = day;
    else delete store.checkNotes[key];
    return commit();
  });

  ipcMain.handle('settings:set', (_e, s) => {
    store.settings = { ...store.settings, ...s };
    applyLoginItem();
    return commit();
  });

  // Export a month or year as an AI-ready Markdown report or a CSV spreadsheet.
  ipcMain.handle('report:save', (_e, opts) => {
    const o = reportOptions(opts);
    const rep = Report.build(store, o.period, o.offset, todayDate(), o.format);
    return withDialog(async () => {
      const r = await dialog.showSaveDialog(win, {
        defaultPath: rep.filename,
        filters: o.format === 'csv' ? [{ name: 'CSV', extensions: ['csv'] }] : [{ name: 'Markdown', extensions: ['md'] }],
      });
      if (r.canceled || !r.filePath) return { ok: false };
      fs.writeFileSync(r.filePath, rep.content);
      shell.showItemInFolder(r.filePath);
      return { ok: true };
    });
  });

  ipcMain.handle('report:copy', (_e, opts) => {
    const o = reportOptions({ ...opts, format: 'md' });
    clipboard.writeText(Report.build(store, o.period, o.offset, todayDate(), 'md').content);
    return { ok: true };
  });

  ipcMain.handle('data:export', () =>
    withDialog(async () => {
      const r = await dialog.showSaveDialog(win, { defaultPath: `habitbar-backup-${todayKey()}.json`, filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (r.canceled || !r.filePath) return { ok: false };
      fs.writeFileSync(r.filePath, JSON.stringify(store, null, 2));
      return { ok: true };
    })
  );

  ipcMain.handle('data:import', () =>
    withDialog(async () => {
      const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (r.canceled || !r.filePaths[0]) return { ok: false };
      try {
        const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
        if (!Array.isArray(d.habits) || typeof d.logs !== 'object') throw new Error('bad file');
        store = normalize(d);
        commit();
        return { ok: true };
      } catch {
        return { ok: false, error: 'That file is not a HabitBar backup.' };
      }
    })
  );

  ipcMain.handle('app:quit', () => app.quit());
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) showWindow(); });
  app.whenReady().then(() => {
    if (isMac) app.dock.hide();
    store = load();
    registerIpc();
    createWindow();
    createTray();
    applyLoginItem();
    setInterval(reminderTick, 30 * 1000);
    reminderTick();
  });
  app.on('window-all-closed', (e) => e.preventDefault()); // keep running in the menu bar
}
