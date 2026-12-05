'use strict';
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const show = (el, on) => el && el.classList.toggle('hidden', !on);

  async function api(url, body) {
    const res = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
    let data = {};
    try { data = await res.json(); } catch { /* not json */ }
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  // Confirm buttons.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-confirm]');
    if (b && !confirm(b.dataset.confirm)) e.preventDefault();
  });

  // ---------- upload ----------
  const form = $('#upload');
  if (form) {
    const file = form.querySelector('input[name="video"]');
    const drop = $('#drop');
    const dropText = $('#dropText');
    const bar = $('#upBar');
    const err = $('#upErr');
    file.addEventListener('change', () => {
      if (file.files[0]) dropText.textContent = `${file.files[0].name} (${Math.round(file.files[0].size / 1048576)} MB)`;
    });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      if (e.dataTransfer.files.length) { file.files = e.dataTransfer.files; file.dispatchEvent(new Event('change')); }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      show(err, false);
      if (!file.files[0]) { err.textContent = 'Video pasand karo.'; show(err, true); return; }
      const fd = new FormData();
      // Fields first so the server sees them with the files.
      for (const el of form.elements) {
        if (!el.name || el.type === 'file') continue;
        if (el.type === 'checkbox') fd.append(el.name, el.checked ? 'on' : 'off');
        else if (el.type === 'radio') { if (el.checked) fd.append(el.name, el.value); } else fd.append(el.name, el.value);
      }
      const srt = form.querySelector('input[name="srt"]');
      if (srt && srt.files[0]) fd.append('srt', srt.files[0]);
      fd.append('video', file.files[0]);

      const btn = form.querySelector('button');
      btn.disabled = true;
      show(bar, true);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/jobs');
      xhr.upload.onprogress = (ev) => {
        if (!ev.lengthComputable) return;
        const p = Math.round((ev.loaded / ev.total) * 100);
        bar.querySelector('i').style.width = `${p}%`;
        bar.querySelector('span').textContent = p < 100 ? `Upload ${p}%` : 'Server par save thay che…';
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
        if (xhr.status === 201 && data.url) { location.href = data.url; return; }
        err.textContent = data.error || `Upload na thayu (HTTP ${xhr.status}).`;
        show(err, true); show(bar, false); btn.disabled = false;
      };
      xhr.onerror = () => { err.textContent = 'Internet connection tutyu. Fari try karo.'; show(err, true); show(bar, false); btn.disabled = false; };
      xhr.send(fd);
    });
  }

  // ---------- job page ----------
  const job = $('#job');
  if (job) {
    const id = job.dataset.id;
    const active = (s) => s === 'queued' || s === 'running';
    if (active(job.dataset.status)) {
      const tick = async () => {
        try {
          const j = await api(`/api/jobs/${id}`);
          if (!active(j.status)) { location.reload(); return; }
          const p = Math.round(j.percent);
          $('#progress .bar i').style.width = `${p}%`;
          $('#pct').textContent = `${p}%`;
          $('#step').textContent = j.status === 'queued' ? `Line ma che${j.position ? ` (${j.position} pehla)` : ''}…` : (j.step || '');
        } catch { /* try again */ }
        setTimeout(tick, 2500);
      };
      setTimeout(tick, 1500);
    }
    const cancel = $('#cancel');
    if (cancel) cancel.addEventListener('click', async () => {
      if (!confirm('Cancel karvu che?')) return;
      cancel.disabled = true;
      try { await api(`/api/jobs/${id}/cancel`, {}); } catch (e) { alert(e.message); }
      setTimeout(() => location.reload(), 1200);
    });
    const rr = $('#rerender');
    if (rr) rr.addEventListener('click', async () => {
      rr.disabled = true;
      const captions = [...document.querySelectorAll('#caps .cap')].map((i) => i.value);
      try {
        await api(`/api/jobs/${id}/rerender`, { captions, hook: $('#hook').value });
        location.reload();
      } catch (e) { alert(e.message); rr.disabled = false; }
    });
  }

  // ---------- buy ----------
  document.querySelectorAll('button.buy').forEach((b) => b.addEventListener('click', async () => {
    const err = $('#payErr');
    const ok = $('#payOk');
    show(err, false); show(ok, false);
    b.disabled = true;
    try {
      const o = await api('/api/pay/order', { pack: b.dataset.pack });
      if (typeof window.Razorpay !== 'function') throw new Error('Razorpay load na thayu. Page reload karo.');
      const rzp = new window.Razorpay({
        key: o.keyId, order_id: o.orderId, amount: o.amount, currency: o.currency,
        name: o.name, description: `${o.pack.reels} reels`,
        prefill: { email: o.email, name: o.userName },
        theme: { color: '#7c5cff' },
        handler: async (r) => {
          try {
            const v = await api('/api/pay/verify', r);
            ok.textContent = `Payment thai gayu! Have tamari paase ${v.credits} credits che.`;
            show(ok, true);
            setTimeout(() => { location.href = '/app'; }, 1800);
          } catch (e) { err.textContent = e.message; show(err, true); }
        },
        modal: { ondismiss: () => { b.disabled = false; } },
      });
      rzp.on('payment.failed', (r) => { err.textContent = (r.error && r.error.description) || 'Payment nishfal.'; show(err, true); b.disabled = false; });
      rzp.open();
    } catch (e) {
      err.textContent = e.message; show(err, true); b.disabled = false;
    }
  }));
}());
