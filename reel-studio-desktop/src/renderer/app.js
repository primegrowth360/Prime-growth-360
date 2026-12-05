'use strict';
/* global studio */
const $ = (id) => document.getElementById(id);

const state = {
  video: null,
  srt: null,
  music: null,
  styleId: 'lime',
  busy: false,
  settings: {},
};

function fileUrl(p) {
  const norm = p.replace(/\\/g, '/');
  return encodeURI(`file://${norm.startsWith('/') ? '' : '/'}${norm}`).replace(/#/g, '%23').replace(/\?/g, '%3F');
}

function baseName(p) { return p ? p.split(/[\\/]/).pop() : ''; }

function show(el, on) { el.classList.toggle('hidden', !on); }

function setError(msg) {
  $('error').textContent = msg || '';
  show($('error'), !!msg);
}

function setWarnings(list) {
  const w = $('warnings');
  w.innerHTML = '';
  (list || []).forEach((t) => { const d = document.createElement('div'); d.textContent = `⚠ ${t}`; w.appendChild(d); });
  show(w, !!(list && list.length));
}

function log(line) {
  const pre = $('log');
  pre.textContent += `${line}\n`;
  pre.scrollTop = pre.scrollHeight;
}

function updateStart() {
  const needSrt = $('engine').value === 'srt';
  $('start').disabled = state.busy || !state.video || (needSrt && !state.srt);
  $('start').title = !state.video ? 'Pehla video pasand karo' : (needSrt && !state.srt ? 'SRT file pasand karo' : '');
}

function setBusy(b) {
  state.busy = b;
  show($('cancel'), b);
  $('rerender').disabled = b;
  updateStart();
}

function renderStyles(styles) {
  const box = $('styles');
  box.innerHTML = '';
  for (const s of styles) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `style${s.id === state.styleId ? ' active' : ''}`;
    b.dataset.id = s.id;
    const t = document.createElement('b'); t.textContent = s.name;
    const d = document.createElement('span'); d.textContent = s.description;
    b.append(t, d);
    b.addEventListener('click', () => {
      state.styleId = s.id;
      box.querySelectorAll('.style').forEach((x) => x.classList.toggle('active', x.dataset.id === s.id));
    });
    box.appendChild(b);
  }
}

function setVideo(p) {
  if (!p) return;
  state.video = p;
  $('videoName').textContent = baseName(p);
  $('dropText').textContent = 'Biju video joie to ahiya click karo';
  setError('');
  updateStart();
}

function showResult(r) {
  show($('empty'), false);
  show($('result'), true);
  const player = $('player');
  player.src = `${fileUrl(r.output)}?v=${Date.now()}`;
  player.load();
  $('resultMeta').textContent = `${r.duration.toFixed(1)} s · ${r.captions.length} captions · ${r.broll.length} B-roll · plan: ${r.planSource === 'claude' ? 'Claude AI' : 'rules'} · ${r.output}`;
  $('hookText').value = r.hook || '';
  const list = $('captionList');
  list.innerHTML = '';
  r.captions.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'cap';
    const t = document.createElement('span');
    t.textContent = `${c.start.toFixed(1)}s`;
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = c.text;
    inp.dataset.index = String(i);
    row.append(t, inp);
    list.appendChild(row);
  });
  state.result = r;
  setWarnings(r.warnings);
}

async function startJob() {
  setError('');
  setWarnings([]);
  $('log').textContent = '';
  show($('status'), true);
  $('barFill').style.width = '0%';
  $('statusText').textContent = 'Sharu thay che...';
  setBusy(true);
  const form = {
    input: state.video,
    styleId: state.styleId,
    language: $('language').value,
    engine: $('engine').value,
    srtFile: state.srt,
    cutSilence: $('cutSilence').checked,
    brollOn: $('brollOn').checked,
    musicOn: $('musicOn').checked,
    sfxOn: $('sfxOn').checked,
    musicVolume: Number($('musicVolume').value),
    framing: $('framing').value,
    customMusic: state.music,
    brollKeywords: $('brollKeywords').value,
  };
  studio.saveSettings({ engine: form.engine, language: form.language, styleId: form.styleId });
  try {
    const r = await studio.start(form);
    if (r.ok) {
      $('statusText').textContent = '✅ Reel taiyar che!';
      $('barFill').style.width = '100%';
      showResult(r.result);
    } else {
      $('statusText').textContent = 'Atki gayu.';
      setError(r.error);
    }
  } catch (e) {
    setError(String(e && e.message ? e.message : e));
  } finally {
    setBusy(false);
  }
}

async function rerender() {
  if (!state.result) return;
  setError('');
  show($('status'), true);
  setBusy(true);
  const captions = [...$('captionList').querySelectorAll('input')].map((i) => i.value);
  try {
    const r = await studio.rerender({ captions, hook: $('hookText').value });
    if (r.ok) { $('statusText').textContent = '✅ Navo render taiyar!'; showResult(r.result); }
    else setError(r.error);
  } catch (e) {
    setError(String(e && e.message ? e.message : e));
  } finally {
    setBusy(false);
  }
}

const SETTING_FIELDS = ['anthropicKey', 'elevenlabsKey', 'openaiKey', 'pexelsKey', 'pixabayKey', 'claudeModel', 'elevenlabsModel'];

function fillSettings(s) {
  state.settings = s;
  SETTING_FIELDS.forEach((k) => { $(k).value = s[k] || ''; });
  $('brollFolder').textContent = s.brollFolder || '(nathi)';
  $('outputFolder').textContent = s.outputFolder || '';
}

async function init() {
  const info = await studio.info();
  $('version').textContent = `v${info.version}`;
  $('encNote').textContent = info.encryption
    ? 'Keys aa computer par encrypted save thay che.'
    : 'Dhyan: aa computer par encryption nathi, keys settings file ma save thashe.';
  const s = await studio.getSettings();
  fillSettings(s);
  state.styleId = s.styleId || 'lime';
  $('language').value = s.language || 'gu';
  $('engine').value = s.engine || 'elevenlabs';
  renderStyles(info.styles);
  show($('srtRow'), $('engine').value === 'srt');

  const drop = $('drop');
  drop.addEventListener('click', async () => { if (!state.busy) setVideo(await studio.pickVideo()); });
  drop.addEventListener('keydown', async (e) => { if ((e.key === 'Enter' || e.key === ' ') && !state.busy) setVideo(await studio.pickVideo()); });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    const f = e.dataTransfer.files[0];
    if (!f) return;
    const p = studio.pathForFile(f);
    if (!/\.(mp4|mov|m4v|mkv|webm|avi)$/i.test(p)) { setError('Aa video file nathi. mp4/mov pasand karo.'); return; }
    setVideo(p);
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());

  $('engine').addEventListener('change', () => { show($('srtRow'), $('engine').value === 'srt'); updateStart(); });
  $('pickSrt').addEventListener('click', async () => {
    const p = await studio.pickSrt();
    if (p) { state.srt = p; $('srtName').textContent = baseName(p); updateStart(); }
  });
  $('pickMusic').addEventListener('click', async () => {
    const p = await studio.pickMusic();
    if (p) { state.music = p; $('musicName').textContent = baseName(p); show($('clearMusic'), true); }
  });
  $('clearMusic').addEventListener('click', () => { state.music = null; $('musicName').textContent = ''; show($('clearMusic'), false); });
  $('start').addEventListener('click', startJob);
  $('cancel').addEventListener('click', () => studio.cancel());
  $('rerender').addEventListener('click', rerender);
  $('showFile').addEventListener('click', () => state.result && studio.showInFolder(state.result.output));
  $('openFile').addEventListener('click', () => state.result && studio.openPath(state.result.output));

  $('openSettings').addEventListener('click', () => { $('settingsMsg').textContent = ''; $('settings').showModal(); });
  $('closeSettings').addEventListener('click', () => $('settings').close());
  $('pickBroll').addEventListener('click', async () => {
    const p = await studio.pickFolder();
    if (p) { state.settings.brollFolder = p; $('brollFolder').textContent = p; }
  });
  $('pickOut').addEventListener('click', async () => {
    const p = await studio.pickFolder();
    if (p) { state.settings.outputFolder = p; $('outputFolder').textContent = p; }
  });
  $('saveSettings').addEventListener('click', async () => {
    const data = { brollFolder: state.settings.brollFolder || '', outputFolder: state.settings.outputFolder || '' };
    SETTING_FIELDS.forEach((k) => { data[k] = $(k).value; });
    const r = await studio.saveSettings(data);
    if (r.ok) { fillSettings(r.settings); $('settingsMsg').textContent = '✅ Save thai gayu.'; }
    else $('settingsMsg').textContent = `Save na thayu: ${r.error}`;
  });

  studio.onProgress((p) => {
    $('barFill').style.width = `${p.percent}%`;
    $('statusText').textContent = `${Math.round(p.percent)}% · ${p.label}${p.detail && p.detail !== 'done' ? ` (${p.detail})` : ''}`;
  });
  studio.onLog(log);
  updateStart();
}

window.addEventListener('error', (e) => setError(`App error: ${e.message}`));
init().catch((e) => setError(`Start ma bhul: ${e.message}`));
