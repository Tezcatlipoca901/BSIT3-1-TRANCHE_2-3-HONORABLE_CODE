/* login-modal.js - reusable login pop-up for WaypointGO (front-end only, no backend).

   FILES   design/login-modal.css  +  script/login-modal.js   (template/login-modal.html = demo page)

   USE ON ANY PAGE
     <link rel="stylesheet" href="../design/login-modal.css">
     <script src="../script/login-modal.js"></script>

   TRIGGERS (just add an attribute, no extra JS needed)
     <button data-login-open>Sign In</button>
         opens the pop-up; after signing in it simply closes.
     <button data-login-open data-login-redirect="form.html">...</button>
         opens the pop-up; after signing in it goes to that page.
     <a href="form.html" data-login-required>Book Now</a>
         link that needs a login: opens the pop-up first, then follows the link.
     <button data-login-open data-login-view="register">Register</button>
         opens the pop-up on the Register form (the pop-up has both: Sign In and Register,
         switched by the "Register Now" / "Login Now" links).

   SIGNED-IN UI  data-auth="guest"  -> only visible while signed out   (e.g. the Sign In button)
                 data-auth="user"   -> only visible while signed in    (e.g. the profile icon)
                 (the page gets class "is-signed-in" after a successful sign in, and again on every page
                  load while the login is remembered)
   JS API       WaypointLogin.open(redirectUrl?, 'register'?)   WaypointLogin.close()   WaypointLogin.isLoggedIn()   WaypointLogin.signOut()
   EVENTS       document 'waypointgo:login'     after a successful sign in (or register)
                document 'waypointgo:register'  after a successful register  (event.detail = {username, email})
   OPTION       <script src="..." data-remember="false">  -> do NOT remember the login (the pop-up shows every
                time, handy for demos). By default the login is remembered for the browser tab, so it
                survives moving between pages; closing the tab (or WaypointLogin.signOut()) forgets it.   */
(function () {
  'use strict';

  var SCRIPT = document.currentScript;
  var REMEMBER_LOGIN = !(SCRIPT && SCRIPT.getAttribute('data-remember') === 'false');   // on by default
  var SESSION_KEY = 'waypointgo_logged_in';

  // logo path is resolved from this script's own location, so the pop-up works from any page
  var LOGO_URL = '../assets/logo.png';
  try { if (SCRIPT && SCRIPT.src) LOGO_URL = new URL('../assets/logo.png', SCRIPT.src).href; } catch (e) { /* keep relative */ }

  var signedIn = false;     // drives the guest / user switch (see data-auth)

  var pendingHref = null;   // where to go after signing in (null = just close)
  var lastFocus = null;

  /* ---------- remember the login for this browser tab (never throws) ----------
     sessionStorage is the main place; window.name is a backup that also survives page changes
     when a browser gives every local file its own storage (e.g. Firefox opening files directly). */
  var NAME_TOKEN = 'waypointgo_logged_in';
  function nameHas() { return String(window.name || '').indexOf(NAME_TOKEN) > -1; }
  function isLoggedIn() {
    if (!REMEMBER_LOGIN) return false;
    try { if (sessionStorage.getItem(SESSION_KEY) === '1') return true; } catch (e) { /* blocked */ }
    return nameHas();
  }
  function setLoggedIn() {
    if (!REMEMBER_LOGIN) return;
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) { /* blocked */ }
    if (!nameHas()) window.name = (window.name ? window.name + ' ' : '') + NAME_TOKEN;
  }
  function clearLoggedIn() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* blocked */ }
    window.name = String(window.name || '').replace(NAME_TOKEN, '').trim();
  }

  /* ---------- build the pop-up ---------- */
  var ICON = {
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 5.5A1.5 1.5 0 0 1 3.5 4h17A1.5 1.5 0 0 1 22 5.5v.3l-10 6.4L2 5.8v-.3zM2 8.15V18.5A1.5 1.5 0 0 0 3.5 20h17a1.5 1.5 0 0 0 1.5-1.5V8.15l-9.46 6.05a1 1 0 0 1-1.08 0L2 8.15z"/></svg>',
    user: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a4.6 4.6 0 1 0 0-9.2 4.6 4.6 0 0 0 0 9.2zm0 2.3c-4.1 0-7.8 2.1-7.8 5.2 0 .9.7 1.3 1.5 1.3h12.6c.8 0 1.5-.4 1.5-1.3 0-3.1-3.7-5.2-7.8-5.2z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10H7zm2.2 0h5.6V7.5a2.8 2.8 0 0 0-5.6 0V10zM12 13.6a1.6 1.6 0 0 0-.8 3v1.6h1.6v-1.6a1.6 1.6 0 0 0-.8-3z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6 6.4 5z"/></svg>',
    google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.18a5.28 5.28 0 0 1-2.29 3.47v2.88h3.7c2.17-2 3.41-4.94 3.41-8.59z"/><path fill="#34A853" d="M12 23c3.1 0 5.7-1.03 7.59-2.79l-3.7-2.88c-1.03.69-2.34 1.1-3.89 1.1-2.99 0-5.52-2.02-6.42-4.73H1.76v2.97A11.5 11.5 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.58 13.7A6.9 6.9 0 0 1 5.22 11.5c0-.76.13-1.5.36-2.2V6.33H1.76a11.5 11.5 0 0 0 0 10.34l3.82-2.97z"/><path fill="#EA4335" d="M12 4.57c1.69 0 3.2.58 4.39 1.72l3.29-3.29C17.7 1.14 15.1 0 12 0A11.5 11.5 0 0 0 1.76 6.33l3.82 2.97C6.48 6.59 9.01 4.57 12 4.57z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M24 12a12 12 0 1 0-13.88 11.85v-8.38H7.08V12h3.04V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.88V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M16.37 1.43c0 1.14-.42 2.2-1.12 2.98-.75.84-1.97 1.49-2.97 1.41-.13-1.1.4-2.25 1.07-2.97.76-.82 2.05-1.44 3.02-1.42zM20.5 17.2c-.55 1.27-.81 1.84-1.52 2.96-.99 1.57-2.39 3.52-4.12 3.54-1.54.02-1.94-1-4.03-.99-2.09.01-2.53 1.01-4.07.99-1.73-.02-3.05-1.78-4.04-3.35C-.1 15.9-.39 10.8 1.32 8.2c1.21-1.85 3.12-2.93 4.92-2.93 1.83 0 2.98 1 4.5 1 1.47 0 2.36-1 4.48-1 1.6 0 3.3.87 4.51 2.38-3.96 2.17-3.32 7.83.77 9.55z"/></svg>'
  };

  var overlay, dialog, lead;
  var LEAD = {
    login: 'Ready for your next adventure? Sign in below',
    register: 'Ready for your next adventure? Register below.'
  };

  // one labelled input row (icon + input + optional show/hide eye + error line)
  function field(id, icon, type, placeholder, autocomplete, eye) {
    return '<div class="login-field">' +
      '<label class="login-input" for="' + id + '">' +
        '<span class="login-input__icon">' + icon + '</span>' +
        '<input id="' + id + '" type="' + type + '" name="' + id + '" placeholder="' + placeholder + '" autocomplete="' + autocomplete + '" required>' +
        (eye ? '<button class="login-input__eye" type="button" aria-label="Show password" aria-pressed="false">' + ICON.eye + '</button>' : '') +
      '</label>' +
      '<p class="login-error" id="' + id + '-err" role="alert"></p>' +
    '</div>';
  }

  function q(id) { return overlay.querySelector('#' + id); }

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'login-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" tabindex="-1">' +
        '<button class="login-modal__close" type="button" aria-label="Close">' + ICON.close + '</button>' +
        '<img class="login-modal__logo" src="' + LOGO_URL + '" alt="waypointgo.">' +
        '<p class="login-modal__lead" id="login-title">' + LEAD.login + '</p>' +

        /* ----- sign in ----- */
        '<form class="login-form" data-view="login" novalidate>' +
          field('login-email', ICON.mail, 'email', 'Email', 'email', false) +
          field('login-password', ICON.lock, 'password', 'Password', 'current-password', true) +
          '<a class="login-forgot" href="#">Forgot your password?</a>' +
          '<button class="login-submit" type="submit">Sign In</button>' +
        '</form>' +

        /* ----- register ----- */
        '<form class="login-form" data-view="register" novalidate hidden>' +
          field('reg-username', ICON.user, 'text', 'Username', 'username', false) +
          field('reg-email', ICON.mail, 'email', 'Email', 'email', false) +
          field('reg-password', ICON.lock, 'password', 'Password', 'new-password', true) +
          field('reg-confirm', ICON.lock, 'password', 'Confirm Password', 'new-password', true) +
          '<button class="login-submit" type="submit">Register</button>' +
        '</form>' +

        '<div class="login-or"><span>OR</span></div>' +
        '<div class="login-social">' +
          '<button type="button" data-provider="Google" aria-label="Continue with Google">' + ICON.google + '</button>' +
          '<button type="button" data-provider="Facebook" aria-label="Continue with Facebook">' + ICON.facebook + '</button>' +
          '<button type="button" data-provider="Apple" aria-label="Continue with Apple">' + ICON.apple + '</button>' +
        '</div>' +
        '<p class="login-register" data-view="login">Don\u2019t have account? <a href="#" data-switch="register">Register Now</a></p>' +
        '<p class="login-register" data-view="register" hidden>Already have account? <a href="#" data-switch="login">Login Now</a></p>' +
      '</div>';
    document.body.appendChild(overlay);

    dialog = overlay.querySelector('.login-modal');
    lead = overlay.querySelector('.login-modal__lead');

    // keep the page behind from scrolling (unless the pop-up itself needs to scroll on a very small screen)
    function stopPageScroll(e) { if (overlay.scrollHeight <= overlay.clientHeight) e.preventDefault(); }
    overlay.addEventListener('wheel', stopPageScroll, { passive: false });
    overlay.addEventListener('touchmove', stopPageScroll, { passive: false });

    // close: X button, click on the dark backdrop
    overlay.querySelector('.login-modal__close').addEventListener('click', closeLogin);
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeLogin(); });

    // clicks inside the pop-up
    overlay.addEventListener('click', function (e) {
      var sw = e.target.closest('[data-switch]');                 // Register Now / Login Now
      if (sw) { e.preventDefault(); showView(sw.getAttribute('data-switch'), true); return; }

      var eye = e.target.closest('.login-input__eye');            // show / hide password
      if (eye) {
        var input = eye.closest('.login-input').querySelector('input');
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eye.innerHTML = show ? ICON.eyeOff : ICON.eye;
        eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        eye.setAttribute('aria-pressed', show ? 'true' : 'false');
        input.focus();
        return;
      }
      if (e.target.closest('.login-forgot')) { e.preventDefault(); return; }   // no reset page yet
      if (e.target.closest('.login-social button')) {          // no social sign-in on the server yet
        var visible = overlay.querySelector('form:not([hidden]) input');
        if (visible) setError(visible, e.target.closest('button').getAttribute('data-provider') + ' sign-in is not available yet. Use your email instead.');
      }
    });

    // submit (sign in or register)
    overlay.addEventListener('submit', function (e) {
      e.preventDefault();
      var isRegister = e.target.getAttribute('data-view') === 'register';
      var btn = e.target.querySelector('.login-submit');
      var req;
      if (isRegister) {
        var d = validateRegister(); if (!d) return;
        req = WPGApi.post('auth.php?action=register', { username: d.username, email: d.email, password: q('reg-password').value });
      } else {
        if (!validateLogin()) return;
        req = WPGApi.post('auth.php?action=login', { email: q('login-email').value.trim(), password: q('login-password').value });
      }
      btn.disabled = true;
      req.then(function (res) {
        currentUser = res.user;
        completeLogin(res.user, isRegister);
      }, function (err) {
        setError(q(isRegister ? 'reg-email' : 'login-password'), err.message);
      }).then(function () { btn.disabled = false; });
    });

    // clear a field's error as soon as the person edits it
    overlay.addEventListener('input', function (e) {
      if (e.target.matches('.login-input input')) setError(e.target, '');
    });

    // keyboard: Esc closes, Tab stays inside the pop-up
    document.addEventListener('keydown', function (e) {
      if (overlay.hidden) return;
      if (e.key === 'Escape') { closeLogin(); return; }
      if (/^(PageUp|PageDown|Home|End|ArrowUp|ArrowDown)$/.test(e.key) && e.target.tagName !== 'INPUT'
          && overlay.scrollHeight <= overlay.clientHeight) { e.preventDefault(); return; }
      if (e.key === 'Tab') trapFocus(e);
    });
  }

  function trapFocus(e) {
    var items = [].filter.call(dialog.querySelectorAll('button, a[href], input'), function (el) { return el.offsetParent !== null; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- views: sign in <-> register ---------- */
  function showView(name, focusFirst) {
    [].forEach.call(overlay.querySelectorAll('[data-view]'), function (el) { el.hidden = el.getAttribute('data-view') !== name; });
    lead.textContent = LEAD[name];
    clearErrors();
    if (focusFirst) {
      var f = overlay.querySelector('form[data-view="' + name + '"] input');
      if (f) f.focus();
    }
  }

  /* ---------- validation ---------- */
  function setError(input, msg) {
    var wrap = input.closest('.login-field');
    wrap.querySelector('.login-error').textContent = msg;
    input.closest('.login-input').classList.toggle('is-invalid', !!msg);
  }
  function clearErrors() {
    [].forEach.call(overlay.querySelectorAll('.login-input input'), function (i) { setError(i, ''); });
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // returns true when every rule passes; the first failing field gets the focus
  function check(rules) {
    var firstBad = null;
    rules.forEach(function (r) {
      var msg = r[1];
      setError(r[0], msg);
      if (msg && !firstBad) firstBad = r[0];
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  function validateLogin() {
    var email = q('login-email'), pass = q('login-password'), e = email.value.trim();
    return check([
      [email, !e ? 'Please enter your email.' : !EMAIL_RE.test(e) ? 'Enter a valid email address.' : ''],
      [pass, !pass.value ? 'Please enter your password.' : '']
    ]);
  }

  function validateRegister() {
    var user = q('reg-username'), email = q('reg-email'), pass = q('reg-password'), conf = q('reg-confirm');
    var u = user.value.trim(), e = email.value.trim();
    var ok = check([
      [user, !u ? 'Please choose a username.' : !/^[A-Za-z0-9_.]{3,20}$/.test(u) ? 'Use 3\u201320 letters, numbers, \u201C.\u201D or \u201C_\u201D.' : ''],
      [email, !e ? 'Please enter your email.' : !EMAIL_RE.test(e) ? 'Enter a valid email address.' : ''],
      [pass, !pass.value ? 'Please create a password.' : pass.value.length < 8 ? 'Password must be at least 8 characters.' : ''],
      [conf, !conf.value ? 'Please confirm your password.' : conf.value !== pass.value ? 'Passwords do not match.' : '']
    ]);
    return ok ? { username: u, email: e } : null;
  }

  /* ---------- open / close / finish ---------- */
  function resetPasswordEyes() {
    [].forEach.call(overlay.querySelectorAll('.login-input__eye'), function (eye) {
      eye.closest('.login-input').querySelector('input').type = 'password';
      eye.innerHTML = ICON.eye;
      eye.setAttribute('aria-label', 'Show password');
      eye.setAttribute('aria-pressed', 'false');
    });
  }

  function openLogin(href, view) {
    if (!overlay) build();
    pendingHref = href;
    lastFocus = document.activeElement;
    [].forEach.call(overlay.querySelectorAll('form'), function (f) { f.reset(); });
    resetPasswordEyes();
    showView(view === 'register' ? 'register' : 'login', false);

    overlay.hidden = false;
    document.documentElement.classList.add('login-open');
    // next frame so the fade/scale transition plays
    requestAnimationFrame(function () {
      overlay.classList.add('is-open');
      var f = overlay.querySelector('form:not([hidden]) input');
      if (f) f.focus();
    });
  }

  function closeLogin() {
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('login-open');
    setTimeout(function () { overlay.hidden = true; }, 200);
    pendingHref = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function safeRedirect(target) {
    if (!target) return null;
    try {
      var u = new URL(target, window.location.href);
      if (u.origin === window.location.origin && (u.protocol === 'http:' || u.protocol === 'https:')) {
        return u.href;
      }
    } catch (e) { /* invalid URL */ }
    return null;
  }

  // a successful sign in OR register: remember it, close, and continue to the page that was asked for
  function completeLogin(detail, isNew) {
    setLoggedIn();
    setSignedIn(true);
    var target = safeRedirect(pendingHref);
    closeLogin();
    if (isNew) document.dispatchEvent(new CustomEvent('waypointgo:register', { detail: detail }));
    document.dispatchEvent(new CustomEvent('waypointgo:login', { detail: detail }));
    if (target) window.location.href = target;   // e.g. the booking page
  }

  /* ---------- signed-in state (guest / user switch) ---------- */
  function setSignedIn(on) {
    signedIn = !!on;
    document.documentElement.classList.toggle('is-signed-in', signedIn);
  }
  function signOut() {
    clearLoggedIn();
    setSignedIn(false);
    currentUser = null;
    return WPGApi.post('auth.php?action=logout').catch(function () { /* already signed out */ });
  }
  setSignedIn(isLoggedIn());   // on load: signed in if a login is remembered for this tab

  // The server session is the real source of truth: sync with it once per page load.
  var currentUser = null;
  var shownUserId = null;   // who this page was drawn for (null = guest)
  var ready = WPGApi.get('auth.php?action=me').then(function (res) {
    currentUser = res.user;
    shownUserId = currentUser ? currentUser.user_id : null;
    if (currentUser) setLoggedIn(); else clearLoggedIn();
    setSignedIn(!!currentUser);
    return currentUser;
  }, function () {
    currentUser = null;
    clearLoggedIn();
    setSignedIn(false);
    return null;
  });
  /* Back / Forward button. The browser can show a saved copy of the page without running its scripts again,
     so after a sign out, Back would still show the old bookings. Ask the server who is signed in now and
     reload the page if that changed. Pages with <body data-protected> stay hidden until the check is done. */
  window.addEventListener('pageshow', function (e) {
    setSignedIn(isLoggedIn());
    if (!e.persisted) return;
    var root = document.documentElement, guard = document.body && document.body.hasAttribute('data-protected');
    if (guard) root.style.visibility = 'hidden';
    WPGApi.get('auth.php?action=me').then(function (res) { return res.user ? res.user.user_id : null; },
                                          function () { return null; })
      .then(function (id) {
        if (id !== shownUserId) { window.location.reload(); return; }
        root.style.visibility = '';
      });
  });

  /* ---------- triggers ---------- */
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var out = e.target.closest('[data-signout]');   // Sign Out button: end the session, then go home
    if (out) {
      e.preventDefault();
      var prompt = document.createElement('dialog');
      prompt.className = 'signout-dialog';
      prompt.setAttribute('aria-labelledby', 'signout-title');
      prompt.setAttribute('aria-describedby', 'signout-message');
      prompt.innerHTML =
        '<h2 id="signout-title">Sign out?</h2>' +
        '<p id="signout-message">You will need to sign in again to view your bookings.</p>' +
        '<form method="dialog"><button value="cancel" autofocus>Cancel</button>' +
        '<button value="confirm">Sign Out</button></form>';
      document.body.appendChild(prompt);
      prompt.addEventListener('close', function () {
        prompt.remove();
        if (prompt.returnValue !== 'confirm') return;
        out.disabled = true;
        signOut().then(function () { window.location.replace('home.html'); });
      });
      prompt.showModal();
      return;
    }
    var opener = e.target.closest('[data-login-open]');
    if (opener) {
      e.preventDefault();
      openLogin(opener.getAttribute('data-login-redirect'), opener.getAttribute('data-login-view'));
      return;
    }
    var link = e.target.closest('a[data-login-required]');
    if (!link) return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (isLoggedIn()) return;                     // already signed in: follow the link
    e.preventDefault();
    openLogin(link.getAttribute('href'));
  });

  window.WaypointLogin = {
    open: openLogin, close: closeLogin, isLoggedIn: isLoggedIn, signOut: signOut,
    ready: ready,                                   // Promise<user|null> after the server check
    user: function () { return currentUser; }
  };
})();
