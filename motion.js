(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  // ---------- split helpers ----------
  function splitText(el, cls, perChar) {
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          var parts = perChar ? n.textContent.split('') : n.textContent.split(/(\s+)/);
          parts.forEach(function (p) {
            if (!p) return;
            if (!perChar && /^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var s = document.createElement('span');
            s.className = cls;
            s.textContent = p === ' ' ? '\u00a0' : p;
            s.style.setProperty('--i', i++);
            frag.appendChild(s);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.classList.contains('sticker') && !n.classList.contains('swap')) {
          walk(n);
        }
      });
    })(el);
  }

  // hero letters (always split so layout is identical; animation is CSS)
  document.querySelectorAll('.mega .line').forEach(function (l) { if (!reduce) splitText(l, 'ch', true); });

  if (reduce) return;
  root.classList.add('js-motion');

  // ---------- letter swap ----------
  var swaps = document.querySelectorAll('.swap');
  var si = 0;
  if (swaps.length) setInterval(function () {
    var s = swaps[si % swaps.length];
    s.classList.add('on');
    setTimeout(function () { s.classList.remove('on'); }, 1600);
    si++;
  }, 1300);

  // ---------- word scrub targets ----------
  var scrubs = [];
  document.querySelectorAll('[data-words]').forEach(function (el) {
    splitText(el, 'w', false);
    scrubs.push({ el: el, words: el.querySelectorAll('.w') });
  });

  // ---------- statement (pinned, icons fly into slots) ----------
  var st = document.querySelector('.statement');
  var flies = [], stWords = [];
  if (st) {
    var sticky = st.querySelector('.st-sticky');
    splitText(st.querySelector('.st-text'), 'w', false);
    stWords = st.querySelectorAll('.st-text .w');
    st.querySelectorAll('.fly').forEach(function (f, k) {
      flies.push({ el: f, slot: st.querySelector('.slot[data-for="' + f.dataset.id + '"]'), sx: +f.dataset.x, sy: +f.dataset.y, r: +f.dataset.r || 0, k: k });
    });
  }

  // ---------- swing cards ----------
  var swings = Array.prototype.slice.call(document.querySelectorAll('[data-swing]'));

  // ---------- smooth scroll ----------
  var lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var t = id === '#top' ? 0 : document.querySelector(id);
        if (t === null) return;
        e.preventDefault();
        lenis.scrollTo(t, { offset: 0 });
      });
    });
  }

  // ---------- marquee ----------
  var track = document.querySelector('.track');
  var mx = 0, dir = 1, lastY = window.scrollY, vel = 0;

  // ---------- progress bar ----------
  var bar = document.createElement('div');
  bar.className = 'progress';
  document.body.appendChild(bar);

  // ---------- mouse parallax on hero stickers ----------
  var heroSt = document.querySelectorAll('.hero .sticker');
  window.addEventListener('mousemove', function (e) {
    var cx = e.clientX / innerWidth - .5, cy = e.clientY / innerHeight - .5;
    heroSt.forEach(function (s, k) {
      var d = (k % 2 ? -1 : 1) * (14 + k * 6);
      s.style.setProperty('--px', (cx * d) + 'px');
      s.style.setProperty('--py', (cy * d) + 'px');
    });
  });

  // ---------- magnetic buttons ----------
  if (matchMedia('(hover:hover)').matches) {
    document.querySelectorAll('.btn, .pill-cta').forEach(function (b) {
      b.addEventListener('mousemove', function (e) {
        var r = b.getBoundingClientRect();
        b.style.translate = ((e.clientX - r.left - r.width / 2) * .25) + 'px ' + ((e.clientY - r.top - r.height / 2) * .35) + 'px';
      });
      b.addEventListener('mouseleave', function () { b.style.translate = ''; });
    });
  }

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }

  function frame(time) {
    if (lenis) lenis.raf(time);
    var y = window.scrollY, vh = innerHeight;

    // velocity for marquee
    var dy = y - lastY; lastY = y;
    vel += (dy - vel) * .1;
    if (Math.abs(dy) > .5) dir = dy > 0 ? 1 : -1;
    if (track) {
      mx -= (0.6 + Math.min(Math.abs(vel), 40) * .25) * dir;
      var half = track.scrollWidth / 2;
      if (mx <= -half) mx += half;
      if (mx > 0) mx -= half;
      track.style.transform = 'translate3d(' + mx + 'px,0,0)';
    }

    // progress bar
    var max = document.documentElement.scrollHeight - vh;
    bar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';

    // word scrub
    scrubs.forEach(function (s) {
      var r = s.el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      var p = clamp((vh * .9 - r.top) / (vh * .55 + r.height * .4));
      var n = s.words.length;
      for (var k = 0; k < n; k++) {
        var o = clamp(p * n - k);
        s.words[k].style.setProperty('--o', (.14 + .86 * o).toFixed(3));
      }
    });

    // statement
    if (st) {
      var sr = st.getBoundingClientRect();
      if (sr.bottom > 0 && sr.top < vh) {
        var p = clamp(-sr.top / (sr.height - vh));
        var nw = stWords.length;
        for (var k = 0; k < nw; k++) stWords[k].style.setProperty('--o', (.14 + .86 * clamp((p / .6) * nw - k)).toFixed(3));
        var box = sticky.getBoundingClientRect();
        flies.forEach(function (f) {
          var start = .08 + f.k * .1, t = ease(clamp((p - start) / .3));
          var size = f.el.offsetWidth;
          var x0 = f.sx / 100 * box.width - size / 2, y0 = f.sy / 100 * box.height - size / 2;
          var x1 = x0, y1 = y0, sc = 1;
          if (f.slot) {
            var s = f.slot.getBoundingClientRect();
            sc = s.height / size * 1.05;
            x1 = s.left - box.left + s.width / 2 - size / 2;
            y1 = s.top - box.top + s.height / 2 - size / 2;
          }
          var bob = Math.sin(time / 600 + f.k) * 8 * (1 - t);
          f.el.style.transform = 'translate3d(' + (x0 + (x1 - x0) * t) + 'px,' + (y0 + (y1 - y0) * t + bob) + 'px,0) rotate(' + (f.r * (1 - t)) + 'deg) scale(' + (1 + (sc - 1) * t) + ')';
        });
      }
    }

    // swing cards
    swings.forEach(function (c, k) {
      var r = c.getBoundingClientRect();
      if (r.top > vh + 200 || r.bottom < -200) return;
      var p = ease(clamp((vh - r.top) / (vh * .7)));
      var side = (k % 3) - 1;
      c.style.transform = 'translateY(' + ((1 - p) * 140) + 'px) rotate(' + ((1 - p) * (side * 9 + 4)) + 'deg)';
      c.style.opacity = (0.2 + 0.8 * p).toFixed(3);
    });

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
