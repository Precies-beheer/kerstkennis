/* Televisiescherm. Volgt alleen de server, neemt zelf geen beslissingen. */
(function () {
  window.KKok = true;
  var KK = window.KK, $ = KK.$, esc = KK.esc, num = KK.num, SFX = window.SFX, av = window.avatarSvg, st = null, urls = null, pair = null, pairTok = '', lastNo = -1, lastMain = '', lastFoot = '', known = null, timers = [], secShown = -1, wantSound = true, hostQr = false;
  var code = KK.param('code').toUpperCase(), saved = KK.store.get('tv') || {}, body = document.body, compat = KK.param('compat') === '1' || (KK.param('compat') !== '0' && KK.store.get('compat') === true);
  var LET = ['A', 'B', 'C', 'D'];

  /* telefoon of tablet als tv-scherm (spiegelen met AirPlay of Chromecast) */
  var ua = navigator.userAgent, touch = ('ontouchstart' in window || navigator.maxTouchPoints > 1) && /iPhone|iPad|iPod|Android|Macintosh/.test(ua) && !/TV|BRAVIA|AFT/.test(ua), wake = null;
  if (touch) body.className += ' touch';
  function size() {
    /* clientWidth en niet innerWidth: Safari telt anders inhoud mee die nog buiten beeld valt */
    var d = document.documentElement, w = d.clientWidth || window.innerWidth, h = window.innerHeight * (w / (window.innerWidth || w)), k = Math.min(w / 1920, h / 1080), s = $('stage'); d.style.fontSize = (k * 20) + 'px';
    s.style.left = (w - 1920 * k) / 2 + 'px'; s.style.top = (h - 1080 * k) / 2 + 'px';
    if (touch) { body.className = body.className.replace(/ ?klein/g, '') + (k < 0.5 ? ' klein' : ''); window.scrollTo(0, 0); }
  }
  window.addEventListener('orientationchange', function () { setTimeout(size, 150); setTimeout(size, 700); });
  function awake() {
    if (!touch) return;
    try { if (navigator.wakeLock && window.isSecureContext) { navigator.wakeLock.request('screen').then(function () {}, function () {}); return; } if (!wake && window.NoSleep) wake = new window.NoSleep(); if (wake) { var p = wake.enable(); if (p && p['catch']) p['catch'](function () {}); } } catch (e) { /* niet erg */ }
  }
  document.addEventListener('click', awake);
  window.addEventListener('resize', size); size();
  function setCompat(on) { compat = on; KK.store.set('compat', on); body.className = body.className.replace(/ ?compat/g, '') + (on ? ' compat' : ''); snow(); lastFoot = ''; foot(); }
  function snow() {
    var h = '', i, s; if (!compat) for (i = 0; i < 34; i++) { s = 4 + (i * 7) % 11; h += '<div class="flake" style="left:' + (i * 37 % 100) + '%;width:' + s + 'px;height:' + s + 'px;animation-duration:' + (9 + i * 5 % 11) + 's;animation-delay:-' + (i * 3 % 17) + 's"></div>'; } $('snow').innerHTML = h;
  }
  /* trage tv? dan gaan de effecten vanzelf uit */
  function measure() {
    var raf = window.requestAnimationFrame; if (!raf || compat || KK.param('compat') === '0') return; var n = 0, t0 = Date.now();
    (function f() { n++; if (Date.now() - t0 < 3000) raf(f); else if (!document.hidden && n < 45) setCompat(true); })();
  }
  function later(ms, f) { timers.push(setTimeout(f, ms)); }
  function play(n) { if (st && st.sound === false) return; SFX.play(n); }
  function P(id) { return (st && KK.find(st.players, id)) || { name: '?', avatar: 'sneeuwpop' }; }

  // ---- verbinden ----
  function attach(c, tok) {
    KK.socket.emit('tv:join', { code: c, token: tok }, function (r) {
      if (r.ok) { code = r.code; urls = r.urls; setUrl(); st = st || null; lastNo = -1; if (st) draw(); } else { st = null; code = ''; start(r.error); }
    });
  }
  function setUrl() { try { history.replaceState(null, '', location.pathname + '?code=' + code + (KK.param('compat') ? '&compat=' + KK.param('compat') : '')); } catch (e) { /* oud */ } }
  function onconnect() { if (code) attach(code, saved.code === code ? saved.token : ''); else start(); }
  function create() { SFX.unlock(function () { lastFoot = ''; foot(); }); KK.socket.emit('tv:create', {}, function (r) { if (!r.ok) return start(r.error); code = r.code; urls = r.urls; saved = { code: r.code, token: r.token }; KK.store.set('tv', saved); setUrl(); lastNo = -1; if (st) draw(); }); }
  function start(err) {
    st = null; lastNo = -1; lastMain = ''; known = null; $('over').className = '';
    $('main').innerHTML = '<div class="c"><div class="logo">Kerst<b>Kennis</b><i>De Grote Familiequiz</i></div>' + (err ? '<p class="h3 p">' + esc(err) + '</p>' : '<p class="h3">Dit scherm hoort op de televisie.</p>') + '<button class="gold" id="new" style="font-size:2.8rem;padding:1.3rem 3rem">Nieuw spel starten</button>' + (saved.code ? '<button id="old">Verder met spel ' + esc(saved.code) + '</button>' : '') + '<p class="h3" style="margin:1.6rem 0 .6rem">Of open een bestaand spel:</p><div><input id="cd" maxlength="4" placeholder="CODE" autocomplete="off"><button id="go">Openen</button></div></div>';
    $('new').onclick = create; if ($('old')) $('old').onclick = function () { SFX.unlock(function () { foot(); }); code = saved.code; attach(code, saved.token); };
    $('go').onclick = function () { var c = $('cd').value.replace(/[^a-z]/gi, '').toUpperCase(); SFX.unlock(function () { foot(); }); if (c.length === 4) attach(c, saved.code === c ? saved.token : ''); }; $('cd').onkeydown = function (e) { if (e.keyCode === 13) $('go').onclick(); };
    try { $('new').focus(); } catch (e) { /* niet erg */ } lastFoot = ''; foot();
  }

  // ---- onderbalk ----
  function foot() {
    var h = '<div>' + (st && code ? 'Meedoen? <span>' + esc(urls ? urls.short : '') + '</span> &nbsp;code <b>' + code + '</b>' : '') + '</div><div>' + (st && st.phase !== 'lobby' && st.phase !== 'podium' ? (st.fin ? (st.fin.no ? 'Finalevraag ' + st.fin.no + ' van ' + st.fin.max : 'Finale') : st.qNo ? 'Vraag ' + st.qNo + ' van ' + st.qTotal : '') + (st.waiting ? ' · wacht op de host' : '') : '');
    if (st && !st.hostOnline && st.phase !== 'lobby') h += '<button class="sm" data-b="host">Host koppelen</button>';
    if (SFX.supported && !SFX.on) h += '<button class="sm soundbtn" style="background:#d9304a" data-b="sound">🔊 Geluid aanzetten</button>';
    if (!st || st.phase === 'lobby') { if (KK.fullscreenOk()) h += '<button class="sm" data-b="full">Volledig scherm</button>'; h += '<button class="sm" data-b="compat">Effecten: ' + (compat ? 'uit' : 'aan') + '</button>'; }
    h += '</div>'; if (h !== lastFoot) { lastFoot = h; $('foot').innerHTML = h; }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.getAttribute && e.target.getAttribute('data-b'); if (b === 'full') KK.fullscreen(); if (b === 'compat') setCompat(!compat);
    if (b === 'host') { hostQr = !hostQr; getPair(function () { draw(); }); } if (b === 'sluit') { hostQr = false; draw(); } if (b === 'hostwin' && pair) window.open(pair.url, 'kkhost', 'width=480,height=860');
    if (!SFX.on) SFX.unlock(function () { foot(); music(); }); });
  document.addEventListener('keydown', function (e) { if (!SFX.on) SFX.unlock(function () { foot(); music(); }); if ((e.key === 'f' || e.key === 'F') && e.target.tagName !== 'INPUT') KK.fullscreen(); });
  function music() { SFX.music(!!(st && st.sound && st.music && (st.phase === 'lobby' || st.phase === 'podium') && !document.hidden)); }

  // ---- onderdelen ----
  function strip(o) {
    o = o || {}; var l = st.players.slice(); if (o.sort) l.sort(o.sort);
    return '<div class="strip' + (l.length > 11 ? ' many' : l.length < 9 ? ' few' : '') + '">' + l.map(function (p, i) {
      var fx = o.fx && o.fx[p.id] || [], r = o.res && o.res[p.id];
      return '<div class="sp' + (p.online ? '' : ' off') + '" data-p="' + p.id + '"><div class="a">' + av(p.avatar) + (fx.length ? '<span class="f">' + fx.map(function (f) { return KK.pw(f).icon; }).join('') + '</span>' : '') + '<span class="tick" style="display:' + (o.done && p.done ? 'block' : 'none') + '">✓</span></div><div class="n">' + esc(p.name) + '</div>' + (r ? '<div class="pt up' + (r.pts > 0 || r.ok ? '' : r.pts < 0 ? ' m' : ' z') + '" style="animation-delay:' + (0.6 + i * 0.05) + 's">' + (st.fin ? (r.ok ? (o.fastest === p.id ? '+3' : '+2') + ' 🎄' : '–') : (r.pts > 0 ? '+' : r.pts < 0 ? '-' : '') + num(Math.abs(r.pts))) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function clock() { return '<div class="clock" id="ck"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="rgba(13,8,46,.7)" stroke="rgba(255,255,255,.18)" stroke-width="9"/><circle id="ring" cx="50" cy="50" r="44" fill="none" stroke="#4fdc8a" stroke-width="9" stroke-linecap="round" stroke-dasharray="276.5" stroke-dashoffset="0" transform="rotate(-90 50 50)"/></svg><span id="sec"></span></div>'; }
  function doneN() { var n = 0, t = 0; st.players.forEach(function (p) { if (p.online) { t++; if (p.done) n++; } }); return n + ' van de ' + t; }
  function qtop(d, clk) { var k = KK.KINDS[st.kind]; return '<div class="qtop"><div class="txt"><div class="cat">' + (st.kind === 'geheugen' ? '👾 Het geheugenmonster' : (k && !st.fin ? k[1] + ' ' + k[0] + ' · ' : '') + esc(d.cat)) + '</div><div class="q' + (d.q.length > 70 ? ' long' : '') + '">' + esc(d.q) + '</div></div>' + (clk ? clock() : '') + '</div>'; }
  function opts(d, o) {
    o = o || {}; return '<div class="opts">' + d.opts.map(function (t, i) {
      var two = d.opts.length === 2, who = o.picks ? '<div class="who' + (o.picks.filter(function (x) { return x[1] === i; }).length > 8 ? ' vol' : '') + '">' + o.picks.filter(function (x) { return x[1] === i; }).map(function (x) { return '<div class="pop">' + av(P(x[0]).avatar).replace('class="av ', 'style="width:3.3rem" class="av ') + '</div>'; }).join('') + '</div>' : '';
      return '<div class="opt o' + (two ? [3, 0][i] : i) + (o.correct === undefined ? ' up' : i === o.correct ? ' yes' : ' no') + '" style="animation-delay:' + (o.correct === undefined ? i * 0.12 : 0) + 's">' + KK.shape(i) + '<div class="let">' + LET[i] + '</div><div class="t">' + esc(t) + '</div>' + who + '</div>';
    }).join('') + '</div>';
  }
  function big(ic, t, s, x) { return '<div class="c"><div class="emo pop">' + ic + '</div><div class="h1 zoom">' + t + '</div>' + (s ? '<div class="h2 y up" style="margin-top:1.2rem;animation-delay:.4s">' + s + '</div>' : '') + (x || '') + '</div>'; }

  // ---- schermen ----
  function lobby() {
    var claimed = st.hostOnline, n = st.players.length, h = '<div class="lob"><div class="lobL"><div class="logo">Kerst<b>Kennis</b><i>De Grote Familiequiz</i></div><div class="qrs">';
    if (urls) h += '<div class="qr' + (claimed || !st.pair ? ' big' : '') + '">' + urls.playQr + 'Meespelen<small>Scan met je camera</small></div>';
    if (claimed) h += '<div class="hostok pop">✓ Host verbonden<br><small style="font-size:1.35rem">De host start het spel op de telefoon</small></div>'; else if (st.pair) h += '<div class="qr host">' + (pair ? pair.qr : '<div style="height:18rem"></div>') + 'Host<small>Alleen voor de spelleider</small></div>';
    h += '</div><div class="codebox">Of ga naar <span class="y">' + esc(urls ? urls.short : '') + '</span> en vul in:<div class="code">' + st.code + '</div></div>' + (!claimed && st.pair ? '<button class="sm" style="align-self:flex-start;margin:.4rem 0 0" data-b="hostwin">Host openen op deze computer</button>' : '') + '</div>';
    return h + '<div class="lobR"><div class="h2 y">' + (n ? n + (n === 1 ? ' speler' : ' spelers') + ' aan boord' : 'Wie durft?') + '</div><div class="plist">' + st.players.map(function (p) { return '<div class="pl' + (known && known[p.id] ? '' : ' pop') + (p.online ? '' : ' off') + '"' + (n > 12 ? ' style="width:8.6rem"' : '') + '>' + av(p.avatar) + '<div>' + esc(p.name) + '</div></div>'; }).join('') + '</div></div></div>';
  }
  function getPair(cb) { KK.socket.emit('pair', {}, function (r) { if (r.ok) pair = r; else pair = null; if (cb) cb(); }); }
  function intro() { return '<div class="c" style="justify-content:flex-start"><div class="h1 zoom" style="margin-top:1rem">Hier zijn de <span class="y">kandidaten!</span></div><div class="plist" style="justify-content:center;margin-top:2.6rem;width:100%">' + st.players.map(function (p, i) { return '<div class="pl pop" style="animation-delay:' + (0.4 + i * 0.35) + 's;width:' + (st.players.length > 8 ? 9.8 : 15) + 'rem;font-size:' + (st.players.length > 8 ? 1.5 : 2.2) + 'rem">' + av(p.avatar).replace('class="av ', 'style="width:' + (st.players.length > 8 ? 7.4 : 11) + 'rem" class="av ') + '<div>' + esc(p.name) + '</div></div>'; }).join('') + '</div><div class="h3 up" style="position:absolute;bottom:0;animation-delay:2s">Goed antwoord: <span class="y">1.000 punten</span>. Kijk uit voor de straffen van je familie!</div></div>'; }
  function vote() { return '<div style="text-align:center"><div style="display:flex;align-items:center"><div class="h1" style="flex:1">Kies een categorie!</div>' + clock() + '</div><div class="h3 p" style="margin:.4rem 0 1.2rem">Stem op je telefoon. De meeste stemmen gelden.</div></div><div class="cats">' + st.d.cats.map(function (c, i) { return '<div class="opt o' + i + ' up" style="animation-delay:' + i * 0.15 + 's">' + KK.shape(i) + '<div class="t">' + esc(c) + '</div></div>'; }).join('') + '</div>' + strip({ done: true }); }
  function category() { var k = KK.KINDS[st.kind], g = st.kind === 'geheugen'; if (k) return big(k[1], '<span class="y">' + k[0] + '</span>', g ? k[2] : esc(st.d.cat), g ? '' : '<div class="h3 up" style="margin-top:1.4rem;animation-delay:.8s">' + k[2] + '</div>'); return '<div class="c"><div class="h2 y up">De volgende categorie is…</div><div class="h1 zoom" style="font-size:7rem;margin-top:1.5rem;animation-delay:.5s">' + esc(st.d.cat) + '</div></div>'; }
  function penalty() { return '<div class="c" style="height:34rem"><div style="display:flex;align-items:center"><div class="emo hap">😈</div><div style="margin:0 3rem"><div class="h1">Tijd om te pesten!</div><div class="h2 y" style="margin-top:1rem">Kies op je telefoon een straf en een slachtoffer</div></div>' + clock() + '</div><div class="h3" id="dn" style="margin-top:2rem"></div></div>' + strip({ done: true }); }
  function penaltyReveal() {
    var n = st.d.news, two = n.length > 5;
    return '<div class="h1" style="text-align:center;height:7rem">De straffen zijn <span class="y">verdeeld!</span></div><div class="news' + (two ? ' two' : '') + '">' + n.map(function (x, i) { return '<div class="nw ' + x.kind + '" style="animation-delay:' + (0.3 + i * (two ? 0.35 : 0.8)) + 's">' + av(P(x.from).avatar) + '<span class="ar">' + (x.kind === 'schild' ? '🛡️' : x.kind === 'karma' ? '🔁' : x.fx.map(function (f) { return KK.pw(f).icon; }).join('')) + '</span>' + av(P(x.to).avatar) + '<div class="tx">' + esc(x.text) + '</div></div>'; }).join('') + '</div>';
  }
  function wager() { return '<div class="c" style="height:35rem"><div style="display:flex;align-items:center"><div class="emo hap">🎲</div><div style="margin:0 3rem"><div class="h1">Alles of niets</div><div class="h2 y" style="margin-top:1rem">' + esc(st.d.cat) + '</div><div class="h3" style="margin-top:1rem">Hoeveel punten durf jij in te zetten?</div></div>' + clock() + '</div></div>' + strip({ done: true }); }
  function memory() { return '<div class="c"><div class="h2 y">Onthoud deze reeks!</div><div class="seq pop" style="margin:2rem 0">' + st.d.seq.join('') + '</div>' + clock() + '</div>'; }
  function question() {
    var d = st.d, h = qtop(d, true), o = { done: true, fx: d.fxAll };
    if (d.type === 'schatten') h += '<div class="c" style="height:19rem"><div class="h1 y up">Typ je gok op je telefoon</div><div class="h3 up" style="margin-top:1rem;animation-delay:.3s">Wie het dichtst bij zit, krijgt de meeste punten' + (d.year ? '' : '. Antwoord in ' + esc(d.unit)) + '</div></div>';
    else if (d.type === 'volgorde') h += '<div>' + d.opts.map(function (x, i) { return '<div class="ord up o' + i + '" style="animation-delay:' + i * 0.12 + 's">' + esc(x) + '</div>'; }).join('') + '</div>';
    else h += opts(d); return h + strip(o);
  }
  function reveal() {
    var d = st.d, h = qtop(d, false), res = d.res;
    if (d.type === 'schatten') {
      var g = st.players.filter(function (p) { return res[p.id] && res[p.id].txt !== null; }).sort(function (a, b) { return Math.abs(+res[a.id].txt - d.answer) - Math.abs(+res[b.id].txt - d.answer); }).slice(0, 8);
      h += '<div style="text-align:center"><div class="bignum zoom">' + esc(KK.show(d.answer, d)) + '</div><div class="guess">' + g.map(function (p) { return '<div class="gu pop' + (res[p.id].ok ? ' win' : '') + '">' + av(p.avatar) + esc(KK.show(+res[p.id].txt, { year: d.year })) + '</div>'; }).join('') + '</div></div>';
    } else if (d.type === 'volgorde') h += '<div>' + d.answer.map(function (x, i) { return '<div class="ord up" style="animation-delay:' + i * 0.35 + 's;padding:.3rem 1.2rem;font-size:2.1rem"><i>' + (i + 1) + '</i>' + esc(x) + '</div>'; }).join('') + '</div>';
    else h += opts(d, { correct: d.correct, picks: d.picks });
    h += '<div class="fact up" style="animation-delay:.8s">💡 ' + esc(d.fact) + (d.quip ? '<div class="quip">' + esc(d.quip) + '</div>' : '') + '</div>'; return '<div class="rv">' + h + '</div>' + strip({ res: res, fastest: d.fastest });
  }
  function pos(i, n) { var two = n > 8, rows = two ? Math.ceil(n / 2) : n, hgt = Math.min(4.9, 38.5 / rows - 0.5), col = two && i >= rows ? 1 : 0; return { left: two ? col * 43.6 : 11, top: (i - col * rows) * (hgt + 0.5), w: two ? 42.4 : 64, h: hgt }; }
  function board() {
    var r = st.d.rows, n = r.length;
    return '<div class="h1" style="text-align:center;height:7.4rem">Tussenstand</div><div class="board">' + r.map(function (x, i) { var p = P(x.id), q = pos(x.prevRank - 1, n), m = x.prevRank - (i + 1); return '<div class="br' + (i === 0 ? ' first' : '') + '" data-i="' + i + '" style="left:' + q.left + 'rem;top:' + q.top + 'rem;width:' + q.w + 'rem;height:' + q.h + 'rem"><div class="rk">' + (i + 1) + '</div>' + av(p.avatar) + '<div class="n">' + esc(p.name) + '</div><div class="mv ' + (m > 0 ? 'g' : m < 0 ? 'r' : '') + '">' + (m > 0 ? '▲ ' + m : m < 0 ? '▼ ' + -m : '') + '</div><div class="sc" data-a="' + x.prevScore + '" data-b="' + x.score + '">' + num(x.prevScore) + '</div></div>'; }).join('') + '</div>';
  }
  function boardGo() {
    var e = document.querySelectorAll('.br'), i, n = e.length, t0 = Date.now(), sc = document.querySelectorAll('.sc');
    for (i = 0; i < n; i++) { var q = pos(i, n); e[i].style.left = q.left + 'rem'; e[i].style.top = q.top + 'rem'; }
    (function f() { var k = Math.min(1, (Date.now() - t0) / 1300), j, a, b; for (j = 0; j < sc.length; j++) { a = +sc[j].getAttribute('data-a'); b = +sc[j].getAttribute('data-b'); sc[j].textContent = num(a + (b - a) * k); } if (k < 1) later(50, f); })();
  }
  /* de kerstboom */
  function lvlTop(l) { return 38.6 - l * 3.05; }
  function lvlLeft(l, i, n) { var half = 33 - l * 2.45; return 43.2 + (n > 1 ? (i / (n - 1) - 0.5) * 2 * half : 0); }
  function treeSvg(win) {
    var h = '<svg viewBox="0 0 864 460" preserveAspectRatio="none"><rect x="402" y="425" width="60" height="35" fill="#7a4b2a"/>', i, y, w, T = [[60, 190, 165], [150, 300, 260], [265, 432, 385]];
    for (i = 2; i >= 0; i--) { y = T[i]; h += '<path d="M432 ' + (y[0] - 40) + 'L' + (432 + y[2]) + ' ' + y[1] + 'Q432 ' + (y[1] + 28) + ' ' + (432 - y[2]) + ' ' + y[1] + 'Z" fill="' + ['#2fae5f', '#269550', '#1d7c42'][i] + '"/>'; }
    for (i = 1; i < 12; i++) { y = lvlTop(i) * 10 + 45; w = (33 - i * 2.45) * 10 + 30; h += '<path d="M' + (432 - w) + ' ' + y + 'Q432 ' + (y + 12) + ' ' + (432 + w) + ' ' + y + '" fill="none" stroke="#ffd25e" stroke-opacity=".4" stroke-width="2" stroke-dasharray="3 9"/>'; }
    var C = ['#ff5c6c', '#ffd25e', '#5cc8ff', '#ffffff', '#c58bff']; for (i = 0; i < 26; i++) { var l = i % 11 + 0.5, ww = (31 - l * 2.4) * 10; h += '<circle cx="' + (432 + Math.sin(i * 2.4) * ww) + '" cy="' + (lvlTop(l) * 10 + 30) + '" r="6" fill="' + C[i % 5] + '"/>'; }
    return h + '</svg><div class="star' + (win ? ' shine' : '') + '" style="position:absolute;left:39.4rem;top:-1.6rem;width:7.6rem">' + KK.star.replace('class="star"', '') + '</div>';
  }
  function climbers(f) { var l = st.players.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }); return l.map(function (p, i) { var v = f(p); return '<div class="cl' + (st.fin.winner === p.id ? ' win' : '') + '" data-p="' + p.id + '" data-i="' + i + '" style="left:' + lvlLeft(v, i, l.length) + 'rem;top:' + lvlTop(v) + 'rem">' + av(p.avatar) + '<div>' + esc(p.name) + '</div></div>'; }).join(''); }
  function climbGo(f) { var e = document.querySelectorAll('.cl'), i, v; for (i = 0; i < e.length; i++) { v = f(P(e[i].getAttribute('data-p'))); e[i].style.top = lvlTop(v) + 'rem'; e[i].style.left = lvlLeft(v, i, e.length) + 'rem'; } }
  function finaleIntro() { return '<div class="tree">' + treeSvg() + climbers(function () { return 0; }) + '<div class="tt"><span class="h1 y">De grote finale</span><small style="margin-top:1rem">Wie pakt de kerstster?</small></div><div class="tt" style="left:auto;right:0;text-align:right;font-size:1.8rem;max-width:23rem">Goed: 2 verdiepingen<br>Snelste goede: 1 extra<br><small>Maximaal ' + st.fin.max + ' vragen</small></div></div>'; }
  function tree() { var w = st.fin.winner; return '<div class="tree">' + treeSvg(w) + climbers(function (p) { return (st.d.moves[p.id] || { from: p.level }).from; }) + '<div class="tt" id="ttl"><span class="h2 y">Klimmen maar!</span><small>Vraag ' + st.fin.no + ' van ' + st.fin.max + '</small></div></div>'; }
  function podium() {
    var f = st.d.final, B = [[1, 17.3, 17, '#d9a21b'], [2, 0.6, 12, '#8d99b8'], [3, 34, 8.5, '#a8632c']];
    return '<div class="h1" style="width:50rem;text-align:center;font-size:4.4rem" id="ptl">En de winnaar is…</div><div class="pod" style="height:39rem">' + B.map(function (b) { var x = f[b[0] - 1]; if (!x) return ''; var p = P(x.id); return '<div class="pb" id="pb' + b[0] + '" style="left:' + b[1] + 'rem">' + (b[0] === 1 ? '<div style="font-size:3.4rem;line-height:1">👑</div>' : '') + av(p.avatar) + '<div class="nm">' + esc(p.name) + '</div><small>' + num(x.score) + ' punten</small><div class="blk" style="height:' + b[2] + 'rem;background:' + b[3] + '">' + b[0] + '</div></div>'; }).join('') + '</div><div class="aw" id="aw"></div>';
  }
  function podiumGo(fast) {
    var f = st.d.final, a = st.d.awards.slice(1).concat(st.d.awards.slice(0, 1)), T = fast ? [0, 0, 0, 100] : [900, 3000, 5600, 8600];
    function show(n) { var e = $('pb' + n); if (e) e.className = 'pb in'; }
    later(T[0], function () { show(3); if (!fast) play('climb'); }); later(T[1], function () { show(2); if (!fast) play('climb'); }); if (!fast) later(T[1] + 1100, function () { play('drum'); });
    later(T[2], function () { show(1); if (f[0]) $('ptl').innerHTML = '<span class="y">' + esc(P(f[0].id).name) + '</span> wint!'; if (!fast) play('winner'); party(6); });
    var pg = 0, per = 5; function awards() { var e = $('aw'); if (!e) return; var s = a.slice(pg * per, pg * per + per); e.innerHTML = '<div class="h2 y" style="margin-bottom:1rem">Onderscheidingen</div>' + s.map(function (x, i) { return '<div class="awr up" style="animation-delay:' + i * 0.3 + 's">' + av(P(x.id).avatar) + '<div>' + x.icon + ' ' + esc(x.title) + '<small>' + esc(P(x.id).name) + ': ' + esc(x.why) + '</small></div></div>'; }).join(''); e.className = 'aw in'; pg = (pg + 1) * per < a.length ? pg + 1 : 0; if (a.length > per) later(9000, awards); }
    later(T[3], awards);
  }
  function party(n) { window.Confetti.fire(110); if (n > 0) later(1500, function () { party(n - 1); }); }
  var DRAW = { lobby: lobby, intro: intro, vote: vote, category: category, penalty: penalty, penaltyReveal: penaltyReveal, wager: wager, memory: memory, question: question, reveal: reveal, scoreboard: board, finaleIntro: finaleIntro, tree: tree, podium: podium };

  function overlay() {
    var o = $('over');
    if (hostQr && pair && !st.hostOnline) { o.className = 'open'; o.innerHTML = '<div class="qr host" style="margin:0">' + pair.qr + 'Scan om host te worden</div><button data-b="sluit">Sluiten</button>'; return; } hostQr = false;
    if (st.paused) { o.className = 'open'; o.innerHTML = '<div class="emo">☕</div><div class="h1">Pauze</div><div class="h2 y" style="margin-top:1rem">Even een oliebol halen</div>'; } else if (o.className !== 'open boem') { o.className = ''; o.innerHTML = ''; }
  }
  function draw() {
    if (!st) return; var fresh = st.no !== lastNo, late = KK.now() - st.startedAt > 2500, h, i, e;
    if (st.pair && st.pair !== pairTok) { pairTok = st.pair; getPair(function () { lastMain = ''; draw(); }); }
    if (fresh) {
      lastNo = st.no; timers.forEach(clearTimeout); timers = []; secShown = -1; ring = 0; $('over').className = ''; lastMain = '';
      $('main').innerHTML = (DRAW[st.phase] || lobby)(); sfx(late);
      if (st.phase === 'scoreboard') later(late ? 0 : 900, boardGo);
      if (st.phase === 'finaleIntro') later(late ? 0 : 1500, function () { climbGo(function (p) { return p.level; }); });
      if (st.phase === 'tree') later(late ? 0 : 900, function () { climbGo(function (p) { return p.level; }); if (st.fin.winner) later(1900, function () { var t = $('ttl'); if (t) t.innerHTML = '<span class="h2 y">' + esc(P(st.fin.winner).name) + '</span> heeft de kerstster!'; play('winner'); party(2); }); });
      if (st.phase === 'podium') podiumGo(KK.now() - st.startedAt > 15000);
      if (st.phase === 'penaltyReveal' && !late && st.d.news.some(function (n) { return n.kind === 'dubbel' || n.fx.length > 1; })) { e = $('over'); e.className = 'open boem'; e.innerHTML = '<div class="boemt">DUBBELE<br>DOSIS!</div>'; later(1900, function () { e.className = ''; overlay(); }); }
      if (st.phase === 'lobby') lastMain = $('main').innerHTML && lobby();
    } else if (st.phase === 'lobby') { h = lobby(); if (h !== lastMain) { lastMain = h; $('main').innerHTML = h; } }
    if (st.phase === 'lobby') { var joined = false; if (known) for (i = 0; i < st.players.length; i++) if (!known[st.players[i].id]) joined = true; known = {}; st.players.forEach(function (p) { known[p.id] = 1; }); if (joined) play('join'); }
    e = document.querySelectorAll('.sp'); for (i = 0; i < e.length; i++) { var p = P(e[i].getAttribute('data-p')); e[i].className = 'sp' + (p.online === false ? ' off' : ''); if (st.phase !== 'reveal') e[i].querySelector('.tick').style.display = p.done ? 'block' : 'none'; }
    if ($('dn')) $('dn').textContent = doneN() + ' hebben gekozen';
    if (st.sound === false) SFX.music(false); foot(); overlay(); music(); tick();
  }
  function sfx(late) {
    if (late) return; var p = st.phase, d = st.d;
    if (p === 'intro') play('start'); if (p === 'category' || p === 'vote' || p === 'wager' || p === 'memory') play('category'); if (p === 'question') play('question'); if (p === 'penalty') play('penalty'); if (p === 'scoreboard') play('board'); if (p === 'finaleIntro') play('finale'); if (p === 'tree') later(900, function () { play('climb'); });
    if (p === 'reveal') { var any = false; for (var k in d.res) if (d.res[k].ok) any = true; play(any ? 'reveal' : 'bad'); }
    if (p === 'penaltyReveal') play(d.news.some(function (n) { return n.fx.length > 1; }) ? 'dubbel' : d.news.some(function (n) { return n.kind === 'karma'; }) ? 'karma' : 'penalty');
  }
  var ring = 0;
  function tick() {
    var ck = $('ck'); if (!ck || !st || !st.endsAt) return; var l = KK.left(st), s = Math.ceil(l / 1000); if (!ring) ring = st.endsAt - st.startedAt;
    $('ring').setAttribute('stroke-dashoffset', String(276.5 * (1 - Math.min(1, l / ring)))); if (s !== secShown) { if (secShown >= 0 && st.phase === 'question' && !st.paused && s > 0) play(s <= 5 ? 'last' : s <= 10 ? 'tick' : ''); secShown = s; $('sec').textContent = s; ck.className = 'clock' + (s <= 5 ? ' hot' : ''); $('ring').setAttribute('stroke', s <= 5 ? '#ff5468' : '#4fdc8a'); }
  }
  setInterval(tick, 200);

  if (compat) body.className += ' compat'; snow(); setTimeout(measure, 1500);
  var s = KK.connect({ onconnect: onconnect });
  s.on('state', function (x) { st = x; code = x.code; draw(); });
  s.on('react', function (x) { if (compat || !st) return; var f = $('fly'), d = document.createElement('div'); if (f.childNodes.length > 25) return; d.className = 'fl'; d.style.left = 6 + Math.random() * 82 + '%'; d.innerHTML = esc(x.e) + av(P(x.id).avatar); f.appendChild(d); setTimeout(function () { f.removeChild(d); }, 3300); });
  s.on('gone', function (r) { code = ''; saved = {}; KK.store.set('tv', null); try { history.replaceState(null, '', location.pathname); } catch (e) { /* oud */ } start(r.reason); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && wake) awake(); music(); });
})();
