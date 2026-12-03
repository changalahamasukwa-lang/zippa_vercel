const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const K = n => 'K' + Number(n || 0).toFixed(2);
const LABEL = {confirmed: 'New', preparing: 'Preparing', on_the_way: 'On the way', delivered: 'Delivered'};
const ROLE = {customer: 'confirmed', courier: 'on_the_way', admin: 'preparing'};
let last = '';
const msg = c => `Hello${c.label ? ' ' + c.label : ''}, your Zippa courier registration code is ${c.code}. Go to ${location.origin}/login.html, choose Create account, then "Deliver orders", and enter this code with the phone number ${c.phone}. The code works once.`;
const waLink = c => `https://wa.me/${c.phone.startsWith('0') ? '260' + c.phone.slice(1) : c.phone}?text=${encodeURIComponent(msg(c))}`;
const wa = (p, t) => `https://wa.me/${p.startsWith('0') ? '260' + p.slice(1) : p}?text=${encodeURIComponent(t)}`;
const mailLink = c => `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Your Zippa courier registration code')}&body=${encodeURIComponent(msg(c))}`;
const sendLinks = c => !c.phone ? '' : `<a class="ghost" target="_blank" rel="noopener" href="${esc(waLink(c))}">WhatsApp</a>`
  + (c.email ? `<a class="ghost" href="${esc(mailLink(c))}">Email</a>` : '');

async function api(url, method = 'GET', body) {
  const r = await fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: body && JSON.stringify(body)});
  if (r.status === 401 || r.status === 403) { location.replace('login.html'); throw new Error('Signed out'); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Something went wrong.');
  return j;
}

function render(d) {
  const tiles = [['Orders today', d.today, 'confirmed'], ['Open orders', d.open, 'preparing'], ['Delivered', d.delivered, 'delivered'],
    ['Customers', d.customers, 'confirmed'], ['Couriers', d.couriers, 'on_the_way'], ['Accounts', d.online, 'delivered']];
  $('#stats').innerHTML = tiles.map(([l, n, s]) => `<div class="stat s-${s}"><b>${n}</b><span>${l}</span></div>`).join('');
  $('#pState').innerHTML = d.paused ? '<span class="badge s-on_the_way">Paused</span> New orders are blocked.' : '<span class="badge s-delivered">Open</span> Customers can place orders.';
  $('#pPause').disabled = d.paused; $('#pResume').disabled = !d.paused;
  $('#storeNote').hidden = d.storage === 'database';
  $('#storeNote').textContent = 'Warning: accounts are saved in temporary files and are erased when the site restarts. Add DATABASE_URL to keep them.';
  $('#resetCount').textContent = d.resets.length || '';
  $('#resets').innerHTML = d.resets.length ? d.resets.map(r => `<div class="order"><div><b>${esc(r.name)}</b> <span class="badge s-${ROLE[r.role] || 'confirmed'}">${esc(r.role)}</span>
    <small>${esc(r.phone)}</small><small>${esc(new Date(r.at).toLocaleString())}</small></div>
    <div class="acts"><button class="btn" data-reset="${esc(r.userId)}">Make reset code</button><button class="ghost" data-dismiss="${esc(r.id)}">Dismiss</button></div></div>`).join('')
    : '<p class="empty">No reset requests.</p>';
  $('#reqCount').textContent = d.requests.length || '';
  document.title = (d.requests.length + d.resets.length ? `(${d.requests.length + d.resets.length}) ` : '') + 'Zippa administrator';   // visible even from another tab
  $('#requests').innerHTML = d.requests.length ? d.requests.map(r => `<div class="order"><div><b>${esc(r.name)}</b><small>${esc(r.phone)}</small><small>${esc(new Date(r.at).toLocaleString())}</small></div>
    <div class="acts"><button class="btn" data-approve="${esc(r.id)}">Approve and make code</button><button class="ghost" data-reject="${esc(r.id)}">Reject</button></div></div>`).join('')
    : '<p class="empty">No requests right now.</p>';
  $('#attempts').innerHTML = d.attempts.length ? d.attempts.map(a => `<div class="order"><div><span class="badge" style="--c:#B3261E">${esc(a.role)}</span><b>${esc(a.name || 'No name')}</b>
    <small>${esc(a.phone)}, ${esc(a.why)}</small><small>${esc(new Date(a.at).toLocaleString())}</small></div></div>`).join('')
    : '<p class="empty">No failed attempts.</p>';
  $('#recent').innerHTML = d.recent.length ? d.recent.map(o => `<div class="order"><div><span class="badge s-${esc(o.status)}">${LABEL[o.status] || ''}</span><b>#${esc(o.id.toUpperCase())}</b>
    <small>${esc(o.name)}, ${K(o.total)}</small><small>${esc(new Date(o.createdAt).toLocaleString())}</small></div></div>`).join('') : '<p class="empty">No orders yet.</p>';
  $('#codes').innerHTML = d.codes.length ? d.codes.map(c => `<div class="order"><div><b>${esc(c.code)}</b>
    <span class="badge s-${c.usedBy ? 'delivered' : 'confirmed'}">${c.usedBy ? 'Used' : 'Unused'}</span>
    <small>${esc(c.label || 'No note')}${c.phone ? ', ' + esc(c.phone) : ''}${c.usedBy ? ', used by ' + esc(c.usedByName || 'a courier') : ''}</small></div>
    <div class="acts">${c.usedBy ? '' : `${sendLinks(c)}<button class="ghost" data-copy="${esc(c.code)}">Copy</button><button class="ghost" data-revoke="${esc(c.code)}">Revoke</button>`}</div></div>`).join('')
    : '<p class="empty">No codes yet. Generate one above.</p>';
  $('#people').innerHTML = d.users.length ? d.users.map(u => `<div class="order"><div><b>${esc(u.name)}</b>
    <span class="badge s-${ROLE[u.role] || 'confirmed'}">${esc(u.role)}</span>${u.suspended ? '<span class="badge" style="--c:#B3261E">Suspended</span>' : ''}
    <small>${esc(u.phone)}</small></div>
    <div class="acts">${u.role === 'admin' ? '' : `<button class="ghost" data-reset="${esc(u.id)}">Reset password</button><button class="ghost" data-sus="${esc(u.id)}" data-v="${u.suspended ? 0 : 1}">${u.suspended ? 'Reactivate' : 'Suspend'}</button>`}</div></div>`).join('')
    : '<p class="empty">No accounts yet.</p>';
}

async function load() {
  try {
    const d = await api('/api/admin/overview');
    const sig = JSON.stringify(d);
    if (sig === last) return;                // unchanged, so clicks and typing are never interrupted
    if (!last) $('#pMsg').value = d.pauseMessage || $('#pMsg').value;
    last = sig; render(d);
  } catch { /* offline or signed out */ }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'), d = b && b.dataset; if (!b) return;
  try {
    if (b.id === 'pPause' || b.id === 'pResume') await api('/api/admin/pause', 'POST', {paused: b.id === 'pPause', message: $('#pMsg').value});
    if (d.revoke) await api('/api/admin/codes/' + encodeURIComponent(d.revoke), 'DELETE');
    if (d.sus) await api('/api/admin/users/' + d.sus, 'PATCH', {suspended: d.v === '1'});
    if (d.approve) {
      const c = await api('/api/admin/requests/' + encodeURIComponent(d.approve) + '/approve', 'POST');
      $('#cMsg').innerHTML = `Code for ${esc(c.label)}: <b>${esc(c.code)}</b>. Send it now: ${sendLinks(c)}`;
      $('#cMsg').scrollIntoView({block: 'center'});
    }
    if (d.reject) await api('/api/admin/requests/' + encodeURIComponent(d.reject), 'DELETE');
    if (d.reset) {
      const c = await api('/api/admin/users/' + encodeURIComponent(d.reset) + '/reset', 'POST');
      const text = `Hello ${c.name}, your Zippa password reset code is ${c.code}. Go to ${location.origin}/login.html, click "Forgot password?", enter your phone number, this code and a new password. It works once and expires in 24 hours.`;
      $('#cMsg').innerHTML = `Reset code for ${esc(c.name)}: <b>${esc(c.code)}</b>. Send it now: <a class="ghost" target="_blank" rel="noopener" href="${esc(wa(c.phone, text))}">WhatsApp</a>`;
      $('#cMsg').scrollIntoView({block: 'center'});
    }
    if (d.dismiss) await api('/api/admin/resets/' + encodeURIComponent(d.dismiss), 'DELETE');
    if (d.copy) { await navigator.clipboard.writeText(d.copy); b.textContent = 'Copied'; return; }
    load();
  } catch (err) { $('#cMsg').textContent = err.message; }
});
$('#codeForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const c = await api('/api/admin/codes', 'POST', {label: $('#cLabel').value, phone: $('#cPhone').value, email: $('#cEmail').value});
    $('#cMsg').innerHTML = `New code: <b>${esc(c.code)}</b>. It works once, for this phone number only. ${sendLinks(c)}`;
    $('#cLabel').value = $('#cPhone').value = $('#cEmail').value = ''; load();
  } catch (err) { $('#cMsg').textContent = err.message; }
};
load(); setInterval(load, 5000);
