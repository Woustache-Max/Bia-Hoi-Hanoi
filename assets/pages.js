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
})();
