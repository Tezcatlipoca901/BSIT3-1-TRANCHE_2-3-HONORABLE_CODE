/* nation-data.js - nation pages only (load after api.js).
   Fills the page with what admins saved in the database: hero text, price and duration, the three
   map spots, the hotel box, the day-by-day itinerary and the local delicacies.
   
   This script works with BOTH specific nation HTML files (mondstadt.html, etc.) AND the generic
   nation.html template by detecting the nation from either:
   1. URL parameter: nation.html?nation=Mondstadt
   2. Page title element: <h1 class="hero__title">Mondstadt</h1>
   3. Query parameter in current page: mondstadt.html?nation=Mondstadt
*/
(function () {
  'use strict';
  if (!window.WPGApi) return;

  // Determine which nation we're viewing
  function detectNation() {
    // Check URL parameter first (for generic nation.html?nation=Mondstadt)
    var urlParams = new URLSearchParams(window.location.search);
    var nationParam = urlParams.get('nation');
    if (nationParam) return nationParam.trim();

    // Check the page title element
    var title = document.querySelector('.hero__title');
    if (title && title.textContent.trim() !== '...') {
      return title.textContent.trim();
    }

    // Try to detect from filename (mondstadt.html -> Mondstadt)
    var filename = window.location.pathname.split('/').pop().replace('.html', '');
    if (filename && filename !== 'nation' && filename !== 'index') {
      // Capitalize first letter
      return filename.charAt(0).toUpperCase() + filename.slice(1);
    }

    return null;
  }

  var nation = detectNation();
  if (!nation) {
    console.error('Could not determine which nation to load. Use nation.html?nation=NationName or specific nation file.');
    return;
  }

  // Set up nation-specific assets and styling
  function setupNationAssets(nationName) {
    var lower = nationName.toLowerCase();
    
    const builtIn = ['mondstadt','liyue','inazuma','sumeru','natlan','fontaine','snezhnaya'].includes(lower);

    // Update page title
    document.title = nationName + ' | WaypointGO';
    var pageTitle = document.getElementById('page-title');
    if (pageTitle) pageTitle.textContent = nationName + ' | WaypointGO';

    // Update hero title if it's still the default
    var heroTitle = document.querySelector('.hero__title');
    if (heroTitle && (heroTitle.textContent === '...' || heroTitle.textContent === 'Loading...')) {
      heroTitle.textContent = nationName;
    }

    // Set up CSS custom properties for backgrounds with proper capitalization
    var heroImageName = lower === 'liyue' ? 'Liyue' : lower;
    var styleEl = document.getElementById('dynamic-styles') || document.querySelector('head style');
    if (styleEl && builtIn) {
      var styles = ':root {\n' +
        '  --hero-bg: url("../assets/' + heroImageName + ' hero section v2.png");\n' +
        '  --cta-bg: url("../assets/' + heroImageName + ' footer v2.png");\n' +
        '}';
      styleEl.textContent = styles;
    }

    // Update menu emblem
    var emblem = document.getElementById('menu-emblem') || document.querySelector('.menu__emblem');
    if (emblem && !builtIn) emblem.src = '../assets/logo-mark.png';
    if (emblem && builtIn) {
      emblem.src = '../assets/' + lower + '/emblem.png';
      emblem.onerror = function() { this.src = '../assets/logo-mark.png'; };
    }

    // Update book now buttons
    var bookBtns = document.querySelectorAll('#hero-book-btn, #cta-book-btn, .hero__btn, .cta__btn');
    bookBtns.forEach(function(btn) {
      btn.href = 'form.html?nation=' + encodeURIComponent(nationName);
    });

    // Update CTA nation name
    var ctaNation = document.getElementById('cta-nation') || document.querySelector('.cta__title em');
    if (ctaNation) ctaNation.textContent = nationName;

    var hotelImg = document.getElementById('hotel-image') || document.querySelector('.itinerary__photo img');
    if (builtIn && hotelImg && (!hotelImg.src || hotelImg.src.endsWith('/') || hotelImg.src.includes('itinerary.jpg'))) {
      hotelImg.src = '../assets/' + lower + '/itinerary.jpg';
      hotelImg.onerror = function() {
        this.style.opacity = '0.3';
        this.alt = 'Hotel image not available';
      };
    }
  }

  setupNationAssets(nation);

  // Setup gallery images dynamically from database
  function setupGallery(packageData) {
    var galleryTrack = document.getElementById('gallery-track');
    
    if (!galleryTrack) return;
    
    // Keep the overlay image
    var overlay = galleryTrack.querySelector('.gallery__overlay');
    
    // Get gallery images from API response
    var images = packageData.gallery || [];
    
    // Build gallery HTML
    var galleryHTML = overlay ? overlay.outerHTML : '<img class="gallery__overlay" src="../assets/image.png" alt="" aria-hidden="true">';
    
    // Add gallery photos from database
    images.forEach(function(item, index) {
      var path = src(item.image);
      var alt = item.caption || (packageData.nation + ' scenic view ' + (index + 1));
      
      galleryHTML += '<div class="gallery__photo"><img src="' + path + '" alt="' + esc(alt) + '"></div>';
    });
    
    galleryTrack.innerHTML = galleryHTML;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Database paths are relative to the site root (assets/...); these pages live in template/.
  function src(path) { return /^(https?:|data:|\.\.\/)/.test(path) ? path : '../' + path; }
  function setText(sel, root, text) { var el = (root || document).querySelector(sel); if (el && text) el.textContent = text; }
  function sameImage(img, path) { return img && decodeURIComponent(img.getAttribute('src') || '').replace(/^\.\.\//, '') === path; }

  function renderStops(p) {
    const section = document.querySelector('.spots');
    if (!section || !p.map || !p.places.length) return;
    const zoom = section.querySelector('.spots__zoom');
    const track = section.querySelector('.spots__track');
    const prev = section.querySelector('.spot-arrow--prev');
    const next = section.querySelector('.spot-arrow--next');
    const map = new Image();
    map.onload = () => {
      zoom.style.setProperty('--map-w', map.naturalWidth);
      zoom.style.setProperty('--map-h', map.naturalHeight);
      section.style.setProperty('--map-bg', 'url("' + map.src + '")');
    };
    map.src = src(p.map);
    const pins = p.places.map((place, i) => {
      const pin = new Image();
      pin.className = 'spots__pin';
      pin.alt = '';
      pin.src = '../assets/Waypoint.png';
      pin.style.setProperty('--x', place.x);
      pin.style.setProperty('--y', place.y);
      zoom.append(pin);
      const parts = /^(.*?)\s*\((.*)\)\s*$/.exec(place.name);
      const card = document.createElement('article');
      card.className = 'spot';
      card.id = 'spot-' + (i + 1);
      card.innerHTML = '<h2 class="spot__title"></h2><p class="spot__region"></p>' +
        '<img class="spot__photo" alt=""><p class="spot__caption"></p>';
      setText('.spot__title', card, parts ? parts[1] : place.name);
      if (parts) setText('.spot__region', card, parts[2]);
      setText('.spot__caption', card, place.description);
      if (place.image) card.querySelector('img').src = src(place.image);
      track.append(card);
      return pin;
    });
    let index = 0;
    function focus(i) {
      index = i;
      const place = p.places[i];
      zoom.style.setProperty('--px', place.x);
      zoom.style.setProperty('--py', place.y);
      track.style.transform = 'translateX(calc(var(--step) * ' + -i + '))';
      pins.forEach((pin, j) => {
        pin.classList.toggle('current', i === j);
        track.children[j].setAttribute('aria-hidden', String(i !== j));
      });
      prev.disabled = i === 0;
      next.disabled = i === pins.length - 1;
      [prev, next].forEach(btn => btn.classList.toggle('is-off', btn.disabled));
    }
    prev.onclick = () => focus(index - 1);
    next.onclick = () => focus(index + 1);
    if (pins.length > 1) section.querySelector('.spots__nav').style.display = 'block';
    focus(0);
    section.hidden = false;
  }

  WPGApi.get('catalog.php?action=package&nation=' + encodeURIComponent(nation)).then(function (r) {
    var p = r.package;

    // Setup gallery first (before other sections)
    setupGallery(p);

    if (p.cover && !document.getElementById('dynamic-styles')?.textContent.includes('--hero-bg: url(')) {
      const cover = 'url("' + src(p.cover) + '")';
      document.documentElement.style.setProperty('--hero-bg', cover);
      document.documentElement.style.setProperty('--cta-bg', cover);
    }
    /* Hero */
    setText('.hero__tag', null, p.tagline);
    setText('.hero__desc', null, p.description);
    var price = document.querySelector('.trip-meta__price');
    if (price) price.innerHTML = '<span class="peso">₱</span>' + Number(p.price).toLocaleString('en-US') + '<small>per pax</small>';
    var dur = document.querySelector('.trip-meta__dur');
    if (dur) dur.innerHTML = '<img src="../assets/icon-time.png" alt="">' + p.days + ' Days / ' + p.nights + ' Nights';

    /* CTA section - duplicate price/duration */
    var ctaPrice = document.getElementById('cta-price');
    if (ctaPrice) ctaPrice.innerHTML = '<span class="peso">₱</span>' + Number(p.price).toLocaleString('en-US') + '<small>per pax</small>';
    var ctaDur = document.getElementById('cta-duration');
    if (ctaDur) ctaDur.innerHTML = '<img src="../assets/icon-time.png" alt="">' + p.days + ' Days / ' + p.nights + ' Nights';

    renderStops(p);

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
          // Use the description card image for the back if available, otherwise use front image
          if (back) back.src = src(dish.card_back || dish.image);
        }
        if (front) front.alt = dish.name;
        if (back) back.alt = dish.name + ' - Description';
        setText('.dish-flip__label', li, dish.name);
      });
      list.querySelectorAll(':scope > li').forEach(function (li, i) { if (i >= p.delicacies.length) li.remove(); });
    }
  }, function (err) { 
    console.error('Failed to load package data:', err);
    var heroDesc = document.querySelector('.hero__desc');
    if (heroDesc) heroDesc.textContent = 'Could not load package details: ' + err.message;
  });
})();
