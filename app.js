/* Eat Up — athlete meal app. All data stays on this device (localStorage). */
(function () {
  'use strict';

  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  var LS = { profile: 'eatup_profile', lastAte: 'eatup_lastAte' };
  var TWO_HOURS = 2 * 60 * 60 * 1000;
  var THIRTY_MIN = 30 * 60 * 1000;
  var TZ = 'America/Denver';
  var NEAR_MILES = 20; // "within about 20 miles" of wherever he is right now
  var SHOW_COUNT = 5;  // how many places to show at once

  function load(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key));
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var profile = load(LS.profile, { likes: [], restrictions: [], places: [] });
  if (!Array.isArray(profile.likes)) profile.likes = [];
  if (!Array.isArray(profile.restrictions)) profile.restrictions = [];
  if (!Array.isArray(profile.places)) profile.places = [];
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

  /* ---------- go-to places (profile) ---------- */

  function renderPlaceChips() {
    var ul = $('#placeList');
    ul.innerHTML = '';
    profile.places.forEach(function (p, i) {
      var li = el('li', 'placechip');
      var text = p.name + (p.food ? ' · ' + p.food : '');
      li.appendChild(el('span', null, text));
      var x = el('button', null, '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + p.name);
      x.addEventListener('click', function () {
        profile.places.splice(i, 1);
        save(LS.profile, profile);
        rerender();
      });
      li.appendChild(x);
      ul.appendChild(li);
    });
  }

  $('#placeForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var nameIn = $('#placeName');
    var foodIn = $('#placeFood');
    var name = nameIn.value.trim();
    var food = foodIn.value.trim();
    if (!name) { nameIn.focus(); return; }
    var exists = profile.places.some(function (p) {
      return p && p.name && p.name.toLowerCase() === name.toLowerCase();
    });
    if (!exists) {
      profile.places.push({ name: name, food: food });
      save(LS.profile, profile);
    }
    nameIn.value = '';
    foodIn.value = '';
    rerender();
  });

  /* ---------- eat now ---------- */

  // Food kinds used in the places list. A like ("tacos", "coffee") matches a kind by its keys,
  // and a restriction ("seafood", "mexican") knocks out any place of a matching kind.
  var CUISINES = {
    taco: { label: 'Tacos', emoji: '🌮', keys: ['taco', 'tacos', 'mexican', 'mexico', 'taqueria', 'cantina'] },
    burrito: { label: 'Burritos & wraps', emoji: '🌯', keys: ['burrito', 'burritos', 'burrito bowl', 'quesadilla', 'quesadillas', 'wrap', 'wraps'] },
    burger: { label: 'Burgers', emoji: '🍔', keys: ['burger', 'burgers', 'cheeseburger', 'cheeseburgers', 'hamburger', 'hamburgers'] },
    pizza: { label: 'Pizza', emoji: '🍕', keys: ['pizza', 'pizzas', 'pizzeria'] },
    sandwich: { label: 'Sandwiches & delis', emoji: '🥪', keys: ['sandwich', 'sandwiches', 'sub', 'subs', 'hoagie', 'hoagies', 'deli', 'po-boy'] },
    coffee: { label: 'Coffee & tea', emoji: '☕', keys: ['coffee', 'latte', 'espresso', 'cappuccino', 'cafe', 'café', 'mocha', 'teahouse'] },
    chicken: { label: 'Chicken & wings', emoji: '🍗', keys: ['chicken', 'wings', 'tenders', 'nuggets', 'hot chicken'] },
    smoothie: { label: 'Smoothies & shakes', emoji: '🥤', keys: ['smoothie', 'smoothies', 'shake', 'shakes', 'protein shake'] },
    sushi: { label: 'Sushi & poke', emoji: '🍣', keys: ['sushi', 'poke', 'poké', 'sashimi'] },
    noodle: { label: 'Noodles & ramen', emoji: '🍜', keys: ['noodle', 'noodles', 'ramen', 'pho', 'udon', 'dumplings'] },
    thai: { label: 'Thai', emoji: '🥢', keys: ['thai'] },
    indian: { label: 'Indian & Nepali', emoji: '🍛', keys: ['indian', 'curry', 'nepali', 'tikka'] },
    chinese: { label: 'Chinese', emoji: '🥡', keys: ['chinese', 'dim sum', 'dumpling', 'dumplings'] },
    pasta: { label: 'Pasta & Italian', emoji: '🍝', keys: ['pasta', 'spaghetti', 'lasagna', 'italian'] },
    salad: { label: 'Salads', emoji: '🥗', keys: ['salad', 'salads'] },
    bbq: { label: 'BBQ', emoji: '🍖', keys: ['bbq', 'bbq', 'barbecue', 'bar-b-que', 'ribs', 'brisket', 'smokehouse'] },
    breakfast: { label: 'Breakfast', emoji: '🍳', keys: ['breakfast', 'pancakes', 'waffles', 'omelet', 'omelette', 'brunch'] },
    bagel: { label: 'Bagels', emoji: '🥯', keys: ['bagel', 'bagels'] },
    bakery: { label: 'Bakery & donuts', emoji: '🥐', keys: ['bakery', 'bread', 'pastry', 'croissant', 'croissants', 'donut', 'donuts', 'doughnut', 'doughnuts', 'cookie', 'cookies', 'muffin', 'muffins', 'cake', 'cupcake', 'cupcakes', 'dessert', 'desserts', 'pie', 'pies', 'pastry'] },
    mediterranean: { label: 'Mediterranean', emoji: '🥙', keys: ['gyro', 'gyros', 'falafel', 'kebab', 'kebabs', 'shawarma', 'hummus', 'mediterranean', 'greek', 'halal'] },
    rice: { label: 'Rice bowls', emoji: '🍱', keys: ['rice', 'bowl', 'bowls', 'teriyaki'] },
    steak: { label: 'Steak', emoji: '🥩', keys: ['steak', 'steaks', 'steakhouse'] },
    hotdog: { label: 'Hot dogs & sausages', emoji: '🌭', keys: ['hot dog', 'hot dogs', 'hotdog', 'hotdogs', 'sausage', 'sausages', 'coney'] },
    soup: { label: 'Soup & chowder', emoji: '🍲', keys: ['soup', 'soups', 'chili', 'chili', 'stew', 'chowder'] },
    seafood: { label: 'Seafood', emoji: '🐟', keys: ['fish', 'seafood', 'shrimp', 'salmon', 'oyster', 'oysters', 'clams', 'crab'] },
    juice: { label: 'Juice', emoji: '🧃', keys: ['juice', 'juices'] },
    veggie: { label: 'Veggie & vegan', emoji: '🥦', keys: ['vegetarian', 'vegan', 'veggie', 'veggie', 'veggies', 'vegetables'] },
    icecream: { label: 'Ice cream & custard', emoji: '🍨', keys: ['ice cream', 'icecream', 'custard', 'gelato', 'frozen yogurt', 'shave ice', 'sno-ball', 'sno cone', 'snowball', 'sno cones'] },
    american: { label: 'American', emoji: '🍽️', keys: ['american', 'diner', 'grill'] }
  };

  function wordMatch(text, word) {
    if (!text || !word) return false;
    var t = String(text).toLowerCase();
    var w = String(word).toLowerCase();
    var esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])').test(t);
  }

  function textMatches(a, b) {
    if (!a || !b) return false;
    return wordMatch(a, b) || wordMatch(b, a);
  }

  function conflicts(text) {
    if (!text) return false;
    return profile.restrictions.some(function (r) { return textMatches(text, r); });
  }

  // Does a like ("tacos", "coffee", "something spicy") point at this food kind?
  function cuisineMatchesLike(cKey, like) {
    var c = CUISINES[cKey];
    if (!c) return false;
    if (textMatches(like, c.label)) return true;
    return c.keys.some(function (k) { return textMatches(like, k); });
  }

  function placeMatchesLike(place, like) {
    if (cuisineMatchesLike(place[2], like)) return true;
    return wordMatch(place[0], like); // e.g. a like that is part of the place's name
  }

  // A restriction ("seafood", "mexican", "coffee") removes places of a matching kind.
  function placeConflicts(place) {
    if (!profile.restrictions.length) return false;
    if (conflicts(place[0])) return true;
    var c = CUISINES[place[2]];
    if (!c) return false;
    if (conflicts(c.label)) return true;
    return c.keys.some(function (k) { return conflicts(k); });
  }

  // A place Gil saved as a go-to, by name.
  function savedNameMatch(placeName) {
    var n = placeName.toLowerCase();
    return profile.places.some(function (p) {
      var s = (p && p.name ? String(p.name) : '').trim().toLowerCase();
      if (s.length < 3) return false;
      return n.indexOf(s) !== -1 || s.indexOf(n) !== -1;
    });
  }

  /* ---------- distance ---------- */

  function haversineMiles(lat1, lon1, lat2, lon2) {
    var R = 3958.8;
    var toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad;
    var dLon = (lon2 - lon1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // Rough drive time from straight-line miles: a little longer on roads, slower for short hops.
  function driveMinutes(miles) {
    var road = miles * 1.3;
    var mph = road <= 2 ? 20 : (road <= 6 ? 28 : (road <= 15 ? 38 : 48));
    return Math.max(2, Math.round((road / mph) * 60));
  }

  function fmtMiles(m) {
    if (m < 0.15) return 'right here';
    if (m < 10) return m.toFixed(1) + ' mi away';
    return Math.round(m) + ' mi away';
  }

  // Every listed place within about 20 miles, without the foods he's avoiding.
  // Go-tos first, then places matching a like, then nearest first.
  function nearbyPlaces(lat, lng) {
    var all = window.EATUP_PLACES || [];
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      var miles = haversineMiles(lat, lng, p[3], p[4]);
      if (miles > NEAR_MILES) continue;
      if (placeConflicts(p)) continue;
      var liked = false;
      for (var j = 0; j < profile.likes.length; j++) {
        if (placeMatchesLike(p, profile.likes[j])) { liked = true; break; }
      }
      out.push({
        name: p[0], city: p[1], cuisine: p[2], miles: miles,
        liked: liked, goTo: savedNameMatch(p[0])
      });
    }
    out.sort(function (a, b) {
      var ra = (a.goTo ? 2 : 0) + (a.liked ? 1 : 0);
      var rb = (b.goTo ? 2 : 0) + (b.liked ? 1 : 0);
      if (rb !== ra) return rb - ra;
      return a.miles - b.miles;
    });
    return out;
  }

  // If nothing is within 20 miles, the closest few in the list (for a helpful "nearest is…").
  function nearestPlaces(lat, lng) {
    var all = window.EATUP_PLACES || [];
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      if (placeConflicts(p)) continue;
      out.push({ name: p[0], city: p[1], cuisine: p[2], miles: haversineMiles(lat, lng, p[3], p[4]) });
    }
    out.sort(function (a, b) { return a.miles - b.miles; });
    return out.slice(0, 3);
  }

  /* ---------- eat now: render ---------- */

  var eatOut = $('#eatOut');
  var eatBtn = $('#eatBtn');
  var eatState = null; // { status, places, nearest, offset }

  function placeLi(p) {
    var c = CUISINES[p.cuisine] || { emoji: '🍽️', label: 'Food' };
    var li = el('li');
    li.appendChild(el('span', 'pe', c.emoji));
    var main = el('span', 'pmain');
    main.appendChild(el('span', 'pn', p.name));
    main.appendChild(el('span', 'pf', c.label + ' · ' + p.city + ' · ' + fmtMiles(p.miles)));
    if (p.goTo || p.liked) {
      main.appendChild(el('span', 'pbadge', p.goTo ? '⭐ your go-to' : '💛 matches what you like'));
    }
    li.appendChild(main);
    li.appendChild(el('span', 'pt', '~' + driveMinutes(p.miles) + ' min drive'));
    return li;
  }

  function renderEatOut() {
    eatOut.innerHTML = '';
    eatOut.hidden = false;
    if (!eatState) return;

    if (eatState.status === 'denied') {
      eatOut.appendChild(el('p', 'found', '📍 Location is turned off for this page.'));
      eatOut.appendChild(el('p', 'hint', 'To see food places near you, please allow location: tap the 🔒 or ⓘ icon next to the web address, set Location to Allow, then tap “What should I eat now?” again.'));
      return;
    }
    if (eatState.status === 'unsupported') {
      eatOut.appendChild(el('p', 'found', '📍 This browser can’t share your location.'));
      eatOut.appendChild(el('p', 'hint', 'Open Eat Up in Safari or Chrome on your phone so it can see where you are.'));
      return;
    }
    if (eatState.status === 'error') {
      eatOut.appendChild(el('p', 'found', '📍 Couldn’t get your location just now.'));
      eatOut.appendChild(el('p', 'hint', 'Check that Location (GPS) is turned on for your phone, then tap the button again.'));
      return;
    }

    var all = eatState.places;
    if (!all.length) {
      eatOut.appendChild(el('p', 'found', '📍 No places from the app’s list are within 20 miles of you right now.'));
      var near = eatState.nearest || [];
      if (near.length) {
        eatOut.appendChild(el('p', 'hint', 'Closest ones in the list:'));
        var nul = el('ul', 'places');
        near.forEach(function (p) {
          var c = CUISINES[p.cuisine] || { emoji: '🍽️', label: 'Food' };
          var li = el('li');
          li.appendChild(el('span', 'pe', c.emoji));
          var main = el('span', 'pmain');
          main.appendChild(el('span', 'pn', p.name));
          main.appendChild(el('span', 'pf', c.label + ' · ' + p.city));
          li.appendChild(main);
          li.appendChild(el('span', 'pt', fmtMiles(p.miles)));
          nul.appendChild(li);
        });
        eatOut.appendChild(nul);
      }
      eatOut.appendChild(el('p', 'hint', 'The list covers Colorado and big-city travel spots, so it can’t search every town yet.'));
    } else {
      var start = eatState.offset % all.length;
      var count = Math.min(SHOW_COUNT, all.length);
      var shown = [];
      for (var i = 0; i < count; i++) shown.push(all[(start + i) % all.length]);

      var headText = all.length === 1
        ? '📍 Near you right now — 1 place within about 20 miles:'
        : (all.length <= SHOW_COUNT
          ? '📍 Near you right now — ' + all.length + ' places within about 20 miles:'
          : '📍 Near you right now — a few places within about 20 miles:');
      eatOut.appendChild(el('p', 'found', headText));

      var ul = el('ul', 'places');
      shown.forEach(function (p) { ul.appendChild(placeLi(p)); });
      eatOut.appendChild(ul);

      if (all.length > SHOW_COUNT) {
        var more = el('button', 'btn ghost small', '🔄 Show other places nearby');
        more.type = 'button';
        more.addEventListener('click', function () {
          eatState.offset = (eatState.offset + SHOW_COUNT) % all.length;
          renderEatOut();
        });
        eatOut.appendChild(more);
      }

      eatOut.appendChild(el('p', 'hint',
        'Distances are straight-line from where you are; drive times are rough estimates. Places close and hours change, so check before you drive.'));
    }

    if (profile.restrictions.length) {
      eatOut.appendChild(el('div', 'avoid',
        '⚠️ Remember, you’re avoiding: ' + profile.restrictions.join(', ') + '. Check the menu before you order.'));
    }
  }

  function resetEatBtn() {
    eatBtn.disabled = false;
    eatBtn.textContent = '📍 What should I eat now?';
  }

  eatBtn.addEventListener('click', function () {
    if (!navigator.geolocation ||
        (window.isSecureContext === false)) {
      eatState = { status: 'unsupported' };
      renderEatOut();
      return;
    }
    eatBtn.disabled = true;
    eatBtn.textContent = '📍 Finding where you are…';
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        resetEatBtn();
        var lat = pos.coords.latitude;
        var lng = pos.coords.longitude;
        eatState = {
          status: 'ok',
          places: nearbyPlaces(lat, lng),
          nearest: [],
          offset: 0
        };
        if (!eatState.places.length) eatState.nearest = nearestPlaces(lat, lng);
        renderEatOut();
      },
      function (err) {
        resetEatBtn();
        eatState = { status: (err && err.code === 1) ? 'denied' : 'error' };
        renderEatOut();
      },
      { timeout: 12000, maximumAge: 30000, enableHighAccuracy: true }
    );
  });

  /* ---------- master rerender ---------- */

  function rerender() {
    renderChips($('#likeList'), profile.likes);
    renderChips($('#restrictList'), profile.restrictions);
    renderPlaceChips();
  }

  rerender();
})();
