(function(){
  const f = document.getElementById('loginForm'), err = document.getElementById('err');
  WP.me().then(u => { if (u) location.replace('admin-dashboard.html'); });
  const show = msg => { err.textContent = msg; err.hidden = false; f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); };
  f.addEventListener('submit', e => {
    e.preventDefault();
    const email = f.username.value.trim(), pass = f.password.value;
    if (!email || !pass) { show('Please enter your email and password.'); return; }
    WP.signIn(email, pass).then(() => { location.href = 'admin-dashboard.html'; }, ex => show(ex.message || 'Incorrect email or password.'));
  });
  f.addEventListener('input', () => err.hidden = true);
})();
