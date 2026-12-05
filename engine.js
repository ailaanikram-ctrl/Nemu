/* Nemu Engine v4 - one interpreter for the whole app.
   Replaces: nemuTaskInterpreter (src/lib), Nemu 3 parse(), v33/v34/v35 engines and the five "Download ... fix" patches.
   EN + MS + mixed. Local time only. Never invents a date, time, link or owner.
   Browser: window.NemuEngine. Node: require('./engine.js'). No dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NemuEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- lexicon (merged from nemu-knowledge.json, core.json, v10 index.html, nemuTaskInterpreter) ---------- */
  const WEEK = { sunday: 0, sun: 0, ahad: 0, monday: 1, mon: 1, isnin: 1, tuesday: 2, tue: 2, tues: 2, selasa: 2, wednesday: 3, wed: 3, rabu: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, khamis: 4, friday: 5, fri: 5, jumaat: 5, saturday: 6, sat: 6, sabtu: 6 };
  const MONTH = { january: 0, jan: 0, januari: 0, february: 1, feb: 1, februari: 1, march: 2, mar: 2, mac: 2, april: 3, apr: 3, may: 4, mei: 4, june: 5, jun: 5, july: 6, jul: 6, julai: 6, august: 7, aug: 7, ogos: 7, september: 8, sept: 8, sep: 8, october: 9, oct: 9, okt: 9, oktober: 9, november: 10, nov: 10, december: 11, dec: 11, dis: 11, disember: 11 };
  const VERBS_EN = 'submit send prepare review check confirm buy pay book call email update complete finish calculate record monitor open collect upload print apply register attend clean repair replace order deliver explain guide brief conduct display laminate train share teach analyse analyze approve schedule verify install create draft publish follow cancel renew return pick drop write read study finish fix make clear wash cook visit meet sign file renew notify place put take bring ask reply message text fill cut water feed walk exercise practice organise organize pack prepare book arrange discuss plan test deploy back'.split(/\s+/);
  const VERBS_MS = 'hantar serah sediakan semak sahkan beli bayar tempah hubungi telefon siapkan selesaikan kira rekod pantau buka ambil muat cetak mohon daftar hadir bersihkan baiki ganti pesan terangkan bimbing taklimat jalankan pamer lamina latih kongsi ajar analisis luluskan jadualkan pastikan pasang cipta draf terbitkan susulan lapor jumpa tandatangan batalkan perbaharui isi tulis baca belajar masak lawat siram kemas bawa tanya balas pasang susun bincang rancang uji'.split(/\s+/);
  const VERB_SET = new Set([...VERBS_EN, ...VERBS_MS]);
  const VERB_RX = '(?:' + [...VERB_SET].sort((a, b) => b.length - a.length).join('|') + ')';
  const MS_MARK = /\b(esok|lusa|hari ini|pukul|jam|pagi|petang|malam|setiap|harian|mingguan|bulanan|sebelum|untuk|dan|kemudian|saya|tolong|sila|minggu depan|haribulan|bila sempat|segera)\b/gi;
  const EN_MARK = /\b(tomorrow|today|tonight|every|daily|weekly|monthly|before|and|then|please|remind|next week|when free|urgent)\b/gi;

  /* ---------- small helpers ---------- */
  const pad = n => String(n).padStart(2, '0');
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const lastDom = (y, m) => new Date(y, m + 1, 0).getDate();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function clean(v) {
    return String(v == null ? '' : v)
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, '...')
      .replace(/\u2028|\u2029|\r/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  function detectLanguage(t) {
    const ms = (t.match(MS_MARK) || []).length, en = (t.match(EN_MARK) || []).length;
    if (ms && en) return 'mixed'; if (ms) return 'ms'; return 'en';
  }
  function safeUrl(u) {
    try { const x = new URL(u.replace(/[),.;]+$/, '')); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; }
  }

  /* ---------- time ---------- */
  const TIME_RX = new RegExp(
    '(?:\\b(at|by|before|until|till|pukul|jam|sebelum|@)\\s*)?' +
    '(?:\\b(\\d{1,2})[:.](\\d{2})\\s*(a\\.?m\\.?|p\\.?m\\.?|pagi|petang|malam|tengah hari)?\\b' +
    '|\\b(\\d{1,2})\\s*(a\\.?m\\.?|p\\.?m\\.?|pagi|petang|malam|tengah hari)\\b' +
    '|\\b(noon|midnight|tengah hari|tengah malam|eod|end of day)\\b' +
    '|\\b(?:pukul|jam)\\s*(\\d{1,2})\\b(?:\\s*(a\\.?m\\.?|p\\.?m\\.?|pagi|petang|malam|tengah hari))?(?!\\s*(?:[:.]\\d|%|hari|minit|orang|biji|kali))' +
    '|\\b(?:at|by|before|@)\\s*(\\d{1,2})\\b(?!\\s*(?:[:.]\\d|%|days?|mins?|minutes?|hours?|people|items?|times?|x\\b|kg|pcs|st|nd|rd|th)))', 'gi');

  function to24(h, mer, bare) {
    mer = (mer || '').toLowerCase().replace(/\./g, '');
    if (mer === 'pm') return h < 12 ? h + 12 : h;
    if (mer === 'am') return h === 12 ? 0 : h;
    if (mer === 'pagi') return h === 12 ? 0 : h;
    if (mer === 'tengah hari') return h >= 1 && h <= 5 ? h + 12 : h;
    if (mer === 'petang') return h < 12 ? h + 12 : h;
    if (mer === 'malam') return h === 12 ? 0 : h >= 6 && h < 12 ? h + 12 : h;
    if (bare) return h >= 1 && h <= 6 ? h + 12 : h; // "at 3" -> 3 PM, "at 9" -> 9 AM
    return h;
  }
  function findTimes(s) {
    const out = []; let m; TIME_RX.lastIndex = 0;
    while ((m = TIME_RX.exec(s))) {
      if (!m[0].trim()) { TIME_RX.lastIndex++; continue; }
      let h, mi = 0, ok = true;
      if (m[2] != null) { h = +m[2]; mi = +m[3]; const mer = m[4]; if (h > 24 || mi > 59) ok = false; else h = to24(h, mer, false); }
      else if (m[5] != null) { h = +m[5]; if (h < 1 || h > 12) ok = false; else h = to24(h, m[6], false); }
      else if (m[7]) {
        const w = m[7].toLowerCase();
        if (w === 'noon' || w === 'tengah hari') { h = 12; } else if (w === 'midnight' || w === 'tengah malam') { h = 0; } else { h = 17; }
      }
      else if (m[8] != null) { h = +m[8]; if (h < 1 || h > 12) ok = false; else h = to24(h, m[9] || '', !m[9]); }
      else if (m[10] != null) { h = +m[10]; if (h < 1 || h > 12) ok = false; else h = to24(h, '', true); }
      if (!ok || h > 23) continue;
      const lead = (m[1] || '').toLowerCase();
      // a bare "2.5" or plain number never counts; "at/by" etc. already checked in the regex
      out.push({ h, m: mi, start: m.index, end: m.index + m[0].length, lead, raw: m[0].trim() });
    }
    return out;
  }

  /* ---------- date ---------- */
  function findDate(s, now) {
    const t = s.toLowerCase(); const today = dayStart(now); let m;
    const res = (date, rx, extra) => Object.assign({ date, start: rx.index, end: rx.index + rx[0].length }, extra || {});
    const tryRx = (re) => { re.lastIndex = 0; return re.exec(t); };

    if ((m = tryRx(/\b(?:the\s+)?day after tomorrow\b|\blusa\b/))) return res(addDays(today, 2), m);
    if ((m = tryRx(/\b(?:tomorrow|tmrw|tmr|esok)\b/))) return res(addDays(today, 1), m);
    if ((m = tryRx(/\b(?:today|tonight|hari ini|malam ini)\b/))) return res(today, m);
    if ((m = tryRx(/\b(?:(?:in|dalam)\s+(\d{1,3})\s*(minutes?|mins?|minit|hours?|hrs?|jam|days?|hari|weeks?|minggu|months?|bulan)\b|(\d{1,3})\s*(minutes?|mins?|minit|hours?|hrs?|days?|hari|weeks?|minggu|months?|bulan)\s+(?:from now|later|lagi))/))) {
      m[1] = m[1] || m[3]; m[2] = m[2] || m[4];
      const n = +m[1], u = m[2]; const d = new Date(now);
      if (/^(minutes?|mins?|minit)$/.test(u)) { d.setMinutes(d.getMinutes() + n); return res(d, m, { exactTime: true }); }
      if (/^(hours?|hrs?|jam)$/.test(u)) { d.setHours(d.getHours() + n); return res(d, m, { exactTime: true }); }
      if (/^(days?|hari)$/.test(u)) return res(addDays(today, n), m);
      if (/^(weeks?|minggu)$/.test(u)) return res(addDays(today, 7 * n), m);
      const x = new Date(today); x.setMonth(x.getMonth() + n); return res(x, m);
    }
    if ((m = tryRx(/\b(?:next week|minggu depan)\b/))) { const d = addDays(today, ((8 - today.getDay()) % 7) || 7); return res(d, m, { note: 'Assumed next Monday' }); }
    if ((m = tryRx(/\b(?:end of (?:the )?month|hujung bulan|akhir bulan)\b/))) return res(new Date(today.getFullYear(), today.getMonth(), lastDom(today.getFullYear(), today.getMonth())), m);
    if ((m = tryRx(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/))) return res(new Date(+m[1], +m[2] - 1, +m[3]), m);
    // 25/12, 25/12/2026, 25-12-2026 (day first, Malaysia)
    if ((m = tryRx(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b(?!\s*(?:am|pm|:))/))) {
      const dd = +m[1], mm = +m[2]; if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        let y = m[3] ? +m[3] : today.getFullYear(); if (y < 100) y += 2000; let d = new Date(y, mm - 1, dd);
        if (!m[3] && d < today) d = new Date(y + 1, mm - 1, dd); return res(d, m);
      }
    }
    const mon = Object.keys(MONTH).sort((a, b) => b.length - a.length).join('|');
    let re = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(' + mon + ')\\b(?:\\s*,?\\s*(20\\d{2}))?', 'i');
    if ((m = re.exec(t))) { const y = m[3] ? +m[3] : today.getFullYear(); let d = new Date(y, MONTH[m[2]], +m[1]); if (!m[3] && d < today) d = new Date(y + 1, MONTH[m[2]], +m[1]); return res(d, m); }
    re = new RegExp('\\b(' + mon + ')\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(20\\d{2}))?', 'i');
    if ((m = re.exec(t))) { const y = m[3] ? +m[3] : today.getFullYear(); let d = new Date(y, MONTH[m[1]], +m[2]); if (!m[3] && d < today) d = new Date(y + 1, MONTH[m[1]], +m[2]); return res(d, m); }
    const wk = Object.keys(WEEK).sort((a, b) => b.length - a.length).join('|');
    re = new RegExp('\\b(?:(next|this|on|pada|hari)\\s+)?(' + wk + ')\\b(?:\\s+(depan|ini))?', 'i');
    if ((m = re.exec(t))) {
      // "sat" / "mar" / "may" can be ordinary words: require a full name, a 3-letter name with a lead word, or a clear time context
      const full = m[2].length > 3 || /^(sun|mon|tue|wed|thu|fri|sat)$/.test(m[2]) && (m[1] || /\d/.test(t));
      if (full) { let delta = (WEEK[m[2]] - today.getDay() + 7) % 7; if (delta === 0) delta = 7; return res(addDays(today, delta), m, { weekday: WEEK[m[2]] }); }
    }
    return null;
  }

  /* ---------- repeat ---------- */
  function findRepeat(s) {
    const t = s.toLowerCase(); let m;
    const hit = (rec, rx) => ({ rec, start: rx.index, end: rx.index + rx[0].length });
    const wk = Object.keys(WEEK).sort((a, b) => b.length - a.length).join('|');
    if ((m = /\b(?:every|each|setiap)\s+(?:weekdays?|hari\s+(?:bekerja|kerja|persekolahan|sekolah))\b|\bweekdays\b|\bhari bekerja\b/.exec(t))) return hit({ u: 'week', n: 1, wd: [1, 2, 3, 4, 5] }, m);
    if ((m = new RegExp('\\b(?:every|each|setiap)\\s+((?:(?:' + wk + ')(?:\\s*(?:,|and|dan|&)\\s*)?)+)\\b', 'i').exec(t))) {
      const wd = [...new Set((m[1].match(new RegExp('\\b(' + wk + ')\\b', 'g')) || []).map(w => WEEK[w]))].sort(); return hit({ u: 'week', n: 1, wd }, m);
    }
    if ((m = /\b(?:every|setiap)\s+(\d{1,2})\s*(days?|hari|weeks?|minggu|months?|bulan|years?|tahun)\b/.exec(t))) {
      const u = /^(day|hari)/.test(m[2]) ? 'day' : /^(week|minggu)/.test(m[2]) ? 'week' : /^(month|bulan)/.test(m[2]) ? 'month' : 'year'; return hit({ u, n: +m[1] }, m);
    }
    if ((m = /\b(?:every other week|every two weeks|every 2 weeks|fortnightly|setiap dua minggu|dua minggu sekali)\b/.exec(t))) return hit({ u: 'week', n: 2 }, m);
    if ((m = /\b(?:quarterly|every quarter|setiap suku tahun)\b/.exec(t))) return hit({ u: 'month', n: 3 }, m);
    if ((m = /\b(?:every day|everyday|each day|daily|every (?:morning|night|evening|afternoon)|setiap hari|setiap pagi|setiap malam|harian)\b/.exec(t))) return hit({ u: 'day', n: 1 }, m);
    if ((m = /\b(?:every week|each week|weekly|setiap minggu|mingguan)\b/.exec(t))) return hit({ u: 'week', n: 1 }, m);
    if ((m = /\b(?:every month|each month|monthly|setiap bulan|bulanan)\b/.exec(t))) return hit({ u: 'month', n: 1 }, m);
    if ((m = /\b(?:every year|each year|yearly|annually|setiap tahun|tahunan)\b/.exec(t))) return hit({ u: 'year', n: 1 }, m);
    return null;
  }
  function findDayOfMonth(s) {
    const m = /\b(?:on the|on|pada|setiap)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:of every month|of the month|haribulan|hb))?\b(?!\s*(?:am|pm|:|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mei|mac|ogos|dis))/i.exec(s);
    return m && +m[1] >= 1 && +m[1] <= 31 ? { dom: +m[1], start: m.index, end: m.index + m[0].length } : null;
  }

  /* ---------- priority ---------- */
  const PRI_HIGH = /\b(urgent(?:ly)?|asap|immediately|critical|high priority|top priority|segera|kritikal|penting|keutamaan tinggi|cepat)\b/i;
  const PRI_LOW = /\b(when free|whenever|no rush|someday|optional|low priority|bila sempat|bila lapang|tidak tergesa-gesa|keutamaan rendah|pilihan)\b/i;
  function priorityOf(s) { return PRI_HIGH.test(s) ? 'high' : PRI_LOW.test(s) ? 'low' : 'med'; }

  /* ---------- text hygiene ---------- */
  const WAKE = /^\s*(?:hi|hey|hello|ok|okay|hai|helo)[\s,]+(?:nemu|nemo|nemu app)[\s,:.!-]*|^\s*nemu[\s,:]+/i;
  const NOISE_HEAD = /^(?:dear\s+[^,\n]+,\s*|good\s+(?:morning|afternoon|evening)[^,\n]*[,.]\s*|hi\s+(?:team|all|everyone)[,.!]?\s*|please be informed(?: that)?[,:]?\s*|please take note(?: that)?[,:]?\s*|kindly take note(?: that)?[,:]?\s*|moving forward[,:]?\s*|effective\s*[,:]\s*|for your information[,:]?\s*|sila ambil maklum(?: bahawa)?[,:]?\s*|untuk makluman[,:]?\s*|mulai sekarang[,:]?\s*|effective (?:today|immediately|from [^,\n]+)[,:]?\s*)/i;
  const ASK_HEAD = /^(?:(?:can|could|would) you (?:please )?|(?:please|pls|plz|kindly|tolong|sila|boleh)\s+|reminder\s*[:,-]\s*|i (?:need|have|want) to\s+|i must\s+|don'?t forget to\s+|jangan lupa(?: untuk)?\s+|saya perlu\s+|saya nak\s+|remind me (?:to|2|about)\s+|ingatkan saya(?: untuk)?\s+|add (?:a )?(?:task|reminder)(?: to| for)?\s+|create (?:a )?(?:task|reminder)(?: to| for)?\s+|new task[:,]?\s*|task[:]\s*|cipta tugasan(?: untuk)?\s+|tambah tugasan(?: untuk)?\s+|set (?:a )?reminder(?: to| for)?\s+)+/i;
  const OBLIG = /^(?:(?:all|every|each|semua)\s+[a-z ]{2,30}?\s+(?:are|is|must|should|need to|perlu|mesti|kena|adalah dikehendaki)\s+(?:required to\s+|expected to\s+|diminta untuk\s+)?|(?:you|we|staff|team|kita|anda)\s+(?:must|should|need to|are required to|perlu|mesti|kena)\s+|(?:[A-Z]{2,5})\s+(?:must|should|to|perlu|mesti)\s+)/i;
  const TAIL_JUNK = /[\s,;:\-]*(?:\b(?:at|by|before|until|till|on|in|pada|sebelum|pukul|jam|di|every|setiap|from|dari|for|untuk|and|dan|then|kemudian|during)\b[\s,;:\-]*)+$/i;

  function shortTitle(v, max) {
    max = max || 90; v = v.replace(/\s+/g, ' ').trim(); if (v.length <= max) return v;
    const cut = v.slice(0, max + 1), at = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf(','));
    return (at > 30 ? cut.slice(0, at) : v.slice(0, max)).replace(/[,:;\s-]+$/, '') + '...';
  }
  function stripSpans(s, spans) {
    spans = spans.filter(Boolean).map(x => ({ start: x.start, end: x.end })).sort((a, b) => a.start - b.start);
    const merged = []; for (const sp of spans) { const l = merged[merged.length - 1]; if (l && sp.start <= l.end) l.end = Math.max(l.end, sp.end); else merged.push(sp); }
    spans = merged.reverse(); let out = s;
    for (const sp of spans) out = out.slice(0, sp.start) + ' ' + out.slice(sp.end);
    return out;
  }
  function tidy(s) {
    s = s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/([,;:])\s*(?=[,;:])/g, '');
    let prev; do { prev = s; s = s.replace(TAIL_JUNK, '').replace(/^[\s,;:.\-]+/, '').replace(/[\s,;:.\-]+$/, ''); } while (s !== prev);
    s = s.replace(/\b(?:at|by|before|until|till|on|in|pada|sebelum|pukul|jam|di|for|untuk|during)\s*(?=[,;]|$)/gi, '').replace(/\s+([,;])/g, '$1').replace(/^[\s,;:.\-]+|[\s,;:.\-]+$/g, '');
    return s.replace(/\(\s*\)/g, '').trim();
  }

  /* ---------- clause splitting ---------- */
  const START_VERB = new RegExp('^(?:to\\s+|please\\s+|then\\s+|also\\s+|kemudian\\s+|juga\\s+|sila\\s+)*' + VERB_RX + '\\b', 'i');
  function itemsOfLines(text) {
    return text.split(/\n+/).map(x => x.replace(/^\s*(?:[-*\u2022\u25cf\u25aa]|\d{1,2}[.)]|\[\s?[xX ]?\s?\])\s*/, '').trim()).filter(x => x.length > 1);
  }
  function sentencesOf(line) { return line.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).map(x => x.trim()).filter(Boolean); }
  function clausesOf(sentence) {
    const parts = sentence.split(/\s*;\s*|\s*,\s*(?:and\s+|then\s+|dan\s+|kemudian\s+)?|\s+(?:and then|then|kemudian|dan kemudian|selepas itu|and|dan)\s+/i).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) return [sentence];
    // only split when the later pieces are real actions; otherwise "buy milk, eggs and bread" stays whole
    const out = [parts[0]];
    for (let i = 1; i < parts.length; i++) { if (START_VERB.test(parts[i])) out.push(parts[i]); else out[out.length - 1] += ', ' + parts[i]; }
    return out.length > 1 ? out : [sentence];
  }

  /* ---------- core reading of one clause ---------- */
  function readClause(text, now, shared) {
    shared = shared || {};
    let s = text.trim();
    // links
    const links = []; s = s.replace(/https?:\/\/[^\s<>"]+/gi, u => { const x = safeUrl(u); if (x) links.push(x); return ' '; });
    const spans = [], notes = [];
    const rep = findRepeat(s);
    if (rep) {
      const word = s.slice(rep.start, rep.end), after = s.slice(rep.end).trim().split(/\s+/)[0] || '';
      const adj = /^(?:daily|weekly|monthly|yearly|annually|harian|mingguan|bulanan|tahunan)$/i.test(word) && after && !/^(?:at|by|on|before|pada|pukul|jam|every|setiap|until|from|and|dan|for|untuk|[0-9])/i.test(after) && !/[,.;]/.test(after.slice(-1));
      if (!adj) spans.push(rep);
      else { const masked = s.slice(0, rep.start) + ' '.repeat(rep.end - rep.start) + s.slice(rep.end), r2 = findRepeat(masked); if (r2) { spans.push(r2); rep.rec = Object.assign({}, rep.rec, r2.rec); } }
    }
    const dom = rep && rep.rec.u === 'month' ? findDayOfMonth(s) : null; if (dom) spans.push(dom);
    const times = findTimes(s); times.forEach(t => spans.push(t));
    for (let i = 0; i + 1 < times.length; i++) { const gap = s.slice(times[i].end, times[i + 1].start); if (/^\s*(?:to|-|until|till|hingga|sehingga|and)\s*$/i.test(gap)) spans.push({ start: times[i].end, end: times[i + 1].start }); }
    const dt = findDate(s, now); if (dt) { spans.push(dt); const pod = /\b(?:in the\s+)?(?:morning|afternoon|evening|night|pagi|petang|malam)\b/i.exec(s.slice(0, dt.start) + ' '.repeat(dt.end - dt.start) + s.slice(dt.end)); if (pod && !times.some(t => pod.index >= t.start && pod.index < t.end)) spans.push({ start: pod.index, end: pod.index + pod[0].length }); }
    const pri = priorityOf(s); const pm = s.match(PRI_HIGH) || s.match(PRI_LOW);
    if (pm) spans.push({ start: pm.index, end: pm.index + pm[0].length });
    // merge neighbouring time words like "at 2 PM, 6 PM and 10 PM": already separate matches
    let body = tidy(stripSpans(s, spans));
    body = body.replace(WAKE, '').replace(ASK_HEAD, '');
    body = body.replace(NOISE_HEAD, '').replace(OBLIG, '');
    body = tidy(body.replace(/\bbefore\s*$/i, ''));
    return { body, links, rep, dom, times, dt, pri, notes };
  }

  function combine(read, now, shared) {
    shared = shared || {};
    const notes = [...read.notes];
    let rec = read.rep ? Object.assign({}, read.rep.rec) : null;
    if (rec && rec.u === 'month' && read.dom) rec.dom = read.dom.dom;
    let dt = read.dt || shared.dt || null, times = read.times.length ? read.times : (shared.times || []);
    let d = null, tm = false;
    const timeList = [...new Map(times.map(x => [pad(x.h) + ':' + pad(x.m), x])).values()].sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
    if (rec && rec.u === 'day' && timeList.length > 1) rec.times = timeList.map(x => pad(x.h) + ':' + pad(x.m));
    if (dt && dt.exactTime) { d = dt.date.getTime(); tm = true; }
    else if (dt) {
      const base = new Date(dt.date);
      if (timeList.length) { const pick = timeList[0]; base.setHours(pick.h, pick.m, 0, 0); tm = true; }
      d = base.getTime(); if (dt.note) notes.push(dt.note);
      if (!tm && dt.weekday != null && rec && rec.u === 'week' && !rec.wd) rec.wd = [dt.weekday];
    } else if (timeList.length) {
      const base = new Date(now); const pick = timeList[0];
      base.setHours(pick.h, pick.m, 0, 0);
      if (rec && rec.times && rec.times.length > 1) { const nowMin = now.getHours() * 60 + now.getMinutes(); const nxt = timeList.find(x => x.h * 60 + x.m > nowMin + 1); if (nxt) base.setHours(nxt.h, nxt.m, 0, 0); else { base.setDate(base.getDate() + 1); } }
      else if (base.getTime() <= now.getTime() + 60000) { base.setDate(base.getDate() + 1); notes.push('That time has passed today, so Nemu used tomorrow'); }
      d = base.getTime(); tm = true;
    } else if (rec) {
      // repeat with no anchor: first occurrence from today / the stated day of month
      const base = dayStart(now);
      if (rec.u === 'month' && rec.dom) { const x = new Date(base.getFullYear(), base.getMonth(), Math.min(rec.dom, lastDom(base.getFullYear(), base.getMonth()))); if (x < base) x.setMonth(x.getMonth() + 1); d = x.getTime(); }
      else if (rec.u === 'week' && rec.wd) d = nextWeekday(base, rec.wd, true).getTime();
      else d = base.getTime();
    }
    if (d != null && rec && rec.u === 'week' && rec.wd && rec.wd.length && !rec.wd.includes(new Date(d).getDay())) { const x = new Date(d), h = x.getHours(), mi = x.getMinutes(), n = nextWeekday(dayStart(x), rec.wd, true); n.setHours(h, mi, 0, 0); d = n.getTime(); }
    return { d, tm, rec, notes };
  }
  function nextWeekday(from, wds, inclusive) { let x = new Date(from); for (let i = inclusive ? 0 : 1; i < 15; i++) { const c = addDays(from, i); if (wds.includes(c.getDay())) return c; } return x; }

  /* ---------- recurrence maths (also used by the app when a repeating task is completed) ---------- */
  function nextDue(task, now) {
    now = now || new Date(); const rec = task.rec; if (!rec) return null;
    const base = new Date(task.d || now.getTime()); const hasT = !!task.tm;
    const slot = () => hasT ? [base.getHours(), base.getMinutes()] : [0, 0];
    let cur = new Date(base);
    const advance = () => {
      if (rec.u === 'day') {
        if (rec.times && rec.times.length > 1) {
          const t = pad(cur.getHours()) + ':' + pad(cur.getMinutes()); const idx = rec.times.indexOf(t);
          if (idx >= 0 && idx < rec.times.length - 1) { const [h, m] = rec.times[idx + 1].split(':'); cur.setHours(+h, +m, 0, 0); return; }
          const [h, m] = rec.times[0].split(':'); cur = addDays(cur, rec.n || 1); cur.setHours(+h, +m, 0, 0); return;
        }
        cur = addDays(cur, rec.n || 1);
      } else if (rec.u === 'week') {
        if (rec.wd && rec.wd.length) { const [h, m] = slot(); let c = addDays(dayStart(cur), 1); for (let i = 0; i < 400 && !rec.wd.includes(c.getDay()); i++) c = addDays(c, 1); if ((rec.n || 1) > 1 && c.getDay() <= cur.getDay()) c = addDays(c, 7 * ((rec.n || 1) - 1)); c.setHours(h, m, 0, 0); cur = c; }
        else cur = addDays(cur, 7 * (rec.n || 1));
      } else if (rec.u === 'month') {
        const dom = rec.dom || cur.getDate(), [h, m] = slot(); const y = cur.getFullYear(), mo = cur.getMonth() + (rec.n || 1);
        const ny = y + Math.floor(mo / 12), nm = ((mo % 12) + 12) % 12; cur = new Date(ny, nm, Math.min(dom, lastDom(ny, nm)), h, m, 0, 0);
      } else if (rec.u === 'year') {
        const [h, m] = slot(); const ny = cur.getFullYear() + (rec.n || 1); cur = new Date(ny, cur.getMonth(), Math.min(cur.getDate(), lastDom(ny, cur.getMonth())), h, m, 0, 0);
      } else return;
    };
    for (let i = 0; i < 1000; i++) { advance(); if (cur.getTime() > now.getTime()) return cur.getTime(); }
    return cur.getTime();
  }
  function describeRepeat(rec) {
    if (!rec) return '';
    const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const fmtT = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + (m ? ':' + pad(m) : '') + ' ' + (h < 12 ? 'AM' : 'PM'); };
    let s;
    if (rec.u === 'day') s = rec.n > 1 ? 'Every ' + rec.n + ' days' : 'Every day';
    else if (rec.u === 'week') s = rec.wd && rec.wd.join() === '1,2,3,4,5' ? 'Weekdays' : rec.wd && rec.wd.length ? 'Every ' + rec.wd.map(x => DN[x]).join(', ') : (rec.n > 1 ? 'Every ' + rec.n + ' weeks' : 'Every week');
    else if (rec.u === 'month') s = (rec.n === 3 ? 'Every quarter' : rec.n > 1 ? 'Every ' + rec.n + ' months' : 'Every month') + (rec.dom ? ' on the ' + rec.dom + (['th', 'st', 'nd', 'rd'][(rec.dom % 100 > 10 && rec.dom % 100 < 14) ? 0 : Math.min(rec.dom % 10, 4) % 4] || 'th') : '');
    else s = rec.n > 1 ? 'Every ' + rec.n + ' years' : 'Every year';
    if (rec.times) s += ' at ' + rec.times.map(fmtT).join(', ');
    return s;
  }
  function normaliseRec(r) { // old Nemu 3 stored 1 or 7 (days)
    if (!r) return null; if (typeof r === 'object') return r;
    if (r === 1) return { u: 'day', n: 1 }; if (r === 7) return { u: 'week', n: 1 }; return { u: 'day', n: +r || 1 };
  }

  /* ---------- kinds: event / countdown ---------- */
  const EVENT_RX = /\b(meeting|meet(?:ing)? with|appointment|interview|birthday|party|wedding|dinner with|lunch with|class|lecture|webinar|conference|flight|concert|trip|holiday|kenduri|majlis|mesyuarat|temujanji|temu janji|hari jadi|ulang tahun|kelas|kuliah|penerbangan|cuti|event|acara)\b/i;
  const COUNTDOWN_RX = /\b(count ?down|days? (?:until|to|left (?:to|until|for))|how many days (?:until|to|till)|kira detik|hitung detik|detik mundur|berapa hari (?:lagi )?(?:sehingga|ke|untuk))\b/i;

  /* ---------- the interpreter ---------- */
  function interpret(input, opts) {
    opts = opts || {}; const now = opts.now ? new Date(opts.now) : new Date();
    let raw = clean(input).replace(WAKE, '').trim();
    const language = detectLanguage(raw);
    if (!raw) return { ok: false, error: 'empty', items: [], split: null, language };

    // links stay with the whole message
    const allLinks = []; (raw.match(/https?:\/\/[^\s<>"]+/gi) || []).forEach(u => { const x = safeUrl(u); if (x && !allLinks.includes(x)) allLinks.push(x); });

    // 1) countdown
    if (COUNTDOWN_RX.test(raw)) {
      const dt = findDate(raw, now);
      if (dt) {
        let title = tidy(stripSpans(raw, [dt, (() => { const m = COUNTDOWN_RX.exec(raw); return { start: m.index, end: m.index + m[0].length }; })()]).replace(/https?:\/\/\S+/g, ' ').replace(/^(?:to|until|till|for|ke|untuk|sehingga|on|pada)\s+/i, ''));
        title = tidy(title.replace(/^(?:to|until|till|for|ke|untuk|sehingga|on|pada)\s+/i, '').replace(ASK_HEAD, ''));
        const item = { kind: 'countdown', t: cap(shortTitle(title || 'Countdown', 60)), at: dt.date.getTime(), b: null, notes: [], conf: 0.9 };
        return { ok: true, language, mode: 'one', items: [item], split: null };
      }
    }

    const lines = itemsOfLines(raw);
    const joined = lines.join(' ');
    const sentences = lines.flatMap(sentencesOf);

    // 2) work instruction (a longer message with conditions / controls) -> ONE task with checklist and fallback
    const isCond = s => /^(?:if|in case|in the event|jika|sekiranya|kalau|whenever there)\b/i.test(s.replace(NOISE_HEAD, ''));
    const isCtrl = s => /^(?:confirm|ensure|make sure|avoid|do not|don't|pastikan|elakkan|jangan)\b/i.test(s.replace(ASK_HEAD, '').replace(NOISE_HEAD, ''));
    const isGreetEnd = s => /^(?:thanks?|thank you|regards|best regards|terima kasih|sekian|tq)\b/i.test(s) || /^(?:dear|hi|hello|good (?:morning|afternoon|evening))\b[^.!?]{0,40}[,!]?$/i.test(s);
    if (sentences.length >= 3 && sentences.some(isCond) && lines.length <= 12) {
      const useful = sentences.filter(s => !isGreetEnd(s));
      const cond = useful.filter(isCond), ctrl = useful.filter(s => !isCond(s) && isCtrl(s)), main = useful.filter(s => !isCond(s) && !isCtrl(s));
      if (main.length) {
        const sharedRead = readClause(main[0], now);
        const c = combine(sharedRead, now);
        const owner = (main[0].replace(NOISE_HEAD, '').match(/^((?:all|every|each|semua)\s+[a-z ]{2,30}?|[A-Z]{2,5})\s+(?:are|is|must|should|need to|to|perlu|mesti|kena)\b/i) || [])[1];
        let title = sharedRead.body || main[0];
        title = cap(shortTitle(tidy(title.replace(/\b(?:the\s+)?daily\b/gi, (m) => m)), 90));
        const subs = [...main.slice(1).map(x => cap(tidy(readClause(x, now).body))), ...ctrl.map(x => cap(tidy(x.replace(ASK_HEAD, '').replace(/[.!]+$/, ''))))].filter(Boolean);
        const item = { kind: 'task', t: title, b: null, l: allLinks[0] || null, d: c.d, tm: c.tm, rec: c.rec, pri: priorityOf(joined) === 'low' ? 'low' : (/\b(timely|deadline|on time|tepat|must|wajib)\b/i.test(joined) && priorityOf(joined) === 'med' ? 'high' : priorityOf(joined)), subs: subs.slice(0, 12), fb: cond.map(x => cap(tidy(x.replace(/[.!]+$/, '')))).slice(0, 4), who: owner ? cap(owner.trim()) : null, notes: c.notes, conf: 0.7 };
        if (allLinks.length > 1) item.b = allLinks.slice(1).join(' ');
        return { ok: true, language, mode: 'one', items: [item], split: null, workInstruction: true };
      }
    }

    // 3) normal path: clauses -> candidate tasks
    const sharedRead = readClause(joined, now); // first date / times found anywhere in the message
    const hasRepeatTimes = sharedRead.rep && sharedRead.times.length > 1;
    let candidates = [];
    if (lines.length >= 2 && lines.every(l => l.length < 160)) candidates = lines.slice();
    else for (const sn of sentences) candidates.push(...(hasRepeatTimes ? [sn] : clausesOf(sn)));
    candidates = candidates.filter(x => x.trim().length > 1);

    // sentences that carry no action of their own (context) are kept as the brief, not tasks
    const isAction = x => START_VERB.test(tidy(readClause(x, now).body)) || candidates.length === 1 || lines.length >= 2;
    const actionable = candidates.filter(isAction), context = candidates.filter(x => !isAction(x));
    const use = actionable.length ? actionable : candidates;

    const sharedForClause = { dt: sharedRead.dt, times: sharedRead.times };
    const make = (txt, idx) => {
      const r = readClause(txt, now);
      const c = combine(r, now, sharedForClause.dt || sharedForClause.times.length ? { dt: r.dt ? null : sharedForClause.dt, times: r.times.length ? null : sharedForClause.times } : null);
      let title = r.body || ((r.dt || r.times.length || r.rep) ? '' : tidy(txt));
      const kind = (EVENT_RX.test(txt) && c.d && (c.tm || r.dt) && !START_VERB.test(r.body)) || /^\s*(?:event|acara)[:\s]/i.test(txt) || /^\s*add (?:an )?event\b/i.test(raw) ? 'event' : 'task';
      return { r, c, title: cap(shortTitle(title.replace(/^(?:event|acara)[:\s]+/i, '').replace(/^add (?:an )?event[:\s]*(?:for\s+)?/i, ''), 90)), kind, src: txt };
    };
    const made = use.map(make).filter(m => m.title);
    if (!made.length) return { ok: false, error: 'nothing-found', items: [], split: null, language };

    const toItem = (m, extra) => {
      const base = { l: (m.r.links[0] || (made.length === 1 ? allLinks[0] : null) || null), pri: m.r.pri !== 'med' ? m.r.pri : sharedRead.pri, notes: m.c.notes, conf: m.c.d ? 0.85 : 0.75 };
      if (m.kind === 'event') {
        const rng = eventRange(m, now, raw);
        return Object.assign({ kind: 'event', t: m.title, s: rng.s, e: rng.e, tm: rng.tm, loc: rng.loc, b: null, rec: m.c.rec }, base, extra || {});
      }
      return Object.assign({ kind: 'task', t: m.title, b: null, d: m.c.d, tm: m.c.tm, rec: m.c.rec, subs: [], fb: [], who: null }, base, extra || {});
    };

    const items = made.map(m => toItem(m));
    const brief = context.length ? context.map(x => tidy(x)).filter(Boolean).join(' ').slice(0, 240) : null;

    // "keep as one": a single task, the clauses become its checklist
    let one;
    if (made.length === 1) { one = items[0]; if (brief) one.b = brief; }
    else {
      const first = items[0];
      const low = w => /^[A-Z]{2,}\b/.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1);
      const conj = language === 'ms' ? ' dan ' : ' and ';
      const wholeBody = tidy(made.map((m, i) => i ? low(m.title) : m.title).join(', ').replace(/, (?=[^,]*$)/, conj));
      one = Object.assign({}, first, { t: cap(shortTitle(wholeBody, 90)), subs: made.map(m => m.title), d: items.map(x => x.d).filter(Boolean).sort((a, b) => a - b)[0] || null, tm: items.some(x => x.tm) });
      one.kind = items.every(x => x.kind === 'event') ? 'event' : 'task';
      if (one.kind === 'event') { one.s = items[0].s; one.e = items[0].e; }
      if (brief) one.b = brief;
    }
    if (allLinks.length > (one.l ? 1 : 0)) one.b = [one.b, allLinks.filter(x => x !== one.l).join(' ')].filter(Boolean).join(' ');
    return { ok: true, language, mode: 'one', items: [one], split: made.length > 1 ? items : null };
  }

  function eventRange(m, now, whole) {
    const s0 = m.src; const times = findTimes(s0); const dt = findDate(s0, now) || { date: dayStart(now) };
    const start = new Date(dt.date); let tm = false, end;
    if (times.length) { start.setHours(times[0].h, times[0].m, 0, 0); tm = true; }
    if (tm) {
      const dur = /\b(?:for|selama)\s+(\d{1,2})\s*(hours?|hrs?|jam|minutes?|mins?|minit)\b/i.exec(s0);
      if (times.length > 1) { end = new Date(dt.date); end.setHours(times[1].h, times[1].m, 0, 0); if (end <= start) end = new Date(start.getTime() + 36e5); }
      else if (dur) end = new Date(start.getTime() + +dur[1] * (/^(h|j)/i.test(dur[2]) ? 36e5 : 6e4));
      else end = new Date(start.getTime() + 36e5);
    } else end = addDays(start, 1);
    const lm = /\b(?:at|in|di|@)\s+((?:[A-Z][\w&'-]*)(?:\s+(?:[A-Z][\w&'-]*|\d{1,3})){0,4})/.exec(s0.replace(TIME_RX, ' '));
    return { s: start.getTime(), e: end.getTime(), tm, loc: lm ? lm[1] : null };
  }

  /* ---------- bounded assistant: only Nemu functions ---------- */
  const REFUSE_RX = /^(?:who (?:is|was|are)|why\b|what (?:is|are|was) (?:the |a |an )?(?!due|next|on|my)|what's the (?:capital|meaning|weather|price)|how (?:does|do|is|did)\b|explain\b|define\b|translate\b|siapa\b|kenapa\b|mengapa\b|apa itu\b|terangkan\b|ceritakan\b)|^(?:write|tell|draw|generate|compose|sing)\b.*\b(?:poem|story|essay|joke|song|article|code|script|lyrics|haiku)\b|\b(?:tell me a joke|write me a (?:poem|story)|buat lawak)\b/i;
  function route(input, ctx) {
    ctx = ctx || {}; const now = ctx.now ? new Date(ctx.now) : new Date();
    const raw = clean(input).replace(WAKE, '').trim(); const t = raw.toLowerCase().replace(/[?!.]+$/, '');
    if (!t) return { type: 'empty' };
    if (/^(?:hi|hello|hey|hai|helo|thanks?|thank you|terima kasih|ok|okay)$/.test(t)) return { type: 'help', greeting: true };
    if (/^(?:help|bantuan|tolong saya|what can you do|apa (?:awak|kamu) boleh buat)$/.test(t)) return { type: 'help' };
    let m;
    if ((m = /^(?:mark\s+|tandakan\s+)?(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished|siap|selesai)$/.exec(t)) && !COUNTDOWN_RX.test(t)) return { type: 'do', verb: 'done', target: m[1].replace(/^(?:the|task)\s+/, '') };
    if ((m = /^(?:done|finish(?:ed)?|complete|siap|selesai(?:kan)?)\s+(?:with\s+)?(.+)$/.exec(t))) return { type: 'do', verb: 'done', target: m[1].replace(/^(?:the|task)\s+/, '') };
    if ((m = /^(?:delete|remove|padam|buang)\s+(?:the\s+)?(.+)$/.exec(t))) return { type: 'do', verb: 'delete', target: m[1] };
    if ((m = /^(?:snooze|postpone|push|tangguh(?:kan)?|lewatkan)\s+(?:the\s+)?(.+?)(?:\s+(?:to|until|till)\s+tomorrow|\s+(?:ke\s+)?esok)?$/.exec(t))) return { type: 'do', verb: 'later', target: m[1] };
    if ((m = /^(?:start|begin|focus(?: on)?|mula(?:kan)?|fokus(?: pada)?)\s*(.*)$/.exec(t))) return { type: 'do', verb: 'start', target: m[1] };
    if (/^(?:what(?:'s| is)?\s+(?:next|up next|my next)|what should i (?:do|start)|apa (?:yang )?(?:seterusnya|patut saya buat|perlu saya buat))/.test(t)) return { type: 'query', q: 'next' };
    if (/^(?:(?:show|list|tunjuk|senarai)\s+)?(?:my\s+)?(?:today|hari ini)(?:'s)?(?:\s+(?:tasks?|plan|schedule|tugasan))?$|^what(?:'s| is)?\s+(?:on\s+)?today/.test(t)) return { type: 'query', q: 'today' };
    if (/\b(?:overdue|late|lewat|tertunggak)\b/.test(t) && /^(?:show|list|what|tunjuk|senarai|apa|any)/.test(t)) return { type: 'query', q: 'overdue' };
    if (/^(?:show|list|tunjuk|senarai|what are|apa)\s*(?:my\s+)?(?:all\s+)?(?:count ?downs?|detik mundur)/.test(t)) return { type: 'query', q: 'countdowns' };
    if (/^(?:show|list|tunjuk|senarai|what(?:'s| are)?)\s*(?:my\s+)?(?:upcoming\s+)?(?:events?|calendar|schedule|jadual|acara)/.test(t)) return { type: 'query', q: 'events' };
    if (/^(?:show|list|tunjuk|senarai)\s*(?:my\s+)?(?:all\s+)?(?:open\s+)?(?:tasks?|tugasan|reminders?)$/.test(t) || /^what (?:tasks|do i have)/.test(t)) return { type: 'query', q: 'tasks' };
    if (/^how many (?:tasks|things)|^berapa (?:banyak )?tugasan/.test(t)) return { type: 'query', q: 'count' };
    if (REFUSE_RX.test(raw)) return { type: 'refuse' };
    // otherwise: capture
    const res = interpret(raw, { now });
    if (!res.ok) return { type: res.error === 'nothing-found' ? 'needs-title' : 'refuse' };
    return { type: 'add', result: res };
  }

  /* ---------- validation of anything the optional AI server returns (AI proposes, Nemu validates) ---------- */
  function validateAI(j, fallback, now) {
    if (!j || typeof j !== 'object' || typeof j.task !== 'string' || !j.task.trim()) return null;
    const out = Object.assign({}, fallback);
    out.t = j.task.replace(/<[^>]*>/g, '').trim().slice(0, 120);
    if (j.taskBrief != null) out.b = String(j.taskBrief).replace(/<[^>]*>/g, '').trim().slice(0, 240) || null;
    if (j.taskLink) out.l = safeUrl(String(j.taskLink)) || out.l || null;
    if (j.due != null) { const p = Date.parse(j.due); if (!isNaN(p)) { out.d = p; out.tm = /T\d\d:\d\d/.test(String(j.due)); } }
    if (['high', 'med', 'low'].includes(j.priority)) out.pri = j.priority;
    out.aiChecked = true; return out;
  }

  return { interpret, route, nextDue, describeRepeat, normaliseRec, validateAI, clean, detectLanguage, findDate, findTimes, findRepeat, safeUrl, VERSION: 4 };
});
