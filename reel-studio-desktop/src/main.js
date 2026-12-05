'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { runJob, renderJob } = require('./pipeline');
const { listStyles } = require('./pipeline/styles');
const { chunkToText, applyCaptionEdits } = require('./pipeline/edit');

const SECRET_KEYS = ['anthropicKey', 'elevenlabsKey', 'openaiKey', 'pexelsKey', 'pixabayKey'];
const DEFAULTS = {
  anthropicKey: '', elevenlabsKey: '', openaiKey: '', pexelsKey: '', pixabayKey: '',
  claudeModel: 'claude-opus-5-5', elevenlabsModel: 'scribe_v1',
  brollFolder: '', outputFolder: '', engine: 'elevenlabs', language: 'gu', styleId: 'lime',
};

// Tests run the app with a throw-away profile folder.
if (process.env.REEL_USER_DATA) app.setPath('userData', process.env.REEL_USER_DATA);

let win = null;
let lastJob = null;
let current = null; // { controller, job }

function settingsFile() { return path.join(app.getPath('userData'), 'settings.json'); }
function logFile() { return path.join(app.getPath('userData'), 'reel-studio.log'); }

function appendLog(line) {
  try { fs.appendFileSync(logFile(), `[${new Date().toISOString()}] ${line}\n`); } catch { /* ignore */ }
}

function canEncrypt() {
  try { return safeStorage.isEncryptionAvailable(); } catch { return false; }
}

function loadSettings() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { /* first run */ }
  const out = { ...DEFAULTS, ...s };
  for (const k of SECRET_KEYS) {
    if (s[`${k}Enc`]) {
      try { out[k] = safeStorage.decryptString(Buffer.from(s[`${k}Enc`], 'base64')); } catch { out[k] = ''; }
    }
    delete out[`${k}Enc`];
  }
  if (!out.outputFolder) out.outputFolder = path.join(app.getPath('videos'), 'Prime Reel Studio');
  return out;
}

function saveSettings(incoming) {
  const merged = { ...loadSettings(), ...incoming };
  const toDisk = {};
  for (const [k, v] of Object.entries(merged)) {
    if (!(k in DEFAULTS)) continue;
    const val = typeof v === 'string' ? v.trim() : v;
    if (SECRET_KEYS.includes(k) && val && canEncrypt()) {
      toDisk[`${k}Enc`] = safeStorage.encryptString(val).toString('base64');
    } else toDisk[k] = val;
  }
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(toDisk, null, 2));
  return loadSettings();
}

function fontsDir() {
  const packaged = path.join(process.resourcesPath || '', 'fonts');
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, '..', 'assets', 'fonts');
}

function cacheDir() { return path.join(app.getPath('userData'), 'cache'); }

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function friendly(err) {
  const msg = (err && err.message) || String(err);
  if (/Cancelled|aborted/i.test(msg)) return 'Cancel karyu.';
  if (/ENOSPC/.test(msg)) return 'Disk ma jagya nathi. Thodi jagya khali karo.';
  if (/fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT/i.test(msg)) return 'Internet connection check karo, pachhi pharithi try karo.';
  return msg;
}

function forUi(job) {
  return {
    output: job.output,
    jobDir: job.jobDir,
    styleId: job.styleId,
    hook: job.plan.hook.text,
    captions: job.plan.chunks.map((c) => ({ start: c.start, end: c.end, text: chunkToText(c) })),
    broll: job.plan.broll.map((b) => ({ start: b.start, end: b.end, query: b.query, source: b.source })),
    planSource: job.plan.source,
    duration: job.duration,
    warnings: job.warnings || [],
  };
}

function register() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(), styles: listStyles(), encryption: canEncrypt(), logFile: logFile(),
  }));
  ipcMain.handle('settings:get', () => loadSettings());
  ipcMain.handle('settings:save', (_e, s) => {
    try { return { ok: true, settings: saveSettings(s || {}) }; } catch (e) { return { ok: false, error: friendly(e) }; }
  });

  const pick = async (opts) => {
    const r = await dialog.showOpenDialog(win, opts);
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  };
  ipcMain.handle('dialog:video', () => pick({ title: 'Raw video pasand karo', properties: ['openFile'],
    filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi'] }] }));
  ipcMain.handle('dialog:srt', () => pick({ title: 'SRT file', properties: ['openFile'], filters: [{ name: 'Subtitles', extensions: ['srt'] }] }));
  ipcMain.handle('dialog:music', () => pick({ title: 'Music file', properties: ['openFile'],
    filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] }] }));
  ipcMain.handle('dialog:folder', () => pick({ properties: ['openDirectory', 'createDirectory'] }));

  ipcMain.handle('job:start', async (_e, form) => {
    if (current) return { ok: false, error: 'Ek reel pehla thi bani rahi che. Pura thava do athva Cancel karo.' };
    const controller = new AbortController();
    current = { controller, job: null };
    const settings = loadSettings();
    try {
      fs.mkdirSync(settings.outputFolder, { recursive: true });
      const job = await runJob({
        ...form,
        settings,
        outputDir: settings.outputFolder,
        fontsDir: fontsDir(),
        cacheDir: cacheDir(),
        signal: controller.signal,
        onProgress: (p) => send('job:progress', p),
        onLog: (l) => { appendLog(l); send('job:log', l); },
      });
      current.job = job;
      lastJob = { job, form };
      return { ok: true, result: forUi(job) };
    } catch (e) {
      appendLog(`ERROR ${e.stack || e}${e.log ? `\n${e.log.slice(-4000)}` : ''}`);
      return { ok: false, error: friendly(e) };
    } finally {
      current = null;
    }
  });

  ipcMain.handle('job:rerender', async (_e, edits) => {
    if (current) return { ok: false, error: 'Render chalu che, rah juo.' };
    if (!lastJob) return { ok: false, error: 'Pehla ek reel banavo.' };
    const controller = new AbortController();
    current = { controller, job: lastJob.job };
    try {
      const job = { ...lastJob.job, plan: applyCaptionEdits(lastJob.job.plan, edits || {}) };
      const output = await renderJob(job, {
        cacheDir: cacheDir(), customMusic: lastJob.form.customMusic, signal: controller.signal,
        onProgress: (p) => send('job:progress', p), onLog: (l) => { appendLog(l); send('job:log', l); },
      });
      job.output = output;
      job.warnings = [];
      lastJob = { ...lastJob, job };
      return { ok: true, result: forUi(job) };
    } catch (e) {
      appendLog(`ERROR ${e.stack || e}${e.log ? `\n${e.log.slice(-4000)}` : ''}`);
      return { ok: false, error: friendly(e) };
    } finally {
      current = null;
    }
  });

  ipcMain.handle('job:cancel', () => { if (current) current.controller.abort(); return true; });
  ipcMain.handle('shell:show', (_e, p) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); return true; });
  ipcMain.handle('shell:open', (_e, p) => (p && fs.existsSync(p) ? shell.openPath(p) : ''));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 700,
    title: 'Prime Reel Studio',
    backgroundColor: '#0C0C07',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

process.on('uncaughtException', (e) => appendLog(`uncaught ${e.stack || e}`));
process.on('unhandledRejection', (e) => appendLog(`unhandled ${e && e.stack ? e.stack : e}`));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    register();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => {
    if (current) current.controller.abort();
    if (process.platform !== 'darwin') app.quit();
  });
}
