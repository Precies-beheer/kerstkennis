/* Telefoon: speler én host. */
(function () {
  var KK = window.KK, $ = KK.$, esc = KK.esc, num = KK.num, SFX = window.SFX, Straf = window.Straf;
  var hostPage = /\/host\/?$/.test(location.pathname), st = null, sess = KK.store.get('sess') || {}, ui = {}, lastNo = -1, lastHtml = '', lastTop = '', lastPanel = '', view = 'laden', join = { name: KK.store.get('naam') || '', avatar: '', taken: [] };
  var snd = KK.store.get('geluid') === true, wake = null, LET = ['A', 'B', 'C', 'D'], RE = ['🎉', '😂', '😱', '👏', '😭', '😈'];
  var urlCode = KK.param('code').toUpperCase(), pairKey = KK.param('k');
  if (urlCode && sess.code && sess.code !== urlCode) sess = {};

  function save() { KK.store.set('sess', sess); }
  function toast(t) { var e = $('toast'); e.textContent = t; e.className = 'open'; clearTimeout(toast.t); toast.t = setTimeout(function () { e.className = ''; }, 3500); }
  function send(ev, a, cb) {
    if (!KK.socket.connected) { toast('Even geen verbinding. Probeer het zo nog eens.'); if (cb) cb({ error: 'geen verbinding' }); return; }
    KK.socket.emit(ev, a || {}, function (r) { if (r && r.error) toast(r.error); if (cb) cb(r || {}); });
  }
  function host(cmd, args) { send('host', { cmd: cmd, args: args }); }
  function me() { return st && st.me ? KK.find(st.players, st.me) : null; }
  function set(html, force) { if (html === lastHtml && !force) return; lastHtml = html; $('app').innerHTML = '<div class="fill">' + html + '</div>'; }
  function buzz(p) { if (snd && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* niet erg */ } }
  function sound(n) { if (snd) SFX.play(n); }
  function noSleep() {
    try { if (navigator.wakeLock && window.isSecureContext) { navigator.wakeLock.request('screen').then(function () {}, function () {}); return; } if (!wake && window.NoSleep) wake = new window.NoSleep(); if (wake && !wake.isEnabled) { var p = wake.enable(); if (p && p['catch']) p['catch'](function () {}); } } catch (e) { /* niet erg */ }
  }

  // ---- verbinden ----
  function onconnect() {
    if (pairKey) return KK.socket.emit('host:claim', { code: urlCode, k: pairKey }, function (r) {
      pairKey = ''; try { history.replaceState(null, '', KK.base + '/host?code=' + urlCode); } catch (e) { /* oud */ }
      if (r.ok) { sess = { code: r.code, host: r.token, player: sess.code === r.code ? sess.player : null }; save(); if (sess.player) resume(); else startJoin(); }
      else if (sess.host) resume(); else { toast(r.error); screen('begin'); }
    });
    if (sess.code) resume(); else if (urlCode) peek(urlCode); else screen('begin');
  }
  function resume() {
    KK.socket.emit('resume', { code: sess.code, host: sess.host, player: sess.player }, function (r) {
      if (r.ok) { if (r.playing || sess.solo) { view = 'spel'; draw(true); } else startJoin(); return; }
      var c = sess.code; if (r.gone) { sess = {}; save(); st = null; view = ''; if (urlCode && urlCode !== c) peek(urlCode); else { toast('Dat spel is afgelopen.'); screen('begin'); } } else { sess = {}; save(); peek(c); }
    });
  }
  function peek(c) { KK.socket.emit('peek', { code: c }, function (r) { if (r.error) { toast(r.error); screen('begin'); return; } sess.code = r.code; join.taken = r.taken; screen('naam'); }); }
  function startJoin() { KK.socket.emit('peek', { code: sess.code }, function (r) { join.taken = r.taken || []; screen('naam'); }); }
  function screen(v) { view = v; lastNo = -1; draw(true); }

  // ---- schermen buiten het spel ----
  function begin() {
    var L = '<div class="logo" style="margin-top:4vh"><span>Kerst</span><b>Kennis</b><i>De Grote Familiequiz</i></div>';
    if (hostPage) L += '<div class="card"><h3>Spel organiseren</h3><p><b>Zonder tv:</b> maak hier een nieuw spel. Iedereen speelt op zijn eigen telefoon.</p><p class="small"><b>Met tv:</b> open het tv-scherm op de televisie en scan daar de host-QR-code.</p><button class="btn red big" data-a="maak">Nieuw spel maken</button></div>';
    return L + '<div class="card"><label for="cd">Meedoen? Vul de spelcode in</label><input class="code" id="cd" maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="CODE" value="' + esc(ui.code || '') + '"><button class="btn gold big" data-a="code">Verder</button></div>';
  }
  function naam() {
    var h = '<div class="title">' + (sess.host ? 'Jij bent de host! Speel je ook mee?' : 'Wie ben jij?') + '</div><input class="name" id="nm" maxlength="14" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Jouw naam" value="' + esc(join.name) + '"><div class="avgrid">', i, a;
    for (i = 0; i < KK.avatars.length; i++) { a = KK.avatars[i]; h += '<button data-a="av" data-v="' + a + '" aria-label="' + window.avatarName(a) + '"' + (KK.has(join.taken, a) ? ' disabled' : '') + (join.avatar === a ? ' class="sel"' : '') + '>' + window.avatarSvg(a) + '</button>'; }
    h += '</div><button class="btn gold big" data-a="mee">' + (join.avatar ? 'Meedoen als ' + window.avatarName(join.avatar) : 'Kies een figuur') + '</button>';
    if (sess.host) h += '<button class="btn ghost" data-a="solo">Ik wil alleen bedienen</button>';
    return h + '<p class="small center" style="margin:6px 0">Tip: zet automatisch vergrendelen op je telefoon tijdelijk uit of op 5 minuten.</p>';
  }

  // ---- spel ----
  function bar() { return '<div class="tbar" id="tb"><i></i></div>'; }
  function waitTxt() { var n = 0, t = 0; st.players.forEach(function (p) { if (p.online) { t++; if (p.done) n++; } }); return n + ' van ' + t + ' klaar'; }
  function react() { return '<div class="react">' + RE.map(function (e) { return '<button data-a="react" data-v="' + e + '">' + e + '</button>'; }).join('') + '</div>'; }
  function wait(ic, t, s) { return '<div class="center"><div class="emo">' + ic + '</div><div class="title">' + t + '</div>' + (s ? '<p>' + s + '</p>' : '') + '</div>'; }

  function lobby() {
    var m = me(), h = '';
    if (st.host) h += hostLobby();
    else h += '<div class="center">' + (m ? '<div style="width:46%;margin:0 auto 10px" class="pop">' + window.avatarSvg(m.avatar) + '</div><div class="title">Hoi ' + esc(m.name) + '!</div><p>Je doet mee.' + (st.tv ? ' Kijk op de televisie.' : '') + '<br>De host start het spel zodra iedereen er is.</p>' : '') + '</div>';
    if (!st.host) h += '<div class="card"><h3>Al binnen: ' + st.players.length + '</h3>' + st.players.map(function (p) { return '<div class="row' + (p.id === st.me ? ' me' : '') + '"><div class="av">' + window.avatarSvg(p.avatar) + '</div><div class="n">' + esc(p.name) + '</div></div>'; }).join('') + '</div>' + react() + '<button class="btn ghost" style="margin-top:14px" data-a="weg">' + (ui.sure === 'weg' ? 'Tik nog een keer om te stoppen' : 'Spel verlaten') + '</button>';
    return h;
  }
  function seg(key, opts, cur) { return '<div class="seg">' + opts.map(function (o) { return '<button data-a="set" data-k="' + key + '" data-v="' + esc(JSON.stringify(o[0])) + '"' + (o[0] === cur ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>'; }
  function S(t, x) { return '<div class="set"><div>' + t + '</div>' + x + '</div>'; }
  var JA = [[true, 'Aan'], [false, 'Uit']];
  function people() {
    var g = st.host;
    return st.players.map(function (p) {
      return '<div class="row' + (p.online ? '' : ' off') + '"><div class="av">' + window.avatarSvg(p.avatar) + '</div><div class="n">' + esc(p.name) + (p.online ? '' : ' <span class="small">(even weg)</span>') + '</div>' + (p.bot || p.id === st.me ? '' : '<button data-a="relink" data-v="' + p.id + '">' + (KK.has(g.relink, p.id) ? 'Mag opnieuw ✓' : 'Ander toestel') + '</button>') + '<button data-a="kick" data-v="' + p.id + '">' + (ui.sure === 'kick' + p.id ? 'Zeker?' : '✕') + '</button></div>';
    }).join('');
  }
  /* zonder tv nodigt de host de spelers uit vanaf de telefoon */
  function invite() {
    var u = ui.inv && ui.inv.code === st.code ? ui.inv.urls : null;
    if (!u) { if (!ui.invBusy) { ui.invBusy = true; KK.socket.emit('urls', {}, function (r) { ui.invBusy = false; if (r.ok) { ui.inv = r; draw(); } }); } return ''; }
    return '<div class="qrbox" style="margin-top:8px">' + u.playQr + '</div><p style="margin:0 0 10px">Laat iedereen deze code scannen,<br>of ga naar <b>' + esc(u.short) + '</b></p><a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('Doe mee met KerstKennis! ' + u.play) + '">Uitnodiging delen via WhatsApp</a><button class="btn ghost" data-a="snd">' + (snd ? '🔔 Geluid op deze telefoon staat aan' : '🔕 Zet geluid op deze telefoon aan') + '</button><div class="small">Je speelt zonder tv. Toch een tv? Open daar /tv en vul de spelcode in.</div>';
  }
  function hostLobby() {
    var s = st.host.settings, bots = st.players.filter(function (p) { return p.bot; }).length;
    var h = '<div class="card" style="text-align:center"><div class="small">Spelcode</div><div style="font-size:44px;font-weight:900;letter-spacing:8px;color:#ffd25e;line-height:1.1">' + st.code + '</div>' + (st.tv ? '<div class="small">✓ Tv-scherm verbonden</div>' : invite()) + '</div>';
    h += '<button class="btn green big" data-a="start"' + (st.players.length < 2 ? ' disabled' : '') + '>▶ Start het spel (' + st.players.length + ')</button>';
    if (!st.me) h += '<button class="btn gold" data-a="ookmee">Zelf ook meespelen</button>';
    h += '<div class="card"><h3>Spelers</h3>' + (people() || '<p>Nog niemand. Laat iedereen de QR-code ' + (st.tv ? 'op de tv' : 'hierboven') + ' scannen.</p>') + '<div class="pair" style="margin-top:10px"><button class="btn ghost" data-a="bot">🤖 Bot erbij</button>' + (bots ? '<button class="btn ghost" data-a="nobots">Alle bots weg</button>' : '<button class="btn ghost" data-a="bot5">🤖 Vijf bots</button>') + '</div></div>';
    h += '<div class="card"><h3>Instellingen</h3>' + S('Lengte (ongeveer ' + st.host.estimate + ' minuten)', seg('length', [['kort', 'Kort<br>10'], ['normaal', 'Normaal<br>20'], ['lang', 'Lang<br>35'], ['marathon', 'Marathon<br>50']], s.length)) + S('Tijd per vraag', seg('time', [[15, '15 s'], [20, '20 s'], [25, '25 s'], [30, '30 s']], s.time)) + S('Moeilijkheid', seg('difficulty', [['makkelijk', 'Makkelijk'], ['gemengd', 'Gemengd'], ['moeilijk', 'Moeilijk']], s.difficulty)) + S('Straffen', seg('penalties', JA, s.penalties)) + (s.penalties ? S('Hoe vaak straffen', seg('penFreq', [['weinig', 'Af en toe'], ['normaal', 'Normaal'], ['veel', 'Heel vaak']], s.penFreq)) : '') + (ui.more ? '' : '<button class="btn ghost" data-a="more">Meer instellingen</button>');
    if (ui.more) {
      h += (st.tv ? S('Geluid op tv', seg('sound', JA, s.sound)) : '') + S('Kerstmuziek', seg('music', JA, s.music)) + S('Doorgaan naar de volgende vraag', seg('auto', [[true, 'Automatisch'], [false, 'Zelf tikken']], s.auto)) + S('Speciale rondes', seg('specials', JA, s.specials)) + S('Kerstboomfinale', seg('finale', JA, s.finale)) + S('Sneltest (alles versneld, om te proberen)', seg('fast', JA, s.fast));
      h += S('Categorieën (groen doet mee)', '<div class="seg">' + st.host.categories.map(function (c, i) { return '<button class="cat' + (KK.has(s.excluded, c) ? '' : ' on') + '" data-a="cat" data-v="' + i + '">' + esc(c) + '</button>'; }).join('') + '</div>');
    }
    return h + '</div>' + pairBox();
  }
  function pairBox() { return '<div class="card"><h3>Extra bedieningstoestel</h3>' + (ui.pair ? '<div class="qrbox">' + ui.pair.qr + '</div><p class="small">Scan deze code één keer met het andere toestel. <a href="' + esc(ui.pair.url) + '" target="_blank" rel="noopener">Of open hem in een nieuw venster</a>.</p>' : '<button class="btn ghost" data-a="pair">Toon host-QR-code</button>') + '</div>'; }

  function vote() {
    var d = st.d; if (d.mine !== null) return bar() + wait('🗳️', 'Gestemd op ' + esc(d.cats[d.mine]), waitTxt());
    return bar() + '<div class="title">Kies de volgende categorie</div>' + d.cats.map(function (c, i) { return '<button class="ans a' + i + '" style="flex:0 0 auto;min-height:74px" data-a="vote" data-v="' + i + '"><div class="in">' + KK.shape(i) + '<div class="txt">' + esc(c) + '</div></div></button>'; }).join('');
  }
  function category() {
    var k = KK.KINDS[st.kind], g = st.kind !== 'geheugen'; return '<div class="center pop"><div class="emo">' + (k ? k[1] : '🎄') + '</div>' + (k ? '<div class="title" style="color:#ffd25e">' + k[0] + '</div><p>' + k[2] + '</p>' : '') + (g ? '<div class="title">' + esc(st.d.cat) + '</div>' : '') + '</div>';
  }
  function penalty() {
    var d = st.d, o = d.offer, p, card, h, need, ids;
    if (!st.me) return wait('😈', 'Straffen uitdelen', waitTxt());
    if (!o) return bar() + wait('😇', 'Vanaf de volgende keer mag jij ook straffen uitdelen');
    if (d.pick) { p = d.pick; return bar() + wait(p.card ? KK.pw(p.card).icon : '😇', p.card === null ? 'Lief zijn mag ook!' : p.target ? KK.pw(p.card).name + ' voor ' + esc((KK.find(st.players, p.target) || {}).name || '') : KK.pw(p.card).name + ' staat klaar!', waitTxt()); }
    card = ui.card; h = bar();
    function kaart(id, act, sel) { var x = KK.pw(id); return '<button class="pw' + (id === 'dubbel' || id === 'karma' ? ' rare' : id === 'schild' ? ' def' : '') + (sel ? ' sel' : '') + '" data-a="' + act + '" data-v="' + id + '"><div class="ic">' + x.icon + '</div><div><b>' + x.name + '</b><span>' + x.desc + '</span></div></button>'; }
    if (!card) return h + '<div class="title">Kies je power-up</div>' + o.cards.map(function (c) { return kaart(c, 'card'); }).join('') + '<button class="btn ghost" data-a="lief">Sla over, ik ben lief</button>';
    need = card === 'dubbel' ? 2 : 1;
    if (need === 2 && (ui.two || []).length < 2) return h + '<div class="title">💥 Dubbele dosis! Kies er twee</div>' + o.extra.map(function (c) { return kaart(c, 'two', KK.has(ui.two, c)); }).join('') + '<button class="btn ghost" data-a="terug">Terug</button>';
    ids = st.players.filter(function (x) { return x.id !== st.me; });
    h += '<div class="title">' + KK.pw(card).icon + ' Wie krijgt ' + (need === 2 ? 'de dubbele dosis' : KK.pw(card).name.toLowerCase()) + '?</div><div class="targets">' + ids.map(function (x) {
      var safe = KK.has(d.safe, x.id), full = KK.has(d.full, x.id) || (need === 2 && KK.has(d.half, x.id));
      return '<button data-a="target" data-v="' + x.id + '"' + (full ? ' disabled' : '') + '>' + window.avatarSvg(x.avatar) + esc(x.name) + '<small>' + (safe ? 'komt even bij' : full ? 'heeft genoeg' : x.rank === 1 && st.qNo > 1 ? '👑 koploper' : '&nbsp;') + '</small></button>';
    }).join('') + '</div><button class="btn ghost" style="margin-top:10px" data-a="terug">Andere kaart</button>'; return h;
  }
  function pname(id) { return esc((KK.find(st.players, id) || {}).name || '?'); }
  function news() {
    if (st.tv) return ''; return '<div class="card" style="margin-top:14px"><h3>De straffen zijn verdeeld</h3>' + st.d.news.map(function (n) { return '<div class="row' + (n.to === st.me || n.from === st.me ? ' me' : '') + '"><div style="font-size:26px;margin-right:10px">' + (n.kind === 'schild' ? '🛡️' : n.kind === 'karma' ? '🔁' : n.fx.map(function (x) { return KK.pw(x).icon; }).join('')) + '</div><div class="n">' + esc(n.text) + '</div></div>'; }).join('') + '</div>';
  }
  function penaltyReveal() {
    var f = st.d.fx || [], sh = st.d.shield, mine = st.me ? st.d.news.filter(function (n) { return n.to === st.me && (n.kind === 'raak' || n.kind === 'dubbel') || n.from === st.me && n.kind === 'karma'; }) : [];
    if (f.length) return '<div class="center pop"><div class="emo">' + f.map(function (x) { return KK.pw(x).icon; }).join(' ') + '</div><div class="title">' + (f.length > 1 ? 'Au! Twee straffen voor jou!' : 'Oei! Jij krijgt ' + KK.pw(f[0]).name.toLowerCase() + '!') + '</div>' + mine.map(function (n) { return '<p>' + esc(n.text) + '</p>'; }).join('') + '<p class="small">' + f.map(function (x) { return KK.pw(x).desc; }).join('. ') + '.</p></div>' + news();
    if (sh === 'schild' || sh === 'karma') return wait(KK.pw(sh).icon, KK.pw(sh).name + ' beschermt je!', 'Lekker rustig antwoorden.') + news();
    return (st.me ? wait('😅', 'Jij ontsnapt deze keer!', st.tv ? 'Kijk op de tv wie de klos is.' : '') : '') + news();
  }
  function wager() {
    var d = st.d; if (!st.me) return wait('🎲', 'Alles of niets', waitTxt());
    if (d.mine !== null) return bar() + wait('🎲', d.mine ? num(d.mine) + ' punten ingezet' : 'Jij speelt op zeker', waitTxt());
    return bar() + '<div class="title">Hoeveel zet je in?</div><p style="text-align:center;margin:0 0 12px">Onderwerp: <b>' + esc(d.cat) + '</b>.<br>Goed: inzet erbij. Fout: inzet kwijt.</p>' + [[0, 'Niets', 'Op zeker spelen'], [10, 'Een beetje', ''], [25, 'Flink wat', ''], [50, 'De helft!', '']].map(function (x, i) { return '<button class="ans low a' + [3, 1, 2, 0][i] + '" style="flex:0 0 auto;min-height:70px" data-a="wager" data-v="' + x[0] + '"><div class="in"><div class="txt">' + x[1] + '</div><b>' + (x[0] ? num(Math.round(d.score * x[0] / 1000) * 10) : x[2]) + '</b></div></button>'; }).join('');
  }
  function question() {
    var d = st.d, h = bar() + '<div class="qhead"><span>' + (st.fin ? 'Finale ' + st.fin.no + '/' + st.fin.max : 'Vraag ' + st.qNo + '/' + st.qTotal) + '</span><span id="sec"></span></div><div class="q">' + esc(d.q) + '</div>';
    var play = !!st.me;
    if (d.type === 'schatten') return h + (play ? '<div id="ab"><div class="disp" id="disp"></div><div class="keypad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, 'OK'].map(function (k) { return '<button data-a="key" data-v="' + k + '"' + (k === 'OK' ? ' class="ok"' : '') + '>' + k + '</button>'; }).join('') + '</div></div>' : '') + '<div class="locked" id="lk"></div>';
    if (d.type === 'volgorde') return h + '<div class="answers" id="ab">' + d.opts.map(function (o, i) { return '<button class="ans a' + i + '" data-a="ord" data-v="' + i + '"' + (play ? '' : ' disabled') + '><div class="in"><div class="badge"></div><div class="txt">' + esc(o) + '</div></div></button>'; }).join('') + '</div><div class="locked" id="lk"></div>';
    return h + '<div class="answers' + (d.opts.length === 2 ? ' two' : '') + '" id="ab">' + d.opts.map(function (o, i) { return '<button class="ans a' + (d.opts.length === 2 ? [3, 0][i] : i) + '" data-a="ans" data-v="' + i + '"' + (play ? '' : ' disabled') + '><div class="in">' + KK.shape(i) + '<div class="let">' + LET[i] + '</div><div class="txt">' + esc(o) + '</div></div></button>'; }).join('') + '</div><div class="locked" id="lk"></div>';
  }
  /* tijdens een vraag wordt niets opnieuw opgebouwd, anders zouden straffen verdwijnen */
  function patchQuestion() {
    var d = st.d, ab = $('ab'), lk = $('lk'), b, i, m = ui.sent !== undefined ? ui.sent : d.mine; if (!lk) return;
    var done = m !== null && m !== undefined;
    if (ab && done) {
      Straf.stop(); b = ab.querySelectorAll('.ans');
      for (i = 0; i < b.length; i++) { b[i].disabled = true; if (d.type === 'volgorde') { b[i].querySelector('.badge').textContent = m.indexOf(i) + 1; b[i].className = 'ans sel a' + i; } else b[i].className = b[i].className.replace(/ (sel|dim)/g, '') + (i === m ? ' sel' : ' dim'); }
      if (d.type === 'schatten') { $('disp').innerHTML = esc(KK.show(m, d)); b = ab.querySelector('.keypad'); if (b) b.style.display = 'none'; }
    } else if (d.type === 'schatten' && $('disp')) $('disp').innerHTML = ui.val ? esc(KK.show(+ui.val, { year: d.year })) + (d.unit && !d.year ? ' <small>' + esc(d.unit) + '</small>' : '') : '<small style="opacity:.6">' + (d.year ? 'Welk jaar?' : 'Typ een getal') + '</small>';
    else if (d.type === 'volgorde' && ab) { b = ab.querySelectorAll('.ans'); for (i = 0; i < b.length; i++) { var k = (ui.ord || []).indexOf(i); b[i].querySelector('.badge').textContent = k >= 0 ? k + 1 : ''; b[i].className = 'ans a' + i + (k >= 0 ? ' sel' : ''); } }
    lk.innerHTML = done ? '✓ Antwoord binnen! ' + waitTxt() : !st.me ? waitTxt() : d.type === 'volgorde' ? ((ui.ord || []).length === 4 ? '<button class="btn green big" data-a="ordok">Zo staat het goed!</button>' : 'Tik ze aan op volgorde') : '';
  }
  function reveal() {
    var d = st.d, r = st.me ? d.res[st.me] : null, m = me(), h = '', a;
    a = d.type === 'volgorde' ? '<ol style="margin:6px 0 0;padding-left:26px">' + d.answer.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '<b style="font-size:23px;color:#ffd25e">' + esc(d.type === 'schatten' ? KK.show(d.answer, d) : d.answer) + '</b>';
    if (r) {
      var t = r.ok ? (d.type === 'schatten' ? 'Het dichtst bij!' : ['Goed zo!', 'Helemaal goed!', 'Knap hoor!', 'Hatsikidee!'][st.no % 4]) : r.txt === null ? 'Geen antwoord' : r.part ? r.part + ' van de 4 goed' : d.type === 'schatten' && r.pts > 0 ? 'Aardig in de buurt!' : ['Helaas!', 'Net niet!', 'Volgende keer beter!', 'Jammer joh!'][st.no % 4];
      h += '<div class="res pop ' + (r.ok || r.pts > 0 ? 'ok' : 'no') + '"><div class="big"><b>' + (r.ok ? '🎉 ' : '') + t + '</b></div>' + (st.fin ? (r.ok ? '<div class="pts">' + (d.fastest === st.me ? '+3' : '+2') + ' 🎄</div>' + (d.fastest === st.me ? 'Snelste goede antwoord!' : 'Verdiepingen omhoog') : '') : '<div class="pts">' + (r.pts > 0 ? '+' : r.pts < 0 ? '-' : '') + num(Math.abs(r.pts)) + '</div>' + (m && m.streak > 1 ? '🔥 ' + m.streak + ' op rij goed' : '')) + (d.type === 'schatten' && r.txt !== null ? '<div>Jouw gok: ' + esc(KK.show(+r.txt, d)) + '</div>' : '') + '</div>';
    }
    return h + '<div class="fact"><div class="small">Het juiste antwoord' + (d.type === 'volgorde' ? ' (van boven naar beneden)' : '') + '</div>' + a + '</div>' + who() + '<div class="fact">💡 ' + esc(d.fact) + '</div>' + next() + react();
  }
  function who() {
    if (st.tv) return ''; var d = st.d, l = st.players.filter(function (p) { return d.res[p.id]; }), h = '';
    if (d.quip) h += '<div style="color:#ffe08a;font-weight:800">' + esc(d.quip) + '</div>';
    if (d.type === 'schatten') { l = l.filter(function (p) { return d.res[p.id].txt !== null; }).sort(function (a, b) { return Math.abs(d.res[a.id].txt - d.answer) - Math.abs(d.res[b.id].txt - d.answer); }); h += l.slice(0, 5).map(function (p, i) { return '<div>' + (i + 1) + '. ' + esc(p.name) + ': <b>' + esc(KK.show(+d.res[p.id].txt, d)) + '</b></div>'; }).join(''); }
    else { l = l.filter(function (p) { return d.res[p.id].ok; }).sort(function (a, b) { return d.res[a.id].ms - d.res[b.id].ms; }); if (l.length) h += '<div><b>Goed (' + l.length + '):</b> ' + l.map(function (p) { return (p.id === d.fastest ? '⚡' : '') + esc(p.name); }).join(', ') + '</div>'; }
    return h ? '<div class="fact">' + h + '</div>' : '';
  }
  function next() { return st.host && st.waiting ? '<button class="btn gold big" data-a="next">Volgende ▶</button>' : ''; }
  function board() { var r = st.players.slice().sort(function (a, b) { return a.rank - b.rank; }); return '<div class="title">Tussenstand</div>' + next() + r.map(function (p) { return '<div class="row' + (p.id === st.me ? ' me' : '') + '"><div class="p">' + p.rank + '</div><div class="av">' + window.avatarSvg(p.avatar) + '</div><div class="n">' + esc(p.name) + '</div>' + num(p.score) + '</div>'; }).join('') + react(); }
  function levels(l) { var h = '<div class="lvl">', i; for (i = 1; i <= st.fin.top; i++) h += '<i class="' + (i <= l ? 'on' : '') + (i === st.fin.top ? ' top' : '') + '"></i>'; return h + '</div>'; }
  function climbers() {
    if (st.tv) return ''; return '<div class="card" style="margin-top:12px"><h3>🎄 Wie zit waar in de boom?</h3>' + st.players.slice().sort(function (a, b) { return (b.id === st.fin.winner) - (a.id === st.fin.winner) || b.level - a.level || a.rank - b.rank; }).map(function (p) { return '<div class="row' + (p.id === st.me ? ' me' : '') + '"><div class="av">' + window.avatarSvg(p.avatar) + '</div><div class="n">' + esc(p.name) + '<div class="lift"><i style="width:' + p.level / st.fin.top * 100 + '%"></i></div></div><div class="p" style="width:auto;margin:0 0 0 10px">' + (p.id === st.fin.winner ? '🌟' : p.level + '/' + st.fin.top) + '</div></div>'; }).join('') + '</div>';
  }
  function tree() { var m = me(), mv = m && st.d.moves[m.id]; if (!m) return wait('🎄', st.fin.winner ? pname(st.fin.winner) + ' heeft de kerstster!' : 'Wie klimt het hoogst?') + next() + climbers(); return '<div class="center"><div style="width:38%;margin:0 auto" class="pop">' + window.avatarSvg(m.avatar) + '</div><div class="title">' + (st.fin.winner === m.id ? 'JE HEBT DE KERSTSTER! 🌟' : 'Verdieping ' + m.level + ' van ' + st.fin.top) + '</div>' + levels(m.level) + '<p>' + (st.fin.winner && st.fin.winner !== m.id ? esc((KK.find(st.players, st.fin.winner) || {}).name || '') + ' is als eerste boven!' : mv && mv.to > mv.from ? mv.to - mv.from + ' verdiepingen omhoog!' : 'Je blijft even zitten waar je zit.') + '</p></div>' + next() + climbers() + react(); }
  function podium() {
    var i = -1, f = st.d.final, a, m = me(); f.forEach(function (x, k) { if (x.id === st.me) i = k; }); a = st.d.awards.filter(function (x) { return x.id === st.me; })[0];
    var h = st.host ? '<button class="btn gold big" data-a="again">🔁 Nog een spel met deze spelers</button>' : '';
    if (m && i >= 0) h += '<div class="center"><div style="width:42%;margin:0 auto 8px" class="pop">' + window.avatarSvg(m.avatar) + '</div><div class="title">' + (i === 0 ? '👑 Jij hebt gewonnen!' : 'Je bent ' + (i + 1) + 'e geworden!') + '</div><p>' + num(m.score) + ' punten</p>' + (a ? '<div class="card"><div class="emo">' + a.icon + '</div><div class="big"><b>' + esc(a.title) + '</b></div>' + esc(a.why) + '</div>' : '') + '</div>';
    else h += wait('🏆', 'Het spel is afgelopen');
    return h + '<div class="card"><h3>Einduitslag</h3>' + f.map(function (x, k) { var p = KK.find(st.players, x.id); return p ? '<div class="row' + (x.id === st.me ? ' me' : '') + '"><div class="p">' + (k + 1) + '</div><div class="av">' + window.avatarSvg(p.avatar) + '</div><div class="n">' + esc(p.name) + '</div>' + num(x.score) + '</div>' : ''; }).join('') + '</div>' + (st.tv ? '' : '<div class="card"><h3>De prijzen</h3>' + st.d.awards.map(function (x) { return '<div class="row' + (x.id === st.me ? ' me' : '') + '"><div style="font-size:28px;margin-right:10px">' + x.icon + '</div><div class="n">' + pname(x.id) + ': ' + esc(x.title) + '<div class="small" style="font-weight:400">' + esc(x.why) + '</div></div></div>'; }).join('') + '</div>') + react();
  }
  var DRAW = { lobby: lobby, vote: vote, category: category, penalty: penalty, penaltyReveal: penaltyReveal, wager: wager, question: question, reveal: reveal, scoreboard: board, tree: tree, podium: podium,
    intro: function () { return wait('🎬', 'Daar gaan we!', 'Goed = 1.000 punten. Snel zijn geeft een klein beetje extra. Om de paar vragen mag je elkaar dwarszitten!'); },
    memory: function () { return bar() + '<div class="center"><div class="title">Onthoud deze reeks!</div><div class="seq">' + st.d.seq.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div></div>'; },
    finaleIntro: function () { var m = me(); return '<div class="center"><div class="emo">🎄</div><div class="title">De grote finale!</div><p>Klim naar de kerstster. Goed is twee verdiepingen omhoog, de snelste krijgt er een extra.</p>' + (m ? '<div class="title">Jij start op verdieping ' + m.level + '</div>' + levels(m.level) : '') + '</div>' + climbers(); } };

  function topbar() {
    if (view !== 'spel' || !st) { if (lastTop) { $('top').innerHTML = lastTop = ''; } return; }
    var m = me(), h = (m ? window.avatarSvg(m.avatar) : '') + '<div class="who">' + (m ? esc(m.name) : 'Host') + '<small>' + (m && st.phase !== 'lobby' ? num(m.score) + ' punten · plek ' + m.rank : 'Spelcode ' + st.code) + '</small></div><button data-a="snd" aria-label="Geluid en trillen">' + (snd ? '🔔' : '🔕') + '</button>' + (st.host && st.phase !== 'lobby' ? '<button class="gear" data-a="panel">Host</button>' : '');
    if (h !== lastTop) { lastTop = h; $('top').innerHTML = h; }
  }
  function panel() {
    var e = $('panel'); if (!ui.panel || !st || !st.host) { if (e.className) { e.className = ''; lastPanel = ''; } return; }
    var s = st.host.settings, run = st.phase !== 'lobby' && st.phase !== 'podium';
    var h = '<div><button class="btn gold big" data-a="panel">← Terug naar het spel</button>';
    if (run) h += '<div class="pair">' + (st.paused ? '<button class="btn green big" data-a="h" data-v="resume">▶ Hervat</button>' : '<button class="btn big" data-a="h" data-v="pause">⏸ Pauze</button>') + '<button class="btn big" data-a="h" data-v="next">Volgende ▶</button></div><div class="pair"><button class="btn ghost" data-a="h" data-v="skip">Vraag overslaan</button>' + (st.fin ? '' : '<button class="btn ghost" data-a="h" data-v="board">Toon tussenstand</button>') + '</div><div class="pair">' + (st.fin ? '' : '<button class="btn ghost" data-a="h" data-v="finale">' + (st.host.goFinale ? 'Finale komt eraan ✓' : 'Nu naar de finale') + '</button>') + '<button class="btn red" data-a="end">' + (ui.sure === 'end' ? 'Zeker weten? Tik nog eens' : 'Spel beëindigen') + '</button></div>';
    else h += '<button class="btn green big" data-a="again">Nieuw spel met deze spelers</button>';
    h += '<div class="card">' + S('Straffen', seg('penalties', JA, s.penalties)) + S('Hoe vaak straffen', seg('penFreq', [['weinig', 'Af en toe'], ['normaal', 'Normaal'], ['veel', 'Heel vaak']], s.penFreq)) + S('Tijd per vraag', seg('time', [[15, '15 s'], [20, '20 s'], [25, '25 s'], [30, '30 s']], s.time)) + (st.tv ? S('Geluid op tv', seg('sound', JA, s.sound)) : '') + S('Doorgaan', seg('auto', [[true, 'Automatisch'], [false, 'Zelf tikken']], s.auto)) + '</div><div class="card"><h3>Stand en spelers</h3>' + st.players.slice().sort(function (a, b) { return a.rank - b.rank; }).map(function (p) { return p.rank + '. ' + esc(p.name) + ': ' + num(p.score); }).join('<br>') + '<div style="height:12px"></div>' + people() + '</div>' + pairBox() + '</div>';
    if (h !== lastPanel) { var y = e.scrollTop; lastPanel = h; e.innerHTML = h; e.className = 'open'; e.scrollTop = y; }
  }
  function over() { var o = $('over'), on = view === 'spel' && st && st.paused; if (on && !o.className) { o.className = 'open'; o.innerHTML = '<div class="emo">☕</div><div class="title">Pauze</div><p>' + 'We gaan zo weer verder.</p>' + (st.host ? '<button class="btn green big" data-a="h" data-v="resume">▶ Hervat het spel</button><button class="btn ghost" data-a="panel">Host-menu</button>' : ''); } else if (!on && o.className) o.className = o.innerHTML = ''; }

  /* zonder tv klinkt het spel op de telefoon van de host */
  function stage() {
    var p = st.phase; if (st.tv || !st.host) return;
    sound({ intro: 'start', category: 'category', vote: 'category', wager: 'category', memory: 'category', question: 'question', penalty: 'penalty', scoreboard: 'board', finaleIntro: 'finale', tree: st.fin && st.fin.winner ? 'winner' : 'climb', podium: 'winner' }[p] || '');
  }
  function music() { SFX.music(!!(snd && st && st.host && !st.tv && st.music && view === 'spel' && (st.phase === 'lobby' || st.phase === 'podium') && !document.hidden)); }
  document.addEventListener('visibilitychange', function () { music(); });
  function draw(force) {
    if (view === 'begin') { topbar(); return set(begin(), force); }
    if (view === 'naam') { topbar(); return set(naam(), force); }
    if (view !== 'spel' || !st) return;
    var fresh = st.no !== lastNo; topbar(); panel(); over(); music();
    if (fresh) {
      stage(); secs = -1;
      lastNo = st.no; Straf.stop(); ui.card = null; ui.two = []; ui.val = ''; ui.ord = []; delete ui.sent; ui.sure = null; $('app').scrollTop = 0;
      if (st.phase === 'penaltyReveal' && st.d.fx && st.d.fx.length) { sound('penalty'); buzz([80, 60, 160]); }
      if (st.phase === 'reveal' && st.me && st.d.res[st.me]) { sound(st.d.res[st.me].ok ? 'good' : 'bad'); buzz(st.d.res[st.me].ok ? 60 : [30, 40, 30]); }
      if (st.phase === 'question' || st.phase === 'penalty') buzz(40);
      if (st.phase === 'podium' && st.d.final[0] && st.d.final[0].id === st.me) window.Confetti.fire(140);
    }
    if (st.phase === 'question') {
      if (fresh || force || !$('lk')) { set(question(), true); if (st.d.fx && st.d.fx.length && (st.d.mine === null || st.d.mine === undefined)) Straf.start($('ab'), st.d.fx, KK.now() - st.startedAt); }
      patchQuestion();
    } else set((DRAW[st.phase] || function () { return ''; })(), force);
    ticker();
  }
  var secs = -1;
  function ticker() {
    var tb = $('tb'); if (!tb || !st || !st.endsAt) return; var l = KK.left(st), tot = st.endsAt - st.startedAt; if (ui.tot && ui.totNo === st.no) tot = ui.tot; else { ui.tot = tot; ui.totNo = st.no; }
    tb.firstChild.style.width = Math.min(100, l / tot * 100) + '%'; tb.className = 'tbar' + (l < 5000 ? ' hot' : ''); var s = $('sec'), n = Math.ceil(l / 1000); if (s) s.textContent = n + ' s';
    if (n !== secs) { if (!st.tv && st.host && st.phase === 'question' && !st.paused && secs > 0 && n > 0 && n <= 5) sound('last'); secs = n; }
  }
  setInterval(ticker, 200);

  // ---- knoppen ----
  function sure(k, f) { if (ui.sure === k) { ui.sure = null; f(); } else { ui.sure = k; clearTimeout(sure.t); sure.t = setTimeout(function () { ui.sure = null; draw(); }, 3000); draw(); } }
  function answer(v) { if (ui.sent !== undefined) return; ui.sent = v; sound('lock'); buzz(25); patchQuestion(); send('answer', { no: st.no, v: v }, function (r) { if (r.error && st.phase === 'question') { delete ui.sent; draw(true); } }); }
  function pen(card, fx, target) { send('penalty', { card: card, fx: fx, target: target }, function (r) { if (r.error) draw(true); else buzz(30); }); }
  var ACT = {
    maak: function () { send('host:create', {}, function (r) { if (r.ok) { sess = { code: r.code, host: r.token }; save(); startJoin(); } }); },
    code: function () { var c = $('cd').value.replace(/[^a-z]/gi, '').toUpperCase(); ui.code = c; if (c.length !== 4) return toast('De spelcode heeft vier letters.'); sess = {}; peek(c); },
    av: function (v) { join.name = $('nm').value; join.avatar = v; draw(); },
    mee: function () {
      join.name = $('nm').value.trim(); if (!join.name) { toast('Vul eerst je naam in.'); return $('nm').focus(); } if (!join.avatar) return toast('Kies een figuur.'); noSleep();
      send('join', { code: sess.code, name: join.name, avatar: join.avatar }, function (r) { if (r.ok) { KK.store.set('naam', join.name); sess.player = r.token; sess.solo = false; save(); view = 'spel'; lastNo = -1; draw(true); } else if (r.taken) { join.avatar = ''; startJoin(); } });
    },
    solo: function () { noSleep(); sess.solo = true; save(); view = 'spel'; draw(true); }, ookmee: function () { sess.solo = false; startJoin(); },
    weg: function () { sure('weg', function () { send('leave', {}, function () {}); }); },
    start: function () { noSleep(); host('start'); }, bot: function () { host('bots', { n: 1 }); }, bot5: function () { host('bots', { n: 5 }); }, nobots: function () { host('nobots'); }, more: function () { ui.more = true; draw(); },
    set: function (v, b) { var a = {}; a[b.getAttribute('data-k')] = JSON.parse(v); host('settings', a); },
    cat: function (v) { var c = st.host.categories[+v], ex = st.host.settings.excluded.slice(), i = ex.indexOf(c); if (i >= 0) ex.splice(i, 1); else ex.push(c); host('settings', { excluded: ex }); },
    kick: function (v) { sure('kick' + v, function () { host('kick', { id: v }); }); }, relink: function (v) { host('relink', { id: v }); toast('Deze speler kan nu drie minuten lang met dezelfde naam op een ander toestel meedoen.'); },
    pair: function () { send('pair', {}, function (r) { if (r.ok) { ui.pair = r; draw(); } }); },
    panel: function () { ui.panel = !ui.panel; ui.pair = null; panel(); }, h: function (v) { host(v); if (v !== 'pause') { ui.panel = false; panel(); } }, next: function () { host('next'); }, end: function () { sure('end', function () { host('end'); ui.panel = false; }); }, again: function () { host('again'); ui.panel = false; },
    snd: function () { snd = !snd; KK.store.set('geluid', snd); noSleep(); if (snd) SFX.unlock(function () { SFX.play('join'); music(); }); else music(); buzz(40); topbar(); if (st && st.phase === 'lobby') draw(); },
    vote: function (v) { send('vote', { i: +v }); }, wager: function (v) { send('wager', { pct: +v }); }, react: function (v) { send('react', { e: v }); },
    card: function (v) { if (v === 'schild' || v === 'karma') pen(v); else { ui.card = v; ui.two = []; draw(); } }, lief: function () { pen(null); }, terug: function () { ui.card = null; ui.two = []; draw(); },
    two: function (v) { var i = ui.two.indexOf(v); if (i >= 0) ui.two.splice(i, 1); else ui.two.push(v); draw(); }, target: function (v) { pen(ui.card, ui.two, v); },
    ans: function (v) { if (!Straf.recent()) answer(+v); },
    key: function (v) { if (ui.sent !== undefined) return; if (v === 'OK') { if (!ui.val) return toast('Typ eerst een getal.'); return answer(+ui.val); } if (v === '⌫') ui.val = ui.val.slice(0, -1); else if (ui.val.length < 12) ui.val = (ui.val === '0' ? '' : ui.val) + v; patchQuestion(); },
    ord: function (v) { if (ui.sent !== undefined) return; v = +v; var i = ui.ord.indexOf(v); if (i >= 0) ui.ord = ui.ord.slice(0, i); else ui.ord.push(v); if (ui.ord.length === 3) for (i = 0; i < 4; i++) if (ui.ord.indexOf(i) < 0) { ui.ord.push(i); break; } patchQuestion(); }, ordok: function () { if (ui.ord.length === 4) answer(ui.ord.slice()); }
  };
  document.addEventListener('click', function (e) { var b = e.target; while (b && b !== document && !(b.getAttribute && b.getAttribute('data-a'))) b = b.parentNode; if (!b || b === document || b.disabled) return; if (snd && !SFX.on) SFX.unlock(music); var f = ACT[b.getAttribute('data-a')]; if (f) f(b.getAttribute('data-v'), b); });
  document.addEventListener('keydown', function (e) { if (e.keyCode === 13 && e.target.id === 'cd') ACT.code(); else if (e.keyCode === 13 && e.target.id === 'nm') e.target.blur(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  var s = KK.connect({ onconnect: onconnect });
  s.on('state', function (x) { st = x; if (!st.host) ui.panel = false; if (view === 'spel') draw(); });
  s.on('react', function (x) {
    if (!st || st.tv || view !== 'spel' || st.phase === 'question' || st.phase === 'penalty') return; var f = $('fly'), d = document.createElement('div'), p = KK.find(st.players, x.id); if (f.childNodes.length > 14) return;
    d.className = 'fl'; d.style.left = 6 + Math.random() * 72 + '%'; d.innerHTML = esc(x.e) + '<small>' + esc(p ? p.name : '') + '</small>'; f.appendChild(d); setTimeout(function () { f.removeChild(d); }, 2700);
  });
  s.on('kicked', function (r) { toast(r.reason); if (sess.host) { sess.player = null; save(); resume(); } else { sess = {}; save(); st = null; try { history.replaceState(null, '', KK.base + '/play'); } catch (e) { /* oud */ } urlCode = ''; Straf.stop(); $('over').className = ''; screen('begin'); } });
  s.on('gone', function (r) { toast(r.reason); sess = {}; save(); st = null; urlCode = ''; Straf.stop(); $('over').className = ''; screen('begin'); });
})();
