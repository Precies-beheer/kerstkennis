/* Gedeelde hulpmiddelen. Bewust ouderwetse JavaScript (ES5), zodat ook oudere tv-browsers het begrijpen. */
(function () {
  var KK = window.KK;
  KK.$ = function (id) { return document.getElementById(id); };
  KK.esc = function (s) { return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); };
  KK.num = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  KK.show = function (n, d) { return d && d.year ? String(n) : (Math.abs(n) >= 1000 ? KK.num(n) : String(n).replace('.', ',')) + (d && d.unit ? ' ' + d.unit : ''); };
  KK.param = function (k) { var m = new RegExp('[?&]' + k + '=([^&#]*)').exec(location.search); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; };
  KK.store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem('kk_' + k)); } catch (e) { return KK.store.mem[k] || null; } },
    set: function (k, v) { KK.store.mem[k] = v; try { if (v === null) localStorage.removeItem('kk_' + k); else localStorage.setItem('kk_' + k, JSON.stringify(v)); } catch (e) { /* privémodus */ } }, mem: {}
  };
  KK.find = function (list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; };
  KK.has = function (list, x) { return !!list && list.indexOf(x) >= 0; };
  KK.fx = window.KK.fx; KK.pw = function (id) { return KK.fx[id] || KK.powers[id] || { name: id, icon: '?', desc: '' }; };
  KK.fullscreenOk = function () { var d = document.documentElement; return !!(d.requestFullscreen || d.webkitRequestFullscreen || d.webkitRequestFullScreen || d.mozRequestFullScreen || d.msRequestFullscreen); };
  KK.fullscreen = function () {
    var d = document, e = d.documentElement, on = d.fullscreenElement || d.webkitFullscreenElement || d.mozFullScreenElement, p;
    try { if (on) p = (d.exitFullscreen || d.webkitExitFullscreen || d.mozCancelFullScreen).call(d); else p = (e.requestFullscreen || e.webkitRequestFullscreen || e.webkitRequestFullScreen || e.mozRequestFullScreen || e.msRequestFullscreen).call(e); if (p && p['catch']) p['catch'](function () {}); } catch (x) { /* niet ondersteund */ }
  };
  /* vormen voor de antwoordknoppen */
  var SH = ['<path d="M50 12L92 86H8Z"/>', '<path d="M50 6L94 50L50 94L6 50Z"/>', '<circle cx="50" cy="50" r="42"/>', '<rect x="12" y="12" width="76" height="76" rx="10"/>'];
  KK.shape = function (i) { return '<svg class="shape" viewBox="0 0 100 100" fill="#fff">' + SH[i] + '</svg>'; };
  KK.star = '<svg viewBox="0 0 100 100" class="star"><path fill="#ffd22e" stroke="#fff3b0" stroke-width="3" d="M50 4l13 30 33 3-25 22 8 33-29-18-29 18 8-33L4 37l33-3z"/></svg>';

  /* verbinding met automatisch herstel en een klok die gelijk loopt met de server */
  KK.offset = 0; var best = 1e9;
  KK.now = function () { return Date.now() + KK.offset; };
  KK.connect = function (o) {
    var s = window.io({ path: KK.base + '/socket.io', transports: ['polling', 'websocket'], reconnection: true, reconnectionDelay: 400, reconnectionDelayMax: 2500, timeout: 10000 });
    function sync(n) {
      var t = Date.now(); s.emit('time', {}, function (r) {
        if (!r || !r.now) return; var rt = Date.now() - t;
        if (rt <= best * 1.3 + 5) { if (rt < best) best = rt; KK.offset = r.now + rt / 2 - Date.now(); } if (n > 0) setTimeout(function () { sync(n - 1); }, 300);
      });
    }
    s.on('connect', function () { best = 1e9; document.body.className = document.body.className.replace(/ ?offline/g, ''); sync(4); o.onconnect(); });
    s.on('disconnect', function (why) { document.body.className += ' offline'; if (why === 'io server disconnect') s.connect(); });
    s.on('connect_error', function () { if (!/offline/.test(document.body.className)) document.body.className += ' offline'; });
    setInterval(function () { if (s.connected) sync(0); }, 20000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { if (!s.connected) s.connect(); else { best = 1e9; sync(2); } } });
    window.addEventListener('pageshow', function () { if (!s.connected) s.connect(); });
    KK.socket = s; return s;
  };
  /* resterende tijd in ms, rekening houdend met pauze */
  KK.left = function (st) { if (!st.endsAt) return 0; return Math.max(0, st.endsAt - (st.paused ? st.pausedAt : KK.now())); };
  KK.KINDS = {
    dubbel: ['Dubbele punten!', '⚡', 'Alles telt twee keer'], inzet: ['Alles of niets', '🎲', 'Zet je punten in'], waarnietwaar: ['Waar of niet waar?', '🤔', 'Snel beslissen'],
    schatten: ['Wie zit er het dichtst bij?', '🎯', 'Typ een getal'], volgorde: ['Zet ze op volgorde', '🔢', 'Tik ze in de juiste volgorde aan'], geheugen: ['Het geheugenmonster', '👾', 'Onthoud goed wat je ziet'],
    verrassing: ['De verrassingsvraag', '🎁', 'Niemand weet dit. Gokken maar!'], jong: ['Generatiestrijd: de jeugd', '🎮', 'Nu een voordeel voor de jongeren'], oud: ['Generatiestrijd: de ouderen', '📻', 'Nu een voordeel voor de ouderen'],
    stemmen: ['Jullie keuze', '🗳️', 'Gekozen door de meerderheid'], finale: ['Finalevraag', '🎄', 'Twee verdiepingen per goed antwoord']
  };
})();
