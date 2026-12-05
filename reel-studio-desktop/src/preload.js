'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('studio', {
  info: () => ipcRenderer.invoke('app:info'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  pickVideo: () => ipcRenderer.invoke('dialog:video'),
  pickSrt: () => ipcRenderer.invoke('dialog:srt'),
  pickMusic: () => ipcRenderer.invoke('dialog:music'),
  pickFolder: () => ipcRenderer.invoke('dialog:folder'),
  start: (form) => ipcRenderer.invoke('job:start', form),
  rerender: (edits) => ipcRenderer.invoke('job:rerender', edits),
  cancel: () => ipcRenderer.invoke('job:cancel'),
  showInFolder: (p) => ipcRenderer.invoke('shell:show', p),
  openPath: (p) => ipcRenderer.invoke('shell:open', p),
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  onProgress: (cb) => ipcRenderer.on('job:progress', (_e, p) => cb(p)),
  onLog: (cb) => ipcRenderer.on('job:log', (_e, l) => cb(l)),
});
