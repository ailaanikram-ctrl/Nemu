'use strict';
import { understand, toICS, nextOccurrence, VERSION } from './interpreter.js';
import { store } from './store.js';
import { t, setLanguage, getCurrentLanguage } from './i18n.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let view = 'capture';
let preview = null;
let editingCountdown = null;

/* ---------- utilities ---------- */

function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2800);
}

const fmt = (iso, lang) => {
  if (!iso) return '';
  const locale = lang === 'en' ? 'en-US' : 'ms-MY';
  return new Date(iso).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

const fmtDate = (d, lang) => {
  if (!d) return '';
  const locale = lang === 'en' ? 'en-US' : 'ms-MY';
  return new Date(d + 'T00:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
};

const whenOf = (task) => {
  const lang = getCurrentLanguage();
  return task.dueAt ? fmt(task.dueAt, lang) : task.dueDate ? fmtDate(task.dueDate, lang) : t('task_no_date');
};

const RANK = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const byPriority = (a, b) => (RANK[a.priority] ?? 9) - (RANK[b.priority] ?? 9) || (Date.parse(a.dueAt || 0) || 9e15) - (Date.parse(b.dueAt || 0) || 9e15);

function daysBetween(date1, date2) {
  const ms = new Date(date2) - new Date(date1);
  return Math.ceil(ms / 86400000);
}

/* ---------- samples ---------- */

const SAMPLES = {
  sales: `Dear MPs,
Moving forward, please submit the daily sales update at 2:00 PM, 6:00 PM and 10:00 PM (EOD).
Please refer to the Daily Sales Record.`,

  roles: `1. DM Responsibility
- DM must brief BM and ABM on the posters.

2. ABM Responsibility
- During store visits, ABM must brief MP.

3. Poster Display at Store
- Print, laminate and display both posters.

OBJECTIVE
- Raise sales awareness.`,

  simple: 'Call the dentist tomorrow at 9 AM.',

  vague: 'Finish the report next week.',

  malay: 'Esok pukul 9 pagi semak stok, kira baki dan hantar laporan.'
};

/* ---------- preview ---------- */

function renderPreview() {
  const box = $('#preview');
  if (!preview) { box.innerHTML = ''; return; }

  if (!preview.tasks.length) {
    box.innerHTML = `<div class="card empty">${esc(preview.warnings[0] || t('preview_no_action'))}</div>`;
    return;
  }

  const repeatOptions = ['Does not repeat', 'Daily', 'Weekdays', 'Weekly', 'Monthly', 'Yearly'];
  const alarmOptions = [
    [0, t('settings_alarm_0')],
    [5, t('settings_alarm_5')],
    [15, t('settings_alarm_15')],
    [30, t('settings_alarm_30')],
    [60, t('settings_alarm_60')],
    [1440, t('settings_alarm_1440')]
  ];

  box.innerHTML = `
    <div class="card">
      <div class="row between">
        <h2>${t('preview_found')} ${preview.tasks.length} ${t('preview_tasks')}</h2>
        <span class="pill ${preview.needsReview ? 'warn' : 'ok'}">${preview.needsReview ? t('preview_needs_review') : t('preview_ready')}</span>
      </div>
      <p class="muted">${t('preview_check')}</p>
      ${preview.objective ? `<div class="note"><b>${t('preview_objective')}</b> ${esc(preview.objective)}</div>` : ''}
      ${preview.warnings.length ? `<div class="note warn"><b>${t('preview_no_guess')}</b><ul>${preview.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}

      ${preview.tasks.map((task, i) => {
        const priorityKey = `priority_${task.priority.toLowerCase()}`;
        const repeatKey = task.repeat === 'Does not repeat' ? 'repeat_none' : `repeat_${task.repeat.toLowerCase()}`;
        return `
        <article class="item">
          <label class="pick"><input type="checkbox" data-pick="${i}" checked> <span class="sr">${t('preview_include')}</span></label>
          <div class="grow">
            <input class="edit" data-title="${i}" value="${esc(task.title)}" aria-label="${t('preview_tasks')} ${i + 1}">
            <div class="tags">
              <span class="badge ${task.priority.toLowerCase()}">${t(priorityKey)}</span>
              ${task.owner ? `<span class="tag">${esc(task.owner)}</span>` : ''}
              <span class="tag">${esc(whenOf(task))}</span>
              ${task.repeat !== 'Does not repeat' ? `<span class="tag">${t(repeatKey)}</span>` : ''}
            </div>
            ${task.brief ? `<p class="brief">${esc(task.brief)}</p>` : ''}
            ${task.checklist.length ? `<ul class="check">${task.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
            ${task.warnings.length ? `<p class="flag">${task.warnings.map(esc).join(' ')}</p>` : ''}
            <details><summary>${t('preview_source')}</summary><p class="muted">${esc(task.sourceText)}</p></details>
          </div>
        </article>`;
      }).join('')}

      <div class="fields">
        <label>${t('preview_bulk_due')}<input type="datetime-local" id="bulkDue"></label>
        <label>${t('preview_bulk_repeat')}<select id="bulkRepeat">
          ${repeatOptions.map((r) => {
            const key = r === 'Does not repeat' ? 'repeat_none' : `repeat_${r.toLowerCase()}`;
            return `<option value="${r}" ${preview.tasks[0].repeat === r ? 'selected' : ''}>${t(key)}</option>`;
          }).join('')}
        </select></label>
        <label>${t('preview_bulk_alarm')}<select id="bulkAlarm">
          ${alarmOptions.map(([v, label]) => `<option value="${v}" ${v === store.settings.alarmMinutes ? 'selected' : ''}>${label}</option>`).join('')}
        </select></label>
      </div>
      <p class="muted sm">${t('preview_bulk_note')}</p>

      <div class="actions">
        <button class="btn ghost" id="cancelPreview">${t('preview_cancel')}</button>
        <button class="btn primary" id="savePreview">${t('preview_save')}</button>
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
        warnings: dueAt ? task.warnings.filter((w) => !/tarikh|masa|date|time/i.test(w)) : task.warnings,
        checklistDone: [],
      };
    });

  if (!chosen.length) {
    toast(getCurrentLanguage() === 'ms' ? 'Pilih sekurang-kurangnya satu tugasan.' : 'Select at least one task.');
    return;
  }

  store.add(chosen);
  store.saveSettings({ alarmMinutes });
  preview = null;
  $('#input').value = '';
  renderPreview();
  switchView('tasks');
  toast(t('toast_saved'));
}

/* ---------- task card ---------- */

function taskCard(task) {
  const done = task.status === 'done';
  const overdue = !done && task.dueAt && Date.parse(task.dueAt) < Date.now();
  const checked = (task.checklistDone || []).filter(Boolean).length;
  const priorityKey = `priority_${task.priority.toLowerCase()}`;
  const repeatKey = task.repeat === 'Does not repeat' ? 'repeat_none' : `repeat_${task.repeat.toLowerCase()}`;

  return `
    <article class="card task ${done ? 'done' : ''}">
      <div class="item">
        <label class="pick">
          <input type="checkbox" data-done="${task.id}" ${done ? 'checked' : ''}>
          <span class="sr">${t('task_mark_done')}</span>
        </label>
        <div class="grow">
          <h3>${esc(task.title)}</h3>
          <div class="tags">
            <span class="badge ${task.priority.toLowerCase()}">${t(priorityKey)}</span>
            <span class="tag ${overdue ? 'late' : ''}">${overdue ? '🔥 ' : ''}${esc(whenOf(task))}</span>
            ${task.owner ? `<span class="tag">👤 ${esc(task.owner)}</span>` : ''}
            ${task.repeat !== 'Does not repeat' ? `<span class="tag">🔄 ${t(repeatKey)}</span>` : ''}
            ${task.checklist.length ? `<span class="tag">✓ ${checked}/${task.checklist.length}</span>` : ''}
          </div>
          ${task.brief ? `<p class="brief">${esc(task.brief)}</p>` : ''}
          ${task.warnings.length ? `<p class="flag">${task.warnings.map(esc).join(' ')}</p>` : ''}
          ${task.checklist.length ? `<ul class="check">${task.checklist.map((c, i) => `
            <li><label>
              <input type="checkbox" data-step="${task.id}" data-index="${i}" ${task.checklistDone?.[i] ? 'checked' : ''}>
              ${esc(c)}
            </label></li>`).join('')}</ul>` : ''}
          ${task.sourceText ? `<details><summary>${t('preview_source')}</summary><p class="muted">${esc(task.sourceText)}</p></details>` : ''}
          <div class="actions sm">
            ${task.dueAt ? `<button class="btn ghost sm" data-ics="${task.id}">📅 ${t('task_download_ics')}</button>` : ''}
            <button class="btn danger sm" data-del="${task.id}">${t('task_delete')}</button>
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
    .filter((task) => (filter === 'all' ? true : filter === 'done' ? task.status === 'done' : task.status !== 'done'))
    .filter((task) => !query || `${task.title} ${task.brief || ''} ${task.owner || ''}`.toLowerCase().includes(query))
    .sort(byPriority);

  const open = all.filter((task) => task.status !== 'done').length;
  const today = all.filter((task) => {
    if (!task.dueDate || task.status === 'done') return false;
    return task.dueDate === new Date().toISOString().slice(0, 10);
  }).length;
  const overdue = all.filter((task) => {
    if (task.status === 'done' || !task.dueAt) return false;
    return Date.parse(task.dueAt) < Date.now();
  }).length;

  $('#counts').innerHTML = `
    <div class="metric">
      <div class="metric-value">${all.length}</div>
      <div class="metric-label">${t('metric_total')}</div>
    </div>
    <div class="metric">
      <div class="metric-value">${open}</div>
      <div class="metric-label">${t('metric_open')}</div>
    </div>
    <div class="metric">
      <div class="metric-value">${all.length - open}</div>
      <div class="metric-label">${t('metric_done')}</div>
    </div>
    <div class="metric">
      <div class="metric-value">${today}</div>
      <div class="metric-label">${t('metric_today')}</div>
    </div>
    <div class="metric">
      <div class="metric-value">${overdue}</div>
      <div class="metric-label">${t('metric_overdue')}</div>
    </div>`;

  $('#taskList').innerHTML = shown.length
    ? shown.map(taskCard).join('')
    : `<div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <h3>${filter === 'done' ? t('tasks_empty_done') : query ? t('tasks_empty_search') : t('tasks_empty_open')}</h3>
      </div>`;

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
        store.update(id, {
          status: 'open',
          dueAt: next,
          dueDate: next.slice(0, 10),
          checklistDone: [],
          lastCompletedAt: new Date().toISOString()
        });
        toast(getCurrentLanguage() === 'ms' ? 'Siap. Tugasan dialih ke tarikh berikutnya.' : 'Done. Task moved to next occurrence.');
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

  $$('[data-ics]').forEach((btn) => {
    btn.onclick = () => {
      const task = store.tasks.find((t) => t.id === btn.dataset.ics);
      if (!task) return;
      const ics = toICS(task, store.settings);
      if (!ics) {
        toast(getCurrentLanguage() === 'ms' ? 'Tugasan perlu tarikh dan masa.' : 'Task needs date and time.');
        return;
      }
      const blob = new Blob([ics], { type: 'text/calendar' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${task.title.slice(0, 30)}.ics`;
      a.click();
      URL.revokeObjectURL(url);
      toast(getCurrentLanguage() === 'ms' ? 'Fail .ics dimuat turun' : '.ics file downloaded');
    };
  });

  $$('[data-del]').forEach((btn) => {
    btn.onclick = () => {
      if (confirm(getCurrentLanguage() === 'ms' ? 'Padam tugasan ini?' : 'Delete this task?')) {
        store.remove(btn.dataset.del);
        toast(t('toast_deleted'));
      }
    };
  });
}

/* ---------- today view ---------- */

function renderToday() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const all = store.tasks.filter((t) => t.status !== 'done');

  const todayTasks = all.filter((t) => t.dueDate === today).sort(byPriority);
  const upcoming = all.filter((t) => t.dueDate && t.dueDate > today).sort(byPriority).slice(0, 5);
  const overdue = all.filter((t) => t.dueAt && Date.parse(t.dueAt) < now).sort(byPriority);

  let html = '';

  if (overdue.length) {
    html += `<div class="card" style="border-left: 4px solid var(--bad);">
      <h3 style="color: var(--bad);">⚠️ ${getCurrentLanguage() === 'ms' ? 'Lewat' : 'Overdue'} (${overdue.length})</h3>
      ${overdue.slice(0, 3).map(taskCard).join('')}
    </div>`;
  }

  if (todayTasks.length) {
    html += `<h2 style="margin: var(--space-lg) 0 var(--space-md);">${t('today_next_action')}</h2>`;
    html += todayTasks.map(taskCard).join('');
  }

  if (upcoming.length) {
    html += `<h2 style="margin: var(--space-xl) 0 var(--space-md);">${t('today_upcoming')}</h2>`;
    html += upcoming.map(taskCard).join('');
  }

  if (!html) {
    html = `<div class="empty-state">
      <div class="empty-state-icon">✨</div>
      <h3>${t('today_empty')}</h3>
    </div>`;
  }

  $('#todayList').innerHTML = html;
  bindTaskEvents();
}

/* ---------- countdown view ---------- */

const COUNTDOWN_COLORS = {
  birthday: { bg: '#ec4899', light: '#f472b6' },
  anniversary: { bg: '#ef4444', light: '#f87171' },
  deadline: { bg: '#f59e0b', light: '#fbbf24' },
  holiday: { bg: '#8b5cf6', light: '#a78bfa' },
  event: { bg: '#06b6d4', light: '#22d3ee' },
  other: { bg: '#6366f1', light: '#818cf8' }
};

const COUNTDOWN_GRADIENTS = [
  'linear-gradient(135deg, #ff6b9d, #c44569)',
  'linear-gradient(135deg, #f093fb, #f5576c)',
  'linear-gradient(135deg, #4facfe, #00f2fe)',
  'linear-gradient(135deg, #43e97b, #38f9d7)',
  'linear-gradient(135deg, #fa709a, #fee140)',
  'linear-gradient(135deg, #30cfd0, #330867)',
  'linear-gradient(135deg, #a8edea, #fed6e3)',
  'linear-gradient(135deg, #ff9a9e, #fecfef)',
  'linear-gradient(135deg, #667eea, #764ba2)',
  'linear-gradient(135deg, #f6d365, #fda085)',
  'linear-gradient(135deg, #0a84ff, #5e5ce6)',
  'linear-gradient(135deg, #1a1a2e, #16213e)'
];

const CAT_EMOJI = {
  birthday: '🎂', anniversary: '💝', deadline: '📅',
  holiday: '🎉', event: '📌', other: '⭐'
};

function timeRemaining(dateStr) {
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  const diffMs = target - now;
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  return { days, hours, minutes, totalMs: diffMs };
}

function renderCountdowns() {
  const countdowns = store.countdowns.slice().sort((a, b) => {
    return daysBetween(new Date(), a.date) - daysBetween(new Date(), b.date);
  });

  let html = '';

  if (countdowns.length) {
    html += '<div class="cd-list">';
    html += countdowns.map((cd) => {
      const { days, hours, minutes } = timeRemaining(cd.date);
      const isToday = days === 0;
      const isOverdue = days < 0;
      const gradient = cd.gradient || COUNTDOWN_GRADIENTS[0];
      const lang = getCurrentLanguage();

      const dateStr = new Date(cd.date + 'T00:00:00').toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-US', {
        day: 'numeric', month: 'short', year: 'numeric'
      });

      let daysDisplay;
      let timeDisplay = '';
      let cardClass = '';

      if (isToday) {
        daysDisplay = lang === 'ms' ? 'Hari Ini!' : 'Today!';
        cardClass = 'today';
      } else if (isOverdue) {
        daysDisplay = `${Math.abs(days)} ${lang === 'ms' ? 'hari lepas' : 'days ago'}`;
        cardClass = 'overdue';
      } else {
        daysDisplay = `${days} ${lang === 'ms' ? (days === 1 ? 'hari' : 'hari') : (days === 1 ? 'day' : 'days')}`;
        timeDisplay = `${hours} ${lang === 'ms' ? 'jam' : 'hrs'}, ${minutes} ${lang === 'ms' ? 'minit' : 'min'}`;
      }

      const bgStyle = cd.photo
        ? `background-image: url('${esc(cd.photo)}');`
        : '';

      const gradientBg = !cd.photo
        ? `<div class="cd-gradient-bg" style="background: ${gradient};"></div>`
        : '';

      return `<div class="cd-card ${cardClass}" data-cd-id="${esc(cd.id)}">
        ${cd.photo ? `<div class="cd-bg" style="${bgStyle}"></div>` : gradientBg}
        <div class="cd-overlay"></div>
        <div class="cd-actions">
          <button class="cd-icon-btn" data-edit-cd="${esc(cd.id)}" title="${t('countdown_edit')}">✎</button>
          <button class="cd-icon-btn danger" data-del-cd="${esc(cd.id)}" title="${t('countdown_delete')}">×</button>
        </div>
        <div class="cd-content">
          <div>
            <h3 class="cd-title">${esc(cd.title)}</h3>
            <div class="cd-meta-badges">
              ${cd.repeat ? `<span class="cd-badge repeating">${lang === 'ms' ? 'Berulang' : 'Repeating'}</span>` : ''}
              <span class="cd-badge">${CAT_EMOJI[cd.category] || '⭐'} ${t(`countdown_category_${cd.category}`).replace(/^[^\s]+\s/, '')}</span>
            </div>
          </div>
          <div class="cd-bottom">
            <div class="cd-days">${daysDisplay}</div>
            ${timeDisplay ? `<div class="cd-time">${timeDisplay}</div>` : ''}
            <div class="cd-date-text">${dateStr}${cd.repeat ? (lang === 'ms' ? ' · Setiap tahun' : ' · Every year') : ''}</div>
          </div>
        </div>
      </div>`;
    }).join('');
    html += '</div>';
  } else {
    html += `<div class="empty-state">
      <div class="empty-state-icon">📸</div>
      <h3>${t('countdown_empty')}</h3>
    </div>`;
  }

  html += `<button class="cd-add-btn" id="addCountdown">
    <span style="font-size: 20px;">+</span> ${t('countdown_add')}
  </button>`;

  $('#countdownList').innerHTML = html;
  bindCountdownEvents();
}

function bindCountdownEvents() {
  const addBtn = $('#addCountdown');
  if (addBtn) addBtn.onclick = (e) => {
    e.stopPropagation();
    editingCountdown = null;
    openCountdownModal(null);
  };

  $$('[data-edit-cd]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const cd = store.countdowns.find((c) => c.id === btn.dataset.editCd);
      if (cd) {
        editingCountdown = cd;
        openCountdownModal(cd);
      }
    };
  });

  $$('[data-del-cd]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      if (confirm(getCurrentLanguage() === 'ms' ? 'Padam tarikh penting ini?' : 'Delete this important date?')) {
        store.removeCountdown(btn.dataset.delCd);
        toast(t('toast_deleted'));
      }
    };
  });

  // Click card to edit
  $$('.cd-card').forEach((card) => {
    card.onclick = (e) => {
      if (e.target.closest('.cd-actions')) return;
      const id = card.dataset.cdId;
      const cd = store.countdowns.find((c) => c.id === id);
      if (cd) {
        editingCountdown = cd;
        openCountdownModal(cd);
      }
    };
  });
}

let modalState = { photo: null, gradient: null, category: 'birthday', repeat: false };

function openCountdownModal(cd) {
  modalState = {
    photo: cd?.photo || null,
    gradient: cd?.gradient || COUNTDOWN_GRADIENTS[0],
    category: cd?.category || 'birthday',
    repeat: cd?.repeat || false
  };

  const lang = getCurrentLanguage();
  const categories = ['birthday', 'anniversary', 'deadline', 'holiday', 'event', 'other'];

  const modal = document.createElement('div');
  modal.className = 'cd-modal';
  modal.id = 'cdModal';
  modal.innerHTML = `
    <div class="cd-form" onclick="event.stopPropagation()">
      <div class="row between" style="align-items: center; margin-bottom: 16px;">
        <h2 style="margin: 0;">${cd ? t('countdown_edit') : t('countdown_add')}</h2>
        <button class="cd-icon-btn" id="closeCdModal" style="background: var(--panel-2); color: var(--ink);">×</button>
      </div>

      <div class="cd-preview" id="cdPreview"></div>

      <label>${t('countdown_title_label')}
        <input type="text" id="cdTitle" value="${cd ? esc(cd.title) : ''}" placeholder="${esc(t('countdown_title_placeholder'))}" autofocus>
      </label>

      <label>${t('countdown_date_label')}
        <input type="date" id="cdDate" value="${cd ? esc(cd.date) : ''}">
      </label>

      <label>${lang === 'ms' ? 'Foto Latar (Pilihan)' : 'Background Photo (Optional)'}
        <label class="photo-upload" for="cdPhoto">
          <div class="photo-upload-icon">📸</div>
          <div id="photoLabel">${modalState.photo ? (lang === 'ms' ? '✓ Foto dipilih' : '✓ Photo selected') : (lang === 'ms' ? 'Tap untuk pilih foto' : 'Tap to choose photo')}</div>
          <input type="file" id="cdPhoto" accept="image/*">
        </label>
      </label>

      ${modalState.photo ? '' : `
      <label>${lang === 'ms' ? 'Atau Pilih Warna' : 'Or Choose Color'}
        <div class="gradient-grid" id="gradientGrid">
          ${COUNTDOWN_GRADIENTS.map((g, i) => `<button type="button" class="gradient-btn ${g === modalState.gradient ? 'selected' : ''}" data-gradient="${esc(g)}" style="background: ${g};"></button>`).join('')}
        </div>
      </label>
      `}

      <label>${t('countdown_category_label')}
        <div class="category-grid">
          ${categories.map((cat) => `
            <button type="button" class="category-btn ${cat === modalState.category ? 'selected' : ''}" data-category="${cat}">
              <span class="category-btn-emoji">${CAT_EMOJI[cat]}</span>
              ${t(`countdown_category_${cat}`).replace(/^[^\s]+\s/, '')}
            </button>
          `).join('')}
        </div>
      </label>

      <div class="toggle-row">
        <label for="cdRepeat">${t('countdown_repeat_label')}</label>
        <div class="toggle-switch ${modalState.repeat ? 'on' : ''}" id="cdRepeatToggle"></div>
      </div>

      <div class="actions" style="margin-top: 24px;">
        <button class="btn ghost" id="cancelCdModal" style="flex: 1;">${t('countdown_cancel')}</button>
        <button class="btn primary" id="saveCdModal" style="flex: 2;">${t('countdown_save')}</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  modal.onclick = closeCountdownModal;

  const updatePreview = () => {
    const title = $('#cdTitle').value || (lang === 'ms' ? 'Hari Jadi Isteri' : 'Wife Birthday');
    const date = $('#cdDate').value;
    let daysDisplay = '81';
    let timeDisplay = '9 hrs, 2 min';

    if (date) {
      const { days, hours, minutes } = timeRemaining(date);
      if (days === 0) { daysDisplay = lang === 'ms' ? 'Hari Ini!' : 'Today!'; timeDisplay = ''; }
      else if (days < 0) { daysDisplay = `${Math.abs(days)} ${lang === 'ms' ? 'hari lepas' : 'days ago'}`; timeDisplay = ''; }
      else { daysDisplay = `${days} ${lang === 'ms' ? 'hari' : 'days'}`; timeDisplay = `${hours} ${lang === 'ms' ? 'jam' : 'hrs'}, ${minutes} ${lang === 'ms' ? 'minit' : 'min'}`; }
    }

    const bgHtml = modalState.photo
      ? `<div class="cd-bg" style="background-image: url('${modalState.photo}');"></div>`
      : `<div class="cd-gradient-bg" style="background: ${modalState.gradient};"></div>`;

    $('#cdPreview').innerHTML = `
      ${bgHtml}
      <div class="cd-overlay"></div>
      <div class="cd-content">
        <div>
          <h3 class="cd-title">${esc(title)}</h3>
          <div class="cd-meta-badges">
            ${modalState.repeat ? `<span class="cd-badge repeating">${lang === 'ms' ? 'Berulang' : 'Repeating'}</span>` : ''}
          </div>
        </div>
        <div class="cd-bottom">
          <div class="cd-days">${daysDisplay}</div>
          ${timeDisplay ? `<div class="cd-time">${timeDisplay}</div>` : ''}
        </div>
      </div>
    `;
  };

  updatePreview();

  $('#cdTitle').addEventListener('input', updatePreview);
  $('#cdDate').addEventListener('change', updatePreview);

  $('#cdPhoto').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast(lang === 'ms' ? 'Foto terlalu besar. Max 2MB.' : 'Photo too large. Max 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      // Compress via canvas
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 800;
        let w = img.width, h = img.height;
        if (w > h && w > maxDim) { h = h * maxDim / w; w = maxDim; }
        else if (h > maxDim) { w = w * maxDim / h; h = maxDim; }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        modalState.photo = canvas.toDataURL('image/jpeg', 0.75);
        $('#photoLabel').textContent = lang === 'ms' ? '✓ Foto dipilih' : '✓ Photo selected';
        updatePreview();
        // Hide gradient picker if photo chosen
        const gg = $('#gradientGrid');
        if (gg) gg.closest('label').style.display = 'none';
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  $$('#gradientGrid .gradient-btn').forEach((btn) => {
    btn.onclick = () => {
      modalState.gradient = btn.dataset.gradient;
      modalState.photo = null;
      $$('#gradientGrid .gradient-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      $('#photoLabel').textContent = lang === 'ms' ? 'Tap untuk pilih foto' : 'Tap to choose photo';
      updatePreview();
    };
  });

  $$('.category-btn').forEach((btn) => {
    btn.onclick = () => {
      modalState.category = btn.dataset.category;
      $$('.category-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    };
  });

  $('#cdRepeatToggle').onclick = () => {
    modalState.repeat = !modalState.repeat;
    $('#cdRepeatToggle').classList.toggle('on', modalState.repeat);
    updatePreview();
  };

  $('#closeCdModal').onclick = closeCountdownModal;
  $('#cancelCdModal').onclick = closeCountdownModal;
  $('#saveCdModal').onclick = saveCountdownForm;
}

function closeCountdownModal() {
  const modal = $('#cdModal');
  if (modal) modal.remove();
  editingCountdown = null;
}

function saveCountdownForm() {
  const title = $('#cdTitle').value.trim();
  const date = $('#cdDate').value;

  if (!title || !date) {
    toast(getCurrentLanguage() === 'ms' ? 'Sila isi tajuk dan tarikh.' : 'Please fill in title and date.');
    return;
  }

  const data = {
    title, date,
    category: modalState.category,
    repeat: modalState.repeat,
    photo: modalState.photo || null,
    gradient: modalState.photo ? null : modalState.gradient
  };

  const wasEditing = editingCountdown;
  closeCountdownModal();

  if (wasEditing) store.updateCountdown(wasEditing.id, data);
  else store.addCountdown(data);

  renderCountdowns();
  toast(t('toast_saved'));
}

/* ---------- settings ---------- */

function renderSettings() {
  const s = store.settings;
  const themeOptions = [
    ['auto', t('settings_theme_auto')],
    ['light', t('settings_theme_light')],
    ['dark', t('settings_theme_dark')]
  ];

  $('#settingsBody').innerHTML = `
    <div class="card">
      <h3>${t('settings_language')}</h3>
      <div class="fields">
        <label>
          <select id="langSelect">
            <option value="ms" ${s.language === 'ms' ? 'selected' : ''}>${t('settings_language_ms')}</option>
            <option value="en" ${s.language === 'en' ? 'selected' : ''}>${t('settings_language_en')}</option>
          </select>
        </label>
      </div>
    </div>

    <div class="card">
      <h3>${t('settings_theme')}</h3>
      <div class="fields">
        <label>
          <select id="themeSelect">
            ${themeOptions.map(([val, label]) => `<option value="${val}" ${s.theme === val ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>
      </div>
    </div>

    <div class="card">
      <h3>${t('settings_name')}</h3>
      <div class="fields">
        <label>
          <input type="text" id="nameInput" value="${esc(s.name || '')}" placeholder="${t('settings_name_placeholder')}">
        </label>
      </div>
    </div>

    <div class="card">
      <h3>${t('settings_data')}</h3>
      <div class="actions">
        <button class="btn ghost" id="backupBtn">📥 ${t('settings_backup')}</button>
        <button class="btn ghost" id="restoreBtn">📤 ${t('settings_restore')}</button>
        <button class="btn danger" id="clearDoneBtn">${t('settings_clear_done')}</button>
      </div>
      <input type="file" id="restoreFile" accept=".json" style="display: none;">
    </div>

    <div class="card">
      <p class="muted sm">${t('settings_privacy')}</p>
      <p class="muted sm">${t('settings_version')}: ${VERSION}</p>
    </div>`;

  bindSettingsEvents();
}

function bindSettingsEvents() {
  $('#langSelect')?.addEventListener('change', (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    store.saveSettings({ language: lang });
    refreshUI();
  });

  $('#themeSelect')?.addEventListener('change', (e) => {
    const theme = e.target.value;
    store.saveSettings({ theme });
    applyTheme(theme);
  });

  $('#nameInput')?.addEventListener('blur', (e) => {
    store.saveSettings({ name: e.target.value.trim() });
  });

  $('#backupBtn')?.addEventListener('click', () => {
    const data = store.snapshot();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nemu-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast(t('toast_backup_downloaded'));
  });

  $('#restoreBtn')?.addEventListener('click', () => {
    $('#restoreFile').click();
  });

  $('#restoreFile')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target.result);
        store.replaceAll(data);
        toast(t('toast_restored'));
        refreshUI();
      } catch (err) {
        toast(t('toast_error'));
      }
    };
    reader.readAsText(file);
  });

  $('#clearDoneBtn')?.addEventListener('click', () => {
    if (confirm(getCurrentLanguage() === 'ms' ? 'Padam semua tugasan siap?' : 'Clear all completed tasks?')) {
      store.clearDone();
      toast(t('toast_cleared'));
    }
  });
}

/* ---------- navigation ---------- */

const VIEWS = {
  capture: { render: renderCapture, title: 'nav_capture' },
  today: { render: renderToday, title: 'nav_today' },
  tasks: { render: renderTasks, title: 'nav_tasks' },
  countdown: { render: renderCountdowns, title: 'nav_countdown' },
  settings: { render: renderSettings, title: 'nav_settings' }
};

function switchView(newView) {
  view = newView;

  $$('.view').forEach((el) => el.classList.remove('active'));
  $$('.nav button, .mobilebar button').forEach((btn) => btn.classList.remove('active'));

  $(`#${newView}`)?.classList.add('active');
  $$(`[data-view="${newView}"]`).forEach((btn) => btn.classList.add('active'));

  $('#pageTitle').textContent = t(VIEWS[newView].title);

  VIEWS[newView].render();
}

function renderCapture() {
  // Static content, translations handled on page load
}

function applyTheme(theme) {
  if (theme === 'auto') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

function refreshUI() {
  updateStaticText();
  switchView(view);
}

function updateStaticText() {
  // Update page title
  const title = $('#pageTitle');
  if (title) title.textContent = t(VIEWS[view].title);

  // Capture view - use safer selectors
  const captureSection = $('#capture');
  if (captureSection) {
    const h1 = captureSection.querySelector('h1');
    if (h1) h1.innerHTML = `${t('capture_title')}<br><span class="accent">${t('capture_subtitle')}</span>`;

    const heroP = captureSection.querySelector('.hero p');
    if (heroP) heroP.textContent = t('capture_desc');

    const labelB = captureSection.querySelector('label[for="input"] b');
    if (labelB) labelB.textContent = t('capture_label');
  }

  const input = $('#input');
  if (input) input.placeholder = t('capture_placeholder');

  const clearBtn = $('#clear');
  if (clearBtn) clearBtn.textContent = t('capture_clear');

  const understandBtn = $('#understand');
  if (understandBtn) understandBtn.textContent = t('capture_understand');

  // Sample buttons
  $$('[data-sample]').forEach((btn) => {
    btn.textContent = t(`sample_${btn.dataset.sample}`);
  });

  // Today view
  const todaySection = $('#today');
  if (todaySection) {
    const h1 = todaySection.querySelector('h1');
    if (h1) h1.textContent = t('today_title');

    const heroP = todaySection.querySelector('.hero p');
    if (heroP) heroP.textContent = t('today_subtitle');
  }

  // Tasks view
  const tasksSection = $('#tasks');
  if (tasksSection) {
    const h1 = tasksSection.querySelector('h1');
    if (h1) h1.textContent = t('tasks_title');
  }

  const searchInput = $('#search');
  if (searchInput) {
    const label = searchInput.closest('label');
    if (label) {
      const textNode = Array.from(label.childNodes).find(n => n.nodeType === 3);
      if (textNode) textNode.textContent = t('tasks_search');
    }
    searchInput.placeholder = t('tasks_search_placeholder');
  }

  const filterSelect = $('#filter');
  if (filterSelect) {
    const label = filterSelect.closest('label');
    if (label) {
      const textNode = Array.from(label.childNodes).find(n => n.nodeType === 3);
      if (textNode) textNode.textContent = t('tasks_filter');
    }
    const opts = filterSelect.options;
    if (opts[0]) opts[0].textContent = t('tasks_filter_open');
    if (opts[1]) opts[1].textContent = t('tasks_filter_done');
    if (opts[2]) opts[2].textContent = t('tasks_filter_all');
  }

  // Countdown view
  const countdownSection = $('#countdown');
  if (countdownSection) {
    const h1 = countdownSection.querySelector('h1');
    if (h1) h1.textContent = t('countdown_title');

    const heroP = countdownSection.querySelector('.hero p');
    if (heroP) heroP.textContent = t('countdown_subtitle');
  }

  // Settings view
  const settingsSection = $('#settings');
  if (settingsSection) {
    const h1 = settingsSection.querySelector('h1');
    if (h1) h1.textContent = t('settings_title');
  }

  // Nav buttons
  $$('[data-view]').forEach((btn) => {
    btn.textContent = t(`nav_${btn.dataset.view}`);
  });

  // Status pill
  const pill = document.querySelector('.pill.ok');
  if (pill) pill.textContent = t('status_offline_ready');
}

/* ---------- init ---------- */

function init() {
  // Load language and theme
  const savedLang = store.settings.language || 'ms';
  setLanguage(savedLang);
  applyTheme(store.settings.theme || 'auto');

  // Update static text
  updateStaticText();

  // Navigation
  $$('[data-view]').forEach((btn) => {
    btn.onclick = () => switchView(btn.dataset.view);
  });

  // Capture view
  $('#understand').onclick = () => {
    const text = $('#input').value.trim();
    if (!text) {
      toast(getCurrentLanguage() === 'ms' ? 'Sila masukkan teks.' : 'Please enter some text.');
      return;
    }
    preview = understand(text);
    renderPreview();
  };

  $('#clear').onclick = () => {
    $('#input').value = '';
    preview = null;
    renderPreview();
  };

  $$('[data-sample]').forEach((btn) => {
    btn.onclick = () => {
      $('#input').value = SAMPLES[btn.dataset.sample];
    };
  });

  // Keyboard shortcut
  $('#input').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      $('#understand').click();
    }
  });

  // Tasks view
  $('#search')?.addEventListener('input', renderTasks);
  $('#filter')?.addEventListener('change', renderTasks);

  // Store subscription
  store.subscribe(() => {
    if (view === 'tasks') renderTasks();
    if (view === 'today') renderToday();
    if (view === 'countdown') renderCountdowns();
  });

  // Initial view
  switchView('capture');

  // Service worker terakhir, dan terasing: ia tidak boleh menghalang aplikasi
  // daripada berjalan. Versi lama Nemu menggunakan strategi cache-dahulu, yang
  // menyebabkan pengguna terperangkap dengan fail lama selepas kemas kini.
  registerServiceWorker();
}

function registerServiceWorker() {
  try {
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        if (!reg) return;
        reg.update?.().catch(() => {});
        reg.waiting?.postMessage?.('skipWaiting');
        reg.addEventListener?.('updatefound', () => {
          const fresh = reg.installing;
          fresh?.addEventListener?.('statechange', () => {
            if (fresh.state === 'installed' && navigator.serviceWorker.controller) {
              fresh.postMessage?.('skipWaiting');
            }
          });
        });
      })
      .catch(() => {});

    let reloaded = false;
    navigator.serviceWorker.addEventListener?.('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      location.reload();
    });
  } catch { /* luar talian atau disekat: aplikasi tetap berjalan */ }
}

/** Tunjukkan ralat di halaman, bukan skrin kosong.
    Pengguna telefon tidak boleh membuka konsol pembangun. */
function showFatal(error) {
  const message = String(error?.message || error);
  const box = document.createElement('div');
  box.setAttribute('role', 'alert');
  box.style.cssText = 'margin:24px;padding:20px;border:1px solid #ef4444;border-radius:16px;background:#fee2e2;color:#991b1b;font:14px/1.6 system-ui,sans-serif';
  const title = document.createElement('b');
  title.textContent = 'Nemu gagal dimulakan';
  const detail = document.createElement('p');
  detail.style.cssText = 'margin:8px 0 0;font-family:ui-monospace,monospace;font-size:12px';
  detail.textContent = message;
  const hint = document.createElement('p');
  hint.style.cssText = 'margin:12px 0 0';
  hint.textContent = 'Cuba muat semula dengan Ctrl+Shift+R. Jika berterusan, laporkan mesej di atas.';
  box.append(title, detail, hint);
  document.body.prepend(box);
}

function start() {
  try {
    init();
  } catch (error) {
    showFatal(error);
    throw error;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
