(function(){
  if (WP.session()) { location.replace('admin-dashboard.html'); return; }
  const f = document.getElementById('loginForm'), err = document.getElementById('err');
  f.addEventListener('submit', e => {
    e.preventDefault();
    const u = f.username.value.trim().toLowerCase(), p = f.password.value;
    if ((u === 'director' || u === 'admin') && p === 'TourDesk2026!') { WP.signIn(u); location.href = 'admin-dashboard.html'; return; }
    err.hidden = false; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
  });
  f.addEventListener('input', () => err.hidden = true);
})();
