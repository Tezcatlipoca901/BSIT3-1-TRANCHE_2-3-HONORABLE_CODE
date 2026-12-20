/* profile.js - "My bookings" page.

   WHERE THE BOOKINGS COME FROM
     the signed-in customer's bookings in the database (api/bookings.php?action=mine).
     Signed out -> the empty state asks them to sign in.

   WHAT IT DOES
     - deadline countdown for the nearest unpaid invoice (or the "All Clear" panel)
     - filter chips + search (destination or invoice number)
     - Pay Balance / Cancel (saved to the database), Passengers (add or edit traveler records),
       Modify opens the booking form                                                              */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var NOW = Date.now();
  function inFuture(d, h, m, s) { return NOW + (((d * 24 + h) * 60 + m) * 60 + s) * 1000; }

  /* ---------- data (from the database) ---------- */
  function longDate(iso) {
    var p = iso.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  var bookings = [];
  var signedOut = false;

  function load() {
    return WaypointLogin.ready.then(function () {
      var user = WaypointLogin.user();
      if (!user) { signedOut = true; bookings = []; renderAll(); return; }
      signedOut = false;
      return WPGApi.get('bookings.php?action=mine').then(function (res) {
        bookings = res.bookings.map(function (b) {
          return {
            id: b.booking_id, ref: b.ref, nation: b.nation, travelers: b.travelers, passengers: b.passengers,
            dates: longDate(b.departure_date) + ' - ' + longDate(b.return_date),
            total: b.total, balance: b.balance, due: b.due, status: b.status,
            method: b.method, canPay: !!b.can_pay, canCancel: !!b.can_cancel
          };
        });
        renderAll();
      });
    }).catch(function (e) { showError(e.message); });
  }
  function showError(msg) {
    $('cards').innerHTML = '<p class="nomatch" role="alert">Could not load your bookings: ' + esc(msg) + '</p>';
  }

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
  // Only bookings that can still be paid: past the deadline the database refuses payment.
  function nextDeadline() {
    var now = Date.now();
    return bookings.filter(function (b) { return b.status === 'pending' && b.balance > 0 && b.due > now; })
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
        (n.canPay ? '<button class="pbtn" type="button" data-pay="' + esc(n.ref) + '">Pay Balance</button>'
                  : '<p class="dl-sub">Pay at the WaypointGO office before the deadline. Our staff will confirm your booking there.</p>') +
        '<button class="pbtn pbtn--ghost" type="button" data-view-deadlines>View Deadlines</button>' +
      '</div>';
    tick();
  }

  /* ---------- cards ---------- */
  function statusLine(b) {
    if (b.status === 'pending') return '<p class="card__status card__status--pending" data-due="' + b.due + '">' + ICON.clock + '<span>' + esc(leftText(b.due - Date.now())) + '</span></p>';
    if (b.status === 'expired') return '<p class="card__status card__status--cancelled">' + ICON.clock + '<span>Payment deadline passed</span></p>';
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
          '<button class="pbtn pbtn--ghost" type="button" data-pax="' + esc(b.ref) + '">Passengers (' + b.passengers.length + '/' + b.travelers + ')</button>' +
          (b.canCancel ? '<button class="pbtn pbtn--danger" type="button" data-cancel="' + esc(b.ref) + '">Cancel</button>' : '') + '</div>' : '') +
        (b.status === 'expired' && b.canCancel ? '<div class="card__btns">' +   // cancelling frees its seats for other travelers
          '<button class="pbtn pbtn--danger" type="button" data-cancel="' + esc(b.ref) + '">Cancel booking</button></div>' : '') +
      '</div></article>';
  }

  function renderList() {
    var q = query.trim().toLowerCase();
    var list = bookings.filter(function (b) {
      return (filter === 'all' || b.status === filter || (filter === 'cancelled' && b.status === 'expired')) &&
             (!q || b.nation.toLowerCase().indexOf(q) > -1 || b.ref.toLowerCase().indexOf(q) > -1);
    });
    $('cards').innerHTML = list.map(cardHTML).join('');
    $('empty').hidden = bookings.length > 0;
    var emptyTitle = $('empty').querySelector('h2'), emptyText = $('empty').querySelector('p'), emptyBtn = $('empty').querySelector('a');
    if (signedOut) {
      emptyTitle.textContent = 'Sign In to See Your Bookings';
      emptyText.textContent = 'Your itineraries, invoices, and live deadline countdowns are saved to your account.';
      emptyBtn.textContent = 'Sign In'; emptyBtn.setAttribute('data-login-open', ''); emptyBtn.setAttribute('href', '#');
    } else if (emptyBtn.hasAttribute('data-login-open')) {
      emptyTitle.textContent = 'No Bookings Yet';
      emptyText.textContent = 'Your upcoming itineraries, e-tickets, and live deadline countdowns will appear here once you reserve your first trip.';
      emptyBtn.textContent = 'Book Your First Trip'; emptyBtn.removeAttribute('data-login-open'); emptyBtn.setAttribute('href', 'home.html#nations');
    }
    $('nomatch').hidden = !(bookings.length > 0 && list.length === 0);
  }

  function renderAll() { renderDeadline(); renderList(); }

  /* ---------- live countdown ---------- */
  var shown = null;   // the booking in the countdown panel
  function tick() {
    var n = nextDeadline();
    if ((n && n.ref) !== shown) {                                     // a deadline just passed
      var now = Date.now();
      bookings.forEach(function (b) { if (b.status === 'pending' && b.due && b.due <= now) b.status = 'expired'; });
      shown = n && n.ref; renderAll(); return;
    }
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

  function act(what, b) {
    WPGApi.post('bookings.php?action=' + what, { booking_id: b.id }).then(load, function (e) { alert(e.message); });
  }

  /* ---------- passenger records (one row per traveler) ---------- */
  function editPassengers(b) {
    var d = document.createElement('dialog');
    d.className = 'pdlg';
    var rows = '';
    for (var i = 0; i < b.travelers; i++) {
      var p = b.passengers[i] || { passenger_id: 0, full_name: '', age: '', note: '' };
      rows += '<fieldset data-pid="' + p.passenger_id + '" style="border:0;padding:0;margin:0 0 12px;display:grid;grid-template-columns:2fr 70px;gap:6px">' +
        '<legend style="font-weight:600;margin-bottom:4px">Traveler ' + (i + 1) + '</legend>' +
        '<input name="full_name" placeholder="Full name" maxlength="60" value="' + esc(p.full_name) + '" aria-label="Traveler ' + (i + 1) + ' full name">' +
        '<input name="age" type="number" min="0" max="120" placeholder="Age" value="' + esc(p.age) + '" aria-label="Traveler ' + (i + 1) + ' age">' +
        '<input name="note" placeholder="Note (optional): allergies, assistance..." maxlength="300" value="' + esc(p.note || '') + '" style="grid-column:1/-1" aria-label="Traveler ' + (i + 1) + ' note">' +
        '</fieldset>';
    }
    d.innerHTML = '<h2>Passengers</h2><p>' + esc(b.nation) + ' (' + esc(b.ref) + '). Leave a row empty if you don\u2019t know the traveler yet.</p>' +
      '<form method="dialog">' + rows + '<p class="pax-err" role="alert" style="color:#b42318;min-height:1.2em;margin:0 0 8px"></p>' +
      '<div class="pdlg__row"><button class="pdlg__btn pdlg__btn--ghost" type="button" value="cancel">Close</button>' +
      '<button class="pdlg__btn" type="submit">Save passengers</button></div></form>';
    document.body.appendChild(d);
    d.addEventListener('close', function () { d.remove(); });
    d.querySelector('[value="cancel"]').addEventListener('click', function () { d.close(); });
    d.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var list = [].map.call(d.querySelectorAll('fieldset'), function (fs) {
        return { passenger_id: +fs.getAttribute('data-pid'), full_name: fs.elements.full_name.value.trim(), age: fs.elements.age.value, note: fs.elements.note.value.trim() };
      }).filter(function (p) { return p.full_name || p.age !== ''; });
      WPGApi.post('bookings.php?action=passengers', { booking_id: b.id, passengers: list }).then(function () {
        d.close(); load();
      }, function (err) { d.querySelector('.pax-err').textContent = err.message; });
    });
    d.showModal();
  }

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
        onYes: function () { act('pay', b); }
      });
      return;
    }
    var paxBtn = e.target.closest('[data-pax]');
    if (paxBtn) { var pb = find(paxBtn.getAttribute('data-pax')); if (pb) editPassengers(pb); return; }
    var cancel = e.target.closest('[data-cancel]');
    if (cancel) {
      var c = find(cancel.getAttribute('data-cancel'));
      if (!c) return;
      ask({
        title: 'Cancel this booking?',
        text: c.nation + ' (' + c.ref + ', ' + c.dates + ') will be cancelled.',
        yes: 'Cancel booking', no: 'Keep booking', danger: true,
        onYes: function () { act('cancel', c); }
      });
      return;
    }
    if (e.target.closest('[data-view-deadlines]')) {
      setFilter('pending');
      $('bookings').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  renderAll();
  load();
  document.addEventListener('waypointgo:login', load);   // signed in from the empty state
})();
