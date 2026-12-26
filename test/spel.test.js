'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { createApp } = require('../src/server');
const { Bank, load } = require('../src/questions');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = [];
test.afterEach(async () => { while (open.length) await open.pop()().catch(() => {}); });
async function boot(o = {}) {
  const a = createApp(Object.assign({ scale: 0.02, tick: 5, env: { BASE_PATH: '', PUBLIC_URL: '', TRUST_PROXY: '' } }, o));
  await new Promise((r) => a.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${a.server.address().port}`, socks = [];
  const client = (opts) => new Promise((res) => {
    const s = io(url, Object.assign({ path: `${a.BASE}/socket.io`, forceNew: true, transports: ['websocket'] }, opts)); socks.push(s);
    s.ask = (ev, d) => new Promise((r) => s.emit(ev, d || {}, r)); s.on('state', (x) => { s.st = x; if (s.watch) s.watch(x); });
    s.until = async (f, ms = 20000) => { const t = Date.now(); while (!(s.st && f(s.st))) { if (Date.now() - t > ms) throw new Error('Wachten duurde te lang in fase ' + (s.st && s.st.phase)); await wait(3); } return s.st; };
    s.on('connect', () => res(s));
  });
  let closed = false; const stop = async () => { if (closed) return; closed = true; socks.forEach((s) => s.close()); await a.close(); }; open.push(stop); return { a, url, client, stop };
}
async function setup(n, set, o) {
  const b = await boot(o), tv = await b.client(), made = await tv.ask('tv:create'), p = await tv.ask('pair'), k = new URL(p.url).searchParams.get('k');
  const host = await b.client(), hc = await host.ask('host:claim', { code: made.code, k }); assert.ok(hc.ok);
  const av = ['kerstman', 'elf', 'kat', 'hond', 'aap', 'uil', 'engel', 'monster', 'robot', 'rendier', 'ijsbeer', 'kabouter', 'pinguin', 'luiaard', 'kalkoen', 'eenhoorn'], ps = [host];
  assert.ok((host.tok = (await host.ask('join', { code: made.code, name: 'Speler1', avatar: av[0] })).token));
  for (let i = 1; i < n; i++) { const s = await b.client(); const j = await s.ask('join', { code: made.code, name: 'Speler' + (i + 1), avatar: av[i] }); assert.ok(j.ok, j.error); s.tok = j.token; ps.push(s); }
  if (set) assert.ok((await host.ask('host', { cmd: 'settings', args: set })).ok);
  const g = b.a.games.get(made.code); return Object.assign(b, { tv, host, ps, g, code: made.code, k, made, hostTok: hc.token });
}
// een speler die alles vanzelf doet, zoals een echte telefoon
function auto(s, log = {}) {
  let last = -1;
  s.watch = (x) => {
    if (x.no === last || x.paused || !x.me) return; last = x.no; const d = x.d; log[x.phase] = (log[x.phase] || 0) + 1; if (x.kind) log['k:' + x.kind] = 1;
    if (x.phase === 'vote') s.emit('vote', { i: 1 }); if (x.phase === 'wager') s.emit('wager', { pct: 25 });
    if (x.phase === 'penalty' && d.offer) {
      const c = d.offer.cards[Math.floor(Math.random() * 3)], t = x.players.filter((p) => p.id !== x.me && !d.full.includes(p.id));
      if (c === 'schild' || c === 'karma') s.emit('penalty', { card: c }); else if (t.length) s.emit('penalty', { card: c, fx: d.offer.extra.slice(0, 2), target: t[Math.floor(Math.random() * t.length)].id }, (r) => { if (r.error) s.emit('penalty', { card: null }); }); else s.emit('penalty', { card: null });
    }
    if (x.phase === 'question') { assert.strictEqual(d.correct, undefined); assert.strictEqual(d.answer, undefined); assert.strictEqual(d.fact, undefined); s.emit('answer', { no: x.no, v: d.type === 'schatten' ? 100 : d.type === 'volgorde' ? [0, 1, 2, 3] : Math.floor(Math.random() * d.opts.length) }); }
  };
  if (s.st) s.watch(s.st);
}

test('hele spellen met 2, 5 en 16 spelers, alle rondes, finale en opnieuw starten', async () => {
  for (const [n, len] of [[2, 'kort'], [5, 'lang'], [16, 'marathon']]) {
    const w = await setup(n, { length: len, penFreq: 'veel' }, { scale: 0.005 }), log = {}; w.ps.forEach((s, i) => auto(s, i ? {} : log));
    assert.ok((await w.host.ask('host', { cmd: 'start' })).ok);
    const ids = new Set(), max = {}; let dub = false;
    w.tv.watch = (x) => { if (x.phase === 'question') for (const f of Object.values(x.d.fxAll)) assert.ok(f.length <= 2); if (x.phase === 'penaltyReveal' && x.d.news.some((q) => q.kind === 'dubbel')) dub = true; };
    const e = await w.tv.until((x) => x.phase === 'podium', 90000);
    assert.strictEqual(e.d.final.length, n); assert.strictEqual(e.d.awards.length, n); assert.strictEqual(new Set(e.d.awards.map((a) => a.id)).size, n);
    assert.ok(e.fin && e.fin.no >= 1 && e.fin.no <= 8); for (const a of e.d.final) assert.ok(a.score >= 0);
    const used = w.g.memo.used.size; assert.ok(used >= { kort: 9, lang: 30, marathon: 45 }[len], 'alle vragen uniek: ' + used);
    if (len === 'marathon') { for (const k of ['dubbel', 'inzet', 'waarnietwaar', 'schatten', 'volgorde', 'geheugen', 'verrassing', 'jong', 'oud', 'stemmen']) assert.ok(log['k:' + k], 'ronde ' + k); assert.ok(dub, 'dubbele dosis kwam voor'); }
    assert.ok((await w.host.ask('host', { cmd: 'again' })).ok); const l = await w.tv.until((x) => x.phase === 'lobby'); assert.strictEqual(l.players.length, n); assert.ok(l.players.every((p) => p.score === 0)); assert.strictEqual(w.g.memo.used.size, used);
    assert.ok((await w.host.ask('host', { cmd: 'start' })).ok); await w.tv.until((x) => x.phase === 'question'); await w.stop();
  }
});

test('koppelen, beveiliging en validatie', async () => {
  const w = await setup(3), c = await w.client();
  assert.match((await c.ask('host:claim', { code: w.code, k: w.k })).error, /al gebruikt/);
  assert.match((await c.ask('host', { cmd: 'start' })).error, /Alleen de host/); assert.match((await w.ps[1].ask('host', { cmd: 'end' })).error, /Alleen de host/);
  assert.ok((await c.ask('pair')).error); assert.ok((await w.ps[1].ask('pair')).error);
  assert.match((await c.ask('join', { code: 'QQQQ', name: 'A', avatar: 'aap' })).error, /bestaat niet/);
  assert.match((await c.ask('join', { code: w.code, name: 'speler2', avatar: 'aap' })).error, /bezet/); assert.match((await c.ask('join', { code: w.code, name: 'Nieuw', avatar: 'elf' })).error, /avatar/);
  for (const name of ['', '   ', 'x'.repeat(15), 5, null, '<>']) assert.ok((await c.ask('join', { code: w.code, name, avatar: 'uil' })).error);
  assert.ok((await c.ask('resume', { code: w.code, player: 'fout', host: 'fout' })).error);
  assert.ok((await w.host.ask('host', { cmd: 'settings', args: { time: 3, length: 'constructor', penFreq: 'toString' } })).ok); assert.strictEqual(w.g.settings.time, 25); assert.strictEqual(w.g.settings.length, 'normaal');
  const tv2 = await w.client(); assert.ok((await tv2.ask('tv:join', { code: w.code })).ok); assert.strictEqual(tv2.st.pair, undefined);
  for (const p of ['/data/vragen/muziek.json', '/../data/vragen/muziek.json', '/src/game.js', '/.env']) assert.strictEqual((await fetch(w.url + p)).status, 404);
  assert.strictEqual((await (await fetch(w.url + '/health')).json()).ok, true); for (const p of ['/', '/tv', '/host', '/play', '/diagnose', '/config.js', '/socket.io.js']) assert.strictEqual((await fetch(w.url + p)).status, 200);
  // twee spellen naast elkaar
  const d = await c.ask('host:create'); assert.ok(d.ok && d.code !== w.code); assert.strictEqual(w.g.players.size, 3); await w.stop();
});

test('dubbele antwoorden, punten, pauze, overslaan en te late antwoorden', async () => {
  const w = await setup(2, { specials: false, penalties: false }, { scale: 0.1 }); await w.host.ask('host', { cmd: 'start' });
  const q = await w.host.until((x) => x.phase === 'question'), good = w.g.r.correct;
  await w.host.ask('host', { cmd: 'pause' }); assert.match((await w.ps[1].ask('answer', { no: q.no, v: good })).error, /pauze/);
  const l = w.g.endsAt - w.g.pausedAt; await wait(400); assert.strictEqual(w.g.phase, 'question'); await w.host.ask('host', { cmd: 'resume' }); assert.ok(Math.abs(w.g.endsAt - Date.now() - l) < 80);
  for (const v of [-1, 4, 'a', null, 1.5, [0]]) assert.ok((await w.host.ask('answer', { no: q.no, v })).error);
  assert.ok((await w.host.ask('answer', { no: q.no, v: good })).ok); assert.match((await w.host.ask('answer', { no: q.no, v: good })).error, /al geantwoord/);
  await w.ps[1].ask('answer', { no: q.no, v: (good + 1) % 4 }); const r = await w.host.until((x) => x.phase === 'reveal'), me = r.players.find((p) => p.id === r.me), ot = r.players.find((p) => p.id !== r.me);
  assert.ok(me.score >= 1000 && me.score <= 1250); assert.strictEqual(ot.score, 0); assert.strictEqual(r.d.correct, good);
  assert.match((await w.ps[1].ask('answer', { no: q.no, v: good })).error, /tijd/);
  await w.host.until((x) => x.phase === 'question' && x.qNo === 2); await w.host.ask('host', { cmd: 'skip' }); await w.host.until((x) => x.qNo === 3); assert.strictEqual(w.g.players.get(r.me).score, me.score);
  await w.host.until((x) => x.phase === 'question'); await w.host.ask('host', { cmd: 'finale' }); await w.host.ask('host', { cmd: 'next' }); await w.host.until((x) => x.phase === 'finaleIntro');
  await w.host.ask('host', { cmd: 'end' }); await w.host.until((x) => x.phase === 'podium'); await w.stop();
});

test('verbinding kwijt, verversen, van scherm wisselen en ander toestel', async () => {
  const w = await setup(4, { specials: false, penalties: false }, { scale: 0.1 }); await w.host.ask('host', { cmd: 'start' }); await w.tv.until((x) => x.phase === 'question');
  const id = w.ps[1].st.me; w.ps[1].close(); w.tv.close(); w.host.close(); await wait(60);
  assert.strictEqual(w.g.players.size, 4); assert.strictEqual(w.g.isOnline(w.g.players.get(id)), false);
  // het spel wacht niet op afwezigen
  for (const s of w.ps.slice(2)) await s.ask('answer', { no: w.g.phaseNo, v: 0 }); await w.ps[2].until((x) => x.phase === 'reveal', 1500);
  const tv = await w.client(), r = await tv.ask('tv:join', { code: w.code }); assert.ok(r.ok); assert.strictEqual(tv.st.players.length, 4);
  const back = await w.client({ transports: ['polling'] }), b = await back.ask('resume', { code: w.code, player: w.ps[1].tok }); assert.ok(b.ok && b.playing && !b.isHost); assert.strictEqual(back.st.me, id);
  const h = await w.client(), hb = await h.ask('resume', { code: w.code, host: w.hostTok, player: w.host.tok }); assert.ok(hb.isHost && hb.playing);
  back.close(); await wait(60); const nw = await w.client(); assert.match((await nw.ask('join', { code: w.code, name: 'Speler2', avatar: 'robot' })).error, /Ander toestel/);
  await h.ask('host', { cmd: 'relink', args: { id } }); const j = await nw.ask('join', { code: w.code, name: 'Speler2', avatar: 'robot' }); assert.ok(j.ok); assert.strictEqual(nw.st.me, id);
  await h.ask('host', { cmd: 'kick', args: { id } }); assert.strictEqual(w.g.players.size, 3); assert.ok((await nw.ask('answer', { no: 1, v: 1 })).error);
  h.close(); nw.close(); await tv.until((x) => x.phase === 'question', 8000); assert.ok(w.g.qNo >= 2, 'loopt door zonder host'); await w.stop();
});

test('straffen: schild, karma, dubbele dosis, maximum en bescherming', async () => {
  const w = await setup(5), g = w.g, P = g.list(); clearInterval(g.timer);
  const round = (cards) => { g.r = { kind: 'normaal', q: { type: 'meerkeuze', categorie: 'x' }, answers: new Map(), fx: {}, offers: {}, picks: {}, stakes: {}, votes: {} }; g.makeOffers(); g.setPhase('penalty', 60); cards.forEach((c, i) => { if (c) g.r.offers[P[i].id].cards = [c, 'ijs', 'bom']; }); };
  round(['ijs', 'inkt', 'storm', 'schild', 'karma']);
  assert.equal(g.pickPenalty(P[0], 'ijs', null, P[1].id), null); assert.match(g.pickPenalty(P[0], 'ijs', null, P[1].id), /al gekozen/); assert.equal(g.pickPenalty(P[1], 'inkt', null, P[3].id), null); assert.equal(g.pickPenalty(P[2], 'storm', null, P[4].id), null); assert.equal(g.pickPenalty(P[3], 'schild'), null); assert.equal(g.pickPenalty(P[4], 'karma'), null);
  g.resolvePenalties(); assert.deepStrictEqual(g.r.fx, { [P[1].id]: ['ijs'], [P[2].id]: ['storm'] }); assert.equal(P[3].stats.blocked, 1); assert.equal(P[4].stats.karma, 1);
  round(['dubbel', 'ijs', 'schild']); const ex = g.r.offers[P[0].id].extra;
  assert.match(g.pickPenalty(P[0], 'dubbel', [ex[0], ex[0]], P[1].id), /twee verschillende/); assert.match(g.pickPenalty(P[0], 'karma', null, null), /heb je niet/); assert.match(g.pickPenalty(P[0], 'dubbel', ex.slice(0, 2), P[0].id), /iemand anders/);
  assert.equal(g.pickPenalty(P[0], 'dubbel', ex.slice(0, 2), P[1].id), null); assert.match(g.pickPenalty(P[2], 'ijs', null, P[1].id), /iemand anders/); g.resolvePenalties(); assert.equal(g.r.fx[P[1].id].length, 2);
  round([]); assert.ok(g.r.safe.includes(P[1].id), 'zwaar getroffen speler mag even bijkomen'); await w.stop();
});

test('handmatig doorgaan wacht op de host, bots spelen mee, pad en vragenverdeling', async () => {
  const w = await setup(1, { auto: false, specials: false }, { env: { BASE_PATH: '/kerst', PUBLIC_URL: 'https://spel.voorbeeld.nl' } }); assert.match(w.made.urls.play, /^https:\/\/spel\.voorbeeld\.nl\/kerst\/play\?code=/);
  await w.host.ask('host', { cmd: 'bots', args: { n: 3 } }); assert.strictEqual(w.g.players.size, 4); await w.host.ask('host', { cmd: 'nobots' }); assert.strictEqual(w.g.players.size, 1); await w.host.ask('host', { cmd: 'bots', args: { n: 3 } });
  await w.host.ask('host', { cmd: 'start' }); await w.host.until((x) => x.waiting && x.phase === 'reveal'); await wait(300); assert.strictEqual(w.g.phase, 'reveal'); assert.ok(w.g.list().filter((p) => p.bot).every((p) => p.stats.times.length)); await w.host.ask('host', { cmd: 'next' }); await w.host.until((x) => x.qNo === 2); await w.stop();
  const bank = new Bank(load()), memo = { used: new Set(), cats: [], counts: {} }; let kerst = 0; for (let i = 0; i < 50; i++) if (bank.pick(memo, { type: 'meerkeuze', difficulty: 'gemengd', excluded: ['Muziek'] }).categorie === 'Kerstmis') kerst++;
  assert.strictEqual(memo.used.size, 50); assert.ok(kerst <= 4); assert.ok(!memo.counts.Muziek); memo.cats.forEach((c, i) => assert.ok(!memo.cats.slice(Math.max(0, i - 4), i).includes(c)));
});
