/* api.js - tiny helper for talking to the PHP API in /api (load it before the page's own script).

     WPGApi.get('catalog.php?action=departures')            -> Promise<data>
     WPGApi.post('bookings.php?action=create', { ... })     -> Promise<data>

   Every API answer is JSON { ok, ... }. When ok is false the promise is rejected with an
   Error whose message is safe to show to the user (err.status holds the HTTP status).
   The pages must be opened through Laragon (http://localhost/...), not as a file:// path. */
(function () {
  'use strict';

  var SCRIPT = document.currentScript;
  var BASE = '../api/';
  var csrfToken = null;
  try { if (SCRIPT && SCRIPT.src) BASE = new URL('../api/', SCRIPT.src).href; } catch (e) { /* keep relative */ }

  function call(path, options) {
    if (location.protocol === 'file:') {
      return Promise.reject(new Error('Open this page through Laragon (http://localhost/...) so it can reach the database.'));
    }
    return fetch(BASE + path, Object.assign({ credentials: 'same-origin', headers: { Accept: 'application/json' } }, options))
      .then(function (res) {
        return res.json().catch(function () { return { ok: false, error: 'The server sent an unexpected answer.' }; })
          .then(function (data) {
            if (data && typeof data.csrf === 'string' && data.csrf) {
              csrfToken = data.csrf;
            }
            if (!res.ok || !data.ok) {
              var err = new Error(data.error || 'Request failed.');
              err.status = res.status;
              throw err;
            }
            return data;
          });
      }, function () {
        throw new Error('Cannot reach the server. Is Laragon running?');
      });
  }

  function ensureCsrf() {
    if (csrfToken) return Promise.resolve(csrfToken);
    return call('auth.php?action=csrf', { method: 'GET' }).then(function (data) {
      csrfToken = data.csrf || null;
      return csrfToken;
    });
  }

  window.WPGApi = {
    base: BASE,
    get: function (path) { return call(path, { method: 'GET' }); },
    post: function (path, body) {
      return ensureCsrf().then(function (token) {
        var headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
        if (token) headers['X-CSRF-Token'] = token;
        return call(path, {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(body || {})
        }).then(function (data) {
          if (/[?&]action=logout(&|$)/.test(path)) csrfToken = null;
          return data;
        });
      });
    },
    clearCsrf: function () { csrfToken = null; }
  };
})();
