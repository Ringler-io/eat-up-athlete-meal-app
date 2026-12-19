/* Eat Up — athlete meal app. All data stays on this device (localStorage). */
(function () {
  'use strict';

  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  var LS = { profile: 'eatup_profile', lastAte: 'eatup_lastAte' };
  var TWO_HOURS = 2 * 60 * 60 * 1000;
  var THIRTY_MIN = 30 * 60 * 1000;
  var TZ = 'America/Denver';
  var MAX_DRIVE_MIN = 25; // saved go-to places at or under this count as "within about 20 miles"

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
      var text = p.name + (p.food ? ' · ' + p.food : '') + ' · ' + p.minutes + ' min';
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
    var minIn = $('#placeMin');
    var name = nameIn.value.trim();
    var food = foodIn.value.trim();
    var minutes = parseInt(minIn.value, 10);
    if (!name) { nameIn.focus(); return; }
    if (!(minutes >= 1 && minutes <= 120)) { minIn.focus(); return; }
    profile.places.push({ name: name, food: food, minutes: minutes });
    save(LS.profile, profile);
    nameIn.value = '';
    foodIn.value = '';
    minIn.value = '';
    rerender();
  });

  /* ---------- eat now ---------- */

  var eatOut = $('#eatOut');
  var eatBtn = $('#eatBtn');

  // Common kinds of food places, so a like ("tacos", "coffee") becomes a place to look for.
  var PLACE_TYPES = [
    { emoji: '🌮', name: 'Taco spot', keys: ['taco', 'tacos', 'mexican'] },
    { emoji: '🌯', name: 'Burrito place', keys: ['burrito', 'burritos', 'burrito bowl', 'quesadilla', 'quesadillas'] },
    { emoji: '🍔', name: 'Burger joint', keys: ['burger', 'burgers', 'cheeseburger', 'cheeseburgers', 'hamburger', 'hamburgers'] },
    { emoji: '🍕', name: 'Pizza place', keys: ['pizza', 'pizzas'] },
    { emoji: '🥪', name: 'Sandwich shop', keys: ['sandwich', 'sandwiches', 'sub', 'subs', 'hoagie', 'hoagies', 'deli', 'wrap', 'wraps'] },
    { emoji: '☕', name: 'Coffee shop', keys: ['coffee', 'latte', 'espresso', 'cappuccino', 'cafe', 'café', 'mocha'] },
    { emoji: '🍗', name: 'Chicken spot', keys: ['chicken', 'wings', 'tenders', 'nuggets'] },
    { emoji: '🥤', name: 'Smoothie bar', keys: ['smoothie', 'smoothies', 'shake', 'shakes', 'protein shake'] },
    { emoji: '🍣', name: 'Sushi or poke place', keys: ['sushi', 'poke', 'poké', 'sashimi'] },
    { emoji: '🍜', name: 'Noodle place', keys: ['noodle', 'noodles', 'ramen', 'pho', 'udon'] },
    { emoji: '🥢', name: 'Thai place', keys: ['thai'] },
    { emoji: '🍛', name: 'Indian place', keys: ['indian', 'curry'] },
    { emoji: '🥡', name: 'Chinese takeout', keys: ['chinese', 'dumplings'] },
    { emoji: '🍝', name: 'Pasta place', keys: ['pasta', 'spaghetti', 'lasagna'] },
    { emoji: '🥗', name: 'Salad place', keys: ['salad', 'salads'] },
    { emoji: '🍖', name: 'BBQ joint', keys: ['bbq', 'barbecue', 'ribs', 'brisket', 'pulled pork'] },
    { emoji: '🍳', name: 'Breakfast diner', keys: ['breakfast', 'pancakes', 'waffles', 'eggs', 'omelet', 'omelette', 'brunch'] },
    { emoji: '🥯', name: 'Bagel shop', keys: ['bagel', 'bagels'] },
    { emoji: '🥐', name: 'Bakery', keys: ['bakery', 'bread', 'pastry', 'croissant', 'donut', 'donuts', 'cookie', 'cookies', 'muffin', 'muffins', 'cake'] },
    { emoji: '🥙', name: 'Mediterranean spot', keys: ['gyro', 'gyros', 'falafel', 'kebab', 'kebabs', 'shawarma', 'hummus', 'mediterranean', 'greek'] },
    { emoji: '🍱', name: 'Rice bowl place', keys: ['rice', 'bowl', 'bowls', 'teriyaki'] },
    { emoji: '🥩', name: 'Steakhouse', keys: ['steak', 'steaks', 'steakhouse'] },
    { emoji: '🌭', name: 'Hot dog stand', keys: ['hot dog', 'hot dogs', 'hotdog', 'hotdogs'] },
    { emoji: '🍲', name: 'Soup place', keys: ['soup', 'soups', 'chili', 'stew'] },
    { emoji: '🐟', name: 'Seafood spot', keys: ['fish', 'seafood', 'shrimp', 'salmon'] },
    { emoji: '🧃', name: 'Juice bar', keys: ['juice', 'juices'] },
    { emoji: '🥦', name: 'Veggie-friendly spot', keys: ['vegetarian', 'vegan', 'veggie', 'veggies', 'vegetables'] }
  ];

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

  function typeForFood(food) {
    if (!food) return null;
    for (var i = 0; i < PLACE_TYPES.length; i++) {
      var t = PLACE_TYPES[i];
      if (t.keys.some(function (k) { return textMatches(food, k); })) return t;
    }
    return null;
  }

  function emojiForFood(food) {
    var t = typeForFood(food);
    return t ? t.emoji : '🍽️';
  }

  // Places Gil saved himself: real names and the drive time he typed in.
  function savedPlaces() {
    var list = profile.places.filter(function (p) {
      return p && p.name && p.minutes <= MAX_DRIVE_MIN &&
        !conflicts(p.name) && !conflicts(p.food || '');
    });
    if (profile.likes.length) {
      list = list.filter(function (p) {
        if (!p.food) return true;
        return profile.likes.some(function (l) { return textMatches(p.food, l); });
      });
    }
    return list
      .slice()
      .sort(function (a, b) { return a.minutes - b.minutes; })
      .slice(0, 5)
      .map(function (p) {
        return { emoji: emojiForFood(p.food), name: p.name, food: p.food || '', minutes: p.minutes };
      });
  }

  // Kinds of places to look for, built from his likes (or a sensible default set).
  function suggestedPlaces() {
    var out = [];
    var seen = {};
    function add(entry) {
      var key = entry.name.toLowerCase();
      if (seen[key]) return;
      var blocked = conflicts(entry.name) || conflicts(entry.like || '') ||
        (entry.keys || []).some(function (k) { return conflicts(k); });
      if (blocked) return;
      seen[key] = true;
      out.push({ emoji: entry.emoji, name: entry.name, food: '', minutes: null });
    }
    var likes = profile.likes.slice(0, 5);
    if (likes.length) {
      likes.forEach(function (like) {
        var t = typeForFood(like);
        if (t) add({ emoji: t.emoji, name: t.name, like: like, keys: t.keys });
        else add({ emoji: '🍽️', name: 'Place with ' + like.toLowerCase(), like: like });
      });
    } else {
      ['Burger joint', 'Taco spot', 'Sandwich shop', 'Pizza place'].forEach(function (name) {
        var t = null;
        for (var i = 0; i < PLACE_TYPES.length; i++) {
          if (PLACE_TYPES[i].name === name) { t = PLACE_TYPES[i]; break; }
        }
        add(t ? { emoji: t.emoji, name: t.name, keys: t.keys } : { emoji: '🍽️', name: name });
      });
    }
    return out;
  }

  function renderEatOut(status) {
    eatOut.innerHTML = '';
    eatOut.hidden = false;

    var places = savedPlaces();
    var generic = false;
    if (!places.length) {
      places = suggestedPlaces();
      generic = true;
    }

    var locNote = status === 'ok'
      ? '📍 Got you. '
      : (status === 'denied'
        ? '📍 Location is off — turn it on and tap again. '
        : '📍 Couldn’t get your location. ');

    var head;
    if (generic) {
      head = locNote + (status === 'ok'
        ? 'Here’s what to look for within about 20 miles:'
        : 'Here’s what to look for based on your likes:');
    } else {
      head = locNote + (status === 'ok'
        ? 'Your go-to places within about 20 miles:'
        : 'Your go-to places:');
    }
    eatOut.appendChild(el('p', 'found', head));

    if (!places.length) {
      eatOut.appendChild(el('p', 'hint',
        'Nothing matches your likes and restrictions right now. Add a food you like under My foods.'));
    } else {
      var ul = el('ul', 'places');
      places.forEach(function (p) {
        var li = el('li');
        li.appendChild(el('span', 'pe', p.emoji));
        var main = el('span', 'pmain');
        main.appendChild(el('span', 'pn', p.name));
        if (p.food) main.appendChild(el('span', 'pf', p.food));
        li.appendChild(main);
        if (generic) {
          li.appendChild(el('span', 'pt ph', '[drive time]'));
        } else {
          li.appendChild(el('span', 'pt', p.minutes + ' min drive'));
        }
        ul.appendChild(li);
      });
      eatOut.appendChild(ul);
    }

    if (generic && places.length) {
      eatOut.appendChild(el('p', 'hint',
        'A web page can’t see which restaurants are really near you or how long the drive is, so drive times stay as [drive time]. Add your own go-to places under My foods to get real names and times.'));
    }

    if (profile.restrictions.length) {
      eatOut.appendChild(el('div', 'avoid',
        '⚠️ Remember, you’re avoiding: ' + profile.restrictions.join(', ') + '. Check the menu before you order.'));
    }
  }

  eatBtn.addEventListener('click', function () {
    if (!navigator.geolocation) { renderEatOut('error'); return; }
    eatBtn.disabled = true;
    eatBtn.textContent = '📍 Finding you…';
    navigator.geolocation.getCurrentPosition(
      function () {
        eatBtn.disabled = false;
        eatBtn.textContent = '📍 What should I eat now?';
        renderEatOut('ok');
      },
      function (err) {
        eatBtn.disabled = false;
        eatBtn.textContent = '📍 What should I eat now?';
        renderEatOut(err && err.code === 1 ? 'denied' : 'error');
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false }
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
