/* Ujian asap: jalankan app.js dalam DOM palsu yang dibina dari index.html,
   untuk menangkap ralat masa jalan yang ujian penghurai tidak sentuh. */
import fs from 'node:fs';

const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');

/* --- DOM minimum tetapi jujur: id, kelas, data-*, querySelector asas --- */

class El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attrs = {};
    this.dataset = {};
    this.style = {};
    this._text = '';
    this._html = '';
    this.classList = {
      _set: new Set(),
      add: (...c) => c.forEach((x) => this.classList._set.add(x)),
      remove: (...c) => c.forEach((x) => this.classList._set.delete(x)),
      contains: (c) => this.classList._set.has(c),
      toggle: (c) => (this.classList._set.has(c) ? this.classList._set.delete(c) : this.classList._set.add(c)),
    };
    this.options = [];
    this.childNodes = [];
    this.nodeType = 1;
  }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = v; }
  get className() { return [...this.classList._set].join(' '); }
  set className(v) { this.classList._set = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.children = parseFragment(this._html, this); }
  get value() {
    if ('value' in this.attrs) return this.attrs.value;
    if (this.tagName === 'SELECT' && this.options.length) {
      const sel = this.options.find((o) => 'selected' in o.attrs) || this.options[0];
      return sel.attrs.value ?? '';
    }
    return '';
  }
  set value(v) { this.attrs.value = v; }
  get placeholder() { return this.attrs.placeholder ?? ''; }
  set placeholder(v) { this.attrs.placeholder = v; }
  get checked() { return 'checked' in this.attrs ? this.attrs.checked !== false : false; }
  set checked(v) { this.attrs.checked = v; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  hasAttribute(k) { return k in this.attrs; }
  append(...kids) { kids.forEach((k) => { k.parentNode = this; this.children.push(k); this.childNodes.push(k); }); }
  appendChild(k) { this.append(k); return k; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this); }
  insertAdjacentHTML(_pos, markup) { this._html = markup + this._html; this.children = parseFragment(this._html, this).concat(this.children); }
  addEventListener(type, fn) { (this._ev ||= {})[type] = fn; }
  removeEventListener() {}
  click() { this._ev?.click?.({ preventDefault() {}, target: this }); if (typeof this.onclick === 'function') this.onclick({ preventDefault() {}, target: this }); }
  closest(sel) {
    let node = this;
    while (node) { if (matches(node, sel)) return node; node = node.parentNode; }
    return null;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = [];
    const want = sel.split(',').map((s) => s.trim());
    const walk = (node) => {
      for (const kid of node.children) {
        if (want.some((w) => matchesDescendant(kid, w, node))) out.push(kid);
        walk(kid);
      }
    };
    walk(this);
    return out;
  }
  get previousElementSibling() {
    const sibs = this.parentNode?.children || [];
    return sibs[sibs.indexOf(this) - 1] || null;
  }
  get firstElementChild() { return this.children[0] || null; }
}

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function matches(node, sel) {
  if (!node || node.nodeType !== 1) return false;
  sel = sel.trim();
  if (sel.startsWith('#')) return node.id === sel.slice(1);
  if (sel.startsWith('.')) return sel.slice(1).split('.').every((c) => node.classList.contains(c));
  const attr = sel.match(/^\[([a-z-]+)(?:=["']?([^"'\]]*)["']?)?\]$/i);
  if (attr) {
    const [, key, val] = attr;
    if (!(key in node.attrs)) return false;
    return val === undefined || node.attrs[key] === val;
  }
  const tagAttr = sel.match(/^([a-z0-9]+)\[([a-z-]+)=["']?([^"'\]]*)["']?\]$/i);
  if (tagAttr) {
    const [, tag, key, val] = tagAttr;
    return node.tagName === tag.toUpperCase() && node.attrs[key] === val;
  }
  return node.tagName === sel.toUpperCase();
}

/* sokong "#capture h1" dan ".hero p" secara ringkas */
function matchesDescendant(node, sel, _root) {
  const parts = sel.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return matches(node, parts[0]);
  if (!matches(node, parts[parts.length - 1])) return false;
  let needed = parts.slice(0, -1).reverse();
  let cur = node.parentNode;
  while (cur && needed.length) {
    if (matches(cur, needed[0])) needed.shift();
    cur = cur.parentNode;
  }
  return needed.length === 0;
}

/* Penghurai HTML cukup untuk index.html kita: tag, atribut, teks. */
function parseFragment(markup, parent) {
  const out = [];
  const stack = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z-]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  const VOID = new Set(['input', 'br', 'img', 'meta', 'link', 'hr']);
  let m;
  const push = (el) => {
    const top = stack[stack.length - 1];
    if (top) { el.parentNode = top; top.children.push(el); top.childNodes.push(el); }
    else { el.parentNode = parent; out.push(el); }
  };
  while ((m = re.exec(markup))) {
    const [, close, tag, attrStr, selfClose, text] = m;
    if (text) {
      const top = stack[stack.length - 1];
      if (top) { top._text += text; top.childNodes.push({ nodeType: 3, textContent: text }); }
      continue;
    }
    const name = tag.toLowerCase();
    if (close) { stack.pop(); continue; }
    const el = new El(name);
    for (const a of attrStr.matchAll(/([a-zA-Z-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const key = a[1].toLowerCase();
      const val = a[2] ?? a[3] ?? a[4] ?? '';
      if (key === 'class') el.className = val; else el.setAttribute(key, val);
    }
    if (name === 'option') {
      const top = stack[stack.length - 1];
      if (top?.tagName === 'SELECT') top.options.push(el);
    }
    push(el);
    if (!selfClose && !VOID.has(name)) stack.push(el);
  }
  return out;
}

/* --- Pasang global --- */

const bodyMarkup = html.replace(/[\s\S]*<body[^>]*>/, '').replace(/<\/body>[\s\S]*/, '');
const documentEl = new El('html');
const body = new El('body');
body.parentNode = documentEl;
documentEl.children.push(body);
body.innerHTML = bodyMarkup;

const docAttrs = {};
globalThis.document = {
  documentElement: {
    setAttribute: (k, v) => { docAttrs[k] = v; },
    removeAttribute: (k) => { delete docAttrs[k]; },
    getAttribute: (k) => docAttrs[k] ?? null,
  },
  body,
  readyState: 'complete',
  createElement: (tag) => new El(tag),
  querySelector: (s) => body.querySelector(s),
  querySelectorAll: (s) => body.querySelectorAll(s),
  getElementById: (id) => body.querySelector('#' + id),
  addEventListener: () => {},
};

const storeData = new Map();
globalThis.localStorage = {
  getItem: (k) => (storeData.has(k) ? storeData.get(k) : null),
  setItem: (k, v) => storeData.set(k, String(v)),
  removeItem: (k) => storeData.delete(k),
};
/* navigator sudah ada dalam Node dan hanya-baca; tambah serviceWorker sahaja */
try {
  Object.defineProperty(globalThis.navigator, 'serviceWorker', {
    value: {
      controller: null,
      register: () => Promise.resolve({
        waiting: null,
        installing: null,
        update: () => Promise.resolve(),
        addEventListener: () => {},
      }),
      addEventListener: () => {},
    },
    configurable: true,
  });
} catch { /* abaikan */ }
globalThis.location = { reload: () => {}, href: 'http://localhost/' };
globalThis.URL.createObjectURL = () => 'blob:x';
globalThis.URL.revokeObjectURL = () => {};
globalThis.Blob = class { constructor(p) { this.parts = p; } };
globalThis.confirm = () => true;
globalThis.alert = () => {};

/* --- Jalankan --- */

const problems = [];
process.on('uncaughtException', (e) => problems.push('uncaught: ' + e.message));

const app = await import('./app.js');

const $ = (s) => body.querySelector(s);

console.log('--- muat awal ---');
console.log('pageTitle        :', JSON.stringify($('#pageTitle')?.textContent));
console.log('h1 capture       :', JSON.stringify($('#capture h1')?.innerHTML).slice(0, 70));
console.log('butang understand:', JSON.stringify($('#understand')?.textContent));
console.log('nav buttons      :', body.querySelectorAll('[data-view]').map((b) => b.textContent).join(' | '));

/* Tekan setiap tab, seperti pengguna */
for (const name of ['today', 'tasks', 'countdown', 'settings', 'capture']) {
  const btn = body.querySelectorAll(`[data-view=${name}]`)[0];
  try {
    btn.click();
    console.log(`tab ${name.padEnd(9)}: ok  (tajuk: ${JSON.stringify($('#pageTitle').textContent)})`);
  } catch (e) {
    problems.push(`tab ${name}: ${e.message}`);
    console.log(`tab ${name.padEnd(9)}: RALAT ${e.message}`);
  }
}

/* Tukar bahasa */
try {
  body.querySelectorAll('[data-view=settings]')[0].click();
  const sel = $('#langSelect');
  sel.value = 'en';
  sel._ev.change({ target: sel });
  console.log('tukar ke EN      : ok  (understand =', JSON.stringify($('#understand').textContent) + ')');
} catch (e) {
  problems.push('tukar bahasa: ' + e.message);
  console.log('tukar ke EN      : RALAT', e.message);
}

/* Faham teks + simpan */
try {
  body.querySelectorAll('[data-view=capture]')[0].click();
  $('#input').value = 'Call the dentist tomorrow at 9 AM.';
  $('#understand').click();
  console.log('faham teks       : ok  (pratonton ada:', !!$('#preview').innerHTML + ')');
  $('#savePreview').click();
  console.log('simpan tugasan   : ok');
} catch (e) {
  problems.push('faham/simpan: ' + e.message);
  console.log('faham/simpan     : RALAT', e.message);
}

/* Countdown */
try {
  body.querySelectorAll('[data-view=countdown]')[0].click();
  $('#addCountdown').click();
  $('#cdTitle').value = 'Hari Jadi Isteri';
  $('#cdDate').value = '2027-03-01';
  $('#saveCdForm').click();
  console.log('tambah countdown : ok');
} catch (e) {
  problems.push('countdown: ' + e.message);
  console.log('tambah countdown : RALAT', e.message);
}

console.log('\n--- keputusan ---');
if (problems.length) {
  console.log('MASALAH:');
  problems.forEach((p) => console.log('  - ' + p));
  process.exitCode = 1;
} else {
  console.log('tiada ralat masa jalan');
}

/* Sahkan data countdown benar-benar tersimpan dan kiraan hari betul */
const raw = storeData.get('nemu.v1');
const saved = raw ? JSON.parse(raw) : null;
console.log('\n--- semakan data ---');
console.log('tugasan tersimpan :', saved?.tasks?.length ?? 0);
console.log('countdown tersimpan:', saved?.countdowns?.length ?? 0);
if (saved?.countdowns?.[0]) {
  const cd = saved.countdowns[0];
  const hari = Math.ceil((new Date(cd.date) - new Date()) / 86400000);
  console.log('countdown          :', cd.title, '|', cd.date, '|', hari, 'hari lagi');
  console.log('kategori           :', cd.category);
}
const shown = body.querySelector('#countdownList').innerHTML;
console.log('kad countdown ada  :', shown.includes('countdown-card'));
console.log('nombor hari dipapar:', (shown.match(/class="days">(\d+)</) || [])[1] ?? 'tiada');
