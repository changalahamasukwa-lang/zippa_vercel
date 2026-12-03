const K = n => 'K' + Number(n).toFixed(2);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const $ = s => document.querySelector(s);
const SHOP = [-15.41, 28.287];             // same demo shop as the customer site
const NEXT = {confirmed: ['preparing', 'Start preparing'], preparing: ['on_the_way', 'Picked up, on the way'], on_the_way: ['delivered', 'Mark delivered']};
const LABEL = {confirmed: 'New', preparing: 'Preparing', on_the_way: 'On the way', delivered: 'Delivered'};
const JSON_HEAD = {'Content-Type': 'application/json'};
let orders = [], last = '', haveProfile = false;

/* Orders */
function render() {
  $('#stats').innerHTML = Object.keys(LABEL).map(s =>
    `<div class="stat s-${s}"><b>${orders.filter(o => o.status === s).length}</b><span>${LABEL[s]}</span></div>`).join('');
  $('#orders').innerHTML = orders.length ? orders.map(o => {
    const n = NEXT[o.status];
    const map = o.lat != null ? ` <a href="https://www.openstreetmap.org/?mlat=${Number(o.lat)}&mlon=${Number(o.lng)}#map=17/${Number(o.lat)}/${Number(o.lng)}" target="_blank" rel="noopener">View on map</a>` : '';
    return `<div class="order"><div><span class="badge s-${esc(o.status)}">${LABEL[o.status] || ''}</span><b>#${esc(o.id.toUpperCase())}</b>
      <small>${esc(o.name)}, ${esc(o.phone)}</small><small>${esc(o.address)}${map}</small>
      <small>${o.items.map(i => esc(i.qty) + ' x ' + esc(i.name)).join(', ')}</small>
      <small>${K(o.total)}, ${esc(o.payment)}</small></div>
      <div class="acts">${o.lat != null ? `<button class="ghost" data-route="${esc(o.id)}">Show routes</button>` : ''}
      ${n ? `<button class="btn" data-id="${esc(o.id)}" data-s="${n[0]}">${n[1]}</button>` : ''}</div></div>`;
  }).join('') : '<p class="empty">No orders yet. New orders show up here.</p>';
}
async function load() {
  try {
    const r = await fetch('/api/orders');
    if (r.status === 401 || r.status === 403) return location.replace('login.html');
    const next = await r.json();
    const sig = JSON.stringify(next);
    if (sig === last) return;              // nothing changed, so clicks are never interrupted
    last = sig; orders = next; render();
  } catch { last = ''; $('#orders').innerHTML = '<p class="empty">Cannot reach the server. Check your connection and try again.</p>'; }
}

/* Routes: fastest road plus alternatives from the free OSRM server */
const map = L.map('rmap', {scrollWheelZoom: false}).setView(SHOP, 13);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'}).addTo(map);
const pin = e => L.divIcon({className: 'pin', html: e, iconSize: [32, 32], iconAnchor: [16, 16]});
L.marker(SHOP, {icon: pin('🏪')}).addTo(map);
const layer = L.layerGroup().addTo(map);

async function showRoutes(id) {
  const o = orders.find(x => x.id === id); if (!o || o.lat == null) return;
  const lat = Number(o.lat), lng = Number(o.lng), info = $('#routeInfo');
  layer.clearLayers(); L.marker([lat, lng], {icon: pin('🏠')}).addTo(layer);
  info.innerHTML = '<p class="empty">Finding the best routes...</p>';
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${SHOP[1]},${SHOP[0]};${lng},${lat}?overview=full&geometries=geojson&alternatives=true`);
    const routes = (await r.json()).routes;
    const pts = rt => rt.geometry.coordinates.map(c => [c[1], c[0]]);
    routes.slice().reverse().forEach(rt => { const best = rt === routes[0];
      L.polyline(pts(rt), {color: best ? '#2338F5' : '#8A8FB5', weight: best ? 6 : 4, dashArray: best ? null : '6 8'}).addTo(layer); });
    map.fitBounds(L.latLngBounds(pts(routes[0])), {padding: [30, 30]});
    info.innerHTML = routes.map((rt, i) => `<div class="rt ${i ? '' : 'best'}"><b>${i ? 'Alternative ' + i : 'Best route'}</b>: ${(rt.distance / 1000).toFixed(1)} km, about ${Math.max(1, Math.round(rt.duration / 60))} min</div>`).join('')
      + `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${SHOP[0]},${SHOP[1]}&destination=${lat},${lng}&travelmode=driving">Open in Google Maps</a>`;
  } catch { info.innerHTML = '<p class="empty">Could not load routes. Check your connection and try again.</p>'; }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.route) return showRoutes(b.dataset.route);
  if (b.dataset.id) {
    if (b.dataset.s === 'preparing' && !haveProfile) {
      $('#dMsg').textContent = 'Save your details first so customers can see who is delivering.';
      return $('#courierForm').scrollIntoView();
    }
    await fetch('/api/orders/' + b.dataset.id, {method: 'PATCH', headers: JSON_HEAD, body: JSON.stringify({status: b.dataset.s})});
    load();
  }
});

/* Delivery terms */
async function loadTerms() {
  try {
    const s = await (await fetch('/api/settings')).json();
    $('#tMins').value = s.deliveryMinutes; $('#tFee').value = s.fee; $('#tFree').value = s.freeOver; $('#tText').value = s.terms;
  } catch { $('#tMsg').textContent = 'Could not load the current terms.'; }
}
$('#terms').onsubmit = async e => {
  e.preventDefault();
  try {
    const r = await fetch('/api/settings', {method: 'PUT', headers: JSON_HEAD, body: JSON.stringify({
      deliveryMinutes: $('#tMins').value, fee: $('#tFee').value, freeOver: $('#tFree').value, terms: $('#tText').value})});
    $('#tMsg').textContent = r.ok ? 'Saved. The customer site now shows these terms.' : (await r.json()).error;
  } catch { $('#tMsg').textContent = 'Could not save. Check your connection and try again.'; }
};

load(); loadTerms(); loadCourier(); setInterval(load, 3000);

/* Courier details */
async function loadCourier() {
  try {
    const c = await (await fetch('/api/courier')).json();
    haveProfile = !!c.name;
    $('#dName').value = c.name || ''; $('#dPhone').value = c.phone || ''; $('#dVehicle').value = c.vehicle || ''; $('#dPlate').value = c.plate || '';
  } catch { /* leave the form empty */ }
}
$('#courierForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const r = await fetch('/api/courier', {method: 'PUT', headers: JSON_HEAD, body: JSON.stringify({
      name: $('#dName').value, phone: $('#dPhone').value, vehicle: $('#dVehicle').value, plate: $('#dPlate').value})});
    if (r.ok) haveProfile = true;
    $('#dMsg').textContent = r.ok ? 'Saved. Customers see these details once you accept their order.' : (await r.json()).error;
  } catch { $('#dMsg').textContent = 'Could not save. Check your connection and try again.'; }
};
