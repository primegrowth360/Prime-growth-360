'use strict';
// Server-rendered pages. Every value from users goes through esc().

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

function layout({ cfg, user, title, body, scripts = [] }) {
  const b = cfg.business;
  const nav = user
    ? `<a href="/app">Mara reels</a><a href="/buy">Credits: <b>${user.credits + user.free_left}</b></a>${user.is_admin ? '<a href="/admin">Admin</a>' : ''}
       <form method="post" action="/logout" class="inline"><button class="link">Logout</button></form>`
    : '<a href="/#pricing">Pricing</a><a href="/login">Login</a><a class="btn small" href="/signup">Free ma try karo</a>';
  return `<!DOCTYPE html>
<html lang="gu">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title ? `${title} · ${b.product}` : b.product)}</title>
<meta name="description" content="Raw video upload karo, ${esc(b.product)} captions, B-roll, music ane sound effects sathe ready reel banave che.">
<link rel="stylesheet" href="/static/app.css">
</head>
<body>
<header class="top"><a class="brand" href="/">${esc(b.product)}</a><nav>${nav}</nav></header>
<main>${body}</main>
<footer class="foot">
  <span>© ${new Date().getFullYear()} ${esc(b.name)}</span>
  <a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund">Refund</a><a href="/contact">Contact</a>
</footer>
${scripts.map((s) => `<script src="${esc(s)}"></script>`).join('\n')}
</body>
</html>`;
}

function landing({ cfg, user, styles }) {
  const packs = cfg.packs.map((p) => `
    <div class="price">
      <h3>${esc(p.id[0].toUpperCase() + p.id.slice(1))}</h3>
      <div class="amount">${rupees(p.rupees)}</div>
      <p>${p.reels} reels · ${rupees(Math.round(p.rupees / p.reels))} per reel</p>
      <p class="muted">Watermark nahi · ${Math.round(cfg.paidMaxSeconds / 60 * 10) / 10} minute sudhi na video</p>
      <a class="btn" href="${user ? `/buy#${esc(p.id)}` : '/signup'}">Lo</a>
    </div>`).join('');
  return layout({ cfg, user, title: '', body: `
<section class="hero">
  <h1>Raw video upload karo.<br><span class="hl">Ready reel</span> download karo.</h1>
  <p class="lead">Silence kapay, Gujarati / Hindi / English captions aave, B-roll, background music ane sound effects umeray — 9:16 MP4, Instagram ane YouTube Shorts mate taiyar.</p>
  <a class="btn big" href="${user ? '/app' : '/signup'}">${cfg.freeReels ? `${cfg.freeReels} reel free ma banavo` : 'Sharu karo'}</a>
</section>
<section class="steps">
  <div><b>1</b><h3>Upload</h3><p>Phone thi record karelo raw video (MP4 / MOV).</p></div>
  <div><b>2</b><h3>Style pasand karo</h3><p>${styles.map((s) => esc(s.name)).join(', ')}.</p></div>
  <div><b>3</b><h3>Download</h3><p>Thodi minute ma edited reel. Caption sudhari ne fari render pan kari shako.</p></div>
</section>
<section id="pricing" class="pricing">
  <h2>Pricing</h2>
  <p class="muted">Free plan: ${cfg.freeReels} reels, ${cfg.freeMaxSeconds} second sudhi, nano watermark sathe. Credits kyarey expire nathi thata.</p>
  <div class="prices">${packs}</div>
</section>` });
}

function authForm({ cfg, mode, error, email = '', name = '' }) {
  const signup = mode === 'signup';
  return layout({ cfg, title: signup ? 'Signup' : 'Login', body: `
<section class="card narrow">
  <h1>${signup ? 'Navu account' : 'Login'}</h1>
  ${error ? `<p class="error">${esc(error)}</p>` : ''}
  <form method="post" action="/${mode}">
    ${signup ? `<label>Naam<input name="name" maxlength="80" value="${esc(name)}" required></label>` : ''}
    <label>Email<input type="email" name="email" maxlength="200" value="${esc(email)}" required autocomplete="email"></label>
    <label>Password<input type="password" name="password" minlength="8" maxlength="200" required autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
    ${signup ? `<label class="check"><input type="checkbox" name="agree" value="1" required> Hu <a href="/terms" target="_blank">Terms</a> ane <a href="/privacy" target="_blank">Privacy policy</a> sathe sahmat chu.</label>` : ''}
    <button class="btn">${signup ? 'Account banavo' : 'Login'}</button>
  </form>
  <p class="muted">${signup ? 'Account che? <a href="/login">Login</a>' : 'Account nathi? <a href="/signup">Signup</a>'}</p>
</section>` });
}

const STATUS = { queued: 'Line ma', running: 'Bani rahyu che', done: 'Taiyar', failed: 'Nishfal' };

function jobRow(j) {
  return `<a class="job" href="/jobs/${esc(j.id)}">
    <span class="name">${esc(j.original_name || 'video')}</span>
    <span class="meta">${esc(j.style)} · ${esc(j.created_at)} UTC</span>
    <span class="status s-${esc(j.status)}">${esc(STATUS[j.status] || j.status)}${j.status === 'running' ? ` ${Math.round(j.percent)}%` : ''}</span>
  </a>`;
}

function dashboard({ cfg, user, jobs, styles, engine }) {
  const credits = user.credits + user.free_left;
  const styleCards = styles.map((s, i) => `
    <label class="style"><input type="radio" name="style" value="${esc(s.id)}" ${i === 0 ? 'checked' : ''}>
      <span><b>${esc(s.name)}</b><small>${esc(s.description)}</small></span></label>`).join('');
  return layout({ cfg, user, title: 'Mara reels', scripts: ['/static/app.js'], body: `
<section class="card">
  <h1>Navi reel</h1>
  ${credits ? `<p class="muted">Tamari paase <b>${user.credits}</b> paid credit${user.free_left ? ` ane <b>${user.free_left}</b> free reel` : ''} che.
     ${user.credits ? `Video ${cfg.paidMaxSeconds} second sudhi.` : `Free reel: ${cfg.freeMaxSeconds} second sudhi, watermark sathe.`}</p>`
    : '<p class="error">Credits khatam. <a href="/buy">Credits lo</a></p>'}
  <form id="upload" enctype="multipart/form-data" ${credits ? '' : 'class="disabled"'}>
    <label class="drop" id="drop">
      <input type="file" name="video" accept="video/mp4,video/quicktime,video/x-matroska,video/webm,.mp4,.mov,.mkv,.webm,.m4v" required>
      <span id="dropText">Video ahiya muko athva click karo (max ${cfg.maxUploadMb} MB)</span>
    </label>
    <h3>Style</h3>
    <div class="styles">${styleCards}</div>
    <div class="grid">
      <label>Bhasha<select name="language"><option value="gu">ગુજરાતી</option><option value="hi">हिंदी</option><option value="en">English</option></select></label>
      <label>Video fit<select name="framing"><option value="crop">9:16 ma crop</option><option value="blur">Blur background</option></select></label>
      <label>Music volume<input type="range" name="musicVolume" min="0" max="1" step="0.05" value="0.5"></label>
      <label>B-roll shabdo (optional)<input name="brollKeywords" maxlength="200" placeholder="business, money, office"></label>
    </div>
    <div class="checks">
      <label><input type="checkbox" name="cutSilence" checked> Silence kapo</label>
      <label><input type="checkbox" name="brollOn" checked> B-roll</label>
      <label><input type="checkbox" name="musicOn" checked> Music</label>
      <label><input type="checkbox" name="sfxOn" checked> Sound effects</label>
    </div>
    <label class="srt">Subtitle file (.srt) ${engine ? '— optional, hoy to vadhu sachu text aave' : '— <b>jaruri</b>'}
      <input type="file" name="srt" accept=".srt" ${engine ? '' : 'required'}></label>
    <button class="btn big" ${credits ? '' : 'disabled'}>Reel banavo</button>
    <div class="bar hidden" id="upBar"><i></i><span></span></div>
    <p class="error hidden" id="upErr"></p>
  </form>
</section>
<section class="card">
  <h2>Tamara reels</h2>
  ${jobs.length ? `<div class="jobs">${jobs.map(jobRow).join('')}</div>` : '<p class="muted">Hju koi reel nathi.</p>'}
  <p class="muted small">Files ${cfg.retentionDays} divas pachi automatic delete thay che. Download kari lejo.</p>
</section>` });
}

function jobPage({ cfg, user, job, position, captions, hook, canRerender }) {
  const warnings = JSON.parse(job.warnings || '[]');
  const editor = captions ? `
<section class="card" id="editor">
  <h2>Captions sudharo</h2>
  <p class="muted">Dar line ek caption che. Highlight karvo hoy te shabd ne *star* ma lakho. Line khali karo to caption nikli jase.
   Baki: ${Math.max(0, cfg.maxRerenders - job.rerenders)} vaar.</p>
  <label>Hook (upar no title)<input id="hook" maxlength="60" value="${esc(hook)}"></label>
  <div id="caps">${captions.map((c, i) => `<input class="cap" data-i="${i}" value="${esc(c)}">`).join('')}</div>
  <button class="btn" id="rerender" ${canRerender ? '' : 'disabled'}>Fari render karo (credit nahi kapay)</button>
</section>` : '';
  return layout({ cfg, user, title: job.original_name, scripts: ['/static/app.js'], body: `
<section class="card" id="job" data-id="${esc(job.id)}" data-status="${esc(job.status)}">
  <p><a href="/app">← Mara reels</a></p>
  <h1>${esc(job.original_name || 'Reel')}</h1>
  <p class="muted">${esc(job.style)} · ${job.paid ? 'Paid' : 'Free (watermark)'} · ${esc(job.created_at)} UTC</p>
  <div id="progress" class="${job.status === 'queued' || job.status === 'running' ? '' : 'hidden'}">
    <div class="bar"><i style="width:${Math.round(job.percent)}%"></i><span id="pct">${Math.round(job.percent)}%</span></div>
    <p id="step" class="muted">${job.status === 'queued' ? `Line ma che${position ? ` (${position} pehla)` : ''}…` : esc(job.step)}</p>
    <button class="link" id="cancel">Cancel karo</button>
  </div>
  ${job.status === 'failed' ? `<p class="error">${esc(job.error || 'Bhul thai')}</p><p class="muted">Credit pacho aapi didho che.</p>` : ''}
  ${job.status === 'done' && job.error ? `<p class="error">${esc(job.error)}</p>` : ''}
  ${job.status === 'done' && job.output ? `
    <video class="player" src="/jobs/${esc(job.id)}/video?v=${encodeURIComponent(job.finished_at || '')}" controls playsinline preload="metadata"></video>
    <p><a class="btn" href="/jobs/${esc(job.id)}/video?download=1">MP4 download</a>
       <a class="btn ghost" href="/jobs/${esc(job.id)}/srt">Subtitle (.srt)</a></p>` : ''}
  ${job.deleted ? '<p class="muted">Aa reel ni files delete thai gai che.</p>' : ''}
  ${warnings.length ? `<details><summary>Notes (${warnings.length})</summary><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
  <form method="post" action="/jobs/${esc(job.id)}/delete" class="right"><button class="link danger" data-confirm="Aa reel delete karvi che?">Delete</button></form>
</section>
${editor}` });
}

function buy({ cfg, user, enabled, history }) {
  return layout({ cfg, user, title: 'Credits', scripts: enabled ? ['https://checkout.razorpay.com/v1/checkout.js', '/static/app.js'] : ['/static/app.js'], body: `
<section class="card">
  <h1>Credits lo</h1>
  <p class="muted">1 credit = 1 reel, watermark vagar, ${cfg.paidMaxSeconds} second sudhi no video. Fail thay to credit pacho male che.</p>
  ${enabled ? '' : `<p class="error">Online payment hju chalu nathi. ${cfg.business.email ? `<a href="mailto:${esc(cfg.business.email)}">${esc(cfg.business.email)}</a> par sampark karo.` : ''}</p>`}
  <div class="prices">${cfg.packs.map((p) => `
    <div class="price" id="${esc(p.id)}">
      <h3>${esc(p.id[0].toUpperCase() + p.id.slice(1))}</h3>
      <div class="amount">${rupees(p.rupees)}</div>
      <p>${p.reels} reels</p>
      <button class="btn buy" data-pack="${esc(p.id)}" ${enabled ? '' : 'disabled'}>Pay karo</button>
    </div>`).join('')}</div>
  <p class="error hidden" id="payErr"></p>
  <p class="ok hidden" id="payOk"></p>
</section>
${history.length ? `<section class="card"><h2>Payments</h2><table>
  <tr><th>Date</th><th>Pack</th><th>Reels</th><th>Amount</th><th>Status</th></tr>
  ${history.map((p) => `<tr><td>${esc(p.created_at)}</td><td>${esc(p.pack)}</td><td>${p.reels}</td><td>${rupees(p.amount_paise / 100)}</td><td>${esc(p.status)}</td></tr>`).join('')}
</table></section>` : ''}` });
}

function admin({ cfg, user, stats, users, jobs, q }) {
  return layout({ cfg, user, title: 'Admin', body: `
<section class="card">
  <h1>Admin</h1>
  <div class="stats">
    <div><b>${stats.users}</b>users</div><div><b>${stats.jobs}</b>reels</div>
    <div><b>${stats.queued}</b>line ma</div><div><b>${stats.failed}</b>failed</div>
    <div><b>${rupees(stats.revenue / 100)}</b>aavak</div>
  </div>
</section>
<section class="card">
  <h2>Users</h2>
  <form method="get" action="/admin" class="inline"><input name="q" value="${esc(q)}" placeholder="email shodho"><button class="btn small">Shodho</button></form>
  <table><tr><th>Email</th><th>Naam</th><th>Credits</th><th>Free</th><th>Reels</th><th>Credit aapo</th><th></th></tr>
  ${users.map((u) => `<tr><td>${esc(u.email)}</td><td>${esc(u.name)}</td><td>${u.credits}</td><td>${u.free_left}</td><td>${u.jobs}</td>
    <td><form method="post" action="/admin/credits" class="inline"><input type="hidden" name="user_id" value="${u.id}">
      <input type="number" name="delta" value="10" class="tiny"><button class="btn small">Aapo</button></form></td>
    <td><form method="post" action="/admin/disable" class="inline"><input type="hidden" name="user_id" value="${u.id}">
      <button class="link danger">${u.disabled ? 'Chalu karo' : 'Band karo'}</button></form></td></tr>`).join('')}
  </table>
</section>
<section class="card">
  <h2>Chhela reels</h2>
  <table><tr><th>Id</th><th>User</th><th>Status</th><th>Style</th><th>Date</th><th>Error</th></tr>
  ${jobs.map((j) => `<tr><td>${esc(j.id)}</td><td>${esc(j.email)}</td><td>${esc(j.status)}</td><td>${esc(j.style)}</td><td>${esc(j.created_at)}</td><td>${esc(j.error || '')}</td></tr>`).join('')}
  </table>
</section>` });
}

function legal({ cfg, user, page }) {
  const b = cfg.business;
  const contact = [b.email && `Email: <a href="mailto:${esc(b.email)}">${esc(b.email)}</a>`, b.phone && `Phone: ${esc(b.phone)}`, b.address && `Address: ${esc(b.address)}`]
    .filter(Boolean).join('<br>') || 'Contact details jaldi umerashe.';
  const pages = {
    terms: ['Terms of Service', `
      <p>${esc(b.product)} ${esc(b.name)} dwara chalavay che. Aa service use karine tame aa sharato sweekaro cho.</p>
      <h3>Tamaro content</h3><p>Tame upload karo te video tamaro hovo joie athva tene use karvano hak hovo joie. Gerkanuni, nafrat felavto, bija ni privacy todto ke copyright todto content upload na karo. Aava account band kari shakay.</p>
      <h3>Output</h3><p>Banela reel tamara che. B-roll clips Pexels / Pixabay license hethal aave che; music ane sound effects amara banavela che ane tame reel ma free use kari shako.</p>
      <h3>Credits</h3><p>1 credit = 1 reel. Credits expire nathi thata. Render nishfal thay to credit automatic pacho male che.</p>
      <h3>Service</h3><p>Ame sari service aapvano prayas kariye chie pan 100% uptime ke dar reel perfect hase evi guarantee nathi. Amari javabdari tame chukvela paisa sudhi maryadit che.</p>
      <h3>Files</h3><p>Upload ane reel ${cfg.retentionDays} divas pachi delete thay che.</p>`],
    privacy: ['Privacy Policy', `
      <p>Ame fakt service chalavva mate jaruri mahiti rakhiye chie: naam, email, password (hash karelo), payment record ane tamara video.</p>
      <h3>Video</h3><p>Video amara server par process thay che. Captions mate audio transcription service (ElevenLabs athva OpenAI) ne, ane edit plan mate transcript text Anthropic (Claude) ne mokli shakay che. B-roll mate fakt search shabdo Pexels / Pixabay ne jay che.</p>
      <h3>Payment</h3><p>Payment Razorpay dwara thay che. Card / UPI details amara server par nathi aavti.</p>
      <h3>Delete</h3><p>Original video reel banya pachi delete thay che; reel ${cfg.retentionDays} divas pachi. Account delete karavva ${b.email ? esc(b.email) : 'amaro sampark karo'}.</p>
      <h3>Cookies</h3><p>Fakt login mate ek jaruri cookie. Koi tracking nathi.</p>`],
    refund: ['Refund ane Cancellation', `
      <p>Render nishfal thay to credit automatic pacho male che.</p>
      <p>Na vaparela credits mate kharidi na 7 divas ma refund mangi shako. Refund mul payment method ma 5–7 working divas ma aave che.</p>
      <p>Vaparela credits nu refund nathi, pan reel ma technical khami hoy to amane lakho, ame credit pacho aapishu.</p>
      <p>Refund mate: ${b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : 'Contact page juo'}.</p>`],
    contact: ['Contact', `<p>${esc(b.name)}</p><p>${contact}</p>`],
  };
  const [title, html] = pages[page];
  return layout({ cfg, user, title, body: `<section class="card prose"><h1>${title}</h1>${html}<p class="muted small">Last updated: ${new Date().toISOString().slice(0, 10)}</p></section>` });
}

function message({ cfg, user, title, text, status = 200 }) {
  return { status, html: layout({ cfg, user, title, body: `<section class="card narrow"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a href="/">Home</a></p></section>` }) };
}

module.exports = { esc, layout, landing, authForm, dashboard, jobPage, buy, admin, legal, message };
