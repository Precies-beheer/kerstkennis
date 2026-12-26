(function () {
  var C = {}, cv, cx, parts = [], raf = 0, COL = ['#ffd25e', '#ff5c6c', '#4fdc8a', '#5cc8ff', '#c58bff', '#ffffff'];
  var RAF = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 33); };
  function loop() {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.06 * p.k; p.vx *= 0.99; p.r += p.vr; if (p.y > cv.height + 30) { parts.splice(i, 1); continue; } cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); }
    if (parts.length) raf = RAF(loop); else { raf = 0; cx.clearRect(0, 0, cv.width, cv.height); }
  }
  C.fire = function (n) {
    if (/compat/.test(document.body.className)) return;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.appendChild(cv); cx = cv.getContext('2d'); }
    cv.width = Math.min(1280, window.innerWidth); cv.height = Math.round(cv.width * window.innerHeight / window.innerWidth); var k = cv.height / 720;
    for (var i = 0; i < n && parts.length < 260; i++) parts.push({ k: k, x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.6, vx: (Math.random() - 0.5) * 3 * k, vy: (1 + Math.random() * 3) * k, s: (8 + Math.random() * 10) * Math.max(0.7, k), r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.25, c: COL[i % COL.length] });
    if (!raf) raf = RAF(loop);
  };
  window.Confetti = C;
})();
