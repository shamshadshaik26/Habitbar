const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  get: () => ipcRenderer.invoke('store:get'),
  saveHabit: (h) => ipcRenderer.invoke('habit:save', h),
  deleteHabit: (id) => ipcRenderer.invoke('habit:delete', id),
  toggle: (key, id) => ipcRenderer.invoke('log:toggle', { key, id }),
  setJournal: (entry) => ipcRenderer.invoke('journal:set', entry),
  setCheckNote: (key, id, text) => ipcRenderer.invoke('checknote:set', { key, id, text }),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  exportReport: (opts) => ipcRenderer.invoke('report:save', opts),
  copyReport: (opts) => ipcRenderer.invoke('report:copy', opts),
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onChange: (cb) => ipcRenderer.on('store:changed', (_e, s) => cb(s)),
});
