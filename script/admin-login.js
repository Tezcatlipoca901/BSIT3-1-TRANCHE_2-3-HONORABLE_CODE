(function(){
  const f = document.getElementById('loginForm'), err = document.getElementById('err');
  // already signed in as admin: go straight to the dashboard
  WPGApi.get('admin.php?action=me').then(r => { if (r.user) location.replace('admin-dashboard.html'); }, () => {});
  f.addEventListener('submit', e => {
    e.preventDefault();
    const email = f.username.value.trim(), pass = f.password.value;
    if (!email || !pass) {
      err.textContent = 'Please enter your email and password.'; err.hidden = false;
      return;
    }
    const btn = f.querySelector('.signin'); btn.disabled = true;
    WP.signIn(email, pass).then(() => { location.href = 'admin-dashboard.html'; }, ex => {
      err.textContent = ex.message; err.hidden = false;
      f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    }).then(() => { btn.disabled = false; });
  });
  f.addEventListener('input', () => err.hidden = true);
})();
