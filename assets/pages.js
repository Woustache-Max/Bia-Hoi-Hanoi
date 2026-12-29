/* Bác Hơi public pages: the few things that depend on the moment someone
   reads the page (the pages are built once a night). Without JavaScript the
   page still works and shows the hours as written. Hanoi time is always UTC+7. */
(function () {
  var HANOI = 7 * 3600000;
  var now = Date.now();
  var h = new Date(now + HANOI); // read with getUTC*: Hanoi's clock
  var hour = h.getUTCHours() + h.getUTCMinutes() / 60;
  var day = (h.getUTCDay() + 6) % 7; // Monday 0 … Sunday 6

  function fmtHr(x) {
    x = +x % 24;
    var ap = x < 12 ? 'am' : 'pm';
    var hh = x % 12 || 12;
    return hh + ap;
  }
  // Open now: the same rule as the app (closing after midnight counts).
  document.querySelectorAll('[data-open][data-close]').forEach(function (el) {
    var o = +el.getAttribute('data-open'),
      c = +el.getAttribute('data-close');
    if (c <= o) c += 24;
    var t = hour < o ? hour + 24 : hour;
    var open = t >= o && t < c;
    el.textContent = open ? 'Open now · until ' + fmtHr(c) : 'Closed now · opens ' + fmtHr(o);
    el.className = 'chip ' + (open ? 'chip-open' : 'chip-shut');
    el.hidden = false;
  });
  document.querySelectorAll('.hours li[data-day]').forEach(function (li) {
    if (+li.getAttribute('data-day') === day) {
      li.classList.add('today');
      li.setAttribute('aria-current', 'date');
    }
  });
  // "2 days ago": the same wording as the app's last check-in.
  function checkinAgo(iso) {
    var hrs = (now - new Date(iso).getTime()) / 3600000;
    if (hrs < 1) return 'just now';
    if (hrs < 24) return Math.floor(hrs) + 'h ago';
    var d = Math.floor(hrs / 24);
    if (d < 7) return d + (d === 1 ? ' day ago' : ' days ago');
    if (d < 31) return 'over a week ago';
    if (d < 365) return 'over a month ago';
    return 'over a year ago';
  }
  // Review dates: the same wording as the app.
  function relDate(when) {
    var t = Date.parse(String(when).slice(0, 10) + 'T00:00:00Z');
    if (isNaN(t)) return null;
    var d = Math.floor((now - t) / 86400000);
    var n = function (v, u) {
      return v + ' ' + u + (v === 1 ? '' : 's') + ' ago';
    };
    if (d <= 0) return 'today';
    if (d === 1) return 'yesterday';
    if (d < 7) return n(d, 'day');
    if (d < 30) return n(Math.floor(d / 7), 'week');
    if (d < 365) return n(Math.floor(d / 30), 'month');
    return n(Math.floor(d / 365), 'year');
  }
  document.querySelectorAll('time[data-ago]').forEach(function (el) {
    el.textContent = checkinAgo(el.getAttribute('datetime'));
  });
  document.querySelectorAll('time[data-rel]').forEach(function (el) {
    var t = relDate(el.getAttribute('datetime'));
    if (t) el.textContent = t;
  });
  // Share: the phone's share sheet, or copy the link.
  document.querySelectorAll('[data-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = b.getAttribute('data-share'),
        title = b.getAttribute('data-title') || document.title;
      if (navigator.share) {
        navigator.share({ title: title, url: url }).catch(function () {});
        return;
      }
      var done = function () {
        var lbl = b.querySelector('.lbl');
        if (!lbl) return;
        var old = lbl.textContent;
        lbl.textContent = 'Link copied';
        setTimeout(function () {
          lbl.textContent = old;
        }, 2000);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () {
        window.prompt('Copy this link:', url);
      });
      else window.prompt('Copy this link:', url);
    });
  });

  // The spot's map. Leaflet (the same files the app loads, requested the same
  // way, so the app's cached copy is reused) and the tiles are only
  // fetched after the page has loaded, once the map is near the screen. The map
  // can't be dragged or zoomed: a link covers it, so the page always scrolls and
  // a tap opens the spot in Bác Hơi. The bar under the map says "Open in the
  // map" once it's drawn; if anything fails it keeps saying "See it on the map".
  var box = document.querySelector('.smap[data-map]');
  if (box) {
    var cfg;
    try {
      cfg = JSON.parse(box.getAttribute('data-map'));
    } catch (e) {
      return;
    }
    // The same exact Leaflet as the app, with the same integrity checks.
    var LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
    var SRI = {
      'leaflet.css': 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H',
      'leaflet.js': 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH',
    };
    var failed = false;
    box.classList.add('loading');
    var fail = function () {
      failed = true;
      box.classList.remove('loading', 'on');
    };
    var loadLeaflet = function (ok) {
      var left = 3;
      var one = function () {
        if (--left === 0 && !failed) ok();
      };
      var sheet = function (href, sri) {
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        if (sri) {
          css.integrity = sri;
          css.crossOrigin = 'anonymous';
        }
        css.href = href;
        css.onload = one;
        css.onerror = fail;
        document.head.appendChild(css);
      };
      sheet(LEAFLET + 'leaflet.css', SRI['leaflet.css']);
      sheet('/assets/map-pins.css'); // the app's own map pins (shared file)
      if (window.L && window.L.map) return one();
      var js = document.createElement('script');
      js.integrity = SRI['leaflet.js'];
      js.crossOrigin = 'anonymous';
      js.src = LEAFLET + 'leaflet.js';
      js.onload = one;
      js.onerror = fail;
      document.head.appendChild(js);
    };
    var isDark = function () {
      var t = document.documentElement.getAttribute('data-theme');
      if (t) return t === 'dark';
      return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    };
    var draw = function () {
      var L = window.L;
      var map = L.map(box, {
        zoomControl: false,
        dragging: false,
        touchZoom: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        tap: false,
      }).setView([cfg.lat, cfg.lng], 16);
      // Zoom 16 shows the streets around the spot. When none of the nearby spots
      // fits at 16 but one does a step further out, use 15. Decided before any
      // tiles load, so none are fetched twice.
      var nearShown = function () {
        var b = map.getBounds().pad(-0.06);
        return (cfg.near || []).some(function (p) {
          return b.contains(p);
        });
      };
      if (cfg.near && cfg.near.length && !nearShown()) {
        map.setZoom(15, { animate: false });
        if (!nearShown()) map.setZoom(16, { animate: false });
      }
      // Map names over the base, as in the app (dark mode only).
      var labels = map.createPane('mapLabels');
      labels.style.zIndex = 360;
      labels.style.pointerEvents = 'none';
      var url = function (style) {
        return cfg.tiles.replace('{style}', style);
      };
      var opts = function (extra) {
        var o = { maxZoom: cfg.maxZoom, maxNativeZoom: cfg.maxNativeZoom, attribution: cfg.attr };
        for (var k in extra) o[k] = extra[k];
        return o;
      };
      var layers = {};
      var shown = null;
      var tilesIn = false;
      var make = function (dark) {
        var g = dark
          ? L.layerGroup([
              L.tileLayer(url(cfg.darkBase), opts({ className: 'bm-dark-base' })),
              L.tileLayer(url(cfg.darkLabels), opts({ pane: 'mapLabels', className: 'bm-dark-labels' })),
            ])
          : L.layerGroup([L.tileLayer(url(cfg.light), opts({}))]);
        g.eachLayer(function (l) {
          l.on('tileload', function () {
            if (failed) return;
            tilesIn = true;
            box.classList.remove('loading');
            box.classList.add('on');
          });
        });
        return g;
      };
      var setTheme = function () {
        var k = isDark() ? 'dark' : 'light';
        var next = layers[k] || (layers[k] = make(k === 'dark'));
        if (shown === next) return;
        if (shown) map.removeLayer(shown);
        next.addTo(map);
        shown = next;
      };
      setTheme();
      if (window.matchMedia) {
        var mq = matchMedia('(prefers-color-scheme: dark)');
        if (mq.addEventListener) mq.addEventListener('change', setTheme);
      }
      // The app's marker, exactly: the markup, size and anchor of pinIcon() in
      // app.js, styled by the shared assets/map-pins.css.
      var pin = function (closed, unverified) {
        var cls = 'bia-pin' + (closed ? ' closed' : unverified ? ' unverified' : '');
        return L.divIcon({
          className: '',
          html:
            '<div class="' + cls + '"><span class="pin-glyph"><svg class="ic" aria-hidden="true" focusable="false"><use href="#bh-glass-full"/></svg></span></div>',
          iconSize: [44, 44],
          iconAnchor: [22, 44],
        });
      };
      (cfg.near || []).forEach(function (p) {
        L.marker([p[0], p[1]], { icon: pin(false, !!p[2]), interactive: false, keyboard: false }).addTo(map);
      });
      L.marker([cfg.lat, cfg.lng], {
        icon: pin(cfg.closed, cfg.unverified),
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
      }).addTo(map);
      // The picture of the map says nothing a screen reader needs: the group's
      // label, the address below and the link do.
      ['tilePane', 'markerPane', 'shadowPane', 'mapLabels'].forEach(function (n) {
        var p = map.getPane(n);
        if (p) p.setAttribute('aria-hidden', 'true');
      });
      // No tiles after 12 seconds (offline, blocked): back to the plain button.
      setTimeout(function () {
        if (tilesIn || failed) return;
        fail();
        map.remove();
      }, 12000);
    };
    var start = function () {
      loadLeaflet(function () {
        try {
          draw();
        } catch (e) {
          fail();
        }
      });
    };
    var watch = function () {
      if (!('IntersectionObserver' in window)) return start();
      var io = new IntersectionObserver(
        function (entries) {
          if (!entries.some(function (e) { return e.isIntersecting; })) return;
          io.disconnect();
          start();
        },
        { rootMargin: '300px 0px' },
      );
      io.observe(box);
    };
    if (document.readyState === 'complete') watch();
    else window.addEventListener('load', watch);
  }
})();
