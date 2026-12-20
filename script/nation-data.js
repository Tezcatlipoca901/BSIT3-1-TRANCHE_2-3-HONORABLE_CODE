/* nation-data.js - nation pages only (load after api.js).
   Fills the page with what admins saved in the database: hero text, price and duration, the three
   map spots, the hotel box, the day-by-day itinerary and the local delicacies.
   The HTML already holds the same content, so if the database cannot be reached the page still works. */
(function () {
  'use strict';
  if (!window.WPGApi) return;

  var title = document.querySelector('.hero__title');
  if (!title) return;
  var nation = title.textContent.trim();

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Database paths are relative to the site root (assets/...); these pages live in template/.
  function src(path) { return /^(https?:|data:|\.\.\/)/.test(path) ? path : '../' + path; }
  function setText(sel, root, text) { var el = (root || document).querySelector(sel); if (el && text) el.textContent = text; }
  function sameImage(img, path) { return img && decodeURIComponent(img.getAttribute('src') || '').replace(/^\.\.\//, '') === path; }

  WPGApi.get('catalog.php?action=package&nation=' + encodeURIComponent(nation)).then(function (r) {
    var p = r.package;

    /* Hero */
    setText('.hero__tag', null, p.tagline);
    setText('.hero__desc', null, p.description);
    var price = document.querySelector('.trip-meta__price');
    if (price) price.innerHTML = '<span class="peso">₱</span>' + Number(p.price).toLocaleString('en-US') + '<small>per pax</small>';
    var dur = document.querySelector('.trip-meta__dur');
    if (dur) dur.innerHTML = '<img src="../assets/icon-time.png" alt="">' + p.days + ' Days / ' + p.nights + ' Nights';

    /* Map spots: the page layout has three. Stop names are stored as "Name (Region)". */
    var spots = document.querySelector('.spots');
    document.querySelectorAll('.spot').forEach(function (el, i) {
      var s = p.places[i];
      if (!s) return;
      var m = /^(.*?)\s*\((.*)\)\s*$/.exec(s.name), name = m ? m[1] : s.name, region = m ? m[2] : '';
      setText('.spot__title', el, name);
      var reg = el.querySelector('.spot__region');
      if (reg) reg.textContent = region;
      var img = el.querySelector('.spot__photo');
      if (img && s.image) { img.src = src(s.image); img.alt = name + (region ? ', ' + region : ''); }
      setText('.spot__caption', el, s.description);
      if (spots) { spots.style.setProperty('--p' + (i + 1) + 'x', s.x); spots.style.setProperty('--p' + (i + 1) + 'y', s.y); }
    });

    /* Hotel box beside the itinerary */
    var fig = document.querySelector('.itinerary__photo');
    if (fig && p.hotel) {
      var himg = fig.querySelector('img');
      if (himg && p.hotel.image) { himg.src = src(p.hotel.image); himg.alt = p.hotel.name || nation; }
      setText('figcaption strong', fig, p.hotel.name);
      setText('figcaption span', fig, p.hotel.caption);
    }

    /* Itinerary */
    var timeline = document.querySelector('.timeline');
    if (timeline && p.itinerary.length) {
      timeline.innerHTML = p.itinerary.map(function (d) {
        return '<li class="day"><span class="day__num">' + esc(d.day) + '</span><div class="day__card">' +
          '<h3>' + esc(d.title) + '</h3><p>' + esc(d.description) + '</p>' +
          (d.hotel ? '<p class="day__stay"><img src="../assets/hotel-icon.png" alt="">Overnight at ' + esc(d.hotel) + '</p>' : '') +
          '</div></li>';
      }).join('');
    }

    /* Local delicacies: flip cards. A dish photo changed in the admin shows on both sides of its card. */
    var list = document.querySelector('.dishes');
    if (list && p.delicacies.length) {
      var items = list.querySelectorAll(':scope > li'), template = items[items.length - 1];
      p.delicacies.forEach(function (dish, i) {
        var li = items[i];
        if (!li && template) {
          li = template.cloneNode(true);
          var box = li.querySelector('.dish-toggle'), lab = li.querySelector('.dish-flip');
          var id = nation.toLowerCase() + '-dish-' + (i + 1);
          if (box) { box.id = id; box.checked = false; }
          if (lab) lab.setAttribute('for', id);
          list.appendChild(li);
        }
        if (!li) return;
        var front = li.querySelector('.dish-flip__front'), back = li.querySelector('.dish-flip__back img');
        if (dish.image && !sameImage(front, dish.image)) {
          if (front) front.src = src(dish.image);
          if (back) back.src = src(dish.image);
        }
        if (front) front.alt = dish.name;
        if (back) back.alt = dish.name;
        setText('.dish-flip__label', li, dish.name);
      });
      list.querySelectorAll(':scope > li').forEach(function (li, i) { if (i >= p.delicacies.length) li.remove(); });
    }
  }, function () { /* keep the content written in the page */ });
})();
