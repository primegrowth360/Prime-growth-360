'use strict';
// Drives the real Electron app: pick files (dialogs stubbed), make a reel,
// edit a caption, re-render. Fails on any console error in the window.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeFixtures, probe } = require('./fixtures');

let playwright;
try { playwright = require('playwright'); } catch { playwright = null; }

const APP_DIR = path.join(__dirname, '..', '..');
const SHOTS = process.env.SHOTS_DIR;

test('desktop app: make a reel and re-render from the UI', { skip: !playwright && 'playwright not installed', timeout: 300_000 }, async () => {
  const fx = await makeFixtures();
  const userData = path.join(fx.dir, 'profile');
  const app = await playwright._electron.launch({
    // REEL_APP_EXE tests a packaged build (e.g. dist/linux-unpacked/prime-reel-studio).
    executablePath: process.env.REEL_APP_EXE || require('electron'),
    args: process.env.REEL_APP_EXE ? ['--no-sandbox'] : [APP_DIR, '--no-sandbox'],
    env: { ...process.env, REEL_USER_DATA: userData },
  });
  const errors = [];
  try {
    const win = await app.firstWindow();
    win.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    win.on('pageerror', (e) => errors.push(e.message));
    await win.setViewportSize({ width: 1280, height: 860 });
    await win.waitForSelector('#styles .style');
    assert.equal(await win.locator('#styles .style').count(), 3);
    assert.equal(await win.locator('#start').isDisabled(), true, 'start is disabled until a video is chosen');

    // Settings: save an output folder and B-roll folder through the real IPC.
    await win.click('#openSettings');
    await win.fill('#claudeModel', 'claude-opus-5-5');
    await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, fx.brollDir);
    await win.click('#pickBroll');
    await app.evaluate(({ dialog }, folder) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] }); }, fx.out);
    await win.click('#pickOut');
    await win.click('#saveSettings');
    await win.waitForSelector('#settingsMsg:has-text("Save")');
    await win.click('#closeSettings');

    // Choose video and SRT through stubbed dialogs.
    await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, fx.video);
    await win.click('#drop');
    await win.waitForSelector('#videoName:has-text("raw video")');
    await win.selectOption('#engine', 'srt');
    assert.equal(await win.locator('#start').isDisabled(), true, 'needs SRT');
    await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, fx.srt);
    await win.click('#pickSrt');
    await win.click('.style[data-id="ribbon"]');
    await win.fill('#brollKeywords', 'money');
    if (SHOTS) await win.screenshot({ path: path.join(SHOTS, 'app-form.png') });

    await win.click('#start');
    await win.waitForSelector('#result:not(.hidden)', { timeout: 240_000 });
    const meta = await win.textContent('#resultMeta');
    assert.match(meta, /1 B-roll/);
    const out = meta.split(' · ').pop().trim();
    assert.ok(fs.existsSync(out), out);
    assert.ok(out.startsWith(fx.out), 'output goes to the chosen folder');
    // The preview player can load the file.
    await win.waitForFunction(() => document.getElementById('player').readyState >= 1, null, { timeout: 30_000 });
    assert.equal(await win.locator('#error').isHidden(), true);
    if (SHOTS) {
      await win.evaluate(() => { const p = document.getElementById('player'); p.currentTime = 6; });
      await win.waitForTimeout(800);
      await win.screenshot({ path: path.join(SHOTS, 'app-result.png') });
    }

    // Edit the first caption and re-render.
    const first = win.locator('#captionList input').first();
    await first.fill('નવું *લખાણ*');
    await win.click('#rerender');
    await win.waitForSelector('#statusText:has-text("Navo render")', { timeout: 240_000 });
    const ass = fs.readFileSync(path.join(path.dirname(out), 'captions.ass'), 'utf8');
    assert.match(ass, /લખાણ/);
    const info = await probe(out);
    assert.equal(info.height, 1920);

    // Settings were saved (keys file exists, folder remembered).
    const saved = JSON.parse(fs.readFileSync(path.join(userData, 'settings.json'), 'utf8'));
    assert.equal(saved.brollFolder, fx.brollDir);
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
    if (!process.env.KEEP) fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});
