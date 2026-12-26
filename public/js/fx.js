/* Straffen op de telefoon. Alles verdwijnt vanzelf binnen acht seconden, dus niemand kan vast komen te zitten. */
(function () {
  var MAX = 8000, timers = [], last = 0, live = [];
  function after(ms, f) { timers.push(setTimeout(f, ms)); }
  function el(cls, html) { var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; }
  function rm(e) { if (e && e.parentNode) e.parentNode.removeChild(e); }
  function press(node, fn) {
    var t = 0;
    node.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); t = Date.now(); last = t; fn(e); }, { passive: false });
    node.addEventListener('mousedown', function (e) { if (Date.now() - t < 800) return; e.preventDefault(); e.stopPropagation(); last = Date.now(); fn(e); });
    node.addEventListener('click', function (e) { e.stopPropagation(); });
  }
  /* Vegen: alles waar een vinger of muis overheen gaat. Tikken werkt ook altijd. */
  function wipe(layer) {
    function at(x, y) { var n = document.elementFromPoint(x, y); if (n && n._wipe) { last = Date.now(); n._wipe(); } }
    layer.addEventListener('touchmove', function (e) { e.preventDefault(); for (var i = 0; i < e.touches.length; i++) at(e.touches[i].clientX, e.touches[i].clientY); }, { passive: false });
    layer.addEventListener('mousemove', function (e) { if (e.buttons) at(e.clientX, e.clientY); });
  }
  function blob(layer, x, y, w, html, cls, onGone) {
    var b = el('blob ' + (cls || ''), html); b.style.left = x + '%'; b.style.top = y + '%'; b.style.width = w + 'px'; b.style.height = w + 'px'; b.style.marginLeft = b.style.marginTop = -w / 2 + 'px';
    b._wipe = function () { if (!b.parentNode) return; rm(b); window.SFX.play('pop'); if (onGone) onGone(); }; press(b, b._wipe); layer.appendChild(b); return b;
  }
  function r(a, b) { return a + Math.random() * (b - a); }
  var INK = '<svg viewBox="0 0 100 100"><path fill="#120b26" d="M50 6Q66 2 68 20Q90 14 88 36Q104 50 86 62Q92 86 68 82Q58 102 44 86Q22 96 20 72Q0 64 12 46Q4 22 30 22Q36 4 50 6Z"/><ellipse cx="38" cy="36" rx="9" ry="6" fill="#4a3b78"/></svg>';
  var FLAKE = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#f4faff"/><circle cx="24" cy="38" r="22" fill="#fff"/><circle cx="74" cy="60" r="24" fill="#e4f1ff"/><path stroke="#9cc8ee" stroke-width="5" stroke-linecap="round" d="M50 26V74M29 38L71 62M71 38L29 62"/></svg>';
  var BALL = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#fff"/><path d="M12 62Q40 98 84 78Q64 108 30 92Z" fill="#c6dcf5"/><circle cx="36" cy="34" r="8" fill="#e6f1ff"/></svg>';
  var GC = ['#c2233b', '#1f8f4e', '#2b62c9', '#8b35b8'];

  function start(box, list, elapsed) {
    stop(); if (!list || !list.length || elapsed > MAX - 1000) return;
    var btns = [].slice.call(box.querySelectorAll('.ans')), txt = btns.map(function (b) { return b.querySelector('.txt'); }), orig = txt.map(function (t) { return t.textContent; });
    var mix = false, eat = null, left = MAX - elapsed;
    function text() {
      txt.forEach(function (t, i) {
        var s = orig[i];
        if (mix) s = s.split(' ').map(function (w) { var a = w.split(''), k, j, x; for (k = a.length - 1; k > 0; k--) { j = Math.floor(Math.random() * (k + 1)); x = a[k]; a[k] = a[j]; a[j] = x; } return a.join(''); }).join(' ');
        if (eat) s = s.split('').map(function (c, k) { return c !== ' ' && eat[i][k] ? '_' : c; }).join('');
        t.textContent = s;
      });
    }
    function layer(cls) { var l = el('lay ' + cls); box.appendChild(l); live.push(l); after(left, function () { rm(l); }); return l; }
    var DO = {
      ijs: function () {
        var l = layer('ice'), hits = 0, need = 5, cr = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"></svg><span></span>'; l.innerHTML = cr;
        var lab = l.querySelector('span'); lab.textContent = '❄️ Tik het ijs kapot! (' + need + ')';
        press(l, function () {
          hits++; window.SFX.play('pop'); if (hits >= need) { rm(l); return; }
          var x = r(15, 85), y = r(15, 85), d = '', i; for (i = 0; i < 6; i++) d += 'M' + x + ' ' + y + 'L' + (x + r(-45, 45)) + ' ' + (y + r(-45, 45)); 
          var pth = document.createElementNS('http://www.w3.org/2000/svg', 'path'); pth.setAttribute('d', d); pth.setAttribute('stroke', '#fff'); pth.setAttribute('stroke-width', '1.4'); l.querySelector('svg').appendChild(pth);
          l.style.opacity = 1 - hits * 0.06; lab.textContent = '❄️ Nog ' + (need - hits) + ' keer!';
        });
      },
      storm: function () { var l = layer('through'), i; wipe(l); for (i = 0; i < 20; i++) blob(l, r(6, 94), (i % 5) * 20 + r(4, 16), r(74, 104), FLAKE); },
      ballen: function () { var l = layer('through'), i; wipe(l); for (i = 0; i < 12; i++) blob(l, (i % 3) * 32 + r(10, 26), Math.floor(i / 3) * 24 + r(8, 18), r(84, 112), BALL, 'fly'); },
      inkt: function () { var l = layer('through'), i; wipe(l); for (i = 0; i < 9; i++) blob(l, (i % 3) * 32 + r(8, 28), Math.floor(i / 3) * 32 + r(12, 24), r(130, 170), INK); },
      cadeau: function () {
        btns.forEach(function (b, i) { var g = el('gift', '<b>🎁 Uitpakken</b>'), n = 0; g.style.background = GC[(i + 1) % 4]; b.appendChild(g); live.push(g); after(left, function () { rm(g); });
          press(g, function () { n++; window.SFX.play('pop'); if (n >= 2) rm(g); else { g.className = 'gift hit'; g.querySelector('b').textContent = 'Nog één keer!'; } }); });
      },
      bom: function () {
        var l = layer('through'), i, pos = [[14, 12], [86, 34], [50, 50], [14, 66], [86, 88], [52, 25]];
        pos.forEach(function (p) {
          var b = el('blob bomb', '💣'); b.style.cssText = 'left:' + p[0] + '%;top:' + p[1] + '%;width:58px;height:58px;margin:-29px 0 0 -29px'; l.appendChild(b);
          press(b, function () { rm(b); window.SFX.play('boom'); var s = el('lay stun', '💥 BOEM! Even bijkomen…'); box.appendChild(s); live.push(s); press(s, function () {}); after(1800, function () { rm(s); }); });
        });
      },
      monster: function () { eat = orig.map(function (s) { return s.split('').map(function () { return Math.random() < 0.6; }); }); text(); var m = el('munch', '👾'); box.appendChild(m); live.push(m); after(Math.min(left, 5500), function () { eat = null; text(); rm(m); }); },
      warboel: function () { mix = true; text(); var iv = setInterval(function () { if (mix) text(); }, 1300); timers.push(iv); after(Math.min(left, 6000), function () { mix = false; clearInterval(iv); text(); }); },
      omgekeerd: function () { box.className += ' flip'; after(Math.min(left, 7500), function () { box.className = box.className.replace(/ ?flip/g, ''); }); },
      krimp: function () { box.className += ' tiny'; after(Math.min(left, 7500), function () { box.className = box.className.replace(/ ?tiny/g, ''); }); },
      dans: function () {
        function go() { var o = btns.map(function (b, i) { return i; }), k, j, x; for (k = o.length - 1; k > 0; k--) { j = Math.floor(Math.random() * (k + 1)); x = o[k]; o[k] = o[j]; o[j] = x; } btns.forEach(function (b, i) { b.style.transform = 'translateY(' + (btns[o[i]].offsetTop - b.offsetTop) + 'px)'; }); }
        go(); var iv = setInterval(go, 1500); timers.push(iv); after(Math.min(left, 6500), function () { clearInterval(iv); btns.forEach(function (b) { b.style.transform = ''; }); });
      },
      donker: function () { var l = layer('dark'), n = 0, need = 4; l.innerHTML = '<div class="hint" style="top:8px;bottom:auto">Licht uit! Tik op de lamp</div>'; press(l, function () {});
        var b = el('blob bulb', '💡'); b.style.cssText = 'left:50%;top:50%;width:92px;height:92px;margin:-46px 0 0 -46px'; l.appendChild(b);
        press(b, function () { n++; window.SFX.play('pop'); if (n >= need) return rm(l); b.style.left = r(18, 82) + '%'; b.style.top = r(22, 82) + '%'; l.style.opacity = 1 - n * 0.07; }); }
    };
    list.forEach(function (f) { if (DO[f]) DO[f](); });
    stop.restore = function () { mix = false; eat = null; text(); btns.forEach(function (b) { b.style.transform = ''; }); box.className = box.className.replace(/ ?(flip|tiny)/g, ''); };
  }
  function stop() { timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; live.forEach(rm); live = []; if (stop.restore) { stop.restore(); stop.restore = null; } }
  window.Straf = { start: start, stop: stop, recent: function () { return Date.now() - last < 220; } };
})();
