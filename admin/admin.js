/* wahhid perfume — admin panel (Alem dizayni asosida, server API bilan ishlaydi) */
'use strict';

/* ================= YORDAMCHILAR ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(+n || 0).toLocaleString('ru-RU').replace(/ /g, ' ').replace(/,/g, ' ');
const mln = n => (Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mln' : fmt(n));
const num = v => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const pad = n => String(n).padStart(2, '0');
const dloc = iso => { const d = new Date(iso.length === 10 ? iso + 'T00:00' : iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ddmm = iso => { if (!iso) return '—'; const d = new Date(iso.length === 10 ? iso + 'T00:00' : iso); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`; };
const dt = iso => { if (!iso) return '—'; const d = new Date(iso); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const todayStr = () => dloc(new Date().toISOString());
const phoneFmt = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : (p || '—'); };
const maskPhone = v => { let d = v.replace(/\D/g, ''); if (!d) return ''; if (!d.startsWith('998')) d = '998'.startsWith(d) ? '998' : '998' + d; d = d.slice(0, 12); return '+' + [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean).join(' '); };
const ico = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const GEN = { m: 'Erkak', w: 'Ayol', u: 'Uniseks' };
const ROLE = { owner: 'Egasi', manager: 'Menejer', seller: 'Sotuvchi' };
const ST = { new: ['Yangi', 't-new'], confirmed: ['Tasdiqlandi', 't-blue'], packed: ["Yig'ildi", 't-blue'], shipping: ["Yo'lda", 't-web'], done: ['Yetkazildi', 't-ok'], cancelled: ['Bekor', 't-out'] };
const NEXT = { new: ['confirmed', 'Tasdiqlash'], confirmed: ['packed', "Yig'ildi"], packed: ['shipping', "Yo'lga chiqdi"], shipping: ['done', 'Yetkazildi'] };

let DB = null;
const ui = JSON.parse(sessionStorage.getItem('wui') || '{}');
const saveUi = () => { try { sessionStorage.setItem('wui', JSON.stringify(ui)); } catch {} };
const can = p => DB && (DB.perms.includes('*') || DB.perms.includes(p));
const P = id => DB.perfumes.find(p => p.id === +id);
const U = id => DB.users.find(u => u.id === +id);

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { showLogin(); throw new Error(j.error || 'Avval tizimga kiring'); }
  if (!r.ok) throw new Error(j.error || 'Xato');
  return j;
}
let toastT;
function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2600); }
async function act(fn, okMsg) { try { const r = await fn(); if (okMsg) toast(okMsg); await reload(); return r; } catch (e) { toast(e.message, true); throw e; } }
const formData = el => Object.fromEntries($$('[name]', el).map(i => [i.name, i.type === 'checkbox' ? i.checked : i.type === 'radio' ? undefined : i.value]).filter(([, v]) => v !== undefined)
  .concat($$('input[type=radio]:checked', el).map(i => [i.name, i.value])));

/* davr filtri */
const PERIODS = { today: 'Bugun', 7: 'Oxirgi 7 kun', 30: 'Oxirgi 30 kun', month: 'Shu oy', prev: "O'tgan oy", all: 'Hammasi' };
function periodRange(p) {
  const n = new Date(), s = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (p === 'today') return [s, null];
  if (p === '7') return [new Date(s - 6 * 864e5), null];
  if (p === '30') return [new Date(s - 29 * 864e5), null];
  if (p === 'month') return [new Date(n.getFullYear(), n.getMonth(), 1), null];
  if (p === 'prev') return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 1)];
  return [null, null];
}
const inP = (iso, p) => { const [a, b] = periodRange(p); const d = new Date(iso.length === 10 ? iso + 'T12:00' : iso); return (!a || d >= a) && (!b || d < b); };
const periodSel = (key, def = 'month') => `<select data-ui="${key}" style="width:160px">${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}" ${(ui[key] ?? def) == k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
const seg = (key, opts, def) => `<div class="seg" data-seg="${key}">${opts.map(([k, v]) => `<button data-v="${k}" class="${(ui[key] ?? def) === k ? 'on' : ''}">${v}</button>`).join('')}</div>`;
function bindUi(root, rerender) {
  $$('[data-ui]', root).forEach(el => el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => { ui[el.dataset.ui] = el.value; saveUi(); rerender(el); }));
  $$('[data-seg]', root).forEach(el => el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ui[el.dataset.seg] = b.dataset.v; saveUi(); rerender(); }));
}

/* ================= HISOB-KITOB ================= */
const sales = () => DB.orders.filter(o => o.status === 'done');
const revenue = o => o.total - (o.delivery_price || 0);
const profitOf = o => revenue(o) - (o.cost || 0);
const mlOf = o => o.items.reduce((s, i) => s + i.ml * i.qty, 0);
const lowLimit = p => p.min_ml ?? DB.settings.low_ml;
const lowPerfumes = () => DB.perfumes.filter(p => p.active && p.stock_ml < lowLimit(p)).sort((a, b) => a.stock_ml - b.stock_ml);
const lowBottles = () => DB.bottles.filter(b => b.qty < b.min_qty);
const debtLeft = d => d.amount - d.paid;
const overdue = d => debtLeft(d) > 0 && d.due && d.due < todayStr();
const soldMl30 = id => { const from = Date.now() - 30 * 864e5; return sales().filter(o => new Date(o.created) > from).reduce((s, o) => s + o.items.filter(i => i.perfume_id === id).reduce((a, i) => a + i.ml * i.qty, 0), 0); };
const openShift = () => DB.shifts.find(s => !s.closed);
function returnsIn(per) { return DB.returns.filter(r => inP(r.date, per)); }
function money(per, ch = 'all') {
  const S = sales().filter(o => inP(o.created, per) && (ch === 'all' || o.channel === ch));
  const rets = ch === 'all' ? returnsIn(per) : [];
  const retLoss = rets.reduce((s, r) => s + r.amount - (r.restock ? r.ml * (P(r.perfume_id)?.avg_cost || 0) : 0), 0);
  const rev = S.reduce((s, o) => s + revenue(o), 0) - rets.reduce((s, r) => s + r.amount, 0);
  const prof = S.reduce((s, o) => s + profitOf(o), 0) - retLoss;
  const exp = (DB.expenses || []).filter(e => inP(e.date, per)).reduce((s, e) => s + e.amount, 0);
  return { S, rev, prof, exp, net: prof - exp, ml: S.reduce((s, o) => s + mlOf(o), 0), shop: S.filter(o => o.channel === 'shop').reduce((s, o) => s + revenue(o), 0), web: S.filter(o => o.channel === 'web').reduce((s, o) => s + revenue(o), 0) };
}

/* ================= MODAL ================= */
function modal({ title, body, foot = '', wide }) {
  const w = $('#modal'), b = $('#modalBox');
  b.className = 'modal' + (wide ? ' wide' : '');
  b.innerHTML = `<div class="mh"><h3>${title}</h3><button class="x" data-close>${ico('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}`;
  w.hidden = false;
  w.onclick = e => { if (e.target === w || e.target.closest('[data-close]')) closeModal(); };
  setTimeout(() => $('input:not([readonly]),select,textarea', b)?.focus(), 30);
  return b;
}
const closeModal = () => { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; };
const confirmBox = (title, text, okText = 'Tasdiqlash') => new Promise(res => {
  const m = modal({ title, body: `<div class="pad note" style="font-size:13px">${text}</div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn" id="cOk">${okText}</button>` });
  $('#cOk', m).onclick = () => { closeModal(); res(true); };
  $('#modal').addEventListener('click', function f(e) { if (e.target.closest('[data-close]') || e.target === $('#modal')) { res(false); $('#modal').removeEventListener('click', f); } });
});

/* ================= SAHIFALAR RO'YXATI ================= */
const I = {
  home: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  pos: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M7 20h10M12 16v4M7 9h4"/>',
  sales: '<path d="M6 3h12l-1 18H7L6 3z"/><path d="M9 8h6M9 12h6"/>',
  orders: '<path d="M3 4h2l2.5 11h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  ret: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  perf: '<path d="M10 2h4v3h-4zM8 5h8l1 3v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8l1-3z"/><path d="M7 12h10"/>',
  in: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  btl: '<rect x="8" y="8" width="8" height="13" rx="2"/><path d="M10 8V5h4v3M11 3h2"/>',
  inv: '<path d="M9 4h6v3H9z"/><path d="M7 5H5v16h14V5h-2"/><path d="m9 14 2 2 4-4"/>',
  exp: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  debt: '<path d="M12 21a9 9 0 1 1 9-9"/><path d="M12 7v5l3 2"/><path d="M17 17h4M19 15v4"/>',
  rep: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  cust: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  staff: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
};
const PAGES = [
  { grp: 'Asosiy' },
  { id: '', t: 'Bosh sahifa', i: I.home, perm: 'sales', r: pDash },
  { id: 'kassa', t: 'Kassa (POS)', i: I.pos, perm: 'pos', r: pKassa },
  { grp: 'Savdo' },
  { id: 'sotuvlar', t: 'Sotuvlar', i: I.sales, perm: 'sales', r: pSales },
  { id: 'buyurtmalar', t: 'Onlayn buyurtmalar', i: I.orders, perm: 'orders', r: pOrders, badge: () => DB.orders.filter(o => o.status === 'new').length },
  { id: 'qaytarishlar', t: 'Qaytarishlar', i: I.ret, perm: 'returns', r: pReturns },
  { grp: 'Ombor' },
  { id: 'atirlar', t: 'Atirlar (qoldiq)', i: I.perf, perm: 'stock', r: pPerfumes, badge: () => lowPerfumes().length, red: true },
  { id: 'kirim', t: 'Kirim', i: I.in, perm: 'stock', r: pSupply },
  { id: 'idishlar', t: 'Idishlar va qadoq', i: I.btl, perm: 'stock', r: pBottles, badge: () => lowBottles().length, red: true },
  { id: 'inventarizatsiya', t: 'Inventarizatsiya', i: I.inv, perm: 'stock', r: pInventory },
  { grp: 'Moliya' },
  { id: 'chiqimlar', t: 'Chiqimlar', i: I.exp, perm: '*', r: pExpenses },
  { id: 'nasiya', t: 'Nasiya (qarzlar)', i: I.debt, perm: 'debts', r: pDebts, badge: () => DB.debts.filter(overdue).length, red: true },
  { id: 'hisobotlar', t: 'Hisobotlar', i: I.rep, perm: '*', r: pReports },
  { grp: 'Mijozlar' },
  { id: 'mijozlar', t: 'Mijozlar bazasi', i: I.cust, perm: 'customers', r: pCustomers },
  { grp: 'Tizim' },
  { id: 'xodimlar', t: 'Xodimlar', i: I.staff, perm: 'staff', r: pStaff },
  { id: 'sozlamalar', t: 'Sozlamalar', i: I.set, perm: '*', r: pSettings },
];
const pageId = () => location.hash.replace(/^#\/?/, '').split('?')[0];

function renderNav() {
  const cur = pageId();
  let html = '', grp = null;
  for (const p of PAGES) {
    if (p.grp) { grp = p.grp; continue; }
    if (!(can(p.perm) || (p.perm === 'staff'))) continue;
    if (grp) { html += `<div class="grp">${grp}</div>`; grp = null; }
    const b = p.badge?.();
    html += `<a class="item ${p.id === cur ? 'active' : ''}" href="#/${p.id}"><svg viewBox="0 0 24 24">${p.i}</svg>${p.t}${b ? `<span class="badge ${p.red ? 'red' : ''}">${b}</span>` : ''}</a>`;
  }
  $('#nav').innerHTML = html;
  const nw = DB.orders.filter(o => o.status === 'new').length;
  $('#bell .dot').hidden = !nw;
  const sh = openShift();
  $('#shiftPill').innerHTML = `<span class="sw" style="border-radius:50%;background:${sh ? 'var(--green)' : 'var(--amber)'}"></span>${sh ? `Smena ochiq · ${dt(sh.opened).split(' · ')[1]}` : 'Smena yopiq'}`;
  $('#newSale').hidden = !can('pos');
}
function render() {
  if (!DB) return;
  renderNav();
  let p = PAGES.find(x => x.id === pageId() && x.r);
  if (!p || !(can(p.perm) || p.perm === 'staff')) p = PAGES.find(x => x.r && can(x.perm));
  document.title = p.t + ' · wahhid perfume admin';
  const c = $('#content');
  c.innerHTML = '';
  p.r(c);
  document.body.classList.remove('nav-on');
}
async function reload() { DB = await api('/api/db'); render(); }

/* ================= 1. BOSH SAHIFA ================= */
function pDash(c) {
  const per = ui.dPer ?? 'month', ch = ui.dCh ?? 'all', showCost = can('cost');
  const m = money(per, ch);
  const pays = {}; m.S.forEach(o => pays[o.payment] = (pays[o.payment] || 0) + o.total);
  const payTotal = Object.values(pays).reduce((a, b) => a + b, 0) || 1;
  const shopPct = m.rev ? Math.round(m.shop / (m.shop + m.web || 1) * 100) : 0;
  // 14 kunlik grafik
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * 864e5); return dloc(d.toISOString()); });
  const byDay = days.map(d => { const S = sales().filter(o => dloc(o.created) === d); return { d, s: S.filter(o => o.channel === 'shop').reduce((a, o) => a + revenue(o), 0), w: S.filter(o => o.channel === 'web').reduce((a, o) => a + revenue(o), 0) }; });
  const max = Math.max(...byDay.map(x => x.s + x.w), 1);
  const newO = DB.orders.filter(o => o.status === 'new');
  const od = DB.debts.filter(overdue);
  const alerts = [
    ...lowPerfumes().slice(0, 2).map(p => [`#/atirlar`, 'r', `${p.name} tugayapti`, `${fmt(p.stock_ml)} ml qoldi`]),
    newO.length ? ['#/buyurtmalar', 'a', `${newO.length} ta yangi onlayn buyurtma`, 'Tasdiqlash kutilmoqda'] : null,
    od.length ? ['#/nasiya', 'a', `Nasiya: ${fmt(od.reduce((s, d) => s + debtLeft(d), 0))} so'm`, `${od.length} ta mijozning to'lov muddati o'tdi`] : null,
    ...lowBottles().slice(0, 2).map(b => ['#/idishlar', 'a', `${b.name}: ${b.qty} dona qoldi`, 'Idishlar tugayapti']),
  ].filter(Boolean);
  // eng foydali
  const per2 = {}; m.S.forEach(o => o.items.forEach(i => { const k = i.perfume_id; per2[k] = per2[k] || { name: i.name, ml: 0, rev: 0, prof: 0 }; per2[k].ml += i.ml * i.qty; per2[k].rev += i.price * i.qty; per2[k].prof += i.price * i.qty - (i.cost || 0); }));
  const top = Object.values(per2).sort((a, b) => (showCost ? b.prof - a.prof : b.rev - a.rev)).slice(0, 4);
  const stockMl = DB.perfumes.reduce((s, p) => s + Math.max(0, p.stock_ml), 0), stockVal = DB.perfumes.reduce((s, p) => s + Math.max(0, p.stock_ml) * (p.avg_cost || 0), 0);

  c.innerHTML = `
  <div class="head"><div><h1>Bosh sahifa</h1><p>Do'kon va sayt savdosi bitta hisobda · ${PERIODS[per].toLowerCase()}</p></div>
    <div class="acts">${periodSel('dPer')}${seg('dCh', [['all', 'Hammasi'], ['shop', '<i class="sw" style="background:var(--shop)"></i>Do\'kon'], ['web', '<i class="sw" style="background:var(--web)"></i>Sayt']], 'all')}</div></div>
  <div class="grid g6">
    <div class="card kpi"><div class="l">Tushum (sotuvlar)</div><div class="v">${fmt(m.rev)}<small>so'm</small></div><div class="split"><i style="width:${shopPct}%;background:var(--shop)"></i><i style="width:${100 - shopPct}%;background:var(--web)"></i></div><div class="f"><span>Do'kon ${mln(m.shop)}</span><span>Sayt ${mln(m.web)}</span></div></div>
    ${showCost ? `<div class="card kpi"><div class="l">Foyda (savdodan)</div><div class="v">${fmt(m.prof)}<small>so'm</small></div><div class="f" style="margin-top:12px">Sotuv − atir tannarxi − idish</div></div>` : ''}
    ${can('*') ? `<div class="card kpi"><div class="l">Chiqimlar</div><div class="v">${fmt(m.exp)}<small>so'm</small></div><div class="f" style="margin-top:12px">Ijara, maosh, xo'jalik</div></div>
    <div class="card kpi dark"><div class="l">Sof foyda</div><div class="v">${fmt(m.net)}<small>so'm</small></div><div class="f" style="margin-top:12px">Foyda − chiqimlar</div></div>` : ''}
    <div class="card kpi"><div class="l">To'lov turlari</div><div class="v">${m.S.length}<small>ta sotuv</small></div><div class="split">${Object.entries(pays).map(([k, v], i) => `<i style="width:${v / payTotal * 100}%;background:${['#3a3a3a', '#8c8c8c', '#c9c3b9', '#b08d57', '#e9dcc6'][i % 5]}"></i>`).join('')}</div><div class="f">${Object.entries(pays).slice(0, 3).map(([k, v]) => `<span>${k} ${mln(v)}</span>`).join('')}</div></div>
    <div class="card kpi"><div class="l">Sotilgan atir</div><div class="v">${fmt(m.ml)}<small>ml</small></div><div class="f" style="margin-top:12px">${m.S.length} ta sotuv · o'rtacha ${m.S.length ? (m.ml / m.S.length).toFixed(1).replace('.', ',') : 0} ml</div></div>
  </div>
  <div class="grid g-main">
    <div class="card"><div class="ch"><h3>Kunlik savdo</h3><span class="s">so'm · oxirgi 14 kun</span><div class="legend"><span><i class="sw" style="background:var(--shop)"></i>Do'kon</span><span><i class="sw" style="background:var(--web)"></i>Sayt</span></div></div>
      <div class="bar-chart">${byDay.map(x => `<div class="c" data-t="${ddmm(x.d)} · ${fmt(x.s + x.w)}"><i class="s" style="height:${x.s / max * 100}%"></i><i class="w" style="height:${x.w / max * 100}%"></i></div>`).join('')}</div>
      <div class="chart-x"><span>${ddmm(days[0])}</span><span>${ddmm(days[5])}</span><span>${ddmm(days[10])}</span><span style="color:var(--gold);font-weight:700">${ddmm(days[13])} · bugun</span></div></div>
    <div class="card"><div class="ch"><h3>Kanallar va to'lov</h3></div><div class="mini">
      <div style="display:flex;align-items:center;gap:18px"><div class="donut" style="background:conic-gradient(var(--shop) 0 ${shopPct}%,var(--web) ${shopPct}% 100%)"><div><b>${m.S.length}</b><small>sotuv</small></div></div>
        <div style="flex:1;display:grid;gap:8px"><div class="mrow"><i class="sw" style="background:var(--shop)"></i><span class="k">Do'kon</span><span class="vv">${shopPct}%</span></div><div class="mrow"><i class="sw" style="background:var(--web)"></i><span class="k">Sayt</span><span class="vv">${100 - shopPct}%</span></div></div></div>
      <div class="hr"></div>
      ${Object.entries(pays).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="mrow"><span class="k">${esc(k)}</span><span class="vv">${fmt(v)}</span></div>`).join('') || '<div class="mut">Sotuvlar yo\'q</div>'}
    </div></div>
    <div class="card"><div class="ch"><h3>Diqqat talab qiladi</h3></div><div class="mini" style="gap:9px">
      ${alerts.map(([h, k, b, t]) => `<a class="alert ${k}" href="${h}"><div><b>${esc(b)}</b>${esc(t)}</div></a>`).join('') || '<div class="alert g"><div><b>Hammasi joyida ✓</b>Diqqat talab qiladigan narsa yo\'q</div></div>'}
    </div></div>
  </div>
  <div class="grid g-main">
    <div class="card"><div class="ch"><h3>Oxirgi sotuvlar</h3><span class="s">${sales().filter(o => inP(o.created, 'today')).length} ta bugun</span><a class="link" href="#/sotuvlar">Hammasini ko'rish →</a></div>
      ${salesTable(sales().slice(0, 6), { compact: true })}</div>
    ${can('stock') ? `<div class="card"><div class="ch"><h3>Kam qolgan atirlar</h3><a class="link" href="#/atirlar">Ombor →</a></div><div class="pad">
      ${lowPerfumes().slice(0, 4).map(p => { const v = soldMl30(p.id) / 30; return `<div class="st"><div class="t"><b>${esc(p.name)}</b><span>${fmt(p.stock_ml)} ml</span></div><div class="bar"><i style="width:${Math.min(100, p.stock_ml / lowLimit(p) * 100)}%;background:${p.stock_ml < lowLimit(p) / 2 ? '#c4553c' : '#d39a3a'}"></i></div><div class="m"><span>${v ? '~' + Math.floor(p.stock_ml / v) + ' kunga yetadi' : 'sotuv yo\'q'}</span><span>1 ml ≈ ${fmt(p.avg_cost)}</span></div></div>`; }).join('') || '<div class="mut" style="padding:10px 0">Barcha atirlar yetarli ✓</div>'}
    </div></div>` : ''}
    <div class="card"><div class="ch"><h3>${showCost ? 'Eng foydali atirlar' : 'Eng ko\'p sotilgan'}</h3><span class="s">${PERIODS[per].toLowerCase()}</span></div><div class="pad">
      ${top.map((t, i) => `<div class="rank"><span class="no">${i + 1}</span><div class="nm"><b>${esc(t.name)}</b><div class="p">${fmt(t.ml)} ml sotildi</div></div><span class="pos">${mln(showCost ? t.prof : t.rev)}</span></div>`).join('') || '<div class="mut">—</div>'}
      ${showCost ? `<div class="hr" style="margin:8px 0 10px"></div><div class="mrow"><span class="k">Ombordagi atir</span><span class="vv">${fmt(stockMl)} ml</span></div><div class="mrow" style="margin-top:8px"><span class="k">Ombor qiymati (tannarx)</span><span class="vv">${fmt(stockVal)}</span></div>` : ''}
    </div></div>
  </div>`;
  bindUi(c, render);
  bindOrderRows(c);
}

/* umumiy sotuvlar jadvali */
function salesTable(list, { compact } = {}) {
  const showCost = can('cost');
  if (!list.length) return `<div class="tbl"><table><tbody><tr class="empty-row"><td>Sotuvlar yo'q</td></tr></tbody></table></div>`;
  return `<div class="tbl"><table><thead><tr><th>${compact ? 'Atir' : 'Chek №'}</th>${compact ? '' : '<th>Sana / vaqt</th><th>Atir</th><th class="num">ml</th>'}<th>Mijoz</th><th>Kanal / to'lov</th><th class="num">Summa</th>${showCost ? '<th class="num">Foyda</th>' : ''}${compact ? '' : '<th>Sotuvchi</th>'}</tr></thead><tbody>
  ${list.map(o => {
    const its = o.items.map(i => `${esc(i.name)}${o.items.length > 1 ? ` ${i.ml}ml` : ''}`).join(', ');
    const ret = DB.returns.some(r => r.order_id === o.id);
    return `<tr class="click" data-order="${o.id}">${compact ? `<td><b>${its}</b><div class="p">${o.items.map(i => i.ml + ' ml').join(', ')} · ${dt(o.created).split(' · ')[1]}</div></td>` : `<td><b>${o.no}</b></td><td>${dt(o.created)}</td><td>${its}${ret ? ' <span class="tag t-out">qaytarish</span>' : ''}</td><td class="num">${fmt(mlOf(o))}</td>`}
    <td>${o.name ? esc(o.name) : '<span class="mut">—</span>'}<div class="p">${o.phone ? phoneFmt(o.phone) : ''}</div></td>
    <td><span class="tag ${o.channel === 'web' ? 't-web' : 't-shop'}">${o.channel === 'web' ? 'Sayt' : "Do'kon"}</span> <span class="mut">${esc(o.payment)}</span></td>
    <td class="num">${fmt(o.total)}</td>${showCost ? `<td class="num pos">+${fmt(profitOf(o))}</td>` : ''}${compact ? '' : `<td>${o.user_id ? esc(U(o.user_id)?.name || '—') : '—'}</td>`}</tr>`;
  }).join('')}</tbody></table></div>`;
}
function bindOrderRows(root) { root.addEventListener('click', e => { const r = e.target.closest('[data-order]'); if (r && !e.target.closest('button,a')) showOrder(+r.dataset.order); }); }

/* buyurtma tafsiloti */
function showOrder(id) {
  const o = DB.orders.find(x => x.id === id); if (!o) return;
  const showCost = can('cost'), d = DB.settings.delivery.find(x => x.id === o.delivery);
  const nx = NEXT[o.status];
  const m = modal({ title: `${o.no} · <span class="tag ${ST[o.status][1]}">${ST[o.status][0]}</span>`, wide: true, body: `
    <div class="grid g2" style="padding:0 20px;gap:18px">
      <div><div class="tbl"><table><thead><tr><th>Atir</th><th class="num">ml</th><th class="num">Soni</th><th class="num">Narx</th>${showCost ? '<th class="num">Tannarx</th>' : ''}</tr></thead><tbody>
        ${o.items.map(i => `<tr><td><b>${esc(i.name)}</b><div class="p">${esc(i.brand || '')}${i.bottle ? ' · ' + esc(i.bottle) : ''}${i.box ? " · sovg'a qutisi" : ''}</div></td><td class="num">${i.ml}</td><td class="num">${i.qty}</td><td class="num">${fmt(i.price * i.qty)}</td>${showCost ? `<td class="num">${i.cost ? fmt(i.cost) : '—'}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>
      <div class="mini" style="padding:12px 0">
        <div class="mrow"><span class="k">Mahsulotlar</span><span class="vv">${fmt(o.subtotal)}</span></div>
        ${o.discount ? `<div class="mrow"><span class="k">Chegirma</span><span class="vv neg">−${fmt(o.discount)}</span></div>` : ''}
        ${o.channel === 'web' ? `<div class="mrow"><span class="k">Yetkazish (${esc(d?.name || o.delivery)})</span><span class="vv">${fmt(o.delivery_price)}</span></div>` : ''}
        <div class="mrow big"><span class="k">Jami</span><span class="vv">${fmt(o.total)} so'm</span></div>
        ${showCost && o.cost ? `<div class="mrow"><span class="k">Foyda</span><span class="vv pos">+${fmt(profitOf(o))}</span></div>` : ''}
      </div></div>
      <div class="form" style="padding:0;grid-template-columns:1fr 1fr" id="oForm">
        <label>Mijoz<input name="name" value="${esc(o.name)}"></label>
        <label>Telefon<input name="phone" value="${esc(phoneFmt(o.phone))}"></label>
        ${o.channel === 'web' ? `<label class="full">Manzil<textarea name="address">${esc(o.address)}</textarea></label>` : ''}
        <label>To'lov turi<input name="payment" value="${esc(o.payment)}"></label>
        <label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="paid" ${o.paid ? 'checked' : ''}>To'langan</label>
        <label class="full">Izoh<textarea name="note">${esc(o.note || '')}</textarea></label>
        <div class="full note">Yaratildi: ${dt(o.created)} · ${o.channel === 'web' ? 'Sayt orqali' : "Do'konda, sotuvchi: " + esc(U(o.user_id)?.name || '—')}${o.phone ? ` · <a class="link" href="tel:+${o.phone}">Qo'ng'iroq</a> · <a class="link" target="_blank" href="https://t.me/+${o.phone}">Telegram</a>` : ''}</div>
      </div>
    </div>`,
    foot: `${o.status !== 'cancelled' && o.status !== 'done' && can('orders') ? `<button class="btn ghost red-t" id="oCancel" style="color:var(--red)">Bekor qilish</button>` : ''}
      <button class="btn ghost" id="oPrint">Chek chop etish</button>
      ${can('orders') ? `<button class="btn ghost" id="oSave">Saqlash</button>` : ''}
      ${nx && can('orders') ? `<button class="btn gold" id="oNext">${nx[1]} →</button>` : ''}` });
  $('#oSave', m)?.addEventListener('click', () => act(() => api(`/api/orders/${o.id}`, formData($('#oForm', m))), 'Saqlandi').then(closeModal));
  $('#oNext', m)?.addEventListener('click', () => act(() => api(`/api/orders/${o.id}/status`, { status: nx[0] }), `${o.no}: ${ST[nx[0]][0]}`).then(closeModal));
  $('#oCancel', m)?.addEventListener('click', async () => { if (await confirmBox('Buyurtmani bekor qilish', `${o.no} bekor qilinadi. Ombordan chiqarilgan atir qaytariladi.`, 'Bekor qilish')) act(() => api(`/api/orders/${o.id}/status`, { status: 'cancelled' }), 'Bekor qilindi'); });
  $('#oPrint', m).onclick = () => printReceipt(o);
}
function printReceipt(o) {
  const S = DB.settings.shop;
  $('#print').innerHTML = `<h2>${esc(S.name)}</h2><div style="text-align:center">${esc(S.address)}<br>${esc(S.phone)}</div><hr>
    <div class="r"><span>Chek</span><span>${o.no}</span></div><div class="r"><span>Sana</span><span>${dt(o.created)}</span></div><hr>
    ${o.items.map(i => `<div>${esc(i.name)}</div><div class="r"><span>${i.ml} ml × ${i.qty}${i.box ? ' +quti' : ''}</span><span>${fmt(i.price * i.qty)}</span></div>`).join('')}<hr>
    ${o.discount ? `<div class="r"><span>Chegirma</span><span>-${fmt(o.discount)}</span></div>` : ''}${o.delivery_price ? `<div class="r"><span>Yetkazish</span><span>${fmt(o.delivery_price)}</span></div>` : ''}
    <div class="r" style="font-weight:700;font-size:14px"><span>JAMI</span><span>${fmt(o.total)} so'm</span></div><div class="r"><span>To'lov</span><span>${esc(o.payment)}</span></div><hr><div style="text-align:center">Xaridingiz uchun rahmat!<br>@${esc(S.instagram)}</div>`;
  window.print();
}

/* ================= 2. KASSA (POS) ================= */
const pos = ui.pos || (ui.pos = { q: '', g: 'all', sel: null, ml: null, cml: '', bottle: null, box: false, cart: [], phone: '', name: '', disc: '', dtype: "so'm", pay: 'Naqd', due: '', prepaid: '' });
function posPrice(p, ml) {
  if (p.prices[ml] != null) return p.prices[ml];
  const vs = Object.keys(p.prices).map(Number).sort((a, b) => a - b); if (!vs.length) return 0;
  const base = vs.find(v => v >= ml) || vs[vs.length - 1];
  return Math.round(p.prices[base] / base * ml / 1000) * 1000;
}
function pKassa(c) {
  const S = DB.settings, sh = openShift();
  const list = DB.perfumes.filter(p => p.active && (pos.g === 'all' || p.gender === pos.g) && (!pos.q || (p.name + ' ' + p.brand).toLowerCase().includes(pos.q.toLowerCase())));
  if (!pos.sel || !P(pos.sel)) pos.sel = list[0]?.id;
  const p = P(pos.sel);
  const vols = S.volumes;
  if (pos.ml == null) pos.ml = vols[0];
  const ml = pos.cml ? num(pos.cml) : pos.ml;
  const flak = DB.bottles.filter(b => b.kind === 'Flakon').sort((a, b) => a.volume - b.volume);
  const autoB = flak.find(b => b.volume >= ml);
  const unit = p ? posPrice(p, ml) + (pos.box ? S.box_price : 0) : 0;
  const sub = pos.cart.reduce((s, i) => s + i.price * i.qty, 0);
  let disc = num(pos.disc); if (pos.dtype === '%') disc = Math.round(sub * Math.min(disc, 100) / 100); disc = Math.min(disc, sub);
  const ph = pos.phone.replace(/\D/g, ''), cust = ph.length === 12 ? DB.customers.find(x => x.phone === ph) : null;
  const cs = cust ? DB.orders.filter(o => o.customer_id === cust.id && o.status === 'done') : [];
  const cashNow = sh ? sh.open_cash + sales().filter(o => o.channel === 'shop' && o.payment === 'Naqd' && o.created >= sh.opened).reduce((s, o) => s + o.total, 0) - (DB.expenses || []).filter(e => e.payment?.startsWith('Naqd') && e.created >= sh.opened).reduce((s, e) => s + e.amount, 0) - DB.returns.filter(r => r.method === 'Naqd' && r.created >= sh.opened).reduce((s, r) => s + r.amount, 0) : 0;
  const payOpts = Object.keys(S.payments).filter(k => S.payments[k]);

  c.innerHTML = `
  <div class="head"><div><h1>Kassa (POS)</h1><p>Do'kondagi sotuv · ${sh ? `Smena #${sh.id} · ochilgan ${dt(sh.opened)} · ${esc(U(sh.user_id)?.name || '')}` : 'smena yopiq'}</p></div>
    <div class="acts">${sh ? `<span class="pill">Kassadagi naqd: <b style="color:var(--ink)">${fmt(cashNow)}</b></span><button class="btn ghost" id="shClose">Smenani yopish</button>` : `<button class="btn gold" id="shOpen">Smenani ochish</button>`}</div></div>
  <div class="grid g-pos">
    <div class="grid">
      <div class="card">
        <div class="filters"><label class="search"><svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="posQ" placeholder="Atir nomi yoki brend…" value="${esc(pos.q)}"></label>
          <div class="seg" id="posG">${[['all', 'Hammasi'], ['m', 'Erkak'], ['w', 'Ayol'], ['u', 'Uniseks']].map(([k, v]) => `<button data-v="${k}" class="${pos.g === k ? 'on' : ''}">${v}</button>`).join('')}</div></div>
        <div class="pos-grid" style="padding-top:14px" id="posGrid">
          ${list.map(x => `<button class="pcard ${x.id === pos.sel ? 'on' : ''} ${x.stock_ml <= 0 ? 'out' : ''}" data-id="${x.id}"><b><i class="c" style="background:${x.color}"></i>${esc(x.name)}</b><span class="p">${esc(x.brand)} · ${fmt(x.stock_ml)} ml qoldi</span><span class="pos">${fmt(x.prices[vols[0]] || 0)} / ${vols[0]} ml</span></button>`).join('') || '<div class="mut">Topilmadi</div>'}
        </div>
      </div>
      ${p ? `<div class="card">
        <div class="ch"><h3>${esc(p.name)}</h3><span class="s">${esc(p.brand)} · omborda ${fmt(p.stock_ml)} ml</span></div>
        <div class="sect"><h4>Hajm (ml)</h4><div class="chips" id="posVol">${vols.map(v => `<button data-v="${v}" class="${!pos.cml && pos.ml === v ? 'on' : ''}" ${v > p.stock_ml ? 'disabled' : ''}>${v}<small style="font-weight:400;font-size:11px;margin-left:6px;opacity:.6">${fmt(p.prices[v] || posPrice(p, v))}</small></button>`).join('')}
          <input id="posCml" placeholder="Boshqa…" value="${esc(pos.cml)}" style="width:100px;height:40px"></div></div>
        <div class="sect"><h4>Idish / flakon</h4><div class="chips" id="posBtl">
          <button data-v="" class="${pos.bottle == null ? 'on' : ''}">Avto${autoB ? ` (${esc(autoB.name)})` : ''}</button>
          ${flak.filter(b => b.volume >= ml).map(b => `<button data-v="${b.id}" class="${pos.bottle === b.id ? 'on' : ''}" ${b.qty <= 0 ? 'disabled' : ''}>${esc(b.name)}</button>`).join('')}
          <button data-v="0" class="${pos.bottle === 0 ? 'on' : ''}">Idishsiz</button>
          <button id="posBox" class="${pos.box ? 'on' : ''}">Quti +${fmt(S.box_price)}</button></div></div>
        <div class="sect"><div class="form-acts" style="justify-content:flex-start"><button class="btn" id="posAdd" ${!ml || ml > p.stock_ml ? 'disabled' : ''}>Savatga qo'shish · ${fmt(unit)}</button></div></div>
      </div>` : ''}
    </div>
    <div class="card">
      <div class="ch"><h3>Savat</h3><span class="s">${pos.cart.length} ta</span>${pos.cart.length ? '<button class="link" id="posClear">Tozalash</button>' : ''}</div>
      <div class="sect">
        <div class="form" style="padding:0;grid-template-columns:1fr 1fr"><label>Mijoz telefoni<input id="posPhone" placeholder="+998 __ ___ __ __" value="${esc(pos.phone)}" inputmode="tel"></label><label>Ismi<input id="posName" value="${esc(cust?.name || pos.name)}" placeholder="ixtiyoriy"></label></div>
        ${cust ? `<div class="cust-box"><b>${esc(cust.name || 'Mijoz')}</b> · ${cs.length} ta xarid · jami ${fmt(cs.reduce((s, o) => s + o.total, 0))} so'm${DB.debts.some(d => d.customer_id === cust.id && debtLeft(d) > 0) ? ' · <b style="color:var(--red)">nasiyasi bor</b>' : ''}</div>` : ''}
        ${pos.cart.map((i, k) => `<div class="cart-item"><div class="nm"><b>${esc(i.name)}</b><div class="p">${i.ml} ml${i.bottleName ? ' · ' + esc(i.bottleName) : ''}${i.box ? ' · quti' : ''}${i.qty > 1 ? ` · ×${i.qty}` : ''}</div></div><span class="num">${fmt(i.price * i.qty)}</span><button class="rm" data-rm="${k}">${ico('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>`).join('') || '<div class="note" style="padding:14px 0">Savat bo\'sh — chapdan atir tanlang</div>'}
        <label>Chegirma<div style="display:flex;gap:8px"><input id="posDisc" value="${esc(pos.disc)}" placeholder="0"><select id="posDt" style="width:90px"><option ${pos.dtype === "so'm" ? 'selected' : ''}>so'm</option><option ${pos.dtype === '%' ? 'selected' : ''}>%</option></select></div></label>
        <h4>To'lov turi</h4>
        <div class="radios" id="posPay">${payOpts.map(k => `<label><input type="radio" name="pay" value="${k}" ${pos.pay === k ? 'checked' : ''}>${k}</label>`).join('')}</div>
        ${pos.pay === 'Nasiya' ? `<div class="form" style="padding:0;grid-template-columns:1fr 1fr"><label>To'lov muddati<input type="date" id="posDue" value="${esc(pos.due || dloc(new Date(Date.now() + 14 * 864e5).toISOString()))}"></label><label>Oldindan to'lov<input id="posPre" value="${esc(pos.prepaid)}" placeholder="0"></label></div>` : ''}
        <div class="hr"></div>
        <div class="mrow"><span class="k">Oraliq jami</span><span class="vv">${fmt(sub)}</span></div>
        ${disc ? `<div class="mrow"><span class="k">Chegirma</span><span class="vv neg">−${fmt(disc)}</span></div>` : ''}
        <div class="mrow big"><span class="k">Jami</span><span class="vv">${fmt(sub - disc)} so'm</span></div>
        <button class="btn gold lg" id="posSell" ${pos.cart.length ? '' : 'disabled'}>Sotish</button>
        ${!sh ? '<div class="note">Eslatma: smena ochilmagan — naqd kassa hisobi yuritilmaydi.</div>' : ''}
      </div>
    </div>
  </div>`;
  const re = () => { saveUi(); render(); };
  $('#posQ').oninput = e => { pos.q = e.target.value; const pos0 = e.target.selectionStart; re(); const n = $('#posQ'); n.focus(); n.setSelectionRange(pos0, pos0); };
  $('#posG').onclick = e => { const b = e.target.closest('button'); if (b) { pos.g = b.dataset.v; re(); } };
  $('#posGrid').onclick = e => { const b = e.target.closest('.pcard'); if (b) { pos.sel = +b.dataset.id; pos.cml = ''; pos.bottle = null; pos.box = false; re(); } };
  $('#posVol')?.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { pos.ml = +b.dataset.v; pos.cml = ''; pos.bottle = null; re(); } });
  $('#posCml')?.addEventListener('change', e => { pos.cml = e.target.value; pos.bottle = null; re(); });
  $('#posBtl')?.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'posBox') pos.box = !pos.box; else pos.bottle = b.dataset.v === '' ? null : +b.dataset.v; re(); });
  $('#posAdd')?.addEventListener('click', () => {
    const bt = pos.bottle === 0 ? null : pos.bottle ? DB.bottles.find(b => b.id === pos.bottle) : autoB;
    const ex = pos.cart.find(i => i.perfume_id === p.id && i.ml === ml && i.box === pos.box && i.bottle_id === (pos.bottle ?? null));
    if (ex) ex.qty++; else pos.cart.push({ perfume_id: p.id, name: p.name, ml, qty: 1, box: pos.box, bottle_id: pos.bottle ?? null, bottleName: bt?.name || '', price: unit });
    re();
  });
  $$('[data-rm]', c).forEach(b => b.onclick = () => { pos.cart.splice(+b.dataset.rm, 1); re(); });
  $('#posClear')?.addEventListener('click', () => { pos.cart = []; pos.disc = ''; re(); });
  $('#posPhone').oninput = e => { e.target.value = maskPhone(e.target.value); pos.phone = e.target.value; saveUi(); if (pos.phone.replace(/\D/g, '').length === 12 || !pos.phone) re(), $('#posPhone').focus(); };
  $('#posName').oninput = e => { pos.name = e.target.value; saveUi(); };
  $('#posDisc').onchange = e => { pos.disc = e.target.value; re(); };
  $('#posDt').onchange = e => { pos.dtype = e.target.value; re(); };
  $('#posPay').onchange = e => { pos.pay = e.target.value; re(); };
  $('#posDue')?.addEventListener('change', e => { pos.due = e.target.value; saveUi(); });
  $('#posPre')?.addEventListener('change', e => { pos.prepaid = e.target.value; saveUi(); });
  $('#posSell').onclick = async () => {
    const r = await act(() => api('/api/sales', { items: pos.cart.map(i => ({ perfume_id: i.perfume_id, ml: i.ml, qty: i.qty, box: i.box, bottle_id: i.bottle_id })), phone: pos.phone, name: pos.name, discount: pos.disc, discount_type: pos.dtype, payment: pos.pay, due: pos.due, prepaid: pos.prepaid }));
    const o = DB.orders.find(x => x.id === r.order.id);
    Object.assign(pos, { cart: [], phone: '', name: '', disc: '', prepaid: '', due: '' }); saveUi(); render();
    const m = modal({ title: 'Sotuv yakunlandi ✓', body: `<div class="pad" style="text-align:center;padding:10px 20px 20px"><div class="serif" style="font-size:34px">${fmt(r.order.total)} so'm</div><div class="mut">Chek ${r.order.no}</div></div>`, foot: `<button class="btn ghost" id="rPrint">Chek chop etish</button><button class="btn" data-close>Yangi sotuv</button>` });
    $('#rPrint', m).onclick = () => o && printReceipt(o);
  };
  $('#shOpen')?.addEventListener('click', () => {
    const m = modal({ title: 'Smenani ochish', body: `<div class="form"><label class="full">Kassadagi naqd pul, so'm<input id="shCash" inputmode="numeric" placeholder="0"></label></div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="shGo">Ochish</button>` });
    $('#shGo', m).onclick = () => act(() => api('/api/shifts/open', { cash: $('#shCash', m).value }), 'Smena ochildi').then(closeModal);
  });
  $('#shClose')?.addEventListener('click', () => {
    const m = modal({ title: 'Smenani yopish', body: `<div class="mini"><div class="mrow big"><span class="k">Kutilayotgan naqd</span><span class="vv">${fmt(cashNow)}</span></div><div class="note">Ochilishdagi naqd + naqd sotuvlar − naqd chiqimlar − naqd qaytarishlar</div></div><div class="form"><label class="full">Kassada haqiqatda sanaldi, so'm<input id="shCash" inputmode="numeric" value="${Math.round(cashNow)}"></label></div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn" id="shGo">Yopish</button>` });
    $('#shGo', m).onclick = () => act(() => api('/api/shifts/close', { cash: $('#shCash', m).value }), 'Smena yopildi').then(closeModal);
  });
}

/* ================= 3. SOTUVLAR ================= */
function pSales(c) {
  const per = ui.sPer ?? 'month', ch = ui.sCh ?? 'all', pay = ui.sPay ?? '', usr = ui.sUsr ?? '', q = (ui.sQ ?? '').toLowerCase();
  const list = sales().filter(o => inP(o.created, per) && (ch === 'all' || o.channel === ch) && (!pay || o.payment === pay) && (!usr || String(o.user_id) === usr)
    && (!q || (o.no + o.name + o.phone + o.items.map(i => i.name).join()).toLowerCase().includes(q)));
  const showCost = can('cost');
  const tot = list.reduce((s, o) => s + o.total, 0), cost = list.reduce((s, o) => s + (o.cost || 0), 0), prof = list.reduce((s, o) => s + profitOf(o), 0);
  const pays = [...new Set(sales().map(o => o.payment))];
  c.innerHTML = `
  <div class="head"><div><h1>Sotuvlar</h1><p>Do'kon va sayt sotuvlari · ${list.length} ta</p></div><div class="acts"><a class="btn ghost" href="/api/export/sales.csv">Excelga eksport</a></div></div>
  <div class="card">
    <div class="filters">${periodSel('sPer')}${seg('sCh', [['all', 'Hammasi'], ['shop', '<i class="sw" style="background:var(--shop)"></i>Do\'kon'], ['web', '<i class="sw" style="background:var(--web)"></i>Sayt']], 'all')}
      <select data-ui="sPay" style="width:150px"><option value="">To'lov: hammasi</option>${pays.map(p => `<option ${pay === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <select data-ui="sUsr" style="width:160px"><option value="">Sotuvchi: hammasi</option>${DB.users.map(u => `<option value="${u.id}" ${usr == u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
      <label class="search"><input data-ui="sQ" placeholder="Chek, mijoz, atir…" value="${esc(ui.sQ || '')}"></label></div>
    ${salesTable(list.slice(0, 300))}
    <div class="tbl"><table><tfoot><tr><td>Jami (${list.length} ta sotuv) · ${fmt(list.reduce((s, o) => s + mlOf(o), 0))} ml</td><td class="num">Summa: ${fmt(tot)}</td>${showCost ? `<td class="num">Tannarx: ${fmt(cost)}</td><td class="num pos">Foyda: +${fmt(prof)}</td>` : ''}</tr></tfoot></table></div>
  </div>`;
  bindUi(c, el => { render(); if (el?.dataset.ui === 'sQ') { const n = $('[data-ui=sQ]'); n.focus(); n.setSelectionRange(99, 99); } });
  bindOrderRows(c);
}

/* ================= 4. ONLAYN BUYURTMALAR ================= */
function pOrders(c) {
  const tab = ui.oTab ?? 'new', q = (ui.oQ ?? '').toLowerCase(), dl = ui.oDl ?? '';
  const web = DB.orders.filter(o => o.channel === 'web');
  const cnt = s => web.filter(o => o.status === s).length;
  const list = web.filter(o => o.status === tab && (!dl || o.delivery === dl) && (!q || (o.no + o.name + o.phone + o.address).toLowerCase().includes(q)));
  c.innerHTML = `
  <div class="head"><div><h1>Onlayn buyurtmalar</h1><p>Saytdan kelgan buyurtmalar · ${cnt('new')} tasi tasdiqlash kutmoqda</p></div></div>
  <div class="card">
    <div class="tabs" data-seg="oTab">${Object.entries(ST).map(([k, [t]]) => `<button data-v="${k}" class="${tab === k ? 'on' : ''}">${t}${['new', 'confirmed', 'packed', 'shipping'].includes(k) && cnt(k) ? ` <i class="n">${cnt(k)}</i>` : ''}</button>`).join('')}</div>
    <div class="filters"><label class="search"><input data-ui="oQ" placeholder="№, mijoz yoki telefon…" value="${esc(ui.oQ || '')}"></label>
      <select data-ui="oDl" style="width:200px"><option value="">Yetkazish: hammasi</option>${DB.settings.delivery.map(d => `<option value="${d.id}" ${dl === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>
    <div class="tbl"><table>
      <thead><tr><th>№</th><th>Sana</th><th>Mijoz</th><th>Manzil</th><th>Tarkibi</th><th class="num">Summa</th><th>Yetkazish</th><th>To'lov</th><th>Holat</th><th></th></tr></thead>
      <tbody>${list.map(o => `<tr class="click" data-order="${o.id}"><td><b>${o.no}</b></td><td>${dt(o.created)}</td><td>${esc(o.name)}<div class="p">${phoneFmt(o.phone)}</div></td>
        <td style="white-space:normal;max-width:200px">${esc(o.address || '—')}</td><td>${o.items.map(i => `${esc(i.name)} ${i.ml} ml${i.qty > 1 ? ' ×' + i.qty : ''}${i.box ? ', quti' : ''}`).join('<br>')}</td>
        <td class="num">${fmt(o.total)}</td><td>${esc(DB.settings.delivery.find(d => d.id === o.delivery)?.name || o.delivery)}</td>
        <td><span class="tag ${o.paid ? 't-ok' : 't-mute'}">${esc(o.payment)} · ${o.paid ? "to'langan" : "to'lanmagan"}</span></td><td><span class="tag ${ST[o.status][1]}">${ST[o.status][0]}</span></td>
        <td><div class="row-acts">${NEXT[o.status] ? `<button class="btn sm" data-next="${o.id}">${NEXT[o.status][1]}</button>` : ''}${o.status === 'new' ? `<button class="btn sm ghost" data-cancel="${o.id}">Bekor</button>` : ''}</div></td></tr>`).join('')
        || `<tr class="empty-row"><td colspan="10">Bu bo'limda buyurtma yo'q</td></tr>`}</tbody></table></div>
  </div>`;
  bindUi(c, el => { render(); if (el?.dataset.ui === 'oQ') { const n = $('[data-ui=oQ]'); n.focus(); n.setSelectionRange(99, 99); } });
  bindOrderRows(c);
  $$('[data-next]', c).forEach(b => b.onclick = () => { const o = DB.orders.find(x => x.id === +b.dataset.next); act(() => api(`/api/orders/${o.id}/status`, { status: NEXT[o.status][0] }), `${o.no}: ${ST[NEXT[o.status][0]][0]}`); });
  $$('[data-cancel]', c).forEach(b => b.onclick = async () => { if (await confirmBox('Bekor qilish', 'Buyurtma bekor qilinsinmi?', 'Ha, bekor')) act(() => api(`/api/orders/${b.dataset.cancel}/status`, { status: 'cancelled' }), 'Bekor qilindi'); });
}

/* ================= 5. QAYTARISHLAR ================= */
function pReturns(c) {
  const f = ui.ret || (ui.ret = { no: '' });
  const o = f.no ? DB.orders.find(x => x.no.toLowerCase() === f.no.trim().replace(/^#/, '').toLowerCase() && x.status === 'done') : null;
  const it = o?.items[f.item || 0];
  const month = DB.returns.filter(r => inP(r.date, 'month'));
  c.innerHTML = `
  <div class="head"><div><h1>Qaytarishlar</h1><p>Qaytarish va almashtirish · shu oy ${month.length} ta · ${fmt(month.reduce((s, r) => s + r.amount, 0))} so'm</p></div></div>
  <div class="grid g-side">
    <div class="card"><div class="ch"><h3>Yangi qaytarish</h3></div>
      <div class="form" id="rForm">
        <label class="full">Chek raqami<input id="rNo" placeholder="K-1001 yoki W-1001" value="${esc(f.no)}"></label>
        ${f.no && !o ? '<div class="full alert r"><div><b>Chek topilmadi</b>Faqat yakunlangan sotuvlar qaytariladi</div></div>' : ''}
        ${o ? `<div class="full note">${dt(o.created)} · ${esc(o.name || 'mijoz yozilmagan')} · ${fmt(o.total)} so'm</div>
        <label class="full">Atir<select id="rItem">${o.items.map((i, k) => `<option value="${k}" ${+f.item === k ? 'selected' : ''}>${esc(i.name)} — ${i.ml} ml × ${i.qty}</option>`).join('')}</select></label>
        <label>ml<input name="ml" value="${it.ml * it.qty}"></label>
        <label>Qaytariladigan summa<input name="amount" value="${it.price * it.qty}"></label>
        <label class="full">Sabab<select name="reason"><option>Hidi yoqmadi</option><option>Allergiya</option><option>Nuqsonli flakon</option><option>Noto'g'ri atir berilgan</option><option>Boshqa</option></select></label>
        <div class="full"><div class="note" style="margin-bottom:6px">Atir nima bo'ladi?</div><div class="radios"><label><input type="radio" name="restock" value="1" checked>Omborga qaytadi</label><label><input type="radio" name="restock" value="">Hisobdan chiqadi</label></div></div>
        <label class="full">Pul qaytarish usuli<select name="method"><option>Naqd</option><option>Karta</option><option>Click / Payme</option><option>Boshqa atirga almashtirish</option></select></label>
        <label class="full">Izoh<textarea name="note"></textarea></label>
        <div class="full form-acts"><button class="btn" id="rSave">Qaytarishni saqlash</button></div>` : '<div class="full note">Chek raqamini kiriting — atirlar ro\'yxati chiqadi.</div>'}
      </div></div>
    <div class="card"><div class="ch"><h3>Qaytarishlar tarixi</h3></div>
      <div class="tbl"><table><thead><tr><th>Sana</th><th>Chek №</th><th>Atir</th><th class="num">ml</th><th>Sabab</th><th>Atir</th><th>Usul</th><th class="num">Summa</th><th>Kim</th></tr></thead><tbody>
      ${DB.returns.map(r => `<tr><td>${ddmm(r.date)}</td><td>${esc(r.order_no)}</td><td>${esc(r.name)}</td><td class="num">${fmt(r.ml)}</td><td>${esc(r.reason)}</td><td><span class="tag ${r.restock ? 't-ok' : 't-out'}">${r.restock ? 'Omborga' : 'Hisobdan chiqdi'}</span></td><td>${esc(r.method)}</td><td class="num">${fmt(r.amount)}</td><td>${esc(U(r.user_id)?.name || '—')}</td></tr>`).join('') || '<tr class="empty-row"><td colspan="9">Qaytarishlar yo\'q</td></tr>'}
      </tbody></table></div></div>
  </div>`;
  $('#rNo').onchange = e => { f.no = e.target.value; f.item = 0; saveUi(); render(); };
  $('#rItem')?.addEventListener('change', e => { f.item = +e.target.value; saveUi(); render(); });
  $('#rSave')?.addEventListener('click', () => { const d = formData($('#rForm')); act(() => api('/api/returns', { ...d, order_id: o.id, item: f.item || 0, restock: !!d.restock }), 'Qaytarish saqlandi').then(() => { f.no = ''; saveUi(); render(); }); });
}

/* ================= 6. ATIRLAR ================= */
function pPerfumes(c) {
  const q = (ui.pQ ?? '').toLowerCase(), st = ui.pSt ?? 'all', br = ui.pBr ?? '';
  const status = p => !p.active ? 'off' : p.stock_ml <= 0 ? 'out' : p.stock_ml < lowLimit(p) ? 'low' : 'ok';
  const list = DB.perfumes.filter(p => (!q || (p.name + p.brand).toLowerCase().includes(q)) && (st === 'all' || status(p) === st) && (!br || p.brand === br));
  const act_ = DB.perfumes.filter(p => p.active);
  const tag = { ok: ['Yetarli', 't-ok'], low: ['Kam', 't-low'], out: ['Tugagan', 't-out'], off: ['Saytda yashirin', 't-mute'] };
  const showCost = can('cost');
  c.innerHTML = `
  <div class="head"><div><h1>Atirlar (qoldiq)</h1><p>Ombor ml da yuritiladi · tannarx 1 ml uchun (o'rtacha) · narxlar saytga avtomatik chiqadi</p></div>
    <div class="acts"><a class="btn ghost" href="#/kirim">Kirim qilish</a><button class="btn gold" id="pNew">+ Yangi atir</button></div></div>
  <div class="grid g4">
    <div class="card kpi"><div class="l">Jami atir</div><div class="v">${fmt(act_.reduce((s, p) => s + Math.max(0, p.stock_ml), 0))}<small>ml</small></div><div class="f">${act_.length} ta atir</div></div>
    ${showCost ? `<div class="card kpi"><div class="l">Ombor qiymati (tannarx)</div><div class="v">${fmt(act_.reduce((s, p) => s + Math.max(0, p.stock_ml) * p.avg_cost, 0))}<small>so'm</small></div><div class="f">tannarx bo'yicha</div></div>` : ''}
    <div class="card kpi"><div class="l">Kam qolgan</div><div class="v" style="color:var(--amber)">${act_.filter(p => status(p) === 'low').length}<small>ta</small></div><div class="f">chegara: ${DB.settings.low_ml} ml</div></div>
    <div class="card kpi"><div class="l">Tugagan</div><div class="v" style="color:var(--red)">${act_.filter(p => status(p) === 'out').length}<small>ta</small></div><div class="f">${esc(act_.filter(p => status(p) === 'out').map(p => p.name).join(', ') || '—')}</div></div>
  </div>
  <div class="card">
    <div class="filters"><label class="search"><input data-ui="pQ" placeholder="Atir yoki brend…" value="${esc(ui.pQ || '')}"></label>
      ${seg('pSt', [['all', 'Hammasi'], ['ok', 'Yetarli'], ['low', 'Kam'], ['out', 'Tugagan'], ['off', 'Yashirin']], 'all')}
      <select data-ui="pBr" style="width:200px"><option value="">Brend: hammasi</option>${[...new Set(DB.perfumes.map(p => p.brand))].sort().map(b => `<option ${br === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
    <div class="tbl"><table><thead><tr><th>Atir</th><th>Brend</th><th>Kim uchun</th><th class="num">Qoldiq, ml</th>${showCost ? '<th class="num">1 ml tannarx</th>' : ''}<th class="num">Narxlar (${DB.settings.volumes.join(' / ')} ml)</th>${showCost ? '<th class="num">Qiymati</th>' : ''}<th class="num">30 kunda sotildi</th><th>Holat</th></tr></thead><tbody>
    ${list.map(p => `<tr class="click" data-p="${p.id}"><td><b><i class="sw" style="background:${p.color};border-radius:50%;margin-right:7px"></i>${esc(p.name)}</b>${p.tag ? ` <span class="tag t-web">${esc(p.tag)}</span>` : ''}</td><td>${esc(p.brand)}</td><td>${GEN[p.gender] || '—'}</td>
      <td class="num">${fmt(p.stock_ml)}</td>${showCost ? `<td class="num">${fmt(p.avg_cost)}</td>` : ''}<td class="num">${DB.settings.volumes.map(v => p.prices[v] ? mln(p.prices[v]).replace(' 000', 'k') : '—').join(' / ')}</td>
      ${showCost ? `<td class="num">${fmt(Math.max(0, p.stock_ml) * p.avg_cost)}</td>` : ''}<td class="num">${fmt(soldMl30(p.id))} ml</td><td><span class="tag ${tag[status(p)][1]}">${tag[status(p)][0]}</span></td></tr>`).join('') || '<tr class="empty-row"><td colspan="9">Topilmadi</td></tr>'}
    </tbody></table></div></div>`;
  bindUi(c, el => { render(); if (el?.dataset.ui === 'pQ') { const n = $('[data-ui=pQ]'); n.focus(); n.setSelectionRange(99, 99); } });
  $('#pNew').onclick = () => editPerfume();
  $$('[data-p]', c).forEach(r => r.onclick = () => editPerfume(P(r.dataset.p)));
}
function editPerfume(p) {
  const n = !p; p = p || { name: '', brand: '', gender: 'u', notes: '', color: '#c9a46b', tag: '', prices: {}, active: 1, min_ml: null, descr: '' };
  const vols = [...new Set([...DB.settings.volumes, ...Object.keys(p.prices).map(Number)])].sort((a, b) => a - b);
  const m = modal({ title: n ? 'Yangi atir' : esc(p.name), wide: true, body: `<div class="form" id="pf">
    <label>Nomi<input name="name" value="${esc(p.name)}" required></label><label>Brend<input name="brand" value="${esc(p.brand)}" list="brands"></label>
    <datalist id="brands">${[...new Set(DB.perfumes.map(x => x.brand))].map(b => `<option>${esc(b)}</option>`).join('')}</datalist>
    <label>Kim uchun<select name="gender">${Object.entries(GEN).map(([k, v]) => `<option value="${k}" ${p.gender === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Belgi (saytda)<input name="tag" value="${esc(p.tag || '')}" placeholder="Yangi, Xit…"></label>
    <label class="full">Notalar (vergul bilan)<input name="notes" value="${esc(p.notes || '')}" placeholder="Za'faron, Amber, Sadr"></label>
    <label class="full">Tavsif (ixtiyoriy)<textarea name="descr">${esc(p.descr || '')}</textarea></label>
    <div class="full"><div class="note" style="margin-bottom:8px"><b>Sotuv narxlari, so'm</b> — bo'sh qoldirilgan hajm saytda ko'rsatilmaydi</div>
      <div class="prices-grid">${vols.map(v => `<label>${v} ml<input data-vol="${v}" value="${p.prices[v] ?? ''}" inputmode="numeric"></label>`).join('')}</div></div>
    <label>Suyuqlik rangi (saytdagi flakon)<div class="inline"><input type="color" name="color" class="color-in" value="${esc(p.color || '#c9a46b')}"><span class="note">katalog va konstruktorda</span></div></label>
    <label>"Kam qoldi" chegarasi, ml<input name="min_ml" value="${p.min_ml ?? ''}" placeholder="umumiy: ${DB.settings.low_ml}"></label>
    ${n ? `<label>Boshlang'ich qoldiq, ml<input name="stock_ml" placeholder="0"></label><label>1 ml tannarx<input name="avg_cost" placeholder="0"></label>` : `<div class="full note">Qoldiq: <b>${fmt(p.stock_ml)} ml</b>${can('cost') ? ` · o'rtacha tannarx ${fmt(p.avg_cost)} / ml` : ''} — o'zgartirish uchun <a class="link" href="#/kirim" data-close>Kirim</a> yoki <a class="link" href="#/inventarizatsiya" data-close>Inventarizatsiya</a></div>`}
    <label class="check full"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}>Saytda va kassada ko'rsatish</label>
  </div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="pfSave">Saqlash</button>` });
  $('#pfSave', m).onclick = () => {
    const d = formData($('#pf', m)); d.prices = {}; $$('[data-vol]', m).forEach(i => { if (num(i.value) > 0) d.prices[i.dataset.vol] = num(i.value); });
    act(() => api('/api/perfumes', { ...d, id: p.id }), 'Saqlandi').then(closeModal);
  };
}

/* ================= 7. KIRIM ================= */
function pSupply(c) {
  const f = ui.sup || (ui.sup = { perfume_id: DB.perfumes[0]?.id, ml: '', cost_ml: '', supplier: '', paid: 'full' });
  const p = P(f.perfume_id) || DB.perfumes[0];
  const ml = num(f.ml), cml = num(f.cost_ml), st = Math.max(0, p?.stock_ml || 0);
  const avg = st + ml > 0 && ml ? (st * p.avg_cost + ml * cml) / (st + ml) : p?.avg_cost;
  const sups = [...new Set(DB.supplies.map(s => s.supplier).filter(Boolean))];
  const debt = DB.supplies.filter(s => s.paid < s.total);
  c.innerHTML = `
  <div class="head"><div><h1>Kirim</h1><p>Omborga atir qabul qilish · o'rtacha tannarx avtomatik qayta hisoblanadi</p></div></div>
  <div class="grid g-side"><div class="card"><div class="ch"><h3>Yangi kirim</h3></div>
    <div class="form" id="sf">
      <label>Sana<input type="date" name="date" value="${todayStr()}"></label>
      <label>Yetkazib beruvchi<input name="supplier" list="sups" value="${esc(f.supplier)}" data-f="supplier" placeholder="Dubay — Ahmad"></label><datalist id="sups">${sups.map(s => `<option>${esc(s)}</option>`).join('')}</datalist>
      <label class="full">Atir<select name="perfume_id" data-f="perfume_id">${DB.perfumes.map(x => `<option value="${x.id}" ${x.id === p?.id ? 'selected' : ''}>${esc(x.name)} — ${esc(x.brand)}</option>`).join('')}</select></label>
      <label>Hajm, ml<input name="ml" data-f="ml" value="${esc(f.ml)}" inputmode="decimal"></label>
      <label>1 ml tannarx, so'm<input name="cost_ml" data-f="cost_ml" value="${esc(f.cost_ml)}" inputmode="numeric"></label>
      <label class="full">Jami<input value="${fmt(ml * cml)}" readonly></label>
      <div class="full"><div class="radios" id="supPaid"><label><input type="radio" name="pd" value="full" ${f.paid === 'full' ? 'checked' : ''}>To'landi</label><label><input type="radio" name="pd" value="debt" ${f.paid !== 'full' ? 'checked' : ''}>Qarz (yetkazib beruvchiga)</label></div></div>
      ${f.paid !== 'full' ? `<label class="full">Hozir to'langan qismi<input name="paid" placeholder="0" inputmode="numeric"></label>` : ''}
      ${p ? `<div class="full alert g"><div><b>O'rtacha tannarx qayta hisoblanadi</b>Hozir: ${fmt(st)} ml × ${fmt(p.avg_cost)}. ${ml ? `Kirimdan keyin: (${fmt(st)}×${fmt(p.avg_cost)} + ${fmt(ml)}×${fmt(cml)}) ÷ ${fmt(st + ml)} = <b style="display:inline">${fmt(avg)} / ml</b>` : ''}</div></div>` : ''}
      <div class="full form-acts"><button class="btn" id="sSave" ${ml > 0 ? '' : 'disabled'}>Kirimni saqlash</button></div>
    </div></div>
    <div class="grid">
    ${debt.length ? `<div class="card"><div class="ch"><h3>Yetkazib beruvchilarga qarz</h3><span class="s">${fmt(debt.reduce((s, x) => s + x.total - x.paid, 0))} so'm</span></div><div class="tbl"><table><tbody>
      ${debt.map(s => `<tr><td>${ddmm(s.date)}</td><td>${esc(s.supplier)}</td><td>${esc(P(s.perfume_id)?.name)}</td><td class="num neg">${fmt(s.total - s.paid)}</td><td><button class="btn sm" data-pay="${s.id}">To'lash</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <div class="card"><div class="ch"><h3>Kirimlar tarixi</h3><span class="s">shu oy · ${DB.supplies.filter(s => inP(s.date, 'month')).length} ta</span></div>
      <div class="tbl"><table><thead><tr><th>Sana</th><th>Yetkazib beruvchi</th><th>Atir</th><th class="num">ml</th><th class="num">1 ml tannarx</th><th class="num">Jami</th><th>To'lov</th></tr></thead><tbody>
      ${DB.supplies.map(s => `<tr><td>${ddmm(s.date)}</td><td>${esc(s.supplier || '—')}</td><td>${esc(P(s.perfume_id)?.name)}</td><td class="num">${fmt(s.ml)}</td><td class="num">${fmt(s.cost_ml)}</td><td class="num">${fmt(s.total)}</td><td>${s.paid >= s.total ? '<span class="tag t-ok">To\'landi</span>' : `<span class="tag t-low">Qarz ${fmt(s.total - s.paid)}</span>`}</td></tr>`).join('') || '<tr class="empty-row"><td colspan="7">Kirimlar yo\'q</td></tr>'}
      </tbody></table></div></div></div></div>`;
  $$('[data-f]', c).forEach(i => i.addEventListener('change', () => { f[i.dataset.f] = i.dataset.f === 'perfume_id' ? +i.value : i.value; saveUi(); render(); }));
  $('#supPaid').onchange = e => { f.paid = e.target.value; saveUi(); render(); };
  $('#sSave').onclick = () => { const d = formData($('#sf')); if (f.paid === 'full') d.paid = ''; act(() => api('/api/supplies', d), 'Kirim saqlandi').then(() => { f.ml = ''; f.cost_ml = ''; saveUi(); render(); }); };
  $$('[data-pay]', c).forEach(b => b.onclick = () => {
    const s = DB.supplies.find(x => x.id === +b.dataset.pay);
    const m = modal({ title: `${esc(s.supplier)} — qarz to'lovi`, body: `<div class="form"><label class="full">Summa (qoldiq ${fmt(s.total - s.paid)})<input id="spA" value="${s.total - s.paid}"></label></div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn" id="spGo">To'lash</button>` });
    $('#spGo', m).onclick = () => act(() => api(`/api/supplies/${s.id}/pay`, { amount: $('#spA', m).value }), "To'landi").then(closeModal);
  });
}

/* ================= 8. IDISHLAR ================= */
function pBottles(c) {
  const showCost = can('cost');
  c.innerHTML = `
  <div class="head"><div><h1>Idishlar va qadoq</h1><p>Flakon, sprey va qutilar · dona hisobida · sotuvda avtomatik ayriladi (hajmiga mos eng kichik flakon)</p></div><div class="acts"><button class="btn gold" id="bNew">+ Yangi idish</button></div></div>
  <div class="card"><div class="tbl"><table><thead><tr><th>Nomi</th><th>Turi</th><th class="num">Hajmi</th><th class="num">Qoldiq, dona</th>${showCost ? '<th class="num">Tannarx, dona</th>' : ''}<th class="num">"Kam qoldi" chegarasi</th>${showCost ? '<th class="num">Qiymati</th>' : ''}<th>Holat</th><th></th></tr></thead><tbody>
  ${DB.bottles.map(b => `<tr><td><b>${esc(b.name)}</b></td><td>${esc(b.kind)}</td><td class="num">${b.volume ? b.volume + ' ml' : '—'}</td><td class="num">${fmt(b.qty)}</td>${showCost ? `<td class="num">${fmt(b.cost)}</td>` : ''}<td class="num">${b.min_qty}</td>${showCost ? `<td class="num">${fmt(Math.max(0, b.qty) * b.cost)}</td>` : ''}
    <td><span class="tag ${b.qty <= 0 ? 't-out' : b.qty < b.min_qty ? 't-low' : 't-ok'}">${b.qty <= 0 ? 'Tugagan' : b.qty < b.min_qty ? 'Kam' : 'Yetarli'}</span></td>
    <td><div class="row-acts"><button class="btn sm ghost" data-in="${b.id}">Kirim</button><button class="btn sm ghost" data-ed="${b.id}">✎</button></div></td></tr>`).join('')}
  </tbody></table></div></div>
  <div class="card"><div class="ch"><h3>Harakatlar</h3></div><div class="tbl"><table><thead><tr><th>Sana</th><th>Idish</th><th class="num">Soni</th><th class="num">Narx</th><th>Izoh</th></tr></thead><tbody>
  ${DB.bottle_moves.slice(0, 50).map(mv => `<tr><td>${ddmm(mv.date)}</td><td>${esc(DB.bottles.find(b => b.id === mv.bottle_id)?.name)}</td><td class="num ${mv.qty < 0 ? 'neg' : 'pos'}">${mv.qty > 0 ? '+' : ''}${mv.qty}</td><td class="num">${fmt(mv.cost)}</td><td>${esc(mv.note)}</td></tr>`).join('') || '<tr class="empty-row"><td colspan="5">—</td></tr>'}
  </tbody></table></div></div>`;
  const edit = b => {
    b = b || { name: '', kind: 'Flakon', volume: '', cost: '', min_qty: 20 };
    const m = modal({ title: b.id ? esc(b.name) : 'Yangi idish', body: `<div class="form" id="bf"><label class="full">Nomi<input name="name" value="${esc(b.name)}"></label>
      <label>Turi<select name="kind">${['Flakon', 'Quti', 'Probnik', 'Boshqa'].map(k => `<option ${b.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label>Hajmi, ml<input name="volume" value="${b.volume ?? ''}"></label>
      <label>Tannarx, dona<input name="cost" value="${b.cost ?? ''}"></label><label>"Kam qoldi" chegarasi<input name="min_qty" value="${b.min_qty}"></label>
      ${b.id ? '' : '<label>Boshlang\'ich soni<input name="qty" value="0"></label>'}</div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="bfS">Saqlash</button>` });
    $('#bfS', m).onclick = () => act(() => api('/api/bottles', { ...formData($('#bf', m)), id: b.id }), 'Saqlandi').then(closeModal);
  };
  $('#bNew').onclick = () => edit();
  $$('[data-ed]', c).forEach(x => x.onclick = () => edit(DB.bottles.find(b => b.id === +x.dataset.ed)));
  $$('[data-in]', c).forEach(x => x.onclick = () => {
    const b = DB.bottles.find(y => y.id === +x.dataset.in);
    const m = modal({ title: `${esc(b.name)} — kirim / chiqim`, body: `<div class="form" id="bi"><label>Soni (chiqim uchun minus: -5)<input name="qty" inputmode="numeric"></label><label>Narx, dona<input name="cost" value="${b.cost ?? ''}"></label><label class="full">Izoh<input name="note" placeholder="Yetkazib beruvchi, sinish…"></label></div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn" id="biS">Saqlash</button>` });
    $('#biS', m).onclick = () => act(() => api(`/api/bottles/${b.id}/in`, formData($('#bi', m))), 'Saqlandi').then(closeModal);
  });
}

/* ================= 9. INVENTARIZATSIYA ================= */
function pInventory(c) {
  const draft = ui.inv || (ui.inv = {});
  const rows = DB.perfumes.filter(p => p.active || p.stock_ml);
  const diffs = rows.map(p => { const a = draft[p.id]?.a; return a === '' || a == null ? null : num(a) - p.stock_ml; });
  const tml = diffs.reduce((s, d) => s + (d || 0), 0), tsum = rows.reduce((s, p, i) => s + (diffs[i] || 0) * (p.avg_cost || 0), 0), showCost = can('cost');
  c.innerHTML = `
  <div class="head"><div><h1>Inventarizatsiya</h1><p>Tizimdagi va haqiqiy qoldiqni solishtirish · ${ddmm(todayStr())}.${new Date().getFullYear()} · qoralama avtomatik saqlanadi</p></div>
    <div class="acts"><button class="btn ghost" id="iClr">Tozalash</button><button class="btn gold" id="iOk">Tasdiqlash</button></div></div>
  <div class="card"><div class="tbl"><table><thead><tr><th>Atir</th><th class="num">Tizimda, ml</th><th>Haqiqiy, ml</th><th class="num">Farq, ml</th>${showCost ? '<th class="num">Farq, so\'m</th>' : ''}<th>Sabab</th></tr></thead><tbody>
  ${rows.map((p, i) => `<tr><td><b>${esc(p.name)}</b><div class="p">${esc(p.brand)}</div></td><td class="num">${fmt(p.stock_ml)}</td><td><input data-a="${p.id}" value="${esc(draft[p.id]?.a ?? '')}" placeholder="…" inputmode="decimal"></td>
    <td class="num ${diffs[i] < 0 ? 'neg' : diffs[i] > 0 ? 'pos' : 'mut'}">${diffs[i] == null ? '—' : (diffs[i] > 0 ? '+' : '') + fmt(diffs[i])}</td>${showCost ? `<td class="num ${diffs[i] < 0 ? 'neg' : ''}">${diffs[i] == null ? '—' : fmt(diffs[i] * p.avg_cost)}</td>` : ''}
    <td><select data-r="${p.id}" style="width:150px">${['—', 'Tester', "To'kilish", "Bug'lanish", 'Xato', 'Boshqa'].map(r => `<option ${draft[p.id]?.r === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td></tr>`).join('')}
  </tbody><tfoot><tr><td>Jami farq</td><td></td><td></td><td class="num ${tml < 0 ? 'neg' : ''}">${fmt(tml)}</td>${showCost ? `<td class="num ${tsum < 0 ? 'neg' : ''}">${fmt(tsum)}</td>` : ''}<td></td></tr></tfoot></table></div></div>
  <div class="card"><div class="ch"><h3>O'tgan inventarizatsiyalar</h3></div><div class="tbl"><table><thead><tr><th>Sana</th><th>Kim</th><th class="num">Atirlar</th><th class="num">Farq, ml</th>${showCost ? '<th class="num">Farq, so\'m</th>' : ''}<th>Holat</th></tr></thead><tbody>
  ${DB.inventories.map(v => `<tr class="click" data-inv="${v.id}"><td>${ddmm(v.date)}.${v.date.slice(0, 4)}</td><td>${esc(U(v.user_id)?.name)}</td><td class="num">${v.rows.length}</td><td class="num ${v.diff_ml < 0 ? 'neg' : ''}">${fmt(v.diff_ml)}</td>${showCost ? `<td class="num ${v.diff_sum < 0 ? 'neg' : ''}">${fmt(v.diff_sum)}</td>` : ''}<td><span class="tag t-ok">Tasdiqlangan</span></td></tr>`).join('') || '<tr class="empty-row"><td colspan="6">—</td></tr>'}
  </tbody></table></div></div>`;
  $$('[data-a]', c).forEach(i => i.addEventListener('change', () => { (draft[i.dataset.a] ||= {}).a = i.value; saveUi(); render(); }));
  $$('[data-r]', c).forEach(i => i.addEventListener('change', () => { (draft[i.dataset.r] ||= {}).r = i.value; saveUi(); }));
  $('#iClr').onclick = () => { ui.inv = {}; saveUi(); render(); };
  $('#iOk').onclick = async () => {
    const r = Object.entries(draft).filter(([, v]) => v.a !== '' && v.a != null).map(([id, v]) => ({ perfume_id: +id, actual: v.a, reason: v.r && v.r !== '—' ? v.r : '' }));
    if (!r.length) return toast('Hech bir atir sanalmagan', true);
    if (await confirmBox('Inventarizatsiyani tasdiqlash', `${r.length} ta atir qoldig'i haqiqiy qiymatga o'zgartiriladi. Farq: ${fmt(tml)} ml.`)) act(() => api('/api/inventories', { rows: r }), 'Tasdiqlandi').then(() => { ui.inv = {}; saveUi(); render(); });
  };
  $$('[data-inv]', c).forEach(r => r.onclick = () => { const v = DB.inventories.find(x => x.id === +r.dataset.inv); modal({ title: `Inventarizatsiya · ${ddmm(v.date)}`, wide: true, body: `<div class="tbl"><table><thead><tr><th>Atir</th><th class="num">Tizimda</th><th class="num">Haqiqiy</th><th class="num">Farq</th><th>Sabab</th></tr></thead><tbody>${v.rows.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${fmt(x.system)}</td><td class="num">${fmt(x.actual)}</td><td class="num ${x.diff < 0 ? 'neg' : ''}">${fmt(x.diff)}</td><td>${esc(x.reason || '—')}</td></tr>`).join('')}</tbody></table></div>` }); });
}

/* ================= 10. CHIQIMLAR ================= */
function pExpenses(c) {
  const mon = ui.eMon ?? todayStr().slice(0, 7), cat = ui.eCat ?? '';
  const months = [...new Set([todayStr().slice(0, 7), ...DB.expenses.map(e => e.date.slice(0, 7))])].sort().reverse();
  const inMon = DB.expenses.filter(e => e.date.startsWith(mon));
  const list = inMon.filter(e => !cat || e.category === cat);
  const byCat = {}; inMon.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + e.amount);
  const mName = m => `${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
  c.innerHTML = `
  <div class="head"><div><h1>Chiqimlar</h1><p>Do'kon xarajatlari · ${mName(mon)} · jami ${fmt(inMon.reduce((s, e) => s + e.amount, 0))} so'm</p></div></div>
  <div class="grid g-side"><div class="grid">
    <div class="card"><div class="ch"><h3>Yangi chiqim</h3></div><div class="form" id="ef">
      <label>Sana<input type="date" name="date" value="${todayStr()}"></label><label>Summa, so'm<input name="amount" placeholder="0" inputmode="numeric"></label>
      <label>Kategoriya<select name="category">${DB.settings.expense_cats.map(k => `<option>${esc(k)}</option>`).join('')}</select></label>
      <label>To'lov turi<select name="payment"><option>Naqd (kassadan)</option><option>Karta</option><option>O'tkazma</option></select></label>
      <label class="full">Izoh<textarea name="note"></textarea></label><div class="full form-acts"><button class="btn" id="eSave">Saqlash</button></div></div></div>
    <div class="card"><div class="ch"><h3>Kategoriyalar bo'yicha</h3></div><div class="mini">
      ${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="mrow"><span class="k">${esc(k)}</span><span class="vv">${fmt(v)}</span></div>`).join('') || '<div class="mut">—</div>'}
      <div class="hr"></div><div class="mrow"><span class="k"><b>Jami</b></span><span class="vv">${fmt(inMon.reduce((s, e) => s + e.amount, 0))}</span></div></div></div>
  </div>
  <div class="card"><div class="filters"><select data-ui="eMon" style="width:170px">${months.map(m => `<option value="${m}" ${m === mon ? 'selected' : ''}>${mName(m)}</option>`).join('')}</select>
    <select data-ui="eCat" style="width:190px"><option value="">Kategoriya: hammasi</option>${DB.settings.expense_cats.map(k => `<option ${cat === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
    <div class="tbl"><table><thead><tr><th>Sana</th><th>Kategoriya</th><th>Izoh</th><th>To'lov</th><th class="num">Summa</th><th>Kim</th><th></th></tr></thead><tbody>
    ${list.map(e => `<tr><td>${ddmm(e.date)}</td><td><span class="tag t-mute">${esc(e.category)}</span></td><td style="white-space:normal">${esc(e.note)}</td><td>${esc(e.payment)}</td><td class="num">${fmt(e.amount)}</td><td>${esc(U(e.user_id)?.name || '—')}</td><td><button class="btn sm ghost" data-del="${e.id}">✕</button></td></tr>`).join('') || '<tr class="empty-row"><td colspan="7">Chiqimlar yo\'q</td></tr>'}
    </tbody></table></div></div></div>`;
  bindUi(c, render);
  $('#eSave').onclick = () => act(() => api('/api/expenses', formData($('#ef'))), 'Chiqim saqlandi');
  $$('[data-del]', c).forEach(b => b.onclick = async () => { if (await confirmBox("Chiqimni o'chirish", "Bu yozuv butunlay o'chiriladi.", "O'chirish")) act(() => api(`/api/expenses/${b.dataset.del}/delete`, {}), "O'chirildi"); });
}

/* ================= 11. NASIYA ================= */
function pDebts(c) {
  const f = ui.dF ?? 'all', q = (ui.dQ ?? '').toLowerCase();
  const list = DB.debts.filter(d => (f === 'all' ? true : f === 'over' ? overdue(d) : f === 'closed' ? debtLeft(d) <= 0 : debtLeft(d) > 0) && (!q || (d.name + d.phone).toLowerCase().includes(q)));
  const open = DB.debts.filter(d => debtLeft(d) > 0), od = DB.debts.filter(overdue);
  const paidMonth = DB.debts.flatMap(d => d.payments).filter(p => inP(p.at, 'month')).reduce((s, p) => s + p.amount, 0);
  c.innerHTML = `
  <div class="head"><div><h1>Nasiya (qarzlar)</h1><p>Mijozlarning qarzlari · kassada "Nasiya" bilan sotilganda avtomatik qo'shiladi</p></div><div class="acts"><button class="btn gold" id="dNew">+ Nasiya qo'shish</button></div></div>
  <div class="grid g4">
    <div class="card kpi"><div class="l">Jami qarz</div><div class="v">${fmt(open.reduce((s, d) => s + debtLeft(d), 0))}<small>so'm</small></div><div class="f">${new Set(open.map(d => d.phone)).size} ta mijoz</div></div>
    <div class="card kpi"><div class="l">Muddati o'tgan</div><div class="v" style="color:var(--red)">${fmt(od.reduce((s, d) => s + debtLeft(d), 0))}<small>so'm</small></div><div class="f">${od.length} ta</div></div>
    <div class="card kpi"><div class="l">Shu oy berildi</div><div class="v">${fmt(DB.debts.filter(d => inP(d.created, 'month')).reduce((s, d) => s + d.amount, 0))}<small>so'm</small></div></div>
    <div class="card kpi"><div class="l">Shu oy qaytarildi</div><div class="v">${fmt(paidMonth)}<small>so'm</small></div></div>
  </div>
  <div class="card"><div class="filters"><label class="search"><input data-ui="dQ" placeholder="Mijoz yoki telefon…" value="${esc(ui.dQ || '')}"></label>${seg('dF', [['all', 'Hammasi'], ['open', 'Ochiq'], ['over', "Muddati o'tgan"], ['closed', 'Yopilgan']], 'all')}</div>
    <div class="tbl"><table><thead><tr><th>Mijoz</th><th>Telefon</th><th>Sana</th><th class="num">Summa</th><th class="num">To'langan</th><th class="num">Qoldiq</th><th>Muddat</th><th>Holat</th><th></th></tr></thead><tbody>
    ${list.map(d => `<tr><td><b>${esc(d.name || '—')}</b></td><td>${phoneFmt(d.phone)}</td><td>${ddmm(d.created)}</td><td class="num">${fmt(d.amount)}</td><td class="num">${fmt(d.paid)}</td><td class="num ${debtLeft(d) > 0 ? 'neg' : ''}">${fmt(debtLeft(d))}</td><td>${ddmm(d.due)}</td>
      <td><span class="tag ${debtLeft(d) <= 0 ? 't-ok' : overdue(d) ? 't-out' : 't-low'}">${debtLeft(d) <= 0 ? 'Yopilgan' : overdue(d) ? "Muddati o'tdi" : 'Kutilmoqda'}</span></td>
      <td>${debtLeft(d) > 0 ? `<button class="btn sm" data-pay="${d.id}">To'lov</button>` : ''}</td></tr>`).join('') || '<tr class="empty-row"><td colspan="9">Qarzlar yo\'q</td></tr>'}
    </tbody></table></div></div>`;
  bindUi(c, el => { render(); if (el?.dataset.ui === 'dQ') { const n = $('[data-ui=dQ]'); n.focus(); n.setSelectionRange(99, 99); } });
  $$('[data-pay]', c).forEach(b => b.onclick = () => {
    const d = DB.debts.find(x => x.id === +b.dataset.pay);
    const m = modal({ title: `${esc(d.name || phoneFmt(d.phone))} — to'lov`, body: `<div class="form" id="dp"><label>Summa (qoldiq ${fmt(debtLeft(d))})<input name="amount" value="${debtLeft(d)}"></label><label>Usul<select name="method"><option>Naqd</option><option>Karta</option><option>Click</option><option>Payme</option></select></label></div>
      ${d.payments.length ? `<div class="pad"><div class="note">Oldingi to'lovlar: ${d.payments.map(p => `${ddmm(p.at)} — ${fmt(p.amount)} (${esc(p.method)})`).join(' · ')}</div></div>` : ''}`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="dpS">Qabul qilish</button>` });
    $('#dpS', m).onclick = () => act(() => api(`/api/debts/${d.id}/pay`, formData($('#dp', m))), "To'lov qabul qilindi").then(closeModal);
  });
  $('#dNew').onclick = () => {
    const m = modal({ title: "Nasiya qo'shish", body: `<div class="form" id="dn"><label>Ism<input name="name"></label><label>Telefon<input name="phone" data-mask></label><label>Summa<input name="amount"></label><label>Muddat<input type="date" name="due" value="${dloc(new Date(Date.now() + 14 * 864e5).toISOString())}"></label></div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="dnS">Saqlash</button>` });
    $('[data-mask]', m).oninput = e => e.target.value = maskPhone(e.target.value);
    $('#dnS', m).onclick = () => act(() => api('/api/debts', formData($('#dn', m))), 'Saqlandi').then(closeModal);
  };
}

/* ================= 12. HISOBOTLAR ================= */
function pReports(c) {
  const tab = ui.rTab ?? 'sales', per = ui.rPer ?? 'month', ch = ui.rCh ?? 'all', grp = ui.rGrp ?? 'day';
  const S = sales().filter(o => inP(o.created, per) && (ch === 'all' || o.channel === ch));
  let head = [], rows = [], foot = null;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  if (tab === 'sales') {
    const key = o => { const d = new Date(o.created); if (grp === 'month') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; if (grp === 'week') { const m = new Date(d); m.setDate(d.getDate() - (d.getDay() + 6) % 7); return dloc(m.toISOString()); } return dloc(o.created); };
    const g = {}; S.forEach(o => { const k = key(o); const x = g[k] ||= { n: 0, ml: 0, rev: 0, shop: 0, web: 0, cost: 0 }; x.n++; x.ml += mlOf(o); x.rev += revenue(o); x[o.channel] += revenue(o); x.cost += o.cost || 0; });
    head = ['Sana', 'Sotuvlar', 'ml', 'Tushum', "Do'kon", 'Sayt', 'Tannarx', 'Foyda', 'Marja'];
    const lbl = k => grp === 'month' ? `${MONTHS[+k.slice(5) - 1]} ${k.slice(0, 4)}` : grp === 'week' ? `${ddmm(k)} haftasi` : ddmm(k);
    rows = Object.entries(g).sort((a, b) => b[0].localeCompare(a[0])).map(([k, x]) => [lbl(k), x.n, fmt(x.ml), fmt(x.rev), fmt(x.shop), fmt(x.web), fmt(x.cost), fmt(x.rev - x.cost), pct(x.rev - x.cost, x.rev)]);
    const t = Object.values(g).reduce((a, x) => { for (const k in x) a[k] = (a[k] || 0) + x[k]; return a; }, {});
    foot = ['Jami', t.n || 0, fmt(t.ml), fmt(t.rev), fmt(t.shop), fmt(t.web), fmt(t.cost), fmt((t.rev || 0) - (t.cost || 0)), pct((t.rev || 0) - (t.cost || 0), t.rev)];
  } else if (tab === 'perf') {
    const g = {}; S.forEach(o => o.items.forEach(i => { const x = g[i.perfume_id] ||= { name: i.name, n: 0, ml: 0, rev: 0, cost: 0 }; x.n += i.qty; x.ml += i.ml * i.qty; x.rev += i.price * i.qty; x.cost += i.cost || 0; }));
    head = ['Atir', 'Sotuvlar', 'ml', 'Tushum', 'Tannarx', 'Foyda', 'Marja', 'Qoldiq, ml'];
    rows = Object.entries(g).sort((a, b) => b[1].rev - a[1].rev).map(([id, x]) => [x.name, x.n, fmt(x.ml), fmt(x.rev), fmt(x.cost), fmt(x.rev - x.cost), pct(x.rev - x.cost, x.rev), fmt(P(id)?.stock_ml)]);
  } else if (tab === 'staff') {
    const g = {}; S.forEach(o => { const k = o.channel === 'web' ? 'Sayt' : (U(o.user_id)?.name || '—'); const x = g[k] ||= { n: 0, rev: 0, cost: 0, ml: 0 }; x.n++; x.rev += revenue(o); x.cost += o.cost || 0; x.ml += mlOf(o); });
    head = ['Sotuvchi', 'Sotuvlar', 'ml', 'Tushum', "O'rtacha chek", 'Foyda'];
    rows = Object.entries(g).sort((a, b) => b[1].rev - a[1].rev).map(([k, x]) => [k, x.n, fmt(x.ml), fmt(x.rev), fmt(x.rev / x.n), fmt(x.rev - x.cost)]);
  } else if (tab === 'pay') {
    const g = {}, tot = S.reduce((s, o) => s + o.total, 0); S.forEach(o => { const x = g[o.payment] ||= { n: 0, sum: 0 }; x.n++; x.sum += o.total; });
    head = ["To'lov turi", 'Sotuvlar', 'Summa', 'Ulushi'];
    rows = Object.entries(g).sort((a, b) => b[1].sum - a[1].sum).map(([k, x]) => [k, x.n, fmt(x.sum), pct(x.sum, tot)]);
  } else if (tab === 'stock') {
    head = ['Atir', 'Brend', 'Qoldiq, ml', '1 ml tannarx', 'Qiymati', '30 kunda sotildi, ml', 'Yetadi (kun)'];
    rows = DB.perfumes.map(p => { const v = soldMl30(p.id) / 30; return [p.name, p.brand, fmt(p.stock_ml), fmt(p.avg_cost), fmt(Math.max(0, p.stock_ml) * p.avg_cost), fmt(soldMl30(p.id)), v ? Math.floor(p.stock_ml / v) : '∞']; });
    const bv = DB.bottles.reduce((s, b) => s + Math.max(0, b.qty) * b.cost, 0);
    foot = ['Jami atir', '', fmt(DB.perfumes.reduce((s, p) => s + Math.max(0, p.stock_ml), 0)), '', fmt(DB.perfumes.reduce((s, p) => s + Math.max(0, p.stock_ml) * p.avg_cost, 0)), `Idishlar: ${fmt(bv)}`, ''];
  }
  const m = money(per, ch);
  c.innerHTML = `
  <div class="head"><div><h1>Hisobotlar</h1><p>Savdo, foyda va ombor bo'yicha hisobotlar</p></div>
    <div class="acts"><a class="btn ghost" href="/api/backup">Zaxira nusxa (baza)</a><button class="btn ghost" onclick="window.print()">Chop etish</button><button class="btn" id="rCsv">Excelga eksport</button></div></div>
  <div class="grid g4">
    <div class="card kpi"><div class="l">Tushum</div><div class="v sm">${fmt(m.rev)}<small>so'm</small></div></div>
    <div class="card kpi"><div class="l">Foyda (savdodan)</div><div class="v sm">${fmt(m.prof)}<small>so'm</small></div></div>
    <div class="card kpi"><div class="l">Chiqimlar</div><div class="v sm">${fmt(m.exp)}<small>so'm</small></div></div>
    <div class="card kpi dark"><div class="l">Sof foyda</div><div class="v sm">${fmt(m.net)}<small>so'm</small></div></div>
  </div>
  <div class="card">
    <div class="tabs" data-seg="rTab">${[['sales', 'Savdo'], ['perf', 'Atirlar'], ['staff', 'Sotuvchilar'], ['pay', "To'lov turlari"], ['stock', 'Ombor']].map(([k, v]) => `<button data-v="${k}" class="${tab === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${tab !== 'stock' ? `<div class="filters">${periodSel('rPer')}${seg('rCh', [['all', 'Hammasi'], ['shop', "Do'kon"], ['web', 'Sayt']], 'all')}
      ${tab === 'sales' ? `<select data-ui="rGrp" style="width:160px"><option value="day" ${grp === 'day' ? 'selected' : ''}>Kunlar bo'yicha</option><option value="week" ${grp === 'week' ? 'selected' : ''}>Haftalar</option><option value="month" ${grp === 'month' ? 'selected' : ''}>Oylar</option></select>` : ''}</div>` : ''}
    <div class="tbl"><table id="rTable"><thead><tr>${head.map((h, i) => `<th class="${i ? 'num' : ''}">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${i ? 'num' : ''}">${i ? v : `<b>${esc(v)}</b>`}</td>`).join('')}</tr>`).join('') || `<tr class="empty-row"><td colspan="${head.length}">Ma'lumot yo'q</td></tr>`}</tbody>
      ${foot ? `<tfoot><tr>${foot.map((v, i) => `<td class="${i ? 'num' : ''}">${v}</td>`).join('')}</tr></tfoot>` : ''}</table></div>
  </div>`;
  bindUi(c, render);
  $('#rCsv').onclick = () => {
    const q = v => `"${String(v).replace(/"/g, '""')}"`;
    const csv = '﻿' + [head, ...rows, ...(foot ? [foot] : [])].map(r => r.map(q).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `hisobot-${tab}-${todayStr()}.csv`; a.click();
  };
}

/* ================= 13. MIJOZLAR ================= */
function pCustomers(c) {
  const q = (ui.cQ ?? '').toLowerCase(), f = ui.cF ?? 'all';
  const st = {}; sales().forEach(o => { if (!o.customer_id) return; const x = st[o.customer_id] ||= { n: 0, sum: 0, ml: 0, last: '', fav: {}, ch: new Set() }; x.n++; x.sum += o.total; x.ml += mlOf(o); if (o.created > x.last) x.last = o.created; x.ch.add(o.channel); o.items.forEach(i => x.fav[i.name] = (x.fav[i.name] || 0) + i.ml * i.qty); });
  const E = { n: 0, sum: 0, ml: 0, last: '', fav: {}, ch: new Set() };
  const list = DB.customers.map(cu => ({ ...cu, s: st[cu.id] || E })).filter(cu => (!q || (cu.name + cu.phone).toLowerCase().includes(q)) && (f === 'all' || (f === 'vip' ? cu.s.n >= 5 : cu.s.ch.has(f)))).sort((a, b) => b.s.sum - a.s.sum);
  c.innerHTML = `
  <div class="head"><div><h1>Mijozlar bazasi</h1><p>${DB.customers.length} ta mijoz · telefon raqami bo'yicha · sotuv va saytdan avtomatik yig'iladi</p></div><div class="acts"><button class="btn gold" id="cNew">+ Yangi mijoz</button></div></div>
  <div class="card"><div class="filters"><label class="search"><input data-ui="cQ" placeholder="Ism yoki telefon…" value="${esc(ui.cQ || '')}"></label>${seg('cF', [['all', 'Hammasi'], ['shop', "Do'kon"], ['web', 'Sayt'], ['vip', 'Doimiy (5+)']], 'all')}</div>
    <div class="tbl"><table><thead><tr><th>Ism</th><th>Telefon</th><th class="num">Xaridlar</th><th class="num">Jami summa</th><th class="num">Jami ml</th><th>Oxirgi xarid</th><th>Sevimli atir</th><th>Kanal</th></tr></thead><tbody>
    ${list.slice(0, 400).map(cu => { const fav = Object.entries(cu.s.fav).sort((a, b) => b[1] - a[1])[0]; return `<tr class="click" data-c="${cu.id}"><td><b>${esc(cu.name || '—')}</b></td><td>${phoneFmt(cu.phone)}</td><td class="num">${cu.s.n}</td><td class="num">${fmt(cu.s.sum)}</td><td class="num">${fmt(cu.s.ml)}</td><td>${cu.s.last ? dt(cu.s.last).split(' · ')[0] : '—'}</td><td>${esc(fav?.[0] || '—')}</td><td>${cu.s.ch.has('shop') ? '<span class="tag t-shop">Do\'kon</span> ' : ''}${cu.s.ch.has('web') ? '<span class="tag t-web">Sayt</span>' : ''}</td></tr>`; }).join('') || '<tr class="empty-row"><td colspan="8">Mijozlar yo\'q</td></tr>'}
    </tbody></table></div></div>`;
  bindUi(c, el => { render(); if (el?.dataset.ui === 'cQ') { const n = $('[data-ui=cQ]'); n.focus(); n.setSelectionRange(99, 99); } });
  const edit = cu => {
    cu = cu || { name: '', phone: '', note: '' };
    const os = cu.id ? DB.orders.filter(o => o.customer_id === cu.id) : [];
    const m = modal({ title: cu.id ? esc(cu.name || phoneFmt(cu.phone)) : 'Yangi mijoz', wide: !!os.length, body: `<div class="form" id="cf"><label>Ism<input name="name" value="${esc(cu.name)}"></label><label>Telefon<input name="phone" data-mask value="${esc(phoneFmt(cu.phone))}"></label><label class="full">Izoh (didi, allergiya…)<textarea name="note">${esc(cu.note || '')}</textarea></label></div>
      ${os.length ? `<div class="ch"><h3>Xaridlar tarixi</h3></div>${salesTable(os.filter(o => o.status === 'done'))}` : ''}`, foot: `<button class="btn ghost" data-close>Yopish</button><button class="btn gold" id="cfS">Saqlash</button>` });
    $('[data-mask]', m).oninput = e => e.target.value = maskPhone(e.target.value);
    $('#cfS', m).onclick = () => act(() => api('/api/customers', { ...formData($('#cf', m)), id: cu.id }), 'Saqlandi').then(closeModal);
    m.addEventListener('click', e => { const r = e.target.closest('[data-order]'); if (r) showOrder(+r.dataset.order); });
  };
  $('#cNew').onclick = () => edit();
  $$('[data-c]', c).forEach(r => r.onclick = () => edit(DB.customers.find(x => x.id === +r.dataset.c)));
}

/* ================= 14. XODIMLAR ================= */
function pStaff(c) {
  const owner = can('*');
  c.innerHTML = `
  <div class="head"><div><h1>${owner ? 'Xodimlar' : 'Mening profilim'}</h1><p>Foydalanuvchilar, rollar va harakatlar jurnali</p></div>${owner ? '<div class="acts"><button class="btn gold" id="uNew">+ Xodim qo\'shish</button></div>' : ''}</div>
  <div class="grid g2">
    <div class="card"><div class="ch"><h3>Xodimlar</h3></div><div class="tbl"><table><thead><tr><th>Ism</th><th>Login</th><th>Rol</th><th>Oxirgi kirish</th><th>Holat</th></tr></thead><tbody>
    ${DB.users.filter(u => owner || u.id === DB.me.id).map(u => `<tr class="click" data-u="${u.id}"><td><b>${esc(u.name)}</b><div class="p">${esc(u.phone || '')}</div></td><td>${esc(u.login)}</td><td><span class="tag ${u.role === 'owner' ? 't-web' : u.role === 'manager' ? 't-shop' : 't-mute'}">${ROLE[u.role]}</span></td><td>${u.last_login ? dt(u.last_login) : '—'}</td><td><span class="tag ${u.active ? 't-ok' : 't-out'}">${u.active ? 'Faol' : "O'chirilgan"}</span></td></tr>`).join('')}
    </tbody></table></div></div>
    <div class="card"><div class="ch"><h3>Rollar va huquqlar</h3></div><div class="tbl"><table><thead><tr><th>Huquq</th><th>Egasi</th><th>Menejer</th><th>Sotuvchi</th></tr></thead><tbody>
      <tr><td>Kassada sotish, qaytarish, buyurtmalar</td><td class="pos">✓</td><td class="pos">✓</td><td class="pos">✓</td></tr>
      <tr><td>Tannarx va foydani ko'rish</td><td class="pos">✓</td><td class="pos">✓</td><td class="neg">✕</td></tr>
      <tr><td>Atirlar, kirim, idishlar, inventarizatsiya</td><td class="pos">✓</td><td class="pos">✓</td><td class="neg">✕</td></tr>
      <tr><td>Chiqimlar, hisobotlar, xodimlar, sozlamalar</td><td class="pos">✓</td><td class="neg">✕</td><td class="neg">✕</td></tr>
    </tbody></table></div></div>
  </div>
  ${owner ? `<div class="card"><div class="ch"><h3>Harakatlar jurnali</h3><span class="s">kim, qachon, nima · oxirgi 300 ta</span></div><div class="tbl"><table><thead><tr><th>Vaqt</th><th>Kim</th><th>Harakat</th><th>Tafsilot</th></tr></thead><tbody>
    ${DB.log.map(l => `<tr><td>${dt(l.at)}</td><td>${esc(l.user_name)}</td><td>${esc(l.action)}</td><td style="white-space:normal">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  const edit = u => {
    const n = !u; u = u || { name: '', phone: '', login: '', role: 'seller', active: 1 };
    const self = u.id === DB.me.id;
    const m = modal({ title: n ? 'Yangi xodim' : esc(u.name), body: `<div class="form" id="uf"><label>Ism<input name="name" value="${esc(u.name)}"></label><label>Telefon<input name="phone" value="${esc(u.phone || '')}"></label>
      <label>Login<input name="login" value="${esc(u.login)}" autocomplete="off"></label><label>${n ? 'Parol' : 'Yangi parol (ixtiyoriy)'}<input name="password" type="password" autocomplete="new-password" placeholder="kamida 6 belgi"></label>
      ${owner && !self ? `<label>Rol<select name="role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}>Faol</label>` : `<input type="hidden" name="role" value="${u.role}">`}
    </div>`, foot: `<button class="btn ghost" data-close>Bekor</button><button class="btn gold" id="ufS">Saqlash</button>` });
    $('#ufS', m).onclick = () => act(() => api('/api/users', { ...formData($('#uf', m)), id: u.id }), 'Saqlandi').then(closeModal);
  };
  $('#uNew')?.addEventListener('click', () => edit());
  $$('[data-u]', c).forEach(r => r.onclick = () => edit(DB.users.find(x => x.id === +r.dataset.u)));
}

/* ================= 15. SOZLAMALAR ================= */
function pSettings(c) {
  const S = JSON.parse(JSON.stringify(DB.settings));
  c.innerHTML = `
  <div class="head"><div><h1>Sozlamalar</h1><p>Do'kon, sayt va tizim sozlamalari</p></div><div class="acts"><button class="btn" id="setSave">Saqlash</button></div></div>
  <div class="grid g2" style="align-items:start">
    <div class="card"><div class="ch"><h3>Do'kon ma'lumotlari</h3><span class="s">saytda ko'rinadi</span></div><div class="form" id="sShop">
      <label class="full">Nomi<input name="name" value="${esc(S.shop.name)}"></label><label>Telefon<input name="phone" value="${esc(S.shop.phone)}"></label><label>Ish vaqti<input name="hours" value="${esc(S.shop.hours)}"></label>
      <label>Instagram<input name="instagram" value="${esc(S.shop.instagram)}"></label><label>Telegram kanal<input name="telegram" value="${esc(S.shop.telegram)}"></label>
      <label>Admin Telegram (@siz)<input name="admin_tg" value="${esc(S.shop.admin_tg)}"></label><label>"Kam qoldi" chegarasi, ml<input id="sLow" value="${S.low_ml}"></label>
      <label class="full">Manzil<input name="address" value="${esc(S.shop.address)}"></label></div></div>
    <div class="card"><div class="ch"><h3>Razliv va yetkazish</h3></div><div class="form">
      <label class="full">Sotiladigan hajmlar, ml (vergul bilan)<input id="sVols" value="${S.volumes.join(', ')}"></label>
      <label class="full">Sovg'a qutisi narxi, so'm<input id="sBox" value="${S.box_price}"></label>
      ${S.delivery.map((d, i) => `<label>${i === 0 ? 'Yetkazish turi' : '&nbsp;'}<input data-dn="${i}" value="${esc(d.name)}"></label><label>${i === 0 ? 'Narxi / yoqilgan' : '&nbsp;'}<div class="inline"><input data-dp="${i}" value="${d.price}"><input type="checkbox" data-do="${i}" ${d.on !== false ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--gold)"></div></label>`).join('')}
    </div></div>
    <div class="card"><div class="ch"><h3>To'lov turlari</h3></div><div class="form">
      ${Object.keys(S.payments).map(k => `<label class="check"><input type="checkbox" data-pay="${esc(k)}" ${S.payments[k] ? 'checked' : ''}>${esc(k)}</label>`).join('')}
      <div class="full note">Saytda Nasiya ko'rsatilmaydi — u faqat kassada ishlaydi.</div></div></div>
    <div class="card"><div class="ch"><h3>Chiqim kategoriyalari</h3></div><div class="pad"><div class="chips" id="sCats">${S.expense_cats.map((k, i) => `<button data-i="${i}">${esc(k)}<span class="x">✕</span></button>`).join('')}</div>
      <div class="inline" style="margin-top:10px"><input id="sCatN" placeholder="Yangi kategoriya"><button class="btn ghost" id="sCatA">Qo'shish</button></div></div></div>
    <div class="card"><div class="ch"><h3>Telegram bot</h3><span class="tag ${S.tg.token && S.tg.chat ? 't-ok' : 't-mute'}">${S.tg.token && S.tg.chat ? 'ulangan' : 'ulanmagan'}</span></div><div class="form" id="sTg">
      <div class="full note">Yangi buyurtmalar sizning Telegramingizga avtomatik keladi:<br>1) @BotFather → /newbot → tokenni nusxalang · 2) botingizga /start yozing · 3) "Chatni topish" bosing · 4) Saqlash.</div>
      <label class="full">Bot tokeni<input name="token" value="${esc(S.tg.token)}" placeholder="123456:ABC…" autocomplete="off"></label>
      <label class="full">Xabar boradigan chat ID<div class="inline"><input name="chat" value="${esc(S.tg.chat)}" placeholder="123456789"><button class="btn ghost" id="tgFind" type="button">Chatni topish</button></div></label>
      <div class="full" id="tgChats"></div>
      <label class="check full"><input type="checkbox" name="on_order" ${S.tg.on_order ? 'checked' : ''}>Yangi onlayn buyurtma</label>
      <label class="check full"><input type="checkbox" name="on_shift" ${S.tg.on_shift ? 'checked' : ''}>Smena yopilganda kunlik hisobot</label>
      <label class="check full"><input type="checkbox" name="on_low" ${S.tg.on_low ? 'checked' : ''}>Atir kam qolganda</label>
      <div class="full"><button class="btn ghost" id="tgTest" type="button">Test xabar yuborish</button></div></div></div>
    <div class="card"><div class="ch"><h3>Ma'lumotlar</h3></div><div class="pad"><div class="note" style="margin-bottom:10px">Barcha ma'lumotlar serverdagi bitta faylda (data/wahhid.db). Har hafta zaxira nusxa olib qo'ying.</div><a class="btn ghost" href="/api/backup">Zaxira nusxani yuklab olish</a></div></div>
  </div>`;
  const collect = () => {
    S.shop = { ...S.shop, ...formData($('#sShop')) };
    S.low_ml = num($('#sLow').value); S.volumes = $('#sVols').value.split(/[,\s]+/).map(num).filter(Boolean); S.box_price = num($('#sBox').value);
    S.delivery.forEach((d, i) => { d.name = $(`[data-dn="${i}"]`).value; d.price = num($(`[data-dp="${i}"]`).value); d.on = $(`[data-do="${i}"]`).checked; });
    $$('[data-pay]', c).forEach(i => S.payments[i.dataset.pay] = i.checked);
    S.tg = { ...S.tg, ...formData($('#sTg')) };
    return S;
  };
  $('#setSave').onclick = () => act(() => api('/api/settings', collect()), 'Sozlamalar saqlandi');
  $('#sCats').onclick = e => { const b = e.target.closest('button'); if (b) { collect(); S.expense_cats.splice(+b.dataset.i, 1); act(() => api('/api/settings', S)); } };
  $('#sCatA').onclick = () => { const v = $('#sCatN').value.trim(); if (v) { collect(); S.expense_cats.push(v); act(() => api('/api/settings', S), "Qo'shildi"); } };
  $('#tgFind').onclick = async () => {
    try { const r = await api('/api/tg/chats', { token: $('[name=token]', c).value });
      $('#tgChats').innerHTML = r.chats.length ? `<div class="chips">${r.chats.map(ch => `<button type="button" data-chat="${ch.id}">${esc(ch.title)} · ${ch.id}</button>`).join('')}</div>` : '<div class="note">Chat topilmadi — avval botga /start yozing va qayta bosing.</div>';
      $$('[data-chat]', c).forEach(b => b.onclick = () => { $('[name=chat]', c).value = b.dataset.chat; toast('Chat tanlandi — Saqlash ni bosing'); });
    } catch (e) { toast(e.message, true); }
  };
  $('#tgTest').onclick = async () => { try { await api('/api/settings', collect()); const r = await api('/api/tg/test', {}); toast(r.ok ? 'Xabar yuborildi ✓' : 'Yuborilmadi: ' + (r.description || 'token/chat ID ni tekshiring'), !r.ok); } catch (e) { toast(e.message, true); } };
}

/* ================= LOGIN / BOSHLASH ================= */
function showLogin() { $('#login').hidden = false; document.body.classList.add('booting'); }
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); $('#loginErr').textContent = '';
  try { await api('/api/login', formData(e.target)); $('#login').hidden = true; await boot(); } catch (er) { $('#loginErr').textContent = er.message; }
};
$('#logout').onclick = async () => { await api('/api/logout', {}); DB = null; showLogin(); };
$('#burger').onclick = () => document.body.classList.toggle('nav-on');
$('#sideScrim').onclick = () => document.body.classList.remove('nav-on');
addEventListener('hashchange', () => { closeModal(); render(); window.scrollTo(0, 0); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#gsearch').focus(); }
});
// global qidiruv: chek raqami → buyurtma; aks holda sotuvlar sahifasida qidiradi
$('#gsearch').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const v = e.target.value.trim(); if (!v) return;
  const o = DB.orders.find(x => x.no.toLowerCase() === v.replace(/^#/, '').toLowerCase());
  if (o) return showOrder(o.id);
  const cu = DB.customers.find(x => x.phone.includes(v.replace(/\D/g, '') || '@@'));
  if (cu) { ui.cQ = cu.phone; saveUi(); location.hash = '#/mijozlar'; return render(); }
  ui.sQ = v; ui.sPer = 'all'; saveUi(); location.hash = '#/sotuvlar'; render();
});
function noServer() {
  document.body.classList.remove('booting');
  document.body.innerHTML = `<div class="login"><div class="login-card" style="text-align:left">
    <img src="assets/logo.png" alt=""><div class="serif" style="font-size:24px;text-align:center">Server ishlamayapti</div>
    <div class="note" style="font-size:13px;line-height:1.6">Admin panel faylni ikki marta bosib emas, server orqali ochiladi:<br>
    1) Terminalda loyiha papkasiga kiring: <b>cd wahhid-app</b><br>2) <b>node server.js</b> (Node 22.5+ kerak)<br>
    3) Brauzerda: <b>http://localhost:3000/admin/</b><br>Login: admin, parol — <b>data/admin-login.txt</b></div></div></div>`;
}
async function boot() {
  if (location.protocol === 'file:') return noServer();
  try { DB = await api('/api/db'); } catch (e) { if (!/kiring/.test(e.message)) noServer(); return; }
  $('#login').hidden = true;
  document.body.classList.remove('booting');
  $('#uName').textContent = DB.me.name; $('#uRole').textContent = ROLE[DB.me.role]; $('#uAva').textContent = (DB.me.name || 'W')[0].toUpperCase();
  render();
}
boot();
// yangi buyurtmalarni har 30 soniyada tekshirish
setInterval(async () => {
  if (!DB || document.hidden || !$('#modal').hidden || document.activeElement?.matches('input,textarea,select')) return;
  const before = DB.orders.filter(o => o.status === 'new').length;
  try { const d = await api('/api/db'); const after = d.orders.filter(o => o.status === 'new').length; DB = d; if (after > before) toast(`🛍 Yangi onlayn buyurtma! (${after})`); render(); } catch {}
}, 30000);
