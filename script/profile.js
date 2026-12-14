/* profile.js - "My bookings" page (front-end only, no backend).

   WHERE THE BOOKINGS COME FROM
     default            the booking just made on form.html (saved in sessionStorage as "wpgBooking"),
                        or nothing -> the "No Bookings Yet" state
     profile.html?demo=bookings   sample bookings (pending / confirmed / completed / cancelled)
     profile.html?demo=empty      force the empty state

   WHAT IT DOES
     - deadline countdown for the nearest unpaid balance (or the "All Clear" panel)
     - filter chips + search (destination or reference number)
     - Pay Balance / Cancel (confirm dialog, changes only this page), Modify opens the booking form          */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var NOW = Date.now();
  function inFuture(d, h, m, s) { return NOW + (((d * 24 + h) * 60 + m) * 60 + s) * 1000; }

  /* ---------- data ---------- */
  var DEMO = [
    { ref: '08-2014-3021', nation: 'Mondstadt', dates: 'December 4, 2026 - December 11, 2026', total: 18000, balance: 2000, due: inFuture(1, 17, 18, 33), status: 'pending' },
    { ref: '08-2014-3022', nation: 'Liyue',     dates: 'December 12, 2026 - December 16, 2026', total: 15000, balance: 5000, due: inFuture(4, 3, 10, 0), status: 'pending' },
    { ref: '09-2014-3105', nation: 'Inazuma',   dates: 'January 9, 2027 - January 12, 2027', total: 18000, balance: 0, due: 0, status: 'confirmed' },
    { ref: '05-2014-2870', nation: 'Sumeru',    dates: 'October 3, 2026 - October 5, 2026', total: 14000, balance: 0, due: 0, status: 'completed' },
    { ref: '06-2014-2911', nation: 'Natlan',    dates: 'November 6, 2026 - November 9, 2026', total: 16500, balance: 0, due: 0, status: 'cancelled' }
  ];

  function loadBookings() {
    var demo = new URLSearchParams(location.search).get('demo');
    if (demo === 'bookings') return DEMO.map(function (b) { return Object.assign({}, b); });
    if (demo === 'empty') return [];
    try {
      var raw = sessionStorage.getItem('wpgBooking');          // written by form.js
      if (raw) {
        var b = JSON.parse(raw);
        return [{
          ref: b.ref, nation: b.nation, dates: b.dates,
          total: parseInt(String(b.amount).replace(/\D/g, ''), 10) || 0,
          balance: 0, due: 0, status: 'confirmed'
        }];
      }
    } catch (e) { /* no stored booking */ }
    return [];
  }

  var bookings = loadBookings();
  var filter = 'all';
  var query = '';

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function peso(n) { return '<span class="peso">\u20B1</span>' + Number(n).toLocaleString('en-US'); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function parts(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    return { d: Math.floor(t / 86400), h: Math.floor(t % 86400 / 3600), m: Math.floor(t % 3600 / 60), s: t % 60 };
  }
  function leftText(ms) {
    if (ms <= 0) return 'Payment overdue';
    var p = parts(ms);
    if (p.d > 0) return 'Payment due in ' + p.d + 'd ' + p.h + 'h ' + p.m + 'm left';
    if (p.h > 0) return 'Payment due in ' + p.h + 'h ' + p.m + 'm left';
    return 'Payment due in ' + p.m + 'm ' + p.s + 's left';
  }
  function dueDateText(ts) {
    var d = new Date(ts);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }) + ', ' +
           d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
  function nextDeadline() {
    return bookings.filter(function (b) { return b.status === 'pending' && b.balance > 0 && b.due; })
                   .sort(function (a, b) { return a.due - b.due; })[0] || null;
  }

  var ICON = {
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zM5 10h14v9H5v-9z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 3v6l5 3 1-1.7-4-2.3V7h-2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.3 14.4-4-4 1.4-1.4 2.6 2.6 5.2-5.2 1.4 1.4-6.6 6.6z"/></svg>'
  };

  /* ---------- deadline panel ---------- */
  function renderDeadline() {
    var el = $('deadline'), n = nextDeadline();
    if (!n) {
      el.innerHTML = '<div class="dl-panel"><div><span class="dl-pill">All Clear</span>' +
        '<p class="dl-title">No active deadlines yet</p>' +
        '<p class="dl-sub">You don\u2019t have any payment cutoffs, check-in windows, or document deadlines yet.</p></div></div>';
      return;
    }
    el.innerHTML =
      '<div class="dl-panel"><div>' +
        '<span class="dl-pill">Deadline Countdown</span><span class="dl-ref">' + esc(n.ref) + ' ' + esc(n.nation) + '</span>' +
        '<p class="dl-title">Final Balance Payment Due (' + peso(n.balance) + ')</p>' +
        '<p class="dl-sub">Due ' + esc(dueDateText(n.due)) + '</p></div>' +
        '<div class="dl-timer" role="timer" aria-label="Time left to pay">' +
          '<div class="dl-box"><b data-t="d">00</b><span>Days</span></div>' +
          '<div class="dl-box"><b data-t="h">00</b><span>Hrs</span></div>' +
          '<div class="dl-box"><b data-t="m">00</b><span>Mins</span></div>' +
          '<div class="dl-box"><b data-t="s">00</b><span>Secs</span></div>' +
        '</div></div>' +
      '<div class="dl-actions">' +
        '<button class="pbtn" type="button" data-pay="' + esc(n.ref) + '">Pay Balance</button>' +
        '<button class="pbtn pbtn--ghost" type="button" data-view-deadlines>View Deadlines</button>' +
      '</div>';
    tick();
  }

  /* ---------- cards ---------- */
  function statusLine(b) {
    if (b.status === 'pending') return '<p class="card__status card__status--pending" data-due="' + b.due + '">' + ICON.clock + '<span>' + esc(leftText(b.due - Date.now())) + '</span></p>';
    if (b.status === 'confirmed') return '<p class="card__status card__status--confirmed">' + ICON.check + '<span>Fully paid</span></p>';
    if (b.status === 'completed') return '<p class="card__status card__status--completed">' + ICON.check + '<span>Trip completed</span></p>';
    return '<p class="card__status card__status--cancelled">' + ICON.clock + '<span>Booking cancelled</span></p>';
  }

  function cardHTML(b) {
    var open = b.status === 'pending' || b.status === 'confirmed';
    return '<article class="card is-' + b.status + '">' +
      '<img class="card__img" src="../assets/' + esc(b.nation.toLowerCase()) + '/itinerary.jpg" alt="">' +
      '<div class="card__body">' +
        '<p class="card__ref">' + esc(b.ref) + '</p>' +
        '<h2 class="card__title">' + esc(b.nation) + '</h2>' +
        '<p class="card__dates">' + ICON.cal + '<span>' + esc(b.dates) + '</span></p>' +
        '<p class="card__price"><span class="card__total">' + peso(b.total) + '</span>' +
          (b.status === 'pending' && b.balance > 0 ? '<span class="card__bal">Balance Due: ' + peso(b.balance) + '</span>' : '') + '</p>' +
        statusLine(b) +
        (open ? '<div class="card__btns">' +
          '<a class="pbtn" href="form.html?nation=' + encodeURIComponent(b.nation) + '">Modify</a>' +
          '<button class="pbtn pbtn--danger" type="button" data-cancel="' + esc(b.ref) + '">Cancel</button></div>' : '') +
      '</div></article>';
  }

  function renderList() {
    var q = query.trim().toLowerCase();
    var list = bookings.filter(function (b) {
      return (filter === 'all' || b.status === filter) &&
             (!q || b.nation.toLowerCase().indexOf(q) > -1 || b.ref.toLowerCase().indexOf(q) > -1);
    });
    $('cards').innerHTML = list.map(cardHTML).join('');
    $('empty').hidden = bookings.length > 0;
    $('nomatch').hidden = !(bookings.length > 0 && list.length === 0);
  }

  function renderAll() { renderDeadline(); renderList(); }

  /* ---------- live countdown ---------- */
  function tick() {
    var n = nextDeadline();
    if (n) {
      var p = parts(n.due - Date.now());
      ['d', 'h', 'm', 's'].forEach(function (k) {
        var el = document.querySelector('[data-t="' + k + '"]');
        if (el) el.textContent = two(p[k]);
      });
    }
    [].forEach.call(document.querySelectorAll('[data-due] span'), function (el) {
      el.textContent = leftText(+el.parentNode.getAttribute('data-due') - Date.now());
    });
  }
  setInterval(tick, 1000);

  /* ---------- filter chips + search ---------- */
  function setFilter(f) {
    filter = f;
    [].forEach.call(document.querySelectorAll('.chip'), function (c) {
      var on = c.getAttribute('data-filter') === f;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderList();
  }
  $('chips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (c) setFilter(c.getAttribute('data-filter'));
  });
  $('search').addEventListener('input', function (e) { query = e.target.value; renderList(); });

  /* ---------- confirm dialog (Pay Balance / Cancel) ---------- */
  var dlg = $('dlg'), onYes = null;
  function ask(o) {
    $('dlg-title').textContent = o.title;
    $('dlg-text').textContent = o.text;
    $('dlg-no').textContent = o.no;
    var yes = $('dlg-yes');
    yes.textContent = o.yes;
    yes.classList.toggle('pdlg__btn--danger', !!o.danger);
    onYes = o.onYes;
    if (dlg.showModal) dlg.showModal(); else if (window.confirm(o.title + '\n' + o.text)) { onYes(); }
  }
  $('dlg-no').addEventListener('click', function () { dlg.close(); });
  $('dlg-yes').addEventListener('click', function () { dlg.close(); if (onYes) onYes(); });
  dlg.addEventListener('click', function (e) {   // click on the dark backdrop (outside the box)
    var r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });

  function find(ref) { return bookings.filter(function (b) { return b.ref === ref; })[0]; }

  document.addEventListener('click', function (e) {
    var pay = e.target.closest('[data-pay]');
    if (pay) {
      var b = find(pay.getAttribute('data-pay'));
      if (!b) return;
      ask({
        title: 'Pay your balance?',
        text: 'Pay the remaining \u20B1' + b.balance.toLocaleString('en-US') + ' for ' + b.nation + ' (' + b.ref + ') now.',
        yes: 'Pay \u20B1' + b.balance.toLocaleString('en-US'), no: 'Not now',
        onYes: function () { b.balance = 0; b.status = 'confirmed'; renderAll(); }
      });
      return;
    }
    var cancel = e.target.closest('[data-cancel]');
    if (cancel) {
      var c = find(cancel.getAttribute('data-cancel'));
      if (!c) return;
      ask({
        title: 'Cancel this booking?',
        text: c.nation + ' (' + c.ref + ', ' + c.dates + ') will be cancelled.',
        yes: 'Cancel booking', no: 'Keep booking', danger: true,
        onYes: function () { c.status = 'cancelled'; c.balance = 0; renderAll(); }
      });
      return;
    }
    if (e.target.closest('[data-view-deadlines]')) {
      setFilter('pending');
      $('bookings').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  renderAll();
})();
