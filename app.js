'use strict';
/* Nemu 4 - Tell it once. Start when it matters. Offline-first, no build step.
   One engine (engine.js), one storage key (nemu-v4), legacy data migrated once.
   AI proposes, Nemu validates, you confirm, Nemu stores. */
const E = window.NemuEngine;
const K = 'nemu-v4', VERSION = '4.0.2';
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
const dKey = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const tKey = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const fromKey = (d, t) => { if (!d) return null; const [y, m, dd] = d.split('-').map(Number); const [h, mi] = (t || '00:00').split(':').map(Number); const x = new Date(y, m - 1, dd, h || 0, mi || 0, 0, 0); return isNaN(x) ? null : x.getTime(); };
const today = () => new Date().toLocaleDateString('en-CA');
const clampStr = (v, n) => String(v == null ? '' : v).replace(/<[^>]*>/g, '').trim().slice(0, n);

/* ---------- state + storage ---------- */
const DEFAULTS = () => ({ v: 4, tasks: [], events: [], counts: [], name: '', energy: 'Medium', theme: 'auto', remTime: '09:00', notif: false, push: false, voiceLang: 'en-MY', cfg: { ai: '', sbUrl: '', sbKey: '', vapid: '' }, day: today(), water: 0, meals: [], move: 0, migrated: [] });
let S = DEFAULTS(), saveFailed = false;

function cleanTask(x) {
  if (!x || typeof x !== 'object') return null;
  const t = clampStr(x.t, 160); if (!t) return null;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const pri = ['high', 'med', 'low'].includes(x.pri) ? x.pri : 'med';
  const subs = Array.isArray(x.subs) ? x.subs.slice(0, 40).map(s => ({ id: String(s.id || uid()), t: clampStr(s.t, 160), done: !!s.done })).filter(s => s.t) : [];
  return { id: String(x.id || uid()), t, b: clampStr(x.b, 400) || null, l: E.safeUrl(String(x.l || '')) || null, d: num(x.d), tm: !!x.tm && num(x.d) != null, rec: E.normaliseRec(x.rec && typeof x.rec === 'object' ? x.rec : x.rec || null), pri, subs, fb: Array.isArray(x.fb) ? x.fb.slice(0, 6).map(v => clampStr(v, 240)).filter(Boolean) : [], who: clampStr(x.who, 40) || null, done: !!x.done, doneAt: num(x.doneAt), deleted: !!x.deleted, small: !!x.small, created: num(x.created) || Date.now(), nk: num(x.nk), sn: num(x.sn) };
}
function cleanEvent(x) {
  if (!x || typeof x !== 'object') return null; const t = clampStr(x.t, 160); const s = +x.s; if (!t || !isFinite(s)) return null;
  const e = isFinite(+x.e) && +x.e > s ? +x.e : s + (x.tm ? 36e5 : 864e5);
  return { id: String(x.id || uid()), t, s, e, tm: !!x.tm, loc: clampStr(x.loc, 120) || null, b: clampStr(x.b, 400) || null, rec: E.normaliseRec(x.rec && typeof x.rec === 'object' ? x.rec : null), until: isFinite(+x.until) ? +x.until : null, src: x.src === 'ics' ? 'ics' : 'user', nk: isFinite(+x.nk) ? +x.nk : null };
}
function cleanCount(x) { if (!x || typeof x !== 'object') return null; const t = clampStr(x.t, 80), at = +x.at; if (!t || !isFinite(at)) return null; return { id: String(x.id || uid()), t, at, pin: !!x.pin, b: clampStr(x.b, 200) || null }; }
function sanitize(o) {
  const out = DEFAULTS(); if (!o || typeof o !== 'object') return out;
  out.tasks = (Array.isArray(o.tasks) ? o.tasks : []).map(cleanTask).filter(Boolean);
  out.events = (Array.isArray(o.events) ? o.events : []).map(cleanEvent).filter(Boolean);
  out.counts = (Array.isArray(o.counts) ? o.counts : []).map(cleanCount).filter(Boolean);
  for (const k of ['name']) out[k] = clampStr(o[k], 40);
  out.energy = ['Low', 'Medium', 'High'].includes(o.energy) ? o.energy : 'Medium';
  out.theme = ['auto', 'light', 'dark'].includes(o.theme) ? o.theme : 'auto';
  out.remTime = /^\d\d:\d\d$/.test(o.remTime) ? o.remTime : '09:00';
  out.notif = !!o.notif; out.push = !!o.push; out.voiceLang = ['en-MY', 'ms-MY', 'en-US', 'en-GB'].includes(o.voiceLang) ? o.voiceLang : 'en-MY';
  const c = o.cfg || {}; out.cfg = { ai: /^https:\/\//.test(c.ai || '') ? String(c.ai).slice(0, 300) : '', sbUrl: /^https:\/\//.test(c.sbUrl || '') ? String(c.sbUrl).slice(0, 200) : '', sbKey: clampStr(c.sbKey, 400), vapid: clampStr(c.vapid, 200) };
  out.day = typeof o.day === 'string' ? o.day : today(); out.water = Math.max(0, Math.min(8, +o.water || 0)); out.meals = Array.isArray(o.meals) ? o.meals.filter(m => ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(m)) : []; out.move = Math.max(0, +o.move || 0);
  out.migrated = Array.isArray(o.migrated) ? o.migrated.slice(0, 10) : [];
  return out;
}
function load() {
  try { const raw = localStorage.getItem(K); if (raw) S = sanitize(JSON.parse(raw)); } catch (e) { S = DEFAULTS(); try { localStorage.setItem(K + '-corrupt-' + Date.now(), localStorage.getItem(K) || ''); } catch (x) {} }
  migrate();
  if (S.day !== today()) Object.assign(S, { day: today(), water: 0, meals: [], move: 0 });
}
function save() {
  try { localStorage.setItem(K, JSON.stringify(S)); saveFailed = false; }
  catch (e) { if (!saveFailed) toast('Could not save on this device. Download a copy from You > Your data.'); saveFailed = true; }
  syncRem();
}
/* One-time import from the three older storage keys that earlier files used (nemu-v3, nemu_tasks_v2, nemu-v10-outcomes). Old keys are left untouched. */
function migrate() {
  let added = 0; const has = k => S.migrated.includes(k);
  try {
    if (!has('v3')) { const o = JSON.parse(localStorage.getItem('nemu-v3') || 'null'); S.migrated.push('v3'); if (o && Array.isArray(o.tasks)) {
      o.tasks.forEach(t => { if (t.deleted) return; const c = cleanTask({ id: 'v3-' + t.id, t: t.t, b: t.b, l: t.l, d: t.d, tm: t.tm, rec: t.rec, done: t.done, small: t.small }); if (c) { S.tasks.push(c); added++; } });
      (o.events || []).forEach(v => { const c = cleanEvent({ id: 'v3-' + v.id, t: v.t, s: v.s, e: v.e, tm: v.tm, src: 'ics' }); if (c) { S.events.push(c); added++; } });
      if (o.name && !S.name) S.name = clampStr(o.name, 40); if (o.theme) S.theme = o.theme === 'dark' || o.theme === 'light' ? o.theme : S.theme; if (o.remTime) S.remTime = o.remTime; } }
    if (!has('v2')) { const a = JSON.parse(localStorage.getItem('nemu_tasks_v2') || 'null'); S.migrated.push('v2'); if (Array.isArray(a)) a.forEach(x => { const p = Date.parse(x.dueAt || x.due || ''); const c = cleanTask({ id: 'v2-' + (x.id || uid()), t: x.task || x.title, b: x.taskBrief || x.description, l: x.taskLink, d: isNaN(p) ? null : p, tm: !isNaN(p) && /T\d\d:\d\d/.test(String(x.dueAt || x.due)), done: x.done || x.status === 'done' }); if (c) { S.tasks.push(c); added++; } }); }
    if (!has('v10')) { const a = JSON.parse(localStorage.getItem('nemu-v10-outcomes') || 'null'); S.migrated.push('v10'); if (Array.isArray(a)) a.forEach(x => {
      const p = Date.parse(x.dueAt || ''); const rep = { Daily: { u: 'day', n: 1 }, Weekdays: { u: 'week', n: 1, wd: [1, 2, 3, 4, 5] }, Weekly: { u: 'week', n: 1 }, Monthly: { u: 'month', n: 1 }, Yearly: { u: 'year', n: 1 } }[x.repeat] || null;
      const c = cleanTask({ id: 'v10-' + (x.id || uid()), t: x.title, b: x.brief, d: isNaN(p) ? null : p, tm: !isNaN(p) && /T\d\d:\d\d/.test(String(x.dueAt)), rec: rep, pri: /high|critical/i.test(x.priority) ? 'high' : /low/i.test(x.priority) ? 'low' : 'med', done: x.status === 'done' || x.status === 'completed', subs: (x.subtasks || []).map(s => ({ t: s.title, done: s.status === 'done' || s.status === 'completed' })) });
      if (c) { S.tasks.push(c); added++; } }); }
  } catch (e) {}
  if (added) { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} setTimeout(() => toast('Brought ' + added + ' items over from your older Nemu data'), 600); }
  else try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {}
}

/* ---------- ui state ---------- */
let tab = 'today', draft = '', P = null, R = null, ED = null, F = null, busy = false, UNDO = null, CAL = null, filt = 'open', pfilt = 'all', rec = null, bannerSeen = new Set();
const loadedAt = Date.now();
function toast(m, undo) {
  const t = $('#toast'); t.innerHTML = esc(m) + (undo ? '<button data-a="undo">Undo</button>' : ''); t.style.display = 'flex'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', undo ? 6000 : 2800);
}
const snap = () => { UNDO = JSON.stringify({ tasks: S.tasks, events: S.events, counts: S.counts }); };

/* ---------- time + labels ---------- */
function fmtWhen(ms, tm) {
  if (ms == null) return '';
  const diff = Math.round((dayStart(ms) - dayStart(Date.now())) / 864e5), d = new Date(ms);
  const time = tm ? ', ' + d.toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }) : '';
  const lbl = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : diff > 1 && diff < 7 ? d.toLocaleDateString('en-MY', { weekday: 'long' }) : d.toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  return lbl + time;
}
const isOver = t => t.d != null && !t.done && (t.tm ? t.d < Date.now() : dayStart(t.d) < dayStart(Date.now()));
const remAt = t => { if (t.d == null) return null; if (t.tm) return t.d; const [h, m] = S.remTime.split(':').map(Number); return dayStart(t.d) + (h * 60 + m) * 6e4; };
const PR = { high: 0, med: 1, low: 2 };
const rank = (a, b) => (isOver(b) - isOver(a)) || (PR[a.pri] - PR[b.pri]) || ((a.d == null ? 1e15 : a.d) - (b.d == null ? 1e15 : b.d)) || (a.created - b.created);
const openTasks = () => S.tasks.filter(t => !t.done && !t.deleted).sort(rank);
const doneTasks = () => S.tasks.filter(t => t.done && !t.deleted).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
const subPct = t => t.subs.length ? Math.round(100 * t.subs.filter(s => s.done).length / t.subs.length) : null;
const daysTo = ms => Math.round((dayStart(ms) - dayStart(Date.now())) / 864e5);
const hello = () => { const h = new Date().getHours(); return (h < 12 ? 'Selamat pagi' : h < 15 ? 'Selamat tengah hari' : h < 19 ? 'Selamat petang' : 'Selamat malam') + (S.name ? ', ' + esc(S.name) : ''); };
const priLabel = { high: 'High', med: 'Medium', low: 'Low' };

/* ---------- events (with repeats) ---------- */
function occurrences(ev, from, to) {
  const out = []; if (!ev.rec) { if (ev.e > from && ev.s < to) out.push({ ev, s: ev.s, e: ev.e }); return out; }
  let cur = ev.s, guard = 0; const len = ev.e - ev.s;
  while (cur < to && guard++ < 1200) { if (cur + len > from) out.push({ ev, s: cur, e: cur + len }); if (ev.until && cur > ev.until) break; const nx = E.nextDue({ d: cur, tm: ev.tm, rec: ev.rec }, new Date(cur)); if (!nx || nx <= cur) break; cur = nx; }
  return out.filter(o => !ev.until || o.s <= ev.until + 864e5);
}
function eventsOn(day0) { const a = day0, b = addDays(day0, 1); return S.events.flatMap(ev => occurrences(ev, a, b)).sort((x, y) => x.s - y.s); }
const clash = t => t.tm && t.d != null ? S.events.flatMap(ev => occurrences(ev, t.d - 864e5, t.d + 864e5)).find(o => o.ev.tm && t.d >= o.s && t.d < o.e) : null;

/* ---------- ICS ---------- */
function parseIcs(txt) {
  const out = []; txt.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VEVENT/).slice(1).forEach(b => {
    b = b.split('END:VEVENT')[0];
    const g = k => { const m = b.match(new RegExp('^' + k + '[^:\\n]*:(.*)$', 'mi')); return m ? m[1].trim().replace(/\\,/g, ',').replace(/\\n/gi, ' ').replace(/\\;/g, ';') : ''; };
    const pt = k => { const m = b.match(new RegExp('^' + k + '[^:\\n]*:(\\d{4})(\\d\\d)(\\d\\d)(?:T(\\d\\d)(\\d\\d)(\\d\\d)?(Z)?)?', 'mi')); if (!m) return null; const [, y, mo, d, h, mi, , z] = m; if (h === undefined) return { ts: new Date(+y, mo - 1, +d).getTime(), tm: false }; return { ts: z ? Date.UTC(+y, mo - 1, +d, +h, +mi) : new Date(+y, mo - 1, +d, +h, +mi).getTime(), tm: true }; };
    const s = pt('DTSTART'), e = pt('DTEND'); if (!s) return;
    let rec = null, until = null; const rr = g('RRULE');
    if (rr) { const p = Object.fromEntries(rr.split(';').map(x => x.split('='))); const n = Math.max(1, +p.INTERVAL || 1); const DN = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
      if (p.FREQ === 'DAILY') rec = { u: 'day', n }; else if (p.FREQ === 'WEEKLY') rec = { u: 'week', n, wd: p.BYDAY ? p.BYDAY.split(',').map(x => DN[x.slice(-2)]).filter(x => x != null).sort() : [new Date(s.ts).getDay()] }; else if (p.FREQ === 'MONTHLY') rec = { u: 'month', n, dom: new Date(s.ts).getDate() }; else if (p.FREQ === 'YEARLY') rec = { u: 'year', n };
      if (p.UNTIL) { const m = p.UNTIL.match(/^(\d{4})(\d\d)(\d\d)/); if (m) until = new Date(+m[1], m[2] - 1, +m[3]).getTime(); } }
    const c = cleanEvent({ id: g('UID') || uid(), t: g('SUMMARY') || 'Event', s: s.ts, e: e ? e.ts : s.ts + (s.tm ? 36e5 : 864e5), tm: s.tm, loc: g('LOCATION'), b: g('DESCRIPTION'), rec, until, src: 'ics' }); if (c) out.push(c);
  });
  return out;
}
async function importIcs(f) {
  const L = parseIcs(await f.text()); const keep = L.filter(v => v.rec || v.e > Date.now() - 864e5).slice(0, 800), ids = new Set(keep.map(v => v.id));
  S.events = [...S.events.filter(v => !ids.has(v.id)), ...keep]; save(); render(); toast(keep.length ? keep.length + ' events imported' : 'No events found in that file');
}
function exportIcs() {
  const z = ms => { const d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'; };
  const dd = ms => dKey(ms).replace(/-/g, ''); const x = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const rr = r => !r ? '' : 'RRULE:FREQ=' + { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.u] + (r.n > 1 ? ';INTERVAL=' + r.n : '') + (r.u === 'week' && r.wd ? ';BYDAY=' + r.wd.map(i => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][i]).join(',') : '') + '\r\n';
  const alarm = '\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Nemu\r\nTRIGGER:PT0M\r\nEND:VALARM';
  let o = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Nemu//4//EN\r\nCALSCALE:GREGORIAN\r\n';
  S.events.forEach(v => { o += 'BEGIN:VEVENT\r\nUID:' + v.id + '@nemu\r\nDTSTAMP:' + z(Date.now()) + '\r\nSUMMARY:' + x(v.t) + '\r\n' + (v.tm ? 'DTSTART:' + z(v.s) + '\r\nDTEND:' + z(v.e) : 'DTSTART;VALUE=DATE:' + dd(v.s) + '\r\nDTEND;VALUE=DATE:' + dd(v.e)) + '\r\n' + (v.loc ? 'LOCATION:' + x(v.loc) + '\r\n' : '') + rr(v.rec) + 'END:VEVENT\r\n'; });
  S.tasks.filter(t => !t.done && !t.deleted && t.d != null).forEach(t => { o += 'BEGIN:VEVENT\r\nUID:' + t.id + '@nemu\r\nDTSTAMP:' + z(Date.now()) + '\r\nSUMMARY:' + x('Task: ' + t.t) + '\r\n' + (t.tm ? 'DTSTART:' + z(t.d) + '\r\nDTEND:' + z(t.d + 18e5) : 'DTSTART;VALUE=DATE:' + dd(t.d) + '\r\nDTEND;VALUE=DATE:' + dd(addDays(t.d, 1))) + '\r\n' + (t.b ? 'DESCRIPTION:' + x(t.b) + '\r\n' : '') + rr(t.rec) + 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Nemu\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT\r\n'; });
  S.counts.forEach(c => { o += 'BEGIN:VEVENT\r\nUID:' + c.id + '@nemu\r\nDTSTAMP:' + z(Date.now()) + '\r\nSUMMARY:' + x(c.t) + '\r\nDTSTART;VALUE=DATE:' + dd(c.at) + '\r\nDTEND;VALUE=DATE:' + dd(addDays(c.at, 1)) + '\r\nEND:VEVENT\r\n'; });
  download('nemu-calendar.ics', o + 'END:VCALENDAR\r\n', 'text/calendar');
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

/* ---------- AI helper (optional, bounded) ---------- */
async function aiRefine(text, item) {
  if (!S.cfg.ai || item.kind !== 'task') return item;
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(S.cfg.ai, { method: 'POST', signal: ctl.signal, headers: Object.assign({ 'Content-Type': 'application/json' }, S.cfg.sbKey && /supabase\.co/.test(S.cfg.ai) ? { apikey: S.cfg.sbKey, Authorization: 'Bearer ' + S.cfg.sbKey } : {}), body: JSON.stringify({ text, now: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    clearTimeout(to); if (!r.ok) throw 0; const j = await r.json();
    const v = E.validateAI(j, item); if (v) return v;
  } catch (e) { toast('AI is unavailable. Used the offline reader.'); }
  return item;
}

/* ---------- forms (used by the preview and by the edit sheet) ---------- */
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const repKeyOf = r => !r ? '' : r.times || (r.n || 1) !== 1 && r.u !== 'week' ? 'custom' : r.u === 'day' ? 'day' : r.u === 'week' ? (r.wd && r.wd.join() === '1,2,3,4,5' ? 'weekday' : r.wd && r.wd.length > 1 || (r.n || 1) > 1 ? 'custom' : 'week') : r.u === 'month' ? 'month' : r.u === 'year' ? 'year' : 'custom';
function recFromKey(key, f) {
  const dt = f.date ? fromKey(f.date) : null;
  if (key === 'day') return { u: 'day', n: 1 }; if (key === 'weekday') return { u: 'week', n: 1, wd: [1, 2, 3, 4, 5] };
  if (key === 'week') return dt != null ? { u: 'week', n: 1, wd: [new Date(dt).getDay()] } : { u: 'week', n: 1 };
  if (key === 'month') return dt != null ? { u: 'month', n: 1, dom: new Date(dt).getDate() } : { u: 'month', n: 1 };
  if (key === 'year') return { u: 'year', n: 1 }; if (key === 'custom') return f.rec || null; return null;
}
function toForm(it) {
  const f = { kind: it.kind || 'task', t: it.t || '', b: it.b || '', pri: it.pri || 'med', subs: (it.subs || []).map(s => typeof s === 'string' ? { id: uid(), t: s, done: false } : { id: s.id || uid(), t: s.t, done: !!s.done }), fb: (it.fb || []).slice(), l: it.l || '', loc: it.loc || '', who: it.who || '', notes: (it.notes || []).slice(), rec: it.rec || null, date: '', time: '', end: '' };
  if (f.kind === 'task' && it.d != null) { f.date = dKey(it.d); if (it.tm) f.time = tKey(it.d); }
  else if (f.kind === 'event' && it.s != null) { f.date = dKey(it.s); if (it.tm) { f.time = tKey(it.s); f.end = tKey(it.e); } }
  else if (f.kind === 'countdown' && it.at != null) f.date = dKey(it.at);
  f.repKey = repKeyOf(f.rec); return f;
}
function fromForm(f) {
  const t = clampStr(f.t, 160); if (!t) return { error: 'Add a title first' };
  const rec = f.kind === 'countdown' ? null : recFromKey(f.repKey, f);
  if (f.kind === 'countdown') { const at = fromKey(f.date); if (at == null) return { error: 'Pick the date to count down to' }; return { kind: 'countdown', v: { t: t.slice(0, 80), at, b: clampStr(f.b, 200) || null } }; }
  if (f.kind === 'event') {
    const s = fromKey(f.date, f.time || '00:00'); if (s == null) return { error: 'Pick a date for the event' }; let e;
    if (f.time) { e = f.end ? fromKey(f.date, f.end) : s + 36e5; if (e <= s) e = s + 36e5; } else e = addDays(s, 1);
    return { kind: 'event', v: { t, s, e, tm: !!f.time, loc: clampStr(f.loc, 120) || null, b: clampStr(f.b, 400) || null, rec } };
  }
  let d = null, tm = false;
  if (f.date) { d = fromKey(f.date, f.time || '00:00'); tm = !!f.time; }
  else if (f.time) { d = fromKey(today(), f.time); if (d <= Date.now()) d = addDays(d, 1); tm = true; }
  if (rec && d == null) d = dayStart(Date.now());
  return { kind: 'task', v: { t, b: clampStr(f.b, 400) || null, l: E.safeUrl(f.l || '') || null, d, tm, rec, pri: f.pri, subs: f.subs.filter(s => clampStr(s.t, 160)).map(s => ({ id: s.id, t: clampStr(s.t, 160), done: !!s.done })), fb: f.fb, who: f.who || null } };
}
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const jacc = (a, b) => { const x = new Set(a.split(' ')), y = new Set(b.split(' ')); let i = 0; x.forEach(w => y.has(w) && i++); return i / (x.size + y.size - i || 1); };
function dupOf(f) {
  if (f.kind !== 'task') return null; const n = norm(f.t); if (!n) return null;
  return openTasks().find(t => { const m = norm(t.t); if (m !== n && jacc(m, n) < .85) return false; const td = t.d != null ? dKey(t.d) : ''; return !f.date || !td || f.date === td; }) || null;
}
function resolve(path) { const [root, ...rest] = path.split('.'); let o = root === 'e' ? ED && ED.f : P && P.forms[+root.slice(1)]; return { o, rest }; }

function formHTML(path, f, o) {
  o = o || {}; const id = x => path + '_' + x, fp = x => path + '.' + x, k = f.kind;
  let h = '';
  if (o.kindPick) h += `<label class="f">Type</label><div class="chips sm">${['task', 'event', 'countdown'].map(x => `<button data-a="kind" data-p="${path}" data-i="${x}" aria-pressed="${k === x}">${cap(x)}</button>`).join('')}</div>`;
  h += `<label class="f" for="${id('t')}">${k === 'countdown' ? 'Counting down to' : 'Title'}</label><input type="text" id="${id('t')}" data-f="${fp('t')}" value="${esc(f.t)}" maxlength="160" autocomplete="off">`;
  if (k === 'countdown') h += `<label class="f" for="${id('date')}">Date</label><input type="date" id="${id('date')}" data-f="${fp('date')}" value="${esc(f.date)}">`;
  else {
    h += `<div class="two"><div><label class="f" for="${id('date')}">${k === 'event' ? 'Date' : 'Due date'}</label><input type="date" id="${id('date')}" data-f="${fp('date')}" value="${esc(f.date)}"></div><div><label class="f" for="${id('time')}">${k === 'event' ? 'Starts' : 'Time'}</label><input type="time" id="${id('time')}" data-f="${fp('time')}" value="${esc(f.time)}"></div></div>`;
    if (k === 'event') h += `<div class="two"><div><label class="f" for="${id('end')}">Ends</label><input type="time" id="${id('end')}" data-f="${fp('end')}" value="${esc(f.end)}"></div><div><label class="f" for="${id('loc')}">Where</label><input type="text" id="${id('loc')}" data-f="${fp('loc')}" value="${esc(f.loc)}" maxlength="120"></div></div>`;
    if (k === 'task') h += `<div class="chips sm" role="group" aria-label="Priority">${['high', 'med', 'low'].map(x => `<button data-a="pri" data-p="${path}" data-i="${x}" aria-pressed="${f.pri === x}"><span class="dot ${x}" style="margin-right:6px"></span>${priLabel[x]}</button>`).join('')}<button data-a="nodate" data-p="${path}" class="btn g s">No date</button></div>`;
    h += `<label class="f" for="${id('repKey')}">Repeat</label><select id="${id('repKey')}" data-f="${fp('repKey')}">${[['', 'Does not repeat'], ['day', 'Every day'], ['weekday', 'Weekdays'], ['week', 'Every week'], ['month', 'Every month'], ['year', 'Every year']].map(([v, l]) => `<option value="${v}"${f.repKey === v ? ' selected' : ''}>${l}</option>`).join('')}${f.repKey === 'custom' ? `<option value="custom" selected>${esc(E.describeRepeat(f.rec))}</option>` : ''}</select>`;
    h += `<label class="f" for="${id('b')}">Details</label><textarea id="${id('b')}" data-f="${fp('b')}" rows="2" maxlength="400">${esc(f.b)}</textarea>`;
    if (k === 'task') {
      h += `<label class="f" for="${id('l')}">Link</label><input type="url" id="${id('l')}" data-f="${fp('l')}" value="${esc(f.l)}" placeholder="https://" inputmode="url">`;
      h += `<label class="f">Steps</label>` + f.subs.map((s, i) => `<div class="sub${s.done ? ' done' : ''}">${o.preview ? '' : `<input type="checkbox" aria-label="Done" data-f="${fp('subs.' + i + '.done')}"${s.done ? ' checked' : ''}>`}<input type="text" data-f="${fp('subs.' + i + '.t')}" value="${esc(s.t)}" aria-label="Step ${i + 1}"><button class="btn g s" data-a="subdel" data-p="${path}" data-i="${i}" aria-label="Remove step">✕</button></div>`).join('') + `<button class="btn g s" data-a="subadd" data-p="${path}">+ Add a step</button>`;
      if (f.fb && f.fb.length) h += `<div class="note"><b>If that is not possible</b><br>${f.fb.map(esc).join('<br>')}</div>`;
      if (f.who) h += `<p class="mute sm">For: ${esc(f.who)}</p>`;
    }
  }
  (f.notes || []).forEach(n => h += `<div class="note">${esc(n)}</div>`);
  return h;
}

/* ---------- tasks: create / change ---------- */
function commit(forms) {
  let n = 0; const made = [];
  for (const f of forms) {
    const r = fromForm(f); if (r.error) return { error: r.error };
    made.push(r);
  }
  snap();
  made.forEach(r => {
    if (r.kind === 'task') S.tasks.push(cleanTask(Object.assign({ id: uid(), created: Date.now() }, r.v)));
    else if (r.kind === 'event') S.events.push(cleanEvent(Object.assign({ id: uid(), src: 'user' }, r.v)));
    else S.counts.push(cleanCount(Object.assign({ id: uid(), pin: S.counts.length < 2 }, r.v)));
    n++;
  });
  return { n };
}
function finish(id) {
  const t = S.tasks.find(x => x.id === id); if (!t || t.done) return;
  snap(); t.done = true; t.doneAt = Date.now();
  if (t.rec) { const nx = E.nextDue(t, new Date()); if (nx) { const c = Object.assign({}, JSON.parse(JSON.stringify(t)), { id: uid(), d: nx, done: false, doneAt: null, nk: null, sn: null, small: false, created: Date.now() }); c.subs.forEach(s => s.done = false); S.tasks.push(c); } }
  closeBanner(id);
}
const find = id => S.tasks.find(x => x.id === id);
function findTasks(q) {
  const w = String(q).toLowerCase().split(/\W+/).filter(x => x.length > 2); if (!w.length) return [];
  return openTasks().map(t => ({ t, sc: w.filter(x => t.t.toLowerCase().includes(x)).length / w.length })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || rank(a.t, b.t));
}

/* ---------- assistant: only Nemu functions ---------- */
const rowBtn = t => `<li><button class="btn g s" data-a="open" data-i="${esc(t.id)}">${esc(t.t)}</button> <span class="mute sm">${esc(fmtWhen(t.d, t.tm))}</span></li>`;
function reply(html) { R = { html }; render(); }
function answerQuery(q) {
  const o = openTasks(), now = Date.now();
  if (q === 'next') { const t = o[0]; return t ? `<b>Next: ${esc(t.t)}</b><br><span class="mute sm">${esc(fmtWhen(t.d, t.tm) || 'No date')}</span><div class="row"><button class="btn p" data-a="focus" data-i="${esc(t.id)}">Start</button><button class="btn" data-a="done" data-i="${esc(t.id)}">Done</button></div>` : 'Nothing is waiting. Tell me one thing to remember.'; }
  if (q === 'today') { const a = dayStart(now), L = o.filter(t => t.d != null && dayStart(t.d) <= a), ev = eventsOn(a); return (L.length || ev.length) ? `<b>Today</b><ul>${L.map(rowBtn).join('')}${ev.map(x => `<li>${esc(x.ev.t)} <span class="mute sm">${x.ev.tm ? new Date(x.s).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }) : 'All day'}</span></li>`).join('')}</ul>` : 'Nothing is due today.'; }
  if (q === 'overdue') { const L = o.filter(isOver); return L.length ? `<b>Overdue (${L.length})</b><ul>${L.map(rowBtn).join('')}</ul>` : 'Nothing is overdue.'; }
  if (q === 'tasks') return o.length ? `<b>Open tasks (${o.length})</b><ul>${o.slice(0, 8).map(rowBtn).join('')}</ul>${o.length > 8 ? '<p class="mute sm">Showing 8. See Tasks for the rest.</p>' : ''}` : 'No open tasks.';
  if (q === 'events') { const from = dayStart(now), L = S.events.flatMap(ev => occurrences(ev, from, from + 30 * 864e5)).sort((a, b) => a.s - b.s).slice(0, 8); return L.length ? `<b>Next events</b><ul>${L.map(x => `<li>${esc(x.ev.t)} <span class="mute sm">${esc(fmtWhen(x.s, x.ev.tm))}</span></li>`).join('')}</ul>` : 'No events in the next 30 days.'; }
  if (q === 'countdowns') { const L = S.counts.slice().sort((a, b) => a.at - b.at); return L.length ? `<b>Countdowns</b><ul>${L.map(c => `<li>${esc(c.t)} <span class="mute sm">${daysTo(c.at) >= 0 ? daysTo(c.at) + ' days' : Math.abs(daysTo(c.at)) + ' days ago'}</span></li>`).join('')}</ul>` : 'No countdowns yet. Try: Countdown to Hari Raya on 10 March 2027.'; }
  if (q === 'count') return `You have <b>${o.length}</b> open task${o.length === 1 ? '' : 's'}, ${o.filter(isOver).length} overdue.`;
  return '';
}
function doVerb(verb, target) {
  if (verb === 'start' && !target) { const t = openTasks()[0]; if (!t) return reply('Nothing to start. Add a task first.'); R = null; return A.focus(t.id); }
  const hits = findTasks(target);
  if (!hits.length) return reply(`I could not find an open task like “${esc(target)}”.`);
  if (hits.length > 1 && hits[0].sc === hits[1].sc && hits[0].sc < 1) return reply(`<b>Which one?</b><ul>${hits.slice(0, 4).map(h => `<li><button class="btn g s" data-a="${verb === 'start' ? 'focus' : verb === 'later' ? 'later' : verb === 'delete' ? 'del' : 'done'}" data-i="${esc(h.t.id)}">${esc(h.t.t)}</button></li>`).join('')}</ul>`);
  const t = hits[0].t; R = null;
  if (verb === 'done') { finish(t.id); save(); render(); toast('Done: ' + t.t.slice(0, 40), true); }
  else if (verb === 'delete') { snap(); t.deleted = true; t.done = true; save(); render(); toast('Deleted', true); }
  else if (verb === 'later') { snap(); t.d = addDays(dayStart(Date.now()), 1); t.tm = false; t.nk = null; save(); render(); toast('Moved to tomorrow', true); }
  else if (verb === 'start') A.focus(t.id);
}
async function ask() {
  if (busy || !draft.trim()) return; const text = draft.trim(); busy = true; R = null; P = null;
  const r = E.route(text);
  if (r.type === 'add') {
    const res = r.result; if (res.items[0] && res.items[0].kind === 'task') { res.items[0] = await aiRefine(text, res.items[0]); }
    P = { res, mode: 'one', forms: res.items.map(toForm), dupOk: false }; busy = false; render(); return;
  }
  busy = false;
  if (r.type === 'query') { draft = ''; return reply(answerQuery(r.q)); }
  if (r.type === 'do') { draft = ''; return doVerb(r.verb, r.target); }
  draft = '';
  if (r.type === 'help') return reply((r.greeting ? 'Hi. ' : '') + `I only handle Nemu things. Try:<ul><li>“Call mum tomorrow at 5pm”</li><li>“Esok jam 9 semak stok dan hantar laporan”</li><li>“Meeting with Ali Friday 2pm to 3pm at Menara KL”</li><li>“Countdown to Hari Raya on 10 March 2027”</li><li>“What's next?”, “Show overdue”, “Done call mum”</li></ul>`);
  if (r.type === 'needs-title') return reply('What is it for? Say what to do, then when. For example: “Call mum tomorrow at 5pm”.');
  if (r.type === 'refuse') return reply(`I only help with your tasks, events, countdowns and reminders, so I can't answer that. Say what you need to remember, for example “Pay bills Friday 5pm”.`);
  render();
}

/* ---------- reminders while the app is open ---------- */
async function notify(title, body, id) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !S.notif) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); const opt = { body, tag: 'nemu-' + id, icon: './icon-192.png', badge: './icon-192.png', data: { id }, vibrate: [200, 100, 200] }; if (reg) await reg.showNotification(title, opt); else new Notification(title, opt); } catch (e) {}
}
function banner(id, html) { if (bannerSeen.has(id)) return; bannerSeen.add(id); $('#banner').insertAdjacentHTML('beforeend', `<div class="card" data-b="${esc(id)}">${html}<div class="row"><button class="btn g s" data-a="bx" data-i="${esc(id)}">Dismiss</button></div></div>`); }
function closeBanner(id) { document.querySelectorAll('#banner [data-b]').forEach(e => { if (e.dataset.b === id) e.remove(); }); }
function fire(t) {
  banner(t.id, `<b>${esc(t.t)}</b><br><span class="mute sm">${esc(fmtWhen(t.d, t.tm))}</span><div class="row"><button class="btn p s" data-a="focus" data-i="${esc(t.id)}">Start</button><button class="btn s" data-a="done" data-i="${esc(t.id)}">Done</button><button class="btn s" data-a="snooze" data-i="${esc(t.id)}">In 10 min</button></div>`);
  notify(t.t, fmtWhen(t.d, t.tm), t.id); try { navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
}
function tick() {
  const now = Date.now(); let changed = false, missed = 0;
  S.tasks.forEach(t => {
    if (t.done || t.deleted || t.d == null) return; const at = t.sn || remAt(t); if (at == null || at > now || t.nk === at) return;
    t.nk = at; changed = true; if (at < loadedAt - 6e4 && !t.sn) { missed++; return; } fire(t);
  });
  S.events.forEach(ev => { if (!ev.tm) return; const o = occurrences(ev, now, now + 15 * 6e4)[0]; if (o && o.s - now <= 10 * 6e4 && ev.nk !== o.s) { ev.nk = o.s; changed = true; banner('ev' + ev.id + o.s, `<b>${esc(ev.t)}</b><br><span class="mute sm">Starts ${esc(fmtWhen(o.s, true))}${ev.loc ? ' at ' + esc(ev.loc) : ''}</span>`); notify(ev.t, 'Starts ' + fmtWhen(o.s, true), ev.id); } });
  if (missed && !tick.sum) { tick.sum = 1; banner('missed', `<b>${missed} reminder${missed > 1 ? 's' : ''} passed while Nemu was closed</b><div class="row"><button class="btn p s" data-a="showover">Show them</button></div>`); }
  if (changed) { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} if (tab === 'today' || tab === 'tasks') softRender(); }
}
function softRender() { const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; if ($('#sheet').classList.contains('on')) return; render(); }

/* ---------- focus ---------- */
let fiv = null;
function fshow() {
  const t = find(F.id); if (!t) return fclose(); const left = F.run ? Math.max(0, Math.ceil((F.end - Date.now()) / 1000)) : F.left;
  $('#sheet').innerHTML = `<div><h1>${esc(t.t)}</h1>${t.l ? `<p><a href="${esc(t.l)}" target="_blank" rel="noopener">Open link ↗</a></p>` : ''}<p class="mute">${F.len === 120 ? 'Two minutes. Just begin.' : Math.round(F.len / 60) + ' minutes. One thing only.'}</p><div class="chips sm">${[2, 10, 25].map(m => `<button data-a="flen" data-i="${m}" aria-pressed="${F.len === m * 60}">${m} min</button>`).join('')}</div><div class="bar"><i id="fb" style="width:${100 * (F.len - left) / F.len}%"></i></div><p class="big" id="ft">${Math.floor(left / 60)}:${pad(left % 60)}</p><div class="row"><button class="btn p" data-a="fgo">${F.run ? 'Pause' : (left < F.len ? 'Resume' : 'Start')}</button><button class="btn" data-a="fdone">I'm done</button><button class="btn g" data-a="fx">Close</button></div></div>`; $('#sheet').classList.add('on');
}
function ftick() {
  if (!F || !F.run) return; const left = Math.max(0, Math.ceil((F.end - Date.now()) / 1000)); const ft = $('#ft'), fb = $('#fb');
  if (ft) ft.textContent = Math.floor(left / 60) + ':' + pad(left % 60); if (fb) fb.style.width = 100 * (F.len - left) / F.len + '%';
  if (left <= 0) { F.run = false; F.left = 0; clearInterval(fiv); const t = find(F.id); toast('Time is up. Keep going or stop. Both are fine.'); notify('Nemu focus', 'Time is up' + (t ? ': ' + t.t : ''), 'focus'); try { navigator.userActivation && navigator.userActivation.hasBeenActive && navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} fshow(); }
}
function fclose() { clearInterval(fiv); F = null; sheetClose(); }
function sheetClose() { $('#sheet').classList.remove('on'); $('#sheet').innerHTML = ''; ED = null; }

/* ---------- voice ---------- */
let REC = null;
function stopVoice() { try { REC && REC.stop(); } catch (e) {} REC = null; document.querySelectorAll('.mic').forEach(b => b.classList.remove('on')); }
function voice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Voice typing is not supported in this browser. Use the microphone on your keyboard instead.');
  if (REC) return stopVoice();
  const r = new SR(); r.lang = S.voiceLang; r.interimResults = true; r.continuous = false; REC = r;
  r.onresult = e => { let txt = '', fin = false; for (const x of e.results) { txt += x[0].transcript; if (x.isFinal) fin = true; } draft = txt; const ta = $('#c'); if (ta) ta.value = txt; if (fin) { stopVoice(); ask(); } };
  r.onerror = e => { stopVoice(); toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone is blocked. Allow it in your browser settings.' : 'Did not catch that. Tap the microphone and try again.'); };
  r.onend = () => { REC = null; document.querySelectorAll('.mic').forEach(b => b.classList.remove('on')); };
  try { r.start(); document.querySelectorAll('.mic').forEach(b => b.classList.add('on')); toast('Listening...'); } catch (e) { stopVoice(); }
}

/* ---------- optional background reminders (Supabase + Web Push). Off unless set in You > Advanced ---------- */
const sbOn = () => !!(S.cfg.sbUrl && S.cfg.sbKey && S.cfg.vapid);
async function auth() {
  let a = JSON.parse(localStorage.getItem(K + '-auth') || 'null'); const now = Date.now() / 1000; if (a && a.exp > now + 60) return a;
  const tries = [...(a ? [['/auth/v1/token?grant_type=refresh_token', { refresh_token: a.rt }]] : []), ['/auth/v1/signup', {}]];
  for (const [u, b] of tries) { const r = await fetch(S.cfg.sbUrl + u, { method: 'POST', headers: { apikey: S.cfg.sbKey, 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (r.ok) { const j = await r.json(); a = { tok: j.access_token, uid: j.user.id, exp: j.expires_at, rt: j.refresh_token }; localStorage.setItem(K + '-auth', JSON.stringify(a)); return a; } }
  throw new Error('sign-in failed (turn on Anonymous sign-ins in Supabase)');
}
async function dbPost(path, mk) { const a = await auth(), r = await fetch(S.cfg.sbUrl + '/rest/v1/' + path, { method: 'POST', headers: { apikey: S.cfg.sbKey, Authorization: 'Bearer ' + a.tok, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(mk(a.uid)) }); if (!r.ok) throw new Error('database ' + r.status); }
let st = null;
function syncRem() {
  clearTimeout(st); if (!S.push || !sbOn()) return;
  st = setTimeout(async () => { try { const rows = S.tasks.filter(t => t.d != null && !t.deleted).slice(-300).map(t => ({ client_id: String(t.id), title: t.t, link: t.l, remind_at: new Date(remAt(t)).toISOString(), done: !!t.done })); if (rows.length) await dbPost('reminders', u => rows.map(r => ({ ...r, user_id: u }))); } catch (e) {} }, 1500);
}
const u8 = b => { const r = atob((b + '='.repeat((4 - b.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function enablePush() {
  if (!sbOn()) return toast('Add the Supabase URL, key and VAPID key under Advanced first');
  if (!('serviceWorker' in navigator && 'PushManager' in window)) return toast('This browser cannot do background reminders. On iPhone, add Nemu to the Home Screen first.');
  if (await Notification.requestPermission() !== 'granted') return toast('Notifications are blocked. Allow them in browser settings.');
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(S.cfg.vapid) }); await dbPost('push_subscriptions', uid2 => ({ endpoint: sub.endpoint, user_id: uid2, sub: sub.toJSON() })); S.push = true; S.notif = true; save(); render(); toast('Background reminders are on'); } catch (e) { toast('Could not turn on reminders: ' + e.message); }
}

/* ---------- views ---------- */
const link = t => t.l ? `<p><a href="${esc(t.l)}" target="_blank" rel="noopener">Open link ↗</a></p>` : '';
const whenLine = t => [t.d != null ? `<span class="${isOver(t) ? 'over' : ''}">${esc(fmtWhen(t.d, t.tm))}${isOver(t) ? ' · overdue' : ''}</span>` : '', t.rec ? `<span class="tag">↻ ${esc(E.describeRepeat(t.rec))}</span>` : ''].filter(Boolean).join(' ');
function composer() {
  return `<div class="card"><div class="cw"><textarea id="c" rows="1" placeholder="Tell Nemu once. e.g. Pay bills Friday 5pm" aria-label="Tell Nemu">${esc(draft)}</textarea><button class="mic${REC ? ' on' : ''}" data-a="mic" aria-label="Speak">🎙</button><button class="send" data-a="send" aria-label="Preview">↑</button></div></div>`;
}
function replyCard() { return R ? `<div class="card bot" role="status">${R.html}<div class="row"><button class="btn g s" data-a="rx">Close</button></div></div>` : ''; }
function previewCard() {
  if (!P) return ''; const split = P.mode === 'split', can = P.res.split && P.res.split.length > 1;
  const dups = P.forms.map(dupOf).filter(Boolean);
  return `<div class="card"><p class="mute sm">Check before it is saved</p>` + P.forms.map((f, i) => `<div ${i ? 'style="border-top:1px solid var(--line);margin-top:14px;padding-top:6px"' : ''}>${formHTML('p' + i, f, { kindPick: true, preview: true })}${clash(Object.assign({}, { tm: !!f.time, d: fromKey(f.date, f.time) })) && f.kind === 'task' && f.time ? `<p class="warn sm">Clashes with ${esc(clash({ tm: true, d: fromKey(f.date, f.time) }).ev.t)}</p>` : ''}</div>`).join('') +
    (dups.length && !P.dupOk ? `<div class="note warn">Looks like a task you already have: ${esc(dups[0].t)}</div>` : '') +
    `<div class="row"><button class="btn p" data-a="create">${dups.length && !P.dupOk ? 'Create anyway' : split ? 'Create ' + P.forms.length + ' tasks' : 'Create'}</button>${can ? `<button class="btn" data-a="mode">${split ? 'Keep as one' : 'Split into ' + P.res.split.length}</button>` : ''}<button class="btn g" data-a="cancel">Cancel</button></div></div>`;
}
function nowCard() {
  const o = openTasks(), t = o[0];
  if (!t) return `<div class="card"><h1>Nothing is waiting.</h1><p class="mute">Type or say one thing above. Nemu will hold it until it matters.</p></div>`;
  const next = t.subs.find(s => !s.done);
  return `<div class="now"><p class="mute sm">Now${isOver(t) ? ' · overdue' : ''}</p><h1>${esc(t.t)}</h1><p>${whenLine(t)}</p>${t.b ? `<p class="mute">${esc(t.b)}</p>` : ''}${next ? `<p><b>First step:</b> ${esc(next.t)}</p>` : ''}${t.small ? `<p><b>First step:</b> open it and look at it for 2 minutes. That counts.</p>` : ''}${S.energy === 'Low' && !t.small ? `<p class="mute sm">Low energy today. Try the smaller version.</p>` : ''}${link(t)}<div class="row"><button class="btn p" data-a="focus" data-i="${esc(t.id)}">Start</button><button class="btn" data-a="small" data-i="${esc(t.id)}">Make it smaller</button><button class="btn" data-a="done" data-i="${esc(t.id)}">Done</button><button class="btn g" data-a="later" data-i="${esc(t.id)}">Later</button></div></div>`;
}
function taskRow(t, o) {
  o = o || {}; const p = subPct(t);
  return `<div class="card tk"><button class="chk${t.done ? ' on' : ''}" data-a="${t.done ? 'undone' : 'done'}" data-i="${esc(t.id)}" aria-label="${t.done ? 'Mark not done' : 'Mark done'}">${t.done ? '✓' : ''}</button><div class="body" data-a="open" data-i="${esc(t.id)}" tabindex="0" role="button"><b><span class="dot ${t.pri}"></span>${esc(t.t)}</b><div class="sm mute">${whenLine(t)}${t.subs.length ? ` <span class="tag">${t.subs.filter(s => s.done).length}/${t.subs.length} steps</span>` : ''}</div>${t.b && !o.compact ? `<div class="sm mute">${esc(t.b.slice(0, 90))}</div>` : ''}${p != null ? `<div class="prog"><i style="width:${p}%"></i></div>` : ''}</div></div>`;
}
function countdownCards(max) {
  const L = S.counts.filter(c => daysTo(c.at) >= 0).sort((a, b) => (b.pin - a.pin) || (a.at - b.at)).slice(0, max); if (!L.length) return '';
  return L.map(c => { const n = daysTo(c.at); return `<div class="card cnt"><div class="n">${n === 0 ? '🎉' : n}</div><div><b>${esc(c.t)}</b><div class="mute sm">${n === 0 ? 'Today' : n === 1 ? 'day to go · tomorrow' : 'days to go · ' + esc(fmtWhen(c.at, false))}</div></div></div>`; }).join('');
}
function agenda() {
  const L = eventsOn(dayStart(Date.now())); return L.length ? `<h2>Calendar today</h2>` + L.map(x => `<div class="card tr"><div><b>${esc(x.ev.t)}</b><span class="mute sm">${x.ev.tm ? new Date(x.s).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }) : 'All day'}${x.ev.loc ? ' · ' + esc(x.ev.loc) : ''}</span></div></div>`).join('') : '';
}
function strip() { return `<div class="strip"><button data-a="go" data-i="well"><b>${S.water}/8</b><span class="mute sm">glasses of water</span></button><button data-a="go" data-i="well"><b>${S.meals.length}/4</b><span class="mute sm">meals logged</span></button><button data-a="go" data-i="well"><b>${S.move}</b><span class="mute sm">minutes moving</span></button></div>`; }
function vToday() {
  const o = openTasks().slice(1, 6);
  return `<h1>${hello()}</h1><p class="mute">How is your energy?</p><div class="chips">${['Low', 'Medium', 'High'].map(e => `<button aria-pressed="${S.energy === e}" data-a="energy" data-i="${e}">${e}</button>`).join('')}</div>${composer()}${replyCard()}${previewCard()}${nowCard()}` +
    (o.length ? `<h2>Next</h2>` + o.map(t => taskRow(t, { compact: true })).join('') : '') + countdownCards(2) + agenda() + `<h2>Today's body check</h2>${strip()}`;
}
function vTasks() {
  const now = Date.now(), a = dayStart(now); let L;
  if (filt === 'done') L = doneTasks(); else { L = openTasks(); if (filt === 'today') L = L.filter(t => t.d != null && dayStart(t.d) <= a); if (filt === 'over') L = L.filter(isOver); }
  if (pfilt !== 'all') L = L.filter(t => t.pri === pfilt);
  const q = ($('#sq') && $('#sq').value || '').toLowerCase(); if (q) L = L.filter(t => (t.t + ' ' + (t.b || '')).toLowerCase().includes(q));
  return `<h1>Tasks</h1><input type="text" id="sq" placeholder="Search" aria-label="Search tasks" value="${esc(q)}"><div class="chips sm">${[['open', 'Open'], ['today', 'Today'], ['over', 'Overdue'], ['done', 'Done']].map(([k, l]) => `<button data-a="filt" data-i="${k}" aria-pressed="${filt === k}">${l}</button>`).join('')}</div><div class="chips sm">${[['all', 'Any priority'], ['high', 'High'], ['med', 'Medium'], ['low', 'Low']].map(([k, l]) => `<button data-a="pfilt" data-i="${k}" aria-pressed="${pfilt === k}">${l}</button>`).join('')}</div>` +
    (L.length ? L.map(t => taskRow(t)).join('') : `<p class="mute">${filt === 'done' ? 'Nothing completed yet.' : 'Nothing here. Add one from Today.'}</p>`) + (filt === 'done' && L.length ? `<button class="btn g" data-a="clear">Clear done</button>` : '');
}
function calData() {
  if (!CAL) { const n = new Date(); CAL = { y: n.getFullYear(), m: n.getMonth(), sel: dKey(Date.now()) }; } return CAL;
}
function vPlan() {
  const c = calData(), first = new Date(c.y, c.m, 1), start = new Date(c.y, c.m, 1 - first.getDay()), todayK = dKey(Date.now());
  const from = start.getTime(), to = addDays(from, 42), evs = S.events.flatMap(ev => occurrences(ev, from, to)), map = {};
  evs.forEach(o => { const k = dKey(o.s); (map[k] = map[k] || { e: 0, t: 0 }).e++; });
  S.tasks.filter(t => !t.done && !t.deleted && t.d != null).forEach(t => { const k = dKey(t.d); (map[k] = map[k] || { e: 0, t: 0 }).t++; });
  S.counts.forEach(x => { const k = dKey(x.at); (map[k] = map[k] || { e: 0, t: 0 }).e++; });
  let cells = ''; for (let i = 0; i < 42; i++) { const d = addDays(from, i), k = dKey(d), dd = new Date(d), m = map[k]; cells += `<button class="${dd.getMonth() !== c.m ? 'out ' : ''}${k === todayK ? 'today ' : ''}${k === c.sel ? 'sel' : ''}" data-a="day" data-i="${k}" aria-label="${esc(dd.toDateString())}">${dd.getDate()}${m ? `<i>${m.e ? '<b></b>' : ''}${m.t ? '<b class="t"></b>' : ''}</i>` : ''}</button>`; }
  const day0 = fromKey(c.sel), dayEv = eventsOn(day0), dayTk = S.tasks.filter(t => !t.done && !t.deleted && t.d != null && dKey(t.d) === c.sel).sort(rank), dayCt = S.counts.filter(x => dKey(x.at) === c.sel);
  const cnts = S.counts.slice().sort((a, b) => a.at - b.at);
  return `<h1>Plan</h1><div class="card"><div class="tr"><button class="btn g s" data-a="mprev" aria-label="Previous month">‹</button><b>${new Date(c.y, c.m, 1).toLocaleDateString('en-MY', { month: 'long', year: 'numeric' })}</b><button class="btn g s" data-a="mnext" aria-label="Next month">›</button></div><div class="cal" style="margin-top:10px">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<div class="h">${x}</div>`).join('')}${cells}</div><div class="row"><button class="btn s" data-a="mtoday">Today</button><button class="btn p s" data-a="newev">+ Event</button><button class="btn s" data-a="newcd">+ Countdown</button></div></div>` +
    `<h2>${esc(new Date(day0).toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>` +
    (dayEv.length || dayTk.length || dayCt.length ? dayEv.map(x => `<div class="card tr"><div><b>${esc(x.ev.t)}</b><span class="mute sm">${x.ev.tm ? esc(new Date(x.s).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' }) + ' to ' + new Date(x.e).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })) : 'All day'}${x.ev.loc ? ' · ' + esc(x.ev.loc) : ''}${x.ev.rec ? ' · ↻ ' + esc(E.describeRepeat(x.ev.rec)) : ''}</span></div><button class="btn g s" data-a="evedit" data-i="${esc(x.ev.id)}">Edit</button></div>`).join('') + dayTk.map(t => taskRow(t, { compact: true })).join('') + dayCt.map(x => `<div class="card tr"><div><b>🎉 ${esc(x.t)}</b></div></div>`).join('') : `<p class="mute">Nothing on this day.</p>`) +
    `<h2>Countdowns</h2>` + (cnts.length ? cnts.map(x => { const n = daysTo(x.at); return `<div class="card cnt"><div class="n">${Math.abs(n)}</div><div style="flex:1"><b>${esc(x.t)}</b><div class="mute sm">${n >= 0 ? (n === 0 ? 'today' : 'days to go') : 'days ago'} · ${esc(fmtWhen(x.at, false))}</div></div><div><button class="btn g s" data-a="cdpin" data-i="${esc(x.id)}" aria-pressed="${x.pin}">${x.pin ? '★' : '☆'}</button><button class="btn g s d" data-a="cddel" data-i="${esc(x.id)}" aria-label="Delete countdown">✕</button></div></div>`; }).join('') : `<p class="mute">Say “Countdown to Hari Raya on 10 March 2027” or tap + Countdown. Starred ones show on Today.</p>`);
}
function vWell() {
  return `<h1>Wellbeing</h1><p class="mute">Simple counts. No streaks, no guilt. Resets each morning.</p>
  <div class="card"><b>Water</b><div class="drops">${Array.from({ length: 8 }, (_, i) => `<i class="${i < S.water ? 'on' : ''}"></i>`).join('')}</div><div class="row"><button class="btn p" data-a="water" data-i="1">+ A glass</button><button class="btn" data-a="water" data-i="-1">Undo</button></div></div>
  <div class="card"><b>Meals today</b><div class="chips">${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(m => `<button aria-pressed="${S.meals.includes(m)}" data-a="meal" data-i="${m}">${m}</button>`).join('')}</div><p class="mute sm">Nemu does not count calories yet. It only notes that you ate.</p></div>
  <div class="card"><b>Movement</b><p class="big">${S.move}<span class="mute sm"> min</span></p><div class="row"><button class="btn p" data-a="move" data-i="5">+ 5 min</button><button class="btn" data-a="move" data-i="10">+ 10 min</button><button class="btn g" data-a="move" data-i="-5">Undo</button></div></div>
  <div class="card"><b>Plan a meal</b><p class="mute sm">Turns into a normal Nemu task.</p><input type="text" id="dish" placeholder="e.g. Nasi lemak for dinner"><div class="row"><button class="btn p" data-a="dish">Make it a task</button></div></div>`;
}
function vYou() {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  const notifState = !('Notification' in window) ? 'Not supported in this browser.' : Notification.permission === 'denied' ? 'Blocked in your browser settings.' : S.notif && Notification.permission === 'granted' ? 'On for this device.' : 'Off.';
  return `<h1>You</h1>
  <div class="card"><b>Your name</b><input type="text" id="nm" value="${esc(S.name)}" placeholder="Optional" maxlength="40"><div class="row"><button class="btn p" data-a="name">Save name</button></div></div>
  <div class="card"><b>Theme</b><div class="chips">${['auto', 'light', 'dark'].map(x => `<button aria-pressed="${S.theme === x}" data-a="theme" data-i="${x}">${x}</button>`).join('')}</div></div>
  <div class="card"><b>Reminders</b><p class="mute sm">${esc(notifState)} Alerts show while Nemu is open or installed on your Home Screen. Tasks with a date but no time remind you at:</p><input type="time" id="rt" value="${esc(S.remTime)}" aria-label="Default reminder time"><div class="row"><button class="btn p" data-a="notif">${S.notif ? 'Send a test' : 'Turn on alerts'}</button>${S.notif ? '<button class="btn" data-a="notifoff">Turn off</button>' : ''}</div><p class="mute sm">On iPhone, add Nemu to the Home Screen first. Alerts when the app is fully closed need background reminders (Advanced) or the Android app.</p></div>
  <div class="card"><b>Voice and assistants</b><p class="mute sm">Tap the microphone on Today and speak. Say it like: <i>Remind me to call Aisha tomorrow at 3pm</i>. Say what, then when. Hard to catch: “do that thing later”.</p><label class="f" for="vl">Voice language</label><select id="vl">${[['en-MY', 'English (Malaysia)'], ['ms-MY', 'Bahasa Melayu'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)']].map(([v, l]) => `<option value="${v}"${S.voiceLang === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
  <details style="margin-top:12px"><summary><b>Siri and Google Assistant</b></summary><p class="sm">Nemu opens a preview from a link, so nothing is saved until you confirm. Your link:</p><input type="text" readonly id="lk" value="${esc(base + '?add=')}" onfocus="this.select()"><p class="sm"><b>iPhone:</b> Shortcuts > New Shortcut > <i>Ask for Input</i> (Text) > <i>Open URLs</i> with the link above followed by the Provided Input. Name it “Hi Nemu”, then say “Hey Siri, Hi Nemu”.</p><p class="sm"><b>Android:</b> install Nemu from the browser menu. Then Share any text to Nemu, or say “Hey Google, open Nemu” and tap the microphone. Google Routines can open the link with your own words.</p></details></div>
  <div class="card"><b>Helper for understanding tasks (optional)</b><p class="mute sm">Offline reading always works. If you run your own server (for example Qwen behind a function), paste its https address. It only reads your text and returns task fields. It cannot chat, and Nemu checks everything it returns.</p><input type="url" id="ai" value="${esc(S.cfg.ai)}" placeholder="https://your-server/functions/v1/interpret" inputmode="url"><div class="row"><button class="btn p" data-a="aisave">Save</button><button class="btn" data-a="aitest">Test</button></div></div>
  <div class="card"><b>Calendar and backup</b><p class="mute sm">Import or export .ics for Google, Outlook or Apple Calendar. ${S.events.length} events saved.</p><input type="file" id="ics" accept=".ics,text/calendar"><div class="row"><button class="btn" data-a="icsout">Export .ics</button>${S.events.length ? '<button class="btn g" data-a="clrcal">Clear events</button>' : ''}</div></div>
  <div class="card"><b>Your data</b><p class="mute sm">Everything stays on this device. Nothing is sent anywhere unless you set a helper server or background reminders.</p><div class="row"><button class="btn" data-a="export">Download a copy</button><button class="btn" data-a="importjson">Restore from a copy</button></div><input type="file" id="jf" accept="application/json" hidden><div class="row"><button class="btn g d" data-a="wipe">Delete everything</button></div></div>
  <div class="card"><details><summary><b>Advanced: background reminders</b></summary><p class="mute sm">Optional Supabase project with Web Push. Leave empty to skip. Use only the public (anon) key.</p><label class="f" for="sbu">Supabase URL</label><input type="url" id="sbu" value="${esc(S.cfg.sbUrl)}" placeholder="https://xxxx.supabase.co"><label class="f" for="sbk">Public anon key</label><input type="text" id="sbk" value="${esc(S.cfg.sbKey)}"><label class="f" for="vp">VAPID public key</label><input type="text" id="vp" value="${esc(S.cfg.vapid)}"><div class="row"><button class="btn" data-a="sbsave">Save</button><button class="btn p" data-a="push">${S.push ? 'Turn on again' : 'Turn on background reminders'}</button></div></details></div>
  <p class="mute sm" style="text-align:center">Nemu ${VERSION}</p>`;
}
function vWidget() {
  const o = openTasks().slice(0, 6), t = o[0];
  return `<h1>Nemu</h1>${composer()}${replyCard()}${previewCard()}${t ? `<div class="now"><p class="mute sm">Now</p><b style="font-size:1.3em">${esc(t.t)}</b><p class="sm">${whenLine(t)}</p><div class="row"><button class="btn p" data-a="focus" data-i="${esc(t.id)}">Start</button><button class="btn" data-a="done" data-i="${esc(t.id)}">Done</button></div></div>` : '<p class="mute">Nothing is waiting.</p>'}<h2>Reminders</h2>${o.slice(1).map(x => taskRow(x, { compact: true })).join('') || '<p class="mute">All clear.</p>'}<p style="text-align:center"><a href="./">Open Nemu</a></p>`;
}
function nav() {
  const T = [['today', 'Today'], ['tasks', 'Tasks'], ['plus', '+'], ['plan', 'Plan'], ['you', 'You']], cur = tab === 'well' ? 'you' : tab;
  $('#nav').innerHTML = T.map(([k, l]) => k === 'plus' ? `<button class="plus" data-a="plus" aria-label="New task">+</button>` : `<button data-a="go" data-i="${k}" ${cur === k ? 'aria-current="page"' : ''}>${l}</button>`).join('');
}
function render() {
  document.documentElement.dataset.theme = S.theme === 'auto' ? '' : S.theme; document.body.classList.toggle('widget', tab === 'widget');
  const keep = { c: $('#c') && $('#c').selectionStart };
  $('#view').innerHTML = { today: vToday, tasks: vTasks, plan: vPlan, well: vWell, you: vYou, widget: vWidget }[tab](); nav();
  const ta = $('#c'); if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; }
}

/* ---------- sheets: edit task / event / new event / new countdown ---------- */
function openSheet(html) { $('#sheet').innerHTML = `<div>${html}</div>`; $('#sheet').classList.add('on'); const i = $('#sheet input[type=text]'); if (i && !ED.isNew) i.blur(); }
function editSheet() {
  const f = ED.f, k = f.kind;
  openSheet(`<h1>${ED.isNew ? 'New ' + k : 'Edit ' + k}</h1>${formHTML('e', f, { kindPick: false })}<div class="row"><button class="btn p" data-a="esave">Save</button>${!ED.isNew && k === 'task' ? `<button class="btn" data-a="focus" data-i="${esc(ED.id)}">Start</button>` : ''}${!ED.isNew ? `<button class="btn d" data-a="edel">Delete</button>` : ''}<button class="btn g" data-a="sx">Cancel</button></div>`);
}

/* ---------- actions ---------- */
const A = {
  go(i) { tab = i; R = null; P = null; render(); window.scrollTo(0, 0); },
  plus() { tab = 'today'; render(); $('#c').focus(); },
  energy(i) { S.energy = i; save(); render(); },
  send() { ask(); }, mic() { voice(); },
  create() {
    if (!P) return; const dups = P.forms.map(dupOf).filter(Boolean);
    if (dups.length && !P.dupOk) { P.dupOk = true; render(); return; }
    const r = commit(P.forms); if (r.error) return toast(r.error);
    const n = r.n, kinds = P.forms.map(f => f.kind); P = null; draft = ''; save(); render(); toast(n > 1 ? 'Saved ' + n + ' items' : kinds[0] === 'event' ? 'Event saved' : kinds[0] === 'countdown' ? 'Countdown saved' : 'Saved', true);
  },
  mode() { P.mode = P.mode === 'split' ? 'one' : 'split'; P.dupOk = false; P.forms = (P.mode === 'split' ? P.res.split : P.res.items).map(toForm); render(); },
  cancel() { P = null; render(); }, rx() { R = null; render(); },
  kind(i, el) { const { o } = resolve(el.dataset.p); if (!o) return; const old = o.kind; if (old === i) return; o.kind = i; if (i === 'event' && !o.time) { o.end = ''; } o.repKey = i === 'countdown' ? '' : o.repKey; render(); },
  pri(i, el) { const { o } = resolve(el.dataset.p); o.pri = i; if (el.dataset.p === 'e') editSheet(); else render(); },
  nodate(i, el) { const { o } = resolve(el.dataset.p); o.date = ''; o.time = ''; if (el.dataset.p === 'e') editSheet(); else render(); },
  subadd(i, el) { const { o } = resolve(el.dataset.p); o.subs.push({ id: uid(), t: '', done: false }); if (el.dataset.p === 'e') editSheet(); else render(); },
  subdel(i, el) { const { o } = resolve(el.dataset.p); o.subs.splice(+i, 1); if (el.dataset.p === 'e') editSheet(); else render(); },
  done(i) { finish(i); save(); render(); const t = find(i); toast('Done. Nice.' + (t && t.rec ? ' Next one is set.' : ''), true); if (F && F.id === i) fclose(); },
  undone(i) { const t = find(i); if (t) { t.done = false; t.doneAt = null; save(); render(); } },
  del(i) { const t = find(i); if (t) { snap(); t.deleted = true; t.done = true; closeBanner(i); } save(); render(); toast('Deleted', true); },
  clear() { snap(); S.tasks = S.tasks.filter(t => !t.done); save(); render(); toast('Cleared', true); },
  small(i) { const t = find(i); t.small = true; save(); render(); },
  later(i) { const t = find(i); snap(); t.d = addDays(dayStart(Date.now()), 1); t.tm = false; t.nk = null; save(); render(); toast('Moved to tomorrow', true); },
  snooze(i) { const t = find(i); if (t) { t.sn = Date.now() + 6e5; t.nk = null; save(); } closeBanner(i); toast('Reminding you in 10 minutes'); },
  bx(i) { closeBanner(i); }, showover() { filt = 'over'; tab = 'tasks'; $('#banner').innerHTML = ''; render(); },
  undo() { if (!UNDO) return; try { const o = JSON.parse(UNDO); S.tasks = o.tasks; S.events = o.events; S.counts = o.counts; UNDO = null; save(); render(); toast('Undone'); } catch (e) {} },
  open(i) { const t = find(i); if (!t) return; ED = { id: i, f: toForm(Object.assign({ kind: 'task' }, t)) }; ED.f.subs = t.subs.map(s => Object.assign({}, s)); editSheet(); },
  evedit(i) { const v = S.events.find(x => x.id === i); if (!v) return; ED = { id: i, f: toForm(Object.assign({ kind: 'event' }, v)) }; editSheet(); },
  newev() { const c = calData(); ED = { isNew: true, f: toForm({ kind: 'event', t: '', s: fromKey(c.sel, '09:00'), e: fromKey(c.sel, '10:00'), tm: false }) }; ED.f.time = ''; ED.f.end = ''; editSheet(); },
  newcd() { const c = calData(); ED = { isNew: true, f: toForm({ kind: 'countdown', t: '', at: fromKey(c.sel) }) }; editSheet(); },
  esave() {
    const f = ED.f, r = fromForm(f); if (r.error) return toast(r.error); snap();
    if (ED.isNew) { if (r.kind === 'event') S.events.push(cleanEvent(Object.assign({ id: uid(), src: 'user' }, r.v))); else S.counts.push(cleanCount(Object.assign({ id: uid(), pin: S.counts.length < 2 }, r.v))); }
    else if (r.kind === 'task') { const t = find(ED.id); Object.assign(t, r.v, { nk: t.d === r.v.d ? t.nk : null, sn: null }); }
    else { const v = S.events.find(x => x.id === ED.id); Object.assign(v, r.v, { nk: null }); }
    sheetClose(); save(); render(); toast('Saved', true);
  },
  edel() { snap(); if (ED.f.kind === 'task') { const t = find(ED.id); t.deleted = true; t.done = true; } else S.events = S.events.filter(x => x.id !== ED.id); sheetClose(); save(); render(); toast('Deleted', true); },
  sx: sheetClose,
  focus(i, el) { const t = find(i); if (!t) return; sheetClose(); closeBanner(i); F = { id: i, len: 120, left: 120, run: false, end: 0 }; fshow(); },
  flen(i) { F.len = +i * 60; F.left = F.len; F.run = false; clearInterval(fiv); fshow(); },
  fgo() { if (F.run) { F.left = Math.max(0, Math.ceil((F.end - Date.now()) / 1000)); F.run = false; clearInterval(fiv); } else { F.end = Date.now() + F.left * 1000; F.run = true; clearInterval(fiv); fiv = setInterval(ftick, 500); } fshow(); },
  fdone() { const id = F.id; fclose(); A.done(id); }, fx: fclose,
  filt(i) { filt = i; render(); }, pfilt(i) { pfilt = i; render(); },
  day(i) { const c = calData(); c.sel = i; const d = fromKey(i); c.y = new Date(d).getFullYear(); c.m = new Date(d).getMonth(); render(); },
  mprev() { const c = calData(); c.m--; if (c.m < 0) { c.m = 11; c.y--; } render(); }, mnext() { const c = calData(); c.m++; if (c.m > 11) { c.m = 0; c.y++; } render(); },
  mtoday() { CAL = null; render(); },
  cdpin(i) { const c = S.counts.find(x => x.id === i); c.pin = !c.pin; save(); render(); }, cddel(i) { snap(); S.counts = S.counts.filter(x => x.id !== i); save(); render(); toast('Deleted', true); },
  water(i) { S.water = Math.max(0, Math.min(8, S.water + +i)); save(); render(); },
  meal(i) { S.meals = S.meals.includes(i) ? S.meals.filter(m => m !== i) : [...S.meals, i]; save(); render(); },
  move(i) { S.move = Math.max(0, S.move + +i); save(); render(); },
  dish() { const v = clampStr($('#dish').value, 120); if (!v) return; S.tasks.push(cleanTask({ id: uid(), t: v, b: 'Meal plan from Wellbeing' })); save(); tab = 'tasks'; render(); toast('Added to Tasks'); },
  name() { S.name = clampStr($('#nm').value, 40); save(); render(); toast('Saved'); },
  theme(i) { S.theme = i; save(); render(); },
  async notif() {
    if (!('Notification' in window)) return toast('This browser does not support alerts.');
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') { S.notif = false; save(); render(); return toast('Alerts are blocked. Allow them in your browser settings.'); }
    S.notif = true; save(); render(); await notify('Nemu', 'Alerts are working.', 'test'); toast('Test sent');
  },
  notifoff() { S.notif = false; save(); render(); },
  async aitest() {
    if (!S.cfg.ai) return toast('Save the helper address first');
    try { const r = await fetch(S.cfg.ai, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, S.cfg.sbKey && /supabase\.co/.test(S.cfg.ai) ? { apikey: S.cfg.sbKey, Authorization: 'Bearer ' + S.cfg.sbKey } : {}), body: JSON.stringify({ text: 'call mum tomorrow at 5pm', now: new Date().toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) }); const v = r.ok ? E.validateAI(await r.json(), {}) : null; toast(v ? 'Helper works: ' + v.t : 'Helper replied, but not in the right shape (' + r.status + ')'); } catch (e) { toast('Could not reach the helper. Nemu will keep using the offline reader.'); }
  },
  aisave() { const v = $('#ai').value.trim(); if (v && !/^https:\/\/[^\s]+$/.test(v)) return toast('The address must start with https://'); S.cfg.ai = v; save(); toast(v ? 'Helper saved' : 'Helper removed'); },
  sbsave() { S.cfg.sbUrl = $('#sbu').value.trim(); S.cfg.sbKey = clampStr($('#sbk').value, 400); S.cfg.vapid = clampStr($('#vp').value, 200); if (S.cfg.sbUrl && !/^https:\/\//.test(S.cfg.sbUrl)) { S.cfg.sbUrl = ''; return toast('The URL must start with https://'); } save(); toast('Saved'); },
  push: enablePush, clrcal() { snap(); S.events = []; save(); render(); toast('Events cleared', true); }, icsout: exportIcs,
  export() { download('nemu-data-' + today() + '.json', JSON.stringify(S, null, 1)); },
  importjson() { $('#jf').click(); },
  wipe() { openSheet(`<h1>Delete everything?</h1><p class="mute">All tasks, events, countdowns and settings on this device will be removed. Download a copy first if you might want them back.</p><div class="row"><button class="btn d" data-a="wipe2">Delete everything</button><button class="btn g" data-a="sx">Cancel</button></div>`); ED = { isNew: true, f: {} }; },
  wipe2() { const keep = { cfg: S.cfg }; S = DEFAULTS(); S.migrated = ['v3', 'v2', 'v10']; S.cfg = keep.cfg; ED = null; sheetClose(); save(); render(); toast('Everything deleted'); }
};

/* ---------- events ---------- */
document.addEventListener('click', e => {
  if (e.target.id === 'sheet') { if (F) fclose(); else sheetClose(); return; }
  const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) { e.preventDefault(); A[b.dataset.a](b.dataset.i, b); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#sheet').classList.contains('on')) { F ? fclose() : sheetClose(); return; }
  if (e.target.id === 'c' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); }
  if (e.key === 'Enter' && e.target.matches('.body[data-a]')) A.open(e.target.dataset.i);
});
function setField(el) {
  const path = el.dataset.f; if (!path) return; const [root, ...rest] = path.split('.'); const { o } = resolve(root); if (!o) return;
  let tgt = o; for (let i = 0; i < rest.length - 1; i++) tgt = tgt[rest[i]]; const key = rest[rest.length - 1];
  tgt[key] = el.type === 'checkbox' ? el.checked : el.value;
  if (key === 'repKey') o.rec = o.repKey === 'custom' ? o.rec : null;
  if (el.type === 'checkbox') el.closest('.sub').classList.toggle('done', el.checked);
}
document.addEventListener('input', e => {
  if (e.target.id === 'c') { draft = e.target.value; e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'; }
  else if (e.target.id === 'sq') { const v = e.target.value, pos = e.target.selectionStart; render(); const s = $('#sq'); s.value = v; s.focus(); s.setSelectionRange(pos, pos); }
  else setField(e.target);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'ics' && t.files[0]) importIcs(t.files[0]);
  else if (t.id === 'rt') { S.remTime = t.value || '09:00'; save(); }
  else if (t.id === 'vl') { S.voiceLang = t.value; save(); }
  else if (t.id === 'jf' && t.files[0]) t.files[0].text().then(txt => { try { const o = sanitize(JSON.parse(txt)); if (!o.tasks.length && !o.events.length && !o.counts.length && !Object.keys(JSON.parse(txt)).length) throw 0; S = o; S.migrated = ['v3', 'v2', 'v10']; save(); render(); toast('Restored ' + (o.tasks.length + o.events.length + o.counts.length) + ' items'); } catch (x) { toast('That file is not a Nemu backup.'); } });
  else setField(t);
});
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'notification-click' && e.data.id && find(e.data.id)) A.open(e.data.id); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S.day !== today()) { Object.assign(S, { day: today(), water: 0, meals: [], move: 0 }); save(); } tick(); softRender(); } });

/* ---------- boot ---------- */
load();
(function boot() {
  const q = new URLSearchParams(location.search);
  const incoming = q.get('add') || q.get('q') || [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join(' ').trim();
  const view = q.get('view'); if (view === 'widget') tab = 'widget'; else if (['today', 'tasks', 'plan', 'well', 'you'].includes(view)) tab = view;
  if (incoming) { draft = incoming.slice(0, 2000); if (tab !== 'widget') tab = 'today'; }
  const taskId = q.get('task');
  if (location.search) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
  render();
  if (incoming) ask();
  if (taskId && find(taskId)) A.open(taskId);
  if (q.get('voice') === '1') setTimeout(() => { if (window.SpeechRecognition || window.webkitSpeechRecognition) { toast('Tap the microphone and speak'); const m = $('.mic'); if (m) m.focus(); } else toast('Voice typing is not supported here. Use your keyboard microphone.'); }, 400);
  tick(); setInterval(tick, 15000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
