const CUR = 'K'; let FEE = 25, FREE_OVER = 300; // Zambian kwacha
const ITEMS = [
  {id:1, n:'Smash burger combo', s:'Burger Yard', c:'food', p:95, e:'🍔', t:'20–30'},
  {id:2, n:'Nshima and chicken', s:"Mama's Kitchen", c:'food', p:70, e:'🍗', t:'25–35'},
  {id:3, n:'Margherita pizza', s:'Slice Lab', c:'food', p:120, e:'🍕', t:'25–35'},
  {id:4, n:'Fresh vegetable basket', s:'Green Market', c:'groceries', p:150, e:'🥬', t:'30–40'},
  {id:5, n:'Milk, eggs and bread', s:'Corner Mart', c:'groceries', p:110, e:'🥚', t:'15–25'},
  {id:6, n:'Pain relief tablets', s:'CityCare Pharmacy', c:'pharmacy', p:45, e:'💊', t:'20–30'},
  {id:7, n:'Vitamin C pack', s:'CityCare Pharmacy', c:'pharmacy', p:85, e:'🍊', t:'20–30'},
  {id:8, n:'Same-day parcel, up to 5 kg', s:'Zippa Parcel', c:'parcels', p:60, e:'📦', t:'30–45'}
];
const $ = s => document.querySelector(s);
const money = n => CUR + n.toFixed(2);
const cart = {};
let cat = 'all';

function calc() {
  const ids = Object.keys(cart);
  const count = ids.reduce((a, k) => a + cart[k], 0);
  const sub = ids.reduce((a, k) => a + cart[k] * ITEMS.find(i => i.id == k).p, 0);
  const fee = !count || sub >= FREE_OVER ? 0 : FEE;
  return {ids, count, sub, fee, total: sub + fee};
}

function renderItems() {
  $('#grid').innerHTML = ITEMS.filter(i => cat === 'all' || i.c === cat).map(i =>
    `<article class="item"><div class="em">${i.e}</div><h3>${i.n}</h3><p>${i.s}</p><p>Arrives in ${i.t} min</p>
     <div class="row"><b>${money(i.p)}</b><button data-add="${i.id}">Add to cart</button></div></article>`).join('');
}

function renderCart() {
  const c = calc();
  $('#cartCount').textContent = c.count;
  $('#lines').innerHTML = c.ids.length ? c.ids.map(k => {
    const i = ITEMS.find(x => x.id == k);
    return `<div class="line"><div class="em">${i.e}</div><div>${i.n}<small>${money(i.p)}</small></div>
      <div class="qty"><button data-dec="${k}" aria-label="Remove one">-</button><span>${cart[k]}</span><button data-inc="${k}" aria-label="Add one">+</button></div></div>`;
  }).join('') : '<p class="empty">Your cart is empty. Add something from the shop.</p>';
  $('#sub').textContent = money(c.sub);
  $('#fee').textContent = c.fee ? money(c.fee) : 'Free';
  $('#tot').textContent = money(c.total);
}

let tt;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2800);
}
const openCart = o => document.body.classList.toggle('open', o);

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.add) { cart[d.add] = (cart[d.add] || 0) + 1; renderCart(); toast('Added to cart'); }
  if (d.inc) { cart[d.inc]++; renderCart(); }
  if (d.dec) { if (--cart[d.dec] <= 0) delete cart[d.dec]; renderCart(); }
  if (d.cat) {
    cat = d.cat; renderItems();
    document.querySelectorAll('#chips button').forEach(x => x.classList.toggle('on', x === b));
  }
});
$('#cartBtn').onclick = () => openCart(true);
$('#closeCart').onclick = $('#scrim').onclick = () => openCart(false);
$('#addr').onsubmit = e => {
  e.preventDefault();
  $('#deliverTo').textContent = 'Delivering to ' + $('#addrIn').value;
  locate($('#addrIn').value);
  $('#shop').scrollIntoView();
};

$('#checkout').onclick = async () => {
  const c = calc();
  if (!c.ids.length) return toast('Add an item before placing your order');
  const address = $('#addrIn').value.trim(), name = $('#cName').value.trim(), phone = $('#cPhone').value.trim();
  if (!address) { openCart(false); window.scrollTo({top: 0}); $('#addrIn').focus(); return toast('Enter your delivery address first'); }
  if (!name || !phone) return toast('Enter your name and phone number');
  if (!located) await locate(address);
  const items = c.ids.map(k => { const i = ITEMS.find(x => x.id == k); return {name: i.n, qty: cart[k], price: i.p}; });
  try {
    const r = await fetch('/api/orders', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name, phone, address, payment: $('#cPay').value, items, total: c.total, lat: located ? HOME[0] : null, lng: located ? HOME[1] : null})});
    if (r.status === 401) return location.replace('login.html');
    if (r.status === 503) return toast((await r.json()).error);
    if (!r.ok) throw new Error('rejected');
    followOrder((await r.json()).id);
    toast('Order placed. Follow your courier above.');
  } catch { runTracker(); toast('Server is offline, so this is a demo delivery'); }
  c.ids.forEach(k => delete cart[k]); renderCart(); openCart(false); window.scrollTo({top: 0});
};

/* Tracker: demo animation, or live status from the server */
/* Map: Leaflet with OpenStreetMap tiles (free, no API key) */
const SHOP = [-15.41, 28.287];            // demo shop in Lusaka
let HOME = [-15.425, 28.305], located = false, pts = [], cum = [];
const map = L.map('map', {scrollWheelZoom: false}).setView(SHOP, 14);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'}).addTo(map);
const pin = e => L.divIcon({className: 'pin', html: e, iconSize: [32, 32], iconAnchor: [16, 16]});
L.marker(SHOP, {icon: pin('🏪')}).addTo(map);
const homePin = L.marker(HOME, {icon: pin('🏠')}).addTo(map);
const riderPin = L.marker(SHOP, {icon: pin('🛵'), zIndexOffset: 500}).addTo(map);
const line = L.polyline([], {color: '#2338F5', weight: 4, dashArray: '2 10'}).addTo(map);

function setPts(p) {
  pts = p; cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + map.distance(p[i - 1], p[i]));
  line.setLatLngs(p); map.fitBounds(line.getBounds(), {padding: [30, 30]});
}
async function setRoute(home) {            // real road route from the free OSRM demo server
  HOME = home; homePin.setLatLng(home); setPts([SHOP, home]);
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${SHOP[1]},${SHOP[0]};${home[1]},${home[0]}?overview=full&geometries=geojson`);
    setPts((await r.json()).routes[0].geometry.coordinates.map(c => [c[1], c[0]]));
  } catch { /* keep the straight line */ }
}
async function locate(addr) {              // address to map position (Nominatim, Zambia only)
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=zm&q=' + encodeURIComponent(addr));
    const j = await r.json();
    if (j[0]) { located = true; return setRoute([+j[0].lat, +j[0].lon]); }
    toast('Address not found on the map. Try adding the area or town.');
  } catch { toast('Map lookup failed. Check your connection.'); }
}
function along(f) {                        // point at fraction f of the route
  const target = cum[cum.length - 1] * f; let i = 1;
  while (i < pts.length - 1 && cum[i] < target) i++;
  const k = (target - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
}
const STEPS = ['Order confirmed', 'Preparing your order', 'Courier on the way', 'Delivered'];
const STATUS = ['confirmed', 'preparing', 'on_the_way', 'delivered'];
const STAGE_T = [0, 0.25, 0.7, 1];
let raf, poll;

function draw(t, stage) {
  riderPin.setLatLng(along(Math.max(0, (t - 0.4) / 0.6)));
  $('#eta').textContent = stage === 3 ? 'Arrived' : Math.ceil(22 * (1 - t)) + ' min';
  $('#steps').innerHTML = STEPS.map((s, i) => `<li class="${i < stage || stage === 3 ? 'done' : i === stage ? 'now' : ''}">${s}</li>`).join('');
}

function stop() { cancelAnimationFrame(raf); clearInterval(poll); document.onvisibilitychange = null; }

function runTracker() {
  stop();
  $('.track-top span').textContent = 'Demo delivery';
  $('#courierCard').hidden = true;
  const start = performance.now(), DUR = 12000;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function frame(now) {
    const t = still ? 0.6 : Math.min((now - start) / DUR, 1);
    draw(t, t < 0.15 ? 0 : t < 0.4 ? 1 : t < 1 ? 2 : 3);
    if (t < 1 && !still) raf = requestAnimationFrame(frame);
  })(start);
}

function followOrder(id) {
  stop();
  try { localStorage.setItem('zippaOrder', id); } catch { /* storage blocked */ }
  $('.track-top span').textContent = 'Order #' + id.toUpperCase();
  let routed = false;
  const tick = async () => {
    try {
      const r = await fetch('/api/orders/' + id, {cache: 'no-store'});
      if (r.status === 401) return location.replace('login.html');
      if (r.status === 404) {              // server restarted and forgot this order
        try { localStorage.removeItem('zippaOrder'); } catch { /* ignore */ }
        return runTracker();
      }
      const o = await r.json();
      if (!routed && o.lat != null) { routed = true; setRoute([o.lat, o.lng]); }
      const s = Math.max(0, STATUS.indexOf(o.status));
      draw(STAGE_T[s], s);
      showCourier(o.courier);
      if (s === 3) clearInterval(poll);
    } catch { /* keep the last known state */ }
  };
  tick(); poll = setInterval(tick, 3000);
  document.onvisibilitychange = () => { if (!document.hidden) tick(); };
}
$('#replay').onclick = () => { try { localStorage.removeItem('zippaOrder'); } catch { /* ignore */ } runTracker(); };

renderItems(); renderCart(); setRoute(HOME);
let saved = null; try { saved = localStorage.getItem('zippaOrder'); } catch { /* ignore */ }
saved ? followOrder(saved) : runTracker();
loadSettings(); setInterval(loadSettings, 30000);

async function loadSettings() {            // fee and terms set on the courier dashboard
  try {
    const s = await (await fetch('/api/settings')).json();
    FEE = s.fee; FREE_OVER = s.freeOver;
    $('#pauseBanner').hidden = !s.paused; $('#pauseBanner').textContent = s.pauseMessage || '';
    $('#feeText').textContent = `${money(s.fee)} per order, and free delivery over ${money(s.freeOver)}.`;
    $('#minsText').textContent = s.deliveryMinutes;
    $('#termsText').textContent = s.terms;
    renderCart();
  } catch { /* keep the defaults */ }
}

const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function showCourier(c) {                  // courier name, vehicle, plate and contact links
  const box = $('#courierCard');
  if (!c) { box.hidden = true; return; }
  const d = String(c.phone).replace(/\D/g, ''), intl = d.startsWith('0') ? '260' + d.slice(1) : d;
  box.innerHTML = `<b>Your courier: ${esc(c.name)}</b><small>${esc(c.vehicle || 'Vehicle not listed')}${c.plate ? ', plate ' + esc(c.plate) : ''}</small>
    <div class="acts"><a class="btn" href="tel:+${intl}">Call</a><a class="ghost" href="https://wa.me/${intl}" target="_blank" rel="noopener">WhatsApp</a></div>`;
  box.hidden = false;
}
