/* nations.js - nation pages only.
   Book Now needs a login first: flag every booking link, and login-modal.js
   (the reusable pop-up) opens the sign-in and then continues to the booking page. */
document.querySelectorAll('a[href*="form.html"]').forEach(function (a) {
  a.setAttribute('data-login-required', '');
});
