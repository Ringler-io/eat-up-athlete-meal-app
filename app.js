/* Eat Up — athlete meal app. All data stays on this device (localStorage). */
(function () {
  'use strict';

  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  var LS = { profile: 'eatup_profile', lastAte: 'eatup_lastAte' };
  var TWO_HOURS = 2 * 60 * 60 * 1000;
  var THIRTY_MIN = 30 * 60 * 1000;
  var TZ = 'America/Denver';

  function load(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key));
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var profile = load(LS.profile, { likes: [], restrictions: [] });
  if (!Array.isArray(profile.likes)) profile.likes = [];
  if (!Array.isArray(profile.restrictions)) profile.restrictions = [];
  var lastAte = load(LS.lastAte, null); // number (ms epoch) or null
  if (typeof lastAte !== 'number' || isNaN(lastAte)) lastAte = null;

  /* ---------- helpers ---------- */

  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function denverTime(ms) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric', minute: '2-digit', timeZone: TZ
      }).format(new Date(ms));
    } catch (e) {
      var d = new Date(ms);
      return ((d.getHours() % 12) || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
    }
  }

  function fmtCountdown(remainMs) {
    if (remainMs <= 0) return '0:00';
    var s = Math.floor(remainMs / 1000);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return h > 0 ? (h + ':' + pad(m) + ':' + pad(sec)) : (m + ':' + pad(sec));
  }

  function addUnique(list, value) {
    var v = value.trim();
    if (!v) return false;
    var exists = list.some(function (x) { return x.toLowerCase() === v.toLowerCase(); });
    if (exists) return false;
    list.push(v);
    return true;
  }

  /* ---------- timer ---------- */

  var countdownEl = $('#countdown');
  var barFill = $('#barFill');
  var lastAteLine = $('#lastAteLine');
  var quickSet = $('#quickSet');
  var banner = $('#banner');
  var bannerText = $('#bannerText');
  var wasOverdue = false;

  function setLastAte(msAgo) {
    lastAte = Date.now() - msAgo;
    save(LS.lastAte, lastAte);
    quickSet.hidden = true;
    wasOverdue = false;
    tick();
  }

  function tick() {
    if (lastAte === null) {
      countdownEl.textContent = '–:––';
      barFill.style.width = '0%';
      lastAteLine.textContent = 'When did you last eat?';
      banner.hidden = true;
      return;
    }
    var remain = TWO_HOURS - (Date.now() - lastAte);
    countdownEl.textContent = fmtCountdown(remain);
    countdownEl.classList.toggle('overdue', remain <= 0);
    var pct = Math.max(0, Math.min(100, (remain / TWO_HOURS) * 100));
    barFill.style.width = pct + '%';
    barFill.classList.toggle('low', remain <= THIRTY_MIN);
    lastAteLine.textContent = 'Last ate at ' + denverTime(lastAte) + ' (Denver time)';

    if (remain <= 0) {
      bannerText.textContent = '🍽️ Past due — go eat something now!';
      banner.classList.add('overdue');
      banner.hidden = false;
      if (!wasOverdue) {
        wasOverdue = true;
        if (navigator.vibrate) { try { navigator.vibrate([200, 100, 200]); } catch (e) {} }
      }
    } else if (remain <= THIRTY_MIN) {
      bannerText.textContent = '⏰ You need to eat in ' + Math.ceil(remain / 60000) + ' minutes';
      banner.classList.remove('overdue');
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  $('#justAte').addEventListener('click', function () { setLastAte(0); });

  quickSet.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-ago]');
    if (btn) setLastAte(parseInt(btn.getAttribute('data-ago'), 10) * 60 * 1000);
  });

  if (lastAte !== null) quickSet.hidden = true;
  tick();
  setInterval(tick, 1000);

  /* ---------- chip lists (profile) ---------- */

  function renderChips(ul, list) {
    ul.innerHTML = '';
    list.forEach(function (item, i) {
      var li = el('li', null, item);
      var x = el('button', null, '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + item);
      x.addEventListener('click', function () {
        list.splice(i, 1);
        save(LS.profile, profile);
        rerender();
      });
      li.appendChild(x);
      ul.appendChild(li);
    });
  }

  function wireAddForm(formId, inputId, list) {
    $(formId).addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $(inputId);
      if (addUnique(list, input.value)) {
        save(LS.profile, profile);
        rerender();
      }
      input.value = '';
      input.focus();
    });
  }

  wireAddForm('#likeForm', '#likeInput', profile.likes);
  wireAddForm('#restrictForm', '#restrictInput', profile.restrictions);

  /* ---------- eat out ---------- */

  var eatOut = $('#eatOut');
  var eatBtn = $('#eatBtn');

  function mapSearchLink(query, coords) {
    var q = encodeURIComponent(query);
    if (coords) {
      return 'https://www.google.com/maps/search/' + q + '/@' + coords.lat + ',' + coords.lng + ',14z';
    }
    return 'https://www.google.com/maps/search/' + q + '+near+me';
  }

  function makeLink(href, text, ghost) {
    var a = el('a', 'btn' + (ghost ? ' ghost' : ''));
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = text;
    return a;
  }

  function renderEatOut(coords, status) {
    eatOut.innerHTML = '';
    eatOut.hidden = false;

    if (coords) {
      var found = el('p', 'found', '📍 Got you' +
        (coords.accuracy ? ' (within about ' + Math.round(coords.accuracy) + ' m)' : '') + '. Quick options:');
      eatOut.appendChild(found);
    } else {
      eatOut.appendChild(el('p', 'found', status === 'denied'
        ? 'No location — no problem. Search from wherever you are:'
        : 'Couldn\u2019t get your location, but you can still search:'));
    }

    var searches = profile.likes.length ? profile.likes.slice(0, 5) : ['food'];
    searches.forEach(function (food) {
      var label = profile.likes.length
        ? 'Find ' + food + ' near me 🍴'
        : 'Find food near me 🍴';
      eatOut.appendChild(makeLink(mapSearchLink(food, coords), label));
    });

    if (coords) {
      var osm = el('a', 'osm', 'Or open a map of the area (© OpenStreetMap)');
      osm.href = 'https://www.openstreetmap.org/#map=15/' + coords.lat + '/' + coords.lng;
      osm.target = '_blank';
      osm.rel = 'noopener';
      eatOut.appendChild(osm);
    }

    if (profile.restrictions.length) {
      eatOut.appendChild(el('div', 'avoid',
        '⚠️ Remember, you\u2019re avoiding: ' + profile.restrictions.join(', ') + '. Check the menu before you order.'));
    }
  }

  eatBtn.addEventListener('click', function () {
    if (!navigator.geolocation) { renderEatOut(null, 'error'); return; }
    eatBtn.disabled = true;
    eatBtn.textContent = '📍 Finding you…';
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        eatBtn.disabled = false;
        eatBtn.textContent = '📍 What should I eat now?';
        renderEatOut({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }, 'ok');
      },
      function (err) {
        eatBtn.disabled = false;
        eatBtn.textContent = '📍 What should I eat now?';
        renderEatOut(null, err && err.code === 1 ? 'denied' : 'error');
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false }
    );
  });

  /* ---------- master rerender ---------- */

  function rerender() {
    renderChips($('#likeList'), profile.likes);
    renderChips($('#restrictList'), profile.restrictions);
  }

  rerender();
})();
