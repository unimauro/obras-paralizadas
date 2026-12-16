/* Menú, barra de apoyo y utilidades comunes. Sin ventanas emergentes: todo se despliega en línea. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var burger = $('#burger'), nav = $('#mainNav');
  if (burger && nav) burger.addEventListener('click', function () {
    var open = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.textContent = open ? '✕' : '☰';
  });
  var groups = $$('.nav-group');
  groups.forEach(function (g) {
    g.addEventListener('toggle', function () { if (g.open) groups.forEach(function (o) { if (o !== g) o.open = false; }); });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.nav-group')) groups.forEach(function (g) { g.open = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { groups.forEach(function (g) { g.open = false; }); if (nav && nav.classList.contains('open')) burger.click(); }
  });
  $$('#mainNav a').forEach(function (a) { a.addEventListener('click', function () { if (nav.classList.contains('open')) burger.click(); }); });
  var msg = $('.apoya-msg');
  var say = function (t) { if (msg) { msg.textContent = t; setTimeout(function () { msg.textContent = ''; }, 3500); } };
  $$('[data-op-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var box = document.getElementById(b.getAttribute('data-op-toggle')); if (!box) return;
      box.hidden = !box.hidden; b.setAttribute('aria-expanded', box.hidden ? 'false' : 'true');
    });
  });
  $$('[data-op-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-op-copy');
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(
        function () { say('Número copiado: ' + v + ' (Yape o Plin). ¡Gracias!'); },
        function () { say('Yape o Plin: ' + v); });
    });
  });
  $$('[data-op-share]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = { title: document.title, url: location.href };
      if (navigator.share) { navigator.share(d).catch(function () {}); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(
        function () { say('Enlace copiado. Pégalo en WhatsApp o redes.'); }, function () { say(location.href); });
    });
  });
})();
