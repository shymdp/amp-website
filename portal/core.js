/* AMP portal core: Supabase client + small UI helpers (shared by /app and /admin) */
(function () {
  var SB_URL = 'https://vczoxngeerowvibwjtym.supabase.co';
  var SB_KEY = 'sb_publishable_ISP_55HGyvBLzA_Z-C_irg_6G8FHW_Y';
  window.AMP = window.AMP || {};
  var A = window.AMP;
  A.url = SB_URL; A.key = SB_KEY;
  A.sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  };
  A.initials = function (s) {
    var p = String(s || '?').trim().split(/\s+/);
    return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
  };
  A.date = function (d) {
    if (!d) return '—';
    var x = new Date(d); if (isNaN(x)) return A.esc(d);
    return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };
  A.money = function (n, c) { var v = Number(n || 0); return (c && c !== 'USD' ? c + ' ' : '$') + v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  A.badge = function (t) {
    var g = ['Placed', 'On track', 'Paid', 'Resolved', 'Hired', 'Qualified', 'Interview requested', 'Open'];
    var r = ['Concern', 'Overdue', 'Not a fit', 'Closed', 'Ended', 'Void'];
    var b = ['Sourcing', 'Screening', 'Assessment', 'Interview', 'Interviewing', 'Presented', 'In progress', 'Shortlist sent', 'Onboarding'];
    var cls = g.indexOf(t) > -1 ? 'g' : r.indexOf(t) > -1 ? 'r' : b.indexOf(t) > -1 ? 'b' : 'y';
    return '<span class="badge ' + cls + '">' + A.esc(t) + '</span>';
  };
  var tt;
  A.toast = function (m) {
    var el = document.getElementById('toast'); if (!el) return;
    el.textContent = m; el.classList.add('on'); clearTimeout(tt);
    tt = setTimeout(function () { el.classList.remove('on'); }, 2800);
  };
  A.err = function (e) { console.error(e); A.toast((e && e.message) ? e.message : 'Something went wrong'); };
  A.formData = function (form) { var o = {}; new FormData(form).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; }); return o; };
  A.opts = function (list, sel) { return list.map(function (v) { return '<option' + (v === sel ? ' selected' : '') + '>' + A.esc(v) + '</option>'; }).join(''); };
  A.empty = function (msg) { return '<p class="empty">' + A.esc(msg) + '</p>'; };
  A.stepper = function (steps, current) {
    var idx = steps.indexOf(current);
    return '<div class="stepper">' + steps.map(function (s, i) { return '<div class="' + (i < idx ? 'done' : i === idx ? 'cur' : '') + '">' + A.esc(s) + '</div>'; }).join('') + '</div>';
  };
  A.loading = function (el) { el.innerHTML = '<p class="empty">Loading…</p>'; };
  // Google / Microsoft sign-in buttons: shown only for providers switched on in Supabase
  A.oauthInit = function (redirect, before) {
    fetch(SB_URL + '/auth/v1/settings', { headers: { apikey: SB_KEY } }).then(function (r) { return r.json(); }).then(function (s) {
      var ex = (s && s.external) || {};
      document.querySelectorAll('.oauth').forEach(function (box) {
        var any = false;
        box.querySelectorAll('.oa').forEach(function (b) { if (ex[b.dataset.p]) { b.classList.remove('hidden'); any = true; } });
        if (any) box.classList.remove('hidden');
      });
    }).catch(function () {});
    document.querySelectorAll('.oa').forEach(function (b) {
      b.onclick = function () {
        if (before) before(b.closest('.oauth').dataset.ctx);
        var o = { redirectTo: location.origin + redirect };
        if (b.dataset.p === 'azure') o.scopes = 'email openid profile';
        A.sb.auth.signInWithOAuth({ provider: b.dataset.p, options: o }).then(function (r) { if (r.error) A.toast(r.error.message); });
      };
    });
  };
})();