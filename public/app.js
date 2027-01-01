/* wahhid perfume — sayt logikasi: katalog (serverdan), razliv konstruktori, savat, buyurtma -> admin panel */
(async () => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const fmt = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ').replace(/,/g, ' ');
const som = n => fmt(n) + " so'm";
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: .08 });
const GEN = { m: 'Erkaklar uchun', w: 'Ayollar uchun', u: 'Uniseks' };
const GEN_S = { m: 'Erkak', w: 'Ayol', u: 'Uniseks' };

/* ============ OLTIN LOGO (logo.png -> shaffof oltin) ============ */
window.goldLogo = new Promise(res => {
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const lum = (a[i] + a[i + 1] + a[i + 2]) / 765, al = Math.min(1, Math.max(0, (1 - lum) * 1.25)) * (a[i + 3] / 255);
        const t = Math.sin((i / 4 % c.width) / c.width * 3);
        a[i] = 200 + 34 * t; a[i + 1] = 166 + 30 * t; a[i + 2] = 108 + 22 * t; a[i + 3] = al * 255;
      }
      x.putImageData(d, 0, 0);
      const url = c.toDataURL();
      $$('img.goldlogo').forEach(el => el.src = url);
      res(c);
    } catch (e) { res(null); }
  };
  img.onerror = () => res(null);
  img.src = 'assets/logo.png';
});

/* ============ MA'LUMOT: serverdan (admin paneldagi narx va qoldiq) ============ */
let P = [], VOLS = [10, 20, 30, 50, 100], BOX = 15000, DELIVERY = [], PAY = ['Click', 'Payme', 'Karta', 'Naqd'];
try {
  const r = await fetch('/api/public/catalog');
  if (!r.ok) throw 0;
  const d = await r.json();
  P = d.perfumes; VOLS = d.volumes; BOX = d.box_price; DELIVERY = d.delivery; PAY = d.payments;
} catch (e) {
  console.warn('Katalog serverdan yuklanmadi');
  const msg = location.protocol === 'file:' ? 'Sayt server orqali ochiladi: terminalda <b>node server.js</b>, keyin <b>http://localhost:3000</b>' : 'Katalog yuklanmadi. Sahifani yangilang.'; const g = $('#grid'); if (g) g.innerHTML = '<p style="color:var(--ink2)">' + msg + '</p>'; const rl = $('#rzList'); if (rl) rl.innerHTML = '<p style="color:var(--nightink2);padding:14px">' + msg + '</p>';
}
const PACKS = [{ id: 'spray', name: 'Sprey flakon', price: 0 }, { id: 'gift', name: "Sovg'a qutisi", price: BOX }];
const byId = id => P.find(p => p.id === id);
const volsOf = p => VOLS.filter(v => p.prices[v] != null);
const okVol = (p, v) => p.prices[v] != null && v <= p.stock;
const firstVol = p => volsOf(p).find(v => okVol(p, v)) || volsOf(p)[0] || VOLS[0];
const inStock = p => volsOf(p).some(v => okVol(p, v));

/* ============ SVG FLAKON ============ */
let uid = 0;
function bottle(color) {
  const k = 'b' + (++uid);
  return `<svg viewBox="0 0 120 170" aria-hidden="true"><defs>
    <linearGradient id="${k}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".2" stop-color="#fff" stop-opacity=".08"/><stop offset=".55" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient>
    <linearGradient id="${k}l" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".85"/><stop offset="1" stop-color="${color}"/></linearGradient>
    <linearGradient id="${k}s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
    <linearGradient id="${k}a" x1="0" x2="1"><stop offset="0" stop-color="#7a5a2c"/><stop offset=".35" stop-color="#f0d6a2"/><stop offset=".6" stop-color="#b08d57"/><stop offset="1" stop-color="#5d4320"/></linearGradient>
    <linearGradient id="${k}c" x1="0" x2="1"><stop offset="0" stop-color="#050505"/><stop offset=".3" stop-color="#444"/><stop offset=".45" stop-color="#151515"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
  <rect x="38" y="4" width="44" height="36" rx="5" fill="url(#${k}c)"/><rect x="42" y="39" width="36" height="5" rx="1" fill="url(#${k}a)"/><rect x="51" y="44" width="18" height="10" fill="url(#${k}a)"/>
  <rect x="14" y="53" width="92" height="112" rx="11" fill="#fff" fill-opacity=".35" stroke="#000" stroke-opacity=".12"/>
  <rect x="21" y="78" width="78" height="80" rx="6" fill="url(#${k}l)"/><rect x="21" y="78" width="78" height="80" rx="6" fill="url(#${k}s)"/>
  <ellipse cx="60" cy="78.5" rx="38" ry="2" fill="#fff" opacity=".45"/><rect x="14" y="53" width="92" height="112" rx="11" fill="url(#${k}g)"/>
  <text x="60" y="124" text-anchor="middle" font-family="Bodoni Moda,Didot,Georgia,serif" font-style="italic" font-size="30" fill="#fff" fill-opacity=".85">W</text>
  <rect x="19" y="60" width="4" height="98" rx="2" fill="#fff" opacity=".6"/></svg>`;
}

/* ============ SAVAT ============ */
let cart = [];
try { cart = JSON.parse(localStorage.getItem('wahhid_cart') || '[]').filter(l => byId(l.id) && byId(l.id).prices[l.ml] != null); } catch (e) { cart = []; }
const save = () => { try { localStorage.setItem('wahhid_cart', JSON.stringify(cart)); } catch (e) {} };
const linePrice = l => (byId(l.id).prices[l.ml] + (l.pack === 'gift' ? BOX : 0)) * l.qty;
const subtotal = () => cart.reduce((s, l) => s + linePrice(l), 0);
const count = () => cart.reduce((s, l) => s + l.qty, 0);
function addToCart(id, ml, pack = 'spray') {
  const p = byId(id);
  const have = cart.filter(l => l.id === id).reduce((s, l) => s + l.ml * l.qty, 0);
  if (have + ml > p.stock) return toast(`${p.name}: omborda faqat ${p.stock} ml qoldi`);
  const ex = cart.find(l => l.id === id && l.ml === ml && l.pack === pack);
  if (ex) ex.qty++; else cart.push({ id, ml, pack, qty: 1 });
  save(); updateBadge(true);
  toast(`${p.name} · ${ml} ml savatga qo'shildi`, true);
  if ($('#drawer').classList.contains('on')) renderDrawer();
}
function updateBadge(bump) {
  $('#cartCnt').textContent = count();
  if (bump) { const b = $('#cartBtn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
}
let toastT;
function toast(t, withBtn) {
  $('#toastTxt').textContent = t; $('#toastBtn').hidden = !withBtn; $('#toast').classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 2800);
}

/* ============ MARQUEE ============ */
if ($('#marquee')) { const b = [...new Set(P.map(p => p.brand))]; $('#marquee').innerHTML = [...b, ...b].map(x => `<span>${esc(x)}</span>`).join(''); }

/* ============ RAZLIV KONSTRUKTORI ============ */
const rz = { id: P[0]?.id, ml: P[0] ? firstVol(P[0]) : 10, pack: 'spray' };
const VIAL = { top: 140, bottom: 414 };
const vMin = () => Math.min(...VOLS) / 2, vMax = () => Math.max(...VOLS);
function vialY(ml) { const t = (Math.log(ml) - Math.log(vMin())) / (Math.log(vMax()) - Math.log(vMin())); return VIAL.bottom - t * (VIAL.bottom - VIAL.top); }
function renderRz() {
  const p = byId(rz.id); if (!p) return;
  $$('.rz-item').forEach(b => b.classList.toggle('on', b.dataset.id === rz.id));
  $('#rzBrand').textContent = p.brand; $('#rzName').textContent = p.name;
  $('#rzGen').textContent = GEN[p.g] + (p.notes.length ? ' · ' + p.notes.join(', ') : '');
  $('#rzStock').textContent = p.stock < vMax() ? (p.stock > 0 ? `omborda ${p.stock} ml qoldi` : 'tugagan') : '';
  $('#rzVols').innerHTML = VOLS.map(v => `<button data-v="${v}" class="${v === rz.ml ? 'on' : ''}" ${okVol(p, v) ? '' : 'disabled'}>${v}<small>ml</small></button>`).join('');
  $('#rzPacks').innerHTML = PACKS.map(k => `<button data-p="${k.id}" class="${k.id === rz.pack ? 'on' : ''}">${k.name}<small>${k.price ? '+' + fmt(k.price) : 'bepul'}</small></button>`).join('');
  const base = p.prices[rz.ml] || 0;
  $('#rzPrice').textContent = base ? som(base + (rz.pack === 'gift' ? BOX : 0)) : '—';
  const per = base / rz.ml, v0 = volsOf(p)[0], perBase = p.prices[v0] / v0, disc = Math.round((1 - per / perBase) * 100);
  $('#rzPer').innerHTML = base ? (disc > 0 ? `<b>−${disc}% tejaysiz</b>` : '') + `1 ml = ${fmt(per)}` : '';
  $('#rzAdd').disabled = !okVol(p, rz.ml);
  $('#rzAdd').textContent = inStock(p) ? "Savatga qo'shish" : 'Tugagan — tez orada';
  const y = vialY(rz.ml), liq = $('#vialLiquid');
  liq.setAttribute('y', y); liq.setAttribute('height', VIAL.bottom + 10 - y); liq.setAttribute('fill', p.color);
  $('#vialSurface').setAttribute('cy', y);
  $('#vialMl').textContent = rz.ml; $('#vialName').textContent = p.name;
  $('#vialNotes').innerHTML = p.notes.map(n => `<span>${esc(n)}</span>`).join('');
}
if ($('#rzList')) {
  $('#vialTicks').innerHTML = VOLS.map(v => { const y = vialY(v); return `<line x1="150" x2="164" y1="${y}" y2="${y}" stroke="#fff" stroke-opacity=".4"/><text x="146" y="${y + 3}" text-anchor="end">${v}</text>`; }).join('');
  $('#rzList').innerHTML = P.map(p => `<button class="rz-item" data-id="${p.id}"><span class="dot" style="background:radial-gradient(circle at 35% 30%,#fff8,transparent 50%),${p.color}"></span>
    <span><b>${esc(p.name)}</b><small>${esc(p.brand)}</small></span><span class="from">${inStock(p) ? fmt(p.prices[firstVol(p)] / 1000) + 'k dan' : 'tugagan'}</span></button>`).join('');
  $('#rzList').addEventListener('click', e => { const b = e.target.closest('.rz-item'); if (!b) return; rz.id = b.dataset.id; const p = byId(rz.id); if (!okVol(p, rz.ml)) rz.ml = firstVol(p); renderRz(); });
  $('#rzVols').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { rz.ml = +b.dataset.v; renderRz(); } });
  $('#rzPacks').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { rz.pack = b.dataset.p; renderRz(); } });
  $('#rzAdd').addEventListener('click', () => addToCart(rz.id, rz.ml, rz.pack));
  // flakonni sudrab hajm tanlash
  const svg = $('#vialSvg'); let drag = false;
  const pick = e => {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const y = pt.matrixTransform(svg.getScreenCTM().inverse()).y, p = byId(rz.id);
    const best = VOLS.filter(v => okVol(p, v)).sort((a, b) => Math.abs(vialY(a) - y) - Math.abs(vialY(b) - y))[0];
    if (best && best !== rz.ml) { rz.ml = best; renderRz(); }
  };
  svg.addEventListener('pointerdown', e => { drag = true; svg.setPointerCapture(e.pointerId); pick(e); });
  svg.addEventListener('pointermove', e => drag && pick(e));
  svg.addEventListener('pointerup', () => drag = false);
  const q = new URLSearchParams(location.search).get('p');
  if (q && byId(q)) { rz.id = q; rz.ml = firstVol(byId(q)); }
  renderRz();
}

/* ============ KATALOG ============ */
const cardSel = {};
function card(p) {
  cardSel[p.id] ??= firstVol(p);
  const tag = !inStock(p) ? '<span class="tag lo">Tugagan</span>' : p.stock < 30 ? `<span class="tag lo">${p.stock} ml qoldi</span>` : p.tag ? `<span class="tag">${esc(p.tag)}</span>` : '';
  return `<article class="pc reveal ${inStock(p) ? '' : 'off'}" data-id="${p.id}" data-g="${p.g}">
    <div class="img">${tag}<span class="gen">${GEN_S[p.g]}</span>${bottle(p.color)}</div>
    <div class="body"><div class="brandn">${esc(p.brand)}</div><h3>${esc(p.name)}</h3><div class="nt">${p.notes.map(esc).join(' · ')}</div>
      <div class="mini">${VOLS.map(v => `<button data-v="${v}" class="${v === cardSel[p.id] ? 'on' : ''}" ${okVol(p, v) ? '' : 'disabled'}>${v}</button>`).join('')}</div>
      <div class="foot"><div><b class="pp">${p.prices[cardSel[p.id]] ? som(p.prices[cardSel[p.id]]) : '—'}</b><small class="pm">${cardSel[p.id]} ml</small></div>
        <button class="add" aria-label="Savatga qo'shish" ${inStock(p) ? '' : 'disabled'}><svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></div></div></article>`;
}
const grid = $('#grid');
const cat = { q: '', g: 'all', brand: '', sort: 'pop' };
function renderGrid() {
  if (!grid) return;
  let list = P.slice();
  if (grid.dataset.limit) list = list.filter(inStock).slice(0, +grid.dataset.limit);
  else {
    const q = cat.q.toLowerCase();
    list = list.filter(p => (cat.g === 'all' || p.g === cat.g) && (!cat.brand || p.brand === cat.brand) && (!q || (p.name + ' ' + p.brand + ' ' + p.notes.join(' ')).toLowerCase().includes(q)));
    const pr = p => p.prices[firstVol(p)] / firstVol(p);
    if (cat.sort === 'cheap') list.sort((a, b) => pr(a) - pr(b));
    if (cat.sort === 'exp') list.sort((a, b) => pr(b) - pr(a));
    if (cat.sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    list.sort((a, b) => inStock(b) - inStock(a));
    $('#catCount').textContent = `${list.length} ta atir`;
  }
  grid.innerHTML = list.map(card).join('') || '<p style="color:var(--ink2);grid-column:1/-1;padding:40px 0;text-align:center">Hech narsa topilmadi. Boshqa so\'z bilan qidirib ko\'ring.</p>';
  observe();
}
if (grid) {
  grid.addEventListener('click', e => {
    const c = e.target.closest('.pc'); if (!c) return;
    const p = byId(c.dataset.id), vb = e.target.closest('.mini button');
    if (vb) {
      cardSel[p.id] = +vb.dataset.v;
      c.querySelectorAll('.mini button').forEach(b => b.classList.toggle('on', b === vb));
      c.querySelector('.pp').textContent = som(p.prices[cardSel[p.id]]); c.querySelector('.pm').textContent = cardSel[p.id] + ' ml';
      return;
    }
    const ab = e.target.closest('.add');
    if (ab) {
      addToCart(p.id, cardSel[p.id]);
      ab.classList.add('done'); ab.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg>';
      setTimeout(() => { ab.classList.remove('done'); ab.innerHTML = '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'; }, 1400);
      return;
    }
    if (e.target.closest('.img, h3')) quickView(p.id);
  });
  if ($('#catQ')) {
    $('#catBrand').innerHTML = '<option value="">Barcha brendlar</option>' + [...new Set(P.map(p => p.brand))].sort().map(b => `<option>${esc(b)}</option>`).join('');
    const q0 = new URLSearchParams(location.search);
    if (q0.get('g')) cat.g = q0.get('g');
    $$('#filters button').forEach(b => b.classList.toggle('on', b.dataset.f === cat.g));
    $('#catQ').addEventListener('input', e => { cat.q = e.target.value; renderGrid(); });
    $('#catBrand').addEventListener('change', e => { cat.brand = e.target.value; renderGrid(); });
    $('#catSort').addEventListener('change', e => { cat.sort = e.target.value; renderGrid(); });
    $('#filters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cat.g = b.dataset.f; $$('#filters button').forEach(x => x.classList.toggle('on', x === b)); renderGrid(); });
  }
  renderGrid();
}

/* ============ TEZ KO'RISH (atir oynasi) ============ */
const pv = document.createElement('div'); pv.className = 'pv-wrap'; pv.innerHTML = '<div class="pv" role="dialog"></div>'; document.body.appendChild(pv);
function quickView(id) {
  const p = byId(id); const st = { ml: firstVol(p), pack: 'spray' };
  const draw = () => {
    const price = (p.prices[st.ml] || 0) + (st.pack === 'gift' ? BOX : 0);
    pv.firstChild.innerHTML = `<button class="xbtn pv-x" aria-label="Yopish"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="pv-img">${bottle(p.color)}</div>
      <div class="pv-body"><div class="brandn">${esc(p.brand)}</div><h3>${esc(p.name)}</h3><div class="g">${GEN[p.g]}</div>
        ${p.descr ? `<p class="d">${esc(p.descr)}</p>` : ''}
        ${p.notes.length ? `<div class="pv-notes">${p.notes.map(n => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
        <div class="opt"><h5>Hajm ${p.stock < vMax() && p.stock > 0 ? `<span>omborda ${p.stock} ml</span>` : ''}</h5><div class="vols">${VOLS.map(v => `<button data-v="${v}" class="${v === st.ml ? 'on' : ''}" ${okVol(p, v) ? '' : 'disabled'}>${v}<small>ml</small></button>`).join('')}</div></div>
        <div class="opt"><h5>Qadoq</h5><div class="packs">${PACKS.map(k => `<button data-p="${k.id}" class="${k.id === st.pack ? 'on' : ''}">${k.name}<small>${k.price ? '+' + fmt(k.price) : 'bepul'}</small></button>`).join('')}</div></div>
        <div class="pv-foot"><div class="price">${price ? som(price) : '—'}</div><button class="btn dark" id="pvAdd" ${okVol(p, st.ml) ? '' : 'disabled'}>Savatga qo'shish</button></div>
        <div class="pv-perks"><span>✓ 100% original, flakondan quyiladi</span><span>✓ Har buyurtmaga probnik sovg'a</span></div></div>`;
  };
  draw(); pv.classList.add('on'); document.body.classList.add('lock');
  pv.onclick = e => {
    if (e.target === pv || e.target.closest('.pv-x')) { pv.classList.remove('on'); document.body.classList.remove('lock'); return; }
    const v = e.target.closest('[data-v]'), k = e.target.closest('[data-p]');
    if (v) { st.ml = +v.dataset.v; draw(); }
    if (k) { st.pack = k.dataset.p; draw(); }
    if (e.target.closest('#pvAdd')) { addToCart(p.id, st.ml, st.pack); pv.classList.remove('on'); document.body.classList.remove('lock'); }
  };
}

/* ============ SAVAT DRAWER ============ */
let step = 1;
const form = { name: '', phone: '', del: DELIVERY[0]?.id || 'tash', pay: PAY[0] || 'Naqd', addr: '', website: '' };
let lastOrder = null, sending = false;
function openCart() { renderDrawer(); $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); document.body.classList.add('lock'); }
function closeCart() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); document.body.classList.remove('lock'); if (step === 3) step = 1; }
$('#cartBtn').onclick = openCart; $('#toastBtn').onclick = openCart;
$('#dClose').onclick = closeCart; $('#scrim').onclick = closeCart;
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCart(); pv.classList.remove('on'); } });
const delPrice = () => DELIVERY.find(d => d.id === form.del)?.price || 0;
const GIFT = '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/></svg>';

function renderDrawer() {
  $$('#dSteps span').forEach((s, i) => s.classList.toggle('on', i < step));
  $('#dCount').textContent = cart.length && step < 3 ? `${count()} ta` : '';
  $('#dTitle').firstChild.textContent = step === 2 ? 'Rasmiylashtirish' : step === 3 ? 'Rahmat!' : 'Savat';
  const body = $('#dBody'), foot = $('#dFoot');
  if (step === 3) {
    body.innerHTML = `<div class="done-box"><div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></svg></div>
      <h4>Buyurtmangiz qabul qilindi</h4><div class="no">№ ${esc(lastOrder.no)}</div>
      <p>Jami: <b>${som(lastOrder.total)}</b>.<br>Operatorimiz tez orada <b>${esc(form.phone)}</b> raqamiga qo'ng'iroq qilib, buyurtmani tasdiqlaydi.</p></div>`;
    foot.innerHTML = `<a class="btn gold full" href="buyurtmalarim.html">Buyurtma holatini kuzatish</a><button class="btn line full" style="margin-top:8px" id="dDone">Saytga qaytish</button>`;
    $('#dDone').onclick = closeCart; return;
  }
  if (!cart.length) {
    body.innerHTML = `<div class="empty">${bottle('#e9dcc6')}<h4>Savat hozircha bo'sh</h4><p>Razliv konstruktoridan yoki katalogdan atir tanlang.</p></div>`;
    foot.innerHTML = `<a class="btn dark full" href="katalog.html">Katalogga o'tish</a>`; return;
  }
  if (step === 1) {
    body.innerHTML = cart.map((l, i) => {
      const p = byId(l.id);
      return `<div class="ci" data-i="${i}"><div class="th">${bottle(p.color)}</div><div>
        <div class="t"><div><div class="brandn">${esc(p.brand)}</div><h4>${esc(p.name)}</h4></div><button class="rm" data-a="rm" aria-label="O'chirish"><svg class="i" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="mls">${VOLS.map(v => `<button data-a="ml" data-v="${v}" class="${v === l.ml ? 'on' : ''}" ${okVol(p, v) ? '' : 'disabled'}>${v} ml</button>`).join('')}</div>
        <div class="pk"><label><input type="checkbox" data-a="gift" ${l.pack === 'gift' ? 'checked' : ''}> Sovg'a qutisi (+${fmt(BOX)})</label></div>
        <div class="b2"><div class="qty"><button data-a="dec">−</button><span>${l.qty}</span><button data-a="inc">+</button></div>
          <div class="lp">${som(linePrice(l))}<small>1 ml = ${fmt(p.prices[l.ml] / l.ml)}</small></div></div></div></div>`;
    }).join('') + `<div class="bonusline">${GIFT}Buyurtmangizga probnik sovg'a qo'shiladi</div>`;
    foot.innerHTML = `<div class="sum"><div class="tot"><span>Mahsulotlar</span><b>${som(subtotal())}</b></div></div>
      <button class="btn dark full" id="dNext">Rasmiylashtirish <svg class="i" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>`;
    $('#dNext').onclick = () => { step = 2; renderDrawer(); $('#dBody').scrollTop = 0; };
    return;
  }
  body.innerHTML = `<div class="fgrid">
    <label>Ismingiz<input id="fName" autocomplete="name" placeholder="Ism" value="${esc(form.name)}"></label>
    <label>Telefon<input id="fPhone" type="tel" autocomplete="tel" inputmode="tel" placeholder="+998 __ ___ __ __" value="${esc(form.phone)}"></label>
    <input id="fWeb" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
    <label>Yetkazish<div class="radios">${DELIVERY.map(d => `<label><input type="radio" name="del" value="${d.id}" ${d.id === form.del ? 'checked' : ''}>${esc(d.name)}<span>${d.price ? fmt(d.price) : 'bepul'}</span></label>`).join('')}</div></label>
    <label id="addrWrap" ${form.del === 'self' ? 'hidden' : ''}>Manzil<textarea id="fAddr" placeholder="Shahar, ko'cha, uy, mo'ljal">${esc(form.addr)}</textarea></label>
    <label>To'lov<div class="radios two">${PAY.map(p => `<label><input type="radio" name="pay" value="${p}" ${p === form.pay ? 'checked' : ''}>${p}</label>`).join('')}</div></label>
  </div>`;
  const totals = () => `<div class="sum"><div><span>Mahsulotlar (${count()})</span><span>${som(subtotal())}</span></div>
    <div><span>Yetkazish</span><span>${delPrice() ? som(delPrice()) : 'bepul'}</span></div><div><span>Probnik</span><span style="color:var(--gold)">sovg'a</span></div>
    <div class="tot"><span>Jami</span><b>${som(subtotal() + delPrice())}</b></div></div>`;
  foot.innerHTML = `<div id="dTot">${totals()}</div><button class="btn gold full" id="dSend">Buyurtma berish</button>
    <button class="btn full" style="height:40px;color:var(--ink2);margin-top:4px" id="dBack">← Savatga qaytish</button>`;
  $('#dBack').onclick = () => { step = 1; renderDrawer(); };
  body.oninput = e => {
    if (e.target.id === 'fName') form.name = e.target.value;
    if (e.target.id === 'fPhone') { e.target.value = maskPhone(e.target.value); form.phone = e.target.value; }
    if (e.target.id === 'fAddr') form.addr = e.target.value;
    if (e.target.id === 'fWeb') form.website = e.target.value;
    e.target.classList.remove('err');
  };
  body.onchange = e => {
    if (e.target.name === 'del') { form.del = e.target.value; $('#addrWrap').hidden = form.del === 'self'; $('#dTot').innerHTML = totals(); }
    if (e.target.name === 'pay') form.pay = e.target.value;
  };
  $('#dSend').onclick = submit;
}
function maskPhone(v) {
  let d = v.replace(/\D/g, ''); if (!d) return '';
  if (!d.startsWith('998')) d = '998'.startsWith(d) ? '998' : '998' + d;
  d = d.slice(0, 12);
  return '+' + [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean).join(' ');
}
async function submit() {
  const bad = (sel, msg) => { const el = $(sel); el.classList.add('err'); el.focus(); toast(msg); };
  if (!form.name.trim()) return bad('#fName', 'Ismingizni kiriting');
  if (form.phone.replace(/\D/g, '').length !== 12) return bad('#fPhone', "Telefon raqamini to'liq kiriting");
  if (form.del !== 'self' && !form.addr.trim()) return bad('#fAddr', 'Yetkazish manzilini kiriting');
  if (sending) return; sending = true;
  const btn = $('#dSend'); btn.disabled = true; btn.textContent = 'Yuborilmoqda…';
  try {
    const r = await fetch('/api/public/orders', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: form.name, phone: form.phone, delivery: form.del, address: form.addr, payment: form.pay, website: form.website,
        items: cart.map(l => ({ id: l.id, ml: l.ml, qty: l.qty, box: l.pack === 'gift' })) }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Xatolik');
    lastOrder = j; saveMine(j.no, form.phone); cart = []; save(); updateBadge(); step = 3; renderDrawer();
  } catch (e) {
    toast(e.message === 'Failed to fetch' ? "Internet aloqasini tekshiring" : e.message);
    btn.disabled = false; btn.textContent = 'Buyurtma berish';
  } finally { sending = false; }
}
$('#dBody').addEventListener('click', e => {
  if (step !== 1) return;
  const b = e.target.closest('[data-a]'); if (!b) return;
  const i = +e.target.closest('.ci').dataset.i, l = cart[i], a = b.dataset.a;
  if (a === 'rm') cart.splice(i, 1);
  else if (a === 'inc') { const p = byId(l.id), have = cart.filter(x => x.id === l.id).reduce((s, x) => s + x.ml * x.qty, 0); if (have + l.ml > p.stock) return toast(`Omborda faqat ${p.stock} ml qoldi`); l.qty++; }
  else if (a === 'dec') { l.qty--; if (!l.qty) cart.splice(i, 1); }
  else if (a === 'ml') l.ml = +b.dataset.v;
  else if (a === 'gift') l.pack = b.checked ? 'gift' : 'spray';
  else return;
  const merged = [];
  cart.forEach(x => { const m = merged.find(y => y.id === x.id && y.ml === x.ml && y.pack === x.pack); m ? m.qty += x.qty : merged.push(x); });
  cart = merged; save(); updateBadge(); renderDrawer();
});

/* ============ MENING BUYURTMALARIM (tarix + holat) ============ */
function mine() { try { return JSON.parse(localStorage.getItem('wahhid_my_orders') || '[]'); } catch (e) { return []; } }
function saveMine(no, phone) {
  const l = mine().filter(x => x.no !== no); l.unshift({ no, phone });
  try { localStorage.setItem('wahhid_my_orders', JSON.stringify(l.slice(0, 30))); } catch (e) {}
}
const TRACK = [['new', 'Qabul qilindi'], ['confirmed', 'Tasdiqlandi'], ['packed', "Yig'ildi"], ['shipping', "Yo'lda"], ['done', 'Yetkazildi']];
const TRACK_TXT = { new: "Buyurtmangiz qabul qilindi. Operator tez orada qo'ng'iroq qiladi.", confirmed: 'Buyurtma tasdiqlandi, atiringiz quyilmoqda.', packed: "Buyurtma qadoqlandi va jo'natishga tayyor.",
  shipping: "Buyurtma yo'lda — tez orada yetib boradi.", done: 'Buyurtma yetkazildi. Xaridingiz uchun rahmat!', cancelled: 'Buyurtma bekor qilindi.' };
const dts = iso => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
async function renderTrack() {
  const box = $('#trackList'); if (!box) return;
  const l = mine();
  if (!l.length) { box.innerHTML = `<div class="tr-empty">${bottle('#e9dcc6')}<h4>Hozircha buyurtmalar yo'q</h4><p>Shu qurilmadan berilgan buyurtmalar bu yerda avtomatik chiqadi. Boshqa joydan bergan bo'lsangiz — yuqorida № va telefon orqali qo'shing.</p><a class="btn dark" href="katalog.html">Katalogga o'tish</a></div>`; return; }
  try {
    const r = await fetch('/api/public/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list: l }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error);
    box.innerHTML = j.orders.map(o => {
      if (o.missing) return `<div class="tr-card"><div class="tr-h"><b>№ ${esc(o.no)}</b><span class="st cancelled">Topilmadi</span></div><p class="tr-msg">Bu raqam va telefon bo'yicha buyurtma topilmadi.</p><button class="tr-rm" data-rm="${esc(o.no)}">Ro'yxatdan olib tashlash</button></div>`;
      const idx = TRACK.findIndex(t => t[0] === o.status), canc = o.status === 'cancelled';
      return `<div class="tr-card ${canc ? 'canc' : ''}">
        <div class="tr-h"><div><b>№ ${esc(o.no)}</b><small>${dts(o.created)}</small></div><span class="st ${o.status}">${canc ? 'Bekor qilindi' : TRACK[idx]?.[1] || ''}</span></div>
        ${canc ? '' : `<div class="tr-steps">${TRACK.map((t, i) => `<div class="${i < idx ? 'ok' : i === idx ? 'now' : ''}"><i></i><span>${t[1]}</span></div>`).join('')}</div>`}
        <p class="tr-msg">${TRACK_TXT[o.status] || ''}</p>
        <div class="tr-items">${o.items.map(i => `<div><span>${esc(i.name)} · ${i.ml} ml${i.box ? " + sovg'a qutisi" : ''}${i.qty > 1 ? ' × ' + i.qty : ''}</span><span>${fmt(i.price * i.qty)}</span></div>`).join('')}</div>
        <div class="tr-f"><span>${esc(o.delivery)} · ${esc(o.payment)}${o.paid ? " · to'langan" : ''}</span><b>${som(o.total)}</b></div>
      </div>`;
    }).join('') + `<p class="tr-help">Savol bo'lsa: <a href="tel:${esc(j.phone.replace(/[^+\d]/g, ''))}">${esc(j.phone)}</a></p>`;
    $$('[data-rm]').forEach(b => b.onclick = () => { try { localStorage.setItem('wahhid_my_orders', JSON.stringify(mine().filter(x => x.no !== b.dataset.rm))); } catch (e) {} renderTrack(); });
  } catch (e) { box.innerHTML = `<p class="tr-msg">Ma'lumot yuklanmadi. Sahifani yangilang.</p>`; }
}
if ($('#trackList')) {
  $('#trForm').addEventListener('submit', e => {
    e.preventDefault();
    const no = $('#trNo').value.trim().toUpperCase().replace(/^#/, ''), ph = $('#trPhone').value;
    if (!no) return toast('Buyurtma raqamini kiriting');
    if (ph.replace(/\D/g, '').length !== 12) return toast("Telefon raqamini to'liq kiriting");
    saveMine(no, ph); $('#trNo').value = ''; renderTrack();
  });
  $('#trPhone').addEventListener('input', e => e.target.value = maskPhone(e.target.value));
  renderTrack();
  setInterval(() => { if (!document.hidden) renderTrack(); }, 30000);
}

/* ============ HEADER / MENYU / REVEAL ============ */
const hdr = $('#top');
const onScroll = () => hdr.classList.toggle('solid', scrollY > 40 || document.body.classList.contains('page'));
addEventListener('scroll', onScroll, { passive: true }); onScroll();
$('#burger').onclick = () => $('#mmenu').classList.toggle('on');
$('#mmenu').onclick = e => { if (e.target.tagName === 'A') $('#mmenu').classList.remove('on'); };
function observe() { $$('.reveal:not(.in)').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); }); }
observe();
updateBadge();
if ($('#stage')) setTimeout(() => { if (!$('#stage').classList.contains('on')) document.body.classList.add('no3d'); }, 8000);
})();
