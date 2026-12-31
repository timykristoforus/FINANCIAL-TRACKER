'use strict';
/* CATAT UANG - tampilan aplikasi. Tidak ada kunci atau data keuangan di file ini. */

// ====== Alat bantu ======
const $ = (s) => document.querySelector(s);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}

const ICONS = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  chart: 'M5 20v-7M12 20V5M19 20v-10',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  x: 'M6 6l12 12M18 6 6 18',
  sync: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'i');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

const store = {
  get(k, d) { try { const v = localStorage.getItem('cu_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('cu_' + k, JSON.stringify(v)); return true; } catch { return false; } },
  clear() { ['conf', 'db', 'queue'].forEach((k) => localStorage.removeItem('cu_' + k)); }
};

// ---- angka & tanggal (tanggal selalu teks "YYYY-MM-DD" supaya tidak bergeser zona waktu)
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const rp = (n) => (Math.round(n) < 0 ? '−' : '') + 'Rp ' + nf.format(Math.abs(Math.round(n)));
function short(n) {
  const f = (v, s) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('id-ID') + s;
  return n >= 1e9 ? f(n / 1e9, ' M') : n >= 1e6 ? f(n / 1e6, ' jt') : n >= 1e3 ? f(n / 1e3, ' rb') : nf.format(n);
}
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5) + 1;
const today = () => iso(new Date());
const monthStart = (s) => s.slice(0, 8) + '01';
const monthEnd = (s) => { const d = toDate(s); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
const addMonths = (s, n) => { const d = toDate(monthStart(s)); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)); };
const fmt = (s, o) => toDate(s).toLocaleDateString('id-ID', o);
const dLong = (s) => fmt(s, { day: 'numeric', month: 'short', year: 'numeric' });
const dMonth = (s) => fmt(s, { month: 'long', year: 'numeric' });
function dDay(s) {
  if (s === today()) return 'Hari ini';
  if (s === addDays(today(), -1)) return 'Kemarin';
  return fmt(s, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}
const dRange = (a, b) => a === b ? dLong(a) : a === monthStart(a) && b === monthEnd(a) ? dMonth(a) : dLong(a) + ' – ' + dLong(b);

// ====== Data ======
let conf = store.get('conf', null);
let db = store.get('db', null);         // salinan terakhir dari spreadsheet
let queue = store.get('queue', []);     // transaksi yang belum terkirim
let net = { busy: false, error: '' };
const ui = {
  tab: 'home', period: 'month', from: monthStart(today()), to: today(),
  level: 'sub', trend: 'day', q: '', type: '', cat: '', hFrom: '', hTo: '', limit: 60
};

const netOf = (x) => x.amount - (x.tax || 0);
const ofType = (list, t) => list.filter((x) => x.t === t);
const sum = (list) => list.reduce((a, x) => a + netOf(x), 0);
const within = (list, a, b) => list.filter((x) => x.date >= a && x.date <= b);
function allTx() {
  const waiting = queue.map((x) => ({ ...x, queued: true }));
  return [...waiting, ...(db ? db.tx : [])]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0) || (b.row || 0) - (a.row || 0));
}

function period() {
  const t = today();
  let a, b;
  if (ui.period === 'day') a = b = t;
  else if (ui.period === 'week') { a = addDays(t, -((toDate(t).getDay() + 6) % 7)); b = addDays(a, 6); }
  else if (ui.period === 'month') { a = monthStart(t); b = monthEnd(t); }
  else { a = ui.from; b = ui.to; }
  // Untuk periode yang masih berjalan, pembanding memakai jumlah hari yang sama.
  const end = b > t && a <= t ? t : b;
  const days = daysBetween(a, end);
  let pa, pb;
  if (a === monthStart(a) && a.slice(0, 7) === b.slice(0, 7) && (b === monthEnd(a) || ui.period === 'month')) {
    pa = addMonths(a, -1);
    pb = end === monthEnd(a) ? monthEnd(pa) : [addDays(pa, days - 1), monthEnd(pa)].sort()[0];
  } else if (ui.period === 'week') { pa = addDays(a, -7); pb = addDays(pa, days - 1); }
  else { pb = addDays(a, -1); pa = addDays(pb, 1 - days); }
  return { a, b, end, days, pa, pb };
}

// ====== Komunikasi dengan Apps Script ======
let chain = Promise.resolve();
/** Semua permintaan antre satu per satu, supaya hasil lama tidak menimpa hasil baru. */
function api(action, body, c = conf) {
  const run = async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 45000);
    let text;
    try {
      const res = await fetch(c.url, {
        method: 'POST', redirect: 'follow', signal: ctl.signal, credentials: 'omit',
        // text/plain menghindari pemeriksaan CORS yang tidak didukung Apps Script
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...body, action, key: c.key })
      });
      text = await res.text();
    } catch {
      throw Object.assign(new Error('Tidak ada koneksi ke spreadsheet.'), { code: 'NET' });
    } finally { clearTimeout(timer); }
    let j;
    try { j = JSON.parse(text); } catch {
      throw Object.assign(new Error('Alamat Apps Script tidak merespons dengan benar. Periksa pengaturan deploy.'), { code: 'SERVER' });
    }
    if (!j.ok) throw Object.assign(new Error(j.message || 'Terjadi kesalahan.'), { code: j.code });
    return j.data;
  };
  const p = chain.then(run);
  chain = p.catch(() => {});
  return p;
}

function saveDb(next) { db = next; store.set('db', db); }
function upsert(item) { saveDb({ ...db, tx: [...db.tx.filter((x) => !(x.t === item.t && x.row === item.row)), item] }); }

let flushing = null;
const sending = (x) => x && x.queued && !x.error && flushing;
function flush() {
  if (!flushing) flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}
async function doFlush() {
  let sent = 0;
  for (;;) {
    const item = queue.find((x) => !x.error);
    if (!item || !db) break;
    try {
      const saved = await api('add', { tx: item });
      queue = queue.filter((x) => x.id !== item.id);
      store.set('queue', queue);
      upsert(saved);
      sent++;
      net.error = '';
    } catch (e) {
      if (e.code === 'VALID') {
        queue = queue.map((x) => x.id === item.id ? { ...x, error: e.message } : x);
        store.set('queue', queue);
        toast('Gagal menyimpan: ' + e.message, 'bad');
        continue;
      }
      net.error = e.message;
      toast(e.code === 'NET' ? 'Belum terkirim. Transaksi aman di HP dan dikirim ulang otomatis.' : 'Belum terkirim: ' + e.message, 'bad');
      break;
    }
  }
  if (sent) toast(sent === 1 ? 'Tersimpan ke spreadsheet' : sent + ' transaksi tersimpan ke spreadsheet');
  render();
}

let refreshing = false;
async function refresh(manual) {
  if (!conf || refreshing) return;
  refreshing = true;
  net.busy = true;
  render();
  try {
    if (queue.some((x) => !x.error)) await flush();
    const data = await api('list', {});
    saveDb({ ...data, at: Date.now() });
    net.error = '';
    if (manual) toast('Data sudah terbaru');
  } catch (e) {
    net.error = e.message;
    if (manual) toast(e.message, 'bad');
  }
  refreshing = false;
  net.busy = false;
  render();
}

let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  // Popover dibuka ulang supaya selalu tampil di atas lembar input.
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover && t.matches(':popover-open') && t.hidePopover(), kind === 'bad' ? 5000 : 2600);
}

// ====== Kategori ======
/** Kategori dari spreadsheet ditambah yang pernah dipakai, diurutkan dari yang paling sering. */
function cats(t) {
  const map = new Map();
  const touch = (name) => { if (!map.has(name)) map.set(name, { name, n: 0, subs: new Map() }); return map.get(name); };
  ((db && db.cats[t]) || []).forEach((c) => { const m = touch(c.name); c.subs.forEach((s) => m.subs.set(s, 0)); });
  allTx().forEach((x) => {
    if (x.t !== t || !x.cat) return;
    const m = touch(x.cat);
    m.n++;
    if (x.sub) m.subs.set(x.sub, (m.subs.get(x.sub) || 0) + 1);
  });
  return [...map.values()].sort((a, b) => b.n - a.n)
    .map((c) => ({ ...c, subs: [...c.subs].sort((a, b) => b[1] - a[1]).map((s) => s[0]) }));
}
function favorites() {
  const m = new Map();
  ofType(allTx(), 'out').slice(0, 200).forEach((x) => {
    if (!x.sub) return;
    const k = x.cat + '\n' + x.sub;
    m.set(k, (m.get(k) || 0) + 1);
  });
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => { const [cat, sub] = k.split('\n'); return { cat, sub }; });
}

// ====== Komponen ======
const seg = (opts, val, on, cls = '') => h('div', { class: 'seg ' + cls, role: 'group' },
  opts.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === val), onclick: () => on(v) }, l)));
const chip = (label, on, click) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!on), onclick: click }, label);

function empty(title, text, btn) {
  return h('div', { class: 'empty' }, icon('box'), h('h3', {}, title), h('p', {}, text),
    btn && h('button', { class: 'btn small', onclick: btn[1] }, btn[0]));
}

function txRow(x) {
  const status = x.error ? h('small', { class: 'fail' }, 'Gagal: ' + x.error)
    : x.queued ? h('small', { class: 'wait' }, net.error ? 'Menunggu koneksi' : 'Menyimpan…')
      : h('small', {}, [x.note, x.sub && x.sub !== x.cat ? x.cat : ''].filter(Boolean).join(' · ') || (x.t === 'in' ? 'Pemasukan' : 'Pengeluaran'));
  return h('button', { class: 'tx', onclick: () => openForm(x) },
    h('span', { class: 'dot ' + x.t }, icon(x.t === 'in' ? 'down' : 'up')),
    h('span', { class: 'm' }, h('b', {}, x.sub || x.cat || 'Tanpa kategori'), status),
    h('span', { class: 'a ' + x.t }, (x.t === 'in' ? '+' : '−') + rp(netOf(x))));
}

function head(title) {
  const n = queue.length;
  const label = net.busy ? 'Memuat…' : n ? n + ' belum terkirim' : net.error ? 'Tidak terhubung' : 'Terhubung';
  return h('header', { class: 'top' }, h('h1', {}, title),
    h('button', { class: 'sync' + (net.busy ? ' busy' : '') + (!net.busy && net.error ? ' bad' : ''), 'aria-label': label + '. Muat ulang data', onclick: () => refresh(true) }, label, icon('sync')));
}

function periodBar() {
  const opts = [['day', 'Hari ini'], ['week', 'Minggu ini'], ['month', 'Bulan ini'], ['custom', 'Pilih tanggal']];
  const p = period();
  const setD = (k) => (e) => {
    if (!e.target.value) return;
    ui[k] = e.target.value;
    if (ui.from > ui.to) ui[k === 'from' ? 'to' : 'from'] = e.target.value;
    render();
  };
  return [
    h('div', { class: 'chips scroll', id: 'periods' }, opts.map(([v, l]) => chip(l, ui.period === v, () => {
      if (v === 'custom' && ui.period !== 'custom') { ui.from = p.a; ui.to = p.end; }
      ui.period = v;
      render();
    }))),
    ui.period === 'custom' && h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Dari'), h('input', { class: 'inp', type: 'date', value: ui.from, onchange: setD('from') })),
      h('label', { class: 'field' }, h('span', {}, 'Sampai'), h('input', { class: 'inp', type: 'date', value: ui.to, onchange: setD('to') }))),
    h('p', { class: 'range' }, dRange(p.a, p.b))
  ];
}

function emptyPeriod(all) {
  if (!all.length) return empty('Belum ada transaksi', 'Tekan tombol + untuk mencatat yang pertama.');
  const last = all[0].date;
  return empty('Belum ada transaksi di periode ini', 'Transaksi terakhir tercatat ' + dLong(last) + '.',
    ['Lihat ' + dMonth(last), () => { ui.period = 'custom'; ui.from = monthStart(last); ui.to = monthEnd(last); render(); }]);
}

const loading = () => [180, 74, 74, 74].map((x) => h('div', { class: 'skel', style: 'height:' + x + 'px' }));

function groupBy(list, key) {
  const m = new Map();
  list.forEach((x) => { const k = key(x); m.set(k, (m.get(k) || 0) + netOf(x)); });
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

// ====== Halaman ======
function pageHome() {
  const all = allTx();
  const p = period();
  const now = within(all, p.a, p.b);
  const out = ofType(now, 'out'), inc = ofType(now, 'in');
  const o = sum(out), i = sum(inc);
  const skipped = db ? db.skipped.out.length + db.skipped.in.length : 0;
  return [
    head('Catat Uang'), periodBar(),
    !db ? (net.error && !net.busy ? empty('Data belum bisa dimuat', net.error, ['Coba lagi', () => refresh(true)]) : loading()) : [
      h('section', { class: 'hero', 'aria-label': 'Ringkasan' },
        h('div', { class: 'k' }, 'Saldo bersih'), h('div', { class: 'v' }, rp(i - o)),
        h('div', { class: 'pair' },
          h('div', { class: 'glass' }, h('div', { class: 'k' }, icon('down'), 'Pemasukan'), h('b', {}, rp(i))),
          h('div', { class: 'glass' }, h('div', { class: 'k' }, icon('up'), 'Pengeluaran'), h('b', {}, rp(o))))),
      h('section', { class: 'sec' }, now.length ? [
        out.length > 0 && [h('div', { class: 'sec-h' }, h('h2', {}, 'Yang perlu kamu tahu')), facts(all, out, o, p)],
        h('div', { class: 'sec-h', style: out.length ? 'margin-top:24px' : '' }, h('h2', {}, 'Transaksi terbaru'),
          h('button', { class: 'link', onclick: () => go('history') }, 'Lihat semua')),
        now.slice(0, 5).map(txRow)
      ] : emptyPeriod(all)),
      skipped > 0 && h('p', { class: 'notice', style: 'margin-top:20px' }, skipped + ' baris di spreadsheet tidak ikut dihitung karena tanggal atau jumlahnya tidak terbaca. Pengeluaran: baris ' +
        (db.skipped.out.join(', ') || '-') + '. Pendapatan: baris ' + (db.skipped.in.join(', ') || '-') + '.')
    ]
  ];
}

function facts(all, out, total, p) {
  const top = groupBy(out, (x) => x.sub || x.cat || 'Tanpa kategori')[0];
  const big = out.reduce((a, x) => x.amount > a.amount ? x : a);
  const prev = sum(ofType(within(all, p.pa, p.pb), 'out'));
  const cur = sum(ofType(within(all, p.a, p.end), 'out'));
  const pct = prev ? Math.round(Math.abs(cur - prev) / prev * 100) : 0;
  const fact = (k, v, s) => h('div', { class: 'fact' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s && h('div', { class: 's' }, s));
  return h('div', { class: 'facts' },
    fact('Pengeluaran terbesar', top.name, rp(top.value) + ' · ' + Math.round(top.value / total * 100) + '% dari pengeluaran'),
    fact('Rata-rata per hari', rp(cur / Math.max(p.days, 1)), 'Dihitung dari ' + p.days + ' hari'),
    fact('Dibanding periode sebelumnya',
      !prev ? 'Belum ada pembanding' : pct === 0 ? 'Hampir sama' : (cur < prev ? 'Lebih hemat ' : 'Lebih boros ') + pct + '%',
      prev ? rp(prev) + ' pada ' + dRange(p.pa, p.pb) : 'Tidak ada pengeluaran pada ' + dRange(p.pa, p.pb)),
    out.length > 1 && fact('Transaksi paling besar', rp(big.amount), [big.note || big.sub || big.cat, dLong(big.date)].join(' · ')));
}

function pageCharts() {
  const all = allTx();
  const p = period();
  const out = ofType(within(all, p.a, p.b), 'out');
  const parts = [head('Grafik'), periodBar()];
  if (!db) return [...parts, loading()];

  // 1. Pengeluaran per kategori
  let rows = groupBy(out, (x) => (ui.level === 'sub' ? x.sub || x.cat : x.cat) || 'Tanpa kategori');
  const total = sum(out);
  const full = rows;
  if (rows.length > 8) rows = [...rows.slice(0, 7), { name: (rows.length - 7) + ' lainnya', value: rows.slice(7).reduce((a, x) => a + x.value, 0) }];
  const max = Math.max(...rows.map((r) => r.value), 1);
  parts.push(h('section', { class: 'card' },
    h('h2', {}, 'Pengeluaran per kategori'), h('p', { class: 'sub' }, dRange(p.a, p.b)),
    seg([['sub', 'Subkategori'], ['cat', 'Kategori']], ui.level, (v) => { ui.level = v; render(); }, 'sm'),
    rows.length ? [
      rows.map((r) => h('div', { class: 'bar' },
        h('div', { class: 't' }, h('span', {}, r.name), h('b', {}, rp(r.value))),
        h('div', { class: 'g' }, h('i', { style: 'width:' + (r.value / max * 100) + '%' })))),
      table(['Kategori', 'Jumlah', 'Porsi'], full.map((r) => [r.name, rp(r.value), Math.round(r.value / total * 100) + '%']))
    ] : h('div', { style: 'margin-top:12px' }, emptyPeriod(ofType(all, 'out')))));

  // 2. Tren
  let pts, sub;
  if (ui.trend === 'day') {
    let a = p.a;
    const b = p.b;
    if (daysBetween(a, b) < 7) a = addDays(b, -6);
    if (daysBetween(a, b) > 62) a = addDays(b, -61);
    sub = 'Per hari, ' + dRange(a, b);
    pts = [];
    const by = new Map(groupBy(ofType(within(all, a, b), 'out'), (x) => x.date).map((r) => [r.name, r.value]));
    for (let d = a; d <= b; d = addDays(d, 1)) pts.push({ label: fmt(d, { day: 'numeric', month: 'short' }), name: dLong(d), v: [by.get(d) || 0] });
  } else {
    pts = months(ofType(all, 'out'), p.b, 12).map((m) => ({ ...m, v: [m.out] }));
    sub = 'Per bulan, 12 bulan sampai ' + dMonth(p.b);
  }
  parts.push(h('section', { class: 'card' },
    h('h2', {}, 'Tren pengeluaran'), h('p', { class: 'sub' }, sub),
    seg([['day', 'Harian'], ['month', 'Bulanan']], ui.trend, (v) => { ui.trend = v; render(); }, 'sm'),
    columns(pts, [['Pengeluaran', 'var(--out)']])));

  // 3. Pemasukan vs pengeluaran
  const m6 = months(all, p.b, 6).map((m) => ({ ...m, v: [m.in, m.out] }));
  parts.push(h('section', { class: 'card' },
    h('h2', {}, 'Pemasukan dan pengeluaran'), h('p', { class: 'sub' }, '6 bulan sampai ' + dMonth(p.b)),
    columns(m6, [['Pemasukan', 'var(--in)'], ['Pengeluaran', 'var(--out)']])));
  return parts;
}

function months(list, end, n) {
  return Array.from({ length: n }, (_, k) => {
    const a = addMonths(end, k - n + 1);
    const part = within(list, a, monthEnd(a));
    return { label: fmt(a, { month: 'short' }), name: dMonth(a), in: sum(ofType(part, 'in')), out: sum(ofType(part, 'out')) };
  });
}

function table(heads, rows) {
  return h('details', { class: 'tbl' }, h('summary', {}, 'Lihat angka lengkap'),
    h('div', { class: 'tblw' }, h('table', {},
      h('thead', {}, h('tr', {}, heads.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))))));
}

/** Grafik kolom. Sentuh kolom untuk melihat angkanya. */
function columns(pts, series) {
  const S = (tag, a, ...k) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(a).forEach(([n, v]) => e.setAttribute(n, v));
    e.append(...k);
    return e;
  };
  const max = Math.max(...pts.flatMap((p) => p.v), 0);
  if (!max) return h('div', { style: 'margin-top:12px' }, empty('Belum ada data', 'Grafik muncul setelah ada transaksi di rentang ini.'));
  const raw = max / 3, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) * mag;
  const top = Math.ceil(max / step - 1e-9) * step;
  const W = 340, H = 190, L = 46, T = 12, B = 24;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const slot = (W - L) / pts.length;
  const gap = series.length > 1 ? 2 : 0;
  const bw = Math.min(24, Math.max((slot * (pts.length > 40 ? 0.8 : 0.66) - gap) / series.length, 1.5));
  const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'group', 'aria-label': 'Grafik ' + series.map((s) => s[0]).join(' dan ') });
  for (let v = 0; v <= top + step / 2; v += step) {
    svg.append(S('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'grid' }), S('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  }
  const read = h('div', { class: 'read' });
  const groups = [];
  const pick = (k) => {
    groups.forEach((g, n) => g.classList.toggle('on', n === k));
    const p = pts[k];
    read.replaceChildren(p.name, ...series.map((s, n) => h('span', { class: 'ln' },
      series.length > 1 && h('i', { class: 'key', style: 'background:' + s[1] }), h('b', {}, rp(p.v[n])), series.length > 1 ? ' ' + s[0] : '')));
  };
  const every = Math.ceil(pts.length / 6);
  pts.forEach((p, k) => {
    const x0 = L + slot * k + (slot - bw * series.length - gap) / 2;
    const g = S('g', { class: 'c' });
    const hit = S('rect', {
      x: L + slot * k, y: T, width: slot, height: H - T - B, class: 'hit', tabindex: 0, role: 'img',
      'aria-label': p.name + ': ' + series.map((s, n) => s[0] + ' ' + rp(p.v[n])).join(', ')
    });
    hit.addEventListener('focus', () => pick(k));
    g.append(hit);
    p.v.forEach((v, n) => {
      if (!v) return;
      const x = x0 + n * (bw + gap), yy = y(v), hh = y(0) - yy, r = Math.min(4, bw / 2, hh);
      g.append(S('path', {
        d: `M${x},${y(0)}v${-(hh - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${hh - r}z`,
        style: 'fill:' + series[n][1] + ';pointer-events:none'
      }));
    });
    if ((pts.length - 1 - k) % every === 0) {
      const last = k === pts.length - 1 && pts.length > 12;
      g.append(S('text', { x: last ? W : L + slot * (k + 0.5), y: H - 6, 'text-anchor': last ? 'end' : 'middle' }, p.label));
    }
    groups.push(g);
    svg.append(g);
  });
  // Jari cukup digeser di atas grafik; kolom terdekat yang dipilih.
  const near = (e) => {
    const b = svg.getBoundingClientRect();
    const k = Math.floor(((e.clientX - b.left) / b.width * W - L) / slot);
    if (k >= 0 && k < pts.length) pick(k);
  };
  svg.addEventListener('pointermove', near);
  svg.addEventListener('pointerdown', near);
  let first = pts.length - 1;
  while (first > 0 && !pts[first].v.some(Boolean)) first--;
  pick(first);
  return [
    series.length > 1 && h('div', { class: 'legend' }, series.map((s) => h('span', {}, h('i', { style: 'background:' + s[1] }), s[0]))),
    read, svg,
    table(['Periode', ...series.map((s) => s[0])], pts.filter((p) => p.v.some(Boolean)).reverse().map((p) => [p.name, ...p.v.map(rp)]))
  ];
}

function pageHistory() {
  const results = h('div', { id: 'results' });
  const names = [...new Set(allTx().filter((x) => !ui.type || x.t === ui.type).map((x) => x.cat).filter(Boolean))].sort();
  if (ui.cat && !names.includes(ui.cat)) ui.cat = '';
  const upd = (k) => (e) => { ui[k] = e.target.value; ui.limit = 60; fillResults(results); };
  fillResults(results);
  return [
    head('Riwayat'),
    h('input', { class: 'inp', id: 'search', type: 'search', enterkeyhint: 'search', placeholder: 'Cari catatan, kategori, atau nominal', 'aria-label': 'Cari transaksi', value: ui.q, oninput: upd('q') }),
    h('div', { style: 'margin-top:10px' }, seg([['', 'Semua'], ['out', 'Pengeluaran'], ['in', 'Pemasukan']], ui.type, (v) => { ui.type = v; ui.limit = 60; render(); })),
    h('label', { class: 'field' }, h('span', {}, 'Kategori'),
      h('select', { class: 'inp', onchange: upd('cat') }, h('option', { value: '' }, 'Semua kategori'),
        names.map((n) => h('option', { value: n, selected: n === ui.cat }, n)))),
    h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Dari tanggal'), h('input', { class: 'inp', type: 'date', value: ui.hFrom, onchange: upd('hFrom') })),
      h('label', { class: 'field' }, h('span', {}, 'Sampai tanggal'), h('input', { class: 'inp', type: 'date', value: ui.hTo, onchange: upd('hTo') }))),
    results
  ];
}

function fillResults(box) {
  if (!db) { box.replaceChildren(h('div', { style: 'height:18px' }), ...loading()); return; }
  const q = ui.q.trim().toLowerCase();
  const digits = /^[\d.,\s]+$/.test(q) ? q.replace(/\D/g, '') : '';
  const list = allTx().filter((x) =>
    (!ui.type || x.t === ui.type) && (!ui.cat || x.cat === ui.cat) &&
    (!ui.hFrom || x.date >= ui.hFrom) && (!ui.hTo || x.date <= ui.hTo) &&
    (!q || [x.cat, x.sub, x.note].join(' ').toLowerCase().includes(q) || (digits && String(x.amount).includes(digits))));
  const kids = [];
  const filtered = q || ui.type || ui.cat || ui.hFrom || ui.hTo;
  if (!list.length) {
    kids.push(h('div', { style: 'margin-top:20px' }, filtered
      ? empty('Tidak ada yang cocok', 'Coba kata kunci atau filter lain.', ['Hapus filter', () => { Object.assign(ui, { q: '', type: '', cat: '', hFrom: '', hTo: '' }); render(); }])
      : empty('Belum ada transaksi', 'Tekan tombol + untuk mencatat yang pertama.')));
  } else {
    const o = sum(ofType(list, 'out')), i = sum(ofType(list, 'in'));
    kids.push(h('p', { class: 'range', style: 'margin:16px 0 0' }, list.length + ' transaksi' + (i ? ' · masuk ' + rp(i) : '') + (o ? ' · keluar ' + rp(o) : '')));
    let day = '';
    const perDay = new Map();
    list.forEach((x) => perDay.set(x.date, (perDay.get(x.date) || 0) + (x.t === 'in' ? 1 : -1) * netOf(x)));
    list.slice(0, ui.limit).forEach((x) => {
      if (x.date !== day) {
        day = x.date;
        kids.push(h('div', { class: 'day' }, h('b', {}, dDay(day)), h('span', {}, rp(perDay.get(day)))));
      }
      kids.push(txRow(x));
    });
    if (list.length > ui.limit) kids.push(h('button', { class: 'btn', style: 'margin-top:14px', onclick: () => { ui.limit += 60; fillResults(box); } }, 'Tampilkan lebih banyak'));
  }
  box.replaceChildren(...kids);
}

function pageSettings() {
  return [
    head('Setelan'),
    h('div', { class: 'facts' },
      h('div', { class: 'fact' }, h('div', { class: 'k' }, 'Status'), h('div', { class: 'v' }, net.error ? 'Tidak terhubung' : 'Terhubung ke spreadsheet'), net.error && h('div', { class: 's' }, net.error)),
      h('div', { class: 'fact' }, h('div', { class: 'k' }, 'Terakhir diperbarui'), h('div', { class: 'v' }, db ? new Date(db.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum pernah')),
      h('div', { class: 'fact' }, h('div', { class: 'k' }, 'Belum terkirim'), h('div', { class: 'v' }, queue.length + ' transaksi'))),
    h('div', { class: 'stack', style: 'margin-top:18px' },
      h('button', { class: 'btn', onclick: () => refresh(true) }, icon('sync'), 'Muat ulang dari spreadsheet'),
      h('button', {
        class: 'btn danger', onclick: async () => {
          const ok = await ask('Putuskan HP ini?', 'Kunci dan salinan data di HP ini dihapus. Data di spreadsheet tetap aman.' +
            (queue.length ? ' ' + queue.length + ' transaksi yang belum terkirim akan HILANG.' : ''), 'Putuskan');
          if (!ok) return;
          store.clear();
          conf = db = null;
          queue = [];
          ui.tab = 'home';
          render(true);
        }
      }, 'Putuskan HP ini')),
    h('p', { class: 'range', style: 'margin-top:20px' }, 'Kategori diambil dari spreadsheet. Total pemasukan memakai angka bersih setelah pajak, sama seperti Monthly Tracker.')
  ];
}

function pageSetup() {
  const err = h('p', { class: 'err', role: 'alert', hidden: true });
  const url = h('input', { class: 'inp', type: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const key = h('input', { class: 'inp', type: 'password', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
  const btn = h('button', { class: 'btn main' }, 'Hubungkan');
  const show = (m) => { err.textContent = m; err.hidden = !m; };
  return h('main', { class: 'setup' },
    h('img', { src: 'icon-192.png', alt: '' }), h('h1', {}, 'Hubungkan ke spreadsheet'),
    h('p', {}, 'Cukup sekali di HP ini. Kedua isian didapat dari langkah setup Apps Script.'),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        show('');
        const c = { url: url.value.trim(), key: key.value.trim() };
        const okUrl = /^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(c.url) || (LOCAL && c.url.startsWith(location.origin + '/'));
        if (!okUrl) return show('Alamat harus diawali https://script.google.com/ dan diakhiri /exec.');
        if (!c.key) return show('Kunci rahasia belum diisi.');
        btn.disabled = true;
        btn.replaceChildren(h('span', { class: 'spin' }), 'Menghubungkan…');
        try {
          const data = await api('list', {}, c);
          conf = c;
          store.set('conf', c);
          saveDb({ ...data, at: Date.now() });
          net.error = '';
          if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
          render(true);
          toast('Terhubung. ' + data.tx.length + ' transaksi terbaca.');
        } catch (x) {
          show(x.code === 'NET' ? 'Tidak bisa terhubung. Periksa internet, lalu pastikan "Who has access" saat deploy diisi "Anyone".' : x.message);
          btn.disabled = false;
          btn.replaceChildren('Hubungkan');
        }
      }
    },
    h('label', { class: 'field' }, h('span', {}, 'Alamat Apps Script'), url),
    h('label', { class: 'field' }, h('span', {}, 'Kunci rahasia'), key), err, btn));
}

// ====== Form tambah / edit ======
let dirty = false;
function openForm(x) {
  if (!db) { toast('Tunggu sampai data selesai dimuat.', 'info'); return; }
  if (sending(x)) { toast('Transaksi ini sedang dikirim. Coba sebentar lagi.', 'info'); return; }
  const editing = !!x;
  const f = x ? { t: x.t, amount: String(Math.round(x.amount)), cat: x.cat, sub: x.sub, date: x.date, note: x.note || '', tax: x.tax ? String(x.tax) : '' }
    : { t: 'out', amount: '', cat: '', sub: '', date: today(), note: '', tax: '' };
  let customCat = false, customSub = false, busy = false;
  dirty = false;
  const dlg = $('#sheet');
  const group = (n) => nf.format(Number(n));

  const err = h('p', { class: 'err', role: 'alert', hidden: true });
  const show = (m) => { err.textContent = m || ''; err.hidden = !m; };
  const amount = h('input', { id: 'amount', inputmode: 'numeric', autocomplete: 'off', placeholder: '0', maxlength: 17, 'aria-label': 'Nominal dalam rupiah', enterkeyhint: 'done' });
  const showAmount = () => { amount.value = f.amount ? group(f.amount) : ''; amount.classList.toggle('long', amount.value.length > 10); };
  amount.addEventListener('input', () => {
    f.amount = amount.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12);
    dirty = true;
    showAmount();
    show('');
  });
  showAmount();

  const mid = h('div', {});
  const text = (k, ph) => h('input', { class: 'inp', style: 'margin-top:10px', value: f[k], placeholder: ph, 'aria-label': ph, maxlength: 80, oninput: (e) => { f[k] = e.target.value; dirty = true; show(''); } });
  const pickCat = (cat, sub = '') => { f.cat = cat; f.sub = sub; customCat = customSub = false; dirty = true; show(''); paint(); };

  function paint() {
    dlg.classList.toggle('t-in', f.t === 'in');
    const list = cats(f.t);
    if (f.cat && !customCat && !list.some((c) => c.name === f.cat)) list.unshift({ name: f.cat, subs: [] });
    const cur = list.find((c) => c.name === f.cat);
    const subs = cur ? [...cur.subs] : [];
    if (f.sub && !customSub && !subs.includes(f.sub)) subs.unshift(f.sub);
    const favs = f.t === 'out' && !editing ? favorites() : [];
    const kids = [
      !editing && h('div', {}, seg([['out', 'Pengeluaran'], ['in', 'Pemasukan']], f.t, (v) => { if (f.t === v) return; f.t = v; pickCat(''); }))
    ];
    typeBox.replaceChildren(...kids.filter(Boolean));
    mid.replaceChildren(...[
      favs.length > 0 && h('div', { class: 'grp' }, h('span', { class: 'lbl' }, 'Sering dipakai'),
        h('div', { class: 'chips wrap' }, favs.map((v) => chip(v.sub, !customCat && !customSub && f.cat === v.cat && f.sub === v.sub, () => pickCat(v.cat, v.sub))))),
      h('div', { class: 'grp' }, h('span', { class: 'lbl' }, 'Kategori'),
        h('div', { class: 'chips wrap' },
          list.map((c) => chip(c.name, !customCat && f.cat === c.name, () => pickCat(c.name))),
          chip('+ Baru', customCat, () => { pickCat(''); customCat = true; paint(); mid.querySelector('.inp').focus(); })),
        customCat && text('cat', 'Nama kategori baru')),
      f.t === 'out' && f.cat && !customCat && h('div', { class: 'grp' }, h('span', { class: 'lbl' }, 'Subkategori'),
        h('div', { class: 'chips wrap' },
          subs.map((s) => chip(s, !customSub && f.sub === s, () => { f.sub = f.sub === s ? '' : s; customSub = false; dirty = true; paint(); })),
          chip('+ Baru', customSub, () => { f.sub = ''; customSub = true; dirty = true; paint(); [...mid.querySelectorAll('.inp')].find((n) => n.placeholder === 'Nama subkategori baru').focus(); })),
        customSub && text('sub', 'Nama subkategori baru')),
      h('div', { class: 'grp' }, h('span', { class: 'lbl' }, 'Tanggal'),
        h('div', { class: 'chips wrap' },
          chip('Hari ini', f.date === today(), () => { f.date = today(); dirty = true; paint(); }),
          chip('Kemarin', f.date === addDays(today(), -1), () => { f.date = addDays(today(), -1); dirty = true; paint(); }),
          h('input', { class: 'inp', style: 'flex:1 1 150px;min-height:44px', type: 'date', 'aria-label': 'Pilih tanggal', value: f.date, onchange: (e) => { f.date = e.target.value; dirty = true; paint(); } }))),
      (f.t === 'out' || db.inNotes) && h('label', { class: 'field' }, h('span', {}, 'Catatan (opsional)'),
        h('input', { class: 'inp', value: f.note, maxlength: 300, placeholder: 'Contoh: makan siang', enterkeyhint: 'done', oninput: (e) => { f.note = e.target.value; dirty = true; } })),
      f.t === 'in' && db.inTax && h('label', { class: 'field' }, h('span', {}, 'Pajak (opsional)'),
        h('input', { class: 'inp', inputmode: 'numeric', value: f.tax ? group(f.tax) : '', placeholder: '0', oninput: (e) => { f.tax = e.target.value.replace(/\D/g, '').slice(0, 12); e.target.value = f.tax ? group(f.tax) : ''; dirty = true; } }))
    ].filter(Boolean));
  }

  const save = h('button', { class: 'btn main' }, editing && !x.queued ? 'Simpan perubahan' : 'Simpan');
  const del = editing && h('button', { type: 'button', class: 'btn danger', style: 'margin-top:22px' }, 'Hapus transaksi');
  const setBusy = (b, node, label) => {
    busy = b;
    save.disabled = b;
    if (del) del.disabled = b;
    node.replaceChildren(...(b ? [h('span', { class: 'spin' }), label] : [label]));
  };
  /** Edit dan hapus menunggu jawaban spreadsheet, supaya tidak ada perubahan yang "seolah-olah" tersimpan. */
  const remote = async (node, busyLabel, label, fn, done) => {
    setBusy(true, node, busyLabel);
    try {
      await fn();
      dirty = false;
      busy = false;
      closeSheet(true);
      render();
      toast(done);
    } catch (e) {
      setBusy(false, node, label);
      show(e.code === 'NET' ? 'Tidak ada koneksi. Perubahan belum tersimpan, coba lagi.' : e.message);
      err.scrollIntoView({ block: 'center' });
      if (e.code === 'CONFLICT') { dirty = false; closeSheet(true); toast(e.message, 'bad'); refresh(); }
    }
  };

  const typeBox = h('div', {});
  const form = h('form', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      if (busy) return;
      const tx = { t: f.t, amount: Number(f.amount), cat: f.cat.trim(), sub: f.t === 'out' ? f.sub.trim() : '', date: f.date, note: f.note.trim(), tax: f.t === 'in' ? Number(f.tax) || 0 : 0 };
      const bad = !(tx.amount > 0) ? 'Nominal harus diisi dan lebih dari 0.' : !tx.cat ? 'Pilih kategori dulu.' : !tx.date ? 'Tanggal belum diisi.' : tx.tax > tx.amount ? 'Pajak tidak boleh melebihi nominal.' : '';
      if (bad) { show(bad); if (!(tx.amount > 0)) amount.focus(); err.scrollIntoView({ block: 'center' }); return; }
      if (editing && !x.queued) {
        remote(save, 'Menyimpan…', 'Simpan perubahan', async () => upsert(await api('update', { row: x.row, fp: x.fp, tx })), 'Perubahan tersimpan ke spreadsheet');
        return;
      }
      if (x && !queue.some((n) => n.id === x.id)) { // terkirim ketika form sedang terbuka
        dirty = false; closeSheet(true); toast('Transaksi ini sudah terkirim. Buka lagi untuk mengubahnya.', 'info'); return;
      }
      if (sending(x)) { show('Transaksi ini sedang dikirim. Tunggu sebentar.'); return; }
      const ts = x ? x.ts : Date.now();
      const next = [...queue.filter((n) => !x || n.id !== x.id), { ...tx, ts, id: x ? x.id : ts + '-' + Math.random().toString(36).slice(2) }];
      if (!store.set('queue', next)) { show('Penyimpanan HP penuh. Transaksi belum tersimpan.'); return; }
      queue = next;
      dirty = false;
      closeSheet(true);
      net.error = '';
      render();
      toast('Menyimpan…', 'info');
      flush();
    }
  },
  h('div', { class: 'hd' }, h('h2', { id: 'sheet-title' }, editing ? 'Ubah ' + (x.t === 'in' ? 'pemasukan' : 'pengeluaran') : 'Tambah transaksi'),
    h('button', { type: 'button', class: 'x', 'aria-label': 'Tutup', onclick: () => closeSheet() }, icon('x'))),
  h('div', { class: 'bd' }, typeBox,
    h('div', { class: 'amount' }, h('span', {}, 'Rp'), amount,
      h('button', { type: 'button', class: 'chip', 'aria-label': 'Tambah tiga nol', onclick: () => { if (f.amount && f.amount.length <= 9) { f.amount += '000'; dirty = true; showAmount(); } amount.focus(); } }, '000')),
    err, mid, del),
  h('div', { class: 'ft' }, save));

  if (del) del.addEventListener('click', async () => {
    const ok = await ask('Hapus transaksi ini?', [x.sub || x.cat, rp(x.amount), dLong(x.date)].join(' · ') + '. Isian di spreadsheet akan dikosongkan.', 'Hapus');
    if (!ok) return;
    if (sending(x)) { show('Transaksi ini sedang dikirim. Tunggu sebentar.'); return; }
    if (x.queued) {
      if (!queue.some((n) => n.id === x.id)) { closeSheet(true); toast('Transaksi ini sudah terkirim. Buka lagi untuk menghapusnya.', 'info'); return; }
      queue = queue.filter((n) => n.id !== x.id);
      store.set('queue', queue);
      closeSheet(true);
      render();
      toast('Transaksi dihapus');
      return;
    }
    remote(del, 'Menghapus…', 'Hapus transaksi', async () => {
      await api('remove', { row: x.row, fp: x.fp, tx: { t: x.t } });
      saveDb({ ...db, tx: db.tx.filter((n) => !(n.t === x.t && n.row === x.row)) });
    }, 'Transaksi dihapus dari spreadsheet');
  });

  isBusy = () => busy;
  paint();
  dlg.replaceChildren(form);
  dlg.showModal();
  history.pushState({ sheet: 1 }, '');
  if (!editing) amount.focus();
}

let isBusy = () => false;
/** Menutup lembar. Isian yang belum disimpan ditanyakan dulu. */
async function closeSheet(force, fromBack) {
  const dlg = $('#sheet');
  if (!dlg.open) return;
  if (!force) {
    const stay = isBusy() || (dirty && !(await ask('Buang isian ini?', 'Transaksi belum disimpan.', 'Buang')));
    if (stay) { if (fromBack) history.pushState({ sheet: 1 }, ''); return; }
  }
  dlg.close();
  dirty = false;
  if (!fromBack && history.state && history.state.sheet) history.back();
}

function ask(title, body, yes) {
  const d = $('#confirm');
  if (d.open) return Promise.resolve(false);
  return new Promise((res) => {
    d.replaceChildren(h('h2', { id: 'confirm-title' }, title), h('p', {}, body), h('div', { class: 'row2' },
      h('button', { class: 'btn', autofocus: true, onclick: () => d.close('no') }, 'Batal'),
      h('button', { class: 'btn danger solid', onclick: () => d.close('yes') }, yes)));
    d.returnValue = 'no';
    d.onclose = () => res(d.returnValue === 'yes');
    d.showModal();
  });
}

// ====== Kerangka ======
const PAGES = { home: pageHome, charts: pageCharts, history: pageHistory, settings: pageSettings };
function render(enter) {
  const app = $('#app'), nav = $('#nav');
  nav.hidden = !conf;
  if (!conf) { app.replaceChildren(pageSetup()); return; }
  // Jangan membuang fokus atau posisi ketika data di latar belakang selesai dimuat.
  const act = document.activeElement;
  const search = act && act.id === 'search' ? [act.selectionStart, act.selectionEnd] : null;
  const left = $('#periods') ? $('#periods').scrollLeft : 0;
  const y = window.scrollY;
  app.replaceChildren(h('main', { class: 'page' + (enter === true ? ' enter' : '') }, PAGES[ui.tab]()));
  window.scrollTo(0, enter === true ? 0 : y);
  if ($('#periods')) $('#periods').scrollLeft = left;
  if (search && $('#search')) { $('#search').focus(); $('#search').setSelectionRange(...search); }
  const tab = (id, ic, label) => h('button', { class: 'tab', 'aria-current': ui.tab === id ? 'page' : null, onclick: () => go(id) }, icon(ic), label);
  nav.replaceChildren(tab('home', 'home', 'Beranda'), tab('charts', 'chart', 'Grafik'),
    h('button', { class: 'fab', 'aria-label': 'Tambah transaksi', onclick: () => openForm() }, icon('plus')),
    tab('history', 'list', 'Riwayat'), tab('settings', 'gear', 'Setelan'));
}
function go(id) { ui.tab = id; render(true); }

$('#sheet').addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
$('#sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSheet(); });
window.addEventListener('popstate', () => {
  if ($('#confirm').open) { $('#confirm').close('no'); if ($('#sheet').open) history.pushState({ sheet: 1 }, ''); return; }
  closeSheet(false, true);
});
// iPhone: naikkan lembar input di atas keyboard.
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
}
const retry = () => { if (conf && queue.some((x) => !x.error)) flush(); };
window.addEventListener('online', retry);
setInterval(() => { if (!document.hidden && navigator.onLine) retry(); }, 60000);
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !conf) return;
  const newDay = lastDay !== today();
  lastDay = today();
  if (newDay || !db || Date.now() - db.at > 5 * 60000) refresh(); else retry();
});

if (history.state && history.state.sheet) history.replaceState(null, '');
render(true);
if (conf) {
  refresh();
  if (location.hash === '#tambah') { history.replaceState(null, '', location.pathname); if (db) openForm(); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
