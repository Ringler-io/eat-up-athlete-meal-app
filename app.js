/* Eat Up — athlete meal app. All data stays on this device (localStorage). */
(function () {
  'use strict';

  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  var LS = { profile: 'eatup_profile', home: 'eatup_home', lastAte: 'eatup_lastAte' };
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
  var homeItems = load(LS.home, []);
  if (!Array.isArray(homeItems)) homeItems = [];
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

  /* ---------- chip lists (profile + home) ---------- */

  function renderChips(ul, list, cls) {
    ul.innerHTML = '';
    list.forEach(function (item, i) {
      var li = el('li', null, item);
      var x = el('button', null, '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + item);
      x.addEventListener('click', function () {
        list.splice(i, 1);
        save(LS.profile, profile); save(LS.home, homeItems);
        rerender();
      });
      li.appendChild(x);
      ul.appendChild(li);
    });
  }

  function wireAddForm(formId, inputId, list, afterAdd) {
    $(formId).addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $(inputId);
      if (addUnique(list, input.value)) {
        save(LS.profile, profile); save(LS.home, homeItems);
        if (afterAdd) afterAdd();
        rerender();
      }
      input.value = '';
      input.focus();
    });
  }

  wireAddForm('#likeForm', '#likeInput', profile.likes);
  wireAddForm('#restrictForm', '#restrictInput', profile.restrictions);
  wireAddForm('#homeForm', '#homeInput', homeItems);

  /* ---------- home meal ideas ---------- */

  var HOME_MIN = 3; // "enough at home" threshold

  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function mealIdeas() {
    var pick = shuffled(homeItems);
    var ideas = [];
    if (pick.length >= 3) {
      ideas.push('One-pan throwdown: cook ' + pick[0] + ', ' + pick[1] + ', and ' + pick[2] + ' together in a hot skillet.');
      ideas.push('Big bowl: pile ' + pick[1] + ' and ' + pick[2] + ' in a bowl with ' + pick[0] + ' on top.');
      ideas.push('Quick plate: ' + pick[2] + ' as the star, ' + pick[0] + ' and ' + pick[1] + ' on the side.');
    } else if (pick.length === 2) {
      ideas.push('Simple plate: ' + pick[0] + ' and ' + pick[1] + ' together — season well and you\u2019re done.');
    } else if (pick.length === 1) {
      ideas.push('Heat up the ' + pick[0] + ' and add whatever else is around.');
    }
    return ideas;
  }

  function renderHomeSuggest() {
    var box = $('#homeSuggest');
    var emptyNote = $('#homeEmpty');
    box.innerHTML = '';
    if (homeItems.length === 0) {
      box.hidden = true;
      emptyNote.hidden = false;
      return;
    }
    emptyNote.hidden = true;
    if (homeItems.length >= HOME_MIN) {
      box.hidden = false;
      box.appendChild(el('h3', null, '🏠 Just go home and make it'));
      box.appendChild(el('p', null, 'You\u2019ve got ' + homeItems.length + ' things on the list — that\u2019s a meal. Skip the trip:'));
      var ul = el('ul', 'ideas');
      mealIdeas().forEach(function (idea) {
        ul.appendChild(el('li', null, idea));
      });
      box.appendChild(ul);
    } else {
      box.hidden = true;
    }
  }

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

    if (homeItems.length >= HOME_MIN) {
      var nudge = el('div', 'homenudge',
        '🏠 Wait — you\u2019ve got ' + homeItems.length + ' things at home. ');
      var scroll = el('a', null, 'Just go home and make it →');
      scroll.href = '#homeCard';
      nudge.appendChild(scroll);
      eatOut.appendChild(nudge);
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
    renderChips($('#homeList'), homeItems);
    renderHomeSuggest();
  }

  rerender();
})();
