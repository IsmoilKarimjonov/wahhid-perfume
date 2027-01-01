#!/usr/bin/env node
/* wahhid perfume — server: sayt (public/) + admin panel (admin/) + API + SQLite.
   Tashqi paketlarsiz (Node >= 22.5, node:sqlite).
   Ishga tushirish:   node server.js            (port 3000)
   Muhit:  PORT, ADMIN_PASSWORD (birinchi ishga tushirishda egasi paroli)            */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const PORT = +process.env.PORT || 3000;
const DATA = path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'wahhid.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');

/* ===================== SXEMA ===================== */
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, phone TEXT, login TEXT UNIQUE, pass TEXT, role TEXT, active INTEGER DEFAULT 1, last_login TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS perfumes(id INTEGER PRIMARY KEY, slug TEXT UNIQUE, name TEXT, brand TEXT, gender TEXT, notes TEXT, color TEXT, tag TEXT,
  prices TEXT, stock_ml REAL DEFAULT 0, avg_cost REAL DEFAULT 0, min_ml REAL, active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, descr TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS bottles(id INTEGER PRIMARY KEY, name TEXT, kind TEXT, volume REAL, qty INTEGER DEFAULT 0, cost REAL DEFAULT 0, min_qty INTEGER DEFAULT 20);
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT, phone TEXT UNIQUE, note TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, no TEXT UNIQUE, channel TEXT, status TEXT, created TEXT, updated TEXT, customer_id INTEGER,
  name TEXT, phone TEXT, address TEXT, delivery TEXT, delivery_price REAL DEFAULT 0, payment TEXT, paid INTEGER DEFAULT 0,
  items TEXT, subtotal REAL, discount REAL DEFAULT 0, total REAL, cost REAL DEFAULT 0, stock_done INTEGER DEFAULT 0, user_id INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS supplies(id INTEGER PRIMARY KEY, date TEXT, supplier TEXT, perfume_id INTEGER, ml REAL, cost_ml REAL, total REAL, paid REAL, user_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS bottle_moves(id INTEGER PRIMARY KEY, date TEXT, bottle_id INTEGER, qty INTEGER, cost REAL, user_id INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS inventories(id INTEGER PRIMARY KEY, date TEXT, user_id INTEGER, rows TEXT, diff_ml REAL, diff_sum REAL, created TEXT);
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY, date TEXT, category TEXT, amount REAL, payment TEXT, note TEXT, user_id INTEGER, created TEXT);
CREATE TABLE IF NOT EXISTS debts(id INTEGER PRIMARY KEY, order_id INTEGER, customer_id INTEGER, name TEXT, phone TEXT, amount REAL, paid REAL DEFAULT 0, due TEXT, created TEXT, payments TEXT DEFAULT '[]');
CREATE TABLE IF NOT EXISTS returns(id INTEGER PRIMARY KEY, date TEXT, order_id INTEGER, order_no TEXT, perfume_id INTEGER, name TEXT, ml REAL, reason TEXT, restock INTEGER, method TEXT, amount REAL, user_id INTEGER, note TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS shifts(id INTEGER PRIMARY KEY, user_id INTEGER, opened TEXT, closed TEXT, open_cash REAL, close_cash REAL, expected REAL);
CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY, at TEXT, user_id INTEGER, user_name TEXT, action TEXT, detail TEXT);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
`);

/* ===================== YORDAMCHILAR ===================== */
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const J = s => { try { return JSON.parse(s); } catch { return null; } };
const all = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
function tx(fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
class ApiError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = m => { throw new ApiError(400, m); };
const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : d; };
const phoneNorm = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 9 ? '998' + d : d; };
const phoneFmt = p => { const d = phoneNorm(p); return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : (p || ''); };

function hashPass(p, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(String(p), salt, 32).toString('hex');
}
function checkPass(p, h) {
  const [salt, k] = String(h || '').split(':'); if (!salt || !k) return false;
  const a = Buffer.from(k, 'hex'), b = crypto.scryptSync(String(p), salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ===================== SOZLAMALAR ===================== */
const DEFAULT_SETTINGS = {
  shop: { name: 'Wahhid Perfume', phone: '+998 90 000 00 00', instagram: 'wahhid_perfume', telegram: 'wahhidperfume', admin_tg: 'Wahhidperfum',
    address: "Toshkent sh. (namuna manzil)", hours: '10:00 – 21:00' },
  volumes: [10, 20, 30, 50, 100],
  delivery: [ { id: 'tash', name: 'Kuryer (Toshkent)', price: 25000, on: true }, { id: 'reg', name: 'Pochta (viloyatlar)', price: 30000, on: true }, { id: 'self', name: "Do'kondan olib ketish", price: 0, on: true } ],
  box_price: 15000,
  low_ml: 50,
  payments: { Naqd: true, Karta: true, Click: true, Payme: true, Nasiya: true },
  expense_cats: ['Ijara', 'Maosh', 'Reklama', "Xo'jalik", 'Atir xaridi', 'Boshqa'],
  tg: { token: '', chat: '', on_order: true, on_low: true, on_shift: true },
};
function getSettings() {
  const r = one("SELECT v FROM settings WHERE k='main'");
  const s = r ? J(r.v) : {};
  return { ...DEFAULT_SETTINGS, ...s, shop: { ...DEFAULT_SETTINGS.shop, ...(s?.shop || {}) }, tg: { ...DEFAULT_SETTINGS.tg, ...(s?.tg || {}) } };
}
function saveSettings(s) { run("INSERT INTO settings(k,v) VALUES('main',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", JSON.stringify(s)); }

/* ===================== BOSHLANG'ICH MA'LUMOT ===================== */
function seed() {
  if (!one('SELECT id FROM users LIMIT 1')) {
    const pass = process.env.ADMIN_PASSWORD || crypto.randomBytes(5).toString('hex');
    run('INSERT INTO users(name,phone,login,pass,role,created) VALUES(?,?,?,?,?,?)', "Do'kon egasi", '+998 90 000 00 00', 'admin', hashPass(pass), 'owner', now());
    fs.writeFileSync(path.join(DATA, 'admin-login.txt'), `Admin panel: /admin\nLogin: admin\nParol: ${pass}\n(Kirgandan keyin Xodimlar bo'limida parolni o'zgartiring va bu faylni o'chiring.)\n`);
    console.log('★ Egasi akkaunti yaratildi — login va parol: data/admin-login.txt');
  }
  if (!one('SELECT id FROM perfumes LIMIT 1')) {
    // Haqiqiy atirlar (t.me/wahhidperfume narxlari). Qoldiq va tannarx — NAMUNA (ko'rsatish uchun); haqiqiysini Inventarizatsiya/Kirim orqali kiriting.
    const P = [
      ['ganymede', 'Ganymede', 'Marc-Antoine Barrois', 'u', 'Mandarin, Binafsha, Zamsh', '#d9c08a', 'Yangi', { 10: 150000, 20: 300000, 30: 400000, 50: 700000, 100: 1200000 }, 400, 6200],
      ['hedonist', 'Hedonist', 'Viktoria Minya', 'u', 'Asal, Yasmin, Vanil', '#c9862e', '', { 10: 250000, 20: 500000, 30: 700000, 50: 1100000, 100: 2000000 }, 0, 10500],
      ['cc1872', '1872', 'Clive Christian', 'm', 'Bergamot, Rozmarin, Sandal', '#e8d7a2', '', { 10: 250000, 20: 500000, 30: 750000, 50: 1200000, 100: 2200000 }, 15, 11000],
      // ayollar uchun namuna (narxi taxminiy — egasi admin panelda tuzatadi)
      ['delina', 'Delina', 'Parfums de Marly', 'w', 'Litchi, Atirgul, Vanil', '#e9a9b5', 'Ayollar xiti', { 10: 340000, 20: 660000, 30: 940000, 50: 1500000, 100: 2720000 }, 180, 13000],
      ['libre', 'Libre Intense', 'Yves Saint Laurent', 'w', 'Lavanda, Apelsin guli, Vanil', '#e2b45e', '', { 10: 240000, 20: 470000, 30: 660000, 50: 1060000, 100: 1920000 }, 210, 8800],
    ];
    P.forEach((p, i) => run('INSERT INTO perfumes(slug,name,brand,gender,notes,color,tag,prices,stock_ml,avg_cost,sort,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      p[0], p[1], p[2], p[3], p[4], p[5], p[6], JSON.stringify(p[7]), p[8], p[9], i, now()));
    [['Flakon 10 ml (sprey)', 'Flakon', 10, 40, 150, 4500], ['Flakon 20 ml (sprey)', 'Flakon', 20, 30, 100, 6000], ['Flakon 30 ml (sprey)', 'Flakon', 30, 30, 80, 7500],
     ['Flakon 50 ml (sprey)', 'Flakon', 50, 20, 50, 9500], ['Flakon 100 ml (sprey)', 'Flakon', 100, 10, 30, 14000], ["Sovg'a qutisi", 'Quti', null, 20, 40, 8000], ['Probnik 2 ml', 'Probnik', 2, 50, 200, 900]]
      .forEach(b => run('INSERT INTO bottles(name,kind,volume,min_qty,qty,cost) VALUES(?,?,?,?,?,?)', ...b));
  }
  if (!one("SELECT k FROM settings WHERE k='main'")) saveSettings(DEFAULT_SETTINGS);
}
seed();

/* ===================== AUDIT JURNALI ===================== */
function log(u, action, detail) { run('INSERT INTO log(at,user_id,user_name,action,detail) VALUES(?,?,?,?,?)', now(), u?.id || null, u?.name || 'Sayt', action, detail || ''); }

/* ===================== TELEGRAM BILDIRISHNOMA ===================== */
async function tg(text, kind) {
  const s = getSettings().tg;
  if (!s.token || !s.chat || (kind && s[kind] === false)) return { ok: false, skipped: true };
  try {
    const r = await fetch(`https://api.telegram.org/bot${s.token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: s.chat, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    return await r.json();
  } catch (e) { return { ok: false, error: String(e) }; }
}
const fmt = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
const htmlEsc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* ===================== OMBOR / BUYURTMA LOGIKASI ===================== */
const perfume = id => { const p = one('SELECT * FROM perfumes WHERE id=?', id); if (p) p.prices = J(p.prices) || {}; return p; };
const bottleFor = ml => one("SELECT * FROM bottles WHERE kind='Flakon' AND volume>=? ORDER BY volume LIMIT 1", ml);
const boxBottle = () => one("SELECT * FROM bottles WHERE kind='Quti' ORDER BY id LIMIT 1");

/** Savat qatorlarini serverda qayta hisoblash (narxni mijozdan ishonmaymiz). custom: POS uchun erkin narx/ml */
function buildItems(raw, { allowCustom = false } = {}) {
  const S = getSettings();
  if (!Array.isArray(raw) || !raw.length) bad("Savat bo'sh");
  return raw.map(r => {
    const key = String(r.perfume_id ?? r.id ?? '');
    let p = /^\d+$/.test(key) ? perfume(+key) : null;
    if (!p) { const row = one('SELECT id FROM perfumes WHERE slug=?', key); p = row ? perfume(row.id) : null; }
    if (!p || (!p.active && !allowCustom)) bad('Atir topilmadi');
    const ml = num(r.ml), qty = Math.max(1, Math.floor(num(r.qty, 1)));
    if (ml <= 0) bad("Hajm noto'g'ri");
    let price = p.prices[ml];
    if (price == null) {
      if (!allowCustom) bad(`${p.name}: ${ml} ml mavjud emas`);
      // erkin hajm: eng yaqin pog'ona bo'yicha 1 ml narxi
      const vs = Object.keys(p.prices).map(Number).sort((a, b) => a - b);
      const base = vs.find(v => v >= ml) || vs[vs.length - 1];
      price = Math.round(p.prices[base] / base * ml / 1000) * 1000;
    }
    if (allowCustom && r.price != null && r.price !== '') price = num(r.price, price);
    const box = !!r.box;
    const bottle = r.bottle_id === 0 ? null : r.bottle_id ? one('SELECT * FROM bottles WHERE id=?', r.bottle_id) : bottleFor(ml);
    const unit = price + (box ? S.box_price : 0);
    return { perfume_id: p.id, name: p.name, brand: p.brand, ml, qty, price: unit, box, bottle_id: bottle?.id || null, bottle: bottle?.name || null, cost: 0 };
  });
}

/** Ombordan chiqarish (sign=-1) yoki qaytarish (sign=+1). Tannarxni ham hisoblaydi. */
function moveStock(order, sign) {
  let cost = 0;
  const items = J(order.items);
  for (const it of items) {
    const p = one('SELECT * FROM perfumes WHERE id=?', it.perfume_id);
    if (!p) continue;
    const need = it.ml * it.qty;
    if (sign < 0 && p.stock_ml + 1e-9 < need) bad(`${p.name}: omborda ${p.stock_ml} ml bor, ${need} ml kerak`);
    run('UPDATE perfumes SET stock_ml=stock_ml+? WHERE id=?', sign * need, p.id);
    if (it.bottle_id) run('UPDATE bottles SET qty=qty+? WHERE id=?', sign * it.qty, it.bottle_id);
    const bx = it.box ? boxBottle() : null;
    if (bx) run('UPDATE bottles SET qty=qty+? WHERE id=?', sign * it.qty, bx.id);
    if (sign < 0) {
      const bc = it.bottle_id ? (one('SELECT cost FROM bottles WHERE id=?', it.bottle_id)?.cost || 0) : 0;
      it.cost = Math.round(need * p.avg_cost + (bc + (bx?.cost || 0)) * it.qty);
    }
    cost += it.cost || 0;
  }
  if (sign < 0) run('UPDATE orders SET items=?, cost=?, stock_done=1 WHERE id=?', JSON.stringify(items), cost, order.id);
  else run('UPDATE orders SET stock_done=0 WHERE id=?', order.id);
  if (sign < 0) checkLow(items.map(i => i.perfume_id));
}
function checkLow(ids) {
  const S = getSettings();
  for (const id of new Set(ids)) {
    const p = one('SELECT * FROM perfumes WHERE id=?', id);
    const lim = p.min_ml ?? S.low_ml;
    if (p && p.stock_ml < lim) tg(`⚠️ <b>${htmlEsc(p.name)}</b> kam qoldi: ${fmt(p.stock_ml)} ml`, 'on_low');
  }
}
function upsertCustomer(name, phone) {
  const ph = phoneNorm(phone); if (ph.length < 9) return null;
  const c = one('SELECT * FROM customers WHERE phone=?', ph);
  if (c) { if (name && !c.name) run('UPDATE customers SET name=? WHERE id=?', name, c.id); return c.id; }
  return Number(run('INSERT INTO customers(name,phone,created) VALUES(?,?,?)', name || '', ph, now()).lastInsertRowid);
}
function nextNo(channel) {
  const n = (one('SELECT MAX(id) m FROM orders')?.m || 0) + 1001;
  return (channel === 'web' ? 'W-' : 'K-') + n;
}

/* ===================== HUQUQLAR ===================== */
const ROLES = {
  owner: ['*'],
  manager: ['pos', 'orders', 'returns', 'stock', 'cost', 'customers', 'debts', 'sales'],
  seller: ['pos', 'orders', 'returns', 'customers', 'debts', 'sales'],
};
const can = (u, perm) => !!u && (ROLES[u.role]?.includes('*') || ROLES[u.role]?.includes(perm));
const need = (u, perm) => { if (!can(u, perm)) throw new ApiError(403, "Bu amal uchun huquq yo'q"); };

/* ===================== HTTP ===================== */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function serveStatic(res, base, rel) {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}
const send = (res, code, obj, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', ...headers }); res.end(JSON.stringify(obj)); };
function readBody(req) {
  return new Promise((ok, no) => {
    let b = ''; req.on('data', c => { b += c; if (b.length > 2e6) { no(new ApiError(413, 'Juda katta')); req.destroy(); } });
    req.on('end', () => { if (!b) return ok({}); const j = J(b); j ? ok(j) : no(new ApiError(400, "JSON noto'g'ri")); });
  });
}
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
function userOf(req) {
  const t = cookies(req).wsid; if (!t) return null;
  const s = one('SELECT * FROM sessions WHERE token=?', t); if (!s) return null;
  const u = one('SELECT id,name,phone,login,role,active FROM users WHERE id=?', s.user_id);
  return u && u.active ? u : null;
}

// oddiy rate-limit (sayt buyurtmalari va login uchun)
const hits = new Map();
function limited(req, key, max, winMs) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const k = key + ip, t = Date.now(), arr = (hits.get(k) || []).filter(x => t - x < winMs);
  arr.push(t); hits.set(k, arr); return arr.length > max;
}

/* ===================== API ===================== */
const routes = [];
const route = (method, pattern, fn, opts = {}) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn, opts });

/* ---------- ochiq (sayt) ---------- */
route('GET', '/api/public/catalog', () => {
  const S = getSettings();
  const perfumes = all('SELECT id,slug,name,brand,gender,notes,color,tag,prices,stock_ml,descr FROM perfumes WHERE active=1 ORDER BY sort,id').map(p => ({
    id: p.slug || String(p.id), pid: p.id, name: p.name, brand: p.brand, g: p.gender, notes: (p.notes || '').split(',').map(s => s.trim()).filter(Boolean),
    color: p.color || '#c9a46b', tag: p.tag || '', prices: J(p.prices) || {}, stock: Math.max(0, Math.floor(p.stock_ml)), descr: p.descr || '',
  }));
  return { perfumes, volumes: S.volumes, box_price: S.box_price, delivery: S.delivery.filter(d => d.on !== false), payments: Object.keys(S.payments).filter(k => S.payments[k] && k !== 'Nasiya'), shop: S.shop };
}, { public: true });

route('POST', '/api/public/orders', async (req, body) => {
  if (limited(req, 'ord', 8, 10 * 60e3)) throw new ApiError(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.");
  if (body.website) return { ok: true, no: 'W-0' }; // honeypot
  const S = getSettings();
  const name = String(body.name || '').trim().slice(0, 80), phone = phoneNorm(body.phone);
  if (!name) bad('Ismingizni kiriting');
  if (phone.length !== 12) bad("Telefon raqami noto'g'ri");
  const d = S.delivery.find(x => x.id === body.delivery && x.on !== false) || bad('Yetkazish turi tanlanmagan');
  const address = String(body.address || '').trim().slice(0, 300);
  if (d.id !== 'self' && !address) bad('Manzilni kiriting');
  const items = buildItems(body.items);
  for (const it of items) { const p = perfume(it.perfume_id); if (p.stock_ml < it.ml * it.qty) bad(`${p.name}: omborda faqat ${Math.floor(p.stock_ml)} ml qoldi`); }
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const payment = String(body.payment || 'Naqd').slice(0, 20);
  const order = tx(() => {
    const cid = upsertCustomer(name, phone);
    const no = nextNo('web');
    const id = run(`INSERT INTO orders(no,channel,status,created,updated,customer_id,name,phone,address,delivery,delivery_price,payment,paid,items,subtotal,total,note)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, no, 'web', 'new', now(), now(), cid, name, phone, address, d.id, d.price, payment, 0,
      JSON.stringify(items), subtotal, subtotal + d.price, String(body.note || '').slice(0, 500)).lastInsertRowid;
    log(null, 'Onlayn buyurtma', `${no} · ${name} · ${fmt(subtotal + d.price)}`);
    return one('SELECT * FROM orders WHERE id=?', id);
  });
  tg(`🛍 <b>Yangi buyurtma ${order.no}</b> (sayt)\n\n${items.map(i => `• ${htmlEsc(i.name)} — ${i.ml} ml${i.box ? " + quti" : ''} × ${i.qty} = ${fmt(i.price * i.qty)}`).join('\n')}\n\n` +
    `Jami: <b>${fmt(order.total)} so'm</b> (${htmlEsc(d.name)})\n👤 ${htmlEsc(name)}\n📞 ${phoneFmt(phone)}\n📍 ${htmlEsc(address || "do'kondan olib ketadi")}\n💳 ${htmlEsc(payment)}`, 'on_order');
  return { ok: true, no: order.no, total: order.total };
}, { public: true });

/* mijoz o'z buyurtmalarini kuzatadi: faqat № + telefon mos kelsa ko'rsatiladi */
route('POST', '/api/public/track', (req, body) => {
  if (limited(req, 'trk', 60, 10 * 60e3)) throw new ApiError(429, "Juda ko'p so'rov. Birozdan keyin urinib ko'ring.");
  const S = getSettings();
  const list = (Array.isArray(body.list) ? body.list : []).slice(0, 30);
  const out = [];
  for (const x of list) {
    const no = String(x.no || '').trim().toUpperCase().replace(/^#/, ''), ph = phoneNorm(x.phone);
    if (!no || ph.length !== 12) continue;
    const o = one('SELECT * FROM orders WHERE no=? AND phone=?', no, ph);
    if (!o) { out.push({ no, missing: true }); continue; }
    out.push({ no: o.no, status: o.status, created: o.created, updated: o.updated, total: o.total, delivery: S.delivery.find(d => d.id === o.delivery)?.name || (o.channel === 'shop' ? "Do'kon" : o.delivery),
      payment: o.payment, paid: !!o.paid, address: o.address, items: (J(o.items) || []).map(i => ({ name: i.name, brand: i.brand, ml: i.ml, qty: i.qty, box: i.box, price: i.price })) });
  }
  return { orders: out, phone: S.shop.phone };
}, { public: true });

/* ---------- avtorizatsiya ---------- */
route('POST', '/api/login', async (req, body, { ctx }) => {
  if (limited(req, 'login', 10, 10 * 60e3)) throw new ApiError(429, "Ko'p urinish. 10 daqiqadan keyin qayta urining.");
  const u = one('SELECT * FROM users WHERE login=? AND active=1', String(body.login || '').trim().toLowerCase());
  if (!u || !checkPass(body.password, u.pass)) throw new ApiError(401, "Login yoki parol noto'g'ri");
  const token = crypto.randomBytes(24).toString('hex');
  run('INSERT INTO sessions(token,user_id,created) VALUES(?,?,?)', token, u.id, now());
  run('UPDATE users SET last_login=? WHERE id=?', now(), u.id);
  log(u, 'Kirish', '');
  ctx.headers['set-cookie'] = `wsid=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
  return { ok: true };
}, { public: true });
route('POST', '/api/logout', (req, b, { ctx }) => { const t = cookies(req).wsid; if (t) run('DELETE FROM sessions WHERE token=?', t); ctx.headers['set-cookie'] = 'wsid=; Path=/; Max-Age=0'; return { ok: true }; }, { public: true });
route('GET', '/api/me', (req, b, { u }) => ({ user: u, perms: ROLES[u.role] }));

/* ---------- butun baza (admin klienti hisob-kitobni o'zi qiladi) ---------- */
route('GET', '/api/db', (req, b, { u }) => {
  const showCost = can(u, 'cost');
  const strip = o => { if (!showCost) { delete o.cost; delete o.avg_cost; } return o; };
  const orders = all('SELECT * FROM orders ORDER BY id DESC').map(o => { o.items = J(o.items) || []; if (!showCost) o.items.forEach(i => delete i.cost); return strip(o); });
  const perfumes = all('SELECT * FROM perfumes ORDER BY sort,id').map(p => strip({ ...p, prices: J(p.prices) || {} }));
  const S = getSettings();
  if (u.role !== 'owner') S.tg = { ...S.tg, token: S.tg.token ? '••••' : '' };
  return {
    me: u, perms: ROLES[u.role], settings: S, perfumes, orders,
    bottles: all('SELECT * FROM bottles ORDER BY kind,volume').map(b => showCost ? b : (delete b.cost, b)),
    customers: all('SELECT * FROM customers ORDER BY id DESC'),
    debts: all('SELECT * FROM debts ORDER BY id DESC').map(d => ({ ...d, payments: J(d.payments) || [] })),
    returns: all('SELECT * FROM returns ORDER BY id DESC'),
    supplies: can(u, 'stock') ? all('SELECT * FROM supplies ORDER BY id DESC') : [],
    bottle_moves: can(u, 'stock') ? all('SELECT * FROM bottle_moves ORDER BY id DESC') : [],
    inventories: can(u, 'stock') ? all('SELECT * FROM inventories ORDER BY id DESC').map(i => ({ ...i, rows: J(i.rows) || [] })) : [],
    expenses: can(u, '*') ? all('SELECT * FROM expenses ORDER BY date DESC, id DESC') : [],
    shifts: all('SELECT * FROM shifts ORDER BY id DESC LIMIT 60'),
    users: all('SELECT id,name,phone,login,role,active,last_login FROM users ORDER BY id'),
    log: can(u, '*') ? all('SELECT * FROM log ORDER BY id DESC LIMIT 300') : [],
  };
});

/* ---------- POS sotuv ---------- */
route('POST', '/api/sales', (req, body, { u }) => {
  need(u, 'pos');
  const S = getSettings();
  const items = buildItems(body.items, { allowCustom: true });
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  let discount = Math.max(0, num(body.discount));
  if (body.discount_type === '%') discount = Math.round(subtotal * Math.min(discount, 100) / 100);
  discount = Math.min(discount, subtotal);
  const total = subtotal - discount;
  const payment = String(body.payment || 'Naqd');
  if (!S.payments[payment] && payment !== 'Aralash') bad("To'lov turi o'chirilgan");
  const phone = phoneNorm(body.phone);
  if (payment === 'Nasiya' && phone.length !== 12) bad('Nasiya uchun mijoz telefoni shart');
  return tx(() => {
    const cid = phone.length >= 9 ? upsertCustomer(String(body.name || '').trim(), phone) : null;
    const cust = cid ? one('SELECT * FROM customers WHERE id=?', cid) : null;
    const no = nextNo('shop');
    const id = Number(run(`INSERT INTO orders(no,channel,status,created,updated,customer_id,name,phone,address,delivery,delivery_price,payment,paid,items,subtotal,discount,total,user_id,note)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, no, 'shop', 'done', now(), now(), cid, cust?.name || '', phone || '', '', 'shop', 0, payment, payment === 'Nasiya' ? 0 : 1,
      JSON.stringify(items), subtotal, discount, total, u.id, String(body.note || '')).lastInsertRowid);
    moveStock(one('SELECT * FROM orders WHERE id=?', id), -1);
    if (payment === 'Nasiya') {
      const first = Math.min(total, Math.max(0, num(body.prepaid)));
      run('INSERT INTO debts(order_id,customer_id,name,phone,amount,paid,due,created,payments) VALUES(?,?,?,?,?,?,?,?,?)', id, cid, cust?.name || '', phone, total, first,
        body.due || new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), now(), JSON.stringify(first ? [{ at: now(), amount: first, method: 'Naqd' }] : []));
    }
    log(u, 'Sotuv', `${no} · ${items.map(i => `${i.name} ${i.ml} ml`).join(', ')} · ${fmt(total)}`);
    return { ok: true, order: one('SELECT id,no,total FROM orders WHERE id=?', id) };
  });
});

/* ---------- onlayn buyurtma holati ---------- */
const FLOW = ['new', 'confirmed', 'packed', 'shipping', 'done'];
route('POST', '/api/orders/:id/status', (req, body, { u, p }) => {
  need(u, 'orders');
  const o = one('SELECT * FROM orders WHERE id=?', +p.id) || bad('Buyurtma topilmadi');
  const st = String(body.status);
  if (![...FLOW, 'cancelled'].includes(st)) bad("Holat noto'g'ri");
  return tx(() => {
    if (st === 'cancelled') { if (o.stock_done) moveStock(o, +1); }
    else if (st !== 'new' && !o.stock_done) moveStock(o, -1);         // tasdiqlanganda ombordan chiqadi
    else if (st === 'new' && o.stock_done) moveStock(o, +1);
    const paid = st === 'done' ? 1 : (body.paid != null ? (body.paid ? 1 : 0) : o.paid);
    run('UPDATE orders SET status=?, paid=?, updated=?, user_id=COALESCE(user_id,?) WHERE id=?', st, paid, now(), u.id, o.id);
    log(u, 'Buyurtma holati', `${o.no} → ${st}`);
    return { ok: true };
  });
});
route('POST', '/api/orders/:id', (req, body, { u, p }) => {
  need(u, 'orders');
  const o = one('SELECT * FROM orders WHERE id=?', +p.id) || bad('Buyurtma topilmadi');
  const f = { name: body.name ?? o.name, phone: body.phone != null ? phoneNorm(body.phone) : o.phone, address: body.address ?? o.address, note: body.note ?? o.note, paid: body.paid != null ? (body.paid ? 1 : 0) : o.paid, payment: body.payment ?? o.payment };
  run('UPDATE orders SET name=?,phone=?,address=?,note=?,paid=?,payment=?,updated=? WHERE id=?', f.name, f.phone, f.address, f.note, f.paid, f.payment, now(), o.id);
  log(u, 'Buyurtma tahrir', o.no);
  return { ok: true };
});

/* ---------- qaytarish ---------- */
route('POST', '/api/returns', (req, body, { u }) => {
  need(u, 'returns');
  const o = one('SELECT * FROM orders WHERE no=? OR id=?', String(body.order_no || '').replace(/^#/, '').toUpperCase(), +body.order_id || -1) || bad('Chek topilmadi');
  const items = J(o.items); const it = items[+body.item ?? 0] || bad('Atir tanlanmagan');
  const ml = Math.min(num(body.ml, it.ml * it.qty), it.ml * it.qty);
  const amount = Math.max(0, num(body.amount, Math.round(it.price * ml / it.ml)));
  return tx(() => {
    const restock = body.restock ? 1 : 0;
    if (restock) run('UPDATE perfumes SET stock_ml=stock_ml+? WHERE id=?', ml, it.perfume_id);
    run('INSERT INTO returns(date,order_id,order_no,perfume_id,name,ml,reason,restock,method,amount,user_id,note,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
      body.date || today(), o.id, o.no, it.perfume_id, it.name, ml, String(body.reason || ''), restock, String(body.method || 'Naqd'), amount, u.id, String(body.note || ''), now());
    log(u, 'Qaytarish', `${o.no} · ${it.name}, ${ml} ml · ${fmt(amount)}`);
    return { ok: true };
  });
});

/* ---------- atirlar ---------- */
route('POST', '/api/perfumes', (req, b, { u }) => {
  need(u, 'stock');
  const prices = {}; for (const [k, v] of Object.entries(b.prices || {})) if (num(v) > 0) prices[num(k)] = num(v);
  if (!String(b.name || '').trim()) bad('Nomini kiriting');
  const f = [String(b.name).trim(), String(b.brand || '').trim(), b.gender || 'u', String(b.notes || ''), b.color || '#c9a46b', String(b.tag || ''), JSON.stringify(prices),
    b.min_ml === '' || b.min_ml == null ? null : num(b.min_ml), b.active ? 1 : 0, String(b.descr || '')];
  if (b.id) {
    run('UPDATE perfumes SET name=?,brand=?,gender=?,notes=?,color=?,tag=?,prices=?,min_ml=?,active=?,descr=? WHERE id=?', ...f, +b.id);
    log(u, 'Atir tahrir', f[0]);
  } else {
    const slug = f[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + crypto.randomBytes(2).toString('hex');
    run('INSERT INTO perfumes(name,brand,gender,notes,color,tag,prices,min_ml,active,descr,slug,stock_ml,avg_cost,sort,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ...f, slug,
      num(b.stock_ml), num(b.avg_cost), (one('SELECT MAX(sort) m FROM perfumes').m || 0) + 1, now());
    log(u, 'Yangi atir', f[0]);
  }
  return { ok: true };
});
route('POST', '/api/perfumes/:id/delete', (req, b, { u, p }) => {
  need(u, '*');
  run('UPDATE perfumes SET active=0 WHERE id=?', +p.id);  // tarix buzilmasligi uchun faqat yashiriladi
  log(u, 'Atir yashirildi', String(p.id));
  return { ok: true };
});

/* ---------- kirim (atir) ---------- */
route('POST', '/api/supplies', (req, b, { u }) => {
  need(u, 'stock');
  const p = one('SELECT * FROM perfumes WHERE id=?', +b.perfume_id) || bad('Atir tanlanmagan');
  const ml = num(b.ml), cml = num(b.cost_ml); if (ml <= 0 || cml < 0) bad("Hajm yoki narx noto'g'ri");
  const total = Math.round(ml * cml), paid = b.paid === '' || b.paid == null ? total : Math.min(total, num(b.paid));
  return tx(() => {
    const st = Math.max(0, p.stock_ml);
    const avg = st + ml > 0 ? (st * p.avg_cost + ml * cml) / (st + ml) : cml;
    run('UPDATE perfumes SET stock_ml=stock_ml+?, avg_cost=? WHERE id=?', ml, avg, p.id);
    run('INSERT INTO supplies(date,supplier,perfume_id,ml,cost_ml,total,paid,user_id,created) VALUES(?,?,?,?,?,?,?,?,?)', b.date || today(), String(b.supplier || ''), p.id, ml, cml, total, paid, u.id, now());
    log(u, 'Kirim', `${p.name} · ${ml} ml × ${fmt(cml)}`);
    return { ok: true, avg };
  });
});
route('POST', '/api/supplies/:id/pay', (req, b, { u, p }) => {
  need(u, 'stock');
  const s = one('SELECT * FROM supplies WHERE id=?', +p.id) || bad('Topilmadi');
  run('UPDATE supplies SET paid=MIN(total, paid+?) WHERE id=?', num(b.amount), s.id);
  log(u, "Yetkazib beruvchiga to'lov", `${s.supplier} · ${fmt(num(b.amount))}`);
  return { ok: true };
});

/* ---------- idishlar ---------- */
route('POST', '/api/bottles', (req, b, { u }) => {
  need(u, 'stock');
  if (!String(b.name || '').trim()) bad('Nomini kiriting');
  const f = [String(b.name).trim(), b.kind || 'Flakon', b.volume === '' || b.volume == null ? null : num(b.volume), num(b.cost), Math.floor(num(b.min_qty, 20))];
  if (b.id) run('UPDATE bottles SET name=?,kind=?,volume=?,cost=?,min_qty=? WHERE id=?', ...f, +b.id);
  else run('INSERT INTO bottles(name,kind,volume,cost,min_qty,qty) VALUES(?,?,?,?,?,?)', ...f, Math.floor(num(b.qty)));
  log(u, b.id ? 'Idish tahrir' : 'Yangi idish', f[0]);
  return { ok: true };
});
route('POST', '/api/bottles/:id/in', (req, b, { u, p }) => {
  need(u, 'stock');
  const bt = one('SELECT * FROM bottles WHERE id=?', +p.id) || bad('Topilmadi');
  const q = Math.floor(num(b.qty)); if (!q) bad('Sonini kiriting');
  const c = b.cost === '' || b.cost == null ? bt.cost : num(b.cost);
  const st = Math.max(0, bt.qty), avg = q > 0 && st + q > 0 ? (st * bt.cost + q * c) / (st + q) : bt.cost;
  run('UPDATE bottles SET qty=qty+?, cost=? WHERE id=?', q, Math.round(avg), bt.id);
  run('INSERT INTO bottle_moves(date,bottle_id,qty,cost,user_id,note) VALUES(?,?,?,?,?,?)', b.date || today(), bt.id, q, c, u.id, String(b.note || ''));
  log(u, q > 0 ? 'Idish kirimi' : 'Idish hisobdan chiqdi', `${bt.name} · ${q} dona`);
  return { ok: true };
});

/* ---------- inventarizatsiya ---------- */
route('POST', '/api/inventories', (req, b, { u }) => {
  need(u, 'stock');
  const rows = (b.rows || []).filter(r => r.actual !== '' && r.actual != null);
  if (!rows.length) bad('Hech bir atir sanalmagan');
  return tx(() => {
    let dml = 0, dsum = 0; const out = [];
    for (const r of rows) {
      const p = one('SELECT * FROM perfumes WHERE id=?', +r.perfume_id); if (!p) continue;
      const actual = num(r.actual), diff = actual - p.stock_ml;
      run('UPDATE perfumes SET stock_ml=? WHERE id=?', actual, p.id);
      dml += diff; dsum += diff * p.avg_cost;
      out.push({ perfume_id: p.id, name: p.name, system: p.stock_ml, actual, diff, sum: Math.round(diff * p.avg_cost), reason: r.reason || '' });
    }
    run('INSERT INTO inventories(date,user_id,rows,diff_ml,diff_sum,created) VALUES(?,?,?,?,?,?)', today(), u.id, JSON.stringify(out), dml, Math.round(dsum), now());
    log(u, 'Inventarizatsiya', `${out.length} ta atir · farq ${dml} ml`);
    return { ok: true };
  });
});

/* ---------- chiqimlar ---------- */
route('POST', '/api/expenses', (req, b, { u }) => {
  need(u, '*');
  const amount = num(b.amount); if (amount <= 0) bad('Summani kiriting');
  if (b.id) run('UPDATE expenses SET date=?,category=?,amount=?,payment=?,note=? WHERE id=?', b.date || today(), b.category || 'Boshqa', amount, b.payment || 'Naqd', String(b.note || ''), +b.id);
  else run('INSERT INTO expenses(date,category,amount,payment,note,user_id,created) VALUES(?,?,?,?,?,?,?)', b.date || today(), b.category || 'Boshqa', amount, b.payment || 'Naqd', String(b.note || ''), u.id, now());
  log(u, 'Chiqim', `${b.category} · ${fmt(amount)}`);
  return { ok: true };
});
route('POST', '/api/expenses/:id/delete', (req, b, { u, p }) => { need(u, '*'); run('DELETE FROM expenses WHERE id=?', +p.id); log(u, "Chiqim o'chirildi", p.id); return { ok: true }; });

/* ---------- nasiya ---------- */
route('POST', '/api/debts/:id/pay', (req, b, { u, p }) => {
  need(u, 'debts');
  const d = one('SELECT * FROM debts WHERE id=?', +p.id) || bad('Topilmadi');
  const a = Math.min(num(b.amount), d.amount - d.paid); if (a <= 0) bad('Summani kiriting');
  const pays = J(d.payments) || []; pays.push({ at: now(), amount: a, method: b.method || 'Naqd', user: u.name });
  tx(() => {
    run('UPDATE debts SET paid=paid+?, payments=? WHERE id=?', a, JSON.stringify(pays), d.id);
    if (d.paid + a >= d.amount && d.order_id) run('UPDATE orders SET paid=1 WHERE id=?', d.order_id);
  });
  log(u, "Nasiya to'lovi", `${d.name || d.phone} · ${fmt(a)}`);
  return { ok: true };
});
route('POST', '/api/debts', (req, b, { u }) => { // qo'lda nasiya
  need(u, 'debts');
  const ph = phoneNorm(b.phone), amount = num(b.amount); if (amount <= 0 || ph.length !== 12) bad('Telefon va summa shart');
  const cid = upsertCustomer(b.name, ph);
  run('INSERT INTO debts(customer_id,name,phone,amount,paid,due,created) VALUES(?,?,?,?,?,?,?)', cid, String(b.name || ''), ph, amount, 0, b.due || today(), now());
  log(u, 'Nasiya', `${b.name} · ${fmt(amount)}`);
  return { ok: true };
});

/* ---------- mijozlar ---------- */
route('POST', '/api/customers', (req, b, { u }) => {
  need(u, 'customers');
  const ph = phoneNorm(b.phone); if (ph.length !== 12) bad("Telefon noto'g'ri");
  if (b.id) run('UPDATE customers SET name=?, phone=?, note=? WHERE id=?', String(b.name || ''), ph, String(b.note || ''), +b.id);
  else { if (one('SELECT id FROM customers WHERE phone=?', ph)) bad('Bu raqam bazada bor'); run('INSERT INTO customers(name,phone,note,created) VALUES(?,?,?,?)', String(b.name || ''), ph, String(b.note || ''), now()); }
  return { ok: true };
});

/* ---------- smena ---------- */
route('POST', '/api/shifts/open', (req, b, { u }) => {
  need(u, 'pos');
  if (one('SELECT id FROM shifts WHERE closed IS NULL')) bad('Smena allaqachon ochiq');
  run('INSERT INTO shifts(user_id,opened,open_cash) VALUES(?,?,?)', u.id, now(), num(b.cash));
  log(u, 'Smena ochildi', `Kassadagi naqd: ${fmt(num(b.cash))}`);
  return { ok: true };
});
route('POST', '/api/shifts/close', (req, b, { u }) => {
  need(u, 'pos');
  const s = one('SELECT * FROM shifts WHERE closed IS NULL') || bad('Ochiq smena yo\'q');
  const cashIn = one("SELECT COALESCE(SUM(total),0) t FROM orders WHERE channel='shop' AND payment='Naqd' AND created>=?", s.opened).t;
  const cashExp = one("SELECT COALESCE(SUM(amount),0) t FROM expenses WHERE payment LIKE 'Naqd%' AND created>=?", s.opened).t;
  const cashRet = one("SELECT COALESCE(SUM(amount),0) t FROM returns WHERE method='Naqd' AND created>=?", s.opened).t;
  const expected = s.open_cash + cashIn - cashExp - cashRet;
  run('UPDATE shifts SET closed=?, close_cash=?, expected=? WHERE id=?', now(), num(b.cash), expected, s.id);
  const sales = one("SELECT COUNT(*) c, COALESCE(SUM(total),0) t FROM orders WHERE status='done' AND created>=?", s.opened);
  log(u, 'Smena yopildi', `Kutilgan: ${fmt(expected)} · Haqiqiy: ${fmt(num(b.cash))}`);
  tg(`🧾 <b>Smena yopildi</b> — ${htmlEsc(u.name)}\nSotuvlar: ${sales.c} ta · ${fmt(sales.t)} so'm\nKassa: kutilgan ${fmt(expected)}, haqiqiy ${fmt(num(b.cash))}`, 'on_shift');
  return { ok: true, expected };
});

/* ---------- xodimlar ---------- */
route('POST', '/api/users', (req, b, { u }) => {
  const self = b.id && +b.id === u.id;
  if (!self) need(u, '*');
  const login = String(b.login || '').trim().toLowerCase();
  if (!/^[a-z0-9_.-]{3,30}$/.test(login)) bad('Login: 3-30 ta lotin harf/raqam');
  const role = self && u.role !== 'owner' ? u.role : (ROLES[b.role] ? b.role : 'seller');
  if (b.id) {
    if (one('SELECT id FROM users WHERE login=? AND id<>?', login, +b.id)) bad('Bu login band');
    if (+b.id === u.id && u.role === 'owner' && role !== 'owner') bad("O'zingizni egasi rolidan chiqara olmaysiz");
    run('UPDATE users SET name=?,phone=?,login=?,role=?,active=? WHERE id=?', String(b.name || ''), String(b.phone || ''), login, role, self ? 1 : (b.active ? 1 : 0), +b.id);
    if (b.password) { if (String(b.password).length < 6) bad('Parol kamida 6 belgi'); run('UPDATE users SET pass=? WHERE id=?', hashPass(b.password), +b.id); run('DELETE FROM sessions WHERE user_id=? AND token<>?', +b.id, cookies(req).wsid || ''); }
  } else {
    if (one('SELECT id FROM users WHERE login=?', login)) bad('Bu login band');
    if (String(b.password || '').length < 6) bad('Parol kamida 6 belgi');
    run('INSERT INTO users(name,phone,login,pass,role,created) VALUES(?,?,?,?,?,?)', String(b.name || ''), String(b.phone || ''), login, hashPass(b.password), role, now());
  }
  log(u, b.id ? 'Xodim tahrir' : 'Yangi xodim', `${b.name} (${role})`);
  return { ok: true };
});

/* ---------- sozlamalar ---------- */
route('POST', '/api/settings', (req, b, { u }) => {
  need(u, '*');
  const cur = getSettings();
  const s = { ...cur, ...b, shop: { ...cur.shop, ...(b.shop || {}) }, tg: { ...cur.tg, ...(b.tg || {}) } };
  if (b.tg && b.tg.token === '••••') s.tg.token = cur.tg.token;
  s.volumes = [...new Set((s.volumes || []).map(num).filter(v => v > 0))].sort((a, c) => a - c);
  s.box_price = num(s.box_price); s.low_ml = num(s.low_ml, 50);
  saveSettings(s); log(u, 'Sozlamalar', 'saqlandi');
  return { ok: true };
});
route('POST', '/api/tg/test', async (req, b, { u }) => { need(u, '*'); return tg('✅ Wahhid Perfume admin paneli ulandi. Yangi buyurtmalar shu yerga keladi.'); });
route('POST', '/api/tg/chats', async (req, b, { u }) => {
  need(u, '*');
  const token = b.token && b.token !== '••••' ? b.token : getSettings().tg.token; if (!token) bad('Bot tokenini kiriting');
  try {
    const r = await (await fetch(`https://api.telegram.org/bot${token}/getUpdates`)).json();
    if (!r.ok) bad('Token noto\'g\'ri: ' + (r.description || ''));
    const chats = new Map();
    for (const up of r.result) { const c = (up.message || up.channel_post || up.my_chat_member)?.chat; if (c) chats.set(c.id, { id: c.id, title: c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username, type: c.type }); }
    return { chats: [...chats.values()] };
  } catch (e) { if (e instanceof ApiError) throw e; bad('Telegramga ulanib bo\'lmadi'); }
});

/* ---------- eksport (CSV, Excel ochadi) ---------- */
route('GET', '/api/export/sales.csv', (req, b, { u, ctx }) => {
  need(u, 'sales');
  const showCost = can(u, 'cost');
  const rows = all("SELECT * FROM orders WHERE status='done' ORDER BY id DESC");
  const head = ['Chek', 'Sana', 'Kanal', 'Mijoz', 'Telefon', 'Tarkibi', 'ml', "To'lov", 'Summa', ...(showCost ? ['Tannarx', 'Foyda'] : [])];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map(o => { const it = J(o.items) || []; return [o.no, o.created.slice(0, 16).replace('T', ' '), o.channel === 'web' ? 'Sayt' : "Do'kon", o.name, phoneFmt(o.phone),
    it.map(i => `${i.name} ${i.ml}ml×${i.qty}`).join('; '), it.reduce((s, i) => s + i.ml * i.qty, 0), o.payment, o.total, ...(showCost ? [o.cost, o.total - o.cost] : [])].map(q).join(';'); });
  ctx.raw = { type: 'text/csv; charset=utf-8', name: `sotuvlar-${today()}.csv`, body: '﻿' + [head.map(q).join(';'), ...lines].join('\r\n') };
});

/* ---------- zaxira nusxa ---------- */
route('GET', '/api/backup', (req, b, { u, ctx }) => {
  need(u, '*');
  const file = path.join(DATA, `backup-${Date.now()}.db`);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  ctx.raw = { type: 'application/octet-stream', name: `wahhid-${today()}.db`, body: fs.readFileSync(file) };
  fs.unlinkSync(file);
});

/* ===================== SERVER ===================== */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let pn = decodeURIComponent(url.pathname);
  try {
    if (pn.startsWith('/api/')) {
      const r = routes.find(r => r.method === req.method && r.re.test(pn));
      if (!r) return send(res, 404, { error: 'Topilmadi' });
      const u = userOf(req);
      if (!r.opts.public && !u) return send(res, 401, { error: 'Avval tizimga kiring' });
      if (req.method === 'POST' && !r.opts.public) { // CSRF: faqat o'z saytimizdan
        const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return send(res, 403, { error: 'CSRF' });
      }
      const body = req.method === 'POST' ? await readBody(req) : {};
      const ctx = { headers: {}, raw: null };
      const out = await r.fn(req, body, { u, p: r.re.exec(pn).groups || {}, ctx, url });
      if (ctx.raw) { res.writeHead(200, { 'content-type': ctx.raw.type, 'content-disposition': `attachment; filename="${ctx.raw.name}"`, ...ctx.headers }); return res.end(ctx.raw.body); }
      return send(res, 200, out ?? { ok: true }, ctx.headers);
    }
    if (pn === '/admin') { res.writeHead(301, { location: '/admin/' }); return res.end(); }
    if (pn.startsWith('/admin/')) return serveStatic(res, path.join(ROOT, 'admin'), pn.slice(7) || 'index.html');
    if (pn === '/' ) pn = '/index.html';
    if (pn === '/katalog') pn = '/katalog.html';
    return serveStatic(res, path.join(ROOT, 'public'), pn);
  } catch (e) {
    if (e instanceof ApiError) return send(res, e.code, { error: e.message });
    console.error(e); return send(res, 500, { error: 'Server xatosi' });
  }
});

server.listen(PORT, () => console.log(`wahhid perfume → http://localhost:${PORT}   admin → http://localhost:${PORT}/admin/`));
