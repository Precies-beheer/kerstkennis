/* Geluid met de Web Audio API: alles wordt ter plekke gemaakt, er zijn geen audiobestanden. */
(function () {
  var AC = window.AudioContext || window.webkitAudioContext, ctx = null, master = null, tune = null, S = {};
  S.supported = !!AC; S.on = false;
  S.unlock = function (cb) {
    if (!AC) return cb && cb(false);
    try {
      if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); }
      var done = function () { S.on = ctx.state === 'running' || ctx.state === undefined; if (cb) cb(S.on); };
      if (ctx.state === 'suspended' && ctx.resume) { var p = ctx.resume(); if (p && p.then) p.then(done, done); setTimeout(done, 250); } else done();
    } catch (e) { if (cb) cb(false); }
  };
  function note(f, t, d, type, v, f2) {
    if (!S.on) return; var o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime + t;
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d);
    g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(v || 0.25, n + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, n + d);
    o.connect(g); g.connect(master); o.start(n); o.stop(n + d + 0.03); return g;
  }
  function noise(t, d, v, hp) {
    if (!S.on) return; var len = Math.floor(ctx.sampleRate * d), b = ctx.createBuffer(1, len, ctx.sampleRate), a = b.getChannelData(0), i;
    for (i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 800; s.buffer = b; g.gain.value = v; s.connect(f); f.connect(g); g.connect(master); s.start(ctx.currentTime + t);
  }
  function seq(a, step, type, v) { for (var i = 0; i < a.length; i++) if (a[i]) note(a[i], i * step, step * 2.2, type, v); }
  var FX = {
    join: function () { seq([523, 659, 784, 1047], 0.08); }, start: function () { seq([392, 523, 659, 784, 659, 784, 1047], 0.13, 'square', 0.12); noise(0.78, 0.6, 0.12, 4000); },
    category: function () { seq([440, 587, 880], 0.1); noise(0, 0.3, 0.05, 3000); }, question: function () { seq([659, 880], 0.12, 'sine', 0.3); },
    tick: function () { note(1200, 0, 0.05, 'square', 0.06); }, last: function () { note(880, 0, 0.12, 'square', 0.14); note(440, 0, 0.14, 'triangle', 0.2); },
    lock: function () { note(700, 0, 0.09, 'sine', 0.2, 1100); }, good: function () { seq([523, 659, 784, 1047, 1319], 0.09, 'triangle', 0.28); }, bad: function () { note(300, 0, 0.35, 'sawtooth', 0.14, 150); note(220, 0.25, 0.5, 'sawtooth', 0.14, 90); },
    reveal: function () { seq([523, 659, 784, 1047], 0.09, 'triangle', 0.26); noise(0.3, 0.5, 0.06, 5000); }, penalty: function () { note(200, 0, 0.5, 'sawtooth', 0.13, 900); note(900, 0.5, 0.35, 'square', 0.1, 200); noise(0.5, 0.35, 0.18, 500); },
    dubbel: function () { note(110, 0, 0.6, 'sawtooth', 0.25, 55); note(165, 0.35, 0.8, 'sawtooth', 0.25, 60); noise(0, 0.4, 0.3, 200); noise(0.35, 0.8, 0.35, 150); seq([0, 0, 0, 784, 740, 784], 0.14, 'square', 0.12); },
    karma: function () { seq([784, 659, 523, 392, 523, 784], 0.08, 'square', 0.1); }, board: function () { seq([392, 440, 494, 523, 587, 659, 698, 784], 0.07, 'triangle', 0.18); },
    finale: function () { var c = [[196, 247, 294], [220, 277, 330], [247, 311, 370], [294, 370, 440]]; for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) note(c[i][j], i * 0.38, 0.6, 'sawtooth', 0.07); noise(1.1, 1, 0.12, 3000); },
    climb: function () { seq([523, 587, 659, 698, 784, 880, 988, 1047], 0.09, 'triangle', 0.22); }, winner: function () { seq([523, 523, 523, 698, 880, 784, 698, 880, 1047, 0, 1047, 1175, 1319, 1397], 0.15, 'square', 0.12); noise(1.2, 1.6, 0.12, 4000); }, drum: function () { for (var i = 0; i < 24; i++) noise(i * 0.055, 0.06, 0.05 + i * 0.004, 300); },
    pop: function () { note(500, 0, 0.08, 'sine', 0.2, 900); }, boom: function () { note(120, 0, 0.35, 'sawtooth', 0.3, 40); noise(0, 0.3, 0.25, 100); }
  };
  S.play = function (n) { try { if (S.on && FX[n]) FX[n](); } catch (e) { /* zonder geluid verder */ } };
  /* Jingle Bells (1857) en Deck the Halls zijn rechtenvrij. Notatie: [frequentie, duur in tellen] */
  var N = { C: 262, D: 294, E: 330, F: 349, G: 392, A: 440, B: 494, c: 523, d: 587, e: 659 };
  var SONGS = [
    'E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 E1 D1 D1 E1 D2 G2 E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 G1 G1 F1 D1 C4',
    'G1.5 F.5 E1 D1 C1 D1 E1 C1 D.5 E.5 F.5 D.5 E1.5 D.5 C1 B1 C2 G1.5 F.5 E1 D1 C1 D1 E1 C1 D.5 E.5 F.5 D.5 E1.5 D.5 C1 B1 C2 D1.5 E.5 F1 D1 E1.5 F.5 G1 D1 E.5 G.5 A1 B.5 c.5 B1 A1 G2'];
  S.music = function (on) {
    if (!on) { if (tune) { clearTimeout(tune.t); tune = null; } return; }
    if (tune || !S.on) return; tune = { i: 0, s: 0 };
    (function step() {
      if (!tune) return; var a = SONGS[tune.s].split(' '), m = /^([A-Ga-g])([\d.]+)$/.exec(a[tune.i]), beat = 0.27, d = parseFloat(m[2]) * beat;
      if (S.on) { var f = N[m[1]]; if (m[1] === 'B' && tune.s === 1 && tune.i < 36) f = 247; note(f * 2, 0, d * 1.2, 'triangle', 0.075); note(f * 4, 0, d * 0.7, 'sine', 0.02); if (tune.i % 2 === 0) noise(0, 0.05, 0.012, 7000); }
      tune.i++; var gap = 0; if (tune.i >= a.length) { tune.i = 0; tune.s = (tune.s + 1) % SONGS.length; gap = 900; }
      tune.t = setTimeout(step, d * 1000 + gap);
    })();
  };
  window.SFX = S;
})();
