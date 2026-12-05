'use strict';
import { understand, toICS, nextOccurrence, VERSION } from './interpreter.js';
import { store } from './store.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let view = 'capture';
let preview = null;

function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2800);
}

const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const fmtDate = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

const whenOf = (t) => (t.dueAt ? fmt(t.dueAt) : t.dueDate ? fmtDate(t.dueDate) : 'Tiada tarikh');
const RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const byPriority = (a, b) => (RANK[a.priority] ?? 9) - (RANK[b.priority] ?? 9) || (Date.parse(a.dueAt || 0) || 9e15) - (Date.parse(b.dueAt || 0) || 9e15);

/* ---------- pratonton ---------- */

function renderPreview() {
  const box = $('#preview');
  if (!preview) { box.innerHTML = ''; return; }

  if (!preview.tasks.length) {
    box.innerHTML = `<div class="card empty">${esc(preview.warnings[0] || 'Tiada tindakan dijumpai.')}</div>`;
    return;
  }

  box.innerHTML = `
    <div class="card">
      <div class="row between">
        <h2>Nemu jumpa ${preview.tasks.length} tugasan</h2>
        <span class="pill ${preview.needsReview ? 'warn' : 'ok'}">${preview.needsReview ? 'Perlu semakan' : 'Sedia'}</span>
      </div>
      <p class="muted">Semak dahulu. Tiada apa disimpan sebelum anda tekan Simpan.</p>
      ${preview.objective ? `<div class="note"><b>Tujuan:</b> ${esc(preview.objective)}</div>` : ''}
      ${preview.warnings.length ? `<div class="note warn"><b>Nemu tidak meneka:</b><ul>${preview.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}

      ${preview.tasks.map((t, i) => `
        <article class="item">
          <label class="pick"><input type="checkbox" data-pick="${i}" checked> <span class="sr">Sertakan</span></label>
          <div class="grow">
            <input class="edit" data-title="${i}" value="${esc(t.title)}" aria-label="Tajuk tugasan ${i + 1}">
            <div class="tags">
              <span class="badge ${t.priority.toLowerCase()}">${esc(t.priority)}</span>
              ${t.owner ? `<span class="tag">${esc(t.owner)}</span>` : ''}
              <span class="tag">${esc(whenOf(t))}</span>
              ${t.repeat !== 'Does not repeat' ? `<span class="tag">${esc(t.repeat)}</span>` : ''}
            </div>
            ${t.brief ? `<p class="brief">${esc(t.brief)}</p>` : ''}
            ${t.checklist.length ? `<ul class="check">${t.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
            ${t.warnings.length ? `<p class="flag">${t.warnings.map(esc).join(' ')}</p>` : ''}
            <details><summary>Teks asal</summary><p class="muted">${esc(t.sourceText)}</p></details>
          </div>
        </article>`).join('')}

      <div class="fields">
        <label>Tarikh dan masa<input type="datetime-local" id="bulkDue"></label>
        <label>Ulangan<select id="bulkRepeat">
          ${['Does not repeat', 'Daily', 'Weekdays', 'Weekly', 'Monthly', 'Yearly'].map((r) => `<option ${preview.tasks[0].repeat === r ? 'selected' : ''}>${r}</option>`).join('')}
        </select></label>
        <label>Penggera<select id="bulkAlarm">
          ${[[0, 'Pada waktunya'], [5, '5 minit sebelum'], [15, '15 minit sebelum'], [30, '30 minit sebelum'], [60, '1 jam sebelum'], [1440, '1 hari sebelum']]
    .map(([v, l]) => `<option value="${v}" ${v === store.settings.alarmMinutes ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label>
      </div>
      <p class="muted sm">Tarikh dan masa di atas hanya dipakai pada tugasan yang belum ada tarikh sendiri.</p>

      <div class="actions">
        <button class="btn ghost" id="cancelPreview">Batal</button>
        <button class="btn primary" id="savePreview">Simpan tugasan</button>
      </div>
    </div>`;

  $('#cancelPreview').onclick = () => { preview = null; renderPreview(); };
  $('#savePreview').onclick = savePreview;
}

function savePreview() {
  const bulkDue = $('#bulkDue').value ? new Date($('#bulkDue').value).toISOString() : null;
  const repeat = $('#bulkRepeat').value;
  const alarmMinutes = Number($('#bulkAlarm').value);

  const chosen = preview.tasks
    .map((task, i) => ({ task, i }))
    .filter(({ i }) => $(`[data-pick="${i}"]`)?.checked)
    .map(({ task, i }) => {
      const title = $(`[data-title="${i}"]`).value.trim() || task.title;
      const dueAt = task.dueAt || bulkDue;
      return {
        ...task,
        title,
        dueAt,
        dueDate: task.dueDate || (bulkDue ? bulkDue.slice(0, 10) : null),
        repeat,
        alarmMinutes,
        dateOrigin: task.dueAt ? task.dateOrigin : bulkDue ? 'confirmed' : task.dateOrigin,
        warnings: dueAt ? task.warnings.filter((w) => !/tarikh|masa/i.test(w)) : task.warnings,
        checklistDone: [],
      };
    });

  if (!chosen.length) { toast('Pilih sekurang-kurangnya satu tugasan.'); return; }

  store.add(chosen);
  store.saveSettings({ alarmMinutes });
  preview = null;
  $('#input').value = '';
  renderPreview();
  switchView('tasks');
  toast(`${chosen.length} tugasan disimpan.`);
}

/* ---------- senarai tugasan ---------- */

function taskCard(t) {
  const done = t.status === 'done';
  const overdue = !done && t.dueAt && Date.parse(t.dueAt) < Date.now();
  const checked = (t.checklistDone || []).filter(Boolean).length;
  return `
    <article class="card task ${done ? 'done' : ''}">
      <div class="item">
        <label class="pick"><input type="checkbox" data-done="${t.id}" ${done ? 'checked' : ''}> <span class="sr">Tandakan siap</span></label>
        <div class="grow">
          <h3>${esc(t.title)}</h3>
          <div class="tags">
            <span class="badge ${t.priority.toLowerCase()}">${esc(t.priority)}</span>
            <span class="tag ${overdue ? 'late' : ''}">${overdue ? 'Lewat · ' : ''}${esc(whenOf(t))}</span>
            ${t.owner ? `<span class="tag">${esc(t.owner)}</span>` : ''}
            ${t.repeat !== 'Does not repeat' ? `<span class="tag">${esc(t.repeat)}</span>` : ''}
            ${t.checklist.length ? `<span class="tag">${checked}/${t.checklist.length}</span>` : ''}
          </div>
          ${t.brief ? `<p class="brief">${esc(t.brief)}</p>` : ''}
          ${t.warnings.length ? `<p class="flag">${t.warnings.map(esc).join(' ')}</p>` : ''}
          ${t.checklist.length ? `<ul class="check">${t.checklist.map((c, i) => `
            <li><label><input type="checkbox" data-step="${t.id}" data-index="${i}" ${t.checklistDone?.[i] ? 'checked' : ''}> ${esc(c)}</label></li>`).join('')}</ul>` : ''}
          ${t.sourceText ? `<details><summary>Teks asal</summary><p class="muted">${esc(t.sourceText)}</p></details>` : ''}
          <div class="actions sm">
            <button class="btn ghost sm" data-ics="${t.id}">Muat turun penggera</button>
            <button class="btn danger sm" data-del="${t.id}">Buang</button>
          </div>
        </div>
      </div>
    </article>`;
}

function renderTasks() {
  const query = ($('#search')?.value || '').toLowerCase();
  const filter = $('#filter')?.value || 'open';
  const all = store.tasks;

  const shown = all
    .filter((t) => (filter === 'all' ? true : filter === 'done' ? t.status === 'done' : t.status !== 'done'))
    .filter((t) => !query || `${t.title} ${t.brief || ''} ${t.owner || ''}`.toLowerCase().includes(query))
    .sort(byPriority);

  const open = all.filter((t) => t.status !== 'done').length;
  $('#counts').innerHTML = `
    <div class="metric"><span>Semua</span><b>${all.length}</b></div>
    <div class="metric"><span>Belum siap</span><b>${open}</b></div>
    <div class="metric"><span>Siap</span><b>${all.length - open}</b></div>`;

  $('#taskList').innerHTML = shown.length
    ? shown.map(taskCard).join('')
    : `<div class="card empty">${all.length ? 'Tiada yang sepadan.' : 'Belum ada tugasan. Tampal arahan di tab Faham.'}</div>`;

  bindTaskEvents();
}

function bindTaskEvents() {
  $$('[data-done]').forEach((box) => {
    box.onchange = () => {
      const id = box.dataset.done;
      const task = store.tasks.find((t) => t.id === id);
      if (!task) return;
      if (box.checked && task.repeat !== 'Does not repeat' && task.dueAt) {
        const next = nextOccurrence(task.dueAt, task.repeat);
        store.update(id, { status: 'open', dueAt: next, dueDate: next.slice(0, 10), checklistDone: [], lastCompletedAt: new Date().toISOString() });
        toast('Siap. Tugasan berulang dialih ke tarikh berikutnya.');
      } else {
        store.update(id, { status: box.checked ? 'done' : 'open' });
      }
    };
  });

  $$('[data-step]').forEach((box) => {
    box.onchange = () => {
      const task = store.tasks.find((t) => t.id === box.dataset.step);
      if (!task) return;
      const list = [...(task.checklistDone || [])];
      list[Number(box.dataset.index)] = box.checked;
      store.update(task.id, { checklistDone: list });
    };
  });

  $$('[data-del]').forEach((btn) => {
    btn.onclick = () => { if (confirm('Buang tugasan ini?')) { store.remove(btn.dataset.del); toast('Dibuang.'); } };
  });

  $$('[data-ics]').forEach((btn) => {
    btn.onclick = () => {
      const task = store.tasks.find((t) => t.id === btn.dataset.ics);
      const ics = task && toICS(task, { alarmMinutes: task.alarmMinutes ?? store.settings.alarmMinutes });
      if (!ics) { toast('Tetapkan tarikh dan masa dahulu.'); return; }
      download(`${task.title.replace(/[^a-z0-9]+/gi, '-').slice(0, 40) || 'nemu'}.ics`, ics, 'text/calendar');
      toast('Buka fail itu untuk menghidupkan penggera.');
    };
  });
}

/* ---------- hari ini ---------- */

function renderToday() {
  const items = store.tasks.filter((t) => t.status !== 'done').sort(byPriority);
  const next = items[0];
  $('#todayList').innerHTML = next
    ? `<article class="card now">
        <span class="pill ok">Buat dahulu</span>
        <h2>${esc(next.title)}</h2>
        <div class="tags"><span class="badge ${next.priority.toLowerCase()}">${esc(next.priority)}</span><span class="tag">${esc(whenOf(next))}</span></div>
        ${next.brief ? `<p class="brief">${esc(next.brief)}</p>` : ''}
      </article>` + items.slice(1, 8).map(taskCard).join('')
    : '<div class="card empty">Tiada yang menunggu. Tenang.</div>';
  bindTaskEvents();
}

/* ---------- tetapan ---------- */

function renderSettings() {
  const s = store.settings;
  $('#settingsBody').innerHTML = `
    <div class="card">
      <h3>Nama</h3>
      <input id="setName" value="${esc(s.name)}" placeholder="Pilihan">
    </div>
    <div class="card">
      <h3>Tema</h3>
      <div class="tags">${['auto', 'light', 'dark'].map((t) => `<button class="btn ghost sm" data-theme="${t}" aria-pressed="${s.theme === t}">${t}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h3>Peringatan</h3>
      <p class="muted sm">Peranti ini sahaja. Nemu hanya memberi peringatan apabila aplikasi dibuka. Untuk penggera yang berbunyi walaupun aplikasi tertutup, muat turun fail kalendar pada tugasan.</p>
      <label>Masa lalai untuk tugasan tanpa jam<input type="time" id="setTime" value="${esc(s.reminderTime)}"></label>
      <button class="btn ghost sm" id="askNotify">Benarkan pemberitahuan</button>
    </div>
    <div class="card">
      <h3>Data anda</h3>
      <p class="muted sm">Semuanya tersimpan dalam peranti ini sahaja. Tiada apa dihantar ke mana-mana pelayan.</p>
      <div class="actions sm">
        <button class="btn ghost sm" id="exportData">Muat turun salinan</button>
        <button class="btn ghost sm" id="importData">Pulihkan salinan</button>
        <button class="btn danger sm" id="clearDone">Buang yang siap</button>
      </div>
      <input type="file" id="importFile" accept="application/json" hidden>
    </div>
    <p class="muted sm">Nemu ${esc(VERSION)}</p>`;

  $('#setName').onchange = (e) => { store.saveSettings({ name: e.target.value.trim().slice(0, 40) }); toast('Disimpan.'); };
  $('#setTime').onchange = (e) => { store.saveSettings({ reminderTime: e.target.value || '09:00' }); toast('Disimpan.'); };
  $$('[data-theme]').forEach((b) => { b.onclick = () => { store.saveSettings({ theme: b.dataset.theme }); applyTheme(); renderSettings(); }; });
  $('#askNotify').onclick = async () => {
    if (!('Notification' in window)) { toast('Pelayar ini tidak menyokong pemberitahuan.'); return; }
    toast(`Pemberitahuan: ${await Notification.requestPermission()}`);
  };
  $('#exportData').onclick = () => download('nemu-backup.json', JSON.stringify(store.snapshot(), null, 2), 'application/json');
  $('#importData').onclick = () => $('#importFile').click();
  $('#importFile').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      store.replaceAll(JSON.parse(await file.text()));
      toast('Data dipulihkan.');
      renderSettings();
    } catch (error) { toast(error.message); }
    e.target.value = '';
  };
  $('#clearDone').onclick = () => { if (confirm('Buang semua tugasan yang siap?')) { store.clearDone(); toast('Dibuang.'); } };
}

/* ---------- rangka ---------- */

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function applyTheme() {
  const t = store.settings.theme;
  document.documentElement.dataset.theme = t === 'auto' ? '' : t;
}

const TITLES = { capture: 'Faham', today: 'Hari ini', tasks: 'Tugasan', settings: 'Tetapan' };

function switchView(id) {
  view = id;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  $$('[data-view]').forEach((b) => {
    const on = b.dataset.view === id;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#pageTitle').textContent = TITLES[id];
  if (id === 'tasks') renderTasks();
  if (id === 'today') renderToday();
  if (id === 'settings') renderSettings();
}

/* ---------- peringatan dalam aplikasi ---------- */

function checkReminders() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now();
  for (const task of store.tasks) {
    if (task.status === 'done' || task.notifiedAt || !task.dueAt) continue;
    if (Date.parse(task.dueAt) <= now) {
      new Notification(task.title, { body: task.brief || 'Tugasan Nemu sudah sampai masanya.', tag: `nemu-${task.id}` });
      store.update(task.id, { notifiedAt: new Date().toISOString() });
    }
  }
}

/* ---------- mula ---------- */

$$('[data-view]').forEach((b) => { b.onclick = () => switchView(b.dataset.view); });

$('#understand').onclick = () => {
  const text = $('#input').value;
  if (!text.trim()) { toast('Tampal arahan dahulu.'); return; }
  try {
    preview = understand(text);
    renderPreview();
    $('#preview').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    $('#preview').innerHTML = `<div class="card empty">Gagal memahami teks: ${esc(error.message)}</div>`;
  }
};

$('#clear').onclick = () => { $('#input').value = ''; preview = null; renderPreview(); $('#input').focus(); };

$('#input').onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') $('#understand').click(); };

$$('[data-sample]').forEach((b) => {
  const samples = {
    sales: 'Dear MPs,\nMoving forward, please submit the daily sales update at 2:00 PM, 6:00 PM and 10:00 PM (EOD).\nPlease refer to the Daily Sales Record and calculate the remaining balance.',
    roles: '1. DM Responsibility\n- DM must brief BM and ABM on the Sales KPI posters.\n2. ABM Responsibility\n- During store visits, ABM must brief MP.\n3. Poster Display at Store\n- Print, laminate and display both posters in the RA area.\nOBJECTIVE\n- Raise sales awareness across all stores.',
    simple: 'Call the dentist tomorrow at 9 AM.',
    vague: 'Finish the report next week sometime.',
    malay: 'Esok pukul 9 pagi semak stok, kira baki dan hantar laporan kepada pengurus.',
  };
  b.onclick = () => { $('#input').value = samples[b.dataset.sample]; $('#understand').click(); };
});

$('#search').oninput = renderTasks;
$('#filter').onchange = renderTasks;

store.subscribe(() => {
  if (view === 'tasks') renderTasks();
  if (view === 'today') renderToday();
});

applyTheme();
switchView('capture');
checkReminders();
setInterval(checkReminders, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
