/* waypointgo. admin — shared data, session, shell, helpers.
   Data comes from the database through api/admin.php (needs script/api.js on the page).
   Each page calls WP.boot(page, ['bookings', 'departures', ...]).then(start).
   The activity log is not in the ERD, so it is still kept in this browser tab only (sessionStorage). */
(function () {
  'use strict';
  const K_LOG = 'wpg_admin_log';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const peso = n => '₱' + Number(n).toLocaleString('en-US');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  /* ---------- icons (lucide-style, 24px grid) ---------- */
  const ICONS = {
    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
    box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    notes: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    sort: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',
    upright: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    list: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'
  };
  const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  /* ---------- data from the database ---------- */
  const cache = { bookings: [], departures: [], passengers: [], dashboard: null };
  let me = null;
  const api = action => WPGApi.get('admin.php?action=' + action);
  const post = (action, body) => WPGApi.post('admin.php?action=' + action, body);
  const LOADERS = {
    bookings: () => api('bookings').then(r => { cache.bookings = r.bookings; }),
    departures: () => api('departures').then(r => { cache.departures = r.departures; }),
    passengers: () => api('passengers').then(r => { cache.passengers = r.passengers; }),
    dashboard: () => api('dashboard').then(r => { cache.dashboard = r; })
  };
  const load = (...names) => Promise.all(names.map(n => LOADERS[n]()));

  /* Checks the admin session, loads what the page needs, then draws the sidebar and top bar. */
  function boot(active, needs = []) {
    return api('me').then(r => {
      if (!r.user) { location.replace('admin-login.html'); return false; }
      me = r.user;
      return load(...new Set(['bookings', 'departures', 'passengers', ...needs])).then(() => { mount(active); return true; });
    }).catch(e => {
      document.body.insertAdjacentHTML('afterbegin', `<p style="margin:16px;padding:12px 16px;border-radius:10px;background:#fde8e8;color:#9b1c1c;font-weight:600">${esc(e.message)}</p>`);
      return false;
    });
  }
  const session = () => me;
  const signIn = (email, password) => post('login', { email, password });
  const signOut = () => { post('logout').catch(() => {}).then(() => { sessionStorage.removeItem(K_LOG); location.href = 'admin-login.html'; }); };

  /* ---------- packages: one card per departure (a package can have many departure dates) ---------- */
  const packages = () => cache.departures;
  const pkgStatus = p => p.archived ? 'archived' : (p.booked >= p.seats ? 'sold-out' : 'active');
  const pkgById = id => cache.departures.find(p => String(p.id) === String(id));
  const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

  /* ---------- bookings (status 'expired' = pending and past its payment deadline) ---------- */
  const bookings = () => cache.bookings;
  const bookingById = id => cache.bookings.find(b => b.id === id);
  const pendingCount = () => cache.bookings.filter(b => b.status === 'pending').length;
  const fmtLeft = ms => {
    if (ms <= 0) return 'Expired';
    const m = Math.max(1, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d ? `${d} d ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
  };

  /* ---------- passengers ---------- */
  const catOf = age => age <= 12 ? 'Child' : age >= 60 ? 'Senior' : 'Adult';
  const passengers = () => cache.passengers.map(p => Object.assign({}, p, { cat: catOf(p.age) }));

  /* ---------- activity log (this browser tab only: no table for it in the ERD) ---------- */
  const logRead = () => get(K_LOG) || [];
  const logAdd = (type, title, detail) => { const l = logRead(); l.unshift({ t: Date.now(), type, title, detail }); put(K_LOG, l); };
  const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago'; };

  /* ---------- package artwork: the nation's itinerary photo ---------- */
  const art = nation => `<svg viewBox="0 0 400 135" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="135" fill="#d9ebe4"/></svg><img src="../assets/${esc(String(nation).toLowerCase())}/itinerary.jpg" alt="" onerror="this.remove()">`;

  /* ---------- shell ---------- */
  const NAV = [['dashboard', 'chart', 'Dashboard', 'admin-dashboard.html'], ['bookings', 'ticket', 'Bookings', 'admin-bookings.html'], ['packages', 'box', 'Tour packages', 'admin-packages.html'], ['passengers', 'users', 'Passengers', 'admin-passengers.html'], ['activity', 'notes', 'Activity log', 'admin-activity-log.html']];
  function mount(active) {
    const name = me ? me.full_name : 'Admin', ini = name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    $('#sidebar').innerHTML = `<a class="sb-logo" href="admin-dashboard.html" aria-label="waypointgo."><img src="../assets/logo-mark.png" alt=""></a><div class="sb-rule"></div>
      <nav class="sb-nav">${NAV.map(n => `<a class="nav-btn${n[0] === active ? ' active' : ''}" href="${n[3]}" data-tip="${n[2]}" aria-label="${n[2]}">${icon(n[1])}${n[0] === 'bookings' ? '<span class="nav-badge" id="navBadge"></span>' : ''}</a>`).join('')}</nav>
      <div class="sb-bottom"><a class="nav-btn" href="#" data-tip="Settings" aria-label="Settings" id="settingsBtn">${icon('settings')}</a><button class="nav-btn" data-tip="Sign out" aria-label="Sign out" id="signOut">${icon('logout')}</button></div>`;
    $('#topbar').innerHTML = `<div class="tb-left"><a class="wordmark" href="admin-dashboard.html">waypointgo.</a><span class="tb-sep"></span><span class="tb-ws">Admin workspace</span></div>
      <div class="tb-right"><span class="demo-pill">${icon('shield')}Live data</span><span class="tb-sep2"></span><div class="profile"><span class="avatar">${esc(ini)}</span><b>${esc(name)}</b></div></div>`;
    $('#signOut').onclick = signOut;
    $('#settingsBtn').onclick = e => { e.preventDefault(); toast('Settings are not available yet'); };
    refreshBadge();
    document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quickSearch(); } });
    $$('[data-quick-search]').forEach(b => { if (!b.innerHTML.trim()) b.innerHTML = icon('search') + '<span>Quick search</span><kbd>⌘ K</kbd>'; b.addEventListener('click', quickSearch); });
    return true;
  }
  function refreshBadge() { const b = $('#navBadge'); if (!b) return; const n = pendingCount(); b.textContent = n; b.style.display = n ? '' : 'none'; }

  /* ---------- modal / toast / dropdown / quick search ---------- */
  function modal({ title, sub, body, actions = [], wide }) {
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true"><div class="m-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="m-x" aria-label="Close">${icon('x')}</button></div><div class="m-body">${body || ''}</div><div class="m-foot"></div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    $('.m-x', ov).onclick = close;
    const foot = $('.m-foot', ov);
    actions.forEach(a => { const b = document.createElement('button'); b.className = 'btn ' + (a.cls || ''); b.textContent = a.label; b.onclick = () => { if (a.onClick && a.onClick(ov) === false) return; if (a.close !== false) close(); }; foot.appendChild(b); });
    const f = $('input,select,textarea', ov); if (f) f.focus();
    return { el: ov, close };
  }
  function toastError(msg) { const t = document.createElement('div'); t.className = 'toast'; t.style.background = '#9b1c1c'; t.innerHTML = icon('x') + '<span>' + esc(msg) + '</span>'; document.body.appendChild(t); setTimeout(() => t.remove(), 4000); }
  function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = icon('check') + '<span>' + esc(msg) + '</span>'; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
  function dropdown(btn, items, current, onPick) {
    const wrap = btn.parentElement; const m = document.createElement('div'); m.className = 'menu'; wrap.appendChild(m);
    const draw = cur => { m.innerHTML = items.map(i => `<button data-v="${esc(i[0])}" class="${i[0] === cur ? 'on' : ''}">${esc(i[1])}</button>`).join(''); };
    draw(current);
    btn.addEventListener('click', e => { e.stopPropagation(); m.classList.toggle('open'); });
    document.addEventListener('click', () => m.classList.remove('open'));
    m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; draw(b.dataset.v); m.classList.remove('open'); onPick(b.dataset.v, items.find(i => i[0] === b.dataset.v)[1]); });
  }
  function quickSearch() {
    if ($('.palette')) return;
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = `<div class="modal palette"><input placeholder="Search bookings, packages or passengers…" aria-label="Quick search"><ul></ul></div>`;
    document.body.appendChild(ov);
    const inp = $('input', ov), ul = $('ul', ov); inp.focus();
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    const render = () => {
      const q = inp.value.trim().toLowerCase(); if (!q) { ul.innerHTML = '<div class="empty">Type an invoice number, client, package or passenger name.</div>'; return; }
      const rows = [];
      bookings().filter(b => (b.id + b.client + b.title + b.nation).toLowerCase().includes(q)).slice(0, 5).forEach(b => rows.push([`${esc(b.id)} · ${esc(b.client)}`, 'Booking', `admin-bookings.html?review=${encodeURIComponent(b.id)}`]));
      packages().filter(p => (p.title + p.nation).toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.title), 'Departure · ' + fmtDate(p.date), `admin-packages.html?q=${encodeURIComponent(p.nation)}`]));
      passengers().filter(p => p.name.toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.name), 'Passenger · ' + esc(p.booking), `admin-passengers.html?p=${encodeURIComponent(p.id)}`]));
      ul.innerHTML = rows.length ? rows.map(r => `<li><button data-href="${r[2]}"><span>${r[0]}</span><small>${r[1]}</small></button></li>`).join('') : '<div class="empty">No matches.</div>';
    };
    inp.addEventListener('input', render); render();
    ul.addEventListener('click', e => { const b = e.target.closest('button'); if (b) location.href = b.dataset.href; });
  }

  window.WP = { $, $$, esc, peso, icon, art, cache, load, post, boot, session, signIn, signOut, mount, refreshBadge, modal, toast, toastError, dropdown, quickSearch,
    packages, pkgStatus, pkgById, fmtDate, bookings, bookingById, pendingCount, fmtLeft, passengers, logAdd, logRead, ago, catOf };
})();
