var overlay = document.getElementById('overlay');
document.getElementById('menuBtn').onclick = function () { overlay.classList.add('open'); };
document.getElementById('closeBtn').onclick = function () { overlay.classList.remove('open'); };
overlay.querySelectorAll('a').forEach(function (a) { a.onclick = function () { overlay.classList.remove('open'); }; });

document.getElementById('yr').textContent = new Date().getFullYear();


// contact form -> email
var cf = document.getElementById('contactForm');
if (cf) cf.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = new FormData(e.target);
  var subject = '[AMP website] ' + f.get('type') + ' enquiry from ' + f.get('name');
  var body = 'Name: ' + f.get('name') + '\nEmail: ' + f.get('email') + '\nType: ' + f.get('type') + '\nCompany / role: ' + (f.get('company') || '-') + '\n\n' + (f.get('message') || '');
  window.location.href = 'mailto:hello@ampstudioco.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
});
