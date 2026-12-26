'use strict';
const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const { Server } = require('socket.io');
const qrcode = require('qrcode-generator');
const { Game, AVATARS, sameToken } = require('./game');
const { load, validate, Bank } = require('./questions');
const { FX, POWERS } = require('./penalties');
const { token, code: newCode } = require('./util');

// eenvoudige .env-lezer, zodat er geen extra pakket nodig is
try {
  for (const l of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
} catch (e) { /* geen .env, dan gelden de standaardwaarden */ }

function createApp(o = {}) {
  const env = Object.assign({}, process.env, o.env);
  const BASE = ('/' + (env.BASE_PATH || '')).replace(/\/+/g, '/').replace(/\/$/, '');
  const PUBLIC = (env.PUBLIC_URL || '').replace(/\/+$/, '');
  const list = o.questions || load(), errs = validate(list);
  if (errs.length) throw new Error('Vragenbank bevat fouten:\n' + errs.slice(0, 20).join('\n'));
  const bank = new Bank(list), games = new Map();
  const app = express(), server = http.createServer(app);
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY === 'true' ? 1 : /^\d+$/.test(env.TRUST_PROXY) ? +env.TRUST_PROXY : env.TRUST_PROXY);

  // ---- rate limiting: ruim genoeg voor 16 telefoons achter één wifi-adres ----
  const buckets = new Map();
  const allow = (key, max, perMs) => {
    const now = Date.now(); let b = buckets.get(key);
    if (!b) { b = { n: max, t: now, max, perMs }; buckets.set(key, b); }
    b.n = Math.min(max, b.n + (now - b.t) * max / perMs); b.t = now;
    if (b.n < 1) return false; b.n--; return true;
  };

  const page = (f) => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8').replace(/%BASE%/g, BASE).replace(/%V%/g, String(app.locals.v));
    return (q, r) => r.set('Cache-Control', 'no-store').type('html').send(html);
  };
  app.locals.v = Date.now().toString(36);
  const r = express.Router();
  r.use((q, s, n) => {
    s.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'SAMEORIGIN' });
    if (!allow('h' + q.ip, 600, 60000)) return s.status(429).type('text').send('Even rustig aan. Probeer het over een minuut opnieuw.');
    n();
  });
  r.get('/health', (q, s) => s.json({ ok: true, spellen: games.size, vragen: list.length, uptime: Math.round(process.uptime()) }));
  r.get('/', page('index.html')); r.get('/tv', page('tv.html')); r.get(['/play', '/host'], page('play.html')); r.get('/diagnose', page('diagnose.html'));
  r.get('/config.js', (q, s) => s.type('js').set('Cache-Control', 'no-store').send(`window.KK=${JSON.stringify({ base: BASE, fx: FX, powers: POWERS, avatars: AVATARS })};`));
  r.get('/socket.io.js', (q, s) => s.sendFile(path.join(path.dirname(require.resolve('socket.io/package.json')), 'client-dist', 'socket.io.min.js'), { maxAge: '1d' }));
  r.use(express.static(path.join(__dirname, '..', 'public'), { index: false, maxAge: '1d', extensions: false }));
  r.get(/^\/([A-Za-z]{4})$/, (q, s) => s.redirect(`${BASE}/play?code=${q.params[0].toUpperCase()}`));
  r.use((q, s) => s.status(404).type('html').send(`<meta charset="utf-8"><body style="font:22px sans-serif;background:#1b1446;color:#fff;text-align:center;padding:15vh 5vw">Deze pagina bestaat niet.<br><br><a style="color:#ffd25e" href="${BASE}/">Naar KerstKennis</a>`));
  app.use(BASE || '/', r);
  if (BASE) app.get('/', (q, s) => s.redirect(BASE + '/'));

  const io = new Server(server, { path: `${BASE}/socket.io`, serveClient: false, pingInterval: 8000, pingTimeout: 12000, maxHttpBufferSize: 20000, httpCompression: true, perMessageDeflate: false });
  const qr = (text) => { const c = qrcode(0, 'M'); c.addData(text); c.make(); return c.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); };
  const ipOf = (s) => {
    const fwd = s.handshake.headers['x-forwarded-for'];
    return (env.TRUST_PROXY && fwd ? String(fwd).split(',').pop().trim() : s.handshake.address) || '?';
  };
  const baseUrl = (s) => {
    if (PUBLIC) return PUBLIC + BASE;
    const h = s.handshake.headers, host = String(h.host || '').replace(/[^\w.:[\]-]/g, '');
    const proto = env.TRUST_PROXY && h['x-forwarded-proto'] ? String(h['x-forwarded-proto']).split(',')[0].trim() : 'http';
    return `${proto === 'https' ? 'https' : 'http'}://${host}${BASE}`;
  };
  const find = (c) => (typeof c === 'string' ? games.get(c.trim().toUpperCase()) : null);
  const NOGAME = 'Dit spel bestaat niet (meer). Controleer de spelcode.';

  function create() {
    if (games.size >= 200) return null;
    let c; do { c = newCode(); } while (games.has(c));
    const g = new Game(c, bank, { scale: o.scale, tick: o.tick }); games.set(c, g); return g;
  }

  io.on('connection', (s) => {
    const ip = ipOf(s);
    s.data = { game: null };
    // Elke opdracht: (gegevens, antwoordfunctie). Fouten gaan als { error } terug.
    const on = (ev, fn) => s.on(ev, (a, cb) => {
      if (typeof a === 'function') { cb = a; a = {}; }
      const re = (x) => { if (typeof cb === 'function') cb(x || { ok: true }); };
      if (!allow('s' + s.id, 60, 4000)) return re({ error: 'Rustig aan! Probeer het zo nog eens.' });
      try { re(fn(a && typeof a === 'object' ? a : {})); } catch (e) { console.error(ev, e); re({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
    });
    const mustFind = (c) => { const g = find(c); if (!g && !allow('c' + ip, 40, 120000)) return { error: 'Te veel verkeerde codes. Wacht even en probeer het opnieuw.' }; return g ? { g } : { error: NOGAME, gone: true }; };
    const mayCreate = () => allow('n' + ip, 20, 600000);
    const urls = (g) => {
      const b = baseUrl(s);
      return { base: b, short: b.replace(/^https?:\/\//, ''), play: `${b}/play?code=${g.code}`, playQr: qr(`${b}/play?code=${g.code}`) };
    };

    on('time', () => ({ now: Date.now() }));
    on('tv:create', () => {
      if (!mayCreate()) return { error: 'Er zijn net veel spellen gemaakt. Wacht een paar minuten.' };
      const g = create(); if (!g) return { error: 'Het is te druk op de server.' };
      s.data.tvOwner = true; g.attach(s, 'tv'); return { ok: true, code: g.code, token: g.tvToken, urls: urls(g) };
    });
    on('tv:join', (a) => {
      const f = mustFind(a.code); if (f.error) return f;
      s.data.tvOwner = sameToken(a.token, f.g.tvToken); f.g.attach(s, 'tv'); return { ok: true, code: f.g.code, urls: urls(f.g) };
    });
    // uitnodiging voor spelers, voor de host die zonder tv speelt
    on('urls', () => { const g = s.data.game; return g ? { ok: true, code: g.code, urls: urls(g) } : { error: 'Je bent niet verbonden met een spel.' }; });
    // QR voor de host, alleen voor het scherm dat het spel maakte of voor de host zelf
    on('pair', () => {
      const g = s.data.game; if (!g || !(s.data.tvOwner || s.data.isHost)) return { error: 'Dit kan alleen op het scherm waarop het spel is gemaakt.' };
      const url = `${baseUrl(s)}/host?code=${g.code}&k=${g.pairToken}`; return { ok: true, url, qr: qr(url) };
    });
    on('host:create', () => {
      if (!mayCreate()) return { error: 'Er zijn net veel spellen gemaakt. Wacht een paar minuten.' };
      const g = create(); if (!g) return { error: 'Het is te druk op de server.' };
      const t = token(); g.hostTokens.add(t); g.attach(s, 'host', null, true); return { ok: true, code: g.code, token: t };
    });
    on('host:claim', (a) => {
      const f = mustFind(a.code); if (f.error) return f; const g = f.g;
      if (!allow('k' + ip, 30, 120000)) return { error: 'Te veel pogingen. Wacht even.' };
      if (!sameToken(a.k, g.pairToken)) return { error: 'Deze host-code is al gebruikt. Scan de nieuwe QR-code op de televisie.' };
      g.pairToken = token(); const t = token(); g.hostTokens.add(t); g.attach(s, 'host', null, true); return { ok: true, code: g.code, token: t };
    });
    // Na verversen of verbindingsverlies
    on('resume', (a) => {
      const f = mustFind(a.code); if (f.error) return f; const g = f.g;
      const host = typeof a.host === 'string' && [...g.hostTokens].some((t) => sameToken(t, a.host));
      const p = typeof a.player === 'string' ? g.list().find((x) => !x.bot && sameToken(x.token, a.player)) : null;
      if (!host && !p) return { error: 'Je doet nog niet mee aan dit spel.', join: true };
      g.attach(s, host ? 'host' : 'player', p, host); return { ok: true, code: g.code, isHost: host, playing: !!p };
    });
    on('peek', (a) => { const f = mustFind(a.code); if (f.error) return f; return { ok: true, code: f.g.code, taken: f.g.list().map((p) => p.avatar), full: f.g.players.size >= 16 }; });
    on('join', (a) => {
      const f = mustFind(a.code); if (f.error) return f; const g = f.g;
      if (!allow('j' + ip, 60, 120000)) return { error: 'Te veel pogingen. Wacht even.' };
      if (s.data.game === g && s.data.pid && g.players.has(s.data.pid)) return { error: 'Je doet al mee.' };
      const x = g.join(a.name, a.avatar); if (x.error) return x;
      const isHost = s.data.game === g && s.data.isHost; g.attach(s, isHost ? 'host' : 'player', x.player, isHost);
      return { ok: true, code: g.code, token: x.player.token };
    });
    const act = (ev, fn) => on(ev, (a) => {
      const g = s.data.game, p = g && g.players.get(s.data.pid); if (!p) return { error: 'Je bent niet meer verbonden met het spel. Ververs de pagina.' };
      const e = fn(g, p, a); return e ? { error: e } : { ok: true };
    });
    act('answer', (g, p, a) => g.answer(p, a.no, a.v));
    act('vote', (g, p, a) => g.vote(p, a.i));
    act('wager', (g, p, a) => g.wager(p, a.pct));
    act('penalty', (g, p, a) => (g.paused ? 'Het spel staat op pauze.' : g.pickPenalty(p, a.card === null ? null : String(a.card), a.fx, a.target)));
    act('leave', (g, p) => { g.removePlayer(p.id, 'Je hebt het spel verlaten.'); return null; });
    act('react', (g, p, a) => {
      if (!['🎉', '😂', '😱', '👏', '😭', '😈'].includes(a.e)) return 'Onbekende reactie.';
      if (!allow('r' + p.id, 4, 4000)) return null;
      const tv = g.tvOnline(); // zonder tv zien de telefoons elkaars reacties
      for (const x of g.sockets) if (!tv || x.data.role === 'tv') x.emit('react', { id: p.id, e: a.e }); return null;
    });
    on('host', (a) => {
      const g = s.data.game; if (!g || !s.data.isHost) return { error: 'Alleen de host kan dit doen.' };
      const e = g.host(String(a.cmd), a.args); return e ? { error: e } : { ok: true };
    });
    s.on('disconnect', () => { if (s.data.game) s.data.game.detach(s); buckets.delete('s' + s.id); });
  });

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [c, g] of games) if ((!g.sockets.size && now - g.lastSeen > 90 * 60000) || now - g.created > 16 * 3600000) { g.destroy(); games.delete(c); }
    for (const [k, b] of buckets) if (now - b.t > b.perMs * 2) buckets.delete(k);
  }, 60000); sweep.unref();
  const close = () => new Promise((res) => { clearInterval(sweep); games.forEach((g) => g.destroy()); io.close(() => res()); });
  return { app, server, io, games, bank, close, BASE };
}
module.exports = { createApp };

if (require.main === module) {
  const port = parseInt(process.env.PORT, 10) || 3090, host = process.env.HOST || '0.0.0.0';
  const a = createApp();
  a.server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Poort ${port} is al in gebruik. Kies een andere PORT in .env.` : e); process.exit(1); });
  a.server.listen(port, host, () => console.log(`KerstKennis draait op http://${host}:${port}${a.BASE}/ met ${a.bank.list.length} vragen`));
  const stop = () => { a.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
