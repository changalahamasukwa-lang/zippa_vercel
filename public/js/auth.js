(async () => {                             // sign-in check shared by the customer site and the courier dashboard
  const root = document.documentElement;
  try {
    const r = await fetch('/api/me');
    const me = r.ok ? await r.json() : null;
    if (!me) return location.replace('login.html');
    const need = root.dataset.need;
    if (need !== 'any' && need !== me.role) return location.replace(me.role === 'admin' ? 'admin.html' : me.role === 'courier' ? 'courier.html' : 'index.html');
    const out = document.createElement('button');
    out.className = 'out'; out.textContent = 'Sign out, ' + me.name.split(' ')[0];
    out.onclick = async () => {
      try { localStorage.removeItem('zippaOrder'); } catch { /* ignore */ }
      await fetch('/api/logout', {method: 'POST'}); location.replace('login.html');
    };
    document.querySelector('.top').appendChild(out);
    for (const [sel, v] of [['#cName', me.name], ['#cPhone', me.phone]]) {
      const el = document.querySelector(sel); if (el && !el.value) el.value = v;
    }
    root.classList.remove('gate');
  } catch { root.classList.remove('gate'); }
})();
