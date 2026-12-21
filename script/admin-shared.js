/* waypointgo. admin — shared data, session, shell, helpers. Data comes from the waypointgo database through api/admin.php. */

(function () {

  'use strict';

  const $ = (s, r = document) => r.querySelector(s);

  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const peso = n => '₱' + Number(n).toLocaleString('en-US');

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const get = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };

  const put = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };



  /* ---------- icons (lucide-style, 24px grid) ---------- */

  const ICONS = {
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',

    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',

    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',

    box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',

    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',

    notes: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',

    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',

    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',

    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',

    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',

    invoice: '<path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M14 2v6h5m-11 7 3 3 5-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',

    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',

    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',

    cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',

    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',

    right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',

    sort: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',

    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',

    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',

    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',

    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',

    upright: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    externalLink: '<path d="M13 5h6v6"/><path d="m19 5-9 9"/><path d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',

    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',

    check: '<path d="M20 6 9 17l-5-5"/>',

    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',

    list: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'

  };

  const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;



  /* ---------- data from the waypointgo database (api/admin.php) ---------- */

  const K_LOG = 'wpg_admin_log', K_SETTINGS = 'wpg_admin_settings';   // K_LOG: old browser-only log, cleared on sign-out
  const cache = { me: null, pkgs: [], bookings: [], pax: [], inq: [], log: [] };

  // The activity log and the booking-rule/payment settings have no table in the ERD yet,
  // so they are kept in this browser tab (sessionStorage) only.
  const state = { settings: get(K_SETTINGS) || {}, retentionMonths: 12 };
  const save = () => put(K_SETTINGS, state.settings);

  const api = action => WPGApi.get('admin.php?action=' + action);
  const post = (action, body) => WPGApi.post('admin.php?action=' + action, body || {});

  const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const assetSrc = p => !p ? '' : /^(data:|https?:|\.\.\/)/.test(p) ? p : '../' + p;

  const LOADERS = {
    packages: () => api('packages').then(r => {
      cache.pkgs = r.packages.map(p => {
        const upcoming = p.departures.filter(d => d.start >= today());
        return {
          id: String(p.id), pid: p.id, nation: p.nation, name: p.name, subtitle: p.subtitle,
          title: p.nation + ' - ' + p.subtitle, description: p.description,
          days: p.days, nights: p.nights, price: p.price,
          departures: p.departures, seats: sum(upcoming, d => d.seats), booked: sum(upcoming, d => d.booked),
          date: (upcoming[0] || p.departures[0] || {}).start || '',
          bookingCount: sum(p.departures, d => d.bookings),
          catalogStatus: p.active ? 'active' : 'inactive', archived: false,
          map: p.map, itinerary: p.itinerary, places: p.places, delicacies: p.delicacies, gallery: p.gallery || [],
          header: p.header, footer: p.footer, cover: p.cover, hotel: p.hotel
        };
      });
    }),
    bookings: () => api('bookings').then(r => {
      cache.bookings = r.bookings.map(b => ({
        id: b.id, n: b.booking_id, client: b.client, email: b.email, phone: b.phone,
        pkg: String(b.package_id), nation: b.nation, title: b.title, pax: b.pax, paxEntered: b.pax_entered,
        total: b.total, dbStatus: b.status === 'expired' ? 'pending' : b.status, notes: b.notes || '',
        paymentMethod: b.method, paymentStatus: b.payment_status,
        departure: b.departure_date, returnDate: b.return_date,
        createdAt: b.createdAt, deadlineAt: b.deadlineAt
      }));
    }),
    passengers: () => api('passengers').then(r => {
      cache.pax = r.passengers.map(p => ({
        id: String(p.id), pid: p.id, name: p.name, age: p.age, notes: p.notes, booking: p.booking,
        pkg: String(p.package_id), booker: p.booker, phone: p.phone || '', email: p.email || '', date: p.date
      }));
    }),
    // Questions from the "Ask a Question" form (inquiries table).
    inquiries: () => api('inquiries').then(r => { cache.inq = r.inquiries; })
  };
  const load = (...names) => Promise.all((names.length ? names : Object.keys(LOADERS)).map(n => LOADERS[n]()));
  // The Activity Log (database): only the Activity Log page loads it.
  const loadLog = () => api('activity').then(r => { cache.log = r.log; return r.log; });
  const log = () => cache.log;

  const session = () => cache.me ? { user: 'director', id: cache.me.user_id, name: cache.me.full_name, email: cache.me.email, phone: cache.me.phone } : null;
  const me = () => api('me').then(r => r.user, () => null);
  const signIn = (email, password) => post('login', { email, password }).then(r => { cache.me = r.user; return r.user; });
  const signOut = () => post('logout').catch(() => {}).then(() => { sessionStorage.removeItem(K_LOG); location.href = 'admin-login.html'; });
  const setMe = u => { cache.me = u; };

  function errorBanner(msg) {
    const box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'margin:16px;padding:14px 18px;border-radius:12px;background:#fde9e7;color:#912018;font-weight:600';
    box.textContent = 'Could not load data from the database: ' + msg;
    (document.querySelector('main') || document.body).prepend(box);
  }

  /* Every admin page starts here: check the admin session, load the data, then draw the shell. */
  function boot(active) {
    // Back / Forward can show a saved copy of this page after a sign out: hide it, ask the server, then go on.
    window.addEventListener('pageshow', e => {
      if (!e.persisted) return;
      document.documentElement.style.visibility = 'hidden';
      me().then(u => {
        if (!u || u.user_id !== cache.me?.user_id) { location.replace('admin-login.html'); return; }
        document.documentElement.style.visibility = '';
      });
    });
    return me().then(u => {
      if (!u) { location.replace('admin-login.html'); return false; }
      cache.me = u;
      return load().then(() => mount(active));
    }).catch(e => { errorBanner(e.message); return false; });
  }

  /* ---------- packages ---------- */

  const packages = () => cache.pkgs;

  const pkgStatus = p => p.archived ? 'archived' : p.catalogStatus === 'draft' ? 'draft' : p.catalogStatus === 'inactive' ? 'inactive' : (p.departures?.length && p.departures.every(d=>Number.isFinite(d.seats)&&Number.isFinite(d.booked)) ? p.departures.every(d=>d.booked>=d.seats) : p.booked >= p.seats) ? 'sold-out' : 'active';

  const pkgById = id => packages().find(p => p.id === String(id));

  const fmtDate = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
  const fmtRange = (start,end) => end ? fmtDate(start)+' – '+fmtDate(end) : fmtDate(start);

  /* ---------- bookings ---------- */

  // "expired" is not stored in the database: it is a pending booking whose payment deadline has passed.
  const bookings = () => cache.bookings.map(b => {
    const expired = b.dbStatus === 'pending' && b.deadlineAt <= Date.now();
    const status = expired ? 'expired' : b.dbStatus;
    return Object.assign({}, b, { status, expiresAt: b.dbStatus === 'pending' ? b.deadlineAt : null,
      minutes: status === 'pending' ? Math.max(0, Math.floor((b.deadlineAt - Date.now()) / 60000)) : 0 });
  });

  const bookingById = id => bookings().find(b => b.id === id);

  const pendingCount = () => bookings().filter(b => b.status === 'pending').length;
  // Defaults match the database: a booking is held 3 days (72 h) and closes 1 day before departure.
  const bookingRules=()=>({window:72,cutoff:1,maxPax:10,almostFull:2,amberHours:8,redHours:2,...(state.settings?.booking||{})});
  const timeTone=ms=>{const r=bookingRules();return ms<r.redHours*3600000?'urgent':ms<r.amberHours*3600000?'amber':'pending';};

  const fmtLeft = ms => {
    if (ms <= 0) return 'Expired';
    const m = Math.max(1, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d ? `${d} d ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
  };

  /* ---------- passengers ---------- */

  const catOf = age => age <= 12 ? 'Child' : age >= 60 ? 'Senior' : 'Adult';

  const passengers = () => {
    const byId = new Map(bookings().map(b => [b.id, b]));
    return cache.pax.map(p => {
      const b = byId.get(p.booking);
      return Object.assign({}, p, { cat: catOf(p.age), status: b ? b.status : 'pending' });
    });
  };

  /* ---------- inquiries ---------- */

  const inquiries = () => cache.inq;
  const newInquiryCount = () => cache.inq.filter(q => q.status === 'new').length;

  /* ---------- activity log (saved in the database) ---------- */

  /* Most actions are logged by the server in the same request (send  log: {title, detail, changes}  with it).
     logAdd is only for settings that are still kept in this browser (booking rules, payment instructions). */
  const logAdd = (action, title, detail, changes = []) => post('log', { action, title, detail, changes }).catch(() => {});

  const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : Math.floor(m / 1440) + ' d ago'; };

  const art = id => {
    const p=pkgById(id)||{};
    return '<div class="package-banner"><span>'+esc(p.nation||'Tour package')+'</span></div>';
  };


  /* ---------- shell ---------- */

  const NAV = [['dashboard', 'chart', 'Dashboard', 'admin-dashboard.html'], ['bookings', 'ticket', 'Bookings', 'admin-bookings.html'], ['packages', 'box', 'Tour Packages', 'admin-packages.html'], ['passengers', 'users', 'Passengers', 'admin-passengers.html'], ['inquiries', 'mail', 'Inquiries', 'admin-inquiries.html'], ['activity', 'notes', 'Activity Log', 'admin-activity-log.html']];

  function mount(active) {

    const s = session();
    if (!s) { location.replace('admin-login.html'); return false; }
    const name = s.name || 'Admin', ini = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || 'AD';

    $('#sidebar').innerHTML = `<a class="sb-logo" href="admin-dashboard.html" aria-label="waypointgo."><img src="../assets/logo-mark.png" alt=""></a><div class="sb-rule"></div>

      <nav class="sb-nav">${NAV.filter(n=>n[0]!=='activity'||s.user==='director').map(n => `<a class="nav-btn${n[0] === active ? ' active' : ''}" href="${n[3]}" data-tip="${n[2]}" aria-label="${n[2]}">${icon(n[1])}${n[0] === 'bookings' ? '<span class="nav-badge" id="navBadge"></span>' : n[0] === 'inquiries' ? '<span class="nav-badge" id="navInqBadge"></span>' : ''}</a>`).join('')}</nav>

      <div class="sb-bottom"><a class="nav-btn" href="#" data-tip="Settings" aria-label="Settings" id="settingsBtn">${icon('settings')}</a><button class="nav-btn" data-tip="Sign out" aria-label="Sign out" id="signOut">${icon('logout')}</button></div>`;

    const pageNames = { dashboard: 'Dashboard', bookings: 'Bookings', packages: 'Tour Packages', passengers: 'Passengers', inquiries: 'Inquiries', activity: 'Activity Log', settings:'Settings' };

    const pageName = pageNames[active] || 'Dashboard';

    $('#topbar').innerHTML = `<div class="tb-left"><a class="tb-workspace" href="admin-dashboard.html">Workspace</a><span class="tb-crumb-sep">${icon('right')}</span><span class="tb-current">${pageName}</span></div>

      <div class="tb-right"><button class="tb-icon-btn" type="button" id="headerSearch" aria-label="Search">${icon('search')}</button><span class="tb-sep2"></span><div class="profile"><span class="avatar" aria-hidden="true">${esc(ini)}</span><span class="profile-copy"><b>${esc(name)}</b><small>as an Administrator</small></span></div></div>`;

    $('#headerSearch').onclick = quickSearch;


    $('#signOut').onclick = () => modal({title:'Log out?',body:'<p>Are you sure you want to log out?</p>',
      actions:[{label:'Stay signed in'},{label:'Log out',cls:'danger-solid',onClick:signOut}]});

    const settingsLink=$('#settingsBtn');
    settingsLink.href='admin-settings.html';
    settingsLink.classList.toggle('active',active==='settings');

    refreshBadge();

    document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quickSearch(); } });

    $$('[data-quick-search]').forEach(b => { if (!b.innerHTML.trim()) b.innerHTML = icon('search') + '<span>Quick Search</span><kbd>⌘ K</kbd>'; b.addEventListener('click', quickSearch); });

    return true;

  }

  function refreshBadge() {
    [['#navBadge', pendingCount()], ['#navInqBadge', newInquiryCount()]].forEach(([sel, n]) => {
      const b = $(sel); if (!b) return; b.textContent = n; b.style.display = n ? '' : 'none';
    });
  }



  /* ---------- modal / toast / dropdown / quick search ---------- */

  function modal({ title, sub, body, actions = [], wide }) {

    const ov = document.createElement('div'); ov.className = 'overlay';

    ov.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true"><div class="m-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="m-x" aria-label="Close">${icon('x')}</button></div><div class="m-body">${body || ''}</div><div class="m-foot"></div></div>`;
    const simpleConfirm=!wide&&actions.length===2&&!/<(?:input|select|textarea|form|button)\b/i.test(body||'')&&/^\s*<p[ >]/i.test(body||'');
    if(simpleConfirm){
      const dialog=$('.modal',ov);
      dialog.classList.add('confirm-modal');
      $('.m-head',ov).insertAdjacentHTML('afterbegin','<span class="confirm-symbol" aria-hidden="true"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4.8 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4.8a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/></svg></span>');
    }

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

    ov.innerHTML = `<div class="modal palette"><label class="admin-search"><span class="admin-search-icon">${icon('search')}</span><input class="input" type="search" placeholder="Search Bookings, packages, passengers or questions…" aria-label="Quick Search"></label><ul></ul></div>`;

    document.body.appendChild(ov);

    const inp = $('input', ov), ul = $('ul', ov); inp.focus();

    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };

    const onKey = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', onKey);

    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });

    const render = () => {

      const q = inp.value.trim().toLowerCase(); if (!q) { ul.innerHTML = '<div class="empty">Type an invoice number, client, package or passenger name.</div>'; return; }

      const rows = [];

      bookings().filter(b => (b.id + b.client + (pkgById(b.pkg) || {}).title).toLowerCase().includes(q)).slice(0, 5).forEach(b => rows.push([`${esc(b.id)} · ${esc(b.client)}`, 'Booking', `admin-bookings.html?review=${encodeURIComponent(b.id)}`]));

      packages().filter(p => (p.title + p.nation).toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.title), 'Package · ' + esc(p.nation), `admin-packages.html?q=${encodeURIComponent(p.title)}`]));

      passengers().filter(p => p.name.toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.name), 'Passenger · ' + esc(p.booking), `admin-passengers.html?p=${encodeURIComponent(p.id)}`]));

      inquiries().filter(i => (i.name + ' ' + i.email).toLowerCase().includes(q)).slice(0, 3).forEach(i => rows.push([esc(i.name), 'Question · ' + esc(i.email), `admin-inquiries.html?i=${i.id}`]));

      ul.innerHTML = rows.length ? rows.map(r => `<li><button data-href="${r[2]}"><span>${r[0]}</span><small>${r[1]}</small></button></li>`).join('') : '<div class="empty">No matches.</div>';

    };

    inp.addEventListener('input', render); render();

    ul.addEventListener('click', e => { const b = e.target.closest('button'); if (b) location.href = b.dataset.href; });

  }



  function toastError(msg) { const t = document.createElement('div'); t.className = 'toast'; t.style.background = '#b42318'; t.innerHTML = icon('x') + '<span>' + esc(msg) + '</span>'; document.body.appendChild(t); setTimeout(() => t.remove(), 4200); }

  window.WP = { $, $$, esc, peso, icon, art, state: () => state, save, session, me, setMe, boot, load, post, signIn, signOut, mount, refreshBadge, modal, toast, toastError, dropdown, quickSearch,

    packages, pkgStatus, pkgById, fmtDate, fmtRange, bookings, bookingById, pendingCount, bookingRules, timeTone, fmtLeft, passengers,
    inquiries, newInquiryCount, logAdd, loadLog, log, ago, catOf, assetSrc, today };

})();

